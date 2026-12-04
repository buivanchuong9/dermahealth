# API chat theo lịch khám

## Mục tiêu

Mỗi lịch khám của bệnh nhân có một cuộc trò chuyện riêng. Đổi người phụ trách thì cuộc trò chuyện và lịch sử vẫn giữ nguyên.

Phía cổng bệnh nhân đã viết sẵn theo tài liệu này, **chưa chạy thử với API thật**. Backend cần trả đúng tên trường.

File frontend liên quan:

- `src/portals/user/messages/` (`api.ts`, `MessagesPage.tsx`, `AppointmentList.tsx`)
- `src/api/chat.ts`

## Việc cần làm

| # | API | Thay đổi |
|---|---|---|
| 1 | `POST /api/v1/chat/my/conversations` | Nhận thêm `appointmentId` |
| 2 | `GET /api/v1/chat/my/conversations` | Trả thêm `appointment`, `lastMessagePreview` |
| 3 | `GET /api/v1/chat/conversations/{id}` | Trả thêm `appointment` |
| 4 | Dữ liệu | Hội thoại gắn với lịch khám (cho phép rỗng) |

Các API tin nhắn, đính kèm, ghim, cảm xúc, đã đọc, đang soạn giữ nguyên, vì chúng đi theo `conversationId`.

## 1. Tạo hoặc mở hội thoại

`POST /api/v1/chat/my/conversations`

```json
{
  "organizationId": "<id phòng khám>",
  "appointmentId": "<id lịch khám>"
}
```

- `appointmentId` không bắt buộc. Không gửi thì giữ hành vi hiện tại (hội thoại chung).
- Lịch đã có hội thoại thì trả lại hội thoại đó, **không tạo trùng** (nên có ràng buộc duy nhất theo `appointmentId`).
- Lịch khám phải thuộc bệnh nhân đang đăng nhập và thuộc đúng `organizationId`. Sai thì trả lỗi 403 hoặc 404 kèm thông báo tiếng Việt, frontend hiện thông báo đó cho người dùng.

Response (như `ConversationDetail` hiện tại, thêm `appointment`):

```json
{
  "id": "<id hội thoại>",
  "status": "open",
  "lastSeq": 0,
  "lastMessageAt": "2026-12-04T08:00:00.000Z",
  "unreadCount": 0,
  "clinic": { "id": "<id>", "name": "Tên phòng khám" },
  "assignedStaff": { "id": "<id>", "name": "BS Nguyễn Văn A", "avatarUrl": null },
  "appointment": { "id": "<id lịch khám>" },
  "canManage": false,
  "workingHours": [{ "dayOfWeek": 1, "startMinute": 480, "endMinute": 1020 }],
  "expectedResponseHours": 24
}
```

**Quan trọng:** `appointment.id` phải đúng bằng `appointmentId` đã gửi. Nếu khác hoặc thiếu, frontend coi như server chưa hỗ trợ và hiện cảnh báo "Chưa tách được tin nhắn theo lịch khám".

## 2. Danh sách hội thoại của bệnh nhân

`GET /api/v1/chat/my/conversations`

Trả mảng, mỗi phần tử:

```json
{
  "id": "<id hội thoại>",
  "status": "waiting_patient",
  "lastSeq": 12,
  "lastMessageAt": "2026-12-04T09:09:00.000Z",
  "unreadCount": 2,
  "clinic": { "id": "<id>", "name": "Tên phòng khám" },
  "assignedStaff": { "id": "<id>", "name": "BS Nguyễn Văn A", "avatarUrl": null },
  "appointment": { "id": "<id lịch khám>" },
  "lastMessagePreview": "Nội dung rút gọn của tin cuối"
}
```

- `appointment` là `null` với hội thoại chung. Frontend hiện chúng ở mục "Trao đổi chung".
- `status` nhận một trong: `open`, `waiting_patient`, `waiting_staff`, `closed`.
- Trả **tất cả** hội thoại của bệnh nhân, không chỉ một.
- Sắp xếp theo `lastMessageAt` mới nhất trước: frontend tự mở phần tử đầu tiên.

Ngày giờ, trạng thái, khoa của lịch khám frontend lấy từ `GET /api/v1/appointments` (đã có). API đó cần tiếp tục trả `organizationId`; thiếu thì bấm vào lịch sẽ không tạo được hội thoại.

## 3. Chuyển người phụ trách

- Giữ nguyên `id` hội thoại, `appointment` và toàn bộ tin nhắn.
- Chỉ đổi `assignedStaff`. Người mới đọc được tin cũ.

## 4. Câu hỏi cần chốt

1. Lịch đã khám xong hoặc đã huỷ có còn nhắn được không? (Nếu không: trả `status: "closed"` và từ chối gửi tin.)
2. Hội thoại chung cũ giữ lại hay đóng?
3. Ngoài người phụ trách, ai trong phòng khám được xem và trả lời?
4. Lịch bị đổi giờ có giữ nguyên `id` không? (Nên giữ để không mất hội thoại.)

## Ngoài phạm vi frontend hiện tại

- **Hộp thư admin** chưa hiển thị lịch khám của hội thoại. Backend nên trả `appointment` ở cả API hộp thư để làm tiếp.
- **Ảnh người gửi:** đề xuất mỗi tin nhắn (và `replyTo`) trả thêm `senderAvatarUrl`. Frontend chưa đọc trường này, cần sửa thêm khi có.

## Kiểm tra sau khi làm xong

- [ ] Bấm hai lịch khác nhau ra hai khung chat khác nhau.
- [ ] Bấm lại một lịch không tạo thêm hội thoại.
- [ ] Đổi người phụ trách, lịch sử vẫn còn.
- [ ] Bệnh nhân không mở được hội thoại bằng `appointmentId` của người khác.
- [ ] Không còn cảnh báo "Chưa tách được tin nhắn theo lịch khám".
