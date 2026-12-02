import type {
  BigLaughConfig,
  DentalArchConfig,
  EyebrowConfig,
  EyebrowRenderMode,
  EyebrowStylePreset,
  EyeCustomConfig,
  EyelashConfig,
  EyelashStyle,
  EyeMaskPreset,
  EyeMaskShape,
  FaceLandmarks,
  GlassesFrameConfig,
  GlassesFrameShapePreset,
  GlassesLensFrame,
  MouthExpressiveConfig,
  MouthStyle,
  OPuckerConfig,
  Point2D,
  PupilSymmetryMode,
  SavedAnchorConfig,
} from '../types';
import { clampDentalArchConfig } from './dentalConfig';

const STORAGE_KEY = 'voxframe_saved_anchors_v1';
const DEFAULT_ANCHOR_STORAGE_KEY = 'voxframe_default_anchor_id_v1';

export const DEFAULT_EYE_RADIUS_NORM = 0.06;
export const MIN_EYE_RADIUS_NORM = 0.015;
export const MAX_EYE_RADIUS_NORM = 0.22;

export const DEFAULT_IRIS_SCALE = 1.0;
export const MIN_IRIS_SCALE = 0.45;
export const MAX_IRIS_SCALE = 1.45;

export const EYE_MASK_PRESETS: Record<Exclude<EyeMaskPreset, 'custom'>, EyeMaskShape> = {
  circle: {
    widthScale: 1.0,
    heightScale: 1.0,
    upperArch: 0.72,
    upperPeakX: 0,
    lowerArch: 0.72,
    lowerPeakX: 0,
    tiltDeg: 0,
    innerLift: 0,
    outerLift: 0,
    feather: 0.42,
  },
  almond: {
    widthScale: 1.04,
    heightScale: 0.62,
    upperArch: 0.56,
    upperPeakX: -0.06,
    lowerArch: 0.42,
    lowerPeakX: 0.08,
    tiltDeg: 4,
    innerLift: -0.05,
    outerLift: 0.06,
    feather: 0.46,
  },
  cat: {
    widthScale: 1.06,
    heightScale: 0.56,
    upperArch: 0.62,
    upperPeakX: 0.14,
    lowerArch: 0.36,
    lowerPeakX: -0.04,
    tiltDeg: 14,
    innerLift: -0.14,
    outerLift: 0.2,
    feather: 0.46,
  },
  droopy: {
    widthScale: 1.0,
    heightScale: 0.68,
    upperArch: 0.56,
    upperPeakX: -0.14,
    lowerArch: 0.52,
    lowerPeakX: 0.06,
    tiltDeg: -10,
    innerLift: 0.08,
    outerLift: -0.18,
    feather: 0.46,
  },
  anime: {
    widthScale: 0.96,
    heightScale: 0.96,
    upperArch: 0.88,
    upperPeakX: 0,
    lowerArch: 0.58,
    lowerPeakX: 0,
    tiltDeg: 2,
    innerLift: -0.04,
    outerLift: 0.04,
    feather: 0.38,
  },
  narrow: {
    widthScale: 1.08,
    heightScale: 0.36,
    upperArch: 0.4,
    upperPeakX: 0,
    lowerArch: 0.32,
    lowerPeakX: 0,
    tiltDeg: 3,
    innerLift: -0.03,
    outerLift: 0.04,
    feather: 0.48,
  },
};

export const DEFAULT_EYELASH_CONFIG: EyelashConfig = {
  enabled: false,
  style: 'natural',
  length: 1.0,
  density: 14,
  thickness: 1.0,
  curl: 0.55,
  outerFlare: 0.45,
  lowerLashes: false,
  lowerLength: 0.65,
  color: '#181016',
  opacity: 0.9,
};

export const EYELASH_STYLE_PRESETS: Record<EyelashStyle, Omit<EyelashConfig, 'enabled' | 'color'>> = {
  natural: {
    style: 'natural',
    length: 0.95,
    density: 15,
    thickness: 0.95,
    curl: 0.52,
    outerFlare: 0.38,
    lowerLashes: false,
    lowerLength: 0.6,
    opacity: 0.88,
  },
  wispy: {
    style: 'wispy',
    length: 1.15,
    density: 18,
    thickness: 0.9,
    curl: 0.72,
    outerFlare: 0.58,
    lowerLashes: true,
    lowerLength: 0.55,
    opacity: 0.9,
  },
  anime: {
    style: 'anime',
    length: 1.32,
    density: 9,
    thickness: 1.48,
    curl: 0.45,
    outerFlare: 0.72,
    lowerLashes: true,
    lowerLength: 0.72,
    opacity: 0.96,
  },
  dramatic: {
    style: 'dramatic',
    length: 1.55,
    density: 20,
    thickness: 1.35,
    curl: 0.85,
    outerFlare: 0.88,
    lowerLashes: true,
    lowerLength: 0.8,
    opacity: 0.95,
  },
  'lower-accent': {
    style: 'lower-accent',
    length: 1.05,
    density: 13,
    thickness: 1.08,
    curl: 0.58,
    outerFlare: 0.45,
    lowerLashes: true,
    lowerLength: 1.15,
    opacity: 0.92,
  },
};

export const DEFAULT_EYE_CUSTOM_CONFIG: EyeCustomConfig = {
  eyelidClosure: 0,
  maxEyelidClosure: 1,
  pupilOffsetX: 0,
  pupilOffsetY: 0,
  maskPreset: 'circle',
  mask: { ...EYE_MASK_PRESETS.circle },
  lashConfig: { ...DEFAULT_EYELASH_CONFIG },
  eyeStyle: 'standard',
  eyelidColor: 'auto',
  eyelidShadow: 1.0,
  irisColor: 'auto',
};

function clampNum(val: unknown, min: number, max: number, fallback: number, prec = 1000): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.round(Math.max(min, Math.min(max, val)) * prec) / prec;
}

export const DEFAULT_BIG_LAUGH_CONFIG: BigLaughConfig = {
  widthBoost: 1.35,
  cornerLift: 1.35,
  upperTeethReveal: 1.30,
  cheekLift: 1.25,
  idleAmount: 0.0,
  emotionCoupling: 0.70,
};

export const DEFAULT_O_PUCKER_CONFIG: OPuckerConfig = {
  pinchStrength: 1.35,
  ringRoundness: 1.35,
  lipProtrusion: 1.30,
  teethRecession: 0.78,
  idleAmount: 0.0,
  emotionCoupling: 0.40,
};

export const DEFAULT_MOUTH_EXPRESSIVE_CONFIG: MouthExpressiveConfig = {
  bigLaugh: { ...DEFAULT_BIG_LAUGH_CONFIG },
  oPucker: { ...DEFAULT_O_PUCKER_CONFIG },
};

export function clampMouthExpressiveConfig(raw: unknown): MouthExpressiveConfig {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Partial<MouthExpressiveConfig>;
  const rawLaugh = (src.bigLaugh && typeof src.bigLaugh === 'object' ? src.bigLaugh : {}) as Partial<BigLaughConfig>;
  const rawPucker = (src.oPucker && typeof src.oPucker === 'object' ? src.oPucker : {}) as Partial<OPuckerConfig>;
  return {
    bigLaugh: {
      widthBoost: clampNum(rawLaugh.widthBoost, 0.7, 2.2, DEFAULT_BIG_LAUGH_CONFIG.widthBoost, 100),
      cornerLift: clampNum(rawLaugh.cornerLift, 0, 2.5, DEFAULT_BIG_LAUGH_CONFIG.cornerLift, 100),
      upperTeethReveal: clampNum(rawLaugh.upperTeethReveal, 0, 2.2, DEFAULT_BIG_LAUGH_CONFIG.upperTeethReveal, 100),
      cheekLift: clampNum(rawLaugh.cheekLift, 0, 2.2, DEFAULT_BIG_LAUGH_CONFIG.cheekLift, 100),
      idleAmount: clampNum(rawLaugh.idleAmount, 0, 1.0, DEFAULT_BIG_LAUGH_CONFIG.idleAmount, 100),
      emotionCoupling: clampNum(rawLaugh.emotionCoupling, 0, 1.5, DEFAULT_BIG_LAUGH_CONFIG.emotionCoupling, 100),
    },
    oPucker: {
      pinchStrength: clampNum(rawPucker.pinchStrength, 0.4, 2.2, DEFAULT_O_PUCKER_CONFIG.pinchStrength, 100),
      ringRoundness: clampNum(rawPucker.ringRoundness, 0.4, 2.2, DEFAULT_O_PUCKER_CONFIG.ringRoundness, 100),
      lipProtrusion: clampNum(rawPucker.lipProtrusion, 0, 2.2, DEFAULT_O_PUCKER_CONFIG.lipProtrusion, 100),
      teethRecession: clampNum(rawPucker.teethRecession, 0, 1.0, DEFAULT_O_PUCKER_CONFIG.teethRecession, 100),
      idleAmount: clampNum(rawPucker.idleAmount, 0, 1.0, DEFAULT_O_PUCKER_CONFIG.idleAmount, 100),
      emotionCoupling: clampNum(rawPucker.emotionCoupling, 0, 1.5, DEFAULT_O_PUCKER_CONFIG.emotionCoupling, 100),
    },
  };
}

const clampedMouthExpressiveCache = new WeakMap<MouthExpressiveConfig, MouthExpressiveConfig>();

export function getMouthExpressiveConfigFast(
  raw?: MouthExpressiveConfig | null
): MouthExpressiveConfig {
  if (!raw) return DEFAULT_MOUTH_EXPRESSIVE_CONFIG;
  let cached = clampedMouthExpressiveCache.get(raw);
  if (!cached) {
    cached = clampMouthExpressiveConfig(raw);
    clampedMouthExpressiveCache.set(raw, cached);
  }
  return cached;
}

const VALID_LASH_STYLES: readonly EyelashStyle[] = [
  'natural',
  'wispy',
  'anime',
  'dramatic',
  'lower-accent',
];

export function clampEyelashConfig(raw: unknown): EyelashConfig {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Partial<EyelashConfig>;
  const style: EyelashStyle =
    typeof src.style === 'string' && VALID_LASH_STYLES.includes(src.style as EyelashStyle)
      ? (src.style as EyelashStyle)
      : DEFAULT_EYELASH_CONFIG.style;
  const color =
    typeof src.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(src.color.trim())
      ? src.color.trim()
      : DEFAULT_EYELASH_CONFIG.color;
  return {
    enabled: typeof src.enabled === 'boolean' ? src.enabled : false,
    style,
    length: clampNum(src.length, 0.25, 2.2, DEFAULT_EYELASH_CONFIG.length, 100),
    density: Math.round(clampNum(src.density, 4, 28, DEFAULT_EYELASH_CONFIG.density, 1)),
    thickness: clampNum(src.thickness, 0.4, 2.2, DEFAULT_EYELASH_CONFIG.thickness, 100),
    curl: clampNum(src.curl, -0.4, 1.2, DEFAULT_EYELASH_CONFIG.curl, 100),
    outerFlare: clampNum(src.outerFlare, 0, 1.0, DEFAULT_EYELASH_CONFIG.outerFlare, 100),
    lowerLashes: typeof src.lowerLashes === 'boolean' ? src.lowerLashes : false,
    lowerLength: clampNum(src.lowerLength, 0.2, 1.5, DEFAULT_EYELASH_CONFIG.lowerLength, 100),
    color,
    opacity: clampNum(src.opacity, 0.2, 1.0, DEFAULT_EYELASH_CONFIG.opacity, 100),
  };
}

