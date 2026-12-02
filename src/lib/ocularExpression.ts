import type {
  AvatarExpression,
  EmotionOcularConfigMap,
  EmotionOcularMapping,
  EyeState,
  GestureIntent,
  GesturePoseState,
} from '../types';

export interface EmotionEyeProfile {
  /** Base horizontal gaze [-0.6, 0.6], + = viewer right */
  x: number;
  /** Base vertical gaze [-0.45, 0.45], + = UP, - = DOWN */
  y: number;
  /** Target pupil scale [0.85, 1.20] */
  pupil: number;
  /** Saccade amplitude in normalized eyeball units */
  saccade: number;
  /** Minimum saccade interval (seconds, >= 0.4s) */
  saccadeMinSec: number;
  /** Maximum saccade interval (seconds) */
  saccadeMaxSec: number;
  /** Average blink cadence (seconds) */
  blinkPeriodSec: number;
  /** Average blink duration (seconds) */
  blinkDurSec: number;
  /** Upper eyelid aperture offset (-0.72..0.28) */
  upperLidOpen: number;
  /** Lower eyelid raise (0..0.48) */
  lowerLidRaise: number;
  /** Smiling eye / Duchenne crescent weight (0..1) */
  eyeSmile: number;
  /** Outer periocular squint (0..1) */
  outerSquint: number;
  /** Camera / listener fixation tendency (0..1) */
  camBias: number;
  /** Sparse crisp saccades (angry) vs slow drift (sad/bored) */
  sharpSaccade?: boolean;
  /** Large initial saccade then brief freeze (surprise/shocked) */
  surpriseLock?: boolean;
}

export const EMOTION_EYE_PROFILES: Record<AvatarExpression, EmotionEyeProfile> = {
  neutral: {
    x: 0.0,
    y: 0.0,
    pupil: 1.0,
    saccade: 0.08,
    saccadeMinSec: 0.9,
    saccadeMaxSec: 1.8,
    blinkPeriodSec: 4.0,
    blinkDurSec: 0.228,
    upperLidOpen: -0.045,
    lowerLidRaise: 0.02,
    eyeSmile: 0.0,
    outerSquint: 0.0,
    camBias: 0.62,
  },
  happy: {
    x: 0.0,
    y: 0.15,
    pupil: 1.08,
    saccade: 0.12,
    saccadeMinSec: 0.65,
    saccadeMaxSec: 1.45,
    blinkPeriodSec: 3.4,
    blinkDurSec: 0.21,
    upperLidOpen: -0.04,
    lowerLidRaise: 0.28,
    eyeSmile: 0.72,
    outerSquint: 0.52,
    camBias: 0.74,
  },
  joy: {
    x: 0.0,
    y: 0.17,
    pupil: 1.1,
    saccade: 0.13,
    saccadeMinSec: 0.6,
    saccadeMaxSec: 1.35,
    blinkPeriodSec: 3.2,
    blinkDurSec: 0.21,
    upperLidOpen: -0.06,
    lowerLidRaise: 0.34,
    eyeSmile: 0.85,
    outerSquint: 0.66,
    camBias: 0.76,
  },
  excited: {
    x: 0.0,
    y: 0.12,
    pupil: 1.14,
    saccade: 0.14,
    saccadeMinSec: 0.44,
    saccadeMaxSec: 0.98,
    blinkPeriodSec: 3.1,
    blinkDurSec: 0.2,
    upperLidOpen: 0.12,
    lowerLidRaise: 0.2,
    eyeSmile: 0.46,
    outerSquint: 0.38,
    camBias: 0.8,
  },
  energy: {
    x: 0.0,
    y: 0.12,
    pupil: 1.12,
    saccade: 0.13,
    saccadeMinSec: 0.46,
    saccadeMaxSec: 1.05,
    blinkPeriodSec: 3.3,
    blinkDurSec: 0.2,
    upperLidOpen: 0.1,
    lowerLidRaise: 0.18,
    eyeSmile: 0.4,
    outerSquint: 0.34,
    camBias: 0.78,
  },
  sad: {
    x: 0.05,
    y: -0.25,
    pupil: 0.95,
    saccade: 0.04,
    saccadeMinSec: 1.6,
    saccadeMaxSec: 3.0,
    blinkPeriodSec: 6.5,
    blinkDurSec: 0.46,
    upperLidOpen: -0.38,
    lowerLidRaise: 0.14,
    eyeSmile: 0.0,
    outerSquint: 0.18,
    camBias: 0.22,
  },
  angry: {
    x: 0.0,
    y: -0.05,
    pupil: 0.9,
    saccade: 0.05,
    saccadeMinSec: 1.35,
    saccadeMaxSec: 2.35,
    blinkPeriodSec: 5.0,
    blinkDurSec: 0.19,
    upperLidOpen: -0.36,
    lowerLidRaise: 0.26,
    eyeSmile: 0.0,
    outerSquint: 0.42,
    camBias: 0.92,
    sharpSaccade: true,
  },
  surprise: {
    x: 0.0,
    y: 0.1,
    pupil: 1.15,
    saccade: 0.18,
    saccadeMinSec: 1.35,
    saccadeMaxSec: 2.45,
    blinkPeriodSec: 7.0,
    blinkDurSec: 0.18,
    upperLidOpen: 0.22,
    lowerLidRaise: 0.0,
    eyeSmile: 0.0,
    outerSquint: 0.0,
    camBias: 0.78,
    surpriseLock: true,
  },
  shocked: {
    x: 0.0,
    y: 0.11,
    pupil: 1.19,
    saccade: 0.18,
    saccadeMinSec: 1.45,
    saccadeMaxSec: 2.6,
    blinkPeriodSec: 7.4,
    blinkDurSec: 0.18,
    upperLidOpen: 0.26,
    lowerLidRaise: 0.0,
    eyeSmile: 0.0,
    outerSquint: 0.0,
    camBias: 0.82,
    surpriseLock: true,
  },
  shy: {
    x: -0.25,
    y: -0.15,
    pupil: 0.98,
    saccade: 0.15,
    saccadeMinSec: 0.5,
    saccadeMaxSec: 1.1,
    blinkPeriodSec: 3.3,
    blinkDurSec: 0.23,
    upperLidOpen: -0.22,
    lowerLidRaise: 0.18,
    eyeSmile: 0.28,
    outerSquint: 0.24,
    camBias: 0.36,
  },
  thoughtful: {
    x: 0.3,
    y: 0.25,
    pupil: 1.0,
    saccade: 0.06,
    saccadeMinSec: 1.25,
    saccadeMaxSec: 2.25,
    blinkPeriodSec: 4.5,
    blinkDurSec: 0.24,
    upperLidOpen: -0.24,
    lowerLidRaise: 0.16,
    eyeSmile: 0.0,
    outerSquint: 0.22,
    camBias: 0.24,
  },
  bored: {
    x: 0.04,
    y: -0.2,
    pupil: 0.96,
    saccade: 0.035,
    saccadeMinSec: 2.1,
    saccadeMaxSec: 3.6,
    blinkPeriodSec: 5.8,
    blinkDurSec: 0.54,
    upperLidOpen: -0.4,
    lowerLidRaise: 0.14,
    eyeSmile: 0.0,
    outerSquint: 0.12,
    camBias: 0.28,
  },
  fatigued: {
    x: 0.02,
    y: -0.16,
    pupil: 0.95,
    saccade: 0.035,
    saccadeMinSec: 2.0,
    saccadeMaxSec: 3.4,
    blinkPeriodSec: 5.6,
    blinkDurSec: 0.56,
    upperLidOpen: -0.38,
    lowerLidRaise: 0.14,
    eyeSmile: 0.0,
    outerSquint: 0.12,
    camBias: 0.3,
  },
  trust: {
    x: 0.0,
    y: 0.02,
    pupil: 1.07,
    saccade: 0.05,
    saccadeMinSec: 1.2,
    saccadeMaxSec: 2.2,
    blinkPeriodSec: 4.2,
    blinkDurSec: 0.72,
    upperLidOpen: -0.09,
    lowerLidRaise: 0.12,
    eyeSmile: 0.34,
    outerSquint: 0.22,
    camBias: 0.88,
  },
  anxious: {
    x: -0.08,
    y: 0.03,
    pupil: 1.11,
    saccade: 0.15,
    saccadeMinSec: 0.45,
    saccadeMaxSec: 0.95,
    blinkPeriodSec: 1.3,
    blinkDurSec: 0.175,
    upperLidOpen: 0.09,
    lowerLidRaise: 0.06,
    eyeSmile: 0.0,
    outerSquint: 0.1,
    camBias: 0.45,
    sharpSaccade: true,
  },
  ashamed: {
    x: -0.24,
    y: -0.22,
    pupil: 0.96,
    saccade: 0.09,
    saccadeMinSec: 0.85,
    saccadeMaxSec: 1.65,
    blinkPeriodSec: 3.2,
    blinkDurSec: 0.68,
    upperLidOpen: -0.32,
    lowerLidRaise: 0.16,
    eyeSmile: 0.0,
    outerSquint: 0.18,
    camBias: 0.18,
  },
  amused: {
    x: 0.1,
    y: 0.08,
    pupil: 1.08,
    saccade: 0.11,
    saccadeMinSec: 0.7,
    saccadeMaxSec: 1.45,
    blinkPeriodSec: 3.6,
    blinkDurSec: 0.22,
    upperLidOpen: -0.16,
    lowerLidRaise: 0.36,
    eyeSmile: 0.78,
    outerSquint: 0.72,
    camBias: 0.65,
  },
  curious: {
    x: -0.14,
    y: 0.1,
    pupil: 1.11,
    saccade: 0.1,
    saccadeMinSec: 0.8,
    saccadeMaxSec: 1.6,
    blinkPeriodSec: 4.3,
    blinkDurSec: 0.21,
    upperLidOpen: 0.11,
    lowerLidRaise: 0.05,
    eyeSmile: 0.08,
    outerSquint: 0.12,
    camBias: 0.62,
  },
  confident: {
    x: 0.0,
    y: 0.03,
    pupil: 0.95,
    saccade: 0.07,
    saccadeMinSec: 1.1,
    saccadeMaxSec: 2.0,
    blinkPeriodSec: 4.4,
    blinkDurSec: 0.22,
    upperLidOpen: -0.22,
    lowerLidRaise: 0.2,
    eyeSmile: 0.2,
    outerSquint: 0.34,
    camBias: 0.82,
  },
  suspicious: {
    x: 0.16,
    y: 0.02,
    pupil: 0.88,
    saccade: 0.06,
    saccadeMinSec: 1.15,
    saccadeMaxSec: 2.1,
    blinkPeriodSec: 4.35,
    blinkDurSec: 0.21,
    upperLidOpen: -0.34,
    lowerLidRaise: 0.36,
    eyeSmile: 0.0,
    outerSquint: 0.7,
    camBias: 0.7,
    sharpSaccade: true,
  },
  skeptical: {
    x: 0.18,
    y: 0.04,
    pupil: 0.9,
    saccade: 0.07,
    saccadeMinSec: 1.05,
    saccadeMaxSec: 1.95,
    blinkPeriodSec: 4.35,
    blinkDurSec: 0.22,
    upperLidOpen: -0.4,
    lowerLidRaise: 0.28,
    eyeSmile: 0.0,
    outerSquint: 0.48,
    camBias: 0.64,
    sharpSaccade: true,
  },
  sarcastic: {
    x: 0.18,
    y: 0.05,
    pupil: 0.92,
    saccade: 0.08,
    saccadeMinSec: 1.0,
    saccadeMaxSec: 1.85,
    blinkPeriodSec: 4.1,
    blinkDurSec: 0.23,
    upperLidOpen: -0.42,
    lowerLidRaise: 0.24,
    eyeSmile: 0.12,
    outerSquint: 0.42,
    camBias: 0.58,
  },
  confused: {
    x: -0.15,
    y: 0.08,
    pupil: 0.96,
    saccade: 0.1,
    saccadeMinSec: 0.8,
    saccadeMaxSec: 1.6,
    blinkPeriodSec: 3.8,
    blinkDurSec: 0.22,
    upperLidOpen: -0.15,
    lowerLidRaise: 0.18,
    eyeSmile: 0.0,
    outerSquint: 0.25,
    camBias: 0.6,
  },
  playful: {
    x: 0.1,
    y: 0.12,
    pupil: 1.1,
    saccade: 0.15,
    saccadeMinSec: 0.5,
    saccadeMaxSec: 1.2,
    blinkPeriodSec: 3.0,
    blinkDurSec: 0.2,
    upperLidOpen: 0.05,
    lowerLidRaise: 0.22,
    eyeSmile: 0.65,
    outerSquint: 0.4,
    camBias: 0.75,
  },
};

