export interface VisemeState {
  openness: number;         // 0..1 vertical jaw drop
  spread: number;           // -0.25..0.4 horizontal corner pull ("ee"/"ss" vs "oo")
  roundness: number;        // 0..1 lip rounding ("oo"/"oh")
  tongueLift: number;       // 0..1 anterior tongue tip elevation toward alveolar ridge/palate
  tongueCurl: number;       // 0..1 retroflex backward curl (zh/ch/sh/r/er)
  tongueBlade: number;      // 0..1 palatal dorsal/blade arch (j/q/x/i/y)
  tongueProtrusion: number; // 0..1 controlled interdental tip advancement (th only; 0 otherwise)
  lipPress: number;         // 0..1 bilabial lip seal compression (b/p/m)
  labiodental: number;      // 0..1 lower-lip-against-upper-teeth tuck (f/v)
  speechRate: number;       // 0.65..1.85 instantaneous local syllable tempo (1.0 = normal)
  stress: number;           // 0..1 syllable stress / pitch-energy prominence
  soundSensitivity?: number;// ~0.12..1.45 dynamic sound-adapted sensitivity multiplier
  volumeDb: number;
  peakHz: number;
}

export interface PrecomputedAudioTimeline {
  fps: number;
  duration: number;
  frames: VisemeState[];
}

export const VISUAL_AUDIO_LEAD_FRAMES_25FPS = 4.5;
export const VISUAL_AUDIO_LEAD_SEC = VISUAL_AUDIO_LEAD_FRAMES_25FPS / 25;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/**
 * Applies base Lip Sensitivity directly (dynamic per-sound modulation disabled)
 * so jaw opening scales linearly with user-configured Lip Sensitivity.
 */
export function applyDynamicSensitivityCurve(
  baseOpen: number,
  baseSensitivity: number,
  _soundMultiplier = 1.0
): number {
  const safeBase = Math.max(0, baseSensitivity);
  if (safeBase <= 0.001 || baseOpen <= 0.0005) return 0;
  return clamp(baseOpen * safeBase, 0, 1);
}

/**
 * Estimates a dynamic sound-based sensitivity multiplier from acoustic formant bands,
 * zero-crossing rate, spread/round lip posture, and consonant cues so wide open vowels
 * drop the jaw further while close vowels and sibilants stay compact.
 */
export function computeAcousticSoundSensitivity(params: {
  lowRatio: number;
  midRatio: number;
  highRatio: number;
  zcrHz: number;
  spread: number;
  round: number;
  stress?: number;
  lipPress?: number;
  labiodental?: number;
}): number {
  const {
    lowRatio,
    midRatio,
    highRatio,
    zcrHz,
    spread,
    round,
    stress = 0,
    lipPress = 0,
    labiodental = 0,
  } = params;
  if (lipPress >= 0.45) {
    return clamp(0.28 - (lipPress - 0.45) * 0.28, 0.12, 0.35);
  }
  if (labiodental >= 0.38) {
    return 0.44;
  }
  const sibilance = clamp(
    ((highRatio - 0.36) * 1.8 + (zcrHz - 1550) / 1700) * 0.65,
    0,
    1
  );
  const tightSpread = clamp((Math.max(0, spread) - 0.14) / 0.24, 0, 1);
  const tightRound =
    clamp((round - 0.48) / 0.42, 0, 1) *
    (1 - clamp((midRatio - 0.22) * 1.8, 0, 0.6));
  const warmFormant = clamp((lowRatio * 0.85 + midRatio * 1.15 - 0.48) * 1.45, 0, 1);
  const openBoost =
    warmFormant *
    (1 - tightSpread * 0.75) *
    (1 - tightRound * 0.55) *
    (1 - sibilance * 0.85);

  let gain = 1.0 + openBoost * (0.24 + stress * 0.12);
  gain -= tightSpread * 0.26;
  gain -= tightRound * 0.24;
  gain -= sibilance * 0.38;
  return clamp(gain, 0.42, 1.36);
}

/**
 * Pre-computes a zero-phase, 120fps viseme timeline directly from an AudioBuffer's
 * PCM samples. Uses 14ms symmetric windows, instantaneous speech-rate estimation,
 * and adaptive inter-syllable valley sharpening so mouth openings and closures
 * lock tightly to every phoneme beat without phase lag, swallowing, or smearing.
 */
export function buildAudioTimeline(
  audioBuffer: AudioBuffer,
  fps = 120
): PrecomputedAudioTimeline {
  return buildAudioTimelineFromSamples(
    audioBuffer.getChannelData(0),
    audioBuffer.sampleRate,
    audioBuffer.duration,
    fps
  );
}

export function createEmptyVisemeState(): VisemeState {
  return {
    openness: 0,
    spread: 0,
    roundness: 0,
    tongueLift: 0.04,
    tongueCurl: 0,
    tongueBlade: 0,
    tongueProtrusion: 0,
    lipPress: 0,
    labiodental: 0,
    speechRate: 1.0,
    stress: 0,
    soundSensitivity: 1.0,
    volumeDb: -60,
    peakHz: 0,
  };
}

