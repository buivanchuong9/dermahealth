# API phân quyền: yêu cầu cho backend

Mục tiêu: quản trị cấp cao cấp hoặc thu hồi quyền của **một vai trò** thì mọi tài khoản mang vai trò đó
bị ảnh hưởng ngay, kể cả đang mở ứng dụng.

Giao diện đã làm xong phần của mình. Backend cần làm mục 1 (API mới), mục 2 (chặn thật) và mục 4 (dữ liệu).

## 1. API mới: đọc quyền của chính mình (bắt buộc)

```
GET /api/v1/me/permissions
Authorization: Bearer <accessToken>
```

Không có body, không có query. **Mọi vai trò đã đăng nhập đều gọi được** (không yêu cầu quyền owner).
Người gọi được xác định từ token, không nhận `userId` từ client.

Trả `200`:

```json
{
  "permissions": [
    { "role": "patient", "permissionCode": "module.appointments.access" },
    { "role": "patient", "permissionCode": "appointment.book" }
  ]
}
```

- Gồm toàn bộ quyền **đang có hiệu lực** của mọi vai trò mà người gọi giữ.
- Không còn quyền nào thì trả `{ "permissions": [] }`. Giao diện sẽ khóa theo đúng danh sách rỗng đó.
- Bọc trong `{ "data": { "permissions": [...] } }` cũng được, giống các API khác.
- `role` dùng đúng giá trị như `memberships[].role` của `GET /api/v1/me`.
- Header: `Cache-Control: no-store`.
- Token hết hạn: `401`.
- API được gọi mỗi 10 giây trên mỗi tab đang mở, nên cần nhẹ. Nếu cache ở server thì phải xóa cache khi cấp/thu hồi.

Khi API này chưa tồn tại (`404`), giao diện giữ cách phân quyền cũ và ngừng hỏi cho đến khi tải lại trang.

## 2. Chặn ở từng API nghiệp vụ (bắt buộc)

Ẩn menu và nút chỉ để tiện dùng, **không phải bảo mật**. Mỗi API nghiệp vụ phải kiểm tra quyền ở
từng lần gọi, đọc dữ liệu hiện tại (không tin quyền nằm trong token cũ).

Thiếu quyền thì trả `403`:

```json
{ "code": "PERMISSION_DENIED", "message": "Bạn không còn quyền thực hiện thao tác này.", "requestId": "..." }
```

Gặp `403`, giao diện tải lại quyền ngay.

| Thao tác | Mã quyền cần kiểm tra |
|---|---|
| Đặt lịch hẹn | `appointment.book` |
| Tạo lượt khám | `encounter.create` |
| Ghi hoặc sửa chẩn đoán | `diagnosis.create` |
| Tạo chỉ định lâm sàng | `clinical_order.create` |

Các mã còn lại trong danh mục quyền cũng phải được kiểm tra ở API tương ứng.

## 3. API quản trị (giao diện đang gọi, kiểm tra lại cho đúng)

Chỉ quản trị cấp cao được gọi; người khác nhận `403`.

| Việc | Request | Body |
|---|---|---|
| Xem ma trận | `GET /api/v1/owner/role-permissions` | không |
| Danh mục quyền | `GET /api/v1/owner/role-permissions/catalog` | không |
| Cấp quyền | `POST /api/v1/owner/role-permissions` | `{ "role": "patient", "permissionCode": "appointment.book" }` |
| Thu hồi | `DELETE /api/v1/owner/role-permissions/{role}/{permissionCode}` | không |

Các request `POST` và `DELETE` kèm header `Idempotency-Key`. Cấp/thu hồi phải có hiệu lực ngay ở lần gọi
kế tiếp và nên ghi nhật ký kiểm toán.

## 4. Chuẩn bị dữ liệu TRƯỚC khi bật API ở mục 1

Từ lúc API ở mục 1 trả `200`, vai trò nào **thiếu mã quyền sẽ mất màn hình tương ứng**.
Hãy cấp sẵn cho từng vai trò những quyền họ đang dùng.

| Màn hình | Mã quyền |
|---|---|
| Trang chủ / Tổng quan | `module.dashboard.view` |
| Phân tích da AI (mới được kiểm tra, mọi vai trò đang dùng được) | `module.ai_analysis.access` |
| Lịch hẹn | `module.appointments.access` |
| Tiến trình khám bệnh | `module.journey.access` |
| Bệnh án trọn đời | `module.records.access` |
| Theo dõi tiến triển | `module.progress.access` |
| Chăm sóc sau khám | `module.care.access` |
| Xem xét và chẩn đoán | `module.doctor_review.access` |
| Hàng đợi công việc | `module.work_queue.access` |
| Tiếp đón, hàng đợi lễ tân | `module.reception.access` |
| Check-in QR | `module.checkin.access` |
| Điều phối hàng đợi, trạm phục vụ | `module.queue.access` |
| Lịch làm việc bác sĩ | `module.practitioner_schedule.access` |
| Quản lý nhân sự | `module.staff.access` |
| Cài đặt | `module.settings.access` |
| Hỗ trợ | `module.support.access` |

Bệnh nhân còn cần bộ tự phục vụ: `patient.read.assigned`, `patient.write.contact`, `consent.manage.self`,
`appointment.book`, `queue.view`, `workflow_task.execute`.

## 5. Cấu hình

- Không thêm biến môi trường. Giao diện gọi cùng origin `/api/...`.
- Chạy dev: `VITE_DEV_API_PROXY_TARGET` trong `.env` trỏ tới backend cần thử.
- CORS/CSRF: giữ như các API `GET /api/v1/me` hiện có.

## 6. Cách nghiệm thu

1. Đăng nhập bệnh nhân ở một trình duyệt, quản trị cấp cao ở trình duyệt khác.
2. Thu hồi `module.appointments.access` của bệnh nhân. Trong khoảng 10 giây, menu "Lịch hẹn" biến mất;
   đang mở trang đó thì thấy "Không có quyền truy cập".
3. Gọi thẳng API đặt lịch bằng token bệnh nhân sau khi thu hồi `appointment.book`: phải nhận `403`.
4. Cấp lại quyền: trong khoảng 10 giây menu và nút hiện lại, không cần đăng nhập lại.
5. Lặp lại với bác sĩ và lễ tân.

## Ngoài phạm vi hiện tại

- Cập nhật tức thì dưới 1 giây cần kênh đẩy (SSE). Bản này dùng hỏi định kỳ.
- Vai trò bác sĩ còn bị giao diện giới hạn trong danh sách module cố định: cấp thêm module ngoài danh sách
  không làm bác sĩ thấy thêm (xem `docs/doctor-backend-api.md`).
- Quản trị cấp cao không bị chặn theo ma trận.
