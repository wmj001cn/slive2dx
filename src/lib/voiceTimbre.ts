export type VoiceTimbrePresetId =
  | 'original'
  | 'anime'
  | 'cartoon'
  | 'shonen'
  | 'deep'
  | 'robot'
  | 'radio'
  | 'deceptive'
  | 'custom';

export interface VoiceTimbreSettings {
  preset: VoiceTimbrePresetId;
  pitchSemitones: number; // -10 .. +10
  lowGainDb: number;      // -12 .. +12
  midGainDb: number;      // -12 .. +12
  highGainDb: number;     // -12 .. +12
  robotMix: number;       // 0 .. 1
}

export interface VoiceTimbrePreset {
  id: Exclude<VoiceTimbrePresetId, 'custom'>;
  label: string;
  shortLabel: string;
  settings: Omit<VoiceTimbreSettings, 'preset'>;
}

export const VOICE_TIMBRE_PRESETS: VoiceTimbrePreset[] = [
  {
    id: 'original',
    label: 'Natural (原声)',
    shortLabel: 'Natural',
    settings: {
      pitchSemitones: 0,
      lowGainDb: 0,
      midGainDb: 0,
      highGainDb: 0,
      robotMix: 0,
    },
  },
  {
    id: 'anime',
    label: 'Anime Cute (动漫萌音)',
    shortLabel: 'Anime',
    settings: {
      pitchSemitones: 5.5,
      lowGainDb: -4.5,
      midGainDb: 3.5,
      highGainDb: 4.5,
      robotMix: 0,
    },
  },
  {
    id: 'cartoon',
    label: 'Cartoon / Toon (动画卡通)',
    shortLabel: 'Cartoon',
    settings: {
      pitchSemitones: 8.0,
      lowGainDb: -6.5,
      midGainDb: 6.0,
      highGainDb: 3.5,
      robotMix: 0,
    },
  },
  {
    id: 'shonen',
    label: 'Anime Youth (热血少年)',
    shortLabel: 'Youth',
    settings: {
      pitchSemitones: 2.5,
      lowGainDb: -1.5,
      midGainDb: 3.0,
      highGainDb: 2.5,
      robotMix: 0,
    },
  },
  {
    id: 'deep',
    label: 'Deep Boss (低沉浑厚)',
    shortLabel: 'Deep',
    settings: {
      pitchSemitones: -5.5,
      lowGainDb: 7.5,
      midGainDb: -1.5,
      highGainDb: -4.0,
      robotMix: 0,
    },
  },
  {
    id: 'robot',
    label: 'Mecha / Robot (机械机甲)',
    shortLabel: 'Mecha',
    settings: {
      pitchSemitones: -1.5,
      lowGainDb: -4.0,
      midGainDb: 5.5,
      highGainDb: -3.0,
      robotMix: 0.55,
    },
  },
  {
    id: 'radio',
    label: 'Warm Radio (磁性电台)',
    shortLabel: 'Radio',
    settings: {
      pitchSemitones: -1.0,
      lowGainDb: 4.5,
      midGainDb: 1.5,
      highGainDb: 2.5,
      robotMix: 0,
    },
  },
  {
    id: 'deceptive',
    label: 'Hesitant / Deceptive (心虚迟疑 / 撒谎语调)',
    shortLabel: 'Hesitant',
    settings: {
      pitchSemitones: 1.4,
      lowGainDb: -2.5,
      midGainDb: 3.2,
      highGainDb: 1.5,
      robotMix: 0,
    },
  },
];

export const DEFAULT_VOICE_TIMBRE: VoiceTimbreSettings = {
  preset: 'original',
  ...VOICE_TIMBRE_PRESETS[0].settings,
};

export function isNeutralTimbre(s: VoiceTimbreSettings): boolean {
  return (
    Math.abs(s.pitchSemitones) < 0.05 &&
    Math.abs(s.lowGainDb) < 0.1 &&
    Math.abs(s.midGainDb) < 0.1 &&
    Math.abs(s.highGainDb) < 0.1 &&
    s.robotMix < 0.02
  );
}

export interface VoiceTimbreChain {
  input: GainNode;
  output: AudioNode;
  update: (settings: VoiceTimbreSettings) => void;
  dispose: () => void;
}

