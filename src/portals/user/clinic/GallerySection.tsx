import { useEffect, useState } from "react";
import { useReducedMotion } from "framer-motion";
import Reveal from "./Reveal";
import { COLLAGE, GALLERY } from "./content";
import "./GallerySection.css";

/** Vòng xoay 3D: ảnh chính ở giữa, hai ảnh bên nghiêng lùi ra sau. */
function Carousel({ still }: { still: boolean }) {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const total = GALLERY.length;
  const move = (step: number) => setActive((current) => (current + step + total) % total);

  // Tự xoay; dừng khi đang rê chuột, đang dùng bàn phím hoặc máy bật giảm chuyển động.
  useEffect(() => {
    if (still || paused) return;
    const timer = setTimeout(() => setActive((current) => (current + 1) % total), 3500);
    return () => clearTimeout(timer);
  }, [active, paused, still, total]);

  return (
    <div
      className="clinic-carousel"
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="clinic-carousel__stage">
        {GALLERY.map((item, i) => {
          // -1: bên trái, 0: giữa, 1: bên phải, 2: nấp phía sau
          const slot = ((i - active + 1 + total) % total) - 1;
          return (
            <button
              key={item.caption}
              type="button"
              className="clinic-carousel__slide"
              data-slot={slot}
              aria-label={item.caption}
              aria-current={slot === 0 ? "true" : undefined}
              tabIndex={slot === 2 ? -1 : 0}
              onClick={() => setActive(i)}
              style={{ backgroundImage: `url("${COLLAGE}")`, backgroundPosition: item.position }}
            >
              <span>{item.caption}</span>
            </button>
          );
        })}
      </div>
      <div className="clinic-carousel__controls">
        <button type="button" aria-label="Ảnh trước" onClick={() => move(-1)}>‹</button>
        {GALLERY.map((item, i) => (
          <button
            key={item.caption}
            type="button"
            className="clinic-carousel__dot"
            aria-label={item.caption}
            aria-current={i === active ? "true" : undefined}
            onClick={() => setActive(i)}
          />
        ))}
        <button type="button" aria-label="Ảnh sau" onClick={() => move(1)}>›</button>
      </div>
    </div>
  );
}

export default function GallerySection() {
  const still = useReducedMotion();

  return (
    <section>
      <Reveal from="left"><h2>Không gian và thiết bị</h2></Reveal>
      <Reveal><Carousel still={Boolean(still)} /></Reveal>
    </section>
  );
}
