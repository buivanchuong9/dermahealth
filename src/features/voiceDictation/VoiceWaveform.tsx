import { useEffect, useRef } from 'react';

const BARS = 24;

/** Level meter drawn from the microphone. Decoration: if it cannot start, nothing breaks. */
export default function VoiceWaveform({ stream, paused }: { stream?: MediaStream; paused: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const still = useRef(paused);
  useEffect(() => {
    still.current = paused;
  }, [paused]);

  useEffect(() => {
    const box = canvas.current;
    const paint = box?.getContext('2d');
    if (!stream || !box || !paint) return;
    let context: AudioContext;
    try {
      context = new AudioContext();
    } catch {
      return;
    }
    const analyser = context.createAnalyser();
    analyser.fftSize = 256;
    context.createMediaStreamSource(stream).connect(analyser);
    void context.resume().catch(() => undefined);
    const samples = new Uint8Array(analyser.fftSize);
    const levels = new Array<number>(BARS).fill(0);
    const colour = getComputedStyle(box).color;
    let frame = 0;
    let last = 0;
    const draw = (time: number) => {
      frame = window.requestAnimationFrame(draw);
      if (time - last < 80) return;
      last = time;
      analyser.getByteTimeDomainData(samples);
      let peak = 0;
      for (const sample of samples) peak = Math.max(peak, Math.abs(sample - 128) / 128);
      levels.shift();
      levels.push(still.current ? 0 : Math.min(1, peak * 2));
      paint.clearRect(0, 0, box.width, box.height);
      paint.fillStyle = colour;
      const step = box.width / BARS;
      levels.forEach((level, i) => {
        const height = Math.max(2, level * box.height);
        paint.fillRect(i * step, (box.height - height) / 2, step * 0.6, height);
      });
    };
    frame = window.requestAnimationFrame(draw);
    return () => {
      window.cancelAnimationFrame(frame);
      void context.close().catch(() => undefined);
    };
  }, [stream]);

  return <canvas ref={canvas} className="voice__wave" width={144} height={28} aria-hidden="true" />;
}
