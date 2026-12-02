import {
  computeEyeEllipse,
  computeEyeMaskBezierInto,
  createEmptyEyeMaskBezier,
  DEFAULT_EYEBROW_CONFIG,
  DEFAULT_EYELASH_CONFIG,
  type EyeMaskBezier,
  getEyebrowConfigFast,
  getEyeCustomConfigFast,
  getEyeIrisScale,
  getEyeNormalizedRadius,
  getGlassesConfigFast,
  getMouthExpressiveConfigFast,
  getPaintedGlassesMaskVersion,
  hasCustomEyeConfig,
  isPointInsideGlassesFrame,
  resolveFullLandmarks,
} from './anchorStorage';
import {
  evaluateLiveBodyPose,
  renderSkinnedArmAndHand,
  type BodySegRigCache,
  type SolvedArmPose,
} from './bodyRigEngine';
import {
  buildEyesInto,
  computeOcularTargetsInto,
  createEmptyBuiltEyeGeometry,
  createEmptyOcularFrameState,
  type BuiltEyeGeometry,
  type OcularFrameState,
} from './ocularExpression';
import { computeDentalConfigHash, getBaseToothWeights } from './dentalConfig';
import type {
  AvatarExpression,
  AvatarVfxMode,
  BodyMotionConfig,
  BodyRigState,
  DentalArchConfig,
  ExternalMotionDriveFrame,
  EyebrowConfig,
  EyeCustomConfig,
  EyelashConfig,
  EyeMaskShape,
  FaceLandmarks,
  GesturePoseState,
  GlassesFrameConfig,
  HeartbeatState,
  MouthExpressiveConfig,
  MouthStyle,
  ToothSpec,
} from '../types';

export interface SideArmPart {
  boxX: number;
  boxY: number;
  boxW: number;
  boxH: number;
  pivotX: number; // shoulder pivot in global canvas px
  pivotY: number;
  isLeft: boolean;
  bgPatchCanvas: HTMLCanvasElement;
  isTransparentBg?: boolean;
  armCutoutCanvas: HTMLCanvasElement;
}

export interface ArmGestureRig {
  left?: SideArmPart;
  right?: SideArmPart;
}

export interface PreparedPortrait {
  buffer: HTMLCanvasElement;
  pixels: Uint8ClampedArray;
  eyelidColorLeft: string;
  eyelidColorRight: string;
  skinLuminance: number;
  armRig?: ArmGestureRig;
}

export interface RenderFrameParams {
  ctx: CanvasRenderingContext2D;
  sourceCanvas: HTMLCanvasElement;
  sourcePixels?: Uint8ClampedArray;
  width: number;
  height: number;
  landmarks: FaceLandmarks;
  mouthStyle: MouthStyle;
  openness: number;          // 0..1
  spread: number;            // -0.25..0.4
  roundness?: number;        // 0..1
  tongueLift?: number;       // 0..1 anterior tongue tip elevation toward alveolar ridge/palate
  tongueCurl?: number;       // 0..1 retroflex backward curl (zh/ch/sh/r/er)
  tongueBlade?: number;      // 0..1 palatal dorsal/blade arch (j/q/x/i/y)
  tongueProtrusion?: number; // 0..1 gentle interdental tip forward (th only; 0 otherwise)
  lipPress?: number;         // 0..1 bilabial lip closure compression (b/p/m)
  labiodental?: number;      // 0..1 lower-lip-to-upper-incisor tuck (f/v)
  speechRate?: number;       // 0.65..1.85 instantaneous syllable tempo (1.0 = normal)
  timeSec: number;
  isLive: boolean;
  eyelidColorLeft: string;
  eyelidColorRight: string;
  skinLuminance?: number;
  heartbeat?: HeartbeatState | null;
  heartbeatIntensity?: number;
  gesture?: GesturePoseState | null;
  armRig?: ArmGestureRig;
  expression?: AvatarExpression;
  bodyMotion?: BodyMotionConfig | null;
  ocular?: OcularFrameState | null;
  eyebrowRaise?: number; // -1..1 manual override for brow height (-1 = deep furrow, 0 = auto, +1 = high lift)
  browLidCoupling?: number; // 0..2.0 eyebrow-eyelid muscle linkage multiplier (1.0 = natural)
  teethBalance?: number; // 0.8..1.2 balance ratio between upper and lower teeth
  teethGap?: number; // 0.0..3.0 interdental gap multiplier (1.0 = natural spacing)
  dentalConfig?: DentalArchConfig | null; // Optional per-tooth layout & tooth type definitions (fang/normal/round/etc.)
  mouthExpressiveConfig?: MouthExpressiveConfig | null; // Dedicated tuning for Big Laugh and O-Pucker mouth shapes
  mouthResponse?: number; // 0.5..2.5 jaw/lip responsiveness multiplier (1.25 = default)
  mouthDamping?: number; // 0..1 anti-jitter corner & envelope damping (0.25 = default)
  vfxMode?: AvatarVfxMode;
  bodyRig?: BodyRigState | null;
  bodySegCache?: BodySegRigCache | null;
  externalMotionDrive?: ExternalMotionDriveFrame | null;
  showBodySkeletonOverlay?: boolean;
  isPrecomputedTimeline?: boolean;
  temporalFilterApplied?: boolean;
  avatarScale?: number; // 0.35..1.30 character scale (e.g. 0.65 for dwarf/chibi, 0.45 for pocket mini)
  avatarOffsetY?: number; // -200..200 px vertical offset
  backdropMode?: 'ambient-blur' | 'stage-gradient' | 'none'; // default 'ambient-blur'
  mouseTargetPx?: { x: number; y: number } | null;
  editingAnchors?: boolean;
  previewEyeCustomization?: boolean;
  previewMaxEyelidClosure?: boolean;
}

// Reusable offscreen ROI buffers to avoid per-frame allocations at 60fps
let cachedRoiCanvas: HTMLCanvasElement | null = null;
let cachedCavityCanvas: HTMLCanvasElement | null = null;
let cachedOutImageData: ImageData | null = null;
let cachedOutImageU32: Uint32Array | null = null;

let cachedOcularCanvas: HTMLCanvasElement | null = null;
let cachedOcularImageData: ImageData | null = null;
let cachedOcularImageU32: Uint32Array | null = null;

interface GlassesProtectMaskCache {
  cfgRef: GlassesFrameConfig | null;
  width: number;
  height: number;
  size: number;
  paintedVer: number;
  version: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  lut: Uint8Array;
}

const _glassesProtectCache: GlassesProtectMaskCache = {
  cfgRef: null,
  width: 0,
  height: 0,
  size: 0,
  paintedVer: -1,
  version: 0,
  minX: 0,
  maxX: -1,
  minY: 0,
  maxY: -1,
  lut: new Uint8Array(0),
};

function getGlassesProtectMask(
  cfg: GlassesFrameConfig,
  width: number,
  height: number,
  size: number
): GlassesProtectMaskCache {
  const paintedVer = cfg.paintedMaskDataUrl && (cfg.paintedMaskEnabled ?? true)
    ? getPaintedGlassesMaskVersion()
    : 0;
  if (
    _glassesProtectCache.cfgRef === cfg &&
    _glassesProtectCache.width === width &&
    _glassesProtectCache.height === height &&
    _glassesProtectCache.size === size &&
    _glassesProtectCache.paintedVer === paintedVer
  ) {
    return _glassesProtectCache;
  }

  const totalPx = width * height;
  if (_glassesProtectCache.lut.length !== totalPx) {
    _glassesProtectCache.lut = new Uint8Array(totalPx);
  } else {
    _glassesProtectCache.lut.fill(0);
  }

  const lut = _glassesProtectCache.lut;
  const invSize1000 = size > 0 ? 1000 / size : 1;

  // Conservative bounding box in pixel coordinates (includes painted mask if present)
  let xStart = 0;
  let xEnd = width - 1;
  let yStart = 0;
  let yEnd = height - 1;
  const hasPainted = Boolean(cfg.paintedMaskDataUrl && (cfg.paintedMaskEnabled ?? true));
  if (!hasPainted) {
    const padNorm = Math.max(cfg.rimThickness, cfg.templeLength) + 18;
    const minNormX = Math.min(cfg.left.cx - cfg.left.rx, cfg.right.cx - cfg.right.rx) - padNorm;
    const maxNormX = Math.max(cfg.left.cx + cfg.left.rx, cfg.right.cx + cfg.right.rx) + padNorm;
    const minNormY = Math.min(cfg.left.cy - cfg.left.ry, cfg.right.cy - cfg.right.ry) - padNorm;
    const maxNormY = Math.max(cfg.left.cy + cfg.left.ry, cfg.right.cy + cfg.right.ry) + padNorm;
    const scaleToPx = size / 1000;
    xStart = Math.max(0, Math.floor(minNormX * scaleToPx));
    xEnd = Math.min(width - 1, Math.ceil(maxNormX * scaleToPx));
    yStart = Math.max(0, Math.floor(minNormY * scaleToPx));
    yEnd = Math.min(height - 1, Math.ceil(maxNormY * scaleToPx));
  }

  let minHitX = width;
  let maxHitX = -1;
  let minHitY = height;
  let maxHitY = -1;

  for (let py = yStart; py <= yEnd; py++) {
    const ny = py * invSize1000;
    const rowOff = py * width;
    for (let px = xStart; px <= xEnd; px++) {
      const nx = px * invSize1000;
      if (isPointInsideGlassesFrame(nx, ny, cfg)) {
        lut[rowOff + px] = 1;
        if (px < minHitX) minHitX = px;
        if (px > maxHitX) maxHitX = px;
        if (py < minHitY) minHitY = py;
        if (py > maxHitY) maxHitY = py;
      }
    }
  }

  _glassesProtectCache.cfgRef = cfg;
  _glassesProtectCache.width = width;
  _glassesProtectCache.height = height;
  _glassesProtectCache.size = size;
  _glassesProtectCache.paintedVer = paintedVer;
  _glassesProtectCache.version++;
  _glassesProtectCache.minX = minHitX;
  _glassesProtectCache.maxX = maxHitX;
  _glassesProtectCache.minY = minHitY;
  _glassesProtectCache.maxY = maxHitY;
  return _glassesProtectCache;
}

const _tearTrailX = new Float32Array(12);
const _tearTrailY = new Float32Array(12);

let cachedBackdropCanvas: HTMLCanvasElement | null = null;
let cachedBackdropSource: HTMLCanvasElement | null = null;
let cachedBackdropW = 0;
let cachedBackdropH = 0;
let cachedBackdropMode: string | null = null;

const cachedIrisToneByPixels = new WeakMap<
  Uint8ClampedArray,
  Map<number, [number, number, number]>
>();

function sampleIrisTone(
  sourcePixels: Uint8ClampedArray | undefined,
  width: number,
  height: number,
  cx: number,
  cy: number,
  r: number
): [number, number, number] {
  if (!sourcePixels) return [54, 34, 24];
  const rcx = Math.round(cx);
  const rcy = Math.round(cy);
  const rr = Math.round(r);
  let pixelCache = cachedIrisToneByPixels.get(sourcePixels);
  if (!pixelCache) {
    pixelCache = new Map();
    cachedIrisToneByPixels.set(sourcePixels, pixelCache);
  }
  const key = ((rcx & 0x3ff) << 20) | ((rcy & 0x3ff) << 10) | (rr & 0x3ff);
  const hit = pixelCache.get(key);
  if (hit) {
    return hit;
  }
  const step = Math.max(1, Math.round(r * 0.22));
  let bestLum = 999;
  let bestR = 54;
  let bestG = 34;
  let bestB = 24;
  for (let i = 0; i < 5; i++) {
    const ox = i === 1 ? -step : i === 2 ? step : 0;
    const oy = i === 3 ? -step : i === 4 ? step : 0;
    const sx = Math.max(0, Math.min(width - 1, Math.round(cx + ox)));
    const sy = Math.max(0, Math.min(height - 1, Math.round(cy + oy)));
    const idx = (sy * width + sx) * 4;
    const rrPx = sourcePixels[idx];
    const gg = sourcePixels[idx + 1];
    const bb = sourcePixels[idx + 2];
    const lum = 0.299 * rrPx + 0.587 * gg + 0.114 * bb;
    if (lum < bestLum) {
      bestLum = lum;
      bestR = rrPx;
      bestG = gg;
      bestB = bb;
    }
  }
  let res: [number, number, number];
  if (bestLum > 120) {
    const scale = 96 / Math.max(1, bestLum);
    res = [
      Math.max(24, Math.round(bestR * scale)),
      Math.max(18, Math.round(bestG * scale)),
      Math.max(14, Math.round(bestB * scale)),
    ];
  } else {
    res = [
      Math.max(22, bestR),
      Math.max(16, bestG),
      Math.max(14, bestB),
    ];
  }
  pixelCache.set(key, res);
  return res;
}

const cachedIrisPaletteMap = new Map<
  number,
  { light: string; mid: string; dark: string; limbal: string }
>();

function getCachedIrisPalette(irR: number, irG: number, irB: number) {
  const key = ((irR & 0xff) << 16) | ((irG & 0xff) << 8) | (irB & 0xff);
  let hit = cachedIrisPaletteMap.get(key);
  if (hit) return hit;
  const lightR = Math.min(255, Math.round(irR * 1.38 + 18));
  const lightG = Math.min(255, Math.round(irG * 1.38 + 14));
  const lightB = Math.min(255, Math.round(irB * 1.38 + 12));
  const darkR = Math.max(10, Math.round(irR * 0.48));
  const darkG = Math.max(8, Math.round(irG * 0.48));
  const darkB = Math.max(8, Math.round(irB * 0.48));
  hit = {
    light: `rgb(${lightR}, ${lightG}, ${lightB})`,
    mid: `rgb(${irR}, ${irG}, ${irB})`,
    dark: `rgb(${darkR}, ${darkG}, ${darkB})`,
    limbal: `rgba(${darkR}, ${darkG}, ${darkB}, 0.85)`,
  };
  cachedIrisPaletteMap.set(key, hit);
  return hit;
}

const cachedCssRgbMap = new Map<string, [number, number, number]>();

function parseCachedCssRgb(color: string): [number, number, number] {
  const hit = cachedCssRgbMap.get(color);
  if (hit) return hit;
  let rgb: [number, number, number] = [228, 186, 166];
  const m = color.match(/(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
  if (m) {
    rgb = [Number(m[1]), Number(m[2]), Number(m[3])];
  } else if (color.startsWith('#') && (color.length === 7 || color.length === 4)) {
    if (color.length === 7) {
      const r = parseInt(color.slice(1, 3), 16);
      const g = parseInt(color.slice(3, 5), 16);
      const b = parseInt(color.slice(5, 7), 16);
      rgb = [
        Number.isNaN(r) ? 228 : r,
        Number.isNaN(g) ? 186 : g,
        Number.isNaN(b) ? 166 : b,
      ];
    } else {
      const r = parseInt(color[1] + color[1], 16);
      const g = parseInt(color[2] + color[2], 16);
      const b = parseInt(color[3] + color[3], 16);
      rgb = [
        Number.isNaN(r) ? 228 : r,
        Number.isNaN(g) ? 186 : g,
        Number.isNaN(b) ? 166 : b,
      ];
    }
  }
  cachedCssRgbMap.set(color, rgb);
  return rgb;
}

function traceEyeMaskPath(c: CanvasRenderingContext2D, b: EyeMaskBezier): void {
  c.beginPath();
  c.moveTo(b.inner.x, b.inner.y);
  c.bezierCurveTo(b.u1c1.x, b.u1c1.y, b.u1c2.x, b.u1c2.y, b.upperPeak.x, b.upperPeak.y);
  c.bezierCurveTo(b.u2c1.x, b.u2c1.y, b.u2c2.x, b.u2c2.y, b.outer.x, b.outer.y);
  c.bezierCurveTo(b.l1c1.x, b.l1c1.y, b.l1c2.x, b.l1c2.y, b.lowerTrough.x, b.lowerTrough.y);
  c.bezierCurveTo(b.l2c1.x, b.l2c1.y, b.l2c2.x, b.l2c2.y, b.inner.x, b.inner.y);
  c.closePath();
}

function evalCubicBezierPointTangent(
  p0x: number,
  p0y: number,
  p1x: number,
  p1y: number,
  p2x: number,
  p2y: number,
  p3x: number,
  p3y: number,
  t: number,
  out: { x: number; y: number; tx: number; ty: number }
): void {
  const u = 1 - t;
  const uu = u * u;
  const tt = t * t;
  const uuu = uu * u;
  const ttt = tt * t;
  const u2t3 = 3 * uu * t;
  const ut23 = 3 * u * tt;

  out.x = uuu * p0x + u2t3 * p1x + ut23 * p2x + ttt * p3x;
  out.y = uuu * p0y + u2t3 * p1y + ut23 * p2y + ttt * p3y;
  out.tx = 3 * uu * (p1x - p0x) + 6 * u * t * (p2x - p1x) + 3 * tt * (p3x - p2x);
  out.ty = 3 * uu * (p1y - p0y) + 6 * u * t * (p2y - p1y) + 3 * tt * (p3y - p2y);
}

interface EyeSpriteCacheEntry {
  lidCanvas: HTMLCanvasElement;
  lidCtx: CanvasRenderingContext2D | null;
  scleraCanvas: HTMLCanvasElement;
  scleraCtx: CanvasRenderingContext2D | null;
  scleraValid: boolean;
  scleraSize: number;
  scleraQR: number;
  scleraQSpan: number;
  coverCanvas: HTMLCanvasElement;
  coverCtx: CanvasRenderingContext2D | null;
  coverValid: boolean;
  coverSize: number;
  coverQRad: number;
  coverQRy: number;
  coverQTilt: number;
  coverEr: number;
  coverEg: number;
  coverEb: number;
  irisCanvas: HTMLCanvasElement;
  irisCtx: CanvasRenderingContext2D | null;
  irisSize: number;
  irisHalf: number;
  irisValid: boolean;
  irisQRad: number;
  irisQPupil: number;
  irisQHi: number;
  irisQCatch: number;
  irisEyeStyle: string;
  irisR: number;
  irisG: number;
  irisB: number;
  maskBez: EyeMaskBezier;
  size: number;
  halfSize: number;
  lidValid: boolean;
  qR: number;
  qClosure: number;
  qBrowShadow: number;
  qLidShadow: number;
  hasCustomLidColor: boolean;
  er: number;
  eg: number;
  eb: number;
  mWidthScale: number;
  mHeightScale: number;
  mUpperArch: number;
  mUpperPeakX: number;
  mLowerArch: number;
  mLowerPeakX: number;
  mTiltDeg: number;
  mInnerLift: number;
  mOuterLift: number;
  mFeather: number;
  lashEnabled: boolean;
  lashStyle: string;
  qLashLen: number;
  qLashDens: number;
  qLashThick: number;
  qLashCurl: number;
  qLashFlare: number;
  lashLower: boolean;
  qLashLowerLen: number;
  lashR: number;
  lashG: number;
  lashB: number;
  qLashOpac: number;
}

function createEyeSpriteCacheEntry(): EyeSpriteCacheEntry {
  return {
    lidCanvas: document.createElement('canvas'),
    lidCtx: null,
    scleraCanvas: document.createElement('canvas'),
    scleraCtx: null,
    scleraValid: false,
    scleraSize: 0,
    scleraQR: -1,
    scleraQSpan: -1,
    coverCanvas: document.createElement('canvas'),
    coverCtx: null,
    coverValid: false,
    coverSize: 0,
    coverQRad: -1,
    coverQRy: -1,
    coverQTilt: 99999,
    coverEr: -1,
    coverEg: -1,
    coverEb: -1,
    irisCanvas: document.createElement('canvas'),
    irisCtx: null,
    irisSize: 0,
    irisHalf: 0,
    irisValid: false,
    irisQRad: -1,
    irisQPupil: -1,
    irisQHi: -1,
    irisQCatch: -1,
    irisEyeStyle: 'realistic',
    irisR: -1,
    irisG: -1,
    irisB: -1,
    maskBez: createEmptyEyeMaskBezier(),
    size: 0,
    halfSize: 0,
    lidValid: false,
    qR: -1,
    qClosure: -1,
    qBrowShadow: -1,
    qLidShadow: -1,
    hasCustomLidColor: false,
    er: -1,
    eg: -1,
    eb: -1,
    mWidthScale: -1,
    mHeightScale: -1,
    mUpperArch: -1,
    mUpperPeakX: -1,
    mLowerArch: -1,
    mLowerPeakX: -1,
    mTiltDeg: 0,
    mInnerLift: 0,
    mOuterLift: 0,
    mFeather: -1,
    lashEnabled: false,
    lashStyle: 'natural',
    qLashLen: -1,
    qLashDens: -1,
    qLashThick: -1,
    qLashCurl: -1,
    qLashFlare: -1,
    lashLower: false,
    qLashLowerLen: -1,
    lashR: -1,
    lashG: -1,
    lashB: -1,
    qLashOpac: -1,
  };
}

interface BrowSpriteCacheEntry {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D | null;
  imageData: ImageData | null;
  u32: Uint32Array | null;
  valid: boolean;
  sourcePixelsRef: Uint8ClampedArray | null;
  roiX: number;
  roiY: number;
  roiW: number;
  roiH: number;
  qInX: number;
  qInY: number;
  qPkX: number;
  qPkY: number;
  qTlX: number;
  qTlY: number;
  qDInnerY: number;
  qDPeakY: number;
  qDTailY: number;
  qPinchPx: number;
  qFurrow: number;
  qEyeR: number;
  qEyeTopY: number;
  glassesVer: number;
  overlayMode: string;
  browStyle: string;
  browColor: string;
  qBrowThick: number;
  qBrowOpac: number;
  subBrowMuscleDeform: boolean;
  hasPixels: boolean;
  drawPxMin: number;
  drawPyMin: number;
  drawW: number;
  drawH: number;
}

function createBrowSpriteCacheEntry(): BrowSpriteCacheEntry {
  return {
    canvas: document.createElement('canvas'),
    ctx: null,
    imageData: null,
    u32: null,
    valid: false,
    sourcePixelsRef: null,
    roiX: 0,
    roiY: 0,
    roiW: 0,
    roiH: 0,
    qInX: 0,
    qInY: 0,
    qPkX: 0,
    qPkY: 0,
    qTlX: 0,
    qTlY: 0,
    qDInnerY: 0,
    qDPeakY: 0,
    qDTailY: 0,
    qPinchPx: 0,
    qFurrow: 0,
    qEyeR: 0,
    qEyeTopY: -1,
    glassesVer: -1,
    overlayMode: '',
    browStyle: '',
    browColor: '',
    qBrowThick: -1,
    qBrowOpac: -1,
    subBrowMuscleDeform: false,
    hasPixels: false,
    drawPxMin: 0,
    drawPyMin: 0,
    drawW: 0,
    drawH: 0,
  };
}

interface ForeheadWrinkleCacheEntry {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D | null;
  valid: boolean;
  sourcePixelsRef: Uint8ClampedArray | null;
  roiX: number;
  roiY: number;
  roiW: number;
  roiH: number;
  qForehead: number;
  qGlabella: number;
  qAsym: number;
  qLiftL: number;
  qLiftR: number;
  qEyeR: number;
  glassesVer: number;
  hasPixels: boolean;
}

const foreheadWrinkleCache: ForeheadWrinkleCacheEntry = {
  canvas: document.createElement('canvas'),
  ctx: null,
  valid: false,
  sourcePixelsRef: null,
  roiX: 0,
  roiY: 0,
  roiW: 0,
  roiH: 0,
  qForehead: -1,
  qGlabella: -1,
  qAsym: 0,
  qLiftL: 0,
  qLiftR: 0,
  qEyeR: 0,
  glassesVer: -1,
  hasPixels: false,
};

const leftBrowSpriteCache = createBrowSpriteCacheEntry();
const rightBrowSpriteCache = createBrowSpriteCacheEntry();
const leftEyeSpriteCache = createEyeSpriteCacheEntry();
const rightEyeSpriteCache = createEyeSpriteCacheEntry();
const _eyeMaskBezierScratch = createEmptyEyeMaskBezier();
const _renderOcularScratch = createEmptyOcularFrameState();
const _leftEyeGeomScratch = createEmptyBuiltEyeGeometry('left');
const _rightEyeGeomScratch = createEmptyBuiltEyeGeometry('right');
const _leftEyeAnchorScratch = { x: 0, y: 0, r: 0.06, irisScale: 1 };
const _rightEyeAnchorScratch = { x: 0, y: 0, r: 0.06, irisScale: 1 };
const _lashPtScratch = { x: 0, y: 0, tx: 1, ty: 0 };
const _browLinkedEyeMaskScratch: EyeMaskShape = {
  widthScale: 1,
  heightScale: 1,
  upperArch: 0.72,
  upperPeakX: 0,
  lowerArch: 0.72,
  lowerPeakX: 0,
  tiltDeg: 0,
  innerLift: 0,
  outerLift: 0,
  feather: 0.42,
};
const _browLinkedEyeCfgScratch: EyeCustomConfig = {
  eyelidClosure: 0,
  maxEyelidClosure: 1,
  pupilOffsetX: 0,
  pupilOffsetY: 0,
  maskPreset: 'custom',
  mask: _browLinkedEyeMaskScratch,
};

// Pre-allocated 1D lip contour LUTs (257 samples across [-halfW, +halfW])
const LIP_LUT_N = 256;
const lutRestTop = new Float32Array(LIP_LUT_N + 1);
const lutRestBot = new Float32Array(LIP_LUT_N + 1);
const lutUpperArch = new Float32Array(LIP_LUT_N + 1);
const lutLowerArch = new Float32Array(LIP_LUT_N + 1);
const LUT_JAW_ARCH = (() => {
  const lut = new Float32Array(LIP_LUT_N + 1);
  for (let i = 0; i <= LIP_LUT_N; i++) {
    lut[i] = Math.pow(0.5 * (1 + Math.cos(Math.PI * (i / LIP_LUT_N))), 0.85);
  }
  return lut;
})();

const LUT_BELL_N = 256;
const LUT_COS_BELL = (() => {
  const lut = new Float32Array(LUT_BELL_N + 1);
  for (let i = 0; i <= LUT_BELL_N; i++) {
    lut[i] = 0.5 * (1 + Math.cos((Math.PI * i) / LUT_BELL_N));
  }
  return lut;
})();
const LUT_SIN_BELL = (() => {
  const lut = new Float32Array(LUT_BELL_N + 1);
  for (let i = 0; i <= LUT_BELL_N; i++) {
    lut[i] = Math.sin((Math.PI * i) / LUT_BELL_N);
  }
  return lut;
})();

function sampleBellLut(lut: Float32Array, t01: number): number {
  if (t01 <= 0) return lut[0];
  if (t01 >= 1) return lut[LUT_BELL_N];
  const f = t01 * LUT_BELL_N;
  const i0 = f | 0;
  return lut[i0] + (lut[i0 + 1] - lut[i0]) * (f - i0);
}

// Offscreen sprite caches for dental arches & whole oral cavity pixel data
const upperTeethSprite = {
  canvas: null as HTMLCanvasElement | null,
  ctx: null as CanvasRenderingContext2D | null,
  w: 0,
  h: 0,
  originX: 0,
  originY: 0,
  valid: false,
  qMouthW: -1,
  qOpen: -1,
  style: '' as string,
  qLum: -1,
  qBal: -1,
  qGap: -1,
  qDentalHash: 0,
  qSpread: -1,
  qPuckerHide: -1,
};

const lowerTeethSprite = {
  canvas: null as HTMLCanvasElement | null,
  ctx: null as CanvasRenderingContext2D | null,
  w: 0,
  h: 0,
  originX: 0,
  originY: 0,
  valid: false,
  qMouthW: -1,
  qOpen: -1,
  qRound: -1,
  style: '' as string,
  qLum: -1,
  qBal: -1,
  qGap: -1,
  qDentalHash: 0,
  qSpread: -1,
  qPuckerHide: -1,
};

let cachedCavPixels: Uint8ClampedArray | null = null;
let cachedCavValid = false;
let cachedCavW = 0;
let cachedCavH = 0;
let cachedCavRelX = 0;
let cachedCavRelY = 0;
let cachedCavTheta = 0;
let cachedCavTop = 0;
let cachedCavBot = 0;
let cachedCavMouthW = 0;
let cachedCavOpen = 0;
let cachedCavRound = 0;
let cachedCavTLift = 0;
let cachedCavTCurl = 0;
let cachedCavTBlade = 0;
let cachedCavTProt = 0;
let cachedCavLabio = 0;
let cachedCavCorner = 0;
let cachedCavLum = 0;
let cachedCavBal = 0;
let cachedCavGap = 0;
let cachedCavStyle = '';
let cachedCavTime4 = 0;
let cachedCavDentalHash = 0;
let cachedCavTeethSpread = 0;
let cachedCavPuckerHide = 0;
let cachedCavLaughReveal = 0;

// Pre-allocated 2D Cheek Vertex Deformation Lattice (25 x 21 = 525 vertices)
const CHEEK_GRID_NX = 24;
const CHEEK_GRID_NY = 20;
const CHEEK_GRID_STRIDE = CHEEK_GRID_NX + 1;
const CHEEK_VERTS = CHEEK_GRID_STRIDE * (CHEEK_GRID_NY + 1);
const cheekVertDispU = new Float32Array(CHEEK_VERTS);
const cheekVertDispV = new Float32Array(CHEEK_VERTS);
const cheekVertShade = new Float32Array(CHEEK_VERTS);

// Precomputed tooth layout tables (zero per-frame allocations in drawUpperTeethLocal / drawLowerTeethLocal)
function buildTeethLayout(weights: readonly number[]) {
  const count = weights.length;
  const weightSum = weights.reduce((a, b) => a + b, 0);
  const order: number[] = [];
  for (let i = 0; i < count; i++) order.push(i);
  order.sort((a, b) => Math.abs(b + 0.5 - count / 2) - Math.abs(a + 0.5 - count / 2));
  const cumS = new Float64Array(count + 1);
  let accW = 0;
  for (let i = 0; i < count; i++) {
    accW += weights[i] / weightSum;
    cumS[i + 1] = accW;
  }
  return { weights, count, order, cumS };
}
const UPPER_LIPS_TEETH = buildTeethLayout([0.76, 0.84, 0.94, 0.84, 1.08, 1.08, 0.84, 0.94, 0.84, 0.76]);
const UPPER_MUZZLE_TEETH = buildTeethLayout([0.82, 0.98, 1.1, 1.1, 0.98, 0.82]);
const LOWER_LIPS_TEETH = buildTeethLayout([0.78, 0.86, 0.9, 0.78, 0.7, 0.7, 0.78, 0.9, 0.86, 0.78]);

const MAX_CUSTOM_TEETH = 16;
const _customToothWeights = new Float64Array(MAX_CUSTOM_TEETH);
const _customToothCumS = new Float64Array(MAX_CUSTOM_TEETH + 1);
const _customToothOrder = new Int32Array(MAX_CUSTOM_TEETH);

function populateCustomToothLayout(
  specs: readonly ToothSpec[],
  arch: 'upper' | 'lower',
  mouthStyle: MouthStyle
): number {
  const count = Math.min(MAX_CUSTOM_TEETH, specs.length);
  const baseW = getBaseToothWeights(arch, mouthStyle);
  let sum = 0;
  for (let i = 0; i < count; i++) {
    const baseIdx = Math.min(baseW.length - 1, Math.round((i / Math.max(1, count - 1)) * (baseW.length - 1)));
    const w = Math.max(0.25, (baseW[baseIdx] ?? 0.88) * specs[i].widthScale);
    _customToothWeights[i] = w;
    sum += w;
    _customToothOrder[i] = i;
  }
  const invSum = sum > 0 ? 1 / sum : 1;
  _customToothCumS[0] = 0;
  let acc = 0;
  for (let i = 0; i < count; i++) {
    acc += _customToothWeights[i] * invSum;
    _customToothCumS[i + 1] = acc;
  }
  // Insertion sort back-to-front (outer molars first, central incisors + protruding fangs last)
  const halfC = count * 0.5;
  for (let i = 1; i < count; i++) {
    const key = _customToothOrder[i];
    const keySpec = specs[key];
    const keyScore = Math.abs(key + 0.5 - halfC) - (keySpec.type === 'fang' || keySpec.type === 'snaggle' ? 1.5 : 0);
    let j = i - 1;
    while (j >= 0) {
      const cmp = _customToothOrder[j];
      const cmpSpec = specs[cmp];
      const cmpScore = Math.abs(cmp + 0.5 - halfC) - (cmpSpec.type === 'fang' || cmpSpec.type === 'snaggle' ? 1.5 : 0);
      if (cmpScore >= keyScore) break;
      _customToothOrder[j + 1] = cmp;
      j--;
    }
    _customToothOrder[j + 1] = key;
  }
  return count;
}

// Cached mouth geometry + static cheek lattice weights (keyed by landmarks + size + mouthStyle)
interface CachedMouthGeometry {
  landmarksRef: FaceLandmarks;
  size: number;
  mouthStyle: MouthStyle;
  ulX: number;
  ulY: number;
  llX: number;
  llY: number;
  mlX: number;
  mlY: number;
  leX: number;
  reX: number;
  version: number;
  fullLm: ReturnType<typeof resolveFullLandmarks>;
  ml: { x: number; y: number };
  mr: { x: number; y: number };
  ul: { x: number; y: number };
  ll: { x: number; y: number };
  chin: { x: number; y: number };
  le: { x: number; y: number };
  re: { x: number; y: number };
  leInner: { x: number; y: number };
  leOuter: { x: number; y: number };
  leTop: { x: number; y: number };
  leBot: { x: number; y: number };
  lb: { x: number; y: number };
  reInner: { x: number; y: number };
  reOuter: { x: number; y: number };
  reTop: { x: number; y: number };
  reBot: { x: number; y: number };
  rb: { x: number; y: number };
  mouthCenterX: number;
  mouthCenterY: number;
  mouthWidth: number;
  halfW: number;
  chinSpan: number;
  theta: number;
  cosT: number;
  sinT: number;
  restHalfGap: number;
  eyeSpan: number;
  lowerEyeClearanceV: number;
  cheekTopReach: number;
  cheekHalfWBase: number;
  chinSolidSpan: number;
  chinTaperSpan: number;
  chinReach: number;
  maxJawDrop: number;
  uLeft: number;
  uRight: number;
  localSpan: number;
  uMidTop: number;
  uMidBot: number;
  spanTopL: number;
  spanTopR: number;
  powTopL: number;
  powTopR: number;
  spanBotL: number;
  spanBotR: number;
  powBotL: number;
  powBotR: number;
  topSideLiftL: number;
  topSideLiftR: number;
  botSideDropL: number;
  botSideDropR: number;
  cupidBase: number;
  restMidCenterV: number;
  chinLocalV: number;
  cheekWNaso: Float32Array;
  cheekWMalar: Float32Array;
  cheekWBuccal: Float32Array;
  cheekWJaw: Float32Array;
  cheekSideSign: Int8Array;
  cheekPin: Float32Array;
  cheekWNorm: Float32Array;
  cheekLatCheekW: number;
  cheekSpanU: number;
  cheekSpanV: number;
  lastArchVersion: number;
  lastArchRoundness: number;
  lastArchRingBoost: number;
  lastArchLaughWeight: number;
}
let _cachedMouthGeom: CachedMouthGeometry | null = null;
let _geomVersionCounter = 1;

// Temporal Predictive Buffer for High-Frequency Articulation Stabilization (zero per-frame alloc)
const TEMPORAL_BUF_CAP = 6;
const TEMPORAL_CHANNELS = 9;
interface MouthTemporalBuffer {
  head: number;
  count: number;
  lastTimeSec: number;
  hfEnergy: number;
  times: Float64Array;
  samples: Float64Array;
  filtered: Float64Array;
  velocities: Float64Array;
}
const mouthTemporalBuffers = new WeakMap<CanvasRenderingContext2D, MouthTemporalBuffer>();
const _temporalWeights = [1.0, 1.5, 2.2, 3.0];
const _temporalOut = {
  openness: 0,
  spread: 0,
  roundness: 0,
  lipPress: 0,
  labiodental: 0,
  tongueLift: 0.15,
  tongueCurl: 0,
  tongueBlade: 0,
  tongueProtrusion: 0,
  hfCrispness: 0,
};

function getOrCreateTemporalBuffer(ctx: CanvasRenderingContext2D): MouthTemporalBuffer {
  let buf = mouthTemporalBuffers.get(ctx);
  if (!buf) {
    buf = {
      head: 0,
      count: 0,
      lastTimeSec: -1,
      hfEnergy: 0,
      times: new Float64Array(TEMPORAL_BUF_CAP),
      samples: new Float64Array(TEMPORAL_BUF_CAP * TEMPORAL_CHANNELS),
      filtered: new Float64Array(TEMPORAL_CHANNELS),
      velocities: new Float64Array(TEMPORAL_CHANNELS),
    };
    mouthTemporalBuffers.set(ctx, buf);
  }
  return buf;
}

function stepMouthTemporalPredictor(
  ctx: CanvasRenderingContext2D,
  timeSec: number,
  isLive: boolean,
  speechRate: number,
  rawOpenness: number,
  rawSpread: number,
  rawRoundness: number,
  rawLipPress: number,
  rawLabiodental: number,
  rawTongueLift: number,
  rawTongueCurl: number,
  rawTongueBlade: number,
  rawTongueProtrusion: number,
  isPrecomputedTimeline = false,
  temporalFilterApplied = false,
  mouthResponse = 1.25,
  mouthDamping = 0.25
): typeof _temporalOut {
  const buf = getOrCreateTemporalBuffer(ctx);
  const dt = timeSec - buf.lastTimeSec;
  const safeResp = Math.max(0.5, Math.min(2.5, mouthResponse));
  const safeDamp = Math.max(0, Math.min(1, mouthDamping));

  const isResting =
    rawOpenness <= 0.008 &&
    Math.abs(rawSpread) <= 0.015 &&
    rawRoundness <= 0.015 &&
    rawLipPress <= 0.03 &&
    rawLabiodental <= 0.03;

  // Precomputed zero-phase timelines, upstream-filtered callers (App.tsx One-Euro), standby, seek/wrap,
  // ultra-responsive direct mode, or first frame: pass keyframes directly without double causal phase lag
  if (
    isPrecomputedTimeline ||
    temporalFilterApplied ||
    !isLive ||
    buf.count === 0 ||
    dt < 0 ||
    dt > 0.25 ||
    (safeDamp <= 0.35 && safeResp >= 1.0)
  ) {
    buf.head = 1;
    buf.count = 1;
    buf.lastTimeSec = timeSec;
    buf.hfEnergy =
      isPrecomputedTimeline || temporalFilterApplied
        ? Math.max(0, Math.min(1, (speechRate - 0.92) / 0.7))
        : 0;
    buf.times[0] = timeSec;
    buf.samples[0] = rawOpenness;
    buf.samples[1] = rawSpread;
    buf.samples[2] = rawRoundness;
    buf.samples[3] = rawLipPress;
    buf.samples[4] = rawLabiodental;
    buf.samples[5] = rawTongueLift;
    buf.samples[6] = rawTongueCurl;
    buf.samples[7] = rawTongueBlade;
    buf.samples[8] = rawTongueProtrusion;
    for (let c = 0; c < TEMPORAL_CHANNELS; c++) {
      buf.filtered[c] = buf.samples[c];
      buf.velocities[c] = 0;
    }
    _temporalOut.openness = rawOpenness;
    _temporalOut.spread = rawSpread;
    _temporalOut.roundness = rawRoundness;
    _temporalOut.lipPress = rawLipPress;
    _temporalOut.labiodental = rawLabiodental;
    _temporalOut.tongueLift = rawTongueLift;
    _temporalOut.tongueCurl = rawTongueCurl;
    _temporalOut.tongueBlade = rawTongueBlade;
    _temporalOut.tongueProtrusion = rawTongueProtrusion;
    _temporalOut.hfCrispness = buf.hfEnergy;
    return _temporalOut;
  }

  // Same-timestamp redraw: return current stabilized state without corrupting derivatives
  if (dt < 0.0005) {
    _temporalOut.openness = buf.filtered[0];
    _temporalOut.spread = buf.filtered[1];
    _temporalOut.roundness = buf.filtered[2];
    _temporalOut.lipPress = buf.filtered[3];
    _temporalOut.labiodental = buf.filtered[4];
    _temporalOut.tongueLift = buf.filtered[5];
    _temporalOut.tongueCurl = buf.filtered[6];
    _temporalOut.tongueBlade = buf.filtered[7];
    _temporalOut.tongueProtrusion = buf.filtered[8];
    _temporalOut.hfCrispness = buf.hfEnergy;
    return _temporalOut;
  }

  // Push new frame sample into the circular predictive buffer
  const wIdx = buf.head;
  const base = wIdx * TEMPORAL_CHANNELS;
  buf.times[wIdx] = timeSec;
  buf.samples[base] = rawOpenness;
  buf.samples[base + 1] = rawSpread;
  buf.samples[base + 2] = rawRoundness;
  buf.samples[base + 3] = rawLipPress;
  buf.samples[base + 4] = rawLabiodental;
  buf.samples[base + 5] = rawTongueLift;
  buf.samples[base + 6] = rawTongueCurl;
  buf.samples[base + 7] = rawTongueBlade;
  buf.samples[base + 8] = rawTongueProtrusion;
  buf.head = (wIdx + 1) % TEMPORAL_BUF_CAP;
  if (buf.count < TEMPORAL_BUF_CAP) buf.count++;
  buf.lastTimeSec = timeSec;

  if (isResting) {
    buf.hfEnergy *= 0.72;
    const restDecay = Math.pow(0.55, Math.min(3, dt * 60));
    if (buf.filtered[0] > 0.025) {
      buf.filtered[0] = buf.filtered[0] * restDecay + rawOpenness * (1 - restDecay);
    } else {
      buf.filtered[0] = rawOpenness;
    }
    for (let c = 1; c < TEMPORAL_CHANNELS; c++) {
      buf.filtered[c] += (buf.samples[base + c] - buf.filtered[c]) * 0.58;
      buf.velocities[c] *= 0.4;
    }
    buf.velocities[0] *= 0.4;
    _temporalOut.openness = buf.filtered[0];
    _temporalOut.spread = buf.filtered[1];
    _temporalOut.roundness = buf.filtered[2];
    _temporalOut.lipPress = buf.filtered[3];
    _temporalOut.labiodental = buf.filtered[4];
    _temporalOut.tongueLift = buf.filtered[5];
    _temporalOut.tongueCurl = buf.filtered[6];
    _temporalOut.tongueBlade = buf.filtered[7];
    _temporalOut.tongueProtrusion = buf.filtered[8];
    _temporalOut.hfCrispness = buf.hfEnergy;
    return _temporalOut;
  }

  // Analyze recent window coherence (path travel vs net displacement) & high-frequency cadence
  const m = Math.min(buf.count, 4);
  const oldestSlot = (buf.head - m + TEMPORAL_BUF_CAP) % TEMPORAL_BUF_CAP;
  const newestSlot = wIdx;
  const winDur = Math.max(0.012, buf.times[newestSlot] - buf.times[oldestSlot]);

  let pathLen = 0;
  let flips = 0;
  let prevDeltaOpen = 0;
  let prevDeltaSpread = 0;
  for (let k = 1; k < m; k++) {
    const sPrev = ((buf.head - m + k - 1 + TEMPORAL_BUF_CAP) % TEMPORAL_BUF_CAP) * TEMPORAL_CHANNELS;
    const sCur = ((buf.head - m + k + TEMPORAL_BUF_CAP) % TEMPORAL_BUF_CAP) * TEMPORAL_CHANNELS;
    const dO = buf.samples[sCur] - buf.samples[sPrev];
    const dS = buf.samples[sCur + 1] - buf.samples[sPrev + 1];
    const dR = buf.samples[sCur + 2] - buf.samples[sPrev + 2];
    pathLen += Math.abs(dO) + 0.85 * Math.abs(dS) + 0.85 * Math.abs(dR);
    if (k > 1) {
      if (dO * prevDeltaOpen < -0.0012) flips++;
      if (dS * prevDeltaSpread < -0.001) flips++;
    }
    prevDeltaOpen = dO;
    prevDeltaSpread = dS;
  }

  const oldOff = oldestSlot * TEMPORAL_CHANNELS;
  const newOff = newestSlot * TEMPORAL_CHANNELS;
  const netDisp =
    Math.abs(buf.samples[newOff] - buf.samples[oldOff]) +
    0.85 * Math.abs(buf.samples[newOff + 1] - buf.samples[oldOff + 1]) +
    0.85 * Math.abs(buf.samples[newOff + 2] - buf.samples[oldOff + 2]);
  const coherence = pathLen > 0.008 ? Math.min(1, netDisp / pathLen) : 1;
  const instCadence = pathLen / winDur;

  const rateDrive = Math.max(0, Math.min(1, (speechRate - 1.02) / 0.72));
  const cadenceDrive = Math.max(0, Math.min(1, (instCadence - 1.25) / 3.6));
  const rawHf = Math.min(1, Math.max(rateDrive, cadenceDrive * 0.92));
  buf.hfEnergy += (rawHf - buf.hfEnergy) * (rawHf > buf.hfEnergy ? 0.38 : 0.14);
  const hfCrispness = buf.hfEnergy;

  const prevSampleSlot = ((wIdx - 1 + TEMPORAL_BUF_CAP) % TEMPORAL_BUF_CAP) * TEMPORAL_CHANNELS;
  const vAlpha = 1 - Math.exp(-dt * 28);
  const cohLeadGate = smoothstep(0.42, 0.92, coherence);

  for (let c = 0; c < TEMPORAL_CHANNELS; c++) {
    // 1) Weighted linear regression slope across last m buffered frames
    let wSum = 0;
    let tMean = 0;
    let xMean = 0;
    const wOffset = 4 - m;
    for (let k = 0; k < m; k++) {
      const slot = (buf.head - m + k + TEMPORAL_BUF_CAP) % TEMPORAL_BUF_CAP;
      const w = _temporalWeights[wOffset + k];
      wSum += w;
      tMean += w * buf.times[slot];
      xMean += w * buf.samples[slot * TEMPORAL_CHANNELS + c];
    }
    tMean /= wSum;
    xMean /= wSum;

    let num = 0;
    let den = 0;
    for (let k = 0; k < m; k++) {
      const slot = (buf.head - m + k + TEMPORAL_BUF_CAP) % TEMPORAL_BUF_CAP;
      const w = _temporalWeights[wOffset + k];
      const dtK = buf.times[slot] - tMean;
      const dxK = buf.samples[slot * TEMPORAL_CHANNELS + c] - xMean;
      num += w * dtK * dxK;
      den += w * dtK * dtK;
    }

    const rawVel = den > 1e-6 ? Math.max(-12, Math.min(12, num / den)) : 0;
    buf.velocities[c] += (rawVel - buf.velocities[c]) * vAlpha;

    const rawVal = buf.samples[newOff + c];
    const prevRawVal = buf.samples[prevSampleSlot + c];
    const instStep = rawVal - prevRawVal;

    // 2) Smooth zero-overshoot predictive lead (only when coherent & non-oscillatory)
    const cutMult = safeResp / (0.62 + 0.78 * safeDamp);
    let leadOffset = 0;
    if (hfCrispness > 0.12 && flips === 0 && coherence >= 0.8 && instStep * buf.velocities[c] > 0) {
      const stepTaper = Math.min(1, Math.abs(instStep) / 0.022);
      const peakTaper = c === 0 ? Math.max(0, 1 - Math.max(0, rawVal - 0.58) / 0.35) : 1;
      const leadSec = Math.min(
        0.016,
        dt * (0.14 + 0.2 * hfCrispness) * cohLeadGate * stepTaper * peakTaper * (0.7 + 0.45 * safeResp) * (1 - 0.5 * safeDamp)
      );
      const maxLead = (c === 0 ? 0.022 : c <= 2 ? 0.026 : 0.032) * (0.7 + 0.35 * safeResp);
      leadOffset = Math.max(-maxLead, Math.min(maxLead, buf.velocities[c] * leadSec));
    }
    const predTarget = rawVal + leadOffset;

    // 3) Coherence-adaptive temporal stabilization & chatter slew clamp
    const isShapeChannel = c === 1 || c === 2 || c >= 5;
    const baseCutoff =
      (isShapeChannel
        ? 18 + 26 * coherence + (1 - hfCrispness) * 8
        : 24 + 30 * coherence + (1 - hfCrispness) * 10) * cutMult;
    let alpha = 1 - Math.exp(-dt * baseCutoff);
    // Preserve crisp bilabial M/B/P closure & labiodental F/V tuck without harsh single-frame snapping
    const rawLipPress = buf.samples[newOff + 3];
    if ((c === 3 || c === 4) && rawVal > buf.filtered[c] && rawVal > 0.32) {
      alpha = Math.max(alpha, 0.86);
    } else if (c === 0 && rawLipPress > 0.62 && rawVal < buf.filtered[0]) {
      alpha = Math.max(alpha, 0.82);
    }

    let delta = (predTarget - buf.filtered[c]) * alpha;
    if (c === 0) {
      const maxOpenRatePerSec =
        (flips > 0 || coherence < 0.72 ? 18 + 8 * coherence : 34) * cutMult;
      const maxOpenStep = maxOpenRatePerSec * dt;
      if (Math.abs(delta) > maxOpenStep) {
        delta = Math.sign(delta) * maxOpenStep;
      }
    } else if (hfCrispness > 0.24 && flips > 0 && coherence < 0.65) {
      const maxRatePerSec = (12 + 8 * coherence) * cutMult;
      const maxStep = maxRatePerSec * dt;
      if (Math.abs(delta) > maxStep) {
        delta = Math.sign(delta) * maxStep;
      }
    }

    let nextVal = buf.filtered[c] + delta;
    if (c === 1) {
      nextVal = Math.max(-0.55, Math.min(0.85, nextVal));
    } else {
      nextVal = Math.max(0, Math.min(1, nextVal));
    }
    buf.filtered[c] = nextVal;
  }

  _temporalOut.openness = buf.filtered[0];
  _temporalOut.spread = buf.filtered[1];
  _temporalOut.roundness = buf.filtered[2];
  _temporalOut.lipPress = buf.filtered[3];
  _temporalOut.labiodental = buf.filtered[4];
  _temporalOut.tongueLift = buf.filtered[5];
  _temporalOut.tongueCurl = buf.filtered[6];
  _temporalOut.tongueBlade = buf.filtered[7];
  _temporalOut.tongueProtrusion = buf.filtered[8];
  _temporalOut.hfCrispness = hfCrispness;
  return _temporalOut;
}

interface LocalPt {
  u: number;
  v: number;
}

/**
 * Zero-allocation monotone piecewise cubic Hermite (PCHIP) evaluation across 5 ordered lip contour anchors.
 * Prevents spline overshoot/ringing even if user places intermediate lip anchors tightly.
 */
function evalPchip5(pts: LocalPt[], uQuery: number): number {
  const p0 = pts[0], p1 = pts[1], p2 = pts[2], p3 = pts[3], p4 = pts[4];
  const uMin = p0.u;
  const uMax = p4.u;
  const u = uQuery < uMin ? uMin : uQuery > uMax ? uMax : uQuery;

  const du0 = p1.u - p0.u;
  const du1 = p2.u - p1.u;
  const du2 = p3.u - p2.u;
  const du3 = p4.u - p3.u;

  const d0 = du0 > 0.05 ? (p1.v - p0.v) / du0 : 0;
  const d1 = du1 > 0.05 ? (p2.v - p1.v) / du1 : 0;
  const d2 = du2 > 0.05 ? (p3.v - p2.v) / du2 : 0;
  const d3 = du3 > 0.05 ? (p4.v - p3.v) / du3 : 0;

  let h: number;
  let uStart: number;
  let vStart: number;
  let vEnd: number;
  let mStart: number;
  let mEnd: number;

  if (u <= p1.u) {
    h = du0;
    uStart = p0.u;
    vStart = p0.v;
    vEnd = p1.v;
    mStart = d0;
    mEnd = d0 * d1 > 0 ? (2 * d0 * d1) / (d0 + d1) : 0;
  } else if (u <= p2.u) {
    h = du1;
    uStart = p1.u;
    vStart = p1.v;
    vEnd = p2.v;
    mStart = d0 * d1 > 0 ? (2 * d0 * d1) / (d0 + d1) : 0;
    mEnd = d1 * d2 > 0 ? (2 * d1 * d2) / (d1 + d2) : 0;
  } else if (u <= p3.u) {
    h = du2;
    uStart = p2.u;
    vStart = p2.v;
    vEnd = p3.v;
    mStart = d1 * d2 > 0 ? (2 * d1 * d2) / (d1 + d2) : 0;
    mEnd = d2 * d3 > 0 ? (2 * d2 * d3) / (d2 + d3) : 0;
  } else {
    h = du3;
    uStart = p3.u;
    vStart = p3.v;
    vEnd = p4.v;
    mStart = d2 * d3 > 0 ? (2 * d2 * d3) / (d2 + d3) : 0;
    mEnd = d3;
  }

  if (h <= 0.05) return vStart;
  const tRaw = (u - uStart) / h;
  const t = tRaw < 0 ? 0 : tRaw > 1 ? 1 : tRaw;
  const t2 = t * t;
  const t3 = t2 * t;
  const h00 = 2 * t3 - 3 * t2 + 1;
  const h10 = t3 - 2 * t2 + t;
  const h01 = -2 * t3 + 3 * t2;
  const h11 = t3 - t2;

  return h00 * vStart + h10 * h * mStart + h01 * vEnd + h11 * h * mEnd;
}

function sampleLipLut(lut: Float32Array, uNorm01: number): number {
  const f = Math.max(0, Math.min(LIP_LUT_N, uNorm01 * LIP_LUT_N));
  const i0 = f | 0;
  const i1 = i0 < LIP_LUT_N ? i0 + 1 : LIP_LUT_N;
  const frac = f - i0;
  return lut[i0] * (1 - frac) + lut[i1] * frac;
}

function getReusableRoiBuffers(w: number, h: number) {
  if (!cachedRoiCanvas) {
    cachedRoiCanvas = document.createElement('canvas');
  }
  if (!cachedCavityCanvas) {
    cachedCavityCanvas = document.createElement('canvas');
  }
  if (cachedRoiCanvas.width !== w || cachedRoiCanvas.height !== h) {
    cachedRoiCanvas.width = w;
    cachedRoiCanvas.height = h;
    cachedCavityCanvas.width = w;
    cachedCavityCanvas.height = h;
    cachedOutImageData = null;
    cachedOutImageU32 = null;
    cachedCavValid = false;
  }
  const roiCtx = cachedRoiCanvas.getContext('2d');
  const cavCtx = cachedCavityCanvas.getContext('2d', {
    willReadFrequently: true,
  });
  if (roiCtx && (!cachedOutImageData || cachedOutImageData.width !== w || cachedOutImageData.height !== h)) {
    cachedOutImageData = roiCtx.createImageData(w, h);
    cachedOutImageU32 = new Uint32Array(
      cachedOutImageData.data.buffer,
      cachedOutImageData.data.byteOffset,
      cachedOutImageData.data.byteLength >>> 2
    );
  }
  return {
    roiCanvas: cachedRoiCanvas,
    cavityCanvas: cachedCavityCanvas,
    roiCtx,
    cavCtx,
    outImageData: cachedOutImageData,
    outImageU32: cachedOutImageU32,
  };
}

function getReusableOcularBuffer(w: number, h: number) {
  if (!cachedOcularCanvas) {
    cachedOcularCanvas = document.createElement('canvas');
  }
  if (cachedOcularCanvas.width !== w || cachedOcularCanvas.height !== h) {
    cachedOcularCanvas.width = w;
    cachedOcularCanvas.height = h;
    cachedOcularImageData = null;
    cachedOcularImageU32 = null;
  }
  const octx = cachedOcularCanvas.getContext('2d');
  if (
    octx &&
    (!cachedOcularImageData ||
      cachedOcularImageData.width !== w ||
      cachedOcularImageData.height !== h)
  ) {
    cachedOcularImageData = octx.createImageData(w, h);
    cachedOcularImageU32 = new Uint32Array(
      cachedOcularImageData.data.buffer,
      cachedOcularImageData.data.byteOffset,
      cachedOcularImageData.data.byteLength >>> 2
    );
  }
  return {
    ocularCanvas: cachedOcularCanvas,
    ocularCtx: octx,
    ocularImageData: cachedOcularImageData,
    ocularImageU32: cachedOcularImageU32,
  };
}

function ensureBrowRoiBuffers(cache: BrowSpriteCacheEntry, w: number, h: number): boolean {
  if (cache.canvas.width !== w || cache.canvas.height !== h) {
    cache.canvas.width = w;
    cache.canvas.height = h;
    cache.ctx = cache.canvas.getContext('2d');
    cache.imageData = null;
    cache.u32 = null;
  } else if (!cache.ctx) {
    cache.ctx = cache.canvas.getContext('2d');
  }
  const bctx = cache.ctx;
  if (!bctx) return false;
  if (!cache.imageData || cache.imageData.width !== w || cache.imageData.height !== h) {
    cache.imageData = bctx.createImageData(w, h);
    cache.u32 = new Uint32Array(
      cache.imageData.data.buffer,
      cache.imageData.data.byteOffset,
      cache.imageData.data.byteLength >>> 2
    );
  }
  return Boolean(cache.imageData && cache.u32);
}

const BROW_SEGMENTS = 14;
const _browUpperX = new Float32Array(BROW_SEGMENTS + 1);
const _browUpperY = new Float32Array(BROW_SEGMENTS + 1);
const _browLowerX = new Float32Array(BROW_SEGMENTS + 1);
const _browLowerY = new Float32Array(BROW_SEGMENTS + 1);

function drawStylizedEyebrow(
  ctx: CanvasRenderingContext2D,
  isLeft: boolean,
  inX: number,
  inY: number,
  pkX: number,
  pkY: number,
  tlX: number,
  tlY: number,
  eyeRadiusPx: number,
  browCfg: EyebrowConfig,
  furrowAmt: number
): void {
  const [br, bg, bb] = parseCachedCssRgb(browCfg.color);
  const ctrlX = 2 * pkX - 0.5 * (inX + tlX);
  const ctrlY = 2 * pkY - 0.5 * (inY + tlY);
  const isDraw = browCfg.overlayMode === 'draw';
  const baseHalfW = Math.max(1.35, eyeRadiusPx * 0.135 * browCfg.thickness);

  for (let i = 0; i <= BROW_SEGMENTS; i++) {
    const t = i / BROW_SEGMENTS;
    const omt = 1 - t;
    const bx = omt * omt * inX + 2 * omt * t * ctrlX + t * t * tlX;
    const by = omt * omt * inY + 2 * omt * t * ctrlY + t * t * tlY;
    const tx = 2 * omt * (ctrlX - inX) + 2 * t * (tlX - ctrlX);
    const ty = 2 * omt * (ctrlY - inY) + 2 * t * (tlY - ctrlY);
    const len = Math.hypot(tx, ty) || 1;
    let nx = -ty / len;
    let ny = tx / len;
    if (ny > 0) {
      nx = -nx;
      ny = -ny;
    }
    const headRound = t < 0.09 ? 0.56 + 0.44 * (t / 0.09) : 1;
    const bodyTaper =
      t <= 0.5 ? 1.0 - t * 0.12 : Math.max(0.07, 0.94 * (1 - ((t - 0.5) / 0.5) * 0.9));
    const halfW = baseHalfW * headRound * bodyTaper;
    _browUpperX[i] = bx + nx * halfW;
    _browUpperY[i] = by + ny * halfW;
    _browLowerX[i] = bx - nx * halfW * 0.84;
    _browLowerY[i] = by - ny * halfW * 0.84;
  }

  ctx.save();
  // 1. Soft feathered skin-integration under-wash
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = `rgba(${br}, ${bg}, ${bb}, ${(browCfg.opacity * (isDraw ? 0.24 : 0.16)).toFixed(3)})`;
  ctx.lineWidth = baseHalfW * 2.55;
  ctx.beginPath();
  ctx.moveTo(inX, inY);
  ctx.quadraticCurveTo(ctrlX, ctrlY, tlX, tlY);
  ctx.stroke();

  // 2. Tapered eyebrow silhouette body
  ctx.fillStyle = `rgba(${br}, ${bg}, ${bb}, ${(browCfg.opacity * (isDraw ? 0.92 : 0.66)).toFixed(3)})`;
  ctx.beginPath();
  ctx.moveTo(_browUpperX[0], _browUpperY[0]);
  for (let i = 1; i <= BROW_SEGMENTS; i++) {
    ctx.lineTo(_browUpperX[i], _browUpperY[i]);
  }
  for (let i = BROW_SEGMENTS; i >= 0; i--) {
    ctx.lineTo(_browLowerX[i], _browLowerY[i]);
  }
  ctx.closePath();
  ctx.fill();

  // 3. Subtle directional hair strokes for natural texture
  const hairR = Math.max(0, br - 14);
  const hairG = Math.max(0, bg - 14);
  const hairB = Math.max(0, bb - 14);
  ctx.strokeStyle = `rgba(${hairR}, ${hairG}, ${hairB}, ${(browCfg.opacity * (isDraw ? 0.46 : 0.32)).toFixed(3)})`;
  ctx.lineWidth = Math.max(0.75, baseHalfW * 0.28);
  const dirSign = isLeft ? -1 : 1; // direction from inner corner toward outer tail
  const strokeCount = 9;
  for (let s = 0; s < strokeCount; s++) {
    const idx = Math.min(BROW_SEGMENTS - 1, Math.round(1 + (s / (strokeCount - 1)) * (BROW_SEGMENTS - 3)));
    const sx = (_browLowerX[idx] * 0.72 + _browUpperX[idx] * 0.28);
    const sy = (_browLowerY[idx] * 0.72 + _browUpperY[idx] * 0.28);
    const nextIdx = Math.min(BROW_SEGMENTS, idx + 1);
    const dx = (_browUpperX[nextIdx] - _browLowerX[idx]) * 0.82 + dirSign * baseHalfW * 0.35;
    const dy = (_browUpperY[nextIdx] - _browLowerY[idx]) * 0.88;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + dx, sy + dy);
    ctx.stroke();
  }

  // 4. Subtle glabella furrow crease accent when intensely furrowed
  if (furrowAmt > 0.22) {
    ctx.strokeStyle = `rgba(${hairR}, ${hairG}, ${hairB}, ${Math.min(0.24, (furrowAmt - 0.15) * 0.22 * browCfg.opacity).toFixed(3)})`;
    ctx.lineWidth = Math.max(0.9, baseHalfW * 0.25);
    const glX = inX - dirSign * Math.max(2, baseHalfW * 0.45);
    ctx.beginPath();
    ctx.moveTo(glX, inY - baseHalfW * 0.85);
    ctx.quadraticCurveTo(glX - dirSign * 1.2, inY + baseHalfW * 0.2, glX + dirSign * 0.6, inY + baseHalfW * 1.15);
    ctx.stroke();
  }
  ctx.restore();
}



let cachedMotionCanvas: HTMLCanvasElement | null = null;
let cachedMotionImageData: ImageData | null = null;
let cachedMotionImageU32: Uint32Array | null = null;
let cachedEraseCanvas: HTMLCanvasElement | null = null;
let cachedEraseImageData: ImageData | null = null;
let cachedEraseImageU32: Uint32Array | null = null;
let cachedGridW = 0;
let cachedGridH = 0;
let cachedGridDx = new Float32Array(0);
let cachedGridDy = new Float32Array(0);
let cachedGridMask = new Float32Array(0);

function getReusableMotionBuffers(w: number, h: number, gw: number, gh: number) {
  if (!cachedMotionCanvas) {
    cachedMotionCanvas = document.createElement('canvas');
  }
  if (cachedMotionCanvas.width !== w || cachedMotionCanvas.height !== h) {
    cachedMotionCanvas.width = w;
    cachedMotionCanvas.height = h;
    cachedMotionImageData = null;
    cachedMotionImageU32 = null;
  }
  const mctx = cachedMotionCanvas.getContext('2d');
  if (
    mctx &&
    (!cachedMotionImageData ||
      cachedMotionImageData.width !== w ||
      cachedMotionImageData.height !== h)
  ) {
    cachedMotionImageData = mctx.createImageData(w, h);
    cachedMotionImageU32 = new Uint32Array(
      cachedMotionImageData.data.buffer,
      cachedMotionImageData.data.byteOffset,
      cachedMotionImageData.data.byteLength >>> 2
    );
  }
  if (!cachedEraseCanvas) {
    cachedEraseCanvas = document.createElement('canvas');
  }
  if (cachedEraseCanvas.width !== w || cachedEraseCanvas.height !== h) {
    cachedEraseCanvas.width = w;
    cachedEraseCanvas.height = h;
    cachedEraseImageData = null;
    cachedEraseImageU32 = null;
  }
  const ectx = cachedEraseCanvas.getContext('2d');
  if (
    ectx &&
    (!cachedEraseImageData ||
      cachedEraseImageData.width !== w ||
      cachedEraseImageData.height !== h)
  ) {
    cachedEraseImageData = ectx.createImageData(w, h);
    cachedEraseImageU32 = new Uint32Array(
      cachedEraseImageData.data.buffer,
      cachedEraseImageData.data.byteOffset,
      cachedEraseImageData.data.byteLength >>> 2
    );
  }
  if (gw !== cachedGridW || gh !== cachedGridH) {
    cachedGridW = gw;
    cachedGridH = gh;
    cachedGridDx = new Float32Array(gw * gh);
    cachedGridDy = new Float32Array(gw * gh);
    cachedGridMask = new Float32Array(gw * gh);
  }
  return {
    motionCanvas: cachedMotionCanvas,
    motionCtx: mctx,
    motionImageData: cachedMotionImageData,
    motionImageU32: cachedMotionImageU32,
    eraseCanvas: cachedEraseCanvas,
    eraseCtx: ectx,
    eraseImageData: cachedEraseImageData,
    eraseImageU32: cachedEraseImageU32,
    gridDx: cachedGridDx,
    gridDy: cachedGridDy,
    gridMask: cachedGridMask,
  };
}

/**
 * Applies optional limb/tentacle/body harmonic motion outside the protected face
 * ellipse using a coarse 16px displacement lattice interpolated at native resolution.
 */
function applyBodyMotionWarp(
  ctx: CanvasRenderingContext2D,
  sourcePixels: Uint8ClampedArray,
  width: number,
  height: number,
  le: { x: number; y: number },
  re: { x: number; y: number },
  chin: { x: number; y: number },
  mouthWidth: number,
  openness: number,
  timeSec: number,
  bodyMotion: BodyMotionConfig
): void {
  const step = 16;
  const gw = Math.ceil(width / step) + 1;
  const gh = Math.ceil(height / step) + 1;
  const {
    motionCanvas,
    motionCtx,
    motionImageData,
    motionImageU32,
    eraseCanvas,
    eraseCtx,
    eraseImageData,
    eraseImageU32,
    gridDx,
    gridDy,
    gridMask,
  } = getReusableMotionBuffers(width, height, gw, gh);
  if (!motionCtx || !motionImageData || !motionImageU32) return;

  const faceCx = (le.x + re.x) * 0.5;
  const eyeY = (le.y + re.y) * 0.5;
  const eyeSpan = Math.max(36, Math.hypot(re.x - le.x, re.y - le.y));
  const faceCy = eyeY + (chin.y - eyeY) * 0.42;
  const rxHead = Math.max(eyeSpan * 1.15, mouthWidth * 1.05);
  const ryHead = Math.max((chin.y - eyeY) * 0.85, eyeSpan * 1.05);
  const gain = Math.max(0.25, Math.min(1.8, bodyMotion.intensity));
  const speechBoost = Math.min(1, openness * 1.5);

  const lowerStart = eyeY + (chin.y - eyeY) * 0.35;
  const lowerFull = chin.y + 26;

  let dirtyMinGx = gw;
  let dirtyMaxGx = -1;
  let dirtyMinGy = gh;
  let dirtyMaxGy = -1;

  for (let gy = 0; gy < gh; gy++) {
    const y = Math.min(height - 1, gy * step);
    const v = Math.max(0, (y - eyeY) / Math.max(60, height - eyeY));
    const edgeY = smoothstep(2, 18, y) * smoothstep(2, 18, height - 1 - y);
    const lowerZone = smoothstep(lowerStart, lowerFull, y);
    const flankVert = smoothstep(eyeY - 25, eyeY + 45, y);

    for (let gx = 0; gx < gw; gx++) {
      const x = Math.min(width - 1, gx * step);
      const gi = gy * gw + gx;

      const faceNorm = Math.hypot((x - faceCx) / rxHead, (y - faceCy) / ryHead);
      const faceSafeMask = smoothstep(0.95, 1.38, faceNorm);
      const edgeX = smoothstep(2, 18, x) * smoothstep(2, 18, width - 1 - x);
      const sideFlank =
        smoothstep(rxHead * 1.02, rxHead * 1.48, Math.abs(x - faceCx)) * flankVert;

      let regionMask = 0;
      if (bodyMotion.mode === 'tentacles') {
        regionMask = Math.max(lowerZone, sideFlank * 0.88);
      } else {
        regionMask = Math.min(1, lowerZone * 0.92 + sideFlank * 0.55);
      }

      const mask = faceSafeMask * regionMask * edgeX * edgeY;
      gridMask[gi] = mask;

      if (mask <= 0.002) {
        gridDx[gi] = 0;
        gridDy[gi] = 0;
        continue;
      }

      if (gx < dirtyMinGx) dirtyMinGx = gx;
      if (gx > dirtyMaxGx) dirtyMaxGx = gx;
      if (gy < dirtyMinGy) dirtyMinGy = gy;
      if (gy > dirtyMaxGy) dirtyMaxGy = gy;

      if (bodyMotion.mode === 'tentacles') {
        const u = x / width;
        const sectorPhase = u * Math.PI * 6.2;
        const ampX = (15 + speechBoost * 7.5) * gain;
        const ampY = (9 + speechBoost * 4.5) * gain;
        gridDx[gi] =
          (Math.sin(timeSec * 3.1 + v * 5.4 + sectorPhase) * 0.68 +
            Math.sin(timeSec * 2.05 - v * 3.8 + sectorPhase * 1.55) * 0.32) *
          ampX *
          mask;
        gridDy[gi] =
          (Math.cos(timeSec * 2.55 + sectorPhase * 1.18 + v * 3.1) * 0.72 +
            Math.sin(timeSec * 4.0 + sectorPhase * 0.72) * 0.28) *
          ampY *
          mask;
      } else if (bodyMotion.mode === 'sway') {
        const sideSign = x < faceCx ? -1 : 1;
        // Pin feet & ankles firmly to the ground plane so L/R body sway never lifts or slides feet
        const groundPin = smoothstep(height * 0.95, height * 0.66, y);
        const vertGroundPin = smoothstep(height * 0.86, height * 0.58, y);
        gridDx[gi] =
          (Math.sin(timeSec * 2.0 + v * 2.1) * 8.5 +
            Math.sin(timeSec * 3.7 + sideSign * 0.8) * 2.2 * speechBoost) *
          gain *
          mask *
          groundPin;
        gridDy[gi] =
          Math.cos(timeSec * 2.0 + sideSign * 0.9) *
          3.2 *
          gain *
          mask *
          vertGroundPin;
      } else {
        const pulse = Math.sin(timeSec * 3.8 - v * 1.9);
        gridDx[gi] =
          ((x - faceCx) / (width * 0.5)) * pulse * (6.5 + speechBoost * 4) * gain * mask;
        gridDy[gi] =
          -Math.abs(Math.sin(timeSec * 3.8 - v * 1.4)) *
          (7.5 + speechBoost * 5) *
          gain *
          mask;
      }
    }
  }

  if (dirtyMaxGx < dirtyMinGx || dirtyMaxGy < dirtyMinGy) return;

  const cellsX = gw - 1;
  const cellsY = gh - 1;
  const cxMin = Math.max(0, dirtyMinGx - 1);
  const cxMax = Math.min(cellsX - 1, dirtyMaxGx);
  const cyMin = Math.max(0, dirtyMinGy - 1);
  const cyMax = Math.min(cellsY - 1, dirtyMaxGy);

  const dirtyX = cxMin * step;
  const dirtyY = cyMin * step;
  const dirtyR = Math.min(width, (cxMax + 1) * step);
  const dirtyB = Math.min(height, (cyMax + 1) * step);
  const dirtyW = dirtyR - dirtyX;
  const dirtyH = dirtyB - dirtyY;
  if (dirtyW <= 0 || dirtyH <= 0) return;

  const out = motionImageData.data;
  const eraseOut = eraseImageData ? eraseImageData.data : null;
  for (let py = dirtyY; py < dirtyB; py++) {
    const rStart = py * width;
    motionImageU32.fill(0, rStart + dirtyX, rStart + dirtyR);
    if (eraseImageU32) {
      eraseImageU32.fill(0, rStart + dirtyX, rStart + dirtyR);
    }
  }
  let hasErase = false;

  const maxSrcX = width - 1.001;
  const maxSrcY = height - 1.001;
  const srcStride = width * 4;

  for (let cy = cyMin; cy <= cyMax; cy++) {
    const y0 = cy * step;
    const y1 = Math.min(height, y0 + step);
    const cellH = Math.max(1, y1 - y0);

    for (let cx = cxMin; cx <= cxMax; cx++) {
      const i00 = cy * gw + cx;
      const i10 = i00 + 1;
      const i01 = i00 + gw;
      const i11 = i01 + 1;

      const m00 = gridMask[i00];
      const m10 = gridMask[i10];
      const m01 = gridMask[i01];
      const m11 = gridMask[i11];
      if (m00 <= 0.002 && m10 <= 0.002 && m01 <= 0.002 && m11 <= 0.002) {
        continue;
      }

      const x0 = cx * step;
      const x1 = Math.min(width, x0 + step);
      const cellW = Math.max(1, x1 - x0);

      const dx00 = gridDx[i00];
      const dx10 = gridDx[i10];
      const dx01 = gridDx[i01];
      const dx11 = gridDx[i11];
      const dy00 = gridDy[i00];
      const dy10 = gridDy[i10];
      const dy01 = gridDy[i01];
      const dy11 = gridDy[i11];

      for (let py = y0; py < y1; py++) {
        const ty = (py - y0) / cellH;
        const mL = m00 + (m01 - m00) * ty;
        const mR = m10 + (m11 - m10) * ty;
        const dxL = dx00 + (dx01 - dx00) * ty;
        const dxR = dx10 + (dx11 - dx10) * ty;
        const dyL = dy00 + (dy01 - dy00) * ty;
        const dyR = dy10 + (dy11 - dy10) * ty;
        const rowOffset = py * width;

        for (let px = x0; px < x1; px++) {
          const tx = (px - x0) / cellW;
          const m = mL + (mR - mL) * tx;
          if (m <= 0.004) continue;

          const dx = dxL + (dxR - dxL) * tx;
          const dy = dyL + (dyR - dyL) * tx;
          const sxRaw = px - dx;
          const syRaw = py - dy;
          const sx = sxRaw < 0 ? 0 : sxRaw > maxSrcX ? maxSrcX : sxRaw;
          const sy = syRaw < 0 ? 0 : syRaw > maxSrcY ? maxSrcY : syRaw;
          const x0i = sx | 0;
          const y0i = sy | 0;
          const fx = sx - x0i;
          const fy = sy - y0i;
          const omx = 1 - fx;
          const omy = 1 - fy;
          const w00 = omx * omy;
          const w10 = fx * omy;
          const w01 = omx * fy;
          const w11 = fx * fy;
          const si00 = y0i * srcStride + x0i * 4;
          const si10 = si00 + 4;
          const si01 = si00 + srcStride;
          const si11 = si01 + 4;

          const a00 = sourcePixels[si00 + 3];
          const a10 = sourcePixels[si10 + 3];
          const a01 = sourcePixels[si01 + 3];
          const a11 = sourcePixels[si11 + 3];
          const idx = (rowOffset + px) * 4;
          const k = m >= 1 ? 1 : m;

          if ((a00 & a10 & a01 & a11) === 255) {
            out[idx] =
              sourcePixels[si00] * w00 +
              sourcePixels[si10] * w10 +
              sourcePixels[si01] * w01 +
              sourcePixels[si11] * w11;
            out[idx + 1] =
              sourcePixels[si00 + 1] * w00 +
              sourcePixels[si10 + 1] * w10 +
              sourcePixels[si01 + 1] * w01 +
              sourcePixels[si11 + 1] * w11;
            out[idx + 2] =
              sourcePixels[si00 + 2] * w00 +
              sourcePixels[si10 + 2] * w10 +
              sourcePixels[si01 + 2] * w01 +
              sourcePixels[si11 + 2] * w11;
            out[idx + 3] = Math.round(k * 255);
          } else {
            const wa00 = a00 * w00;
            const wa10 = a10 * w10;
            const wa01 = a01 * w01;
            const wa11 = a11 * w11;
            const srcA = wa00 + wa10 + wa01 + wa11;
            if (srcA <= 0.5) {
              out[idx] = 0;
              out[idx + 1] = 0;
              out[idx + 2] = 0;
              out[idx + 3] = 0;
              if (eraseOut) {
                eraseOut[idx + 3] = Math.round(k * 255);
                hasErase = true;
              }
            } else {
              const invA = 1 / srcA;
              out[idx] =
                (sourcePixels[si00] * wa00 +
                  sourcePixels[si10] * wa10 +
                  sourcePixels[si01] * wa01 +
                  sourcePixels[si11] * wa11) *
                invA;
              out[idx + 1] =
                (sourcePixels[si00 + 1] * wa00 +
                  sourcePixels[si10 + 1] * wa10 +
                  sourcePixels[si01 + 1] * wa01 +
                  sourcePixels[si11 + 1] * wa11) *
                invA;
              out[idx + 2] =
                (sourcePixels[si00 + 2] * wa00 +
                  sourcePixels[si10 + 2] * wa10 +
                  sourcePixels[si01 + 2] * wa01 +
                  sourcePixels[si11 + 2] * wa11) *
                invA;
              out[idx + 3] = Math.round(srcA * k);
              if (eraseOut) {
                const aSrcNorm = srcA / 255;
                const eraseFactor =
                  k >= 0.999 ? 1 : (k * (1 - aSrcNorm)) / Math.max(0.001, 1 - k * aSrcNorm);
                eraseOut[idx + 3] = Math.round(eraseFactor * 255);
                hasErase = true;
              }
            }
          }
        }
      }
    }
  }

  if (hasErase && eraseCtx && eraseImageData) {
    eraseCtx.putImageData(eraseImageData, 0, 0, dirtyX, dirtyY, dirtyW, dirtyH);
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.drawImage(eraseCanvas, dirtyX, dirtyY, dirtyW, dirtyH, dirtyX, dirtyY, dirtyW, dirtyH);
    ctx.restore();
  }
  motionCtx.putImageData(motionImageData, 0, 0, dirtyX, dirtyY, dirtyW, dirtyH);
  ctx.drawImage(motionCanvas, dirtyX, dirtyY, dirtyW, dirtyH, dirtyX, dirtyY, dirtyW, dirtyH);
}

interface CachedHeadRigidHull {
  width: number;
  height: number;
  qHeadCx: number;
  qEyeMidY: number;
  qChinY: number;
  qEyeSpan: number;
  qMouthW: number;
  leftInner: Float32Array;
  leftOuter: Float32Array;
  rightInner: Float32Array;
  rightOuter: Float32Array;
  maxLeftOuter: number;
  maxRightOuter: number;
}

const cachedHeadHullByPixels = new WeakMap<Uint8ClampedArray, CachedHeadRigidHull>();

function getHeadRigidHull(
  sourcePixels: Uint8ClampedArray,
  width: number,
  height: number,
  step: number,
  gh: number,
  headCx: number,
  eyeMidYApprox: number,
  chinY: number,
  faceH: number,
  eyeSpan: number,
  mouthWidth: number,
  neckFadeSpan: number
): CachedHeadRigidHull {
  const qHeadCx = Math.round(headCx);
  const qEyeMidY = Math.round(eyeMidYApprox);
  const qChinY = Math.round(chinY);
  const qEyeSpan = Math.round(eyeSpan);
  const qMouthW = Math.round(mouthWidth);

  const prev = cachedHeadHullByPixels.get(sourcePixels);
  if (
    prev &&
    prev.width === width &&
    prev.height === height &&
    prev.qHeadCx === qHeadCx &&
    prev.qEyeMidY === qEyeMidY &&
    prev.qChinY === qChinY &&
    prev.qEyeSpan === qEyeSpan &&
    prev.qMouthW === qMouthW &&
    prev.leftInner.length === gh
  ) {
    return prev;
  }

  const leftInner = new Float32Array(gh);
  const leftOuter = new Float32Array(gh);
  const rightInner = new Float32Array(gh);
  const rightOuter = new Float32Array(gh);

  // Inspect upper portrait border pixels (above chin) to detect transparent PNG or smooth backdrop
  const scanChinY = Math.max(8, Math.min(height - 3, qChinY));
  let borderTotal = 0;
  let transpSamples = 0;
  let vertVarSum = 0;
  let horizVarSum = 0;
  let vertSamples = 0;

  let cornerLR = 0;
  let cornerLG = 0;
  let cornerLB = 0;
  let cornerLCnt = 0;
  let cornerRR = 0;
  let cornerRG = 0;
  let cornerRB = 0;
  let cornerRCnt = 0;

  for (let x = 2; x <= width - 3; x += 8) {
    const idx = (2 * width + x) * 4;
    if (sourcePixels[idx + 3] < 64) transpSamples++;
    borderTotal++;
  }
  for (let y = 2; y <= scanChinY; y += 6) {
    const lIdx = (y * width + 2) * 4;
    const rIdx = (y * width + (width - 3)) * 4;
    if (sourcePixels[lIdx + 3] < 64) transpSamples++;
    if (sourcePixels[rIdx + 3] < 64) transpSamples++;
    borderTotal += 2;

    if (y <= 14) {
      cornerLR += sourcePixels[lIdx];
      cornerLG += sourcePixels[lIdx + 1];
      cornerLB += sourcePixels[lIdx + 2];
      cornerLCnt++;
      cornerRR += sourcePixels[rIdx];
      cornerRG += sourcePixels[rIdx + 1];
      cornerRB += sourcePixels[rIdx + 2];
      cornerRCnt++;
    }

    if (y + 6 <= scanChinY) {
      const lNext = ((y + 6) * width + 2) * 4;
      const rNext = ((y + 6) * width + (width - 3)) * 4;
      const lIn = (y * width + Math.min(width - 1, 8)) * 4;
      const rIn = (y * width + Math.max(0, width - 9)) * 4;
      vertVarSum +=
        rgbDist(sourcePixels, lIdx, sourcePixels[lNext], sourcePixels[lNext + 1], sourcePixels[lNext + 2]) +
        rgbDist(sourcePixels, rIdx, sourcePixels[rNext], sourcePixels[rNext + 1], sourcePixels[rNext + 2]);
      horizVarSum +=
        rgbDist(sourcePixels, lIdx, sourcePixels[lIn], sourcePixels[lIn + 1], sourcePixels[lIn + 2]) +
        rgbDist(sourcePixels, rIdx, sourcePixels[rIn], sourcePixels[rIn + 1], sourcePixels[rIn + 2]);
      vertSamples += 2;
    }
  }

  const isTransparentBg = borderTotal > 0 && transpSamples / borderTotal >= 0.55;
  const isSmoothBackdrop =
    !isTransparentBg &&
    vertSamples > 0 &&
    vertVarSum / vertSamples < 20 &&
    horizVarSum / vertSamples < 22;

  if (cornerLCnt > 0) {
    cornerLR /= cornerLCnt;
    cornerLG /= cornerLCnt;
    cornerLB /= cornerLCnt;
  }
  if (cornerRCnt > 0) {
    cornerRR /= cornerRCnt;
    cornerRG /= cornerRCnt;
    cornerRB /= cornerRCnt;
  }

  // Generous guaranteed base rigid cranial profile (uniformly wide across crown, forehead, temples & ears)
  const earMidY = eyeMidYApprox + faceH * 0.34;
  const jawTaperStartY = eyeMidYApprox + faceH * 0.72;
  const rxUpperInner = Math.max(eyeSpan * 2.65, mouthWidth * 3.15);
  const rxUpperFeather = Math.max(28, eyeSpan * 0.38);
  const rxCheekInner = Math.max(eyeSpan * 1.45, mouthWidth * 1.75);
  const rxCheekFeather = Math.max(22, eyeSpan * 0.26);
  const rxChinInner = Math.max(eyeSpan * 0.60, mouthWidth * 0.78);
  const rxChinFeather = Math.max(16, eyeSpan * 0.20);
  const rxNeckInner = Math.max(eyeSpan * 0.34, mouthWidth * 0.44);
  const rxNeckOuter = Math.max(eyeSpan * 0.52, mouthWidth * 0.64);

  // When portrait has transparent or smooth outer backdrop, trace actual hair/hat/ear/accessory edges
  const silEndY = Math.max(4, Math.min(height - 2, jawTaperStartY));
  const silEndGy = Math.min(gh - 1, Math.ceil(silEndY / step));
  const rawLeft = new Float32Array(silEndGy + 1);
  const rawRight = new Float32Array(silEndGy + 1);

  if (isTransparentBg || isSmoothBackdrop) {
    const cxFloor = Math.max(2, Math.min(width - 4, Math.floor(headCx)));
    const cxCeil = Math.max(3, Math.min(width - 3, Math.ceil(headCx)));
    const silMaxRow = Math.min(height - 1, Math.round(silEndY));

    for (let gy = 0; gy <= silEndGy; gy++) {
      const yCenter = Math.min(silMaxRow, gy * step);
      const yMin = Math.max(0, yCenter - 4);
      const yMax = Math.min(silMaxRow, yCenter + 4);
      let bestL = 0;
      let bestR = 0;

      for (let sy = yMin; sy <= yMax; sy += 2) {
        const rowOff = sy * width;
        if (isTransparentBg) {
          for (let x = 0; x < cxFloor; x += 2) {
            if (sourcePixels[(rowOff + x) * 4 + 3] > 12) {
              const d = headCx - x;
              if (d > bestL) bestL = d;
              break;
            }
          }
          for (let x = width - 1; x > cxCeil; x -= 2) {
            if (sourcePixels[(rowOff + x) * 4 + 3] > 12) {
              const d = x - headCx;
              if (d > bestR) bestR = d;
              break;
            }
          }
        } else {
          const edgeLIdx = (rowOff + 2) * 4;
          const useRowL =
            rgbDist(sourcePixels, edgeLIdx, cornerLR, cornerLG, cornerLB) <= 28;
          const refLR = useRowL ? sourcePixels[edgeLIdx] : cornerLR;
          const refLG = useRowL ? sourcePixels[edgeLIdx + 1] : cornerLG;
          const refLB = useRowL ? sourcePixels[edgeLIdx + 2] : cornerLB;

          for (let x = 2; x < cxFloor - 2; x += 2) {
            const p0 = (rowOff + x) * 4;
            if (rgbDist(sourcePixels, p0, refLR, refLG, refLB) > 20) {
              const p1 = (rowOff + x + 2) * 4;
              if (x <= 4 || rgbDist(sourcePixels, p1, refLR, refLG, refLB) > 16) {
                const d = headCx - x;
                if (d > bestL) bestL = d;
                break;
              }
            }
          }

          const edgeRIdx = (rowOff + (width - 3)) * 4;
          const useRowR =
            rgbDist(sourcePixels, edgeRIdx, cornerRR, cornerRG, cornerRB) <= 28;
          const refRR = useRowR ? sourcePixels[edgeRIdx] : cornerRR;
          const refRG = useRowR ? sourcePixels[edgeRIdx + 1] : cornerRG;
          const refRB = useRowR ? sourcePixels[edgeRIdx + 2] : cornerRB;

          for (let x = width - 3; x > cxCeil + 2; x -= 2) {
            const p0 = (rowOff + x) * 4;
            if (rgbDist(sourcePixels, p0, refRR, refRG, refRB) > 20) {
              const p1 = (rowOff + x - 2) * 4;
              if (x >= width - 5 || rgbDist(sourcePixels, p1, refRR, refRG, refRB) > 16) {
                const d = x - headCx;
                if (d > bestR) bestR = d;
                break;
              }
            }
          }
        }
      }
      rawLeft[gy] = bestL;
      rawRight[gy] = bestR;
    }
  }

  // Dilate silhouette vertically so tilted hats/ears/twintails never exit the rigid hull during rotation
  const dilateRows = Math.max(2, Math.ceil((height * 0.055 + 14) / step));
  const hullPad = Math.max(28, Math.ceil(eyeSpan * 0.36 + 18));
  let tailLeftInner = rxCheekInner;
  let tailRightInner = rxCheekInner;

  let maxLeftOuter = rxUpperInner + rxUpperFeather;
  let maxRightOuter = rxUpperInner + rxUpperFeather;

  for (let gy = 0; gy < gh; gy++) {
    const y = Math.min(height - 1, gy * step);
    let baseInner = rxUpperInner;
    let feather = rxUpperFeather;

    if (y > earMidY && y <= jawTaperStartY) {
      const t = smoothstep(earMidY, jawTaperStartY, y);
      baseInner = rxUpperInner + (rxCheekInner - rxUpperInner) * t;
      feather = rxUpperFeather + (rxCheekFeather - rxUpperFeather) * t;
    } else if (y > jawTaperStartY && y <= chinY) {
      const t = smoothstep(jawTaperStartY, chinY, y);
      baseInner = rxCheekInner + (rxChinInner - rxCheekInner) * t;
      feather = rxCheekFeather + (rxChinFeather - rxCheekFeather) * t;
    } else if (y > chinY) {
      const tBelow = Math.max(0, Math.min(1, (y - chinY) / Math.max(4, neckFadeSpan)));
      const fadeT = smoothstep(0.0, 0.75, tBelow);
      baseInner = rxChinInner + (rxNeckInner - rxChinInner) * fadeT;
      const baseOuter = (rxChinInner + rxChinFeather) + (rxNeckOuter - (rxChinInner + rxChinFeather)) * fadeT;
      feather = Math.max(10, baseOuter - baseInner);
    }

    let effL = baseInner;
    let effR = baseInner;

    if ((isTransparentBg || isSmoothBackdrop) && gy <= silEndGy) {
      const kMin = Math.max(0, gy - dilateRows);
      const kMax = Math.min(silEndGy, gy + dilateRows);
      let dL = 0;
      let dR = 0;
      for (let k = kMin; k <= kMax; k++) {
        if (rawLeft[k] > dL) dL = rawLeft[k];
        if (rawRight[k] > dR) dR = rawRight[k];
      }
      if (dL > 0) effL = Math.max(effL, dL + hullPad);
      if (dR > 0) effR = Math.max(effR, dR + hullPad);
      if (gy === silEndGy) {
        tailLeftInner = Math.max(rxCheekInner, effL);
        tailRightInner = Math.max(rxCheekInner, effR);
      }
    } else if ((isTransparentBg || isSmoothBackdrop) && y > jawTaperStartY && y <= chinY) {
      const t = smoothstep(jawTaperStartY, chinY, y);
      effL = tailLeftInner + (rxChinInner - tailLeftInner) * t;
      effR = tailRightInner + (rxChinInner - tailRightInner) * t;
    }

    leftInner[gy] = effL;
    leftOuter[gy] = effL + feather;
    rightInner[gy] = effR;
    rightOuter[gy] = effR + feather;

    if (leftOuter[gy] > maxLeftOuter) maxLeftOuter = leftOuter[gy];
    if (rightOuter[gy] > maxRightOuter) maxRightOuter = rightOuter[gy];
  }

  const hull: CachedHeadRigidHull = {
    width,
    height,
    qHeadCx,
    qEyeMidY,
    qChinY,
    qEyeSpan,
    qMouthW,
    leftInner,
    leftOuter,
    rightInner,
    rightOuter,
    maxLeftOuter,
    maxRightOuter,
  };
  cachedHeadHullByPixels.set(sourcePixels, hull);
  return hull;
}

/**
 * Neck-pivoted rigid head pose warp (pitch up/down, yaw left/right, roll tilt)
 * using a silhouette-aware 12px bilinear displacement lattice so the skull, hair,
 * hats, ears, and hair accessories move together as a rigid solid unit without
 * collapsing or pinching, while keeping neck/shoulders/clothing stationary.
 */
function applyHeadPoseWarp(
  ctx: CanvasRenderingContext2D,
  sourcePixels: Uint8ClampedArray,
  width: number,
  height: number,
  headCx: number,
  _headCy: number,
  neckPivotX: number,
  neckPivotY: number,
  eyeSpan: number,
  mouthWidth: number,
  chinY: number,
  faceH: number,
  headTx: number,
  headTy: number,
  headSx: number,
  headSy: number,
  headRot: number
): void {
  const step = 12;
  const gw = Math.ceil(width / step) + 1;
  const gh = Math.ceil(height / step) + 1;
  const {
    motionCanvas,
    motionCtx,
    motionImageData,
    motionImageU32,
    eraseCanvas,
    eraseCtx,
    eraseImageData,
    eraseImageU32,
    gridDx,
    gridDy,
    gridMask,
  } = getReusableMotionBuffers(width, height, gw, gh);
  if (!motionCtx || !motionImageData || !motionImageU32) return;
  gridMask.fill(0);
  gridDx.fill(0);
  gridDy.fill(0);

  const eyeMidYApprox = chinY - faceH;
  const neckStartFade = chinY + 1;
  const neckLen = Math.max(4, Math.min(faceH * 0.065, eyeSpan * 0.065));
  const neckBotY = Math.min(height - 3, chinY + neckLen);
  const neckFadeSpan = Math.max(4, neckBotY - chinY);

  const hull = getHeadRigidHull(
    sourcePixels,
    width,
    height,
    step,
    gh,
    headCx,
    eyeMidYApprox,
    chinY,
    faceH,
    eyeSpan,
    mouthWidth,
    neckFadeSpan
  );

  const rotArcPad = Math.ceil(Math.abs(height * Math.sin(headRot))) + 12;
  const boundPad = Math.max(16, Math.ceil(Math.hypot(headTx, headTy) + rotArcPad));
  const minGx = Math.max(0, Math.floor((headCx - hull.maxLeftOuter - boundPad) / step));
  const maxGx = Math.min(gw - 1, Math.ceil((headCx + hull.maxRightOuter + boundPad) / step));
  const minGy = 0;
  const maxGy = Math.min(gh - 1, Math.ceil((neckBotY + boundPad) / step));

  let dirtyMinGx = gw;
  let dirtyMaxGx = -1;
  let dirtyMinGy = gh;
  let dirtyMaxGy = -1;

  const sinHeadRot = Math.sin(headRot);

  for (let gy = minGy; gy <= maxGy; gy++) {
    const y = Math.min(height - 1, gy * step);
    const bottomEdge = smoothstep(2, 16, height - 1 - y);
    const vertNeckFade =
      y <= neckStartFade ? 1.0 : 1.0 - smoothstep(neckStartFade, neckBotY, y);

    const effLeftInner = hull.leftInner[gy];
    const effLeftOuter = hull.leftOuter[gy];
    const effRightInner = hull.rightInner[gy];
    const effRightOuter = hull.rightOuter[gy];

    const shiftedCx =
      headCx + (headTx - (y - neckPivotY) * sinHeadRot) * vertNeckFade;
    for (let gx = minGx; gx <= maxGx; gx++) {
      const x = Math.min(width - 1, gx * step);
      const gi = gy * gw + gx;

      let horizMask = 1.0;
      if (x < shiftedCx) {
        const dxLeft = shiftedCx - x;
        if (dxLeft > effLeftInner) {
          horizMask = 1.0 - smoothstep(effLeftInner, effLeftOuter, dxLeft);
        }
      } else {
        const dxRight = x - shiftedCx;
        if (dxRight > effRightInner) {
          horizMask = 1.0 - smoothstep(effRightInner, effRightOuter, dxRight);
        }
      }

      const headWeight = horizMask * vertNeckFade * bottomEdge;
      gridMask[gi] = headWeight;

      if (headWeight <= 0.002) {
        gridDx[gi] = 0;
        gridDy[gi] = 0;
        continue;
      }

      if (gx < dirtyMinGx) dirtyMinGx = gx;
      if (gx > dirtyMaxGx) dirtyMaxGx = gx;
      if (gy < dirtyMinGy) dirtyMinGy = gy;
      if (gy > dirtyMaxGy) dirtyMaxGy = gy;

      const txEff = headTx * headWeight;
      const tyEff = headTy * headWeight;
      const rotEff = headRot * headWeight;
      const sxEff = 1 + (headSx - 1) * headWeight;
      const syEff = 1 + (headSy - 1) * headWeight;

      const ux = x - (neckPivotX + txEff);
      const uy = y - (neckPivotY + tyEff);
      const cosE = Math.cos(rotEff);
      const sinE = Math.sin(rotEff);
      const srcX = neckPivotX + (cosE * ux + sinE * uy) / sxEff;
      const srcY = neckPivotY + (-sinE * ux + cosE * uy) / syEff;

      gridDx[gi] = x - srcX;
      gridDy[gi] = y - srcY;
    }
  }

  if (dirtyMaxGx < dirtyMinGx || dirtyMaxGy < dirtyMinGy) return;

  const cellsX = gw - 1;
  const cellsY = gh - 1;
  const cxMin = Math.max(0, dirtyMinGx - 1);
  const cxMax = Math.min(cellsX - 1, dirtyMaxGx);
  const cyMin = Math.max(0, dirtyMinGy - 1);
  const cyMax = Math.min(cellsY - 1, dirtyMaxGy);

  const dirtyX = cxMin * step;
  const dirtyY = cyMin * step;
  const dirtyR = Math.min(width, (cxMax + 1) * step);
  const dirtyB = Math.min(height, (cyMax + 1) * step);
  const dirtyW = dirtyR - dirtyX;
  const dirtyH = dirtyB - dirtyY;
  if (dirtyW <= 0 || dirtyH <= 0) return;

  const out = motionImageData.data;
  const eraseOut = eraseImageData ? eraseImageData.data : null;
  for (let py = dirtyY; py < dirtyB; py++) {
    const rStart = py * width;
    motionImageU32.fill(0, rStart + dirtyX, rStart + dirtyR);
    if (eraseImageU32) {
      eraseImageU32.fill(0, rStart + dirtyX, rStart + dirtyR);
    }
  }
  let hasErase = false;

  const maxSrcX = width - 1.001;
  const maxSrcY = height - 1.001;
  const srcStride = width * 4;

  for (let cy = cyMin; cy <= cyMax; cy++) {
    const y0 = cy * step;
    const y1 = Math.min(height, y0 + step);
    const cellH = Math.max(1, y1 - y0);

    for (let cx = cxMin; cx <= cxMax; cx++) {
      const i00 = cy * gw + cx;
      const i10 = i00 + 1;
      const i01 = i00 + gw;
      const i11 = i01 + 1;

      const m00 = gridMask[i00];
      const m10 = gridMask[i10];
      const m01 = gridMask[i01];
      const m11 = gridMask[i11];
      if (m00 <= 0.002 && m10 <= 0.002 && m01 <= 0.002 && m11 <= 0.002) {
        continue;
      }

      const x0 = cx * step;
      const x1 = Math.min(width, x0 + step);
      const cellW = Math.max(1, x1 - x0);

      const dx00 = gridDx[i00];
      const dx10 = gridDx[i10];
      const dx01 = gridDx[i01];
      const dx11 = gridDx[i11];
      const dy00 = gridDy[i00];
      const dy10 = gridDy[i10];
      const dy01 = gridDy[i01];
      const dy11 = gridDy[i11];

      for (let py = y0; py < y1; py++) {
        const ty = (py - y0) / cellH;
        const mL = m00 + (m01 - m00) * ty;
        const mR = m10 + (m11 - m10) * ty;
        const dxL = dx00 + (dx01 - dx00) * ty;
        const dxR = dx10 + (dx11 - dx10) * ty;
        const dyL = dy00 + (dy01 - dy00) * ty;
        const dyR = dy10 + (dy11 - dy10) * ty;
        const rowOffset = py * width;

        for (let px = x0; px < x1; px++) {
          const tx = (px - x0) / cellW;
          const m = mL + (mR - mL) * tx;
          if (m <= 0.004) continue;

          const dx = dxL + (dxR - dxL) * tx;
          const dy = dyL + (dyR - dyL) * tx;
          const sxRaw = px - dx;
          const syRaw = py - dy;
          const sx = sxRaw < 0 ? 0 : sxRaw > maxSrcX ? maxSrcX : sxRaw;
          const sy = syRaw < 0 ? 0 : syRaw > maxSrcY ? maxSrcY : syRaw;
          const x0i = sx | 0;
          const y0i = sy | 0;
          const fx = sx - x0i;
          const fy = sy - y0i;
          const omx = 1 - fx;
          const omy = 1 - fy;
          const w00 = omx * omy;
          const w10 = fx * omy;
          const w01 = omx * fy;
          const w11 = fx * fy;
          const si00 = y0i * srcStride + x0i * 4;
          const si10 = si00 + 4;
          const si01 = si00 + srcStride;
          const si11 = si01 + 4;

          const a00 = sourcePixels[si00 + 3];
          const a10 = sourcePixels[si10 + 3];
          const a01 = sourcePixels[si01 + 3];
          const a11 = sourcePixels[si11 + 3];
          const idx = (rowOffset + px) * 4;
          const k = m >= 0.08 ? 1 : m / 0.08;

          if ((a00 & a10 & a01 & a11) === 255) {
            out[idx] =
              sourcePixels[si00] * w00 +
              sourcePixels[si10] * w10 +
              sourcePixels[si01] * w01 +
              sourcePixels[si11] * w11;
            out[idx + 1] =
              sourcePixels[si00 + 1] * w00 +
              sourcePixels[si10 + 1] * w10 +
              sourcePixels[si01 + 1] * w01 +
              sourcePixels[si11 + 1] * w11;
            out[idx + 2] =
              sourcePixels[si00 + 2] * w00 +
              sourcePixels[si10 + 2] * w10 +
              sourcePixels[si01 + 2] * w01 +
              sourcePixels[si11 + 2] * w11;
            out[idx + 3] = Math.round(k * 255);
          } else {
            const wa00 = a00 * w00;
            const wa10 = a10 * w10;
            const wa01 = a01 * w01;
            const wa11 = a11 * w11;
            const srcA = wa00 + wa10 + wa01 + wa11;
            if (srcA <= 0.5) {
              out[idx] = 0;
              out[idx + 1] = 0;
              out[idx + 2] = 0;
              out[idx + 3] = 0;
              if (eraseOut) {
                eraseOut[idx + 3] = Math.round(k * 255);
                hasErase = true;
              }
            } else {
              const invA = 1 / srcA;
              out[idx] =
                (sourcePixels[si00] * wa00 +
                  sourcePixels[si10] * wa10 +
                  sourcePixels[si01] * wa01 +
                  sourcePixels[si11] * wa11) *
                invA;
              out[idx + 1] =
                (sourcePixels[si00 + 1] * wa00 +
                  sourcePixels[si10 + 1] * wa10 +
                  sourcePixels[si01 + 1] * wa01 +
                  sourcePixels[si11 + 1] * wa11) *
                invA;
              out[idx + 2] =
                (sourcePixels[si00 + 2] * wa00 +
                  sourcePixels[si10 + 2] * wa10 +
                  sourcePixels[si01 + 2] * wa01 +
                  sourcePixels[si11 + 2] * wa11) *
                invA;
              out[idx + 3] = Math.round(srcA * k);
              if (eraseOut) {
                const aSrcNorm = srcA / 255;
                const eraseFactor =
                  k >= 0.999 ? 1 : (k * (1 - aSrcNorm)) / Math.max(0.001, 1 - k * aSrcNorm);
                eraseOut[idx + 3] = Math.round(eraseFactor * 255);
                hasErase = true;
              }
            }
          }
        }
      }
    }
  }

  if (hasErase && eraseCtx && eraseImageData) {
    eraseCtx.putImageData(eraseImageData, 0, 0, dirtyX, dirtyY, dirtyW, dirtyH);
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.drawImage(eraseCanvas, dirtyX, dirtyY, dirtyW, dirtyH, dirtyX, dirtyY, dirtyW, dirtyH);
    ctx.restore();
  }
  motionCtx.putImageData(motionImageData, 0, 0, dirtyX, dirtyY, dirtyW, dirtyH);
  ctx.drawImage(motionCanvas, dirtyX, dirtyY, dirtyW, dirtyH, dirtyX, dirtyY, dirtyW, dirtyH);
}

export function computeSquareCoverCrop(
  naturalWidth: number,
  naturalHeight: number
): { sx: number; sy: number; sw: number; sh: number } {
  const w = Math.max(1, naturalWidth);
  const h = Math.max(1, naturalHeight);
  const imgAspect = w / h;
  let sx = 0;
  let sy = 0;
  let sw = w;
  let sh = h;

  if (imgAspect > 1) {
    sw = h;
    sx = (w - sw) * 0.5;
  } else if (imgAspect < 1) {
    sh = w;
    sy = Math.max(0, (h - sh) * 0.25);
  }

  return { sx, sy, sw, sh };
}

function rgbDist(
  pixels: Uint8ClampedArray,
  idx: number,
  r2: number,
  g2: number,
  b2: number
): number {
  const dr = pixels[idx] - r2;
  const dg = pixels[idx + 1] - g2;
  const db = pixels[idx + 2] - b2;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(0.0001, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Automatically detects outstretched side arms against a relatively uniform
 * backdrop (e.g. mascot/full-body portraits) and builds seamless background-inpainted
 * patches + shoulder-anchored arm cutouts so gestures wave without ghost duplicates.
 */
function extractSideArmRig(
  pixels: Uint8ClampedArray,
  size: number
): ArmGestureRig | undefined {
  const buildSide = (isLeft: boolean): SideArmPart | undefined => {
    const yScanTop = Math.floor(size * 0.32);
    const yScanBot = Math.floor(size * 0.72);
    const edgeX = isLeft ? Math.floor(size * 0.018) : Math.floor(size * 0.982);
    const innerX = isLeft ? Math.floor(size * 0.285) : Math.floor(size * 0.715);
    const scanStartX = isLeft ? Math.floor(size * 0.035) : innerX;
    const scanEndX = isLeft ? innerX : Math.floor(size * 0.965);

    // Verify outer border strip is smooth backdrop or transparent exterior
    let edgeVarSum = 0;
    let edgeAlphaSum = 0;
    let edgeSamples = 0;
    for (let y = yScanTop + 4; y < yScanBot - 4; y += 6) {
      const i0 = (y * size + edgeX) * 4;
      const i1 = ((y + 6) * size + edgeX) * 4;
      edgeVarSum += rgbDist(pixels, i0, pixels[i1], pixels[i1 + 1], pixels[i1 + 2]);
      edgeAlphaSum += pixels[i0 + 3];
      edgeSamples++;
    }
    if (edgeSamples === 0 || edgeVarSum / edgeSamples > 12) {
      return undefined;
    }
    const isTransparentBg = edgeAlphaSum / edgeSamples < 128;

    // Locate foreground arm pixels distinct from each scanline's outer backdrop
    let minX = size;
    let maxX = 0;
    let minY = size;
    let maxY = 0;
    let fgCount = 0;

    for (let y = yScanTop; y <= yScanBot; y += 3) {
      const bgIdx = (y * size + edgeX) * 4;
      const br = pixels[bgIdx];
      const bg = pixels[bgIdx + 1];
      const bb = pixels[bgIdx + 2];

      for (let x = scanStartX; x <= scanEndX; x += 3) {
        const idx = (y * size + x) * 4;
        const isFg = isTransparentBg
          ? pixels[idx + 3] > 28
          : rgbDist(pixels, idx, br, bg, bb) > 36;
        if (isFg) {
          fgCount++;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (fgCount < 140) return undefined;
    // Ensure arm silhouette sits cleanly inside top/bottom/outer bounds (not cropped head/hair/torso)
    if (minY <= yScanTop + 8 || maxY >= yScanBot - 8) return undefined;
    if (isLeft && minX <= scanStartX + 6) return undefined;
    if (!isLeft && maxX >= scanEndX - 6) return undefined;

    const pad = Math.max(10, Math.round(size * 0.02));
    const boxX = Math.max(0, (isLeft ? minX : innerX) - (isLeft ? pad : 0));
    const boxRight = Math.min(size, (isLeft ? innerX : maxX) + (isLeft ? 0 : pad));
    const boxY = Math.max(0, minY - pad);
    const boxBot = Math.min(size, maxY + pad);
    const boxW = Math.max(16, boxRight - boxX);
    const boxH = Math.max(16, boxBot - boxY);

    // Estimate shoulder vertical center near inner joint
    let ySum = 0;
    let yCnt = 0;
    const jointSampleX = isLeft
      ? Math.max(boxX, boxRight - Math.round(size * 0.035))
      : Math.min(size - 1, boxX + Math.round(size * 0.035));
    for (let y = boxY; y < boxBot; y += 2) {
      const bgIdx = (y * size + edgeX) * 4;
      const idx = (y * size + jointSampleX) * 4;
      const isJointFg = isTransparentBg
        ? pixels[idx + 3] > 28
        : rgbDist(pixels, idx, pixels[bgIdx], pixels[bgIdx + 1], pixels[bgIdx + 2]) > 36;
      if (isJointFg) {
        ySum += y;
        yCnt++;
      }
    }
    const pivotX = isLeft ? boxRight - 4 : boxX + 4;
    const pivotY = yCnt > 0 ? ySum / yCnt : boxY + boxH * 0.52;

    // 1. Build clean background-inpainted patch across the arm box
    const bgPatchCanvas = document.createElement('canvas');
    bgPatchCanvas.width = boxW;
    bgPatchCanvas.height = boxH;
    const bgCtx = bgPatchCanvas.getContext('2d');
    if (!bgCtx) return undefined;
    const bgImg = bgCtx.createImageData(boxW, boxH);
    const bgOut = bgImg.data;

    // 2. Build anti-aliased arm cutout canvas anchored softly at shoulder seam
    const armCutoutCanvas = document.createElement('canvas');
    armCutoutCanvas.width = boxW;
    armCutoutCanvas.height = boxH;
    const armCtx = armCutoutCanvas.getContext('2d');
    if (!armCtx) return undefined;
    const armImg = armCtx.createImageData(boxW, boxH);
    const armOut = armImg.data;

    const shoulderFeather = Math.max(12, size * 0.028);

    for (let ly = 0; ly < boxH; ly++) {
      const gy = boxY + ly;
      const outerEdgeIdx = (gy * size + edgeX) * 4;
      const or = pixels[outerEdgeIdx];
      const og = pixels[outerEdgeIdx + 1];
      const ob = pixels[outerEdgeIdx + 2];

      const topRowIdx = (boxY * size + Math.min(size - 1, boxX + Math.floor(boxW * 0.5))) * 4;
      const botRowIdx = (Math.min(size - 1, boxBot - 1) * size + Math.min(size - 1, boxX + Math.floor(boxW * 0.5))) * 4;
      const vFrac = ly / Math.max(1, boxH - 1);
      const vertR = pixels[topRowIdx] * (1 - vFrac) + pixels[botRowIdx] * vFrac;
      const vertG = pixels[topRowIdx + 1] * (1 - vFrac) + pixels[botRowIdx + 1] * vFrac;
      const vertB = pixels[topRowIdx + 2] * (1 - vFrac) + pixels[botRowIdx + 2] * vFrac;

      const edgeVertFade =
        Math.min(1, ly / 10) * Math.min(1, (boxH - 1 - ly) / 10);

      for (let lx = 0; lx < boxW; lx++) {
        const gx = boxX + lx;
        const srcIdx = (gy * size + gx) * 4;
        const outIdx = (ly * boxW + lx) * 4;

        // Smooth blend between outer edge row backdrop and top-bottom interpolated studio gradient
        const hFrac = isLeft
          ? lx / Math.max(1, boxW - 1)
          : 1 - lx / Math.max(1, boxW - 1);
        const estR = or * (1 - hFrac * 0.55) + vertR * (hFrac * 0.55);
        const estG = og * (1 - hFrac * 0.55) + vertG * (hFrac * 0.55);
        const estB = ob * (1 - hFrac * 0.55) + vertB * (hFrac * 0.55);

        const d = rgbDist(pixels, srcIdx, estR, estG, estB);
        const fgMask = isTransparentBg
          ? smoothstep(20, 160, pixels[srcIdx + 3])
          : smoothstep(22, 48, d);

        // Shoulder attachment feathering so rotating arm blends seamlessly onto torso
        const distFromJoint = isLeft ? boxW - 1 - lx : lx;
        const jointMask = smoothstep(2, shoulderFeather, distFromJoint);
        const outerFade = isLeft
          ? smoothstep(0, 8, lx)
          : smoothstep(0, 8, boxW - 1 - lx);
        const patchAlpha = fgMask * jointMask * edgeVertFade * outerFade;

        if (isTransparentBg) {
          bgOut[outIdx] = 0;
          bgOut[outIdx + 1] = 0;
          bgOut[outIdx + 2] = 0;
          bgOut[outIdx + 3] = Math.round(patchAlpha * 255);
        } else {
          bgOut[outIdx] = Math.round(estR);
          bgOut[outIdx + 1] = Math.round(estG);
          bgOut[outIdx + 2] = Math.round(estB);
          bgOut[outIdx + 3] = Math.round(patchAlpha * 255);
        }

        const srcA = pixels[srcIdx + 3] / 255;
        armOut[outIdx] = pixels[srcIdx];
        armOut[outIdx + 1] = pixels[srcIdx + 1];
        armOut[outIdx + 2] = pixels[srcIdx + 2];
        armOut[outIdx + 3] = Math.round(fgMask * jointMask * srcA * 255);
      }
    }

    bgCtx.putImageData(bgImg, 0, 0);
    armCtx.putImageData(armImg, 0, 0);

    return {
      boxX,
      boxY,
      boxW,
      boxH,
      pivotX,
      pivotY,
      isLeft,
      bgPatchCanvas,
      isTransparentBg,
      armCutoutCanvas,
    };
  };

  const left = buildSide(true);
  const right = buildSide(false);
  if (!left && !right) return undefined;
  return { left, right };
}

/**
 * Draws the loaded HTMLImageElement into an offscreen square canvas with cover fit,
 * caches its pixel buffer for zero-copy 60fps bilinear warping, and extracts
 * optional outstretched arm gesture rigs when present.
 */
export function preparePortraitBuffer(
  img: HTMLImageElement,
  size: number
): PreparedPortrait {
  const buffer = document.createElement('canvas');
  buffer.width = size;
  buffer.height = size;
  // Keep main buffer GPU-backed (NO willReadFrequently) so 60fps drawImage stays fast in VRAM
  const bctx = buffer.getContext('2d');
  if (!bctx) {
    return {
      buffer,
      pixels: new Uint8ClampedArray(size * size * 4),
      eyelidColorLeft: '#c7a48c',
      eyelidColorRight: '#c7a48c',
      skinLuminance: 0.65,
    };
  }

  const { sx, sy, sw, sh } = computeSquareCoverCrop(
    img.naturalWidth,
    img.naturalHeight
  );

  // Read pixel data once from a short-lived scratch canvas so buffer stays GPU-resident
  const readCanvas = document.createElement('canvas');
  readCanvas.width = size;
  readCanvas.height = size;
  const rctx = readCanvas.getContext('2d', { willReadFrequently: true });
  let pixels: Uint8ClampedArray;
  if (rctx) {
    rctx.drawImage(img, sx, sy, sw, sh, 0, 0, size, size);
    pixels = rctx.getImageData(0, 0, size, size).data;
    bctx.drawImage(readCanvas, 0, 0);
  } else {
    bctx.drawImage(img, sx, sy, sw, sh, 0, 0, size, size);
    pixels = bctx.getImageData(0, 0, size, size).data;
  }

  const armRig = extractSideArmRig(pixels, size);

  return {
    buffer,
    pixels,
    eyelidColorLeft: '#c7a48c',
    eyelidColorRight: '#c7a48c',
    skinLuminance: 0.65,
    armRig,
  };
}

export function sampleColorAt(
  buffer: HTMLCanvasElement,
  normX: number,
  normY: number,
  pixels?: Uint8ClampedArray
): string {
  const px = Math.max(
    0,
    Math.min(buffer.width - 1, Math.round((normX / 1000) * buffer.width))
  );
  const py = Math.max(
    0,
    Math.min(buffer.height - 1, Math.round((normY / 1000) * buffer.height))
  );
  if (pixels && pixels.length >= buffer.width * buffer.height * 4) {
    const idx = (py * buffer.width + px) * 4;
    return `rgb(${pixels[idx]}, ${pixels[idx + 1]}, ${pixels[idx + 2]})`;
  }
  const bctx = buffer.getContext('2d');
  if (!bctx) return '#9c8372';
  const data = bctx.getImageData(px, py, 1, 1).data;
  return `rgb(${data[0]}, ${data[1]}, ${data[2]})`;
}

export function sampleLuminanceAt(
  buffer: HTMLCanvasElement,
  normX: number,
  normY: number,
  pixels?: Uint8ClampedArray
): number {
  const px = Math.max(
    0,
    Math.min(buffer.width - 1, Math.round((normX / 1000) * buffer.width))
  );
  const py = Math.max(
    0,
    Math.min(buffer.height - 1, Math.round((normY / 1000) * buffer.height))
  );
  if (pixels && pixels.length >= buffer.width * buffer.height * 4) {
    const idx = (py * buffer.width + px) * 4;
    return (0.299 * pixels[idx] + 0.587 * pixels[idx + 1] + 0.114 * pixels[idx + 2]) / 255;
  }
  const bctx = buffer.getContext('2d');
  if (!bctx) return 0.65;
  const d = bctx.getImageData(px, py, 1, 1).data;
  return (0.299 * d[0] + 0.587 * d[1] + 0.114 * d[2]) / 255;
}

/**
 * Samples clean periocular eyelid skin colors for left & right eyes using multi-point
 * upper-lid skin arcs (skipping transparent background and dark eyeliner/lash/hair strokes),
 * falls back to clean facial skin if occluded, and harmonizes both eyes so left & right
 * eyelids never diverge drastically (e.g. one side dark/black and the other light).
 */
export function sampleCleanEyelidColors(
  buffer: HTMLCanvasElement,
  landmarks: FaceLandmarks,
  pixels?: Uint8ClampedArray
): { left: string; right: string; unified: string } {
  const w = buffer.width;
  const h = buffer.height;
  const hasFastPixels = Boolean(pixels && pixels.length >= w * h * 4);
  const bctx = hasFastPixels ? null : buffer.getContext('2d');

  const readRgba = (normX: number, normY: number): [number, number, number, number] | null => {
    if (w <= 0 || h <= 0) return null;
    const px = Math.max(0, Math.min(w - 1, Math.round((normX / 1000) * w)));
    const py = Math.max(0, Math.min(h - 1, Math.round((normY / 1000) * h)));
    if (hasFastPixels && pixels) {
      const idx = (py * w + px) * 4;
      return [pixels[idx], pixels[idx + 1], pixels[idx + 2], pixels[idx + 3]];
    }
    if (!bctx) return null;
    const d = bctx.getImageData(px, py, 1, 1).data;
    return [d[0], d[1], d[2], d[3]];
  };

  const full = resolveFullLandmarks(landmarks);
  const eyeSep = Math.max(30, Math.hypot(full.rightEye.x - full.leftEye.x, full.rightEye.y - full.leftEye.y));
  const leftRNorm = getEyeNormalizedRadius(landmarks, 'left') * 1000;
  const rightRNorm = getEyeNormalizedRadius(landmarks, 'right') * 1000;

  // 1) Sample clean facial skin baseline (cheeks, forehead, bridge, philtrum)
  const skinCandidates: Array<{ r: number; g: number; b: number; lum: number }> = [];
  const skinProbePts: Array<[number, number]> = [
    [(full.leftEye.x + full.rightEye.x) * 0.5, Math.max(12, Math.min(full.leftEye.y, full.rightEye.y) - eyeSep * 0.42)],
    [(full.leftEye.x + full.rightEye.x) * 0.5, (full.leftEye.y + full.rightEye.y) * 0.5 + (leftRNorm + rightRNorm) * 0.22],
    [full.leftEye.x - leftRNorm * 0.15, full.leftEye.y + leftRNorm * 1.48],
    [full.rightEye.x + rightRNorm * 0.15, full.rightEye.y + rightRNorm * 1.48],
    [(landmarks.mouthLeft.x + landmarks.mouthRight.x) * 0.5, Math.max(12, landmarks.upperLip.y - 26)],
  ];
  for (const [sx, sy] of skinProbePts) {
    const rgba = readRgba(sx, sy);
    if (!rgba || rgba[3] < 150) continue;
    const lum = 0.299 * rgba[0] + 0.587 * rgba[1] + 0.114 * rgba[2];
    if (lum < 36) continue;
    skinCandidates.push({ r: rgba[0], g: rgba[1], b: rgba[2], lum });
  }
  let skinFallback: [number, number, number] = [212, 174, 152];
  if (skinCandidates.length > 0) {
    skinCandidates.sort((a, b) => a.lum - b.lum);
    const mid = skinCandidates[Math.floor(skinCandidates.length * 0.58)];
    skinFallback = [mid.r, mid.g, mid.b];
  }
  const skinFallbackLum = 0.299 * skinFallback[0] + 0.587 * skinFallback[1] + 0.114 * skinFallback[2];

  const sampleSide = (
    center: { x: number; y: number },
    topPt: { x: number; y: number },
    outerPt: { x: number; y: number },
    rNorm: number,
    isLeft: boolean
  ): [number, number, number] => {
    const pts: Array<{ r: number; g: number; b: number; lum: number }> = [];
    const minCleanLum = Math.max(40, skinFallbackLum * 0.55);

    const pushSample = (nx: number, ny: number) => {
      const rgba = readRgba(nx, ny);
      if (!rgba || rgba[3] < 150) return;
      const [r, g, b] = rgba;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      // Reject dark eyeliner, lashes, hair strands, and pupils
      if (lum < minCleanLum) return;
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      if (lum > 249 && maxC - minC < 6) return;
      pts.push({ r, g, b, lum });
    };

    // Upper-eyelid arc probes at two radial rings above the lash line
    for (let i = 0; i <= 8; i++) {
      const ang = ((-150 + (i / 8) * 120) * Math.PI) / 180;
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);
      pushSample(center.x + cosA * rNorm * 1.08, center.y + sinA * rNorm * 1.06);
      pushSample(center.x + cosA * rNorm * 1.32, center.y + sinA * rNorm * 1.28);
    }
    pushSample(topPt.x, Math.max(8, topPt.y - rNorm * 0.26));
    pushSample(topPt.x, Math.max(8, topPt.y - rNorm * 0.48));
    pushSample(outerPt.x + (isLeft ? -1 : 1) * rNorm * 0.25, topPt.y);

    if (pts.length === 0) return skinFallback;
    pts.sort((a, b) => a.lum - b.lum);
    const startIdx = Math.floor(pts.length * 0.42);
    const endIdx = Math.max(startIdx + 1, Math.ceil(pts.length * 0.86));
    let sumR = 0;
    let sumG = 0;
    let sumB = 0;
    let count = 0;
    for (let i = startIdx; i < endIdx; i++) {
      sumR += pts[i].r;
      sumG += pts[i].g;
      sumB += pts[i].b;
      count++;
    }
    return count > 0
      ? [Math.round(sumR / count), Math.round(sumG / count), Math.round(sumB / count)]
      : skinFallback;
  };

  let [lr, lg, lb] = sampleSide(full.leftEye, full.leftEyeTop, full.leftEyeOuter, leftRNorm, true);
  let [rr, rg, rb] = sampleSide(full.rightEye, full.rightEyeTop, full.rightEyeOuter, rightRNorm, false);

  const lumL = 0.299 * lr + 0.587 * lg + 0.114 * lb;
  const lumR = 0.299 * rr + 0.587 * rg + 0.114 * rb;
  const lumDiff = lumL - lumR;

  // Harmonize left & right eyelid tones so occluded/shadowed lash pixels never create mismatched dark eyelids
  let ur: number;
  let ug: number;
  let ub: number;
  if (Math.abs(lumDiff) > 14) {
    // Prefer the brighter clean skin sample (shadow/hair/eyeliner always darkens rather than brightens)
    const brightWeightL = lumDiff > 0 ? 0.78 : 0.22;
    const brightWeightR = 1 - brightWeightL;
    ur = Math.round(lr * brightWeightL + rr * brightWeightR);
    ug = Math.round(lg * brightWeightL + rg * brightWeightR);
    ub = Math.round(lb * brightWeightL + rb * brightWeightR);
  } else {
    ur = Math.round((lr + rr) * 0.5);
    ug = Math.round((lg + rg) * 0.5);
    ub = Math.round((lb + rb) * 0.5);
  }

  const keepConsistent = landmarks.syncBothEyes !== false;
  if (keepConsistent) {
    lr = ur;
    lg = ug;
    lb = ub;
    rr = ur;
    rg = ug;
    rb = ub;
  } else {
    // Softly harmonize even in independent mode if one side dropped into shadow
    lr = Math.round(lr * 0.65 + ur * 0.35);
    lg = Math.round(lg * 0.65 + ug * 0.35);
    lb = Math.round(lb * 0.65 + ub * 0.35);
    rr = Math.round(rr * 0.65 + ur * 0.35);
    rg = Math.round(rg * 0.65 + ug * 0.35);
    rb = Math.round(rb * 0.65 + ub * 0.35);
  }

  return {
    left: `rgb(${lr}, ${lg}, ${lb})`,
    right: `rgb(${rr}, ${rg}, ${rb})`,
    unified: `rgb(${ur}, ${ug}, ${ub})`,
  };
}

function toPx(pt: { x: number; y: number }, size: number) {
  return {
    x: (pt.x / 1000) * size,
    y: (pt.y / 1000) * size,
  };
}

/**
 * Draws a 3D-arc-projected upper dental arch in local mouth (u, v) coordinates.
 * Uses cylindrical horseshoe coordinates (X = R*sin(phi), Z = R_z*(1-cos(phi))) with
 * perspective foreshortening, cosine-law buccal depth lighting, and scalloped 3D gingiva.
 */
function traceAndFillSingleTooth(
  sCtx: CanvasRenderingContext2D,
  spec: ToothSpec | null,
  xL: number,
  xR: number,
  wDraw: number,
  xMid: number,
  crownTopY: number,
  crownBotY: number,
  localH: number,
  isUpper: boolean,
  isDefaultCanine: boolean,
  phiMid: number,
  enamelLum: number,
  persp: number,
  visibility: number,
  openness: number
) {
  if (spec && (!spec.enabled || spec.type === 'missing')) {
    return;
  }

  const tType = spec?.type ?? 'normal';
  const pointiness = spec
    ? spec.pointiness
    : isDefaultCanine
      ? 0.28
      : 0.06;
  const tiltRad = spec && Math.abs(spec.tiltDeg) > 0.2 ? (spec.tiltDeg * Math.PI) / 180 : 0;

  sCtx.save();
  if (tiltRad !== 0) {
    const pivotY = isUpper ? crownTopY : crownBotY;
    sCtx.translate(xMid, pivotY);
    sCtx.rotate(tiltRad);
    sCtx.translate(-xMid, -pivotY);
  }

  const archLight = Math.max(0.26, Math.cos(phiMid) * 0.84 + 0.16) * persp;
  const baseShade = (isUpper ? 248 : 244) * enamelLum * archLight;
  const r = Math.min(254, Math.round(baseShade));
  const g = Math.min(250, Math.round(baseShade - (isUpper ? 3 : 4)));
  const b = Math.min(242, Math.round(baseShade - (isUpper ? 8 : 9)));

  const isSharp = tType === 'fang' || tType === 'snaggle' || pointiness > 0.45;
  const tipSharpAmt =
    tType === 'fang' || tType === 'snaggle'
      ? Math.max(0.55, pointiness)
      : pointiness;

  sCtx.beginPath();
  if (isUpper) {
    const gumInset = wDraw * 0.1;
    sCtx.moveTo(xL + gumInset, crownTopY + localH * 0.06);
    sCtx.quadraticCurveTo(xMid, crownTopY - localH * 0.06, xR - gumInset, crownTopY + localH * 0.06);

    if (tType === 'fang' || tType === 'snaggle') {
      // Sleek tapered canine fang silhouette converging to crisp apex
      const waistY = crownTopY + localH * 0.48;
      const apexX = xMid + (tType === 'snaggle' ? wDraw * 0.08 : 0);
      const neckXInset = wDraw * (0.14 + tipSharpAmt * 0.18);
      sCtx.quadraticCurveTo(xR + wDraw * 0.02, waistY, xR - neckXInset, crownBotY - localH * 0.22);
      sCtx.quadraticCurveTo(apexX + wDraw * 0.06 * (1 - tipSharpAmt * 0.7), crownBotY, apexX, crownBotY + localH * 0.08);
      sCtx.quadraticCurveTo(apexX - wDraw * 0.06 * (1 - tipSharpAmt * 0.7), crownBotY, xL + neckXInset, crownBotY - localH * 0.22);
      sCtx.quadraticCurveTo(xL - wDraw * 0.02, waistY, xL + gumInset, crownTopY + localH * 0.06);
    } else if (tType === 'round') {
      sCtx.quadraticCurveTo(xR + wDraw * 0.06, crownTopY + localH * 0.56, xR - wDraw * 0.16, crownBotY - localH * 0.08);
      sCtx.quadraticCurveTo(xMid, crownBotY + localH * 0.1, xL + wDraw * 0.16, crownBotY - localH * 0.08);
      sCtx.quadraticCurveTo(xL - wDraw * 0.06, crownTopY + localH * 0.56, xL + gumInset, crownTopY + localH * 0.06);
    } else if (tType === 'flat') {
      sCtx.lineTo(xR - wDraw * 0.04, crownBotY - localH * 0.04);
      sCtx.lineTo(xL + wDraw * 0.04, crownBotY - localH * 0.04);
      sCtx.closePath();
    } else {
      const cuspDip = localH * (0.03 + tipSharpAmt * 0.14);
      const shoulder = wDraw * (0.1 + tipSharpAmt * 0.12);
      sCtx.quadraticCurveTo(xR + wDraw * 0.03, crownTopY + localH * 0.55, xR - shoulder, crownBotY - localH * 0.1);
      sCtx.quadraticCurveTo(xMid, crownBotY + cuspDip, xL + shoulder, crownBotY - localH * 0.1);
      sCtx.quadraticCurveTo(xL - wDraw * 0.03, crownTopY + localH * 0.55, xL + gumInset, crownTopY + localH * 0.06);
    }
  } else {
    const gumInset = wDraw * 0.1;
    if (tType === 'fang' || tType === 'snaggle') {
      const apexX = xMid + (tType === 'snaggle' ? wDraw * 0.07 : 0);
      const neckXInset = wDraw * (0.14 + tipSharpAmt * 0.18);
      sCtx.moveTo(xL + neckXInset, crownTopY + localH * 0.22);
      sCtx.quadraticCurveTo(apexX - wDraw * 0.06 * (1 - tipSharpAmt * 0.7), crownTopY, apexX, crownTopY - localH * 0.08);
      sCtx.quadraticCurveTo(apexX + wDraw * 0.06 * (1 - tipSharpAmt * 0.7), crownTopY, xR - neckXInset, crownTopY + localH * 0.22);
      sCtx.quadraticCurveTo(xR + wDraw * 0.02, crownTopY + localH * 0.55, xR - gumInset, crownBotY);
      sCtx.lineTo(xL + gumInset, crownBotY);
      sCtx.quadraticCurveTo(xL - wDraw * 0.02, crownTopY + localH * 0.55, xL + neckXInset, crownTopY + localH * 0.22);
    } else if (tType === 'round') {
      sCtx.moveTo(xL + wDraw * 0.16, crownTopY + localH * 0.12);
      sCtx.quadraticCurveTo(xMid, crownTopY - localH * 0.1, xR - wDraw * 0.16, crownTopY + localH * 0.12);
      sCtx.quadraticCurveTo(xR + wDraw * 0.05, crownTopY + localH * 0.54, xR - wDraw * 0.12, crownBotY);
      sCtx.lineTo(xL + wDraw * 0.12, crownBotY);
      sCtx.quadraticCurveTo(xL - wDraw * 0.05, crownTopY + localH * 0.54, xL + wDraw * 0.16, crownTopY + localH * 0.12);
    } else if (tType === 'flat') {
      sCtx.moveTo(xL + wDraw * 0.05, crownTopY + localH * 0.04);
      sCtx.lineTo(xR - wDraw * 0.05, crownTopY + localH * 0.04);
      sCtx.lineTo(xR - wDraw * 0.08, crownBotY);
      sCtx.lineTo(xL + wDraw * 0.08, crownBotY);
    } else {
      const cuspRise = localH * (0.03 + tipSharpAmt * 0.14);
      const shoulder = wDraw * (0.1 + tipSharpAmt * 0.12);
      sCtx.moveTo(xL + shoulder, crownTopY + localH * 0.1);
      sCtx.quadraticCurveTo(xMid, crownTopY - cuspRise, xR - shoulder, crownTopY + localH * 0.1);
      sCtx.quadraticCurveTo(xR + wDraw * 0.03, crownTopY + localH * 0.52, xR - wDraw * 0.12, crownBotY);
      sCtx.lineTo(xL + wDraw * 0.12, crownBotY);
      sCtx.quadraticCurveTo(xL - wDraw * 0.03, crownTopY + localH * 0.52, xL + shoulder, crownTopY + localH * 0.1);
    }
  }
  sCtx.closePath();

  const enamelGrad = sCtx.createLinearGradient(0, crownTopY, 0, crownBotY);
  if (tType === 'gold') {
    const gScale = Math.max(0.45, Math.min(1.15, archLight * enamelLum));
    enamelGrad.addColorStop(0, `rgb(${Math.round(168 * gScale)}, ${Math.round(122 * gScale)}, ${Math.round(28 * gScale)})`);
    enamelGrad.addColorStop(0.32, `rgb(${Math.min(255, Math.round(252 * gScale))}, ${Math.min(240, Math.round(212 * gScale))}, ${Math.round(92 * gScale)})`);
    enamelGrad.addColorStop(0.7, `rgb(${Math.round(218 * gScale)}, ${Math.round(166 * gScale)}, ${Math.round(38 * gScale)})`);
    enamelGrad.addColorStop(1, `rgb(${Math.round(148 * gScale)}, ${Math.round(104 * gScale)}, ${Math.round(22 * gScale)})`);
  } else if (isUpper) {
    enamelGrad.addColorStop(
      0,
      `rgb(${Math.max(0, r - 30)}, ${Math.max(0, g - 34)}, ${Math.max(0, b - 34)})`
    );
    enamelGrad.addColorStop(0.32, `rgb(${r}, ${g}, ${b})`);
    enamelGrad.addColorStop(
      0.82,
      `rgb(${Math.max(0, r - 10)}, ${Math.max(0, g - 12)}, ${Math.max(0, b - 14)})`
    );
    enamelGrad.addColorStop(
      1,
      `rgb(${Math.max(0, r - 18)}, ${Math.max(0, g - 18)}, ${Math.max(0, b - 14)})`
    );
  } else {
    enamelGrad.addColorStop(
      0,
      `rgb(${Math.min(255, r + 4)}, ${Math.min(252, g + 4)}, ${Math.min(246, b + 4)})`
    );
    enamelGrad.addColorStop(0.42, `rgb(${r}, ${g}, ${b})`);
    enamelGrad.addColorStop(
      0.85,
      `rgb(${Math.max(0, r - 24)}, ${Math.max(0, g - 28)}, ${Math.max(0, b - 28)})`
    );
    enamelGrad.addColorStop(
      1,
      `rgb(${Math.max(0, r - 48)}, ${Math.max(0, g - 56)}, ${Math.max(0, b - 54)})`
    );
  }
  sCtx.fillStyle = enamelGrad;
  sCtx.fill();

  const cylGrad = sCtx.createLinearGradient(xL, 0, xR, 0);
  const sideDark = (tType === 'gold' ? 0.34 : 0.22) + Math.abs(Math.sin(phiMid)) * 0.24;
  cylGrad.addColorStop(0, `rgba(26, 6, 10, ${sideDark})`);
  cylGrad.addColorStop(0.32, 'rgba(255, 255, 255, 0)');
  cylGrad.addColorStop(
    0.54,
    `rgba(255, 255, 255, ${(tType === 'gold' ? 0.28 : isSharp ? 0.16 : 0.08) * Math.max(0.4, Math.cos(phiMid)) * visibility})`
  );
  cylGrad.addColorStop(0.76, 'rgba(255, 255, 255, 0)');
  cylGrad.addColorStop(1, `rgba(26, 6, 10, ${sideDark})`);
  sCtx.fillStyle = cylGrad;
  sCtx.fill();

  if (Math.abs(phiMid) < 0.85 && localH > 4.0 && wDraw > 2.0) {
    sCtx.fillStyle = `rgba(255, 255, 255, ${(tType === 'gold' ? 0.44 : 0.26) * Math.max(0.35, Math.cos(phiMid)) * visibility})`;
    sCtx.beginPath();
    const specY = isUpper
      ? crownTopY + localH * (isSharp ? 0.34 : 0.42)
      : crownTopY + Math.min(localH * 0.34, 3.0);
    sCtx.ellipse(
      xMid - Math.sin(phiMid) * wDraw * 0.14,
      specY,
      Math.max(0.6, wDraw * (isSharp ? 0.14 : 0.2)),
      Math.max(0.75, localH * (isSharp ? 0.22 : 0.16)),
      phiMid * 0.18,
      0,
      Math.PI * 2
    );
    sCtx.fill();
  }

  if (!isUpper && openness < 0.28 && (!spec || spec.offsetY < 0.18)) {
    const overbiteAlpha = (1 - openness / 0.28) * 0.36;
    sCtx.fillStyle = `rgba(18, 4, 7, ${overbiteAlpha})`;
    sCtx.fillRect(xL, crownTopY - 0.2, wDraw, Math.max(1.2, localH * 0.28));
  }

  sCtx.restore();
}

function drawUpperTeethLocal(
  ctx: CanvasRenderingContext2D,
  topY: number,
  mouthWidth: number,
  openness: number,
  mouthStyle: MouthStyle,
  lumScale: number,
  teethBalance: number = 1.0,
  teethGap: number = 1.0,
  timeSec: number = 0,
  dentalConfig?: DentalArchConfig | null,
  dentalHash: number = 0,
  teethSpreadScale: number = 1.0,
  puckerTeethHide: number = 0
) {
  if (mouthStyle === 'beak') return;
  if (dentalConfig && dentalConfig.upperShow === false) return;
  if (puckerTeethHide >= 0.94) return;

  const isAnimStyle = mouthStyle === 'anime' || mouthStyle === 'chibi' || mouthStyle === 'cartoon';
  const minOpen = mouthStyle === 'lips' ? 0.04 : isAnimStyle ? 0.08 : 0.22;
  if (openness < minOpen) return;

  const teethVisibility = Math.min(1, (openness - minOpen) / 0.08);
  const brightMul = dentalConfig?.enamelBright ?? 1.0;
  const puckerDim = 1 - Math.max(0, Math.min(1, puckerTeethHide)) * 0.85;
  const enamelLum = lumScale * brightMul * (0.62 + 0.38 * teethVisibility) * puckerDim;
  const gumFade = Math.min(1, 0.45 + 0.55 * teethVisibility) * puckerDim;
  const toothH =
    (mouthStyle === 'lips'
      ? Math.min(11.8, Math.max(5.8, mouthWidth * 0.118))
      : isAnimStyle
        ? Math.min(10.2, Math.max(4.8, mouthWidth * 0.102))
        : Math.min(8.8, Math.max(4.2, mouthWidth * 0.088))) * teethBalance;

  if (toothH < 2) return;

  const customRow = dentalConfig?.upper && dentalConfig.upper.length >= 2 ? dentalConfig.upper : null;
  let maxUpperExtScale = 1.05;
  if (customRow) {
    for (let k = 0; k < customRow.length; k++) {
      const sp = customRow[k];
      if (!sp.enabled || sp.type === 'missing') continue;
      const ext = sp.heightScale + Math.max(0, sp.offsetY);
      if (ext > maxUpperExtScale) maxUpperExtScale = ext;
    }
  }

  const safeSpreadScale = Math.max(0.72, Math.min(1.42, teethSpreadScale));
  const qMouthW = Math.round(mouthWidth * 4);
  const qOpen = openness >= 0.3 ? Math.round(openness * 20) : Math.round(openness * 64);
  const qLum = Math.round(lumScale * 50);
  const qBal = Math.round(teethBalance * 100);
  const qGap = Math.round(teethGap * 100);
  const qSpread = Math.round(safeSpreadScale * 50);
  const qPuckerHide = Math.round(puckerTeethHide * 40);

  const baseArchRx =
    mouthStyle === 'lips'
      ? mouthWidth * 0.41
      : isAnimStyle
        ? mouthWidth * 0.37
        : mouthWidth * 0.31;
  const archRx = baseArchRx * safeSpreadScale;
  const spriteW = Math.max(32, Math.ceil(archRx * 2.45 + 28));
  const originY = Math.ceil(toothH * 0.8 + 18);
  const spriteH = Math.max(24, Math.ceil(originY + toothH * Math.max(1.45, maxUpperExtScale + 0.35) + 16));
  const originX = spriteW * 0.5;

  if (
    !upperTeethSprite.valid ||
    !upperTeethSprite.ctx ||
    upperTeethSprite.w !== spriteW ||
    upperTeethSprite.h !== spriteH ||
    upperTeethSprite.qMouthW !== qMouthW ||
    upperTeethSprite.qOpen !== qOpen ||
    upperTeethSprite.style !== mouthStyle ||
    upperTeethSprite.qLum !== qLum ||
    upperTeethSprite.qBal !== qBal ||
    upperTeethSprite.qGap !== qGap ||
    upperTeethSprite.qDentalHash !== dentalHash ||
    upperTeethSprite.qSpread !== qSpread ||
    upperTeethSprite.qPuckerHide !== qPuckerHide
  ) {
    if (!upperTeethSprite.canvas) {
      upperTeethSprite.canvas = document.createElement('canvas');
    }
    if (upperTeethSprite.canvas.width !== spriteW || upperTeethSprite.canvas.height !== spriteH) {
      upperTeethSprite.canvas.width = spriteW;
      upperTeethSprite.canvas.height = spriteH;
      upperTeethSprite.ctx = upperTeethSprite.canvas.getContext('2d');
    } else if (!upperTeethSprite.ctx) {
      upperTeethSprite.ctx = upperTeethSprite.canvas.getContext('2d');
    }
    const sCtx = upperTeethSprite.ctx;
    if (!sCtx) return;

    sCtx.clearRect(0, 0, spriteW, spriteH);
    sCtx.save();
    sCtx.translate(originX, originY);

    let teethCount: number;
    let order: ArrayLike<number>;
    let cumS: ArrayLike<number>;
    if (customRow) {
      teethCount = populateCustomToothLayout(customRow, 'upper', mouthStyle);
      order = _customToothOrder;
      cumS = _customToothCumS;
    } else {
      const layout = mouthStyle === 'lips' ? UPPER_LIPS_TEETH : UPPER_MUZZLE_TEETH;
      teethCount = layout.count;
      order = layout.order;
      cumS = layout.cumS;
    }

    const archRz = archRx * 0.82;
    const camDist = archRx * 2.55;
    const maxPhi = mouthStyle === 'lips' ? 1.28 : 1.02;

    const recT = Math.max(0, Math.min(1, (openness - 0.12) / 0.18));
    const recSmooth = recT * recT * (3 - 2 * recT);
    const speechRecip = recSmooth * (Math.max(0, openness - 0.08) * 1.1);
    void timeSec;

    const projectUpperPt = (phi: number) => {
      const baseZ = archRz * (1 - Math.cos(phi));
      const z = Math.max(0.1, baseZ - speechRecip * 0.25 + Math.sin(phi * 2) * speechRecip * 0.12);
      const persp = camDist / (camDist + z);
      const zNorm = z / Math.max(1, archRz);
      return {
        x: archRx * Math.sin(phi) * persp,
        zNorm,
        persp,
        gumY: -zNorm * (mouthStyle === 'lips' ? 2.5 : 1.1) - (1 - teethVisibility) * 0.8,
      };
    };

    const leftOuter = projectUpperPt(-maxPhi * 1.05);
    const rightOuter = projectUpperPt(maxPhi * 1.05);
    const gumGrad = sCtx.createLinearGradient(0, -14, 0, toothH * 0.52);
    gumGrad.addColorStop(0, `rgb(${Math.round(48 * gumFade)}, ${Math.round(10 * gumFade)}, ${Math.round(16 * gumFade)})`);
    gumGrad.addColorStop(0.58, `rgb(${Math.round(82 * gumFade)}, ${Math.round(22 * gumFade)}, ${Math.round(30 * gumFade)})`);
    gumGrad.addColorStop(1, 'rgb(48, 12, 18)');
    sCtx.fillStyle = gumGrad;
    sCtx.beginPath();
    sCtx.moveTo(leftOuter.x - 4, leftOuter.gumY - 10);
    const gumSteps = 28;
    for (let s = 0; s <= gumSteps; s++) {
      const phi = (-1 + (2 * s) / gumSteps) * maxPhi * 1.04;
      const pt = projectUpperPt(phi);
      const scallop = Math.cos(phi * (teethCount * 0.78)) * 0.75;
      sCtx.lineTo(pt.x, pt.gumY + scallop + 1.2);
    }
    sCtx.lineTo(rightOuter.x + 4, rightOuter.gumY - 10);
    sCtx.closePath();
    sCtx.fill();

    for (let oi = 0; oi < teethCount; oi++) {
      const i = order[oi];
      const spec = customRow ? customRow[i] : null;
      const s0 = cumS[i] * 2 - 1;
      const s1 = cumS[i + 1] * 2 - 1;
      const sMid = 0.5 * (s0 + s1);
      const phi0 = s0 * maxPhi;
      const phi1 = s1 * maxPhi;
      const phiMid = sMid * maxPhi;

      const p0 = projectUpperPt(phi0);
      const p1 = projectUpperPt(phi1);
      const pMid = projectUpperPt(phiMid);

      const rawW = Math.max(1.4, p1.x - p0.x);
      const gapScale = Math.max(-2.0, Math.min(3.0, teethGap));
      const gap = Math.min(rawW * 0.42, rawW * 0.068 * gapScale);
      const shiftX = spec ? spec.offsetX * rawW : 0;
      const xL = p0.x + gap * 0.5 + shiftX;
      const xR = p1.x - gap * 0.5 + shiftX;
      const wDraw = Math.max(0.95, xR - xL);
      const xMid = 0.5 * (xL + xR);

      const isCanine = !spec && mouthStyle === 'lips' && (i === 2 || i === teethCount - 3);
      const heightMult = spec ? spec.heightScale : isCanine ? 1.045 : 1.0;
      const localH = Math.max(2.6, toothH * pMid.persp * (1 - pMid.zNorm * 0.16) * heightMult);
      const shiftY = spec ? spec.offsetY * toothH : 0;
      const crownTopY = pMid.gumY + Math.min(0, shiftY);
      const crownBotY = pMid.gumY + localH + Math.max(0, shiftY);

      traceAndFillSingleTooth(
        sCtx,
        spec,
        xL,
        xR,
        wDraw,
        xMid,
        crownTopY,
        crownBotY,
        Math.max(2.6, crownBotY - crownTopY),
        true,
        isCanine,
        phiMid,
        enamelLum,
        pMid.persp,
        teethVisibility,
        openness
      );

      if (i < teethCount - 1 && gap > 0.1) {
        sCtx.fillStyle = 'rgb(18, 4, 7)';
        sCtx.fillRect(xR - 0.15, p1.gumY, gap + 0.3, Math.min(toothH * 1.1, localH * 0.94));
        sCtx.fillStyle = `rgb(${Math.round(68 * gumFade)}, ${Math.round(16 * gumFade)}, ${Math.round(24 * gumFade)})`;
        sCtx.beginPath();
        sCtx.moveTo(xR - 0.1, p1.gumY);
        sCtx.lineTo(xR + gap + 0.1, p1.gumY);
        sCtx.lineTo(xR + gap * 0.5, p1.gumY + toothH * 0.3);
        sCtx.closePath();
        sCtx.fill();
      }
    }

    const corrW = archRx * 0.42;
    const leftCorr = sCtx.createLinearGradient(leftOuter.x - 4, 0, leftOuter.x + corrW, 0);
    leftCorr.addColorStop(0, 'rgba(12, 2, 4, 0.9)');
    leftCorr.addColorStop(1, 'rgba(12, 2, 4, 0)');
    sCtx.fillStyle = leftCorr;
    sCtx.fillRect(leftOuter.x - 4, -6, corrW + 4, toothH * maxUpperExtScale + 12);

    const rightCorr = sCtx.createLinearGradient(rightOuter.x + 4, 0, rightOuter.x - corrW, 0);
    rightCorr.addColorStop(0, 'rgba(12, 2, 4, 0.9)');
    rightCorr.addColorStop(1, 'rgba(12, 2, 4, 0)');
    sCtx.fillStyle = rightCorr;
    sCtx.fillRect(rightOuter.x - corrW, -6, corrW + 4, toothH * maxUpperExtScale + 12);

    sCtx.restore();

    upperTeethSprite.w = spriteW;
    upperTeethSprite.h = spriteH;
    upperTeethSprite.originX = originX;
    upperTeethSprite.originY = originY;
    upperTeethSprite.qMouthW = qMouthW;
    upperTeethSprite.qOpen = qOpen;
    upperTeethSprite.style = mouthStyle;
    upperTeethSprite.qLum = qLum;
    upperTeethSprite.qBal = qBal;
    upperTeethSprite.qGap = qGap;
    upperTeethSprite.qDentalHash = dentalHash;
    upperTeethSprite.qSpread = qSpread;
    upperTeethSprite.qPuckerHide = qPuckerHide;
    upperTeethSprite.valid = true;
  }

  if (upperTeethSprite.valid && upperTeethSprite.canvas) {
    ctx.drawImage(
      upperTeethSprite.canvas,
      -upperTeethSprite.originX,
      topY - upperTeethSprite.originY
    );
  }
}

/**
 * Draws a 3D-arc-projected lower dental arch anchored flush behind the lower lip rim.
 * Uses cylindrical horseshoe projection slightly recessed inside the upper arch, with
 * Curve-of-Spee molar rise, cosine-law depth shading, and curved 3D gingiva.
 * Kept 100% opaque (shading/recession instead of translucent alpha) so fast jaw opening
 * never shows tongue/cavity ghost bleed-through behind moving lower teeth.
 */
function drawLowerTeethLocal(
  ctx: CanvasRenderingContext2D,
  bottomY: number,
  mouthWidth: number,
  cavityHeight: number,
  openness: number,
  roundness: number,
  mouthStyle: MouthStyle,
  lumScale: number,
  teethBalance: number = 1.0,
  teethGap: number = 1.0,
  timeSec: number = 0,
  dentalConfig?: DentalArchConfig | null,
  dentalHash: number = 0,
  teethSpreadScale: number = 1.0,
  puckerTeethHide: number = 0
) {
  if (mouthStyle === 'beak' || openness < 0.045 || cavityHeight < 5.5) return;
  if (mouthStyle !== 'lips' && !dentalConfig?.lower?.some((t) => t.enabled && t.type !== 'normal')) return;
  if (dentalConfig && dentalConfig.lowerShow === false) return;
  if (puckerTeethHide >= 0.92) return;

  const rawOpenVis = Math.min(1, (openness - 0.045) / 0.14);
  const openVis = rawOpenVis * rawOpenVis * (3 - 2 * rawOpenVis);
  if (openVis < 0.03) return;

  const puckerDim = 1 - Math.max(0, Math.min(1, puckerTeethHide)) * 0.88;
  const roundShade = (1 - Math.min(0.24, roundness * 0.24)) * puckerDim;
  const brightMul = dentalConfig?.enamelBright ?? 1.0;
  const enamelLum = lumScale * brightMul * (0.28 + 0.72 * openVis) * roundShade;
  const gumLum = (0.26 + 0.74 * openVis) * roundShade;

  const customRow = dentalConfig?.lower && dentalConfig.lower.length >= 2 ? dentalConfig.lower : null;
  let maxLowerExtScale = 1.05;
  if (customRow) {
    for (let k = 0; k < customRow.length; k++) {
      const sp = customRow[k];
      if (!sp.enabled || sp.type === 'missing') continue;
      const ext = sp.heightScale + Math.max(0, sp.offsetY);
      if (ext > maxLowerExtScale) maxLowerExtScale = ext;
    }
  }

  let teethCount: number;
  let order: ArrayLike<number>;
  let cumS: ArrayLike<number>;
  if (customRow) {
    teethCount = populateCustomToothLayout(customRow, 'lower', mouthStyle);
    order = _customToothOrder;
    cumS = _customToothCumS;
  } else {
    teethCount = LOWER_LIPS_TEETH.count;
    order = LOWER_LIPS_TEETH.order;
    cumS = LOWER_LIPS_TEETH.cumS;
  }

  const balanceFactor = Math.max(0.5, Math.min(2.0, teethBalance));
  const toothH = Math.min(8.8, Math.max(4.4, mouthWidth * 0.088)) / balanceFactor;

  const safeSpreadScale = Math.max(0.75, Math.min(1.36, teethSpreadScale));
  const qMouthW = Math.round(mouthWidth * 4);
  const qOpen = openness >= 0.24 ? Math.round(openness * 20) : Math.round(openness * 64);
  const qRound = Math.round(roundness * 24);
  const qLum = Math.round(lumScale * 50);
  const qBal = Math.round(teethBalance * 100);
  const qGap = Math.round(teethGap * 100);
  const qSpread = Math.round(safeSpreadScale * 50);
  const qPuckerHide = Math.round(puckerTeethHide * 40);

  const archRx = mouthWidth * 0.368 * safeSpreadScale;
  const spriteW = Math.max(32, Math.ceil(archRx * 2.45 + 28));
  const originY = Math.ceil(toothH * Math.max(1.45, maxLowerExtScale + 0.4) + 14);
  const spriteH = Math.max(24, Math.ceil(originY + 24));
  const originX = spriteW * 0.5;

  if (
    !lowerTeethSprite.valid ||
    !lowerTeethSprite.ctx ||
    lowerTeethSprite.w !== spriteW ||
    lowerTeethSprite.h !== spriteH ||
    lowerTeethSprite.qMouthW !== qMouthW ||
    lowerTeethSprite.qOpen !== qOpen ||
    lowerTeethSprite.qRound !== qRound ||
    lowerTeethSprite.style !== mouthStyle ||
    lowerTeethSprite.qLum !== qLum ||
    lowerTeethSprite.qBal !== qBal ||
    lowerTeethSprite.qGap !== qGap ||
    lowerTeethSprite.qDentalHash !== dentalHash ||
    lowerTeethSprite.qSpread !== qSpread ||
    lowerTeethSprite.qPuckerHide !== qPuckerHide
  ) {
    if (!lowerTeethSprite.canvas) {
      lowerTeethSprite.canvas = document.createElement('canvas');
    }
    if (lowerTeethSprite.canvas.width !== spriteW || lowerTeethSprite.canvas.height !== spriteH) {
      lowerTeethSprite.canvas.width = spriteW;
      lowerTeethSprite.canvas.height = spriteH;
      lowerTeethSprite.ctx = lowerTeethSprite.canvas.getContext('2d');
    } else if (!lowerTeethSprite.ctx) {
      lowerTeethSprite.ctx = lowerTeethSprite.canvas.getContext('2d');
    }
    const sCtx = lowerTeethSprite.ctx;
    if (!sCtx) return;

    sCtx.clearRect(0, 0, spriteW, spriteH);
    sCtx.save();
    sCtx.translate(originX, originY);

    const archRz = archRx * 0.84;
    const camDist = archRx * 2.55;
    const maxPhi = 1.24;

    const recT = Math.max(0, Math.min(1, (openness - 0.14) / 0.2));
    const recSmooth = recT * recT * (3 - 2 * recT);
    const speechRecipLower = recSmooth * (openness - 0.14) * 0.85;
    const revealTuckY = (1 - openVis) * toothH * 0.68;

    const projectLowerPt = (phi: number) => {
      const baseZ = archRz * (1 - Math.cos(phi));
      const z = Math.max(0.1, baseZ + speechRecipLower * 0.3);
      const persp = camDist / (camDist + z);
      const zNorm = z / Math.max(1, archRz);
      return {
        x: archRx * Math.sin(phi) * persp,
        zNorm,
        persp,
        rootY: 4.4 - zNorm * 2.4 + revealTuckY * 0.5,
        edgeY: -toothH * 0.88 * persp - zNorm * 2.0 + revealTuckY,
      };
    };

    const leftOuter = projectLowerPt(-maxPhi * 1.05);
    const rightOuter = projectLowerPt(maxPhi * 1.05);
    const gumGrad = sCtx.createLinearGradient(0, -toothH * 0.35, 0, 9);
    gumGrad.addColorStop(0, `rgb(${Math.round(108 * gumLum)}, ${Math.round(38 * gumLum)}, ${Math.round(48 * gumLum)})`);
    gumGrad.addColorStop(0.55, `rgb(${Math.round(134 * gumLum)}, ${Math.round(52 * gumLum)}, ${Math.round(62 * gumLum)})`);
    gumGrad.addColorStop(1, `rgb(${Math.round(86 * gumLum)}, ${Math.round(26 * gumLum)}, ${Math.round(34 * gumLum)})`);
    sCtx.fillStyle = gumGrad;
    sCtx.beginPath();
    sCtx.moveTo(leftOuter.x - 6, leftOuter.rootY + 9);
    const gumSteps = 28;
    for (let s = 0; s <= gumSteps; s++) {
      const phi = (-1 + (2 * s) / gumSteps) * maxPhi * 1.04;
      const pt = projectLowerPt(phi);
      const scallop = Math.cos(phi * (teethCount * 0.78)) * 0.65;
      const gumCrestY = pt.edgeY + (pt.rootY - pt.edgeY) * 0.56 + scallop;
      sCtx.lineTo(pt.x, gumCrestY);
    }
    sCtx.lineTo(rightOuter.x + 6, rightOuter.rootY + 9);
    sCtx.closePath();
    sCtx.fill();

    for (let oi = 0; oi < teethCount; oi++) {
      const i = order[oi];
      const spec = customRow ? customRow[i] : null;
      const s0 = cumS[i] * 2 - 1;
      const s1 = cumS[i + 1] * 2 - 1;
      const sMid = 0.5 * (s0 + s1);
      const phi0 = s0 * maxPhi;
      const phi1 = s1 * maxPhi;
      const phiMid = sMid * maxPhi;

      const p0 = projectLowerPt(phi0);
      const p1 = projectLowerPt(phi1);
      const pMid = projectLowerPt(phiMid);

      const rawW = Math.max(1.3, p1.x - p0.x);
      const gapScale = Math.max(-2.0, Math.min(3.0, teethGap));
      const gap = Math.min(rawW * 0.42, rawW * 0.064 * gapScale);
      const shiftX = spec ? spec.offsetX * rawW : 0;
      const xL = p0.x + gap * 0.5 + shiftX;
      const xR = p1.x - gap * 0.5 + shiftX;
      const wDraw = Math.max(0.95, xR - xL);
      const xMid = 0.5 * (xL + xR);

      const isCanine = !spec && (i === 2 || i === teethCount - 3);
      const baseH = Math.max(2.8, pMid.rootY - pMid.edgeY);
      const scaledH = spec ? baseH * spec.heightScale : baseH + (isCanine ? 0.5 : 0);
      const shiftY = spec ? spec.offsetY * toothH : 0;
      const crownBotY = pMid.rootY + Math.max(0, -shiftY);
      const crownTopY = crownBotY - scaledH - Math.max(0, shiftY);
      const localH = Math.max(2.6, crownBotY - crownTopY);

      traceAndFillSingleTooth(
        sCtx,
        spec,
        xL,
        xR,
        wDraw,
        xMid,
        crownTopY,
        crownBotY,
        localH,
        false,
        isCanine,
        phiMid,
        enamelLum,
        pMid.persp,
        openVis * roundShade,
        openness
      );

      if (i < teethCount - 1 && gap > 0.1) {
        sCtx.fillStyle = 'rgb(18, 4, 7)';
        sCtx.fillRect(xR - 0.15, pMid.edgeY + 0.3, gap + 0.3, baseH * 0.92);
        sCtx.fillStyle = `rgb(${Math.round(74 * gumLum)}, ${Math.round(22 * gumLum)}, ${Math.round(30 * gumLum)})`;
        sCtx.beginPath();
        sCtx.moveTo(xR - 0.1, pMid.edgeY + baseH * 0.65);
        sCtx.lineTo(xR + gap + 0.1, pMid.edgeY + baseH * 0.65);
        sCtx.lineTo(xR + gap * 0.5, pMid.edgeY + baseH * 0.34);
        sCtx.closePath();
        sCtx.fill();
      }
    }

    const corrW = archRx * 0.36;
    const leftCorr = sCtx.createLinearGradient(leftOuter.x - 4, 0, leftOuter.x + corrW, 0);
    leftCorr.addColorStop(0, 'rgba(14, 3, 6, 0.8)');
    leftCorr.addColorStop(1, 'rgba(14, 3, 6, 0)');
    sCtx.fillStyle = leftCorr;
    sCtx.fillRect(leftOuter.x - 6, -toothH * maxLowerExtScale - 4, corrW + 6, toothH * maxLowerExtScale + 18);

    const rightCorr = sCtx.createLinearGradient(rightOuter.x + 4, 0, rightOuter.x - corrW, 0);
    rightCorr.addColorStop(0, 'rgba(14, 3, 6, 0.8)');
    rightCorr.addColorStop(1, 'rgba(14, 3, 6, 0)');
    sCtx.fillStyle = rightCorr;
    sCtx.fillRect(rightOuter.x - corrW, -toothH * maxLowerExtScale - 4, corrW + 6, toothH * maxLowerExtScale + 18);

    sCtx.restore();

    lowerTeethSprite.w = spriteW;
    lowerTeethSprite.h = spriteH;
    lowerTeethSprite.originX = originX;
    lowerTeethSprite.originY = originY;
    lowerTeethSprite.qMouthW = qMouthW;
    lowerTeethSprite.qOpen = qOpen;
    lowerTeethSprite.qRound = qRound;
    lowerTeethSprite.style = mouthStyle;
    lowerTeethSprite.qLum = qLum;
    lowerTeethSprite.qBal = qBal;
    lowerTeethSprite.qGap = qGap;
    lowerTeethSprite.qDentalHash = dentalHash;
    lowerTeethSprite.qSpread = qSpread;
    lowerTeethSprite.qPuckerHide = qPuckerHide;
    lowerTeethSprite.valid = true;
  }

  if (lowerTeethSprite.valid && lowerTeethSprite.canvas) {
    ctx.drawImage(
      lowerTeethSprite.canvas,
      -lowerTeethSprite.originX,
      bottomY - lowerTeethSprite.originY
    );
  }
  void timeSec;
}

/**
 * Draws an anatomically grounded, complete 3-part 3D tongue inside local mouth (u, v) coordinates:
 * - 舌根 (Tongue Root): posterior pharyngeal/mandibular base anchored deep inside the back cavity
 * - 舌身 (Tongue Body): muscular dorsum with 3D lateral borders, median sulcus, and moisture sheen
 * - 舌头/舌尖 (Tongue Tip): articulated anterior apex that reaches all the way UP to upper palate/teeth
 *   (d/t/n/l, zh/ch/sh/r/er) or rests all the way DOWN onto the lower jaw/teeth floor (a/o/g/k/h).
 */
function drawTongueLocal(
  ctx: CanvasRenderingContext2D,
  palateY: number,
  teethEdgeY: number,
  bottomY: number,
  lowerTeethCrownY: number,
  mouthSpan: number,
  openness: number,
  tongueLift: number,
  tongueCurl: number,
  tongueBlade: number,
  tongueProtrusion: number,
  roundness: number,
  mouthStyle: MouthStyle,
  lumScale: number,
  timeSec: number = 0
) {
  if (openness < 0.05) return;
  const cavityH = bottomY - palateY;
  if (cavityH < 3.0) return;

  // Preserve tongue legibility inside rounded vowels ("OO/OH") while respecting tunnel occlusion
  const roundOcc = 1 - Math.min(0.22, roundness * 0.24);
  const vis = Math.min(1, (openness - 0.05) / 0.09) * roundOcc;
  if (vis < 0.04) return;

  const smooth01 = (edge0: number, edge1: number, x: number) => {
    const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-5, edge1 - edge0)));
    return t * t * (3 - 2 * t);
  };

  // Subtle slow organic tongue posture drift quantized at 4Hz so sustained vowels cache cleanly
  const qTimeSec = Math.floor(timeSec * 4) * 0.25;
  const openIntensity = smooth01(0.08, 0.5, openness);
  const rawNoiseX =
    Math.sin(qTimeSec * 2.15 + 0.7) * 0.65 +
    Math.cos(qTimeSec * 3.45 + 1.9) * 0.35;
  const rawNoiseY =
    Math.cos(qTimeSec * 1.95 + 1.4) * 0.6 +
    Math.sin(qTimeSec * 3.15 + 0.6) * 0.4;

  const maxDispX = Math.min(0.32, mouthSpan * 0.0035) * openIntensity;
  const maxDispY = Math.min(0.45, cavityH * 0.012) * openIntensity;

  const microDispX = rawNoiseX * maxDispX;
  const microDispY = rawNoiseY * maxDispY;

  const lift = Math.max(0, Math.min(1, tongueLift));
  const curl = Math.max(0, Math.min(1, tongueCurl));
  const blade = Math.max(0, Math.min(1, tongueBlade));
  const prot = Math.max(0, Math.min(1, tongueProtrusion));

  // Actual vertical clearance between upper and lower incisors:
  // If teeth are closed or nearly closed, tongue MUST retract backward & downward behind teeth
  const interDentalGapPx = lowerTeethCrownY - teethEdgeY;
  const closedTeethFactor = mouthStyle === 'lips' ? smooth01(2.2, 0.25, interDentalGapPx) : 0;

  // Responsive reach curves with automatic closed-bite retraction
  const rawUp = Math.max(lift, curl * 0.94);
  const upReach = smooth01(0.14, 0.84, rawUp) * (1 - closedTeethFactor * 0.85);
  const curlDrive = smooth01(0.18, 0.84, curl) * (1 - closedTeethFactor * 0.85);
  const bladeDominance = Math.max(0, blade - rawUp * 0.48) * (1 - prot);
  const bladeReach = smooth01(0.14, 0.86, bladeDominance) * (1 - closedTeethFactor * 0.45);
  const effProt = prot * (1 - closedTeethFactor);

  // Keep entire tongue strictly inside inner dental arch so dark buccal corridors remain visible
  const baseWidth =
    mouthStyle === 'beak'
      ? mouthSpan * 0.38
      : mouthStyle === 'muzzle'
        ? mouthSpan * 0.46
        : mouthSpan * 0.45;

  const effectiveLift = Math.max(upReach, bladeReach * 0.55);
  const retractNarrow = 1 - closedTeethFactor * 0.14;
  const tongueW = Math.max(
    baseWidth * 0.78,
    baseWidth * (1.0 - upReach * 0.08 - curlDrive * 0.05 + bladeReach * 0.04) * retractNarrow
  );

  // Upper alveolar/palate contact sits BEHIND the upper incisors; lower resting contact sits
  // on the lingual inner margin / lower gingiva BELOW the lower incisal edge (never between teeth!)
  const safePalateY = palateY + (mouthStyle === 'beak' ? 0.9 : 0.45);
  const upperJawContactY =
    mouthStyle === 'lips'
      ? Math.max(
          safePalateY,
          Math.min(
            bottomY - 2.4,
            teethEdgeY - Math.min(2.0, Math.max(0.6, (teethEdgeY - safePalateY) * 0.34))
          )
        )
      : safePalateY;

  const lowerLingualRestY =
    mouthStyle === 'lips'
      ? Math.max(
          upperJawContactY + 1.8,
          Math.min(
            bottomY - 0.7,
            lowerTeethCrownY + Math.max(1.3, (bottomY - lowerTeethCrownY) * 0.38) + closedTeethFactor * 1.4
          )
        )
      : Math.max(upperJawContactY + 2.0, bottomY - Math.max(1.2, cavityH * 0.1));

  const biteMidY = Math.max(
    safePalateY + 1.0,
    Math.min(bottomY - 1.4, 0.5 * (teethEdgeY + lowerTeethCrownY))
  );

  const floorEdgeY = bottomY + 2.2;

  // 1) 舌尖 (Tip): rests gently against inner lower incisor base/gingiva at rest & on palatals/sibilants;
  // only lifts toward posterior alveolar/palate contact when alveolar/retroflex consonants open the jaw
  const tipLiftY = lowerLingualRestY + (upperJawContactY - lowerLingualRestY) * upReach;
  const rawTipApexY =
    effProt > 0.22
      ? tipLiftY + (biteMidY - tipLiftY) * effProt
      : bladeReach > 0.18 && upReach < 0.42
        ? lowerLingualRestY
        : tipLiftY;
  const unshiftedTipY = Math.max(
    Math.min(safePalateY, upperJawContactY - 0.3),
    Math.min(bottomY - 0.7, rawTipApexY)
  );
  // Enforce lower-incisor lingual tuck whenever not actively articulating an alveolar/retroflex ceiling contact
  const tipApexY =
    upReach < 0.42 && effProt <= 0.22
      ? Math.max(unshiftedTipY + microDispY * 0.45, lowerLingualRestY)
      : Math.min(bottomY - 0.6, Math.max(safePalateY, unshiftedTipY + microDispY * 0.75));

  const tipMidX = microDispX * 0.65;
  const bodyMidX = microDispX * 0.4;

  // 2) 舌根 (Root): anchored deep in posterior pharyngeal floor (zero lateral slide)
  const rootVisSpan = Math.min(
    cavityH * 0.56,
    Math.max(4.8, cavityH * (0.34 + bladeReach * 0.14 + (1 - upReach) * 0.08))
  );
  const baseRootTopY = Math.max(
    safePalateY + Math.min(cavityH * 0.26, 6.2),
    Math.min(bottomY - 2.8, lowerLingualRestY - rootVisSpan)
  );
  const rootTopY = Math.max(
    safePalateY + Math.min(cavityH * 0.26, 6.2),
    Math.min(bottomY - 2.8, baseRootTopY + microDispY * 0.2)
  );

  // 3) 舌背/舌身 (Dorsum/Body): gently arched at rest behind teeth ("略拱，舌背可轻贴硬腭前部，但不压、不穿模"),
  // rising softly for palatals (j/q/x/i), dipping smoothly for open low vowels
  const dorsalArchY = Math.max(
    upperJawContactY + 0.9,
    safePalateY + Math.max(1.2, cavityH * 0.14)
  );
  const restArchCrestY = Math.max(
    dorsalArchY + 0.6,
    Math.min(
      lowerTeethCrownY + Math.max(0.2, cavityH * 0.05),
      Math.max(teethEdgeY + 0.5, lowerTeethCrownY - Math.max(0.8, cavityH * 0.14))
    )
  ) + closedTeethFactor * 1.3;

  let bodyCrestY: number;
  if (bladeReach > 0.18 && upReach < 0.72) {
    bodyCrestY = restArchCrestY + (dorsalArchY - restArchCrestY) * bladeReach;
  } else if (upReach > 0.38) {
    bodyCrestY = tipApexY + (rootTopY - tipApexY) * (0.4 - curlDrive * 0.08);
  } else {
    // Relaxed arched rest / low vowel: gently domed dorsum behind lower incisors without protruding
    const lowVowelDrop = smooth01(0.32, 0.78, openness) * Math.min(4.2, cavityH * 0.16);
    bodyCrestY = Math.min(tipApexY - 0.6, restArchCrestY + lowVowelDrop);
  }
  bodyCrestY = Math.max(safePalateY + 0.6, Math.min(bottomY - 1.1, bodyCrestY + microDispY * 0.5));

  // Sublingual underside lift when anterior tip elevates or curls upward toward upper alveolar ridge
  const tipAirDrive = Math.max(
    upReach * (1 - bladeReach * 0.7) * (1 - effProt * 0.55),
    curlDrive * 0.95
  );
  const subArchFactor = Math.max(0, (tipAirDrive - 0.34) / 0.66);
  const subArchLift = subArchFactor * Math.min(10.5, cavityH * 0.34);
  const underCenterY = Math.max(tipApexY + 2.6, floorEdgeY - subArchLift);

  ctx.save();

  // Hard anatomical containment clip inside oral cavity roof & jaw floor
  const clipRoofY = effProt > 0.22 ? Math.min(palateY, teethEdgeY - 0.5) : palateY - 0.2;
  ctx.beginPath();
  ctx.rect(-mouthSpan * 0.52, clipRoofY, mouthSpan * 1.04, floorEdgeY - clipRoofY + 0.8);
  ctx.clip();

  // Mucosal palette calibrated to portrait luminance & recessed depth when bite is closed
  const retractShade = 1 - closedTeethFactor * 0.28;
  const tipGain = (0.96 + Math.max(upReach, curlDrive * 0.8, bladeReach * 0.45, effProt * 0.85) * 0.12) * retractShade;
  const rTip = Math.min(242, Math.round((mouthStyle === 'muzzle' ? 222 : 214) * lumScale * tipGain));
  const gTip = Math.min(162, Math.round((mouthStyle === 'muzzle' ? 122 : 116) * lumScale * tipGain));
  const bTip = Math.min(174, Math.round((mouthStyle === 'muzzle' ? 132 : 126) * lumScale * tipGain));

  const rBody = Math.min(218, Math.round(182 * lumScale * retractShade));
  const gBody = Math.min(122, Math.round(88 * lumScale * retractShade));
  const bBody = Math.min(134, Math.round(98 * lumScale * retractShade));

  const rRoot = Math.min(166, Math.round(126 * lumScale * retractShade));
  const gRoot = Math.min(78, Math.round(48 * lumScale * retractShade));
  const bRoot = Math.min(90, Math.round(58 * lumScale * retractShade));

  // -------------------------------------------------------------------------
  // PART 1: 舌根 (Posterior Tongue Root) anchored deep in back of oral cavity
  // -------------------------------------------------------------------------
  const rootW = tongueW * (mouthStyle === 'beak' ? 0.94 : 1.04);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-rootW * 0.5, floorEdgeY);
  ctx.bezierCurveTo(
    -rootW * 0.46,
    rootTopY + cavityH * 0.08,
    -rootW * 0.28,
    rootTopY,
    0,
    rootTopY
  );
  ctx.bezierCurveTo(
    rootW * 0.28,
    rootTopY,
    rootW * 0.46,
    rootTopY + cavityH * 0.08,
    rootW * 0.5,
    floorEdgeY
  );
  ctx.closePath();

  const rootGrad = ctx.createLinearGradient(0, rootTopY, 0, floorEdgeY);
  rootGrad.addColorStop(0, `rgba(${rRoot}, ${gRoot}, ${bRoot}, ${0.95 * vis})`);
  rootGrad.addColorStop(0.55, `rgba(${Math.round(rRoot * 0.7)}, ${Math.round(gRoot * 0.64)}, ${Math.round(bRoot * 0.66)}, ${0.97 * vis})`);
  rootGrad.addColorStop(1, `rgba(48, 12, 18, ${0.98 * vis})`);
  ctx.fillStyle = rootGrad;
  ctx.fill();

  ctx.clip();
  const rootTopShadow = ctx.createLinearGradient(0, palateY, 0, rootTopY + Math.max(4.5, cavityH * 0.18));
  rootTopShadow.addColorStop(0, `rgba(14, 2, 5, ${0.62 * vis})`);
  rootTopShadow.addColorStop(1, 'rgba(14, 2, 5, 0)');
  ctx.fillStyle = rootTopShadow;
  ctx.fillRect(-rootW * 0.55, palateY, rootW * 1.1, rootTopY - palateY + cavityH * 0.22);

  if (cavityH > 7.5 && mouthStyle !== 'beak') {
    ctx.strokeStyle = `rgba(54, 14, 22, ${0.42 * vis})`;
    ctx.lineWidth = Math.max(1.0, mouthSpan * 0.014);
    ctx.beginPath();
    ctx.moveTo(-rootW * 0.3, rootTopY + Math.max(1.8, cavityH * 0.05));
    ctx.quadraticCurveTo(0, rootTopY + Math.max(4.0, cavityH * 0.13), rootW * 0.3, rootTopY + Math.max(1.8, cavityH * 0.05));
    ctx.stroke();
  }
  ctx.restore();

  // Sublingual cavity shadow beneath elevated/curled anterior tongue
  if ((upReach > 0.34 || curlDrive > 0.26) && cavityH > 5.5 && bladeReach < 0.45) {
    const subShadowStrength = Math.max(upReach, curlDrive * 0.94);
    ctx.fillStyle = `rgba(16, 2, 5, ${(0.52 + curlDrive * 0.16) * Math.min(1, (subShadowStrength - 0.26) / 0.6) * vis})`;
    ctx.beginPath();
    ctx.ellipse(
      tipMidX * 0.4,
      bottomY - Math.max(1.2, cavityH * 0.09),
      Math.max(1.5, tongueW * (0.38 - curlDrive * 0.04)),
      Math.max(1.8, cavityH * (0.14 + curlDrive * 0.06)),
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }

  // -------------------------------------------------------------------------
  // PART 2 & 3: 舌背/舌身 (Relaxed Arched Dorsum) + 舌尖 (Broad Soft Tip)
  // -------------------------------------------------------------------------
  const bodyW = tongueW * (mouthStyle === 'beak' ? 0.88 : 0.95 + bladeReach * 0.05);
  const bodyBaseY =
    upReach > 0.38
      ? underCenterY
      : Math.min(floorEdgeY, Math.max(bodyCrestY + 3.0, bottomY + 1.4));
  const bodyTopY = Math.min(bodyCrestY, tipApexY + Math.max(1.5, cavityH * 0.12));

  ctx.save();
  ctx.beginPath();
  if (mouthStyle === 'beak') {
    ctx.moveTo(-bodyW * 0.46, bodyBaseY);
    ctx.quadraticCurveTo(bodyMidX, Math.min(bodyTopY, tipApexY), bodyW * 0.46, bodyBaseY);
    ctx.quadraticCurveTo(bodyMidX * 0.5, underCenterY, -bodyW * 0.46, bodyBaseY);
  } else {
    const bodyShoulderW = bodyW * (0.38 + bladeReach * 0.06 - curlDrive * 0.04);
    const bodyShoulderY = bodyTopY + cavityH * (0.04 + (1 - effectiveLift) * 0.03);
    ctx.moveTo(-bodyW * 0.48, bodyBaseY);
    ctx.bezierCurveTo(
      -bodyW * 0.46,
      bodyShoulderY,
      -bodyShoulderW + bodyMidX,
      bodyTopY,
      bodyMidX,
      bodyTopY
    );
    ctx.bezierCurveTo(
      bodyShoulderW + bodyMidX,
      bodyTopY,
      bodyW * 0.46,
      bodyShoulderY,
      bodyW * 0.48,
      bodyBaseY
    );
    ctx.quadraticCurveTo(bodyMidX * 0.5, bodyBaseY + (subArchLift > 0.45 ? 0 : 1.0), -bodyW * 0.48, bodyBaseY);
  }
  ctx.closePath();

  const bodyGrad = ctx.createLinearGradient(0, Math.min(bodyTopY, tipApexY), 0, bodyBaseY);
  bodyGrad.addColorStop(0, `rgba(${rBody}, ${gBody}, ${bBody}, ${0.98 * vis})`);
  bodyGrad.addColorStop(0.58, `rgba(${Math.round(rBody * 0.84)}, ${Math.round(gBody * 0.76)}, ${Math.round(bBody * 0.78)}, ${0.99 * vis})`);
  bodyGrad.addColorStop(1, `rgba(${Math.round(rRoot * 0.8)}, ${Math.round(gRoot * 0.74)}, ${Math.round(bRoot * 0.76)}, ${0.99 * vis})`);
  ctx.fillStyle = bodyGrad;
  ctx.fill();

  ctx.save();
  ctx.clip();

  // 3D lateral buccal-corridor rim occlusion defining tongue margins clearly inside dark oral vault
  const sideShadow = ctx.createRadialGradient(
    bodyMidX * 0.5,
    (bodyTopY + bodyBaseY) * 0.48,
    Math.max(1, bodyW * 0.18),
    bodyMidX * 0.5,
    (bodyTopY + bodyBaseY) * 0.48,
    Math.max(2, bodyW * 0.54)
  );
  sideShadow.addColorStop(0, 'rgba(0, 0, 0, 0)');
  sideShadow.addColorStop(0.72, `rgba(38, 8, 12, ${0.18 * vis})`);
  sideShadow.addColorStop(1, `rgba(18, 3, 6, ${0.46 * vis})`);
  ctx.fillStyle = sideShadow;
  ctx.fillRect(-bodyW * 0.6, bodyTopY - 4, bodyW * 1.2, bodyBaseY - bodyTopY + 10);

  // Soft palatal/upper-dental ambient occlusion over upper dorsum ("口腔暗部", prevents flat pasted look)
  const palateShadowH = Math.max(2.6, Math.min(7.5, cavityH * 0.24));
  const palateOcclusion = ctx.createLinearGradient(0, bodyTopY - 0.5, 0, bodyTopY + palateShadowH);
  palateOcclusion.addColorStop(0, `rgba(16, 3, 6, ${(0.42 + closedTeethFactor * 0.22) * vis})`);
  palateOcclusion.addColorStop(1, 'rgba(16, 3, 6, 0)');
  ctx.fillStyle = palateOcclusion;
  ctx.fillRect(-bodyW * 0.6, bodyTopY - 1, bodyW * 1.2, palateShadowH + 1);

  // Median lingual sulcus (舌中沟) along Tongue Body
  if (curlDrive < 0.45 && mouthStyle !== 'beak') {
    const sulcusAlpha = 0.32 * (1 - curlDrive * 1.7) * vis;
    ctx.strokeStyle = `rgba(84, 20, 30, ${sulcusAlpha})`;
    ctx.lineWidth = Math.max(1.0, mouthSpan * 0.013);
    ctx.beginPath();
    ctx.moveTo(bodyMidX, bodyTopY + cavityH * 0.04);
    ctx.lineTo(bodyMidX * 0.4, Math.min(bottomY - 0.8, bodyBaseY - 1.2));
    ctx.stroke();

    ctx.fillStyle = `rgba(250, 214, 222, ${(0.09 + bladeReach * 0.05) * retractShade * vis})`;
    const sheenY = bodyTopY + Math.max(1.6, cavityH * 0.12);
    const sheenRx = Math.max(1.0, bodyW * 0.13);
    const sheenRy = Math.max(0.8, cavityH * 0.05);
    ctx.beginPath();
    ctx.ellipse(-bodyW * 0.13 + bodyMidX, sheenY, sheenRx, sheenRy, -0.14, 0, Math.PI * 2);
    ctx.ellipse(bodyW * 0.13 + bodyMidX, sheenY, sheenRx, sheenRy, 0.14, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.restore();

  // -------------------------------------------------------------------------
  // PART 3: 舌尖 (Broad, Soft, Natural Anterior Cushion — never sharp/pointy)
  // -------------------------------------------------------------------------
  const tipWidth =
    tongueW *
    Math.max(
      0.46,
      0.62 - upReach * 0.08 - curlDrive * 0.08 + (1 - upReach) * 0.05
    );
  const tipDepth = Math.max(3.0, Math.min(cavityH * 0.34, mouthSpan * 0.13));
  const tipRearY =
    upReach > 0.38
      ? Math.min(bodyBaseY, tipApexY + tipDepth)
      : Math.max(bodyTopY + 1.0, tipApexY - tipDepth * 0.55);

  ctx.save();
  ctx.beginPath();
  if (upReach > 0.38 || curlDrive > 0.28) {
    // Broad rounded upward-reaching / curled anterior tip lobe touching upper alveolar ridge
    ctx.moveTo(-tipWidth * 0.52, tipRearY);
    ctx.bezierCurveTo(
      -tipWidth * 0.5,
      tipApexY + (tipRearY - tipApexY) * 0.18,
      -tipWidth * 0.36 + tipMidX,
      tipApexY,
      tipMidX,
      tipApexY
    );
    ctx.bezierCurveTo(
      tipWidth * 0.36 + tipMidX,
      tipApexY,
      tipWidth * 0.5,
      tipApexY + (tipRearY - tipApexY) * 0.18,
      tipWidth * 0.52,
      tipRearY
    );
    ctx.quadraticCurveTo(tipMidX * 0.4, Math.min(underCenterY, tipRearY + 1.5), -tipWidth * 0.52, tipRearY);
  } else {
    // Broad soft resting tip tucked cleanly behind lower incisors / lower gingiva
    const tipTopEdgeY = Math.min(tipApexY - 2.2, tipRearY);
    ctx.moveTo(-tipWidth * 0.54, tipTopEdgeY);
    ctx.bezierCurveTo(
      -tipWidth * 0.48,
      tipApexY - (tipApexY - tipTopEdgeY) * 0.12,
      -tipWidth * 0.36 + tipMidX,
      tipApexY + 0.5,
      tipMidX,
      tipApexY + 0.5
    );
    ctx.bezierCurveTo(
      tipWidth * 0.36 + tipMidX,
      tipApexY + 0.5,
      tipWidth * 0.48,
      tipApexY - (tipApexY - tipTopEdgeY) * 0.12,
      tipWidth * 0.54,
      tipTopEdgeY
    );
    ctx.quadraticCurveTo(tipMidX * 0.4, tipTopEdgeY - 1.0, -tipWidth * 0.54, tipTopEdgeY);
  }
  ctx.closePath();

  const tipGrad = ctx.createLinearGradient(
    0,
    Math.min(tipApexY, tipRearY),
    0,
    Math.max(tipApexY, tipRearY) + 1
  );
  if (upReach > 0.38 || curlDrive > 0.28) {
    tipGrad.addColorStop(0, `rgba(${rTip}, ${gTip}, ${bTip}, ${0.98 * vis})`);
    tipGrad.addColorStop(0.62, `rgba(${rBody}, ${gBody}, ${bBody}, ${0.96 * vis})`);
    tipGrad.addColorStop(1, `rgba(${Math.round(rBody * 0.8)}, ${Math.round(gBody * 0.7)}, ${Math.round(bBody * 0.74)}, ${0.9 * vis})`);
  } else {
    tipGrad.addColorStop(0, `rgba(${rBody}, ${gBody}, ${bBody}, ${0.92 * vis})`);
    tipGrad.addColorStop(0.58, `rgba(${rTip}, ${gTip}, ${bTip}, ${0.96 * vis})`);
    tipGrad.addColorStop(1, `rgba(${Math.round(rTip * 0.84)}, ${Math.round(gTip * 0.78)}, ${Math.round(bTip * 0.8)}, ${0.96 * vis})`);
  }
  ctx.fillStyle = tipGrad;
  ctx.fill();

  ctx.save();
  ctx.clip();

  if (mouthStyle !== 'beak' && curlDrive > 0.24 && cavityH > 5.5) {
    const curlAlpha = Math.min(1, (curlDrive - 0.24) / 0.52) * vis;
    const underH = Math.max(2.2, Math.min(cavityH * 0.28, (underCenterY - tipApexY) * 0.56));
    const underMidY = tipApexY + underH * 0.82;
    ctx.fillStyle = `rgba(82, 24, 34, ${0.52 * curlAlpha})`;
    ctx.beginPath();
    ctx.ellipse(
      tipMidX * 0.6,
      underMidY,
      Math.max(1.2, tipWidth * 0.34),
      Math.max(1.0, underH * 0.6),
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();

    ctx.strokeStyle = `rgba(175, 92, 106, ${0.52 * curlAlpha})`;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(tipMidX, tipApexY + 2.0);
    ctx.lineTo(tipMidX * 0.35, Math.min(underCenterY - 0.5, underMidY + underH * 0.75));
    ctx.stroke();

    ctx.strokeStyle = `rgba(248, 206, 214, ${0.38 * curlAlpha})`;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(-tipWidth * 0.28 + tipMidX, tipApexY + 1.8);
    ctx.quadraticCurveTo(tipMidX, tipApexY + 0.35, tipWidth * 0.28 + tipMidX, tipApexY + 1.8);
    ctx.stroke();
  }

  if (bladeReach > 0.2 && upReach < 0.65) {
    const bladeAlpha = Math.min(1, bladeReach / 0.65) * vis;
    ctx.fillStyle = `rgba(24, 5, 8, ${0.34 * bladeAlpha})`;
    ctx.fillRect(-tipWidth * 0.6 + tipMidX, tipApexY - 3, tipWidth * 1.2, 5);
  }

  if (upReach > 0.45) {
    const contactAlpha = Math.min(0.34, (upReach - 0.45) * 0.58) * vis;
    ctx.fillStyle = `rgba(24, 4, 8, ${contactAlpha})`;
    ctx.fillRect(-tipWidth * 0.6 + tipMidX, tipApexY - 0.4, tipWidth * 1.2, 1.8);
  }

  const tipSheenY =
    upReach > 0.38
      ? tipApexY + Math.max(1.4, cavityH * 0.08)
      : tipApexY - Math.max(1.1, cavityH * 0.05);
  ctx.fillStyle = `rgba(252, 222, 228, ${(0.12 + effectiveLift * 0.06 + effProt * 0.05) * retractShade * vis})`;
  ctx.beginPath();
  ctx.ellipse(
    -tipWidth * 0.04 + tipMidX,
    tipSheenY,
    Math.max(1.0, tipWidth * 0.2),
    Math.max(0.75, Math.min(2.2, cavityH * 0.05)),
    -0.06,
    0,
    Math.PI * 2
  );
  ctx.fill();

  ctx.strokeStyle = `rgba(104, 30, 42, ${0.28 * vis})`;
  ctx.lineWidth = 0.85;
  ctx.stroke();

  ctx.restore();
  ctx.restore();
  ctx.restore();
}

/**
 * Renders the anterior tongue-tip cushion cleanly between the upper and lower biting teeth
 * ONLY during true interdental articulation (`th`) when dental clearance exists (>= 2.0px).
 */
function drawInterdentalTipLocal(
  ctx: CanvasRenderingContext2D,
  upperTeethEdgeY: number,
  lowerTeethCrownY: number,
  bottomY: number,
  mouthSpan: number,
  openness: number,
  tongueProtrusion: number,
  mouthStyle: MouthStyle,
  lumScale: number
) {
  const interDentalGapPx = lowerTeethCrownY - upperTeethEdgeY;
  if (mouthStyle !== 'lips' || openness < 0.16 || tongueProtrusion <= 0.32 || interDentalGapPx < 2.0) return;
  const protVis =
    Math.min(1, (tongueProtrusion - 0.32) / 0.42) *
    Math.min(1, (openness - 0.16) / 0.1) *
    Math.min(1, (interDentalGapPx - 2.0) / 2.2);
  if (protVis < 0.05) return;

  const biteGap = Math.max(2.5, interDentalGapPx);
  const tipTopY = Math.min(bottomY - 2.2, upperTeethEdgeY - 0.25);
  const tipBotY = Math.min(
    bottomY - 0.6,
    Math.max(tipTopY + 3.2, lowerTeethCrownY + Math.min(3.4, biteGap * 0.35))
  );
  const tipW = mouthSpan * (0.32 + protVis * 0.05);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-tipW * 0.5, tipBotY);
  ctx.quadraticCurveTo(-tipW * 0.42, tipTopY, 0, tipTopY);
  ctx.quadraticCurveTo(tipW * 0.42, tipTopY, tipW * 0.5, tipBotY);
  ctx.quadraticCurveTo(0, tipBotY + 1.2, -tipW * 0.5, tipBotY);
  ctx.closePath();

  const rTop = Math.min(246, Math.round(220 * lumScale));
  const gTop = Math.min(164, Math.round(120 * lumScale));
  const bTop = Math.min(176, Math.round(130 * lumScale));
  const grad = ctx.createLinearGradient(0, tipTopY, 0, tipBotY + 1);
  grad.addColorStop(0, `rgba(${rTop}, ${gTop}, ${bTop}, ${0.96 * protVis})`);
  grad.addColorStop(0.6, `rgba(${Math.round(rTop * 0.88)}, ${Math.round(gTop * 0.8)}, ${Math.round(bTop * 0.82)}, ${0.98 * protVis})`);
  grad.addColorStop(1, `rgba(118, 44, 54, ${0.88 * protVis})`);
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.save();
  ctx.clip();
  ctx.fillStyle = `rgba(38, 8, 12, ${0.32 * protVis})`;
  ctx.fillRect(-tipW * 0.55, tipTopY - 0.5, tipW * 1.1, 1.5);
  ctx.fillStyle = `rgba(252, 224, 230, ${0.2 * protVis})`;
  ctx.beginPath();
  ctx.ellipse(0, (tipTopY + tipBotY) * 0.48, tipW * 0.15, 1.0, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.restore();
}

const _rgbScratch = new Float64Array(3);

/**
 * Zero-allocation bilinear sample into a 3-element scratch buffer.
 */
function sampleBilinearInto(
  pixels: Uint8ClampedArray,
  w: number,
  h: number,
  x: number,
  y: number,
  outRgb: Float64Array
): void {
  const cx = Math.max(0, Math.min(w - 1.001, x));
  const cy = Math.max(0, Math.min(h - 1.001, y));
  const x0 = cx | 0;
  const y0 = cy | 0;
  const x1 = x0 + 1;
  const y1 = y0 + 1;
  const fx = cx - x0;
  const fy = cy - y0;
  const w00 = (1 - fx) * (1 - fy);
  const w10 = fx * (1 - fy);
  const w01 = (1 - fx) * fy;
  const w11 = fx * fy;

  const i00 = (y0 * w + x0) * 4;
  const i10 = (y0 * w + x1) * 4;
  const i01 = (y1 * w + x0) * 4;
  const i11 = (y1 * w + x1) * 4;

  outRgb[0] =
    pixels[i00] * w00 +
    pixels[i10] * w10 +
    pixels[i01] * w01 +
    pixels[i11] * w11;
  outRgb[1] =
    pixels[i00 + 1] * w00 +
    pixels[i10 + 1] * w10 +
    pixels[i01 + 1] * w01 +
    pixels[i11 + 1] * w11;
  outRgb[2] =
    pixels[i00 + 2] * w00 +
    pixels[i10 + 2] * w10 +
    pixels[i01 + 2] * w01 +
    pixels[i11 + 2] * w11;
}

/**
 * Zero-allocation Catmull-Rom bicubic sample with local 2x2 anti-ringing clamp.
 * Preserves sharp lip contours, skin texture, and facial features during high-speed speech warps.
 */
function sampleCrispBicubicInto(
  pixels: Uint8ClampedArray,
  w: number,
  h: number,
  x: number,
  y: number,
  outRgb: Float64Array,
  antiRingTol = 5
): void {
  if (x < 1 || y < 1 || x >= w - 2.001 || y >= h - 2.001) {
    sampleBilinearInto(pixels, w, h, x, y, outRgb);
    return;
  }

  const x1 = x | 0;
  const y1 = y | 0;
  const fx = x - x1;
  const fy = y - y1;
  const fx2 = fx * fx;
  const fx3 = fx2 * fx;
  const fy2 = fy * fy;
  const fy3 = fy2 * fy;

  const wx0 = -0.5 * fx + fx2 - 0.5 * fx3;
  const wx1 = 1 - 2.5 * fx2 + 1.5 * fx3;
  const wx2 = 0.5 * fx + 2 * fx2 - 1.5 * fx3;
  const wx3 = -0.5 * fx2 + 0.5 * fx3;

  const wy0 = -0.5 * fy + fy2 - 0.5 * fy3;
  const wy1 = 1 - 2.5 * fy2 + 1.5 * fy3;
  const wy2 = 0.5 * fy + 2 * fy2 - 1.5 * fy3;
  const wy3 = -0.5 * fy2 + 0.5 * fy3;

  const rowStride = w * 4;
  const baseX = (x1 - 1) * 4;
  const rOff0 = (y1 - 1) * rowStride + baseX;
  const rOff1 = rOff0 + rowStride;
  const rOff2 = rOff1 + rowStride;
  const rOff3 = rOff2 + rowStride;

  const accR =
    (pixels[rOff0] * wx0 + pixels[rOff0 + 4] * wx1 + pixels[rOff0 + 8] * wx2 + pixels[rOff0 + 12] * wx3) * wy0 +
    (pixels[rOff1] * wx0 + pixels[rOff1 + 4] * wx1 + pixels[rOff1 + 8] * wx2 + pixels[rOff1 + 12] * wx3) * wy1 +
    (pixels[rOff2] * wx0 + pixels[rOff2 + 4] * wx1 + pixels[rOff2 + 8] * wx2 + pixels[rOff2 + 12] * wx3) * wy2 +
    (pixels[rOff3] * wx0 + pixels[rOff3 + 4] * wx1 + pixels[rOff3 + 8] * wx2 + pixels[rOff3 + 12] * wx3) * wy3;
  const accG =
    (pixels[rOff0 + 1] * wx0 + pixels[rOff0 + 5] * wx1 + pixels[rOff0 + 9] * wx2 + pixels[rOff0 + 13] * wx3) * wy0 +
    (pixels[rOff1 + 1] * wx0 + pixels[rOff1 + 5] * wx1 + pixels[rOff1 + 9] * wx2 + pixels[rOff1 + 13] * wx3) * wy1 +
    (pixels[rOff2 + 1] * wx0 + pixels[rOff2 + 5] * wx1 + pixels[rOff2 + 9] * wx2 + pixels[rOff2 + 13] * wx3) * wy2 +
    (pixels[rOff3 + 1] * wx0 + pixels[rOff3 + 5] * wx1 + pixels[rOff3 + 9] * wx2 + pixels[rOff3 + 13] * wx3) * wy3;
  const accB =
    (pixels[rOff0 + 2] * wx0 + pixels[rOff0 + 6] * wx1 + pixels[rOff0 + 10] * wx2 + pixels[rOff0 + 14] * wx3) * wy0 +
    (pixels[rOff1 + 2] * wx0 + pixels[rOff1 + 6] * wx1 + pixels[rOff1 + 10] * wx2 + pixels[rOff1 + 14] * wx3) * wy1 +
    (pixels[rOff2 + 2] * wx0 + pixels[rOff2 + 6] * wx1 + pixels[rOff2 + 10] * wx2 + pixels[rOff2 + 14] * wx3) * wy2 +
    (pixels[rOff3 + 2] * wx0 + pixels[rOff3 + 6] * wx1 + pixels[rOff3 + 10] * wx2 + pixels[rOff3 + 14] * wx3) * wy3;

  // Clamp subtle cubic overshoot to local 2x2 neighborhood bounds (+5 tolerance) to eliminate halos
  const i00 = y1 * rowStride + x1 * 4;
  const i10 = i00 + 4;
  const i01 = i00 + rowStride;
  const i11 = i01 + 4;

  const r00 = pixels[i00], r10 = pixels[i10], r01 = pixels[i01], r11 = pixels[i11];
  const rMin = Math.max(0, Math.min(r00, r10, r01, r11) - antiRingTol);
  const rMax = Math.min(255, Math.max(r00, r10, r01, r11) + antiRingTol);

  const g00 = pixels[i00 + 1], g10 = pixels[i10 + 1], g01 = pixels[i01 + 1], g11 = pixels[i11 + 1];
  const gMin = Math.max(0, Math.min(g00, g10, g01, g11) - antiRingTol);
  const gMax = Math.min(255, Math.max(g00, g10, g01, g11) + antiRingTol);

  const b00 = pixels[i00 + 2], b10 = pixels[i10 + 2], b01 = pixels[i01 + 2], b11 = pixels[i11 + 2];
  const bMin = Math.max(0, Math.min(b00, b10, b01, b11) - antiRingTol);
  const bMax = Math.min(255, Math.max(b00, b10, b01, b11) + antiRingTol);

  outRgb[0] = accR < rMin ? rMin : accR > rMax ? rMax : accR;
  outRgb[1] = accG < gMin ? gMin : accG > gMax ? gMax : accG;
  outRgb[2] = accB < bMin ? bMin : accB > bMax ? bMax : accB;
}

/**
 * Renders a single 60fps lip-synced frame onto the main video canvas using
 * crisp bicubic 2D mouth-aligned mesh warping + seamless anti-aliased oral cavity compositing.
 */
export function renderLipSyncFrame({
  ctx: outCtx,
  sourceCanvas,
  sourcePixels,
  width,
  height,
  landmarks,
  mouthStyle,
  openness: rawOpenness,
  spread: rawSpread,
  roundness: rawRoundness = 0,
  tongueLift: rawTongueLift = 0.15,
  tongueCurl: rawTongueCurl = 0,
  tongueBlade: rawTongueBlade = 0,
  tongueProtrusion: rawTongueProtrusion = 0,
  lipPress: rawLipPress = 0,
  labiodental: rawLabiodental = 0,
  speechRate = 1.0,
  timeSec,
  isLive,
  eyelidColorLeft,
  eyelidColorRight,
  skinLuminance = 0.65,
  heartbeat,
  heartbeatIntensity = 1,
  gesture,
  armRig,
  expression = 'neutral',
  bodyMotion,
  ocular,
  eyebrowRaise = 0,
  browLidCoupling = 1.0,
  teethBalance = 1.0,
  teethGap = 1.0,
  dentalConfig = null,
  mouthExpressiveConfig = null,
  mouthResponse = 1.25,
  mouthDamping = 0.25,
  vfxMode = 'none',
  bodyRig,
  bodySegCache,
  externalMotionDrive,
  showBodySkeletonOverlay = false,
  isPrecomputedTimeline = false,
  temporalFilterApplied = false,
  avatarScale = 1.0,
  avatarOffsetY = 0,
  backdropMode = 'ambient-blur',
  mouseTargetPx = null,
  editingAnchors = false,
  previewEyeCustomization = false,
  previewMaxEyelidClosure = false,
}: RenderFrameParams): void {
  const effIsLive = isLive;
  const expressiveCfg = getMouthExpressiveConfigFast(mouthExpressiveConfig);

  // Expressive idle + emotion-coupled Big Laugh & O-Pucker blend (keeps neutral standby 0-cost/unchanged)
  let adjRawOpen = rawOpenness;
  let adjRawSpread = rawSpread;
  let adjRawRound = rawRoundness;
  if (!editingAnchors || isLive) {
    const laughEmoCoup = expressiveCfg.bigLaugh.emotionCoupling;
    let emoLaugh = 0;
    if (laughEmoCoup > 0.005) {
      if (expression === 'joy') emoLaugh = 0.72;
      else if (expression === 'happy') emoLaugh = 0.56;
      else if (expression === 'excited') emoLaugh = 0.62;
      else if (expression === 'playful') emoLaugh = 0.44;
      else if (expression === 'amused') emoLaugh = 0.38;
      else if (expression === 'energy') emoLaugh = 0.34;
      else if (expression === 'confident') emoLaugh = 0.24;
      emoLaugh *= laughEmoCoup;
    }

    const puckerEmoCoup = expressiveCfg.oPucker.emotionCoupling;
    let emoPucker = 0;
    let emoPuckerOpen = 0;
    if (puckerEmoCoup > 0.005) {
      if (expression === 'surprise') {
        emoPucker = 0.86;
        emoPuckerOpen = 0.44;
      } else if (expression === 'shocked') {
        emoPucker = 0.76;
        emoPuckerOpen = 0.58;
      } else if (expression === 'shy') {
        emoPucker = 0.64;
        emoPuckerOpen = 0.08;
      } else if (expression === 'curious') {
        emoPucker = 0.40;
        emoPuckerOpen = 0.14;
      }
      emoPucker *= puckerEmoCoup;
      emoPuckerOpen *= Math.min(1.25, puckerEmoCoup);
    }

    const idleLaugh = expressiveCfg.bigLaugh.idleAmount;
    const idlePucker = expressiveCfg.oPucker.idleAmount;
    const laughBias = Math.min(1.05, Math.max(idleLaugh, emoLaugh));
    const puckerBias = Math.min(1.05, Math.max(idlePucker, emoPucker));

    if (puckerBias > 0.02 && puckerBias >= laughBias * 0.9) {
      const targetIdleOOpen = Math.max(idlePucker * 0.34, emoPuckerOpen);
      if (adjRawOpen < 0.08) {
        const silentMix = 1 - adjRawOpen / 0.08;
        adjRawOpen = Math.max(adjRawOpen, targetIdleOOpen * silentMix);
        adjRawSpread = Math.min(adjRawSpread, -0.42 * Math.min(1, puckerBias));
      } else {
        adjRawSpread = Math.max(-0.55, adjRawSpread - 0.18 * Math.min(1, puckerBias));
      }
      adjRawRound = Math.max(
        adjRawRound,
        Math.min(1, puckerBias * (1 - Math.max(0, rawSpread) * 0.65))
      );
    } else if (laughBias > 0.02) {
      const targetLaughOpen = idleLaugh > emoLaugh ? idleLaugh * 0.48 : Math.max(0, emoLaugh - 0.25) * 0.58;
      if (adjRawOpen < 0.08) {
        const silentMix = 1 - adjRawOpen / 0.08;
        adjRawOpen = Math.max(adjRawOpen, targetLaughOpen * silentMix);
      }
      const speechFade = 1 - Math.min(0.85, adjRawRound * 0.85);
      const smileSpreadAdd = laughBias * (adjRawOpen < 0.08 ? 0.74 : 0.44) * speechFade;
      adjRawSpread = Math.min(0.85, Math.max(adjRawSpread, smileSpreadAdd * 0.85) + (adjRawOpen >= 0.08 ? smileSpreadAdd * 0.35 : 0));
    }
  }

  const pred = stepMouthTemporalPredictor(
    outCtx,
    timeSec,
    effIsLive,
    speechRate,
    adjRawOpen,
    adjRawSpread,
    adjRawRound,
    rawLipPress,
    rawLabiodental,
    rawTongueLift,
    rawTongueCurl,
    rawTongueBlade,
    rawTongueProtrusion,
    isPrecomputedTimeline,
    temporalFilterApplied,
    mouthResponse,
    mouthDamping
  );
  const suppressMotion = editingAnchors && !isLive;
  const openness = suppressMotion ? 0 : pred.openness;
  const spread = suppressMotion ? 0 : pred.spread;
  const roundness = suppressMotion ? 0 : pred.roundness;
  const lipPress = suppressMotion ? 0 : pred.lipPress;
  const labiodental = suppressMotion ? 0 : pred.labiodental;
  const tongueLift = suppressMotion ? 0 : pred.tongueLift;
  const tongueCurl = suppressMotion ? 0 : pred.tongueCurl;
  const tongueBlade = suppressMotion ? 0 : pred.tongueBlade;
  const tongueProtrusion = suppressMotion ? 0 : pred.tongueProtrusion;
  const hfCrispness = pred.hfCrispness;

  const size = Math.min(width, height);
  outCtx.clearRect(0, 0, width, height);

  const allowEyeOverlay = !editingAnchors || isLive || Boolean(previewEyeCustomization);
  const browCfg = getEyebrowConfigFast(landmarks);
  const hasCustomBrow =
    browCfg.style !== 'original' ||
    browCfg.overlayMode !== 'warp' ||
    Boolean(browCfg.subBrowMuscleDeform) ||
    Boolean(browCfg.foreheadWrinkles) ||
    Math.abs(browCfg.verticalOffset) > 0.005 ||
    Math.abs(browCfg.archHeight - DEFAULT_EYEBROW_CONFIG.archHeight) > 0.01 ||
    Math.abs(browCfg.tailSlope) > 0.005 ||
    Math.abs(browCfg.innerTilt) > 0.005 ||
    Math.abs(browCfg.lengthScale - 1.0) > 0.005 ||
    Math.abs(browCfg.thickness - 1.0) > 0.01 ||
    Math.abs(browCfg.deformationSensitivity - 1.0) > 0.01 ||
    Math.abs(browCfg.closureCoupling - DEFAULT_EYEBROW_CONFIG.closureCoupling) > 0.01;
  const shouldPreviewCustomEyes =
    Boolean(previewEyeCustomization) || hasCustomEyeConfig(landmarks) || hasCustomBrow;
  const dentalHash = computeDentalConfigHash(dentalConfig);
  const effExpression = suppressMotion ? 'neutral' : expression;
  const effEyebrowRaise = suppressMotion ? 0 : eyebrowRaise;
  const effOcularInput = suppressMotion ? undefined : ocular;
  const activeOcular =
    allowEyeOverlay &&
    (effIsLive ||
      effExpression !== 'neutral' ||
      Boolean(effOcularInput) ||
      shouldPreviewCustomEyes ||
      Math.abs(effEyebrowRaise) > 0.005)
      ? (effOcularInput ??
        computeOcularTargetsInto(
          {
            timeSec: suppressMotion ? 0 : timeSec,
            expression: effExpression,
            gesture: suppressMotion ? undefined : gesture,
            openness,
            speechRate,
            isLive: effIsLive,
            previewEmotionOnly: !effIsLive,
            eyebrowRaise: effEyebrowRaise,
            browLidCoupling: suppressMotion ? 0 : browLidCoupling,
            browSensitivity: suppressMotion ? 0 : browCfg.deformationSensitivity,
          },
          _renderOcularScratch
        ))
      : null;
  const ctx = outCtx;

  const hbActive = effIsLive && heartbeat ? Math.max(0, heartbeatIntensity) : 0;
  const hbPulse = hbActive > 0 && heartbeat ? heartbeat.pulse * hbActive : 0;
  const hbLub = hbActive > 0 && heartbeat ? heartbeat.lub * hbActive : 0;

  // Organic multi-harmonic body sway, breathing, cardiac micro-bob, and sentence pose
  // Keep speech-coupled head bob damped & low-frequency so fast syllable bursts don't shake the head
  const breatheY = heartbeat
    ? heartbeat.breathPhase * 1.9
    : Math.sin(timeSec * 1.38) * 1.5;
  const speechBobAmp = 0.2 + 0.24 * Math.min(1, openness);
  const speechBob = effIsLive
    ? speechBobAmp * 1.1 * (0.65 * Math.sin(timeSec * 2.3) + 0.35 * Math.sin(timeSec * 1.5))
    : Math.sin(timeSec * 1.1) * 0.4;
  const ambientSwayX =
    (Math.sin(timeSec * 0.78) * 3.2 + Math.sin(timeSec * 1.37 + 1.1) * 1.3) *
    (0.75 + 0.35 * speechBobAmp);
  const microTilt =
    Math.sin(timeSec * 0.78 - 0.35) * 0.01 +
    speechBobAmp * Math.sin(timeSec * 1.9 + 0.6) * 0.003;

  const poseLeanX = effIsLive && gesture ? gesture.leanX : 0;
  const poseLeanY = effIsLive && gesture ? gesture.leanY : 0;
  const poseTilt = effIsLive && gesture ? gesture.tiltRad : 0;
  const poseScale = effIsLive && gesture ? gesture.poseScale : 1;

  let bodyFloatX = 0;
  let bodyFloatY = 0;
  let bodyFloatTilt = 0;
  let bodyScaleX = 1;
  let bodyScaleY = 1;
  if (effIsLive && bodyMotion?.enabled) {
    const bmGain = Math.max(0.25, Math.min(1.8, bodyMotion.intensity));
    if (bodyMotion.mode === 'tentacles') {
      bodyFloatX = Math.sin(timeSec * 1.15) * 4.5 * bmGain;
      bodyFloatY = Math.cos(timeSec * 1.55) * 4.0 * bmGain;
      bodyFloatTilt = Math.sin(timeSec * 0.95) * 0.025 * bmGain;
      const pulseScale = 1 + Math.sin(timeSec * 1.8) * 0.012 * bmGain;
      bodyScaleX = pulseScale;
      bodyScaleY = pulseScale;
    } else if (bodyMotion.mode === 'sway') {
      bodyFloatX = Math.sin(timeSec * 1.8) * 6.5 * bmGain;
      bodyFloatY = 0; // Keep feet planted on the ground during left-right sway
      bodyFloatTilt = Math.sin(timeSec * 1.8) * 0.042 * bmGain;
    } else {
      bodyFloatY = -Math.abs(Math.sin(timeSec * 3.6)) * (5.5 + openness * 6) * bmGain;
      const squash = Math.sin(timeSec * 7.2) * 0.015 * bmGain;
      bodyScaleX = 1 - squash;
      bodyScaleY = 1 + squash;
    }
  }

  const cg =
    _cachedMouthGeom &&
    _cachedMouthGeom.landmarksRef === landmarks &&
    _cachedMouthGeom.size === size &&
    _cachedMouthGeom.mouthStyle === mouthStyle &&
    _cachedMouthGeom.ulX === landmarks.upperLip.x &&
    _cachedMouthGeom.ulY === landmarks.upperLip.y &&
    _cachedMouthGeom.llX === landmarks.lowerLip.x &&
    _cachedMouthGeom.llY === landmarks.lowerLip.y &&
    _cachedMouthGeom.mlX === landmarks.mouthLeft.x &&
    _cachedMouthGeom.mlY === landmarks.mouthLeft.y &&
    _cachedMouthGeom.leX === landmarks.leftEye.x &&
    _cachedMouthGeom.reX === landmarks.rightEye.x
      ? _cachedMouthGeom
      : (() => {
          const fullLm = resolveFullLandmarks(landmarks);
          const ml = toPx(fullLm.mouthLeft, size);
          const mr = toPx(fullLm.mouthRight, size);
          const ul = toPx(fullLm.upperLip, size);
          const ll = toPx(fullLm.lowerLip, size);
          const chin = toPx(fullLm.chinBottom, size);
          const le = toPx(fullLm.leftEye, size);
          const re = toPx(fullLm.rightEye, size);
          const leInner = toPx(fullLm.leftEyeInner, size);
          const leOuter = toPx(fullLm.leftEyeOuter, size);
          const leTop = toPx(fullLm.leftEyeTop, size);
          const leBot = toPx(fullLm.leftEyeBottom, size);
          const lb = toPx(fullLm.leftBrowPeak ?? fullLm.leftBrow, size);
          const reInner = toPx(fullLm.rightEyeInner, size);
          const reOuter = toPx(fullLm.rightEyeOuter, size);
          const reTop = toPx(fullLm.rightEyeTop, size);
          const reBot = toPx(fullLm.rightEyeBottom, size);
          const rb = toPx(fullLm.rightBrowPeak ?? fullLm.rightBrow, size);

          const mouthCenterX = (ml.x + mr.x) * 0.5;
          const mouthCenterY = (ul.y + ll.y) * 0.5;
          const rawDx = mr.x - ml.x;
          const rawDy = mr.y - ml.y;
          const mouthWidth = Math.max(28, Math.hypot(rawDx, rawDy));
          const halfW = mouthWidth * 0.5;
          const chinSpan = Math.max(36, Math.hypot(chin.x - ul.x, chin.y - ul.y), chin.y - ul.y);
          const theta = Math.hypot(rawDx, rawDy) > 2 ? Math.atan2(rawDy, rawDx) : 0;
          const cosT = Math.cos(theta);
          const sinT = Math.sin(theta);
          const lipGapProj = (ll.x - ul.x) * -sinT + (ll.y - ul.y) * cosT;
          const restHalfGap = Math.max(0.5, Math.min(mouthWidth * 0.14, lipGapProj * 0.5));
          const eyeSpan = Math.max(36, Math.hypot(re.x - le.x, re.y - le.y));

          const toL = (pt: { x: number; y: number }): LocalPt => {
            const ldx = pt.x - mouthCenterX;
            const ldy = pt.y - mouthCenterY;
            return { u: ldx * cosT + ldy * sinT, v: -ldx * sinT + ldy * cosT };
          };
          const toLF = (pt: { x: number; y: number }): LocalPt => toL(toPx(pt, size));

          const leBotL = toL(leBot);
          const reBotL = toL(reBot);
          const lowerEyeClearanceV = Math.max(mouthWidth * 0.64, Math.min(-leBotL.v, -reBotL.v) - 3);
          const cheekTopReach = Math.max(mouthWidth * 0.72, Math.min(mouthWidth * 1.38, lowerEyeClearanceV * 0.9));
          const cheekHalfWBase = Math.max(mouthWidth * 1.62, eyeSpan * 0.96);

          const mlL = toLF(fullLm.mouthLeft);
          const mrL = toLF(fullLm.mouthRight);
          const ullL = toLF(fullLm.upperLipLeft);
          const ulL = toLF(fullLm.upperLip);
          const ulrL = toLF(fullLm.upperLipRight);
          const lllL = toLF(fullLm.lowerLipLeft);
          const llL = toLF(fullLm.lowerLip);
          const llrL = toLF(fullLm.lowerLipRight);
          const chinL = toLF(fullLm.chinBottom);

          const chinEarlyDist = Math.max(10, chinL.v - llL.v);
          const chinLocalVPre = Math.max(mouthWidth * 0.42, chinL.v);
          const chinFloorEndPre =
            chinLocalVPre + Math.max(4, Math.min(chinSpan * 0.12, eyeSpan * 0.08));
          const maxJawDrop = Math.min(
            chinSpan * 0.72,
            Math.max(mouthWidth * 0.36, Math.min(mouthWidth * 0.76, chinSpan * 0.68))
          );
          const chinSolidSpan = Math.min(chinSpan * 0.22, Math.max(5, chinEarlyDist * 0.34));
          const chinTaperSpan = Math.max(
            chinEarlyDist * 0.85,
            maxJawDrop * 0.92,
            chinSpan * 0.68
          );
          const chinReach = Math.min(chinFloorEndPre, chinSolidSpan + chinTaperSpan);

          const upperOrdered = [mlL, ullL, ulL, ulrL, mrL].sort((a, b) => a.u - b.u);
          const lowerOrdered = [mlL, lllL, llL, llrL, mrL].sort((a, b) => a.u - b.u);

          const uLeft = mlL.u;
          const uRight = Math.max(uLeft + 8, mrL.u);
          const localSpan = uRight - uLeft;
          const uMidTop = Math.max(uLeft + 4, Math.min(uRight - 4, ulL.u));
          const uMidBot = Math.max(uLeft + 4, Math.min(uRight - 4, llL.u));

          const spanTopL = Math.max(4, uMidTop - uLeft);
          const spanTopR = Math.max(4, uRight - uMidTop);
          const ratioTopL = Math.max(0.22, Math.min(0.78, (uMidTop - ullL.u) / spanTopL));
          const ratioTopR = Math.max(0.22, Math.min(0.78, (ulrL.u - uMidTop) / spanTopR));
          const powTopL = Math.log(0.5) / Math.log(ratioTopL);
          const powTopR = Math.log(0.5) / Math.log(ratioTopR);

          const spanBotL = Math.max(4, uMidBot - uLeft);
          const spanBotR = Math.max(4, uRight - uMidBot);
          const ratioBotL = Math.max(0.22, Math.min(0.78, (uMidBot - lllL.u) / spanBotL));
          const ratioBotR = Math.max(0.22, Math.min(0.78, (llrL.u - uMidBot) / spanBotR));
          const powBotL = Math.log(0.5) / Math.log(ratioBotL);
          const powBotR = Math.log(0.5) / Math.log(ratioBotR);

          const ullChordV = mlL.v + (ulL.v - mlL.v) * (1 - ratioTopL);
          const ulrChordV = mrL.v + (ulL.v - mrL.v) * (1 - ratioTopR);
          const topSideLiftL = Math.max(-0.18, Math.min(0.28, (ullChordV - ullL.v) / Math.max(6, mouthWidth * 0.24)));
          const topSideLiftR = Math.max(-0.18, Math.min(0.28, (ulrChordV - ulrL.v) / Math.max(6, mouthWidth * 0.24)));

          const lllChordV = mlL.v + (llL.v - mlL.v) * (1 - ratioBotL);
          const llrChordV = mrL.v + (llL.v - mrL.v) * (1 - ratioBotR);
          const botSideDropL = Math.max(-0.18, Math.min(0.28, (lllL.v - lllChordV) / Math.max(6, mouthWidth * 0.24)));
          const botSideDropR = Math.max(-0.18, Math.min(0.28, (llrL.v - llrChordV) / Math.max(6, mouthWidth * 0.24)));

          const cupidBase =
            mouthStyle === 'lips'
              ? Math.min(0.18, ((ulL.v - 0.5 * (ullL.v + ulrL.v)) / Math.max(6, mouthWidth * 0.16)) * 0.12)
              : 0;

          // Bake static rest lip LUTs once per geometry change
          for (let i = 0; i <= LIP_LUT_N; i++) {
            const uSample = uLeft + (i / LIP_LUT_N) * localSpan;
            lutRestTop[i] = evalPchip5(upperOrdered, uSample);
            lutRestBot[i] = evalPchip5(lowerOrdered, uSample);
          }

          // Precompute static cheek lattice weights once per geometry
          const restMidCenterV = 0.5 * (ulL.v + llL.v);
          const chinLocalV = chinLocalVPre;
          const cheekLatCheekW = Math.min(width * 0.45, cheekHalfWBase);
          const cheekSpanU = Math.max(1, 2 * cheekLatCheekW);
          const cheekSpanV = Math.max(1, cheekTopReach + chinFloorEndPre);

          const nasoAu = Math.min(cheekLatCheekW * 0.68, Math.max(halfW * 1.12, mouthWidth * 0.64));
          const nasoAv = restMidCenterV - mouthWidth * 0.24;
          const nasoRu = Math.max(14, mouthWidth * 0.42);
          const nasoRv = Math.max(12, mouthWidth * 0.36);

          const malarAu = Math.min(cheekLatCheekW * 0.72, Math.max(mouthWidth * 0.84, eyeSpan * 0.56));
          const malarAv = Math.max(-cheekTopReach * 0.62, -mouthWidth * 0.50);
          const malarRu = Math.max(16, mouthWidth * 0.52);
          const malarRv = Math.max(14, cheekTopReach * 0.48);

          const buccalAu = Math.min(cheekLatCheekW * 0.76, Math.max(halfW * 1.24, mouthWidth * 0.92, eyeSpan * 0.62));
          const buccalAv = restMidCenterV + mouthWidth * 0.08;
          const buccalRu = Math.max(16, mouthWidth * 0.52);
          const buccalRv = Math.max(14, mouthWidth * 0.46);

          const jawAu = Math.min(cheekLatCheekW * 0.72, Math.max(mouthWidth * 0.80, eyeSpan * 0.54));
          const jawAv = Math.min(chinFloorEndPre * 0.62, Math.max(mouthWidth * 0.38, chinLocalV * 0.54));
          const jawRu = Math.max(15, mouthWidth * 0.48);
          const jawRv = Math.max(12, chinLocalV * 0.36);

          const coreRx = Math.max(12, halfW * 0.78);
          const coreRy = Math.max(10, mouthWidth * 0.38);

          const cheekWNaso = _cachedMouthGeom?.cheekWNaso ?? new Float32Array(CHEEK_VERTS);
          const cheekWMalar = _cachedMouthGeom?.cheekWMalar ?? new Float32Array(CHEEK_VERTS);
          const cheekWBuccal = _cachedMouthGeom?.cheekWBuccal ?? new Float32Array(CHEEK_VERTS);
          const cheekWJaw = _cachedMouthGeom?.cheekWJaw ?? new Float32Array(CHEEK_VERTS);
          const cheekSideSign = _cachedMouthGeom?.cheekSideSign ?? new Int8Array(CHEEK_VERTS);
          const cheekPin = _cachedMouthGeom?.cheekPin ?? new Float32Array(CHEEK_VERTS);
          const cheekWNorm = _cachedMouthGeom?.cheekWNorm ?? new Float32Array(CHEEK_VERTS);

          for (let gy = 0; gy <= CHEEK_GRID_NY; gy++) {
            const v = -cheekTopReach + (gy / CHEEK_GRID_NY) * cheekSpanV;
            const topPin = smoothstep(-cheekTopReach, -cheekTopReach * 0.36, v);
            const botPin = 1 - smoothstep(chinLocalV * 0.64, chinFloorEndPre, v);
            const aboveLipUpper = 1 - smoothstep(-mouthWidth * 0.36, -mouthWidth * 0.02, v);

            for (let gx = 0; gx <= CHEEK_GRID_NX; gx++) {
              const u = -cheekLatCheekW + (gx / CHEEK_GRID_NX) * cheekSpanU;
              const absU = Math.abs(u);
              const vIdx = gy * CHEEK_GRID_STRIDE + gx;
              cheekSideSign[vIdx] = u >= 0 ? 1 : -1;

              const latNorm = Math.min(1, absU / Math.max(1, cheekLatCheekW));
              const latPin =
                latNorm < 0.42
                  ? 1
                  : latNorm >= 1
                    ? 0
                    : 0.5 * (1 + Math.cos((Math.PI * (latNorm - 0.42)) / 0.58));
              const lateralNoseClear = smoothstep(mouthWidth * 0.24, mouthWidth * 0.60, absU);
              const nosePin = 1 - aboveLipUpper * (1 - lateralNoseClear);
              const coreEllipseR = Math.hypot(u / coreRx, (v - restMidCenterV) / coreRy);
              const centerCorePin = smoothstep(0.52, 1.18, coreEllipseR);
              const centerAxisPin = smoothstep(mouthWidth * 0.12, mouthWidth * 0.44, absU);
              const pin = latPin * topPin * botPin * nosePin * centerCorePin * centerAxisPin;

              cheekPin[vIdx] = pin;
              if (pin <= 0.0005) {
                cheekWNaso[vIdx] = 0;
                cheekWMalar[vIdx] = 0;
                cheekWBuccal[vIdx] = 0;
                cheekWJaw[vIdx] = 0;
                cheekWNorm[vIdx] = 1;
                continue;
              }

              const dNasoU = (absU - nasoAu) / nasoRu;
              const dNasoV = (v - nasoAv) / nasoRv;
              const wNaso = Math.exp(-(dNasoU * dNasoU + dNasoV * dNasoV));

              const dMalarU = (absU - malarAu) / malarRu;
              const dMalarV = (v - malarAv) / malarRv;
              const wMalar = Math.exp(-(dMalarU * dMalarU + dMalarV * dMalarV));

              const dBuccalU = (absU - buccalAu) / buccalRu;
              const dBuccalV = (v - buccalAv) / buccalRv;
              const wBuccal = Math.exp(-(dBuccalU * dBuccalU + dBuccalV * dBuccalV));

              const dJawU = (absU - jawAu) / jawRu;
              const dJawV = (v - jawAv) / jawRv;
              const wJaw = Math.exp(-(dJawU * dJawU + dJawV * dJawV));

              const wNorm = Math.max(1, wNaso + wMalar + wBuccal + wJaw);
              cheekWNaso[vIdx] = wNaso;
              cheekWMalar[vIdx] = wMalar;
              cheekWBuccal[vIdx] = wBuccal;
              cheekWJaw[vIdx] = wJaw;
              cheekWNorm[vIdx] = pin / wNorm;
            }
          }

          _cachedMouthGeom = {
            landmarksRef: landmarks,
            size,
            mouthStyle,
            ulX: landmarks.upperLip.x,
            ulY: landmarks.upperLip.y,
            llX: landmarks.lowerLip.x,
            llY: landmarks.lowerLip.y,
            mlX: landmarks.mouthLeft.x,
            mlY: landmarks.mouthLeft.y,
            leX: landmarks.leftEye.x,
            reX: landmarks.rightEye.x,
            version: ++_geomVersionCounter,
            fullLm,
            ml,
            mr,
            ul,
            ll,
            chin,
            le,
            re,
            leInner,
            leOuter,
            leTop,
            leBot,
            lb,
            reInner,
            reOuter,
            reTop,
            reBot,
            rb,
            mouthCenterX,
            mouthCenterY,
            mouthWidth,
            halfW,
            chinSpan,
            theta,
            cosT,
            sinT,
            restHalfGap,
            eyeSpan,
            lowerEyeClearanceV,
            cheekTopReach,
            cheekHalfWBase,
            chinSolidSpan,
            chinTaperSpan,
            chinReach,
            maxJawDrop,
            uLeft,
            uRight,
            localSpan,
            uMidTop,
            uMidBot,
            spanTopL,
            spanTopR,
            powTopL,
            powTopR,
            spanBotL,
            spanBotR,
            powBotL,
            powBotR,
            topSideLiftL,
            topSideLiftR,
            botSideDropL,
            botSideDropR,
            cupidBase,
            restMidCenterV,
            chinLocalV,
            cheekWNaso,
            cheekWMalar,
            cheekWBuccal,
            cheekWJaw,
            cheekSideSign,
            cheekPin,
            cheekWNorm,
            cheekLatCheekW,
            cheekSpanU,
            cheekSpanV,
            lastArchVersion: -1,
            lastArchRoundness: -1,
            lastArchRingBoost: -1,
            lastArchLaughWeight: -1,
          };
          return _cachedMouthGeom;
        })();

  const {
    fullLm,
    ml,
    mr,
    ul,
    ll,
    chin,
    le,
    re,
    leInner,
    leOuter,
    leTop,
    leBot,
    lb,
    reInner,
    reOuter,
    reTop,
    reBot,
    rb,
    mouthCenterX,
    mouthCenterY,
    mouthWidth,
    halfW,
    chinSpan,
    theta,
    cosT,
    sinT,
    restHalfGap,
  } = cg;

  const scale = Math.max(0.35, Math.min(1.35, avatarScale));
  const offY = Math.max(-200, Math.min(200, avatarOffsetY));
  const isMiniature = scale < 0.999;
  const isMacroCloseUp = scale > 1.05;
  const isBounceMode = isLive && bodyMotion?.enabled && bodyMotion.mode === 'bounce';
  const eyeMidY =
    (landmarks.leftEye.y + landmarks.rightEye.y) * 0.5 * (height / 1000);
  const footPivotY = isMiniature
    ? height * 0.95
    : isMacroCloseUp
      ? eyeMidY
      : height * 0.97;
  const swaySpanY = Math.max(height * 0.45, footPivotY - eyeMidY);
  const totalSwayX = ambientSwayX + poseLeanX + bodyFloatX;
  const totalTilt = microTilt + poseTilt + bodyFloatTilt;
  const groundedShearX = Math.max(
    -0.06,
    Math.min(0.06, -(totalSwayX / swaySpanY + Math.tan(totalTilt) * 0.55))
  );
  const safeOverscan = isLive
    ? isMiniature
      ? 1.0
      : Math.max(1.055, isMacroCloseUp ? 1.055 : 1 + Math.abs(groundedShearX) * 1.08)
    : 1;
  const effScale = safeOverscan * poseScale * scale;

  // Prepare cached atmospheric ambient stage for miniature (dwarf mode), composited behind character at end of frame
  if (isMiniature && backdropMode !== 'none') {
    if (
      !cachedBackdropCanvas ||
      cachedBackdropW !== width ||
      cachedBackdropH !== height ||
      cachedBackdropMode !== backdropMode ||
      (backdropMode === 'ambient-blur' && cachedBackdropSource !== sourceCanvas)
    ) {
      if (!cachedBackdropCanvas) {
        cachedBackdropCanvas = document.createElement('canvas');
      }
      cachedBackdropCanvas.width = width;
      cachedBackdropCanvas.height = height;
      cachedBackdropSource = sourceCanvas;
      cachedBackdropW = width;
      cachedBackdropH = height;
      cachedBackdropMode = backdropMode;
      const bCtx = cachedBackdropCanvas.getContext('2d');
      if (bCtx) {
        bCtx.clearRect(0, 0, width, height);
        if (backdropMode === 'ambient-blur') {
          bCtx.save();
          bCtx.filter = 'blur(20px) brightness(0.36) saturate(1.15)';
          bCtx.drawImage(sourceCanvas, 0, 0, width, height);
          bCtx.filter = 'none';

          const vignette = bCtx.createRadialGradient(
            width * 0.5, height * 0.62, width * 0.1,
            width * 0.5, height * 0.62, width * 0.72
          );
          vignette.addColorStop(0, 'rgba(15, 23, 42, 0.18)');
          vignette.addColorStop(0.65, 'rgba(15, 23, 42, 0.65)');
          vignette.addColorStop(1, 'rgba(2, 6, 23, 0.95)');
          bCtx.fillStyle = vignette;
          bCtx.fillRect(0, 0, width, height);
          bCtx.restore();
        } else {
          const stageGrad = bCtx.createRadialGradient(
            width * 0.5, height * 0.78, width * 0.08,
            width * 0.5, height * 0.78, width * 0.68
          );
          stageGrad.addColorStop(0, 'rgba(30, 41, 59, 0.92)');
          stageGrad.addColorStop(0.55, 'rgba(15, 23, 42, 0.96)');
          stageGrad.addColorStop(1, 'rgba(2, 6, 23, 1)');
          bCtx.fillStyle = stageGrad;
          bCtx.fillRect(0, 0, width, height);
        }
      }
    }
  }

  const applyGlobalBodyTransform = (targetCtx: CanvasRenderingContext2D) => {
    const pivotX = width * 0.5;
    const effPivotY = footPivotY;

    if (isMacroCloseUp) {
      targetCtx.translate(
        pivotX + totalSwayX,
        effPivotY + breatheY + speechBob + poseLeanY + bodyFloatY + offY
      );
      targetCtx.rotate(totalTilt);
      targetCtx.scale(effScale * bodyScaleX, effScale * bodyScaleY);
      targetCtx.translate(-pivotX, -effPivotY);
      return;
    }

    // Grounded standing / miniature transform:
    // Anchor feet at (pivotX, effPivotY + offY) and apply lateral shear so upper body & head sway
    // left/right while feet remain planted on the ground without lifting or sliding.
    const verticalBounceY = isBounceMode ? bodyFloatY : 0;
    const breatheScaleY =
      1 -
      (breatheY + speechBob + (isBounceMode ? 0 : poseLeanY * 0.35 + bodyFloatY * 0.35)) /
        Math.max(240, effPivotY);

    targetCtx.translate(pivotX, effPivotY + verticalBounceY + offY);
    targetCtx.transform(1, 0, groundedShearX, 1, 0, 0);
    targetCtx.scale(effScale * bodyScaleX, effScale * bodyScaleY * breatheScaleY);
    targetCtx.translate(-pivotX, -effPivotY);
  };

  outCtx.save();
  applyGlobalBodyTransform(outCtx);

  // 1. Draw base portrait frame
  if (isMiniature) {
    const cornerR = Math.max(16, Math.round(36 * effScale));
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(0, 0, width, height, cornerR);
    ctx.clip();
    ctx.drawImage(sourceCanvas, 0, 0, width, height);
    ctx.restore();
  } else {
    ctx.drawImage(sourceCanvas, 0, 0, width, height);
  }

  // 1a. Optional limb / tentacle / appendage harmonic motion warp
  if (isLive && bodyMotion?.enabled && sourcePixels) {
    applyBodyMotionWarp(
      ctx,
      sourcePixels,
      width,
      height,
      le,
      re,
      chin,
      mouthWidth,
      openness,
      timeSec,
      bodyMotion
    );
  }

  // 1b. Physiological Chest Heartbeat Expansion
  if (isLive && hbActive > 0.02) {
    const chestTopFloor = chin.y + Math.max(24, chinSpan * 0.2);
    const availableChestH = height * 0.95 - chestTopFloor;
    const chestX = Math.max(width * 0.25, Math.min(width * 0.75, mouthCenterX));
    const chestY = chestTopFloor + Math.max(16, availableChestH * 0.52);
    const chestRx = Math.max(56, width * 0.22);
    const chestRy = Math.max(14, Math.min(availableChestH * 0.46, (height - chin.y) * 0.34));

    if (isLive && hbActive > 0.02 && hbPulse > 0.01 && availableChestH > 26) {
      const chestScale = 1 + hbPulse * 0.012;
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(chestX, chestY, chestRx, chestRy, 0, 0, Math.PI * 2);
      ctx.clip();
      ctx.globalAlpha = 0.72;
      ctx.translate(chestX, chestY - hbPulse * 1.4);
      ctx.scale(chestScale, chestScale);
      ctx.translate(-chestX, -chestY);
      ctx.drawImage(sourceCanvas, 0, 0, width, height);
      ctx.restore();
    }

  }

  // 1c. 2D Rigged Arms (2-Bone IK + LBS Skinning + Z-Layering) & Shoulder Lift Fallback
  const solvedBody = bodyRig
    ? evaluateLiveBodyPose(bodyRig, gesture ?? null, externalMotionDrive ?? null, isLive)
    : null;
  const hasManualIkOrExternal = Boolean(
    bodyRig?.ikTargets?.leftWrist ||
      bodyRig?.ikTargets?.rightWrist ||
      externalMotionDrive
  );

  let lbsRenderedLeft = false;
  let lbsRenderedRight = false;
  let renderLbsSideRef:
    | ((
        targetCtx: CanvasRenderingContext2D,
        side: 'left' | 'right',
        layerFilter: 'behind-torso' | 'front-of-torso'
      ) => void)
    | null = null;

  if (bodyRig && bodySegCache && solvedBody) {
    const canAnimateBody = isLive || hasManualIkOrExternal;
    const hasLbsCover = (side: 'left' | 'right'): boolean => {
      const sideCache = side === 'left' ? bodySegCache.leftArm : bodySegCache.rightArm;
      if (!sideCache) return false;
      const armVis =
        side === 'left' ? bodyRig.partVisibility.leftArm : bodyRig.partVisibility.rightArm;
      if (!armVis) return true;
      const solved = side === 'left' ? solvedBody.left : solvedBody.right;
      return canAnimateBody && solved.displacementMag > 0.8;
    };
    lbsRenderedLeft = hasLbsCover('left');
    lbsRenderedRight = hasLbsCover('right');

    const renderLbsSide = (
      targetCtx: CanvasRenderingContext2D,
      side: 'left' | 'right',
      layerFilter: 'behind-torso' | 'front-of-torso'
    ) => {
      const sideCache = side === 'left' ? bodySegCache.leftArm : bodySegCache.rightArm;
      const solved = side === 'left' ? solvedBody.left : solvedBody.right;
      const armVis =
        side === 'left'
          ? bodyRig.partVisibility.leftArm
          : bodyRig.partVisibility.rightArm;
      const handVis =
        side === 'left'
          ? bodyRig.partVisibility.leftHand
          : bodyRig.partVisibility.rightHand;

      if (!sideCache) return;

      // Preserve first-frame identity pixel-for-pixel when at rest and visible
      if (!armVis) {
        if (layerFilter === 'behind-torso') {
          if (sideCache.bgEraseCanvas) {
            targetCtx.save();
            targetCtx.globalCompositeOperation = 'destination-out';
            targetCtx.drawImage(sideCache.bgEraseCanvas, sideCache.roiX, sideCache.roiY);
            targetCtx.restore();
          }
          targetCtx.drawImage(sideCache.bgPatchCanvas, sideCache.roiX, sideCache.roiY);
        }
        return;
      }

      if (!canAnimateBody || solved.displacementMag <= 0.8) {
        return;
      }

      if (solved.zLayer === layerFilter) {
        renderSkinnedArmAndHand(targetCtx, bodySegCache, sideCache, solved, handVis);
      }
    };

    renderLbsSideRef = renderLbsSide;
    // Depth-ordered composite: behind-torso arms now; front-of-torso arms after head turn
    renderLbsSide(ctx, 'left', 'behind-torso');
    renderLbsSide(ctx, 'right', 'behind-torso');
  }

  if (isLive && gesture) {
    const leftLift = gesture.leftShoulderLift;
    const rightLift = gesture.rightShoulderLift;

    // Subtle shoulder elevation for close-up & half-body portraits when no detached arm rig covers that side
    const drawShoulderLift = (isLeft: boolean, liftPx: number) => {
      if (Math.abs(liftPx) < 0.25) return;
      const sx = isLeft ? width * 0.24 : width * 0.76;
      const sy = Math.min(height * 0.88, chin.y + Math.max(42, (height - chin.y) * 0.45));
      const rx = width * 0.18;
      const ry = Math.max(44, (height - chin.y) * 0.36);

      ctx.save();
      ctx.beginPath();
      ctx.ellipse(sx, sy, rx, ry, 0, 0, Math.PI * 2);
      ctx.clip();
      ctx.globalAlpha = 0.78;
      ctx.translate(0, -liftPx * 0.75);
      ctx.drawImage(sourceCanvas, 0, 0, width, height);
      ctx.restore();
    };

    if (!lbsRenderedLeft && !armRig?.left) drawShoulderLift(true, leftLift);
    if (!lbsRenderedRight && !armRig?.right) drawShoulderLift(false, rightLift);

    // Articulated side arms fallback (e.g. mascots against studio backdrop when LBS rig is inactive)
    const renderArmPart = (
      part: SideArmPart | undefined,
      armAngle: number,
      shoulderLift: number,
      waveFlex: number
    ) => {
      if (!part) return;
      // 1) Inpaint clean background (or erase to transparent) behind the static arm footprint
      if (part.isTransparentBg) {
        ctx.save();
        ctx.globalCompositeOperation = 'destination-out';
        ctx.drawImage(part.bgPatchCanvas, part.boxX, part.boxY);
        ctx.restore();
      } else {
        ctx.drawImage(part.bgPatchCanvas, part.boxX, part.boxY);
      }

      // 2) Draw shoulder-pivoted arm + smooth wrist shear flex
      ctx.save();
      ctx.translate(part.pivotX, part.pivotY - shoulderLift * 0.55);
      const effectiveAngle = armAngle + (part.isLeft ? waveFlex * 0.28 : waveFlex * 0.72);
      ctx.rotate(effectiveAngle);
      // Gentle forearm/hand wave flex (0 displacement at shoulder dx=0)
      const shearY = part.isLeft ? -waveFlex * 0.16 : waveFlex * 0.32;
      ctx.transform(1, shearY, 0, 1, 0, 0);
      ctx.drawImage(
        part.armCutoutCanvas,
        part.boxX - part.pivotX,
        part.boxY - part.pivotY
      );
      ctx.restore();
    };

    if (!lbsRenderedLeft && armRig?.left) {
      renderArmPart(
        armRig.left,
        gesture.leftArmAngle,
        leftLift,
        gesture.handWavePhase
      );
    }
    if (!lbsRenderedRight && armRig?.right) {
      renderArmPart(
        armRig.right,
        gesture.rightArmAngle,
        rightLift,
        gesture.handWavePhase
      );
    }
  }

  // 1d. Neck-pivoted 2.5D Head Pose Warp (pitch up/down, yaw turn, roll tilt)
  const rawHeadPitch = activeOcular ? (activeOcular.headPitch ?? 0) : 0;
  const rawHeadYaw = activeOcular ? (activeOcular.headYaw ?? 0) : 0;
  const rawHeadRoll =
    (activeOcular ? (activeOcular.headTiltRad ?? 0) : 0) +
    (effIsLive && externalMotionDrive?.headTiltRad ? externalMotionDrive.headTiltRad : 0);
  const hasHeadPose =
    !editingAnchors &&
    allowEyeOverlay &&
    (Math.abs(rawHeadPitch) > 0.002 ||
      Math.abs(rawHeadYaw) > 0.002 ||
      Math.abs(rawHeadRoll) > 0.0008);

  const eyeMidXHead = (le.x + re.x) * 0.5;
  const eyeMidYHead = (le.y + re.y) * 0.5;
  const faceHHead = Math.max(36, chin.y - eyeMidYHead, cg.eyeSpan * 0.85);
  const headCx = (eyeMidXHead + mouthCenterX) * 0.5;
  const headCy = eyeMidYHead + faceHHead * 0.36;
  let neckPivotX = headCx;
  const maxNeckPivotDrop = Math.max(4, Math.min(faceHHead * 0.055, cg.eyeSpan * 0.055));
  let neckPivotY = Math.min(height * 0.94, chin.y + maxNeckPivotDrop);
  if (bodyRig?.anchors.neck) {
    const rigNx = (bodyRig.anchors.neck.x / 1000) * width;
    const rigNy = (bodyRig.anchors.neck.y / 1000) * height;
    if (rigNy > chin.y - 6) {
      neckPivotX = headCx * 0.65 + rigNx * 0.35;
      neckPivotY = Math.max(chin.y + 2, Math.min(chin.y + maxNeckPivotDrop, rigNy));
    }
  }
  const headPitchC = Math.max(-0.95, Math.min(0.95, rawHeadPitch));
  const headYawC = Math.max(-0.95, Math.min(0.95, rawHeadYaw));
  const headRollC = Math.max(-0.15, Math.min(0.15, rawHeadRoll));
  const headTx = headYawC * Math.min(cg.eyeSpan * 0.065, size * 0.013);
  const headTy = -headPitchC * Math.min(cg.chinSpan * 0.060, size * 0.012);
  const headSx = 1;
  const headSy = 1;
  const headRot = Math.max(-0.095, Math.min(0.095, headRollC * 0.78 + headYawC * 0.012));

  if (hasHeadPose && sourcePixels) {
    if (isMiniature) {
      const cornerR = Math.max(16, Math.round(36 * effScale));
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(0, 0, width, height, cornerR);
      ctx.clip();
    }
    applyHeadPoseWarp(
      ctx,
      sourcePixels,
      width,
      height,
      headCx,
      headCy,
      neckPivotX,
      neckPivotY,
      cg.eyeSpan,
      mouthWidth,
      chin.y,
      faceHHead,
      headTx,
      headTy,
      headSx,
      headSy,
      headRot
    );
    if (isMiniature) {
      ctx.restore();
    }
  }

  const applyHeadAffineToCtx = (targetCtx: CanvasRenderingContext2D) => {
    targetCtx.translate(neckPivotX + headTx, neckPivotY + headTy);
    targetCtx.rotate(headRot);
    targetCtx.scale(headSx, headSy);
    targetCtx.translate(-neckPivotX, -neckPivotY);
  };

  if (hasHeadPose) {
    ctx.save();
    applyHeadAffineToCtx(ctx);
  }

  // 2. Smooth 2D Bilinear Inverse Mesh Warp + Oral Cavity Composite (Lips, Oral Slit, Jaw & Chin ROI only)
  const shouldDeform =
    sourcePixels &&
    (openness > 0.008 ||
      Math.abs(spread) > 0.015 ||
      roundness > 0.015 ||
      lipPress > 0.03 ||
      labiodental > 0.03);

  const eyeSpan = cg.eyeSpan;
  const posSpreadVal = spread > 0 ? spread : 0;
  const negSpreadVal = spread < 0 ? -spread : 0;
  const laughStrength = smoothstep(0.14, 0.72, posSpreadVal);
  const animMouthMult =
    mouthStyle === 'anime' || mouthStyle === 'chibi' || mouthStyle === 'cartoon'
      ? 1.15
      : 1.0;

  const spreadExtend =
    posSpreadVal * 0.48 * expressiveCfg.bigLaugh.widthBoost * animMouthMult;
  const puckerPinch =
    (roundness * 0.46 + negSpreadVal * 0.36) * expressiveCfg.oPucker.pinchStrength;
  const widthModForCheek = Math.max(
    0.24,
    Math.min(1.78, 1 + spreadExtend - puckerPinch)
  );
  const cheekTopReach = cg.cheekTopReach;
  const cheekHalfW = cg.cheekLatCheekW;

  // Dynamic speech-coupled & expressive laugh cheek lift/puff state
  const speechOpenCheek = Math.min(1, openness);
  const cheekLiftDriveGlobal = Math.min(
    1.6,
    speechOpenCheek * 0.54 +
      posSpreadVal * 0.92 * expressiveCfg.bigLaugh.cheekLift +
      labiodental * 0.18
  );

  if (shouldDeform && sourcePixels) {
    const glassesCfgMouth = getGlassesConfigFast(landmarks);
    const glassesProtectMouth = glassesCfgMouth.enabled
      ? getGlassesProtectMask(glassesCfgMouth, width, height, size)
      : null;
    const maxJawDrop = cg.maxJawDrop;
    const chinSolidSpan = cg.chinSolidSpan;
    const chinTaperSpan = cg.chinTaperSpan;
    const chinReach = cg.chinReach;

    const padX = Math.ceil(Math.max(mouthWidth * 1.38, cheekHalfW + 8));
    const padTop = Math.ceil(Math.max(mouthWidth * 0.68, cheekTopReach + 6));
    const padBottom = Math.ceil(
      Math.max(
        chinSpan * 1.18,
        cg.chinLocalV + Math.max(14, eyeSpan * 0.16),
        maxJawDrop + mouthWidth * 0.45
      )
    );

    const roiX = Math.max(0, Math.floor(mouthCenterX - padX));
    const roiY = Math.max(0, Math.floor(mouthCenterY - padTop));
    const roiRight = Math.min(width, Math.ceil(mouthCenterX + padX));
    const roiBottom = Math.min(height, Math.ceil(mouthCenterY + padBottom));
    const roiW = Math.max(4, roiRight - roiX);
    const roiH = Math.max(4, roiBottom - roiY);

    const { roiCanvas, cavityCanvas: _cavityCanvas, roiCtx, cavCtx, outImageData, outImageU32 } =
      getReusableRoiBuffers(roiW, roiH);

    if (roiCtx && cavCtx && outImageData && outImageU32) {
      // Expressive width modulation: wide big-laugh stretch vs tight O-pucker circular pinch
      const widthMod = widthModForCheek;
      const effectiveHalfW = halfW * widthMod;
      const currentSpan = effectiveHalfW * 2;
      const oRingBoost = roundness * 0.088 * expressiveCfg.oPucker.ringRoundness;
      const laughUpperBoost = laughStrength * 0.036 * expressiveCfg.bigLaugh.upperTeethReveal;
      const maxUpLift = mouthWidth * (0.104 + oRingBoost + laughUpperBoost);

      // Bilabial B/P/M complete closure vs Labiodental F/V tuck
      const rawOpen = openness;
      const bilabialSeal = Math.max(0, Math.min(1, lipPress * (1 - labiodental * 0.85)));
      const labioTuck = Math.max(
        0,
        Math.min(1, labiodental * (1 - Math.max(0, rawOpen - 0.38) * 1.8))
      );
      // Smooth bilabial B/P/M seal attenuation without amplifying rapid vertical jaw snap
      const sealAtten =
        1 - smoothstep(0.36, 0.84, bilabialSeal) * (1 - smoothstep(0.04, 0.24, rawOpen));
      const effectiveOpenness = rawOpen * sealAtten;

      const pressFactor = bilabialSeal * (1 - Math.min(1, effectiveOpenness * 2.5));
      const pressOffset = pressFactor * Math.max(1.8, mouthWidth * 0.052);
      const laughUpperRetract =
        laughStrength * mouthWidth * 0.032 * expressiveCfg.bigLaugh.upperTeethReveal * (1 - pressFactor);
      const upLiftCenter =
        effectiveOpenness * maxUpLift - pressOffset + labioTuck * mouthWidth * 0.044 + laughUpperRetract;
      const jawDropCenter = effectiveOpenness * maxJawDrop - pressOffset;

      const upperReach = mouthWidth * (0.42 + roundness * 0.07 * expressiveCfg.oPucker.lipProtrusion);
      const jawHalfW = Math.max(effectiveHalfW * 1.66, mouthWidth * 1.44, eyeSpan * 0.88);
      const cornerReachV = mouthWidth * (0.68 + roundness * 0.16);
      // Expressive commissure corner lift for smiles / big laughs vs gentle negative pucker gather
      const baseCornerLift =
        spread > 0
          ? Math.min(
              mouthWidth * 0.29,
              spread * mouthWidth * (0.145 * expressiveCfg.bigLaugh.cornerLift * animMouthMult)
            )
          : Math.max(-mouthWidth * 0.065, spread * mouthWidth * 0.065);
      const cornerLift = baseCornerLift;
      const restRimBlend = Math.min(1, Math.max(effectiveOpenness, labioTuck * 0.35, laughStrength * 0.35, roundness * 0.3) * 6.5);

      const lumScale = Math.max(0.76, Math.min(1.04, 0.72 + skinLuminance * 0.45));

      const localOriginX = mouthCenterX - roiX;
      const localOriginY = mouthCenterY - roiY;
      const ulLocalV = -(ul.x - mouthCenterX) * sinT + (ul.y - mouthCenterY) * cosT;
      const llLocalV = -(ll.x - mouthCenterX) * sinT + (ll.y - mouthCenterY) * cosT;
      const cavityMidV = 0.5 * (ulLocalV + llLocalV);

      const cavTop = ulLocalV - upLiftCenter - Math.max(6, Math.max(0, cornerLift) * 0.88);
      const cavBot = llLocalV + jawDropCenter + Math.max(12, Math.abs(cornerLift) * 0.65 + 10);
      const cavH = Math.max(6, cavBot - cavTop);

      // Skip oral cavity rendering and synchronous GPU->CPU getImageData readback completely when mouth is closed
      const needsOralCavity = bilabialSeal < 0.65 && (jawDropCenter > 0.6 || upLiftCenter > 1.2);
      let cavSubX = 0;
      let cavSubY = 0;
      let cavSubW = 2;
      let cavSubH = 2;
      let cavData: Uint8ClampedArray | null = null;

      const teethSpreadScale = Math.max(
        0.75,
        Math.min(1.42, 1 + posSpreadVal * 0.32 * expressiveCfg.bigLaugh.widthBoost)
      );
      const puckerTeethHide = Math.max(
        0,
        Math.min(
          1,
          ((roundness - 0.38) / 0.52) *
            expressiveCfg.oPucker.teethRecession *
            (1 - Math.max(0, effectiveOpenness - 0.68) * 1.15)
        )
      );
      const laughTeethReveal = laughStrength * expressiveCfg.bigLaugh.upperTeethReveal;

      if (needsOralCavity) {
        const absCosT = Math.abs(cosT);
        const absSinT = Math.abs(sinT);
        const cavCenterV = 0.5 * (cavTop + cavBot);
        const cavRotCx = -cavCenterV * sinT;
        const cavRotCy = cavCenterV * cosT;
        const cavHalfExtX = (effectiveHalfW + 14) * absCosT + (cavH * 0.5 + 4) * absSinT + 3;
        const cavHalfExtY = (effectiveHalfW + 14) * absSinT + (cavH * 0.5 + 4) * absCosT + 3;
        cavSubX = Math.max(0, Math.floor(localOriginX + cavRotCx - cavHalfExtX));
        cavSubY = Math.max(0, Math.floor(localOriginY + cavRotCy - cavHalfExtY));
        const cavSubR = Math.min(roiW, Math.ceil(localOriginX + cavRotCx + cavHalfExtX));
        const cavSubB = Math.min(roiH, Math.ceil(localOriginY + cavRotCy + cavHalfExtY));
        cavSubW = Math.max(2, cavSubR - cavSubX);
        cavSubH = Math.max(2, cavSubB - cavSubY);

        const qCavRelX = Math.round((localOriginX - cavSubX) * 4);
        const qCavRelY = Math.round((localOriginY - cavSubY) * 4);
        const qCavTheta = Math.round(theta * 200);
        const qCavTop = Math.round(cavTop * 4);
        const qCavBot = Math.round(cavBot * 4);
        const qCavMouthW = Math.round(mouthWidth * 4);
        const qCavOpen = Math.round(effectiveOpenness * 120);
        const qCavRound = Math.round(roundness * 48);
        const qCavTLift = Math.round(tongueLift * 48);
        const qCavTCurl = Math.round(tongueCurl * 48);
        const qCavTBlade = Math.round(tongueBlade * 48);
        const qCavTProt = Math.round(tongueProtrusion * 48);
        const qCavLabio = Math.round(labioTuck * 48);
        const qCavCorner = Math.round(cornerLift * 4);
        const qCavLum = Math.round(lumScale * 50);
        const qCavBal = Math.round(teethBalance * 100);
        const qCavGap = Math.round(teethGap * 100);
        const qCavTime4 = effIsLive && effectiveOpenness > 0.08 ? Math.floor(timeSec * 3) : 0;
        const qCavTeethSpread = Math.round(teethSpreadScale * 50);
        const qCavPuckerHide = Math.round(puckerTeethHide * 40);
        const qCavLaughReveal = Math.round(laughTeethReveal * 30);

        const cavCacheHit =
          cachedCavValid &&
          cachedCavPixels !== null &&
          cachedCavW === cavSubW &&
          cachedCavH === cavSubH &&
          cachedCavRelX === qCavRelX &&
          cachedCavRelY === qCavRelY &&
          cachedCavTheta === qCavTheta &&
          cachedCavTop === qCavTop &&
          cachedCavBot === qCavBot &&
          cachedCavMouthW === qCavMouthW &&
          cachedCavOpen === qCavOpen &&
          cachedCavRound === qCavRound &&
          cachedCavTLift === qCavTLift &&
          cachedCavTCurl === qCavTCurl &&
          cachedCavTBlade === qCavTBlade &&
          cachedCavTProt === qCavTProt &&
          cachedCavLabio === qCavLabio &&
          cachedCavCorner === qCavCorner &&
          cachedCavLum === qCavLum &&
          cachedCavBal === qCavBal &&
          cachedCavGap === qCavGap &&
          cachedCavStyle === mouthStyle &&
          cachedCavTime4 === qCavTime4 &&
          cachedCavDentalHash === dentalHash &&
          cachedCavTeethSpread === qCavTeethSpread &&
          cachedCavPuckerHide === qCavPuckerHide &&
          cachedCavLaughReveal === qCavLaughReveal;

        if (cavCacheHit) {
          cavData = cachedCavPixels;
        } else {
          cavCtx.clearRect(0, 0, cavSubW, cavSubH);
          cavCtx.save();
          cavCtx.translate(localOriginX - cavSubX, localOriginY - cavSubY);
          cavCtx.rotate(theta);

          const cavityGrad = cavCtx.createLinearGradient(0, cavTop, 0, cavBot);
          if (mouthStyle === 'beak') {
            cavityGrad.addColorStop(0, '#120809');
            cavityGrad.addColorStop(0.55, '#291215');
            cavityGrad.addColorStop(1, '#3f1d20');
          } else {
            cavityGrad.addColorStop(0, '#120406');
            cavityGrad.addColorStop(0.45, '#26080d');
            cavityGrad.addColorStop(1, '#3d1117');
          }
          cavCtx.fillStyle = cavityGrad;
          cavCtx.fillRect(-effectiveHalfW - 12, cavTop, currentSpan + 24, cavH);

          const isAnimCav = mouthStyle === 'anime' || mouthStyle === 'chibi' || mouthStyle === 'cartoon';
          const upperToothH =
            mouthStyle === 'lips'
              ? Math.min(11.4, Math.max(5.4, mouthWidth * 0.114))
              : isAnimCav
                ? Math.min(10.0, Math.max(4.6, mouthWidth * 0.10))
                : mouthStyle === 'muzzle'
                  ? Math.min(8.0, Math.max(3.8, mouthWidth * 0.08))
                  : 0;
          const upperTeethAnchorY =
            cavityMidV -
            restHalfGap * 0.62 -
            maxUpLift * 0.56 -
            upperToothH * 0.36 +
            labioTuck * 3.1 -
            Math.min(2.6, laughTeethReveal * 1.4);
          const upperTeethEdgeY = upperTeethAnchorY + upperToothH;
          const palateContactY =
            mouthStyle === 'beak'
              ? cavityMidV - upLiftCenter + 1.2
              : Math.min(
                  upperTeethEdgeY - Math.min(2.2, upperToothH * 0.2),
                  cavityMidV - upLiftCenter + 2.0
                );
          const tongueFloorY =
            llLocalV + jawDropCenter + 1.5 - Math.max(-2, Math.min(3.5, cornerLift * 0.22));
          const lowerToothH =
            mouthStyle === 'lips' || isAnimCav
              ? Math.min(8.8, Math.max(4.4, mouthWidth * (mouthStyle === 'lips' ? 0.088 : 0.072))) /
                Math.max(0.5, Math.min(2.0, teethBalance))
              : 0;
          const lowerTeethCrownY = tongueFloorY - lowerToothH * 0.88;

          drawTongueLocal(
            cavCtx,
            palateContactY,
            upperTeethEdgeY,
            tongueFloorY,
            lowerTeethCrownY,
            mouthWidth,
            effectiveOpenness,
            tongueLift,
            tongueCurl,
            tongueBlade,
            tongueProtrusion,
            roundness,
            mouthStyle,
            lumScale,
            timeSec
          );
          drawLowerTeethLocal(
            cavCtx,
            tongueFloorY,
            mouthWidth,
            cavH,
            effectiveOpenness,
            roundness,
            mouthStyle,
            lumScale,
            teethBalance,
            teethGap,
            timeSec,
            dentalConfig,
            dentalHash,
            teethSpreadScale,
            puckerTeethHide
          );
          drawUpperTeethLocal(
            cavCtx,
            upperTeethAnchorY,
            mouthWidth,
            Math.max(effectiveOpenness, labioTuck * 0.24, laughStrength * 0.28),
            mouthStyle,
            lumScale,
            teethBalance,
            teethGap,
            timeSec,
            dentalConfig,
            dentalHash,
            teethSpreadScale,
            puckerTeethHide
          );
          drawInterdentalTipLocal(
            cavCtx,
            upperTeethEdgeY,
            lowerTeethCrownY,
            tongueFloorY,
            mouthWidth,
            effectiveOpenness,
            tongueProtrusion,
            mouthStyle,
            lumScale
          );
          cavCtx.restore();

          cavData = cavCtx.getImageData(0, 0, cavSubW, cavSubH).data;
          cachedCavPixels = cavData;
          cachedCavValid = true;
          cachedCavW = cavSubW;
          cachedCavH = cavSubH;
          cachedCavRelX = qCavRelX;
          cachedCavRelY = qCavRelY;
          cachedCavTheta = qCavTheta;
          cachedCavTop = qCavTop;
          cachedCavBot = qCavBot;
          cachedCavMouthW = qCavMouthW;
          cachedCavOpen = qCavOpen;
          cachedCavRound = qCavRound;
          cachedCavTLift = qCavTLift;
          cachedCavTCurl = qCavTCurl;
          cachedCavTBlade = qCavTBlade;
          cachedCavTProt = qCavTProt;
          cachedCavLabio = qCavLabio;
          cachedCavCorner = qCavCorner;
          cachedCavLum = qCavLum;
          cachedCavBal = qCavBal;
          cachedCavGap = qCavGap;
          cachedCavStyle = mouthStyle;
          cachedCavTime4 = qCavTime4;
          cachedCavDentalHash = dentalHash;
          cachedCavTeethSpread = qCavTeethSpread;
          cachedCavPuckerHide = qCavPuckerHide;
          cachedCavLaughReveal = qCavLaughReveal;
        }
      }

      const cavMaxX = cavSubW - 1;
      const cavMaxY = cavSubH - 1;
      const out = outImageData.data;
      outImageU32.fill(0);

      // Step B: Crisp bicubic inverse warp using cached rest lip LUTs & arch LUTs
      const featherPx = Math.max(
        1.15,
        Math.min(1.65, mouthWidth * 0.019 * (1 - 0.12 * hfCrispness))
      );
      const mouthAntiRingTol = 5 - 1.8 * hfCrispness;

      const sampleRefCheek = (cx: number, cy: number): [number, number, number] => {
        const sx = Math.max(0, Math.min(width - 1, Math.round(cx)));
        const sy = Math.max(0, Math.min(height - 1, Math.round(cy)));
        const sIdx = (sy * width + sx) * 4;
        return [sourcePixels[sIdx], sourcePixels[sIdx + 1], sourcePixels[sIdx + 2]];
      };
      const cheekRefL = sampleRefCheek(
        (le.x + ml.x) * 0.5 - eyeSpan * 0.08,
        (le.y + ml.y) * 0.55
      );
      const cheekRefR = sampleRefCheek(
        (re.x + mr.x) * 0.5 + eyeSpan * 0.08,
        (re.y + mr.y) * 0.55
      );
      const chinSkinRef = sampleRefCheek(
        mouthCenterX,
        ll.y + (chin.y - ll.y) * 0.48
      );

      const cheekStyleGain =
        mouthStyle === 'beak' ? 0.55 : mouthStyle === 'muzzle' ? 0.85 : 1.0;
      const speechOpenVal = Math.min(1, effectiveOpenness);
      const roundNormVal = Math.max(0, roundness);
      const laughCheekGain = expressiveCfg.bigLaugh.cheekLift;
      const puckerPinchGain = expressiveCfg.oPucker.pinchStrength;
      const smileNormVal = Math.max(0, cornerLift) / Math.max(12, mouthWidth * 0.22);
      const cheekLiftDrive = Math.min(
        1.55,
        speechOpenVal * 0.54 +
          posSpreadVal * 0.92 * laughCheekGain +
          smileNormVal * 0.58 * laughCheekGain +
          labioTuck * 0.22
      );

      const uLeft = cg.uLeft;
      const localSpan = cg.localSpan;
      const uMidTop = cg.uMidTop;
      const uMidBot = cg.uMidBot;

      const ringRoundWeight = roundness * expressiveCfg.oPucker.ringRoundness;
      const laughArchWeight = laughStrength * Math.min(1.5, expressiveCfg.bigLaugh.cornerLift * 0.72);

      // Recompute arch LUTs only when geometry, O-ring roundness, or D-laugh curvature changes beyond 0.002
      if (
        cg.lastArchVersion !== cg.version ||
        Math.abs(roundness - cg.lastArchRoundness) > 0.002 ||
        Math.abs(ringRoundWeight - cg.lastArchRingBoost) > 0.002 ||
        Math.abs(laughArchWeight - cg.lastArchLaughWeight) > 0.002
      ) {
        cg.lastArchVersion = cg.version;
        cg.lastArchRoundness = roundness;
        cg.lastArchRingBoost = ringRoundWeight;
        cg.lastArchLaughWeight = laughArchWeight;
        const upperArchExp = Math.max(0.36, 1.18 - ringRoundWeight * 0.62 - laughArchWeight * 0.34);
        const lowerArchExp = Math.max(0.36, 1.18 - ringRoundWeight * 0.62 + laughArchWeight * 0.14);
        const spanTopL = cg.spanTopL;
        const spanTopR = cg.spanTopR;
        const powTopL = cg.powTopL;
        const powTopR = cg.powTopR;
        const spanBotL = cg.spanBotL;
        const spanBotR = cg.spanBotR;
        const powBotL = cg.powBotL;
        const powBotR = cg.powBotR;
        const topSideLiftL = cg.topSideLiftL;
        const topSideLiftR = cg.topSideLiftR;
        const botSideDropL = cg.botSideDropL;
        const botSideDropR = cg.botSideDropR;
        const cupidDipFromAnchors =
          mouthStyle === 'lips'
            ? Math.max(0.04 * (1 - roundness * 1.65), cg.cupidBase) * Math.max(0, 1 - roundness * 1.65)
            : 0;

        for (let i = 0; i <= LIP_LUT_N; i++) {
          const uSample = uLeft + (i / LIP_LUT_N) * localSpan;
          let uArchVal = 0;
          if (uSample <= uMidTop) {
            const t = Math.max(0, Math.min(1, (uMidTop - uSample) / spanTopL));
            const hxSide = Math.pow(t, powTopL);
            const base = hxSide < 1 ? Math.pow(Math.cos(Math.PI * 0.5 * hxSide), upperArchExp) : 0;
            const cupidMod =
              cupidDipFromAnchors > 0 && hxSide < 0.5
                ? 1 - cupidDipFromAnchors * Math.exp(-(hxSide * hxSide) / 0.045)
                : 1;
            uArchVal = Math.max(0, base * cupidMod * (1 + topSideLiftL * Math.sin(Math.PI * t)));
          } else {
            const t = Math.max(0, Math.min(1, (uSample - uMidTop) / spanTopR));
            const hxSide = Math.pow(t, powTopR);
            const base = hxSide < 1 ? Math.pow(Math.cos(Math.PI * 0.5 * hxSide), upperArchExp) : 0;
            const cupidMod =
              cupidDipFromAnchors > 0 && hxSide < 0.5
                ? 1 - cupidDipFromAnchors * Math.exp(-(hxSide * hxSide) / 0.045)
                : 1;
            uArchVal = Math.max(0, base * cupidMod * (1 + topSideLiftR * Math.sin(Math.PI * t)));
          }
          lutUpperArch[i] = Math.min(1.18, uArchVal);

          let lArchVal = 0;
          if (uSample <= uMidBot) {
            const t = Math.max(0, Math.min(1, (uMidBot - uSample) / spanBotL));
            const hxSide = Math.pow(t, powBotL);
            const base = hxSide < 1 ? Math.pow(Math.cos(Math.PI * 0.5 * hxSide), lowerArchExp) : 0;
            lArchVal = Math.max(0, base * (1 + botSideDropL * Math.sin(Math.PI * t)));
          } else {
            const t = Math.max(0, Math.min(1, (uSample - uMidBot) / spanBotR));
            const hxSide = Math.pow(t, powBotR);
            const base = hxSide < 1 ? Math.pow(Math.cos(Math.PI * 0.5 * hxSide), lowerArchExp) : 0;
            lArchVal = Math.max(0, base * (1 + botSideDropR * Math.sin(Math.PI * t)));
          }
          lutLowerArch[i] = Math.min(1.18, lArchVal);
        }
      }

      // Linear combination update of 2D Cheek Vertex Deformation Mesh using cached per-vertex weights
      const openDrive = Math.min(1.15, speechOpenVal);

      const nasoDu =
        (spread * 0.25 * (spread > 0 ? expressiveCfg.bigLaugh.widthBoost : 1) +
          openDrive * 0.07 -
          roundNormVal * 0.16 * puckerPinchGain) *
        mouthWidth *
        cheekStyleGain;
      const nasoDv =
        (-(posSpreadVal * 0.14 * laughCheekGain + openDrive * 0.068) * mouthWidth -
          cornerLift * 0.36 * laughCheekGain +
          jawDropCenter * 0.12 +
          negSpreadVal * mouthWidth * 0.03) *
        cheekStyleGain;

      const malarDu =
        (openDrive * 0.08 +
          posSpreadVal * 0.135 * laughCheekGain -
          negSpreadVal * 0.045 -
          roundNormVal * 0.065 * puckerPinchGain) *
        mouthWidth *
        cheekStyleGain;
      const malarDv =
        (-(openDrive * 0.105 + posSpreadVal * 0.195 * laughCheekGain) *
          mouthWidth -
          Math.max(0, cornerLift) * 0.34 * laughCheekGain +
          jawDropCenter * 0.06) *
        cheekStyleGain;

      const buccalDu =
        (spread * 0.24 * (spread > 0 ? expressiveCfg.bigLaugh.widthBoost : puckerPinchGain) -
          roundNormVal * 0.23 * puckerPinchGain -
          openDrive * 0.092 -
          pressFactor * 0.05) *
        mouthWidth *
        cheekStyleGain;
      const buccalDv =
        (jawDropCenter * 0.38 -
          posSpreadVal * mouthWidth * 0.115 * laughCheekGain -
          cornerLift * 0.28 +
          negSpreadVal * mouthWidth * 0.035) *
        cheekStyleGain;

      const jawDu =
        (spread * 0.095 - openDrive * 0.082 - roundNormVal * 0.055 * puckerPinchGain) *
        mouthWidth *
        cheekStyleGain;
      const jawDv =
        (jawDropCenter * 0.64 - posSpreadVal * mouthWidth * 0.042 * laughCheekGain) *
        cheekStyleGain;

      const malarShadeGain = 0.052 * Math.min(1.5, Math.max(0, cheekLiftDrive));
      const nasoShadeGain =
        mouthStyle === 'lips' && cheekLiftDrive > 0.1
          ? 0.044 * Math.min(1.6, cheekLiftDrive * 0.92 * laughCheekGain)
          : 0;
      const buccalShadeGain =
        roundNormVal > 0.18
          ? 0.055 * roundNormVal * Math.min(1.6, expressiveCfg.oPucker.lipProtrusion * 0.78)
          : 0;

      const cWNaso = cg.cheekWNaso;
      const cWMalar = cg.cheekWMalar;
      const cWBuccal = cg.cheekWBuccal;
      const cWJaw = cg.cheekWJaw;
      const cSide = cg.cheekSideSign;
      const cPin = cg.cheekPin;
      const cPinNorm = cg.cheekWNorm;

      for (let vIdx = 0; vIdx < CHEEK_VERTS; vIdx++) {
        const pin = cPin[vIdx];
        if (pin <= 0.0005) {
          cheekVertDispU[vIdx] = 0;
          cheekVertDispV[vIdx] = 0;
          cheekVertShade[vIdx] = 0;
          continue;
        }
        const wn = cWNaso[vIdx];
        const wm = cWMalar[vIdx];
        const wb = cWBuccal[vIdx];
        const wj = cWJaw[vIdx];
        const pn = cPinNorm[vIdx];
        cheekVertDispU[vIdx] =
          (wn * nasoDu + wm * malarDu + wb * buccalDu + wj * jawDu) * pn * cSide[vIdx];
        cheekVertDispV[vIdx] =
          (wn * nasoDv + wm * malarDv + wb * buccalDv + wj * jawDv) * pn;
        cheekVertShade[vIdx] =
          (malarShadeGain * wm - nasoShadeGain * wn - buccalShadeGain * wb) * pin;
      }

      const cheekSpanU = cg.cheekSpanU;
      const cheekSpanV = cg.cheekSpanV;
      const invCheekSpanU = CHEEK_GRID_NX / cheekSpanU;
      const invCheekSpanV = CHEEK_GRID_NY / cheekSpanV;

      const invEffectiveHalfW = 1 / effectiveHalfW;
      const invCurrentSpan = 1 / currentSpan;
      const invLocalSpan = 1 / localSpan;
      const invJawHalfW = 1 / jawHalfW;
      const invCheekHalfW = 1 / cheekHalfW;
      const invUpperReach = 1 / upperReach;
      const invChinTaperSpan = 1 / chinTaperSpan;
      const invCornerReachV = 1 / cornerReachV;
      const chinBlendSpanConst = Math.max(8, mouthWidth * 0.28);
      const invChinBlendSpan = 1 / chinBlendSpanConst;
      const lipRimBandPx = Math.max(4.5, mouthWidth * 0.055);
      const srcClampMaxX = width - 1.001;
      const srcClampMaxY = height - 1.001;
      const srcStride = width * 4;

      const chinFloorEndBase =
        cg.chinLocalV + Math.max(4, Math.min(chinSpan * 0.12, eyeSpan * 0.08));
      const chinFloorStartBase = cg.chinLocalV - Math.max(2, chinSpan * 0.14);
      const chinLimitV = Math.max(chinFloorEndBase + 2, maxJawDrop + chinReach + 4);
      const vMid = 0.5 * (chinLimitV - cheekTopReach);
      const vHalf = 0.5 * (chinLimitV + cheekTopReach);
      const rotCx = localOriginX - vMid * sinT;
      const rotCy = localOriginY + vMid * cosT;
      const absCosT = cosT < 0 ? -cosT : cosT;
      const absSinT = sinT < 0 ? -sinT : sinT;
      const extX = cheekHalfW * absCosT + vHalf * absSinT + 2;
      const extY = cheekHalfW * absSinT + vHalf * absCosT + 2;
      const pxMin = Math.max(0, Math.floor(rotCx - extX));
      const pxMax = Math.min(roiW - 1, Math.ceil(rotCx + extX));
      const pyMin = Math.max(0, Math.floor(rotCy - extY));
      const pyMax = Math.min(roiH - 1, Math.ceil(rotCy + extY));

      const uRight = cg.uRight;
      const restTopEdgeL = lutRestTop[0];
      const restTopEdgeR = lutRestTop[LIP_LUT_N];
      const restBotEdgeL = lutRestBot[0];
      const restBotEdgeR = lutRestBot[LIP_LUT_N];
      const hasCheekActive =
        (nasoDu > 0.001 || nasoDu < -0.001) ||
        (nasoDv > 0.001 || nasoDv < -0.001) ||
        (malarDu > 0.001 || malarDu < -0.001) ||
        (malarDv > 0.001 || malarDv < -0.001) ||
        (buccalDu > 0.001 || buccalDu < -0.001) ||
        (buccalDv > 0.001 || buccalDv < -0.001) ||
        (jawDu > 0.001 || jawDu < -0.001) ||
        (jawDv > 0.001 || jawDv < -0.001) ||
        malarShadeGain > 0.0005 ||
        nasoShadeGain > 0.0005 ||
        buccalShadeGain > 0.0005;

      const puckerRollGain = roundness * expressiveCfg.oPucker.lipProtrusion;
      const puckerPuffBand = Math.max(7, mouthWidth * 0.155);
      const lipCushionCompress = Math.min(0.32, puckerRollGain * 0.155);
      const cornerDarkStart = laughStrength > 0.35 ? 0.68 : 0.52;
      const cornerDarkDepth = laughStrength > 0.35 ? 0.40 : 0.58;
      const gLut = glassesProtectMouth ? glassesProtectMouth.lut : null;
      const gMinX = glassesProtectMouth ? glassesProtectMouth.minX : 0;
      const gMaxX = glassesProtectMouth ? glassesProtectMouth.maxX : -1;
      const gMinY = glassesProtectMouth ? glassesProtectMouth.minY : 0;
      const gMaxY = glassesProtectMouth ? glassesProtectMouth.maxY : -1;

      for (let py = pyMin; py <= pyMax; py++) {
        const dy = py - localOriginY;
        const rowOffset = py * roiW;
        const gy = roiY + py;
        const rowGlassesOff = gLut !== null && gy >= gMinY && gy <= gMaxY ? gy * width : -1;

        for (let px = pxMin; px <= pxMax; px++) {
          if (rowGlassesOff >= 0) {
            const gx = roiX + px;
            if (gx >= gMinX && gx <= gMaxX && gLut![rowGlassesOff + gx] !== 0) {
              continue;
            }
          }
          const dx = px - localOriginX;
          const idx = (rowOffset + px) * 4;

          // Transform to mouth-aligned (u, v)
          const u = dx * cosT + dy * sinT;
          const v = -dx * sinT + dy * cosT;
          const absU = u < 0 ? -u : u;

          if (absU >= cheekHalfW || v <= -cheekTopReach || v >= chinLimitV) {
            continue;
          }

          // 1) Lip aperture coordinates mapped cleanly from [-effectiveHalfW, +effectiveHalfW] -> [0, 1]
          const hx = absU * invEffectiveHalfW;
          let upperArch = 0;
          let lowerArch = 0;
          let restTopOut: number;
          let restBotOut: number;
          if (hx < 1) {
            const outU01 = (u + effectiveHalfW) * invCurrentSpan;
            upperArch = sampleLipLut(lutUpperArch, outU01);
            lowerArch = sampleLipLut(lutLowerArch, outU01);
            restTopOut = sampleLipLut(lutRestTop, outU01);
            restBotOut = sampleLipLut(lutRestBot, outU01);
          } else {
            restTopOut = u < 0 ? restTopEdgeL : restTopEdgeR;
            restBotOut = u < 0 ? restBotEdgeL : restBotEdgeR;
          }
          const lipArch = upperArch > lowerArch ? upperArch : lowerArch;
          const restMidOut = 0.5 * (restTopOut + restBotOut);

          // 2) Wider anatomical mandible (jaw/chin) envelope out to jawHalfW (precomputed LUT)
          const jx = absU * invJawHalfW;
          const jawArch = jx >= 1 ? 0 : sampleLipLut(LUT_JAW_ARCH, jx);

          const smileLiftUpper =
            cornerLift > 0
              ? cornerLift * (1 - upperArch) * jawArch
              : cornerLift * (1 - lipArch) * jawArch;
          const smileLiftLower =
            cornerLift > 0
              ? cornerLift * (1 - lowerArch) * jawArch
              : cornerLift * (1 - lipArch) * jawArch;
          const labioTuckCenterW =
            labioTuck > 0.05 && hx < 0.82
              ? sampleBellLut(LUT_COS_BELL, hx / 0.82) * 2 - 1
              : 0;
          const labioTuckBotOffset = labioTuck * mouthWidth * 0.062 * labioTuckCenterW;
          const labioTuckTopOffset = labioTuck * mouthWidth * 0.026 * labioTuckCenterW;

          const topEdge =
            restMidOut -
            (restMidOut - restTopOut) * restRimBlend -
            upLiftCenter * upperArch -
            labioTuckTopOffset -
            smileLiftUpper;
          const botEdge =
            restMidOut +
            (restBotOut - restMidOut) * restRimBlend +
            jawDropCenter * lowerArch -
            labioTuckBotOffset -
            smileLiftLower;
          const jawDropTarget =
            restMidOut +
            (restBotOut - restMidOut) * restRimBlend +
            jawDropCenter * (lowerArch > jawArch * 0.82 ? lowerArch : jawArch * 0.82) -
            labioTuckBotOffset * 0.45 -
            smileLiftLower;

          // Horizontal corner stretch / tight O-pucker inward gather
          const vDiffMid = v - restMidOut;
          const absV = vDiffMid < 0 ? -vDiffMid : vDiffMid;
          const vCornerW =
            absV < cornerReachV
              ? sampleBellLut(LUT_COS_BELL, absV * invCornerReachV)
              : 0;
          const localWidthScale = 1 + (widthMod - 1) * vCornerW * jawArch;
          const srcU = u / (localWidthScale > 0.22 ? localWidthScale : 0.22);
          const srcU01 = (srcU - uLeft) * invLocalSpan;

          // Inside open mouth aperture (closed strictly on bilabial B/P/M stops)
          if (
            cavData !== null &&
            lipArch > 0 &&
            v > topEdge &&
            v < botEdge
          ) {
            const distTop = v - topEdge;
            const distBot = botEdge - v;
            const minEdgeDist = distTop < distBot ? distTop : distBot;

            const cavPx = px - cavSubX;
            const cavPy = py - cavSubY;
            const cX = cavPx < 0 ? 0 : cavPx > cavMaxX ? cavMaxX : cavPx;
            const cY = cavPy < 0 ? 0 : cavPy > cavMaxY ? cavMaxY : cavPy;
            const cIdx = (cY * cavSubW + cX) * 4;
            const cr = cavData[cIdx];
            const cg = cavData[cIdx + 1];
            const cb = cavData[cIdx + 2];
            // Lateral buccal-corridor darkening near corners (brighter lateral smile corridor during wide Big Laugh)
            let cornerShadow = 1;
            if (hx > cornerDarkStart) {
              const ct = (hx - cornerDarkStart) / (1 - cornerDarkStart);
              const ctClamp = ct > 1 ? 1 : ct;
              cornerShadow = 1 - cornerDarkDepth * ctClamp * (0.65 + 0.35 * ctClamp);
            }

            if (minEdgeDist >= featherPx) {
              // Inner oral cavity with crisp upper-lip cast occlusion & soft lower-lip inner rim contact
              const topShadow =
                distTop < 4.8 ? 0.52 + 0.48 * (distTop / 4.8) : 1;
              const botShadow =
                distBot < 2.4 ? 0.82 + 0.18 * (distBot / 2.4) : 1;
              const cavShade = topShadow * botShadow * cornerShadow;
              out[idx] = cr * cavShade;
              out[idx + 1] = cg * cavShade;
              out[idx + 2] = cb * cavShade;
              out[idx + 3] = 255;
            } else {
              // Crisp C1 anti-aliased lip border sampled from the TRUE 8-anchor upper/lower lip rim
              const lipT = smoothstep(0, featherPx, featherPx - minEdgeDist);
              const sRestTop =
                srcU <= uLeft
                  ? restTopEdgeL
                  : srcU >= uRight
                    ? restTopEdgeR
                    : sampleLipLut(lutRestTop, srcU01);
              const sRestBot =
                srcU <= uLeft
                  ? restBotEdgeL
                  : srcU >= uRight
                    ? restBotEdgeR
                    : sampleLipLut(lutRestBot, srcU01);
              const sRestMid = 0.5 * (sRestTop + sRestBot);
              const rimLocalV =
                distTop <= distBot
                  ? sRestMid - (sRestMid - sRestTop) * restRimBlend - 0.35
                  : sRestMid + (sRestBot - sRestMid) * restRimBlend + 0.25;
              const edgeSrcX = mouthCenterX + srcU * cosT - rimLocalV * sinT;
              const edgeSrcY = mouthCenterY + srcU * sinT + rimLocalV * cosT;
              sampleCrispBicubicInto(
                sourcePixels,
                width,
                height,
                edgeSrcX,
                edgeSrcY,
                _rgbScratch,
                mouthAntiRingTol
              );
              const lipShade = distTop <= distBot ? 0.74 : 0.8;
              out[idx] = cr * cornerShadow * (1 - lipT) + _rgbScratch[0] * lipShade * lipT;
              out[idx + 1] = cg * cornerShadow * (1 - lipT) + _rgbScratch[1] * lipShade * lipT;
              out[idx + 2] = cb * cornerShadow * (1 - lipT) + _rgbScratch[2] * lipShade * lipT;
              out[idx + 3] = 255;
            }
            continue;
          }

          // Vertical displacement for upper lip vs C1-continuous lower mandible/chin
          const effChinFloorEnd = Math.max(
            chinFloorEndBase,
            botEdge + Math.max(6, chinSpan * 0.14)
          );
          const effChinFloorStart = Math.min(
            chinFloorStartBase,
            effChinFloorEnd - Math.max(8, chinSpan * 0.22)
          );
          const chinFloorPin =
            v <= effChinFloorStart
              ? 1
              : v >= effChinFloorEnd
                ? 0
                : 1 - smoothstep(effChinFloorStart, effChinFloorEnd, v);
          let jawClothGuard = 1;
          if (v > Math.max(botEdge + 4, cg.chinLocalV + 1) && chinFloorPin > 0.001) {
            const gx = Math.max(0, Math.min(width - 1, roiX + px));
            const gy = Math.max(0, Math.min(height - 1, roiY + py));
            const oIdx = (gy * width + gx) * 4;
            if (sourcePixels[oIdx + 3] < 24) {
              jawClothGuard = 0;
            } else {
              const colDiff =
                Math.abs(sourcePixels[oIdx] - chinSkinRef[0]) +
                Math.abs(sourcePixels[oIdx + 1] - chinSkinRef[1]) +
                Math.abs(sourcePixels[oIdx + 2] - chinSkinRef[2]);
              jawClothGuard = 1 - smoothstep(115, 235, colDiff);
            }
          }
          const lowerClothLock = chinFloorPin * jawClothGuard;

          let srcV = v;
          let shade = 1;

          if (v <= topEdge) {
            const vDist = topEdge - v;
            if (vDist < upperReach) {
              const sRestTop =
                srcU <= uLeft
                  ? restTopEdgeL
                  : srcU >= uRight
                    ? restTopEdgeR
                    : sampleLipLut(lutRestTop, srcU01);
              const sRestBot =
                srcU <= uLeft
                  ? restBotEdgeL
                  : srcU >= uRight
                    ? restBotEdgeR
                    : sampleLipLut(lutRestBot, srcU01);
              const sRestMid = 0.5 * (sRestTop + sRestBot);
              const upperProf = sampleBellLut(LUT_COS_BELL, vDist * invUpperReach);
              const targetSrcRimTop = sRestMid - (sRestMid - sRestTop) * restRimBlend;
              // Radial vermilion puff during O-pucker plumps lip thickness outward instead of pinching thin
              const puckerCushion =
                lipCushionCompress > 0.01 && hx < 1.0 && vDist < puckerPuffBand
                  ? vDist *
                    lipCushionCompress *
                    sampleBellLut(LUT_SIN_BELL, vDist / puckerPuffBand) *
                    (1 - hx * 0.55)
                  : 0;
              srcV = v + puckerCushion - (topEdge - targetSrcRimTop) * upperProf;
              if (puckerRollGain > 0.16 && hx < 0.82 && vDist > 0.8 && vDist < puckerPuffBand) {
                const puckerRoll = sampleBellLut(LUT_SIN_BELL, vDist / puckerPuffBand);
                shade += 0.058 * puckerRollGain * puckerRoll * (1 - hx * 0.62);
              }
            }
          } else if (lowerClothLock > 0.001) {
            const vDist = v > botEdge ? v - botEdge : 0;
            if (vDist < chinReach) {
              const sRestTop =
                srcU <= uLeft
                  ? restTopEdgeL
                  : srcU >= uRight
                    ? restTopEdgeR
                    : sampleLipLut(lutRestTop, srcU01);
              const sRestBot =
                srcU <= uLeft
                  ? restBotEdgeL
                  : srcU >= uRight
                    ? restBotEdgeR
                    : sampleLipLut(lutRestBot, srcU01);
              const sRestMid = 0.5 * (sRestTop + sRestBot);
              const cbT = vDist * invChinBlendSpan;
              const cbClamped = cbT > 1 ? 1 : cbT;
              const chinFollow = cbClamped * cbClamped * (3 - 2 * cbClamped);
              const targetSrcRimBot = sRestMid + (sRestBot - sRestMid) * restRimBlend;
              const botDisp = botEdge - targetSrcRimBot;
              const jawDisp = jawDropTarget - targetSrcRimBot;
              const anchorDisp = botDisp + (jawDisp - botDisp) * chinFollow;

              const vChin =
                vDist <= chinSolidSpan
                  ? 1
                  : sampleBellLut(LUT_COS_BELL, (vDist - chinSolidSpan) * invChinTaperSpan);
              const puckerBotCushion =
                lipCushionCompress > 0.01 && hx < 1.0 && vDist < puckerPuffBand * 1.15
                  ? vDist *
                    lipCushionCompress *
                    1.08 *
                    sampleBellLut(LUT_SIN_BELL, vDist / (puckerPuffBand * 1.15)) *
                    (1 - hx * 0.55)
                  : 0;
              srcV = v - (puckerBotCushion + anchorDisp * vChin) * lowerClothLock;

              if (labioTuck > 0.22 && hx < 0.8 && vDist < 4.5) {
                shade -= 0.16 * labioTuck * (1 - vDist / 4.5) * (1 - hx * 0.4) * lowerClothLock;
              } else if (jawDropCenter > 3 && lipArch > 0.05 && vDist < 4.0) {
                shade = 1 - 0.2 * (1 - vDist / 4.0) * lowerClothLock;
              } else if (puckerRollGain > 0.16 && hx < 0.82 && vDist > 1.2 && vDist < puckerPuffBand * 1.15) {
                const puckerRoll = sampleBellLut(LUT_SIN_BELL, (vDist - 1.2) / (puckerPuffBand * 1.08));
                shade += 0.068 * puckerRollGain * puckerRoll * (1 - hx * 0.62) * lowerClothLock;
              } else if (jawDropCenter > 6 && vDist >= 6 && vDist < 16 && hx < 0.7) {
                const mentolabial = sampleBellLut(LUT_SIN_BELL, (vDist - 6) / 10);
                shade -= 0.06 * Math.min(1, effectiveOpenness) * mentolabial * (1 - hx) * lowerClothLock;
              }

              if (effectiveOpenness > 0.18 && vDist > chinSolidSpan * 0.85 && vDist < chinReach * 0.92 && jx < 0.9) {
                const submentalPhase =
                  (vDist - chinSolidSpan * 0.85) / (chinReach * 0.92 - chinSolidSpan * 0.85);
                const submentalShade = sampleBellLut(LUT_SIN_BELL, submentalPhase);
                shade -= 0.075 * Math.min(1, effectiveOpenness) * submentalShade * (1 - jx * 0.7) * lowerClothLock;
              }
            }
          }

          // Subtle commissure corner shading, O-pucker radial corner gather, and bilabial B/P/M seal line
          if ((effectiveOpenness > 0.15 || laughStrength > 0.25) && hx > 0.82 && hx < 1.14 && absV < mouthWidth * 0.18) {
            const cornerFalloff = 1 - Math.abs(hx - 0.98) / 0.16;
            const vFalloff = 1 - absV / (mouthWidth * 0.18);
            const cornerDimAmt = Math.max(Math.min(1, effectiveOpenness), laughStrength * 0.7);
            shade -=
              0.105 *
              cornerDimAmt *
              Math.max(0, cornerFalloff) *
              vFalloff;
          }
          if (puckerRollGain > 0.18 && hx > 0.65 && hx < 1.12 && absV < mouthWidth * 0.18) {
            const puckerEdge = 1 - Math.abs(hx - 0.88) / 0.24;
            const vPucker = 1 - absV / (mouthWidth * 0.18);
            shade -= 0.095 * puckerRollGain * Math.max(0, puckerEdge) * vPucker;
          }
          if (pressFactor > 0.22 && hx < 0.94 && absV < 2.8) {
            shade -= 0.16 * pressFactor * (1 - absV / 2.8) * (1 - hx * 0.55);
          }

          // 3) Secondary Cheek Anchor Vertex-Grid Deformation + Volumetric Shading
          let cheekDispU = 0;
          let cheekDispV = 0;
          let cheekShade = 0;
          let cheekColorGuard = v > botEdge ? lowerClothLock : 1;
          if (hasCheekActive && cheekColorGuard > 0.001) {
            const rawGu = (u + cheekHalfW) * invCheekSpanU;
            const rawGv = (v + cheekTopReach) * invCheekSpanV;
            const gu = rawGu < 0 ? 0 : rawGu > CHEEK_GRID_NX - 0.0001 ? CHEEK_GRID_NX - 0.0001 : rawGu;
            const gv = rawGv < 0 ? 0 : rawGv > CHEEK_GRID_NY - 0.0001 ? CHEEK_GRID_NY - 0.0001 : rawGv;
            const gx0 = gu | 0;
            const gy0 = gv | 0;
            const tx = gu - gx0;
            const ty = gv - gy0;
            const omTx = 1 - tx;
            const omTy = 1 - ty;
            const v00 = gy0 * CHEEK_GRID_STRIDE + gx0;
            const v10 = v00 + 1;
            const v01 = v00 + CHEEK_GRID_STRIDE;
            const v11 = v01 + 1;
            const w00 = omTx * omTy;
            const w10 = tx * omTy;
            const w01 = omTx * ty;
            const w11 = tx * ty;

            cheekDispU =
              cheekVertDispU[v00] * w00 +
              cheekVertDispU[v10] * w10 +
              cheekVertDispU[v01] * w01 +
              cheekVertDispU[v11] * w11;
            cheekDispV =
              cheekVertDispV[v00] * w00 +
              cheekVertDispV[v10] * w10 +
              cheekVertDispV[v01] * w01 +
              cheekVertDispV[v11] * w11;
            cheekShade =
              cheekVertShade[v00] * w00 +
              cheekVertShade[v10] * w10 +
              cheekVertShade[v01] * w01 +
              cheekVertShade[v11] * w11;

            const cheekLatNorm = absU * invCheekHalfW;
            if (cheekLatNorm > 0.7 && (cheekDispU !== 0 || cheekDispV !== 0 || cheekShade !== 0)) {
              const gx = Math.max(0, Math.min(width - 1, roiX + px));
              const gy = Math.max(0, Math.min(height - 1, roiY + py));
              const oIdx = (gy * width + gx) * 4;
              const ref = u < 0 ? cheekRefL : cheekRefR;
              const colDiff =
                Math.abs(sourcePixels[oIdx] - ref[0]) +
                Math.abs(sourcePixels[oIdx + 1] - ref[1]) +
                Math.abs(sourcePixels[oIdx + 2] - ref[2]);
              const outerRimT = smoothstep(0.7, 0.96, cheekLatNorm);
              const skinMatch = 1 - smoothstep(135, 275, colDiff);
              cheekColorGuard *= 1 - outerRimT * (1 - skinMatch);
            }
          }

          const finalSrcU = srcU - cheekDispU * cheekColorGuard;
          const finalSrcV = srcV - cheekDispV * cheekColorGuard;
          shade += cheekShade * cheekColorGuard;

          // Skip unwarped perimeter/static pixels (identical sourceCanvas lies cleanly beneath)
          const dU = finalSrcU - u;
          const dV = finalSrcV - v;
          if (
            dU > -0.045 &&
            dU < 0.045 &&
            dV > -0.045 &&
            dV < 0.045 &&
            shade > 0.997 &&
            shade < 1.003
          ) {
            continue;
          }

          const srcX = mouthCenterX + finalSrcU * cosT - finalSrcV * sinT;
          const srcY = mouthCenterY + finalSrcU * sinT + finalSrcV * cosT;

          // Crisp 16-tap Catmull-Rom strictly on the high-contrast lip border; fast bilinear on smooth cheek/jaw skin
          if (hx <= 1.04 && v >= topEdge - lipRimBandPx && v <= botEdge + lipRimBandPx) {
            sampleCrispBicubicInto(
              sourcePixels,
              width,
              height,
              srcX,
              srcY,
              _rgbScratch,
              mouthAntiRingTol
            );
            const sxLip = srcX < 0 ? 0 : srcX > srcClampMaxX ? srcClampMaxX : srcX;
            const syLip = srcY < 0 ? 0 : srcY > srcClampMaxY ? srcClampMaxY : srcY;
            const lipAIdx = ((syLip | 0) * width + (sxLip | 0)) * 4 + 3;
            out[idx] = _rgbScratch[0] * shade;
            out[idx + 1] = _rgbScratch[1] * shade;
            out[idx + 2] = _rgbScratch[2] * shade;
            out[idx + 3] = sourcePixels[lipAIdx];
          } else {
            const sx = srcX < 0 ? 0 : srcX > srcClampMaxX ? srcClampMaxX : srcX;
            const sy = srcY < 0 ? 0 : srcY > srcClampMaxY ? srcClampMaxY : srcY;
            const bx0 = sx | 0;
            const by0 = sy | 0;
            const bfx = sx - bx0;
            const bfy = sy - by0;
            const bomx = 1 - bfx;
            const bomy = 1 - bfy;
            const bw00 = bomx * bomy;
            const bw10 = bfx * bomy;
            const bw01 = bomx * bfy;
            const bw11 = bfx * bfy;
            const bi00 = by0 * srcStride + bx0 * 4;
            const bi10 = bi00 + 4;
            const bi01 = bi00 + srcStride;
            const bi11 = bi01 + 4;
            const ba00 = sourcePixels[bi00 + 3];
            const ba10 = sourcePixels[bi10 + 3];
            const ba01 = sourcePixels[bi01 + 3];
            const ba11 = sourcePixels[bi11 + 3];
            if ((ba00 & ba10 & ba01 & ba11) === 255) {
              out[idx] =
                (sourcePixels[bi00] * bw00 +
                  sourcePixels[bi10] * bw10 +
                  sourcePixels[bi01] * bw01 +
                  sourcePixels[bi11] * bw11) *
                shade;
              out[idx + 1] =
                (sourcePixels[bi00 + 1] * bw00 +
                  sourcePixels[bi10 + 1] * bw10 +
                  sourcePixels[bi01 + 1] * bw01 +
                  sourcePixels[bi11 + 1] * bw11) *
                shade;
              out[idx + 2] =
                (sourcePixels[bi00 + 2] * bw00 +
                  sourcePixels[bi10 + 2] * bw10 +
                  sourcePixels[bi01 + 2] * bw01 +
                  sourcePixels[bi11 + 2] * bw11) *
                shade;
              out[idx + 3] = 255;
            } else {
              const wba00 = ba00 * bw00;
              const wba10 = ba10 * bw10;
              const wba01 = ba01 * bw01;
              const wba11 = ba11 * bw11;
              const srcA = wba00 + wba10 + wba01 + wba11;
              if (srcA <= 0.5) {
                out[idx] = 0;
                out[idx + 1] = 0;
                out[idx + 2] = 0;
                out[idx + 3] = 0;
              } else {
                const scaleShade = shade / srcA;
                out[idx] =
                  (sourcePixels[bi00] * wba00 +
                    sourcePixels[bi10] * wba10 +
                    sourcePixels[bi01] * wba01 +
                    sourcePixels[bi11] * wba11) *
                  scaleShade;
                out[idx + 1] =
                  (sourcePixels[bi00 + 1] * wba00 +
                    sourcePixels[bi10 + 1] * wba10 +
                    sourcePixels[bi01 + 1] * wba01 +
                    sourcePixels[bi11 + 1] * wba11) *
                  scaleShade;
                out[idx + 2] =
                  (sourcePixels[bi00 + 2] * wba00 +
                    sourcePixels[bi10 + 2] * wba10 +
                    sourcePixels[bi01 + 2] * wba01 +
                    sourcePixels[bi11 + 2] * wba11) *
                  scaleShade;
                out[idx + 3] = Math.round(srcA);
              }
            }
          }
        }
      }

      const dirtyW = Math.max(1, pxMax - pxMin + 1);
      const dirtyH = Math.max(1, pyMax - pyMin + 1);
      roiCtx.putImageData(outImageData, 0, 0, pxMin, pyMin, dirtyW, dirtyH);
      ctx.drawImage(
        roiCanvas,
        pxMin,
        pyMin,
        dirtyW,
        dirtyH,
        roiX + pxMin,
        roiY + pyMin,
        dirtyW,
        dirtyH
      );
    }
  }

  // 2b. Subtle systolic arterial cheek flush on S1 ("lub") when live
  if (isLive && hbLub > 0.05) {
    const flushAlpha = 0.042 * hbLub;
    const cheekR = eyeSpan * 0.42;
    const cheekFlushShiftY = Math.max(-5, Math.min(3, -cheekLiftDriveGlobal * mouthWidth * 0.045));
    const drawFlush = (cx: number, cy: number) => {
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, cheekR);
      g.addColorStop(0, `rgba(232, 82, 92, ${flushAlpha.toFixed(4)})`);
      g.addColorStop(1, 'rgba(232, 82, 92, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, cheekR, 0, Math.PI * 2);
      ctx.fill();
    };
    drawFlush(le.x - eyeSpan * 0.12, (le.y + ml.y) * 0.53 + cheekFlushShiftY);
    drawFlush(re.x + eyeSpan * 0.12, (re.y + mr.y) * 0.53 + cheekFlushShiftY);
  }

  // 2c. Eyebrow Style Shaping, Eyelid-Closure Linkage & Supraorbital Muscle ROI Inverse Warp (zero per-frame heap allocations)
  if ((!editingAnchors || isLive) && allowEyeOverlay && sourcePixels && activeOcular) {
    const glassesCfg = getGlassesConfigFast(landmarks);
    const ocBrow = activeOcular;
    const leftCfgBrow = getEyeCustomConfigFast(landmarks, 'left');
    const rightCfgBrow = getEyeCustomConfigFast(landmarks, 'right');
    const liveGazeActiveBrow =
      effIsLive ||
      expression !== 'neutral' ||
      Boolean(ocular) ||
      Math.abs(eyebrowRaise) > 0.005;
    const computeBrowEyeClosure = (cfg: EyeCustomConfig, blinkVal: number, squintVal: number) => {
      const baseC = cfg.eyelidClosure;
      const maxC = cfg.maxEyelidClosure >= baseC ? cfg.maxEyelidClosure : baseC;
      const liveB = effIsLive ? blinkVal : 0;
      const emoC = liveGazeActiveBrow
        ? typeof ocBrow.emotionClosure === 'number'
          ? ocBrow.emotionClosure
          : Math.max(0, squintVal) * 0.34
        : 0;
      const restWithEmo = Math.max(-0.35, Math.min(maxC, baseC + emoC));
      return !effIsLive && previewMaxEyelidClosure
        ? maxC
        : Math.max(-0.35, Math.min(maxC, restWithEmo + (maxC - restWithEmo) * liveB));
    };
    const effectiveClosureL = computeBrowEyeClosure(leftCfgBrow, ocBrow.blinkLeft, ocBrow.squint ?? 0);
    const effectiveClosureR = computeBrowEyeClosure(rightCfgBrow, ocBrow.blinkRight, ocBrow.squint ?? 0);

    const closureDropL =
      (effectiveClosureL >= 0 ? effectiveClosureL * 0.48 : effectiveClosureL * 0.22) *
      browCfg.closureCoupling;
    const closureDropR =
      (effectiveClosureR >= 0 ? effectiveClosureR * 0.48 : effectiveClosureR * 0.22) *
      browCfg.closureCoupling;

    const subBrowMuscleDeform = Boolean(browCfg.subBrowMuscleDeform);
    const foreheadWrinklesEnabled = Boolean(browCfg.foreheadWrinkles);
    const maxBrowDrive = Math.max(
      Math.abs(ocBrow.browLY),
      Math.abs(ocBrow.browRY),
      Math.abs(ocBrow.innerBrowLeft),
      Math.abs(ocBrow.innerBrowRight),
      Math.abs(ocBrow.browPeakLeft),
      Math.abs(ocBrow.browPeakRight),
      Math.abs(ocBrow.browTailLeft),
      Math.abs(ocBrow.browTailRight),
      Math.abs(ocBrow.browFurrow),
      Math.abs(closureDropL),
      Math.abs(closureDropR)
    );
    const glassesProtectBrow = glassesCfg.enabled
      ? getGlassesProtectMask(glassesCfg, width, height, size)
      : null;
    const glassesVerBrow = glassesProtectBrow ? glassesProtectBrow.version : 0;

    if (maxBrowDrive > 0.004 || hasCustomBrow) {
      const browCouplingScale = Math.max(
        0.25,
        Math.min(2.2, (ocBrow.browLidCoupling ?? browLidCoupling ?? 1.0) * (0.85 + 0.15 * browCfg.deformationSensitivity))
      );
      const archBias = browCfg.archHeight - DEFAULT_EYEBROW_CONFIG.archHeight;
      const warpAndDrawOneBrow = (
        browCache: BrowSpriteCacheEntry,
        isLeft: boolean,
        inNorm: { x: number; y: number },
        pkNorm: { x: number; y: number },
        tlNorm: { x: number; y: number },
        eyeTopPx: { x: number; y: number },
        eyeCenterPx: { x: number; y: number },
        eyeRadiusNorm: number,
        innerDrive: number,
        peakDrive: number,
        tailDrive: number,
        furrowAmt: number,
        closureDrop: number
      ) => {
        const rawInX = (inNorm.x / 1000) * size;
        const bInY = (inNorm.y / 1000) * size;
        const bPkX = (pkNorm.x / 1000) * size;
        const bPkY = (pkNorm.y / 1000) * size;
        const rawTlX = (tlNorm.x / 1000) * size;
        const bTlY = (tlNorm.y / 1000) * size;

        const spanMidX = (rawInX + rawTlX) * 0.5;
        const bInX = spanMidX + (rawInX - spanMidX) * browCfg.lengthScale;
        const bTlX = spanMidX + (rawTlX - spanMidX) * browCfg.lengthScale;

        const browMinX = Math.min(bInX, bPkX, bTlX, rawInX, rawTlX);
        const browMaxX = Math.max(bInX, bPkX, bTlX, rawInX, rawTlX);
        const browSpan = Math.max(18, browMaxX - browMinX);
        const browMinY = Math.min(bInY, bPkY, bTlY);
        const browMaxY = Math.max(bInY, bPkY, bTlY);
        const eyeRadiusPx = Math.max(8, eyeRadiusNorm * size);

        // Combine emotion/manual deformation + user resting shape + eyelid closure follow-down linkage
        const effInnerDrive =
          innerDrive +
          browCfg.verticalOffset -
          browCfg.innerTilt * 0.65 -
          archBias * 0.08 -
          closureDrop * 0.85;
        const effPeakDrive =
          peakDrive + browCfg.verticalOffset + archBias * 0.72 - closureDrop * 1.08;
        const effTailDrive =
          tailDrive +
          browCfg.verticalOffset +
          browCfg.tailSlope * 0.65 -
          archBias * 0.1 -
          closureDrop * 0.96;
        const effFurrowAmt = Math.max(0, Math.min(1.25, furrowAmt + Math.max(0, browCfg.innerTilt) * 0.35));

        const maxShiftPx =
          Math.max(11, Math.min(46, eyeSpan * 0.27)) *
          (0.72 + 0.28 * Math.min(1.6, browCouplingScale));
        const dInnerY = -(effInnerDrive - effFurrowAmt * 0.24) * maxShiftPx;
        const dPeakY = -effPeakDrive * maxShiftPx;
        const dTailY = -effTailDrive * maxShiftPx;
        const inwardSign = isLeft ? 1 : -1;
        const pinchPx = Math.max(0, effFurrowAmt) * Math.min(9.5, browSpan * 0.13);

        // Optionally extend ROI into the supraorbital hood & glabella so eyebrow muscles pull upper-lid skin seamlessly;
        // when subBrowMuscleDeform is off, keep the warp tightly bound around the brow ridge and never sample or pull from the upper eyelid.
        const padX = Math.max(14, browSpan * 0.48);
        const upReach = Math.max(26, browSpan * 0.95);
        const tightBrowHalfH = Math.max(
          3,
          Math.min(eyeRadiusPx * 0.25, browCfg.thickness * eyeRadiusPx * 0.19)
        );
        const lidGuardY = eyeTopPx.y - Math.max(2.5, eyeRadiusPx * 0.16);
        const rawDownY = Math.max(browMaxY + 14, eyeTopPx.y + eyeRadiusPx * 0.16);
        const safeFloorY = Math.min(eyeCenterPx.y - eyeRadiusPx * 0.14, rawDownY);

        const clampBrowShiftY = (origY: number, rawDy: number): number => {
          const maxUp = -upReach * 0.52;
          const colGuard = Math.max(origY + 1.5, lidGuardY);
          const maxDown = subBrowMuscleDeform
            ? Math.max(4, safeFloorY - origY - 2)
            : Math.max(0, colGuard - origY - 2);
          return Math.max(maxUp, Math.min(maxDown, rawDy));
        };
        const effDInnerY = clampBrowShiftY(bInY, dInnerY);
        const effDPeakY = clampBrowShiftY(bPkY, dPeakY);
        const effDTailY = clampBrowShiftY(bTlY, dTailY);
        const targetMinY = Math.min(bInY + effDInnerY, bPkY + effDPeakY, bTlY + effDTailY);
        const targetMaxY = Math.max(bInY + effDInnerY, bPkY + effDPeakY, bTlY + effDTailY);

        const hasStylizedOverlay =
          browCfg.overlayMode === 'blend' || browCfg.overlayMode === 'draw';
        const needSkinWarp =
          browCfg.overlayMode === 'draw' ||
          Math.abs(effDInnerY) > 0.08 ||
          Math.abs(effDPeakY) > 0.08 ||
          Math.abs(effDTailY) > 0.08 ||
          pinchPx > 0.08 ||
          Math.abs(browCfg.lengthScale - 1.0) > 0.01;
        if (!needSkinWarp && !hasStylizedOverlay) return;

        const warpMaxFloorY = subBrowMuscleDeform
          ? Math.max(browMaxY + 10, targetMaxY + 6, safeFloorY)
          : Math.min(
              Math.max(browMaxY + 2, lidGuardY),
              Math.max(browMaxY, targetMaxY) + tightBrowHalfH
            );
        const stylizedFloorY = hasStylizedOverlay
          ? targetMaxY + Math.max(4, eyeRadiusPx * 0.36 * Math.max(0.8, browCfg.thickness))
          : browMaxY;
        const roiX = Math.max(0, Math.floor(browMinX - padX));
        const roiRight = Math.min(width, Math.ceil(browMaxX + padX));
        const roiY = Math.max(0, Math.floor(Math.min(browMinY, targetMinY) - upReach));
        const roiBottom = Math.min(
          height,
          Math.ceil(Math.max(warpMaxFloorY + 2, stylizedFloorY + 2))
        );
        const roiW = roiRight - roiX;
        const roiH = roiBottom - roiY;
        if (roiW < 6 || roiH < 6) return;

        const qInX = Math.round(bInX * 8);
        const qInY = Math.round(bInY * 8);
        const qPkX = Math.round(bPkX * 8);
        const qPkY = Math.round(bPkY * 8);
        const qTlX = Math.round(bTlX * 8);
        const qTlY = Math.round(bTlY * 8);
        const qDInnerY = Math.round(effDInnerY * 12);
        const qDPeakY = Math.round(effDPeakY * 12);
        const qDTailY = Math.round(effDTailY * 12);
        const qPinchPx = Math.round(pinchPx * 12);
        const qFurrow = Math.round(effFurrowAmt * 40);
        const qEyeR = Math.round(eyeRadiusPx * 4);
        const qEyeTopY = Math.round(eyeTopPx.y * 4);
        const qBrowThick = Math.round(browCfg.thickness * 100);
        const qBrowOpac = hasStylizedOverlay ? Math.round(browCfg.opacity * 100) : 0;
        const browColKey = hasStylizedOverlay ? browCfg.color : '';

        const browCacheHit =
          browCache.valid &&
          browCache.ctx !== null &&
          browCache.sourcePixelsRef === sourcePixels &&
          browCache.roiX === roiX &&
          browCache.roiY === roiY &&
          browCache.roiW === roiW &&
          browCache.roiH === roiH &&
          browCache.qInX === qInX &&
          browCache.qInY === qInY &&
          browCache.qPkX === qPkX &&
          browCache.qPkY === qPkY &&
          browCache.qTlX === qTlX &&
          browCache.qTlY === qTlY &&
          browCache.qDInnerY === qDInnerY &&
          browCache.qDPeakY === qDPeakY &&
          browCache.qDTailY === qDTailY &&
          browCache.qPinchPx === qPinchPx &&
          browCache.qFurrow === qFurrow &&
          browCache.qEyeR === qEyeR &&
          browCache.qEyeTopY === qEyeTopY &&
          browCache.glassesVer === glassesVerBrow &&
          browCache.overlayMode === browCfg.overlayMode &&
          browCache.browStyle === browCfg.style &&
          browCache.browColor === browColKey &&
          browCache.qBrowThick === qBrowThick &&
          browCache.qBrowOpac === qBrowOpac &&
          browCache.subBrowMuscleDeform === subBrowMuscleDeform;

        if (!browCacheHit) {
          if (!ensureBrowRoiBuffers(browCache, roiW, roiH) || !browCache.ctx || !browCache.imageData || !browCache.u32) {
            return;
          }
          const browCtx = browCache.ctx;
          const browImageData = browCache.imageData;
          const browImageU32 = browCache.u32;

          let pxMin = roiW;
          let pxMax = -1;
          let pyMin = roiH;
          let pyMax = -1;

          browCtx.clearRect(0, 0, roiW, roiH);

          if (needSkinWarp) {
            let eraseSkinR = 0;
            let eraseSkinG = 0;
            let eraseSkinB = 0;
            const isDrawMode = browCfg.overlayMode === 'draw';
            if (isDrawMode) {
              const sYAbove = Math.max(1, Math.min(height - 2, Math.round(browMinY - eyeRadiusPx * 0.42)));
              const maxBelowProbe = subBrowMuscleDeform
                ? safeFloorY - 2
                : Math.min(lidGuardY - 1, browMaxY + tightBrowHalfH * 1.15);
              const sYBelow = Math.max(1, Math.min(height - 2, Math.round(maxBelowProbe)));
              const useBelowProbe = sYBelow > browMaxY + 1;
              let accR = 0;
              let accG = 0;
              let accB = 0;
              let accCnt = 0;
              for (let k = 0; k < 3; k++) {
                const sx = Math.max(
                  1,
                  Math.min(width - 2, Math.round(browMinX + browSpan * (0.2 + k * 0.3)))
                );
                const offA = (sYAbove * width + sx) * 4;
                const offB = (sYBelow * width + sx) * 4;
                const aAlphaOk = sourcePixels[offA + 3] >= 140;
                const bAlphaOk = useBelowProbe && sourcePixels[offB + 3] >= 140;
                if (aAlphaOk && bAlphaOk) {
                  accR += sourcePixels[offA] * 0.68 + sourcePixels[offB] * 0.32;
                  accG += sourcePixels[offA + 1] * 0.68 + sourcePixels[offB + 1] * 0.32;
                  accB += sourcePixels[offA + 2] * 0.68 + sourcePixels[offB + 2] * 0.32;
                  accCnt++;
                } else if (aAlphaOk) {
                  accR += sourcePixels[offA];
                  accG += sourcePixels[offA + 1];
                  accB += sourcePixels[offA + 2];
                  accCnt++;
                } else if (bAlphaOk) {
                  accR += sourcePixels[offB];
                  accG += sourcePixels[offB + 1];
                  accB += sourcePixels[offB + 2];
                  accCnt++;
                }
              }
              if (accCnt > 0) {
                eraseSkinR = accR / accCnt;
                eraseSkinG = accG / accCnt;
                eraseSkinB = accB / accCnt;
              }
            }

            const out = browImageData.data;
            browImageU32.fill(0);
            const srcMaxX = width - 1.001;
            const srcMaxY = height - 1.001;
            const srcStride = width * 4;
            const eraseHalfBand = subBrowMuscleDeform
              ? Math.max(4.5, eyeRadiusPx * 0.36)
              : Math.min(tightBrowHalfH * 0.95, Math.max(3.5, eyeRadiusPx * 0.22));
            const spanInToTl = Math.abs(bTlX - bInX);
            const invSpanInToTl = spanInToTl > 2 ? 1 / spanInToTl : 0;
            const invPadX = 1 / padX;
            const invUpReach = 1 / upReach;
            const gLutB = glassesProtectBrow ? glassesProtectBrow.lut : null;
            const gMinXB = glassesProtectBrow ? glassesProtectBrow.minX : 0;
            const gMaxXB = glassesProtectBrow ? glassesProtectBrow.maxX : -1;
            const gMinYB = glassesProtectBrow ? glassesProtectBrow.minY : 0;
            const gMaxYB = glassesProtectBrow ? glassesProtectBrow.maxY : -1;

            for (let ly = 0; ly < roiH; ly++) {
              const gy = roiY + ly;
              const baseRowIdx = ly * roiW;
              const rowGlassesOff = gLutB !== null && gy >= gMinYB && gy <= gMaxYB ? gy * width : -1;
              for (let lx = 0; lx < roiW; lx++) {
                const gx = roiX + lx;
                if (rowGlassesOff >= 0 && gx >= gMinXB && gx <= gMaxXB && gLutB![rowGlassesOff + gx] !== 0) {
                  continue;
                }
                const rawT = invSpanInToTl > 0 ? Math.abs(gx - bInX) * invSpanInToTl : 0.5;
                const t01 = rawT < 0 ? 0 : rawT > 1 ? 1 : rawT;

                let ridgeY: number;
                let dispY: number;
                if (t01 <= 0.5) {
                  const u = t01 * 2;
                  const s = u * u * (3 - 2 * u);
                  ridgeY = bInY + (bPkY - bInY) * s;
                  dispY = effDInnerY + (effDPeakY - effDInnerY) * s;
                } else {
                  const u = (t01 - 0.5) * 2;
                  const s = u * u * (3 - 2 * u);
                  ridgeY = bPkY + (bTlY - bPkY) * s;
                  dispY = effDPeakY + (effDTailY - effDPeakY) * s;
                }

                let wX = 1;
                if (gx < browMinX) {
                  wX = sampleBellLut(LUT_COS_BELL, (browMinX - gx) * invPadX);
                } else if (gx > browMaxX) {
                  wX = sampleBellLut(LUT_COS_BELL, (gx - browMaxX) * invPadX);
                }
                if (wX <= 0.005) continue;

                const colGuardY = Math.max(ridgeY + 2, lidGuardY);
                const targetRidgeY = Math.min(colGuardY - 1.5, ridgeY + dispY);
                const effDispY = targetRidgeY - ridgeY;
                const lowerFloorY = subBrowMuscleDeform
                  ? Math.max(targetRidgeY + 4, safeFloorY)
                  : Math.max(
                      targetRidgeY + 2,
                      Math.min(colGuardY, Math.max(ridgeY, targetRidgeY) + tightBrowHalfH)
                    );

                let wY: number;
                let syRaw: number;
                let isSupraorbital = 0;
                if (gy <= targetRidgeY) {
                  const upDist = targetRidgeY - gy;
                  wY = sampleBellLut(LUT_COS_BELL, upDist * invUpReach);
                  syRaw = gy - effDispY * wY;
                } else {
                  const downSpan = Math.max(2, lowerFloorY - targetRidgeY);
                  const dNorm = (gy - targetRidgeY) / downSpan;
                  if (dNorm >= 1) continue;
                  wY = sampleBellLut(LUT_COS_BELL, dNorm);
                  // Monotonically map [targetRidgeY, lowerFloorY] -> [ridgeY, lowerFloorY] so upward brow moves never pull upper-eyelid pixels into the sub-brow gap
                  const srcDownSpan = Math.max(0.5, lowerFloorY - ridgeY);
                  syRaw = ridgeY + srcDownSpan * dNorm;
                  isSupraorbital = subBrowMuscleDeform ? 1 - dNorm * 0.35 : 0;
                }
                if (wY <= 0.005) continue;

                const w = wX * wY;
                const innerWeight = (1 - Math.min(1, t01 * 1.4)) * w;
                const finalDx = inwardSign * pinchPx * innerWeight;
                const sy = gy + (syRaw - gy) * wX;
                if (!isDrawMode && Math.abs(sy - gy) < 0.06 && Math.abs(finalDx) < 0.06) continue;

                const sx = gx - finalDx;
                const cx = sx < 0 ? 0 : sx > srcMaxX ? srcMaxX : sx;
                const cy = sy < 0 ? 0 : sy > srcMaxY ? srcMaxY : sy;
                const x0 = cx | 0;
                const y0 = cy | 0;
                const fx = cx - x0;
                const fy = cy - y0;
                const omx = 1 - fx;
                const omy = 1 - fy;
                const w00 = omx * omy;
                const w10 = fx * omy;
                const w01 = omx * fy;
                const w11 = fx * fy;
                const i00 = y0 * srcStride + x0 * 4;
                const i10 = i00 + 4;
                const i01 = i00 + srcStride;
                const i11 = i01 + 4;

                let shade = 1;
                if (subBrowMuscleDeform && effFurrowAmt > 0.12 && effDispY > 0.4) {
                  const hoodShadow =
                    effFurrowAmt *
                    (innerWeight * 0.14 + isSupraorbital * w * 0.1);
                  shade = Math.max(0.8, 1 - hoodShadow);
                } else if (subBrowMuscleDeform && effDispY < -1.5 && isSupraorbital > 0.1) {
                  shade = Math.min(1.06, 1 + Math.min(1, -effDispY / maxShiftPx) * isSupraorbital * w * 0.05);
                }

                const ba00 = sourcePixels[i00 + 3];
                const ba10 = sourcePixels[i10 + 3];
                const ba01 = sourcePixels[i01 + 3];
                const ba11 = sourcePixels[i11 + 3];
                let rVal = 0;
                let gVal = 0;
                let bVal = 0;
                let srcAlphaNorm = 1;
                if ((ba00 & ba10 & ba01 & ba11) === 255) {
                  rVal =
                    (sourcePixels[i00] * w00 +
                      sourcePixels[i10] * w10 +
                      sourcePixels[i01] * w01 +
                      sourcePixels[i11] * w11) *
                    shade;
                  gVal =
                    (sourcePixels[i00 + 1] * w00 +
                      sourcePixels[i10 + 1] * w10 +
                      sourcePixels[i01 + 1] * w01 +
                      sourcePixels[i11 + 1] * w11) *
                    shade;
                  bVal =
                    (sourcePixels[i00 + 2] * w00 +
                      sourcePixels[i10 + 2] * w10 +
                      sourcePixels[i01 + 2] * w01 +
                      sourcePixels[i11 + 2] * w11) *
                    shade;
                } else {
                  const wba00 = ba00 * w00;
                  const wba10 = ba10 * w10;
                  const wba01 = ba01 * w01;
                  const wba11 = ba11 * w11;
                  const srcA = wba00 + wba10 + wba01 + wba11;
                  srcAlphaNorm = srcA / 255;
                  if (srcA > 0.5) {
                    const scaleShade = shade / srcA;
                    rVal =
                      (sourcePixels[i00] * wba00 +
                        sourcePixels[i10] * wba10 +
                        sourcePixels[i01] * wba01 +
                        sourcePixels[i11] * wba11) *
                      scaleShade;
                    gVal =
                      (sourcePixels[i00 + 1] * wba00 +
                        sourcePixels[i10 + 1] * wba10 +
                        sourcePixels[i01 + 1] * wba01 +
                        sourcePixels[i11 + 1] * wba11) *
                      scaleShade;
                    bVal =
                      (sourcePixels[i00 + 2] * wba00 +
                        sourcePixels[i10 + 2] * wba10 +
                        sourcePixels[i01 + 2] * wba01 +
                        sourcePixels[i11 + 2] * wba11) *
                      scaleShade;
                  }
                }

                if (isDrawMode) {
                  const ridgeDist = Math.min(Math.abs(sy - ridgeY), Math.abs(gy - ridgeY)) / eraseHalfBand;
                  if (ridgeDist < 1) {
                    const eBell = sampleBellLut(LUT_COS_BELL, ridgeDist) * wX * 0.92;
                    const invBell = 1 - eBell;
                    rVal = rVal * invBell + eraseSkinR * shade * eBell;
                    gVal = gVal * invBell + eraseSkinG * shade * eBell;
                    bVal = bVal * invBell + eraseSkinB * shade * eBell;
                  }
                }

                const idx = (baseRowIdx + lx) * 4;
                out[idx] = rVal > 255 ? 255 : rVal;
                out[idx + 1] = gVal > 255 ? 255 : gVal;
                out[idx + 2] = bVal > 255 ? 255 : bVal;
                out[idx + 3] = Math.round(255 * srcAlphaNorm * Math.min(1, w * 2.4));

                if (lx < pxMin) pxMin = lx;
                if (lx > pxMax) pxMax = lx;
                if (ly < pyMin) pyMin = ly;
                if (ly > pyMax) pyMax = ly;
              }
            }

            if (pxMax >= pxMin && pyMax >= pyMin) {
              const dw = pxMax - pxMin + 1;
              const dh = pyMax - pyMin + 1;
              browCtx.putImageData(browImageData, 0, 0, pxMin, pyMin, dw, dh);
            }
          }

          if (hasStylizedOverlay) {
            drawStylizedEyebrow(
              browCtx,
              isLeft,
              bInX + inwardSign * pinchPx - roiX,
              bInY + effDInnerY - roiY,
              bPkX + inwardSign * pinchPx * 0.35 - roiX,
              bPkY + effDPeakY - roiY,
              bTlX - roiX,
              bTlY + effDTailY - roiY,
              eyeRadiusPx,
              browCfg,
              effFurrowAmt
            );
            pxMin = 0;
            pyMin = 0;
            pxMax = roiW - 1;
            pyMax = roiH - 1;
          }

          browCache.valid = true;
          browCache.sourcePixelsRef = sourcePixels;
          browCache.roiX = roiX;
          browCache.roiY = roiY;
          browCache.roiW = roiW;
          browCache.roiH = roiH;
          browCache.qInX = qInX;
          browCache.qInY = qInY;
          browCache.qPkX = qPkX;
          browCache.qPkY = qPkY;
          browCache.qTlX = qTlX;
          browCache.qTlY = qTlY;
          browCache.qDInnerY = qDInnerY;
          browCache.qDPeakY = qDPeakY;
          browCache.qDTailY = qDTailY;
          browCache.qPinchPx = qPinchPx;
          browCache.qFurrow = qFurrow;
          browCache.qEyeR = qEyeR;
          browCache.qEyeTopY = qEyeTopY;
          browCache.glassesVer = glassesVerBrow;
          browCache.overlayMode = browCfg.overlayMode;
          browCache.browStyle = browCfg.style;
          browCache.browColor = browColKey;
          browCache.qBrowThick = qBrowThick;
          browCache.qBrowOpac = qBrowOpac;
          browCache.subBrowMuscleDeform = subBrowMuscleDeform;
          if (pxMax >= pxMin && pyMax >= pyMin) {
            browCache.hasPixels = true;
            browCache.drawPxMin = pxMin;
            browCache.drawPyMin = pyMin;
            browCache.drawW = pxMax - pxMin + 1;
            browCache.drawH = pyMax - pyMin + 1;
          } else {
            browCache.hasPixels = false;
            browCache.drawW = 0;
            browCache.drawH = 0;
          }
        }

        if (browCache.hasPixels && browCache.drawW > 0 && browCache.drawH > 0) {
          ctx.drawImage(
            browCache.canvas,
            browCache.drawPxMin,
            browCache.drawPyMin,
            browCache.drawW,
            browCache.drawH,
            roiX + browCache.drawPxMin,
            roiY + browCache.drawPyMin,
            browCache.drawW,
            browCache.drawH
          );
        }
      };

      const flm = cg.fullLm;
      warpAndDrawOneBrow(
        leftBrowSpriteCache,
        true,
        flm.leftBrowInner,
        flm.leftBrowPeak,
        flm.leftBrowTail,
        leTop,
        le,
        getEyeNormalizedRadius(landmarks, 'left'),
        ocBrow.innerBrowLeft,
        ocBrow.browPeakLeft,
        ocBrow.browTailLeft,
        ocBrow.browFurrow,
        closureDropL
      );
      warpAndDrawOneBrow(
        rightBrowSpriteCache,
        false,
        flm.rightBrowInner,
        flm.rightBrowPeak,
        flm.rightBrowTail,
        reTop,
        re,
        getEyeNormalizedRadius(landmarks, 'right'),
        ocBrow.innerBrowRight,
        ocBrow.browPeakRight,
        ocBrow.browTailRight,
        ocBrow.browFurrow,
        closureDropR
      );
    }

    // 2d. Optional Emotion-Driven Forehead & Glabella Wrinkles / Creases (Cached Sprite, Alpha & Glasses Protected)
    if (foreheadWrinklesEnabled) {
      const wrinkleStrength = Math.max(0.2, Math.min(2.0, browCfg.foreheadWrinkleIntensity ?? 1.0));
      const rawForehead = Math.max(0, ocBrow.foreheadCrease ?? 0) * wrinkleStrength;
      const rawGlabella = Math.max(0, ocBrow.glabellaCrease ?? 0) * wrinkleStrength;
      if (rawForehead >= 0.08 || rawGlabella >= 0.10) {
        const flmW = cg.fullLm;
        const lInX = (flmW.leftBrowInner.x / 1000) * size;
        const lInY = (flmW.leftBrowInner.y / 1000) * size;
        const lPkX = (flmW.leftBrowPeak.x / 1000) * size;
        const lPkY = (flmW.leftBrowPeak.y / 1000) * size;
        const rInX = (flmW.rightBrowInner.x / 1000) * size;
        const rInY = (flmW.rightBrowInner.y / 1000) * size;
        const rPkX = (flmW.rightBrowPeak.x / 1000) * size;
        const rPkY = (flmW.rightBrowPeak.y / 1000) * size;

        const eyeRadAvg =
          (getEyeNormalizedRadius(landmarks, 'left') + getEyeNormalizedRadius(landmarks, 'right')) *
          0.5 *
          size;
        const browShiftScale = Math.max(10, Math.min(44, eyeSpan * 0.25));
        const liftL = (ocBrow.browPeakLeft + browCfg.verticalOffset - closureDropL * 0.85) * browShiftScale;
        const liftR = (ocBrow.browPeakRight + browCfg.verticalOffset - closureDropR * 0.85) * browShiftScale;
        const asymPx = liftL - liftR;

        const inMidX = (lInX + rInX) * 0.5;
        const inMidY = (lInY + rInY) * 0.5;
        const browBridgeGap = Math.max(eyeRadAvg * 0.45, Math.abs(rInX - lInX));
        const foreheadSpanW = Math.max(eyeSpan * 1.12, Math.abs(rPkX - lPkX) * 1.24);

        const roiW = Math.max(32, Math.ceil(foreheadSpanW + eyeRadAvg * 1.1));
        const roiX = Math.max(0, Math.floor(inMidX - roiW * 0.5));
        const roiRight = Math.min(width, roiX + roiW);
        const effRoiW = Math.max(8, roiRight - roiX);
        const roiY = Math.max(
          0,
          Math.floor(Math.min(lPkY - liftL, rPkY - liftR, inMidY) - eyeRadAvg * 2.25)
        );
        const roiBottom = Math.min(
          height,
          Math.ceil(Math.max(lInY, rInY) + eyeRadAvg * 0.72)
        );
        const effRoiH = Math.max(8, roiBottom - roiY);

        const qForehead = Math.round(rawForehead * 40);
        const qGlabella = Math.round(rawGlabella * 40);
        const qAsym = Math.round(asymPx * 4);
        const qLiftL = Math.round(liftL * 4);
        const qLiftR = Math.round(liftR * 4);
        const qEyeR = Math.round(eyeRadAvg * 4);

        const fCache = foreheadWrinkleCache;
        const fCacheHit =
          fCache.valid &&
          fCache.ctx !== null &&
          fCache.sourcePixelsRef === sourcePixels &&
          fCache.roiX === roiX &&
          fCache.roiY === roiY &&
          fCache.roiW === effRoiW &&
          fCache.roiH === effRoiH &&
          fCache.qForehead === qForehead &&
          fCache.qGlabella === qGlabella &&
          fCache.qAsym === qAsym &&
          fCache.qLiftL === qLiftL &&
          fCache.qLiftR === qLiftR &&
          fCache.qEyeR === qEyeR &&
          fCache.glassesVer === glassesVerBrow;

        if (!fCacheHit) {
          if (fCache.canvas.width !== effRoiW || fCache.canvas.height !== effRoiH) {
            fCache.canvas.width = effRoiW;
            fCache.canvas.height = effRoiH;
            fCache.ctx = fCache.canvas.getContext('2d', { willReadFrequently: true });
          } else if (!fCache.ctx) {
            fCache.ctx = fCache.canvas.getContext('2d', { willReadFrequently: true });
          }
          const fCtx = fCache.ctx;
          if (fCtx) {
            fCtx.clearRect(0, 0, effRoiW, effRoiH);

            // Sample skin tone & alpha across upper forehead so wrinkles adapt to skin tone and never float on transparent BG
            let sR = 0;
            let sG = 0;
            let sB = 0;
            let sA = 0;
            let sCnt = 0;
            const sampleY = Math.max(1, Math.min(height - 2, Math.round(inMidY - eyeRadAvg * 0.78)));
            for (let k = -2; k <= 2; k++) {
              const sx = Math.max(1, Math.min(width - 2, Math.round(inMidX + k * browBridgeGap * 0.28)));
              const sIdx = (sampleY * width + sx) * 4;
              const pa = sourcePixels[sIdx + 3];
              sA += pa;
              if (pa > 64) {
                sR += sourcePixels[sIdx];
                sG += sourcePixels[sIdx + 1];
                sB += sourcePixels[sIdx + 2];
                sCnt++;
              }
            }

            const avgAlphaNorm = sA / (5 * 255);
            if (sCnt >= 2 && avgAlphaNorm >= 0.35) {
              const skinR = sR / sCnt;
              const skinG = sG / sCnt;
              const skinB = sB / sCnt;
              const crR = Math.round(Math.max(18, skinR * 0.56 - 10));
              const crG = Math.round(Math.max(12, skinG * 0.45 - 12));
              const crB = Math.round(Math.max(12, skinB * 0.43 - 10));
              const hiR = Math.round(Math.min(255, skinR * 1.09 + 10));
              const hiG = Math.round(Math.min(255, skinG * 1.07 + 8));
              const hiB = Math.round(Math.min(255, skinB * 1.05 + 6));

              const lxMid = inMidX - roiX;
              const drawSkinFoldCurve = (
                x0: number,
                y0: number,
                c1x: number,
                c1y: number,
                c2x: number,
                c2y: number,
                x1: number,
                y1: number,
                alpha: number,
                lineW: number
              ) => {
                if (alpha <= 0.015) return;
                const grad = fCtx.createLinearGradient(x0, y0, x1, y1);
                grad.addColorStop(0, `rgba(${crR}, ${crG}, ${crB}, 0)`);
                grad.addColorStop(0.22, `rgba(${crR}, ${crG}, ${crB}, ${(alpha * 0.85).toFixed(3)})`);
                grad.addColorStop(0.5, `rgba(${crR}, ${crG}, ${crB}, ${alpha.toFixed(3)})`);
                grad.addColorStop(0.78, `rgba(${crR}, ${crG}, ${crB}, ${(alpha * 0.85).toFixed(3)})`);
                grad.addColorStop(1, `rgba(${crR}, ${crG}, ${crB}, 0)`);

                // Soft outer furrow shadow
                fCtx.strokeStyle = grad;
                fCtx.lineWidth = lineW * 2.15;
                fCtx.lineCap = 'round';
                fCtx.beginPath();
                fCtx.moveTo(x0, y0);
                fCtx.bezierCurveTo(c1x, c1y, c2x, c2y, x1, y1);
                fCtx.stroke();

                // Crisp fold trough
                fCtx.lineWidth = Math.max(0.75, lineW * 0.85);
                fCtx.stroke();

                // Subtle lower skin-ridge highlight for natural 3D depth
                const hiGrad = fCtx.createLinearGradient(x0, y0, x1, y1);
                hiGrad.addColorStop(0, `rgba(${hiR}, ${hiG}, ${hiB}, 0)`);
                hiGrad.addColorStop(0.3, `rgba(${hiR}, ${hiG}, ${hiB}, ${(alpha * 0.42).toFixed(3)})`);
                hiGrad.addColorStop(0.7, `rgba(${hiR}, ${hiG}, ${hiB}, ${(alpha * 0.42).toFixed(3)})`);
                hiGrad.addColorStop(1, `rgba(${hiR}, ${hiG}, ${hiB}, 0)`);
                fCtx.strokeStyle = hiGrad;
                fCtx.lineWidth = Math.max(0.7, lineW * 0.72);
                const hiOff = Math.max(1.0, lineW * 1.15);
                fCtx.beginPath();
                fCtx.moveTo(x0, y0 + hiOff);
                fCtx.bezierCurveTo(c1x, c1y + hiOff, c2x, c2y + hiOff, x1, y1 + hiOff);
                fCtx.stroke();
              };

              // 1) Transverse Frontalis Wrinkles (抬头纹) on surprise/shocked/curious/anxious/skeptical
              if (rawForehead >= 0.08) {
                const fAmt = Math.min(1.25, rawForehead);
                const baseForeY = (lPkY - liftL + rPkY - liftR) * 0.5 - roiY;
                const foldSpecs = [
                  { dy: 0.54, spanMul: 0.42, alphaMul: 0.34, dip: 0.08, lw: 0.036 },
                  { dy: 0.94, spanMul: 0.47, alphaMul: 0.42, dip: 0.11, lw: 0.042 },
                  { dy: 1.34, spanMul: 0.36, alphaMul: 0.27, dip: 0.07, lw: 0.033 },
                ];
                const asymBias = Math.max(-1, Math.min(1, asymPx / Math.max(6, eyeRadAvg * 0.7)));
                for (let fi = 0; fi < foldSpecs.length; fi++) {
                  const sp = foldSpecs[fi];
                  const halfSpan = foreheadSpanW * sp.spanMul * (0.85 + 0.15 * Math.min(1, fAmt));
                  const fy = baseForeY - eyeRadAvg * sp.dy;
                  if (fy < 2 || fy > effRoiH - 3) continue;
                  const dipY = eyeRadAvg * sp.dip;
                  const xL = lxMid - halfSpan;
                  const xR = lxMid + halfSpan;
                  const yL = fy - asymBias * eyeRadAvg * 0.14;
                  const yR = fy + asymBias * eyeRadAvg * 0.14;
                  const archLift = eyeRadAvg * 0.14;
                  const alphaL = fAmt * sp.alphaMul * (asymBias < -0.2 ? 0.75 : 1);
                  const alphaR = fAmt * sp.alphaMul * (asymBias > 0.2 ? 0.75 : 1);
                  const foldAlpha = Math.min(0.46, Math.max(alphaL, alphaR));
                  const lw = Math.max(0.85, eyeRadAvg * sp.lw);

                  drawSkinFoldCurve(
                    xL,
                    yL + dipY * 0.6,
                    lxMid - halfSpan * 0.42,
                    yL - archLift,
                    lxMid + halfSpan * 0.42,
                    yR - archLift,
                    xR,
                    yR + dipY * 0.6,
                    foldAlpha,
                    lw
                  );
                }
              }

              // 2) Glabella Corrugator "11" Lines & Nasal Root Furrow (眉间川字纹) on angry/suspicious/sad/anxious
              if (rawGlabella >= 0.10) {
                const gAmt = Math.min(1.3, rawGlabella);
                const glYTop = inMidY - eyeRadAvg * 0.72 - roiY;
                const glYBot = inMidY + eyeRadAvg * 0.24 - roiY;
                const glOffX = Math.max(2.5, browBridgeGap * 0.22);
                const glAlpha = Math.min(0.48, gAmt * 0.40);
                const glLw = Math.max(0.85, eyeRadAvg * 0.042);

                // Left & right vertical corrugator creases
                for (const sideS of [-1, 1]) {
                  const gxTop = lxMid + sideS * (glOffX + eyeRadAvg * 0.10);
                  const gxBot = lxMid + sideS * (glOffX * 0.78);
                  const c1x = lxMid + sideS * (glOffX * 0.88);
                  const c1y = glYTop + (glYBot - glYTop) * 0.34;
                  const c2x = lxMid + sideS * (glOffX * 0.72);
                  const c2y = glYTop + (glYBot - glYTop) * 0.70;
                  drawSkinFoldCurve(gxTop, glYTop, c1x, c1y, c2x, c2y, gxBot, glYBot, glAlpha, glLw);
                }

                // Subtle third central crease + horizontal procerus bridge fold on intense anger/furrow
                if (gAmt > 0.48) {
                  const midCreaseAlpha = Math.min(0.32, (gAmt - 0.42) * 0.42);
                  drawSkinFoldCurve(
                    lxMid,
                    glYTop + eyeRadAvg * 0.14,
                    lxMid - 0.4,
                    (glYTop + glYBot) * 0.45,
                    lxMid + 0.4,
                    (glYTop + glYBot) * 0.7,
                    lxMid,
                    glYBot - eyeRadAvg * 0.06,
                    midCreaseAlpha,
                    glLw * 0.85
                  );
                  const bridgeY = glYBot + eyeRadAvg * 0.06;
                  const bridgeSpan = browBridgeGap * 0.34;
                  drawSkinFoldCurve(
                    lxMid - bridgeSpan,
                    bridgeY - 0.8,
                    lxMid - bridgeSpan * 0.35,
                    bridgeY + 1.0,
                    lxMid + bridgeSpan * 0.35,
                    bridgeY + 1.0,
                    lxMid + bridgeSpan,
                    bridgeY - 0.8,
                    midCreaseAlpha * 0.88,
                    glLw * 0.85
                  );
                }
              }

              // Strictly mask output against source alpha & glasses frames so transparent BG / glasses stay 100% untouched
              const fImg = fCtx.getImageData(0, 0, effRoiW, effRoiH);
              const fData = fImg.data;
              const gLutW = glassesProtectBrow ? glassesProtectBrow.lut : null;
              const gMinXW = glassesProtectBrow ? glassesProtectBrow.minX : 0;
              const gMaxXW = glassesProtectBrow ? glassesProtectBrow.maxX : -1;
              const gMinYW = glassesProtectBrow ? glassesProtectBrow.minY : 0;
              const gMaxYW = glassesProtectBrow ? glassesProtectBrow.maxY : -1;
              let anyPixel = false;
              for (let ly = 0; ly < effRoiH; ly++) {
                const gy = roiY + ly;
                const rowGlasses = gLutW !== null && gy >= gMinYW && gy <= gMaxYW ? gy * width : -1;
                for (let lx = 0; lx < effRoiW; lx++) {
                  const oIdx = (ly * effRoiW + lx) * 4;
                  const curA = fData[oIdx + 3];
                  if (curA === 0) continue;
                  const gx = roiX + lx;
                  if (rowGlasses >= 0 && gx >= gMinXW && gx <= gMaxXW && gLutW![rowGlasses + gx] !== 0) {
                    fData[oIdx + 3] = 0;
                    continue;
                  }
                  const srcA = sourcePixels[(gy * width + gx) * 4 + 3];
                  if (srcA < 255) {
                    const maskedA = Math.round((curA * srcA) / 255);
                    fData[oIdx + 3] = maskedA;
                    if (maskedA > 0) anyPixel = true;
                  } else {
                    anyPixel = true;
                  }
                }
              }
              if (anyPixel) {
                fCtx.putImageData(fImg, 0, 0);
              }
              fCache.hasPixels = anyPixel;
            } else {
              fCache.hasPixels = false;
            }

            fCache.valid = true;
            fCache.sourcePixelsRef = sourcePixels;
            fCache.roiX = roiX;
            fCache.roiY = roiY;
            fCache.roiW = effRoiW;
            fCache.roiH = effRoiH;
            fCache.qForehead = qForehead;
            fCache.qGlabella = qGlabella;
            fCache.qAsym = qAsym;
            fCache.qLiftL = qLiftL;
            fCache.qLiftR = qLiftR;
            fCache.qEyeR = qEyeR;
            fCache.glassesVer = glassesVerBrow;
          }
        }

        if (fCache.hasPixels) {
          ctx.drawImage(fCache.canvas, roiX, roiY);
        }
      }
    }
  }

  // 3. Eyeball & Eyelid Overlay inside Anchored Eye Base (Offscreen Sprite-Cached at 60fps)
  if (activeOcular && allowEyeOverlay) {
    const oc = activeOcular;
    const leftCfg = getEyeCustomConfigFast(landmarks, 'left');
    const rightCfg = getEyeCustomConfigFast(landmarks, 'right');

    _leftEyeAnchorScratch.x = landmarks.leftEye.x / 1000;
    _leftEyeAnchorScratch.y = landmarks.leftEye.y / 1000;
    _leftEyeAnchorScratch.r = getEyeNormalizedRadius(landmarks, 'left');
    _leftEyeAnchorScratch.irisScale = getEyeIrisScale(landmarks, 'left');

    _rightEyeAnchorScratch.x = landmarks.rightEye.x / 1000;
    _rightEyeAnchorScratch.y = landmarks.rightEye.y / 1000;
    _rightEyeAnchorScratch.r = getEyeNormalizedRadius(landmarks, 'right');
    _rightEyeAnchorScratch.irisScale = getEyeIrisScale(landmarks, 'right');

    const liveGazeActive =
      (!editingAnchors || effIsLive) &&
      (effIsLive ||
        effExpression !== 'neutral' ||
        Boolean(effOcularInput) ||
        Math.abs(effEyebrowRaise) > 0.005);
    const baseLookX = liveGazeActive ? (oc.eyeBallX ?? oc.gazeXNorm ?? 0) : 0;
    const baseLookY = liveGazeActive ? (oc.eyeBallY ?? -(oc.gazeYNorm ?? 0)) : 0;
    const leftLookX = Math.max(-1, Math.min(1, leftCfg.pupilOffsetX + baseLookX));
    const leftLookY = Math.max(-1, Math.min(1, leftCfg.pupilOffsetY + baseLookY));
    const rightLookX = Math.max(-1, Math.min(1, rightCfg.pupilOffsetX + baseLookX));
    const rightLookY = Math.max(-1, Math.min(1, rightCfg.pupilOffsetY + baseLookY));

    buildEyesInto(
      {
        leftAnchor: _leftEyeAnchorScratch,
        rightAnchor: _rightEyeAnchorScratch,
        width,
        height,
        lookX: baseLookX,
        lookY: baseLookY,
        leftLookX,
        leftLookY,
        rightLookX,
        rightLookY,
        irisScale: liveGazeActive ? (oc.irisScale ?? 1.0) : 1.0,
        pupilScale: liveGazeActive ? (oc.pupilScale ?? 1.0) : 1.0,
        squint: liveGazeActive ? (oc.squint ?? 0) : 0,
        blinkLeft: effIsLive ? oc.blinkLeft : 0,
        blinkRight: effIsLive ? oc.blinkRight : 0,
      },
      _leftEyeGeomScratch,
      _rightEyeGeomScratch
    );

    const catchBoost = Math.max(0.2, Math.min(1.8, 0.9 * (oc.catchlightBoost ?? 1)));
    const qCatch = Math.round(catchBoost * 16);
    const effBrowCoupling = Math.max(0, Math.min(2.0, oc.browLidCoupling ?? browLidCoupling ?? 1.0));
    const subBrowDeformActive = Boolean(browCfg.subBrowMuscleDeform);
    const eyeMuscleLinkScale = (!editingAnchors || effIsLive) && subBrowDeformActive ? effBrowCoupling : 0;
    const browFurrowNow = liveGazeActive ? Math.max(0, Math.min(1, oc.browFurrow ?? 0)) : 0;
    const qBrowShadow = Math.round(browFurrowNow * eyeMuscleLinkScale * 24);

    const keepEyesConsistent = landmarks.syncBothEyes !== false;

    // Harmonize auto eyelid color between left & right eyes when syncBothEyes is active
    // so mismatched periocular shading never turns one eyelid dark while the other stays light.
    let resolvedAutoLeftLid = eyelidColorLeft;
    let resolvedAutoRightLid = eyelidColorRight;
    if (keepEyesConsistent) {
      const [lr, lg, lb] = parseCachedCssRgb(eyelidColorLeft);
      const [rr, rg, rb] = parseCachedCssRgb(eyelidColorRight);
      const lumL = 0.299 * lr + 0.587 * lg + 0.114 * lb;
      const lumR = 0.299 * rr + 0.587 * rg + 0.114 * rb;
      let ur: number;
      let ug: number;
      let ub: number;
      if (Math.abs(lumL - lumR) > 16) {
        const wL = lumL > lumR ? 0.8 : 0.2;
        const wR = 1 - wL;
        ur = Math.round(lr * wL + rr * wR);
        ug = Math.round(lg * wL + rg * wR);
        ub = Math.round(lb * wL + rb * wR);
      } else {
        ur = Math.round((lr + rr) * 0.5);
        ug = Math.round((lg + rg) * 0.5);
        ub = Math.round((lb + rb) * 0.5);
      }
      const unifiedCss = `rgb(${ur}, ${ug}, ${ub})`;
      resolvedAutoLeftLid = unifiedCss;
      resolvedAutoRightLid = unifiedCss;
    }

    // Also compute unified auto iris tone when both eyes stay consistent
    let unifiedAutoIrisRgb: [number, number, number] | null = null;
    if (keepEyesConsistent) {
      const lAutoIris = sampleIrisTone(
        sourcePixels,
        width,
        height,
        _leftEyeGeomScratch.cx,
        _leftEyeGeomScratch.cy,
        _leftEyeGeomScratch.r
      );
      const rAutoIris = sampleIrisTone(
        sourcePixels,
        width,
        height,
        _rightEyeGeomScratch.cx,
        _rightEyeGeomScratch.cy,
        _rightEyeGeomScratch.r
      );
      const lumIL = 0.299 * lAutoIris[0] + 0.587 * lAutoIris[1] + 0.114 * lAutoIris[2];
      const lumIR = 0.299 * rAutoIris[0] + 0.587 * rAutoIris[1] + 0.114 * rAutoIris[2];
      if (Math.abs(lumIL - lumIR) > 18) {
        const wL = lumIL > lumIR ? 0.72 : 0.28;
        const wR = 1 - wL;
        unifiedAutoIrisRgb = [
          Math.round(lAutoIris[0] * wL + rAutoIris[0] * wR),
          Math.round(lAutoIris[1] * wL + rAutoIris[1] * wR),
          Math.round(lAutoIris[2] * wL + rAutoIris[2] * wR),
        ];
      } else {
        unifiedAutoIrisRgb = [
          Math.round((lAutoIris[0] + rAutoIris[0]) * 0.5),
          Math.round((lAutoIris[1] + rAutoIris[1]) * 0.5),
          Math.round((lAutoIris[2] + rAutoIris[2]) * 0.5),
        ];
      }
    }

    const blitCachedEyeSprite = (
      eye: BuiltEyeGeometry,
      cfg: EyeCustomConfig,
      autoEyelidColor: string,
      autoIrisOverrideRgb: [number, number, number] | null,
      cache: EyeSpriteCacheEntry
    ) => {
      const { cx, cy, r, irisR, pupilR, highlightR, offsetX, offsetY } = eye;
      const customLidHex =
        typeof cfg.eyelidColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(cfg.eyelidColor)
          ? cfg.eyelidColor
          : null;
      const hasCustomLidColor = Boolean(customLidHex);
      const effectiveEyelidColor = customLidHex ?? autoEyelidColor;
      const [er, eg, eb] = parseCachedCssRgb(effectiveEyelidColor);
      const lidShadowMul = Math.max(0, Math.min(1.5, cfg.eyelidShadow ?? 1.0));
      const qLidShadow = Math.round(lidShadowMul * 100);

      // Copy & biomechanically modulate eye mask contour with optional brow-eyelid muscle linkage (zero allocations)
      const isLeftSide = eye.side === 'left';
      const innerDrv = liveGazeActive
        ? (isLeftSide ? oc.innerBrowLeft : oc.innerBrowRight)
        : 0;
      const peakDrv = liveGazeActive
        ? (isLeftSide ? oc.browPeakLeft : oc.browPeakRight)
        : 0;
      const tailDrv = liveGazeActive
        ? (isLeftSide ? oc.browTailLeft : oc.browTailRight)
        : 0;
      const avgBrowDrv = 0.3 * innerDrv + 0.48 * peakDrv + 0.22 * tailDrv;

      const baseMask = cfg.mask;
      _browLinkedEyeMaskScratch.widthScale = baseMask.widthScale;
      _browLinkedEyeMaskScratch.heightScale = Math.max(
        0.2,
        Math.min(1.5, baseMask.heightScale * (1 + avgBrowDrv * 0.16 * eyeMuscleLinkScale))
      );
      _browLinkedEyeMaskScratch.upperArch = Math.max(
        -0.25,
        Math.min(1.0, baseMask.upperArch + avgBrowDrv * 0.2 * eyeMuscleLinkScale)
      );
      _browLinkedEyeMaskScratch.upperPeakX = baseMask.upperPeakX;
      _browLinkedEyeMaskScratch.lowerArch = Math.max(
        -0.25,
        Math.min(1.0, baseMask.lowerArch - Math.max(0, browFurrowNow) * 0.08 * eyeMuscleLinkScale)
      );
      _browLinkedEyeMaskScratch.lowerPeakX = baseMask.lowerPeakX;
      _browLinkedEyeMaskScratch.tiltDeg = Math.max(
        -35,
        Math.min(35, Math.round((baseMask.tiltDeg + (tailDrv - innerDrv) * 9 * eyeMuscleLinkScale) * 10) / 10)
      );
      _browLinkedEyeMaskScratch.innerLift = Math.max(
        -0.45,
        Math.min(
          0.45,
          baseMask.innerLift + (innerDrv * 0.14 - browFurrowNow * 0.1) * eyeMuscleLinkScale
        )
      );
      _browLinkedEyeMaskScratch.outerLift = Math.max(
        -0.45,
        Math.min(0.45, baseMask.outerLift + tailDrv * 0.12 * eyeMuscleLinkScale)
      );
      _browLinkedEyeMaskScratch.feather = baseMask.feather;

      _browLinkedEyeCfgScratch.eyelidClosure = cfg.eyelidClosure;
      _browLinkedEyeCfgScratch.maxEyelidClosure = cfg.maxEyelidClosure;
      _browLinkedEyeCfgScratch.pupilOffsetX = cfg.pupilOffsetX;
      _browLinkedEyeCfgScratch.pupilOffsetY = cfg.pupilOffsetY;
      _browLinkedEyeCfgScratch.maskPreset = cfg.maskPreset;
      _browLinkedEyeCfgScratch.lashConfig = cfg.lashConfig;
      _browLinkedEyeCfgScratch.eyeStyle = cfg.eyeStyle;
      _browLinkedEyeCfgScratch.eyelidColor = cfg.eyelidColor;
      _browLinkedEyeCfgScratch.eyelidShadow = cfg.eyelidShadow;
      _browLinkedEyeCfgScratch.irisColor = cfg.irisColor;

      const baseClosure = cfg.eyelidClosure;
      const maxClosure = cfg.maxEyelidClosure >= baseClosure ? cfg.maxEyelidClosure : baseClosure;
      const liveBlink = effIsLive ? eye.blink : 0;
      const emoClosure = liveGazeActive
        ? typeof oc.emotionClosure === 'number'
          ? oc.emotionClosure
          : Math.max(0, eye.squint) * 0.34
        : 0;
      const restingWithEmotion = Math.max(-0.35, Math.min(maxClosure, baseClosure + emoClosure));
      const effectiveClosure =
        !effIsLive && previewMaxEyelidClosure
          ? maxClosure
          : Math.max(
              -0.35,
              Math.min(
                maxClosure,
                restingWithEmotion + (maxClosure - restingWithEmotion) * liveBlink
              )
            );

      const mask = _browLinkedEyeMaskScratch;
      const lash: EyelashConfig = cfg.lashConfig ?? DEFAULT_EYELASH_CONFIG;
      const lashEnabled = Boolean(lash.enabled);
      const lashExtraMargin = lashEnabled
        ? r * (0.28 + lash.length * 0.48 + lash.outerFlare * 0.22)
        : 0;

      const widenPad = effectiveClosure < 0 ? Math.min(0.35, -effectiveClosure) * 0.65 : 0;
      const maskSpanR = r * Math.max(1.08, mask.widthScale * 1.08, mask.heightScale * (1 + widenPad) * 1.08);
      const liftPad = Math.max(Math.abs(mask.innerLift), Math.abs(mask.outerLift)) * 0.28;
      const coverRx = Math.max(r * 1.0, r * mask.widthScale * 1.09);
      const coverRy = Math.max(r * 0.54, r * (mask.heightScale * (1 + widenPad) * 1.06 + liftPad));
      const coverMaxR = Math.max(coverRx, coverRy);
      const coverTiltRad = (eye.side === 'left' ? -1 : 1) * ((mask.tiltDeg * Math.PI) / 180);
      const neededHalf = Math.ceil(
        Math.max(
          coverMaxR + 4 + lashExtraMargin * 0.6,
          r * (mask.widthScale + Math.abs(mask.innerLift) + Math.abs(mask.outerLift) + 0.32) +
            lashExtraMargin,
          r * (mask.heightScale * (1 + widenPad) * 1.25 + 0.32) + lashExtraMargin
        ) + 6
      );
      const targetSize = Math.max(32, Math.ceil((neededHalf * 2) / 16) * 16);
      const halfSize = targetSize * 0.5;
      cache.size = targetSize;
      cache.halfSize = halfSize;
      const scx = halfSize;
      const scy = halfSize;

      // 1) Independently cached periocular skin cover patch (elliptical & fitted to eyelid height so it never bleeds into brow skin)
      const qCoverRx = Math.round(coverRx * 4);
      const qCoverRy = Math.round(coverRy * 4);
      const qCoverTilt = Math.round(coverTiltRad * 1000);
      if (
        !cache.coverValid ||
        !cache.coverCtx ||
        cache.coverSize !== targetSize ||
        cache.coverQRad !== qCoverRx ||
        cache.coverQRy !== qCoverRy ||
        cache.coverQTilt !== qCoverTilt ||
        cache.coverEr !== er ||
        cache.coverEg !== eg ||
        cache.coverEb !== eb
      ) {
        if (cache.coverCanvas.width !== targetSize || cache.coverCanvas.height !== targetSize) {
          cache.coverCanvas.width = targetSize;
          cache.coverCanvas.height = targetSize;
          cache.coverCtx = cache.coverCanvas.getContext('2d');
        } else if (!cache.coverCtx) {
          cache.coverCtx = cache.coverCanvas.getContext('2d');
        }
        const cCtx = cache.coverCtx;
        if (cCtx) {
          cCtx.clearRect(0, 0, targetSize, targetSize);
          cCtx.save();
          cCtx.translate(scx, scy);
          if (coverTiltRad !== 0) cCtx.rotate(coverTiltRad);
          cCtx.scale(coverRx, coverRy);
          const coverGrad = cCtx.createRadialGradient(0, 0, 0.7, 0, 0, 1);
          coverGrad.addColorStop(0, `rgb(${er}, ${eg}, ${eb})`);
          coverGrad.addColorStop(0.76, `rgba(${er}, ${eg}, ${eb}, 0.96)`);
          coverGrad.addColorStop(1, `rgba(${er}, ${eg}, ${eb}, 0)`);
          cCtx.fillStyle = coverGrad;
          cCtx.beginPath();
          cCtx.arc(0, 0, 1, 0, Math.PI * 2);
          cCtx.fill();
          cCtx.restore();
          cache.coverSize = targetSize;
          cache.coverQRad = qCoverRx;
          cache.coverQRy = qCoverRy;
          cache.coverQTilt = qCoverTilt;
          cache.coverEr = er;
          cache.coverEg = eg;
          cache.coverEb = eb;
          cache.coverValid = true;
        }
      }

      const drawX = cx - halfSize;
      const drawY = cy - halfSize;
      if (cache.coverValid) {
        ctx.drawImage(cache.coverCanvas, drawX, drawY);
      }

      // Draw realistic periocular micro-wrinkles (crow's feet and under-eye folds) during squinting & speech expressions
      const squintVal = Math.max(0, effectiveClosure, eye.squint, liveGazeActive ? (oc.squint ?? 0) : 0);
      if (squintVal > 0.03) {
        ctx.save();
        const sideSign = eye.side === 'left' ? 1 : -1;
        const wrinkleAlpha = Math.min(0.45, squintVal * 0.38);
        ctx.strokeStyle = `rgba(50, 34, 25, ${wrinkleAlpha.toFixed(3)})`;
        ctx.lineWidth = Math.max(0.8, r * 0.035);
        ctx.lineCap = 'round';

        // Outer corner crow's feet
        const ocX = cx + sideSign * r * 0.88;
        const ocY = cy + r * 0.04;
        const rayLen = r * 0.32;

        // Ray 1 (upward-outward)
        ctx.beginPath();
        ctx.moveTo(ocX, ocY);
        ctx.lineTo(ocX + sideSign * rayLen * 0.95, ocY - rayLen * 0.55);
        ctx.stroke();

        // Ray 2 (horizontal-outward)
        ctx.beginPath();
        ctx.moveTo(ocX, ocY + r * 0.08);
        ctx.lineTo(ocX + sideSign * (rayLen * 1.05), ocY + r * 0.08);
        ctx.stroke();

        // Ray 3 (downward-outward)
        ctx.beginPath();
        ctx.moveTo(ocX, ocY + r * 0.16);
        ctx.lineTo(ocX + sideSign * rayLen * 0.95, ocY + r * 0.62);
        ctx.stroke();

        // Under-eye micro-folds
        ctx.lineWidth = Math.max(0.7, r * 0.028);
        ctx.strokeStyle = `rgba(55, 38, 28, ${(wrinkleAlpha * 0.85).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(cx - r * 0.35, cy + r * 0.76);
        ctx.quadraticCurveTo(cx, cy + r * 0.88, cx + r * 0.35, cy + r * 0.76);
        ctx.stroke();

        ctx.restore();
      }

      // Quantized keys ONLY for eyelid/mask/lash geometry (completely decoupled from gaze/pupil/catchlight!)
      const qR = Math.round(r * 4);
      const qClosure = Math.round(effectiveClosure * 150);
      const qWidthScale = Math.round(mask.widthScale * 100);
      const qHeightScale = Math.round(mask.heightScale * 100);
      const qUpperArch = Math.round(mask.upperArch * 100);
      const qLowerArch = Math.round(mask.lowerArch * 100);
      const qInnerLift = Math.round(mask.innerLift * 100);
      const qOuterLift = Math.round(mask.outerLift * 100);

      const [lashR, lashG, lashB] = lashEnabled ? parseCachedCssRgb(lash.color) : [24, 16, 22];
      const qLashLen = lashEnabled ? Math.round(lash.length * 100) : 0;
      const qLashDens = lashEnabled ? Math.round(lash.density) : 0;
      const qLashThick = lashEnabled ? Math.round(lash.thickness * 100) : 0;
      const qLashCurl = lashEnabled ? Math.round(lash.curl * 100) : 0;
      const qLashFlare = lashEnabled ? Math.round(lash.outerFlare * 100) : 0;
      const lashLower = lashEnabled && Boolean(lash.lowerLashes);
      const qLashLowerLen = lashLower ? Math.round(lash.lowerLength * 100) : 0;
      const qLashOpac = lashEnabled ? Math.round(lash.opacity * 100) : 0;

      const lidCacheHit =
        cache.lidValid &&
        cache.lidCtx !== null &&
        cache.lidCanvas.width === targetSize &&
        cache.lidCanvas.height === targetSize &&
        cache.qR === qR &&
        cache.qClosure === qClosure &&
        cache.qBrowShadow === qBrowShadow &&
        cache.qLidShadow === qLidShadow &&
        cache.hasCustomLidColor === hasCustomLidColor &&
        cache.er === er &&
        cache.eg === eg &&
        cache.eb === eb &&
        cache.mWidthScale === qWidthScale &&
        cache.mHeightScale === qHeightScale &&
        cache.mUpperArch === qUpperArch &&
        cache.mUpperPeakX === mask.upperPeakX &&
        cache.mLowerArch === qLowerArch &&
        cache.mLowerPeakX === mask.lowerPeakX &&
        cache.mTiltDeg === mask.tiltDeg &&
        cache.mInnerLift === qInnerLift &&
        cache.mOuterLift === qOuterLift &&
        cache.mFeather === mask.feather &&
        cache.lashEnabled === lashEnabled &&
        cache.lashStyle === (lashEnabled ? lash.style : 'none') &&
        cache.qLashLen === qLashLen &&
        cache.qLashDens === qLashDens &&
        cache.qLashThick === qLashThick &&
        cache.qLashCurl === qLashCurl &&
        cache.qLashFlare === qLashFlare &&
        cache.lashLower === lashLower &&
        cache.qLashLowerLen === qLashLowerLen &&
        cache.lashR === lashR &&
        cache.lashG === lashG &&
        cache.lashB === lashB &&
        cache.qLashOpac === qLashOpac;

      if (!lidCacheHit) {
        if (cache.lidCanvas.width !== targetSize || cache.lidCanvas.height !== targetSize) {
          cache.lidCanvas.width = targetSize;
          cache.lidCanvas.height = targetSize;
          cache.lidCtx = cache.lidCanvas.getContext('2d');
        } else if (!cache.lidCtx) {
          cache.lidCtx = cache.lidCanvas.getContext('2d');
        }
        const sCtx = cache.lidCtx;
        if (!sCtx) return;

        sCtx.clearRect(0, 0, targetSize, targetSize);

        const maskBez = computeEyeMaskBezierInto(
          scx,
          scy,
          r,
          eye.side,
          _browLinkedEyeCfgScratch,
          effectiveClosure,
          cache.maskBez
        );

        // Soft upper-eyelid orbital shading + brow-hood shadow + closure tint (clipped inside eye mask)
        if (effectiveClosure < 0.985) {
          const scleraR = Math.max(r * 1.15, maskSpanR * 1.15);
          sCtx.save();
          traceEyeMaskPath(sCtx, maskBez);
          sCtx.clip();

          const topShadY =
            Math.min(maskBez.inner.y, maskBez.outer.y, maskBez.upperPeak.y) - r * 0.06;
          const botShadY =
            Math.max(maskBez.inner.y, maskBez.outer.y, maskBez.lowerTrough.y) + r * 0.06;
          const browHoodShade = Math.min(0.26, browFurrowNow * eyeMuscleLinkScale * 0.16);
          const shadSpan = Math.max(
            4,
            (botShadY - topShadY) * (0.42 + effectiveClosure * 0.36 + browHoodShade * 0.65)
          );
          const lidShadowAlpha = Math.min(
            0.78,
            (0.28 + effectiveClosure * 0.24 + browHoodShade) * lidShadowMul
          );
          if (lidShadowAlpha > 0.01) {
            const shadR = Math.round(er * 0.22 + 12);
            const shadG = Math.round(eg * 0.16 + 8);
            const shadB = Math.round(eb * 0.22 + 14);
            const lidShadowGrad = sCtx.createLinearGradient(
              scx,
              topShadY,
              scx,
              topShadY + shadSpan
            );
            lidShadowGrad.addColorStop(
              0,
              `rgba(${shadR}, ${shadG}, ${shadB}, ${lidShadowAlpha.toFixed(3)})`
            );
            lidShadowGrad.addColorStop(1, `rgba(${shadR}, ${shadG}, ${shadB}, 0)`);
            sCtx.fillStyle = lidShadowGrad;
            sCtx.fillRect(scx - scleraR, topShadY, scleraR * 2, shadSpan);
          }

          if (effectiveClosure > 0.03) {
            const closeTintAlpha = Math.min(
              0.88,
              effectiveClosure * (hasCustomLidColor ? 0.62 : 0.36)
            );
            sCtx.fillStyle = `rgba(${er}, ${eg}, ${eb}, ${closeTintAlpha.toFixed(3)})`;
            sCtx.fillRect(scx - scleraR, topShadY, scleraR * 2, botShadY - topShadY);
          }

          sCtx.restore();
        }

        // Custom Eyelid Color upper-lid tint / eyeshadow blend outside & along the upper aperture
        if (hasCustomLidColor) {
          sCtx.save();
          sCtx.lineCap = 'round';
          sCtx.lineJoin = 'round';
          // Soft outer upper-eyelid band shifted slightly upward into the crease zone
          sCtx.strokeStyle = `rgba(${er}, ${eg}, ${eb}, 0.34)`;
          sCtx.lineWidth = Math.max(2.0, r * 0.28);
          sCtx.beginPath();
          sCtx.moveTo(maskBez.inner.x, maskBez.inner.y - r * 0.08);
          sCtx.bezierCurveTo(
            maskBez.u1c1.x,
            maskBez.u1c1.y - r * 0.14,
            maskBez.u1c2.x,
            maskBez.u1c2.y - r * 0.16,
            maskBez.upperPeak.x,
            maskBez.upperPeak.y - r * 0.15
          );
          sCtx.bezierCurveTo(
            maskBez.u2c1.x,
            maskBez.u2c1.y - r * 0.16,
            maskBez.u2c2.x,
            maskBez.u2c2.y - r * 0.14,
            maskBez.outer.x,
            maskBez.outer.y - r * 0.08
          );
          sCtx.stroke();

          sCtx.strokeStyle = `rgba(${er}, ${eg}, ${eb}, 0.56)`;
          sCtx.lineWidth = Math.max(1.2, r * 0.12);
          sCtx.beginPath();
          sCtx.moveTo(maskBez.inner.x, maskBez.inner.y - r * 0.03);
          sCtx.bezierCurveTo(
            maskBez.u1c1.x,
            maskBez.u1c1.y - r * 0.06,
            maskBez.u1c2.x,
            maskBez.u1c2.y - r * 0.07,
            maskBez.upperPeak.x,
            maskBez.upperPeak.y - r * 0.06
          );
          sCtx.bezierCurveTo(
            maskBez.u2c1.x,
            maskBez.u2c1.y - r * 0.07,
            maskBez.u2c2.x,
            maskBez.u2c2.y - r * 0.06,
            maskBez.outer.x,
            maskBez.outer.y - r * 0.03
          );
          sCtx.stroke();
          sCtx.restore();
        }

        // Natural feathered mask edge blending + tapered anatomical lash contours
        const feather = mask.feather;
        if (feather > 0.04 && effectiveClosure < 0.985) {
          sCtx.save();
          traceEyeMaskPath(sCtx, maskBez);
          sCtx.lineJoin = 'round';
          sCtx.lineCap = 'round';
          sCtx.strokeStyle = `rgba(${er}, ${eg}, ${eb}, ${(0.28 * feather).toFixed(3)})`;
          sCtx.lineWidth = Math.max(1.2, r * (0.04 + 0.14 * feather));
          sCtx.stroke();

          sCtx.strokeStyle = `rgba(${er}, ${eg}, ${eb}, ${(0.54 * feather).toFixed(3)})`;
          sCtx.lineWidth = Math.max(0.8, r * (0.018 + 0.052 * feather));
          sCtx.stroke();
          sCtx.restore();
        }

        // Upper lash contour + soft lower lid rim + optional customizable eyelashes
        sCtx.save();
        sCtx.lineCap = 'round';
        sCtx.lineJoin = 'round';

        if (effectiveClosure < 0.985) {
          sCtx.strokeStyle = lashEnabled
            ? `rgba(${lashR}, ${lashG}, ${lashB}, ${(0.28 * lash.opacity).toFixed(3)})`
            : 'rgba(42, 26, 30, 0.22)';
          sCtx.lineWidth = Math.max(0.75, r * (lashEnabled ? 0.032 : 0.026));
          sCtx.beginPath();
          sCtx.moveTo(maskBez.outer.x, maskBez.outer.y);
          sCtx.bezierCurveTo(
            maskBez.l1c1.x,
            maskBez.l1c1.y,
            maskBez.l1c2.x,
            maskBez.l1c2.y,
            maskBez.lowerTrough.x,
            maskBez.lowerTrough.y
          );
          sCtx.bezierCurveTo(
            maskBez.l2c1.x,
            maskBez.l2c1.y,
            maskBez.l2c2.x,
            maskBez.l2c2.y,
            maskBez.inner.x,
            maskBez.inner.y
          );
          sCtx.stroke();
        }

        const baseLashAlpha = 0.44 + effectiveClosure * 0.34;
        const rootAlpha = lashEnabled
          ? Math.max(baseLashAlpha, Math.min(1, lash.opacity * 0.96))
          : baseLashAlpha;
        sCtx.strokeStyle = lashEnabled
          ? `rgba(${lashR}, ${lashG}, ${lashB}, ${rootAlpha.toFixed(3)})`
          : `rgba(24, 16, 22, ${rootAlpha.toFixed(3)})`;
        const rootThicknessBoost = lashEnabled
          ? (lash.style === 'anime' ? 1.55 : lash.style === 'dramatic' ? 1.45 : 1.18) *
            (0.75 + 0.35 * lash.thickness)
          : 1.0;
        sCtx.lineWidth = Math.max(1.0, r * (0.048 + effectiveClosure * 0.028) * rootThicknessBoost);
        sCtx.beginPath();
        sCtx.moveTo(maskBez.inner.x, maskBez.inner.y);
        sCtx.bezierCurveTo(
          maskBez.u1c1.x,
          maskBez.u1c1.y,
          maskBez.u1c2.x,
          maskBez.u1c2.y,
          maskBez.upperPeak.x,
          maskBez.upperPeak.y
        );
        sCtx.bezierCurveTo(
          maskBez.u2c1.x,
          maskBez.u2c1.y,
          maskBez.u2c2.x,
          maskBez.u2c2.y,
          maskBez.outer.x,
          maskBez.outer.y
        );
        sCtx.stroke();

        // Optional tapered vector eyelashes along upper & lower Bezier eyelid rims (sprite-cached)
        if (lashEnabled && lash.opacity > 0.02 && lash.length > 0.05) {
          const sideSign = eye.side === 'left' ? -1 : 1;
          const clClamp = Math.max(0, Math.min(1, effectiveClosure));
          const count = Math.max(4, Math.min(36, Math.round(lash.density)));
          const isAnime = lash.style === 'anime';
          const isWispy = lash.style === 'wispy';
          const isDramatic = lash.style === 'dramatic';
          const isLowerAccent = lash.style === 'lower-accent';

          sCtx.fillStyle = `rgba(${lashR}, ${lashG}, ${lashB}, ${Math.min(1, lash.opacity).toFixed(3)})`;
          for (let i = 0; i < count; i++) {
            const uFrac = count === 1 ? 0.5 : i / (count - 1);
            const u = 0.07 + uFrac * 0.89;
            if (u <= 0.5) {
              const tSeg = u * 2;
              evalCubicBezierPointTangent(
                maskBez.inner.x,
                maskBez.inner.y,
                maskBez.u1c1.x,
                maskBez.u1c1.y,
                maskBez.u1c2.x,
                maskBez.u1c2.y,
                maskBez.upperPeak.x,
                maskBez.upperPeak.y,
                tSeg,
                _lashPtScratch
              );
            } else {
              const tSeg = (u - 0.5) * 2;
              evalCubicBezierPointTangent(
                maskBez.upperPeak.x,
                maskBez.upperPeak.y,
                maskBez.u2c1.x,
                maskBez.u2c1.y,
                maskBez.u2c2.x,
                maskBez.u2c2.y,
                maskBez.outer.x,
                maskBez.outer.y,
                tSeg,
                _lashPtScratch
              );
            }

            const tLen = Math.hypot(_lashPtScratch.tx, _lashPtScratch.ty);
            if (tLen < 0.001) continue;
            const txN = _lashPtScratch.tx / tLen;
            const tyN = _lashPtScratch.ty / tLen;
            // Side- & closure-invariant outward upper-lid normal
            const nx0 = (sideSign * _lashPtScratch.ty) / tLen;
            const ny0 = (-sideSign * _lashPtScratch.tx) / tLen;

            // Sweep lashes smoothly downward as eyelid closes during blinks
            const sweepAngle = clClamp * 1.25 * sideSign;
            const cosSw = Math.cos(sweepAngle);
            const sinSw = Math.sin(sweepAngle);
            const nx = nx0 * cosSw - ny0 * sinSw;
            const ny = nx0 * sinSw + ny0 * cosSw;

            // Length profile along eye width + style modulation + outer corner wing flare
            const innerTaper = Math.sin(Math.min(1, u * 1.15) * Math.PI * 0.5);
            const wingBoost = 1 + lash.outerFlare * 0.72 * Math.pow(u, 1.45);
            const clusterMod = isWispy
              ? i % 3 === 0
                ? 1.28
                : i % 2 === 0
                  ? 0.72
                  : 0.96
              : isAnime
                ? 1.05 + (i % 2) * 0.14
                : 0.88 + 0.24 * Math.sin(i * 2.17);
            const blinkForeshorten = 1 - clClamp * 0.22;
            const lenPx =
              r *
              0.34 *
              lash.length *
              innerTaper *
              wingBoost *
              clusterMod *
              blinkForeshorten *
              (isLowerAccent ? 0.85 : 1.0);

            const fanOut = sideSign * ((u - 0.36) * 0.48 + lash.outerFlare * 0.32 * u * u);
            const dirX = nx + txN * fanOut * sideSign;
            const dirY = ny + tyN * fanOut * sideSign;
            const dirLen = Math.hypot(dirX, dirY) || 1;
            const dux = dirX / dirLen;
            const duy = dirY / dirLen;

            // Curl lifts tip toward upward/outward arc
            const curlBend = (lash.curl - 0.25) * lenPx * (isDramatic ? 0.36 : 0.28) * (1 - clClamp * 0.65);
            const midX = _lashPtScratch.x + dux * (lenPx * 0.52) - txN * sideSign * curlBend * 0.22;
            const midY = _lashPtScratch.y + duy * (lenPx * 0.52) - Math.abs(curlBend) * 0.12;
            const tipX = _lashPtScratch.x + dux * lenPx + txN * sideSign * (lash.outerFlare * lenPx * 0.14);
            const tipY = _lashPtScratch.y + duy * lenPx - curlBend * 0.45 * (1 - clClamp);

            const baseHalfW = Math.max(
              0.45,
              r * (isAnime ? 0.056 : isDramatic ? 0.036 : 0.024) * lash.thickness * (0.75 + 0.25 * u)
            );
            const rx = txN * baseHalfW;
            const ry = tyN * baseHalfW;

            sCtx.beginPath();
            sCtx.moveTo(_lashPtScratch.x - rx, _lashPtScratch.y - ry);
            sCtx.quadraticCurveTo(midX - rx * 0.35, midY - ry * 0.35, tipX, tipY);
            sCtx.quadraticCurveTo(midX + rx * 0.35, midY + ry * 0.35, _lashPtScratch.x + rx, _lashPtScratch.y + ry);
            sCtx.closePath();
            sCtx.fill();
          }

          // Optional lower lashes along outer-to-inner lower lid curve (fade smoothly on blink)
          if (lash.lowerLashes && lash.lowerLength > 0.05 && clClamp < 0.85) {
            const lowerVis = Math.min(1, (1 - clClamp / 0.85) * 1.15);
            const lowCount = Math.max(3, Math.round(count * (isLowerAccent ? 0.72 : 0.48)));
            sCtx.fillStyle = `rgba(${lashR}, ${lashG}, ${lashB}, ${(lash.opacity * 0.78 * lowerVis).toFixed(3)})`;
            for (let i = 0; i < lowCount; i++) {
              const uFrac = lowCount === 1 ? 0.5 : i / (lowCount - 1);
              // Concentrate lower lashes on outer 78% of lower rim (u = 0.06..0.78 where s0 is outer->trough)
              const u = 0.06 + uFrac * 0.72;
              if (u <= 0.5) {
                evalCubicBezierPointTangent(
                  maskBez.outer.x,
                  maskBez.outer.y,
                  maskBez.l1c1.x,
                  maskBez.l1c1.y,
                  maskBez.l1c2.x,
                  maskBez.l1c2.y,
                  maskBez.lowerTrough.x,
                  maskBez.lowerTrough.y,
                  u * 2,
                  _lashPtScratch
                );
              } else {
                evalCubicBezierPointTangent(
                  maskBez.lowerTrough.x,
                  maskBez.lowerTrough.y,
                  maskBez.l2c1.x,
                  maskBez.l2c1.y,
                  maskBez.l2c2.x,
                  maskBez.l2c2.y,
                  maskBez.inner.x,
                  maskBez.inner.y,
                  (u - 0.5) * 2,
                  _lashPtScratch
                );
              }
              const tLen = Math.hypot(_lashPtScratch.tx, _lashPtScratch.ty);
              if (tLen < 0.001) continue;
              const txN = _lashPtScratch.tx / tLen;
              const tyN = _lashPtScratch.ty / tLen;
              const nx = (sideSign * _lashPtScratch.ty) / tLen;
              const ny = (-sideSign * _lashPtScratch.tx) / tLen;
              const outerRamp = 1 - uFrac * 0.45 + lash.outerFlare * 0.25 * (1 - uFrac);
              const lowLen =
                r *
                0.19 *
                lash.lowerLength *
                Math.max(0.4, lash.length * 0.75) *
                outerRamp *
                (isLowerAccent ? 1.32 : 1.0);
              const tipX = _lashPtScratch.x + nx * lowLen + sideSign * (0.25 * (1 - uFrac) * lowLen);
              const tipY = _lashPtScratch.y + ny * lowLen;
              const baseHalfW = Math.max(
                0.35,
                r * (isLowerAccent ? 0.026 : 0.018) * lash.thickness
              );
              sCtx.beginPath();
              sCtx.moveTo(_lashPtScratch.x - txN * baseHalfW, _lashPtScratch.y - tyN * baseHalfW);
              sCtx.lineTo(tipX, tipY);
              sCtx.lineTo(_lashPtScratch.x + txN * baseHalfW, _lashPtScratch.y + tyN * baseHalfW);
              sCtx.closePath();
              sCtx.fill();
            }
          }
        }
        sCtx.restore();

        cache.lidValid = true;
        cache.qR = qR;
        cache.qClosure = qClosure;
        cache.qBrowShadow = qBrowShadow;
        cache.qLidShadow = qLidShadow;
        cache.hasCustomLidColor = hasCustomLidColor;
        cache.er = er;
        cache.eg = eg;
        cache.eb = eb;
        cache.mWidthScale = qWidthScale;
        cache.mHeightScale = qHeightScale;
        cache.mUpperArch = qUpperArch;
        cache.mUpperPeakX = mask.upperPeakX;
        cache.mLowerArch = qLowerArch;
        cache.mLowerPeakX = mask.lowerPeakX;
        cache.mTiltDeg = mask.tiltDeg;
        cache.mInnerLift = qInnerLift;
        cache.mOuterLift = qOuterLift;
        cache.mFeather = mask.feather;
        cache.lashEnabled = lashEnabled;
        cache.lashStyle = lashEnabled ? lash.style : 'none';
        cache.qLashLen = qLashLen;
        cache.qLashDens = qLashDens;
        cache.qLashThick = qLashThick;
        cache.qLashCurl = qLashCurl;
        cache.qLashFlare = qLashFlare;
        cache.lashLower = lashLower;
        cache.qLashLowerLen = qLashLowerLen;
        cache.lashR = lashR;
        cache.lashG = lashG;
        cache.lashB = lashB;
        cache.qLashOpac = qLashOpac;
      }

      // 2) Independently cached sclera + iris/pupil composited inside clipped maskBez at exact sub-pixel float (offsetX, offsetY)
      if (effectiveClosure < 0.985) {
        const scleraR = Math.max(r * 1.15, maskSpanR * 1.15);
        const qScleraSpan = Math.round(scleraR * 2);
        if (
          !cache.scleraValid ||
          !cache.scleraCtx ||
          cache.scleraSize !== targetSize ||
          cache.scleraQR !== qR ||
          cache.scleraQSpan !== qScleraSpan
        ) {
          if (cache.scleraCanvas.width !== targetSize || cache.scleraCanvas.height !== targetSize) {
            cache.scleraCanvas.width = targetSize;
            cache.scleraCanvas.height = targetSize;
            cache.scleraCtx = cache.scleraCanvas.getContext('2d');
          } else if (!cache.scleraCtx) {
            cache.scleraCtx = cache.scleraCanvas.getContext('2d');
          }
          const scCtx = cache.scleraCtx;
          if (scCtx) {
            scCtx.clearRect(0, 0, targetSize, targetSize);
            const scleraGrad = scCtx.createRadialGradient(
              scx,
              scy - r * 0.1,
              r * 0.1,
              scx,
              scy,
              scleraR
            );
            scleraGrad.addColorStop(0, '#ffffff');
            scleraGrad.addColorStop(0.74, '#f3f6f9');
            scleraGrad.addColorStop(1, '#d8e0eb');
            scCtx.fillStyle = scleraGrad;
            scCtx.fillRect(scx - scleraR, scy - scleraR, scleraR * 2, scleraR * 2);
            cache.scleraSize = targetSize;
            cache.scleraQR = qR;
            cache.scleraQSpan = qScleraSpan;
            cache.scleraValid = true;
          }
        }

        const customIrisHex =
          typeof cfg.irisColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(cfg.irisColor)
            ? cfg.irisColor
            : null;
        const [irR, irG, irB] = customIrisHex
          ? parseCachedCssRgb(customIrisHex)
          : autoIrisOverrideRgb ?? sampleIrisTone(sourcePixels, width, height, cx, cy, r);
        const qIrisR = Math.round(irisR * 4);
        const qPupilR = Math.round(pupilR * 4);
        const qHighlightR = Math.round(highlightR * 4);
        const irisEyeStyle = cfg.eyeStyle ?? 'standard';
        const irisPad = Math.max(2, Math.ceil(irisR * 0.15 + 2));
        const irisTargetSize = Math.max(16, Math.ceil(((irisR + irisPad) * 2) / 4) * 4);

        if (
          !cache.irisValid ||
          !cache.irisCtx ||
          cache.irisSize !== irisTargetSize ||
          cache.irisQRad !== qIrisR ||
          cache.irisQPupil !== qPupilR ||
          cache.irisQHi !== qHighlightR ||
          cache.irisQCatch !== qCatch ||
          cache.irisEyeStyle !== irisEyeStyle ||
          cache.irisR !== irR ||
          cache.irisG !== irG ||
          cache.irisB !== irB
        ) {
          if (cache.irisCanvas.width !== irisTargetSize || cache.irisCanvas.height !== irisTargetSize) {
            cache.irisCanvas.width = irisTargetSize;
            cache.irisCanvas.height = irisTargetSize;
            cache.irisCtx = cache.irisCanvas.getContext('2d');
          } else if (!cache.irisCtx) {
            cache.irisCtx = cache.irisCanvas.getContext('2d');
          }
          const iCtx = cache.irisCtx;
          if (iCtx) {
            const irisPal = getCachedIrisPalette(irR, irG, irB);
            const ic = irisTargetSize * 0.5;
            iCtx.clearRect(0, 0, irisTargetSize, irisTargetSize);
            const irisGrad = iCtx.createRadialGradient(
              ic,
              ic + irisR * 0.16,
              pupilR * 0.7,
              ic,
              ic,
              irisR
            );
            irisGrad.addColorStop(0, irisPal.light);
            irisGrad.addColorStop(0.65, irisPal.mid);
            irisGrad.addColorStop(1, irisPal.dark);
            iCtx.fillStyle = irisGrad;
            iCtx.beginPath();
            iCtx.arc(ic, ic, irisR, 0, Math.PI * 2);
            iCtx.fill();

            iCtx.strokeStyle = irisPal.limbal;
            iCtx.lineWidth = Math.max(0.9, irisR * 0.08);
            iCtx.stroke();

            iCtx.fillStyle = '#09090d';
            iCtx.beginPath();
            iCtx.arc(ic, ic, pupilR, 0, Math.PI * 2);
            iCtx.fill();

            const effCatchAlpha = Math.min(1.0, catchBoost);
            const catchScale = Math.min(1.45, Math.max(0.65, Math.sqrt(catchBoost)));

            if (irisEyeStyle === 'anime') {
              iCtx.fillStyle = `rgba(255, 255, 255, ${Math.min(1, effCatchAlpha * 1.15).toFixed(3)})`;
              iCtx.beginPath();
              iCtx.ellipse(ic - irisR * 0.22, ic - irisR * 0.26, highlightR * 1.35 * catchScale, highlightR * 0.9 * catchScale, -0.35, 0, Math.PI * 2);
              iCtx.fill();

              iCtx.fillStyle = `rgba(255, 255, 255, ${(effCatchAlpha * 0.75).toFixed(3)})`;
              iCtx.beginPath();
              iCtx.arc(ic + irisR * 0.22, ic + irisR * 0.22, Math.max(1.2, highlightR * 0.62 * catchScale), 0, Math.PI * 2);
              iCtx.fill();
            } else if (irisEyeStyle === 'chibi') {
              iCtx.fillStyle = `rgba(255, 255, 255, ${Math.min(1, effCatchAlpha * 1.25).toFixed(3)})`;
              iCtx.beginPath();
              iCtx.arc(ic - irisR * 0.18, ic - irisR * 0.18, irisR * 0.42 * catchScale, 0, Math.PI * 2);
              iCtx.fill();

              iCtx.fillStyle = `rgba(255, 255, 255, ${(effCatchAlpha * 0.65).toFixed(3)})`;
              iCtx.beginPath();
              iCtx.arc(ic + irisR * 0.25, ic + irisR * 0.28, irisR * 0.18, 0, Math.PI * 2);
              iCtx.fill();
            } else if (irisEyeStyle === 'cartoon') {
              iCtx.fillStyle = `rgba(255, 255, 255, ${effCatchAlpha.toFixed(3)})`;
              iCtx.beginPath();
              iCtx.moveTo(ic - irisR * 0.35, ic - irisR * 0.35);
              iCtx.lineTo(ic, ic - irisR * 0.12);
              iCtx.lineTo(ic - irisR * 0.12, ic - irisR * 0.35);
              iCtx.closePath();
              iCtx.fill();
            } else {
              iCtx.fillStyle = `rgba(255, 255, 255, ${effCatchAlpha.toFixed(3)})`;
              iCtx.beginPath();
              iCtx.arc(ic - irisR * 0.28, ic - irisR * 0.28, highlightR * catchScale, 0, Math.PI * 2);
              iCtx.fill();

              iCtx.fillStyle = `rgba(255, 255, 255, ${(effCatchAlpha * 0.55).toFixed(3)})`;
              iCtx.beginPath();
              iCtx.arc(
                ic + irisR * 0.24,
                ic + irisR * 0.24,
                Math.max(0.6, highlightR * 0.48 * catchScale),
                0,
                Math.PI * 2
              );
              iCtx.fill();
            }

            cache.irisSize = irisTargetSize;
            cache.irisHalf = ic;
            cache.irisQRad = qIrisR;
            cache.irisQPupil = qPupilR;
            cache.irisQHi = qHighlightR;
            cache.irisQCatch = qCatch;
            cache.irisEyeStyle = irisEyeStyle;
            cache.irisR = irR;
            cache.irisG = irG;
            cache.irisB = irB;
            cache.irisValid = true;
          }
        }

        if (cache.scleraValid && cache.irisValid) {
          ctx.save();
          ctx.translate(drawX, drawY);
          traceEyeMaskPath(ctx, cache.maskBez);
          ctx.clip();
          ctx.drawImage(cache.scleraCanvas, 0, 0);
          ctx.drawImage(
            cache.irisCanvas,
            scx + offsetX - cache.irisHalf,
            scy + offsetY - cache.irisHalf
          );
          ctx.restore();
        }
      }

      // 3) Draw cached lid shadow + feathered aperture border + eyelashes overlay
      if (cache.lidValid) {
        ctx.drawImage(cache.lidCanvas, drawX, drawY);
      }
    };

    blitCachedEyeSprite(
      _leftEyeGeomScratch,
      leftCfg,
      resolvedAutoLeftLid,
      unifiedAutoIrisRgb,
      leftEyeSpriteCache
    );
    blitCachedEyeSprite(
      _rightEyeGeomScratch,
      rightCfg,
      resolvedAutoRightLid,
      unifiedAutoIrisRgb,
      rightEyeSpriteCache
    );
  }



  if (hasHeadPose) {
    ctx.restore();
  }

  if (renderLbsSideRef) {
    renderLbsSideRef(outCtx, 'left', 'front-of-torso');
    renderLbsSideRef(outCtx, 'right', 'front-of-torso');
  }

  if (hasHeadPose) {
    outCtx.save();
    applyHeadAffineToCtx(outCtx);
  }
  renderAvatarVfx(
    outCtx,
    vfxMode,
    expression,
    timeSec,
    mouthCenterX,
    mouthCenterY,
    le,
    re,
    chin,
    openness,
    { leInner, leOuter, leTop, leBot, reInner, reOuter, reTop, reBot },
    skinLuminance
  );
  if (hasHeadPose) {
    outCtx.restore();
  }

  if (showBodySkeletonOverlay && bodyRig && solvedBody) {
    renderLiveBodySkeletonOverlay(outCtx, size, bodyRig, solvedBody);
  }

  outCtx.restore();

  // Composite miniature contact shadow & stage backdrop strictly BEHIND character so destination-out warps never punch holes in backdrop
  if (isMiniature && backdropMode !== 'none') {
    outCtx.save();
    outCtx.globalCompositeOperation = 'destination-over';
    const groundY = height * 0.94 + offY;
    const shadowRx = width * 0.36 * scale;
    const shadowRy = Math.max(6, 16 * scale);
    const groundShadow = outCtx.createRadialGradient(
      width * 0.5, groundY, shadowRx * 0.08,
      width * 0.5, groundY, shadowRx
    );
    groundShadow.addColorStop(0, 'rgba(0, 0, 0, 0.65)');
    groundShadow.addColorStop(0.5, 'rgba(0, 0, 0, 0.28)');
    groundShadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    outCtx.fillStyle = groundShadow;
    outCtx.beginPath();
    outCtx.ellipse(width * 0.5, groundY, shadowRx, shadowRy, 0, 0, Math.PI * 2);
    outCtx.fill();
    if (cachedBackdropCanvas) {
      outCtx.drawImage(cachedBackdropCanvas, 0, 0);
    }
    outCtx.restore();
  }
}

function renderLiveBodySkeletonOverlay(
  ctx: CanvasRenderingContext2D,
  size: number,
  bodyRig: BodyRigState,
  solvedBody: { left: SolvedArmPose; right: SolvedArmPose }
) {
  const px = (pt: { x: number; y: number }) => ({
    x: (pt.x / 1000) * size,
    y: (pt.y / 1000) * size,
  });

  const neck = px(bodyRig.anchors.neck);
  const chest = px(bodyRig.anchors.chestCenter);
  const pelvis = px(bodyRig.anchors.pelvis);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Torso midline bone
  ctx.strokeStyle = 'rgba(167, 139, 250, 0.85)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(pelvis.x, pelvis.y);
  ctx.lineTo(chest.x, chest.y);
  ctx.lineTo(neck.x, neck.y);
  ctx.stroke();

  const drawArm = (
    solved: SolvedArmPose,
    color: string,
    visible: boolean,
    showHand: boolean
  ) => {
    if (!visible) return;
    const s = px(solved.shoulder);
    const e = px(solved.elbow);
    const w = px(solved.wrist);
    const p = px(solved.palmCenter);

    ctx.strokeStyle = color;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(chest.x, chest.y);
    ctx.lineTo(s.x, s.y);
    ctx.lineTo(e.x, e.y);
    ctx.lineTo(w.x, w.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();

    for (const j of [s, e, w]) {
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(j.x, j.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    if (showHand && solved.handKeypoints) {
      const hk = solved.handKeypoints;
      const chains = [
        [hk.wrist, hk.thumbMcp, hk.thumbPip, hk.thumbDip, hk.thumbTip],
        [hk.wrist, hk.indexMcp, hk.indexPip, hk.indexDip, hk.indexTip],
        [hk.wrist, hk.middleMcp, hk.middlePip, hk.middleDip, hk.middleTip],
        [hk.wrist, hk.ringMcp, hk.ringPip, hk.ringDip, hk.ringTip],
        [hk.wrist, hk.pinkyMcp, hk.pinkyPip, hk.pinkyDip, hk.pinkyTip],
      ];
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = color;
      for (const chain of chains) {
        ctx.beginPath();
        chain.forEach((pt, idx) => {
          const gp = px(pt);
          if (idx === 0) ctx.moveTo(gp.x, gp.y);
          else ctx.lineTo(gp.x, gp.y);
        });
        ctx.stroke();
        for (let i = 1; i < chain.length; i++) {
          const gp = px(chain[i]);
          ctx.fillStyle = i === chain.length - 1 ? '#ffffff' : color;
          ctx.beginPath();
          ctx.arc(gp.x, gp.y, i === chain.length - 1 ? 2.2 : 1.7, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  };

  drawArm(
    solvedBody.left,
    'rgba(34, 211, 238, 0.92)',
    bodyRig.partVisibility.leftArm,
    bodyRig.partVisibility.leftHand
  );
  drawArm(
    solvedBody.right,
    'rgba(251, 146, 60, 0.92)',
    bodyRig.partVisibility.rightArm,
    bodyRig.partVisibility.rightHand
  );

  ctx.restore();
}

function resolveEmotionVfx(expression: AvatarExpression): Exclude<AvatarVfxMode, 'auto-emotion'> {
  switch (expression) {
    case 'joy':
    case 'happy':
      return 'hearts';
    case 'amused':
    case 'trust':
    case 'shy':
      return 'blush-glow';
    case 'angry':
      return 'anger-vein';
    case 'sad':
      return 'teardrops';
    case 'surprise':
    case 'shocked':
      return 'shock-bolts';
    case 'skeptical':
    case 'sarcastic':
    case 'anxious':
    case 'suspicious':
      return 'sweatdrop';
    case 'thoughtful':
    case 'curious':
      return 'thought-bulb';
    case 'confident':
    case 'excited':
    case 'energy':
      return 'stars-aura';
    case 'bored':
    case 'fatigued':
    case 'ashamed':
    case 'neutral':
    default:
      return 'none';
  }
}

function drawHeartShape(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number
) {
  ctx.beginPath();
  ctx.moveTo(cx, cy + size * 0.35);
  ctx.bezierCurveTo(cx - size * 0.9, cy - size * 0.25, cx - size * 0.65, cy - size * 0.95, cx, cy - size * 0.42);
  ctx.bezierCurveTo(cx + size * 0.65, cy - size * 0.95, cx + size * 0.9, cy - size * 0.25, cx, cy + size * 0.35);
  ctx.closePath();
}

function drawStarPolygon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  points: number,
  rotRad: number
) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = rotRad + (i * Math.PI) / points;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function renderAvatarVfx(
  ctx: CanvasRenderingContext2D,
  vfxMode: AvatarVfxMode,
  expression: AvatarExpression,
  timeSec: number,
  mouthCenterX: number,
  mouthCenterY: number,
  le: { x: number; y: number },
  re: { x: number; y: number },
  chin: { x: number; y: number },
  openness: number,
  eyeContour?: {
    leInner: { x: number; y: number };
    leOuter: { x: number; y: number };
    leTop: { x: number; y: number };
    leBot: { x: number; y: number };
    reInner: { x: number; y: number };
    reOuter: { x: number; y: number };
    reTop: { x: number; y: number };
    reBot: { x: number; y: number };
  },
  skinLuminance = 0.65
) {
  const activeVfx = vfxMode === 'auto-emotion' ? resolveEmotionVfx(expression) : vfxMode;
  if (activeVfx === 'none') return;

  const eyeMidX = (le.x + re.x) * 0.5;
  const eyeMidY = (le.y + re.y) * 0.5;
  const eyeSpan = Math.max(24, Math.hypot(re.x - le.x, re.y - le.y));

  ctx.save();
  if (activeVfx === 'hearts') {
    const heartCount = 9;
    for (let i = 0; i < heartCount; i++) {
      const cycle = (timeSec * 0.52 + i * 0.27) % 1;
      const alpha = Math.sin(cycle * Math.PI) * 0.9;
      const side = i % 2 === 0 ? -1 : 1;
      const spreadX = eyeSpan * (0.58 + ((i * 19) % 7) * 0.08);
      const hx = eyeMidX + side * spreadX + Math.sin(timeSec * 2.4 + i * 1.7) * eyeSpan * 0.1;
      const hy = (mouthCenterY - eyeSpan * 0.15) - cycle * eyeSpan * 1.55;
      const hSize = eyeSpan * (0.14 + (i % 3) * 0.03) * (0.75 + 0.35 * Math.sin(cycle * Math.PI));

      ctx.save();
      ctx.translate(hx, hy);
      ctx.rotate(Math.sin(timeSec * 2.2 + i) * 0.22);
      ctx.translate(-hx, -hy);

      const hGrad = ctx.createRadialGradient(hx - hSize * 0.2, hy - hSize * 0.3, hSize * 0.1, hx, hy, hSize);
      hGrad.addColorStop(0, `rgba(255, 190, 215, ${alpha})`);
      hGrad.addColorStop(0.55, `rgba(244, 63, 94, ${alpha * 0.92})`);
      hGrad.addColorStop(1, `rgba(225, 29, 72, ${alpha * 0.78})`);
      ctx.fillStyle = hGrad;
      drawHeartShape(ctx, hx, hy, hSize);
      ctx.fill();

      ctx.strokeStyle = `rgba(255, 240, 246, ${alpha * 0.75})`;
      ctx.lineWidth = Math.max(1, eyeSpan * 0.018);
      ctx.stroke();
      ctx.restore();
    }
  } else if (activeVfx === 'anger-vein') {
    const pulse = 1 + Math.sin(timeSec * 9.5) * 0.14;
    const vx = re.x + eyeSpan * 0.56;
    const vy = re.y - eyeSpan * 0.48;
    const r = eyeSpan * 0.24 * pulse;

    // Subtle rising frustration steam puffs
    for (let i = 0; i < 3; i++) {
      const pCycle = (timeSec * 0.7 + i * 0.33) % 1;
      const pAlpha = Math.sin(pCycle * Math.PI) * 0.52;
      const px = vx + (i - 1) * eyeSpan * 0.16 + Math.sin(timeSec * 3 + i) * 4;
      const py = vy - eyeSpan * 0.22 - pCycle * eyeSpan * 0.55;
      const pr = eyeSpan * (0.08 + pCycle * 0.12);
      ctx.fillStyle = `rgba(255, 255, 255, ${pAlpha})`;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crisp 4-quadrant anime cross-vein emblem
    ctx.save();
    ctx.translate(vx, vy);
    ctx.rotate(-0.18 + Math.sin(timeSec * 7) * 0.05);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowColor = 'rgba(239, 68, 68, 0.55)';
    ctx.shadowBlur = 8;

    const armOffset = r * 0.24;
    const armOut = r * 0.92;
    const drawCorner = (sx: number, sy: number) => {
      ctx.beginPath();
      ctx.moveTo(sx * armOut, sy * armOffset);
      ctx.quadraticCurveTo(sx * armOffset * 1.1, sy * armOffset * 1.1, sx * armOffset, sy * armOut);
      ctx.stroke();
    };

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = Math.max(3.5, eyeSpan * 0.075);
    drawCorner(1, 1);
    drawCorner(-1, 1);
    drawCorner(1, -1);
    drawCorner(-1, -1);

    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = Math.max(2, eyeSpan * 0.044);
    drawCorner(1, 1);
    drawCorner(-1, 1);
    drawCorner(1, -1);
    drawCorner(-1, -1);
    ctx.restore();
  } else if (activeVfx === 'teardrops') {
    const baseEyeAngle = Math.max(
      -0.35,
      Math.min(0.35, Math.atan2(re.y - le.y, Math.max(8, re.x - le.x)))
    );

    const drawEyeTears = (
      eye: { x: number; y: number },
      innerPt: { x: number; y: number },
      topPt: { x: number; y: number },
      botPt: { x: number; y: number },
      outerPt: { x: number; y: number },
      isLeftEye: boolean,
      side: -1 | 1, // -1 = viewer-left eye, +1 = viewer-right eye
      rateHz: number,
      phaseOffset: number
    ) => {
      const rig = computeEyeEllipse(
        eye,
        outerPt,
        topPt,
        isLeftEye,
        baseEyeAngle,
        innerPt,
        botPt
      );
      const eyeW = Math.max(eyeSpan * 0.24, rig.rx * 2);
      // True bottom eyelid edge (guaranteed outside/below the eyeball & lower iris)
      const lowerMarginY = Math.max(
        botPt.y,
        rig.centerY + Math.max(rig.ry * 1.12, eyeSpan * 0.115)
      );
      const lowerDepth = Math.max(eyeSpan * 0.09, lowerMarginY - rig.centerY);

      // Evaluates a point along the outer rim of the lower eyelid for normalized x in [-1, 1]
      // where nx = 0 is bottom-center of the lower lid, and -side*0.5 is toward the inner lower lid
      const evalLowerLidRim = (nx: number) => {
        const clamped = Math.max(-0.92, Math.min(0.92, nx));
        const x = rig.centerX + clamped * rig.rx;
        const y = rig.centerY + lowerDepth * Math.sqrt(Math.max(0.18, 1 - clamped * clamped * 0.78));
        return { x, y };
      };

      ctx.save();
      ctx.lineCap = 'round';

      // Helper to evaluate a natural curved downward cheek path at progress p in [0, 1]
      const evalTearPath = (
        ox: number,
        oy: number,
        fallLen: number,
        cheekCurveOut: number,
        p: number,
        seed: number
      ) => {
        const x =
          ox +
          side * cheekCurveOut * Math.sin(p * Math.PI * 0.92) +
          Math.sin(p * 7.5 + seed) * eyeW * 0.032 * p;
        const y = oy + p * fallLen;
        return { x, y };
      };

      // Two streams originating strictly from the bottom eyelid rim:
      // stream 0: inner-bottom eyelid curve (nx = -side * 0.32 -> inner-center bottom lid)
      // stream 1: outer-bottom eyelid curve (nx = side * 0.24 -> outer-center bottom lid)
      const rim0 = evalLowerLidRim(-side * 0.32);
      const rim1 = evalLowerLidRim(side * 0.24);

      const streams = [
        {
          rimX: rim0.x,
          rimY: rim0.y,
          fallLen: Math.max(eyeSpan * 0.68, (chin.y - rim0.y) * 0.64),
          curveOut: eyeSpan * 0.055,
          rate: rateHz,
          phase: phaseOffset,
          scale: 1.0,
          seed: side * 1.3,
        },
        {
          rimX: rim1.x,
          rimY: rim1.y,
          fallLen: Math.max(eyeSpan * 0.54, (chin.y - rim1.y) * 0.52),
          curveOut: eyeSpan * 0.068,
          rate: rateHz * 0.81,
          phase: phaseOffset + 0.53,
          scale: 0.78,
          seed: side * 2.7 + 1.4,
        },
      ];

      for (const st of streams) {
        const u = (timeSec * st.rate + st.phase) % 1;
        const baseR = Math.max(2.0, eyeSpan * 0.048 * st.scale);

        // Stage 1 (0..0.24): Water swells & hangs strictly UNDER the bottom eyelid margin (zero eyeball overlap)
        if (u < 0.24) {
          const g = u / 0.24;
          const easeG = 1 - Math.pow(1 - g, 2);
          const alpha = Math.min(1, g * 2.4);
          const beadW = baseR * (0.6 + easeG * 0.55);
          const beadH = baseR * (0.35 + easeG * 0.85);
          const bx = st.rimX;
          const topLidY = st.rimY;
          const botHangY = topLidY + beadH * 1.55;

          // Subtle shadow just below hanging tear meniscus
          ctx.fillStyle = `rgba(38, 22, 18, ${(alpha * 0.2).toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(bx - beadW, topLidY + 1);
          ctx.quadraticCurveTo(bx, botHangY + beadH * 0.35, bx + beadW, topLidY + 1);
          ctx.closePath();
          ctx.fill();

          // Clear swelling droplet anchored to bottom eyelid edge
          const poolGrad = ctx.createRadialGradient(bx, topLidY + beadH * 0.4, 0.5, bx, topLidY + beadH * 0.65, beadW * 1.2);
          poolGrad.addColorStop(0, `rgba(245, 252, 255, ${(alpha * 0.22).toFixed(3)})`);
          poolGrad.addColorStop(0.65, `rgba(200, 234, 252, ${(alpha * 0.4).toFixed(3)})`);
          poolGrad.addColorStop(1, `rgba(255, 255, 255, ${(alpha * 0.62).toFixed(3)})`);
          ctx.fillStyle = poolGrad;
          ctx.strokeStyle = `rgba(240, 250, 255, ${(alpha * 0.55).toFixed(3)})`;
          ctx.lineWidth = Math.max(0.75, baseR * 0.14);
          ctx.beginPath();
          ctx.moveTo(bx - beadW, topLidY);
          ctx.bezierCurveTo(
            bx - beadW * 1.05,
            botHangY,
            bx + beadW * 1.05,
            botHangY,
            bx + beadW,
            topLidY
          );
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = `rgba(255, 255, 255, ${(alpha * 0.9).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(bx - beadW * 0.26, topLidY + beadH * 0.72, Math.max(0.7, beadW * 0.22), 0, Math.PI * 2);
          ctx.fill();
          continue;
        }

        // Stage 2 (0.24..0.88) & Stage 3 (0.88..1.0): Tear detaches from bottom eyelid & rolls down cheek
        let fallP = 0;
        let radiusMul = 1;
        let alpha = 1;

        if (u < 0.88) {
          const s = (u - 0.24) / 0.64;
          const mono = 0.66 * Math.pow(s, 1.55) + 0.34 * s - 0.032 * Math.sin(s * Math.PI * 2);
          fallP = Math.max(0, Math.min(1, mono)) * 0.94;
          radiusMul = 1.0 - s * 0.18;
          alpha = 1 - Math.pow(s, 4) * 0.18;
        } else {
          const d = (u - 0.88) / 0.12;
          fallP = 0.94 + d * 0.06;
          radiusMul = 0.82 * (1 - d * 0.5);
          alpha = 0.82 * (1 - d);
        }

        const tr = baseR * radiusMul;
        // Origin placed strictly below st.rimY so even topY = head.y - tr*1.42 starts cleanly at the bottom eyelid rim
        const detachOriginY = st.rimY + tr * 1.42;
        const head = evalTearPath(st.rimX, detachOriginY, st.fallLen, st.curveOut, fallP, st.seed);

        // Soft glistening wet trail anchored strictly from bottom eyelid rim down to sliding bead (zero alloc)
        if (fallP > 0.02) {
          const trailStartP = Math.max(0, fallP - 0.42);
          const steps = 10;
          for (let k = 0; k <= steps; k++) {
            const p = trailStartP + ((fallP - trailStartP) * k) / steps;
            const tp = evalTearPath(st.rimX, detachOriginY, st.fallLen, st.curveOut, p, st.seed);
            _tearTrailX[k] = tp.x;
            _tearTrailY[k] = Math.max(st.rimY, tp.y - tr * 0.6);
          }
          const trailGrad = ctx.createLinearGradient(
            _tearTrailX[0],
            _tearTrailY[0],
            _tearTrailX[steps],
            _tearTrailY[steps]
          );
          trailGrad.addColorStop(0, 'rgba(225, 245, 255, 0)');
          trailGrad.addColorStop(0.55, `rgba(225, 245, 255, ${(alpha * 0.22).toFixed(3)})`);
          trailGrad.addColorStop(1, `rgba(245, 252, 255, ${(alpha * 0.42).toFixed(3)})`);

          ctx.strokeStyle = trailGrad;
          ctx.lineWidth = Math.max(1.0, tr * 0.42);
          ctx.beginPath();
          ctx.moveTo(_tearTrailX[0], _tearTrailY[0]);
          for (let k = 1; k <= steps; k++) {
            ctx.lineTo(_tearTrailX[k], _tearTrailY[k]);
          }
          ctx.stroke();
        }

        const traceWaterDrop = (cx: number, cy: number, r: number, stretchY = 1.0) => {
          const topY = cy - r * (1.42 * stretchY);
          const botY = cy + r * 0.96;
          ctx.beginPath();
          ctx.moveTo(cx, topY);
          ctx.bezierCurveTo(
            cx + r * 0.36,
            cy - r * 0.45,
            cx + r * 1.02,
            cy + r * 0.16,
            cx + r * 0.92,
            cy + r * 0.56
          );
          ctx.bezierCurveTo(
            cx + r * 0.82,
            botY + r * 0.1,
            cx + r * 0.38,
            botY,
            cx,
            botY
          );
          ctx.bezierCurveTo(
            cx - r * 0.38,
            botY,
            cx - r * 0.82,
            botY + r * 0.1,
            cx - r * 0.92,
            cy + r * 0.56
          );
          ctx.bezierCurveTo(
            cx - r * 1.02,
            cy + r * 0.16,
            cx - r * 0.36,
            cy - r * 0.45,
            cx,
            topY
          );
          ctx.closePath();
        };

        const stretch = fallP < 0.06 ? 0.85 : 1.05;

        // Subtle contact / refraction shadow directly under the bottom meniscus on skin
        traceWaterDrop(head.x + tr * 0.08, head.y + tr * 0.22, tr * 1.02, stretch);
        ctx.fillStyle = `rgba(38, 22, 18, ${(alpha * 0.22).toFixed(3)})`;
        ctx.fill();

        // Translucent refractive water body
        traceWaterDrop(head.x, head.y, tr, stretch);
        const waterGrad = ctx.createRadialGradient(
          head.x - tr * 0.18,
          head.y - tr * 0.1,
          tr * 0.08,
          head.x,
          head.y + tr * 0.25,
          tr * 1.15
        );
        waterGrad.addColorStop(0, `rgba(245, 252, 255, ${(alpha * 0.16).toFixed(3)})`);
        waterGrad.addColorStop(0.58, `rgba(195, 232, 252, ${(alpha * 0.28).toFixed(3)})`);
        waterGrad.addColorStop(0.88, `rgba(225, 245, 255, ${(alpha * 0.52).toFixed(3)})`);
        waterGrad.addColorStop(1, `rgba(255, 255, 255, ${(alpha * 0.62).toFixed(3)})`);
        ctx.fillStyle = waterGrad;
        ctx.fill();

        ctx.strokeStyle = `rgba(240, 250, 255, ${(alpha * 0.58).toFixed(3)})`;
        ctx.lineWidth = Math.max(0.75, tr * 0.14);
        ctx.stroke();

        // Crisp upper specular catchlight + tiny lower internal caustic shimmer
        ctx.fillStyle = `rgba(255, 255, 255, ${(alpha * 0.92).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(
          head.x - tr * 0.3,
          head.y + tr * 0.08,
          Math.max(0.8, tr * 0.18),
          Math.max(1.1, tr * 0.28),
          -0.25,
          0,
          Math.PI * 2
        );
        ctx.fill();

        ctx.fillStyle = `rgba(255, 252, 242, ${(alpha * 0.72).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(head.x + tr * 0.16, head.y + tr * 0.64, Math.max(0.6, tr * 0.15), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    const lInner = eyeContour?.leInner ?? { x: le.x + eyeSpan * 0.16, y: le.y + eyeSpan * 0.02 };
    const lTop = eyeContour?.leTop ?? { x: le.x, y: le.y - eyeSpan * 0.1 };
    const lBot = eyeContour?.leBot ?? { x: le.x, y: le.y + eyeSpan * 0.1 };
    const lOuter = eyeContour?.leOuter ?? { x: le.x - eyeSpan * 0.16, y: le.y };

    const rInner = eyeContour?.reInner ?? { x: re.x - eyeSpan * 0.16, y: re.y + eyeSpan * 0.02 };
    const rTop = eyeContour?.reTop ?? { x: re.x, y: re.y - eyeSpan * 0.1 };
    const rBot = eyeContour?.reBot ?? { x: re.x, y: re.y + eyeSpan * 0.1 };
    const rOuter = eyeContour?.reOuter ?? { x: re.x + eyeSpan * 0.16, y: re.y };

    drawEyeTears(le, lInner, lTop, lBot, lOuter, true, -1, 0.23, 0.08);
    drawEyeTears(re, rInner, rTop, rBot, rOuter, false, 1, 0.20, 0.44);
  } else if (activeVfx === 'sweatdrop') {
    const cycle = (timeSec * 0.45) % 1;
    const slideY = Math.pow(cycle, 1.3) * eyeSpan * 0.28;
    const alpha = cycle < 0.12 ? cycle / 0.12 : cycle > 0.82 ? (1 - cycle) / 0.18 : 1;
    const sx = re.x + eyeSpan * 0.54;
    const sy = re.y - eyeSpan * 0.22 + slideY;
    const sr = eyeSpan * 0.13;

    ctx.save();
    ctx.globalAlpha = alpha * 0.94;
    const dropGrad = ctx.createLinearGradient(sx, sy - sr * 1.6, sx, sy + sr);
    dropGrad.addColorStop(0, 'rgba(224, 242, 254, 0.96)');
    dropGrad.addColorStop(0.55, 'rgba(56, 189, 248, 0.9)');
    dropGrad.addColorStop(1, 'rgba(14, 165, 233, 0.95)');

    ctx.fillStyle = dropGrad;
    ctx.strokeStyle = 'rgba(12, 74, 110, 0.65)';
    ctx.lineWidth = Math.max(1.4, eyeSpan * 0.025);
    ctx.beginPath();
    ctx.moveTo(sx, sy - sr * 1.75);
    ctx.bezierCurveTo(sx + sr * 1.1, sy - sr * 0.25, sx + sr * 1.15, sy + sr * 0.95, sx, sy + sr);
    ctx.bezierCurveTo(sx - sr * 1.15, sy + sr * 0.95, sx - sr * 1.1, sy - sr * 0.25, sx, sy - sr * 1.75);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glossy highlight
    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.beginPath();
    ctx.ellipse(sx - sr * 0.34, sy + sr * 0.1, sr * 0.18, sr * 0.36, 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (activeVfx === 'shock-bolts') {
    const jitter = Math.sin(timeSec * 24) * 0.08;
    const drawBolt = (cx: number, cy: number, angle: number, len: number, color: string) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle + jitter);
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(2, eyeSpan * 0.042);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.shadowColor = 'rgba(250, 204, 21, 0.85)';
      ctx.shadowBlur = 10;

      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(len * 0.36, -len * 0.16);
      ctx.lineTo(len * 0.28, len * 0.12);
      ctx.lineTo(len * 0.72, -len * 0.12);
      ctx.lineTo(len * 0.62, len * 0.14);
      ctx.lineTo(len, -len * 0.04);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
      ctx.lineWidth = Math.max(1.1, eyeSpan * 0.018);
      ctx.stroke();
      ctx.restore();
    };

    const pulseScale = 0.88 + Math.abs(Math.sin(timeSec * 12)) * 0.24;
    drawBolt(le.x - eyeSpan * 0.55, le.y - eyeSpan * 0.52, -2.55, eyeSpan * 0.58 * pulseScale, '#facc15');
    drawBolt(re.x + eyeSpan * 0.55, re.y - eyeSpan * 0.52, -0.58, eyeSpan * 0.58 * pulseScale, '#facc15');
    drawBolt(eyeMidX, eyeMidY - eyeSpan * 0.92, -Math.PI * 0.5, eyeSpan * 0.45 * pulseScale, '#38bdf8');
  } else if (activeVfx === 'blush-glow') {
    const pulse = 0.9 + Math.sin(timeSec * 1.85) * 0.1;
    const faceAngle = Math.max(
      -0.42,
      Math.min(0.42, Math.atan2(re.y - le.y, Math.max(8, re.x - le.x)))
    );
    const ux = Math.cos(faceAngle);
    const uy = Math.sin(faceAngle);
    const vx = -uy;
    const vy = ux;

    // Eye-to-mouth anatomical vertical span
    const eyeToMouth = Math.max(
      eyeSpan * 0.62,
      (mouthCenterX - eyeMidX) * vx + (mouthCenterY - eyeMidY) * vy
    );
    const lum = Math.max(0.2, Math.min(0.92, skinLuminance));
    // Lighter skin benefits from rich capillary multiply; deeper skin gains extra subsurface warm scatter
    const multiplyGain = (0.34 + (lum - 0.5) * 0.12) * pulse;
    const scatterGain = (0.14 + (1 - lum) * 0.22) * pulse;

    const drawGaussianFlush = (
      cx: number,
      cy: number,
      rx: number,
      ry: number,
      tiltRad: number,
      rgbCore: string,
      rgbMid: string,
      alpha: number
    ) => {
      if (alpha <= 0.004 || rx < 2 || ry < 2) return;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(tiltRad);
      ctx.scale(rx, ry);
      const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      grad.addColorStop(0, `rgba(${rgbCore}, ${alpha.toFixed(3)})`);
      grad.addColorStop(0.26, `rgba(${rgbCore}, ${(alpha * 0.78).toFixed(3)})`);
      grad.addColorStop(0.54, `rgba(${rgbMid}, ${(alpha * 0.42).toFixed(3)})`);
      grad.addColorStop(0.79, `rgba(${rgbMid}, ${(alpha * 0.13).toFixed(3)})`);
      grad.addColorStop(1, `rgba(${rgbMid}, 0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    const renderBlushLayers = (
      composite: GlobalCompositeOperation,
      strength: number,
      rgbCore: string,
      rgbMid: string
    ) => {
      ctx.save();
      ctx.globalCompositeOperation = composite;

      const renderCheek = (eyePt: { x: number; y: number }, side: -1 | 1) => {
        // Malar apple center: slightly outward from eye center, ~43% down toward mouth
        const baseU = side * eyeSpan * 0.05;
        const baseV = eyeToMouth * 0.43;
        const cx = eyePt.x + ux * baseU + vx * baseV;
        const cy = eyePt.y + uy * baseU + vy * baseV;
        // Left cheek tilts +0.22 (up-left toward temple), right cheek tilts -0.22 (up-right toward temple)
        const cheekTilt = faceAngle + (side === -1 ? 0.22 : -0.22);

        // 1) Broad diffuse cheek cushion (preserves pores/shading underneath)
        drawGaussianFlush(
          cx,
          cy,
          eyeSpan * 0.34,
          eyeToMouth * 0.24,
          cheekTilt,
          rgbCore,
          rgbMid,
          strength * 0.74
        );

        // 2) Upper cheekbone core (richer hemoglobin concentration on malar prominence)
        drawGaussianFlush(
          cx + ux * (side * eyeSpan * 0.045) - vx * (eyeToMouth * 0.055),
          cy + uy * (side * eyeSpan * 0.045) - vy * (eyeToMouth * 0.055),
          eyeSpan * 0.22,
          eyeToMouth * 0.145,
          cheekTilt,
          rgbCore,
          rgbMid,
          strength * 0.56
        );

        // 3) Paranasal inner feather (softly blends toward upper nose side)
        drawGaussianFlush(
          cx - ux * (side * eyeSpan * 0.11) + vx * (eyeToMouth * 0.02),
          cy - uy * (side * eyeSpan * 0.11) + vy * (eyeToMouth * 0.02),
          eyeSpan * 0.18,
          eyeToMouth * 0.125,
          faceAngle,
          rgbCore,
          rgbMid,
          strength * 0.38
        );

        // 4) Outer zygomatic / temple feather
        drawGaussianFlush(
          cx + ux * (side * eyeSpan * 0.14) - vx * (eyeToMouth * 0.09),
          cy + uy * (side * eyeSpan * 0.14) - vy * (eyeToMouth * 0.09),
          eyeSpan * 0.16,
          eyeToMouth * 0.105,
          cheekTilt * 1.15,
          rgbCore,
          rgbMid,
          strength * 0.32
        );

        // 5) Subtle lower-eyelid rim warmth
        drawGaussianFlush(
          eyePt.x + vx * (eyeToMouth * 0.18),
          eyePt.y + vy * (eyeToMouth * 0.18),
          eyeSpan * 0.17,
          eyeToMouth * 0.065,
          faceAngle,
          rgbCore,
          rgbMid,
          strength * 0.22
        );
      };

      renderCheek(le, -1);
      renderCheek(re, 1);

      // Subtle nasal bridge & mid-face shy warmth connecting both cheeks
      const bridgeX = eyeMidX + vx * (eyeToMouth * 0.31);
      const bridgeY = eyeMidY + vy * (eyeToMouth * 0.31);
      drawGaussianFlush(
        bridgeX,
        bridgeY,
        eyeSpan * 0.28,
        eyeToMouth * 0.095,
        faceAngle,
        rgbCore,
        rgbMid,
        strength * 0.42
      );

      ctx.restore();
    };

    // Pass 1: Multiply capillary hemoglobin flush (preserves skin texture, shadows, highlights, fur)
    renderBlushLayers('multiply', multiplyGain, '208, 62, 66', '218, 86, 86');
    // Pass 2: Soft-light subsurface warm bounce (prevents muddiness on shadowed/darker tones)
    renderBlushLayers('soft-light', scatterGain, '246, 98, 92', '236, 82, 84');
  } else if (activeVfx === 'thought-bulb') {
    const bob = Math.sin(timeSec * 2.6) * eyeSpan * 0.06;
    const bx = re.x + eyeSpan * 0.62;
    const by = re.y - eyeSpan * 0.85 + bob;
    const br = eyeSpan * 0.2;

    // Halo glow
    const glow = ctx.createRadialGradient(bx, by, br * 0.15, bx, by, br * 2.1);
    glow.addColorStop(0, 'rgba(254, 240, 138, 0.72)');
    glow.addColorStop(0.5, 'rgba(250, 204, 21, 0.28)');
    glow.addColorStop(1, 'rgba(250, 204, 21, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(bx, by, br * 2.1, 0, Math.PI * 2);
    ctx.fill();

    // Rays around bulb
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.9)';
    ctx.lineWidth = Math.max(1.5, eyeSpan * 0.025);
    ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI + (i / 5) * Math.PI + Math.sin(timeSec * 3) * 0.04;
      const r1 = br * 1.3;
      const r2 = br * (1.72 + Math.sin(timeSec * 5 + i) * 0.16);
      ctx.beginPath();
      ctx.moveTo(bx + Math.cos(a) * r1, by + Math.sin(a) * r1);
      ctx.lineTo(bx + Math.cos(a) * r2, by + Math.sin(a) * r2);
      ctx.stroke();
    }

    // Bulb glass
    ctx.fillStyle = '#fef08a';
    ctx.strokeStyle = '#ca8a04';
    ctx.lineWidth = Math.max(1.4, eyeSpan * 0.022);
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Base cap
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(bx - br * 0.42, by + br * 0.88, br * 0.84, br * 0.44);
  } else if (activeVfx === 'stars-aura') {
    const count = 10;
    for (let i = 0; i < count; i++) {
      const orbitA = timeSec * 1.15 + (i / count) * Math.PI * 2;
      const twinkle = 0.45 + 0.55 * Math.abs(Math.sin(timeSec * 3.8 + i * 1.3));
      const rx = eyeSpan * (1.15 + (i % 3) * 0.22);
      const ry = eyeSpan * (0.95 + (i % 2) * 0.2);
      const sx = eyeMidX + Math.cos(orbitA) * rx;
      const sy = eyeMidY - eyeSpan * 0.22 + Math.sin(orbitA) * ry * 0.72;
      const outerR = eyeSpan * (0.1 + (i % 3) * 0.03) * (0.7 + 0.3 * twinkle);

      ctx.save();
      ctx.fillStyle = i % 2 === 0
        ? `rgba(250, 204, 21, ${twinkle * 0.94})`
        : `rgba(254, 240, 138, ${twinkle * 0.9})`;
      ctx.strokeStyle = `rgba(255, 255, 255, ${twinkle * 0.85})`;
      ctx.lineWidth = 1;
      drawStarPolygon(ctx, sx, sy, outerR, outerR * 0.44, i % 2 === 0 ? 5 : 4, timeSec * 1.4 + i);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  } else if (activeVfx === 'fire') {
    const flameIntensity = Math.max(0.2, openness * 2.2);
    const particleCount = 26;
    for (let i = 0; i < particleCount; i++) {
      const pHash = (i * 37.17 + timeSec * 6.5) % 3.5;
      const pAge = pHash / 3.5;
      const angle = (i / particleCount) * Math.PI * 0.7 - Math.PI * 0.35 + Math.sin(timeSec * 8 + i) * 0.2;
      const dist = pAge * 70 * flameIntensity;
      const px = mouthCenterX + Math.cos(angle) * dist;
      const py = mouthCenterY + Math.sin(angle) * dist - pAge * 40;
      const radius = Math.max(2, (1 - pAge) * 16 * flameIntensity);

      const grad = ctx.createRadialGradient(px, py, 0, px, py, radius);
      grad.addColorStop(0, `rgba(255, 235, 120, ${(1 - pAge) * 0.92})`);
      grad.addColorStop(0.4, `rgba(255, 120, 25, ${(1 - pAge) * 0.78})`);
      grad.addColorStop(1, `rgba(180, 25, 10, 0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(px, py, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (activeVfx === 'rolling-eyes') {
    const rollAngle = timeSec * 5.5;
    const drawEyeSwirl = (ex: number, ey: number) => {
      ctx.strokeStyle = 'rgba(99, 102, 241, 0.8)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(ex, ey, 15, rollAngle, rollAngle + Math.PI * 1.5);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(236, 72, 153, 0.7)';
      ctx.beginPath();
      ctx.arc(ex, ey, 10, -rollAngle, -rollAngle + Math.PI);
      ctx.stroke();
    };
    drawEyeSwirl(le.x, le.y);
    drawEyeSwirl(re.x, re.y);
  } else if (activeVfx === 'laser-eyes') {
    const beamAlpha = 0.8 + Math.sin(timeSec * 16) * 0.2;
    ctx.strokeStyle = `rgba(239, 68, 68, ${beamAlpha})`;
    ctx.lineWidth = 4.5;
    ctx.shadowColor = 'rgba(239, 68, 68, 0.95)';
    ctx.shadowBlur = 14;

    ctx.beginPath();
    ctx.moveTo(le.x, le.y);
    ctx.lineTo(le.x - 45, le.y + 130);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(re.x, re.y);
    ctx.lineTo(re.x + 45, re.y + 130);
    ctx.stroke();
    ctx.shadowBlur = 0;
  } else if (activeVfx === 'sparkles') {
    const sparkCount = 20;
    for (let i = 0; i < sparkCount; i++) {
      const sPhase = (timeSec * 2.8 + i * 1.618) % (Math.PI * 2);
      const scale = Math.abs(Math.sin(sPhase));
      const cx = (le.x + re.x) * 0.5 + Math.sin(i * 4.7 + timeSec) * 95;
      const cy = (le.y + re.y) * 0.5 + Math.cos(i * 3.1 + timeSec * 1.2) * 85 - 25;

      ctx.fillStyle = `rgba(250, 204, 21, ${scale * 0.95})`;
      ctx.beginPath();
      ctx.arc(cx, cy, scale * 4.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = `rgba(255, 255, 255, ${scale * 0.85})`;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(cx - scale * 8, cy);
      ctx.lineTo(cx + scale * 8, cy);
      ctx.moveTo(cx, cy - scale * 8);
      ctx.lineTo(cx, cy + scale * 8);
      ctx.stroke();
    }
  }
  ctx.restore();
}

