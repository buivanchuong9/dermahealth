# Phòng xét nghiệm: màn hình và API

Sau khi bác sĩ chỉ định (`request_tests`), mẫu đi sang phòng xét nghiệm. Kỹ thuật viên lấy mẫu, nhập kết quả, và kết quả quay về bác sĩ. Frontend đã viết sẵn theo tài liệu này, **chưa chạy thử với API thật**. Backend cần trả đúng tên trường.

Quy ước chung như các API hiện có: tiền tố `/api/v1`, `Authorization: Bearer`, kết quả bọc trong `{ "data": ... }`, lỗi trả `{ "message", "requestId" }` với `message` tiếng Việt (frontend hiện nguyên văn, trừ 404 và 501). Quy tắc lưu trữ và giao dịch giống `docs/tien-trinh-kham-api.md`.

File frontend: `src/api/lab.ts`, `src/pages/lab/` (`LabWorklist.tsx`, `LabResultModal.tsx`, `labMeta.ts`), menu "Phòng xét nghiệm" trong `src/portals/admin/navigation.ts`, route `/app/lab`.

## 1. Vai trò và đăng nhập

Không thêm vai trò mới. Vai trò `lab_technician` (KTV xét nghiệm) **đã có** ở `docs/tien-trinh-kham-api.md`, trong `INVITABLE_ROLES` và trong màn "Quản lý nhân sự". Đăng nhập cùng cổng admin như mọi nhân viên.

- Tài khoản có vai trò `lab_technician` vào được màn `/app/lab` (mã `screen.lab` trong `src/security/capabilities.ts`). `medical_administrator` và `super_administrator` cũng xem được.
- Backend: mọi API ở mục 3 chỉ cho `lab_technician`, `medical_administrator`, `super_administrator`. Vai trò khác nhận 403. Bác sĩ **không** gọi API này; bác sĩ xem kết quả qua `GET /visits/{appointmentId}` (mục 5).
- Chưa có mã quyền `module.lab.access` trong ma trận `docs/api-phan-quyen.md`. Nếu muốn quản trị cấp cao bật/tắt được màn này thì thêm mã đó vào danh mục quyền, cấp sẵn cho `lab_technician`, rồi báo frontend để gắn `permissions: ['module.lab.access']` vào menu và route.

## 2. Trạng thái của một xét nghiệm

Mỗi dòng chỉ định là một xét nghiệm riêng, có trạng thái riêng (khác trạng thái của cả lượt khám).

| Mã | Ý nghĩa |
|---|---|
| `awaiting_sample` | Bác sĩ đã chỉ định, chờ lấy mẫu. Cũng là trạng thái sau khi mẫu bị báo hỏng |
| `awaiting_result` | Đã lấy mẫu, đã có `sampleCode`, chờ nhập kết quả |
| `resulted` | Đã có kết quả và đã gửi bác sĩ |
| `rejected` | Mẫu hỏng, chờ lấy lại. Chỉ để hiện trong danh sách "Mẫu hỏng" của ngày; xét nghiệm tự quay về `awaiting_sample` |

Thao tác (`allowedActions`, máy chủ tính theo trạng thái **và** người gọi):

| Thao tác | Từ | Sang | Dữ liệu gửi kèm |
|---|---|---|---|
| `collect` | `awaiting_sample` | `awaiting_result` | |
| `reject` | `awaiting_result` | `rejected`, rồi `awaiting_sample` | `reason` |
| `record_result` | `awaiting_result` | `resulted` | xem mục 3 |
| `amend_result` | `resulted` | giữ nguyên | như `record_result` cộng `reason` |

## 3. Quan hệ với trạng thái lượt khám

Tiến trình lượt khám vẫn do máy chủ giữ như `docs/tien-trinh-kham-api.md`. Thao tác ở phòng xét nghiệm tự cập nhật lượt khám, frontend **không** gọi thêm `collect_sample`, `record_results` trên phiếu nữa:

- Lượt khám `awaiting_sample`: khi **mọi** xét nghiệm của lượt đã `collect` thì chuyển `awaiting_results`. Còn xét nghiệm chưa lấy mẫu thì giữ nguyên.
- `reject` một xét nghiệm: lượt khám quay về `awaiting_sample` nếu đang `awaiting_results`.
- Lượt khám `awaiting_results`: khi **mọi** xét nghiệm đã `resulted` thì chuyển `results_ready`. Chưa đủ thì giữ nguyên.
- Mỗi lần chuyển trạng thái lượt khám phải ghi một dòng `history` với `by` là tên hiển thị của kỹ thuật viên.
- Các thao tác `collect_sample`, `reject_sample`, `record_results` cũ trên `POST /visits/{id}/actions` vẫn giữ để tương thích, và dùng chung một xử lý với API mới: gọi bên nào cũng cho cùng kết quả.

