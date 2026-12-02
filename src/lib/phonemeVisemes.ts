import {
  applyDynamicSensitivityCurve,
  createEmptyVisemeState,
  VISUAL_AUDIO_LEAD_SEC,
  type PrecomputedAudioTimeline,
  type VisemeState,
} from './audioFeatures';

export interface PhonemeViseme {
  openness: number;          // 0..1
  spread: number;            // -0.25..0.4
  roundness: number;         // 0..1
  tongueLift: number;        // 0..1 (0 = flat on floor, 1 = tip touching alveolar ridge/upper teeth)
  tongueCurl?: number;       // 0..1 retroflex backward curl (zh/ch/sh/r/er)
  tongueBlade?: number;      // 0..1 palatal dorsal/blade arch (j/q/x/i/y)
  tongueProtrusion?: number; // 0..1 gentle interdental tip forward (th only; 0 otherwise)
  lipPress: number;          // 0..1 bilabial B/P/M complete seal compression
  labiodental?: number;      // 0..1 lower lip gently tucked against upper teeth (F/V/PH)
  soundSensitivity?: number; // ~0.12..1.45 dynamic per-sound sensitivity multiplier
  weight: number;            // relative duration weight inside a word
}

export interface WordVisemeEntry {
  charStart: number;
  charEnd: number;
  text: string;
  visemes: PhonemeViseme[];
  wordGain?: number;         // dynamic word/syllable prominence multiplier
  estDurationSec: number;
  pauseAfterSec: number;
  startSec: number; // cumulative fallback timestamp
}

export interface SpeechVisemeSchedule {
  words: WordVisemeEntry[];
  totalDurationSec: number;
}

export interface SpeechPlaybackTracker {
  active: boolean;
  startMs: number;
  lastBoundaryMs: number;
  hasReceivedBoundary: boolean;
  currentWordIdx: number;
  wordStartMs: number;
  observedSpeedScale: number; // >1 = faster than baseline
  schedule: SpeechVisemeSchedule | null;
}

type Burst = { start: number; end: number };
type ClauseGroup = { visemes: PhonemeViseme[]; pauseAfter: number };

// ============================================================================
// 1. MANDARIN PINYIN INITIAL + FINAL PHONEME ENGINE
// ============================================================================

const MANDARIN_INITIAL_RULES: Record<string, PhonemeViseme> = {
  b: { openness: 0.0, spread: -0.05, roundness: 0.0, tongueLift: 0.03, tongueCurl: 0, tongueBlade: 0, tongueProtrusion: 0, lipPress: 0.94, labiodental: 0, weight: 0.34 },
  p: { openness: 0.0, spread: -0.05, roundness: 0.0, tongueLift: 0.03, tongueCurl: 0, tongueBlade: 0, tongueProtrusion: 0, lipPress: 0.96, labiodental: 0, weight: 0.36 },
  m: { openness: 0.0, spread: -0.05, roundness: 0.0, tongueLift: 0.03, tongueCurl: 0, tongueBlade: 0, tongueProtrusion: 0, lipPress: 0.94, labiodental: 0, weight: 0.38 },
  f: { openness: 0.12, spread: 0.14, roundness: 0.0, tongueLift: 0.04, tongueCurl: 0, tongueBlade: 0.05, tongueProtrusion: 0, lipPress: 0.16, labiodental: 0.92, weight: 0.38 },
  // Alveolar d/t/n/l: anterior tongue tip lifts crisply to upper alveolar ridge
  d: { openness: 0.24, spread: 0.1, roundness: 0.0, tongueLift: 0.96, tongueCurl: 0.04, tongueBlade: 0.14, tongueProtrusion: 0, lipPress: 0.0, weight: 0.34 },
  t: { openness: 0.24, spread: 0.1, roundness: 0.0, tongueLift: 0.98, tongueCurl: 0.04, tongueBlade: 0.14, tongueProtrusion: 0, lipPress: 0.0, weight: 0.36 },
  n: { openness: 0.26, spread: 0.08, roundness: 0.0, tongueLift: 0.94, tongueCurl: 0.04, tongueBlade: 0.18, tongueProtrusion: 0, lipPress: 0.0, weight: 0.38 },
  l: { openness: 0.34, spread: 0.08, roundness: 0.0, tongueLift: 1.0, tongueCurl: 0.06, tongueBlade: 0.14, tongueProtrusion: 0, lipPress: 0.0, weight: 0.42 },
  // Velars g/k/h: tip rests low against lower jaw, slight posterior dorsum elevation
  g: { openness: 0.34, spread: 0.04, roundness: 0.05, tongueLift: 0.0, tongueCurl: 0, tongueBlade: 0.32, tongueProtrusion: 0, lipPress: 0.0, weight: 0.34 },
  k: { openness: 0.34, spread: 0.04, roundness: 0.05, tongueLift: 0.0, tongueCurl: 0, tongueBlade: 0.32, tongueProtrusion: 0, lipPress: 0.0, weight: 0.36 },
  h: { openness: 0.36, spread: 0.04, roundness: 0.05, tongueLift: 0.0, tongueCurl: 0, tongueBlade: 0.18, tongueProtrusion: 0, lipPress: 0.0, weight: 0.34 },
  // Palatals j/q/x: tongue blade arches toward hard palate while tip stays tucked behind lower teeth
  j: { openness: 0.24, spread: 0.16, roundness: 0.0, tongueLift: 0.10, tongueCurl: 0, tongueBlade: 0.90, tongueProtrusion: 0, lipPress: 0.0, weight: 0.34 },
  q: { openness: 0.24, spread: 0.16, roundness: 0.0, tongueLift: 0.10, tongueCurl: 0, tongueBlade: 0.92, tongueProtrusion: 0, lipPress: 0.0, weight: 0.34 },
  x: { openness: 0.24, spread: 0.18, roundness: 0.0, tongueLift: 0.08, tongueCurl: 0, tongueBlade: 0.88, tongueProtrusion: 0, lipPress: 0.0, weight: 0.36 },
  // Retroflexes zh/ch/sh/r: tip curls up/back without pre-puckering lips before rounded finals
  zh: { openness: 0.27, spread: 0.0, roundness: 0.0, tongueLift: 0.90, tongueCurl: 0.96, tongueBlade: 0.18, tongueProtrusion: 0, lipPress: 0.0, weight: 0.38 },
  ch: { openness: 0.28, spread: 0.0, roundness: 0.0, tongueLift: 0.92, tongueCurl: 0.98, tongueBlade: 0.18, tongueProtrusion: 0, lipPress: 0.0, weight: 0.38 },
  sh: { openness: 0.27, spread: 0.0, roundness: 0.0, tongueLift: 0.88, tongueCurl: 0.96, tongueBlade: 0.2, tongueProtrusion: 0, lipPress: 0.0, weight: 0.40 },
  r: { openness: 0.28, spread: 0.0, roundness: 0.0, tongueLift: 0.88, tongueCurl: 0.98, tongueBlade: 0.18, tongueProtrusion: 0, lipPress: 0.0, weight: 0.38 },
  // Dental sibilants z/c/s: tip rests against inner lower incisors with ~1-2mm speaking gap (no protrusion)
  z: { openness: 0.23, spread: 0.2, roundness: 0.0, tongueLift: 0.16, tongueCurl: 0, tongueBlade: 0.46, tongueProtrusion: 0, lipPress: 0.0, weight: 0.34 },
  c: { openness: 0.23, spread: 0.2, roundness: 0.0, tongueLift: 0.18, tongueCurl: 0, tongueBlade: 0.46, tongueProtrusion: 0, lipPress: 0.0, weight: 0.34 },
  s: { openness: 0.23, spread: 0.22, roundness: 0.0, tongueLift: 0.15, tongueCurl: 0, tongueBlade: 0.48, tongueProtrusion: 0, lipPress: 0.0, weight: 0.36 },
  w: { openness: 0.34, spread: -0.14, roundness: 0.64, tongueLift: 0.0, tongueCurl: 0, tongueBlade: 0.06, tongueProtrusion: 0, lipPress: 0.0, weight: 0.32 },
  y: { openness: 0.28, spread: 0.22, roundness: 0.0, tongueLift: 0.10, tongueCurl: 0, tongueBlade: 0.78, tongueProtrusion: 0, lipPress: 0.0, weight: 0.28 },
};

const ALVEOLAR_TAIL_N: PhonemeViseme = {
  openness: 0.26,
  spread: 0.1,
  roundness: 0.0,
  tongueLift: 0.92,
  tongueCurl: 0.05,
  tongueBlade: 0.2,
  tongueProtrusion: 0,
  lipPress: 0.0,
  weight: 0.34,
};

const VELAR_TAIL_NG: PhonemeViseme = {
  openness: 0.32,
  spread: 0.04,
  roundness: 0.04,
  tongueLift: 0.12,
  tongueCurl: 0,
  tongueBlade: 0.4,
  tongueProtrusion: 0,
  lipPress: 0.0,
  weight: 0.36,
};

const MEDIAL_I: PhonemeViseme = {
  openness: 0.32,
  spread: 0.26,
  roundness: 0.0,
  tongueLift: 0.14,
  tongueCurl: 0,
  tongueBlade: 0.72,
  tongueProtrusion: 0,
  lipPress: 0.0,
  weight: 0.28,
};

const MEDIAL_U: PhonemeViseme = {
  openness: 0.36,
  spread: -0.14,
  roundness: 0.64,
  tongueLift: 0.04,
  tongueCurl: 0,
  tongueBlade: 0.08,
  tongueProtrusion: 0,
  lipPress: 0.0,
  weight: 0.32,
};

const MEDIAL_V: PhonemeViseme = {
  openness: 0.3,
  spread: -0.25,
  roundness: 0.95,
  tongueLift: 0.12,
  tongueCurl: 0,
  tongueBlade: 0.62,
  tongueProtrusion: 0,
  lipPress: 0.0,
  weight: 0.42,
};

