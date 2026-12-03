import { motion, useReducedMotion } from "framer-motion";
import Reveal from "./Reveal";
import { COLLAGE, STEPS } from "./content";
import "./StepsSection.css";

export default function StepsSection() {
  const still = useReducedMotion();

  return (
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
  );
}
