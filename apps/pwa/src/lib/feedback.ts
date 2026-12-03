/**
 * Sound and vibration for the moments that confirm an action or report a failure.
 *
 * Sounds are generated with Web Audio oscillators and short filtered noise bursts,
 * so no audio files are downloaded. Vibration uses navigator.vibrate.
 *
 * Rules:
 * - Nothing here throws. A missing or failing Web Audio or vibrate API only means
 *   silence: it must never interrupt the flow that triggered the feedback.
 * - The AudioContext is created lazily, and only by unlockFeedback(), which the app
 *   calls on a user gesture. Browsers do not let audio start before one.
 * - Both switches are stored on this device. Sounds default to off, because the app
 *   is often used somewhere quiet; vibration defaults to on.
 * - Reduced motion does not silence sounds: it is about movement, not audio.
 * - The web cannot know whether the phone is in silent mode. No API exposes it, so
 *   the sounds switch in Settings is the only control.
 */

export type FeedbackMoment = 'save' | 'place' | 'inboxEmpty' | 'delete' | 'undo' | 'error';

export interface FeedbackSettings {
  sounds: boolean;
  vibration: boolean;
}

export interface FeedbackOptions {
  /** Position within a run of placements: each step raises the pitch one note. */
  step?: number;
}

export const DEFAULT_FEEDBACK_SETTINGS: FeedbackSettings = { sounds: false, vibration: true };

/** Vibration patterns in ms, alternating on and off. `null` means no vibration. */
export const VIBRATION: Record<FeedbackMoment, readonly number[] | null> = {
  save: [20],
  place: null,
  inboxEmpty: [15, 70, 30],
  delete: [25],
  undo: [15],
  error: [40, 70, 40],
};

const STORAGE_KEY = 'stash.feedback';
const MASTER_GAIN = 0.5;
/** Start a little after now so the first few milliseconds of a sound are not cut. */
const START_DELAY = 0.01;
/** C5, D5, E5, G5, A5: placements climb this scale one note each. */
const PENTATONIC = [523.25, 587.33, 659.25, 783.99, 880];

interface AudioState {
  context: AudioContext;
  master: GainNode;
  /** Shared noise buffer for the bursts, created on first use. */
  noise: AudioBuffer | null;
}

type Sound = (audio: AudioState, at: number, step: number) => void;

/** The sound of each moment. `delete` and the others without an entry stay silent. */
const SOUNDS: Partial<Record<FeedbackMoment, Sound>> = {
  save: (a, t) => {
    tone(a, t, 180, 0.09, 0.34, 'sine', 110);
    burst(a, t, 1800, 0.035, 0.16);
  },
  place: (a, t, step) => {
    const index = Number.isFinite(step) ? ((Math.floor(step) % 5) + 5) % 5 : 0;
    const note = PENTATONIC[index];
    if (note === undefined) return;
    tone(a, t, note, 0.07, 0.24, 'triangle');
    burst(a, t, 2200, 0.02, 0.1);
  },
  inboxEmpty: (a, t) => {
    [523.25, 659.25, 783.99, 1046.5].forEach((frequency, i) => {
      tone(a, t + i * 0.09, frequency, 0.26, 0.18, 'triangle');
    });
  },
  undo: (a, t) => {
    tone(a, t, 587.33, 0.07, 0.22);
    tone(a, t + 0.055, 440, 0.11, 0.22);
  },
  error: (a, t) => {
    tone(a, t, 220, 0.2, 0.3, 'triangle', 165);
  },
};

let settings: FeedbackSettings | null = null;
let audio: AudioState | null = null;

/** The current switches. Read from this device the first time, then kept in memory. */
export function getFeedbackSettings(): FeedbackSettings {
  settings ??= readStored();
  return { ...settings };
}

export function setFeedbackSettings(next: FeedbackSettings): void {
  settings = { sounds: next.sounds, vibration: next.vibration };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Storage blocked or full: the choice still applies until the page reloads.
  }
}

/**
 * Creates the AudioContext on the first call with sounds on, and resumes it if the
 * browser suspended it. Call it from a user gesture (a tap, or the Sonidos switch).
 */