export interface OcularFrameState {
  eyeState: EyeState;
  /** Live2D/Spine standard normalized eyeball X [-0.6, 0.6], + = viewer right */
  eyeBallX: number;
  /** Live2D/Spine standard normalized eyeball Y [-0.45, 0.45], + = UP, - = DOWN */
  eyeBallY: number;
  /** Synchronized horizontal gaze [-0.6, 0.6] (mirrors eyeBallX) */
  gazeXNorm: number;
  /** Canvas-Y-down normalized gaze [-0.45, 0.45] (mirrors -eyeBallY for renderer) */
  gazeYNorm: number;
  /** Corneal specular highlight horizontal offset */
  highlightX: number;
  /** Corneal specular highlight vertical offset */
  highlightY: number;
  saccadeX: number;
  saccadeY: number;
  eyeLOpen: number;
  eyeROpen: number;
  eyeLSmile: number;
  eyeRSmile: number;
  browLY: number;
  browRY: number;
  gazeAversion?: number;
  blinkLeft: number;
  blinkRight: number;
  upperLidOpen: number;
  upperLidOpenLeft?: number;
  upperLidOpenRight?: number;
  lowerLidRaise: number;
  lowerLidRaiseLeft?: number;
  lowerLidRaiseRight?: number;
  outerSquint: number;
  innerBrowLeft: number;
  innerBrowRight: number;
  browPeakLeft: number;
  browPeakRight: number;
  browTailLeft: number;
  browTailRight: number;
  browFurrow: number;
  browTension?: number;
  glabellaCrease: number;
  foreheadCrease: number;
  beatActive?: boolean;
  headOffsetX: number;
  headOffsetY: number;
  headTiltRad: number;
  headYaw: number;
  headPitch: number;
  AngleX: number;
  AngleY: number;
  microSaccadeX?: number;
  microSaccadeY?: number;
  isMicroSaccade?: boolean;
  pupilScale?: number;
  catchlightBoost?: number;
  irisSparkle?: number;
  tearGlisten?: number;
  upperLidShadow?: number;
  irisScale?: number;
  squint?: number;
  emotionClosure?: number;
  browLidCoupling?: number;
  blinkCD?: number;
  mouseTargetPx?: { x: number; y: number } | null;
  mouseMix?: number;
  _emotion?: AvatarExpression;
  _speaking?: boolean;
  _pauseMs?: number;
  _emphasis?: boolean;
  _speechRate?: number;
  _loudness01?: number;
}

export const EYE_GEOMETRY_RATIOS = {
  defaultAnchorRadiusNorm: 0.06,
  irisRatio: 0.52,
  pupilRatio: 0.42,
  highlightRatio: 0.16,
} as const;

export function approach(cur: number, tgt: number, k: number, dt: number): number {
  const step = 1 - Math.exp(-Math.max(0, k) * Math.max(0, dt));
  return cur + (tgt - cur) * step;
}

export interface EyeAnchorNormalized {
  x: number;
  y: number;
  r: number;
  irisScale?: number;
}

export interface BuiltEyeGeometry {
  side: 'left' | 'right';
  cx: number;
  cy: number;
  r: number;
  irisR: number;
  pupilR: number;
  highlightR: number;
  maxOffset: number;
  offsetX: number;
  offsetY: number;
  highlightX: number;
  highlightY: number;
  squint: number;
  lidScaleY: number;
  blink: number;
  irisScale: number;
}

export interface BuildEyesInput {
  leftAnchor: EyeAnchorNormalized;
  rightAnchor: EyeAnchorNormalized;
  width: number;
  height: number;
  lookX?: number;
  lookY?: number;
  leftLookX?: number;
  leftLookY?: number;
  rightLookX?: number;
  rightLookY?: number;
  irisScale?: number;
  pupilScale?: number;
  squint?: number;
  blinkLeft?: number;
  blinkRight?: number;
}

export function createEmptyBuiltEyeGeometry(side: 'left' | 'right'): BuiltEyeGeometry {
  return {
    side,
    cx: 0,
    cy: 0,
    r: 10,
    irisR: 4.5,
    pupilR: 2,
    highlightR: 1,
    maxOffset: 5,
    offsetX: 0,
    offsetY: 0,
    highlightX: 0,
    highlightY: 0,
    squint: 0,
    lidScaleY: 1,
    blink: 0,
    irisScale: 1,
  };
}

function buildOneInto(
  anchor: EyeAnchorNormalized,
  side: 'left' | 'right',
  width: number,
  height: number,
  blinkVal: number,
  eyeLookX: number,
  eyeLookY: number,
  irisScale: number,
  pupilScale: number,
  squint: number,
  out: BuiltEyeGeometry
): BuiltEyeGeometry {
  const cx = anchor.x * width;
  const cy = anchor.y * height;
  const r = Math.max(4, anchor.r * width);
  const userIrisScale =
    typeof anchor.irisScale === 'number' && Number.isFinite(anchor.irisScale)
      ? Math.max(0.45, Math.min(1.45, anchor.irisScale))
      : 1.0;
  const emoIrisScale = Math.max(0.7, Math.min(1.35, irisScale));
  const effIrisScale = userIrisScale * emoIrisScale;
  const irisR = Math.max(
    1.5,
    Math.min(r * 0.92, r * EYE_GEOMETRY_RATIOS.irisRatio * effIrisScale)
  );
  const effPupilScale = Math.max(0.55, Math.min(1.45, pupilScale));
  const pupilR = Math.max(
    0.8,
    Math.min(irisR * 0.88, irisR * EYE_GEOMETRY_RATIOS.pupilRatio * effPupilScale)
  );
  const highlightR = Math.max(0.6, irisR * EYE_GEOMETRY_RATIOS.highlightRatio);
  const maxOffset = Math.max(0, r - irisR);

  let offsetX = Math.max(-1, Math.min(1, eyeLookX)) * maxOffset;
  let offsetY = -Math.max(-1, Math.min(1, eyeLookY)) * maxOffset;

  const mag = Math.hypot(offsetX, offsetY);
  if (mag > maxOffset && mag > 0.0001) {
    const s = maxOffset / mag;
    offsetX *= s;
    offsetY *= s;
  }

  const clampedSquint = Math.max(-0.32, Math.min(0.75, squint));
  const clampedBlink = Math.max(0, Math.min(1, blinkVal));
  const squintScale = clampedSquint >= 0 ? 1 - clampedSquint * 0.72 : 1 - clampedSquint * 0.45;
  const lidScaleY = Math.max(0.05, Math.min(1.22, squintScale * (1 - clampedBlink)));

  out.side = side;
  out.cx = cx;
  out.cy = cy;
  out.r = r;
  out.irisR = irisR;
  out.pupilR = pupilR;
  out.highlightR = highlightR;
  out.maxOffset = maxOffset;
  out.offsetX = offsetX;
  out.offsetY = offsetY;
  out.highlightX = cx + offsetX - irisR * 0.28;
  out.highlightY = cy + offsetY - irisR * 0.28;
  out.squint = clampedSquint;
  out.lidScaleY = lidScaleY;
  out.blink = clampedBlink;
  out.irisScale = effIrisScale;
  return out;
}

/**
 * Zero-allocation version of buildEyes for the 60fps animation loop.
 */
export function buildEyesInto(
  {
    leftAnchor,
    rightAnchor,
    width,
    height,
    lookX = 0,
    lookY = 0,
    leftLookX,
    leftLookY,
    rightLookX,
    rightLookY,
    irisScale = 1,
    pupilScale = 1,
    squint = 0,
    blinkLeft = 0,
    blinkRight = 0,
  }: BuildEyesInput,
  leftOut: BuiltEyeGeometry,
  rightOut: BuiltEyeGeometry
): void {
  buildOneInto(
    leftAnchor,
    'left',
    width,
    height,
    blinkLeft,
    leftLookX ?? lookX,
    leftLookY ?? lookY,
    irisScale,
    pupilScale,
    squint,
    leftOut
  );
  buildOneInto(
    rightAnchor,
    'right',
    width,
    height,
    blinkRight,
    rightLookX ?? lookX,
    rightLookY ?? lookY,
    irisScale,
    pupilScale,
    squint,
    rightOut
  );
}

/**
 * Builds per-eye eyeball & eyelid geometry from normalized anchors.
 * Strictly simplified: no mouse tracking overhead.
 */
export function buildEyes(input: BuildEyesInput): { left: BuiltEyeGeometry; right: BuiltEyeGeometry } {
  const left = createEmptyBuiltEyeGeometry('left');
  const right = createEmptyBuiltEyeGeometry('right');
  buildEyesInto(input, left, right);
  return { left, right };
}

