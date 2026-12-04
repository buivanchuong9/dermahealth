const COLS = 6;
const ROWS = 4;

/** Làm một phần tử vỡ thành mảnh rồi bay đi. Phần tử gốc được ẩn, nơi gọi tự gỡ nó sau đó. */
export async function shatter(element: HTMLElement): Promise<void> {
  if (typeof element.animate !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = element.getBoundingClientRect();
  const layer = document.createElement('div');
  layer.setAttribute('aria-hidden', 'true');
  layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2000';
  const flights: Promise<unknown>[] = [];
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      // Mỗi mảnh là một bản sao của cả bong bóng, bị cắt chỉ còn một ô.
      const piece = element.cloneNode(true) as HTMLElement;
      piece.removeAttribute('data-seq');
      piece.style.cssText += `;position:fixed;margin:0;left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px;max-width:none;box-sizing:border-box`;
      piece.style.clipPath = `inset(${(row * 100) / ROWS}% ${100 - ((col + 1) * 100) / COLS}% ${100 - ((row + 1) * 100) / ROWS}% ${(col * 100) / COLS}%)`;
      layer.appendChild(piece);
      const x = (col - (COLS - 1) / 2) * 22 + (Math.random() - 0.5) * 40;
      const y = (row - (ROWS - 1) / 2) * 22 + 60 + Math.random() * 50;
      flights.push(
        piece.animate(
          [
            { transform: 'none', opacity: 1 },
            { transform: `translate(${x}px, ${y}px) rotate(${(Math.random() - 0.5) * 140}deg) scale(0.6)`, opacity: 0 },
          ],
          { duration: 650, easing: 'cubic-bezier(0.3, 0.1, 0.6, 1)', fill: 'forwards' },
        ).finished,
      );
    }
  }
  document.body.appendChild(layer);
  element.style.visibility = 'hidden';
  try {
    await Promise.all(flights);
  } finally {
    layer.remove();
  }
}
