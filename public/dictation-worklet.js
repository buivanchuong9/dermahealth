// Gom tiếng từ micrô thành từng khối nhỏ rồi chuyển về giao diện. Chạy ở luồng âm thanh.
class DictationCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.block = new Float32Array(2048);
    this.used = 0;
  }

  process([input]) {
    const samples = input?.[0];
    if (samples) {
      for (const sample of samples) {
        this.block[this.used++] = sample;
        if (this.used === this.block.length) {
          this.port.postMessage(this.block.slice());
          this.used = 0;
        }
      }
    }
    return true;
  }
}

registerProcessor("dictation-capture", DictationCapture);