export interface ComputeOcularInput {
  timeSec: number;
  expression: AvatarExpression;
  gesture?: GesturePoseState | null;
  openness: number;
  volumeDb?: number;
  peakHz?: number;
  speechRate?: number;
  spokenText?: string;
  pauseMs?: number;
  speaking?: boolean;
  emphasis?: boolean;
  isLive: boolean;
  previewEmotionOnly?: boolean;
  eyebrowRaise?: number;
  browLidCoupling?: number;
  browSensitivity?: number;
  scriptedEyeHold?: boolean;
  mouseTargetPx?: { x: number; y: number } | null;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function hash01(seed: number): number {
  return Math.abs(Math.sin(seed * 12.9898 + 4.1414) * 43758.5453) % 1;
}

function evalBlinkEnvelope(
  tFromStart: number,
  totalDurSec: number,
  holdPeakFrac = 0.14
): number {
  if (tFromStart <= 0 || tFromStart >= totalDurSec || totalDurSec <= 0.02) return 0;
  const safeDur = Math.min(1.35, totalDurSec);
  const closeEnd = safeDur * 0.34;
  const holdEnd = safeDur * clamp(0.34 + holdPeakFrac, 0.38, 0.58);
  if (tFromStart < closeEnd) {
    const u = tFromStart / closeEnd;
    const eased = u * u * (3 - 2 * u);
    return Math.sin(eased * Math.PI * 0.5);
  }
  if (tFromStart < holdEnd) {
    return 1.0;
  }
  const u = (tFromStart - holdEnd) / Math.max(0.03, safeDur - holdEnd);
  const re = 0.5 * (1 + Math.cos(Math.PI * clamp(u, 0, 1)));
  return re * (0.86 + 0.14 * re);
}

const _blinkScratch = { left: 0, right: 0 };

/**
 * Natural emotion-calibrated blink scheduler with cadence modulation (zero allocations).
 */
function computeNaturalBlinkInto(
  timeSec: number,
  expression: AvatarExpression,
  cadenceMultiplier = 1.0,
  out: { left: number; right: number } = _blinkScratch
): void {
  const profile = EMOTION_EYE_PROFILES[expression] ?? EMOTION_EYE_PROFILES.neutral;
  const effCadence = clamp(cadenceMultiplier, 0.2, 3.5);
  const slot = profile.blinkPeriodSec / effCadence;
  const baseIdx = Math.floor(timeSec / slot);
  let left = 0;
  let right = 0;
  const isSlow = expression === 'sad' || expression === 'bored' || expression === 'fatigued';
  const holdFrac = isSlow ? 0.22 : 0.12;
  for (let c = baseIdx - 1; c <= baseIdx; c++) {
    if (c < 0) continue;
    const hash = hash01(c + 1.3);
    const triggerTime = c * slot + slot * 0.45 + (hash - 0.5) * (slot * 0.24);
    const blinkDur = isSlow ? profile.blinkDurSec + hash * 0.2 : profile.blinkDurSec;
    const l = evalBlinkEnvelope(timeSec - triggerTime, blinkDur, holdFrac);
    const r = evalBlinkEnvelope(timeSec - triggerTime - 0.006, blinkDur, holdFrac);
    if (l > left) left = l;
    if (r > right) right = r;
  }
  out.left = left;
  out.right = right;
}

interface EmotionHeadProfile {
  basePitch: number;       // -0.5..0.5 (+ = chin up / 抬头, - = chin down / 低头)
  baseYaw: number;         // -0.4..0.4 (+ = turn viewer right, - = turn viewer left)
  baseRoll: number;        // -0.08..0.08 rad (+ = tilt clockwise)
  nodAmp: number;          // conversational nod & pitch modulation amplitude
  yawAmp: number;          // conversational horizontal turn amplitude
  rollAmp: number;         // conversational head tilt amplitude
  cadence: number;         // motion tempo multiplier
  upwardOnEmphasis: number;// +1 = lift head on vocal emphasis, -1 = drive chin down firmly
}

const EMOTION_HEAD_PROFILES: Record<AvatarExpression, EmotionHeadProfile> = {
  neutral:    { basePitch:  0.02, baseYaw:  0.00, baseRoll:  0.000, nodAmp: 0.24, yawAmp: 0.25, rollAmp: 0.030, cadence: 1.00, upwardOnEmphasis:  0.25 },
  happy:      { basePitch:  0.14, baseYaw:  0.04, baseRoll:  0.026, nodAmp: 0.30, yawAmp: 0.28, rollAmp: 0.044, cadence: 1.18, upwardOnEmphasis:  0.75 },
  joy:        { basePitch:  0.18, baseYaw:  0.05, baseRoll:  0.034, nodAmp: 0.35, yawAmp: 0.32, rollAmp: 0.054, cadence: 1.25, upwardOnEmphasis:  0.85 },
  excited:    { basePitch:  0.22, baseYaw:  0.00, baseRoll:  0.018, nodAmp: 0.38, yawAmp: 0.36, rollAmp: 0.056, cadence: 1.48, upwardOnEmphasis:  1.00 },
  energy:     { basePitch:  0.18, baseYaw:  0.00, baseRoll:  0.016, nodAmp: 0.34, yawAmp: 0.34, rollAmp: 0.050, cadence: 1.40, upwardOnEmphasis:  0.90 },
  playful:    { basePitch:  0.10, baseYaw: -0.08, baseRoll:  0.056, nodAmp: 0.25, yawAmp: 0.34, rollAmp: 0.062, cadence: 1.28, upwardOnEmphasis:  0.70 },
  amused:     { basePitch:  0.09, baseYaw:  0.08, baseRoll:  0.040, nodAmp: 0.23, yawAmp: 0.24, rollAmp: 0.045, cadence: 1.08, upwardOnEmphasis:  0.55 },
  surprise:   { basePitch:  0.34, baseYaw: -0.06, baseRoll:  0.028, nodAmp: 0.22, yawAmp: 0.22, rollAmp: 0.038, cadence: 1.35, upwardOnEmphasis:  1.00 },
  shocked:    { basePitch:  0.40, baseYaw:  0.08, baseRoll: -0.032, nodAmp: 0.24, yawAmp: 0.24, rollAmp: 0.042, cadence: 1.42, upwardOnEmphasis:  1.00 },
  thoughtful: { basePitch:  0.16, baseYaw:  0.22, baseRoll: -0.048, nodAmp: 0.14, yawAmp: 0.22, rollAmp: 0.032, cadence: 0.78, upwardOnEmphasis:  0.40 },
  curious:    { basePitch:  0.14, baseYaw: -0.14, baseRoll:  0.064, nodAmp: 0.18, yawAmp: 0.26, rollAmp: 0.046, cadence: 1.05, upwardOnEmphasis:  0.75 },
  confused:   { basePitch:  0.08, baseYaw: -0.18, baseRoll:  0.068, nodAmp: 0.15, yawAmp: 0.28, rollAmp: 0.048, cadence: 0.92, upwardOnEmphasis:  0.50 },
  angry:      { basePitch: -0.22, baseYaw:  0.04, baseRoll: -0.024, nodAmp: 0.34, yawAmp: 0.16, rollAmp: 0.026, cadence: 1.35, upwardOnEmphasis: -0.95 },
  sarcastic:  { basePitch:  0.12, baseYaw: -0.18, baseRoll:  0.046, nodAmp: 0.14, yawAmp: 0.22, rollAmp: 0.032, cadence: 0.90, upwardOnEmphasis:  0.40 },
  skeptical:  { basePitch:  0.06, baseYaw: -0.20, baseRoll:  0.048, nodAmp: 0.12, yawAmp: 0.20, rollAmp: 0.028, cadence: 0.85, upwardOnEmphasis:  0.35 },
  suspicious: { basePitch: -0.14, baseYaw: -0.22, baseRoll: -0.028, nodAmp: 0.10, yawAmp: 0.18, rollAmp: 0.020, cadence: 0.82, upwardOnEmphasis: -0.45 },
  sad:        { basePitch: -0.32, baseYaw: -0.08, baseRoll: -0.036, nodAmp: 0.12, yawAmp: 0.12, rollAmp: 0.022, cadence: 0.62, upwardOnEmphasis: -0.75 },
  fatigued:   { basePitch: -0.28, baseYaw:  0.06, baseRoll: -0.044, nodAmp: 0.10, yawAmp: 0.10, rollAmp: 0.024, cadence: 0.55, upwardOnEmphasis: -0.60 },
  bored:      { basePitch: -0.12, baseYaw:  0.20, baseRoll:  0.050, nodAmp: 0.08, yawAmp: 0.16, rollAmp: 0.028, cadence: 0.60, upwardOnEmphasis: -0.20 },
  shy:        { basePitch: -0.26, baseYaw: -0.22, baseRoll:  0.048, nodAmp: 0.14, yawAmp: 0.18, rollAmp: 0.034, cadence: 0.88, upwardOnEmphasis: -0.55 },
  ashamed:    { basePitch: -0.38, baseYaw:  0.24, baseRoll: -0.038, nodAmp: 0.11, yawAmp: 0.14, rollAmp: 0.022, cadence: 0.68, upwardOnEmphasis: -0.85 },
  anxious:    { basePitch: -0.08, baseYaw:  0.10, baseRoll: -0.025, nodAmp: 0.22, yawAmp: 0.30, rollAmp: 0.034, cadence: 1.38, upwardOnEmphasis: -0.30 },
  confident:  { basePitch:  0.18, baseYaw:  0.06, baseRoll: -0.016, nodAmp: 0.24, yawAmp: 0.20, rollAmp: 0.022, cadence: 0.96, upwardOnEmphasis:  0.65 },
  trust:      { basePitch: -0.04, baseYaw:  0.00, baseRoll:  0.030, nodAmp: 0.20, yawAmp: 0.14, rollAmp: 0.024, cadence: 0.88, upwardOnEmphasis: -0.30 },
};

/**
 * C2-continuous, zero-allocation deterministic pose-episode wanderer with hold plateaus.
 * Returns values in [-1, 1] with natural occasional returns toward center.
 */
function sampleWanderEpisode(
  timeSec: number,
  slotSec: number,
  moveFrac: number,
  seedA: number,
  seedB: number,
  centerBias = 0.28
): number {
  const safeSlot = Math.max(0.4, slotSec);
  const slotIdx = Math.floor(timeSec / safeSlot);
  const localFrac = (timeSec - slotIdx * safeSlot) / safeSlot;

  const evalSlotTarget = (idx: number): number => {
    const h = hash01(idx * seedA + seedB);
    if (h < centerBias) {
      return (h / Math.max(0.01, centerBias) - 0.5) * 0.22;
    }
    const norm = (h - centerBias) / Math.max(0.01, 1 - centerBias);
    return norm * 2 - 1;
  };

  const currTarget = evalSlotTarget(slotIdx);
  if (localFrac >= moveFrac) {
    return currTarget;
  }
  const prevTarget = evalSlotTarget(slotIdx - 1);
  const u = clamp(localFrac / Math.max(0.05, moveFrac), 0, 1);
  const s = u * u * u * (u * (u * 6 - 15) + 10);
  return prevTarget + (currTarget - prevTarget) * s;
}

export interface MicroSaccadeResult {
  x: number;
  y: number;
  isJump: boolean;
  tremorAmp: number;
  staticGazeDuration: number;
}

export function computeMicroSaccade(
  timeSec: number,
  _isStaticGaze = false,
  _staticHoldSec = 0.5,
  _intensity = 1.0
): MicroSaccadeResult {
  const driftX = Math.sin(timeSec / 0.9) * 0.012 + Math.sin(timeSec * 2.3 + 0.7) * 0.003;
  const driftY = Math.cos(timeSec / 1.1) * 0.008 + Math.cos(timeSec * 1.9 + 1.4) * 0.002;
  return { x: driftX, y: driftY, isJump: false, tremorAmp: 0, staticGazeDuration: 0 };
}

export const DEFAULT_EMOTION_OCULAR_MAP: Record<AvatarExpression, EmotionOcularMapping> = {
  neutral: {
    pupilX: 0.0,
    pupilY: 0.0,
    eyelidClosure: 0.0,
    pupilDilation: 1.0,
    squint: 0.0,
    browHeight: 0.0,
    browArch: 0.0,
    browTilt: 0.0,
    browPinch: 0.0,
    saccadeAmp: 1.0,
    blinkCadence: 1.0,
    catchlight: 1.0,
  },
  happy: {
    pupilX: 0.0,
    pupilY: 0.14,
    eyelidClosure: 0.22,
    pupilDilation: 1.12,
    squint: 0.42,
    browHeight: 0.12,
    browArch: 0.16,
    browTilt: -0.06,
    browPinch: 0.0,
    saccadeAmp: 1.1,
    blinkCadence: 1.15,
    catchlight: 1.25,
  },
  joy: {
    pupilX: 0.0,
    pupilY: 0.16,
    eyelidClosure: 0.28,
    pupilDilation: 1.18,
    squint: 0.55,
    browHeight: 0.18,
    browArch: 0.24,
    browTilt: -0.08,
    browPinch: 0.0,
    saccadeAmp: 1.15,
    blinkCadence: 1.2,
    catchlight: 1.35,
  },
  excited: {
    pupilX: 0.0,
    pupilY: 0.12,
    eyelidClosure: -0.08,
    pupilDilation: 1.24,
    squint: 0.15,
    browHeight: 0.35,
    browArch: 0.42,
    browTilt: -0.1,
    browPinch: 0.0,
    saccadeAmp: 1.6,
    blinkCadence: 1.4,
    catchlight: 1.4,
  },
  energy: {
    pupilX: 0.0,
    pupilY: 0.12,
    eyelidClosure: -0.05,
    pupilDilation: 1.2,
    squint: 0.12,
    browHeight: 0.3,
    browArch: 0.36,
    browTilt: -0.05,
    browPinch: 0.0,
    saccadeAmp: 1.5,
    blinkCadence: 1.35,
    catchlight: 1.3,
  },
  playful: {
    pupilX: 0.1,
    pupilY: 0.12,
    eyelidClosure: 0.16,
    pupilDilation: 1.12,
    squint: 0.32,
    browHeight: 0.2,
    browArch: 0.28,
    browTilt: 0.08,
    browPinch: 0.0,
    saccadeAmp: 1.3,
    blinkCadence: 1.2,
    catchlight: 1.3,
  },
  surprise: {
    pupilX: 0.0,
    pupilY: 0.12,
    eyelidClosure: -0.22,
    pupilDilation: 1.26,
    squint: 0.0,
    browHeight: 0.58,
    browArch: 0.78,
    browTilt: -0.1,
    browPinch: 0.0,
    saccadeAmp: 0.7,
    blinkCadence: 0.45,
    catchlight: 1.2,
  },
  shocked: {
    pupilX: 0.0,
    pupilY: 0.14,
    eyelidClosure: -0.28,
    pupilDilation: 1.32,
    squint: 0.0,
    browHeight: 0.68,
    browArch: 0.92,
    browTilt: -0.14,
    browPinch: 0.0,
    saccadeAmp: 0.3,
    blinkCadence: 0.3,
    catchlight: 1.25,
  },
  sad: {
    pupilX: -0.05,
    pupilY: -0.26,
    eyelidClosure: 0.34,
    pupilDilation: 0.95,
    squint: 0.12,
    browHeight: -0.28,
    browArch: 0.18,
    browTilt: -0.78,
    browPinch: 0.42,
    saccadeAmp: 0.55,
    blinkCadence: 0.7,
    catchlight: 1.45,
  },
  angry: {
    pupilX: 0.0,
    pupilY: -0.06,
    eyelidClosure: 0.28,
    pupilDilation: 0.78,
    squint: 0.35,
    browHeight: -0.55,
    browArch: -0.35,
    browTilt: 0.88,
    browPinch: 0.92,
    saccadeAmp: 0.35,
    blinkCadence: 0.4,
    catchlight: 0.85,
  },
  fatigued: {
    pupilX: 0.04,
    pupilY: -0.22,
    eyelidClosure: 0.48,
    pupilDilation: 0.88,
    squint: 0.22,
    browHeight: -0.18,
    browArch: -0.14,
    browTilt: -0.26,
    browPinch: 0.16,
    saccadeAmp: 0.4,
    blinkCadence: 1.6,
    catchlight: 0.65,
  },
  bored: {
    pupilX: 0.04,
    pupilY: -0.2,
    eyelidClosure: 0.44,
    pupilDilation: 0.92,
    squint: 0.15,
    browHeight: -0.12,
    browArch: -0.12,
    browTilt: -0.14,
    browPinch: 0.06,
    saccadeAmp: 0.45,
    blinkCadence: 1.4,
    catchlight: 0.75,
  },
  shy: {
    pupilX: -0.24,
    pupilY: -0.15,
    eyelidClosure: 0.24,
    pupilDilation: 1.08,
    squint: 0.25,
    browHeight: 0.08,
    browArch: 0.14,
    browTilt: -0.34,
    browPinch: 0.2,
    saccadeAmp: 1.35,
    blinkCadence: 1.45,
    catchlight: 1.15,
  },
  thoughtful: {
    pupilX: 0.28,
    pupilY: 0.24,
    eyelidClosure: 0.14,
    pupilDilation: 1.02,
    squint: 0.18,
    browHeight: 0.15,
    browArch: 0.1,
    browTilt: 0.16,
    browPinch: 0.26,
    saccadeAmp: 0.65,
    blinkCadence: 0.75,
    catchlight: 1.05,
  },
  confused: {
    pupilX: -0.15,
    pupilY: 0.08,
    eyelidClosure: 0.12,
    pupilDilation: 1.05,
    squint: 0.28,
    browHeight: 0.18,
    browArch: 0.22,
    browTilt: -0.22,
    browPinch: 0.34,
    saccadeAmp: 1.25,
    blinkCadence: 1.2,
    catchlight: 1.0,
  },
  sarcastic: {
    pupilX: 0.18,
    pupilY: 0.05,
    eyelidClosure: 0.32,
    pupilDilation: 0.92,
    squint: 0.45,
    browHeight: 0.25,
    browArch: 0.3,
    browTilt: 0.28,
    browPinch: 0.22,
    saccadeAmp: 0.6,
    blinkCadence: 0.8,
    catchlight: 0.95,
  },
  confident: {
    pupilX: 0.0,
    pupilY: 0.03,
    eyelidClosure: 0.16,
    pupilDilation: 1.05,
    squint: 0.22,
    browHeight: 0.08,
    browArch: 0.12,
    browTilt: 0.22,
    browPinch: 0.08,
    saccadeAmp: 0.75,
    blinkCadence: 0.85,
    catchlight: 1.15,
  },
  curious: {
    pupilX: -0.14,
    pupilY: 0.1,
    eyelidClosure: -0.08,
    pupilDilation: 1.16,
    squint: 0.1,
    browHeight: 0.32,
    browArch: 0.48,
    browTilt: -0.08,
    browPinch: 0.04,
    saccadeAmp: 1.4,
    blinkCadence: 1.1,
    catchlight: 1.2,
  },
  amused: {
    pupilX: 0.1,
    pupilY: 0.08,
    eyelidClosure: 0.26,
    pupilDilation: 1.1,
    squint: 0.44,
    browHeight: 0.14,
    browArch: 0.22,
    browTilt: 0.06,
    browPinch: 0.0,
    saccadeAmp: 1.1,
    blinkCadence: 1.2,
    catchlight: 1.25,
  },
  skeptical: {
    pupilX: 0.18,
    pupilY: 0.04,
    eyelidClosure: 0.28,
    pupilDilation: 0.84,
    squint: 0.48,
    browHeight: 0.2,
    browArch: -0.12,
    browTilt: 0.38,
    browPinch: 0.46,
    saccadeAmp: 0.5,
    blinkCadence: 0.65,
    catchlight: 0.9,
  },
  trust: {
    pupilX: 0.0,
    pupilY: 0.02,
    eyelidClosure: 0.1,
    pupilDilation: 1.08,
    squint: 0.18,
    browHeight: 0.05,
    browArch: 0.12,
    browTilt: -0.1,
    browPinch: 0.0,
    saccadeAmp: 0.8,
    blinkCadence: 0.9,
    catchlight: 1.2,
  },
  anxious: {
    pupilX: -0.08,
    pupilY: 0.03,
    eyelidClosure: -0.06,
    pupilDilation: 1.22,
    squint: 0.12,
    browHeight: 0.3,
    browArch: 0.2,
    browTilt: -0.68,
    browPinch: 0.54,
    saccadeAmp: 1.85,
    blinkCadence: 1.9,
    catchlight: 1.2,
  },
  ashamed: {
    pupilX: -0.24,
    pupilY: -0.22,
    eyelidClosure: 0.38,
    pupilDilation: 0.94,
    squint: 0.2,
    browHeight: -0.32,
    browArch: 0.05,
    browTilt: -0.58,
    browPinch: 0.38,
    saccadeAmp: 0.6,
    blinkCadence: 1.3,
    catchlight: 1.25,
  },
  suspicious: {
    pupilX: 0.16,
    pupilY: 0.02,
    eyelidClosure: 0.32,
    pupilDilation: 0.82,
    squint: 0.52,
    browHeight: -0.22,
    browArch: -0.28,
    browTilt: 0.68,
    browPinch: 0.72,
    saccadeAmp: 0.55,
    blinkCadence: 0.5,
    catchlight: 0.88,
  },
};

export function clampEmotionOcularMapping(
  raw: Partial<EmotionOcularMapping> | undefined,
  fallback?: EmotionOcularMapping
): EmotionOcularMapping {
  const safeFallback = fallback ?? DEFAULT_EMOTION_OCULAR_MAP.neutral;
  const px =
    typeof raw?.pupilX === 'number' && Number.isFinite(raw.pupilX)
      ? clamp(raw.pupilX, -1, 1)
      : safeFallback.pupilX;
  const py =
    typeof raw?.pupilY === 'number' && Number.isFinite(raw.pupilY)
      ? clamp(raw.pupilY, -1, 1)
      : safeFallback.pupilY;
  const cl =
    typeof raw?.eyelidClosure === 'number' && Number.isFinite(raw.eyelidClosure)
      ? clamp(raw.eyelidClosure, -0.35, 1)
      : safeFallback.eyelidClosure;
  const pd =
    typeof raw?.pupilDilation === 'number' && Number.isFinite(raw.pupilDilation)
      ? clamp(raw.pupilDilation, 0.6, 1.4)
      : (safeFallback.pupilDilation ?? 1.0);
  const sq =
    typeof raw?.squint === 'number' && Number.isFinite(raw.squint)
      ? clamp(raw.squint, 0, 1.0)
      : (safeFallback.squint ?? 0.0);
  const bh =
    typeof raw?.browHeight === 'number' && Number.isFinite(raw.browHeight)
      ? clamp(raw.browHeight, -1, 1)
      : (safeFallback.browHeight ?? 0.0);
  const ba =
    typeof raw?.browArch === 'number' && Number.isFinite(raw.browArch)
      ? clamp(raw.browArch, -1, 1)
      : (safeFallback.browArch ?? 0.0);
  const bt =
    typeof raw?.browTilt === 'number' && Number.isFinite(raw.browTilt)
      ? clamp(raw.browTilt, -1, 1)
      : (safeFallback.browTilt ?? 0.0);
  const bp =
    typeof raw?.browPinch === 'number' && Number.isFinite(raw.browPinch)
      ? clamp(raw.browPinch, 0, 1)
      : (safeFallback.browPinch ?? 0.0);
  const sa =
    typeof raw?.saccadeAmp === 'number' && Number.isFinite(raw.saccadeAmp)
      ? clamp(raw.saccadeAmp, 0.0, 2.5)
      : (safeFallback.saccadeAmp ?? 1.0);
  const bc =
    typeof raw?.blinkCadence === 'number' && Number.isFinite(raw.blinkCadence)
      ? clamp(raw.blinkCadence, 0.2, 3.0)
      : (safeFallback.blinkCadence ?? 1.0);
  const cat =
    typeof raw?.catchlight === 'number' && Number.isFinite(raw.catchlight)
      ? clamp(raw.catchlight, 0.4, 2.0)
      : (safeFallback.catchlight ?? 1.0);
  const blc =
    typeof raw?.browLidCoupling === 'number' && Number.isFinite(raw.browLidCoupling)
      ? clamp(raw.browLidCoupling, 0, 2.0)
      : safeFallback.browLidCoupling;

  return {
    pupilX: Math.round(px * 100) / 100,
    pupilY: Math.round(py * 100) / 100,
    eyelidClosure: Math.round(cl * 100) / 100,
    pupilDilation: Math.round(pd * 100) / 100,
    squint: Math.round(sq * 100) / 100,
    browHeight: Math.round(bh * 100) / 100,
    browArch: Math.round(ba * 100) / 100,
    browTilt: Math.round(bt * 100) / 100,
    browPinch: Math.round(bp * 100) / 100,
    ...(typeof blc === 'number' ? { browLidCoupling: Math.round(blc * 100) / 100 } : {}),
    saccadeAmp: Math.round(sa * 100) / 100,
    blinkCadence: Math.round(bc * 100) / 100,
    catchlight: Math.round(cat * 100) / 100,
  };
}

// Pre-resolved flat table so 60fps computeOcularTargetsInto performs zero allocations
const activeEmotionOcularMap: Record<AvatarExpression, EmotionOcularMapping> = (
  Object.keys(DEFAULT_EMOTION_OCULAR_MAP) as AvatarExpression[]
).reduce(
  (acc, key) => {
    acc[key] = { ...DEFAULT_EMOTION_OCULAR_MAP[key] };
    return acc;
  },
  {} as Record<AvatarExpression, EmotionOcularMapping>
);

export function setCustomEmotionOcularMap(overrides?: EmotionOcularConfigMap | null): void {
  const defaultKeys = Object.keys(DEFAULT_EMOTION_OCULAR_MAP) as AvatarExpression[];
  const overrideKeys = overrides ? (Object.keys(overrides) as AvatarExpression[]) : [];
  const allKeys = Array.from(new Set([...defaultKeys, ...overrideKeys]));

  for (let i = 0; i < allKeys.length; i++) {
    const k = allKeys[i];
    const def = DEFAULT_EMOTION_OCULAR_MAP[k] ?? DEFAULT_EMOTION_OCULAR_MAP.neutral;
    const ov = overrides?.[k];
    if (!activeEmotionOcularMap[k]) {
      activeEmotionOcularMap[k] = { ...def };
    }
    const dst = activeEmotionOcularMap[k];
    if (ov) {
      dst.pupilX =
        typeof ov.pupilX === 'number' && Number.isFinite(ov.pupilX)
          ? clamp(ov.pupilX, -1, 1)
          : def.pupilX;
      dst.pupilY =
        typeof ov.pupilY === 'number' && Number.isFinite(ov.pupilY)
          ? clamp(ov.pupilY, -1, 1)
          : def.pupilY;
      dst.eyelidClosure =
        typeof ov.eyelidClosure === 'number' && Number.isFinite(ov.eyelidClosure)
          ? clamp(ov.eyelidClosure, -0.35, 1)
          : def.eyelidClosure;
      dst.pupilDilation =
        typeof ov.pupilDilation === 'number' && Number.isFinite(ov.pupilDilation)
          ? clamp(ov.pupilDilation, 0.6, 1.4)
          : (def.pupilDilation ?? 1.0);
      dst.squint =
        typeof ov.squint === 'number' && Number.isFinite(ov.squint)
          ? clamp(ov.squint, 0, 1.0)
          : (def.squint ?? 0.0);
      dst.browHeight =
        typeof ov.browHeight === 'number' && Number.isFinite(ov.browHeight)
          ? clamp(ov.browHeight, -1, 1)
          : (def.browHeight ?? 0.0);
      dst.browArch =
        typeof ov.browArch === 'number' && Number.isFinite(ov.browArch)
          ? clamp(ov.browArch, -1, 1)
          : (def.browArch ?? 0.0);
      dst.browTilt =
        typeof ov.browTilt === 'number' && Number.isFinite(ov.browTilt)
          ? clamp(ov.browTilt, -1, 1)
          : (def.browTilt ?? 0.0);
      dst.browPinch =
        typeof ov.browPinch === 'number' && Number.isFinite(ov.browPinch)
          ? clamp(ov.browPinch, 0, 1)
          : (def.browPinch ?? 0.0);
      dst.browLidCoupling =
        typeof ov.browLidCoupling === 'number' && Number.isFinite(ov.browLidCoupling)
          ? clamp(ov.browLidCoupling, 0, 2.0)
          : def.browLidCoupling;
      dst.saccadeAmp =
        typeof ov.saccadeAmp === 'number' && Number.isFinite(ov.saccadeAmp)
          ? clamp(ov.saccadeAmp, 0.0, 2.5)
          : (def.saccadeAmp ?? 1.0);
      dst.blinkCadence =
        typeof ov.blinkCadence === 'number' && Number.isFinite(ov.blinkCadence)
          ? clamp(ov.blinkCadence, 0.2, 3.0)
          : (def.blinkCadence ?? 1.0);
      dst.catchlight =
        typeof ov.catchlight === 'number' && Number.isFinite(ov.catchlight)
          ? clamp(ov.catchlight, 0.4, 2.0)
          : (def.catchlight ?? 1.0);
    } else {
      dst.pupilX = def.pupilX;
      dst.pupilY = def.pupilY;
      dst.eyelidClosure = def.eyelidClosure;
      dst.pupilDilation = def.pupilDilation ?? 1.0;
      dst.squint = def.squint ?? 0.0;
      dst.browHeight = def.browHeight ?? 0.0;
      dst.browArch = def.browArch ?? 0.0;
      dst.browTilt = def.browTilt ?? 0.0;
      dst.browPinch = def.browPinch ?? 0.0;
      dst.browLidCoupling = def.browLidCoupling;
      dst.saccadeAmp = def.saccadeAmp ?? 1.0;
      dst.blinkCadence = def.blinkCadence ?? 1.0;
      dst.catchlight = def.catchlight ?? 1.0;
    }
  }
}

export function getEmotionOcularMapping(expression: AvatarExpression): EmotionOcularMapping {
  return activeEmotionOcularMap[expression] ?? activeEmotionOcularMap.neutral;
}

const EMOTION_IMPORT_ALIASES: Record<string, AvatarExpression> = {
  neutral: 'neutral',
  calm: 'neutral',
  idle: 'neutral',
  default: 'neutral',
  happy: 'happy',
  happiness: 'happy',
  cheerful: 'happy',
  joy: 'joy',
  joyful: 'joy',
  excited: 'excited',
  energy: 'energy',
  energetic: 'energy',
  playful: 'playful',
  surprise: 'surprise',
  surprised: 'surprise',
  shocked: 'shocked',
  sad: 'sad',
  sadness: 'sad',
  melancholy: 'sad',
  angry: 'angry',
  anger: 'angry',
  mad: 'angry',
  furious: 'angry',
  fatigued: 'fatigued',
  fatigue: 'fatigued',
  tired: 'fatigued',
  sleepy: 'fatigued',
  exhausted: 'fatigued',
  bored: 'bored',
  shy: 'shy',
  thoughtful: 'thoughtful',
  thinking: 'thoughtful',
  confused: 'confused',
  sarcastic: 'sarcastic',
  confident: 'confident',
  curious: 'curious',
  amused: 'amused',
  skeptical: 'skeptical',
  trust: 'trust',
  anxious: 'anxious',
  ashamed: 'ashamed',
  suspicious: 'suspicious',
};

function normalizeScalarValue(rawVal: unknown, min: number, max: number): number | undefined {
  let num: number | undefined;
  if (typeof rawVal === 'number' && Number.isFinite(rawVal)) {
    num = rawVal;
  } else if (typeof rawVal === 'string') {
    const trimmed = rawVal.trim();
    if (!trimmed) return undefined;
    const isPct = trimmed.endsWith('%');
    const parsed = Number(isPct ? trimmed.slice(0, -1).trim() : trimmed);
    if (Number.isFinite(parsed)) {
      num = isPct ? parsed / 100 : parsed;
    }
  }
  if (num === undefined) return undefined;
  // Support 0..100 or -100..100 numbers transparently if outside normalized range
  if (Math.abs(num) > 1.5 && Math.abs(num) <= 100) {
    num = num / 100;
  }
  return Math.round(clamp(num, min, max) * 100) / 100;
}

export interface EmotionOcularImportResult {
  ok: boolean;
  map: EmotionOcularConfigMap;
  transitionMs?: number;
  count: number;
  warnings: string[];
  error?: string;
}

export function parseEmotionOcularImportJson(input: string | unknown): EmotionOcularImportResult {
  let parsed: unknown = input;
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (!trimmed) {
      return { ok: false, map: {}, count: 0, warnings: [], error: 'JSON input is empty.' };
    }
    try {
      // Strip optional markdown code fence if pasted directly
      const unfenced = trimmed
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();
      parsed = JSON.parse(unfenced);
    } catch (err) {
      return {
        ok: false,
        map: {},
        count: 0,
        warnings: [],
        error: err instanceof Error ? `Invalid JSON syntax: ${err.message}` : 'Invalid JSON syntax.',
      };
    }
  }