export function clampEyeMaskShape(raw: unknown): EyeMaskShape {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Partial<EyeMaskShape>;
  const def = EYE_MASK_PRESETS.circle;
  return {
    widthScale: clampNum(src.widthScale, 0.55, 1.25, def.widthScale),
    heightScale: clampNum(src.heightScale, 0.18, 1.15, def.heightScale),
    upperArch: clampNum(src.upperArch, -0.25, 1.0, def.upperArch),
    upperPeakX: clampNum(src.upperPeakX, -0.45, 0.45, def.upperPeakX),
    lowerArch: clampNum(src.lowerArch, -0.25, 1.0, def.lowerArch),
    lowerPeakX: clampNum(src.lowerPeakX, -0.45, 0.45, def.lowerPeakX),
    tiltDeg: clampNum(src.tiltDeg, -35, 35, def.tiltDeg, 10),
    innerLift: clampNum(src.innerLift, -0.45, 0.45, def.innerLift),
    outerLift: clampNum(src.outerLift, -0.45, 0.45, def.outerLift),
    feather: clampNum(src.feather, 0, 1, def.feather),
  };
}

export function normalizeAutoOrHexColor(raw: unknown): string {
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) {
      return trimmed.toLowerCase();
    }
  }
  return 'auto';
}

export function clampEyeCustomConfig(raw: unknown): EyeCustomConfig {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Partial<EyeCustomConfig>;
  const validPresets: EyeMaskPreset[] = [
    'circle',
    'almond',
    'cat',
    'droopy',
    'anime',
    'narrow',
    'custom',
  ];
  const maskPreset: EyeMaskPreset =
    typeof src.maskPreset === 'string' && validPresets.includes(src.maskPreset as EyeMaskPreset)
      ? (src.maskPreset as EyeMaskPreset)
      : 'circle';
  const eyelidClosure = clampNum(src.eyelidClosure, 0, 1, 0);
  const maxEyelidClosure = clampNum(src.maxEyelidClosure, eyelidClosure, 1, 1);
  const eyeStyle =
    src.eyeStyle === 'anime' ||
    src.eyeStyle === 'chibi' ||
    src.eyeStyle === 'cartoon' ||
    src.eyeStyle === 'standard'
      ? src.eyeStyle
      : 'standard';
  const eyelidColor = normalizeAutoOrHexColor(src.eyelidColor);
  const eyelidShadow = clampNum(src.eyelidShadow, 0, 1.5, 1.0, 100);
  const irisColor = normalizeAutoOrHexColor(src.irisColor);
  return {
    eyelidClosure,
    maxEyelidClosure,
    pupilOffsetX: clampNum(src.pupilOffsetX, -1, 1, 0),
    pupilOffsetY: clampNum(src.pupilOffsetY, -1, 1, 0),
    maskPreset,
    mask: clampEyeMaskShape(src.mask ?? (maskPreset !== 'custom' ? EYE_MASK_PRESETS[maskPreset] : EYE_MASK_PRESETS.circle)),
    eyeStyle,
    eyelidColor,
    eyelidShadow,
    irisColor,
    ...(src.lashConfig ? { lashConfig: clampEyelashConfig(src.lashConfig) } : {}),
  };
}

export const DEFAULT_EYEBROW_CONFIG: EyebrowConfig = {
  style: 'original',
  overlayMode: 'warp',
  thickness: 1.0,
  archHeight: 0.18,
  tailSlope: 0.0,
  innerTilt: 0.0,
  lengthScale: 1.0,
  verticalOffset: 0.0,
  deformationSensitivity: 1.0,
  closureCoupling: 0.75,
  subBrowMuscleDeform: false,
  foreheadWrinkles: false,
  foreheadWrinkleIntensity: 1.0,
  color: '#2a1d1a',
  opacity: 0.88,
};

export const EYEBROW_STYLE_PRESETS: Record<
  EyebrowStylePreset,
  Omit<
    EyebrowConfig,
    | 'deformationSensitivity'
    | 'closureCoupling'
    | 'subBrowMuscleDeform'
    | 'foreheadWrinkles'
    | 'foreheadWrinkleIntensity'
    | 'color'
    | 'opacity'
  >
> = {
  original: {
    style: 'original',
    overlayMode: 'warp',
    thickness: 1.0,
    archHeight: 0.18,
    tailSlope: 0.0,
    innerTilt: 0.0,
    lengthScale: 1.0,
    verticalOffset: 0.0,
  },
  natural: {
    style: 'natural',
    overlayMode: 'blend',
    thickness: 1.0,
    archHeight: 0.28,
    tailSlope: 0.04,
    innerTilt: 0.0,
    lengthScale: 1.0,
    verticalOffset: 0.0,
  },
  arched: {
    style: 'arched',
    overlayMode: 'blend',
    thickness: 0.88,
    archHeight: 0.68,
    tailSlope: 0.24,
    innerTilt: 0.06,
    lengthScale: 1.04,
    verticalOffset: -0.05,
  },
  straight: {
    style: 'straight',
    overlayMode: 'blend',
    thickness: 1.12,
    archHeight: -0.18,
    tailSlope: -0.02,
    innerTilt: -0.04,
    lengthScale: 1.04,
    verticalOffset: 0.02,
  },
  thick: {
    style: 'thick',
    overlayMode: 'blend',
    thickness: 1.56,
    archHeight: 0.24,
    tailSlope: 0.08,
    innerTilt: 0.12,
    lengthScale: 1.08,
    verticalOffset: 0.02,
  },
  slanted: {
    style: 'slanted',
    overlayMode: 'blend',
    thickness: 1.16,
    archHeight: 0.12,
    tailSlope: 0.56,
    innerTilt: 0.24,
    lengthScale: 1.1,
    verticalOffset: -0.02,
  },
  worried: {
    style: 'worried',
    overlayMode: 'blend',
    thickness: 0.86,
    archHeight: 0.18,
    tailSlope: -0.46,
    innerTilt: -0.34,
    lengthScale: 0.96,
    verticalOffset: 0.04,
  },
  thin: {
    style: 'thin',
    overlayMode: 'draw',
    thickness: 0.56,
    archHeight: 0.42,
    tailSlope: 0.12,
    innerTilt: 0.0,
    lengthScale: 1.05,
    verticalOffset: -0.04,
  },
};

const VALID_EYEBROW_STYLES: readonly EyebrowStylePreset[] = [
  'original',
  'natural',
  'arched',
  'straight',
  'thick',
  'slanted',
  'worried',
  'thin',
];

const VALID_EYEBROW_MODES: readonly EyebrowRenderMode[] = ['warp', 'blend', 'draw'];

export function clampEyebrowConfig(raw: unknown): EyebrowConfig {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Partial<EyebrowConfig>;
  const style: EyebrowStylePreset =
    typeof src.style === 'string' && VALID_EYEBROW_STYLES.includes(src.style as EyebrowStylePreset)
      ? (src.style as EyebrowStylePreset)
      : DEFAULT_EYEBROW_CONFIG.style;
  const overlayMode: EyebrowRenderMode =
    typeof src.overlayMode === 'string' && VALID_EYEBROW_MODES.includes(src.overlayMode as EyebrowRenderMode)
      ? (src.overlayMode as EyebrowRenderMode)
      : DEFAULT_EYEBROW_CONFIG.overlayMode;
  const color =
    typeof src.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(src.color.trim())
      ? src.color.trim()
      : DEFAULT_EYEBROW_CONFIG.color;
  return {
    style,
    overlayMode,
    thickness: clampNum(src.thickness, 0.4, 2.2, DEFAULT_EYEBROW_CONFIG.thickness, 100),
    archHeight: clampNum(src.archHeight, -0.6, 1.0, DEFAULT_EYEBROW_CONFIG.archHeight, 100),
    tailSlope: clampNum(src.tailSlope, -0.8, 0.8, DEFAULT_EYEBROW_CONFIG.tailSlope, 100),
    innerTilt: clampNum(src.innerTilt, -0.6, 0.6, DEFAULT_EYEBROW_CONFIG.innerTilt, 100),
    lengthScale: clampNum(src.lengthScale, 0.7, 1.35, DEFAULT_EYEBROW_CONFIG.lengthScale, 100),
    verticalOffset: clampNum(src.verticalOffset, -0.5, 0.5, DEFAULT_EYEBROW_CONFIG.verticalOffset, 100),
    deformationSensitivity: clampNum(
      src.deformationSensitivity,
      0.2,
      2.5,
      DEFAULT_EYEBROW_CONFIG.deformationSensitivity,
      100
    ),
    closureCoupling: clampNum(
      src.closureCoupling,
      0,
      2.0,
      DEFAULT_EYEBROW_CONFIG.closureCoupling,
      100
    ),
    subBrowMuscleDeform:
      typeof src.subBrowMuscleDeform === 'boolean'
        ? src.subBrowMuscleDeform
        : DEFAULT_EYEBROW_CONFIG.subBrowMuscleDeform,
    foreheadWrinkles:
      typeof src.foreheadWrinkles === 'boolean'
        ? src.foreheadWrinkles
        : DEFAULT_EYEBROW_CONFIG.foreheadWrinkles,
    foreheadWrinkleIntensity: clampNum(
      src.foreheadWrinkleIntensity,
      0.2,
      2.0,
      DEFAULT_EYEBROW_CONFIG.foreheadWrinkleIntensity ?? 1.0,
      100
    ),
    color,
    opacity: clampNum(src.opacity, 0.15, 1.0, DEFAULT_EYEBROW_CONFIG.opacity, 100),
  };
}

const clampedEyebrowConfigCache = new WeakMap<EyebrowConfig, EyebrowConfig>();

export function getEyebrowConfigFast(lm: FaceLandmarks): EyebrowConfig {
  const raw = lm.eyebrowConfig;
  if (!raw) return DEFAULT_EYEBROW_CONFIG;
  let cached = clampedEyebrowConfigCache.get(raw);
  if (!cached) {
    cached = clampEyebrowConfig(raw);
    clampedEyebrowConfigCache.set(raw, cached);
  }
  return cached;
}

export function getEyebrowConfig(lm: FaceLandmarks): EyebrowConfig {
  if (!lm.eyebrowConfig) return { ...DEFAULT_EYEBROW_CONFIG };
  return clampEyebrowConfig(lm.eyebrowConfig);
}

export const DEFAULT_GLASSES_CONFIG: GlassesFrameConfig = {
  enabled: false,
  preset: 'rectangular',
  rimThickness: 12,
  bridgeWidth: 9,
  bridgeYOffset: -0.35,
  templeLength: 26,
  halfRimTopOnly: false,
  preserveOverlay: true,
  paintedMaskDataUrl: undefined,
  paintedMaskEnabled: true,
  left: { cx: 380, cy: 400, rx: 68, ry: 44, cornerRadius: 0.35, tiltDeg: 0 },
  right: { cx: 620, cy: 400, rx: 68, ry: 44, cornerRadius: 0.35, tiltDeg: 0 },
};

export const GLASSES_SHAPE_PRESETS: Record<
  GlassesFrameShapePreset,
  {
    aspectRatio: number; // ry / rx
    cornerRadius: number;
    tiltDeg: number;
    bridgeYOffset: number;
    halfRimTopOnly: boolean;
  }
> = {
  round: {
    aspectRatio: 0.94,
    cornerRadius: 1.0,
    tiltDeg: 0,
    bridgeYOffset: -0.1,
    halfRimTopOnly: false,
  },
  oval: {
    aspectRatio: 0.68,
    cornerRadius: 0.96,
    tiltDeg: 0,
    bridgeYOffset: -0.22,
    halfRimTopOnly: false,
  },
  rectangular: {
    aspectRatio: 0.65,
    cornerRadius: 0.35,
    tiltDeg: 0,
    bridgeYOffset: -0.35,
    halfRimTopOnly: false,
  },
  square: {
    aspectRatio: 0.86,
    cornerRadius: 0.25,
    tiltDeg: 0,
    bridgeYOffset: -0.35,
    halfRimTopOnly: false,
  },
  'cat-eye': {
    aspectRatio: 0.68,
    cornerRadius: 0.45,
    tiltDeg: 9,
    bridgeYOffset: -0.32,
    halfRimTopOnly: false,
  },
  'half-rim': {
    aspectRatio: 0.66,
    cornerRadius: 0.35,
    tiltDeg: 0,
    bridgeYOffset: -0.45,
    halfRimTopOnly: true,
  },
};

