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

## Lịch hết hạn

Lịch **hết hạn khi quá giờ hẹn (`startAt`) 2 giờ**. Frontend bệnh nhân đã khoá ô nhập, nhưng đó chỉ là giao diện. Backend cần:

- Từ chối gửi tin, đính kèm vào hội thoại của lịch đã hết hạn, kèm thông báo tiếng Việt.
- Từ chối tạo hội thoại mới cho lịch đã hết hạn.
- Trả `status: "closed"` cho hội thoại đó, để hộp thư admin cũng khoá ô nhập.

## Quyền trả lời

Chỉ **người đang phụ trách** hội thoại được gửi tin. Frontend admin đã khoá ô nhập với người khác, nhưng backend phải chặn thật:

- Gửi tin, đính kèm từ nhân viên không phải `assignedStaff` thì trả 403 kèm thông báo tiếng Việt.
- Hội thoại của lịch khám tự gán `assignedStaff` là bác sĩ của lịch đó.
- Đổi bác sĩ của lịch thì chuyển người phụ trách theo.
- Không gộp tin của hội thoại chung cũ vào hội thoại theo lịch.

## Xoá tin nhắn và cuộc trò chuyện

| API | Quy tắc |
|---|---|
| `DELETE /api/v1/chat/conversations/{id}/messages/{messageId}` | Chỉ người gửi xoá được tin của mình; người khác trả 403 |
| `DELETE /api/v1/chat/conversations/{id}` | Bệnh nhân chủ hội thoại, hoặc nhân viên có `canManage`. **Chỉ xoá ở phía người gọi** |
| `GET .../messages?afterSeq=` | Trả thêm `deletedIds: string[]`, là id **mọi** tin đã xoá của hội thoại (không chỉ sau `afterSeq`) |

- **Xoá tin nhắn:** mất ở **cả bệnh nhân lẫn phòng khám**.
- **Xoá cuộc trò chuyện:** chỉ ẩn ở **phía người xoá**, bên kia vẫn còn nguyên. Hai phía là "bệnh nhân" và "phòng khám" (nhân viên xoá thì cả hộp thư phòng khám không còn thấy).
  - Phía đã xoá: hội thoại không còn trong danh sách và không tính vào số chưa đọc.
  - Có tin mới, hoặc bệnh nhân mở lại lịch đó (`POST .../my/conversations`), thì hội thoại hiện lại ở phía đã xoá, **chỉ gồm tin sau thời điểm xoá**.
- Tin đã xoá không được xuất hiện lại, kể cả trong `replyTo`, tin ghim, tin cuối và số chưa đọc.
- Đây là trao đổi y tế: nên **xoá mềm** (ẩn khỏi người dùng, giữ bản ghi để đối soát), không xoá hẳn khỏi cơ sở dữ liệu.
- Lỗi trả thông báo tiếng Việt, frontend hiện nguyên văn.

## Nhóm nội bộ

| API | Quy tắc |
|---|---|
| `DELETE /api/v1/staff-groups/{id}/messages/{messageId}` | Chỉ người gửi xoá được; mất với mọi thành viên |
| `DELETE /api/v1/staff-groups/{id}` | Chỉ `owner`, không áp dụng cho chat riêng (`direct`). Nhóm và tin nhắn mất với mọi thành viên |
| `GET /api/v1/staff-groups/{id}/messages?afterSeq=` | Trả thêm `deletedIds: string[]` (mọi tin đã xoá của nhóm) |

- Nên xoá mềm, giữ bản ghi để đối soát.
- Rời nhóm dùng API đã có (`POST .../leave`). Cần chốt: chủ nhóm rời nhóm thì ai thành chủ nhóm mới.

## Ẩn lịch đã xoá hội thoại

Frontend bệnh nhân ẩn dòng lịch sau khi `DELETE` hội thoại thành công, nhưng **chỉ nhớ trên trình duyệt đó**. Muốn đúng trên mọi thiết bị, backend cần trả danh sách `appointmentId` bệnh nhân đã xoá hội thoại (frontend sẽ sửa thêm để đọc). Lịch khám không bị xoá hay huỷ.

Lịch **đã huỷ** cũng không được nhắn: backend từ chối gửi tin và tạo hội thoại, giống lịch hết hạn.

## 4. Câu hỏi cần chốt