  if (!parsed || typeof parsed !== 'object') {
    return {
      ok: false,
      map: {},
      count: 0,
      warnings: [],
      error: 'JSON root must be an object or array of emotion entries.',
    };
  }

  const root = parsed as Record<string, unknown>;
  let transitionMs: number | undefined;
  const rawTransition = root.emotionTransitionMs ?? root.transitionMs;
  if (typeof rawTransition === 'number' && Number.isFinite(rawTransition)) {
    transitionMs = Math.round(clamp(rawTransition, 0, 1000));
  }

  let sourceCollection: unknown = parsed;
  if (!Array.isArray(parsed)) {
    if (root.emotionOcularMap && typeof root.emotionOcularMap === 'object') {
      sourceCollection = root.emotionOcularMap;
    } else if (root.mappings && typeof root.mappings === 'object') {
      sourceCollection = root.mappings;
    } else if (root.emotions && typeof root.emotions === 'object') {
      sourceCollection = root.emotions;
    }
  }

  const map: EmotionOcularConfigMap = {};
  const warnings: string[] = [];

  const applyEntry = (rawKey: string, rawObj: unknown) => {
    const trimmed = rawKey.trim().toLowerCase();
    if (!trimmed || trimmed === 'emotiontransitionms' || trimmed === 'transitionms' || trimmed === 'summary') {
      return;
    }
    const normalizedKey = (EMOTION_IMPORT_ALIASES[trimmed] ?? trimmed) as AvatarExpression;
    if (!rawObj || typeof rawObj !== 'object') {
      warnings.push(`Skipped "${rawKey}": entry must be an object`);
      return;
    }
    const rec = rawObj as Record<string, unknown>;
    const def = DEFAULT_EMOTION_OCULAR_MAP[normalizedKey] ?? DEFAULT_EMOTION_OCULAR_MAP.neutral;
    const px =
      normalizeScalarValue(
        rec.pupilX ?? rec.eyeballX ?? rec.eyeBallX ?? rec.gazeX ?? rec.x,
        -1,
        1
      ) ?? def.pupilX;
    const py =
      normalizeScalarValue(
        rec.pupilY ?? rec.eyeballY ?? rec.eyeBallY ?? rec.gazeY ?? rec.y,
        -1,
        1
      ) ?? def.pupilY;
    const cl =
      normalizeScalarValue(
        rec.eyelidClosure ?? rec.closure ?? rec.lidClosure,
        -0.35,
        1
      ) ?? def.eyelidClosure;
    const pd =
      normalizeScalarValue(
        rec.pupilDilation ?? rec.dilation ?? rec.pupilScale ?? rec.pupilSize,
        0.6,
        1.4
      ) ?? (def.pupilDilation ?? 1.0);
    const sq =
      normalizeScalarValue(
        rec.squint ?? rec.eyeSmile ?? rec.duchenneSquint ?? rec.cheekSquint,
        0,
        1.0
      ) ?? (def.squint ?? 0.0);
    const bh =
      normalizeScalarValue(
        rec.browHeight ?? rec.brow ?? rec.browRaise ?? rec.eyebrowHeight ?? rec.eyebrow,
        -1,
        1
      ) ?? (def.browHeight ?? 0.0);
    const ba =
      normalizeScalarValue(
        rec.browArch ?? rec.arch ?? rec.eyebrowArch,
        -1,
        1
      ) ?? (def.browArch ?? 0.0);
    const bt =
      normalizeScalarValue(
        rec.browTilt ?? rec.browSlant ?? rec.eyebrowTilt ?? rec.browSlope,
        -1,
        1
      ) ?? (def.browTilt ?? 0.0);
    const bp =
      normalizeScalarValue(
        rec.browPinch ?? rec.browFurrow ?? rec.glabellaPinch ?? rec.eyebrowPinch,
        0,
        1
      ) ?? (def.browPinch ?? 0.0);
    const sa =
      normalizeScalarValue(
        rec.saccadeAmp ?? rec.saccade ?? rec.jitter ?? rec.microSaccade ?? rec.gazeJitter,
        0.0,
        2.5
      ) ?? (def.saccadeAmp ?? 1.0);
    const bc =
      normalizeScalarValue(
        rec.blinkCadence ?? rec.blinkRate ?? rec.blinkFrequency ?? rec.blinks,
        0.2,
        3.0
      ) ?? (def.blinkCadence ?? 1.0);
    const cat =
      normalizeScalarValue(
        rec.catchlight ?? rec.catchlightBoost ?? rec.sparkle ?? rec.specular ?? rec.glisten,
        0.4,
        2.0
      ) ?? (def.catchlight ?? 1.0);
    const blc = normalizeScalarValue(
      rec.browLidCoupling ?? rec.browEyelidCoupling ?? rec.browMuscleCoupling,
      0,
      2.0
    );

    map[normalizedKey] = {
      pupilX: px,
      pupilY: py,
      eyelidClosure: cl,
      pupilDilation: pd,
      squint: sq,
      browHeight: bh,
      browArch: ba,
      browTilt: bt,
      browPinch: bp,
      ...(typeof blc === 'number' ? { browLidCoupling: blc } : {}),
      saccadeAmp: sa,
      blinkCadence: bc,
      catchlight: cat,
    };
  };

