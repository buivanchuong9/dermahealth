// Pure parts of dictation, so node --test can run them.

export const SAMPLE_RATE = 16_000;
/** Một lần ghi. Máy chủ nhận từng đoạn ngắn nên không bị giới hạn bởi một yêu cầu. */
export const MAX_SECONDS = 300;

/** Đoạn ngắn hơn thì thiếu ngữ cảnh để nhận đúng chữ. */
const MIN_SEGMENT_SECONDS = 6;
/** Nghỉ chừng này là hết một câu hoặc một ý. */
const PAUSE_SECONDS = 0.7;
/** Đọc liền không nghỉ thì vẫn phải cắt, ở chỗ nhỏ tiếng nhất trong mấy giây cuối. */
const MAX_SEGMENT_SECONDS = 25;
const SEARCH_BACK_SECONDS = 4;
/** Dưới mức này coi như micrô không thu được gì. Để thấp vì có người nói rất nhỏ. */
const SILENCE_PEAK = 0.003;

export const loudness = (samples: Float32Array) => {
  let sum = 0;
  for (const sample of samples) sum += sample * sample;
  return Math.sqrt(sum / (samples.length || 1));
};

const join = (blocks: Float32Array[]) => {
  const out = new Float32Array(blocks.reduce((total, block) => total + block.length, 0));
  let at = 0;
  for (const block of blocks) {
    out.set(block, at);
    at += block.length;
  }
  return out;
};

/**
 * Cắt tiếng đang thu thành từng đoạn ở chỗ người đọc nghỉ, để chữ hiện dần trong lúc đọc.
 * Không bỏ mẫu nào: nối các đoạn lại là đúng bản ghi (trừ đoạn hoàn toàn im lặng).
 */
export function createSegmenter(rate: number) {
  let blocks: Float32Array[] = [];
  let levels: number[] = [];
  let length = 0;
  let quiet = 0;
  let peak = 0;

  const cut = (count: number): Float32Array | null => {
    const taken = blocks.slice(0, count);
    const heard = levels.slice(0, count).some((level) => level >= SILENCE_PEAK);
    blocks = blocks.slice(count);
    levels = levels.slice(count);
    length = blocks.reduce((total, block) => total + block.length, 0);
    quiet = 0;
    peak = Math.max(0, ...levels);
    return heard ? join(taken) : null;
  };

  return {
    /** Trả về một đoạn khi đã đến chỗ cắt. */
    push(block: Float32Array): Float32Array | null {
      const level = loudness(block);
      blocks.push(block);
      levels.push(level);
      length += block.length;
      peak = Math.max(peak, level);
      // So với chính giọng đang đọc, vì mỗi phòng và mỗi micrô ồn một mức.
      quiet = level < Math.max(SILENCE_PEAK, peak * 0.12) ? quiet + block.length : 0;

      if (length >= MIN_SEGMENT_SECONDS * rate && quiet >= PAUSE_SECONDS * rate) {
        return cut(blocks.length);
      }
      if (length < MAX_SEGMENT_SECONDS * rate) return null;
      let best = blocks.length - 1;
      for (let i = best, back = 0; i > 0 && back < SEARCH_BACK_SECONDS * rate; i--) {
        if (levels[i] < levels[best]) best = i;
        back += blocks[i].length;
      }
      return cut(best + 1);
    },
    /** Phần còn lại khi dừng ghi. */
    flush: (): Float32Array | null => (blocks.length ? cut(blocks.length) : null),
  };
}

/** Mono float samples to a 16-bit PCM WAV file. */
export function encodeWav(samples: Float32Array, rate: number = SAMPLE_RATE): ArrayBuffer {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const ascii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
  };
  ascii(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  ascii(8, "WAVE");
  ascii(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  ascii(36, "data");
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const value = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, value < 0 ? value * 0x8000 : value * 0x7fff, true);
  }
  return buffer;
}