export function clampGlassesLensFrame(
  raw: Partial<GlassesLensFrame> | undefined,
  fallback: GlassesLensFrame
): GlassesLensFrame {
  return {
    cx: clampNum(raw?.cx, 20, 980, fallback.cx, 100),
    cy: clampNum(raw?.cy, 20, 980, fallback.cy, 100),
    rx: clampNum(raw?.rx, 15, 240, fallback.rx, 100),
    ry: clampNum(raw?.ry, 12, 200, fallback.ry, 100),
    cornerRadius: clampNum(raw?.cornerRadius, 0, 1, fallback.cornerRadius, 100),
    tiltDeg: clampNum(raw?.tiltDeg, -25, 25, fallback.tiltDeg, 10),
  };
}

export function deriveDefaultGlassesConfig(
  lm?: Partial<FaceLandmarks> | null,
  enabled = false
): GlassesFrameConfig {
  const lx = lm?.leftEye?.x ?? 380;
  const ly = lm?.leftEye?.y ?? 400;
  const rxEye = lm?.rightEye?.x ?? 620;
  const ryEye = lm?.rightEye?.y ?? 400;
  const eyeDist = Math.max(80, Math.hypot(rxEye - lx, ryEye - ly));
  const rx = clampNum(eyeDist * 0.35, 32, 160, 68, 10);
  const ry = clampNum(rx * 0.65, 22, 130, 44, 10);
  const lRad =
    typeof lm?.leftEyeRadius === 'number' && Number.isFinite(lm.leftEyeRadius)
      ? lm.leftEyeRadius * 1000
      : 60;
  const rRad =
    typeof lm?.rightEyeRadius === 'number' && Number.isFinite(lm.rightEyeRadius)
      ? lm.rightEyeRadius * 1000
      : 60;
  return {
    enabled,
    preset: 'rectangular',
    rimThickness: clampNum(eyeDist * 0.062, 6, 26, 12, 10),
    bridgeWidth: clampNum(eyeDist * 0.05, 4, 20, 9, 10),
    bridgeYOffset: -0.35,
    templeLength: clampNum(eyeDist * 0.14, 12, 50, 26, 10),
    halfRimTopOnly: false,
    preserveOverlay: true,
    left: {
      cx: clampNum(lx, 40, 960, 380, 100),
      cy: clampNum(ly + lRad * 0.06, 40, 960, 400, 100),
      rx,
      ry,
      cornerRadius: 0.35,
      tiltDeg: 0,
    },
    right: {
      cx: clampNum(rxEye, 40, 960, 620, 100),
      cy: clampNum(ryEye + rRad * 0.06, 40, 960, 400, 100),
      rx,
      ry,
      cornerRadius: 0.35,
      tiltDeg: 0,
    },
  };
}

export function clampGlassesConfig(
  raw?: Partial<GlassesFrameConfig> | null,
  lm?: Partial<FaceLandmarks> | null
): GlassesFrameConfig {
  const base = lm ? deriveDefaultGlassesConfig(lm, false) : DEFAULT_GLASSES_CONFIG;
  const src = raw ?? {};
  const preset: GlassesFrameShapePreset =
    src.preset === 'round' ||
    src.preset === 'oval' ||
    src.preset === 'rectangular' ||
    src.preset === 'square' ||
    src.preset === 'cat-eye' ||
    src.preset === 'half-rim'
      ? src.preset
      : base.preset;
  return {
    enabled: Boolean(src.enabled),
    preset,
    rimThickness: clampNum(src.rimThickness, 4, 44, base.rimThickness, 10),
    bridgeWidth: clampNum(src.bridgeWidth, 0, 28, base.bridgeWidth, 10),
    bridgeYOffset: clampNum(src.bridgeYOffset, -0.8, 0.8, base.bridgeYOffset, 100),
    templeLength: clampNum(src.templeLength, 0, 80, base.templeLength, 10),
    halfRimTopOnly:
      typeof src.halfRimTopOnly === 'boolean' ? src.halfRimTopOnly : Boolean(base.halfRimTopOnly),
    preserveOverlay:
      typeof src.preserveOverlay === 'boolean' ? src.preserveOverlay : true,
    paintedMaskDataUrl:
      typeof src.paintedMaskDataUrl === 'string' && src.paintedMaskDataUrl.length > 20
        ? src.paintedMaskDataUrl
        : undefined,
    paintedMaskEnabled:
      typeof src.paintedMaskEnabled === 'boolean' ? src.paintedMaskEnabled : true,
    left: clampGlassesLensFrame(src.left, base.left),
    right: clampGlassesLensFrame(src.right, base.right),
  };
}

interface DecodedMaskCache {
  dataUrl: string;
  width: number;
  height: number;
  alpha: Uint8Array;
}

let _cachedMaskRaster: DecodedMaskCache | null = null;
let _pendingMaskDataUrl: string | null = null;
let _paintedMaskVersion = 0;

export function getPaintedGlassesMaskVersion(): number {
  return _paintedMaskVersion;
}

export function setLivePaintedMaskRaster(
  dataUrl: string,
  width: number,
  height: number,
  alpha: Uint8Array
) {
  _cachedMaskRaster = { dataUrl, width, height, alpha };
  _paintedMaskVersion++;
}

export function isPointInsidePaintedGlassesMask(
  x: number,
  y: number,
  dataUrl: string
): boolean {
  if (_cachedMaskRaster && _cachedMaskRaster.dataUrl === dataUrl) {
    const mx = Math.floor((x / 1000) * _cachedMaskRaster.width);
    const my = Math.floor((y / 1000) * _cachedMaskRaster.height);
    if (mx >= 0 && mx < _cachedMaskRaster.width && my >= 0 && my < _cachedMaskRaster.height) {
      return _cachedMaskRaster.alpha[my * _cachedMaskRaster.width + mx] > 60;
    }
    return false;
  }

  if (_pendingMaskDataUrl !== dataUrl && typeof Image !== 'undefined') {
    _pendingMaskDataUrl = dataUrl;
    const img = new Image();
    img.onload = () => {
      try {
        const w = 500;
        const h = 500;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, w, h);
        const imgData = ctx.getImageData(0, 0, w, h);
        const src = imgData.data;
        const alpha = new Uint8Array(w * h);
        for (let i = 0, j = 3; j < src.length; i++, j += 4) {
          alpha[i] = src[j] > 20 || src[j - 1] > 20 || src[j - 2] > 20 ? 255 : 0;
        }
        _cachedMaskRaster = { dataUrl, width: w, height: h, alpha };
        _paintedMaskVersion++;
        _pendingMaskDataUrl = null;
      } catch {
        _pendingMaskDataUrl = null;
      }
    };
    img.onerror = () => {
      _pendingMaskDataUrl = null;
    };
    img.src = dataUrl;
  }

  return false;
}

const clampedGlassesConfigCache = new WeakMap<GlassesFrameConfig, GlassesFrameConfig>();

export function getGlassesConfigFast(lm: FaceLandmarks): GlassesFrameConfig {
  const raw = lm.glassesConfig;
  if (!raw) return DEFAULT_GLASSES_CONFIG;
  let cached = clampedGlassesConfigCache.get(raw);
  if (!cached) {
    cached = clampGlassesConfig(raw, lm);
    clampedGlassesConfigCache.set(raw, cached);
  }
  return cached;
}

export function getGlassesConfig(lm: FaceLandmarks): GlassesFrameConfig {
  if (!lm.glassesConfig) return deriveDefaultGlassesConfig(lm, false);
  return clampGlassesConfig(lm.glassesConfig, lm);
}

export function isPointInsideGlassesFrame(
  x: number,
  y: number,
  cfg: GlassesFrameConfig
): boolean {
  if (!cfg.enabled) return false;

  // 1. Check custom hand-painted protection mask
  if (cfg.paintedMaskDataUrl && (cfg.paintedMaskEnabled ?? true)) {
    if (isPointInsidePaintedGlassesMask(x, y, cfg.paintedMaskDataUrl)) {
      return true;
    }
  }

  const checkLens = (lens: GlassesLensFrame) => {
    const rad = (lens.tiltDeg * Math.PI) / 180;
    const cosR = Math.cos(-rad);
    const sinR = Math.sin(-rad);
    const dx = x - lens.cx;
    const dy = y - lens.cy;
    const lx = dx * cosR - dy * sinR;
    const ly = dx * sinR + dy * cosR;

    if (cfg.halfRimTopOnly && ly > 0) return false;

    const rx = Math.max(5, lens.rx);
    const ry = Math.max(5, lens.ry);
    const nx = lx / rx;
    const ny = ly / ry;
    const p = 2 / Math.max(0.15, lens.cornerRadius);
    const dist = Math.pow(Math.pow(Math.abs(nx), p) + Math.pow(Math.abs(ny), p), 1 / p);

    const rimNorm = cfg.rimThickness / Math.min(rx, ry);
    if (dist <= 1.0 + rimNorm) {
      if (cfg.halfRimTopOnly && ly > ry * 0.15) return false;
      return true;
    }
    return false;
  };

  if (checkLens(cfg.left) || checkLens(cfg.right)) return true;

  if (cfg.bridgeWidth > 0) {
    const leftInnerX = cfg.left.cx + cfg.left.rx * 0.85;
    const rightInnerX = cfg.right.cx - cfg.right.rx * 0.85;
    const bridgeMinX = Math.min(leftInnerX, rightInnerX);
    const bridgeMaxX = Math.max(leftInnerX, rightInnerX);
    const bridgeY = (cfg.left.cy + cfg.right.cy) * 0.5 + cfg.bridgeYOffset * cfg.left.ry;
    const halfThick = Math.max(2, cfg.bridgeWidth * 0.5);
    if (
      x >= bridgeMinX &&
      x <= bridgeMaxX &&
      y >= bridgeY - halfThick &&
      y <= bridgeY + halfThick
    ) {
      return true;
    }
  }

  if (cfg.templeLength > 0) {
    const leftOuterX = cfg.left.cx - cfg.left.rx;
    const rightOuterX = cfg.right.cx + cfg.right.rx;
    const templeY = cfg.left.cy - cfg.left.ry * 0.25;
    const halfThick = Math.max(2, cfg.rimThickness * 0.45);
    if (
      (x >= leftOuterX - cfg.templeLength &&
        x <= leftOuterX &&
        Math.abs(y - templeY) <= halfThick) ||
      (x >= rightOuterX &&
        x <= rightOuterX + cfg.templeLength &&
        Math.abs(y - templeY) <= halfThick)
    ) {
      return true;
    }
  }

  return false;
}

const clampedEyeConfigCache = new WeakMap<EyeCustomConfig, EyeCustomConfig>();

/**
 * Fast cached eye config accessor for 60fps render loop (zero allocations on cache hit).
 */
export function getEyeCustomConfigFast(lm: FaceLandmarks, side: 'left' | 'right'): EyeCustomConfig {
  const raw = side === 'left' ? lm.leftEyeConfig : lm.rightEyeConfig;
  if (!raw) return DEFAULT_EYE_CUSTOM_CONFIG;
  let cached = clampedEyeConfigCache.get(raw);
  if (!cached) {
    cached = clampEyeCustomConfig(raw);
    clampedEyeConfigCache.set(raw, cached);
  }
  return cached;
}

export function getEyeCustomConfig(lm: FaceLandmarks, side: 'left' | 'right'): EyeCustomConfig {
  const raw = side === 'left' ? lm.leftEyeConfig : lm.rightEyeConfig;
  if (!raw) {
    return {
      ...DEFAULT_EYE_CUSTOM_CONFIG,
      mask: { ...EYE_MASK_PRESETS.circle },
    };
  }
  return clampEyeCustomConfig(raw);
}

/**
 * Updates left and right eye initial pupil/iris offsets symmetrically.
 * - 'parallel' (binocular gaze): both eyes shift identically (+X = viewer right, +Y = up).
 * - 'mirror' (facial symmetry): opposite horizontal offsets across the nose bridge, identical vertical offset.
 */