function pinyinToVisemes(pinyin: string): PhonemeViseme[] {
  let initial = '';
  let final = pinyin;

  for (const cand of ['zh', 'ch', 'sh']) {
    if (pinyin.startsWith(cand)) {
      initial = cand;
      final = pinyin.slice(2);
      break;
    }
  }
  if (!initial && pinyin.length > 1) {
    const first = pinyin[0];
    if (MANDARIN_INITIAL_RULES[first]) {
      initial = first;
      final = pinyin.slice(1);
    }
  }

  // Handle j/q/x/y + u* -> ü (v), and l/n + ue/ve -> üe (ve)
  const isPalatalRounded =
    (initial === 'j' || initial === 'q' || initial === 'x' || initial === 'y') &&
    final.startsWith('u');
  if (isPalatalRounded) {
    final = 'v' + final.slice(1);
  } else if ((initial === 'l' || initial === 'n') && final === 'ue') {
    final = 've';
  }

  const seq: PhonemeViseme[] = [];
  // Zero-initial orthographic 'w' and 'y+u' represent rounded medials/vowels directly rather than separate unrounded consonants;
  // true consonants (b/p/m/f/d/t/n/l/g/k/h/j/q/x/zh/ch/sh/r/z/c/s) stay unrounded during the initial phase ("声母阶段不要先嘟").
  if (initial && MANDARIN_INITIAL_RULES[initial]) {
    if (initial === 'w') {
      if (final === 'o') {
        seq.push({ ...MEDIAL_U, openness: 0.4, roundness: 0.64, weight: 0.32 });
      } else if (final !== 'u') {
        seq.push({ ...MEDIAL_U });
      }
    } else if (initial === 'y' && final.startsWith('v')) {
      // y + u* spells zero-initial ü directly; avoid flashing a wide 'y' smile before ü
    } else {
      seq.push({ ...MANDARIN_INITIAL_RULES[initial], roundness: 0.0 });
    }
  }

  // Extract coda (-ng or -n)
  let coda: 'ng' | 'n' | null = null;
  let core = final;
  if (core.endsWith('ng') && core.length > 2) {
    coda = 'ng';
    core = core.slice(0, -2);
  } else if (core.endsWith('n') && core.length > 1) {
    coda = 'n';
    core = core.slice(0, -1);
  }

  const isRetroflexCarrier = ['zh', 'ch', 'sh', 'r'].includes(initial);
  const isDentalCarrier = ['z', 'c', 's'].includes(initial);

  // Handle medials (i-, u-, v-/ü-) before another vowel
  let hasMedialIorV = false;
  let hasMedialU = initial === 'w' && final !== 'u' && final !== 'o';
  if (core.length >= 2) {
    if (core[0] === 'i' && core !== 'iu') {
      seq.push({ ...MEDIAL_I });
      core = core.slice(1);
      hasMedialIorV = true;
    } else if (core[0] === 'u' && core !== 'ui') {
      const uMedialRound = core === 'uo' ? 0.66 : 0.64;
      seq.push(
        isRetroflexCarrier
          ? { ...MEDIAL_U, roundness: uMedialRound, tongueLift: 0.62, tongueCurl: 0.72, tongueBlade: 0.16 }
          : { ...MEDIAL_U, roundness: uMedialRound }
      );
      core = core.slice(1);
      hasMedialU = true;
    } else if (core[0] === 'v' && core.length > 1) {
      seq.push({ ...MEDIAL_V });
      core = core.slice(1);
      hasMedialIorV = true;
    }
  }

  const wScale = coda ? 0.76 : 1.0;

  switch (core) {
    case 'a':
      if (coda === 'n' && hasMedialIorV) {
        // -ian (天/见/眼) and palatal -üan (圆/全/选): fronted mid [ɛ] unrounds cleanly after ü/i onset
        seq.push({ openness: 0.56, spread: 0.2, roundness: 0.08, tongueLift: 0.08, tongueCurl: 0, tongueBlade: 0.36, tongueProtrusion: 0, lipPress: 0.0, labiodental: 0, weight: 0.96 * wScale });
      } else {
        seq.push({ openness: 0.84, spread: 0.08, roundness: hasMedialU ? 0.05 : 0.0, tongueLift: 0.0, tongueCurl: 0, tongueBlade: 0.04, tongueProtrusion: 0, lipPress: 0.0, labiodental: 0, weight: 1.1 * wScale });
      }
      break;
    case 'o':
      if (coda === 'ng') {
        // -ong (中/红/东/通/龙/工/空/送) & -iong/yong (用/穷/兄): rounded (~0.52..0.55) WITH larger openness, not tight kiss pucker
        const isIong = initial === 'y' || hasMedialIorV;
        seq.push({ openness: isIong ? 0.62 : 0.64, spread: -0.05, roundness: isIong ? 0.54 : 0.52, tongueLift: 0.02, tongueCurl: 0, tongueBlade: isIong ? 0.18 : 0.08, tongueProtrusion: 0, lipPress: 0.0, labiodental: 0, weight: 0.98 * wScale });
      } else {
        // o / uo (波/坡/摸/佛/说/国/火/多/错/做/若): medium lip rounding (~0.60), looser & wider open than u
        seq.push({ openness: 0.58, spread: -0.1, roundness: hasMedialU ? 0.58 : 0.62, tongueLift: 0.0, tongueCurl: 0, tongueBlade: 0.06, tongueProtrusion: 0, lipPress: 0.0, labiodental: 0, weight: 1.05 * wScale });
      }
      break;
    case 'e':
      if (hasMedialIorV) {
        // ie / üe (月/学/觉/缺/略): unrounds/opens smoothly into fronted [ɛ] after ü/i medial
        seq.push({ openness: 0.54, spread: 0.22, roundness: 0.14, tongueLift: 0.1, tongueCurl: 0, tongueBlade: 0.36, tongueProtrusion: 0, lipPress: 0.0, labiodental: 0, weight: 0.96 * wScale });
      } else if (hasMedialU) {
        // weng (翁) / uen: moderate transitional mid vowel relaxing out of u onset
        seq.push({ openness: 0.48, spread: 0.05, roundness: 0.24, tongueLift: 0.06, tongueCurl: 0, tongueBlade: 0.2, tongueProtrusion: 0, lipPress: 0.0, labiodental: 0, weight: 0.92 * wScale });
      } else {
        seq.push({ openness: 0.5, spread: 0.14, roundness: 0.02, tongueLift: 0.06, tongueCurl: 0, tongueBlade: 0.22, tongueProtrusion: 0, lipPress: 0.0, labiodental: 0, weight: 1.0 * wScale });
      }
      break;
    case 'i':
      if (isRetroflexCarrier && !coda) {
        // Apical retroflex -i (知/吃/诗/日): curled tip, neutral/unpuckered lips
        seq.push({ openness: 0.25, spread: 0.04, roundness: 0.0, tongueLift: 0.78, tongueCurl: 0.9, tongueBlade: 0.18, tongueProtrusion: 0, lipPress: 0.0, labiodental: 0, weight: 0.95 });
      } else if (isDentalCarrier && !coda) {
        seq.push({ openness: 0.23, spread: 0.22, roundness: 0.0, tongueLift: 0.16, tongueCurl: 0, tongueBlade: 0.46, tongueProtrusion: 0, lipPress: 0.0, labiodental: 0, weight: 0.95 });
      } else {
        seq.push({ openness: 0.34, spread: 0.36, roundness: 0.0, tongueLift: 0.12, tongueCurl: 0, tongueBlade: 0.78, tongueProtrusion: 0, lipPress: 0.0, labiodental: 0, weight: 0.98 * wScale });
      }
      break;
    case 'u':
      if (coda === 'n') {
        // -un / -uen (春/顺/滚/论/问): dynamic u-medial (~0.66) transitioning into schwa before alveolar -n
        seq.push({ openness: 0.34, spread: -0.15, roundness: 0.66, tongueLift: 0.04, tongueCurl: isRetroflexCarrier ? 0.45 : 0, tongueBlade: 0.08, tongueProtrusion: 0, lipPress: 0.0, labiodental: 0, weight: 0.52 });
        seq.push({ openness: 0.32, spread: 0.04, roundness: 0.22, tongueLift: 0.32, tongueCurl: isRetroflexCarrier ? 0.2 : 0, tongueBlade: 0.12, tongueProtrusion: 0, lipPress: 0.0, labiodental: 0, weight: 0.38 });
      } else {
        // Pure u (不/书/猪/出/路/组/母/福/古/湖): strong rounded lip (~0.90), clearly rounder than o/uo yet looser than ü
        seq.push({ openness: 0.34, spread: -0.2, roundness: 0.9, tongueLift: 0.02, tongueCurl: isRetroflexCarrier ? 0.35 : 0, tongueBlade: 0.08, tongueProtrusion: 0, lipPress: 0.0, labiodental: 0, weight: 1.0 * wScale });
      }
      break;
    case 'v':
      // ü / j,q,x,y+u (鱼/雨/女/绿/去/句/需 & 云/军/群): strongest lip rounding & tighter pucker (~1.0 / ~0.96)
      seq.push({ openness: 0.28, spread: -0.28, roundness: coda ? 0.96 : 1.0, tongueLift: 0.1, tongueCurl: 0, tongueBlade: 0.64, tongueProtrusion: 0, lipPress: 0.0, labiodental: 0, weight: 1.0 * wScale });
      break;
    case 'ai':
      seq.push({ openness: 0.8, spread: 0.08, roundness: hasMedialU ? 0.04 : 0.0, tongueLift: 0.02, tongueCurl: 0, tongueBlade: 0.06, tongueProtrusion: 0, lipPress: 0.0, weight: 0.64 });
      seq.push({ openness: 0.38, spread: 0.3, roundness: 0.0, tongueLift: 0.12, tongueCurl: 0, tongueBlade: 0.68, tongueProtrusion: 0, lipPress: 0.0, weight: 0.44 });
      break;
    case 'ei':
      if (hasMedialU) {
        // wei (为/位/未): dynamic rounded onset before spreading to -i
        seq.push({ openness: 0.42, spread: -0.06, roundness: 0.44, tongueLift: 0.08, tongueCurl: 0, tongueBlade: 0.36, tongueProtrusion: 0, lipPress: 0.0, weight: 0.52 });
      } else {
        seq.push({ openness: 0.52, spread: 0.2, roundness: 0.0, tongueLift: 0.1, tongueCurl: 0, tongueBlade: 0.44, tongueProtrusion: 0, lipPress: 0.0, weight: 0.64 });
      }
      seq.push({ openness: 0.34, spread: 0.34, roundness: 0.0, tongueLift: 0.12, tongueCurl: 0, tongueBlade: 0.74, tongueProtrusion: 0, lipPress: 0.0, weight: 0.45 });
      break;
    case 'ao':
      seq.push({ openness: 0.8, spread: 0.04, roundness: 0.04, tongueLift: 0.02, tongueCurl: 0, tongueBlade: 0.06, tongueProtrusion: 0, lipPress: 0.0, weight: 0.66 });
      seq.push({ openness: 0.48, spread: -0.1, roundness: 0.52, tongueLift: 0.02, tongueCurl: 0, tongueBlade: 0.08, tongueProtrusion: 0, lipPress: 0.0, weight: 0.46 });
      break;
    case 'ou':
      // ou (有/手/口/走/头/楼/肉/后): rounded onset (~0.58) relaxing/unrounding cleanly at end (~0.18)
      seq.push({ openness: 0.56, spread: -0.1, roundness: 0.58, tongueLift: 0.02, tongueCurl: 0, tongueBlade: 0.08, tongueProtrusion: 0, lipPress: 0.0, weight: 0.58 });
      seq.push({ openness: 0.4, spread: 0.06, roundness: 0.18, tongueLift: 0.04, tongueCurl: 0, tongueBlade: 0.12, tongueProtrusion: 0, lipPress: 0.0, weight: 0.5 });
      break;
    case 'iu':
      // iu / iou (六/九/酒/留/秋): unrounded i onset -> rounded mid-to-end (~0.62)
      seq.push({ openness: 0.34, spread: 0.26, roundness: 0.0, tongueLift: 0.12, tongueCurl: 0, tongueBlade: 0.7, tongueProtrusion: 0, lipPress: 0.0, weight: 0.4 });
      seq.push({ openness: 0.44, spread: -0.12, roundness: 0.62, tongueLift: 0.02, tongueCurl: 0, tongueBlade: 0.08, tongueProtrusion: 0, lipPress: 0.0, weight: 0.68 });
      break;
    case 'ui':
      // ui / uei (对/水/回/贵/追): rounded initial/mid (~0.62) -> spread unrounded -i tail (~0.06)
      seq.push({ openness: 0.38, spread: -0.12, roundness: 0.62, tongueLift: 0.02, tongueCurl: isRetroflexCarrier ? 0.45 : 0, tongueBlade: 0.08, tongueProtrusion: 0, lipPress: 0.0, weight: 0.44 });
      seq.push({ openness: 0.36, spread: 0.28, roundness: 0.06, tongueLift: 0.12, tongueCurl: 0, tongueBlade: 0.74, tongueProtrusion: 0, lipPress: 0.0, weight: 0.64 });
      break;
    case 'er':
      seq.push({ openness: 0.42, spread: 0.02, roundness: 0.12, tongueLift: 0.78, tongueCurl: 0.94, tongueBlade: 0.18, tongueProtrusion: 0, lipPress: 0.0, weight: 1.0 });
      break;
    default:
      seq.push({ openness: 0.52, spread: 0.06, roundness: 0.08, tongueLift: 0.06, tongueCurl: 0, tongueBlade: 0.18, tongueProtrusion: 0, lipPress: 0.0, weight: 0.9 });
      break;
  }

  if (coda === 'n') {
    seq.push(
      core === 'v'
        ? { ...ALVEOLAR_TAIL_N, spread: 0.02, roundness: 0.34 }
        : core === 'u'
          ? { ...ALVEOLAR_TAIL_N, spread: 0.06, roundness: 0.06 }
          : { ...ALVEOLAR_TAIL_N }
    );
  } else if (coda === 'ng') {
    seq.push(
      core === 'o'
        ? { ...VELAR_TAIL_NG, openness: 0.38, spread: 0.0, roundness: 0.2 }
        : { ...VELAR_TAIL_NG }
    );
  }

  return seq;
}

