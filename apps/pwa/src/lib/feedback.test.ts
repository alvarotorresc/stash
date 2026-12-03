import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FeedbackMoment } from './feedback';

type Feedback = typeof import('./feedback');

interface FakeParam {
  value: number;
  setValueAtTime: ReturnType<typeof vi.fn>;
  exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
}

interface FakeOscillator {
  type: string;
  frequency: FakeParam;
  connect: ReturnType<typeof vi.fn>;
  start: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
}

interface FakeSource {
  buffer: unknown;
  connect: ReturnType<typeof vi.fn>;
  start: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
}

/** Records every node so tests can check what the module played. */
function param(): FakeParam {
  return {
    value: 0,
    setValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
  };
}

function fakeAudio() {
  const oscillators: FakeOscillator[] = [];
  const sources: FakeSource[] = [];
  const createBuffer = vi.fn((_channels: number, length: number) => ({
    getChannelData: () => new Float32Array(length),
  }));
  const context = {
    state: 'running' as string,
    currentTime: 1,
    sampleRate: 8000,
    destination: {},
    resume: vi.fn(() => Promise.resolve()),
    createGain: vi.fn(() => ({ gain: param(), connect: vi.fn((node: unknown) => node) })),
    createOscillator: vi.fn(() => {
      const oscillator: FakeOscillator = {
        type: 'sine',
        frequency: param(),
        connect: vi.fn((node: unknown) => node),
        start: vi.fn(),
        stop: vi.fn(),
      };
      oscillators.push(oscillator);
      return oscillator;
    }),
    createBufferSource: vi.fn(() => {
      const source: FakeSource = {
        buffer: null,
        connect: vi.fn((node: unknown) => node),
        start: vi.fn(),
        stop: vi.fn(),
      };
      sources.push(source);
      return source;
    }),
    createBiquadFilter: vi.fn(() => ({
      type: '',
      Q: { value: 0 },
      frequency: param(),
      connect: vi.fn((node: unknown) => node),
    })),
    createBuffer,
  };
  return { context, oscillators, sources, createBuffer };
}

/** An AudioContext constructor that hands out the same fake and counts constructions. */
function stubAudioContext(audio: ReturnType<typeof fakeAudio>) {
  const constructed = vi.fn();
  class FakeAudioContext {
    constructor() {
      constructed();
      return audio.context as unknown as FakeAudioContext;
    }
  }
  vi.stubGlobal('AudioContext', FakeAudioContext);
  return constructed;
}

async function load(): Promise<Feedback> {
  vi.resetModules();
  return import('./feedback');
}

function setVisibility(state: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
}

const vibrateMock = vi.fn<(pattern: number[]) => boolean>(() => true);

beforeEach(() => {
  localStorage.clear();
  setVisibility('visible');
  vibrateMock.mockClear();
  vibrateMock.mockImplementation(() => true);
  Object.defineProperty(navigator, 'vibrate', { configurable: true, value: vibrateMock });
});

afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, 'vibrate');
  vi.restoreAllMocks();
});

describe('feedback settings', () => {
  it('should default to sounds off and vibration on', async () => {
    const feedback = await load();
    expect(feedback.getFeedbackSettings()).toEqual({ sounds: false, vibration: true });
  });

  it('should keep the saved choice after reloading the module', async () => {
    const first = await load();
    first.setFeedbackSettings({ sounds: true, vibration: false });
    const second = await load();
    expect(second.getFeedbackSettings()).toEqual({ sounds: true, vibration: false });
    expect(JSON.parse(localStorage.getItem('stash.feedback') ?? '{}')).toEqual({
      sounds: true,
      vibration: false,
    });
  });

  it('should fall back to the defaults when the stored value is not valid', async () => {
    localStorage.setItem('stash.feedback', '{not json');
    const feedback = await load();
    expect(feedback.getFeedbackSettings()).toEqual({ sounds: false, vibration: true });
  });

  it('should fall back to the defaults when the stored value is not an object', async () => {
    localStorage.setItem('stash.feedback', '"yes"');
    const feedback = await load();
    expect(feedback.getFeedbackSettings()).toEqual({ sounds: false, vibration: true });
  });

  it('should use the default for each field that is not a boolean', async () => {
    localStorage.setItem('stash.feedback', JSON.stringify({ sounds: 'si', vibration: false }));
    const feedback = await load();
    expect(feedback.getFeedbackSettings()).toEqual({ sounds: false, vibration: false });
  });

  it('should use the defaults when storage cannot be read', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const feedback = await load();
    expect(feedback.getFeedbackSettings()).toEqual({ sounds: false, vibration: true });
  });

  it('should keep the choice in memory when storage cannot be written', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });
    const feedback = await load();
    expect(() => feedback.setFeedbackSettings({ sounds: true, vibration: true })).not.toThrow();
    expect(feedback.getFeedbackSettings()).toEqual({ sounds: true, vibration: true });
  });

  it('should return a copy that cannot change the stored settings', async () => {
    const feedback = await load();
    feedback.getFeedbackSettings().sounds = true;
    expect(feedback.getFeedbackSettings().sounds).toBe(false);
  });
});

