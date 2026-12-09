import { BrandLoader } from "../components/brand";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { App as AntApp, Button, Result } from "antd";
import { useNavigate } from "react-router-dom";
import {
  clearAllRepositories,
  queueRepository,
  appointmentRepository,
  encounterRepository,
  patientRepository,
  userRepository,
} from "../domain/repositories";
import { AppStateContext, type AppStateValue } from "./appStateContextObject";
import type { User } from "../domain/core/entities";
import type { UserId } from "../domain/core/ids";
import { getMe } from "../api/me";
import { refreshSession } from "../api/auth";
import { ApiError } from "../api/http";
import { clearAccessToken } from "../api/authToken";
import {
  getCurrentPatient,
  getPatient,
  listAppointments,
  listPatients,
  listPractitioners,
} from "../api/clinical";
import { useStore } from "./useStore";
import { listEncounters } from "../api/encounters";
import {
  listQueueTickets,
  mergeQueueTicketSnapshot,
  subscribeQueueStream,
} from "../api/queue";
import { resolveOperationalRole, type UserRole } from "../domain/core/role";
import { rolesForPortal } from "../security/capabilities";
import { requireBuildPortal } from "../security/buildPortal";
import { listOwnerRolePermissions } from "../api/ownerOperations";
import {
  clearRolePermissions,
  replaceRolePermissions,
} from "./rolePermissionStore";
import { useMyPermissionSync } from "./useMyPermissionSync";

const activeRoleStorageKey = (userId: string) =>
  `dermahealth:v1:auth:activeRole:${userId}`;

function readStoredActiveRole(userId: string, roles: UserRole[]): UserRole | null {
  try {
    const stored = localStorage.getItem(activeRoleStorageKey(userId));
    return stored && roles.includes(stored as UserRole) ? (stored as UserRole) : null;
  } catch {
    return null;
  }
}

function storeActiveRole(userId: string, role: UserRole): void {
  try {
    localStorage.setItem(activeRoleStorageKey(userId), role);
  } catch {
    // ignore — private mode / storage disabled
  }
}

