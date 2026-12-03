import type { PointerEvent } from "react";

/** Nghiêng 3D theo con trỏ; chỉ đổi biến CSS nên không render lại. */
export function tilt(event: PointerEvent<HTMLElement>) {
  if (event.pointerType !== "mouse") return;
  const el = event.currentTarget;
  const box = el.getBoundingClientRect();
  el.style.setProperty("--ry", `${((event.clientX - box.left) / box.width - 0.5) * 16}deg`);
  el.style.setProperty("--rx", `${(0.5 - (event.clientY - box.top) / box.height) * 16}deg`);
}

export function untilt(event: PointerEvent<HTMLElement>) {
  event.currentTarget.style.removeProperty("--rx");
  event.currentTarget.style.removeProperty("--ry");
}