## 4. API cần tạo

### Danh sách và tra cứu

| API | Ghi chú |
|---|---|
| `GET /lab/tests?status=&date=YYYY-MM-DD&search=` | Trả `LabTest[]`. `date` là ngày **chỉ định**, bắt buộc với `resulted` và `rejected` (tính theo ngày trả kết quả/báo hỏng), bỏ qua với `awaiting_sample` và `awaiting_result` thì trả mọi ngày còn tồn. `search` khớp một phần `sampleCode`, tên và mã bệnh nhân, không phân biệt hoa thường. Xếp `urgent` lên đầu, rồi theo `orderedAt` cũ trước. |
| `GET /lab/summary?date=` | Trả `LabSummary`. Frontend gọi mỗi 10 giây cùng danh sách. |
| `GET /lab/tests/by-sample/{sampleCode}` | Trả `LabTest`. Dùng khi quét hoặc gõ mã mẫu. Không có thì 404. |

`LabTest`:

```json
{
  "id": "…",
  "appointmentId": "…",
  "name": "Soi nấm",
  "status": "awaiting_result",
  "sampleCode": "XN-001",
  "patientName": "…",
  "patientCode": "BN-000123",
  "dateOfBirth": "1995-03-20",
  "gender": "female",
  "doctorName": "BS. Vũ Thị Mai Lan",
  "orderNote": "Lấy mẫu vùng da cổ tay",
  "urgent": false,
  "orderedAt": "2026-12-07T08:40:00+07:00",
  "collectedAt": "2026-12-07T08:55:00+07:00",
  "collectedBy": "KTV. Nguyễn Văn A",
  "resultedAt": null,
  "resultedBy": null,
  "rejectedReason": null,
  "result": null,
  "allowedActions": ["record_result", "reject"],
  "version": 3
}
```

- `dateOfBirth`, `gender`, `orderNote`, `collectedAt`, `collectedBy`, `resultedAt`, `resultedBy`, `rejectedReason`, `sampleCode` được phép `null`. `sampleCode` là `null` khi chưa lấy mẫu.
- `result` khi đã có kết quả:

```json
{
  "value": "Dương tính",
  "unit": null,
  "referenceRange": null,
  "flag": "positive",
  "note": "Thấy sợi nấm",
  "attachments": [{ "id": "…", "fileName": "phieu-may.pdf", "url": "/api/v1/lab/…" }]
}
```

- `flag`: `normal`, `low`, `high`, `critical`, `positive`, `negative`, hoặc `null`.
- `rejectedReason` giữ lý do của lần báo hỏng gần nhất; xét nghiệm đã lấy lại mẫu thì giữ để bác sĩ biết.
- `sampleCode` **duy nhất** trong cơ sở, gắn đúng một xét nghiệm của một lượt khám, sinh lúc `collect` (dạng `XN-<số>`). Lấy lại mẫu sau khi hỏng thì sinh mã mới, mã cũ không dùng lại.

`LabSummary`:

```json
{ "awaitingSample": 4, "awaitingResult": 7, "resultedToday": 12, "rejectedToday": 1, "urgent": 2 }
```

`awaitingSample`, `awaitingResult`, `urgent` đếm **mọi ngày còn tồn**. `resultedToday`, `rejectedToday` đếm theo `date`.

### Thao tác

Mọi thao tác nhận `version` hiện tại của xét nghiệm, trả `LabTest` mới. `version` cũ thì 409. Có header `Idempotency-Key`. Thao tác không còn hợp lệ (đã có người làm trước) thì 409 kèm `message`.

| API | Body |
|---|---|
| `POST /lab/tests/{id}/collect` | `{ version }` |
| `POST /lab/tests/{id}/reject` | `{ version, reason }`, `reason` bắt buộc, tối đa 500 ký tự |
| `POST /lab/tests/{id}/result` | `{ version, value, unit?, referenceRange?, flag?, note?, attachmentIds? }` |
| `POST /lab/tests/{id}/result/amendments` | như trên cộng `reason` (bắt buộc) |
| `POST /lab/tests/{id}/attachments` | `multipart/form-data`, trường `file`. Trả `{ id, fileName, url }`. Tệp chưa gắn vào kết quả nào thì dọn sau 24 giờ |

Ràng buộc:

