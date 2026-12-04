# Tiến trình khám bệnh: trạng thái và API

Tiến trình khám bắt đầu từ lịch hẹn. Frontend đã viết sẵn theo tài liệu này, **chưa chạy thử với API thật**. Backend cần trả đúng tên trường.

Quy ước chung như các API hiện có: tiền tố `/api/v1`, `Authorization: Bearer`, kết quả bọc trong `{ "data": ... }`, lỗi trả `{ "message", "requestId" }` với `message` tiếng Việt (frontend hiện nguyên văn, trừ 404 và 501).

File frontend: `src/api/visit.ts`, `src/pages/visits/`.

## 1. Trạng thái

| Mã | Ý nghĩa |
|---|---|
| `pending_approval` | Bệnh nhân đã đặt, chờ lễ tân duyệt |
| `rejected` | Lễ tân từ chối (kèm lý do) |
| `confirmed` | Đã xác nhận, báo cho bác sĩ |
| `cancelled` | Đã hủy |
| `no_show` | Hết ca mà chưa check-in |
| `waiting` | Đã check-in, đang trong hàng đợi của phòng |
| `in_exam` | Đang khám |
| `awaiting_sample` | Đã chỉ định xét nghiệm, chờ lấy mẫu |
| `awaiting_results` | Đã lấy mẫu, chờ kết quả |
| `results_ready` | Đủ kết quả, bệnh nhân chờ được gọi lại |
| `awaiting_signature` | Đã có chẩn đoán, chờ bác sĩ ký |
| `awaiting_pharmacy` | Đã ký, có đơn thuốc, chờ mua thuốc |
| `closed` | Hoàn tất |

## 2. Chuyển trạng thái

Máy chủ kiểm tra quyền và trạng thái cho **mọi** thao tác. Frontend chỉ hiện nút có trong `allowedActions`.

| Thao tác (`action`) | Từ | Sang | Ai làm | Dữ liệu gửi kèm |
|---|---|---|---|---|
| `approve` | `pending_approval` | `confirmed` | Lễ tân | |
| `reject` | `pending_approval` | `rejected` | Lễ tân | `reason` |
| `cancel` | `pending_approval`, `confirmed`, `waiting` | `cancelled` | Bệnh nhân (trước check-in), lễ tân | `reason` |
| `check_in` | `confirmed` | `waiting` | Lễ tân | |
| `mark_no_show` | `confirmed` | `no_show` | Lễ tân, hoặc hệ thống khi hết ca | |
| `call` | `waiting`, `results_ready` | `in_exam` | Bác sĩ của lượt khám | |
| `save_preliminary` | `in_exam` | giữ nguyên | Bác sĩ | `note` |
| `request_tests` | `in_exam` | `awaiting_sample` | Bác sĩ | `tests`: mảng tên xét nghiệm |
| `collect_sample` | `awaiting_sample` | `awaiting_results` | Điều dưỡng, kỹ thuật viên | |
| `reject_sample` | `awaiting_results` | `awaiting_sample` | Kỹ thuật viên | `testId`, `reason` |
| `record_results` | `awaiting_results` | `results_ready` khi đủ mọi kết quả, chưa đủ thì giữ nguyên | Kỹ thuật viên | `results`: `[{testId, result}]` |
| `submit_conclusion` | `in_exam` | `awaiting_signature` | Bác sĩ | `diagnosis`, `advice?`, `medications` (có thể rỗng) |
| `return_to_exam` | `awaiting_signature` | `in_exam` | Bác sĩ | |
| `sign_electronic` | `awaiting_signature` | `awaiting_pharmacy` nếu có thuốc, không thì `closed` | Bác sĩ | |
| `confirm_paper_signature` | `awaiting_signature` | như trên | Bác sĩ | |
| `dispense` | `awaiting_pharmacy` | `closed` | Dược sĩ (đã thu tiền thuốc) | |
| `close_without_purchase` | `awaiting_pharmacy` | `closed` | Dược sĩ, lễ tân | |
| `add_addendum` | `awaiting_pharmacy`, `closed` | giữ nguyên | Bác sĩ | `note` |

