import { useReducedMotion } from "framer-motion";
import Reveal from "./Reveal";
import { tilt, untilt } from "./tilt";
import { SERVICES } from "./content";
import "./ServicesSection.css";

export default function ServicesSection() {
  const still = useReducedMotion();

  return (
    <section>
      <Reveal from="left"><h2>Dịch vụ</h2></Reveal>
      <div className="clinic-grid">
        {SERVICES.map(({ photo, position, size, title, text }, i) => (
          <Reveal key={title} from={i < 2 ? "left" : "right"} delay={i * 0.12}>
            <article className="clinic-card" onPointerMove={still ? undefined : tilt} onPointerLeave={untilt}>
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
  );
}
