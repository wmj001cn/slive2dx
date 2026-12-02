import type { HeartbeatState } from '../types';

/**
 * Computes a physiological S1 ("lub") + S2 ("dub") cardiac pulse wave
 * coupled with respiratory sinus arrhythmia and vocal arousal.
 */
export function computeHeartbeatState(
  timeSec: number,
  baseBpm: number,
  speechActivity01 = 0
): HeartbeatState {
  const clampedBpm = Math.max(20, Math.min(135, baseBpm));
  // Subtle respiratory wave (~13 breaths/min) & speech arousal (+0..7 BPM)
  const breathPhase = Math.sin(timeSec * 1.38);
  const effectiveBpm = clampedBpm + breathPhase * 2.4 + speechActivity01 * 6.5;

  const periodSec = 60 / Math.max(18, effectiveBpm);
  // Integrate smooth phase offset so gentle BPM shifts stay continuous
  const phase01 = ((timeSec / periodSec) % 1 + 1) % 1;

  // S1 ("lub") systolic impulse peaking around phase = 0.08
  const lubDist = (phase01 - 0.08) / 0.048;
  const lub = Math.exp(-(lubDist * lubDist));

  // S2 ("dub") dicrotic/diastolic notch impulse peaking around phase = 0.27
  const dubDist = (phase01 - 0.27) / 0.04;
  const dub = 0.64 * Math.exp(-(dubDist * dubDist));

  // Slow diastolic chest recoil tail
  const recoilDist = (phase01 - 0.17) / 0.14;
  const recoil = 0.22 * Math.exp(-(recoilDist * recoilDist));

  const pulse = Math.min(1, lub + dub * 0.85 + recoil);

  return {
    bpm: Math.round(effectiveBpm),
    phase01,
    lub,
    dub,
    pulse,
    breathPhase,
  };
}