export function applySymmetricPupilPosition(
  lm: FaceLandmarks,
  sourceSide: 'left' | 'right',
  rawX: number,
  rawY: number,
  symmetryMode: PupilSymmetryMode = 'parallel'
): FaceLandmarks {
  let x = clampNum(rawX, -1, 1, 0, 100);
  let y = clampNum(rawY, -1, 1, 0, 100);
  const mag = Math.hypot(x, y);
  if (mag > 1) {
    x = Math.round((x / mag) * 100) / 100;
    y = Math.round((y / mag) * 100) / 100;
  }
  const otherX = symmetryMode === 'mirror' ? (x === 0 ? 0 : -x) : x;
  const leftX = sourceSide === 'left' ? x : otherX;
  const rightX = sourceSide === 'right' ? x : otherX;

  const next = cloneLandmarks(lm);
  const leftCur = getEyeCustomConfig(next, 'left');
  const rightCur = getEyeCustomConfig(next, 'right');
  next.leftEyeConfig = clampEyeCustomConfig({
    ...leftCur,
    pupilOffsetX: leftX,
    pupilOffsetY: y,
  });
  next.rightEyeConfig = clampEyeCustomConfig({
    ...rightCur,
    pupilOffsetX: rightX,
    pupilOffsetY: y,
  });
  return next;
}

export function syncSymmetricPupils(
  lm: FaceLandmarks,
  referenceSide: 'left' | 'right' = 'left',
  symmetryMode: PupilSymmetryMode = 'parallel'
): FaceLandmarks {
  const refCfg = getEyeCustomConfig(lm, referenceSide);
  return applySymmetricPupilPosition(
    lm,
    referenceSide,
    refCfg.pupilOffsetX,
    refCfg.pupilOffsetY,
    symmetryMode
  );
}

export function syncEyeConfigsConsistent(
  lm: FaceLandmarks,
  sourceSide: 'left' | 'right' = 'left',
  symmetryMode: PupilSymmetryMode = 'parallel'
): FaceLandmarks {
  const next = cloneLandmarks(lm);
  const srcCfg = clampEyeCustomConfig(getEyeCustomConfig(next, sourceSide));
  const otherPupilX =
    symmetryMode === 'mirror'
      ? (srcCfg.pupilOffsetX === 0 ? 0 : -srcCfg.pupilOffsetX)
      : srcCfg.pupilOffsetX;

  const cloneForSide = (pupilX: number): EyeCustomConfig => ({
    ...srcCfg,
    pupilOffsetX: pupilX,
    mask: { ...srcCfg.mask },
    ...(srcCfg.lashConfig ? { lashConfig: { ...srcCfg.lashConfig } } : {}),
  });

  next.leftEyeConfig = cloneForSide(sourceSide === 'left' ? srcCfg.pupilOffsetX : otherPupilX);
  next.rightEyeConfig = cloneForSide(sourceSide === 'right' ? srcCfg.pupilOffsetX : otherPupilX);

  const sharedIrisScale = getEyeIrisScale(next, sourceSide);
  next.leftIrisScale = sharedIrisScale;
  next.rightIrisScale = sharedIrisScale;
  next.syncBothEyes = true;
  return next;
}

function isCustomSingleEyeConfig(cfg?: EyeCustomConfig): boolean {
  if (!cfg) return false;
  if (cfg.lashConfig?.enabled) return true;
  if (cfg.eyeStyle && cfg.eyeStyle !== 'standard') return true;
  if (cfg.eyelidColor && cfg.eyelidColor !== 'auto') return true;
  if (typeof cfg.eyelidShadow === 'number' && Math.abs(cfg.eyelidShadow - 1.0) > 0.02) return true;
  if (cfg.irisColor && cfg.irisColor !== 'auto') return true;
  if (cfg.eyelidClosure > 0.005) return true;
  if (typeof cfg.maxEyelidClosure === 'number' && cfg.maxEyelidClosure < 0.995) return true;
  if (Math.abs(cfg.pupilOffsetX) > 0.005 || Math.abs(cfg.pupilOffsetY) > 0.005) return true;
  if (cfg.maskPreset !== 'circle') return true;
  const d = EYE_MASK_PRESETS.circle;
  const m = cfg.mask;
  return (
    Math.abs(m.widthScale - d.widthScale) > 0.01 ||
    Math.abs(m.heightScale - d.heightScale) > 0.01 ||
    Math.abs(m.upperArch - d.upperArch) > 0.01 ||
    Math.abs(m.upperPeakX - d.upperPeakX) > 0.01 ||
    Math.abs(m.lowerArch - d.lowerArch) > 0.01 ||
    Math.abs(m.lowerPeakX - d.lowerPeakX) > 0.01 ||
    Math.abs(m.tiltDeg - d.tiltDeg) > 0.5 ||
    Math.abs(m.innerLift - d.innerLift) > 0.01 ||
    Math.abs(m.outerLift - d.outerLift) > 0.01 ||
    Math.abs(m.feather - d.feather) > 0.02
  );
}

export function hasCustomEyeConfig(lm: FaceLandmarks): boolean {
  if (!lm.leftEyeConfig && !lm.rightEyeConfig) return false;
  return isCustomSingleEyeConfig(lm.leftEyeConfig) || isCustomSingleEyeConfig(lm.rightEyeConfig);
}

export interface EyeMaskBezier {
  inner: Point2D;
  outer: Point2D;
  upperPeak: Point2D;
  lowerTrough: Point2D;
  u1c1: Point2D;
  u1c2: Point2D;
  u2c1: Point2D;
  u2c2: Point2D;
  l1c1: Point2D;
  l1c2: Point2D;
  l2c1: Point2D;
  l2c2: Point2D;
  closure: number;
}

export function createEmptyEyeMaskBezier(): EyeMaskBezier {
  return {
    inner: { x: 0, y: 0 },
    outer: { x: 0, y: 0 },
    upperPeak: { x: 0, y: 0 },
    lowerTrough: { x: 0, y: 0 },
    u1c1: { x: 0, y: 0 },
    u1c2: { x: 0, y: 0 },
    u2c1: { x: 0, y: 0 },
    u2c2: { x: 0, y: 0 },
    l1c1: { x: 0, y: 0 },
    l1c2: { x: 0, y: 0 },
    l2c1: { x: 0, y: 0 },
    l2c2: { x: 0, y: 0 },
    closure: 0,
  };
}

const kCircleBezier = 0.55228;

/**
 * Computes exact 4-segment cubic Bezier eye aperture mask into an existing EyeMaskBezier struct
 * with zero heap allocations.
 */
export function computeEyeMaskBezierInto(
  cx: number,
  cy: number,
  r: number,
  side: 'left' | 'right',
  cfg: EyeCustomConfig,
  effectiveClosure: number,
  out: EyeMaskBezier
): EyeMaskBezier {
  const sign = side === 'left' ? -1 : 1; // -sign = inner corner (toward nose), +sign = outer corner (toward ear)
  const m = cfg.mask;
  const halfW = r * m.widthScale;
  const cl = effectiveClosure < 0 ? 0 : effectiveClosure > 1 ? 1 : effectiveClosure;
  const widen = effectiveClosure < 0 ? (effectiveClosure < -0.35 ? 0.35 : -effectiveClosure) : 0;
  const ryOpen = r * m.heightScale * (1 + widen * 0.65);

  const tiltRad = (m.tiltDeg * Math.PI) / 180;
  const rot = -sign * tiltRad;
  const cosR = Math.cos(rot);
  const sinR = Math.sin(rot);

  const innerLx = -sign * halfW;
  const innerLy = -m.innerLift * r;
  const outerLx = sign * halfW;
  const outerLy = -m.outerLift * r;

  const upperOpenY = -ryOpen;
  const lowerOpenY = ryOpen;
  // Upper lid travels ~78% downward, lower lid rises ~22% to meet naturally along lash slit at cl = 1
  const meetLy = upperOpenY * 0.22 + lowerOpenY * 0.78;
  const upperLy = upperOpenY * (1 - cl) + meetLy * cl;
  const lowerLy = lowerOpenY * (1 - cl) + meetLy * cl;

  const upperPeakLx = sign * m.upperPeakX * halfW;
  const lowerTroughLx = sign * m.lowerPeakX * halfW;

  const uClampedArch = Math.max(-0.25, Math.min(1.0, m.upperArch));
  const uT = uClampedArch / 0.72;
  const uBaseK = Math.max(0.04, Math.min(0.86, kCircleBezier * uT));
  const uKv = uBaseK * (1 - cl * 0.65) + 0.18 * cl;
  const uKh = uBaseK * (1 - cl * 0.25) + 0.42 * cl;
  const uInset = uT < 1 ? Math.max(0, 1 - uT) * 0.26 * (1 - cl) + cl * 0.2 : 0;

  const lClampedArch = Math.max(-0.25, Math.min(1.0, m.lowerArch));
  const lT = lClampedArch / 0.72;
  const lBaseK = Math.max(0.04, Math.min(0.86, kCircleBezier * lT));
  const lKv = lBaseK * (1 - cl * 0.65) + 0.18 * cl;
  const lKh = lBaseK * (1 - cl * 0.25) + 0.42 * cl;
  const lInset = lT < 1 ? Math.max(0, 1 - lT) * 0.26 * (1 - cl) + cl * 0.2 : 0;

  const s1dx = upperPeakLx - innerLx;
  const s1dy = upperLy - innerLy;
  const s2dx = outerLx - upperPeakLx;
  const s2dy = outerLy - upperLy;

  const s3dx = lowerTroughLx - outerLx;
  const s3dy = lowerLy - outerLy;
  const s4dx = innerLx - lowerTroughLx;
  const s4dy = innerLy - lowerLy;

  out.inner.x = cx + innerLx * cosR - innerLy * sinR;
  out.inner.y = cy + innerLx * sinR + innerLy * cosR;

  out.outer.x = cx + outerLx * cosR - outerLy * sinR;
  out.outer.y = cy + outerLx * sinR + outerLy * cosR;

  out.upperPeak.x = cx + upperPeakLx * cosR - upperLy * sinR;
  out.upperPeak.y = cy + upperPeakLx * sinR + upperLy * cosR;

  out.lowerTrough.x = cx + lowerTroughLx * cosR - lowerLy * sinR;
  out.lowerTrough.y = cy + lowerTroughLx * sinR + lowerLy * cosR;

  let lx = innerLx + s1dx * uInset;
  let ly = innerLy + s1dy * uKv;
  out.u1c1.x = cx + lx * cosR - ly * sinR;
  out.u1c1.y = cy + lx * sinR + ly * cosR;

  lx = upperPeakLx - s1dx * uKh;
  ly = upperLy;
  out.u1c2.x = cx + lx * cosR - ly * sinR;
  out.u1c2.y = cy + lx * sinR + ly * cosR;

  lx = upperPeakLx + s2dx * uKh;
  ly = upperLy;
  out.u2c1.x = cx + lx * cosR - ly * sinR;
  out.u2c1.y = cy + lx * sinR + ly * cosR;

  lx = outerLx - s2dx * uInset;
  ly = outerLy - s2dy * uKv;
  out.u2c2.x = cx + lx * cosR - ly * sinR;
  out.u2c2.y = cy + lx * sinR + ly * cosR;

  lx = outerLx + s3dx * lInset;
  ly = outerLy + s3dy * lKv;
  out.l1c1.x = cx + lx * cosR - ly * sinR;
  out.l1c1.y = cy + lx * sinR + ly * cosR;

  lx = lowerTroughLx - s3dx * lKh;
  ly = lowerLy;
  out.l1c2.x = cx + lx * cosR - ly * sinR;
  out.l1c2.y = cy + lx * sinR + ly * cosR;

  lx = lowerTroughLx + s4dx * lKh;
  ly = lowerLy;
  out.l2c1.x = cx + lx * cosR - ly * sinR;
  out.l2c1.y = cy + lx * sinR + ly * cosR;

  lx = innerLx - s4dx * lInset;
  ly = innerLy - s4dy * lKv;
  out.l2c2.x = cx + lx * cosR - ly * sinR;
  out.l2c2.y = cy + lx * sinR + ly * cosR;

  out.closure = cl;
  return out;
}