// High-frequency Mandarin character-to-Pinyin lookup grouped by syllable
const PINYIN_SYLLABLE_GROUPS: Array<[string, string]> = [
  ['a', '啊阿呵'],
  ['ai', '爱哀挨矮艾癌'],
  ['an', '安按暗案岸俺'],
  ['ang', '昂'],
  ['ao', '奥傲澳熬袄'],
  ['ba', '吧八把爸罢拔巴霸坝'],
  ['bai', '白百拜摆败柏'],
  ['ban', '班半办般搬板版伴扮'],
  ['bang', '帮棒旁绑磅傍'],
  ['bao', '包保抱报宝暴爆薄饱剥'],
  ['bei', '杯北被备背倍悲辈贝'],
  ['ben', '本奔笨'],
  ['beng', '崩蹦泵'],
  ['bi', '逼鼻比笔必闭壁避币毕碧彼'],
  ['bian', '边变便编遍辨辩扁'],
  ['biao', '表标飙'],
  ['bie', '别憋'],
  ['bin', '宾滨濒'],
  ['bing', '冰并病兵饼丙'],
  ['bo', '波伯播博拨泊玻脖勃薄'],
  ['bu', '不布步部补捕卜'],
  ['ca', '擦'],
  ['cai', '才菜彩采猜财裁'],
  ['can', '参残餐灿惨'],
  ['cang', '藏苍仓'],
  ['cao', '草操曹槽'],
  ['ce', '测策册侧厕'],
  ['ceng', '曾层'],
  ['cha', '茶查差插察叉'],
  ['chai', '拆柴'],
  ['chan', '产缠禅颤'],
  ['chang', '长常场唱厂肠尝畅'],
  ['chao', '超朝潮吵炒抄'],
  ['che', '车彻撤扯'],
  ['chen', '陈沉晨尘趁称'],
  ['cheng', '成城程乘承诚称橙撑'],
  ['chi', '吃持迟池尺齿赤翅'],
  ['chong', '充重虫冲崇'],
  ['chou', '抽愁丑臭筹'],
  ['chu', '出初处除楚储触础厨'],
  ['chuai', '揣'],
  ['chuan', '穿传船串川喘'],
  ['chuang', '窗创床闯'],
  ['chui', '吹垂锤'],
  ['chun', '春纯唇蠢'],
  ['chuo', '戳'],
  ['ci', '次此词辞刺磁瓷慈'],
  ['cong', '从聪匆葱丛'],
  ['cou', '凑'],
  ['cu', '粗促醋簇'],
  ['cuan', '窜蹿'],
  ['cui', '催脆翠衰'],
  ['cun', '村存寸'],
  ['cuo', '错措搓挫'],
  ['da', '大打达答搭'],
  ['dai', '带代待袋戴呆贷'],
  ['dan', '但单担弹蛋淡诞旦胆'],
  ['dang', '当党档挡荡'],
  ['dao', '到道倒导刀岛盗稻悼'],
  ['de', '的得德'],
  ['dei', '得'],
  ['deng', '等灯登邓瞪'],
  ['di', '地第低底弟敌帝递抵滴迪'],
  ['dian', '点电店典垫颠殿'],
  ['diao', '掉调吊雕钓'],
  ['die', '爹跌叠蝶碟'],
  ['ding', '定顶订丁盯鼎'],
  ['diu', '丢'],
  ['dong', '东动懂冬洞董冻'],
  ['dou', '都斗豆抖逗兜'],
  ['du', '读度独都毒堵肚杜渡督'],
  ['duan', '短段断端锻'],
  ['dui', '对队堆兑'],
  ['dun', '顿盾蹲吨敦'],
  ['duo', '多朵躲夺度舵'],
  ['e', '额恶饿鹅俄阿'],
  ['en', '嗯恩'],
  ['er', '而二耳儿尔饵'],
  ['fa', '发法罚乏伐阀'],
  ['fan', '反饭翻凡烦泛范犯繁返番'],
  ['fang', '方放房防访仿芳纺'],
  ['fei', '飞非费肥废肺沸'],
  ['fen', '分粉份奋愤纷芬氛'],
  ['feng', '风封丰峰疯蜂缝凤奉'],
  ['fo', '佛'],
  ['fou', '否'],
  ['fu', '服福付父富夫妇负附府副复扶符浮幅'],
  ['ga', '嘎尬'],
  ['gai', '该改盖概钙'],
  ['gan', '干感敢赶甘肝杆'],
  ['gang', '刚钢港岗纲缸'],
  ['gao', '高告搞稿膏糕'],
  ['ge', '个各哥歌格割隔革葛'],
  ['gei', '给'],
  ['gen', '跟根'],
  ['geng', '更耕颈'],
  ['gong', '工公功共供攻宫恭弓'],
  ['gou', '够狗购构沟勾'],
  ['gu', '古故顾姑骨鼓谷股固估孤'],
  ['gua', '瓜挂刮寡'],
  ['guai', '怪乖拐'],
  ['guan', '关管观官馆惯冠灌'],
  ['guang', '光广逛'],
  ['gui', '贵规鬼归柜桂轨'],
  ['gun', '滚棍'],
  ['guo', '国过果锅郭'],
  ['ha', '哈'],
  ['hai', '还海害孩嗨'],
  ['han', '汉寒喊含汗韩旱'],
  ['hang', '行航杭'],
  ['hao', '好号毫豪耗浩'],
  ['he', '和喝河合何核盒贺荷'],
  ['hei', '黑嘿'],
  ['hen', '很恨狠痕'],
  ['heng', '横恒衡哼'],
  ['hong', '红宏洪轰虹鸿'],
  ['hou', '后候厚猴喉'],
  ['hu', '呼胡湖户护虎乎互糊壶'],
  ['hua', '话花画化划滑华'],
  ['huai', '坏怀淮'],
  ['huan', '欢换还环缓患幻'],
  ['huang', '黄慌皇荒晃'],
  ['hui', '会回灰汇挥辉毁悔惠绘'],
  ['hun', '婚混魂昏'],
  ['huo', '或活火货获伙'],
  ['ji', '几机鸡记计及极级即积基集激挤寄既际济季技'],
  ['jia', '家加假价架甲佳驾嫁'],
  ['jian', '见间件建简坚检减尖肩兼监健渐剑'],
  ['jiang', '将讲江奖降疆酱'],
  ['jiao', '叫教交较角脚觉校焦骄胶'],
  ['jie', '接节姐解界借结介街洁杰截'],
  ['jin', '进今金近仅紧尽斤禁锦津'],
  ['jing', '经京精静惊境景镜竟敬净竞警'],
  ['jiong', '窘'],
  ['jiu', '就九久酒旧救究纠'],
  ['ju', '句居举局具巨聚拒距俱剧'],
  ['juan', '卷捐圈倦'],
  ['jue', '觉绝决掘'],
  ['jun', '军均君俊菌'],
  ['ka', '卡咖喀'],
  ['kai', '开凯慨'],
  ['kan', '看砍刊堪勘'],
  ['kang', '康抗扛'],
  ['kao', '考靠烤'],
  ['ke', '可科客课刻克颗壳渴'],
  ['ken', '肯恳'],
  ['keng', '坑'],
  ['kong', '空控恐孔'],
  ['kou', '口扣寇'],
  ['ku', '哭苦库酷裤枯'],
  ['kua', '夸跨垮'],
  ['kuai', '快块筷会'],
  ['kuan', '宽款'],
  ['kuang', '况狂框矿'],
  ['kui', '亏愧溃'],
  ['kun', '困昆坤'],
  ['kuo', '扩阔括'],
  ['la', '拉啦辣蜡蓝'],
  ['lai', '来赖莱'],
  ['lan', '蓝兰懒烂拦篮览'],
  ['lang', '浪狼朗廊'],
  ['lao', '老劳牢捞'],
  ['le', '了乐勒'],
  ['lei', '累类泪雷'],
  ['leng', '冷愣'],
  ['li', '里李理力立丽利离礼历例粒励璃黎'],
  ['lia', '俩'],
  ['lian', '连联脸练恋炼莲怜链'],
  ['liang', '两亮良凉量梁粮辆'],
  ['liao', '了聊料疗辽'],
  ['lie', '列烈裂猎'],
  ['lin', '林临邻淋'],
  ['ling', '零灵领令另铃龄凌'],
  ['liu', '六流留刘柳溜'],
  ['long', '龙隆笼'],
  ['lou', '楼漏露'],
  ['lu', '路录陆露卢炉鹿鲁'],
  ['lv', '绿旅律率虑驴'],
  ['luan', '乱卵'],
  ['lue', '略掠'],
  ['lun', '论轮伦'],
  ['luo', '落罗络洛骆'],
  ['ma', '吗妈马麻骂码嘛'],
  ['mai', '买卖麦迈埋脉'],
  ['man', '满慢漫曼蛮'],
  ['mang', '忙盲茫芒'],
  ['mao', '猫毛冒帽貌矛茅'],
  ['me', '么'],
  ['mei', '没每美妹眉梅莓煤媒魅'],
  ['men', '们门闷'],
  ['meng', '梦猛蒙盟萌'],
  ['mi', '米迷密秘蜜觅'],
  ['mian', '面免棉眠勉'],
  ['miao', '秒妙苗描庙'],
  ['mie', '灭'],
  ['min', '民敏悯'],
  ['ming', '明名命鸣铭'],
  ['mo', '摸模末魔磨莫墨膜默'],
  ['mou', '某谋'],
  ['mu', '木母目幕牧慕墓'],
  ['na', '那拿哪纳呐'],
  ['nai', '奶耐奈'],
  ['nan', '难男南'],
  ['nang', '囊'],
  ['nao', '脑闹恼'],
  ['ne', '呢'],
  ['nei', '内那'],
  ['nen', '嫩'],
  ['neng', '能'],
  ['ni', '你泥尼拟逆'],
  ['nian', '年念粘'],
  ['niang', '娘酿'],
  ['niao', '鸟尿'],
  ['nie', '捏'],
  ['nin', '您'],
  ['ning', '宁凝'],
  ['niu', '牛扭纽'],
  ['nong', '农浓弄'],
  ['nu', '努怒奴'],
  ['nv', '女'],
  ['nve', '虐'],
  ['nuan', '暖'],
  ['nuo', '诺挪'],
  ['o', '哦噢'],
  ['ou', '欧偶呕'],
  ['pa', '怕爬趴帕'],
  ['pai', '拍排牌派'],
  ['pan', '盘判盼攀叛'],
  ['pang', '旁胖庞'],
  ['pao', '跑泡抛炮袍'],
  ['pei', '陪配佩培赔'],
  ['pen', '喷盆'],
  ['peng', '朋碰棚膨捧'],
  ['pi', '皮批疲匹脾屁劈'],
  ['pian', '片偏篇骗'],
  ['piao', '票飘漂'],
  ['pie', '撇'],
  ['pin', '品拼贫频'],
  ['ping', '平评瓶凭屏苹'],
  ['po', '破迫坡泼颇婆'],
  ['pou', '剖'],
  ['pu', '普扑铺葡谱朴'],
  ['qi', '起七期气其奇器齐企启弃妻骑棋旗欺'],
  ['qia', '恰卡'],
  ['qian', '前千钱浅签欠牵铅迁谦'],
  ['qiang', '强墙抢枪腔'],
  ['qiao', '桥巧敲悄瞧乔翘'],
  ['qie', '切且窃'],
  ['qin', '亲勤琴侵秦'],
  ['qing', '请清情轻青晴庆倾'],
  ['qiong', '穷'],
  ['qiu', '求球秋丘'],
  ['qu', '去区取趣曲趋驱'],
  ['quan', '全权圈泉劝拳券'],
  ['que', '却缺确雀'],
  ['qun', '群裙'],
  ['ran', '然燃染'],
  ['rang', '让嚷'],
  ['rao', '绕扰'],
  ['re', '热惹'],
  ['ren', '人认任忍仁刃'],
  ['reng', '仍扔'],
  ['ri', '日'],
  ['rong', '容荣融绒溶'],
  ['rou', '肉柔揉'],
  ['ru', '如入乳辱儒'],
  ['ruan', '软'],
  ['rui', '瑞锐'],
  ['run', '润'],
  ['ruo', '若弱'],
  ['sa', '撒洒'],
  ['sai', '赛塞'],
  ['san', '三散伞'],
  ['sang', '桑丧'],
  ['sao', '扫骚嫂'],
  ['se', '色涩瑟'],
  ['sen', '森'],
  ['seng', '僧'],
  ['sha', '沙杀傻纱'],
  ['shai', '晒筛'],
  ['shan', '山闪善扇衫删'],
  ['shang', '上商伤尚赏'],
  ['shao', '少烧稍梢'],
  ['she', '社设射涉蛇舍舌'],
  ['shen', '什神深身伸审慎甚'],
  ['sheng', '生声省胜升盛圣剩绳'],
  ['shi', '是时事十使实市室师世式视识试示势石史食始士诗'],
  ['shou', '手收受首守售瘦兽寿'],
  ['shu', '书数树属术熟输舒叔鼠暑疏蔬'],
  ['shua', '刷耍'],
  ['shuai', '帅衰摔甩'],
  ['shuan', '拴'],
  ['shuang', '双爽霜'],
  ['shui', '水谁睡税'],
  ['shun', '顺瞬'],
  ['shuo', '说硕'],
  ['si', '四思死丝司私似斯撕'],
  ['song', '送松宋颂耸'],
  ['sou', '搜'],
  ['su', '诉速素苏俗宿塑'],
  ['suan', '算酸蒜'],
  ['sui', '岁随碎虽'],
  ['sun', '孙损'],
  ['suo', '所缩锁索'],
  ['ta', '他她它踏塔塌'],
  ['tai', '太台态抬泰'],
  ['tan', '谈弹探叹炭滩贪坛'],
  ['tang', '堂汤糖躺烫唐'],
  ['tao', '套逃桃讨淘涛陶'],
  ['te', '特'],
  ['teng', '疼腾'],
  ['ti', '提题体替踢梯'],
  ['tian', '天田甜添填'],
  ['tiao', '条跳挑调'],
  ['tie', '铁贴'],
  ['ting', '听停庭挺厅'],
  ['tong', '同通统痛童铜筒'],
  ['tou', '头投偷透'],
  ['tu', '图土突途涂兔吐'],
  ['tuan', '团'],
  ['tui', '推退腿'],
  ['tun', '吞'],
  ['tuo', '脱托拖妥'],
  ['wa', '哇娃挖瓦袜'],
  ['wai', '外歪'],
  ['wan', '万完晚玩碗弯湾丸'],
  ['wang', '望王忘往网亡旺'],
  ['wei', '为位未微维围威伟味喂违尾胃卫唯'],
  ['wen', '问文闻稳温吻蚊'],
  ['weng', '翁'],
  ['wo', '我握窝卧'],
  ['wu', '无五物务武午舞误屋乌吴雾'],
  ['xi', '西喜洗息系习细戏吸希惜席锡稀溪'],
  ['xia', '下夏吓瞎狭霞峡'],
  ['xian', '先现线显限鲜险闲仙县献贤咸'],
  ['xiang', '想向象相香响像项乡箱详享'],
  ['xiao', '小笑消效校晓销肖削'],
  ['xie', '写些谢鞋协斜血泄'],
  ['xin', '心新信辛欣薪'],
  ['xing', '行性星兴形型醒幸姓刑'],
  ['xiong', '兄胸雄熊'],
  ['xiu', '修休秀袖羞'],
  ['xu', '需许续须序虚徐蓄'],
  ['xuan', '选宣旋悬'],
  ['xue', '学雪血削穴'],
  ['xun', '寻训讯迅巡'],
  ['ya', '呀压牙雅亚芽鸭押'],
  ['yan', '眼言演严研延验沿烟盐颜厌宴艳'],
  ['yang', '样洋阳养央扬羊氧'],
  ['yao', '要药摇咬腰邀耀妖'],
  ['ye', '也夜业叶野爷页耶'],
  ['yi', '一以已意衣医议艺易异益移仪依疑遗亿椅'],
  ['yin', '因音引印银阴饮隐'],
  ['ying', '应影英营迎硬映赢鹰'],
  ['yo', '哟'],
  ['yong', '用永拥勇涌'],
  ['you', '有又由游友右油优幼犹幽'],
  ['yu', '于与语雨鱼玉育余遇预域欲宇羽愈愉'],
  ['yuan', '元原远员院愿圆园源援缘'],
  ['yue', '月越约乐跃悦阅'],
  ['yun', '云运允晕韵孕'],
  ['za', '杂砸扎'],
  ['zai', '在再载灾栽'],
  ['zan', '咱赞暂'],
  ['zang', '脏藏葬'],
  ['zao', '早造糟遭枣噪燥'],
  ['ze', '则责择泽'],
  ['zei', '贼'],
  ['zen', '怎'],
  ['zeng', '增曾赠'],
  ['zha', '扎炸查渣眨'],
  ['zhai', '摘窄债'],
  ['zhan', '站占战展沾粘斩'],
  ['zhang', '张长章涨掌账丈障'],
  ['zhao', '找着照招朝赵罩'],
  ['zhe', '这着者折哲遮'],
  ['zhen', '真针阵振震镇珍'],
  ['zheng', '正整政争证征挣睁蒸'],
  ['zhi', '之只知直制指治职志至质支纸值植止执织智枝'],
  ['zhong', '中重种众终钟忠'],
  ['zhou', '周州洲舟昼皱'],
  ['zhu', '主住注助著猪竹祝筑逐朱珠'],
  ['zhua', '抓'],
  ['zhuan', '转专传砖赚'],
  ['zhuang', '装状壮撞庄'],
  ['zhui', '追坠'],
  ['zhun', '准'],
  ['zhuo', '桌捉着琢'],
  ['zi', '自子字资紫仔'],
  ['zong', '总宗纵踪棕'],
  ['zou', '走奏'],
  ['zu', '组族足祖阻租卒'],
  ['zuan', '钻'],
  ['zui', '最嘴罪醉'],
  ['zun', '尊遵'],
  ['zuo', '做作坐左座昨'],
];

const CJK_PINYIN_CACHE = new Map<string, PhonemeViseme[]>();

