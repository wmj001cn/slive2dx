import { getFingerCurlsForPose } from './bodyRigEngine';
import type {
  FingerCurls,
  GestureIntent,
  GesturePoseState,
  HandPoseClass,
  Point2D,
} from '../types';

export interface GestureCue {
  text: string;
  intent: GestureIntent;
  label: string;
  startSec: number;
  endSec: number;
  weight: number;
}

export interface GestureSchedule {
  cues: GestureCue[];
  totalDurationSec: number;
}

export const INTENT_LABELS: Record<GestureIntent, string> = {
  greeting: 'Greeting · Open Wave',
  invitation: 'Invitation · Open Palm Forward',
  question: 'Question · Palm Up & Shrug',
  emphasis: 'Emphasis · Palm Press & Beat',
  thinking: 'Thinking · Chin-Touch Poise',
  gratitude: 'Warmth · Nod & Gather',
  negation: 'Negation · Palm Outward Wave',
  enumeration: 'Enumeration · Finger Counting',
  pointing: 'Reference · Index Pointing',
  'size-degree': 'Size / Degree · Bimanual Framing',
  excitement: 'Excitement · Dynamic Gesture',
  calm: 'Calm · Restrained Posture',
  neutral: 'Conversational · Natural Sway',
};

export function classifyClauseIntent(clause: string): GestureIntent {
  const lower = clause.toLowerCase().trim();
  if (!lower) return 'neutral';

  // Negation / refusal cues
  if (
    /\b(no|not|never|don't|cant|cannot|stop|refuse|impossible|wrong)\b/.test(lower) ||
    /(不|别|没|无|非|错|绝不|不可能|拒绝|停下)/.test(lower)
  ) {
    return 'negation';
  }

  // Enumeration / sequential cues
  if (
    /\b(first|second|third|one|two|three|finally|lastly|next|also)\b/.test(lower) ||
    /(首先|其次|第一|第二|第三|最后|另外|此外|接着)/.test(lower)
  ) {
    return 'enumeration';
  }

  // Size / degree / scale comparison cues
  if (
    /\b(huge|tiny|large|big|small|wide|tall|distance|scale|degree|range|compare|about this)\b/.test(
      lower
    ) ||
    /(很大|很小|巨大|范围|程度|尺寸|宽|高|长|距离|大概这么)/.test(lower)
  ) {
    return 'size-degree';
  }

  // Pointing / reference cues
  if (
    /\b(here|there|this|that|look|observe|point|see|notice)\b/.test(lower) ||
    /(这|那|看|这里|那里|指向|注意|观察)/.test(lower)
  ) {
    return 'pointing';
  }

  // Invitation / welcoming cues
  if (
    /\b(welcome|please|invite|join us|come in|feel free|have a seat)\b/.test(lower) ||
    /(欢迎|请进|邀请|请看|一起来|加入我们|不客气)/.test(lower)
  ) {
    return 'invitation';
  }

  // Question cues
  if (
    /[?？]$/.test(lower) ||
    /\b(what|how|why|who|when|where|which|could|would|can you|do you|are you|is it)\b/.test(
      lower
    ) ||
    /(吗|呢|什么|为什么|怎么|如何|是否|哪里|谁|几时)[？?！!。.]*$/.test(lower) ||
    /(什么|为什么|怎么|如何|是否)/.test(lower)
  ) {
    return 'question';
  }

  // Greeting cues
  if (
    /\b(hello|hi|hey|everyone|good morning|good afternoon|joining|nice to meet)\b/.test(
      lower
    ) ||
    /(你好|您好|大家好|各位|很高兴|哈喽|早上好|晚上好)/.test(lower)
  ) {
    return 'greeting';
  }

  // Gratitude / warmth / agreement cues
  if (
    /\b(thank|thanks|appreciate|agree|yes|happy|glad|love|wonderful|pleasure)\b/.test(
      lower
    ) ||
    /(谢谢|感谢|同意|好的|没问题|开心|高兴|喜欢|非常感谢|辛苦)/.test(lower)
  ) {
    return 'gratitude';
  }

  // Excitement / high energy cues
  if (
    /[!！]{2,}|[?？][!！]/.test(lower) ||
    /\b(amazing|awesome|incredible|fantastic|excited|wow|brilliant)\b/.test(lower) ||
    /(太棒|太震撼|绝佳|疯狂|超级|简直|太好)/.test(lower)
  ) {
    return 'excitement';
  }

  // Calm / serious statement cues
  if (
    /\b(calm|steady|observe|patient|stable|quiet|gentle|simply)\b/.test(lower) ||
    /(平静|平稳|安静|缓和|淡定|客观|简单来说)/.test(lower)
  ) {
    return 'calm';
  }

  // Emphasis / exclamation cues
  if (
    /[!！]$/.test(lower) ||
    /\b(must|important|key|definitely|absolutely|critical|best|perfect)\b/.test(
      lower
    ) ||
    /(必须|一定|重要|关键|非常|极致|完美|绝对|厉害|千万)/.test(lower)
  ) {
    return 'emphasis';
  }

  // Explanatory / thinking cues
  if (
    /\b(think|because|therefore|actually|however|for example|means|let me|consider)\b/.test(
      lower
    ) ||
    /(因为|所以|思考|认为|其实|比如|不过|解释|也就是说|让我想想)/.test(lower)
  ) {
    return 'thinking';
  }

  return 'neutral';
}

/**
 * Splits a Chinese/English script into clause-level gesture cues with duration weights.
 */
export function buildGestureSchedule(text: string): GestureSchedule {
  const clean = text.trim();
  if (!clean) {
    return { cues: [], totalDurationSec: 0 };
  }

  const rawClauses =
    clean.match(/[^,.;!?，。！？；;\n]+[,.;!?，。！？；;]*/g) || [clean];

  const cues: GestureCue[] = [];
  let cursor = 0;

  for (const raw of rawClauses) {
    const piece = raw.trim();
    if (!piece) continue;

    const cjkCount = (piece.match(/[\u4e00-\u9fff\u3400-\u4dbf]/g) || []).length;
    const latinWords = (
      piece.replace(/[\u4e00-\u9fff\u3400-\u4dbf]/g, ' ').match(/[A-Za-z0-9'’-]+/g) || []
    ).length;
    const estDur = Math.max(0.45, cjkCount * 0.24 + latinWords * 0.34);
    const intent = classifyClauseIntent(piece);

    cues.push({
      text: piece,
      intent,
      label: INTENT_LABELS[intent],
      startSec: cursor,
      endSec: cursor + estDur,
      weight: estDur,
    });
    cursor += estDur;
  }

  return {
    cues,
    totalDurationSec: cursor,
  };
}

interface PoseTarget {
  leanX: number;
  leanY: number;
  tiltRad: number;
  poseScale: number;
  leftShoulderLift: number;
  rightShoulderLift: number;
  leftArmAngle: number;
  rightArmAngle: number;
  waveAmp: number;
  waveSpeed: number;
  browLift: number;
  leftWristDelta: Point2D;
  rightWristDelta: Point2D;
  leftHandPose: HandPoseClass;
  rightHandPose: HandPoseClass;
  leftHandInFront: boolean;
  rightHandInFront: boolean;
  countDigit: number;
}

export function getTargetForIntent(
  intent: GestureIntent,
  localProgress01: number,
  timeSec: number,
  openness: number
): PoseTarget {
  const beat = openness * Math.sin(timeSec * 4.4);
  const microSway = Math.sin(timeSec * 1.9);
  // Smooth sentence-end natural retraction envelope: eases up smoothly and settles cleanly near end
  const settleEnv =
    localProgress01 > 0.84
      ? Math.max(0.22, 1 - ((localProgress01 - 0.84) / 0.16) * 0.78)
      : localProgress01 < 0.14
        ? 0.25 + (localProgress01 / 0.14) * 0.75
        : 1.0;

  switch (intent) {
    case 'greeting': {
      const wave = Math.sin(timeSec * 8.6);
      return {
        leanX: 3.5 * Math.sin(localProgress01 * Math.PI),
        leanY: -2.0 + beat * 2.2,
        tiltRad: 0.032 + 0.015 * microSway,
        poseScale: 1.015,
        leftShoulderLift: 3.0 * settleEnv,
        rightShoulderLift: 6.5 * settleEnv,
        leftArmAngle: (0.18 + 0.05 * beat) * settleEnv,
        rightArmAngle: (-0.42 + 0.16 * wave) * settleEnv,
        waveAmp: 0.22,
        waveSpeed: 8.6,
        browLift: 0.45,
        leftWristDelta: { x: -10 * settleEnv, y: -22 * settleEnv },
        rightWristDelta: { x: (26 + wave * 18) * settleEnv, y: -115 * settleEnv },
        leftHandPose: 'neutral',
        rightHandPose: 'waving',
        leftHandInFront: false,
        rightHandInFront: true,
        countDigit: 5,
      };
    }
    case 'invitation': {
      const openEnv = Math.sin(Math.min(1, localProgress01 * 1.1) * Math.PI * 0.85) * settleEnv;
      return {
        leanX: 2.0 * openEnv,
        leanY: -1.5,
        tiltRad: 0.024 * openEnv,
        poseScale: 1.018,
        leftShoulderLift: 4.0 * openEnv,
        rightShoulderLift: 5.5 * openEnv,
        leftArmAngle: 0.26 * openEnv,
        rightArmAngle: -0.34 * openEnv,
        waveAmp: 0.06,
        waveSpeed: 3.8,
        browLift: 0.42,
        leftWristDelta: { x: -34 * openEnv, y: -56 * openEnv },
        rightWristDelta: { x: 42 * openEnv, y: -64 * openEnv },
        leftHandPose: 'open-palm',
        rightHandPose: 'palm-up',
        leftHandInFront: true,
        rightHandInFront: true,
        countDigit: 5,
      };
    }
    case 'question': {
      const hold = Math.sin(Math.min(1, localProgress01 * 1.15) * Math.PI * 0.75) * settleEnv;
      return {
        leanX: -4.5 * hold,
        leanY: -1.5 + beat * 1.6,
        tiltRad: 0.068 * hold + 0.01 * microSway,
        poseScale: 1.012,
        leftShoulderLift: 6.5 * hold,
        rightShoulderLift: 8.0 * hold,
        leftArmAngle: 0.24 * hold + 0.04 * beat,
        rightArmAngle: -0.28 * hold - 0.05 * beat,
        waveAmp: 0.07,
        waveSpeed: 4.5,
        browLift: 0.82 * hold,
        leftWristDelta: { x: -32 * hold, y: -62 * hold },
        rightWristDelta: { x: 34 * hold, y: -68 * hold },
        leftHandPose: 'palm-up',
        rightHandPose: 'palm-up',
        leftHandInFront: true,
        rightHandInFront: true,
        countDigit: 5,
      };
    }
    case 'emphasis': {
      const pulse = (0.5 + 0.5 * Math.sin(localProgress01 * Math.PI)) * settleEnv;
      const beatArm = Math.max(0.25, openness) * (0.14 + 0.08 * Math.sin(timeSec * 6.8));
      return {
        leanX: 1.5 * microSway,
        leanY: 3.2 * pulse + openness * 3.8,
        tiltRad: -0.02 + 0.018 * beat,
        poseScale: 1.028 * (0.992 + 0.016 * pulse),
        leftShoulderLift: 4.0 * pulse,
        rightShoulderLift: 4.5 * pulse,
        leftArmAngle: (0.14 + beatArm) * settleEnv,
        rightArmAngle: (-0.18 - beatArm) * settleEnv,
        waveAmp: 0.11,
        waveSpeed: 6.8,
        browLift: 0.55 * Math.max(0.35, openness),
        leftWristDelta: { x: 18 * pulse, y: (-44 + beat * 18) * settleEnv },
        rightWristDelta: { x: -20 * pulse, y: (-48 + beat * 20) * settleEnv },
        leftHandPose: 'fist',
        rightHandPose: 'fist',
        leftHandInFront: true,
        rightHandInFront: true,
        countDigit: 0,
      };
    }
    case 'thinking': {
      const sweep = Math.sin(timeSec * 2.8);
      return {
        leanX: 5.0 * settleEnv,
        leanY: -1.0 + beat * 1.4,
        tiltRad: (-0.048 + 0.012 * sweep) * settleEnv,
        poseScale: 1.008,
        leftShoulderLift: 1.5 * settleEnv,
        rightShoulderLift: 5.5 * settleEnv,
        leftArmAngle: 0.05 * settleEnv,
        rightArmAngle: (-0.28 + 0.06 * sweep) * settleEnv,
        waveAmp: 0.05,
        waveSpeed: 2.8,
        browLift: 0.25,
        leftWristDelta: { x: 6 * settleEnv, y: -12 * settleEnv },
        // Right hand raises inward toward chin
        rightWristDelta: { x: -58 * settleEnv, y: (-135 + sweep * 6) * settleEnv },
        leftHandPose: 'neutral',
        rightHandPose: 'chin-touch',
        leftHandInFront: false,
        rightHandInFront: true,
        countDigit: 2,
      };
    }
    case 'gratitude': {
      const nod = Math.sin(Math.min(1, localProgress01 * 1.2) * Math.PI) * settleEnv;
      return {
        leanX: 0,
        leanY: 5.2 * nod + openness * 2.0,
        tiltRad: 0.028 * nod,
        poseScale: 1.022,
        leftShoulderLift: 2.5 * nod,
        rightShoulderLift: 2.5 * nod,
        leftArmAngle: -0.14 * nod,
        rightArmAngle: 0.14 * nod,
        waveAmp: 0.04,
        waveSpeed: 3.0,
        browLift: 0.35,
        leftWristDelta: { x: 34 * nod, y: -52 * nod },
        rightWristDelta: { x: -34 * nod, y: -54 * nod },
        leftHandPose: 'open-palm',
        rightHandPose: 'open-palm',
        leftHandInFront: true,
        rightHandInFront: true,
        countDigit: 5,
      };
    }
    case 'negation': {
      const waveOut = Math.sin(timeSec * 6.4);
      return {
        leanX: -2.0 * settleEnv,
        leanY: 1.5,
        tiltRad: -0.035 * settleEnv,
        poseScale: 1.01,
        leftShoulderLift: 4.5 * settleEnv,
        rightShoulderLift: 6.0 * settleEnv,
        leftArmAngle: 0.12 * settleEnv,
        rightArmAngle: (-0.34 + 0.14 * waveOut) * settleEnv,
        waveAmp: 0.18,
        waveSpeed: 6.4,
        browLift: -0.35,
        leftWristDelta: { x: -14 * settleEnv, y: -24 * settleEnv },
        rightWristDelta: { x: (24 + waveOut * 22) * settleEnv, y: -88 * settleEnv },
        leftHandPose: 'neutral',
        rightHandPose: 'waving',
        leftHandInFront: true,
        rightHandInFront: true,
        countDigit: 5,
      };
    }
    case 'enumeration': {
      const countCycle = Math.sin(localProgress01 * Math.PI * 3);
      const digit = 1 + Math.min(2, Math.floor(localProgress01 * 3));
      return {
        leanX: 1.0,
        leanY: -0.5,
        tiltRad: 0.012,
        poseScale: 1.015,
        leftShoulderLift: 4.0 * settleEnv,
        rightShoulderLift: 5.5 * settleEnv,
        leftArmAngle: 0.1 * settleEnv,
        rightArmAngle: (-0.28 + 0.06 * countCycle) * settleEnv,
        waveAmp: 0.07,
        waveSpeed: 5.0,
        browLift: 0.3,
        leftWristDelta: { x: -12 * settleEnv, y: -32 * settleEnv },
        rightWristDelta: { x: -14 * settleEnv, y: (-96 + countCycle * 8) * settleEnv },
        leftHandPose: 'neutral',
        rightHandPose: 'counting',
        leftHandInFront: true,
        rightHandInFront: true,
        countDigit: digit,
      };
    }
    case 'pointing': {
      return {
        leanX: 3.0 * settleEnv,
        leanY: -1.0,
        tiltRad: -0.022 * settleEnv,
        poseScale: 1.02,
        leftShoulderLift: 2.0 * settleEnv,
        rightShoulderLift: 7.5 * settleEnv,
        leftArmAngle: 0.08 * settleEnv,
        rightArmAngle: -0.44 * settleEnv,
        waveAmp: 0.03,
        waveSpeed: 2.0,
        browLift: 0.4,
        leftWristDelta: { x: -10 * settleEnv, y: -18 * settleEnv },
        rightWristDelta: { x: 48 * settleEnv, y: -98 * settleEnv },
        leftHandPose: 'neutral',
        rightHandPose: 'pointing',
        leftHandInFront: false,
        rightHandInFront: true,
        countDigit: 1,
      };
    }
    case 'size-degree': {
      const spanOsc = 0.78 + 0.22 * Math.sin(timeSec * 3.4);
      const sEnv = settleEnv * spanOsc;
      return {
        leanX: 0,
        leanY: -0.8,
        tiltRad: 0.015 * microSway,
        poseScale: 1.018,
        leftShoulderLift: 5.0 * sEnv,
        rightShoulderLift: 5.0 * sEnv,
        leftArmAngle: 0.22 * sEnv,
        rightArmAngle: -0.22 * sEnv,
        waveAmp: 0.05,
        waveSpeed: 3.4,
        browLift: 0.48,
        leftWristDelta: { x: -56 * sEnv, y: -74 * settleEnv },
        rightWristDelta: { x: 56 * sEnv, y: -74 * settleEnv },
        leftHandPose: 'open-palm',
        rightHandPose: 'open-palm',
        leftHandInFront: true,
        rightHandInFront: true,
        countDigit: 5,
      };
    }
    case 'excitement': {
      const bounce = Math.sin(timeSec * 9.2);
      return {
        leanX: 4.0 * Math.sin(timeSec * 2.2),
        leanY: -3.5 + bounce * 1.5,
        tiltRad: 0.04 * bounce,
        poseScale: 1.035,
        leftShoulderLift: 6.0 * settleEnv,
        rightShoulderLift: 7.5 * settleEnv,
        leftArmAngle: 0.3 * settleEnv,
        rightArmAngle: (-0.45 + 0.18 * bounce) * settleEnv,
        waveAmp: 0.26,
        waveSpeed: 9.2,
        browLift: 0.75,
        leftWristDelta: { x: -38 * settleEnv, y: (-92 + bounce * 12) * settleEnv },
        rightWristDelta: { x: 38 * settleEnv, y: (-102 - bounce * 12) * settleEnv },
        leftHandPose: 'open-palm',
        rightHandPose: 'open-palm',
        leftHandInFront: true,
        rightHandInFront: true,
        countDigit: 5,
      };
    }
    case 'calm': {
      const slowSway = Math.sin(timeSec * 0.74) + 0.42 * Math.sin(timeSec * 1.29 + 0.9);
      const breathRise = Math.sin(timeSec * 1.42);
      return {
        leanX: 4.8 * slowSway,
        leanY: 1.4 * breathRise,
        tiltRad: 0.017 * Math.sin(timeSec * 0.68 + 0.4) + 0.007 * Math.cos(timeSec * 1.22),
        poseScale: 1.003 + 0.003 * breathRise,
        leftShoulderLift: 1.1 + 0.7 * breathRise,
        rightShoulderLift: 1.1 + 0.7 * breathRise,
        leftArmAngle: 0.03 + 0.018 * slowSway,
        rightArmAngle: -0.03 + 0.018 * slowSway,
        waveAmp: 0.025,
        waveSpeed: 1.5,
        browLift: 0.04 * Math.sin(timeSec * 0.7),
        leftWristDelta: { x: -4 + slowSway * 2.5, y: -8 + breathRise * 2.5 },
        rightWristDelta: { x: 4 + slowSway * 2.5, y: -8 + breathRise * 2.5 },
        leftHandPose: 'neutral',
        rightHandPose: 'neutral',
        leftHandInFront: false,
        rightHandInFront: false,
        countDigit: 5,
      };
    }
    default: {
      const speechSway = Math.sin(timeSec * 1.15) + 0.45 * Math.sin(timeSec * 1.95 + 0.7);
      return {
        leanX: 4.8 * speechSway,
        leanY: beat * 2.6 + Math.sin(timeSec * 1.45) * 1.2,
        tiltRad: 0.021 * speechSway + 0.013 * beat,
        poseScale: 1.007 + openness * 0.012,
        leftShoulderLift: 2.6 * openness + 0.8 * Math.sin(timeSec * 1.3),
        rightShoulderLift: 3.0 * openness + 0.8 * Math.cos(timeSec * 1.3),
        leftArmAngle: 0.07 + 0.09 * openness + 0.045 * Math.sin(timeSec * 3.1),
        rightArmAngle: -0.08 - 0.11 * openness - 0.055 * Math.cos(timeSec * 3.5),
        waveAmp: 0.06 + openness * 0.07,
        waveSpeed: 4.2,
        browLift: 0.2 * openness,
        leftWristDelta: { x: -13 * openness + speechSway * 3, y: -23 * openness },
        rightWristDelta: { x: 15 * openness + speechSway * 3, y: -27 * openness },
        leftHandPose: 'open-palm',
        rightHandPose: 'open-palm',
        leftHandInFront: true,
        rightHandInFront: true,
        countDigit: 5,
      };
    }
  }
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpCurls(a: FingerCurls, b: FingerCurls, t: number): FingerCurls {
  return {
    thumb: lerp(a.thumb, b.thumb, t),
    index: lerp(a.index, b.index, t),
    middle: lerp(a.middle, b.middle, t),
    ring: lerp(a.ring, b.ring, t),
    pinky: lerp(a.pinky, b.pinky, t),
  };
}

export function sampleGesturePoseFromSchedule(
  schedule: GestureSchedule,
  progress01: number,
  openness: number,
  timeSec: number,
  intensity = 1.0
): GesturePoseState {
  if (!schedule || schedule.cues.length === 0 || schedule.totalDurationSec <= 0) {
    return sampleLiveGesturePose(openness, 0, 0, 0, timeSec, intensity);
  }

  const targetSec =
    Math.max(0, Math.min(0.9999, progress01)) * schedule.totalDurationSec;

  let cueIdx = schedule.cues.length - 1;
  for (let i = 0; i < schedule.cues.length; i++) {
    if (targetSec <= schedule.cues[i].endSec) {
      cueIdx = i;
      break;
    }
  }

  const cue = schedule.cues[cueIdx];
  const cueDur = Math.max(0.1, cue.endSec - cue.startSec);
  const localProgress = Math.max(
    0,
    Math.min(1, (targetSec - cue.startSec) / cueDur)
  );

  const currTarget = getTargetForIntent(
    cue.intent,
    localProgress,
    timeSec,
    openness
  );

  let blended = currTarget;
  let leftCurls = getFingerCurlsForPose(currTarget.leftHandPose, currTarget.countDigit);
  let rightCurls = getFingerCurlsForPose(currTarget.rightHandPose, currTarget.countDigit);

  if (cueIdx < schedule.cues.length - 1 && localProgress > 0.72) {
    const nextCue = schedule.cues[cueIdx + 1];
    const nextTarget = getTargetForIntent(nextCue.intent, 0, timeSec, openness);
    const rawT = (localProgress - 0.72) / 0.28;
    const smoothT = rawT * rawT * (3 - 2 * rawT);
    blended = {
      leanX: lerp(currTarget.leanX, nextTarget.leanX, smoothT),
      leanY: lerp(currTarget.leanY, nextTarget.leanY, smoothT),
      tiltRad: lerp(currTarget.tiltRad, nextTarget.tiltRad, smoothT),
      poseScale: lerp(currTarget.poseScale, nextTarget.poseScale, smoothT),
      leftShoulderLift: lerp(currTarget.leftShoulderLift, nextTarget.leftShoulderLift, smoothT),
      rightShoulderLift: lerp(currTarget.rightShoulderLift, nextTarget.rightShoulderLift, smoothT),
      leftArmAngle: lerp(currTarget.leftArmAngle, nextTarget.leftArmAngle, smoothT),
      rightArmAngle: lerp(currTarget.rightArmAngle, nextTarget.rightArmAngle, smoothT),
      waveAmp: lerp(currTarget.waveAmp, nextTarget.waveAmp, smoothT),
      waveSpeed: lerp(currTarget.waveSpeed, nextTarget.waveSpeed, smoothT),
      browLift: lerp(currTarget.browLift, nextTarget.browLift, smoothT),
      leftWristDelta: {
        x: lerp(currTarget.leftWristDelta.x, nextTarget.leftWristDelta.x, smoothT),
        y: lerp(currTarget.leftWristDelta.y, nextTarget.leftWristDelta.y, smoothT),
      },
      rightWristDelta: {
        x: lerp(currTarget.rightWristDelta.x, nextTarget.rightWristDelta.x, smoothT),
        y: lerp(currTarget.rightWristDelta.y, nextTarget.rightWristDelta.y, smoothT),
      },
      leftHandPose: smoothT > 0.5 ? nextTarget.leftHandPose : currTarget.leftHandPose,
      rightHandPose: smoothT > 0.5 ? nextTarget.rightHandPose : currTarget.rightHandPose,
      leftHandInFront: smoothT > 0.5 ? nextTarget.leftHandInFront : currTarget.leftHandInFront,
      rightHandInFront: smoothT > 0.5 ? nextTarget.rightHandInFront : currTarget.rightHandInFront,
      countDigit: smoothT > 0.5 ? nextTarget.countDigit : currTarget.countDigit,
    };
    leftCurls = lerpCurls(
      leftCurls,
      getFingerCurlsForPose(nextTarget.leftHandPose, nextTarget.countDigit),
      smoothT
    );
    rightCurls = lerpCurls(
      rightCurls,
      getFingerCurlsForPose(nextTarget.rightHandPose, nextTarget.countDigit),
      smoothT
    );
  }

  const gain = Math.max(0, Math.min(1.8, intensity));
  return {
    intent: cue.intent,
    label: cue.label,
    leanX: blended.leanX * gain,
    leanY: blended.leanY * gain,
    tiltRad: blended.tiltRad * gain,
    poseScale: 1 + (blended.poseScale - 1) * gain,
    leftShoulderLift: blended.leftShoulderLift * gain,
    rightShoulderLift: blended.rightShoulderLift * gain,
    leftArmAngle: blended.leftArmAngle * gain,
    rightArmAngle: blended.rightArmAngle * gain,
    handWavePhase: Math.sin(timeSec * blended.waveSpeed) * blended.waveAmp * gain,
    browLift: blended.browLift * gain,
    leftWristDelta: {
      x: blended.leftWristDelta.x * gain,
      y: blended.leftWristDelta.y * gain,
    },
    rightWristDelta: {
      x: blended.rightWristDelta.x * gain,
      y: blended.rightWristDelta.y * gain,
    },
    leftHandPose: blended.leftHandPose,
    rightHandPose: blended.rightHandPose,
    leftFingerCurls: leftCurls,
    rightFingerCurls: rightCurls,
    leftHandInFront: blended.leftHandInFront,
    rightHandInFront: blended.rightHandInFront,
    countDigit: blended.countDigit,
  };
}

export function sampleLiveGesturePose(
  openness: number,
  spread: number,
  roundness: number,
  peakHz: number,
  timeSec: number,
  intensity = 1.0,
  manualIntentOverride?: GestureIntent | null
): GesturePoseState {
  const gain = Math.max(0, Math.min(1.8, intensity));
  let intent: GestureIntent = manualIntentOverride ?? 'neutral';
  if (!manualIntentOverride) {
    if (openness > 0.58) {
      intent = 'emphasis';
    } else if (peakHz > 1750 && openness > 0.16 && spread > 0.12) {
      intent = 'question';
    } else if (roundness > 0.48 && openness > 0.14) {
      intent = 'thinking';
    } else if (openness < 0.05) {
      intent = 'calm';
    }
  }

  const target = getTargetForIntent(intent, (timeSec * 0.45) % 1, timeSec, openness);
  const activeScale = manualIntentOverride
    ? 1.0
    : openness > 0.04
      ? 1
      : 0.45;
  const swayScale = manualIntentOverride
    ? 1.0
    : openness > 0.04
      ? 1
      : 0.78;

  return {
    intent,
    label: INTENT_LABELS[intent],
    leanX: target.leanX * gain * swayScale,
    leanY: target.leanY * gain * swayScale,
    tiltRad: target.tiltRad * gain * swayScale,
    poseScale: 1 + (target.poseScale - 1) * gain * swayScale,
    leftShoulderLift: target.leftShoulderLift * gain * activeScale,
    rightShoulderLift: target.rightShoulderLift * gain * activeScale,
    leftArmAngle: target.leftArmAngle * gain * activeScale,
    rightArmAngle: target.rightArmAngle * gain * activeScale,
    handWavePhase:
      Math.sin(timeSec * target.waveSpeed) * target.waveAmp * gain * activeScale,
    browLift: target.browLift * gain * activeScale,
    leftWristDelta: {
      x: target.leftWristDelta.x * gain * activeScale,
      y: target.leftWristDelta.y * gain * activeScale,
    },
    rightWristDelta: {
      x: target.rightWristDelta.x * gain * activeScale,
      y: target.rightWristDelta.y * gain * activeScale,
    },
    leftHandPose: target.leftHandPose,
    rightHandPose: target.rightHandPose,
    leftFingerCurls: getFingerCurlsForPose(target.leftHandPose, target.countDigit),
    rightFingerCurls: getFingerCurlsForPose(target.rightHandPose, target.countDigit),
    leftHandInFront: target.leftHandInFront,
    rightHandInFront: target.rightHandInFront,
    countDigit: target.countDigit,
  };
}