  if (Array.isArray(sourceCollection)) {
    for (let i = 0; i < sourceCollection.length; i++) {
      const item = sourceCollection[i];
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const emoName = typeof rec.emotion === 'string' ? rec.emotion : typeof rec.id === 'string' ? rec.id : '';
      if (!emoName) {
        warnings.push(`Skipped array item #${i + 1}: missing "emotion" field`);
        continue;
      }
      applyEntry(emoName, rec);
    }
  } else if (sourceCollection && typeof sourceCollection === 'object') {
    const entries = Object.entries(sourceCollection as Record<string, unknown>);
    for (let i = 0; i < entries.length; i++) {
      applyEntry(entries[i][0], entries[i][1]);
    }
  }

  const count = Object.keys(map).length;
  if (count === 0) {
    return {
      ok: false,
      map: {},
      transitionMs,
      count: 0,
      warnings,
      error: 'No valid emotion entries found. Expected keys like "neutral", "happy", "sad", "angry", "surprise", "fatigued".',
    };
  }

  return { ok: true, map, transitionMs, count, warnings };
}

export function serializeEmotionOcularConfigJson(
  overrides: EmotionOcularConfigMap,
  transitionMs: number,
  includeAllDefaults = false
): string {
  const keys = Array.from(
    new Set([
      ...(Object.keys(DEFAULT_EMOTION_OCULAR_MAP) as AvatarExpression[]),
      ...(Object.keys(overrides) as AvatarExpression[]),
    ])
  );
  const outMap: EmotionOcularConfigMap = {};
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    const def = DEFAULT_EMOTION_OCULAR_MAP[k] ?? DEFAULT_EMOTION_OCULAR_MAP.neutral;
    const src = overrides[k] ?? (includeAllDefaults ? def : undefined);
    if (src) {
      outMap[k] = {
        pupilX: src.pupilX,
        pupilY: src.pupilY,
        eyelidClosure: src.eyelidClosure,
        pupilDilation: src.pupilDilation ?? def.pupilDilation ?? 1.0,
        squint: src.squint ?? def.squint ?? 0.0,
        browHeight: src.browHeight ?? def.browHeight ?? 0.0,
        browArch: src.browArch ?? def.browArch ?? 0.0,
        browTilt: src.browTilt ?? def.browTilt ?? 0.0,
        browPinch: src.browPinch ?? def.browPinch ?? 0.0,
        ...(typeof src.browLidCoupling === 'number'
          ? { browLidCoupling: src.browLidCoupling }
          : {}),
        saccadeAmp: src.saccadeAmp ?? def.saccadeAmp ?? 1.0,
        blinkCadence: src.blinkCadence ?? def.blinkCadence ?? 1.0,
        catchlight: src.catchlight ?? def.catchlight ?? 1.0,
      };
    }
  }
  return JSON.stringify(
    {
      emotionTransitionMs: Math.round(clamp(transitionMs, 0, 1000)),
      emotionOcularMap: outMap,
    },
    null,
    2
  );
}