`medications`: `[{ name, dose, frequency, durationDays, instructions? }]`.

Phiếu đã ký thì không sửa trực tiếp, chỉ bổ sung bằng `add_addendum`.

## 3. Quy tắc máy chủ phải làm

**Thứ tự gọi** (mỗi phòng một hàng đợi):

- Xếp theo giờ hẹn, không phát số.
- Đến muộn từ 10 phút trở lên: lùi 5 vị trí. Phía sau còn dưới 5 người thì xuống cuối. Đang ở cuối thì giữ nguyên. Muộn dưới 10 phút không bị phạt.
- Chỉ phạt một lần, tính lúc check-in.
- Bệnh nhân `results_ready` được gọi ngay sau người đang khám.

**Giữ chỗ:** lịch `pending_approval` đã chiếm khung giờ. `rejected`, `cancelled` mở lại khung giờ.

**Phòng và ca trực:** số phòng không cố định. Một phòng không có 2 bác sĩ cùng ngày cùng ca; một bác sĩ không ở 2 phòng cùng ca. Trùng thì trả 409. Phòng của lượt khám suy ra từ ca trực của bác sĩ. Bác sĩ không có ca thì không mở khung giờ đặt lịch.

**Xét nghiệm:** mỗi mẫu có `sampleCode` duy nhất, gắn với đúng lượt khám.

**Ký xong:** gửi phiếu và đơn thuốc cho bệnh nhân, đơn thuốc cho hiệu thuốc.

**Thông báo:** `approve` báo cho bác sĩ và bệnh nhân; `reject` báo cho bệnh nhân; `record_results` (đủ) báo cho bác sĩ.

### Ghép với check-in QR và kiosk cũ

Giao diện cũ vẫn gọi `POST /check-ins`, `/queue-tickets` như trước. Backend phải coi đó và luồng mới là **một**:

- `POST /check-ins` (QR, kiosk) và thao tác `check_in` dùng chung một xử lý: chuyển lượt khám sang `waiting`, tạo đúng **một** phiếu hàng đợi, áp quy tắc đến muộn. Gọi lần hai trên cùng lịch thì trả phiếu đã có hoặc 409, không tạo thêm.
- Lịch chưa `confirmed` (còn chờ duyệt, bị từ chối, đã hủy) thì không phát QR và không check-in được: trả 409 kèm lý do.
- Phiếu hàng đợi giữ các trường hiện có. `peopleAhead` và thứ tự gọi phải khớp `queuePosition` của lượt khám.
- Thao tác trên phiếu cũ phải cập nhật lượt khám: `calls` và `service-starts` sang `in_exam`, `no-shows` sang `no_show`, `cancellations` sang `cancelled`. `completions` không tự đóng lượt khám: trạng thái tiếp theo do bác sĩ quyết định.
- Khách vãng lai (`/queue-tickets/walk-ins`) không có lịch hẹn nên chưa thuộc tiến trình này.

### Quyền và dữ liệu cần chuẩn bị

- Các API mới kiểm tra theo vai trò (cột "Ai làm" ở mục 2), chưa có mã quyền riêng. "Điều dưỡng, kỹ thuật viên, dược sĩ" là `nurse`, `lab_technician`, `pharmacist`; lễ tân là `receptionist`; quản trị y tế và quản trị cấp cao là `medical_administrator`, `super_administrator`.
- Mã quyền của các màn hình cũ (lịch hẹn, tiếp đón, check-in, hàng đợi) theo `docs/api-phan-quyen.md`.
- Cần có sẵn: tài khoản cho từng vai trò, phòng khám, ca trực của bác sĩ.
- `GET /appointments` phải trả cho lễ tân mọi lịch của cơ sở, gồm cả lịch `pending`: mục "Chờ duyệt" ở trang Tiếp đón lấy từ đây. Duyệt và từ chối đi qua `GET /visits/{appointmentId}` rồi `POST .../actions`, nên hai API này phải chạy được ngay khi lịch còn `pending`.

## 4. API cần tạo

### Lượt khám