(() => {
  for (const [rawPinyin, chars] of PINYIN_SYLLABLE_GROUPS) {
    // Normalize lv -> l + v, nv -> n + v
    const normalized = rawPinyin.replace(/^lv/, 'lv').replace(/^nv/, 'nv');
    const visemes = pinyinToVisemes(normalized);
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      if (!CJK_PINYIN_CACHE.has(ch)) {
        CJK_PINYIN_CACHE.set(ch, visemes);
      }
    }
  }
})();

const FALLBACK_CJK_ONSETS: PhonemeViseme[] = [
  MANDARIN_INITIAL_RULES.b,
  MANDARIN_INITIAL_RULES.d,
  MANDARIN_INITIAL_RULES.z,
  MANDARIN_INITIAL_RULES.zh,
  MANDARIN_INITIAL_RULES.g,
];

const FALLBACK_CJK_FINALS: PhonemeViseme[] = [
  { openness: 0.82, spread: 0.08, roundness: 0.0, tongueLift: 0.03, lipPress: 0.0, weight: 0.98 },
  { openness: 0.58, spread: -0.1, roundness: 0.58, tongueLift: 0.04, lipPress: 0.0, weight: 0.98 },
  { openness: 0.36, spread: 0.32, roundness: 0.0, tongueLift: 0.18, lipPress: 0.0, weight: 0.95 },
  { openness: 0.36, spread: -0.18, roundness: 0.72, tongueLift: 0.04, lipPress: 0.0, weight: 0.95 },
  { openness: 0.56, spread: 0.12, roundness: 0.04, tongueLift: 0.1, lipPress: 0.0, weight: 0.95 },
];

// ============================================================================
// 2. ENGLISH GRAPHEME-TO-VISEME RULES
// ============================================================================

const DIGRAPH_RULES: Array<[string, PhonemeViseme]> = [
  // Interdental "th": tongue tip rests clearly between upper and lower biting teeth edges
  ['th', { openness: 0.28, spread: 0.14, roundness: 0.0, tongueLift: 0.54, tongueCurl: 0, tongueBlade: 0.14, tongueProtrusion: 0.82, lipPress: 0.0, weight: 0.44 }],
  ['sh', { openness: 0.24, spread: -0.06, roundness: 0.52, tongueLift: 0.58, tongueCurl: 0.42, tongueBlade: 0.74, tongueProtrusion: 0, lipPress: 0.0, weight: 0.44 }],
  ['ch', { openness: 0.23, spread: -0.06, roundness: 0.48, tongueLift: 0.66, tongueCurl: 0.38, tongueBlade: 0.72, tongueProtrusion: 0, lipPress: 0.0, weight: 0.4 }],
  ['zh', { openness: 0.24, spread: -0.06, roundness: 0.48, tongueLift: 0.6, tongueCurl: 0.42, tongueBlade: 0.72, tongueProtrusion: 0, lipPress: 0.0, weight: 0.42 }],
  // Key Viseme: F/V (bottom lip tucked against upper incisors)
  ['ph', { openness: 0.11, spread: 0.14, roundness: 0.0, tongueLift: 0.04, tongueCurl: 0, tongueBlade: 0.05, tongueProtrusion: 0, lipPress: 0.18, labiodental: 0.96, weight: 0.52 }],
  ['ng', { openness: 0.26, spread: 0.04, roundness: 0.0, tongueLift: 0.08, tongueCurl: 0, tongueBlade: 0.42, tongueProtrusion: 0, lipPress: 0.0, weight: 0.38 }],
  // Key Viseme: O/W (rounded)
  ['qu', { openness: 0.22, spread: -0.24, roundness: 0.95, tongueLift: 0.04, tongueCurl: 0, tongueBlade: 0.16, tongueProtrusion: 0, lipPress: 0.0, weight: 0.56 }],
  ['wh', { openness: 0.2, spread: -0.26, roundness: 0.96, tongueLift: 0.02, tongueCurl: 0, tongueBlade: 0.08, tongueProtrusion: 0, lipPress: 0.0, weight: 0.54 }],
  ['oo', { openness: 0.36, spread: -0.26, roundness: 0.98, tongueLift: 0.02, tongueCurl: 0, tongueBlade: 0.08, tongueProtrusion: 0, lipPress: 0.0, weight: 1.38 }],
  ['ou', { openness: 0.56, spread: -0.22, roundness: 0.9, tongueLift: 0.02, tongueCurl: 0, tongueBlade: 0.08, tongueProtrusion: 0, lipPress: 0.0, weight: 1.34 }],
  ['ow', { openness: 0.58, spread: -0.2, roundness: 0.86, tongueLift: 0.02, tongueCurl: 0, tongueBlade: 0.08, tongueProtrusion: 0, lipPress: 0.0, weight: 1.3 }],
  // Key Viseme: Wide vowels (spread "ee"/"ea" & open "au"/"aw")
  ['ee', { openness: 0.36, spread: 0.42, roundness: 0.0, tongueLift: 0.12, tongueCurl: 0, tongueBlade: 0.78, tongueProtrusion: 0, lipPress: 0.0, weight: 1.36 }],
  ['ea', { openness: 0.4, spread: 0.38, roundness: 0.0, tongueLift: 0.12, tongueCurl: 0, tongueBlade: 0.74, tongueProtrusion: 0, lipPress: 0.0, weight: 1.34 }],
  ['ie', { openness: 0.42, spread: 0.34, roundness: 0.0, tongueLift: 0.12, tongueCurl: 0, tongueBlade: 0.7, tongueProtrusion: 0, lipPress: 0.0, weight: 1.28 }],
  ['ai', { openness: 0.62, spread: 0.3, roundness: 0.0, tongueLift: 0.08, tongueCurl: 0, tongueBlade: 0.45, tongueProtrusion: 0, lipPress: 0.0, weight: 1.32 }],
  ['ay', { openness: 0.62, spread: 0.3, roundness: 0.0, tongueLift: 0.08, tongueCurl: 0, tongueBlade: 0.45, tongueProtrusion: 0, lipPress: 0.0, weight: 1.32 }],
  ['au', { openness: 0.74, spread: -0.18, roundness: 0.84, tongueLift: 0.02, tongueCurl: 0, tongueBlade: 0.08, tongueProtrusion: 0, lipPress: 0.0, weight: 1.34 }],
  ['aw', { openness: 0.76, spread: -0.18, roundness: 0.82, tongueLift: 0.02, tongueCurl: 0, tongueBlade: 0.08, tongueProtrusion: 0, lipPress: 0.0, weight: 1.34 }],
  ['oa', { openness: 0.64, spread: -0.22, roundness: 0.94, tongueLift: 0.02, tongueCurl: 0, tongueBlade: 0.08, tongueProtrusion: 0, lipPress: 0.0, weight: 1.32 }],
  ['er', { openness: 0.42, spread: -0.02, roundness: 0.28, tongueLift: 0.76, tongueCurl: 0.9, tongueBlade: 0.18, tongueProtrusion: 0, lipPress: 0.0, weight: 1.05 }],
  ['ir', { openness: 0.4, spread: 0.02, roundness: 0.24, tongueLift: 0.76, tongueCurl: 0.9, tongueBlade: 0.2, tongueProtrusion: 0, lipPress: 0.0, weight: 1.05 }],
  ['ur', { openness: 0.42, spread: -0.04, roundness: 0.3, tongueLift: 0.76, tongueCurl: 0.9, tongueBlade: 0.18, tongueProtrusion: 0, lipPress: 0.0, weight: 1.05 }],
  ['ar', { openness: 0.78, spread: 0.06, roundness: 0.1, tongueLift: 0.44, tongueCurl: 0.58, tongueBlade: 0.1, tongueProtrusion: 0, lipPress: 0.0, weight: 1.3 }],
  ['or', { openness: 0.62, spread: -0.18, roundness: 0.8, tongueLift: 0.42, tongueCurl: 0.58, tongueBlade: 0.1, tongueProtrusion: 0, lipPress: 0.0, weight: 1.28 }],
];

const SINGLE_RULES: Record<string, PhonemeViseme> = {
  // Key Viseme: M/B/P -> closed, pressed lips
  m: { openness: 0.0, spread: -0.06, roundness: 0.0, tongueLift: 0.02, tongueCurl: 0, tongueBlade: 0, tongueProtrusion: 0, lipPress: 0.98, labiodental: 0, weight: 0.5 },
  b: { openness: 0.0, spread: -0.06, roundness: 0.0, tongueLift: 0.02, tongueCurl: 0, tongueBlade: 0, tongueProtrusion: 0, lipPress: 0.96, labiodental: 0, weight: 0.46 },
  p: { openness: 0.0, spread: -0.06, roundness: 0.0, tongueLift: 0.02, tongueCurl: 0, tongueBlade: 0, tongueProtrusion: 0, lipPress: 0.98, labiodental: 0, weight: 0.46 },
  // Key Viseme: F/V -> bottom lip tucked cleanly under upper teeth
  f: { openness: 0.11, spread: 0.14, roundness: 0.0, tongueLift: 0.03, tongueCurl: 0, tongueBlade: 0.05, tongueProtrusion: 0, lipPress: 0.18, labiodental: 0.96, weight: 0.52 },
  v: { openness: 0.12, spread: 0.14, roundness: 0.0, tongueLift: 0.03, tongueCurl: 0, tongueBlade: 0.05, tongueProtrusion: 0, lipPress: 0.18, labiodental: 0.95, weight: 0.52 },
  // Light coarticulatory consonants (consolidated across clusters so we hit key shapes cleanly)
  l: { openness: 0.34, spread: 0.08, roundness: 0.0, tongueLift: 1.0, tongueCurl: 0.06, tongueBlade: 0.14, tongueProtrusion: 0, lipPress: 0.0, weight: 0.36 },
  t: { openness: 0.22, spread: 0.08, roundness: 0.0, tongueLift: 0.98, tongueCurl: 0.04, tongueBlade: 0.14, tongueProtrusion: 0, lipPress: 0.0, weight: 0.28 },
  d: { openness: 0.24, spread: 0.08, roundness: 0.0, tongueLift: 0.96, tongueCurl: 0.04, tongueBlade: 0.14, tongueProtrusion: 0, lipPress: 0.0, weight: 0.28 },
  n: { openness: 0.24, spread: 0.06, roundness: 0.0, tongueLift: 0.94, tongueCurl: 0.04, tongueBlade: 0.18, tongueProtrusion: 0, lipPress: 0.0, weight: 0.32 },
  r: { openness: 0.32, spread: -0.04, roundness: 0.4, tongueLift: 0.88, tongueCurl: 0.96, tongueBlade: 0.18, tongueProtrusion: 0, lipPress: 0.0, weight: 0.38 },
  s: { openness: 0.18, spread: 0.24, roundness: 0.0, tongueLift: 0.48, tongueCurl: 0, tongueBlade: 0.3, tongueProtrusion: 0.06, lipPress: 0.0, weight: 0.34 },
  z: { openness: 0.18, spread: 0.24, roundness: 0.0, tongueLift: 0.5, tongueCurl: 0, tongueBlade: 0.3, tongueProtrusion: 0.06, lipPress: 0.0, weight: 0.34 },
  c: { openness: 0.22, spread: 0.12, roundness: 0.0, tongueLift: 0.16, tongueCurl: 0, tongueBlade: 0.24, tongueProtrusion: 0, lipPress: 0.0, weight: 0.28 },
  k: { openness: 0.3, spread: 0.04, roundness: 0.04, tongueLift: 0.0, tongueCurl: 0, tongueBlade: 0.32, tongueProtrusion: 0, lipPress: 0.0, weight: 0.26 },
  g: { openness: 0.3, spread: 0.04, roundness: 0.04, tongueLift: 0.0, tongueCurl: 0, tongueBlade: 0.32, tongueProtrusion: 0, lipPress: 0.0, weight: 0.26 },
  q: { openness: 0.26, spread: -0.18, roundness: 0.82, tongueLift: 0.02, tongueCurl: 0, tongueBlade: 0.18, tongueProtrusion: 0, lipPress: 0.0, weight: 0.44 },
  j: { openness: 0.26, spread: -0.04, roundness: 0.44, tongueLift: 0.54, tongueCurl: 0.28, tongueBlade: 0.74, tongueProtrusion: 0, lipPress: 0.0, weight: 0.36 },
  x: { openness: 0.24, spread: 0.2, roundness: 0.0, tongueLift: 0.24, tongueCurl: 0, tongueBlade: 0.34, tongueProtrusion: 0, lipPress: 0.0, weight: 0.36 },
  h: { openness: 0.36, spread: 0.04, roundness: 0.04, tongueLift: 0.0, tongueCurl: 0, tongueBlade: 0.16, tongueProtrusion: 0, lipPress: 0.0, weight: 0.22 },
  // Key Viseme: O/W rounded
  w: { openness: 0.2, spread: -0.26, roundness: 0.96, tongueLift: 0.0, tongueCurl: 0, tongueBlade: 0.08, tongueProtrusion: 0, lipPress: 0.0, weight: 0.54 },
  y: { openness: 0.3, spread: 0.36, roundness: 0.0, tongueLift: 0.10, tongueCurl: 0, tongueBlade: 0.80, tongueProtrusion: 0, lipPress: 0.0, weight: 0.46 },
  // Key Vowels: Wide Open ("ah"), Wide Spread ("ee"/"eh"), and Rounded ("oh"/"oo")
  a: { openness: 0.88, spread: 0.1, roundness: 0.0, tongueLift: 0.0, tongueCurl: 0, tongueBlade: 0.04, tongueProtrusion: 0, lipPress: 0.0, weight: 1.4 },
  e: { openness: 0.54, spread: 0.32, roundness: 0.0, tongueLift: 0.08, tongueCurl: 0, tongueBlade: 0.38, tongueProtrusion: 0, lipPress: 0.0, weight: 1.28 },
  i: { openness: 0.38, spread: 0.4, roundness: 0.0, tongueLift: 0.10, tongueCurl: 0, tongueBlade: 0.78, tongueProtrusion: 0, lipPress: 0.0, weight: 1.25 },
  o: { openness: 0.66, spread: -0.22, roundness: 0.92, tongueLift: 0.0, tongueCurl: 0, tongueBlade: 0.06, tongueProtrusion: 0, lipPress: 0.0, weight: 1.4 },
  u: { openness: 0.44, spread: -0.2, roundness: 0.88, tongueLift: 0.0, tongueCurl: 0, tongueBlade: 0.08, tongueProtrusion: 0, lipPress: 0.0, weight: 1.28 },
};

