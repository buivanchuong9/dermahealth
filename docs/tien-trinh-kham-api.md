# Tiến trình khám bệnh: trạng thái và API

Đặt lịch thành công là máy chủ tạo ngay **phiếu theo dõi quá trình khám** và **mã QR** của phiếu. Không có bước duyệt hay từ chối lịch. Lễ tân quét QR để check-in, mỗi phòng quét cùng mã đó để mở phiếu, kết quả điền dần vào phiếu cho tới khi bác sĩ ký. Frontend đã viết sẵn theo tài liệu này, **chưa chạy thử với API thật**. Backend cần trả đúng tên trường.

Quy ước chung như các API hiện có: tiền tố `/api/v1`, `Authorization: Bearer`, kết quả bọc trong `{ "data": ... }`, lỗi trả `{ "message", "requestId" }` với `message` tiếng Việt (frontend hiện nguyên văn, trừ 404 và 501).

File frontend: `src/api/visit.ts`, `src/pages/visits/`, `src/domain/visitSheet.ts` (khung phiếu), `src/components/scan/QrScanner.tsx`.

## 1. Trạng thái

| Mã | Ý nghĩa |
|---|---|
| `confirmed` | Đã đặt lịch (trạng thái đầu tiên), chưa check-in |
| `cancelled` | Đã hủy |
| `no_show` | Hết ca mà chưa check-in |
| `waiting` | Đã check-in, đang trong hàng đợi của phòng |
| `in_exam` | Đang khám |
| `awaiting_sample` | Đã chỉ định xét nghiệm, chờ lấy mẫu |
| `awaiting_results` | Đã lấy mẫu, chờ kết quả |
| `results_ready` | Đủ kết quả, bệnh nhân chờ được gọi lại |
| `awaiting_signature` | Đã có chẩn đoán, chờ bác sĩ ký |
| `closed` | Đã xong (bác sĩ đã ký) |

## 2. Chuyển trạng thái

Máy chủ kiểm tra quyền và trạng thái cho **mọi** thao tác. Frontend chỉ hiện nút có trong `allowedActions`.

| Thao tác (`action`) | Từ | Sang | Ai làm | Dữ liệu gửi kèm |
|---|---|---|---|---|
| `cancel` | `confirmed`, `waiting` | `cancelled` | Bệnh nhân (trước check-in), lễ tân | `reason` |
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
| `sign_electronic` | `awaiting_signature` | `closed` | Bác sĩ | |
| `confirm_paper_signature` | `awaiting_signature` | như trên | Bác sĩ | |
| `add_addendum` | `closed` | giữ nguyên | Bác sĩ | `note` |

`medications`: `[{ name, dose, frequency, durationDays, instructions? }]`.

Phiếu đã ký thì không sửa trực tiếp, chỉ bổ sung bằng `add_addendum`.

## 3. Quy tắc máy chủ phải làm

**Thứ tự gọi** (mỗi phòng một hàng đợi):

- Xếp theo giờ hẹn, không phát số.
- Đến muộn từ 10 phút trở lên: lùi 5 vị trí. Phía sau còn dưới 5 người thì xuống cuối. Đang ở cuối thì giữ nguyên. Muộn dưới 10 phút không bị phạt.
- Chỉ phạt một lần, tính lúc check-in.
- Bệnh nhân `results_ready` được gọi ngay sau người đang khám.

**Tạo phiếu:** trong cùng giao dịch với `POST /appointments`, tạo lượt khám `confirmed`, sinh `qrCode`, chép thông tin bệnh nhân và `reason` vào phiếu, ghi một dòng `history`. Tạo phiếu lỗi thì không tạo lịch.

**Đổi lịch** (`reschedules`): giữ nguyên phiếu và `qrCode`, cập nhật giờ, bác sĩ, phòng.

**Giữ chỗ:** lịch đã đặt chiếm khung giờ ngay. `cancelled` mở lại khung giờ.