/**
 * Computes exact 4-segment cubic Bezier eye aperture mask over the circular eye base (cx, cy, r),
 * incorporating mask shape parameters and eyelid closure (0..1).
 * Symmetric across left/right eyes; zero DOM/canvas allocations.
 */
export function computeEyeMaskBezier(
  cx: number,
  cy: number,
  r: number,
  side: 'left' | 'right',
  cfg: EyeCustomConfig,
  effectiveClosure: number
): EyeMaskBezier {
  return computeEyeMaskBezierInto(
    cx,
    cy,
    r,
    side,
    cfg,
    effectiveClosure,
    createEmptyEyeMaskBezier()
  );
}

export function clampEyeNormalizedRadius(val: unknown): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) {
    return DEFAULT_EYE_RADIUS_NORM;
  }
  return Math.round(Math.max(MIN_EYE_RADIUS_NORM, Math.min(MAX_EYE_RADIUS_NORM, val)) * 10000) / 10000;
}

export function getEyeNormalizedRadius(lm: FaceLandmarks, side: 'left' | 'right'): number {
  const raw = side === 'left' ? lm.leftEyeRadius : lm.rightEyeRadius;
  return clampEyeNormalizedRadius(raw);
}

export function clampEyeIrisScale(val: unknown): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) {
    return DEFAULT_IRIS_SCALE;
  }
  return Math.round(Math.max(MIN_IRIS_SCALE, Math.min(MAX_IRIS_SCALE, val)) * 1000) / 1000;
}

export function getEyeIrisScale(lm: FaceLandmarks, side: 'left' | 'right'): number {
  const raw = side === 'left' ? lm.leftIrisScale : lm.rightIrisScale;
  return clampEyeIrisScale(raw);
}

function isValidPoint(pt: unknown): pt is Point2D {
  if (!pt || typeof pt !== 'object') return false;
  const p = pt as { x?: unknown; y?: unknown };
  return (
    typeof p.x === 'number' &&
    Number.isFinite(p.x) &&
    typeof p.y === 'number' &&
    Number.isFinite(p.y)
  );
}

function roundSub(v: number): number {
  return Math.max(10, Math.min(990, Math.round(v * 100) / 100));
}

export function deriveLipSubAnchors(lm: FaceLandmarks): {
  innerCornerLeft: Point2D;
  innerCornerRight: Point2D;
  upperLipLeft: Point2D;
  upperLipRight: Point2D;
  lowerLipLeft: Point2D;
  lowerLipRight: Point2D;
  upperInnerLip: Point2D;
  lowerInnerLip: Point2D;
  mouthOpenCenter: Point2D;
} {
  const { mouthLeft: ml, mouthRight: mr, upperLip: ul, lowerLip: ll } = lm;
  const mouthDx = mr.x - ml.x;
  const mouthDy = mr.y - ml.y;
  const mouthW = Math.max(10, Math.hypot(mouthDx, mouthDy));
  const lipVecX = ll.x - ul.x;
  const lipVecY = ll.y - ul.y;
  const lipThickness = Math.max(2, Math.hypot(lipVecX, lipVecY));
  // Local "down" perpendicular to mouth chord (equals (0, 1) when horizontal)
  const perpX = -mouthDy / mouthW;
  const perpY = mouthDx / mouthW;

  const upperInnerLip: Point2D = isValidPoint(lm.upperInnerLip)
    ? { ...lm.upperInnerLip }
    : {
        x: roundSub((ul.x + ml.x + mr.x) * 0.25 + ul.x * 0.5 + perpX * lipThickness * 0.34),
        y: roundSub(ul.y + perpY * lipThickness * 0.34),
      };

  const lowerInnerLip: Point2D = isValidPoint(lm.lowerInnerLip)
    ? { ...lm.lowerInnerLip }
    : {
        x: roundSub((ll.x + ml.x + mr.x) * 0.25 + ll.x * 0.5 - perpX * lipThickness * 0.36),
        y: roundSub(ll.y - perpY * lipThickness * 0.36),
      };

  const innerSpan = (lowerInnerLip.x - upperInnerLip.x) * perpX + (lowerInnerLip.y - upperInnerLip.y) * perpY;
  if (innerSpan < 0) {
    const midX = roundSub((upperInnerLip.x + lowerInnerLip.x) * 0.5);
    const midY = roundSub((upperInnerLip.y + lowerInnerLip.y) * 0.5);
    upperInnerLip.x = midX;
    upperInnerLip.y = midY;
    lowerInnerLip.x = midX;
    lowerInnerLip.y = midY;
  }

  const stomionX = (upperInnerLip.x + lowerInnerLip.x) * 0.5;
  const stomionY = (upperInnerLip.y + lowerInnerLip.y) * 0.5;
  const cornerInset = Math.min(6, mouthW * 0.06);

  return {
    innerCornerLeft: isValidPoint(lm.innerCornerLeft)
      ? { ...lm.innerCornerLeft }
      : {
          x: roundSub(ml.x + (mouthDx / mouthW) * cornerInset),
          y: roundSub(ml.y * 0.72 + stomionY * 0.28),
        },
    innerCornerRight: isValidPoint(lm.innerCornerRight)
      ? { ...lm.innerCornerRight }
      : {
          x: roundSub(mr.x - (mouthDx / mouthW) * cornerInset),
          y: roundSub(mr.y * 0.72 + stomionY * 0.28),
        },
    upperLipLeft: isValidPoint(lm.upperLipLeft)
      ? { ...lm.upperLipLeft }
      : {
          x: roundSub(ml.x * 0.46 + ul.x * 0.54 - perpX * lipThickness * 0.06),
          y: roundSub(ml.y * 0.25 + ul.y * 0.75 - perpY * lipThickness * 0.06),
        },
    upperLipRight: isValidPoint(lm.upperLipRight)
      ? { ...lm.upperLipRight }
      : {
          x: roundSub(mr.x * 0.46 + ul.x * 0.54 - perpX * lipThickness * 0.06),
          y: roundSub(mr.y * 0.25 + ul.y * 0.75 - perpY * lipThickness * 0.06),
        },
    lowerLipLeft: isValidPoint(lm.lowerLipLeft)
      ? { ...lm.lowerLipLeft }
      : {
          x: roundSub(ml.x * 0.46 + ll.x * 0.54),
          y: roundSub(ml.y * 0.26 + ll.y * 0.74),
        },
    lowerLipRight: isValidPoint(lm.lowerLipRight)
      ? { ...lm.lowerLipRight }
      : {
          x: roundSub(mr.x * 0.46 + ll.x * 0.54),
          y: roundSub(mr.y * 0.26 + ll.y * 0.74),
        },
    upperInnerLip,
    lowerInnerLip,
    mouthOpenCenter: isValidPoint(lm.mouthOpenCenter)
      ? { ...lm.mouthOpenCenter }
      : {
          x: roundSub(stomionX),
          y: roundSub(stomionY),
        },
  };
}