function isKeyViseme(v: PhonemeViseme): boolean {
  return (
    v.lipPress >= 0.72 ||
    (v.labiodental ?? 0) >= 0.72 ||
    v.roundness >= 0.68 ||
    v.openness >= 0.7 ||
    v.spread >= 0.28
  );
}

/**
 * Consolidates dense grapheme sequences onto readable key viseme beats:
 * protects M/B/P (closed), F/V (tucked), O/W (rounded), and wide vowels,
 * while merging consecutive non-key consonant clusters so rapid words don't chatter.
 */
function consolidateKeyVisemes(seq: PhonemeViseme[]): PhonemeViseme[] {
  if (seq.length <= 1) return seq;
  const out: PhonemeViseme[] = [];
  for (let i = 0; i < seq.length; i++) {
    const cur = seq[i];
    const prev = out.length > 0 ? out[out.length - 1] : null;
    if (prev && !isKeyViseme(prev) && !isKeyViseme(cur)) {
      // Collapse consecutive neutral consonants into a single crisp coarticulatory beat
      out[out.length - 1] = {
        openness: Math.min(prev.openness, cur.openness),
        spread: (prev.spread + cur.spread) * 0.5,
        roundness: Math.max(prev.roundness, cur.roundness),
        tongueLift: Math.max(prev.tongueLift, cur.tongueLift),
        tongueCurl: Math.max(prev.tongueCurl ?? 0, cur.tongueCurl ?? 0),
        tongueBlade: Math.max(prev.tongueBlade ?? 0, cur.tongueBlade ?? 0),
        tongueProtrusion: Math.max(prev.tongueProtrusion ?? 0, cur.tongueProtrusion ?? 0),
        lipPress: Math.max(prev.lipPress, cur.lipPress),
        labiodental: Math.max(prev.labiodental ?? 0, cur.labiodental ?? 0),
        weight: Math.min(0.42, Math.max(prev.weight, cur.weight) + 0.06),
      };
      continue;
    }
    out.push(cur);
  }
  return out;
}

function isCjkChar(ch: string): boolean {
  const code = ch.charCodeAt(0);
  return (
    (code >= 0x4e00 && code <= 0x9fff) ||
    (code >= 0x3400 && code <= 0x4dbf)
  );
}

export function wordToVisemes(rawWord: string): PhonemeViseme[] {
  const trimmed = rawWord.trim();
  if (!trimmed) return [];

  // CJK characters -> true Mandarin Pinyin initial + final sequence
  if (isCjkChar(trimmed[0])) {
    const seq: PhonemeViseme[] = [];
    for (let i = 0; i < trimmed.length; i++) {
      const ch = trimmed[i];
      if (!isCjkChar(ch)) continue;
      const mapped = CJK_PINYIN_CACHE.get(ch);
      if (mapped) {
        for (const v of mapped) {
          seq.push({ ...v });
        }
      } else {
        const code = ch.charCodeAt(0);
        seq.push({ ...FALLBACK_CJK_ONSETS[code % FALLBACK_CJK_ONSETS.length] });
        seq.push({ ...FALLBACK_CJK_FINALS[(code >> 3) % FALLBACK_CJK_FINALS.length] });
      }
    }
    return seq;
  }

  const lower = trimmed.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!lower) return [];

  const cmu = cmuToVisemes(lower);
  if (cmu) return cmu;

  const dictMatch = ENGLISH_PRONUNCIATION_DICT.get(lower);
  if (dictMatch) {
    return dictMatch.map((v) => ({ ...v }));
  }

  const out: PhonemeViseme[] = [];
  let i = 0;
  while (i < lower.length) {
    // Word-initial silent k in "kn-" (know, knife) or w in "wr-" (write, wrong)
    if (i === 0 && lower.startsWith('kn') && lower.length > 2) {
      out.push({ ...SINGLE_RULES.n });
      i += 2;
      continue;
    }
    if (i === 0 && lower.startsWith('wr') && lower.length > 2) {
      out.push({ ...SINGLE_RULES.r });
      i += 2;
      continue;
    }

    // "-tion" / "-sion" suffix
    if (lower.startsWith('tion', i) || lower.startsWith('sion', i)) {
      out.push({ openness: 0.26, spread: -0.04, roundness: 0.46, tongueLift: 0.54, tongueCurl: 0.28, tongueBlade: 0.76, tongueProtrusion: 0, lipPress: 0, weight: 0.55 });
      out.push({ openness: 0.42, spread: 0.08, roundness: 0.0, tongueLift: 0.2, tongueCurl: 0, tongueBlade: 0.24, tongueProtrusion: 0, lipPress: 0, weight: 0.72 });
      out.push({ ...SINGLE_RULES.n });
      i += 4;
      continue;
    }

    // "tch" -> /tʃ/
    if (lower.startsWith('tch', i)) {
      out.push({ openness: 0.25, spread: -0.04, roundness: 0.42, tongueLift: 0.62, tongueCurl: 0.28, tongueBlade: 0.76, tongueProtrusion: 0, lipPress: 0, weight: 0.58 });
      i += 3;
      continue;
    }

    // "igh" -> /aɪ/ (night, high, light)
    if (lower.startsWith('igh', i)) {
      out.push({ openness: 0.74, spread: 0.1, roundness: 0.0, tongueLift: 0.12, lipPress: 0, weight: 0.82 });
      out.push({ openness: 0.36, spread: 0.32, roundness: 0.0, tongueLift: 0.32, lipPress: 0, weight: 0.58 });
      i += 3;
      continue;
    }

    // Silent "gh" after vowel (though, laugh handled roughly, eight)
    if (lower.startsWith('gh', i) && i > 0) {
      i += 2;
      continue;
    }

    // Syllabic "-le" at word end after consonant (little, table, apple, people)
    if (
      i === lower.length - 2 &&
      lower.length > 3 &&
      lower[i] === 'l' &&
      lower[i + 1] === 'e' &&
      !'aeiou'.includes(lower[i - 1])
    ) {
      out.push({ openness: 0.38, spread: 0.08, roundness: 0.0, tongueLift: 0.24, lipPress: 0, weight: 0.56 });
      out.push({ ...SINGLE_RULES.l, weight: 0.68 });
      i += 2;
      continue;
    }

    // Skip trailing silent 'e' in English words longer than 3 letters (e.g. "make", "everyone")
    if (
      i === lower.length - 1 &&
      lower.length > 3 &&
      lower[i] === 'e' &&
      !'aeiou'.includes(lower[i - 1])
    ) {
      break;
    }

    // Collapse double identical letters (e.g., "hello" -> crisp single 'l' with slight hold)
    if (
      i + 1 < lower.length &&
      lower[i] === lower[i + 1] &&
      lower[i] !== 'e' &&
      lower[i] !== 'o'
    ) {
      const single = SINGLE_RULES[lower[i]];
      if (single) {
        out.push({ ...single, weight: single.weight * 1.2 });
        i += 2;
        continue;
      }
    }

    if (i + 1 < lower.length) {
      const pair = lower.slice(i, i + 2);
      const match = DIGRAPH_RULES.find(([key]) => key === pair);
      if (match) {
        out.push({ ...match[1] });
        i += 2;
        continue;
      }
    }

    const ch = lower[i];
    const nextCh = i + 1 < lower.length ? lower[i + 1] : '';
    // Absorb breathy pre-vocalic 'h' (e.g. "hello", "hi", "happy") so the mouth anticipates the vowel shape directly
    if (ch === 'h' && 'aeiouy'.includes(nextCh)) {
      i++;
      continue;
    }
    // Soft c before e/i/y sounds like s; hard c sounds like k
    if (ch === 'c' && 'eiy'.includes(nextCh)) {
      out.push({ ...SINGLE_RULES.s });
      i++;
      continue;
    }
    if (ch === 'g' && 'eiy'.includes(nextCh)) {
      out.push({ ...SINGLE_RULES.j });
      i++;
      continue;
    }

    const single = SINGLE_RULES[ch];
    if (single) {
      out.push({ ...single });
    } else if (/\d/.test(ch)) {
      out.push({
        openness: 0.5,
        spread: 0.1,
        roundness: 0.2,
        tongueLift: 0.36,
        lipPress: 0,
        weight: 1.0,
      });
    }
    i++;
  }

  const consolidated = consolidateKeyVisemes(out);
  if (consolidated.length === 0) {
    consolidated.push({
      openness: 0.45,
      spread: 0.05,
      roundness: 0.1,
      tongueLift: 0.18,
      lipPress: 0,
      weight: 1.0,
    });
  }
  return consolidated;
}

const DIGRAPH_RULE_MAP = new Map<string, PhonemeViseme>(DIGRAPH_RULES);
const R_TH = DIGRAPH_RULE_MAP.get('th')!;
const R_SH = DIGRAPH_RULE_MAP.get('sh')!;
const R_CH = DIGRAPH_RULE_MAP.get('ch')!;
const R_NG = DIGRAPH_RULE_MAP.get('ng')!;
const R_OO = DIGRAPH_RULE_MAP.get('oo')!;
const R_OU = DIGRAPH_RULE_MAP.get('ou')!;
const R_OW = DIGRAPH_RULE_MAP.get('ow')!;
const R_EE = DIGRAPH_RULE_MAP.get('ee')!;
const R_AI = DIGRAPH_RULE_MAP.get('ai')!;
const R_AU = DIGRAPH_RULE_MAP.get('au')!;
const R_OA = DIGRAPH_RULE_MAP.get('oa')!;
const R_ER = DIGRAPH_RULE_MAP.get('er')!;
const R_AR = DIGRAPH_RULE_MAP.get('ar')!;
const R_OR = DIGRAPH_RULE_MAP.get('or')!;

let cmuDict: Record<string, string> | null = null;
let cmuDictLoad: Promise<void> | null = null;

export function preloadCmuDict(): Promise<void> {
  if (cmuDict) return Promise.resolve();
  if (!cmuDictLoad) {
    cmuDictLoad = import('cmu-pronouncing-dictionary')
      .then((module) => {
        cmuDict = module.dictionary;
      })
      .catch((error: unknown) => {
        console.warn('CMU pronunciation dictionary unavailable; using letter-based phonemes.', error);
        cmuDictLoad = null;
      });
  }
  return cmuDictLoad;
}

const S = SINGLE_RULES;
const v = (base: PhonemeViseme, overrides: Partial<PhonemeViseme>): PhonemeViseme => ({
  ...base,
  ...overrides,
});
const ARPA: Record<string, PhonemeViseme[]> = {
  AA: [S.a],
  AE: [v(S.a, { openness: 0.74, spread: 0.26 })],
  AH: [v(S.a, { openness: 0.5, spread: 0.08, weight: 1.0 })],
  AO: [R_AU],
  AW: [S.a, R_OW],
  AY: [S.a, S.i],
  EH: [S.e],
  ER: [R_ER],
  EY: [S.e, S.i],
  IH: [v(S.i, { openness: 0.38, spread: 0.28 })],
  IY: [R_EE],
  OW: [R_OA],
  OY: [S.o, S.i],
  UH: [v(S.u, { openness: 0.4 })],
  UW: [R_OO],
  B: [S.b],
  P: [S.p],
  M: [S.m],
  F: [S.f],
  V: [S.v],
  TH: [R_TH],
  DH: [R_TH],
  S: [S.s],
  Z: [S.z],
  SH: [R_SH],
  ZH: [R_SH],
  CH: [R_CH],
  JH: [R_CH],
  T: [S.t],
  D: [S.d],
  N: [S.n],
  L: [S.l],
  R: [S.r],
  K: [S.k],
  G: [S.g],
  NG: [R_NG],
  W: [S.w],
  Y: [S.y],
  HH: [],
};

function cmuToVisemes(word: string): PhonemeViseme[] | null {
  const entry = cmuDict?.[word];
  if (!entry) return null;

  const out: PhonemeViseme[] = [];
  for (const phoneme of entry.split(' ')) {
    const stressed = phoneme.endsWith('1');
    const mapped = ARPA[phoneme.replace(/[0-9]/g, '')];
    if (!mapped) continue;
    for (const viseme of mapped) {
      out.push({ ...viseme, weight: viseme.weight * (stressed ? 1.15 : 1) });
    }
  }
  return out.length > 0 ? consolidateKeyVisemes(out) : null;
}