export function buildEmotionOcularPromptRules(options?: {
  scope?: 'core' | 'all';
  context?: string;
  rule?: string;
  subjectLabel?: string;
  currentMap?: EmotionOcularConfigMap;
  transitionMs?: number;
}): string {
  const scope = options?.scope ?? 'core';
  const targetEmotions: AvatarExpression[] =
    scope === 'all'
      ? (Object.keys(DEFAULT_EMOTION_OCULAR_MAP) as AvatarExpression[])
      : (['neutral', 'happy', 'sad', 'angry', 'surprise', 'fatigued'] as AvatarExpression[]);

  const contextPart = options?.context?.trim()
    ? options.context.trim()
    : 'Expressive conversational 2D portrait avatar.';

  const rulePart = options?.rule?.trim()
    ? options.rule.trim()
    : 'Differentiate each emotion clearly: happy squinting slightly up with warm catchlight; sad downcast gaze with heavy lids and tear film glisten; angry locked glare with lowered brow, constricted pupil and suppressed blinks; surprise widened aperture with dilated pupil; fatigued heavy sleepy lids and slow gaze; neutral centered at zero.';

  const baselineMap = options?.currentMap ?? {};
  const activeBaselineEntries: Record<string, EmotionOcularMapping> = {};
  for (const emo of targetEmotions) {
    activeBaselineEntries[emo] = baselineMap[emo] ?? DEFAULT_EMOTION_OCULAR_MAP[emo];
  }

  return `# 2D Avatar Facial Rig: Emotion to Ocular & Physiological Gaze Parameters Prompt

You are an expert character animator, facial rigger, biometric ocular specialist, and expression designer.
Generate precise numeric eyeball offset, eyelid closure, pupil dilation, squint, brow coupling, saccade dynamics, blink cadence, and corneal catchlight parameters for a 2D avatar lip-sync rig based on the character persona and rules below.

## 1. Parameter Specifications & Coordinate System
- \`emotion\`:
  Must be one of the following exact keys (${targetEmotions.length} emotions):
  [${targetEmotions.map((e) => `"${e}"`).join(', ')}]

- \`pupilX\` (Horizontal Eyeball / Iris Offset):
  - Valid Range: -1.0 to 1.0 (typical natural subtle gaze: -0.35 to +0.35, dramatic glances up to ±0.75).
  - \`0.0\`: Perfectly centered horizontal gaze (looking straight into camera).
  - Negative values (\`-0.01\` to \`-1.0\`): Looking toward the VIEWER'S LEFT.
  - Positive values (\`+0.01\` to \`+1.0\`): Looking toward the VIEWER'S RIGHT.

- \`pupilY\` (Vertical Eyeball / Iris Offset):
  - Valid Range: -1.0 to 1.0 (typical natural range: -0.30 to +0.30).
  - \`0.0\`: Perfectly centered vertical eye level.
  - Positive values (\`+0.01\` to \`+1.0\`): Looking UP (e.g. smiling gaze, excited, thoughtful contemplation).
  - Negative values (\`-0.01\` to \`-1.0\`): Looking DOWN (e.g. sad downcast gaze, fatigued, shy glance).

- \`eyelidClosure\` (Eyelid Aperture & Closure Delta):
  - Valid Range: -0.35 to 1.0
  - \`0.0\`: Resting natural baseline eyelid opening.
  - Negative values (\`-0.05\` to \`-0.35\`): WIDENED eye aperture / alert / shocked (e.g. surprise: -0.22, shocked: -0.28).
  - Positive values (\`+0.10\` to \`+0.55\`): Crescent squint / heavy droopy lids (e.g. happy: 0.22, angry: 0.28, sad: 0.34, fatigued: 0.48).
  - \`1.0\`: Eyelids completely shut.

- \`pupilDilation\` (Sympathetic Arousal Pupil Scaling Multiplier):
  - Valid Range: 0.60 to 1.40 (default 1.0)
  - Dilated (\`1.15\` to \`1.35\`): Sympathetic nervous system activation, arousal, joy, surprise, interest, or attraction.
  - Constricted (\`0.75\` to \`0.88\`): Intense focused glare, skepticism, cold anger, or harsh light reaction.

- \`squint\` (Duchenne Orbicularis Oculi Lower-Lid Lift & Crescent AU6):
  - Valid Range: 0.0 to 1.0 (default 0.0)
  - \`0.0\`: Relaxed lower lid.
  - \`0.25\` to \`0.60\`: Warm genuine smiling eye-crinkle (AU6 Duchenne marker) or suspicious narrowing.

- \`browHeight\` (Emotional Eyebrow Coupling Offset):
  - Valid Range: -1.0 to 1.0 (default 0.0)
  - Positive (\`+0.15\` to \`+0.65\`): Frontalis activation raising brows (surprise, curiosity, awe).
  - Negative (\`-0.15\` to \`-0.65\`): Corrugator/depressor supercilii furrowing brows down (anger, sternness, sorrow).

- \`browArch\` (Emotional Eyebrow Mid-Peak Curvature):
  - Valid Range: -1.0 to 1.0 (default 0.0)
  - Positive (\`+0.25\` to \`+0.90\`): Raised mid-brow arch dome (surprise, curiosity, playful).
  - Negative (\`-0.20\` to \`-0.50\`): Flattened / compressed brow ridge (angry, suspicious, fatigued).

- \`browTilt\` (Emotional Eyebrow Inner-vs-Outer Slant):
  - Valid Range: -1.0 to 1.0 (default 0.0)
  - Negative (\`-0.30\` to \`-0.85\`): Oblique sad/worried brow (inner brow lifts up, outer tail drops down).
  - Positive (\`+0.30\` to \`+0.90\`): Fierce slanted V-brow (inner brow pulls down toward nose, outer tail lifts).

- \`browPinch\` (Emotional Glabella Corrugator Furrow Tension):
  - Valid Range: 0.0 to 1.0 (default 0.0)
  - Pulls inner eyebrow corners inward toward the nose bridge with supraorbital shadow.

- \`browLidCoupling\` (Optional Eyebrow-Eyelid Muscle Linkage Multiplier):
  - Valid Range: 0.0 to 2.0 (default 1.0)
  - \`1.0\`: Natural physiological linkage where raising brows widens upper lids and furrowing brows lowers the brow hood & narrows aperture.
  - \`1.3\` to \`1.8\`: Exaggerated expressive upper-face muscle linkage; \`0.0\`: decoupled.

- \`saccadeAmp\` (Micro-Saccade & Gaze Jitter Drift Multiplier):
  - Valid Range: 0.0 to 2.5 (default 1.0)
  - Low (\`0.1\` to \`0.4\`): Rigid, piercing locked stare (intense anger, stunned shock, profound sadness).
  - High (\`1.3\` to \`2.0\`): Restless exploratory searching, nervousness, rapid cognitive processing.

- \`blinkCadence\` (Spontaneous Blink Rate Frequency Multiplier):
  - Valid Range: 0.2 to 3.0 (default 1.0)
  - Suppressed (\`0.3\` to \`0.6\`): Shocked freeze, intense focus, intimidation glare.
  - Accelerated (\`1.3\` to \`2.2\`): Rapid nervous flutter, fatigue, distress, or animated excitement.

- \`catchlight\` (Corneal Specular Sparkle & Tear Glisten Multiplier):
  - Valid Range: 0.4 to 2.0 (default 1.0)
  - Sparkling / Glistening (\`1.2\` to \`1.6\`): Lively bright eyes, joyous sparkle, or emotional tear film glisten in sadness.
  - Dimmed / Flat (\`0.6\` to \`0.85\`): Tired, listless, vacant, or menacing gaze.

- \`emotionTransitionMs\` (Exponential Smoothing Ease Duration):
  - Value in milliseconds: 0 to 900 ms (typically 220 to 450 ms for smooth organic transitions).

## 2. Character Persona & Scene Context
Character / Subject: ${options?.subjectLabel || 'Portrait Avatar'}
Context: ${contextPart}

## 3. Custom Mapping Rules & Aesthetic Directives
${rulePart}

## 4. Current Default / Reference Baseline
\`\`\`json
${JSON.stringify({ emotionTransitionMs: options?.transitionMs ?? 320, emotionOcularMap: activeBaselineEntries }, null, 2)}
\`\`\`

## 5. Output Format Requirement
Respond strictly with valid, unadorned JSON matching this exact structure so it can be pasted directly into the application:

\`\`\`json
{
  "emotionTransitionMs": 320,
  "emotionOcularMap": {
${targetEmotions.map((e) => {
  const ent = activeBaselineEntries[e];
  return `    "${e}": {
      "pupilX": ${ent.pupilX.toFixed(2)},
      "pupilY": ${ent.pupilY.toFixed(2)},
      "eyelidClosure": ${ent.eyelidClosure.toFixed(2)},
      "pupilDilation": ${(ent.pupilDilation ?? 1.0).toFixed(2)},
      "squint": ${(ent.squint ?? 0.0).toFixed(2)},
      "browHeight": ${(ent.browHeight ?? 0.0).toFixed(2)},
      "browArch": ${(ent.browArch ?? 0.0).toFixed(2)},
      "browTilt": ${(ent.browTilt ?? 0.0).toFixed(2)},
      "browPinch": ${(ent.browPinch ?? 0.0).toFixed(2)},
      "browLidCoupling": ${(ent.browLidCoupling ?? 1.0).toFixed(2)},
      "saccadeAmp": ${(ent.saccadeAmp ?? 1.0).toFixed(2)},
      "blinkCadence": ${(ent.blinkCadence ?? 1.0).toFixed(2)},
      "catchlight": ${(ent.catchlight ?? 1.0).toFixed(2)}
    }`;
}).join(',\n')}
  }
}
\`\`\`
Round all numeric parameters to 2 decimal places. Ensure every specified emotion is included.`;
}

export function createEmptyOcularFrameState(): OcularFrameState {
  return {
    eyeState: 'eye-open',
    eyeBallX: 0,
    eyeBallY: 0,
    gazeXNorm: 0,
    gazeYNorm: 0,
    highlightX: 0,
    highlightY: 0,
    saccadeX: 0,
    saccadeY: 0,
    eyeLOpen: 1,
    eyeROpen: 1,
    eyeLSmile: 0,
    eyeRSmile: 0,
    browLY: 0,
    browRY: 0,
    blinkLeft: 0,
    blinkRight: 0,
    upperLidOpen: 0,
    upperLidOpenLeft: 0,
    upperLidOpenRight: 0,
    lowerLidRaise: 0,
    lowerLidRaiseLeft: 0,
    lowerLidRaiseRight: 0,
    outerSquint: 0,
    innerBrowLeft: 0,
    innerBrowRight: 0,
    browPeakLeft: 0,
    browPeakRight: 0,
    browTailLeft: 0,
    browTailRight: 0,
    browFurrow: 0,
    glabellaCrease: 0,
    foreheadCrease: 0,
    beatActive: false,
    headOffsetX: 0,
    headOffsetY: 0,
    headTiltRad: 0,
    headYaw: 0,
    headPitch: 0,
    AngleX: 0,
    AngleY: 0,
    microSaccadeX: 0,
    microSaccadeY: 0,
    isMicroSaccade: false,
    pupilScale: 1,
    irisScale: 1,
    squint: 0,
    emotionClosure: 0,
    browLidCoupling: 1.0,
    blinkCD: 3.8,
    mouseTargetPx: null,
    mouseMix: 0,
    catchlightBoost: 1,
    irisSparkle: 0.28,
    tearGlisten: 0.04,
    upperLidShadow: 0,
    _emotion: 'neutral',
    _speaking: false,
    _pauseMs: 0,
    _emphasis: false,
    _speechRate: 1.0,
    _loudness01: 0,
  };
}

/**
 * Zero-allocation version of computeOcularTargets for the 60fps animation loop.
 */