export function AppStateProvider({ children }: { children: ReactNode }) {
  const { notification } = AntApp.useApp();
  const navigate = useNavigate();
  // `navigate` changes identity on every route change, so refreshMe must not depend on it:
  // each navigation would reload the whole app state and swap every screen for the loader.
  // A rejected session is therefore reported through state and redirected by an effect.
  const [loginRedirects, setLoginRedirects] = useState(0);
  useEffect(() => {
    if (loginRedirects > 0) navigate("/login", { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new rejection redirects
  }, [loginRedirects]);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const patients = useStore(patientRepository);
  const [currentPatientId, setCurrentPatientId] = useState<string | null>(null);
  const currentPatient =
    patients.find((patient) => patient.id === currentPatientId) ?? null;
  const [loading, setLoading] = useState(true);
  const [bootError, setBootError] = useState<string | null>(null);

  const refreshIdentity = useCallback(async () => {
    await refreshSession();
    const me = await getMe();
    const roles = rolesForPortal(
      [...new Set(me.memberships.map((item) => item.role))],
      requireBuildPortal(),
    );
    if (roles.length === 0) throw new ApiError("Phiên không hợp lệ cho cổng này.", 401);
    if (roles.includes("super_administrator")) {
      void listOwnerRolePermissions()
        .then(replaceRolePermissions)
        .catch(() => undefined);
    }
    const refreshedDisplayName =
      me.displayName.trim() || me.email.split("@")[0]?.trim() || "Người dùng";
    setCurrentUser((previous) => ({
      id: me.id as UserId,
      demoFullAccess: me.demoFullAccess,
      name: refreshedDisplayName,
      avatarUrl:
        me.avatarUrl ||
        (previous?.id === me.id ? previous.avatarUrl : undefined) ||
        undefined,
      roles: roles,
      role:
        (previous?.id === me.id && previous.roles.includes(previous.role)
          ? previous.role
          : undefined) ??
        readStoredActiveRole(me.id, roles) ??
        resolveOperationalRole(roles),
    }));
    if (currentPatientId) {
      const latestPatient = await getPatient(currentPatientId);
      patientRepository.upsert(latestPatient);
    }
  }, [currentPatientId]);

  const refreshMe = useCallback(async () => {
    setLoading(true);
    setBootError(null);
    try {
      await refreshSession().catch(() => undefined);
      const me = await getMe();
      const roles = rolesForPortal(
      [...new Set(me.memberships.map((item) => item.role))],
      requireBuildPortal(),
    );
    if (roles.length === 0) throw new ApiError("Phiên không hợp lệ cho cổng này.", 401);
      if (roles.includes("super_administrator")) {
        void listOwnerRolePermissions()
          .then(replaceRolePermissions)
          .catch(() => undefined);
      }
      const rawDisplayName =
        me.displayName.trim() || me.email.split("@")[0]?.trim() || "Người dùng";
      const user: User = {
        id: me.id as UserId,
        demoFullAccess: me.demoFullAccess,
        name: rawDisplayName,
        avatarUrl: me.avatarUrl || undefined,
        roles: roles,
        role:
          readStoredActiveRole(me.id, roles) ??
          resolveOperationalRole(roles),
      };
      setCurrentUser(user);
      const [
        practitionersResult,
        appointmentsResult,
        patientsResult,
        encountersResult,
        queueTicketsResult,
      ] =
        await Promise.allSettled([
          listPractitioners(),
          listAppointments(),
          roles.length === 1 && roles[0] === "patient"
            ? getCurrentPatient().then((patient) => [patient])
            : roles.includes("patient")
              ? Promise.all([
                  listPatients().catch(() => []),
                  getCurrentPatient().catch(() => null),
                ]).then(([visiblePatients, selfPatient]) =>
                  selfPatient
                    ? [
                        selfPatient,
                        ...visiblePatients.filter(
                          (patient) => patient.id !== selfPatient.id,
                        ),
                      ]
                    : visiblePatients,
                )
              : listPatients(),
          listEncounters(),
          listQueueTickets(),
        ]);
      const practitioners =
        practitionersResult.status === "fulfilled"
          ? practitionersResult.value
          : [];
      const appointments =
        appointmentsResult.status === "fulfilled"
          ? appointmentsResult.value
          : [];
      const patients =
        patientsResult.status === "fulfilled" ? patientsResult.value : [];
      const encounters =
        encountersResult.status === "fulfilled" ? encountersResult.value : [];
      const queueTickets =
        queueTicketsResult.status === "fulfilled"
          ? mergeQueueTicketSnapshot(
              queueTicketsResult.value,
              queueRepository.getAll(),
            )
          : queueRepository.getAll();
      userRepository.replaceAll([
        user,
        ...practitioners.filter((item) => item.id !== user.id),
      ]);
      appointmentRepository.replaceAll(appointments);
      patientRepository.replaceAll(patients);
      encounterRepository.replaceAll(encounters);
      queueRepository.replaceAll(queueTickets);
      setCurrentPatientId(() => {
        // Never bind to an arbitrary patient (e.g. plain patients[0]) — not
        // even for accounts that carry a "patient" membership claim. A
        // membership claim without a matching Patient row (e.g. self-patient
        // creation never completed) must resolve to "no patient", not to
        // whichever patient happens to sort first in the org-wide list —
        // that previously caused staff/admin accounts to silently alias
        // onto, and read/write into, a random unrelated patient's chart,
        // with every such account converging on the *same* patient.
        // `userId` is always echoed on the patient response
        // (patient-response.mapper.ts), so this match is reliable whenever a
        // real self-patient exists.
        if (!roles.includes("patient")) return null;
        return patients.find((patient) => patient.userId === me.id)?.id ?? null;
      });
    } catch (error) {
      setCurrentUser(null);
      setCurrentPatientId(null);
      if (error instanceof ApiError && error.status === 401) {
        setLoginRedirects((count) => count + 1);
      } else {
        // Any non-401 boot failure (network hiccup, backend restart, a
        // rotated/invalid token that doesn't surface as a clean 401) used to
        // leave the app on a bare, unrecoverable <Spin> forever — the only
        // fix was manually clearing site storage. Clearing the local access
        // token here means a retry (or a plain reload) starts from a clean
        // unauthenticated state instead of replaying the same bad token, and
        // the fallback screen below gives an explicit way to retry.
        clearAccessToken();
        const description =
          error instanceof Error
            ? error.message
            : "Backend API không phản hồi.";
        setBootError(description);
        notification.error({ message: "Không tải được dữ liệu", description });
      }
    } finally {
      setLoading(false);
    }
  }, [notification]);

  useEffect(() => {
    const refreshTimer = window.setTimeout(() => void refreshMe(), 0);
    return () => window.clearTimeout(refreshTimer);
  }, [refreshMe]);

  useEffect(() => {
    const handleFocus = () => {
      void refreshIdentity().catch(() => undefined);
    };
    window.addEventListener("focus", handleFocus);
    return () => window.removeEventListener("focus", handleFocus);
  }, [refreshIdentity]);

  // Re-sync the role→permission matrix whenever the active role changes so
  // grants/revocations made since login apply immediately, without a reload.
  // Quản trị cấp cao đã tải cả ma trận và không bị chặn theo ma trận.
  useMyPermissionSync(
    currentUser && !currentUser.roles.includes("super_administrator") ? currentUser.id : undefined,
  );

  const activeRole = currentUser?.role;
  const holdsOwnerRole = currentUser?.roles.includes("super_administrator");
  useEffect(() => {
    if (!activeRole || !holdsOwnerRole) return;
    let active = true;
    void listOwnerRolePermissions()
      .then((rows) => {
        if (active) replaceRolePermissions(rows);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [activeRole, holdsOwnerRole]);

  useEffect(() => {
    if (!currentUser) return;
    return subscribeQueueStream((tickets) => {
      queueRepository.replaceAll(
        mergeQueueTicketSnapshot(tickets, queueRepository.getAll()),
      );
    });
  }, [currentUser]);

  const resetSession = useCallback(() => {
    setCurrentUser((previous) => {
      if (previous) {
        try {
          localStorage.removeItem(activeRoleStorageKey(previous.id));
        } catch {
          // ignore — private mode / storage disabled
        }
      }
      return null;
    });
    setCurrentPatientId(null);
    clearAllRepositories();
    clearRolePermissions();
    clearAccessToken();
  }, []);
  const setCurrentUserId = useCallback((id: UserId) => {
    void id;
  }, []);
  const setActiveRole = useCallback((role: UserRole) => {
    setCurrentUser((previous) => {
      if (!previous || !previous.roles.includes(role)) return previous;
      storeActiveRole(previous.id, role);
      return { ...previous, role };
    });
  }, []);

  const value = useMemo<AppStateValue | null>(
    () =>
      currentUser
        ? {
            currentUserId: currentUser.id,
            currentUser,
            role: currentUser.role,
            setActiveRole,
            allUsers: [currentUser],
            setCurrentUserId,
            currentPatient,
            resetToSeed: refreshMe,
            refreshMe,
            refreshIdentity,
            resetSession,
          }
        : null,
    [
      currentUser,
      currentPatient,
      refreshMe,
      refreshIdentity,
      resetSession,
      setCurrentUserId,
      setActiveRole,
    ],
  );

  if (loading) return <BrandLoader />;
  // Only pure-patient accounts (no staff/admin role) get hard-blocked here —
  // for them, "patient" role without a linked Patient row is unrecoverable
  // from inside the app (there's no other screen to reach). A staff/admin
  // account that *also* carries a "patient" claim but hasn't finished
  // self-service patient creation yet (see Profile's "Tạo hồ sơ bệnh nhân")
  // must still be able to reach Profile to create it — gating the whole app
  // here would make that flow unreachable.
  if (
    currentUser &&
    currentUser.roles.length === 1 &&
    currentUser.roles[0] === "patient" &&
    !currentPatient
  )
    return (
      <Result
        status="info"
        title="Chưa có bệnh nhân"
        subTitle="Database chưa có hồ sơ bệnh nhân thuộc phạm vi tài khoản này."
      />
    );
  // Không có currentUser nghĩa là refreshMe() đã thất bại. Với lỗi 401 rõ
  // ràng, ta đã điều hướng sang /login ở trên. Với mọi lỗi khác (mạng chập
  // chờn, backend restart, token hỏng không rõ nguyên nhân), hiển thị màn
  // hình có nút "Thử lại" thay vì Spin vô hạn — trước đây người dùng phải
  // tự xoá site storage mới thoát được vòng lặp này.
  if (!value)
    return (
      <div
        style={{ minHeight: "100vh", display: "grid", placeItems: "center" }}
      >
        <Result
          status="warning"
          title="Không kết nối được với hệ thống"
          subTitle={bootError ?? "Vui lòng thử lại."}
          extra={[
            <Button key="retry" type="primary" onClick={() => void refreshMe()}>
              Thử lại
            </Button>,
            <Button key="login" onClick={() => navigate("/login", { replace: true })}>
              Về trang đăng nhập
            </Button>,
          ]}
        />
      </div>
    );
  return (
    <AppStateContext.Provider value={value}>
      {children}
    </AppStateContext.Provider>
  );
}