const ENGLISH_PRONUNCIATION_DICT = new Map<string, PhonemeViseme[]>([
  ['one', [SINGLE_RULES.w, SINGLE_RULES.u, SINGLE_RULES.n]],
  ['two', [SINGLE_RULES.t, R_OO]],
  ['do', [SINGLE_RULES.d, R_OO]],
  ['to', [SINGLE_RULES.t, R_OO]],
  ['too', [SINGLE_RULES.t, R_OO]],
  ['you', [SINGLE_RULES.y, R_OO]],
  ['your', [SINGLE_RULES.y, R_OR]],
  ['are', [R_AR]],
  ['was', [SINGLE_RULES.w, SINGLE_RULES.o, SINGLE_RULES.z]],
  ['were', [SINGLE_RULES.w, R_ER]],
  ['what', [SINGLE_RULES.w, SINGLE_RULES.o, SINGLE_RULES.t]],
  ['where', [SINGLE_RULES.w, SINGLE_RULES.e, SINGLE_RULES.r]],
  ['when', [SINGLE_RULES.w, SINGLE_RULES.e, SINGLE_RULES.n]],
  ['who', [SINGLE_RULES.h, R_OO]],
  ['why', [SINGLE_RULES.w, SINGLE_RULES.a, SINGLE_RULES.i]],
  ['how', [SINGLE_RULES.h, R_OW]],
  ['the', [R_TH, SINGLE_RULES.e]],
  ['they', [R_TH, R_AI]],
  ['there', [R_TH, SINGLE_RULES.e, SINGLE_RULES.r]],
  ['their', [R_TH, SINGLE_RULES.e, SINGLE_RULES.r]],
  ['have', [SINGLE_RULES.a, SINGLE_RULES.v]],
  ['love', [SINGLE_RULES.l, SINGLE_RULES.u, SINGLE_RULES.v]],
  ['come', [SINGLE_RULES.k, SINGLE_RULES.u, SINGLE_RULES.m]],
  ['some', [SINGLE_RULES.s, SINGLE_RULES.u, SINGLE_RULES.m]],
  ['done', [SINGLE_RULES.d, SINGLE_RULES.u, SINGLE_RULES.n]],
  ['give', [SINGLE_RULES.g, SINGLE_RULES.i, SINGLE_RULES.v]],
  ['live', [SINGLE_RULES.l, SINGLE_RULES.i, SINGLE_RULES.v]],
  ['move', [SINGLE_RULES.m, R_OO, SINGLE_RULES.v]],
  ['though', [R_TH, R_OA]],
  ['through', [R_TH, SINGLE_RULES.r, R_OO]],
  ['enough', [SINGLE_RULES.i, SINGLE_RULES.n, SINGLE_RULES.u, SINGLE_RULES.f]],
  ['water', [SINGLE_RULES.w, R_AU, SINGLE_RULES.t, R_ER]],
  ['people', [SINGLE_RULES.p, R_EE, SINGLE_RULES.p, SINGLE_RULES.l]],
  ['said', [SINGLE_RULES.s, SINGLE_RULES.e, SINGLE_RULES.d]],
  ['says', [SINGLE_RULES.s, SINGLE_RULES.e, SINGLE_RULES.z]],
  ['because', [SINGLE_RULES.b, SINGLE_RULES.i, SINGLE_RULES.k, SINGLE_RULES.o, SINGLE_RULES.z]],
  ['friend', [SINGLE_RULES.f, SINGLE_RULES.r, SINGLE_RULES.e, SINGLE_RULES.n, SINGLE_RULES.d]],
  ['business', [SINGLE_RULES.b, SINGLE_RULES.i, SINGLE_RULES.z, SINGLE_RULES.n, SINGLE_RULES.s]],
  ['answer', [SINGLE_RULES.a, SINGLE_RULES.n, SINGLE_RULES.s, R_ER]],
  ['laugh', [SINGLE_RULES.l, SINGLE_RULES.a, SINGLE_RULES.f]],
  ['rough', [SINGLE_RULES.r, SINGLE_RULES.u, SINGLE_RULES.f]],
  ['tough', [SINGLE_RULES.t, SINGLE_RULES.u, SINGLE_RULES.f]],
  ['heart', [SINGLE_RULES.h, R_AR, SINGLE_RULES.t]],
  ['shoe', [R_SH, R_OO]],
  ['stew', [SINGLE_RULES.s, SINGLE_RULES.t, R_OO]],
  ['hello', [SINGLE_RULES.e, SINGLE_RULES.l, R_OA]],
  ['world', [SINGLE_RULES.w, R_ER, SINGLE_RULES.l, SINGLE_RULES.d]],
  ['voice', [SINGLE_RULES.v, SINGLE_RULES.o, SINGLE_RULES.i, SINGLE_RULES.s]],
  ['video', [SINGLE_RULES.v, SINGLE_RULES.i, SINGLE_RULES.d, SINGLE_RULES.i, R_OA]],
  ['audio', [R_AU, SINGLE_RULES.d, SINGLE_RULES.i, R_OA]],
  ['know', [SINGLE_RULES.n, R_OA]],
  ['think', [R_TH, SINGLE_RULES.i, R_NG, SINGLE_RULES.k]],
  ['right', [SINGLE_RULES.r, SINGLE_RULES.a, SINGLE_RULES.i, SINGLE_RULES.t]],
  ['could', [SINGLE_RULES.k, SINGLE_RULES.u, SINGLE_RULES.d]],
  ['would', [SINGLE_RULES.w, SINGLE_RULES.u, SINGLE_RULES.d]],
  ['should', [R_SH, SINGLE_RULES.u, SINGLE_RULES.d]],
  ['about', [SINGLE_RULES.e, SINGLE_RULES.b, R_OU, SINGLE_RULES.t]],
  ['our', [R_OU, R_ER]],
  ['out', [R_OU, SINGLE_RULES.t]],
  ['word', [SINGLE_RULES.w, R_ER, SINGLE_RULES.d]],
  ['work', [SINGLE_RULES.w, R_ER, SINGLE_RULES.k]],
  ['first', [SINGLE_RULES.f, R_ER, SINGLE_RULES.s, SINGLE_RULES.t]],
  ['great', [SINGLE_RULES.g, SINGLE_RULES.r, R_AI, SINGLE_RULES.t]],
  ['time', [SINGLE_RULES.t, SINGLE_RULES.a, SINGLE_RULES.i, SINGLE_RULES.m]],
  ['good', [SINGLE_RULES.g, SINGLE_RULES.u, SINGLE_RULES.d]],
  ['look', [SINGLE_RULES.l, SINGLE_RULES.u, SINGLE_RULES.k]],
  ['want', [SINGLE_RULES.w, SINGLE_RULES.o, SINGLE_RULES.n, SINGLE_RULES.t]],
  ['eyes', [SINGLE_RULES.a, SINGLE_RULES.i, SINGLE_RULES.z]],
  ['mouth', [SINGLE_RULES.m, R_OU, R_TH]],
  ['teeth', [SINGLE_RULES.t, R_EE, R_TH]],
  ['tongue', [SINGLE_RULES.t, SINGLE_RULES.u, R_NG]],
  ['please', [SINGLE_RULES.p, SINGLE_RULES.l, R_EE, SINGLE_RULES.z]],
  ['thank', [R_TH, SINGLE_RULES.a, R_NG, SINGLE_RULES.k]],
  ['thanks', [R_TH, SINGLE_RULES.a, R_NG, SINGLE_RULES.k, SINGLE_RULES.s]],
  ['sorry', [SINGLE_RULES.s, SINGLE_RULES.o, SINGLE_RULES.r, SINGLE_RULES.i]],
  ['welcome', [SINGLE_RULES.w, SINGLE_RULES.e, SINGLE_RULES.l, SINGLE_RULES.k, SINGLE_RULES.u, SINGLE_RULES.m]],
  ['morning', [SINGLE_RULES.m, R_OR, SINGLE_RULES.n, SINGLE_RULES.i, R_NG]],
  ['night', [SINGLE_RULES.n, SINGLE_RULES.a, SINGLE_RULES.i, SINGLE_RULES.t]],
  ['very', [SINGLE_RULES.v, SINGLE_RULES.e, SINGLE_RULES.r, SINGLE_RULES.i]],
  ['much', [SINGLE_RULES.m, SINGLE_RULES.u, R_CH]],
  ['really', [SINGLE_RULES.r, R_EE, SINGLE_RULES.l, SINGLE_RULES.i]],
  ['actually', [SINGLE_RULES.a, SINGLE_RULES.k, R_CH, SINGLE_RULES.u, SINGLE_RULES.l, SINGLE_RULES.i]],
  ['today', [SINGLE_RULES.t, SINGLE_RULES.u, SINGLE_RULES.d, R_AI]],
  ['always', [R_AU, SINGLE_RULES.l, SINGLE_RULES.w, R_AI, SINGLE_RULES.z]],
  ['never', [SINGLE_RULES.n, SINGLE_RULES.e, SINGLE_RULES.v, R_ER]],
  ['everyone', [SINGLE_RULES.e, SINGLE_RULES.v, SINGLE_RULES.r, SINGLE_RULES.i, SINGLE_RULES.w, SINGLE_RULES.u, SINGLE_RULES.n]],
  ['something', [SINGLE_RULES.s, SINGLE_RULES.u, SINGLE_RULES.m, R_TH, SINGLE_RULES.i, R_NG]],
  ['nothing', [SINGLE_RULES.n, SINGLE_RULES.u, R_TH, SINGLE_RULES.i, R_NG]],
]);

const UNSTRESSED_EN_FUNCTION_WORDS = new Set([
  'the',
  'a',
  'an',
  'to',
  'of',
  'in',
  'on',
  'at',
  'is',
  'am',
  'are',
  'was',
  'were',
  'be',
  'been',
  'it',
  'its',
  'and',
  'or',
  'but',
  'for',
  'by',
  'as',
  'with',
  'this',
  'that',
  'from',
]);

const NEUTRAL_CJK_PARTICLES = new Set([
  '的',
  '了',
  '着',
  '过',
  '得',
  '地',
  '们',
  '呢',
  '吗',
  '吧',
]);

/**
 * Computes a dynamic Lip Sensitivity multiplier from a phoneme's articulatory class:
 * - Wide low/open vowels ("a"/"ah"/"aw"/"ar") amplify jaw sensitivity (1.22..1.38x)
 * - Mid vowels ("e"/"o"/"er") stay balanced or gently boosted (0.94..1.14x)
 * - Tight/close vowels ("ee"/"i"/"oo"/"u") stay compact vertically (0.64..0.74x)
 * - Tight consonants ("s"/"z"/"t"/"d"/"n"/"sh") stay compact (0.50..0.68x)
 * - Labiodentals ("f"/"v") and bilabials ("m"/"b"/"p") suppress jaw opening (0.12..0.38x)
 */
export function computePhonemeSoundSensitivity(vis: PhonemeViseme): number {
  const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
  if (vis.lipPress >= 0.52) {
    return Math.max(0.08, 0.2 - (vis.lipPress - 0.52) * 0.24);
  }
  if ((vis.labiodental ?? 0) >= 0.42) {
    return 0.38;
  }

  const tongueConsonant =
    vis.tongueLift >= 0.42 ||
    (vis.tongueBlade ?? 0) >= 0.55 ||
    (vis.tongueCurl ?? 0) >= 0.35 ||
    (vis.tongueProtrusion ?? 0) >= 0.35;

  if (vis.openness <= 0.34 && tongueConsonant) {
    // Tight dental sibilants (s/z/c) vs alveolar/palatal/retroflex consonants vs liquids (l/r)
    if (vis.openness <= 0.21 && vis.spread >= 0.18) {
      return 0.5;
    }
    if (vis.openness >= 0.31) {
      return 0.72;
    }
    return 0.6;
  }

  // Close spread vowels ("ee"/"i"/"y") vs tight rounded vowels ("oo"/"u"/"w")
  if (vis.openness <= 0.44 && vis.spread >= 0.24) {
    return 0.68;
  }
  if (vis.openness <= 0.46 && vis.roundness >= 0.72) {
    return 0.66;
  }

  // Wide open jaw vowels ("a"/"aa"/"ah"/"aw"/"au"/"ar")
  if (vis.openness >= 0.68) {
    return 1.22 + clamp01((vis.openness - 0.68) / 0.22) * 0.16;
  }

  // Rounded mid-open vowels ("o"/"oa"/"or")
  if (vis.openness >= 0.56 && vis.roundness >= 0.65) {
    return 1.1 + clamp01((vis.openness - 0.56) / 0.16) * 0.08;
  }

  // Mid vowels ("e"/"ei"/"er") & everything else smoothly scaled
  return Math.max(0.52, Math.min(1.38, 0.72 + vis.openness * 0.54));
}

/**
 * Computes word/syllable-level dynamic sensitivity modulation so prominent open-nucleus
 * words open fuller than unstressed grammatical particles or tight consonant words.
 */
export function computeWordSoundGain(
  wordText: string,
  visemes: PhonemeViseme[]
): number {
  const trimmed = wordText.trim();
  if (!trimmed || visemes.length === 0) return 1.0;

  if (isCjkChar(trimmed[0])) {
    if (trimmed.length === 1 && NEUTRAL_CJK_PARTICLES.has(trimmed)) {
      return 0.86;
    }
    const maxOpen = visemes.reduce((m, v) => Math.max(m, v.openness), 0);
    if (maxOpen >= 0.76) return 1.1;
    if (maxOpen <= 0.38) return 0.9;
    return 1.0;
  }

  const lower = trimmed.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!lower) return 1.0;
  if (UNSTRESSED_EN_FUNCTION_WORDS.has(lower)) {
    return 0.85;
  }
  const maxOpen = visemes.reduce((m, v) => Math.max(m, v.openness), 0);
  if (maxOpen >= 0.76) return 1.1;
  if (maxOpen <= 0.4) return 0.9;
  return 1.0;
}

/**
 * Tokenizes a script into character-indexed word viseme entries so browser
 * SpeechSynthesis `onboundary` events snap cleanly onto the exact word being spoken.
 */
