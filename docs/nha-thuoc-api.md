# Nhà thuốc của phòng khám: nghiệp vụ, cơ sở dữ liệu và API

Phòng khám bán sẵn thuốc bôi và sản phẩm chăm sóc da đơn giản. Khám xong, phiếu của bệnh nhân gợi ý sản phẩm; mua hay không tùy bệnh nhân. Frontend đã nối sẵn theo tài liệu này, **chưa chạy thử với API thật**. Backend cần trả đúng tên trường.

Quy ước chung: tiền tố `/api/v1`, `Authorization: Bearer`, kết quả bọc trong `{ "data": ... }`, lỗi trả `{ "message", "requestId" }` với `message` tiếng Việt. Mọi `POST`/`PATCH`/`PUT` có header `Idempotency-Key`. Tiền là số nguyên VND. Thời gian là ISO-8601.

File frontend: `src/api/pharmacy.ts`, `src/pages/pharmacy/`, `src/pages/visits/VisitProductsCard.tsx`.

## 1. Thay đổi ở lượt khám (bắt buộc làm cùng)

- **Bỏ trạng thái `awaiting_pharmacy`.** `sign_electronic` và `confirm_paper_signature` luôn chuyển sang `closed`, dù có đơn thuốc hay không.
- Bỏ thao tác `dispense`, `close_without_purchase`.
- Chuyển mọi lượt khám đang `awaiting_pharmacy` (kể cả trong `history`) sang `closed`, lịch hẹn tương ứng thành `done`. Frontend đang tạm coi `awaiting_pharmacy` là `closed`; xong bước này thì bỏ đoạn `finished` trong `src/api/visit.ts`.

Trạng thái phía nhà thuốc lưu **riêng**, không đổi trạng thái lượt khám:

| Mã | Hiển thị cho dược sĩ | Khi nào |
|---|---|---|
| `pending` | Chờ gợi ý | Phiếu vừa ký, chưa có sản phẩm gợi ý |
| `suggested` | Đã gợi ý | Danh sách gợi ý không rỗng (bác sĩ hoặc dược sĩ chọn) |
| `sold` | Đã bán | Đã ghi nhận bán tại quầy, hoặc có đơn online `completed` |

Xóa hết gợi ý thì về `pending`; đã `sold` thì giữ `sold`.

## 2. Phân quyền

Vai trò `pharmacist` đã có, đăng nhập cổng admin, mời được ở "Quản lý nhân sự". Frontend chỉ còn hiện: Phiếu khám & gợi ý, Đơn đặt online, Sản phẩm & quầy thuốc, Hồ sơ, Cài đặt, Hỗ trợ.

Backend phải thu quyền tương ứng: `pharmacist` **không** gọi được `GET /visits`, `GET /visits/{id}`, `POST /visit-scans`, hồ sơ bệnh án, hàng đợi công việc (trả 403). Dược sĩ chỉ xem phiếu qua `/pharmacy/*`.

"Nhà thuốc" bên dưới là `pharmacist`, `medical_administrator`, `super_administrator`.

| API | Ai được gọi |
|---|---|
| `GET /products` | Nhà thuốc, `doctor` |
| `POST /products`, `PATCH /products/{id}`, `POST /products/{id}/image` | Nhà thuốc |
| `GET /pharmacy/counter` | Nhà thuốc |
| `PUT /pharmacy/counter` | Nhà thuốc |
| `/pharmacy/visits*`, `/pharmacy/visit-scans`, `GET /product-orders` | Nhà thuốc |
| `POST /visits/{appointmentId}/product-orders` | Bệnh nhân của lượt khám |
| `POST /product-orders/{id}/actions` | Nhà thuốc (mọi thao tác); bệnh nhân chủ đơn (chỉ `cancel` khi `new`) |

Chưa gắn mã quyền riêng (`module.*`).

### Tài khoản dược sĩ cần tạo sẵn

Frontend không tạo được tài khoản; backend thêm vào dữ liệu khởi tạo (seed):

