const MAX_OUTPUT_PX = 2048;

/** Ô vuông (theo pixel ảnh gốc) quanh tâm đã chọn, luôn nằm trong ảnh. */
export function cropRect(width: number, height: number, cx: number, cy: number, zoom: number) {
  const side = Math.min(width, height) / Math.max(1, zoom);
  const clamp = (value: number, max: number) => Math.min(Math.max(value, 0), max);
  return { x: clamp(cx - side / 2, width - side), y: clamp(cy - side / 2, height - side), side };
}

/** Cắt đúng ô vuông bao khung tròn. Không tô đen góc để AI không nhận thêm viền giả. */
export function cropToFile(
  image: HTMLImageElement,
  rect: { x: number; y: number; side: number },
  name: string,
): Promise<File> {
  const canvas = document.createElement('canvas');
  // Không phóng to quá độ phân giải thật
  canvas.width = canvas.height = Math.max(1, Math.min(MAX_OUTPUT_PX, Math.round(rect.side)));
  const context = canvas.getContext('2d');
  if (!context) return Promise.reject(new Error('canvas'));
  context.drawImage(image, rect.x, rect.y, rect.side, rect.side, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) =>
        blob
          ? resolve(new File([blob], `${name.replace(/\.\w+$/, '')}.jpg`, { type: 'image/jpeg' }))
          : reject(new Error('canvas')),
      'image/jpeg',
      0.92,
    );
  });
}
