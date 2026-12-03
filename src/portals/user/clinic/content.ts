// Chữ và ảnh của trang Phòng khám. Đổi nội dung chỉ cần sửa file này.
export const HERO = encodeURI("/Anh LOGIN.png");
export const LAB = encodeURI("/anh LOGIN 2.jpg");
export const COLLAGE = encodeURI("/ANH LOGIN 3.png");
export const SERVICES = [
  { photo: COLLAGE, position: "30% 0%", size: "200%", title: "Khám da liễu tổng quát", text: "Thăm khám và tư vấn các vấn đề về da, tóc, móng." },
  { photo: COLLAGE, position: "80% 0%", size: "200%", title: "Mụn và sẹo mụn", text: "Đánh giá tình trạng và xây dựng phác đồ phù hợp." },
  { photo: HERO, position: "30% 60%", size: "cover", title: "Viêm da và dị ứng", text: "Theo dõi viêm da cơ địa, viêm da tiếp xúc, mề đay." },
  { photo: encodeURI("/anh login 4.jpg"), position: "60% 50%", size: "cover", title: "Bệnh da mạn tính", text: "Đồng hành lâu dài với vảy nến, chàm, rối loạn sắc tố." },
];

// Bốn góc của ảnh ghép COLLAGE
export const GALLERY = [
  { position: "0% 0%", caption: "Thăm khám", text: "Bác sĩ trực tiếp quan sát và tư vấn." },
  { position: "100% 0%", caption: "Điều trị", text: "Thực hiện thủ thuật theo phác đồ." },
  { position: "0% 100%", caption: "Chăm sóc da", text: "Sản phẩm và hướng dẫn chăm sóc." },
  { position: "100% 100%", caption: "Soi da", text: "Phóng đại để xem kỹ tổn thương." },
];

export const STEPS = [
  {
    photo: COLLAGE, position: "100% 100%", title: "Đặt lịch", text: "Chọn bác sĩ và khung giờ phù hợp.",
    detail: ["Vào mục Lịch hẹn", "Chọn khám tại phòng khám hoặc trực tuyến", "Chọn bác sĩ, ngày và giờ còn trống"],
  },
  {
    photo: COLLAGE, position: "0% 100%", title: "Check-in", text: "Đưa mã QR tại quầy lễ tân.",
    detail: ["Mở chi tiết lịch hẹn để lấy mã QR", "Đưa mã cho lễ tân khi đến nơi", "Chờ gọi số vào phòng khám"],
  },
  {
    photo: COLLAGE, position: "0% 0%", title: "Khám và điều trị", text: "Bác sĩ chẩn đoán và lên phác đồ.",
    detail: ["Mô tả triệu chứng với bác sĩ", "Bác sĩ thăm khám và soi da", "Nhận phác đồ và đơn thuốc nếu cần"],
  },
  {
    photo: HERO, position: "30% 60%", title: "Theo dõi sau khám", text: "Cập nhật diễn tiến và tái khám đúng hẹn.",
    detail: ["Gửi ảnh để theo dõi tiến triển", "Báo ngay khi da có dấu hiệu bất thường", "Tái khám theo lịch nhắc"],
  },
];

export const LINKS = [
  { to: "/app/appointments", label: "Đặt lịch hẹn" },
  { to: "/app/records", label: "Hồ sơ của tôi" },
  { to: "/app/ai-analysis", label: "Phân tích da AI" },
  { to: "/app/support", label: "Hỗ trợ" },
];

export const GUEST_LINKS = [
  { to: "/login", label: "Đăng nhập" },
  { to: "/register", label: "Đăng ký" },
];

export const CONTACT = [
  { title: "Liên hệ", rows: ["Địa chỉ", "Hotline", "Email", "Zalo / Facebook"] },
  { title: "Giờ làm việc", rows: ["Thứ 2 – Thứ 6", "Thứ 7, Chủ nhật", "Nghỉ lễ"] },
];