export function buildSpeechVisemeSchedule(text: string): SpeechVisemeSchedule {
  const words: WordVisemeEntry[] = [];
  // Match CJK single characters OR Latin alphanumeric word tokens + trailing punctuation (including ellipses, dashes, pauses)
  const tokenRegex = /([\u4e00-\u9fff\u3400-\u4dbf]|[A-Za-z0-9'’-]+)([,.;!?，。！？、:：…—–-]*)/g;
  let match: RegExpExecArray | null;
  let cursorSec = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    const wordText = match[1];
    const punct = match[2] || '';
    const charStart = match.index;
    const charEnd = match.index + wordText.length;
    const visemes = wordToVisemes(wordText);
    const wordGain = computeWordSoundGain(wordText, visemes);

    const totalWeight = visemes.reduce((acc, v) => acc + v.weight, 0);
    const isCjk = isCjkChar(wordText[0]);
    let estDurationSec = isCjk
      ? Math.max(0.19, 0.21 * wordText.length)
      : Math.max(0.14, Math.min(0.8, totalWeight * 0.08 + 0.035));

    const isHesitationPause = /[…—]|\.{2,}|-{2,}/.test(punct);
    const isHesitationWord =
      /^(um|uh|er|erm|ah|well|hmm|eh|actually|honestly|嗯|额|那个|其实|就是|这)$/i.test(wordText);

    if (isHesitationWord) {
      estDurationSec *= 1.25; // Subtle prolongation on hesitation filler words
    }

    let pauseAfterSec = isCjk ? 0.032 : 0.03;
    if (isHesitationPause) {
      // Natural cognitive hesitation pause (~0.48s - 0.58s)
      pauseAfterSec = isCjk ? 0.50 : 0.58;
    } else if (/[.!?。！？]/.test(punct)) {
      pauseAfterSec = 0.34;
    } else if (/[,;，、:：]/.test(punct)) {
      pauseAfterSec = 0.18;
    }

    if (isHesitationWord && !punct) {
      pauseAfterSec = Math.max(pauseAfterSec, 0.32);
    }

    words.push({
      charStart,
      charEnd,
      text: wordText,
      visemes,
      wordGain,
      estDurationSec,
      pauseAfterSec,
      startSec: cursorSec,
    });

    cursorSec += estDurationSec + pauseAfterSec;
  }

  return {
    words,
    totalDurationSec: cursorSec,
  };
}

function sampleVisemesAtProgress(
  visemes: PhonemeViseme[],
  progress01: number,
  speechRate = 1.0
): PhonemeViseme {
  if (visemes.length === 0) {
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
      weight: 1,
    };
  }
  if (visemes.length === 1) return visemes[0];

  const totalW = visemes.reduce((s, v) => s + v.weight, 0);
  const targetW = Math.max(0, Math.min(totalW - 0.0001, progress01 * totalW));

  // Speech-rate-adaptive coarticulation window:
  // Hold key viseme cores crisply (64%..82%) so M/B/P, F/V, O/W, and wide vowels land unmistakably.
  const blendStart = Math.max(0.62, Math.min(0.84, 0.74 + (speechRate - 1.0) * 0.2));
  const blendDenom = Math.max(0.14, 1 - blendStart);

  let acc = 0;
  for (let i = 0; i < visemes.length; i++) {
    const v = visemes[i];
    const nextAcc = acc + v.weight;
    if (targetW <= nextAcc || i === visemes.length - 1) {
      const localT = (targetW - acc) / Math.max(0.001, v.weight);
      const next = visemes[Math.min(visemes.length - 1, i + 1)];
      const blend = localT > blendStart ? (localT - blendStart) / blendDenom : 0;
      const smooth = blend * blend * (3 - 2 * blend);
      const vCurl = v.tongueCurl ?? 0;
      const nCurl = next.tongueCurl ?? 0;
      const vBlade = v.tongueBlade ?? 0;
      const nBlade = next.tongueBlade ?? 0;
      const vProt = v.tongueProtrusion ?? 0;
      const nProt = next.tongueProtrusion ?? 0;
      const vLabio = v.labiodental ?? 0;
      const nLabio = next.labiodental ?? 0;
      const vSoundSens = v.soundSensitivity ?? computePhonemeSoundSensitivity(v);
      const nSoundSens =
        next.soundSensitivity ?? computePhonemeSoundSensitivity(next);
      return {
        openness: v.openness + (next.openness - v.openness) * smooth,
        spread: v.spread + (next.spread - v.spread) * smooth,
        roundness: v.roundness + (next.roundness - v.roundness) * smooth,
        tongueLift: v.tongueLift + (next.tongueLift - v.tongueLift) * smooth,
        tongueCurl: vCurl + (nCurl - vCurl) * smooth,
        tongueBlade: vBlade + (nBlade - vBlade) * smooth,
        tongueProtrusion: vProt + (nProt - vProt) * smooth,
        lipPress: v.lipPress + (next.lipPress - v.lipPress) * smooth,
        labiodental: vLabio + (nLabio - vLabio) * smooth,
        soundSensitivity: vSoundSens + (nSoundSens - vSoundSens) * smooth,
        weight: 1,
      };
    }
    acc = nextAcc;
  }

  return visemes[visemes.length - 1];
}