1. Lịch đã khám xong hoặc đã huỷ có còn nhắn được không? (Nếu không: trả `status: "closed"` và từ chối gửi tin.)
2. Hội thoại chung cũ giữ lại hay đóng?
3. Ngoài người phụ trách, ai trong phòng khám được xem và trả lời?
4. Lịch bị đổi giờ có giữ nguyên `id` không? (Nên giữ để không mất hội thoại.)

## Hành vi backend hiện tại (04/12/2026)

Mục 1–3 đã làm trong `be/` (migration `20261212090000_chat_per_appointment`). Chưa triển khai và chưa chạy thử cùng frontend.

- Lịch khám không thuộc bệnh nhân hoặc sai phòng khám: `404 APPOINTMENT_NOT_FOUND`. Chưa đủ điều kiện nhắn tin với phòng khám: `403 CHAT_CARE_RELATIONSHIP_REQUIRED`.
- Hội thoại mới chưa có người phụ trách (`assignedStaff: null`) cho đến khi có người nhận hoặc trả lời.
- Câu 1: chưa đóng theo trạng thái lịch. Câu 2: hội thoại cũ giữ làm hội thoại chung. Câu 3: giữ quyền xem hiện tại (người phụ trách, đội chăm sóc / bác sĩ của bệnh nhân, quản lý chuyên môn).
- `appointment` và `lastMessagePreview` có ở cả danh sách, chi tiết và hộp thư. Tin chỉ có tệp đính kèm hiện "Đã gửi tệp đính kèm".

## Tải tin nhắn theo trang

`GET /api/v1/chat/conversations/{id}/messages`

| Mục đích | Tham số |
|---|---|
| Mở hội thoại: 20 tin mới nhất | `beforeSeq=2147483647&limit=20` |
| Cuộn lên: 20 tin cũ hơn | `beforeSeq=<seq cũ nhất đang có>&limit=20` |
| Hỏi tin mới | `afterSeq=<seq mới nhất>&reactionsFromSeq=<seq cũ nhất đang có>` |

`items` luôn xếp từ cũ đến mới. Khi dùng `beforeSeq`, `hasMore` nghĩa là còn tin cũ hơn. Triển khai backend trước frontend.

## Chạy nhiều tiến trình API (cân bằng tải)

Production đang chạy PM2 fork mode, một tiến trình. Tín hiệu realtime đã đi qua Redis và tin nhắn nằm trong PostgreSQL, nên chạy được PM2 cluster mode mà không cần ghim phiên.

- Chuyển bằng cách xoá tiến trình PM2 cũ và tạo lại với `-i 2`, giữ đúng thư mục, biến môi trường và Node 22 như hiện tại (xem `pm2 describe dermahealth-api` trước).
- Giới hạn tần suất (rate limit) đang đếm riêng từng tiến trình: N tiến trình thì mức cho phép tối đa gấp N lần.
- Tệp tải lên lưu trên đĩa cục bộ: nhiều máy chủ thì cần cấu hình S3.
- Mỗi tiến trình có pool kết nối DB riêng: kiểm tra `connection_limit` so với `max_connections`.
- Chưa chạy thử tải.

## Ngoài phạm vi frontend hiện tại

- **Hộp thư admin** chưa hiển thị lịch khám của hội thoại. Backend nên trả `appointment` ở cả API hộp thư để làm tiếp.
- **Ảnh bệnh nhân:** `patient` trong `GET /api/v1/chat/inbox` và `GET /api/v1/chat/conversations/{id}` trả `avatarUrl` (ảnh đại diện của tài khoản bệnh nhân, `null` nếu chưa đặt). Backend đã làm.
- **Ảnh người gửi:** đề xuất mỗi tin nhắn (và `replyTo`) trả thêm `senderAvatarUrl`. Frontend chưa đọc trường này, cần sửa thêm khi có.

## Kiểm tra sau khi làm xong

- [ ] Bấm hai lịch khác nhau ra hai khung chat khác nhau.
- [ ] Bấm lại một lịch không tạo thêm hội thoại.
- [ ] Đổi người phụ trách, lịch sử vẫn còn.
- [ ] Bệnh nhân không mở được hội thoại bằng `appointmentId` của người khác.
- [ ] Không còn cảnh báo "Chưa tách được tin nhắn theo lịch khám".