function slidingWindowMin(arr: Float32Array, halfWin: number, out: Float32Array): void {
  const n = arr.length;
  if (n === 0) return;
  const dq = new Int32Array(n);
  let head = 0;
  let tail = 0;
  let r = 0;
  for (let f = 0; f < n; f++) {
    const wEnd = Math.min(n - 1, f + halfWin);
    while (r <= wEnd) {
      const val = arr[r];
      while (tail > head && arr[dq[tail - 1]] >= val) {
        tail--;
      }
      dq[tail++] = r;
      r++;
    }
    const wStart = f - halfWin;
    while (head < tail && dq[head] < wStart) {
      head++;
    }
    out[f] = arr[dq[head]];
  }
}

function slidingWindowMax(arr: Float32Array, halfWin: number, out: Float32Array): void {
  const n = arr.length;
  if (n === 0) return;
  const dq = new Int32Array(n);
  let head = 0;
  let tail = 0;
  let r = 0;
  for (let f = 0; f < n; f++) {
    const wEnd = Math.min(n - 1, f + halfWin);
    while (r <= wEnd) {
      const val = arr[r];
      while (tail > head && arr[dq[tail - 1]] <= val) {
        tail--;
      }
      dq[tail++] = r;
      r++;
    }
    const wStart = f - halfWin;
    while (head < tail && dq[head] < wStart) {
      head++;
    }
    out[f] = arr[dq[head]];
  }
}