describe('unlockFeedback', () => {
  it('should not create an AudioContext while sounds are off', async () => {
    const audio = fakeAudio();
    const constructed = stubAudioContext(audio);
    const feedback = await load();
    feedback.unlockFeedback();
    expect(constructed).not.toHaveBeenCalled();
  });

  it('should create the AudioContext once, however many times it is called', async () => {
    const audio = fakeAudio();
    const constructed = stubAudioContext(audio);
    const feedback = await load();
    feedback.setFeedbackSettings({ sounds: true, vibration: true });
    feedback.unlockFeedback();
    feedback.unlockFeedback();
    feedback.feedback('undo');
    feedback.unlockFeedback();
    expect(constructed).toHaveBeenCalledOnce();
  });

  it('should route sound through a master gain connected to the output', async () => {
    const audio = fakeAudio();
    stubAudioContext(audio);
    const feedback = await load();
    feedback.setFeedbackSettings({ sounds: true, vibration: false });
    feedback.unlockFeedback();
    const master = audio.context.createGain.mock.results[0]?.value as {
      gain: FakeParam;
      connect: ReturnType<typeof vi.fn>;
    };
    expect(master.gain.value).toBe(0.5);
    expect(master.connect).toHaveBeenCalledWith(audio.context.destination);
  });

  it('should resume a suspended context, and survive a failed resume', async () => {
    const audio = fakeAudio();
    stubAudioContext(audio);
    const feedback = await load();
    feedback.setFeedbackSettings({ sounds: true, vibration: false });
    feedback.unlockFeedback();
    audio.context.state = 'suspended';
    audio.context.resume.mockRejectedValueOnce(new Error('denied'));
    expect(() => feedback.unlockFeedback()).not.toThrow();
    expect(audio.context.resume).toHaveBeenCalledOnce();
    await Promise.resolve();
  });

  it('should not resume a context that is already running', async () => {
    const audio = fakeAudio();
    stubAudioContext(audio);
    const feedback = await load();
    feedback.setFeedbackSettings({ sounds: true, vibration: false });
    feedback.unlockFeedback();
    feedback.unlockFeedback();
    expect(audio.context.resume).not.toHaveBeenCalled();
  });

  it('should use the prefixed constructor when the standard one is missing', async () => {
    const audio = fakeAudio();
    const constructed = vi.fn();
    class WebkitAudioContext {
      constructor() {
        constructed();
        return audio.context as unknown as WebkitAudioContext;
      }
    }
    vi.stubGlobal('AudioContext', undefined);
    vi.stubGlobal('webkitAudioContext', WebkitAudioContext);
    const feedback = await load();
    feedback.setFeedbackSettings({ sounds: true, vibration: false });
    feedback.unlockFeedback();
    feedback.feedback('save');
    expect(constructed).toHaveBeenCalledOnce();
    expect(audio.oscillators.length).toBeGreaterThan(0);
  });

  it('should stay silent without any Web Audio, and never throw', async () => {
    vi.stubGlobal('AudioContext', undefined);
    const feedback = await load();
    feedback.setFeedbackSettings({ sounds: true, vibration: true });
    expect(() => feedback.unlockFeedback()).not.toThrow();
    expect(() => feedback.feedback('save')).not.toThrow();
    expect(vibrateMock).toHaveBeenCalledWith([20]);
  });

  it('should stay silent when the constructor throws, and try again on the next gesture', async () => {
    const audio = fakeAudio();
    const constructed = vi.fn();
    class BrokenAudioContext {
      constructor() {
        constructed();
        if (constructed.mock.calls.length === 1) throw new Error('no audio device');
        return audio.context as unknown as BrokenAudioContext;
      }
    }
    vi.stubGlobal('AudioContext', BrokenAudioContext);
    const feedback = await load();
    feedback.setFeedbackSettings({ sounds: true, vibration: false });
    expect(() => feedback.unlockFeedback()).not.toThrow();
    expect(() => feedback.feedback('save')).not.toThrow();
    expect(audio.oscillators).toHaveLength(0);
    feedback.unlockFeedback();
    feedback.feedback('save');
    expect(constructed).toHaveBeenCalledTimes(2);
    expect(audio.oscillators.length).toBeGreaterThan(0);
  });
});

