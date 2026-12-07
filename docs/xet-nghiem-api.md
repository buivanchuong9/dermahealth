# Phòng xét nghiệm: phiếu xét nghiệm và API

Luồng: bác sĩ bấm "Chỉ định xét nghiệm" trên phiếu khám → máy chủ **lưu một phiếu xét nghiệm vào cơ sở dữ liệu** kèm trạng thái → phiếu **tự hiện** trong danh sách của phòng xét nghiệm → kỹ thuật viên quét QR phiếu khám của bệnh nhân (kèm mẫu) để mở phiếu → **tiếp nhận mẫu** → **xử lý** → **trả kết quả** kèm phiếu kết quả → kết quả quay về phiếu khám của bác sĩ.

Frontend đã viết sẵn theo tài liệu này, **chưa chạy thử với API thật**: cho tới khi backend làm xong mục 4, màn phòng xét nghiệm sẽ hiện khung đỏ "Không tải được phiếu xét nghiệm". Backend cần trả đúng tên trường.

Quy ước chung như các API hiện có: tiền tố `/api/v1`, `Authorization: Bearer`, kết quả bọc trong `{ "data": ... }`, lỗi trả `{ "message", "requestId" }` với `message` tiếng Việt (frontend hiện nguyên văn, trừ 404 và 501). Lưu trữ và giao dịch theo `docs/tien-trinh-kham-api.md`.

File frontend: `src/api/labWork.ts`, `src/pages/lab/` (`LabWorklist.tsx`, `LabOrderModal.tsx`, `labMeta.ts`), menu "Phòng xét nghiệm" trong `src/portals/admin/navigation.ts`, route `/app/lab`.

## 1. Vai trò và đăng nhập

Không thêm vai trò mới: `lab_technician` (KTV xét nghiệm) đã có. Đăng nhập cùng cổng admin.

- `lab_technician` **chỉ còn** màn Phòng xét nghiệm (`screen.lab`), cùng hồ sơ cá nhân, cài đặt, hỗ trợ. Không còn tổng quan, khám bệnh, bệnh án, quy trình. Đăng nhập xong vào thẳng `/app/lab`. Vai trò khác không bị đổi quyền. `medical_administrator`, `super_administrator` cũng xem được màn này.
- Backend: mọi API ở mục 4 chỉ cho `lab_technician`, `medical_administrator`, `super_administrator`. Vai trò khác nhận 403. KTV **không** cần quyền xem phiếu khám (`GET /visits`).
- Chưa gắn mã quyền riêng. Muốn quản trị cấp cao thu hồi được: backend thêm mã `module.lab.access` vào danh mục quyền, cấp sẵn cho `lab_technician`, rồi báo frontend gắn `permissions: ['module.lab.access']` vào menu và route. Gắn trước khi backend cấp thì KTV bị chặn "Không có quyền truy cập".

## 2. Phiếu xét nghiệm và trạng thái

Một lần bác sĩ chỉ định (`request_tests`) tạo **một phiếu xét nghiệm**, chứa mọi xét nghiệm của lần đó. Bác sĩ chỉ định thêm lần nữa trong cùng lượt khám thì tạo phiếu mới.

| Mã | Hiện ra | Ý nghĩa |
|---|---|---|
| `pending` | Chờ tiếp nhận | Bác sĩ vừa chỉ định, mẫu chưa tới hoặc chưa được nhận |
| `received` | Đã tiếp nhận | KTV đã quét phiếu và nhận mẫu |
| `processing` | Đang xử lý | Đang làm xét nghiệm |
| `completed` | Đã trả kết quả | Đã có kết quả cho mọi xét nghiệm, đã gửi bác sĩ |

| Thao tác (`action`) | Từ | Sang | Dữ liệu gửi kèm |
|---|---|---|---|
| `receive` | `pending` | `received` | |
| `start_processing` | `received` | `processing` | |
| `return_results` | `processing` | `completed` | `results: [{ testId, result }]`, đủ **mọi** xét nghiệm của phiếu |

Trả kết quả **một lần cho cả phiếu**. `result` là chuỗi, không rỗng, tối đa 500 ký tự. Phiếu đã `completed` không sửa trực tiếp (sửa kết quả chưa làm, xem mục 7).

## 3. Quan hệ với phiếu khám

Phiếu xét nghiệm và phiếu khám (`docs/tien-trinh-kham-api.md`) phải đồng bộ trong **cùng một giao dịch**:

| Sự kiện | Phiếu khám |
|---|---|
| Bác sĩ `request_tests` | Tạo phiếu xét nghiệm `pending` (mỗi xét nghiệm có `id`, `name`). Lượt khám `awaiting_sample` như cũ |
| `receive` | Khi mọi phiếu xét nghiệm của lượt đã tiếp nhận thì lượt chuyển `awaiting_results`. `history` ghi tên KTV |
| `return_results` | Ghi `result` vào đúng `tests[]` của lượt (khớp `testId`). Khi mọi phiếu xét nghiệm của lượt đã `completed` thì lượt chuyển `results_ready`, báo bác sĩ. `history` ghi tên KTV |
| Tệp phiếu kết quả | Nằm trong `attachments` của `VisitDetail` với `kind = lab_result`, bác sĩ của lượt xem và tải được |

`VisitDetail.attachments[].kind` thêm giá trị `lab_result` (hiện "Phiếu xét nghiệm" trên phiếu của bác sĩ). Các thao tác cũ `collect_sample`, `reject_sample`, `record_results` trên `POST /visits/{id}/actions` giữ để tương thích, phải đi qua cùng xử lý với API mới.

## 4. API cần tạo

