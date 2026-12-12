# Ghi âm điền từng ô: API và cấu hình

Mỗi ô nhập có một nút micrô nằm trong ô. Bấm nút của ô nào, đọc, bấm dừng: **nguyên văn lời đọc** được nối vào cuối ô đó. Người dùng đọc lại rồi mới bấm lưu.

| Màn | Ô có nút ghi âm |
|---|---|
| Bác sĩ, hộp "Chẩn đoán và kê đơn" | Chẩn đoán, Dặn dò |
| Phòng xét nghiệm, hộp "Phiếu xét nghiệm" | Ô kết quả của từng xét nghiệm (tối đa 500 ký tự) |

Frontend đã nối sẵn API, dùng lại đúng hai API của nút "Đọc để điền phiếu" trước đây. **Chưa chạy thử với API thật** sau khi tách nút.

File frontend: `src/api/dictation.ts` (gọi API), `src/pages/visits/DictationTextArea.tsx` (ô nhập có nút ghi âm).

## 1. API

Quy ước chung như các API hiện có: tiền tố `/api/v1`, `Authorization: Bearer`, kết quả bọc trong `{ "data": ... }`, lỗi trả `{ "message", "requestId" }` với `message` tiếng Việt.

### `GET /api/v1/dictation`

Máy chủ có bật nhận dạng giọng nói không. `enabled: false` hoặc lỗi thì frontend **ẩn nút micrô**.

```json
{ "data": { "enabled": true } }
```

### `POST /api/v1/visits/{appointmentId}/dictation`

Gửi một đoạn ghi âm, nhận lại chữ.

- Body `multipart/form-data`, trường `file` (tên `dictation.wav`).
- Âm thanh: WAV PCM 16 bit, 1 kênh, 16 kHz, tối đa 60 giây (khoảng 1,9 MB).
- Header `Idempotency-Key`.

```json
{ "data": { "transcript": "viêm da tiếp xúc dị ứng vùng cẳng tay", "suggestion": null } }
```

| Trường | Frontend dùng thế nào |
|---|---|
| `transcript` | Điền vào ô vừa bấm. Cần trả **đủ lời đọc**, không tóm tắt, không lược |
| `suggestion` | Không dùng nữa. Được phép trả `null` |

## 2. Việc backend cần kiểm tra

- **Quyền của phòng xét nghiệm.** Màn xét nghiệm gọi cùng API, với `appointmentId` của phiếu xét nghiệm. API phải cho `lab_technician` (và `medical_administrator`, `super_administrator`) dùng cả hai đường dẫn ở mục 1. Nếu `GET` trả 403 thì KTV **không thấy nút**; nếu chỉ `POST` trả 403 thì bấm ghi xong sẽ báo lỗi.
- KTV chỉ cần nhận `transcript`, không cần và không nên được xem phiếu khám.
- Giới hạn kích thước tải lên (backend và reverse proxy) phải từ 2 MB trở lên.
- Chữ nhận dạng không lưu ở máy chủ.
- Nếu vẫn mất chữ dù bản ghi nghe đủ: kiểm tra phía nhận dạng (cắt khoảng lặng / VAD, giới hạn độ dài kết quả).

## 3. Cấu hình frontend

Không cần biến môi trường mới và không có khóa API ở frontend. Địa chỉ dịch vụ nhận dạng và khóa của nó nằm ở backend.

| Việc | Cấu hình |
|---|---|
| Gọi API khi chạy dev | `/api` được chuyển tới `VITE_DEV_API_PROXY_TARGET` (mặc định `http://localhost:3000`), đặt trong `.env.admin.local` |
| Gọi API khi triển khai | Reverse proxy của host chuyển `/api` tới backend |
| Micrô | Trang phải chạy bằng HTTPS (hoặc `localhost`) và người dùng cho phép micrô |

Thu âm (trong `DictationTextArea.tsx`):

| Cấu hình | Giá trị | Lý do |
|---|---|---|
| `noiseSuppression`, `echoCancellation` | Tắt | Hai bộ lọc này có thể cắt mất tiếng nói nhỏ |
| `autoGainControl` | Bật | Tự tăng âm lượng khi nói xa micrô |
| `TAIL_MS` | 600 ms | Thu thêm sau khi bấm dừng để không mất chữ cuối |
| `MAX_SECONDS` (`src/features/dictation/logic.ts`) | 60 | Tự dừng khi hết giờ; đoạn dài hơn thì bấm ghi nhiều lần, chữ được nối tiếp |

Mỗi lúc chỉ một ô được ghi: bấm micrô ở ô khác thì ô đang ghi tự dừng và nhận phần chữ của nó.
