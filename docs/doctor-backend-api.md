# Vai trò Bác sĩ — hợp đồng API cho Backend

Tài liệu này mô tả những gì **giao diện bác sĩ** cần, cái nào **đã có API**, cái nào **chưa có** (cần backend tạo), cùng cấu trúc dữ liệu và cách giao diện hiển thị.
Mọi API dưới `/api/v1`, xác thực `Authorization: Bearer`, bọc kết quả trong `{ "data": ... }` (client tự bóc `data`). Lỗi trả `{ "message": string, "requestId": string }`.

---

## 1. Phạm vi chức năng của bác sĩ (UI đã giới hạn)

Giao diện chỉ cho bác sĩ vào các mục sau (hằng `DOCTOR_MODULE_PERMISSIONS` trong `src/domain/core/permission.ts`). Mọi module khác bị chặn dù ma trận quyền có cấp.

| Mục menu / trang | Route | Mã quyền module |
|---|---|---|
| Tổng quan bác sĩ | `/app/dashboard` | `module.dashboard.view` |
| Danh sách bệnh nhân | `/app/patients` | (không mã, chỉ theo vai trò) |
| Xem xét & Chẩn đoán | `/app/doctor-review` | `module.doctor_review.access` |
| Bàn làm việc lâm sàng / Bệnh án | `/app/patients/:id/clinical-workspace` | `module.records.access` |
| Gọi số & điều phối | `/app/clinic-queue` | `module.queue.access` |
| Lịch làm việc | `/app/practitioner-schedule` | `module.practitioner_schedule.access` |
| Hồ sơ / Cài đặt / Hỗ trợ | `/app/profile`, `/app/settings`, `/app/support` | `module.profile.access`, `module.settings.access`, `module.support.access` |

Không còn cho bác sĩ: Tiến trình khám bệnh (journey), Hàng đợi công việc (work-queue), Chăm sóc sau khám, Lịch hẹn (lễ tân), Đơn thuốc/Báo cáo/Theo dõi tiến triển/Phân tích AI (của bệnh nhân), Owner, Nhân sự.

### Quyền backend cần seed cho vai trò `doctor`
Module (khớp bảng trên): `module.dashboard.view`, `module.doctor_review.access`, `module.queue.access`, `module.practitioner_schedule.access`, `module.records.access`, `module.profile.access`, `module.settings.access`, `module.support.access`.

Hành động: `patient.read.assigned`, `patient.write.clinical`, `queue.view`, `queue.call`, `encounter.create`, `encounter.transition`, `encounter.close`, `diagnosis.create`, `clinical_order.create`, `clinical_plan.approve`, `record.sign`, `break_glass.request`.
**Không** cấp cho bác sĩ: `owner.*`, `user.*`, `clinic.manage`, `feature_flag.toggle`, `audit.*`, `dangerous_action.*`, `security.*`, `directory.export_bulk`, `membership.revoke_bulk`, `workflow_template.*`.

---

## 2. API đã có và giao diện bác sĩ đang dùng

| Mục đích | Endpoint |
|---|---|
| Danh tính, vai trò | `GET /me` |
| Danh sách / tìm bệnh nhân | `GET /patients?page&limit&search` |
| Lượt khám | `GET /encounters`, `GET /encounters/:id`, `GET /encounters/:id/events`, `POST /encounters/:id/transitions`, `POST /encounters/:id/closures` |
| Hàng đợi | `GET /queue-tickets`, `GET /queue-stations`, thao tác gọi/hoàn thành/vắng mặt |
| Đánh giá AI, review, chẩn đoán | `submitAssessmentReview`, `GET/POST /encounters/:id/diagnoses`, `POST` revise chẩn đoán |
| Kế hoạch điều trị | `GET/POST /encounters/:id/clinical-plan`, revisions |
| Kê đơn | `GET/POST /encounters/:id/prescriptions` |
| Bệnh án trọn đời, so sánh tổn thương | `getLifetimeMedicalRecord`, các API DermaTimeline |
| Lịch bác sĩ | API trong `PractitionerSchedule` |
| Danh sách bác sĩ (tên) | `GET /practitioners` |

---

## 3. API **chưa có** — backend cần tạo

Hiện giao diện đang **tự tính phía client** từ dữ liệu toàn tổ chức. Cách này lộ dữ liệu thừa, chậm khi nhiều lượt khám, và không lọc được "của tôi". Cần các API sau.

### 3.1 `GET /doctors/me/dashboard` — Tổng quan bác sĩ

Hiện tại: client gọi `GET /encounters` (tất cả), lọc theo `currentDoctorId` hoặc chưa gán, rồi gom trạng thái.

Quyền: `module.dashboard.view` + vai trò `doctor`. Chỉ trả dữ liệu của chính bác sĩ gọi (lấy từ token), không nhận `doctorId` từ client.

Query: `date` (ISO `YYYY-MM-DD`, mặc định hôm nay theo múi giờ cơ sở), `clinicLocationId` (tùy chọn).

Response:
```json
{
  "date": "2026-12-01",
  "counts": {
    "awaitingReview": 3,
    "awaitingResults": 2,
    "awaitingSignature": 1,
    "appointmentsToday": 6
  },
  "awaitingReview": [ EncounterSummary ],
  "awaitingResults": [ EncounterSummary ],
  "awaitingSignature": [ EncounterSummary ],
  "appointmentsToday": [ AppointmentSummary ]
}
```
`EncounterSummary`:
```json
{
  "id": "ENC-1001",
  "patientId": "PT-1003",
  "patientName": "Bùi Văn Chương",
  "patientCode": "PT-1003",
  "status": "checked_in",
  "type": "standard | emergency | follow_up | remote",
  "department": "Da liễu",
  "room": "P.204",
  "queueNumber": 12,
  "hasAiAssessment": true,
  "aiReviewPending": true,
  "waitingMinutes": 18,
  "updatedAt": "2026-12-01T07:31:00Z"
}
```
`AppointmentSummary`: `{ id, patientId, patientName, time ("HH:mm"), startAt, endAt, mode ("video"|"in_person"), department, encounterId|null, status }`.

