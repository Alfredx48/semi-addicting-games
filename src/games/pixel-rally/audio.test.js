import { it, expect, vi } from "vitest";
import { synth } from "./audio";
it("separates music, effects and mute and closes audio on exit", () => {
  vi.useFakeTimers();
  const start = vi.fn(),
    close = vi.fn(async () => {});
  class Context {
    state = "running";
    currentTime = 1;
    close = close;
    createOscillator() {
      return { frequency: {}, connect: (g) => g, start, stop: vi.fn() };
    }
    createGain() {
      return {
        connect: vi.fn(),
        gain: {
          setValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
      };
    }
  }
  vi.stubGlobal("window", { AudioContext: Context });
  vi.stubGlobal("AudioContext", Context);
  vi.stubGlobal("document", { hidden: false });
  try {
    const prefs = {
      music: true,
      sound: false,
      musicVolume: 0.5,
      soundVolume: 0.5,
    };
    const audio = synth(prefs);
    audio.unlock();
    audio.unlock();
    audio.sound("tick");
    expect(start).not.toHaveBeenCalled();
    vi.advanceTimersByTime(160);
    expect(start).toHaveBeenCalledTimes(2);
    prefs.music = false;
    prefs.sound = true;
    audio.sound("hit");
    vi.advanceTimersByTime(500);
    expect(start).toHaveBeenCalledTimes(4);
    prefs.soundVolume = 0;
    audio.sound("goal");
    expect(start).toHaveBeenCalledTimes(4);
    audio.close();
    expect(close).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  }
});