const PITCH_WINDOW_SEC = 0.055;
const LFO_BUFFER_LEN = 2048;

/**
 * Creates a real-time, zero-speed-drift Web Audio timbre processor supporting:
 * - Dual-tap Hann-windowed delay-line pitch shifting (-10..+10 semitones)
 * - 3-band EQ (Low shelf 240Hz, Mid/Formant peaking 1650Hz, High shelf 3600Hz)
 * - Optional Mecha/Robot ring modulation
 * - Soft peak compressor so EQ boosts never clip speakers or recordings
 */
export function createVoiceTimbreChain(ctx: BaseAudioContext): VoiceTimbreChain {
  const input = ctx.createGain();

  // Pitch stage dry/wet crossfade
  const dryGain = ctx.createGain();
  const wetGain = ctx.createGain();
  const pitchSum = ctx.createGain();
  dryGain.gain.value = 1;
  wetGain.gain.value = 0;

  // Dual-tap delay lines for click-free pitch shifting
  const delayA = ctx.createDelay(0.25);
  const delayB = ctx.createDelay(0.25);
  const tapGainA = ctx.createGain();
  const tapGainB = ctx.createGain();
  delayA.delayTime.value = 0;
  delayB.delayTime.value = 0;
  tapGainA.gain.value = 0;
  tapGainB.gain.value = 0;

  input.connect(dryGain);
  dryGain.connect(pitchSum);

  input.connect(delayA);
  input.connect(delayB);
  delayA.connect(tapGainA);
  delayB.connect(tapGainB);
  tapGainA.connect(wetGain);
  tapGainB.connect(wetGain);
  wetGain.connect(pitchSum);

  // Sample-locked 4-channel LFO buffer: [rampA, rampB, sin^2(pi*p), cos^2(pi*p)]
  const lfoBuffer = ctx.createBuffer(4, LFO_BUFFER_LEN, ctx.sampleRate);
  const cRampA = lfoBuffer.getChannelData(0);
  const cRampB = lfoBuffer.getChannelData(1);
  const cWinA = lfoBuffer.getChannelData(2);
  const cWinB = lfoBuffer.getChannelData(3);

  for (let i = 0; i < LFO_BUFFER_LEN; i++) {
    const pA = i / LFO_BUFFER_LEN;
    const pB = (pA + 0.5) % 1;
    cRampA[i] = pA;
    cRampB[i] = pB;
    const sA = Math.sin(Math.PI * pA);
    const sB = Math.sin(Math.PI * pB);
    cWinA[i] = sA * sA;
    cWinB[i] = sB * sB;
  }

  const lfoSource = ctx.createBufferSource();
  lfoSource.buffer = lfoBuffer;
  lfoSource.loop = true;
  lfoSource.playbackRate.value = (4 * LFO_BUFFER_LEN) / ctx.sampleRate;

  const splitter = ctx.createChannelSplitter(4);
  lfoSource.connect(splitter);

  const rampScaleA = ctx.createGain();
  const rampScaleB = ctx.createGain();
  rampScaleA.gain.value = PITCH_WINDOW_SEC;
  rampScaleB.gain.value = PITCH_WINDOW_SEC;

  splitter.connect(rampScaleA, 0);
  splitter.connect(rampScaleB, 1);
  rampScaleA.connect(delayA.delayTime);
  rampScaleB.connect(delayB.delayTime);
  splitter.connect(tapGainA.gain, 2);
  splitter.connect(tapGainB.gain, 3);

  lfoSource.start(0);

  // 3-Band EQ (Low / Mid Formant / High)
  const lowFilter = ctx.createBiquadFilter();
  lowFilter.type = 'lowshelf';
  lowFilter.frequency.value = 240;
  lowFilter.gain.value = 0;

  const midFilter = ctx.createBiquadFilter();
  midFilter.type = 'peaking';
  midFilter.frequency.value = 1650;
  midFilter.Q.value = 1.1;
  midFilter.gain.value = 0;

  const highFilter = ctx.createBiquadFilter();
  highFilter.type = 'highshelf';
  highFilter.frequency.value = 3600;
  highFilter.gain.value = 0;

  pitchSum.connect(lowFilter);
  lowFilter.connect(midFilter);
  midFilter.connect(highFilter);

  // Optional Mecha/Robot Ring-Mod stage
  const cleanMix = ctx.createGain();
  const robotRingNode = ctx.createGain();
  const robotWetMix = ctx.createGain();
  const robotOsc = ctx.createOscillator();
  robotOsc.type = 'sine';
  robotOsc.frequency.value = 46;
  robotRingNode.gain.value = 0;
  cleanMix.gain.value = 1;
  robotWetMix.gain.value = 0;

  robotOsc.connect(robotRingNode.gain);
  robotOsc.start(0);

  highFilter.connect(cleanMix);
  highFilter.connect(robotRingNode);
  robotRingNode.connect(robotWetMix);

  // Safety compressor so boosted EQ stays clean & punchy
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -10;
  compressor.knee.value = 14;
  compressor.ratio.value = 3.2;
  compressor.attack.value = 0.004;
  compressor.release.value = 0.12;

  cleanMix.connect(compressor);
  robotWetMix.connect(compressor);

  const setParam = (param: AudioParam, val: number) => {
    const now = ctx.currentTime;
    if ('setTargetAtTime' in param && ctx instanceof AudioContext) {
      param.setTargetAtTime(val, now, 0.018);
    } else {
      param.value = val;
    }
  };

  const update = (settings: VoiceTimbreSettings) => {
    const st = Math.max(-10, Math.min(10, settings.pitchSemitones));
    if (Math.abs(st) < 0.05) {
      setParam(dryGain.gain, 1);
      setParam(wetGain.gain, 0);
    } else {
      const pitchRatio = Math.pow(2, st / 12);
      const isUp = pitchRatio >= 1;
      const freq = Math.max(
        0.5,
        Math.abs(pitchRatio - 1) / PITCH_WINDOW_SEC
      );
      const targetRate = (freq * LFO_BUFFER_LEN) / ctx.sampleRate;
      setParam(lfoSource.playbackRate, targetRate);

      if (isUp) {
        setParam(delayA.delayTime, PITCH_WINDOW_SEC);
        setParam(delayB.delayTime, PITCH_WINDOW_SEC);
        setParam(rampScaleA.gain, -PITCH_WINDOW_SEC);
        setParam(rampScaleB.gain, -PITCH_WINDOW_SEC);
      } else {
        setParam(delayA.delayTime, 0);
        setParam(delayB.delayTime, 0);
        setParam(rampScaleA.gain, PITCH_WINDOW_SEC);
        setParam(rampScaleB.gain, PITCH_WINDOW_SEC);
      }
      setParam(dryGain.gain, 0);
      setParam(wetGain.gain, 1);
    }

    setParam(lowFilter.gain, Math.max(-12, Math.min(12, settings.lowGainDb)));
    setParam(midFilter.gain, Math.max(-12, Math.min(12, settings.midGainDb)));
    setParam(highFilter.gain, Math.max(-12, Math.min(12, settings.highGainDb)));

    const rMix = Math.max(0, Math.min(1, settings.robotMix));
    setParam(cleanMix.gain, 1 - rMix * 0.45);
    setParam(robotWetMix.gain, rMix * 0.9);
  };

  const dispose = () => {
    try {
      lfoSource.stop();
    } catch {
      // Ignore
    }
    try {
      robotOsc.stop();
    } catch {
      // Ignore
    }
    input.disconnect();
    compressor.disconnect();
  };

  return {
    input,
    output: compressor,
    update,
    dispose,
  };
}

/**
 * Offline renders an AudioBuffer through the same VoiceTimbreChain for synced MP4 export.
 */
export async function applyTimbreToAudioBuffer(
  sourceBuffer: AudioBuffer,
  settings: VoiceTimbreSettings
): Promise<AudioBuffer> {
  if (isNeutralTimbre(settings)) {
    return sourceBuffer;
  }
  const offlineCtx = new OfflineAudioContext(
    sourceBuffer.numberOfChannels,
    sourceBuffer.length,
    sourceBuffer.sampleRate
  );
  const chain = createVoiceTimbreChain(offlineCtx);
  chain.update(settings);
  const src = offlineCtx.createBufferSource();
  src.buffer = sourceBuffer;
  src.connect(chain.input);
  chain.output.connect(offlineCtx.destination);
  src.start(0);
  const rendered = await offlineCtx.startRendering();
  chain.dispose();
  return rendered;
}