export function deriveEyeSubAnchors(lm: FaceLandmarks): {
  leftEyeInner: Point2D;
  leftEyeOuter: Point2D;
  leftEyeTop: Point2D;
  leftEyeBottom: Point2D;
  leftUpperLidQ1: Point2D;
  leftUpperLidQ2: Point2D;
  leftLowerLidQ1: Point2D;
  leftLowerLidQ2: Point2D;
  leftIrisTop: Point2D;
  leftIrisBottom: Point2D;
  leftIrisLeft: Point2D;
  leftIrisRight: Point2D;
  leftBrow: Point2D;
  leftBrowInner: Point2D;
  leftBrowPeak: Point2D;
  leftBrowTail: Point2D;
  rightEyeInner: Point2D;
  rightEyeOuter: Point2D;
  rightEyeTop: Point2D;
  rightEyeBottom: Point2D;
  rightUpperLidQ1: Point2D;
  rightUpperLidQ2: Point2D;
  rightLowerLidQ1: Point2D;
  rightLowerLidQ2: Point2D;
  rightIrisTop: Point2D;
  rightIrisBottom: Point2D;
  rightIrisLeft: Point2D;
  rightIrisRight: Point2D;
  rightBrow: Point2D;
  rightBrowInner: Point2D;
  rightBrowPeak: Point2D;
  rightBrowTail: Point2D;
} {
  const { leftEye: le, rightEye: re } = lm;
  const eyeDist = Math.max(24, Math.hypot(re.x - le.x, re.y - le.y));
  const baseAngle = Math.max(
    -0.35,
    Math.min(0.35, Math.atan2(re.y - le.y, Math.max(8, re.x - le.x)))
  );
  const cosA = Math.cos(baseAngle);
  const sinA = Math.sin(baseAngle);
  const defaultRx = Math.max(10, eyeDist * 0.165);
  const defaultRy = defaultRx * 0.62;
  const browOffset = eyeDist * 0.25;

  const leftEyeOuter: Point2D = isValidPoint(lm.leftEyeOuter)
    ? { ...lm.leftEyeOuter }
    : { x: roundSub(le.x - cosA * defaultRx), y: roundSub(le.y - sinA * defaultRx) };

  const leftEyeInner: Point2D = isValidPoint(lm.leftEyeInner)
    ? { ...lm.leftEyeInner }
    : { x: roundSub(le.x + cosA * defaultRx * 0.94), y: roundSub(le.y + sinA * defaultRx * 0.94) };

  const leftEyeTop: Point2D = isValidPoint(lm.leftEyeTop)
    ? { ...lm.leftEyeTop }
    : { x: roundSub(le.x + sinA * defaultRy), y: roundSub(le.y - cosA * defaultRy) };

  const lRy = Math.max(4, Math.hypot(leftEyeTop.x - le.x, leftEyeTop.y - le.y));
  const lRx = Math.max(6, Math.hypot(leftEyeOuter.x - leftEyeInner.x, leftEyeOuter.y - leftEyeInner.y) * 0.5);

  const leftEyeBottom: Point2D = isValidPoint(lm.leftEyeBottom)
    ? { ...lm.leftEyeBottom }
    : { x: roundSub(le.x - sinA * lRy * 0.92), y: roundSub(le.y + cosA * lRy * 0.92) };

  const rightEyeOuter: Point2D = isValidPoint(lm.rightEyeOuter)
    ? { ...lm.rightEyeOuter }
    : { x: roundSub(re.x + cosA * defaultRx), y: roundSub(re.y + sinA * defaultRx) };

  const rightEyeInner: Point2D = isValidPoint(lm.rightEyeInner)
    ? { ...lm.rightEyeInner }
    : { x: roundSub(re.x - cosA * defaultRx * 0.94), y: roundSub(re.y - sinA * defaultRx * 0.94) };

  const rightEyeTop: Point2D = isValidPoint(lm.rightEyeTop)
    ? { ...lm.rightEyeTop }
    : { x: roundSub(re.x + sinA * defaultRy), y: roundSub(re.y - cosA * defaultRy) };

  const rRy = Math.max(4, Math.hypot(rightEyeTop.x - re.x, rightEyeTop.y - re.y));
  const rRx = Math.max(6, Math.hypot(rightEyeOuter.x - rightEyeInner.x, rightEyeOuter.y - rightEyeInner.y) * 0.5);

  const rightEyeBottom: Point2D = isValidPoint(lm.rightEyeBottom)
    ? { ...lm.rightEyeBottom }
    : { x: roundSub(re.x - sinA * rRy * 0.92), y: roundSub(re.y + cosA * rRy * 0.92) };

  const leftIrisR = Math.max(
    2,
    Math.min(lRx * 0.9, Math.max(lRy * 0.9, lRx * 0.44) * getEyeIrisScale(lm, 'left'))
  );
  const rightIrisR = Math.max(
    2,
    Math.min(rRx * 0.9, Math.max(rRy * 0.9, rRx * 0.44) * getEyeIrisScale(lm, 'right'))
  );

  const leftBrowPeakPt: Point2D = isValidPoint(lm.leftBrowPeak)
    ? { ...lm.leftBrowPeak }
    : isValidPoint(lm.leftBrow)
      ? { ...lm.leftBrow }
      : { x: roundSub(le.x + sinA * browOffset), y: roundSub(le.y - cosA * browOffset) };

  const rightBrowPeakPt: Point2D = isValidPoint(lm.rightBrowPeak)
    ? { ...lm.rightBrowPeak }
    : isValidPoint(lm.rightBrow)
      ? { ...lm.rightBrow }
      : { x: roundSub(re.x + sinA * browOffset), y: roundSub(re.y - cosA * browOffset) };

  const lBrowSpan = Math.max(12, lRx * 1.15);
  const rBrowSpan = Math.max(12, rRx * 1.15);

  return {
    leftEyeInner,
    leftEyeOuter,
    leftEyeTop,
    leftEyeBottom,
    leftUpperLidQ1: isValidPoint(lm.leftUpperLidQ1)
      ? { ...lm.leftUpperLidQ1 }
      : {
          x: roundSub((leftEyeInner.x + leftEyeTop.x) * 0.5),
          y: roundSub(leftEyeInner.y * 0.34 + leftEyeTop.y * 0.66),
        },
    leftUpperLidQ2: isValidPoint(lm.leftUpperLidQ2)
      ? { ...lm.leftUpperLidQ2 }
      : {
          x: roundSub((leftEyeOuter.x + leftEyeTop.x) * 0.5),
          y: roundSub(leftEyeOuter.y * 0.34 + leftEyeTop.y * 0.66),
        },
    leftLowerLidQ1: isValidPoint(lm.leftLowerLidQ1)
      ? { ...lm.leftLowerLidQ1 }
      : {
          x: roundSub((leftEyeInner.x + leftEyeBottom.x) * 0.5),
          y: roundSub(leftEyeInner.y * 0.34 + leftEyeBottom.y * 0.66),
        },
    leftLowerLidQ2: isValidPoint(lm.leftLowerLidQ2)
      ? { ...lm.leftLowerLidQ2 }
      : {
          x: roundSub((leftEyeOuter.x + leftEyeBottom.x) * 0.5),
          y: roundSub(leftEyeOuter.y * 0.34 + leftEyeBottom.y * 0.66),
        },
    leftIrisTop: isValidPoint(lm.leftIrisTop)
      ? { ...lm.leftIrisTop }
      : { x: roundSub(le.x), y: roundSub(le.y - leftIrisR) },
    leftIrisBottom: isValidPoint(lm.leftIrisBottom)
      ? { ...lm.leftIrisBottom }
      : { x: roundSub(le.x), y: roundSub(le.y + leftIrisR) },
    leftIrisLeft: isValidPoint(lm.leftIrisLeft)
      ? { ...lm.leftIrisLeft }
      : { x: roundSub(le.x - leftIrisR), y: roundSub(le.y) },
    leftIrisRight: isValidPoint(lm.leftIrisRight)
      ? { ...lm.leftIrisRight }
      : { x: roundSub(le.x + leftIrisR), y: roundSub(le.y) },
    leftBrow: isValidPoint(lm.leftBrow) ? { ...lm.leftBrow } : { ...leftBrowPeakPt },
    leftBrowInner: isValidPoint(lm.leftBrowInner)
      ? { ...lm.leftBrowInner }
      : {
          x: roundSub(leftBrowPeakPt.x + cosA * lBrowSpan * 0.9),
          y: roundSub(leftBrowPeakPt.y + sinA * lBrowSpan * 0.9 + lRy * 0.25),
        },
    leftBrowPeak: leftBrowPeakPt,
    leftBrowTail: isValidPoint(lm.leftBrowTail)
      ? { ...lm.leftBrowTail }
      : {
          x: roundSub(leftBrowPeakPt.x - cosA * lBrowSpan * 1.05),
          y: roundSub(leftBrowPeakPt.y - sinA * lBrowSpan * 1.05 + lRy * 0.35),
        },
    rightEyeInner,
    rightEyeOuter,
    rightEyeTop,
    rightEyeBottom,
    rightUpperLidQ1: isValidPoint(lm.rightUpperLidQ1)
      ? { ...lm.rightUpperLidQ1 }
      : {
          x: roundSub((rightEyeInner.x + rightEyeTop.x) * 0.5),
          y: roundSub(rightEyeInner.y * 0.34 + rightEyeTop.y * 0.66),
        },
    rightUpperLidQ2: isValidPoint(lm.rightUpperLidQ2)
      ? { ...lm.rightUpperLidQ2 }
      : {
          x: roundSub((rightEyeOuter.x + rightEyeTop.x) * 0.5),
          y: roundSub(rightEyeOuter.y * 0.34 + rightEyeTop.y * 0.66),
        },
    rightLowerLidQ1: isValidPoint(lm.rightLowerLidQ1)
      ? { ...lm.rightLowerLidQ1 }
      : {
          x: roundSub((rightEyeInner.x + rightEyeBottom.x) * 0.5),
          y: roundSub(rightEyeInner.y * 0.34 + rightEyeBottom.y * 0.66),
        },
    rightLowerLidQ2: isValidPoint(lm.rightLowerLidQ2)
      ? { ...lm.rightLowerLidQ2 }
      : {
          x: roundSub((rightEyeOuter.x + rightEyeBottom.x) * 0.5),
          y: roundSub(rightEyeOuter.y * 0.34 + rightEyeBottom.y * 0.66),
        },
    rightIrisTop: isValidPoint(lm.rightIrisTop)
      ? { ...lm.rightIrisTop }
      : { x: roundSub(re.x), y: roundSub(re.y - rightIrisR) },
    rightIrisBottom: isValidPoint(lm.rightIrisBottom)
      ? { ...lm.rightIrisBottom }
      : { x: roundSub(re.x), y: roundSub(re.y + rightIrisR) },
    rightIrisLeft: isValidPoint(lm.rightIrisLeft)
      ? { ...lm.rightIrisLeft }
      : { x: roundSub(re.x - rightIrisR), y: roundSub(re.y) },
    rightIrisRight: isValidPoint(lm.rightIrisRight)
      ? { ...lm.rightIrisRight }
      : { x: roundSub(re.x + rightIrisR), y: roundSub(re.y) },
    rightBrow: isValidPoint(lm.rightBrow) ? { ...lm.rightBrow } : { ...rightBrowPeakPt },
    rightBrowInner: isValidPoint(lm.rightBrowInner)
      ? { ...lm.rightBrowInner }
      : {
          x: roundSub(rightBrowPeakPt.x - cosA * rBrowSpan * 0.9),
          y: roundSub(rightBrowPeakPt.y - sinA * rBrowSpan * 0.9 + rRy * 0.25),
        },
    rightBrowPeak: rightBrowPeakPt,
    rightBrowTail: isValidPoint(lm.rightBrowTail)
      ? { ...lm.rightBrowTail }
      : {
          x: roundSub(rightBrowPeakPt.x + cosA * rBrowSpan * 1.05),
          y: roundSub(rightBrowPeakPt.y + sinA * rBrowSpan * 1.05 + rRy * 0.35),
        },
  };
}

export function computeEyeEllipse(
  center: Point2D,
  outer: Point2D,
  top: Point2D,
  isLeft: boolean,
  fallbackAngle = 0,
  inner?: Point2D,
  bottom?: Point2D
): { rx: number; ry: number; angle: number; centerX: number; centerY: number } {
  if (inner) {
    const cx = (inner.x + outer.x) * 0.5;
    const cy = bottom ? (top.y + bottom.y) * 0.5 : (inner.y + outer.y) * 0.5;
    const chordDx = outer.x - inner.x;
    const chordDy = outer.y - inner.y;
    const span = Math.hypot(chordDx, chordDy);
    const rx = Math.max(6, Math.min(180, span * 0.5));
    let angle = fallbackAngle;
    if (span > 2) {
      const rawAngle = isLeft ? Math.atan2(-chordDy, -chordDx) : Math.atan2(chordDy, chordDx);
      if (Number.isFinite(rawAngle)) {
        angle = rawAngle;
      }
    }
    const rySpan = bottom
      ? Math.hypot(bottom.x - top.x, bottom.y - top.y) * 0.5
      : Math.hypot(top.x - cx, top.y - cy);
    const ry = Math.max(4, Math.min(160, rySpan));
    return { rx, ry, angle, centerX: cx, centerY: cy };
  }

  const dx = outer.x - center.x;
  const dy = outer.y - center.y;
  const distX = Math.hypot(dx, dy);
  const rx = Math.max(6, Math.min(180, distX));

  let angle = fallbackAngle;
  if (distX > 2) {
    const rawAngle = isLeft ? Math.atan2(-dy, -dx) : Math.atan2(dy, dx);
    if (Number.isFinite(rawAngle)) {
      angle = rawAngle;
    }
  }

  const ry = Math.max(4, Math.min(160, Math.hypot(top.x - center.x, top.y - center.y)));
  return { rx, ry, angle, centerX: center.x, centerY: center.y };
}

export function resolveFullLandmarks(lm: FaceLandmarks): Required<FaceLandmarks> {
  const lipSub = deriveLipSubAnchors(lm);
  const eyeSub = deriveEyeSubAnchors(lm);
  return {
    leftEye: { ...lm.leftEye },
    rightEye: { ...lm.rightEye },
    leftEyeRadius: getEyeNormalizedRadius(lm, 'left'),
    rightEyeRadius: getEyeNormalizedRadius(lm, 'right'),
    leftIrisScale: getEyeIrisScale(lm, 'left'),
    rightIrisScale: getEyeIrisScale(lm, 'right'),
    leftEyeConfig: getEyeCustomConfig(lm, 'left'),
    rightEyeConfig: getEyeCustomConfig(lm, 'right'),
    syncBothEyes: lm.syncBothEyes !== false,
    eyebrowConfig: getEyebrowConfig(lm),
    glassesConfig: getGlassesConfig(lm),
    leftEyeInner: eyeSub.leftEyeInner,
    leftEyeOuter: eyeSub.leftEyeOuter,
    leftEyeTop: eyeSub.leftEyeTop,
    leftEyeBottom: eyeSub.leftEyeBottom,
    leftUpperLidQ1: eyeSub.leftUpperLidQ1,
    leftUpperLidQ2: eyeSub.leftUpperLidQ2,
    leftLowerLidQ1: eyeSub.leftLowerLidQ1,
    leftLowerLidQ2: eyeSub.leftLowerLidQ2,
    leftIrisTop: eyeSub.leftIrisTop,
    leftIrisBottom: eyeSub.leftIrisBottom,
    leftIrisLeft: eyeSub.leftIrisLeft,
    leftIrisRight: eyeSub.leftIrisRight,
    leftBrow: eyeSub.leftBrow,
    leftBrowInner: eyeSub.leftBrowInner,
    leftBrowPeak: eyeSub.leftBrowPeak,
    leftBrowTail: eyeSub.leftBrowTail,
    rightEyeInner: eyeSub.rightEyeInner,
    rightEyeOuter: eyeSub.rightEyeOuter,
    rightEyeTop: eyeSub.rightEyeTop,
    rightEyeBottom: eyeSub.rightEyeBottom,
    rightUpperLidQ1: eyeSub.rightUpperLidQ1,
    rightUpperLidQ2: eyeSub.rightUpperLidQ2,
    rightLowerLidQ1: eyeSub.rightLowerLidQ1,
    rightLowerLidQ2: eyeSub.rightLowerLidQ2,
    rightIrisTop: eyeSub.rightIrisTop,
    rightIrisBottom: eyeSub.rightIrisBottom,
    rightIrisLeft: eyeSub.rightIrisLeft,
    rightIrisRight: eyeSub.rightIrisRight,
    rightBrow: eyeSub.rightBrow,
    rightBrowInner: eyeSub.rightBrowInner,
    rightBrowPeak: eyeSub.rightBrowPeak,
    rightBrowTail: eyeSub.rightBrowTail,
    mouthLeft: { ...lm.mouthLeft },
    mouthRight: { ...lm.mouthRight },
    innerCornerLeft: lipSub.innerCornerLeft,
    innerCornerRight: lipSub.innerCornerRight,
    upperLip: { ...lm.upperLip },
    lowerLip: { ...lm.lowerLip },
    upperLipLeft: lipSub.upperLipLeft,
    upperLipRight: lipSub.upperLipRight,
    lowerLipLeft: lipSub.lowerLipLeft,
    lowerLipRight: lipSub.lowerLipRight,
    upperInnerLip: lipSub.upperInnerLip,
    lowerInnerLip: lipSub.lowerInnerLip,
    mouthOpenCenter: lipSub.mouthOpenCenter,
    chinBottom: { ...lm.chinBottom },
  };
}