export function buildAudioTimelineFromSamples(
  channel: Float32Array,
  sampleRate: number,
  duration: number,
  fps = 120
): PrecomputedAudioTimeline {
  const totalSamples = channel.length;
  const hop = Math.max(1, Math.floor(sampleRate / fps));
  // Tight 14ms symmetric window for crisp consonant/plosive transient alignment
  const winSize = Math.max(hop * 2, Math.floor(sampleRate * 0.014));
  const halfWin = Math.floor(winSize / 2);
  const frameCount = Math.ceil(totalSamples / hop);

  if (totalSamples === 0 || frameCount === 0) {
    return { fps, duration, frames: [] };
  }

  // Sample-rate-calibrated 1-pole cutoffs for vocal formants & anti-music/anti-noise separation:
  // Sub-bass (< 120Hz): kick drums, basslines, AC hum, wind rumble (rejected from vocal drive)
  // Vocal speech core (210..3300Hz): human F1/F2/F3 formants
  // Ultra-high (> 4200Hz): cymbals, hi-hats, broadband static hiss (rejected from vocal drive)
  const srClamped = Math.max(8000, sampleRate);
  const subLpAlpha = 1 - Math.exp((-2 * Math.PI * 120) / srClamped);
  const vocalHpAlpha = 1 - Math.exp((-2 * Math.PI * 210) / srClamped);
  const vocalLpAlpha = 1 - Math.exp((-2 * Math.PI * 3300) / srClamped);
  const uhpAlpha = 1 - Math.exp((-2 * Math.PI * 4200) / srClamped);

  const lpAlpha = 1 - Math.exp((-2 * Math.PI * 520) / srClamped);     // F1 close (210..520Hz)
  const f1oAlpha = 1 - Math.exp((-2 * Math.PI * 1020) / srClamped);   // F1 open (520..1020Hz)
  const f2bLoAlpha = 1 - Math.exp((-2 * Math.PI * 750) / srClamped);  // F2 back low (750Hz)
  const f2bHiAlpha = 1 - Math.exp((-2 * Math.PI * 1380) / srClamped); // F2 back high (1380Hz)
  const f2fLoAlpha = 1 - Math.exp((-2 * Math.PI * 1650) / srClamped); // F2 front low (1650Hz)
  const f2fHiAlpha = 1 - Math.exp((-2 * Math.PI * 2850) / srClamped); // F2 front high (2850Hz)
  const hpCutoffAlpha = 1 - Math.exp((-2 * Math.PI * 2650) / srClamped); // Sibilant (>2650Hz)

  const rawRms = new Float32Array(frameCount);
  const rawVocalRms = new Float32Array(frameCount);
  const rawVoiced = new Float32Array(frameCount);
  const rawZcr = new Float32Array(frameCount);
  const rawLowRatio = new Float32Array(frameCount);
  const rawMidRatio = new Float32Array(frameCount);
  const rawHighRatio = new Float32Array(frameCount);
  const rawF1OpenRatio = new Float32Array(frameCount);
  const rawF2FrontRatio = new Float32Array(frameCount);
  const rawF2BackRatio = new Float32Array(frameCount);

  let globalMaxVocalRms = 0.03;

  // Precompute human vocal pitch autocorrelation lags (85Hz..340Hz)
  const minLag = Math.max(4, Math.floor(sampleRate / 340));
  const maxLag = Math.max(minLag + 4, Math.floor(sampleRate / 85));
  const lagStep = Math.max(1, Math.floor((maxLag - minLag) / 48));
  const pitchWin = Math.max(maxLag + 16, Math.floor(sampleRate * 0.022));
  const pitchHalfWin = Math.floor(pitchWin / 2);

  // Single-pass continuous LTI filter bank with constant-memory sliding ring buffer (winSize + 4)
  const ringCap = winSize + 4;
  const rSq = new Float64Array(ringCap);
  const rZcr = new Uint8Array(ringCap);
  const rSub = new Float64Array(ringCap);
  const rVoc = new Float64Array(ringCap);
  const rUhp = new Float64Array(ringCap);
  const rF1c = new Float64Array(ringCap);
  const rF1o = new Float64Array(ringCap);
  const rF2b = new Float64Array(ringCap);
  const rF2f = new Float64Array(ringCap);
  const rHp = new Float64Array(ringCap);

  let prev = channel[0] || 0;
  let subLp = prev;
  let vHpLp = prev;
  let vLp = 0;
  let uhpLp = prev;
  let f1cLp = 0;
  let f1oLp = 0;
  let f2bLoLp = 0;
  let f2bHiLp = 0;
  let f2fLoLp = 0;
  let f2fHiLp = 0;
  let hpLp = prev;

  let sumSq = 0;
  let zcrSum = 0;
  let subSumSq = 0;
  let vocalSumSq = 0;
  let uhpSumSq = 0;
  let f1cSumSq = 0;
  let f1oSumSq = 0;
  let f2bSumSq = 0;
  let f2fSumSq = 0;
  let hpSumSq = 0;

  let curStart = 0;
  let curEnd = 0;

  for (let f = 0; f < frameCount; f++) {
    const center = f * hop;
    const start = Math.max(0, center - halfWin);
    const end = Math.min(totalSamples, start + winSize);
    const len = Math.max(1, end - start);

    while (curStart < start) {
      const slot = curStart % ringCap;
      sumSq -= rSq[slot];
      zcrSum -= rZcr[slot];
      subSumSq -= rSub[slot];
      vocalSumSq -= rVoc[slot];
      uhpSumSq -= rUhp[slot];
      f1cSumSq -= rF1c[slot];
      f1oSumSq -= rF1o[slot];
      f2bSumSq -= rF2b[slot];
      f2fSumSq -= rF2f[slot];
      hpSumSq -= rHp[slot];
      curStart++;
    }

    while (curEnd < end) {
      const i = curEnd;
      const s = channel[i];
      const slot = i % ringCap;

      const s2 = s * s;
      const cross = i > 0 && ((s >= 0 && prev < 0) || (s < 0 && prev >= 0)) ? 1 : 0;

      subLp += subLpAlpha * (s - subLp);
      const sub2 = subLp * subLp;

      // Post-210Hz signal isolates true F1/F2 formants cleanly from F0 fundamental (85..250Hz)
      vHpLp += vocalHpAlpha * (s - vHpLp);
      const vHp = s - vHpLp;
      vLp += vocalLpAlpha * (vHp - vLp);
      const voc2 = vLp * vLp;

      uhpLp += uhpAlpha * (s - uhpLp);
      const uhp = s - uhpLp;
      const uhp2 = uhp * uhp;

      f1cLp += lpAlpha * (vHp - f1cLp);
      const f1c2 = f1cLp * f1cLp;

      f1oLp += f1oAlpha * (vHp - f1oLp);
      const f1Open = f1oLp - f1cLp;
      const f1o2 = f1Open * f1Open;

      f2bLoLp += f2bLoAlpha * (vHp - f2bLoLp);
      f2bHiLp += f2bHiAlpha * (vHp - f2bHiLp);
      const f2Back = f2bHiLp - f2bLoLp;
      const f2b2 = f2Back * f2Back;

      f2fLoLp += f2fLoAlpha * (vHp - f2fLoLp);
      f2fHiLp += f2fHiAlpha * (vHp - f2fHiLp);
      const f2Front = f2fHiLp - f2fLoLp;
      const f2f2 = f2Front * f2Front;

      hpLp += hpCutoffAlpha * (s - hpLp);
      const hp = s - hpLp;
      const hp2 = hp * hp;

      rSq[slot] = s2;
      rZcr[slot] = cross;
      rSub[slot] = sub2;
      rVoc[slot] = voc2;
      rUhp[slot] = uhp2;
      rF1c[slot] = f1c2;
      rF1o[slot] = f1o2;
      rF2b[slot] = f2b2;
      rF2f[slot] = f2f2;
      rHp[slot] = hp2;

      sumSq += s2;
      zcrSum += cross;
      subSumSq += sub2;
      vocalSumSq += voc2;
      uhpSumSq += uhp2;
      f1cSumSq += f1c2;
      f1oSumSq += f1o2;
      f2bSumSq += f2b2;
      f2fSumSq += f2f2;
      hpSumSq += hp2;

      prev = s;
      curEnd++;
    }

    const startCross = start > 0 ? rZcr[start % ringCap] : 0;
    const zcr = Math.max(0, zcrSum - startCross);

    const rms = Math.sqrt(Math.max(0, sumSq) / len);
    const subRms = Math.sqrt(Math.max(0, subSumSq) / len);
    const vocalRms = Math.sqrt(Math.max(0, vocalSumSq) / len);
    const uhpRms = Math.sqrt(Math.max(0, uhpSumSq) / len);
    const f1cRms = Math.sqrt(Math.max(0, f1cSumSq) / len);
    const f1oRms = Math.sqrt(Math.max(0, f1oSumSq) / len);
    const f2bRms = Math.sqrt(Math.max(0, f2bSumSq) / len);
    const f2fRms = Math.sqrt(Math.max(0, f2fSumSq) / len);
    const hpRms = Math.sqrt(Math.max(0, hpSumSq) / len);
    const zcrRate = (zcr / len) * sampleRate;

    const formantDenom = Math.max(0.0025, f1cRms + f1oRms + f2bRms + f2fRms);
    const activeRms = rms > 0.004;

    rawRms[f] = rms;
    rawVocalRms[f] = vocalRms;
    rawZcr[f] = zcrRate;
    rawF1OpenRatio[f] = activeRms ? clamp(f1oRms / formantDenom, 0, 1) : 0.25;
    rawF2BackRatio[f] = activeRms ? clamp(f2bRms / formantDenom, 0, 1) : 0.25;
    rawF2FrontRatio[f] = activeRms ? clamp(f2fRms / formantDenom, 0, 1) : 0.25;
    rawLowRatio[f] = activeRms ? clamp((f1cRms * 0.65 + f2bRms * 0.85) / formantDenom, 0, 1) : 0.45;
    rawMidRatio[f] = activeRms ? clamp((f1oRms * 0.72 + f2bRms * 0.42) / formantDenom, 0, 1) : 0.28;
    rawHighRatio[f] = activeRms ? clamp((f2fRms * 0.82 + hpRms * 0.52) / Math.max(0.003, vocalRms), 0, 1) : 0.2;
    if (vocalRms > globalMaxVocalRms) globalMaxVocalRms = vocalRms;

    // Vocal-only purity & pitch-periodicity check (rejects sub-bass drums, cymbals, broadband noise)
    let voicedScore = 0;
    if (vocalRms > 0.005 && rms > 0.005) {
      const subRatio = subRms / rms;
      const uhpRatio = uhpRms / rms;
      const vocalCoreRatio = vocalRms / rms;
      const bandPurity =
        clamp((vocalCoreRatio - 0.36) / 0.34, 0, 1) *
        clamp(1 - Math.max(0, subRatio - 0.24) * 2.4, 0, 1) *
        clamp(1 - Math.max(0, uhpRatio - 0.28) * 2.2, 0, 1);

      if (bandPurity > 0.12) {
        // Normalized pitch autocorrelation over a 22ms window for human vocal fold periodicity
        const pStart = Math.max(0, center - pitchHalfWin);
        const pEnd = Math.min(totalSamples, pStart + pitchWin);
        const pLen = pEnd - pStart;
        let maxCorr = 0;
        if (pLen > maxLag + 8) {
          for (let lag = minLag; lag <= maxLag; lag += lagStep) {
            let dot = 0;
            let e0 = 0;
            let e1 = 0;
            const limit = pEnd - lag;
            for (let j = pStart; j < limit; j += 2) {
              const a = channel[j];
              const b = channel[j + lag];
              dot += a * b;
              e0 += a * a;
              e1 += b * b;
            }
            const denom = Math.sqrt(e0 * e1);
            if (denom > 1e-7) {
              const corr = dot / denom;
              if (corr > maxCorr) maxCorr = corr;
            }
          }
        }
        const pitchEvidence = clamp((maxCorr - 0.28) / 0.28, 0, 1);
        voicedScore = clamp(
          pitchEvidence * (0.45 + 0.55 * bandPurity) +
            (bandPurity > 0.8 && maxCorr > 0.22 ? 0.22 : 0),
          0,
          1
        );
      }
    }
    rawVoiced[f] = voicedScore;
  }

  // Propagate syllable voicing hangover (+/-115ms) so unvoiced speech consonants (s/t/k/p/f)
  // attached to voiced vowels remain crisp while standalone music beats and noise stay muted.
  const hangoverHalf = Math.max(4, Math.floor(fps * 0.115));
  const invHangover = 1 / Math.max(1, hangoverHalf);
  const voicedGate = new Float32Array(frameCount);
  for (let f = 0; f < frameCount; f++) {
    const hStart = Math.max(0, f - hangoverHalf);
    const hEnd = Math.min(frameCount - 1, f + hangoverHalf);
    let peakVoiced = rawVoiced[f];
    for (let k = hStart; k <= hEnd; k += 2) {
      const dist01 = Math.abs(k - f) * invHangover;
      const weighted = rawVoiced[k] * (1 - dist01 * 0.28);
      if (weighted > peakVoiced) peakVoiced = weighted;
    }
    voicedGate[f] = peakVoiced;
  }

  // Adaptive local peak normalization (~1.1s symmetric window) + background bed floor subtraction (~1.8s)
  // computed in O(N) via monotonic sliding deques and prefix sums.
  const localWinHalf = Math.max(12, Math.floor(fps * 0.55));
  const bgWinHalf = Math.max(20, Math.floor(fps * 0.9));
  const syllablePeakHalf = Math.max(4, Math.floor(fps * 0.078)); // +/-78ms for crisp syllable contrast

  const bgMinArr = new Float32Array(frameCount);
  const localMaxArr = new Float32Array(frameCount);
  const speechRmsArr = new Float32Array(frameCount);
  const syllMaxArr = new Float32Array(frameCount);

  slidingWindowMin(rawVocalRms, bgWinHalf, bgMinArr);
  slidingWindowMax(rawVocalRms, localWinHalf, localMaxArr);

  const noiseFloor = Math.max(0.0055, globalMaxVocalRms * 0.032);
  const prefSpeechSum = new Float64Array(frameCount + 1);
  const prefSpeechCnt = new Int32Array(frameCount + 1);

  for (let f = 0; f < frameCount; f++) {
    const effFloor = Math.max(noiseFloor, bgMinArr[f] * 1.28);
    const sp = rawVocalRms[f] > effFloor && voicedGate[f] >= 0.24
      ? rawVocalRms[f] - effFloor
      : 0;
    speechRmsArr[f] = sp;
    prefSpeechSum[f + 1] = prefSpeechSum[f] + sp;
    prefSpeechCnt[f + 1] = prefSpeechCnt[f] + (sp > 0 ? 1 : 0);
  }

  slidingWindowMax(speechRmsArr, syllablePeakHalf, syllMaxArr);

  const rawOpen = new Float32Array(frameCount);
  const rawSpread = new Float32Array(frameCount);
  const rawRound = new Float32Array(frameCount);
  const rawTongue = new Float32Array(frameCount);
  const rawCurl = new Float32Array(frameCount);
  const rawBlade = new Float32Array(frameCount);
  const rawStress = new Float32Array(frameCount);

  const localFloorPeak = globalMaxVocalRms * 0.35;

  for (let f = 0; f < frameCount; f++) {
    const rms = rawVocalRms[f];
    const gate = voicedGate[f];
    if (rms <= noiseFloor || gate < 0.24) {
      rawOpen[f] = 0;
      rawTongue[f] = 0.04;
      continue;
    }

    const effectiveFloor = Math.max(noiseFloor, bgMinArr[f] * 1.28);
    const speechRms = Math.max(0, rms - effectiveFloor);
    if (speechRms <= 0.002) {
      rawOpen[f] = 0;
      rawTongue[f] = 0.04;
      continue;
    }

    const lStart = Math.max(0, f - localWinHalf);
    const lEnd = Math.min(frameCount - 1, f + localWinHalf);
    const localMax = Math.max(localFloorPeak, localMaxArr[f]);
    const localMeanCount = prefSpeechCnt[lEnd + 1] - prefSpeechCnt[lStart];
    const localMean =
      localMeanCount > 0
        ? (prefSpeechSum[lEnd + 1] - prefSpeechSum[lStart]) / localMeanCount
        : speechRms;

    const refPeak = Math.max(0.05, (globalMaxVocalRms * 0.42 + localMax * 0.58) * 0.85 - effectiveFloor);
    const normRms = Math.max(0, speechRms / refPeak);

    // Vocal stress: relative loudness prominence + pitched vocal resonance (mid+low)
    const rmsProminence = clamp((speechRms / Math.max(0.015, localMean) - 0.85) / 0.85, 0, 1);
    const pitchWarmth = clamp((rawLowRatio[f] + rawMidRatio[f] - 0.55) * 1.15, 0, 1);
    const stress = clamp(rmsProminence * 0.72 + pitchWarmth * 0.28, 0, 1);
    rawStress[f] = stress;

    // Inter-syllable valley sharpening: check +/-78ms syllable neighbors so valleys
    // between rapid syllables drop cleanly instead of hovering half-open.
    const syllMax = Math.max(speechRms, syllMaxArr[f]);
    const valleyRatio = syllMax > noiseFloor * 2 ? speechRms / syllMax : 1;
    const valleyContrast = valleyRatio < 0.78 ? Math.pow(valleyRatio / 0.78, 0.92) : 1;

    // Smooth gate scale so borderline noise stays closed and true speech opens fully
    const gateScale = clamp((gate - 0.22) / 0.34, 0, 1);

    const zcr = rawZcr[f];
    const lowRatio = rawLowRatio[f];
    const midRatio = rawMidRatio[f];
    const highRatio = rawHighRatio[f];
    const f1OpenRatio = rawF1OpenRatio[f];
    const f2FrontRatio = rawF2FrontRatio[f];
    const f2BackRatio = rawF2BackRatio[f];

    // Match vowel aperture to volume, true F1-open formant prominence ("ah"/"ae" vs close "ee"/"oo") & stress
    const openFormantGain = 0.9 + clamp((f1OpenRatio - 0.18) * 0.65, 0, 0.24);
    const stressGain = 0.94 + stress * 0.2;
    const open = Math.min(1, Math.pow(normRms, 0.66) * valleyContrast * openFormantGain * stressGain * gateScale);
    rawOpen[f] = open;

    const activeFade = Math.min(1, Math.max(0, (open - 0.025) / 0.07));

    // Formant-driven key shape contrast: F2-front spread ("ee"/"eh") vs F2-back + F1-close round ("oo"/"oh")
    const spread =
      activeFade > 0
        ? clamp(
            ((f2FrontRatio - f2BackRatio * 0.65) * 1.15 +
              (highRatio - lowRatio * 0.42) * 0.32 +
              ((zcr - 1400) / 2600) * 0.24) *
              activeFade,
            -0.28,
            0.42
          )
        : 0;
    const round =
      activeFade > 0
        ? clamp(
            ((f2BackRatio * 0.9 + lowRatio * 0.45 - f2FrontRatio * 0.85 - f1OpenRatio * 0.38 - 0.14) *
              2.2) *
              (1 - Math.max(0, spread) * 1.4) *
              activeFade,
            0,
            1
          )
        : 0;

    const openAtten = open > 0.62 ? Math.max(0.22, 1 - (open - 0.62) * 1.65) : 1;
    const vowelFloorSuppression = clamp(1 - Math.max(0, lowRatio - highRatio * 0.85 - 0.38) * 1.9, 0.15, 1);

    const rawAlveolar =
      activeFade > 0
        ? clamp(
            (((zcr - 1080) / 1750) * 0.66 +
              Math.max(0, highRatio - lowRatio * 0.32) * 0.48 +
              Math.max(0, midRatio - 0.3) * 0.36) *
              (1 - round * 0.78) *
              openAtten *
              vowelFloorSuppression,
            0,
            1
          )
        : 0;

    const rawRetroflex =
      activeFade > 0
        ? clamp(
            Math.max(0, midRatio - lowRatio * 0.4 - 0.11) *
              2.25 *
              (1 - Math.max(0, spread) * 1.55) *
              (1 - round * 0.5) *
              openAtten,
            0,
            0.94
          )
        : 0;

    const rawPalatal =
      activeFade > 0
        ? clamp(
            (Math.max(0, highRatio - lowRatio * 0.28) * 1.05 + Math.max(0, spread) * 1.15) *
              (1 - round * 0.82) *
              openAtten,
            0,
            0.9
          )
        : 0;

    // Winner-take-most mode competition so retroflex curl, palatal blade, and jaw-rest stay anatomically distinct
    const retroflexWin = rawRetroflex > rawPalatal * 0.92 ? 1 : 0.38;
    const palatalWin = rawPalatal > rawRetroflex * 1.08 ? 1 : 0.42;
    const retroflexScore = rawRetroflex * retroflexWin;
    const palatalScore = rawPalatal * palatalWin;
    const midConsonantScore = Math.max(rawAlveolar, retroflexScore * 0.88);

    rawSpread[f] = spread;
    rawRound[f] = round;
    rawTongue[f] = Math.min(0.95, 0.02 + midConsonantScore * 0.93 * activeFade);
    rawCurl[f] = retroflexScore * activeFade;
    rawBlade[f] = palatalScore * activeFade;
  }

  // Estimate instantaneous local speech rate (normalized 0.65..1.85; 1.0 = normal ~3.8 syl/s)
  // via O(N) prefix sums over positive onset energy flux inside a +/-0.36s symmetric window.
  const rateWinHalf = Math.max(10, Math.floor(fps * 0.36));
  const minVoicedFrames = Math.max(4, Math.floor(fps * 0.06));
  const prefFlux = new Float64Array(frameCount + 1);
  const prefVoiced = new Int32Array(frameCount + 1);
  for (let k = 1; k < frameCount; k++) {
    const active = rawOpen[k] > 0.05 || rawOpen[k - 1] > 0.05;
    prefVoiced[k + 1] = prefVoiced[k] + (active ? 1 : 0);
    prefFlux[k + 1] = prefFlux[k] + (active ? Math.abs(rawOpen[k] - rawOpen[k - 1]) : 0);
  }
  const rawRate = new Float32Array(frameCount);
  for (let f = 0; f < frameCount; f++) {
    const rStart = Math.max(1, f - rateWinHalf);
    const rEnd = Math.min(frameCount - 1, f + rateWinHalf);
    const voicedFrames = rEnd >= rStart ? prefVoiced[rEnd + 1] - prefVoiced[rStart] : 0;
    if (voicedFrames < minVoicedFrames) {
      rawRate[f] = 1.0;
    } else {
      const fluxSum = prefFlux[rEnd + 1] - prefFlux[rStart];
      const voicedDurSec = voicedFrames / fps;
      const fluxPerSec = fluxSum / Math.max(0.06, voicedDurSec);
      rawRate[f] = clamp(fluxPerSec / 3.4, 0.65, 1.85);
    }
  }

  // Zero-phase speech-rate-adaptive temporal smoothing:
  // - Fast speech gets a tighter kernel so rapid syllables stay separated and never blur.
  // - Slow speech gets a smooth 3/5-tap glide so sustained vowels don't jitter or look stiff.
  const frames: VisemeState[] = new Array(frameCount);
  const lastIdx = frameCount - 1;
  const lookWin = Math.max(1, Math.round(fps * 0.042));

  for (let f = 0; f < frameCount; f++) {
    const fM2 = f >= 2 ? f - 2 : 0;
    const fM1 = f >= 1 ? f - 1 : 0;
    const fP1 = f + 1 <= lastIdx ? f + 1 : lastIdx;
    const fP2 = f + 2 <= lastIdx ? f + 2 : lastIdx;

    const rate = clamp(
      rawRate[fM2] * 0.15 +
        rawRate[fM1] * 0.2 +
        rawRate[f] * 0.3 +
        rawRate[fP1] * 0.2 +
        rawRate[fP2] * 0.15,
      0.65,
      1.85
    );

    const sideTap = rate > 1.15 ? 0.11 : rate < 0.85 ? 0.24 : 0.18;
    const centerTap = 1 - 2 * sideTap;
    const open = rawOpen[fM1] * sideTap + rawOpen[f] * centerTap + rawOpen[fP1] * sideTap;

    // Tighten spread/round smoothing with a crisp 3-tap kernel at faster speech rates (prevents lag without 14ms jitter)
    const gSpread =
      rawSpread[fM2] * 0.1 + rawSpread[fM1] * 0.22 + rawSpread[f] * 0.36 + rawSpread[fP1] * 0.22 + rawSpread[fP2] * 0.1;
    const gRound =
      rawRound[fM2] * 0.1 + rawRound[fM1] * 0.22 + rawRound[f] * 0.36 + rawRound[fP1] * 0.22 + rawRound[fP2] * 0.1;
    const triSpread = rawSpread[fM1] * 0.2 + rawSpread[f] * 0.6 + rawSpread[fP1] * 0.2;
    const triRound = rawRound[fM1] * 0.2 + rawRound[f] * 0.6 + rawRound[fP1] * 0.2;
    const fastBlend = clamp((rate - 1.05) / 0.55, 0, 0.85);
    const spread = gSpread * (1 - fastBlend) + triSpread * fastBlend;
    const round = gRound * (1 - fastBlend) + triRound * fastBlend;

    const rawTongueG =
      rawTongue[fM2] * 0.1 + rawTongue[fM1] * 0.22 + rawTongue[f] * 0.36 + rawTongue[fP1] * 0.22 + rawTongue[fP2] * 0.1;
    const rawCurlG =
      rawCurl[fM2] * 0.1 + rawCurl[fM1] * 0.22 + rawCurl[f] * 0.36 + rawCurl[fP1] * 0.22 + rawCurl[fP2] * 0.1;
    const blade =
      rawBlade[fM2] * 0.1 + rawBlade[fM1] * 0.22 + rawBlade[f] * 0.36 + rawBlade[fP1] * 0.22 + rawBlade[fP2] * 0.1;
    // Expand dynamic reach: relax low vowel floor toward 0.0 and boost consonant peaks cleanly toward upper palate
    const tongue = clamp((rawTongueG - 0.12) / 0.62, 0, 1);
    const curl = clamp((rawCurlG - 0.10) / 0.64, 0, 1);

    // Acoustic stop-closure detection: sharp dip before/between voiced bursts snaps bilabial M/B/P seal
    const aheadOpen = rawOpen[f + lookWin <= lastIdx ? f + lookWin : lastIdx];
    const behindOpen = rawOpen[f >= lookWin ? f - lookWin : 0];
    const burstPeak = Math.max(aheadOpen, behindOpen);
    const isInterSyllableValley =
      open < 0.135 && behindOpen > open + 0.11 && aheadOpen > open + 0.11;
    const lipPress =
      (open < 0.105 && burstPeak > 0.16) || isInterSyllableValley
        ? clamp(0.88 - open * 3.8, 0.38, 0.9)
        : 0;

    // Crisp acoustic labiodental F/V cue when high-band fricative precedes vowel at low openness
    const labiodental =
      open >= 0.04 &&
      open <= 0.24 &&
      rawHighRatio[f] > 0.48 &&
      rawZcr[f] > 1650 &&
      aheadOpen > open + 0.08
        ? clamp((rawHighRatio[f] - 0.48) * 2.4, 0.25, 0.74)
        : 0;

    const soundSensitivity = computeAcousticSoundSensitivity({
      lowRatio: rawLowRatio[f],
      midRatio: rawMidRatio[f],
      highRatio: rawHighRatio[f],
      zcrHz: rawZcr[f],
      spread,
      round,
      stress: rawStress[f],
      lipPress,
      labiodental,
    });

    const db =
      rawRms[f] > 0.001
        ? Math.max(-60, Math.round(20 * Math.log10(rawRms[f])))
        : -60;

    frames[f] = {
      openness: open,
      spread,
      roundness: round,
      tongueLift: tongue,
      tongueCurl: curl,
      tongueBlade: blade,
      tongueProtrusion: 0, // Never protrude tongue unprompted from raw audio alone
      lipPress,
      labiodental,
      speechRate: rate,
      stress: rawStress[f],
      soundSensitivity,
      volumeDb: db,
      peakHz: Math.round(Math.min(5000, rawZcr[f] * 0.5)),
    };
  }

  return {
    fps,
    duration,
    frames,
  };
}