| Trường | Giá trị |
|---|---|
| Email | `duocsi@dermahealth.vn` (đổi được) |
| Tên hiển thị | Dược sĩ phòng khám |
| Vai trò (`memberships[].role`) | **chỉ** `pharmacist`, thuộc cùng tổ chức và cơ sở với bác sĩ |
| Trạng thái | `active`, đăng nhập được ngay |
| Mật khẩu | Lấy từ biến môi trường khi seed (ví dụ `SEED_PHARMACIST_PASSWORD`), **không** ghi vào mã nguồn hay tài liệu; gửi riêng cho người kiểm thử |

Seed chạy lại nhiều lần không được tạo trùng tài khoản. Cách khác không cần seed: quản trị mời ở "Quản lý nhân sự", chọn vai trò Dược sĩ, người được mời đặt mật khẩu qua liên kết kích hoạt.

Để đăng nhập xong thấy đúng giao diện:

- `POST /auth/sessions` từ cổng admin chấp nhận vai trò `pharmacist`; `GET /me` trả `memberships` có `role: "pharmacist"`.
- `GET /me/permissions` của vai trò này phải có `module.settings.access` và `module.support.access`, thiếu thì mục Cài đặt, Hỗ trợ bị ẩn. Ba màn nhà thuốc không cần mã quyền.
- Đăng nhập xong frontend tự vào `/app/pharmacy`.

## 3. Cơ sở dữ liệu

Tên bảng, cột là gợi ý; kiểu viết theo PostgreSQL.

**`products`**

| Cột | Kiểu | Ghi chú |
|---|---|---|
| `id` | uuid PK | |
| `name` | varchar(200) not null | |
| `unit` | varchar(30) not null | tuýp, chai, hộp |
| `price` | integer not null, `>= 0` | VND |
| `stock` | integer not null, `>= 0` | ràng buộc ở cơ sở dữ liệu để không bán âm |
| `uses` | varchar(1000) not null | công dụng |
| `usage` | varchar(1000) not null | cách dùng |
| `image_path` | text null | |
| `active` | boolean not null default true | không xóa sản phẩm, chỉ ngừng bán |
| `version` | integer not null default 1 | |
| `created_at`, `updated_at` | timestamptz | |

**`pharmacy_counter`** (một dòng cho mỗi cơ sở): `floor` varchar(50), `room` varchar(100), `note` varchar(200) null.

**`visit_pharmacy`** (một dòng cho mỗi lượt khám đã ký): `appointment_id` unique FK, `status`, `signed_at`, `version`. Tạo trong cùng giao dịch với thao tác ký; tạo bù cho lượt khám đã ký trước đó.

**`visit_product_suggestions`**: `appointment_id` FK, `product_id` FK, `quantity` (`> 0`), `note` varchar(500) null, `suggested_by_user_id`, `created_at`. Unique `(appointment_id, product_id)`.

**`product_orders`**: `id`, `code` unique (ví dụ `DH-000123`), `appointment_id` FK, `patient_id` FK, `channel` (`online`, `counter`), `status`, `fulfillment` (`pickup`, `delivery`, null), `phone`, `address` null, `note` null, `total`, `cancel_reason` null, `version`, `created_by`, `created_at`.

**`product_order_items`**: `order_id` FK, `product_id` FK, `name`, `unit`, `price`, `quantity`. Chép tên, đơn vị, giá tại lúc đặt; đổi giá về sau không đổi đơn cũ.

**`product_order_events`** (chỉ thêm): `order_id`, `status`, `by_user_id`, `at`, `note`.

## 4. API

### Sản phẩm

`Product`:

```json
{
  "id": "…", "name": "Kem dưỡng phục hồi B5", "unit": "tuýp", "price": 185000, "stock": 24,
  "uses": "Làm dịu, phục hồi hàng rào da", "usage": "Bôi lớp mỏng, sáng và tối",
  "imageUrl": "/api/v1/public/product-images/….webp", "active": true, "version": 3
}
```