export function isValidLandmarks(lm: unknown): lm is FaceLandmarks {
  if (!lm || typeof lm !== 'object') return false;
  const l = lm as Record<string, unknown>;
  return (
    isValidPoint(l.leftEye) &&
    isValidPoint(l.rightEye) &&
    isValidPoint(l.mouthLeft) &&
    isValidPoint(l.mouthRight) &&
    isValidPoint(l.upperLip) &&
    isValidPoint(l.lowerLip) &&
    isValidPoint(l.chinBottom)
  );
}

function clampOptionalNumber(val: unknown, min: number, max: number): number | undefined {
  if (typeof val !== 'number' || !Number.isFinite(val)) return undefined;
  return Math.round(Math.max(min, Math.min(max, val)) * 100) / 100;
}

export function loadSavedAnchorConfigs(): SavedAnchorConfig[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SavedAnchorConfig =>
          item &&
          typeof item.id === 'string' &&
          typeof item.name === 'string' &&
          typeof item.presetId === 'string' &&
          (item.mouthStyle === 'lips' ||
            item.mouthStyle === 'muzzle' ||
            item.mouthStyle === 'beak' ||
            item.mouthStyle === 'anime' ||
            item.mouthStyle === 'chibi' ||
            item.mouthStyle === 'cartoon') &&
          isValidLandmarks(item.landmarks)
      )
      .map((item) => {
        const sensitivity = clampOptionalNumber(item.sensitivity, 0, 3.0);
        const smoothing = clampOptionalNumber(item.smoothing, 0, 0.85);
        const mouthResponse = clampOptionalNumber(item.mouthResponse, 0.5, 2.5);
        const mouthDamping = clampOptionalNumber(item.mouthDamping, 0, 1.0);
        const teethBalance = clampOptionalNumber(item.teethBalance, 0.7, 1.3);
        const teethGap = clampOptionalNumber(item.teethGap, -2.0, 3.0);
        const visualLeadFrames = clampOptionalNumber(item.visualLeadFrames, -10, 15);
        const eyebrowRaise = clampOptionalNumber(item.eyebrowRaise, -1.0, 1.0);
        const browLidCoupling = clampOptionalNumber(item.browLidCoupling, 0, 2.0);
        const avatarScale = clampOptionalNumber(item.avatarScale, 0.35, 1.30);
        const avatarOffsetY = clampOptionalNumber(item.avatarOffsetY, -200, 200);
        const backdropMode =
          item.backdropMode === 'stage-gradient' ||
          item.backdropMode === 'none' ||
          item.backdropMode === 'ambient-blur'
            ? item.backdropMode
            : undefined;
        const dentalConfig = item.dentalConfig
          ? clampDentalArchConfig(item.dentalConfig, item.mouthStyle)
          : undefined;
        const mouthExpressiveConfig = item.mouthExpressiveConfig
          ? clampMouthExpressiveConfig(item.mouthExpressiveConfig)
          : undefined;
        const eyebrowConfig = item.eyebrowConfig
          ? clampEyebrowConfig(item.eyebrowConfig)
          : undefined;
        const glassesConfig = item.glassesConfig
          ? clampGlassesConfig(item.glassesConfig, item.landmarks)
          : undefined;
        return {
          ...item,
          ...(sensitivity !== undefined ? { sensitivity } : {}),
          ...(smoothing !== undefined ? { smoothing } : {}),
          ...(mouthResponse !== undefined ? { mouthResponse } : {}),
          ...(mouthDamping !== undefined ? { mouthDamping } : {}),
          ...(teethBalance !== undefined ? { teethBalance } : {}),
          ...(teethGap !== undefined ? { teethGap } : {}),
          ...(dentalConfig !== undefined ? { dentalConfig } : {}),
          ...(mouthExpressiveConfig !== undefined ? { mouthExpressiveConfig } : {}),
          ...(visualLeadFrames !== undefined ? { visualLeadFrames } : {}),
          ...(eyebrowRaise !== undefined ? { eyebrowRaise } : {}),
          ...(browLidCoupling !== undefined ? { browLidCoupling } : {}),
          ...(eyebrowConfig !== undefined ? { eyebrowConfig } : {}),
          ...(glassesConfig !== undefined ? { glassesConfig } : {}),
          ...(avatarScale !== undefined ? { avatarScale } : {}),
          ...(avatarOffsetY !== undefined ? { avatarOffsetY } : {}),
          ...(backdropMode !== undefined ? { backdropMode } : {}),
        };
      })
      .sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

export function loadDefaultAnchorId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(DEFAULT_ANCHOR_STORAGE_KEY);
    return raw && raw.trim() ? raw.trim() : null;
  } catch {
    return null;
  }
}

export function persistDefaultAnchorId(id: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (id && id.trim()) {
      window.localStorage.setItem(DEFAULT_ANCHOR_STORAGE_KEY, id.trim());
    } else {
      window.localStorage.removeItem(DEFAULT_ANCHOR_STORAGE_KEY);
    }
  } catch {
    // Ignore storage failure
  }
}

export function persistSavedAnchorConfigs(configs: SavedAnchorConfig[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(configs.slice(0, 24)));
  } catch {
    try {
      const compact = configs.slice(0, 24).map(({ thumbnailDataUrl: _t, ...rest }) => rest);
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(compact));
    } catch {
      // Ignore storage failure
    }
  }
}

export function stripOptionalLipSubAnchors(lm: FaceLandmarks): FaceLandmarks {
  return {
    leftEye: { ...lm.leftEye },
    rightEye: { ...lm.rightEye },
    ...(typeof lm.leftEyeRadius === 'number' && Number.isFinite(lm.leftEyeRadius)
      ? { leftEyeRadius: clampEyeNormalizedRadius(lm.leftEyeRadius) }
      : {}),
    ...(typeof lm.rightEyeRadius === 'number' && Number.isFinite(lm.rightEyeRadius)
      ? { rightEyeRadius: clampEyeNormalizedRadius(lm.rightEyeRadius) }
      : {}),
    ...(typeof lm.leftIrisScale === 'number' && Number.isFinite(lm.leftIrisScale)
      ? { leftIrisScale: clampEyeIrisScale(lm.leftIrisScale) }
      : {}),
    ...(typeof lm.rightIrisScale === 'number' && Number.isFinite(lm.rightIrisScale)
      ? { rightIrisScale: clampEyeIrisScale(lm.rightIrisScale) }
      : {}),
    ...(lm.leftEyeConfig ? { leftEyeConfig: clampEyeCustomConfig(lm.leftEyeConfig) } : {}),
    ...(lm.rightEyeConfig ? { rightEyeConfig: clampEyeCustomConfig(lm.rightEyeConfig) } : {}),
    ...(typeof lm.syncBothEyes === 'boolean' ? { syncBothEyes: lm.syncBothEyes } : {}),
    ...(lm.eyebrowConfig ? { eyebrowConfig: clampEyebrowConfig(lm.eyebrowConfig) } : {}),
    ...(lm.glassesConfig ? { glassesConfig: clampGlassesConfig(lm.glassesConfig, lm) } : {}),
    ...(isValidPoint(lm.leftEyeInner) ? { leftEyeInner: { ...lm.leftEyeInner } } : {}),
    ...(isValidPoint(lm.leftEyeOuter) ? { leftEyeOuter: { ...lm.leftEyeOuter } } : {}),
    ...(isValidPoint(lm.leftEyeTop) ? { leftEyeTop: { ...lm.leftEyeTop } } : {}),
    ...(isValidPoint(lm.leftEyeBottom) ? { leftEyeBottom: { ...lm.leftEyeBottom } } : {}),
    ...(isValidPoint(lm.leftBrow) ? { leftBrow: { ...lm.leftBrow } } : {}),
    ...(isValidPoint(lm.leftBrowInner) ? { leftBrowInner: { ...lm.leftBrowInner } } : {}),
    ...(isValidPoint(lm.leftBrowPeak) ? { leftBrowPeak: { ...lm.leftBrowPeak } } : {}),
    ...(isValidPoint(lm.leftBrowTail) ? { leftBrowTail: { ...lm.leftBrowTail } } : {}),
    ...(isValidPoint(lm.rightEyeInner) ? { rightEyeInner: { ...lm.rightEyeInner } } : {}),
    ...(isValidPoint(lm.rightEyeOuter) ? { rightEyeOuter: { ...lm.rightEyeOuter } } : {}),
    ...(isValidPoint(lm.rightEyeTop) ? { rightEyeTop: { ...lm.rightEyeTop } } : {}),
    ...(isValidPoint(lm.rightEyeBottom) ? { rightEyeBottom: { ...lm.rightEyeBottom } } : {}),
    ...(isValidPoint(lm.rightBrow) ? { rightBrow: { ...lm.rightBrow } } : {}),
    ...(isValidPoint(lm.rightBrowInner) ? { rightBrowInner: { ...lm.rightBrowInner } } : {}),
    ...(isValidPoint(lm.rightBrowPeak) ? { rightBrowPeak: { ...lm.rightBrowPeak } } : {}),
    ...(isValidPoint(lm.rightBrowTail) ? { rightBrowTail: { ...lm.rightBrowTail } } : {}),
    mouthLeft: { ...lm.mouthLeft },
    mouthRight: { ...lm.mouthRight },
    upperLip: { ...lm.upperLip },
    lowerLip: { ...lm.lowerLip },
    chinBottom: { ...lm.chinBottom },
  };
}

export function cloneLandmarks(lm: FaceLandmarks): FaceLandmarks {
  const out: FaceLandmarks = {
    leftEye: { ...lm.leftEye },
    rightEye: { ...lm.rightEye },
    mouthLeft: { ...lm.mouthLeft },
    mouthRight: { ...lm.mouthRight },
    upperLip: { ...lm.upperLip },
    lowerLip: { ...lm.lowerLip },
    chinBottom: { ...lm.chinBottom },
  };

  if (typeof lm.leftEyeRadius === 'number' && Number.isFinite(lm.leftEyeRadius)) {
    out.leftEyeRadius = clampEyeNormalizedRadius(lm.leftEyeRadius);
  }
  if (typeof lm.rightEyeRadius === 'number' && Number.isFinite(lm.rightEyeRadius)) {
    out.rightEyeRadius = clampEyeNormalizedRadius(lm.rightEyeRadius);
  }
  if (typeof lm.leftIrisScale === 'number' && Number.isFinite(lm.leftIrisScale)) {
    out.leftIrisScale = clampEyeIrisScale(lm.leftIrisScale);
  }
  if (typeof lm.rightIrisScale === 'number' && Number.isFinite(lm.rightIrisScale)) {
    out.rightIrisScale = clampEyeIrisScale(lm.rightIrisScale);
  }
  if (lm.leftEyeConfig) {
    out.leftEyeConfig = clampEyeCustomConfig(lm.leftEyeConfig);
  }
  if (lm.rightEyeConfig) {
    out.rightEyeConfig = clampEyeCustomConfig(lm.rightEyeConfig);
  }
  if (typeof lm.syncBothEyes === 'boolean') {
    out.syncBothEyes = lm.syncBothEyes;
  }
  if (lm.eyebrowConfig) {
    out.eyebrowConfig = clampEyebrowConfig(lm.eyebrowConfig);
  }
  if (lm.glassesConfig) {
    out.glassesConfig = clampGlassesConfig(lm.glassesConfig, lm);
  }

  const optionalKeys: Array<Exclude<keyof FaceLandmarks, keyof Pick<FaceLandmarks, 'leftEye' | 'rightEye' | 'leftEyeRadius' | 'rightEyeRadius' | 'leftIrisScale' | 'rightIrisScale' | 'leftEyeConfig' | 'rightEyeConfig' | 'syncBothEyes' | 'eyebrowConfig' | 'glassesConfig' | 'mouthLeft' | 'mouthRight' | 'upperLip' | 'lowerLip' | 'chinBottom'>>> = [
    'leftEyeInner',
    'leftEyeOuter',
    'leftEyeTop',
    'leftEyeBottom',
    'leftUpperLidQ1',
    'leftUpperLidQ2',
    'leftLowerLidQ1',
    'leftLowerLidQ2',
    'leftIrisTop',
    'leftIrisBottom',
    'leftIrisLeft',
    'leftIrisRight',
    'leftBrow',
    'leftBrowInner',
    'leftBrowPeak',
    'leftBrowTail',
    'rightEyeInner',
    'rightEyeOuter',
    'rightEyeTop',
    'rightEyeBottom',
    'rightUpperLidQ1',
    'rightUpperLidQ2',
    'rightLowerLidQ1',
    'rightLowerLidQ2',
    'rightIrisTop',
    'rightIrisBottom',
    'rightIrisLeft',
    'rightIrisRight',
    'rightBrow',
    'rightBrowInner',
    'rightBrowPeak',
    'rightBrowTail',
    'innerCornerLeft',
    'innerCornerRight',
    'upperLipLeft',
    'upperLipRight',
    'lowerLipLeft',
    'lowerLipRight',
    'upperInnerLip',
    'lowerInnerLip',
    'mouthOpenCenter',
  ];

  for (const k of optionalKeys) {
    const val = lm[k];
    if (isValidPoint(val)) {
      out[k] = { ...val };
    }
  }
  return out;
}

