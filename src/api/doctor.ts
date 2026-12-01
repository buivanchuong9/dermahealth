import { http } from "./http";

/**
 * Doctor-role endpoints (backend release 2.9.0, tag `doctors`). The OpenAPI
 * document only declares a generic envelope for them, so the mappers below
 * read the documented contract (docs/doctor-backend-api.md) defensively and
 * never invent values: a missing field becomes null/empty, not a fake number.
 * Scope (which doctor) always comes from the access token, never from here.
 */

type Raw = Record<string, unknown>;

const rec = (value: unknown): Raw =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Raw) : {};
const str = (value: unknown): string | null =>
  typeof value === "string" && value ? value : null;
const num = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;
const list = (value: unknown): Raw[] => (Array.isArray(value) ? value.map(rec) : []);

export interface DoctorEncounterSummary {
  id: string;
  patientId: string;
  patientName: string;
  patientCode: string | null;
  status: string;
  type: string | null;
  department: string | null;
  room: string | null;
  queueNumber: number | null;
  aiReviewPending: boolean;
  waitingMinutes: number | null;
  updatedAt: string | null;
}

export interface DoctorAppointmentSummary {
  id: string;
  patientId: string;
  patientName: string;
  time: string | null;
  startAt: string | null;
  mode: string | null;
  department: string | null;
  encounterId: string | null;
  status: string | null;
  checkedIn: boolean;
}

export interface DoctorDashboard {
  date: string | null;
  counts: {
    awaitingReview: number | null;
    awaitingResults: number | null;
    awaitingSignature: number | null;
    appointmentsToday: number | null;
  };
  awaitingReview: DoctorEncounterSummary[];
  awaitingResults: DoctorEncounterSummary[];
  awaitingSignature: DoctorEncounterSummary[];
  appointmentsToday: DoctorAppointmentSummary[];
}

export interface DoctorPatientRow {
  id: string;
  code: string | null;
  name: string;
  avatarUrl: string | null;
  gender: string | null;
  dob: string | null;
  phone: string | null;
  lastEncounterAt: string | null;
  activeEncounterId: string | null;
}

export interface DoctorPatientPage {
  items: DoctorPatientRow[];
  page: number;
  limit: number;
  total: number | null;
}

export interface ClinicalSummary {
  allergies: Array<{ substance: string; severity: string | null }>;
  activeMedications: Array<{ name: string; dose: string | null }>;
  lastDiagnosis: { name: string; code: string | null; confirmedAt: string | null } | null;
  lastEncounters: Array<{ id: string; createdAt: string | null; status: string | null; department: string | null }>;
  activeLesions: number | null;
  pendingAiReviews: number | null;
}

const nested = (row: Raw, key: string) => rec(row[key]);

const mapEncounter = (row: Raw): DoctorEncounterSummary => {
  const patient = nested(row, "patient");
  return {
    id: str(row.id) ?? str(row.encounterId) ?? "",
    patientId: str(row.patientId) ?? str(patient.id) ?? "",
    patientName: str(row.patientName) ?? str(patient.name) ?? "Bệnh nhân",
    patientCode: str(row.patientCode) ?? str(patient.code),
    status: str(row.status) ?? "",
    type: str(row.type),
    department: str(row.department),
    room: str(row.room),
    queueNumber: num(row.queueNumber),
    aiReviewPending: row.aiReviewPending === true,
    waitingMinutes: num(row.waitingMinutes),
    updatedAt: str(row.updatedAt),
  };
};

const mapAppointment = (row: Raw): DoctorAppointmentSummary => {
  const patient = nested(row, "patient");
  return {
    id: str(row.id) ?? "",
    patientId: str(row.patientId) ?? str(patient.id) ?? "",
    patientName: str(row.patientName) ?? str(patient.name) ?? "Bệnh nhân",
    time: str(row.time),
    startAt: str(row.startAt),
    mode: str(row.mode),
    department: str(row.department),
    encounterId: str(row.encounterId),
    status: str(row.status),
    checkedIn: row.checkedIn === true,
  };
};

const encounters = (value: unknown) => list(value).map(mapEncounter);

export async function getDoctorDashboard(date?: string): Promise<DoctorDashboard> {
  const query = date ? `?${new URLSearchParams({ date })}` : "";
  const row = rec(await http.get<unknown>(`/api/v1/doctors/me/dashboard${query}`));
  const counts = rec(row.counts);
  return {
    date: str(row.date),
    counts: {
      awaitingReview: num(counts.awaitingReview),
      awaitingResults: num(counts.awaitingResults),
      awaitingSignature: num(counts.awaitingSignature),
      appointmentsToday: num(counts.appointmentsToday),
    },
    awaitingReview: encounters(row.awaitingReview),
    awaitingResults: encounters(row.awaitingResults),
    awaitingSignature: encounters(row.awaitingSignature),
    appointmentsToday: list(row.appointmentsToday).map(mapAppointment),
  };
}

export async function listDoctorAppointments(params: {
  date?: string;
  from?: string;
  to?: string;
  status?: string;
}): Promise<DoctorAppointmentSummary[]> {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value) query.set(key, value);
  const data = await http.get<unknown>(`/api/v1/doctors/me/appointments?${query}`);
  return list(Array.isArray(data) ? data : rec(data).items).map(mapAppointment);
}

export async function listDoctorPatients(params: {
  search?: string;
  scope?: "mine" | "organization";
  sort?: string;
  page?: number;
  limit?: number;
}): Promise<DoctorPatientPage> {
  const page = params.page ?? 1;
  const limit = params.limit ?? 20;
  const query = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (params.search?.trim()) query.set("search", params.search.trim());
  if (params.scope) query.set("scope", params.scope);
  if (params.sort) query.set("sort", params.sort);
  const data = await http.get<unknown>(`/api/v1/doctors/me/patients?${query}`);
  const envelope = rec(data);
  const rows = list(Array.isArray(data) ? data : envelope.items);
  return {
    items: rows.map((row) => ({
      id: str(row.id) ?? "",
      code: str(row.code),
      name: str(row.name) ?? str(row.displayName) ?? "Bệnh nhân",
      avatarUrl: str(row.avatarUrl),
      gender: str(row.gender),
      dob: str(row.dob),
      phone: str(row.phone),
      lastEncounterAt: str(row.lastEncounterAt),
      activeEncounterId: str(row.activeEncounterId),
    })),
    page: num(envelope.page) ?? page,
    limit: num(envelope.limit) ?? limit,
    total: num(envelope.total),
  };
}

export async function getClinicalSummary(patientId: string): Promise<ClinicalSummary> {
  const row = rec(
    await http.get<unknown>(
      `/api/v1/patients/${encodeURIComponent(patientId)}/clinical-summary`,
    ),
  );
  const diagnosis = rec(row.lastDiagnosis);
  return {
    allergies: list(row.allergies).map((item) => ({
      substance: str(item.substance) ?? str(item.name) ?? "Không rõ",
      severity: str(item.severity),
    })),
    activeMedications: list(row.activeMedications).map((item) => ({
      name: str(item.name) ?? "Không rõ",
      dose: str(item.dose),
    })),
    lastDiagnosis: str(diagnosis.name)
      ? { name: str(diagnosis.name) as string, code: str(diagnosis.code), confirmedAt: str(diagnosis.confirmedAt) }
      : null,
    lastEncounters: list(row.lastEncounters).map((item) => ({
      id: str(item.id) ?? "",
      createdAt: str(item.createdAt),
      status: str(item.status),
      department: str(item.department),
    })),
    activeLesions: num(row.activeLesions),
    pendingAiReviews: num(row.pendingAiReviews),
  };
}