/**
 * Sample interpolated viseme state at exact playback timestamp into a reusable output object (zero GC).
 */
export function sampleTimelineAtInto(
  timeline: PrecomputedAudioTimeline,
  timeSec: number,
  sensitivity: number,
  out: VisemeState
): VisemeState {
  const safeSens = Math.max(0, sensitivity);
  if (
    safeSens <= 0.001 ||
    timeSec < 0 ||
    timeSec >= timeline.duration ||
    timeline.frames.length === 0
  ) {
    out.openness = 0;
    out.spread = 0;
    out.roundness = 0;
    out.tongueLift = 0.04;
    out.tongueCurl = 0;
    out.tongueBlade = 0;
    out.tongueProtrusion = 0;
    out.lipPress = 0;
    out.labiodental = 0;
    out.speechRate = 1.0;
    out.stress = 0;
    out.soundSensitivity = 1.0;
    out.volumeDb = -60;
    out.peakHz = 0;
    return out;
  }
  const exactIdx = timeSec * timeline.fps;
  const i0 = Math.min(timeline.frames.length - 1, Math.max(0, Math.floor(exactIdx)));
  const i1 = Math.min(timeline.frames.length - 1, i0 + 1);
  const t = exactIdx - i0;

  const a = timeline.frames[i0];
  const b = timeline.frames[i1];

  const rawOpen = a.openness + (b.openness - a.openness) * t;
  const stress = a.stress + (b.stress - a.stress) * t;
  const soundSensitivity = 1.0;
  const scaledOpen = applyDynamicSensitivityCurve(rawOpen, safeSens, 1.0);
  const shapeScale = safeSens < 1 ? Math.pow(safeSens, 0.7) : 1;

  const interpTongue = a.tongueLift + (b.tongueLift - a.tongueLift) * t;
  out.openness = scaledOpen;
  out.spread = (a.spread + (b.spread - a.spread) * t) * shapeScale;
  out.roundness = (a.roundness + (b.roundness - a.roundness) * t) * shapeScale;
  out.tongueLift = 0.04 + (interpTongue - 0.04) * shapeScale;
  out.tongueCurl = (a.tongueCurl + (b.tongueCurl - a.tongueCurl) * t) * shapeScale;
  out.tongueBlade = (a.tongueBlade + (b.tongueBlade - a.tongueBlade) * t) * shapeScale;
  out.tongueProtrusion =
    (a.tongueProtrusion + (b.tongueProtrusion - a.tongueProtrusion) * t) * shapeScale;
  out.lipPress = (a.lipPress + (b.lipPress - a.lipPress) * t) * shapeScale;
  out.labiodental = (a.labiodental + (b.labiodental - a.labiodental) * t) * shapeScale;
  out.speechRate = a.speechRate + (b.speechRate - a.speechRate) * t;
  out.stress = stress * shapeScale;
  out.soundSensitivity = soundSensitivity;
  out.volumeDb = Math.round(a.volumeDb + (b.volumeDb - a.volumeDb) * t);
  out.peakHz = Math.round(a.peakHz + (b.peakHz - a.peakHz) * t);
  return out;
}

/**
 * Sample interpolated viseme state at exact playback timestamp.
 */
export function sampleTimelineAt(
  timeline: PrecomputedAudioTimeline,
  timeSec: number,
  sensitivity: number
): VisemeState {
  return sampleTimelineAtInto(timeline, timeSec, sensitivity, createEmptyVisemeState());
}