export function upsertAnchorConfig(
  existing: SavedAnchorConfig[],
  entry: Omit<SavedAnchorConfig, 'id' | 'updatedAt'> & { id?: string }
): SavedAnchorConfig[] {
  const now = Date.now();
  const cleanName = entry.name.trim() || 'Untitled Anchor Setup';
  const matchById = entry.id
    ? existing.find((item) => item.id === entry.id)
    : existing.find(
        (item) =>
          item.name.toLowerCase() === cleanName.toLowerCase() &&
          item.presetId === entry.presetId
      );

  const sensitivity = clampOptionalNumber(entry.sensitivity, 0, 3.0);
  const smoothing = clampOptionalNumber(entry.smoothing, 0, 0.85);
  const mouthResponse = clampOptionalNumber(entry.mouthResponse, 0.5, 2.5);
  const mouthDamping = clampOptionalNumber(entry.mouthDamping, 0, 1.0);
  const teethBalance = clampOptionalNumber(entry.teethBalance, 0.7, 1.3);
  const teethGap = clampOptionalNumber(entry.teethGap, -2.0, 3.0);
  const visualLeadFrames = clampOptionalNumber(entry.visualLeadFrames, -10, 15);
  const eyebrowRaise = clampOptionalNumber(entry.eyebrowRaise, -1.0, 1.0);
  const browLidCoupling = clampOptionalNumber(entry.browLidCoupling, 0, 2.0);
  const avatarScale = clampOptionalNumber(entry.avatarScale, 0.35, 1.30);
  const avatarOffsetY = clampOptionalNumber(entry.avatarOffsetY, -200, 200);
  const backdropMode =
    entry.backdropMode === 'stage-gradient' || entry.backdropMode === 'none' || entry.backdropMode === 'ambient-blur'
      ? entry.backdropMode
      : undefined;

  const dentalConfig = entry.dentalConfig
    ? clampDentalArchConfig(entry.dentalConfig, entry.mouthStyle)
    : undefined;
  const mouthExpressiveConfig = entry.mouthExpressiveConfig
    ? clampMouthExpressiveConfig(entry.mouthExpressiveConfig)
    : undefined;
  const eyebrowConfig = entry.eyebrowConfig
    ? clampEyebrowConfig(entry.eyebrowConfig)
    : entry.landmarks.eyebrowConfig
      ? clampEyebrowConfig(entry.landmarks.eyebrowConfig)
      : undefined;
  const glassesConfig = entry.glassesConfig
    ? clampGlassesConfig(entry.glassesConfig, entry.landmarks)
    : entry.landmarks.glassesConfig
      ? clampGlassesConfig(entry.landmarks.glassesConfig, entry.landmarks)
      : undefined;

  const nextItem: SavedAnchorConfig = {
    id: matchById?.id || `anchor-${now}-${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    presetId: entry.presetId,
    ...(entry.savedPortraitId ? { savedPortraitId: entry.savedPortraitId } : {}),
    speciesOrLabel: entry.speciesOrLabel,
    mouthStyle: entry.mouthStyle,
    landmarks: cloneLandmarks(entry.landmarks),
    ...(sensitivity !== undefined ? { sensitivity } : {}),
    ...(smoothing !== undefined ? { smoothing } : {}),
    ...(mouthResponse !== undefined ? { mouthResponse } : {}),
    ...(mouthDamping !== undefined ? { mouthDamping } : {}),
    ...(teethBalance !== undefined ? { teethBalance } : {}),
    ...(teethGap !== undefined ? { teethGap } : {}),
    ...(dentalConfig !== undefined ? { dentalConfig } : {}),
    ...(mouthExpressiveConfig !== undefined ? { mouthExpressiveConfig } : {}),
    ...(visualLeadFrames !== undefined ? { visualLeadFrames } : {}),
    ...(eyebrowRaise !== undefined ? { eyebrowRaise } : {}),
    ...(browLidCoupling !== undefined ? { browLidCoupling } : {}),
    ...(eyebrowConfig !== undefined ? { eyebrowConfig } : {}),
    ...(glassesConfig !== undefined ? { glassesConfig } : {}),
    ...(avatarScale !== undefined ? { avatarScale } : {}),
    ...(avatarOffsetY !== undefined ? { avatarOffsetY } : {}),
    ...(backdropMode !== undefined ? { backdropMode } : {}),
    thumbnailDataUrl: entry.thumbnailDataUrl,
    updatedAt: now,
  };

  const next = [nextItem, ...existing.filter((item) => item.id !== nextItem.id)];
  persistSavedAnchorConfigs(next);
  return next;
}

export function removeAnchorConfig(
  existing: SavedAnchorConfig[],
  id: string
): SavedAnchorConfig[] {
  const next = existing.filter((item) => item.id !== id);
  persistSavedAnchorConfigs(next);
  return next;
}

export function createCompactThumbnail(buffer: HTMLCanvasElement): string | undefined {
  try {
    const thumb = document.createElement('canvas');
    thumb.width = 96;
    thumb.height = 96;
    const tctx = thumb.getContext('2d');
    if (!tctx) return undefined;
    tctx.drawImage(buffer, 0, 0, 96, 96);
    return thumb.toDataURL('image/jpeg', 0.72);
  } catch {
    return undefined;
  }
}

export function parseAnchorImportJson(rawJson: string): {
  name?: string;
  mouthStyle?: MouthStyle;
  speciesOrLabel?: string;
  landmarks: FaceLandmarks;
  sensitivity?: number;
  smoothing?: number;
  mouthResponse?: number;
  mouthDamping?: number;
  teethBalance?: number;
  teethGap?: number;
  dentalConfig?: DentalArchConfig;
  mouthExpressiveConfig?: MouthExpressiveConfig;
  visualLeadFrames?: number;
  eyebrowRaise?: number;
  browLidCoupling?: number;
  eyebrowConfig?: EyebrowConfig;
  glassesConfig?: GlassesFrameConfig;
  avatarScale?: number;
  avatarOffsetY?: number;
  backdropMode?: 'ambient-blur' | 'stage-gradient' | 'none';
} | null {
  try {
    const parsed = JSON.parse(rawJson);
    const candidateLandmarks = parsed?.landmarks ?? parsed;
    if (!isValidLandmarks(candidateLandmarks)) return null;
    const mouthStyle: MouthStyle | undefined =
      parsed?.mouthStyle === 'lips' ||
      parsed?.mouthStyle === 'muzzle' ||
      parsed?.mouthStyle === 'beak' ||
      parsed?.mouthStyle === 'anime' ||
      parsed?.mouthStyle === 'chibi' ||
      parsed?.mouthStyle === 'cartoon'
        ? parsed.mouthStyle
        : undefined;
    const sensitivity = clampOptionalNumber(parsed?.sensitivity, 0, 3.0);
    const smoothing = clampOptionalNumber(parsed?.smoothing, 0, 0.85);
    const mouthResponse = clampOptionalNumber(parsed?.mouthResponse, 0.5, 2.5);
    const mouthDamping = clampOptionalNumber(parsed?.mouthDamping, 0, 1.0);
    const teethBalance = clampOptionalNumber(parsed?.teethBalance, 0.7, 1.3);
    const teethGap = clampOptionalNumber(parsed?.teethGap, -2.0, 3.0);
    const dentalConfig = parsed?.dentalConfig
      ? clampDentalArchConfig(parsed.dentalConfig, mouthStyle ?? 'lips')
      : undefined;
    const mouthExpressiveConfig = parsed?.mouthExpressiveConfig
      ? clampMouthExpressiveConfig(parsed.mouthExpressiveConfig)
      : undefined;
    const visualLeadFrames = clampOptionalNumber(parsed?.visualLeadFrames, -10, 15);
    const eyebrowRaise = clampOptionalNumber(parsed?.eyebrowRaise, -1.0, 1.0);
    const browLidCoupling = clampOptionalNumber(parsed?.browLidCoupling, 0, 2.0);
    const rawBrowCfg = parsed?.eyebrowConfig ?? parsed?.landmarks?.eyebrowConfig;
    const eyebrowConfig = rawBrowCfg ? clampEyebrowConfig(rawBrowCfg) : undefined;
    const rawGlassesCfg = parsed?.glassesConfig ?? parsed?.landmarks?.glassesConfig;
    const glassesConfig = rawGlassesCfg
      ? clampGlassesConfig(rawGlassesCfg, candidateLandmarks)
      : undefined;
    const avatarScale = clampOptionalNumber(parsed?.avatarScale, 0.35, 1.30);
    const avatarOffsetY = clampOptionalNumber(parsed?.avatarOffsetY, -200, 200);
    const backdropMode =
      parsed?.backdropMode === 'stage-gradient' || parsed?.backdropMode === 'none' || parsed?.backdropMode === 'ambient-blur'
        ? parsed.backdropMode
        : undefined;
    return {
      name: typeof parsed?.name === 'string' ? parsed.name : undefined,
      mouthStyle,
      speciesOrLabel:
        typeof parsed?.speciesOrLabel === 'string' ? parsed.speciesOrLabel : undefined,
      landmarks: candidateLandmarks,
      ...(sensitivity !== undefined ? { sensitivity } : {}),
      ...(smoothing !== undefined ? { smoothing } : {}),
      ...(mouthResponse !== undefined ? { mouthResponse } : {}),
      ...(mouthDamping !== undefined ? { mouthDamping } : {}),
      ...(teethBalance !== undefined ? { teethBalance } : {}),
      ...(teethGap !== undefined ? { teethGap } : {}),
      ...(dentalConfig !== undefined ? { dentalConfig } : {}),
      ...(mouthExpressiveConfig !== undefined ? { mouthExpressiveConfig } : {}),
      ...(visualLeadFrames !== undefined ? { visualLeadFrames } : {}),
      ...(eyebrowRaise !== undefined ? { eyebrowRaise } : {}),
      ...(browLidCoupling !== undefined ? { browLidCoupling } : {}),
      ...(eyebrowConfig !== undefined ? { eyebrowConfig } : {}),
      ...(glassesConfig !== undefined ? { glassesConfig } : {}),
      ...(avatarScale !== undefined ? { avatarScale } : {}),
      ...(avatarOffsetY !== undefined ? { avatarOffsetY } : {}),
      ...(backdropMode !== undefined ? { backdropMode } : {}),
    };
  } catch {
    return null;
  }
}
