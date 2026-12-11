// The browser side of recording: microphone, MediaRecorder, and conversion to the 16 kHz
// mono WAV the server takes (browsers record webm or mp4, never WAV).
import { encodeWav, SAMPLE_RATE } from '../dictation/logic';
import type { Prepared, Recorder } from './session';

export const canRecord = () =>
  typeof window !== 'undefined' &&
  !!navigator.mediaDevices?.getUserMedia &&
  typeof MediaRecorder !== 'undefined' &&
  typeof OfflineAudioContext !== 'undefined';

export async function openRecorder(onInterrupted: () => void): Promise<Recorder> {
  if (!canRecord()) throw new DOMException('unsupported', 'NotSupportedError');
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  });
  const release = () => stream.getTracks().forEach((track) => track.stop());
  let media: MediaRecorder;
  const chunks: Blob[] = [];
  try {
    media = new MediaRecorder(stream);
    media.ondataavailable = (event) => chunks.push(event.data);
    media.start(1_000);
  } catch (error) {
    release();
    throw error;
  }
  let finishing = false;
  const stopped = new Promise<Blob>((resolve) => {
    media.onstop = () => {
      resolve(new Blob(chunks, { type: media.mimeType }));
      // Stopped without being asked: the device went away.
      if (!finishing) onInterrupted();
    };
  });
  stream.getAudioTracks().forEach((track) => {
    track.onended = () => {
      if (!finishing) onInterrupted();
    };
  });
  return {
    source: stream,
    pause: () => media.state === 'recording' && media.pause(),
    resume: () => media.state === 'paused' && media.resume(),
    finish: () => {
      finishing = true;
      if (media.state !== 'inactive') media.stop();
      return stopped;
    },
    release: () => {
      finishing = true;
      if (media.state !== 'inactive') media.stop();
      release();
    },
  };
}

export async function toWav(recording: Blob): Promise<Prepared> {
  if (!recording.size) return { wav: recording, durationMs: 0, peak: 0 };
  const context = new AudioContext();
  try {
    const decoded = await context.decodeAudioData(await recording.arrayBuffer());
    const length = Math.max(1, Math.ceil(decoded.duration * SAMPLE_RATE));
    // Mixing to mono and resampling happen off the main thread.
    const offline = new OfflineAudioContext(1, length, SAMPLE_RATE);
    const source = offline.createBufferSource();
    source.buffer = decoded;
    source.connect(offline.destination);
    source.start();
    const samples = (await offline.startRendering()).getChannelData(0);
    let peak = 0;
    for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
    return {
      wav: new Blob([encodeWav(samples)], { type: 'audio/wav' }),
      durationMs: Math.round(decoded.duration * 1000),
      peak,
    };
  } finally {
    await context.close();
  }
}