**Phòng và ca trực:** số phòng không cố định. Một phòng không có 2 bác sĩ cùng ngày cùng ca; một bác sĩ không ở 2 phòng cùng ca. Trùng thì trả 409. Phòng của lượt khám suy ra từ ca trực của bác sĩ. Bác sĩ không có ca thì không mở khung giờ đặt lịch.

**Xét nghiệm:** mỗi mẫu có `sampleCode` duy nhất, gắn với đúng lượt khám.

**Ký xong:** gửi phiếu và đơn thuốc cho bệnh nhân; phiếu vào danh sách "Chờ gợi ý" của dược sĩ (`docs/nha-thuoc-api.md`).

**Thông báo:** đặt lịch xong báo cho bác sĩ và bệnh nhân; `record_results` (đủ) báo cho bác sĩ.

### Ghép với check-in và hàng đợi cũ

Quầy tiếp đón vẫn gọi `POST /check-ins`, `/queue-tickets` như trước. Backend phải coi đó và luồng mới là **một**:

- Frontend đã bỏ màn kiosk tự check-in. `POST /check-ins` (nút "Tiếp nhận" tại quầy) và thao tác `check_in` dùng chung một xử lý: chuyển lượt khám sang `waiting`, tạo đúng **một** phiếu hàng đợi, áp quy tắc đến muộn. Gọi lần hai trên cùng lịch thì trả phiếu đã có hoặc 409, không tạo thêm.
- Lịch đã hủy hoặc vắng mặt thì không check-in được: trả 409 kèm lý do.
- `qrCode` của phiếu **độc lập** với `/appointments/{id}/check-in-tokens`. Nút "Tiếp nhận" (bệnh nhân không mang QR) vẫn thu hồi rồi phát token cũ và gọi `POST /check-ins`; việc đó không được làm hỏng `qrCode`.
- Phiếu hàng đợi giữ các trường hiện có. `peopleAhead` và thứ tự gọi phải khớp `queuePosition` của lượt khám.
- Thao tác trên phiếu cũ phải cập nhật lượt khám: `calls` và `service-starts` sang `in_exam`, `no-shows` sang `no_show`, `cancellations` sang `cancelled`. `completions` không tự đóng lượt khám: trạng thái tiếp theo do bác sĩ quyết định.
- Khách vãng lai (`/queue-tickets/walk-ins`) không có lịch hẹn nên chưa thuộc tiến trình này.

### Quyền và dữ liệu cần chuẩn bị

- Các API mới kiểm tra theo vai trò (cột "Ai làm" ở mục 2), chưa có mã quyền riêng. "Điều dưỡng, kỹ thuật viên" là `nurse`, `lab_technician`; dược sĩ (`pharmacist`) không dùng các API ở đây; lễ tân là `receptionist`; quản trị y tế và quản trị cấp cao là `medical_administrator`, `super_administrator`.
- Mã quyền của các màn hình cũ (lịch hẹn, tiếp đón, check-in, hàng đợi) theo `docs/api-phan-quyen.md`.
- Cần có sẵn: tài khoản cho từng vai trò, phòng khám, ca trực của bác sĩ.
### Mã QR của phiếu

- Một mã cho mỗi lượt khám, dùng cho check-in và mọi phòng, quét được nhiều lần.
- Là chuỗi ngẫu nhiên khó đoán (ví dụ `DHV1.<ít nhất 128 bit>`), **không** chứa thông tin bệnh nhân.
- Chỉ dùng để tìm phiếu. Quét mã không cấp thêm quyền: người quét vẫn phải đăng nhập.
- `cancelled`, `no_show` thì `qrCode` trả `null` và quét mã cũ trả 409. `closed` vẫn quét để xem được.
- Chỉ trả `qrCode` cho bệnh nhân của lượt khám và lễ tân; vai trò khác nhận `null`.

### Lưu trữ (bắt buộc)