| API | Body / trả về |
|---|---|
| `GET /products` | `Product[]`, mọi sản phẩm kể cả ngừng bán, sắp theo tên |
| `POST /products` | `{ name, unit, price, stock, uses, usage, active }` → `Product` |
| `PATCH /products/{id}` | Như trên kèm `version`. `version` cũ trả 409 |
| `POST /products/{id}/image` | `multipart/form-data`, trường `file` (jpg, png, webp, tối đa 5 MB) → `Product` |

`imageUrl` phải **mở được không cần token** (frontend dùng thẳng trong thẻ `img`), đường dẫn cùng origin.

### Nơi mua

`GET /pharmacy/counter` → `{ "floor": "Tầng 1", "room": "Quầy thuốc P.102", "note": "8:00 - 20:00" }` hoặc `data: null` nếu chưa khai.
`PUT /pharmacy/counter` nhận cùng ba trường (`note` không bắt buộc).

### Phiếu phía nhà thuốc

`PharmacyVisit` (mảng rỗng trả `[]`, không bỏ trường):

```json
{
  "appointmentId": "…", "status": "pending", "signedAt": "…", "doctorName": "BS. …",
  "patientName": "…", "patientCode": "PT-1002", "dateOfBirth": "2005-01-01", "gender": "male",
  "allergies": [], "chronicConditions": [], "currentMedications": [],
  "diagnosis": "Viêm da tiếp xúc", "advice": "Tránh chất kích ứng",
  "medications": [{ "name": "…", "dose": "…", "frequency": "…", "durationDays": 7, "instructions": "…" }],
  "suggestions": [],
  "version": 1
}
```

**Không** trả ảnh bệnh, xét nghiệm, lịch sử, CCCD, địa chỉ, bảo hiểm.

`ProductSuggestion`:

```json
{
  "productId": "…", "name": "…", "unit": "tuýp", "price": 185000, "uses": "…", "usage": "…",
  "imageUrl": null, "available": true, "quantity": 1, "note": null, "suggestedBy": "DS. Lan"
}
```

`available` = sản phẩm đang bán và `stock > 0`. `suggestedBy` là tên hiển thị của người thêm dòng đó.

| API | Body / trả về |
|---|---|
| `GET /pharmacy/visits` | `PharmacyVisit[]` sắp theo `signedAt` mới nhất trước: **mọi** phiếu `pending` và 200 phiếu gần nhất của các trạng thái khác. Frontend hỏi lại mỗi 10 giây |
| `POST /pharmacy/visit-scans` | `{ code }` là `qrCode` của phiếu → `PharmacyVisit`. Mã sai: 404; phiếu chưa ký: 409 "Phiếu chưa được bác sĩ ký." |
| `PUT /pharmacy/visits/{appointmentId}/suggestions` | `{ version, items: [{ productId, quantity, note? }] }` **thay toàn bộ** danh sách (rỗng là xóa hết). Dòng giữ nguyên `productId` thì giữ người gợi ý cũ. → `PharmacyVisit` |
| `POST /pharmacy/visits/{appointmentId}/sales` | `{ version, items: [{ productId, quantity }] }`. Trong một giao dịch: trừ tồn kho, tạo đơn `counter` trạng thái `completed`, chuyển phiếu sang `sold`. Không đủ hàng: 409 kèm tên sản phẩm. → `PharmacyVisit` |

### Gợi ý của bác sĩ

`POST /visits/{appointmentId}/actions` với `action: "submit_conclusion"` nhận thêm `suggestedProducts: [{ productId, quantity, note? }]` (không bắt buộc). Có trường này thì thay danh sách gợi ý; không có thì giữ nguyên. Bệnh nhân **chỉ thấy gợi ý sau khi ký**.

### Trường thêm trong `VisitDetail`

`GET /visits/{appointmentId}` và các API trả `VisitDetail` thêm:

```json
{
  "productSuggestions": [],
  "productOrders": [],
  "pharmacyCounter": { "floor": "Tầng 1", "room": "Quầy thuốc P.102", "note": null },
  "canOrderProducts": true
}
```