describe('feedback sounds', () => {
  it('should play nothing before the first gesture, and never throw', async () => {
    const audio = fakeAudio();
    const constructed = stubAudioContext(audio);
    const feedback = await load();
    feedback.setFeedbackSettings({ sounds: true, vibration: false });
    expect(() => feedback.feedback('save')).not.toThrow();
    expect(constructed).not.toHaveBeenCalled();
    expect(audio.oscillators).toHaveLength(0);
  });

  it('should play nothing while sounds are off, even after a gesture', async () => {
    const audio = fakeAudio();
    stubAudioContext(audio);
    const feedback = await load();
    feedback.setFeedbackSettings({ sounds: true, vibration: false });
    feedback.unlockFeedback();
    feedback.setFeedbackSettings({ sounds: false, vibration: false });
    feedback.feedback('save');
    expect(audio.oscillators).toHaveLength(0);
  });

  it('should play the save sound: a falling tone from 180 Hz with a noise click', async () => {
    const audio = fakeAudio();
    stubAudioContext(audio);
    const feedback = await load();
    feedback.setFeedbackSettings({ sounds: true, vibration: false });
    feedback.unlockFeedback();
    feedback.feedback('save');
    const [tone] = audio.oscillators;
    expect(tone?.frequency.setValueAtTime).toHaveBeenCalledWith(180, 1.01);
    expect(tone?.frequency.exponentialRampToValueAtTime).toHaveBeenCalledWith(110, 1.01 + 0.09);
    expect(tone?.start).toHaveBeenCalledWith(1.01);
    expect(audio.sources).toHaveLength(1);
    expect(audio.sources[0]?.start).toHaveBeenCalledWith(1.01);
  });

  it.each([
    [0, 523.25],
    [1, 587.33],
    [2, 659.25],
    [6, 587.33],
    [-1, 880],
    [Number.NaN, 523.25],
  ])('should climb the scale with each placement (step %s plays %s Hz)', async (step, hz) => {
    const audio = fakeAudio();
    stubAudioContext(audio);
    const feedback = await load();
    feedback.setFeedbackSettings({ sounds: true, vibration: false });
    feedback.unlockFeedback();
    feedback.feedback('place', { step });
    expect(audio.oscillators[0]?.frequency.setValueAtTime).toHaveBeenCalledWith(hz, 1.01);
  });

  it('should play the inbox-empty arpeggio in four notes', async () => {
    const audio = fakeAudio();
    stubAudioContext(audio);
    const feedback = await load();
    feedback.setFeedbackSettings({ sounds: true, vibration: false });
    feedback.unlockFeedback();
    feedback.feedback('inboxEmpty');
    const pitches = audio.oscillators.map((o) => o.frequency.setValueAtTime.mock.calls[0]?.[0]);
    expect(pitches).toEqual([523.25, 659.25, 783.99, 1046.5]);
  });

  it('should play the undo sound: two falling notes', async () => {
    const audio = fakeAudio();
    stubAudioContext(audio);
    const feedback = await load();
    feedback.setFeedbackSettings({ sounds: true, vibration: false });
    feedback.unlockFeedback();
    feedback.feedback('undo');
    const pitches = audio.oscillators.map((o) => o.frequency.setValueAtTime.mock.calls[0]?.[0]);
    expect(pitches).toEqual([587.33, 440]);
  });

  it('should play the error sound: a low tone that falls to 165 Hz', async () => {
    const audio = fakeAudio();
    stubAudioContext(audio);
    const feedback = await load();
    feedback.setFeedbackSettings({ sounds: true, vibration: false });
    feedback.unlockFeedback();
    feedback.feedback('error');
    const [tone] = audio.oscillators;
    expect(tone?.frequency.setValueAtTime).toHaveBeenCalledWith(220, 1.01);
    expect(tone?.frequency.exponentialRampToValueAtTime).toHaveBeenCalledWith(165, 1.01 + 0.2);
  });

  it('should stay silent for delete', async () => {
    const audio = fakeAudio();
    stubAudioContext(audio);
    const feedback = await load();
    feedback.setFeedbackSettings({ sounds: true, vibration: false });
    feedback.unlockFeedback();
    feedback.feedback('delete');
    expect(audio.oscillators).toHaveLength(0);
    expect(audio.sources).toHaveLength(0);
  });

  it('should reuse one noise buffer across bursts', async () => {
    const audio = fakeAudio();
    stubAudioContext(audio);
    const feedback = await load();
    feedback.setFeedbackSettings({ sounds: true, vibration: false });
    feedback.unlockFeedback();
    feedback.feedback('save');
    feedback.feedback('place', { step: 1 });
    expect(audio.createBuffer).toHaveBeenCalledOnce();
    expect(audio.createBuffer).toHaveBeenCalledWith(1, 1600, 8000);
  });

  it('should be silent, not throw, when the audio graph fails', async () => {
    const audio = fakeAudio();
    stubAudioContext(audio);
    const feedback = await load();
    feedback.setFeedbackSettings({ sounds: true, vibration: false });
    feedback.unlockFeedback();
    audio.context.createOscillator.mockImplementationOnce(() => {
      throw new Error('graph broken');
    });
    expect(() => feedback.feedback('save')).not.toThrow();
  });

  it('should play through playSound once unlocked', async () => {
    const audio = fakeAudio();
    stubAudioContext(audio);
    const feedback = await load();
    feedback.setFeedbackSettings({ sounds: true, vibration: false });
    feedback.playSound('undo');
    expect(audio.oscillators).toHaveLength(0);
    feedback.unlockFeedback();
    feedback.playSound('undo');
    expect(audio.oscillators).toHaveLength(2);
  });
});

