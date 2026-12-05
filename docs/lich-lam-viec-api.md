# Lịch làm việc bác sĩ và giờ khám: API

Phòng khám chỉ có **một cơ sở**. Bác sĩ đăng ký ca, bệnh nhân thấy giờ trống tương ứng. Giao diện không cho chọn cơ sở; frontend tự gửi một `clinicLocationId` duy nhất (`src/api/clinicSite.ts`).

Mã này lấy từ biến `VITE_CLINIC_LOCATION_ID` lúc build, **hai cổng phải khai giống nhau**. Chưa khai thì frontend lấy mã nhỏ nhất trong phân công của các bác sĩ.

Quy ước chung: tiền tố `/api/v1`, `Authorization: Bearer`, kết quả bọc trong `{ "data": ... }`, lỗi trả `{ "message", "requestId" }` với `message` tiếng Việt.

File frontend: `src/api/clinicSite.ts`, `src/api/clinical.ts`, `src/pages/PractitionerSchedule.tsx`, `src/pages/Appointments.tsx`, `src/components/appointments/DoctorProfile.tsx`.

## 1. Danh sách API

Đây là các đường dẫn đang có. Các API lịch làm việc và giờ trống vẫn nhận `?clinicLocationId=`.

| API | Ai gọi | Ghi chú |
|---|---|---|
| `GET /practitioners` | Mọi người đã đăng nhập | Giữ nguyên |
| `GET /practitioners/{id}/schedule` | Nhân viên, bệnh nhân (xem hồ sơ bác sĩ) | Trả `ScheduleConfig` |
| `PUT /practitioners/{id}/schedule` | Bác sĩ (của mình), quản trị | Body `{ windows }`, thay toàn bộ lịch tuần. Trả `ScheduleConfig` mới |
| `POST /practitioners/{id}/schedule-exceptions` | Bác sĩ, quản trị | Body `{ kind, startsAt, endsAt, reason? }`. Trả `ScheduleException` |
| `DELETE /practitioners/{id}/schedule-exceptions/{exceptionId}` | Bác sĩ, quản trị | Trả `{ deleted: true }` |
| `GET /practitioners/{id}/availability?clinicLocationId=…&date=YYYY-MM-DD&includeUnavailable=true` | Bệnh nhân, nhân viên | Trả `Availability` |

`POST /appointments` và `reschedules` giữ nguyên (nhận `slotId`).

## 2. Dữ liệu

`ScheduleConfig`:

```json
{
  "practitionerId": "…",
  "timezone": "Asia/Ho_Chi_Minh",
  "slotDurationMinutes": 30,
  "capacity": 1,
  "weeklySchedule": [
    { "id": "…", "dayOfWeek": 0, "startMinute": 480, "endMinute": 1020, "effectiveFrom": "2026-12-05", "effectiveTo": null }
  ],
  "exceptions": [
    { "id": "…", "kind": "override", "startsAt": "…", "endsAt": "…", "reason": "Ca trực" }
  ]
}
```

- `dayOfWeek`: 0 = Chủ nhật … 6 = Thứ 7.
- `startMinute`, `endMinute`: số phút từ 00:00 theo giờ Việt Nam. `0` là giá trị hợp lệ.
- `kind`: `override` là ca làm thêm theo ngày, `unavailable` là nghỉ.

`Availability`:

```json
{
  "practitionerId": "…",
  "timezone": "Asia/Ho_Chi_Minh",
  "date": "2026-12-06",
  "workingDay": true,
  "slotDurationMinutes": 30,
  "capacity": 1,
  "schedule": { "startsAt": "…", "endsAt": "…", "breaks": [] },
  "slots": [
    { "slotId": "…", "startsAt": "…", "endsAt": "…", "capacity": 1, "bookedCount": 0, "remainingCapacity": 1, "status": "AVAILABLE", "selectable": true, "unavailableReason": null }
  ],
  "nextAvailableDates": [
    { "date": "2026-12-07", "availableSlotCount": 19, "firstAvailableAt": "…" }
  ]
}
```

`status`: `AVAILABLE`, `FULL`, `BLOCKED`, `BREAK`, `LEAVE`, `PAST`, `CANCELLED`.

## 3. Quy tắc máy chủ phải làm

- **Một nguồn dữ liệu:** `availability` tính từ đúng lịch mà `PUT schedule` vừa lưu, cộng các ngoại lệ. Lưu xong là lần gọi kế tiếp phải thấy ngay, không trả cache cũ.
- **Cả 7 ngày:** Thứ 7, Chủ nhật có ca thì `workingDay: true` và có khung giờ.
- **Hiệu lực:** ca dùng được khi `effectiveFrom <= date` và (`effectiveTo` rỗng hoặc `date <= effectiveTo`), so theo ngày giờ Việt Nam.
- **Khung đã qua:** vẫn trả trong `slots` với `status: "PAST"`, `selectable: false`.
- **Gợi ý:** `nextAvailableDates` gồm các ngày sau `date` còn khung trống, xếp tăng dần, không bỏ sót ngày nào.
- **Đổi ca khi đã có lịch hẹn:** không tự xóa lịch hẹn đã đặt.
- **Đặt trùng:** khung đã kín thì `POST /appointments` trả 409.

## 4. Dữ liệu cần dọn về một cơ sở

- Mọi bác sĩ, lễ tân, phòng khám được phân công vào đúng cơ sở duy nhất; gỡ phân công thừa.
- Chuyển lịch làm việc, ngoại lệ và lịch hẹn của cơ sở cũ sang cơ sở duy nhất. Một bác sĩ có hai lịch khác nhau thì giữ **lịch lưu gần nhất**.
- Cơ sở thừa chuyển sang ngừng hoạt động.

## 5. Cách nghiệm thu

1. Bác sĩ thêm ca Chủ nhật 08:00–17:00, bấm Lưu.
2. Bệnh nhân chọn Chủ nhật gần nhất: có 18 khung từ 08:00 đến 16:30.
3. Bác sĩ đổi ca thành 08:00–12:00: trang đặt lịch còn 8 khung sau tối đa 15 giây.
4. Bác sĩ xóa ca: trang đặt lịch báo không có ca khám.
5. Đặt một khung: khung đó chuyển `FULL`.