- `productSuggestions`: `ProductSuggestion[]`. Chưa ký thì chỉ trả cho bác sĩ, bệnh nhân nhận `[]`.
- `productOrders`: `ProductOrder[]` của lượt khám.
- `canOrderProducts`: `true` khi người gọi là bệnh nhân của lượt khám và phiếu đã ký.

### Đơn hàng

`ProductOrder`:

```json
{
  "id": "…", "code": "DH-000123", "appointmentId": "…", "channel": "online", "status": "new",
  "patientName": "…", "patientCode": "PT-1002", "phone": "0901234567",
  "fulfillment": "delivery", "address": "12 Lê Lợi", "note": null,
  "items": [{ "productId": "…", "name": "…", "unit": "tuýp", "price": 185000, "quantity": 2 }],
  "total": 370000, "createdAt": "…", "cancelReason": null,
  "allowedActions": ["confirm", "cancel"], "version": 1
}
```

`POST /visits/{appointmentId}/product-orders`: `{ items: [{ productId, quantity }], fulfillment, phone, address?, note? }` → `ProductOrder`.

- Chỉ đặt được sản phẩm đang có trong danh sách gợi ý của phiếu.
- `delivery` bắt buộc `address`. Giá và tổng do máy chủ tính. Thanh toán khi nhận hàng.

`GET /product-orders` → `ProductOrder[]` mới nhất trước: mọi đơn chưa kết thúc và 200 đơn `completed`/`cancelled` gần nhất.

`POST /product-orders/{id}/actions`: `{ action, version, reason? }` → `ProductOrder`.

| `action` | Từ | Sang | Tồn kho |
|---|---|---|---|
| `confirm` | `new` | `confirmed` | Trừ; không đủ trả 409 |
| `ready` | `confirmed` | `ready` | |
| `complete` | `ready` | `completed` | Phiếu sang `sold` |
| `cancel` | `new`, `confirmed`, `ready` | `cancelled` | Cộng lại nếu đã trừ. Nhà thuốc phải gửi `reason` |

`allowedActions` tính theo cả trạng thái và người gọi. `version` cũ trả 409.

### Thông báo (nên có)

Đơn mới báo cho dược sĩ; đơn `confirmed`, `ready`, `cancelled` và gợi ý mới báo cho bệnh nhân.

## 4b. Cửa hàng cho bệnh nhân (đặt mua không cần lượt khám)

Trang "Cửa hàng" trong cổng bệnh nhân (`/app/store`) đã làm xong phía giao diện và gọi sẵn 3 API dưới đây. Backend làm đúng hợp đồng này là chạy được, không cần sửa giao diện. Sản phẩm, đơn hàng và hàng đợi của dược sĩ dùng chung với mục 4, **không có bảng mới**.

### Quyền

| API | Ai được gọi |
|---|---|
| `GET /store/products` | Bệnh nhân (`patient`) đã đăng nhập |
| `POST /store/orders` | Bệnh nhân đã đăng nhập |
| `GET /store/orders` | Bệnh nhân đã đăng nhập, chỉ thấy đơn của chính mình |
| Hủy đơn: `POST /product-orders/{id}/actions` với `cancel` | Bệnh nhân chủ đơn, chỉ khi `new` (đã có ở mục 4) |

Dược sĩ vẫn xử lý đơn qua `GET /product-orders` và `POST /product-orders/{id}/actions` như mục 4.

### `GET /store/products`

→ `StoreProduct[]`, chỉ sản phẩm `active = true`. Sắp xếp ổn định (đề xuất: theo `name`).

```json
{
  "id": "…", "name": "Kem chống nắng SPF50", "unit": "tuýp", "price": 185000,
  "uses": "Chống nắng phổ rộng cho da nhạy cảm", "usage": "Thoa trước khi ra nắng 15 phút",
  "imageUrl": "https://…/products/abc.jpg", "available": true
}
```

- `available = stock > 0`. **Không trả số tồn kho.**
- `imageUrl` là ảnh công khai dùng thẳng cho thẻ `img`, có thể `null`.