describe('feedback vibration', () => {
  it.each<[FeedbackMoment, number[]]>([
    ['save', [20]],
    ['inboxEmpty', [15, 70, 30]],
    ['delete', [25]],
    ['undo', [15]],
    ['error', [40, 70, 40]],
  ])('should vibrate the pattern of %s', async (moment, pattern) => {
    const feedback = await load();
    feedback.feedback(moment);
    expect(vibrateMock).toHaveBeenCalledWith(pattern);
  });

  it('should not vibrate for place', async () => {
    const feedback = await load();
    feedback.feedback('place', { step: 3 });
    expect(vibrateMock).not.toHaveBeenCalled();
  });

  it('should not vibrate while vibration is off', async () => {
    const feedback = await load();
    feedback.setFeedbackSettings({ sounds: false, vibration: false });
    feedback.feedback('save');
    feedback.feedback('error');
    expect(vibrateMock).not.toHaveBeenCalled();
  });

  it('should return whether the device accepted the pattern', async () => {
    const feedback = await load();
    expect(feedback.vibrate('save')).toBe(true);
    expect(feedback.vibrate('place')).toBe(false);
  });

  it('should return false without support, and never throw', async () => {
    Reflect.deleteProperty(navigator, 'vibrate');
    const feedback = await load();
    expect(feedback.vibrate('save')).toBe(false);
    expect(() => feedback.feedback('save')).not.toThrow();
  });

  it('should return false when the device refuses the pattern, and never throw', async () => {
    vibrateMock.mockImplementation(() => {
      throw new Error('blocked by the system');
    });
    const feedback = await load();
    expect(feedback.vibrate('save')).toBe(false);
    expect(() => feedback.feedback('save')).not.toThrow();
  });
});

describe('feedback visibility', () => {
  it('should do nothing while the page is hidden', async () => {
    const audio = fakeAudio();
    stubAudioContext(audio);
    const feedback = await load();
    feedback.setFeedbackSettings({ sounds: true, vibration: true });
    feedback.unlockFeedback();
    setVisibility('hidden');
    feedback.feedback('save');
    expect(audio.oscillators).toHaveLength(0);
    expect(vibrateMock).not.toHaveBeenCalled();
  });

  it('should play sound and vibration together when both are on', async () => {
    const audio = fakeAudio();
    stubAudioContext(audio);
    const feedback = await load();
    feedback.setFeedbackSettings({ sounds: true, vibration: true });
    feedback.unlockFeedback();
    feedback.feedback('undo');
    expect(audio.oscillators).toHaveLength(2);
    expect(vibrateMock).toHaveBeenCalledWith([15]);
  });
});