- `value` bắt buộc, không rỗng, tối đa 500 ký tự. `unit` tối đa 40, `referenceRange` tối đa 120, `note` tối đa 1000.
- Tệp đính kèm: PDF, JPG, PNG, tối đa 10 MB mỗi tệp, tối đa 5 tệp mỗi kết quả. Lưu ở kho bền như tệp của phiếu khám.
- **Kết quả đã gửi không sửa trực tiếp.** `amendments` lưu bản mới làm bản hiện hành, **giữ nguyên bản cũ** kèm `reason`, người sửa, giờ sửa (chỉ thêm, không xóa). Sửa xong báo lại cho bác sĩ.
- Xét nghiệm của lượt khám đã `closed` thì vẫn cho `amend_result`, nhưng phải ghi một dòng vào `addenda` của phiếu để người ký biết.
- Kết quả `critical` phải gửi thông báo **ngay** cho bác sĩ chỉ định, không chờ đủ kết quả của cả lượt.

## 5. Phần phía bác sĩ (sửa `GET /visits/{id}`)

`VisitDetail.tests[]` giữ `result` là chuỗi (đã dùng ở màn khám) và thêm các trường tùy chọn:

```json
{
  "id": "…",
  "name": "Soi nấm",
  "sampleCode": "XN-001",
  "result": "Dương tính",
  "rejectedReason": null,
  "unit": null,
  "referenceRange": null,
  "flag": "positive",
  "resultNote": "Thấy sợi nấm",
  "resultedAt": "2026-12-07T09:30:00+07:00",
  "resultedBy": "KTV. Nguyễn Văn A"
}
```

`result` chính là `value` của `LabTest.result`. Frontend hiện `result` kèm `unit` trong khung "Quá trình khám". Các trường mới thiếu thì frontend bỏ qua, không lỗi.

## 6. Thông báo

| Sự kiện | Gửi cho |
|---|---|
| Có chỉ định mới (`request_tests`) | Kỹ thuật viên xét nghiệm của cơ sở |
| Đủ kết quả của lượt (`results_ready`) | Bác sĩ chỉ định |
| Kết quả `critical` | Bác sĩ chỉ định, ngay lập tức |
| Báo mẫu hỏng | Bác sĩ chỉ định và điều dưỡng của lượt khám |
| Sửa kết quả | Bác sĩ chỉ định |

## 7. Cách nghiệm thu

1. Bác sĩ chỉ định 2 xét nghiệm cho một lượt khám. Đăng nhập tài khoản `lab_technician` ở trình duyệt khác: thấy 2 dòng ở tab "Chờ lấy mẫu" trong tối đa 10 giây, số ở thẻ tổng quan khớp.
2. Bấm "Lấy mẫu" một dòng: dòng sang "Chờ kết quả", có `sampleCode`. Lượt khám vẫn `awaiting_sample` vì còn một xét nghiệm.
3. Lấy mẫu dòng còn lại: lượt khám chuyển `awaiting_results`, `history` ghi tên kỹ thuật viên.
4. Gõ mã mẫu vào ô tìm: mở thẳng hộp nhập kết quả. Nhập kết quả cho cả hai: lượt khám chuyển `results_ready`, bác sĩ nhận thông báo và thấy kết quả trên phiếu.
5. Báo một mẫu hỏng: xét nghiệm quay về "Chờ lấy mẫu", lượt khám về `awaiting_sample`, bác sĩ nhận thông báo.
6. Hai kỹ thuật viên cùng nhập kết quả một xét nghiệm: người sau nhận 409.
7. Sửa một kết quả đã gửi: bản cũ vẫn còn trong lịch sử, bác sĩ nhận thông báo.
8. Gọi thẳng `GET /lab/tests` bằng token bác sĩ hoặc bệnh nhân: phải nhận 403.
9. Khởi động lại máy chủ: mã mẫu, kết quả và tệp đính kèm vẫn còn nguyên.

## 8. Chưa quyết, chưa làm

- **Danh mục xét nghiệm** (tên chuẩn, đơn vị, khoảng tham chiếu mặc định, giá): hiện bác sĩ gõ tên tự do nên kỹ thuật viên tự nhập đơn vị và khoảng tham chiếu. Có danh mục thì frontend điền sẵn.
- **Máy xét nghiệm tự đẩy kết quả** (LIS, HL7): chưa có.
- **In nhãn mã mẫu / mã vạch**: chưa có, mã mẫu hiện chỉ hiển thị.
- **Duyệt kết quả hai bước** (người nhập, người duyệt): chưa có.
- **Thu tiền xét nghiệm**: chưa có trong luồng, như phần "Chưa quyết" của tài liệu tiến trình khám.