| API | Ghi chú |
|---|---|
| `GET /lab/orders?date=YYYY-MM-DD` | Trả `LabOrder[]`: **mọi phiếu chưa xong** (`pending`, `received`, `processing`, bất kể ngày) **cộng** phiếu `completed` có `completedAt` trong ngày `date`. Xếp phiếu cũ trước. Một lần gọi, không phân trang (frontend làm mới mỗi 10 giây). |
| `POST /lab/order-scans` | Body `{ code }`: nội dung QR của **phiếu khám** (`qrCode` ở `docs/tien-trinh-kham-api.md`). Trả `LabOrder` của lượt khám đó, không đổi dữ liệu. Lượt có nhiều phiếu thì trả phiếu **chưa xong, cũ nhất**; mọi phiếu đã xong thì trả phiếu mới nhất. Mã sai: 404 kèm `message`. Lượt khám chưa có chỉ định xét nghiệm: 409 kèm `message` "Lượt khám này chưa có chỉ định xét nghiệm." Quét mã không cấp thêm quyền. |
| `POST /lab/orders/{id}/actions` | Body `{ action, version, ...dữ liệu }` (mục 2). Trả `LabOrder` mới. `version` cũ thì 409. Thao tác không hợp lệ với trạng thái hiện tại thì 409 kèm `message`. Có header `Idempotency-Key`. |
| `POST /lab/orders/{id}/attachments` | `multipart/form-data`, trường `file` (PDF, JPG, PNG, tối đa 10 MB, tối đa 5 tệp mỗi phiếu). Chỉ khi phiếu `processing`. Trả `LabOrder` mới (`version` tăng). Frontend tải tệp lên **trước** rồi mới gọi `return_results`, nên tệp chưa trả kết quả vẫn giữ trên phiếu. |

`LabOrder`:

```json
{
  "id": "…",
  "appointmentId": "…",
  "status": "pending",
  "patientName": "…",
  "patientCode": "BN-000123",
  "dateOfBirth": "1995-03-20",
  "gender": "female",
  "doctorName": "BS. Vũ Thị Mai Lan",
  "visitReason": "Nổi mẩn đỏ 3 ngày",
  "note": null,
  "tests": [{ "id": "…", "name": "Xét nghiệm qua qua", "result": null }],
  "orderedAt": "2026-12-07T07:41:00+07:00",
  "receivedAt": null,
  "receivedBy": null,
  "processingAt": null,
  "processingBy": null,
  "completedAt": null,
  "completedBy": null,
  "attachments": [],
  "allowedActions": ["receive"],
  "version": 1
}
```

- `dateOfBirth`, `gender`, `visitReason`, `note`, `receivedAt`, `receivedBy`, `processingAt`, `processingBy`, `completedAt`, `completedBy` được phép `null`. Mảng rỗng thì trả `[]`, không bỏ trường. `tests[].result` là `null` cho tới khi trả kết quả.
- `attachments[]`: `{ id, fileName, url }`, `url` cùng origin, tải kèm token.
- `allowedActions` tính theo cả trạng thái **và** người gọi.
- `note` là ghi chú bác sĩ gửi cho phòng xét nghiệm. Hiện frontend phía bác sĩ **chưa** có ô nhập; khi cần thì thêm `note` vào `request_tests` (xem mục 7).

## 5. Thông báo

| Sự kiện | Gửi cho |
|---|---|
| Có phiếu mới (`request_tests`) | KTV của cơ sở |
| `completed` | Bác sĩ chỉ định |

## 6. Cách nghiệm thu

1. Bác sĩ gọi bệnh nhân vào khám, bấm "Chỉ định xét nghiệm". Trong cơ sở dữ liệu có thêm một dòng phiếu xét nghiệm `pending` gắn với lượt khám.
2. Đăng nhập `lab_technician` ở trình duyệt khác: trong tối đa 10 giây thấy phiếu ở nhóm "Chờ tiếp nhận".
3. Quét QR phiếu khám của bệnh nhân (hoặc dán mã vào ô): hộp "Phiếu xét nghiệm" mở ra đúng phiếu, trạng thái chưa đổi.
4. Bấm "Tiếp nhận mẫu": phiếu sang "Đã tiếp nhận", `history` của lượt khám ghi tên KTV, lượt khám sang `awaiting_results`.
5. Bấm "Bắt đầu xử lý": sang "Đang xử lý".
6. Nhập kết quả từng xét nghiệm, chọn tệp, bấm "Trả kết quả cho bác sĩ": phiếu sang "Đã trả kết quả"; phiếu khám của bác sĩ sang `results_ready`, hiện kết quả và tệp "Phiếu xét nghiệm"; bác sĩ nhận thông báo.
7. Hai KTV cùng thao tác một phiếu: người sau nhận 409.
8. Gọi `GET /lab/orders` bằng token bác sĩ hoặc bệnh nhân: 403.
9. Quét QR của lượt khám chưa chỉ định xét nghiệm: 409 kèm thông báo.
10. Khởi động lại máy chủ: phiếu, trạng thái, kết quả và tệp vẫn còn nguyên.

## 7. Chưa quyết, chưa làm

- Ô "ghi chú cho phòng xét nghiệm" khi bác sĩ chỉ định.
- Mẫu hỏng và lấy mẫu lại.
- Sửa kết quả đã trả, kết quả có cấu trúc (giá trị, đơn vị, khoảng tham chiếu), trả từng xét nghiệm riêng.
- Danh mục xét nghiệm chuẩn (tên, đơn vị, giá): hiện bác sĩ gõ tên tự do.
- Máy xét nghiệm tự đẩy kết quả (LIS, HL7), in nhãn mã mẫu.
- Thu tiền xét nghiệm.
