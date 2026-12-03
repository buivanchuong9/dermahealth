import { Link } from "react-router-dom";
import { Button } from "antd";
import Reveal from "./Reveal";
import { useGuest } from "./useGuest";
import { CONTACT, GUEST_LINKS, LINKS } from "./content";
import "./ContactSection.css";

export default function ContactSection() {
  const { guest, open } = useGuest();
  const book = () => open("/app/appointments");

  return (
    <Reveal className="clinic-contact">
      <div className="clinic-contact__cols">
        <div>
          <h3>Về DermaHealth</h3>
          <p>Chăm sóc da toàn diện, theo dõi liền mạch qua hồ sơ điện tử.</p>
          {(guest ? GUEST_LINKS : LINKS).map((link) => (
            <Link key={link.to} to={link.to}>{link.label}</Link>
          ))}
        </div>
        {CONTACT.map((column) => (
          <div key={column.title}>
            <h3>{column.title}</h3>
            <dl>
              {column.rows.map((label) => (
                <div key={label}><dt>{label}</dt><dd>Đang cập nhật</dd></div>
              ))}
            </dl>
          </div>
        ))}
      </div>
      <Button type="primary" onClick={book}>Đặt lịch hẹn</Button>
      <small>Trường hợp khẩn cấp, hãy gọi 115 hoặc đến cơ sở y tế gần nhất.</small>
      <small>Kết quả phân tích AI chỉ để tham khảo, không thay thế chẩn đoán của bác sĩ.</small>
    </Reveal>
  );
}
