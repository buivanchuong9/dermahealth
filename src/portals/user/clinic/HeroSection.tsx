import { useLayoutEffect, useRef } from "react";
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { Button } from "antd";
import { Calendar } from "lucide-react";
import Reveal from "./Reveal";
import { tilt, untilt } from "./tilt";
import { useGuest } from "./useGuest";
import { HERO } from "./content";
import "./HeroSection.css";

export default function HeroSection() {
  const { guest, open } = useGuest();
  const still = useReducedMotion();
  const container = useRef<HTMLElement | null>(null);
  const hero = useRef<HTMLElement>(null);

  // Cả hai bản đều cuộn trong một khung riêng chứ không cuộn cửa sổ.
  // Phải khai báo trước useScroll để ref có sẵn khi nó bắt đầu theo dõi.
  useLayoutEffect(() => {
    container.current = document.querySelector<HTMLElement>(".patient-content, .clinic-public__scroll");
  }, []);

  const heroScroll = useScroll({ container, target: hero, offset: ["start start", "end start"] });
  const imageY = useTransform(heroScroll.scrollYProgress, [0, 1], [0, 110]);
  const textY = useTransform(heroScroll.scrollYProgress, [0, 1], [0, -50]);

  const book = () => open("/app/appointments");

  return (
    <section ref={hero} className="clinic-hero">
      <motion.div className="clinic-hero__text" style={still ? undefined : { y: textY }}>
        {["Phòng khám da liễu", "DermaHealth"].map((line, i) => (
          <Reveal key={line} from="left" delay={i * 0.15}>
            <h1>{line}</h1>
          </Reveal>
        ))}
        <Reveal from="left" delay={0.3}>
          <p>Chăm sóc da toàn diện: thăm khám, điều trị và đồng hành cùng làn da của bạn.</p>
        </Reveal>
        <Reveal delay={0.45} className="clinic-actions">
          <Button type="primary" size="large" icon={<Calendar size={16} />} onClick={book}>Đặt lịch hẹn</Button>
          <Button size="large" onClick={() => open("/app/dashboard")}>{guest ? "Đăng nhập" : "Lịch và hồ sơ của tôi"}</Button>
        </Reveal>
      </motion.div>
      <Reveal from="right" delay={0.2}>
      <div className="clinic-hero__stage">
        <motion.div className="clinic-hero__frame" style={still ? undefined : { y: imageY }}>
          <div className="clinic-hero__tilt" onPointerMove={still ? undefined : tilt} onPointerLeave={untilt}>
            <img src={HERO} alt="Bác sĩ soi da cho người bệnh" />
          </div>
        </motion.div>
        <span className="clinic-orb clinic-orb--a" aria-hidden />
        <span className="clinic-orb clinic-orb--b" aria-hidden />
      </div>
      </Reveal>
    </section>
  );
}