export function unlockFeedback(): void {
  if (!getFeedbackSettings().sounds) return;
  try {
    audio ??= createAudio();
    if (audio?.context.state === 'suspended') {
      audio.context.resume().catch(() => {
        // Still suspended: the next gesture tries again.
      });
    }
  } catch {
    // No usable Web Audio: the app stays silent.
  }
}

/** Plays the sound and vibration of a moment, as the switches say. */
export function feedback(moment: FeedbackMoment, options: FeedbackOptions = {}): void {
  if (globalThis.document?.visibilityState !== 'visible') return;
  const current = getFeedbackSettings();
  if (current.sounds) playSound(moment, options);
  if (current.vibration) vibrate(moment);
}

/**
 * Plays only the sound of a moment. Does nothing until unlockFeedback() has created
 * the AudioContext: it never creates one itself.
 */
export function playSound(moment: FeedbackMoment, options: FeedbackOptions = {}): void {
  const sound = SOUNDS[moment];
  if (!sound || !audio) return;
  try {
    sound(audio, audio.context.currentTime + START_DELAY, options.step ?? 0);
  } catch {
    // A failing audio graph is silence, not an error for the person.
  }
}

/** Vibrates the pattern of a moment. Returns false when there is no pattern or no support. */
export function vibrate(moment: FeedbackMoment): boolean {
  const pattern = VIBRATION[moment];
  if (!pattern) return false;
  try {
    if (!('vibrate' in globalThis.navigator)) return false;
    return globalThis.navigator.vibrate([...pattern]);
  } catch {
    return false;
  }
}

function readStored(): FeedbackSettings {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    if (typeof parsed !== 'object' || parsed === null) return { ...DEFAULT_FEEDBACK_SETTINGS };
    const { sounds, vibration } = parsed as Partial<Record<keyof FeedbackSettings, unknown>>;
    return {
      sounds: typeof sounds === 'boolean' ? sounds : DEFAULT_FEEDBACK_SETTINGS.sounds,
      vibration: typeof vibration === 'boolean' ? vibration : DEFAULT_FEEDBACK_SETTINGS.vibration,
    };
  } catch {
    return { ...DEFAULT_FEEDBACK_SETTINGS };
  }
}

function createAudio(): AudioState | null {
  const scope = globalThis as typeof globalThis & { webkitAudioContext?: typeof AudioContext };
  const Constructor: typeof AudioContext | undefined =
    scope.AudioContext ?? scope.webkitAudioContext;
  if (!Constructor) return null;
  const context = new Constructor();
  const master = context.createGain();
  master.gain.value = MASTER_GAIN;
  master.connect(context.destination);
  return { context, master, noise: null };
}

/** One oscillator with a 6 ms attack and an exponential decay. */
function tone(
  a: AudioState,
  t: number,
  frequency: number,
  duration: number,
  peak: number,
  type: OscillatorType = 'sine',
  endFrequency = frequency,
): void {
  const oscillator = a.context.createOscillator();
  const gain = a.context.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, t);
  oscillator.frequency.exponentialRampToValueAtTime(endFrequency, t + duration);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(peak, t + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  oscillator.connect(gain).connect(a.master);
  oscillator.start(t);
  oscillator.stop(t + duration + 0.02);
}

/** A short band-passed noise: the "click" of wood or a drawer. */
function burst(a: AudioState, t: number, frequency: number, duration: number, peak: number): void {
  const source = a.context.createBufferSource();
  source.buffer = noiseBuffer(a);
  const filter = a.context.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = 1.2;
  filter.frequency.setValueAtTime(frequency, t);
  const gain = a.context.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(peak, t + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  source.connect(filter).connect(gain).connect(a.master);
  source.start(t);
  source.stop(t + duration + 0.02);
}

function noiseBuffer(a: AudioState): AudioBuffer {
  if (a.noise) return a.noise;
  const buffer = a.context.createBuffer(
    1,
    Math.floor(a.context.sampleRate * 0.2),
    a.context.sampleRate,
  );
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  a.noise = buffer;
  return buffer;
}
