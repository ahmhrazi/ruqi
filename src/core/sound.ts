/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { SoundPackId } from './types';

export interface SoundPackInfo {
  id: SoundPackId;
  labelAr: string;
  descriptionAr: string;
}

export const SOUND_PACKS: SoundPackInfo[] = [
  {
    id: 'classic_chime',
    labelAr: 'أجراس ناعمة (افتراضي)',
    descriptionAr: 'نغمات دافئة متناغمة ومريحة لأذن الطفل.',
  },
  {
    id: 'arcade_playful',
    labelAr: 'نغمات ألعاب مرحة',
    descriptionAr: 'مؤثرات تفاعلية حماسية مستوحاة من ألعاب المغامرات.',
  },
  {
    id: 'wooden_calm',
    labelAr: 'إيقاع خشبي هادئ',
    descriptionAr: 'أصوات ماريمبا لطيفة ومنخفضة الحدة للتركيز الهادئ.',
  },
];

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  return audioCtx;
}

interface ToneStep {
  freq: number;
  offset: number;
  duration: number;
  wave?: OscillatorType;
  volume?: number;
  glideToFreq?: number;
}

function scheduleSteps(ctx: AudioContext, steps: ToneStep[]) {
  const baseTime = ctx.currentTime;
  for (const step of steps) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const start = baseTime + step.offset;
    const vol = step.volume ?? 0.12;

    osc.type = step.wave ?? 'sine';
    osc.frequency.setValueAtTime(step.freq, start);
    if (step.glideToFreq) {
      osc.frequency.exponentialRampToValueAtTime(step.glideToFreq, start + step.duration);
    }

    gain.gain.setValueAtTime(0.001, start);
    gain.gain.exponentialRampToValueAtTime(vol, start + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.001, start + step.duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + step.duration + 0.025);
  }
}

function playSequence(steps: ToneStep[]) {
  const ctx = getAudioContext();
  if (!ctx) return;

  if (ctx.state === 'suspended') {
    ctx
      .resume()
      .then(() => {
        scheduleSteps(ctx, steps);
      })
      .catch(() => {});
    return;
  }

  scheduleSteps(ctx, steps);
}

