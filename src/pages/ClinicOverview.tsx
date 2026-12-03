import { useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { Button } from "antd";
import { Calendar } from "lucide-react";
import "./ClinicOverview.css";

const HERO = encodeURI("/Anh LOGIN.png");
const LAB = encodeURI("/anh LOGIN 2.jpg");
const COLLAGE = encodeURI("/ANH LOGIN 3.png");
/** Vị trí xuất phát: trượt từ hai bên vào, hoặc nhảy nhẹ từ dưới lên. */
const FROM = { left: { x: -140, y: 0 }, right: { x: 140, y: 0 }, up: { x: 0, y: 50 } };

const SERVICES = [
  { photo: COLLAGE, position: "30% 0%", size: "200%", title: "Khám da liễu tổng quát", text: "Thăm khám và tư vấn các vấn đề về da, tóc, móng." },
  { photo: COLLAGE, position: "80% 0%", size: "200%", title: "Mụn và sẹo mụn", text: "Đánh giá tình trạng và xây dựng phác đồ phù hợp." },
  { photo: HERO, position: "30% 60%", size: "cover", title: "Viêm da và dị ứng", text: "Theo dõi viêm da cơ địa, viêm da tiếp xúc, mề đay." },
  { photo: encodeURI("/anh login 4.jpg"), position: "60% 50%", size: "cover", title: "Bệnh da mạn tính", text: "Đồng hành lâu dài với vảy nến, chàm, rối loạn sắc tố." },
];

// Bốn góc của ảnh ghép COLLAGE
const GALLERY = [
  { position: "0% 0%", caption: "Thăm khám" },
  { position: "100% 0%", caption: "Điều trị" },
  { position: "0% 100%", caption: "Chăm sóc da" },
  { position: "100% 100%", caption: "Soi da" },
];

const STEPS = [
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

const LINKS = [
  { to: "/app/appointments", label: "Đặt lịch hẹn" },
  { to: "/app/records", label: "Hồ sơ của tôi" },
  { to: "/app/ai-analysis", label: "Phân tích da AI" },
  { to: "/app/support", label: "Hỗ trợ" },
];

const CONTACT = [
  { title: "Liên hệ", rows: ["Địa chỉ", "Hotline", "Email", "Zalo / Facebook"] },
  { title: "Giờ làm việc", rows: ["Thứ 2 – Thứ 6", "Thứ 7, Chủ nhật", "Nghỉ lễ"] },
];

/**
 * Kéo xuống tới đâu thì bung ra tới đó và giữ nguyên; kéo ngược lên để mục
 * trôi xuống khỏi màn hình thì thu lại. Khung ngoài đứng yên để đo vị trí,
 * chỉ lớp trong chuyển động nên không bị nhấp nháy ở mép.
 */
function Reveal({ children, delay = 0, className, from = "up" }: {
  children: ReactNode;
  delay?: number;
  className?: string;
  from?: keyof typeof FROM;
}) {
  const [shown, setShown] = useState(false);
  return (
    <motion.div
      viewport={{ amount: 0.2 }}
      onViewportEnter={() => setShown(true)}
      onViewportLeave={(entry) => {
        // top > 0: mục nằm phía dưới, tức là người dùng đang kéo lên
        if (entry && entry.boundingClientRect.top > 0) setShown(false);
      }}
    >
      <motion.div
        className={className}
        initial="hidden"
        animate={shown ? "shown" : "hidden"}
        variants={{
          hidden: { opacity: 0, ...FROM[from], transition: { duration: 0.3 } },
          shown: { opacity: 1, x: 0, y: 0, transition: { type: "spring", stiffness: 120, damping: 15, delay } },
        }}
      >
        {children}
      </motion.div>
    </motion.div>
  );
}

/** Nghiêng 3D theo con trỏ; chỉ đổi biến CSS nên không render lại. */
function tilt(event: PointerEvent<HTMLElement>) {
  if (event.pointerType !== "mouse") return;
  const el = event.currentTarget;
  const box = el.getBoundingClientRect();
  el.style.setProperty("--ry", `${((event.clientX - box.left) / box.width - 0.5) * 16}deg`);
  el.style.setProperty("--rx", `${(0.5 - (event.clientY - box.top) / box.height) * 16}deg`);
}

function untilt(event: PointerEvent<HTMLElement>) {
  event.currentTarget.style.removeProperty("--rx");
  event.currentTarget.style.removeProperty("--ry");
}

/** Trang giới thiệu phòng khám, là trang đầu tiên bệnh nhân thấy sau khi đăng nhập. */
export default function ClinicOverview() {
  const navigate = useNavigate();
  const still = useReducedMotion();
  const container = useRef<HTMLElement | null>(null);
  const hero = useRef<HTMLElement>(null);
  const gallery = useRef<HTMLElement>(null);

  // Cổng bệnh nhân cuộn trong .patient-content chứ không cuộn cửa sổ.
  // Phải khai báo trước useScroll để ref có sẵn khi nó bắt đầu theo dõi.
  useLayoutEffect(() => {
    container.current = document.querySelector<HTMLElement>(".patient-content");
  }, []);

  const heroScroll = useScroll({ container, target: hero, offset: ["start start", "end start"] });
  const imageY = useTransform(heroScroll.scrollYProgress, [0, 1], [0, 110]);
  const textY = useTransform(heroScroll.scrollYProgress, [0, 1], [0, -50]);

  const galleryScroll = useScroll({ container, target: gallery, offset: ["start end", "end start"] });
  const galleryX = useTransform(galleryScroll.scrollYProgress, [0.15, 0.85], ["4%", "-45%"]);

  const book = () => navigate("/app/appointments");

  return (
    <div className="clinic">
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
            <Button size="large" onClick={() => navigate("/app/dashboard")}>Lịch và hồ sơ của tôi</Button>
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

      <section>
        <Reveal from="left"><h2>Dịch vụ</h2></Reveal>
        <div className="clinic-grid">
          {SERVICES.map(({ photo, position, size, title, text }, i) => (
            <Reveal key={title} from={i < 2 ? "left" : "right"} delay={i * 0.12}>
              <article className="clinic-card clinic-card--service" onPointerMove={still ? undefined : tilt} onPointerLeave={untilt}>
                <span
                  className="clinic-card__photo"
                  style={{ backgroundImage: `url("${photo}")`, backgroundPosition: position, backgroundSize: size === "cover" ? "cover" : "auto 200%" }}
                  aria-hidden
                />
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            </Reveal>
          ))}
        </div>
      </section>

      <section ref={gallery} className="clinic-gallery">
        <Reveal from="left"><h2>Không gian và thiết bị</h2></Reveal>
        <div className="clinic-gallery__window">
          <motion.div className="clinic-gallery__track" style={still ? undefined : { x: galleryX }}>
            {GALLERY.map((item) => (
              <figure key={item.caption}>
                <div
                  role="img"
                  aria-label={item.caption}
                  style={{ backgroundImage: `url("${COLLAGE}")`, backgroundPosition: item.position }}
                />
                <figcaption>{item.caption}</figcaption>
              </figure>
            ))}
          </motion.div>
        </div>
      </section>

      <section>
        <Reveal from="left"><h2>Quy trình khám</h2></Reveal>
        <Reveal className="clinic-steps">
          {STEPS.map(({ photo, position, title, text, detail }, i) => (
            <motion.div
              key={title}
              className="clinic-step"
              variants={{
                hidden: { opacity: 0, x: still ? 0 : -60 },
                shown: { opacity: 1, x: 0, transition: { duration: 1.1, ease: "easeOut", delay: 0.2 + i * 0.55 } },
              }}
            >
              {/* tabIndex: bàn phím và màn cảm ứng cũng mở được phần chi tiết */}
              <article className="clinic-step__card" tabIndex={0}>
                <div className="clinic-step__media">
                  <span
                    className="clinic-step__photo"
                    style={{ backgroundImage: `url("${photo}")`, backgroundPosition: position, backgroundSize: photo === COLLAGE ? "auto 200%" : "cover" }}
                    aria-hidden
                  />
                  <b aria-hidden>{i + 1}</b>
                  <ul>
                    {detail.map((line) => <li key={line}>{line}</li>)}
                  </ul>
                </div>
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            </motion.div>
          ))}
        </Reveal>
      </section>

      <Reveal className="clinic-contact">
        <div className="clinic-contact__cols">
          <div>
            <h3>Về DermaHealth</h3>
            <p>Chăm sóc da toàn diện, theo dõi liền mạch qua hồ sơ điện tử.</p>
            {LINKS.map((link) => (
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
    </div>
  );
}
