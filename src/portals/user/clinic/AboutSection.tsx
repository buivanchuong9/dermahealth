import Reveal from "./Reveal";
import { LAB } from "./content";
import "./AboutSection.css";

export default function AboutSection() {
  return (
    <section className="clinic-about">
      <Reveal from="left">
        <h2>Về chúng tôi</h2>
        <p>
          DermaHealth kết hợp thăm khám của bác sĩ với hồ sơ điện tử, để mỗi lần khám của bạn được ghi lại
          và theo dõi liền mạch.
        </p>
      </Reveal>
      <Reveal from="right" delay={0.15}>
        <div className="clinic-shine">
          <img src={LAB} alt="Sản phẩm chăm sóc da trong phòng thí nghiệm" />
        </div>
      </Reveal>
    </section>
  );
}