export function computeOcularTargetsInto(
  {
    timeSec,
    expression,
    gesture,
    openness,
    volumeDb = -60,
    peakHz = 0,
    speechRate = 1.0,
    pauseMs = 0,
    speaking,
    emphasis,
    isLive,
    eyebrowRaise = 0,
    browLidCoupling = 1.0,
    browSensitivity = 1.0,
  }: ComputeOcularInput,
  out: OcularFrameState
): OcularFrameState {
  const profile = EMOTION_EYE_PROFILES[expression] ?? EMOTION_EYE_PROFILES.neutral;
  const emoMap = activeEmotionOcularMap[expression] ?? activeEmotionOcularMap.neutral;

  const saccadeAmp = clamp(emoMap.saccadeAmp ?? 1.0, 0.0, 2.5);
  const driftScale = (isLive ? 1.0 : 0.5) * saccadeAmp;
  const driftX =
    driftScale > 0
      ? (Math.sin(timeSec * 0.75) * 0.012 + Math.sin(timeSec * 1.65) * 0.004) * driftScale
      : 0;
  const driftY =
    driftScale > 0
      ? (Math.cos(timeSec * 0.65) * 0.01 + Math.cos(timeSec * 1.45) * 0.003) * driftScale
      : 0;

  const eyeBallX = clamp(emoMap.pupilX + driftX, -1, 1);
  const eyeBallY = clamp(emoMap.pupilY + driftY, -1, 1);
  const dilation = clamp(emoMap.pupilDilation ?? 1.0, 0.6, 1.4);
  const pupilScale = clamp(profile.pupil * dilation, 0.55, 1.45);
  const baseEmoClosure = clamp(emoMap.eyelidClosure, -0.35, 1);

  computeNaturalBlinkInto(timeSec, expression, emoMap.blinkCadence ?? 1.0, _blinkScratch);

  const upperLidOpen = profile.upperLidOpen;
  const lowerLidRaise = profile.lowerLidRaise;
  const outerSquint = profile.outerSquint;
  const baseSquint = clamp(emoMap.squint ?? (outerSquint * 0.6), 0, 1.0);
  const effSensitivity = clamp(browSensitivity ?? 1.0, 0.2, 2.5);
  const emoBrow = emoMap.browHeight ?? (emoMap.pupilY * 0.3);
  const speechBrowAccent = isLive && emphasis ? 0.055 : 0;
  const speechSquint = isLive && openness > 0.56 ? (openness - 0.56) * 0.11 : 0;
  const rawBrowHeight = clamp(emoBrow + eyebrowRaise + speechBrowAccent, -1, 1);
  const browHeight = clamp(rawBrowHeight * effSensitivity, -1.5, 1.5);
  const effCoupling = clamp(emoMap.browLidCoupling ?? browLidCoupling ?? 1.0, 0, 2.0);
  const catchlight = clamp(emoMap.catchlight ?? 1.0, 0.4, 2.0);

  // Data-driven expressive brow curvature from emotion's browArch, browTilt, browPinch + sensitivity
  const emoArch = clamp(emoMap.browArch ?? 0.0, -1, 1) * effSensitivity;
  const emoTilt = clamp(emoMap.browTilt ?? 0.0, -1, 1) * effSensitivity;
  const emoPinch = clamp(emoMap.browPinch ?? 0.0, 0, 1) * effSensitivity;

  let innerDelta = clamp(browHeight - emoTilt * 0.58 - emoArch * 0.12, -1.5, 1.5);
  let peakDelta = clamp(browHeight + emoArch * 0.54, -1.5, 1.5);
  let tailDelta = clamp(browHeight * 0.88 + emoTilt * 0.46 - emoArch * 0.14, -1.5, 1.5);
  let asymLeft = 0;
  let asymRight = 0;

  if (expression === 'sarcastic' || expression === 'skeptical' || expression === 'confused') {
    asymLeft = -0.14 * effSensitivity;
    asymRight = 0.24 * effSensitivity;
  }

  // Manual negative eyebrowRaise or negative browHeight engages corrugator furrow + glabella pinch
  const furrowFromBrow = browHeight < 0 ? Math.min(1.2, -browHeight * 0.88) : 0;
  const browFurrow = clamp(
    Math.max(profile.outerSquint * 0.38 * effSensitivity, emoPinch, furrowFromBrow),
    0,
    1.25
  );
  const glabellaCrease = clamp(browFurrow * 0.92 + Math.max(0, -innerDelta) * 0.36, 0, 1.25);
  const effForeheadLift = Math.max(
    peakDelta + Math.max(asymLeft, asymRight) * 0.55,
    innerDelta * 0.85
  );
  const foreheadCrease = clamp(Math.max(0, effForeheadLift) * 0.92, 0, 1.25);

  // Biomechanical eyebrow-to-eyelid muscle coupling:
  // - Raising brows pulls the upper lid crease upward (widens eye aperture)
  // - Furrowing brows downward depresses the supraorbital hood & squints orbicularis oculi
  const lidDeltaFromBrow =
    rawBrowHeight >= 0
      ? -rawBrowHeight * 0.28 * effCoupling
      : -rawBrowHeight * 0.42 * effCoupling;
  const squintFromBrow = rawBrowHeight < 0 ? (-rawBrowHeight) * 0.24 * effCoupling : 0;
  const emotionClosure = clamp(baseEmoClosure + lidDeltaFromBrow, -0.35, 1.0);
  const effSquint = clamp(baseSquint + squintFromBrow + speechSquint, 0, 1.0);
  const upperLidShadow = clamp(
    Math.max(0, emotionClosure) * 0.42 + browFurrow * 0.35 * Math.min(1.3, effCoupling),
    0,
    1
  );

  // Head Pose Dynamics:
  const headProf = EMOTION_HEAD_PROFILES[expression] ?? EMOTION_HEAD_PROFILES.neutral;
  const loudness01 = clamp((volumeDb + 42) / 28, 0, 1);
  const effSpeaking = Boolean(speaking ?? (isLive && (openness > 0.042 || pauseMs < 260)));

  let headPitch = 0;
  let headYaw = 0;
  let headTiltRad = 0;
  let gazeHeadLeadX = 0;
  let gazeHeadLeadY = 0;

  if (!isLive) {
    headPitch = clamp(headProf.basePitch * 0.45, -0.45, 0.45);
    headYaw = clamp(headProf.baseYaw * 0.45, -0.45, 0.45);
    headTiltRad = clamp(headProf.baseRoll * 0.45, -0.06, 0.06);
    gazeHeadLeadX = headYaw * 0.12;
    gazeHeadLeadY = headPitch * 0.10;
  } else {
    const rawIdleT =
      openness > 0.055 || speaking === true
        ? 0
        : clamp((pauseMs - 240) / 640, 0, 1);
    const idleMix = rawIdleT * rawIdleT * (3 - 2 * rawIdleT);
    const speakMix = 1 - idleMix;

    // 1) Idle random head wandering (coprime episode periods + micro-nod events + breathing)
    let idlePitch = 0;
    let idleYaw = 0;
    let idleRoll = 0;
    if (idleMix > 0.002) {
      const idlePace = expression === 'fatigued' || expression === 'sad' || expression === 'bored'
        ? 0.72
        : expression === 'excited' || expression === 'anxious' || expression === 'playful'
          ? 1.18
          : 1.0;
      const idleAmp = expression === 'fatigued' || expression === 'sad' ? 0.78 : 1.0;

      const randPitch = sampleWanderEpisode(timeSec * idlePace, 2.53, 0.44, 13.7, 2.1, 0.24);
      const randYaw = sampleWanderEpisode(timeSec * idlePace, 2.97, 0.42, 19.3, 5.7, 0.30);
      const randRoll = sampleWanderEpisode(timeSec * idlePace, 3.41, 0.46, 23.9, 8.3, 0.32);

      // Occasional subtle idle nod / curious chin lift (~every 4.2s)
      const microSlot = Math.floor(timeSec / 4.17);
      const microLocal = (timeSec - microSlot * 4.17) / 4.17;
      const microHash = hash01(microSlot * 31.7 + 1.9);
      let microNod = 0;
      if (microHash > 0.45 && microLocal < 0.16) {
        const u = microLocal / 0.16;
        const bell = Math.sin(u * Math.PI);
        microNod = (microHash > 0.74 ? 0.16 : -0.18) * bell * bell;
      }

      const breathNod = Math.sin(timeSec * 1.38 - 0.45) * 0.052;
      idlePitch = clamp(
        headProf.basePitch * 0.42 + randPitch * 0.56 * idleAmp + microNod + breathNod,
        -0.85,
        0.85
      );
      idleYaw = clamp(
        headProf.baseYaw * 0.42 + randYaw * 0.62 * idleAmp + Math.sin(timeSec * 0.43) * 0.06,
        -0.85,
        0.85
      );
      idleRoll = clamp(
        headProf.baseRoll * 0.42 + randRoll * 0.072 * idleAmp + Math.sin(timeSec * 0.61 + 0.8) * 0.009,
        -0.11,
        0.11
      );
    }

    // 2) Speaking emotion-driven head choreography (posture + prosody nods + phrase turns + gesture)
    let speakPitch = 0;
    let speakYaw = 0;
    let speakRoll = 0;
    if (speakMix > 0.002) {
      const cad = headProf.cadence * clamp(speechRate, 0.72, 1.42);
      const vocalDrive = clamp(openness * 0.85 + loudness01 * 0.42, 0, 1.25);
      const isEmphatic = Boolean(emphasis || loudness01 > 0.62 || (peakHz ?? 0) > 1650);

      const phraseYaw = sampleWanderEpisode(timeSec, 1.95 / cad, 0.48, 17.1, 4.3, 0.22);
      const swayYaw = Math.sin(timeSec * 1.12 * cad + 0.5) * 0.44;
      speakYaw =
        headProf.baseYaw +
        (phraseYaw * 0.68 + swayYaw) * headProf.yawAmp * (0.48 + 0.52 * Math.min(1, vocalDrive + 0.25));

      const intonationPitch =
        (Math.sin(timeSec * 1.54 * cad) * 0.56 + Math.sin(timeSec * 2.78 * cad + 0.9) * 0.44) *
        headProf.nodAmp *
        0.48;
      const emphBoost = isEmphatic ? headProf.upwardOnEmphasis * 0.24 : 0;
      const beatCycle = Math.max(0, Math.sin(timeSec * 3.35 * cad));
      const beatNod =
        -vocalDrive *
        headProf.nodAmp *
        (0.32 + 0.68 * beatCycle) *
        (headProf.upwardOnEmphasis < -0.4 ? 1.15 : 0.74);
      speakPitch = headProf.basePitch + intonationPitch + beatNod + emphBoost;

      const rollWave =
        (Math.sin(timeSec * 1.24 * cad + 0.4) * 0.72 +
          Math.sin(timeSec * 2.18 * cad + 1.7) * 0.28) *
        headProf.rollAmp *
        (0.55 + 0.45 * Math.min(1, vocalDrive + 0.2));
      speakRoll = headProf.baseRoll + rollWave;

      if (gesture) {
        if (gesture.intent === 'negation') {
          speakYaw += Math.sin(timeSec * 6.4) * 0.26;
        } else if (gesture.intent === 'question') {
          speakPitch += 0.14;
          speakRoll += 0.032;
        } else if (gesture.intent === 'gratitude') {
          speakPitch -= 0.22;
        } else if (gesture.intent === 'thinking') {
          speakPitch += 0.12;
          speakYaw += 0.16;
          speakRoll -= 0.024;
        } else if (gesture.intent === 'emphasis') {
          speakPitch -= 0.08 * Math.min(1, vocalDrive + 0.25);
        }
      }

      speakPitch = clamp(speakPitch, -0.85, 0.85);
      speakYaw = clamp(speakYaw, -0.85, 0.85);
      speakRoll = clamp(speakRoll, -0.11, 0.11);
    }

    headPitch = idlePitch * idleMix + speakPitch * speakMix;
    headYaw = idleYaw * idleMix + speakYaw * speakMix;
    headTiltRad = idleRoll * idleMix + speakRoll * speakMix;

    // Subtle eye-gaze & head-motion coupling (idle glances lead slightly with head; speech retains viewer lock)
    gazeHeadLeadX = headYaw * (idleMix * 0.12 - speakMix * 0.05);
    gazeHeadLeadY = headPitch * (idleMix * 0.10 - speakMix * 0.04);
  }

  const finalEyeBallX = clamp(eyeBallX + gazeHeadLeadX, -1, 1);
  const finalEyeBallY = clamp(eyeBallY + gazeHeadLeadY, -1, 1);

  out.eyeState =
    _blinkScratch.left > 0.6
      ? 'closed'
      : emotionClosure >= 0.35
        ? 'half-closed'
        : emotionClosure <= -0.15
          ? 'wide-eye'
          : 'eye-open';
  out.eyeBallX = finalEyeBallX;
  out.eyeBallY = finalEyeBallY;
  out.gazeXNorm = finalEyeBallX;
  out.gazeYNorm = -finalEyeBallY;
  out.highlightX = finalEyeBallX * 0.6;
  out.highlightY = finalEyeBallY * 0.6;
  out.saccadeX = 0;
  out.saccadeY = 0;
  out.eyeLOpen = clamp((1 - _blinkScratch.left) * (1 - emotionClosure * 0.72), 0, 1.35);
  out.eyeROpen = clamp((1 - _blinkScratch.right) * (1 - emotionClosure * 0.72), 0, 1.35);
  out.eyeLSmile = clamp(profile.eyeSmile + effSquint * 0.35, 0, 1);
  out.eyeRSmile = clamp(profile.eyeSmile + effSquint * 0.35, 0, 1);
  out.browLY = clamp(browHeight + asymLeft * 0.4, -1.5, 1.5);
  out.browRY = clamp(browHeight + asymRight * 0.4, -1.5, 1.5);
  out.blinkLeft = _blinkScratch.left;
  out.blinkRight = _blinkScratch.right;
  out.upperLidOpen = upperLidOpen;
  out.upperLidOpenLeft = upperLidOpen;
  out.upperLidOpenRight = upperLidOpen;
  out.lowerLidRaise = lowerLidRaise;
  out.lowerLidRaiseLeft = lowerLidRaise;
  out.lowerLidRaiseRight = lowerLidRaise;
  out.outerSquint = outerSquint;
  out.innerBrowLeft = clamp(innerDelta + asymLeft * 0.5, -1.5, 1.5);
  out.innerBrowRight = clamp(innerDelta + asymRight * 0.5, -1.5, 1.5);
  out.browPeakLeft = clamp(peakDelta + asymLeft, -1.5, 1.5);
  out.browPeakRight = clamp(peakDelta + asymRight, -1.5, 1.5);
  out.browTailLeft = clamp(tailDelta + asymLeft * 0.5, -1.5, 1.5);
  out.browTailRight = clamp(tailDelta + asymRight * 0.5, -1.5, 1.5);
  out.browFurrow = browFurrow;
  out.glabellaCrease = glabellaCrease;
  out.foreheadCrease = foreheadCrease;
  out.beatActive = false;
  out.headOffsetX = 0;
  out.headOffsetY = 0;
  out.headTiltRad = headTiltRad;
  out.headYaw = headYaw;
  out.headPitch = headPitch;
  out.AngleX = headYaw * 12;
  out.AngleY = headPitch * 10;
  out.microSaccadeX = 0;
  out.microSaccadeY = 0;
  out.isMicroSaccade = false;
  out.pupilScale = pupilScale;
  out.irisScale = pupilScale;
  out.squint = effSquint;
  out.emotionClosure = emotionClosure;
  out.browLidCoupling = effCoupling;
  out.blinkCD = profile.blinkPeriodSec;
  out.mouseTargetPx = null;
  out.mouseMix = 0;
  out.catchlightBoost = catchlight;
  out.irisSparkle = 0.28;
  out.tearGlisten = 0.04;
  out.upperLidShadow = upperLidShadow;
  out._emotion = expression;
  out._speaking = effSpeaking;
  out._pauseMs = pauseMs;
  out._emphasis = Boolean(emphasis);
  out._speechRate = speechRate;
  out._loudness01 = loudness01;
  return out;
}