### `POST /store/orders`

Body: `{ items: [{ productId, quantity }], fulfillment, phone, address?, note? }` → `ProductOrder` (cùng dạng ở mục 4).

- Đơn tạo ra có `channel: "online"`, `appointmentId: null`, `status: "new"`. Dược sĩ thấy đơn này trong "Đơn đặt online" như các đơn khác.
- `fulfillment`: `pickup` (nhận tại quầy) hoặc `delivery` (giao tận nơi). `delivery` bắt buộc `address`.
- `items` không rỗng, tối đa 30 dòng, mỗi dòng `quantity` từ 1 đến 99, không trùng `productId`.
- Máy chủ tự tính giá và `total` theo giá hiện tại, **không tin giá từ client**. Chưa tính phí giao hàng. Thanh toán khi nhận hàng.
- Chưa trừ tồn kho ở bước tạo đơn, tồn kho trừ khi dược sĩ `confirm` như hiện tại.
- Lỗi: `400` thiếu trường hoặc `address` khi giao tận nơi; `404` hoặc `409` sản phẩm đã ngừng bán hoặc hết hàng, **thông báo nên có tên sản phẩm** (giao diện hiện nguyên văn); `403` không phải bệnh nhân.
- Nên chống gửi trùng: nhận header `Idempotency-Key` nếu có.

### `GET /store/orders`

→ `ProductOrder[]` của người gọi, mới nhất trước, gồm đơn `online` kể cả đơn gắn lượt khám (`appointmentId` khác `null`); tối đa 100 đơn gần nhất. `allowedActions` tính cho bệnh nhân: `["cancel"]` khi `new`, còn lại để rỗng.

### Thông báo (nên có)

Đơn mới báo cho dược sĩ; đơn `confirmed`, `ready`, `cancelled` báo cho bệnh nhân (đã có ở mục 4, đơn của cửa hàng đi chung đường này).

### Nghiệm thu

1. Bệnh nhân chưa từng khám đăng nhập, vào "Cửa hàng": thấy sản phẩm đang bán, sản phẩm hết hàng có nhãn "Tạm hết hàng" và không thêm vào giỏ được.
2. Thêm 2 sản phẩm vào giỏ, đặt `pickup`: đơn xuất hiện ở "Đơn của tôi" trạng thái "Mới đặt", dược sĩ thấy đơn ở "Đơn đặt online".
3. Đặt `delivery` không điền địa chỉ: máy chủ trả 400.
4. Dược sĩ xác nhận, chuẩn bị xong, đã giao: bệnh nhân thấy trạng thái đổi theo trong tối đa 30 giây.
5. Bệnh nhân hủy đơn `new` được; đơn `confirmed` trở đi thì không còn nút hủy.
6. Sản phẩm hết hàng ngay lúc đặt: máy chủ trả 409 kèm tên sản phẩm, giao diện hiện đúng câu đó.

## 5. Nghiệm thu

1. Đăng nhập cổng admin bằng tài khoản dược sĩ (mục 2): vào thẳng "Phiếu khám & gợi ý", menu làm việc chỉ có 3 mục nhà thuốc.
2. Dược sĩ khai nơi mua, thêm 2 sản phẩm có ảnh và tồn kho.
3. Bác sĩ khám và ký: phiếu thành "Đã xong"; dược sĩ thấy phiếu ở "Chờ gợi ý" trong tối đa 10 giây.
4. Dược sĩ quét QR, thêm gợi ý, lưu: phiếu thành "Đã gợi ý"; bệnh nhân thấy khung gợi ý và nơi mua, trạng thái khám vẫn "Đã xong".
5. Bệnh nhân đặt online; dược sĩ xác nhận → chuẩn bị xong → đã giao: tồn kho giảm đúng, phiếu thành "Đã bán".
6. `pharmacist` gọi `GET /visits/{id}` nhận 403.

## 6. Chưa làm

Thanh toán online, phí giao hàng, nhập kho theo lô và hạn dùng, báo cáo doanh thu.