export const soundEffects = {
  playTap(enabled: boolean, pack: SoundPackId = 'classic_chime') {
    if (!enabled) return;
    try {
      if (pack === 'arcade_playful') {
        playSequence([{ freq: 480, glideToFreq: 640, offset: 0, duration: 0.055, wave: 'triangle', volume: 0.06 }]);
      } else {
        playSequence([{ freq: 420, glideToFreq: 520, offset: 0, duration: 0.05, wave: 'sine', volume: 0.05 }]);
      }
    } catch {
      // Ignore audio errors on restricted environments
    }
  },

  playCorrect(enabled: boolean, pack: SoundPackId = 'classic_chime') {
    if (!enabled) return;
    try {
      if (pack === 'arcade_playful') {
        playSequence([
          { freq: 587.33, offset: 0, duration: 0.09, wave: 'square', volume: 0.06 }, // D5
          { freq: 783.99, offset: 0.07, duration: 0.1, wave: 'square', volume: 0.06 }, // G5
          { freq: 1174.66, offset: 0.14, duration: 0.22, wave: 'triangle', volume: 0.12 }, // D6
        ]);
      } else if (pack === 'wooden_calm') {
        playSequence([
          { freq: 440, offset: 0, duration: 0.12, wave: 'sine', volume: 0.12 }, // A4
          { freq: 554.37, offset: 0.09, duration: 0.15, wave: 'sine', volume: 0.12 }, // C#5
          { freq: 659.25, offset: 0.18, duration: 0.22, wave: 'sine', volume: 0.13 }, // E5
        ]);
      } else {
        // classic_chime
        playSequence([
          { freq: 523.25, offset: 0, duration: 0.13, wave: 'triangle', volume: 0.13 }, // C5
          { freq: 659.25, offset: 0.08, duration: 0.15, wave: 'triangle', volume: 0.13 }, // E5
          { freq: 783.99, offset: 0.16, duration: 0.24, wave: 'triangle', volume: 0.14 }, // G5
        ]);
      }
    } catch {
      // Ignore audio errors
    }
  },

  playStreak(enabled: boolean, pack: SoundPackId = 'classic_chime') {
    if (!enabled) return;
    try {
      const wave: OscillatorType = pack === 'wooden_calm' ? 'sine' : 'triangle';
      playSequence([
        { freq: 523.25, offset: 0, duration: 0.09, wave, volume: 0.11 },
        { freq: 659.25, offset: 0.07, duration: 0.09, wave, volume: 0.12 },
        { freq: 783.99, offset: 0.14, duration: 0.1, wave, volume: 0.13 },
        { freq: 1046.5, offset: 0.21, duration: 0.26, wave, volume: 0.14 },
      ]);
    } catch {
      // Ignore audio errors
    }
  },

  playWrong(enabled: boolean, pack: SoundPackId = 'classic_chime') {
    if (!enabled) return;
    try {
      // Encouraging, warm soft tone (never a harsh buzzer)
      if (pack === 'arcade_playful') {
        playSequence([
          { freq: 392.0, glideToFreq: 349.23, offset: 0, duration: 0.14, wave: 'triangle', volume: 0.09 },
          { freq: 329.63, glideToFreq: 293.66, offset: 0.13, duration: 0.22, wave: 'triangle', volume: 0.08 },
        ]);
      } else if (pack === 'wooden_calm') {
        playSequence([
          { freq: 311.13, offset: 0, duration: 0.13, wave: 'sine', volume: 0.08 },
          { freq: 277.18, offset: 0.12, duration: 0.2, wave: 'sine', volume: 0.07 },
        ]);
      } else {
        playSequence([
          { freq: 349.23, offset: 0, duration: 0.14, wave: 'sine', volume: 0.09 }, // F4
          { freq: 329.63, offset: 0.12, duration: 0.22, wave: 'sine', volume: 0.08 }, // E4
        ]);
      }
    } catch {
      // Ignore audio errors
    }
  },

  // Backward-compatible alias
  playGentleTryAgain(enabled: boolean, pack: SoundPackId = 'classic_chime') {
    this.playWrong(enabled, pack);
  },

  playTimerTick(enabled: boolean) {
    if (!enabled) return;
    try {
      playSequence([{ freq: 880, offset: 0, duration: 0.04, wave: 'sine', volume: 0.04 }]);
    } catch {
      // Ignore audio errors
    }
  },

  playWheelTick(enabled: boolean) {
    if (!enabled) return;
    try {
      playSequence([{ freq: 620, glideToFreq: 420, offset: 0, duration: 0.035, wave: 'triangle', volume: 0.045 }]);
    } catch {
      // Ignore audio errors
    }
  },

  playBoxOpen(enabled: boolean, pack: SoundPackId = 'classic_chime') {
    if (!enabled) return;
    try {
      const wave: OscillatorType = pack === 'wooden_calm' ? 'sine' : 'triangle';
      playSequence([
        { freq: 440, offset: 0, duration: 0.07, wave, volume: 0.09 },
        { freq: 659.25, offset: 0.06, duration: 0.14, wave, volume: 0.11 },
      ]);
    } catch {
      // Ignore audio errors
    }
  },

  playBalloonPop(enabled: boolean, pack: SoundPackId = 'classic_chime') {
    if (!enabled) return;
    try {
      const wave: OscillatorType = pack === 'arcade_playful' ? 'triangle' : 'sine';
      playSequence([
        { freq: 520, glideToFreq: 190, offset: 0, duration: 0.065, wave, volume: 0.11 },
        { freq: 880, offset: 0.04, duration: 0.09, wave: 'sine', volume: 0.08 },
      ]);
    } catch {
      // Ignore audio errors
    }
  },

  playCelebration(enabled: boolean, pack: SoundPackId = 'classic_chime') {
    if (!enabled) return;
    try {
      const wave: OscillatorType = pack === 'wooden_calm' ? 'sine' : 'triangle';
      playSequence([
        { freq: 523.25, offset: 0, duration: 0.12, wave, volume: 0.12 },
        { freq: 659.25, offset: 0.09, duration: 0.12, wave, volume: 0.12 },
        { freq: 783.99, offset: 0.18, duration: 0.14, wave, volume: 0.13 },
        { freq: 1046.5, offset: 0.28, duration: 0.36, wave, volume: 0.15 },
      ]);
    } catch {
      // Ignore audio errors
    }
  },
};
