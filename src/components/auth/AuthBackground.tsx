import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

// Tên file phải khớp cả chữ hoa/thường với thư mục public (server Linux phân biệt)
const SLIDES = [
  "/Anh LOGIN.png",
  "/anh LOGIN 2.jpg",
  "/ANH LOGIN 3.png",
  "/anh login 4.jpg",
].map((src) => encodeURI(src));

const INTERVAL_MS = 5000;
const SWIPE_PX = 60;

// Giữ vị trí slide khi chuyển giữa đăng nhập và đăng ký
let lastIndex = 0;

const arrowStyle: React.CSSProperties = {
  position: "absolute",
  top: "50%",
  transform: "translateY(-50%)",
  width: 44,
  height: 44,
  borderRadius: "50%",
  border: "none",
  background: "rgba(255,255,255,0.65)",
  color: "#071e35",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  cursor: "pointer",
  boxShadow: "0 4px 14px rgba(7,30,53,0.25)",
};

/** Ảnh nền dạng slide: tự chạy, kéo chuột / vuốt, bấm mũi tên hoặc chấm để chuyển. */
export function AuthBackground() {
  const [index, setIndex] = useState(lastIndex);
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startX = useRef(0);

  const go = (next: number) => setIndex((next + SLIDES.length) % SLIDES.length);

  useEffect(() => {
    lastIndex = index;
    if (dragging) return;
    const timer = setTimeout(
      () => setIndex((i) => (i + 1) % SLIDES.length),
      INTERVAL_MS,
    );
    return () => clearTimeout(timer);
  }, [index, dragging]);

  const endDrag = () => {
    if (!dragging) return;
    if (dragX <= -SWIPE_PX) go(index + 1);
    else if (dragX >= SWIPE_PX) go(index - 1);
    setDragX(0);
    setDragging(false);
  };

  return (
    <div style={{ position: "fixed", inset: 0, overflow: "hidden" }}>
      <div
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          startX.current = e.clientX;
          setDragging(true);
        }}
        onPointerMove={(e) => {
          if (dragging) setDragX(e.clientX - startX.current);
        }}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        style={{
          display: "flex",
          height: "100%",
          transform: `translateX(calc(${-index * 100}% + ${dragX}px))`,
          transition: dragging
            ? "none"
            : "transform 0.7s cubic-bezier(0.22, 1, 0.36, 1)",
          cursor: dragging ? "grabbing" : "grab",
          touchAction: "pan-y",
          userSelect: "none",
        }}
      >
        {SLIDES.map((src) => (
          <img
            key={src}
            src={src}
            alt=""
            draggable={false}
            style={{
              flex: "0 0 100%",
              width: "100%",
              height: "100%",
              objectFit: "cover",
            }}
          />
        ))}
      </div>

      <button
        type="button"
        aria-label="Ảnh trước"
        onClick={() => go(index - 1)}
        style={{ ...arrowStyle, left: 16 }}
      >
        <ChevronLeft size={22} />
      </button>
      <button
        type="button"
        aria-label="Ảnh tiếp theo"
        onClick={() => go(index + 1)}
        style={{ ...arrowStyle, right: 16 }}
      >
        <ChevronRight size={22} />
      </button>

      <div
        style={{
          position: "absolute",
          bottom: 14,
          left: "50%",
          transform: "translateX(-50%)",
          display: "flex",
          gap: 8,
        }}
      >
        {SLIDES.map((src, i) => (
          <button
            key={src}
            type="button"
            aria-label={`Ảnh ${i + 1}`}
            aria-current={i === index}
            onClick={() => go(i)}
            style={{
              width: i === index ? 26 : 10,
              height: 10,
              padding: 0,
              border: "none",
              borderRadius: 5,
              background: i === index ? "#174d8a" : "rgba(255,255,255,0.85)",
              boxShadow: "0 1px 4px rgba(7,30,53,0.35)",
              cursor: "pointer",
              transition: "width 0.3s ease, background 0.3s ease",
            }}
          />
        ))}
      </div>
    </div>
  );
}
