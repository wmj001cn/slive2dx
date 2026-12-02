import {
  buildAudioTimelineFromSamples,
  sampleTimelineAt,
  VISUAL_AUDIO_LEAD_FRAMES_25FPS,
  type VisemeState,
} from './audioFeatures';
import { applyPhonemesToAudioTimeline } from './phonemeVisemes';
import type { SyncSegmentSpec } from '../types';

export const EXPORT_FPS = 25;
export const EXPORT_SAMPLE_RATE = 16000;

/**
 * Encodes an AudioBuffer (e.g. cached Gemini TTS) into a standard PCM16 WAV ArrayBuffer
 * so the backend can normalize it to 16kHz mono WAV via FFmpeg.
 */
export function encodeAudioBufferToWav(audioBuffer: AudioBuffer): ArrayBuffer {
  const numChannels = Math.min(2, audioBuffer.numberOfChannels);
  const sampleRate = audioBuffer.sampleRate;
  const length = audioBuffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataByteLength = length * blockAlign;
  const buffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(buffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) {
      view.setUint8(offset + i, s.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataByteLength, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) {
    channels.push(audioBuffer.getChannelData(c));
  }

  let offset = 44;
  for (let i = 0; i < length; i++) {
    for (let c = 0; c < numChannels; c++) {
      const sample = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(
        offset,
        sample < 0 ? sample * 0x8000 : sample * 0x7fff,
        true
      );
      offset += 2;
    }
  }

  return buffer;
}

/**
 * Parses a RIFF PCM16 WAV (such as the 16kHz mono WAV produced by FFmpeg)
 * by walking RIFF chunks safely into normalized Float32Array samples.
 */
export function parsePcm16Wav(arrayBuffer: ArrayBuffer): {
  samples: Float32Array;
  sampleRate: number;
  channels: number;
} {
  const view = new DataView(arrayBuffer);
  let sampleRate = EXPORT_SAMPLE_RATE;
  let channels = 1;
  let dataOffset = 44;
  let dataLength = Math.max(0, arrayBuffer.byteLength - 44);

  let pos = 12;
  while (pos + 8 <= view.byteLength) {
    const chunkId = String.fromCharCode(
      view.getUint8(pos),
      view.getUint8(pos + 1),
      view.getUint8(pos + 2),
      view.getUint8(pos + 3)
    );
    const chunkSize = view.getUint32(pos + 4, true);
    const bodyStart = pos + 8;

    if (chunkId === 'fmt ' && bodyStart + 16 <= view.byteLength) {
      channels = view.getUint16(bodyStart + 2, true) || 1;
      sampleRate = view.getUint32(bodyStart + 4, true) || EXPORT_SAMPLE_RATE;
    } else if (chunkId === 'data') {
      dataOffset = bodyStart;
      dataLength = Math.min(chunkSize, view.byteLength - bodyStart);
      break;
    }

    pos = bodyStart + chunkSize + (chunkSize % 2);
  }

  const totalFrames = Math.floor(dataLength / (2 * channels));
  const samples = new Float32Array(totalFrames);
  let ptr = dataOffset;
  for (let i = 0; i < totalFrames; i++) {
    let sum = 0;
    for (let c = 0; c < channels; c++) {
      sum += view.getInt16(ptr, true) / 32768;
      ptr += 2;
    }
    samples[i] = sum / channels;
  }

  return { samples, sampleRate, channels };
}

/**
 * Partitions `totalFrames` into integer-frame-aligned segments with symmetric
 * overlap context windows `[winStart, winEnd)` around each core `[coreStart, coreEnd)`.
 */
export function buildFrameAlignedSegments(
  totalFrames: number,
  segmentFrames: number,
  overlapFrames: number
): SyncSegmentSpec[] {
  const safeSeg = Math.max(10, Math.round(segmentFrames));
  const safeOverlap = Math.max(0, Math.min(Math.floor(safeSeg / 2), Math.round(overlapFrames)));
  const specs: SyncSegmentSpec[] = [];

  let idx = 0;
  for (let coreStart = 0; coreStart < totalFrames; coreStart += safeSeg) {
    const coreEnd = Math.min(totalFrames, coreStart + safeSeg);
    const winStart = Math.max(0, coreStart - safeOverlap);
    const winEnd = Math.min(totalFrames, coreEnd + safeOverlap);
    specs.push({
      segmentIndex: idx++,
      coreStart,
      coreEnd,
      winStart,
      winEnd,
    });
  }

  return specs;
}

function blendViseme(a: VisemeState, b: VisemeState, wB: number): VisemeState {
  const wA = 1 - wB;
  return {
    openness: a.openness * wA + b.openness * wB,
    spread: a.spread * wA + b.spread * wB,
    roundness: a.roundness * wA + b.roundness * wB,
    tongueLift: a.tongueLift * wA + b.tongueLift * wB,
    tongueCurl: a.tongueCurl * wA + b.tongueCurl * wB,
    tongueBlade: a.tongueBlade * wA + b.tongueBlade * wB,
    tongueProtrusion: a.tongueProtrusion * wA + b.tongueProtrusion * wB,
    lipPress: a.lipPress * wA + b.lipPress * wB,
    labiodental: a.labiodental * wA + b.labiodental * wB,
    speechRate: a.speechRate * wA + b.speechRate * wB,
    stress: a.stress * wA + b.stress * wB,
    volumeDb: Math.round(a.volumeDb * wA + b.volumeDb * wB),
    peakHz: Math.round(a.peakHz * wA + b.peakHz * wB),
  };
}

/**
 * Builds an exact `totalFrames` (round(durationSec * 25)) viseme array locked to
 * the 16kHz mono waveform, processed in frame-aligned segments with overlapping
 * raised-cosine cross-fades so long clips never suffer boundary glitches or drift.
 */
export function computeSegmentedVisemeTrack(params: {
  pcm16k: Float32Array;
  sampleRate: number;
  durationSec: number;
  totalFrames: number;
  fps?: number;
  visualLeadFrames?: number;
  sensitivity: number;
  smoothing: number;
  scriptText?: string;
  segmentFrames: number;
  overlapFrames: number;
}): {
  segments: SyncSegmentSpec[];
  frames: VisemeState[];
} {
  const {
    pcm16k,
    sampleRate,
    durationSec,
    totalFrames,
    fps = EXPORT_FPS,
    visualLeadFrames = VISUAL_AUDIO_LEAD_FRAMES_25FPS,
    sensitivity,
    smoothing,
    scriptText,
    segmentFrames,
    overlapFrames,
  } = params;

  let timeline = buildAudioTimelineFromSamples(pcm16k, sampleRate, durationSec, 125);
  if (scriptText && scriptText.trim()) {
    timeline = applyPhonemesToAudioTimeline(timeline, scriptText);
  }

  // Pre-form mouth shapes 1-2 frames ahead of acoustic output (anticipatory coarticulation),
  // tapering cleanly to rest when tLead passes audio end.
  const leadSec = Math.max(-0.4, Math.min(0.6, visualLeadFrames / fps));
  const maxSampleT = Math.max(0, durationSec - 0.0001);
  const rawTrack: VisemeState[] = new Array(totalFrames);
  for (let k = 0; k < totalFrames; k++) {
    const baseT = (k + 0.5) / fps;
    const tLead = baseT + leadSec;
    if (tLead <= maxSampleT) {
      rawTrack[k] = sampleTimelineAt(timeline, tLead, sensitivity);
    } else {
      const endSample = sampleTimelineAt(timeline, maxSampleT, sensitivity);
      const overRatio = leadSec > 0 ? Math.min(1, (tLead - maxSampleT) / leadSec) : 1;
      const taper = 1 - overRatio;
      rawTrack[k] = {
        ...endSample,
        openness: endSample.openness * taper,
        spread: endSample.spread * taper,
        roundness: endSample.roundness * taper,
        lipPress: endSample.lipPress * taper,
        labiodental: endSample.labiodental * taper,
        tongueLift: 0.04 + (endSample.tongueLift - 0.04) * taper,
        tongueCurl: endSample.tongueCurl * taper,
        tongueBlade: endSample.tongueBlade * taper,
        tongueProtrusion: endSample.tongueProtrusion * taper,
      };
    }
  }

  const segments = buildFrameAlignedSegments(
    totalFrames,
    segmentFrames,
    overlapFrames
  );
  const outTrack: VisemeState[] = new Array(totalFrames);
  const smoothStrength = Math.max(0, Math.min(0.65, smoothing * 0.45));

  // Maintain previous segment's trailing overlap window for raised-cosine cross-fade
  let prevWindowStates: Map<number, VisemeState> | null = null;

  for (const seg of segments) {
    const winLen = seg.winEnd - seg.winStart;
    const winStates: VisemeState[] = new Array(winLen);

    // Zero-phase local smoothing within [winStart, winEnd)
    for (let i = 0; i < winLen; i++) {
      const globalIdx = seg.winStart + i;
      const cur = rawTrack[globalIdx];
      if (smoothStrength <= 0.02 || winLen < 3) {
        winStates[i] = { ...cur };
        continue;
      }
      const prev = rawTrack[Math.max(0, globalIdx - 1)];
      const next = rawTrack[Math.min(totalFrames - 1, globalIdx + 1)];
      // Speech-rate-adaptive smoothing: tighten kernel during fast speech, glide smoothly during slow speech
      const rateFactor = Math.max(0.22, Math.min(1.15, 1.25 - (cur.speechRate - 1.0) * 0.78));
      const sideW = Math.min(0.32, smoothStrength * 0.42 * rateFactor);
      const centerW = 1 - 2 * sideW;
      // Preserve crisp bilabial M/B/P closures & labiodental F/V tucks from smearing with adjacent vowels
      const isKeyConsonant = cur.lipPress >= 0.58 || cur.labiodental >= 0.58;
      const openSideW = isKeyConsonant ? sideW * 0.14 : sideW;
      const openCenterW = 1 - 2 * openSideW;
      const labioSideW = cur.labiodental >= 0.52 ? sideW * 0.16 : sideW;
      const labioCenterW = 1 - 2 * labioSideW;
      winStates[i] = {
        openness:
          prev.openness * openSideW + cur.openness * openCenterW + next.openness * openSideW,
        spread: prev.spread * sideW + cur.spread * centerW + next.spread * sideW,
        roundness: prev.roundness * sideW + cur.roundness * centerW + next.roundness * sideW,
        tongueLift: prev.tongueLift * sideW + cur.tongueLift * centerW + next.tongueLift * sideW,
        tongueCurl: prev.tongueCurl * sideW + cur.tongueCurl * centerW + next.tongueCurl * sideW,
        tongueBlade: prev.tongueBlade * sideW + cur.tongueBlade * centerW + next.tongueBlade * sideW,
        tongueProtrusion:
          prev.tongueProtrusion * sideW +
          cur.tongueProtrusion * centerW +
          next.tongueProtrusion * sideW,
        lipPress: prev.lipPress * openSideW + cur.lipPress * openCenterW + next.lipPress * openSideW,
        labiodental:
          prev.labiodental * labioSideW +
          cur.labiodental * labioCenterW +
          next.labiodental * labioSideW,
        speechRate: cur.speechRate,
        stress: cur.stress,
        volumeDb: cur.volumeDb,
        peakHz: cur.peakHz,
      };
    }

    const curMap = new Map<number, VisemeState>();
    for (let i = 0; i < winLen; i++) {
      curMap.set(seg.winStart + i, winStates[i]);
    }

    // Write core frames [coreStart, coreEnd), blending overlapping prefix with previous segment's tail
    for (let k = seg.coreStart; k < seg.coreEnd; k++) {
      const curState = curMap.get(k)!;
      const overlapOffset = k - seg.coreStart;
      if (
        prevWindowStates &&
        overlapFrames > 0 &&
        overlapOffset < overlapFrames &&
        prevWindowStates.has(k)
      ) {
        const u = (overlapOffset + 0.5) / overlapFrames;
        const cosWeight = 0.5 * (1 - Math.cos(Math.PI * u));
        outTrack[k] = blendViseme(prevWindowStates.get(k)!, curState, cosWeight);
      } else {
        outTrack[k] = curState;
      }
    }

    prevWindowStates = curMap;
  }

  // Final inter-frame temporal stabilization at 25fps: speech-rate-scaled 1-frame velocity clamp
  // on tongue articulators so 40ms frames stay free of flicker without lagging rapid speech.
  for (let k = 1; k < totalFrames; k++) {
    const prev = outTrack[k - 1];
    const cur = outTrack[k];
    const maxTongueStep = 0.32 * Math.max(0.85, Math.min(1.5, cur.speechRate));
    const clampStep = (p: number, c: number) => {
      const diff = c - p;
      if (Math.abs(diff) <= maxTongueStep) return c;
      return p + Math.sign(diff) * maxTongueStep;
    };
    outTrack[k] = {
      ...cur,
      tongueLift: clampStep(prev.tongueLift, cur.tongueLift),
      tongueCurl: clampStep(prev.tongueCurl, cur.tongueCurl),
      tongueBlade: clampStep(prev.tongueBlade, cur.tongueBlade),
      tongueProtrusion: clampStep(prev.tongueProtrusion, cur.tongueProtrusion),
    };
  }

  return { segments, frames: outTrack };
}
