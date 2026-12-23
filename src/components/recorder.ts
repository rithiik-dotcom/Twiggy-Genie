const SAMPLE_RATE = 16_000;
/** Anything quieter than this, out of 1, is a room and not a voice. */
const SILENCE = 0.02;

export const canRecord = () =>
  typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices?.getUserMedia;

/** Mono 16-bit WAV, which every browser can make and Gemini can read. */
export function toWav(samples: Float32Array) {
  const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const text = (at: number, value: string) =>
    [...value].forEach((char, i) => view.setUint8(at + i, char.charCodeAt(0)));
  text(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  text(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // plain PCM
  view.setUint16(22, 1, true); // one channel
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((sample, i) => {
    const clipped = Math.max(-1, Math.min(1, sample));
    view.setInt16(44 + i * 2, clipped * 0x7fff, true);
  });
  return new Blob([view.buffer], { type: "audio/wav" });
}

/** The recording as WAV, or null when nobody spoke. */
async function convert(recording: Blob) {
  // An audio context at this rate also resamples what it decodes.
  const context = new OfflineAudioContext(1, 1, SAMPLE_RATE);
  const sound = await context.decodeAudioData(await recording.arrayBuffer());
  const samples = sound.getChannelData(0);
  return samples.some((sample) => Math.abs(sample) > SILENCE)
    ? toWav(samples)
    : null;
}

export type Recording = {
  /** Ends the recording and returns it, or null when nobody spoke. */
  finish(): Promise<Blob | null>;
  cancel(): void;
};

export async function startRecording(): Promise<Recording> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const recorder = new MediaRecorder(stream);
  const chunks: Blob[] = [];
  recorder.ondataavailable = ({ data }) => chunks.push(data);
  const stopped = new Promise<void>((resolve) => {
    recorder.onstop = () => resolve();
  });
  const cancel = () => {
    if (recorder.state !== "inactive") recorder.stop();
    // Also turns off the browser's "microphone in use" sign.
    for (const track of stream.getTracks()) track.stop();
  };
  recorder.start();
  return {
    cancel,
    async finish() {
      cancel();
      await stopped;
      return convert(new Blob(chunks, { type: recorder.mimeType }));
    },
  };
}