Mọi dữ liệu của phiếu phải nằm trong cơ sở dữ liệu, không giữ trong bộ nhớ hay cache tạm của máy chủ. Khởi động lại máy chủ, đổi máy hay đăng nhập lại vẫn phải thấy nguyên phiếu. Frontend không tự lưu gì.

| Dữ liệu | Yêu cầu |
|---|---|
| Lượt khám | Một dòng cho mỗi lịch hẹn (`appointmentId` duy nhất): trạng thái, `version`, `visitReason`, nhận định, chẩn đoán, dặn dò, giờ check-in, số phút muộn |
| `qrCode` | Lưu cùng lượt khám, có ràng buộc duy nhất. Phải **đọc lại được nguyên văn** (không chỉ lưu bản băm) vì bệnh nhân mở lại phiếu vẫn thấy đúng mã cũ. Nên mã hóa khi lưu |
| Thông tin bệnh nhân | Bản chụp tại lúc tạo phiếu, hồ sơ đổi về sau không làm đổi phiếu đã ký |
| Xét nghiệm, đơn thuốc | Bảng con của lượt khám |
| Chữ ký, bổ sung, `history` | Chỉ thêm, không sửa, không xóa |
| Tệp đính kèm | Tệp nằm ở kho lưu trữ bền, cơ sở dữ liệu giữ đường dẫn và thông tin tệp |

Mỗi thao tác ghi trạng thái, dữ liệu và `history` trong cùng một giao dịch.

**Cách nghiệm thu:** đặt một lịch, ghi lại `qrCode`; khởi động lại máy chủ; đăng nhập ở máy khác, `GET /visits/{appointmentId}` phải trả đúng `qrCode` và dữ liệu cũ, quét mã đó vẫn mở được phiếu.

## 4. API cần tạo

### Lượt khám

| API | Ghi chú |
|---|---|
| `GET /visits?date=YYYY-MM-DD&status=` | Trả `VisitSummary[]`. Máy chủ tự lọc theo người gọi: bác sĩ chỉ thấy lượt của mình. Sắp theo thứ tự gọi. |
| `GET /visits/{appointmentId}` | Trả `VisitDetail`. Bệnh nhân chỉ xem được lượt của mình. |
| `POST /visit-scans` | **Mới.** Body `{ code }`. Trả `VisitDetail` của người gọi, không đổi dữ liệu. Chỉ nhân viên. Mã sai: 404 hoặc 409 kèm `message`. |
| `POST /visits/{appointmentId}/actions` | Body `{ action, version, ...dữ liệu }`. Trả `VisitDetail` mới. `version` cũ thì trả 409. Có header `Idempotency-Key`. |
| `POST /visits/{appointmentId}/attachments` | `multipart/form-data`: `kind` = `photo` hoặc `signed_scan`, `file`. Trả `VisitDetail`. |
| `GET /visits/{appointmentId}/events` | **Mới.** Luồng SSE báo phiếu thay đổi, xem bên dưới. |

### Cập nhật trực tiếp: `GET /visits/{appointmentId}/events`

Trang Tiến trình khám của bệnh nhân giữ một kết nối này thay cho việc gọi lại phiếu 5 giây một lần. Cùng kiểu với `/events` của chat.

- Quyền như `GET /visits/{appointmentId}`. Token gửi ở header `Authorization`.
- Trả `200`, `Content-Type: text/event-stream`, không đệm ở proxy, giữ kết nối mở.
- Mỗi khi phiếu đổi (trạng thái, nội dung, tệp đính kèm, `queuePosition`, gợi ý sản phẩm, đơn hàng), gửi đúng một khối `data: {"type":"changed"}` kết thúc bằng hai dấu xuống dòng. Không gửi dữ liệu phiếu: frontend tự gọi lại `GET`.
- Gửi dòng giữ kết nối (`: ping`) định kỳ để proxy không cắt.
- Chưa làm API này thì trả `404`: frontend tự quay về làm mới định kỳ.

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
  "qrCode": "DHV1.…",
  "patient": {
    "code": "BN-000123",
    "dateOfBirth": "1995-03-20",
    "gender": "female",
    "phone": "0901234567",
    "address": "12 Lê Lợi, Quận 1, TP.HCM",
    "nationalId": "001…",
    "insuranceNumber": "DN4…",
    "insuranceValidUntil": "31/12/2026",
    "allergies": ["Penicillin"],
    "chronicConditions": [],
    "currentMedications": []
  },
  "visitReason": "Nổi mẩn đỏ 3 ngày",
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