Nhóm trạng thái (backend là nguồn đúng, giao diện hiện dùng tạm):
- `awaitingReview` = `checked_in`, `ai_assessed`, `under_doctor_review`
- `awaitingResults` = `awaiting_results`, `results_complete`
- `awaitingSignature` = `final_review`, `discharge_ready`

Sắp xếp: `awaitingReview` theo `queueNumber` tăng dần rồi `updatedAt`; ca `emergency` luôn lên đầu.

Hiển thị: 4 ô số (counts) + 3 bảng ca + bảng lịch hẹn. Mỗi dòng ca có nút **Khám / chẩn đoán** (`/app/doctor-review?encounterId=`) và **Bệnh án** (`/app/patients/:patientId/clinical-workspace`). Dòng `emergency` tô nhãn đỏ; `waitingMinutes > 30` tô cảnh báo.

### 3.2 `GET /doctors/me/patients` — Bệnh nhân của tôi

Hiện tại: `GET /patients` (toàn tổ chức) và lọc/tìm trên client; chưa có khái niệm "bệnh nhân của tôi".

Query: `search` (tên / mã / số điện thoại, không phân biệt hoa thường và dấu), `scope` = `mine` (mặc định: bác sĩ phụ trách hoặc từng khám) | `organization` (cần `patient.read.organization`), `page` (≥1), `limit` (≤100), `sort` = `lastEncounterAt:desc` (mặc định) | `name:asc`.

Response:
```json
{
  "items": [
    {
      "id": "PT-1003",
      "code": "PT-1003",
      "name": "Bùi Văn Chương",
      "avatarUrl": null,
      "gender": "male",
      "dob": "1990-05-12",
      "phone": "09xxxxxxxx",
      "lastEncounterAt": "2026-12-01T07:31:00Z",
      "lastEncounterId": "ENC-1001",
      "lastEncounterStatus": "closed",
      "activeEncounterId": "ENC-1020",
      "primaryDoctorId": "U-0002",
      "openAlerts": 0
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 134
}
```
Che số điện thoại theo chính sách nếu bác sĩ không có quyền xem đầy đủ. Mọi lần mở danh sách ghi audit ở mức `info`.

Hiển thị: bảng (Bệnh nhân + mã, Giới tính, Ngày sinh, Điện thoại, Lần khám gần nhất), ô tìm kiếm có debounce 250ms, phân trang phía server, nút **Mở bệnh án** và **Khám** (nếu `activeEncounterId` có giá trị thì dẫn thẳng `/app/doctor-review?encounterId=`).

### 3.3 `GET /doctors/me/appointments` — Lịch hẹn của bác sĩ

Hiện tại: `GET /appointments` rồi lọc `doctorId` và `date` trên client (lễ tân dùng chung endpoint).

Query: `date` hoặc `from`+`to`, `status` (`upcoming|done|cancelled|missed`), `page`, `limit`.
Response: danh sách `AppointmentSummary` như 3.1, kèm `patient: { id, name, code }` và `checkedIn: boolean`.
Hiển thị: bảng "Lịch hẹn hôm nay" sắp theo giờ; nút **Bệnh án**.

### 3.4 `GET /patients/:patientId/clinical-summary` — Tóm tắt trước khi khám (đề xuất)

Hiện tại bác sĩ phải mở nhiều tab để biết dị ứng, thuốc đang dùng, chẩn đoán gần nhất. Cần một API gọn:
```json
{
  "patientId": "PT-1003",
  "allergies": [{ "substance": "Penicillin", "severity": "high", "recordedAt": "..." }],
  "activeMedications": [{ "name": "...", "dose": "...", "startedAt": "..." }],
  "lastDiagnosis": { "id": "...", "name": "...", "code": "L40.0", "confirmedAt": "..." },
  "lastEncounters": [ { "id": "...", "createdAt": "...", "status": "...", "department": "..." } ],
  "activeLesions": 2,
  "pendingAiReviews": 1
}
```
Quyền `patient.read.assigned` (hoặc `break_glass` hợp lệ). Hiển thị: thanh tóm tắt cố định trên cùng bàn làm việc lâm sàng; dị ứng mức `high` tô đỏ.

---

## 4. Quy tắc chung cho các API mới

- Phạm vi dữ liệu lấy từ **token** (bác sĩ, cơ sở); không tin `doctorId` do client gửi.
- Trả `403` nếu vai trò hiện tại không phải bác sĩ; `404` thay vì `403` khi bệnh nhân ngoài phạm vi phụ trách (không lộ sự tồn tại).
- Thời gian ISO-8601 UTC; ngày theo múi giờ cơ sở khám.
- Phân trang chuẩn `{ items, page, limit, total }`.
- Có `ETag`/`If-None-Match` cho dashboard để client làm mới nhẹ (giao diện làm mới 15–30 giây).
- Thu hồi / cấp quyền trong ma trận có hiệu lực ngay ở lần gọi kế tiếp; giao diện tải lại ma trận mỗi lần đổi vai trò.