export function sampleSpeechScheduleInto(
  tracker: SpeechPlaybackTracker,
  nowMs: number,
  sensitivity: number,
  out: VisemeState,
  leadSec = VISUAL_AUDIO_LEAD_SEC
): VisemeState {
  const schedule = tracker.schedule;
  const safeSens = Math.max(0, sensitivity);
  if (safeSens <= 0.001 || !schedule || schedule.words.length === 0) {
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

  // Shift mouth keyframes relative to audio (+ = lead, - = delay)
  const speed = Math.max(0.65, Math.min(1.85, tracker.observedSpeedScale));
  const anticipationSec = leadSec / Math.sqrt(speed);

  let entryIdx = Math.min(schedule.words.length - 1, tracker.currentWordIdx);
  let entry = schedule.words[entryIdx];
  let localElapsedSec = (nowMs - tracker.wordStartMs) / 1000 + anticipationSec;

  const sinceBoundary = nowMs - tracker.lastBoundaryMs;
  if (!tracker.hasReceivedBoundary || sinceBoundary > (entry.estDurationSec + entry.pauseAfterSec) * 1800) {
    // Voice does not emit per-word boundaries (common for some CJK voices): follow cumulative schedule
    const totalElapsedSec = ((nowMs - tracker.startMs) / 1000 + anticipationSec) * speed;
    if (totalElapsedSec < 0) {
      out.openness = 0;
      out.spread = 0;
      out.roundness = 0;
      out.tongueLift = 0.04;
      out.tongueCurl = 0;
      out.tongueBlade = 0;
      out.tongueProtrusion = 0;
      out.lipPress = 0;
      out.labiodental = 0;
      out.speechRate = speed;
      out.stress = 0;
      out.soundSensitivity = 1.0;
      out.volumeDb = -60;
      out.peakHz = 0;
      return out;
    }
    let foundIdx = schedule.words.length - 1;
    for (let i = 0; i < schedule.words.length; i++) {
      const w = schedule.words[i];
      if (totalElapsedSec < w.startSec + w.estDurationSec + w.pauseAfterSec) {
        foundIdx = i;
        break;
      }
    }
    entry = schedule.words[foundIdx];
    localElapsedSec = Math.max(0, totalElapsedSec - entry.startSec);
  } else {
    // Advance smoothly across multi-character CJK phrases between boundary events
    if (localElapsedSec < 0) {
      out.openness = 0;
      out.spread = 0;
      out.roundness = 0;
      out.tongueLift = 0.04;
      out.tongueCurl = 0;
      out.tongueBlade = 0;
      out.tongueProtrusion = 0;
      out.lipPress = 0;
      out.labiodental = 0;
      out.speechRate = speed;
      out.stress = 0;
      out.soundSensitivity = 1.0;
      out.volumeDb = -60;
      out.peakHz = 0;
      return out;
    }
    let anchorSec = localElapsedSec * speed;
    while (
      entryIdx < schedule.words.length - 1 &&
      anchorSec >= entry.estDurationSec + entry.pauseAfterSec
    ) {
      anchorSec -= entry.estDurationSec + entry.pauseAfterSec;
      entryIdx++;
      entry = schedule.words[entryIdx];
    }
    localElapsedSec = anchorSec / speed;
  }

  const shapeScale = safeSens < 1 ? Math.pow(safeSens, 0.7) : 1;
  const scaledWordDur = entry.estDurationSec / speed;
  if (localElapsedSec > scaledWordDur) {
    out.openness = 0.015 * shapeScale;
    out.spread = 0;
    out.roundness = 0;
    out.tongueLift = 0.04 + 0.01 * shapeScale;
    out.tongueCurl = 0;
    out.tongueBlade = 0;
    out.tongueProtrusion = 0;
    out.lipPress = 0.08 * shapeScale;
    out.labiodental = 0;
    out.speechRate = speed;
    out.stress = 0;
    out.soundSensitivity = 1.0;
    out.volumeDb = -54;
    out.peakHz = 0;
    return out;
  }

  const progress = Math.max(0, Math.min(1, localElapsedSec / Math.max(0.055, scaledWordDur)));
  const lipProgress = Math.max(0, Math.min(1, progress + 0.12));
  const jawProgress = Math.max(0, Math.min(1, progress + 0.08));
  const tongueProgress = Math.max(0, Math.min(1, progress + 0.18));

  const lipVis = sampleVisemesAtProgress(entry.visemes, lipProgress, speed);
  const jawVis = sampleVisemesAtProgress(entry.visemes, jawProgress, speed);
  const tongueVis = sampleVisemesAtProgress(entry.visemes, tongueProgress, speed);

  // Speech-rate-adaptive syllable cadence envelope: brisk rise & compact tail when fast, graceful glide when slow
  const riseEnd = Math.max(0.08, Math.min(0.18, 0.14 / speed));
  const tailStart = Math.max(0.76, Math.min(0.9, 1 - 0.16 / speed));
  const rise = progress < riseEnd ? 0.52 + (progress / riseEnd) * 0.48 : 1;
  const tailTaper =
    progress > tailStart
      ? Math.max(0.28, 1 - ((progress - tailStart) / Math.max(0.08, 1 - tailStart)) * 0.72)
      : 1;
  const cadenceMod = rise * tailTaper;
  const labioVal = (jawVis.labiodental ?? 0) * shapeScale;
  const soundSens = 1.0;
  // Weakening in connected speech flow (语流弱化) & unstressed syllables while preserving ü > u > o/uo hierarchy
  const flowRoundScale =
    Math.max(0.76, Math.min(1.0, 1.04 - Math.max(0, speed - 1.0) * 0.24)) *
    Math.min(1.0, 0.42 + (entry.wordGain ?? 1.0) * 0.58);
  // Keep bilabial B/P/M completely closed and labiodental F/V lightly tucked
  const bilabialGate = jawVis.lipPress > 0.65 ? Math.max(0, 1 - jawVis.lipPress * 1.15) : 1;
  const baseOpen = jawVis.openness * cadenceMod * bilabialGate;
  const scaledOpen = applyDynamicSensitivityCurve(baseOpen, safeSens, 1.0);
  const stress = Math.max(0, Math.min(1, cadenceMod * jawVis.openness * 1.1)) * shapeScale;

  out.openness = labioVal > 0.55 ? Math.min(0.18, Math.max(0.08 * shapeScale, scaledOpen)) : scaledOpen;
  out.spread = lipVis.spread * shapeScale;
  out.roundness = lipVis.roundness * shapeScale * flowRoundScale;
  out.tongueLift = 0.04 + (tongueVis.tongueLift - 0.04) * shapeScale;
  out.tongueCurl = (tongueVis.tongueCurl ?? 0) * shapeScale;
  out.tongueBlade = (tongueVis.tongueBlade ?? 0) * shapeScale;
  out.tongueProtrusion = (tongueVis.tongueProtrusion ?? 0) * shapeScale;
  out.lipPress = lipVis.lipPress * shapeScale;
  out.labiodental = labioVal;
  out.speechRate = speed;
  out.stress = stress;
  out.soundSensitivity = soundSens;
  out.volumeDb = scaledOpen > 0.04 ? Math.round(-26 + scaledOpen * 22) : -52;
  out.peakHz = scaledOpen > 0.04 ? Math.round(380 + lipVis.spread * 900 + tongueVis.tongueLift * 450) : 0;
  return out;
}

export function sampleSpeechSchedule(
  tracker: SpeechPlaybackTracker,
  nowMs: number,
  sensitivity: number,
  leadSec = VISUAL_AUDIO_LEAD_SEC
): {
  openness: number;
  spread: number;
  roundness: number;
  tongueLift: number;
  tongueCurl: number;
  tongueBlade: number;
  tongueProtrusion: number;
  lipPress: number;
  labiodental: number;
  speechRate: number;
  stress: number;
  volumeDb: number;
  peakHz: number;
} {
  return sampleSpeechScheduleInto(tracker, nowMs, sensitivity, createEmptyVisemeState(), leadSec);
}

function reconcileBurstsAndGroups(bursts: Burst[], groups: ClauseGroup[]): void {
  while (bursts.length > groups.length && bursts.length > 1) {
    let best = 0;
    let bestGap = Infinity;
    for (let i = 0; i < bursts.length - 1; i++) {
      const gap = bursts[i + 1].start - bursts[i].end;
      if (gap < bestGap) {
        bestGap = gap;
        best = i;
      }
    }
    bursts.splice(best, 2, {
      start: bursts[best].start,
      end: bursts[best + 1].end,
    });
  }

  while (groups.length > bursts.length && groups.length > 1) {
    let best = 0;
    let bestPause = Infinity;
    for (let i = 0; i < groups.length - 1; i++) {
      if (groups[i].pauseAfter < bestPause) {
        bestPause = groups[i].pauseAfter;
        best = i;
      }
    }
    const first = groups[best];
    const second = groups[best + 1];
    groups.splice(best, 2, {
      visemes: [...first.visemes, ...second.visemes],
      pauseAfter: second.pauseAfter,
    });
  }
}

/**
 * Fuses an AudioBuffer PCM energy/silence timeline with text phoneme cues using
 * cumulative voiced-speech energy alignment so pauses between phrases never cause
 * subsequent tongue/lip movements to drift out of sync, while locking bilabial stops,
 * labiodental fricatives, rounded/spread lip shapes, and sound-adaptive jaw sensitivity.
 */
export function applyPhonemesToAudioTimeline(
  timeline: PrecomputedAudioTimeline,
  text: string
): PrecomputedAudioTimeline {
  const schedule = buildSpeechVisemeSchedule(text);
  if (schedule.words.length === 0 || timeline.frames.length === 0) {
    return timeline;
  }

  // Single combined pass builds both flat allVisemes and pause-separated clauseGroups
  const allVisemes: PhonemeViseme[] = [];
  const clauseGroups: ClauseGroup[] = [];
  let currentGroup: PhonemeViseme[] = [];
  for (let wi = 0; wi < schedule.words.length; wi++) {
    const w = schedule.words[wi];
    const wg = w.wordGain ?? 1.0;
    for (let vi = 0; vi < w.visemes.length; vi++) {
      const v = w.visemes[vi];
      const item: PhonemeViseme = {
        ...v,
        soundSensitivity: computePhonemeSoundSensitivity(v) * wg,
      };
      allVisemes.push(item);
      currentGroup.push(item);
    }
    if (w.pauseAfterSec >= 0.14 && wi < schedule.words.length - 1 && currentGroup.length > 0) {
      clauseGroups.push({ visemes: currentGroup, pauseAfter: w.pauseAfterSec });
      currentGroup = [];
    }
  }
  if (currentGroup.length > 0) {
    clauseGroups.push({ visemes: currentGroup, pauseAfter: 0 });
  }
  if (allVisemes.length === 0) return timeline;

  const frames = timeline.frames;
  const frameCount = frames.length;

  // Detect acoustic speech bursts separated by real silence gaps (>=140ms) to anchor clauses accurately
  const minSilenceFrames = Math.max(4, Math.round(timeline.fps * 0.14));
  const acousticBursts: Array<{ start: number; end: number }> = [];
  let inBurst = false;
  let burstStart = 0;
  let silenceRun = 0;
  let lastActive = 0;
  for (let i = 0; i < frameCount; i++) {
    const active = frames[i].openness >= 0.04;
    if (active) {
      if (!inBurst) {
        inBurst = true;
        burstStart = i;
      }
      lastActive = i;
      silenceRun = 0;
    } else if (inBurst) {
      silenceRun++;
      if (silenceRun >= minSilenceFrames) {
        if (lastActive >= burstStart + 2) {
          acousticBursts.push({ start: burstStart, end: lastActive });
        }
        inBurst = false;
      }
    }
  }
  if (inBurst && lastActive >= burstStart + 2) {
    acousticBursts.push({ start: burstStart, end: lastActive });
  }

  // Compute sub-linear voiced tempo accumulation (Math.pow(o, 0.42)) so loud vowels don't rush ahead of quiet syllables
  const cumEnergy = new Float64Array(frameCount);
  const frameClauseProgress = new Float64Array(frameCount);
  const frameClauseIndex = new Int32Array(frameCount).fill(-1);

  reconcileBurstsAndGroups(acousticBursts, clauseGroups);
  const canAnchorClauses =
    clauseGroups.length > 1 &&
    acousticBursts.length === clauseGroups.length;

  let running = 0;
  for (let i = 0; i < frameCount; i++) {
    const o = frames[i].openness;
    if (o >= 0.04) {
      running += 0.18 + Math.pow(o, 0.42) * 0.72;
    }
    cumEnergy[i] = running;
  }

  if (running <= 0.001) {
    return timeline;
  }

  if (canAnchorClauses) {
    for (let g = 0; g < acousticBursts.length; g++) {
      const seg = acousticBursts[g];
      const segStartE = seg.start > 0 ? cumEnergy[seg.start - 1] : 0;
      const segSpanE = Math.max(0.001, cumEnergy[seg.end] - segStartE);
      const nextSegStart =
        g + 1 < acousticBursts.length ? acousticBursts[g + 1].start : frameCount;
      for (let i = seg.start; i < nextSegStart; i++) {
        frameClauseIndex[i] = g;
        frameClauseProgress[i] = Math.max(
          0,
          Math.min(0.9999, (cumEnergy[i] - segStartE) / segSpanE)
        );
      }
    }
    // Fill any initial pre-speech frames cleanly to clause 0
    for (let i = 0; i < acousticBursts[0].start; i++) {
      frameClauseIndex[i] = 0;
      frameClauseProgress[i] = 0;
    }
  }

  const valleyRadius = Math.max(1, Math.round(timeline.fps * 0.035));
  const invRunning = 1 / running;

  const samplePhonemeAtIdx = (frameIdx: number): PhonemeViseme => {
    if (canAnchorClauses) {
      const gIdx = frameClauseIndex[frameIdx];
      if (gIdx >= 0 && gIdx < clauseGroups.length) {
        return sampleVisemesAtProgress(
          clauseGroups[gIdx].visemes,
          frameClauseProgress[frameIdx],
          frames[frameIdx].speechRate
        );
      }
    }
    const p = Math.max(0, Math.min(0.9999, cumEnergy[frameIdx] * invRunning));
    return sampleVisemesAtProgress(allVisemes, p, frames[frameIdx].speechRate);
  };

  const lipLead = Math.round(timeline.fps * 0.055);
  const jawLead = Math.round(timeline.fps * 0.02);
  const cl = (i: number) => Math.max(0, Math.min(frameCount - 1, i));
  const rawFused: VisemeState[] = new Array(frameCount);

  for (let idx = 0; idx < frameCount; idx++) {
    const frame = frames[idx];
    // Allow phoneme alignment both on voiced openings AND stop-closure valleys adjacent to voiced bursts
    const openFade = Math.min(1, Math.max(0, (frame.openness - 0.015) / 0.055));
    const isStopValley = frame.lipPress > 0.22 && cumEnergy[idx] > 0 && cumEnergy[idx] < running;
    if (openFade <= 0 && !isStopValley) {
      rawFused[idx] = {
        ...frame,
        tongueLift: 0.04,
        tongueCurl: 0,
        tongueBlade: 0,
        tongueProtrusion: 0,
        lipPress: frame.lipPress * 0.45,
        labiodental: 0,
        soundSensitivity: frame.soundSensitivity ?? 1.0,
      };
      continue;
    }

    const phon = samplePhonemeAtIdx(idx);
    const phonJaw = samplePhonemeAtIdx(cl(idx + jawLead));
    const lipShape = phon.lipPress >= 0.6 ? phon : samplePhonemeAtIdx(cl(idx + lipLead));

    // Local +/-35ms acoustic stop-valley snapping for bilabial M/B/P closures
    let phonLipPress = phon.lipPress;
    let phonOpenness = phon.lipPress >= 0.6 ? phon.openness : phonJaw.openness;
    if (phonLipPress < 0.5 && frame.openness < 0.16 && frame.lipPress > 0.35) {
      let bestPress = 0;
      for (let d = 1; d <= valleyRadius; d++) {
        if (idx - d >= 0) {
          const candPrev = samplePhonemeAtIdx(idx - d);
          if (candPrev.lipPress >= 0.72 && candPrev.lipPress > bestPress) {
            bestPress = candPrev.lipPress;
          }
        }
        if (idx + d < frameCount) {
          const candNext = samplePhonemeAtIdx(idx + d);
          if (candNext.lipPress >= 0.72 && candNext.lipPress > bestPress) {
            bestPress = candNext.lipPress;
          }
        }
      }
      if (bestPress > 0) {
        phonLipPress = Math.max(phonLipPress, bestPress * 0.92);
        phonOpenness = Math.min(phonOpenness, 0.08);
      }
    }

    const phonLabio = phon.labiodental ?? 0;
    const phonSoundSens = phon.soundSensitivity ?? computePhonemeSoundSensitivity(phon);

    // Bilabial M/B/P must close lips cleanly even when adjacent vowel energy bleeds into RMS window
    const dipStrength =
      frame.openness < 0.44 ? 0.96 : frame.openness < 0.66 ? 0.78 : 0.36;
    const bilabialDip = 1 - phonLipPress * dipStrength;
    let blendedOpen = Math.min(1, frame.openness * bilabialDip);

    // Labiodental F/V: cleanly constrain jaw drop so lower lip tucks against upper incisors
    if (phonLabio > 0.42 && frame.openness < 0.68) {
      const targetLabioOpen = 0.12;
      const labioPull = Math.min(0.88, phonLabio * 0.9);
      blendedOpen = blendedOpen * (1 - labioPull) + targetLabioOpen * labioPull;
    } else if (phonLipPress < 0.25 && phonLabio < 0.25) {
      const loudnessScale = Math.min(1.18, blendedOpen / 0.54);
      const phonTarget = phonOpenness * loudnessScale;
      const stressGain = 0.94 + frame.stress * 0.14;
      blendedOpen = Math.min(1.06, (blendedOpen * 0.38 + phonTarget * 0.62) * stressGain);
    }

    // Strong key-viseme shape dominance (O/W rounded, wide vowels spread, vs acoustic heuristics)
    const phonShapeW = Math.max(
      0.78,
      Math.min(0.92, 0.82 + (frame.speechRate - 1.0) * 0.12)
    );
    const audioShapeW = 1 - phonShapeW;

    const effFade = Math.max(openFade, isStopValley ? 0.24 : 0);

    const hasHighTipTarget = phon.tongueLift >= 0.62 || (phon.tongueCurl ?? 0) >= 0.55;
    const openRelax = hasHighTipTarget
      ? blendedOpen > 0.80
        ? Math.max(0.88, 1 - (blendedOpen - 0.80) * 0.55)
        : 1
      : blendedOpen > 0.45
        ? Math.max(0.0, 1 - (blendedOpen - 0.45) * 2.1)
        : 1;
    const targetTongue = phon.tongueLift * openRelax;
    const targetCurl = (phon.tongueCurl ?? 0) * openRelax;
    const targetBlade = (phon.tongueBlade ?? 0) * (blendedOpen > 0.68 ? 0.52 : 1);
    const targetProt =
      (phon.tongueProtrusion ?? 0) * (blendedOpen > 0.18 && blendedOpen < 0.56 ? 1 : 0);

    const fusedLipPress = Math.max(
      frame.lipPress * 0.85,
      frame.openness < 0.6 ? phonLipPress : phonLipPress * 0.35
    );
    const fusedLabio =
      blendedOpen < 0.52
        ? Math.max(frame.labiodental * 0.65, phonLabio)
        : Math.max(frame.labiodental * 0.3, phonLabio * 0.35);

    const fusedSoundSens = Math.max(
      0.12,
      Math.min(
        1.45,
        phonSoundSens * 0.82 + (frame.soundSensitivity ?? 1.0) * 0.18
      )
    );

    const flowRoundScale =
      Math.max(0.76, Math.min(1.0, 1.04 - Math.max(0, frame.speechRate - 1.0) * 0.24)) *
      (0.84 + Math.min(1, frame.stress) * 0.16);

    rawFused[idx] = {
      ...frame,
      openness: blendedOpen,
      spread: frame.spread * audioShapeW + lipShape.spread * phonShapeW,
      roundness: Math.max(
        frame.roundness * audioShapeW + lipShape.roundness * phonShapeW * flowRoundScale,
        lipShape.roundness >= 0.8
          ? lipShape.roundness * 0.78 * effFade * flowRoundScale
          : 0
      ),
      tongueLift: (targetTongue * 0.97 + frame.tongueLift * 0.03) * effFade,
      tongueCurl: (targetCurl * 0.97 + frame.tongueCurl * 0.03) * effFade,
      tongueBlade: (targetBlade * 0.94 + frame.tongueBlade * 0.06) * effFade,
      tongueProtrusion: targetProt * effFade,
      lipPress: fusedLipPress,
      labiodental: fusedLabio,
      soundSensitivity: fusedSoundSens,
    };
  }

  // Post-fusion zero-phase speech-rate-adaptive temporal smoothing:
  // keeps consonant tongue placements (upper palate, retroflex curl, interdental bite) AND low-jaw troughs crisp without smearing.
  const n = rawFused.length;
  const lastN = n - 1;
  const updatedFrames: VisemeState[] = new Array(n);

  for (let i = 0; i < n; i++) {
    const frame = rawFused[i];
    const fM2 = rawFused[i >= 2 ? i - 2 : 0];
    const fM1 = rawFused[i >= 1 ? i - 1 : 0];
    const fP1 = rawFused[i + 1 <= lastN ? i + 1 : lastN];
    const fP2 = rawFused[i + 2 <= lastN ? i + 2 : lastN];

    const isFast = frame.speechRate > 1.18;
    const isSlow = frame.speechRate < 0.85;
    const w0 = isFast ? 0.58 : isSlow ? 0.4 : 0.48;
    const w1 = isFast ? 0.17 : isSlow ? 0.21 : 0.19;
    const w2 = isFast ? 0.04 : isSlow ? 0.09 : 0.07;

    const stopPreserve = frame.lipPress > 0.58;
    const openSmoothed = stopPreserve
      ? frame.openness
      : fM1.openness * (isFast ? 0.12 : 0.18) +
        frame.openness * (isFast ? 0.76 : 0.64) +
        fP1.openness * (isFast ? 0.12 : 0.18);

    const avgLift =
      fM2.tongueLift * w2 +
      fM1.tongueLift * w1 +
      frame.tongueLift * w0 +
      fP1.tongueLift * w1 +
      fP2.tongueLift * w2;
    const isLiftPeak = frame.tongueLift >= 0.68 && frame.tongueLift >= fM1.tongueLift && frame.tongueLift >= fP1.tongueLift;
    const isLiftTrough = frame.tongueLift <= 0.10 && frame.openness >= 0.40;
    const liftSmoothed = isLiftPeak
      ? Math.max(avgLift, frame.tongueLift * 0.96)
      : isLiftTrough
        ? Math.min(avgLift, frame.tongueLift * 1.15)
        : avgLift;

    const avgCurl =
      fM2.tongueCurl * w2 +
      fM1.tongueCurl * w1 +
      frame.tongueCurl * w0 +
      fP1.tongueCurl * w1 +
      fP2.tongueCurl * w2;
    const isCurlPeak = frame.tongueCurl >= 0.68 && frame.tongueCurl >= fM1.tongueCurl && frame.tongueCurl >= fP1.tongueCurl;
    const curlSmoothed = isCurlPeak ? Math.max(avgCurl, frame.tongueCurl * 0.96) : avgCurl;

    const soundSensSmoothed = stopPreserve
      ? frame.soundSensitivity ?? 1.0
      : (fM1.soundSensitivity ?? 1.0) * 0.16 +
        (frame.soundSensitivity ?? 1.0) * 0.68 +
        (fP1.soundSensitivity ?? 1.0) * 0.16;

    updatedFrames[i] = {
      ...frame,
      openness: openSmoothed,
      soundSensitivity: soundSensSmoothed,
      labiodental:
        fM1.labiodental * 0.2 + frame.labiodental * 0.6 + fP1.labiodental * 0.2,
      tongueLift: liftSmoothed,
      tongueCurl: curlSmoothed,
      tongueBlade:
        fM2.tongueBlade * w2 +
        fM1.tongueBlade * w1 +
        frame.tongueBlade * w0 +
        fP1.tongueBlade * w1 +
        fP2.tongueBlade * w2,
      tongueProtrusion:
        fM2.tongueProtrusion * 0.06 +
        fM1.tongueProtrusion * 0.2 +
        frame.tongueProtrusion * 0.48 +
        fP1.tongueProtrusion * 0.2 +
        fP2.tongueProtrusion * 0.06,
    };
  }

  return {
    ...timeline,
    frames: updatedFrames,
  };
}