`gender` là `male`, `female`, `other`. `patient.dateOfBirth`, `gender`, `phone`, `address`, `nationalId`, `insuranceNumber`, `insuranceValidUntil`, `visitReason` được phép `null`. `insuranceValidUntil` hiện nguyên văn. Chỉ trả cho người có quyền xem lượt khám đó.

**Quét để check-in:** lễ tân quét thì frontend gọi `POST /visit-scans`, hiện thông tin lượt khám. Lễ tân bấm "Tiếp nhận" thì mới gọi `check_in`. Nút hiện với mọi lượt `confirmed`, kể cả khi khách đến sớm, nên máy chủ phải cho lễ tân check-in sớm; trường hợp từ chối (sai quyền, sai ngày) thì trả 403 hoặc 409 kèm `message`.

**Khung "Quá trình khám"** frontend tự dựng từ các trường trên, không cần API riêng. Để hiện đúng người và giờ từng bước, `history` phải ghi **mỗi lần** chuyển trạng thái (`waiting`, `in_exam`, `awaiting_sample`, `awaiting_results`, `results_ready`, `awaiting_signature`), và `by` là tên hiển thị.

`signature` là `null` khi chưa ký. `allowedActions` tính theo cả trạng thái **và** người gọi. `confirm_paper_signature` dùng được dù chưa tải bản scan.

### Phòng và ca trực

| API | Body / trả về |
|---|---|
| `GET /clinic-rooms` | `[{ id, clinicLocationId, name, active }]` |
| `POST /clinic-rooms` | `{ clinicLocationId, name }` (frontend tự điền cơ sở duy nhất) |
| `PATCH /clinic-rooms/{id}` | `{ name?, active? }` |
| `GET /room-shifts?date=` | `[{ id, roomId, practitionerId, practitionerName, date, shift }]` |
| `POST /room-shifts` | `{ roomId, practitionerId, date, shift }`, `shift` = `morning`, `afternoon`, `evening` |
| `DELETE /room-shifts/{id}` | 204 |

Chỉ quản trị y tế và quản trị cấp cao được thêm, sửa, xóa.

### Sửa API lịch hẹn đang có

- `POST /appointments` nhận thêm `reason` (chuỗi, không bắt buộc, tối đa 500 ký tự), tạo lịch `upcoming` kèm phiếu và `qrCode`.
- Bỏ hai trạng thái `pending`, `rejected`. Lịch cũ đang `pending` thì chuyển thành `upcoming` và tạo phiếu bù.
- Các trạng thái từ `confirmed` đến `awaiting_signature` ứng với `upcoming`; `closed` ứng với `done`; `no_show` ứng với `missed`.

## 5. Chưa quyết, chưa làm

Frontend chưa có (làm API cũng chưa dùng được):

- Xem ảnh bệnh ngay trên phiếu: mới chỉ tải về.
- Quét bằng webcam cần trang mở qua https (hoặc localhost).

Chưa quyết về nghiệp vụ:

- **Thu tiền khám và xét nghiệm:** chưa có trong luồng.
- **Bác sĩ nghỉ đột xuất:** đổi bác sĩ hay hủy lịch.
- **Giờ của từng ca** (sáng, chiều, tối).
- **Khách vãng lai** lấy số tại cơ sở: có đưa vào tiến trình khám không.