/**
 * Ultra-fast mathematical ocular state calculation:
 * - 0 regex, 0 string allocations, 0 mouse tracking
 * - Smooth multi-sine physiological drift prevents static stare
 * - Emotion -> Pupil Offset + Eyelid Closure mapping lookup
 * - Natural emotion-calibrated blink envelope
 */
export function computeOcularTargets(input: ComputeOcularInput): OcularFrameState {
  return computeOcularTargetsInto(input, createEmptyOcularFrameState());
}

function copyOcularStateInto(src: OcularFrameState, dst: OcularFrameState): void {
  dst.eyeState = src.eyeState;
  dst.eyeBallX = src.eyeBallX;
  dst.eyeBallY = src.eyeBallY;
  dst.gazeXNorm = src.gazeXNorm;
  dst.gazeYNorm = src.gazeYNorm;
  dst.highlightX = src.highlightX;
  dst.highlightY = src.highlightY;
  dst.saccadeX = src.saccadeX;
  dst.saccadeY = src.saccadeY;
  dst.eyeLOpen = src.eyeLOpen;
  dst.eyeROpen = src.eyeROpen;
  dst.eyeLSmile = src.eyeLSmile;
  dst.eyeRSmile = src.eyeRSmile;
  dst.browLY = src.browLY;
  dst.browRY = src.browRY;
  dst.gazeAversion = src.gazeAversion;
  dst.blinkLeft = src.blinkLeft;
  dst.blinkRight = src.blinkRight;
  dst.upperLidOpen = src.upperLidOpen;
  dst.upperLidOpenLeft = src.upperLidOpenLeft;
  dst.upperLidOpenRight = src.upperLidOpenRight;
  dst.lowerLidRaise = src.lowerLidRaise;
  dst.lowerLidRaiseLeft = src.lowerLidRaiseLeft;
  dst.lowerLidRaiseRight = src.lowerLidRaiseRight;
  dst.outerSquint = src.outerSquint;
  dst.innerBrowLeft = src.innerBrowLeft;
  dst.innerBrowRight = src.innerBrowRight;
  dst.browPeakLeft = src.browPeakLeft;
  dst.browPeakRight = src.browPeakRight;
  dst.browTailLeft = src.browTailLeft;
  dst.browTailRight = src.browTailRight;
  dst.browFurrow = src.browFurrow;
  dst.browTension = src.browTension;
  dst.glabellaCrease = src.glabellaCrease;
  dst.foreheadCrease = src.foreheadCrease;
  dst.beatActive = src.beatActive;
  dst.headOffsetX = src.headOffsetX;
  dst.headOffsetY = src.headOffsetY;
  dst.headTiltRad = src.headTiltRad;
  dst.headYaw = src.headYaw;
  dst.headPitch = src.headPitch;
  dst.AngleX = src.AngleX;
  dst.AngleY = src.AngleY;
  dst.microSaccadeX = src.microSaccadeX;
  dst.microSaccadeY = src.microSaccadeY;
  dst.isMicroSaccade = src.isMicroSaccade;
  dst.pupilScale = src.pupilScale;
  dst.irisScale = src.irisScale;
  dst.squint = src.squint;
  dst.emotionClosure = src.emotionClosure;
  dst.browLidCoupling = src.browLidCoupling;
  dst.blinkCD = src.blinkCD;
  dst.mouseTargetPx = src.mouseTargetPx;
  dst.mouseMix = src.mouseMix;
  dst.catchlightBoost = src.catchlightBoost;
  dst.irisSparkle = src.irisSparkle;
  dst.tearGlisten = src.tearGlisten;
  dst.upperLidShadow = src.upperLidShadow;
  dst._emotion = src._emotion;
  dst._speaking = src._speaking;
  dst._pauseMs = src._pauseMs;
  dst._emphasis = src._emphasis;
  dst._speechRate = src._speechRate;
  dst._loudness01 = src._loudness01;
}

/**
 * Zero-allocation exponential ocular interpolator for smooth emotion transitions.
 * Preserves crisp blinks while smoothly interpolating gaze, pupil offset, and eyelid closure.
 */
export class OcularSmoother {
  private readonly smoothed: OcularFrameState = createEmptyOcularFrameState();
  private initialized = false;
  private settling = false;

  reset(): void {
    this.initialized = false;
    this.settling = false;
  }

  isSettling(): boolean {
    return this.settling;
  }

  getCurrentState(): OcularFrameState | null {
    return this.initialized ? this.smoothed : null;
  }

  update(
    target: OcularFrameState,
    dtFrames: number,
    _scriptedEyeHold = false,
    transitionMs = 320
  ): OcularFrameState {
    const s = this.smoothed;
    if (!this.initialized || transitionMs <= 5) {
      copyOcularStateInto(target, s);
      this.initialized = true;
      this.settling = false;
      return s;
    }

    const dtSec = clamp((dtFrames * 16.667) / 1000, 0.001, 0.1);
    const k = 4.2 / Math.max(0.05, transitionMs / 1000);
    const step = 1 - Math.exp(-k * dtSec);

    s.eyeBallX = s.eyeBallX + (target.eyeBallX - s.eyeBallX) * step;
    s.eyeBallY = s.eyeBallY + (target.eyeBallY - s.eyeBallY) * step;
    s.gazeXNorm = s.eyeBallX;
    s.gazeYNorm = -s.eyeBallY;
    s.highlightX = s.eyeBallX * 0.6;
    s.highlightY = s.eyeBallY * 0.6;

    const curClosure = s.emotionClosure ?? 0;
    const tgtClosure = target.emotionClosure ?? 0;
    const nextClosure = curClosure + (tgtClosure - curClosure) * step;
    s.emotionClosure = nextClosure;

    s.upperLidOpen = s.upperLidOpen + (target.upperLidOpen - s.upperLidOpen) * step;
    s.upperLidOpenLeft = s.upperLidOpen;
    s.upperLidOpenRight = s.upperLidOpen;
    s.lowerLidRaise = s.lowerLidRaise + (target.lowerLidRaise - s.lowerLidRaise) * step;
    s.lowerLidRaiseLeft = s.lowerLidRaise;
    s.lowerLidRaiseRight = s.lowerLidRaise;
    s.outerSquint = s.outerSquint + (target.outerSquint - s.outerSquint) * step;
    s.squint = (s.squint ?? 0) + ((target.squint ?? 0) - (s.squint ?? 0)) * step;

    s.eyeLSmile = s.eyeLSmile + (target.eyeLSmile - s.eyeLSmile) * step;
    s.eyeRSmile = s.eyeRSmile + (target.eyeRSmile - s.eyeRSmile) * step;

    const curPupil = s.pupilScale ?? 1;
    const tgtPupil = target.pupilScale ?? 1;
    const nextPupil = curPupil + (tgtPupil - curPupil) * step;
    s.pupilScale = nextPupil;
    s.irisScale = nextPupil;

    s.browLY = s.browLY + (target.browLY - s.browLY) * step;
    s.browRY = s.browRY + (target.browRY - s.browRY) * step;
    s.innerBrowLeft = s.innerBrowLeft + (target.innerBrowLeft - s.innerBrowLeft) * step;
    s.innerBrowRight = s.innerBrowRight + (target.innerBrowRight - s.innerBrowRight) * step;
    s.browPeakLeft = s.browPeakLeft + (target.browPeakLeft - s.browPeakLeft) * step;
    s.browPeakRight = s.browPeakRight + (target.browPeakRight - s.browPeakRight) * step;
    s.browTailLeft = s.browTailLeft + (target.browTailLeft - s.browTailLeft) * step;
    s.browTailRight = s.browTailRight + (target.browTailRight - s.browTailRight) * step;
    s.browFurrow = s.browFurrow + (target.browFurrow - s.browFurrow) * step;
    s.glabellaCrease = s.glabellaCrease + (target.glabellaCrease - s.glabellaCrease) * step;
    s.foreheadCrease = s.foreheadCrease + (target.foreheadCrease - s.foreheadCrease) * step;
    const curCoupling = s.browLidCoupling ?? 1.0;
    const tgtCoupling = target.browLidCoupling ?? 1.0;
    s.browLidCoupling = curCoupling + (tgtCoupling - curCoupling) * step;

    // Keep fast blinks snappy and unlagged
    s.blinkLeft = target.blinkLeft;
    s.blinkRight = target.blinkRight;
    s.eyeLOpen = clamp((1 - s.blinkLeft) * (1 - nextClosure * 0.72), 0, 1.35);
    s.eyeROpen = clamp((1 - s.blinkRight) * (1 - nextClosure * 0.72), 0, 1.35);
    s.eyeState =
      s.blinkLeft > 0.6
        ? 'closed'
        : nextClosure >= 0.35
          ? 'half-closed'
          : nextClosure <= -0.15
            ? 'wide-eye'
            : 'eye-open';

    const curCatch = s.catchlightBoost ?? 1.0;
    const tgtCatch = target.catchlightBoost ?? 1.0;
    s.catchlightBoost = curCatch + (tgtCatch - curCatch) * step;

    const curShadow = s.upperLidShadow ?? 0;
    const tgtShadow = target.upperLidShadow ?? 0;
    s.upperLidShadow = curShadow + (tgtShadow - curShadow) * step;

    // Smooth biomechanical neck dynamics for head pitch, yaw, and tilt
    const neckStep = Math.min(step * 1.15, 1 - Math.exp(-5.6 * dtSec));
    s.headPitch = s.headPitch + (target.headPitch - s.headPitch) * neckStep;
    s.headYaw = s.headYaw + (target.headYaw - s.headYaw) * neckStep;
    s.headTiltRad = s.headTiltRad + (target.headTiltRad - s.headTiltRad) * neckStep;
    s.headOffsetX = s.headOffsetX + (target.headOffsetX - s.headOffsetX) * neckStep;
    s.headOffsetY = s.headOffsetY + (target.headOffsetY - s.headOffsetY) * neckStep;
    s.AngleX = s.headYaw * 12;
    s.AngleY = s.headPitch * 10;

    s.irisSparkle = target.irisSparkle;
    s.tearGlisten = target.tearGlisten;
    s.blinkCD = target.blinkCD;
    s._emotion = target._emotion;
    s._speaking = target._speaking;
    s._pauseMs = target._pauseMs;
    s._emphasis = target._emphasis;
    s._speechRate = target._speechRate;
    s._loudness01 = target._loudness01;

    const settled =
      Math.abs(s.eyeBallX - target.eyeBallX) <= 0.002 &&
      Math.abs(s.eyeBallY - target.eyeBallY) <= 0.002 &&
      Math.abs(nextClosure - tgtClosure) <= 0.002 &&
      Math.abs((s.squint ?? 0) - (target.squint ?? 0)) <= 0.004 &&
      Math.abs(nextPupil - tgtPupil) <= 0.004 &&
      Math.abs(s.browLY - target.browLY) <= 0.004 &&
      Math.abs(s.innerBrowLeft - target.innerBrowLeft) <= 0.004 &&
      Math.abs(s.browPeakLeft - target.browPeakLeft) <= 0.004 &&
      Math.abs(s.browFurrow - target.browFurrow) <= 0.004 &&
      Math.abs((s.catchlightBoost ?? 1.0) - tgtCatch) <= 0.005 &&
      Math.abs(s.headPitch - target.headPitch) <= 0.003 &&
      Math.abs(s.headYaw - target.headYaw) <= 0.003 &&
      Math.abs(s.headTiltRad - target.headTiltRad) <= 0.0008;

    if (settled) {
      s.eyeBallX = target.eyeBallX;
      s.eyeBallY = target.eyeBallY;
      s.gazeXNorm = target.eyeBallX;
      s.gazeYNorm = -target.eyeBallY;
      s.highlightX = target.eyeBallX * 0.6;
      s.highlightY = target.eyeBallY * 0.6;
      s.emotionClosure = tgtClosure;
      s.squint = target.squint;
      s.pupilScale = tgtPupil;
      s.irisScale = tgtPupil;
      s.browLY = target.browLY;
      s.browRY = target.browRY;
      s.innerBrowLeft = target.innerBrowLeft;
      s.innerBrowRight = target.innerBrowRight;
      s.browPeakLeft = target.browPeakLeft;
      s.browPeakRight = target.browPeakRight;
      s.browTailLeft = target.browTailLeft;
      s.browTailRight = target.browTailRight;
      s.browFurrow = target.browFurrow;
      s.glabellaCrease = target.glabellaCrease;
      s.foreheadCrease = target.foreheadCrease;
      s.browLidCoupling = tgtCoupling;
      s.catchlightBoost = tgtCatch;
      s.upperLidShadow = tgtShadow;
      s.headPitch = target.headPitch;
      s.headYaw = target.headYaw;
      s.headTiltRad = target.headTiltRad;
      s.headOffsetX = target.headOffsetX;
      s.headOffsetY = target.headOffsetY;
      s.AngleX = target.AngleX;
      s.AngleY = target.AngleY;
      this.settling = false;
    } else {
      this.settling = true;
    }
    return s;
  }
}