| API | Ghi chú |
|---|---|
| `GET /visits?date=YYYY-MM-DD&status=` | Trả `VisitSummary[]`. Máy chủ tự lọc theo người gọi: bác sĩ chỉ thấy lượt của mình. Sắp theo thứ tự gọi. |
| `GET /visits/{appointmentId}` | Trả `VisitDetail`. Bệnh nhân chỉ xem được lượt của mình. |
| `POST /visits/{appointmentId}/actions` | Body `{ action, version, ...dữ liệu }`. Trả `VisitDetail` mới. `version` cũ thì trả 409. Có header `Idempotency-Key`. |
| `POST /visits/{appointmentId}/attachments` | `multipart/form-data`: `kind` = `photo` hoặc `signed_scan`, `file`. Trả `VisitDetail`. |

`VisitSummary`:

```json
{
  "appointmentId": "…",
  "encounterId": null,
  "status": "waiting",
  "patientName": "…",
  "doctorName": "…",
  "roomName": "P.201",
  "startAt": "2026-12-04T08:30:00+07:00",
  "queuePosition": 2,
  "lateMinutes": 12,
  "version": 4
}
```

`VisitDetail` là `VisitSummary` cộng thêm (mảng rỗng thì trả `[]`, không bỏ trường):

```json
{
  "allowedActions": ["call"],
  "reason": null,
  "preliminaryNote": null,
  "tests": [{ "id": "…", "name": "Soi nấm", "sampleCode": "XN-001", "result": null, "rejectedReason": null }],
  "diagnosis": null,
  "advice": null,
  "medications": [],
  "attachments": [{ "id": "…", "kind": "photo", "fileName": "da.jpg", "url": "/api/v1/…", "uploadedAt": "…" }],
  "signature": { "method": "electronic", "signedBy": "BS. …", "signedAt": "…" },
  "addenda": [{ "text": "…", "by": "…", "at": "…" }],
  "history": [{ "status": "confirmed", "by": "…", "at": "…", "note": null }]
}
```

`signature` là `null` khi chưa ký. `allowedActions` tính theo cả trạng thái **và** người gọi. `confirm_paper_signature` dùng được dù chưa tải bản scan.

### Phòng và ca trực

| API | Body / trả về |
|---|---|
| `GET /clinic-rooms` | `[{ id, clinicLocationId, name, active }]` |
| `POST /clinic-rooms` | `{ clinicLocationId, name }` |
| `PATCH /clinic-rooms/{id}` | `{ name?, active? }` |
| `GET /room-shifts?date=` | `[{ id, roomId, practitionerId, practitionerName, date, shift }]` |
| `POST /room-shifts` | `{ roomId, practitionerId, date, shift }`, `shift` = `morning`, `afternoon`, `evening` |
| `DELETE /room-shifts/{id}` | 204 |

Chỉ quản trị y tế và quản trị cấp cao được thêm, sửa, xóa.

### Sửa API lịch hẹn đang có

- `status` của lịch hẹn thêm `pending` (ứng với `pending_approval`) và `rejected`.
- `POST /appointments` tạo lịch ở trạng thái `pending`.
- Các trạng thái từ `confirmed` đến `awaiting_pharmacy` ứng với `upcoming`; `closed` ứng với `done`; `no_show` ứng với `missed`.

## 5. Chưa quyết, chưa làm

Frontend chưa có (làm API cũng chưa dùng được):

- Màn hình riêng cho hiệu thuốc: dược sĩ đang dùng trang "Lượt khám trong ngày".
- Xem ảnh bệnh ngay trên phiếu: mới chỉ tải về.

Chưa quyết về nghiệp vụ:

- **Thu tiền khám và xét nghiệm:** chưa có trong luồng.
- **Đổi lịch** sau khi đã duyệt có cần duyệt lại không.
- **Bác sĩ nghỉ đột xuất:** đổi bác sĩ hay hủy lịch.
- **Giờ của từng ca** (sáng, chiều, tối).
- **Khách vãng lai** lấy số tại cơ sở: có đưa vào tiến trình khám không.
