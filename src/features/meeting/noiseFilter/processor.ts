// The audio graph of the filter, run entirely in the browser: no audio leaves the device
// for processing and nothing is fetched from another host.
//
//   microphone -> mono -> GTCRN speech enhancement (AudioWorklet) -> processed track
//
// The browser's echo cancellation, noise suppression and gain control stay on at capture,
// so removing this processor leaves the microphone as it was.

import { GtcrnWorkletNode, loadGtcrn } from "@sapphi-red/web-noise-suppressor";
import wasmUrl from "@sapphi-red/web-noise-suppressor/gtcrn.wasm?url";
// Never inlined as data:, which the content security policy refuses to load.
import workletUrl from "@sapphi-red/web-noise-suppressor/gtcrnWorklet.js?url&no-inline";
import type { AudioProcessorOptions, Track, TrackProcessor } from "livekit-client";

/** The model's rate. Its own context, because the room's runs at the hardware rate. */
const SAMPLE_RATE = 48_000;
const START_TIMEOUT_MS = 4_000;

export const noiseFilterSupported =
  typeof AudioContext !== "undefined" &&
  typeof AudioWorkletNode !== "undefined" &&
  typeof WebAssembly !== "undefined";

let binary: Promise<ArrayBuffer> | null = null;

function loadBinary(): Promise<ArrayBuffer> {
  binary ??= loadGtcrn({ url: wasmUrl })
    .then(async (bytes) => {
      // Fails here, where it can be caught, if the file is wrong or the policy forbids
      // WebAssembly. Inside the worklet the same failure would only produce silence.
      await WebAssembly.compile(bytes);
      return bytes;
    })
    .catch((error: unknown) => {
      binary = null;
      throw error;
    });
  return binary;
}

function within<T>(work: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error("Noise filter did not start in time.")), ms);
    work.then(resolve, reject).finally(() => window.clearTimeout(timer));
  });
}

/**
 * The worklet outputs silence until its model is up, and says nothing if that never
 * happens. So noise is fed in until something comes out, before any voice goes through it.
 */
async function waitUntilRunning(context: AudioContext, node: AudioNode): Promise<void> {
  const buffer = context.createBuffer(1, SAMPLE_RATE, SAMPLE_RATE);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = (Math.random() - 0.5) * 0.2;
  const probe = new AudioBufferSourceNode(context, { buffer, loop: true });
  const analyser = context.createAnalyser();
  probe.connect(node);
  node.connect(analyser);
  probe.start();
  const output = new Float32Array(analyser.fftSize);
  const deadline = performance.now() + START_TIMEOUT_MS;
  try {
    for (;;) {
      analyser.getFloatTimeDomainData(output);
      if (output.some((value) => value !== 0)) return;
      if (performance.now() > deadline) throw new Error("Noise filter produced no sound.");
      await new Promise((resolve) => window.setTimeout(resolve, 30));
    }
  } finally {
    probe.stop();
    probe.disconnect();
    node.disconnect(analyser);
  }
}

export type NoiseProcessor = TrackProcessor<Track.Kind.Audio, AudioProcessorOptions> & {
  /** The context the track must hold while this processor is set on it. */
  context: AudioContext;
};

/** Builds a running filter, waiting for its model. Throws if it cannot run. */
export async function createNoiseProcessor(onFailure: (error: unknown) => void): Promise<NoiseProcessor> {
  const context = new AudioContext({ sampleRate: SAMPLE_RATE, latencyHint: "interactive" });
  // A phone call or a locked screen can suspend the context, which would mute the person.
  const keepRunning = () => {
    if (context.state !== "running" && context.state !== "closed") void context.resume().catch(() => undefined);
  };
  let node: GtcrnWorkletNode | null = null;
  const close = async () => {
    context.removeEventListener("statechange", keepRunning);
    document.removeEventListener("visibilitychange", keepRunning);
    node?.destroy();
    node?.disconnect();
    node = null;
    if (context.state !== "closed") await context.close();
  };

  try {
    await within(context.resume(), START_TIMEOUT_MS);
    const [bytes] = await within(
      Promise.all([loadBinary(), context.audioWorklet.addModule(workletUrl)]),
      START_TIMEOUT_MS,
    );
    node = new GtcrnWorkletNode(context, { maxChannels: 1, wasmBinary: bytes });
    node.onprocessorerror = (event) => onFailure(event);
    // Whatever the device captures, the model gets exactly one channel.
    const mono = new GainNode(context, { channelCount: 1, channelCountMode: "explicit" });
    const output = new MediaStreamAudioDestinationNode(context, { channelCount: 1 });
    mono.connect(node);
    node.connect(output);
    await waitUntilRunning(context, node);
    context.addEventListener("statechange", keepRunning);
    document.addEventListener("visibilitychange", keepRunning);

    let source: MediaStreamAudioSourceNode | null = null;
    let input: MediaStreamTrack | null = null;
    // Throws where the browser cannot resample the microphone into this context.
    const connect = ({ track }: { track: MediaStreamTrack }) => {
      if (track === input) return;
      const next = context.createMediaStreamSource(new MediaStream([track]));
      source?.disconnect();
      next.connect(mono);
      source = next;
      input = track;
    };

    const processor: NoiseProcessor = {
      name: "gtcrn-noise-filter",
      context,
      processedTrack: output.stream.getAudioTracks()[0],
      init: async (options) => connect(options),
      // Also called when the room swaps its own context, which changes nothing here.
      restart: async (options) => connect(options),
      destroy: async () => {
        source?.disconnect();
        processor.processedTrack?.stop();
        await close();
      },
    };
    return processor;
  } catch (error) {
    await close().catch(() => undefined);
    throw error;
  }
}
