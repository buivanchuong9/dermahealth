# API đổi tên nhóm chat nội bộ

## Mục tiêu

Trưởng nhóm và phó nhóm đổi được tên nhóm. Mọi thành viên thấy tên mới.

Swagger hiện **chưa có** API này. Frontend đã viết sẵn theo tài liệu này, **chưa chạy thử với API thật**. Backend cần dùng đúng đường dẫn và tên trường.

Quy ước chung như các API hiện có: tiền tố `/api/v1`, `Authorization: Bearer`, kết quả bọc trong `{ "data": ... }`, lỗi trả `{ "code", "message", "requestId" }` với `message` tiếng Việt (frontend hiện nguyên văn).

File frontend liên quan: `src/portals/admin/groups/` (`api.ts`, `GroupInfoDrawer.tsx`, `GroupThread.tsx`, `GroupsPage.tsx`).

## Việc cần làm

| # | API | Thay đổi |
|---|---|---|
| 1 | `PATCH /api/v1/staff-groups/{groupId}` | **Mới.** Đổi tên nhóm |
| 2 | `GET /api/v1/staff-groups`, `GET /api/v1/staff-groups/{groupId}` | Trả tên mới |
| 3 | `GET /api/v1/staff-groups/{groupId}/events` | Phát `changed` sau khi đổi tên |

## 1. Đổi tên nhóm

`PATCH /api/v1/staff-groups/{groupId}`

```json
{ "name": "Tên nhóm mới" }
```

Trả `200`:

```json
{ "data": { "id": "<id nhóm>", "name": "Tên nhóm mới" } }
```

### Quy tắc

- Bỏ khoảng trắng đầu và cuối trước khi kiểm tra và lưu.
- Tên dài từ 1 đến 80 ký tự (bằng giới hạn của ô tạo nhóm trên giao diện).
- Chỉ `owner` và `deputy` đã tham gia nhóm được đổi.
- Không áp dụng cho chat riêng (`direct: true`).
- Gửi đúng tên đang dùng thì trả `200`, không báo lỗi.
- Máy chủ phải tự kiểm tra quyền. Ẩn nút trên giao diện không phải bảo mật.

### Lỗi

| Mã HTTP | Khi nào | `message` gợi ý |
|---|---|---|
| `400` | Tên rỗng hoặc quá 80 ký tự | Tên nhóm phải từ 1 đến 80 ký tự. |
| `400` | Nhóm là chat riêng | Không thể đổi tên cuộc trò chuyện riêng. |
| `401` | Chưa đăng nhập hoặc hết phiên | Theo mã lỗi chung |
| `403` | Người gọi là thành viên thường | Chỉ trưởng nhóm hoặc phó nhóm được đổi tên nhóm. |
| `404` | Nhóm không tồn tại, hoặc người gọi không thuộc nhóm | Không tìm thấy nhóm. |

## 2. Đọc tên mới

Sau khi đổi, `GET /staff-groups` (danh sách nhóm và lời mời đang chờ) và `GET /staff-groups/{groupId}` trả tên mới. Tên lưu trong cơ sở dữ liệu.

## 3. Cập nhật cho người đang mở nhóm

Phát sự kiện trên luồng `/events` của nhóm, giống các thay đổi khác:

```
data: {"type":"changed"}
```

**Không** gửi `"only":"messages"`: frontend chỉ tải lại thông tin nhóm khi sự kiện không có trường này.

## Đã chốt

1. Phó nhóm đổi được tên, giống quyền đổi ảnh nhóm.
2. Mỗi lần đổi tên, máy chủ thêm một tin hệ thống vào nhóm: `system: true`, `senderId` và `senderName` là người đổi, `body` là `đã đổi tên nhóm thành “…”`. Frontend hiện giữa khung chat. Tin này không xoá, ghim, trả lời được và không tính vào `unreadCount`. Máy chủ cũng ghi nhật ký `chat.group.rename`.

## Kiểm tra sau khi làm xong

- [ ] Trưởng nhóm và phó nhóm đổi được tên.
- [ ] Thành viên thường gọi API thì nhận `403`.
- [ ] Tên toàn khoảng trắng hoặc dài 81 ký tự thì nhận `400`.
- [ ] Chat riêng không đổi được tên.
- [ ] Người không thuộc nhóm không đổi được.
- [ ] Thành viên khác đang mở nhóm thấy tên mới mà không cần tải lại trang.
