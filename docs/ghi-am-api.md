# Ghi âm điền từng ô: API và cấu hình

Mỗi ô nhập có một nút micrô nằm trong ô. Bấm nút của ô nào và đọc: **nguyên văn lời đọc** được nối vào cuối ô đó. Người dùng đọc lại rồi mới bấm lưu.

Cách hoạt động:

- Tiếng được cắt thành từng đoạn ở chỗ người đọc nghỉ, gửi lần lượt, nên chữ hiện dần trong lúc đọc.
- Khi đang ghi có vạch mức âm, thời gian và nút **Hủy** (bỏ phần chưa thành chữ; chữ đã vào ô được giữ).
- Lỗi mạng hoặc máy chủ bận: tự thử lại một lần, sau đó giữ bản ghi và hiện **Thử lại**.
- Nút lưu bị khóa khi còn đang ghi hoặc đang chuyển chữ, để không mất phần cuối.

| Màn | Ô có nút ghi âm |
|---|---|
| Bác sĩ, hộp "Chẩn đoán và kê đơn" | Chẩn đoán, Dặn dò |
| Phòng xét nghiệm, hộp "Phiếu xét nghiệm" | Ô kết quả của từng xét nghiệm (tối đa 500 ký tự) |

Đã chạy thử giao diện trong Chrome với micrô giả và API giả lập. **Chưa chạy thử với giọng người thật và dịch vụ nhận dạng thật.**

| File | Nội dung |
|---|---|
| `src/pages/visits/DictationTextArea.tsx` | Ô nhập có nút ghi âm |
| `src/features/dictation/useDictation.ts` | Thu tiếng, gửi lần lượt, thử lại, hủy |
| `src/features/dictation/logic.ts` | Cắt đoạn, tạo WAV |
| `public/dictation-worklet.js` | Lấy mẫu từ micrô |
| `src/api/dictation.ts` | Gọi API |
| `be/src/modules/dictation` | API phía máy chủ |

## 1. API

Quy ước chung như các API hiện có: tiền tố `/api/v1`, `Authorization: Bearer`, kết quả bọc trong `{ "data": ... }`, lỗi trả `{ "message", "requestId" }` với `message` tiếng Việt.

### `GET /api/v1/dictation`

Máy chủ có bật nhận dạng giọng nói không (bật khi có `ASR_API_TOKEN`). `enabled: false` hoặc lỗi thì frontend **ẩn nút micrô**.

```json
{ "data": { "enabled": true } }
```

### `POST /api/v1/visits/{appointmentId}/dictation`

Gửi một đoạn ghi âm, nhận lại chữ.

- Body `multipart/form-data`, trường `file` (tên `dictation.wav`).
- Âm thanh: WAV PCM 16 bit, 1 kênh, 16 kHz. Mỗi yêu cầu là một đoạn, tối đa khoảng 25 giây (dưới 1 MB).
- Giới hạn 60 yêu cầu mỗi phút cho mỗi địa chỉ.
- Header `Idempotency-Key`.

```json
{ "data": { "transcript": "viêm da tiếp xúc dị ứng vùng cẳng tay", "suggestion": null } }
```

| Trường | Frontend dùng thế nào |
|---|---|
| `transcript` | Điền vào ô vừa bấm. Cần trả **đủ lời đọc**, không tóm tắt, không lược |
| `suggestion` | Luôn `null`, giữ để tương thích |

## 2. Backend

- Được ghi âm: bác sĩ đang ở bước ghi kết luận của lượt khám; `lab_technician` hoặc `medical_administrator` cùng phòng khám khi lượt khám có phiếu đang xử lý. KTV chỉ nhận `transcript`, không được xem phiếu khám.
- `super_administrator` không ghi được, theo quy tắc chung: quản trị nền tảng không ghi dữ liệu lâm sàng.
- Lời đọc chỉ đi tới dịch vụ Qwen ASR (`be/ai/qwen-asr`), không gửi cho Gemini hay bên thứ ba. `GEMINI_API_KEY` không còn dùng.
- Âm thanh và chữ nhận dạng không lưu ở máy chủ.
- Nếu reverse proxy có giới hạn tải lên thì phải từ 1 MB trở lên (mẫu nginx trong `be/nginx` đang để 25 MB).

## 3. Cấu hình frontend

Không cần biến môi trường mới và không có khóa API ở frontend. Địa chỉ dịch vụ nhận dạng và khóa của nó nằm ở backend.

| Việc | Cấu hình |
|---|---|
| Gọi API khi chạy dev | `/api` được chuyển tới `VITE_DEV_API_PROXY_TARGET` (mặc định `http://localhost:3000`), đặt trong `.env.admin.local` |
| Gọi API khi triển khai | Reverse proxy của host chuyển `/api` tới backend |
| Micrô | Trang phải chạy bằng HTTPS (hoặc `localhost`) và người dùng cho phép micrô |

Thu âm:

| Cấu hình | Giá trị | Lý do |
|---|---|---|
| `noiseSuppression`, `echoCancellation` | Tắt | Hai bộ lọc này có thể cắt mất tiếng nói nhỏ |
| `autoGainControl` | Bật | Tự tăng âm lượng khi nói xa micrô |
| `TAIL_MS` (`useDictation.ts`) | 600 ms | Thu thêm sau khi bấm dừng để không mất chữ cuối |
| `MAX_SECONDS` (`logic.ts`) | 300 | Tự dừng một lần ghi |
| Cắt đoạn (`logic.ts`) | Nghỉ 0,7 giây sau ít nhất 6 giây; không quá 25 giây | Đoạn quá ngắn thì nhận sai do thiếu ngữ cảnh |

Mỗi lúc chỉ một ô được ghi: bấm micrô ở ô khác thì ô đang ghi tự dừng và nhận phần chữ của nó.
