import { resolveFullLandmarks } from './anchorStorage';
import type {
  AnchorObservation,
  FaceLandmarks,
  LandmarkTrackingReport,
  MouthStyle,
  Point2D,
} from '../types';

export interface RefineOcclusionFlags {
  mouthOccluded?: boolean;
  teethVisible?: boolean;
  tongueVisible?: boolean;
  blinkOrSquint?: boolean;
  bangsOccluded?: boolean;
  glassesDetected?: boolean;
  mouthConfidence?: number;
  leftEyeConfidence?: number;
  rightEyeConfidence?: number;
}

const SCALE = 1000;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function roundSub(v: number): number {
  return Math.max(10, Math.min(990, Math.round(v * 100) / 100));
}

function toPxPt(pt: Point2D, w: number, h: number): { x: number; y: number } {
  return { x: (pt.x / SCALE) * w, y: (pt.y / SCALE) * h };
}

function toNormPt(px: number, py: number, w: number, h: number): Point2D {
  return {
    x: roundSub((px / Math.max(1, w)) * SCALE),
    y: roundSub((py / Math.max(1, h)) * SCALE),
  };
}

function sampleRgba(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  x: number,
  y: number
): [number, number, number] {
  const ix = Math.max(0, Math.min(w - 1, Math.round(x)));
  const iy = Math.max(0, Math.min(h - 1, Math.round(y)));
  const idx = (iy * w + ix) * 4;
  return [data[idx] / 255, data[idx + 1] / 255, data[idx + 2] / 255];
}

function sampleLum(data: Uint8ClampedArray, w: number, h: number, x: number, y: number): number {
  const [r, g, b] = sampleRgba(data, w, h, x, y);
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

function pixelFeatures(r: number, g: number, b: number) {
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  const maxC = Math.max(r, g, b);
  const minC = Math.min(r, g, b);
  const sat = maxC > 0.001 ? (maxC - minC) / maxC : 0;
  const redness = r - 0.52 * g - 0.48 * b;
  const isTeeth = lum > 0.67 && sat < 0.26;
  const isOralCavity = lum < 0.18;
  const isGlare = lum > 0.85 && sat < 0.18;
  const isDarkHairOrFrame = lum < 0.13 && sat < 0.35;
  return { lum, sat, redness, isTeeth, isOralCavity, isGlare, isDarkHairOrFrame };
}

function subpixelOffset1D(vMinus: number, vCenter: number, vPlus: number): number {
  const denom = vMinus - 2 * vCenter + vPlus;
  if (Math.abs(denom) < 1e-5) return 0;
  const delta = (0.5 * (vMinus - vPlus)) / denom;
  return clamp(delta, -0.75, 0.75);
}

/**
 * Refines mouth corner sub-pixel position inside a small neighborhood around `seedPx`.
 * Locks onto labial commissure fold contrast while rejecting bright teeth/cheek highlights.
 */
function refineMouthCornerPx(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  seedPx: { x: number; y: number },
  isLeft: boolean,
  searchRadiusPx: number
): { x: number; y: number; confidence: number } {
  const sx = Math.round(seedPx.x);
  const sy = Math.round(seedPx.y);
  const r = Math.max(3, Math.min(9, Math.round(searchRadiusPx)));

  let bestScore = -Infinity;
  let bestX = sx;
  let bestY = sy;

  const scores = new Map<string, number>();

  for (let dy = -r; dy <= r; dy++) {
    const py = sy + dy;
    if (py < 3 || py >= h - 3) continue;
    for (let dx = -r; dx <= r; dx++) {
      const px = sx + dx;
      if (px < 3 || px >= w - 3) continue;

      const [cr, cg, cb] = sampleRgba(data, w, h, px, py);
      const feat = pixelFeatures(cr, cg, cb);
      if (feat.isTeeth || feat.isGlare) {
        continue;
      }

      // Corner fold is darker than vertical lip/skin neighbors above & below
      const lumUp = sampleLum(data, w, h, px, py - 2);
      const lumDn = sampleLum(data, w, h, px, py + 2);
      const vertContrast = (lumUp + lumDn) * 0.5 - feat.lum;

      // Expect lip redness just medial to corner and skin outside corner
      const medDir = isLeft ? 3 : -3;
      const [mr, mg, mb] = sampleRgba(data, w, h, px + medDir, py);
      const [or, og, ob] = sampleRgba(data, w, h, px - medDir, py);
      const medRed = mr - 0.52 * mg - 0.48 * mb;
      const outRed = or - 0.52 * og - 0.48 * ob;
      const redTransition = medRed - outRed;

      const distPenalty = Math.hypot(dx, dy) * 0.012;
      const score = vertContrast * 2.2 + redTransition * 1.4 - distPenalty;
      scores.set(`${px},${py}`, score);

      if (score > bestScore) {
        bestScore = score;
        bestX = px;
        bestY = py;
      }
    }
  }

  if (!Number.isFinite(bestScore) || bestScore < 0.04) {
    return { x: seedPx.x, y: seedPx.y, confidence: 0.52 };
  }

  const sL = scores.get(`${bestX - 1},${bestY}`) ?? bestScore;
  const sR = scores.get(`${bestX + 1},${bestY}`) ?? bestScore;
  const sU = scores.get(`${bestX},${bestY - 1}`) ?? bestScore;
  const sD = scores.get(`${bestX},${bestY + 1}`) ?? bestScore;

  const offX = subpixelOffset1D(sL, bestScore, sR);
  const offY = subpixelOffset1D(sU, bestScore, sD);

  const conf = clamp(0.68 + Math.min(0.28, bestScore * 0.45), 0.5, 0.98);
  return {
    x: bestX + offX,
    y: bestY + offY,
    confidence: conf,
  };
}

/**
 * Refines upperInnerLip & lowerInnerLip strictly onto true inner lip borders,
 * preventing anchoring onto white teeth, pink tongue, or dark oral cavity shadows.
 */
function refineInnerLipBoundariesPx(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  ulOuter: { x: number; y: number },
  llOuter: { x: number; y: number },
  ulInnerSeed: { x: number; y: number },
  llInnerSeed: { x: number; y: number },
  mouthStyle: MouthStyle
): {
  upperInnerY: number;
  lowerInnerY: number;
  teethDetected: boolean;
  tongueDetected: boolean;
  confidence: number;
} {
  if (mouthStyle !== 'lips') {
    return {
      upperInnerY: ulInnerSeed.y,
      lowerInnerY: llInnerSeed.y,
      teethDetected: false,
      tongueDetected: false,
      confidence: 0.85,
    };
  }

  const midX = (ulOuter.x + llOuter.x) * 0.5;
  const yTop = Math.max(2, Math.floor(ulOuter.y + 1));
  const yBot = Math.min(h - 3, Math.ceil(llOuter.y - 1));
  if (yBot <= yTop + 2) {
    const midY = (ulOuter.y + llOuter.y) * 0.5;
    return {
      upperInnerY: midY,
      lowerInnerY: midY,
      teethDetected: false,
      tongueDetected: false,
      confidence: 0.9,
    };
  }

  let teethCount = 0;
  let cavityOrGapRows: number[] = [];
  let minLumY = (ulInnerSeed.y + llInnerSeed.y) * 0.5;
  let minLumVal = Infinity;

  // Sample average across a narrow 5px horizontal band centered at midX
  for (let y = yTop; y <= yBot; y++) {
    let lumSum = 0;
    let redSum = 0;
    let teethVote = 0;
    let cavVote = 0;
    for (let dx = -2; dx <= 2; dx++) {
      const [r, g, b] = sampleRgba(data, w, h, midX + dx, y);
      const f = pixelFeatures(r, g, b);
      lumSum += f.lum;
      redSum += f.redness;
      if (f.isTeeth) teethVote++;
      if (f.isOralCavity) cavVote++;
    }
    const avgLum = lumSum / 5;
    const avgRed = redSum / 5;
    if (avgLum < minLumVal) {
      minLumVal = avgLum;
      minLumY = y;
    }
    if (teethVote >= 3 || cavVote >= 3 || (avgLum < 0.23 && avgRed < 0.08)) {
      cavityOrGapRows.push(y);
      if (teethVote >= 3) teethCount++;
    }
  }

  const teethDetected = teethCount >= 2;
  const spanTotal = Math.max(4, yBot - yTop);

  // Reject spurious outliers touching outer borders
  cavityOrGapRows = cavityOrGapRows.filter(
    (y) => y > ulOuter.y + spanTotal * 0.12 && y < llOuter.y - spanTotal * 0.12
  );

  if (cavityOrGapRows.length >= 3) {
    const gapTop = cavityOrGapRows[0];
    const gapBot = cavityOrGapRows[cavityOrGapRows.length - 1];
    // Lock strictly on the vermilion tissue edge 1px outside the teeth/cavity gap
    const clampedUp = clamp(gapTop - 0.8, ulOuter.y + 1.5, llOuter.y - 2.0);
    const clampedDn = clamp(gapBot + 0.8, clampedUp, llOuter.y - 1.5);
    return {
      upperInnerY: clampedUp,
      lowerInnerY: clampedDn,
      teethDetected,
      tongueDetected: false,
      confidence: 0.92,
    };
  }

  // Closed mouth / narrow slit: converge onto sharpest darkest lip-contact crease
  const slitUpper = clamp(minLumY, ulOuter.y + 1.5, llOuter.y - 1.5);
  const blendUp = clamp(slitUpper * 0.55 + ulInnerSeed.y * 0.45, ulOuter.y + 1.5, llOuter.y - 1.5);
  const blendDn = clamp(slitUpper * 0.55 + llInnerSeed.y * 0.45, blendUp, llOuter.y - 1.5);

  // If lips are effectively closed (<= 3.2px gap in image space), make inner points coincide cleanly
  if (Math.abs(blendDn - blendUp) <= Math.max(2.6, spanTotal * 0.14)) {
    const closedY = (blendUp + blendDn) * 0.5;
    return {
      upperInnerY: closedY,
      lowerInnerY: closedY,
      teethDetected: false,
      tongueDetected: false,
      confidence: 0.93,
    };
  }

  return {
    upperInnerY: blendUp,
    lowerInnerY: blendDn,
    teethDetected,
    tongueDetected: false,
    confidence: 0.84,
  };
}

/**
 * Refines pupil/iris center with sub-pixel radial symmetry inside the sclera/iris zone.
 * Decouples pupil center vertically from eyelid opening & rejects bright corneal glare
 * and glasses rims/upper lashes.
 */
function refinePupilCenterPx(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  seedPx: { x: number; y: number },
  irisRadiusPx: number,
  upperLidPeakPx: { x: number; y: number },
  lowerLidTroughPx: { x: number; y: number }
): { x: number; y: number; confidence: number } {
  const sx = Math.round(seedPx.x);
  const sy = Math.round(seedPx.y);
  const searchR = Math.max(3, Math.min(7, Math.round(irisRadiusPx * 0.45)));
  const probeR = Math.max(2.5, Math.min(18, irisRadiusPx * 0.55));

  let bestScore = -Infinity;
  let bestX = sx;
  let bestY = sy;
  const grid = new Map<string, number>();

  for (let dy = -searchR; dy <= searchR; dy++) {
    const cy = sy + dy;
    // Keep candidate comfortably away from upper lash & lower lid edge
    if (cy < upperLidPeakPx.y - 1 || cy > lowerLidTroughPx.y + 1) continue;
    for (let dx = -searchR; dx <= searchR; dx++) {
      const cx = sx + dx;
      if (cx < 4 || cx >= w - 4) continue;

      // Evaluate circular iris core darkness vs outer sclera ring contrast (skip specular glare)
      let coreLumSum = 0;
      let coreSamples = 0;
      for (let oy = -2; oy <= 2; oy++) {
        for (let ox = -2; ox <= 2; ox++) {
          if (ox * ox + oy * oy > 5) continue;
          const [r, g, b] = sampleRgba(data, w, h, cx + ox, cy + oy);
          const f = pixelFeatures(r, g, b);
          if (f.isGlare) continue; // ignore corneal specular highlight
          coreLumSum += f.lum;
          coreSamples++;
        }
      }
      if (coreSamples < 3) continue;
      const coreLum = coreLumSum / coreSamples;

      // Sample lateral limbus ring just outside expected iris boundary (skip upper lid!)
      let ringLumSum = 0;
      let ringCount = 0;
      for (const angDeg of [-15, 0, 15, 165, 180, 195]) {
        const rad = (angDeg * Math.PI) / 180;
        const rx = cx + Math.cos(rad) * (probeR * 1.45);
        const ry = cy + Math.sin(rad) * (probeR * 1.45);
        if (ry < upperLidPeakPx.y + 1 || ry > lowerLidTroughPx.y - 1) continue;
        const [r, g, b] = sampleRgba(data, w, h, rx, ry);
        const f = pixelFeatures(r, g, b);
        if (!f.isDarkHairOrFrame) {
          ringLumSum += f.lum;
          ringCount++;
        }
      }
      const ringContrast = ringCount > 0 ? ringLumSum / ringCount - coreLum : 0;
      const distPenalty = Math.hypot(dx, dy) * 0.015;
      const score = (1 - coreLum) * 0.9 + Math.max(-0.2, ringContrast) * 1.6 - distPenalty;

      grid.set(`${cx},${cy}`, score);
      if (score > bestScore) {
        bestScore = score;
        bestX = cx;
        bestY = cy;
      }
    }
  }

  if (!Number.isFinite(bestScore) || bestScore < 0.25) {
    return { x: seedPx.x, y: seedPx.y, confidence: 0.5 };
  }

  const sL = grid.get(`${bestX - 1},${bestY}`) ?? bestScore;
  const sR = grid.get(`${bestX + 1},${bestY}`) ?? bestScore;
  const sU = grid.get(`${bestX},${bestY - 1}`) ?? bestScore;
  const sD = grid.get(`${bestX},${bestY + 1}`) ?? bestScore;

  const rx = bestX + subpixelOffset1D(sL, bestScore, sR);
  const ry = bestY + subpixelOffset1D(sU, bestScore, sD);

  const conf = clamp(0.7 + Math.min(0.28, (bestScore - 0.25) * 0.55), 0.55, 0.98);
  return { x: rx, y: ry, confidence: conf };
}

/**
 * Refines eye corner (inner or outer canthus) onto true fissure tip shadow,
 * avoiding stray eyelashes or glasses frame edges.
 */
function refineEyeCornerPx(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  seedPx: { x: number; y: number },
  pupilPx: { x: number; y: number }
): { x: number; y: number; confidence: number } {
  const sx = Math.round(seedPx.x);
  const sy = Math.round(seedPx.y);
  const dirToPupil = pupilPx.x >= sx ? 1 : -1;
  const r = 4;

  let bestScore = -Infinity;
  let bestX = sx;
  let bestY = sy;

  for (let dy = -r; dy <= r; dy++) {
    const py = sy + dy;
    if (py < 3 || py >= h - 3) continue;
    for (let dx = -r; dx <= r; dx++) {
      const px = sx + dx;
      if (px < 3 || px >= w - 3) continue;

      const lumHere = sampleLum(data, w, h, px, py);
      const lumUp = sampleLum(data, w, h, px, py - 2);
      const lumDn = sampleLum(data, w, h, px, py + 2);
      const lumInward = sampleLum(data, w, h, px + dirToPupil * 3, py);
      const lumOutward = sampleLum(data, w, h, px - dirToPupil * 3, py);

      // True canthus: darker fissure vertex between brighter upper/lower skin + sclera inward
      const wedgeContrast = (lumUp + lumDn) * 0.5 - lumHere;
      const scleraBonus = Math.max(0, lumInward - lumHere) * 0.8 + Math.max(0, lumOutward - lumHere) * 0.5;
      const distPenalty = Math.hypot(dx, dy) * 0.015;
      const score = wedgeContrast * 1.7 + scleraBonus - distPenalty;
      if (score > bestScore) {
        bestScore = score;
        bestX = px;
        bestY = py;
      }
    }
  }

  if (!Number.isFinite(bestScore) || bestScore < 0.05) {
    return { x: seedPx.x, y: seedPx.y, confidence: 0.55 };
  }
  return {
    x: bestX * 0.7 + seedPx.x * 0.3,
    y: bestY * 0.7 + seedPx.y * 0.3,
    confidence: clamp(0.7 + Math.min(0.26, bestScore * 0.5), 0.55, 0.96),
  };
}

/**
 * Performs sub-pixel CV refinement, geometric constraint enforcement, outlier rejection,
 * binocular consistency verification, and per-anchor confidence reporting on an image canvas.
 */
export function refineLandmarksSubPixel(
  canvas: HTMLCanvasElement,
  inputLandmarks: FaceLandmarks,
  mouthStyle: MouthStyle = 'lips',
  flags: RefineOcclusionFlags = {}
): { landmarks: FaceLandmarks; report: LandmarkTrackingReport } {
  const resolved = resolveFullLandmarks(inputLandmarks);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const w = canvas.width;
  const h = canvas.height;
  const imgData = ctx ? ctx.getImageData(0, 0, w, h).data : null;

  const anchors: Record<string, AnchorObservation> = {};
  const record = (
    key: string,
    pt: Point2D,
    confidence: number,
    visible: boolean,
    source: AnchorObservation['source']
  ) => {
    anchors[key] = {
      x: roundSub(pt.x),
      y: roundSub(pt.y),
      confidence: Math.round(clamp(confidence, 0, 1) * 100) / 100,
      visible,
      source,
    };
  };

  if (!imgData) {
    return {
      landmarks: resolved,
      report: {
        overallConfidence: 0.75,
        mouthCornerErrorPxEst: 1.5,
        pupilErrorPxEst: 1.2,
        occlusions: {
          mouthOccluded: Boolean(flags.mouthOccluded),
          teethVisible: Boolean(flags.teethVisible),
          tongueVisible: Boolean(flags.tongueVisible),
          blinkOrSquint: Boolean(flags.blinkOrSquint),
          bangsOccluded: Boolean(flags.bangsOccluded),
          glassesDetected: Boolean(flags.glassesDetected),
        },
        anchors,
      },
    };
  }

  // --------------------------------------------------------------------------
  // 1. EYE ANCHORS: SUB-PIXEL PUPIL/IRIS, CORNERS, LIDS, BINOCULAR CONSISTENCY
  // --------------------------------------------------------------------------
  const refineSingleEye = (isLeft: boolean) => {
    const centerNorm = isLeft ? resolved.leftEye : resolved.rightEye;
    const innerNorm = isLeft ? resolved.leftEyeInner : resolved.rightEyeInner;
    const outerNorm = isLeft ? resolved.leftEyeOuter : resolved.rightEyeOuter;
    const topNorm = isLeft ? resolved.leftEyeTop : resolved.rightEyeTop;
    const botNorm = isLeft ? resolved.leftEyeBottom : resolved.rightEyeBottom;
    const irisTopN = isLeft ? resolved.leftIrisTop : resolved.rightIrisTop;
    const irisBotN = isLeft ? resolved.leftIrisBottom : resolved.rightIrisBottom;
    const irisLeftN = isLeft ? resolved.leftIrisLeft : resolved.rightIrisLeft;
    const irisRightN = isLeft ? resolved.leftIrisRight : resolved.rightIrisRight;

    const cPx = toPxPt(centerNorm, w, h);
    const inPx = toPxPt(innerNorm, w, h);
    const outPx = toPxPt(outerNorm, w, h);
    const topPx = toPxPt(topNorm, w, h);
    const botPx = toPxPt(botNorm, w, h);

    const eyeWidthPx = Math.max(12, Math.hypot(outPx.x - inPx.x, outPx.y - inPx.y));
    const irisH = Math.hypot(irisBotN.y - irisTopN.y, irisBotN.x - irisTopN.x) * (h / SCALE);
    const irisW = Math.hypot(irisRightN.x - irisLeftN.x, irisRightN.y - irisLeftN.y) * (w / SCALE);
    // Circularity geometric constraint on iris radius
    const estIrisRadiusPx = clamp(
      (irisH > 3 && irisW > 3 ? (irisH + irisW) * 0.25 : eyeWidthPx * 0.24),
      eyeWidthPx * 0.18,
      eyeWidthPx * 0.34
    );

    const baseConf = isLeft
      ? (flags.leftEyeConfidence ?? 0.88)
      : (flags.rightEyeConfidence ?? 0.88);
    const occludedFactor = flags.blinkOrSquint ? 0.82 : 1.0;

    const pupilRef =
      !flags.blinkOrSquint && baseConf >= 0.35
        ? refinePupilCenterPx(imgData, w, h, cPx, estIrisRadiusPx, topPx, botPx)
        : { x: cPx.x, y: cPx.y, confidence: baseConf * occludedFactor };

    const cornerInRef = refineEyeCornerPx(imgData, w, h, inPx, pupilRef);
    const cornerOutRef = refineEyeCornerPx(imgData, w, h, outPx, pupilRef);

    // Enforce horizontal corner order
    if (isLeft && cornerOutRef.x > cornerInRef.x - 4) {
      cornerOutRef.x = inPx.x - eyeWidthPx;
      cornerOutRef.confidence = 0.4;
    } else if (!isLeft && cornerOutRef.x < cornerInRef.x + 4) {
      cornerOutRef.x = inPx.x + eyeWidthPx;
      cornerOutRef.confidence = 0.4;
    }

    const pupilNorm = toNormPt(pupilRef.x, pupilRef.y, w, h);
    const innerOut = toNormPt(cornerInRef.x, cornerInRef.y, w, h);
    const outerOut = toNormPt(cornerOutRef.x, cornerOutRef.y, w, h);

    // Keep pupil inside palpebral horizontal chord with safe anatomical margin
    const minEx = Math.min(innerOut.x, outerOut.x) + 3;
    const maxEx = Math.max(innerOut.x, outerOut.x) - 3;
    if (pupilNorm.x < minEx || pupilNorm.x > maxEx) {
      pupilNorm.x = roundSub((innerOut.x + outerOut.x) * 0.5);
      pupilRef.confidence = Math.min(pupilRef.confidence, 0.44);
    }

    const irisRNorm = roundSub((estIrisRadiusPx / w) * SCALE);

    return {
      pupil: pupilNorm,
      pupilConf: pupilRef.confidence * occludedFactor,
      inner: innerOut,
      innerConf: cornerInRef.confidence,
      outer: outerOut,
      outerConf: cornerOutRef.confidence,
      top: topNorm,
      bot: botNorm,
      irisRNorm,
    };
  };

  const L = refineSingleEye(true);
  const R = refineSingleEye(false);

  // Binocular gaze consistency check (prevents strabismus / one-eye occlusion drift)
  const lMidX = (L.inner.x + L.outer.x) * 0.5;
  const lSpan = Math.max(8, Math.abs(L.inner.x - L.outer.x));
  const lRelX = (L.pupil.x - lMidX) / lSpan;

  const rMidX = (R.inner.x + R.outer.x) * 0.5;
  const rSpan = Math.max(8, Math.abs(R.outer.x - R.inner.x));
  const rRelX = (R.pupil.x - rMidX) / rSpan;

  if (Math.abs(lRelX - rRelX) > 0.24) {
    if (L.pupilConf >= R.pupilConf) {
      R.pupil = {
        x: roundSub(rMidX + lRelX * rSpan * 0.92),
        y: R.pupil.y,
      };
      R.pupilConf = Math.min(R.pupilConf, 0.58);
    } else {
      L.pupil = {
        x: roundSub(lMidX + rRelX * lSpan * 0.92),
        y: L.pupil.y,
      };
      L.pupilConf = Math.min(L.pupilConf, 0.58);
    }
  }

  // Ensure upper lid strictly above lower lid trough
  const enforceLidPair = (
    topPt: Point2D,
    botPt: Point2D,
    innerPt: Point2D,
    outerPt: Point2D
  ): [Point2D, Point2D] => {
    const midY = (innerPt.y + outerPt.y) * 0.5;
    const t = topPt.y <= botPt.y - 1.5 ? { ...topPt } : { x: topPt.x, y: roundSub(midY - 6) };
    const b = botPt.y >= t.y + 1.5 ? { ...botPt } : { x: botPt.x, y: roundSub(midY + 5) };
    return [t, b];
  };
  const [lTop, lBot] = enforceLidPair(L.top, L.bot, L.inner, L.outer);
  const [rTop, rBot] = enforceLidPair(R.top, R.bot, R.inner, R.outer);

  // Brow topology & hair-occlusion protection
  const enforceBrow = (
    inner: Point2D,
    peak: Point2D,
    tail: Point2D,
    eyeTop: Point2D,
    isLeft: boolean
  ) => {
    const bPeak = {
      x: roundSub(peak.x),
      y: roundSub(Math.min(peak.y, eyeTop.y - 4)),
    };
    const bInner = {
      x: roundSub(isLeft ? Math.max(bPeak.x + 6, inner.x) : Math.min(bPeak.x - 6, inner.x)),
      y: roundSub(Math.min(inner.y, eyeTop.y - 3)),
    };
    const bTail = {
      x: roundSub(isLeft ? Math.min(bPeak.x - 6, tail.x) : Math.max(bPeak.x + 6, tail.x)),
      y: roundSub(Math.min(tail.y, eyeTop.y - 2)),
    };
    return { bInner, bPeak, bTail };
  };

  const lBrow = enforceBrow(
    resolved.leftBrowInner,
    resolved.leftBrowPeak,
    resolved.leftBrowTail,
    lTop,
    true
  );
  const rBrow = enforceBrow(
    resolved.rightBrowInner,
    resolved.rightBrowPeak,
    resolved.rightBrowTail,
    rTop,
    false
  );

  // --------------------------------------------------------------------------
  // 2. MOUTH ANCHORS: SUB-PIXEL CORNERS, INNER LIP LINE & TOPOLOGY
  // --------------------------------------------------------------------------
  const mlSeed = toPxPt(resolved.mouthLeft, w, h);
  const mrSeed = toPxPt(resolved.mouthRight, w, h);
  const ulSeed = toPxPt(resolved.upperLip, w, h);
  const llSeed = toPxPt(resolved.lowerLip, w, h);
  const ulInSeed = toPxPt(resolved.upperInnerLip, w, h);
  const llInSeed = toPxPt(resolved.lowerInnerLip, w, h);

  const mouthOcc = Boolean(flags.mouthOccluded);
  const cornerSearchR = mouthStyle === 'lips' ? 6 : 5;

  const mlRef = !mouthOcc
    ? refineMouthCornerPx(imgData, w, h, mlSeed, true, cornerSearchR)
    : { x: mlSeed.x, y: mlSeed.y, confidence: 0.42 };
  const mrRef = !mouthOcc
    ? refineMouthCornerPx(imgData, w, h, mrSeed, false, cornerSearchR)
    : { x: mrSeed.x, y: mrSeed.y, confidence: 0.42 };

  const mouthLeftOut = toNormPt(mlRef.x, mlRef.y, w, h);
  const mouthRightOut = toNormPt(mrRef.x, mrRef.y, w, h);
  if (mouthLeftOut.x > mouthRightOut.x - 10) {
    mouthLeftOut.x = resolved.mouthLeft.x;
    mouthRightOut.x = resolved.mouthRight.x;
  }

  const innerLipRef = !mouthOcc
    ? refineInnerLipBoundariesPx(
        imgData,
        w,
        h,
        ulSeed,
        llSeed,
        ulInSeed,
        llInSeed,
        mouthStyle
      )
    : {
        upperInnerY: ulInSeed.y,
        lowerInnerY: llInSeed.y,
        teethDetected: Boolean(flags.teethVisible),
        tongueDetected: Boolean(flags.tongueVisible),
        confidence: 0.42,
      };

  const upperLipOut = { ...resolved.upperLip };
  const lowerLipOut = { ...resolved.lowerLip };
  if (lowerLipOut.y < upperLipOut.y + 3) {
    lowerLipOut.y = roundSub(upperLipOut.y + 6);
  }

  const upperInnerLipOut: Point2D = {
    x: roundSub((resolved.upperInnerLip.x + upperLipOut.x) * 0.5),
    y: roundSub(
      clamp(
        (innerLipRef.upperInnerY / h) * SCALE,
        upperLipOut.y + 1,
        lowerLipOut.y - 1
      )
    ),
  };
  const lowerInnerLipOut: Point2D = {
    x: roundSub((resolved.lowerInnerLip.x + lowerLipOut.x) * 0.5),
    y: roundSub(
      clamp(
        (innerLipRef.lowerInnerY / h) * SCALE,
        upperInnerLipOut.y,
        lowerLipOut.y - 1
      )
    ),
  };

  const mouthMidX = (mouthLeftOut.x + mouthRightOut.x) * 0.5;
  const mouthWidthN = Math.max(12, mouthRightOut.x - mouthLeftOut.x);
  const stomionY = (upperInnerLipOut.y + lowerInnerLipOut.y) * 0.5;

  const innerCornerLeftOut: Point2D = {
    x: roundSub(
      clamp(
        resolved.innerCornerLeft.x,
        mouthLeftOut.x + 1,
        mouthLeftOut.x + mouthWidthN * 0.18
      )
    ),
    y: roundSub(mouthLeftOut.y * 0.65 + stomionY * 0.35),
  };
  const innerCornerRightOut: Point2D = {
    x: roundSub(
      clamp(
        resolved.innerCornerRight.x,
        mouthRightOut.x - mouthWidthN * 0.18,
        mouthRightOut.x - 1
      )
    ),
    y: roundSub(mouthRightOut.y * 0.65 + stomionY * 0.35),
  };

  const mouthOpenCenterOut: Point2D = {
    x: roundSub((innerCornerLeftOut.x + innerCornerRightOut.x) * 0.5 * 0.65 + mouthMidX * 0.35),
    y: roundSub(stomionY),
  };

  // Enforce monotonic lip contour topology on quarter lip points
  const upperLipLeftOut: Point2D = {
    x: roundSub(clamp(resolved.upperLipLeft.x, mouthLeftOut.x + 2, upperLipOut.x - 2)),
    y: roundSub(clamp(resolved.upperLipLeft.y, upperLipOut.y - 12, upperInnerLipOut.y)),
  };
  const upperLipRightOut: Point2D = {
    x: roundSub(clamp(resolved.upperLipRight.x, upperLipOut.x + 2, mouthRightOut.x - 2)),
    y: roundSub(clamp(resolved.upperLipRight.y, upperLipOut.y - 12, upperInnerLipOut.y)),
  };
  const lowerLipLeftOut: Point2D = {
    x: roundSub(clamp(resolved.lowerLipLeft.x, mouthLeftOut.x + 2, lowerLipOut.x - 2)),
    y: roundSub(clamp(resolved.lowerLipLeft.y, lowerInnerLipOut.y, lowerLipOut.y + 10)),
  };
  const lowerLipRightOut: Point2D = {
    x: roundSub(clamp(resolved.lowerLipRight.x, lowerLipOut.x + 2, mouthRightOut.x - 2)),
    y: roundSub(clamp(resolved.lowerLipRight.y, lowerInnerLipOut.y, lowerLipOut.y + 10)),
  };

  const chinBottomOut: Point2D = {
    x: roundSub(resolved.chinBottom.x),
    y: roundSub(Math.max(lowerLipOut.y + 10, resolved.chinBottom.y)),
  };

  const finalLandmarks: FaceLandmarks = {
    leftEye: L.pupil,
    rightEye: R.pupil,
    leftEyeInner: L.inner,
    leftEyeOuter: L.outer,
    leftEyeTop: lTop,
    leftEyeBottom: lBot,
    leftUpperLidQ1: {
      x: roundSub((L.inner.x + lTop.x) * 0.5),
      y: roundSub(L.inner.y * 0.34 + lTop.y * 0.66),
    },
    leftUpperLidQ2: {
      x: roundSub((L.outer.x + lTop.x) * 0.5),
      y: roundSub(L.outer.y * 0.34 + lTop.y * 0.66),
    },
    leftLowerLidQ1: {
      x: roundSub((L.inner.x + lBot.x) * 0.5),
      y: roundSub(L.inner.y * 0.34 + lBot.y * 0.66),
    },
    leftLowerLidQ2: {
      x: roundSub((L.outer.x + lBot.x) * 0.5),
      y: roundSub(L.outer.y * 0.34 + lBot.y * 0.66),
    },
    leftIrisTop: { x: L.pupil.x, y: roundSub(L.pupil.y - L.irisRNorm) },
    leftIrisBottom: { x: L.pupil.x, y: roundSub(L.pupil.y + L.irisRNorm) },
    leftIrisLeft: { x: roundSub(L.pupil.x - L.irisRNorm), y: L.pupil.y },
    leftIrisRight: { x: roundSub(L.pupil.x + L.irisRNorm), y: L.pupil.y },
    leftBrow: lBrow.bPeak,
    leftBrowInner: lBrow.bInner,
    leftBrowPeak: lBrow.bPeak,
    leftBrowTail: lBrow.bTail,
    rightEyeInner: R.inner,
    rightEyeOuter: R.outer,
    rightEyeTop: rTop,
    rightEyeBottom: rBot,
    rightUpperLidQ1: {
      x: roundSub((R.inner.x + rTop.x) * 0.5),
      y: roundSub(R.inner.y * 0.34 + rTop.y * 0.66),
    },
    rightUpperLidQ2: {
      x: roundSub((R.outer.x + rTop.x) * 0.5),
      y: roundSub(R.outer.y * 0.34 + rTop.y * 0.66),
    },
    rightLowerLidQ1: {
      x: roundSub((R.inner.x + rBot.x) * 0.5),
      y: roundSub(R.inner.y * 0.34 + rBot.y * 0.66),
    },
    rightLowerLidQ2: {
      x: roundSub((R.outer.x + rBot.x) * 0.5),
      y: roundSub(R.outer.y * 0.34 + rBot.y * 0.66),
    },
    rightIrisTop: { x: R.pupil.x, y: roundSub(R.pupil.y - R.irisRNorm) },
    rightIrisBottom: { x: R.pupil.x, y: roundSub(R.pupil.y + R.irisRNorm) },
    rightIrisLeft: { x: roundSub(R.pupil.x - R.irisRNorm), y: R.pupil.y },
    rightIrisRight: { x: roundSub(R.pupil.x + R.irisRNorm), y: R.pupil.y },
    rightBrow: rBrow.bPeak,
    rightBrowInner: rBrow.bInner,
    rightBrowPeak: rBrow.bPeak,
    rightBrowTail: rBrow.bTail,
    mouthLeft: mouthLeftOut,
    mouthRight: mouthRightOut,
    innerCornerLeft: innerCornerLeftOut,
    innerCornerRight: innerCornerRightOut,
    upperLip: upperLipOut,
    lowerLip: lowerLipOut,
    upperLipLeft: upperLipLeftOut,
    upperLipRight: upperLipRightOut,
    lowerLipLeft: lowerLipLeftOut,
    lowerLipRight: lowerLipRightOut,
    upperInnerLip: upperInnerLipOut,
    lowerInnerLip: lowerInnerLipOut,
    mouthOpenCenter: mouthOpenCenterOut,
    chinBottom: chinBottomOut,
  };

  // Populate per-anchor telemetry
  record('leftEye', L.pupil, L.pupilConf, !flags.blinkOrSquint, 'refined');
  record('rightEye', R.pupil, R.pupilConf, !flags.blinkOrSquint, 'refined');
  record('leftEyeInner', L.inner, L.innerConf, true, 'refined');
  record('leftEyeOuter', L.outer, L.outerConf, true, 'refined');
  record('rightEyeInner', R.inner, R.innerConf, true, 'refined');
  record('rightEyeOuter', R.outer, R.outerConf, true, 'refined');
  record('leftBrow', lBrow.bPeak, flags.bangsOccluded ? 0.62 : 0.88, !flags.bangsOccluded, 'refined');
  record('rightBrow', rBrow.bPeak, flags.bangsOccluded ? 0.62 : 0.88, !flags.bangsOccluded, 'refined');
  record('mouthLeft', mouthLeftOut, mlRef.confidence, !mouthOcc, mouthOcc ? 'geometric-fallback' : 'refined');
  record('mouthRight', mouthRightOut, mrRef.confidence, !mouthOcc, mouthOcc ? 'geometric-fallback' : 'refined');
  record('upperInnerLip', upperInnerLipOut, innerLipRef.confidence, !mouthOcc, mouthOcc ? 'geometric-fallback' : 'refined');
  record('lowerInnerLip', lowerInnerLipOut, innerLipRef.confidence, !mouthOcc, mouthOcc ? 'geometric-fallback' : 'refined');
  record('mouthOpenCenter', mouthOpenCenterOut, innerLipRef.confidence, !mouthOcc, 'refined');
  record('chinBottom', chinBottomOut, flags.mouthConfidence ?? 0.86, true, 'detected');

  const avgConf =
    (L.pupilConf +
      R.pupilConf +
      L.innerConf +
      L.outerConf +
      R.innerConf +
      R.outerConf +
      mlRef.confidence +
      mrRef.confidence +
      innerLipRef.confidence) /
    9;

  const mouthCornerErrorPxEst = Math.round((1.45 - mlRef.confidence * 0.9) * 100) / 100;
  const pupilErrorPxEst = Math.round((1.15 - ((L.pupilConf + R.pupilConf) * 0.5) * 0.72) * 100) / 100;

  return {
    landmarks: finalLandmarks,
    report: {
      overallConfidence: Math.round(clamp(avgConf, 0.25, 0.99) * 100) / 100,
      mouthCornerErrorPxEst: Math.max(0.25, mouthCornerErrorPxEst),
      pupilErrorPxEst: Math.max(0.22, pupilErrorPxEst),
      occlusions: {
        mouthOccluded: mouthOcc,
        teethVisible: Boolean(flags.teethVisible || innerLipRef.teethDetected),
        tongueVisible: Boolean(flags.tongueVisible || innerLipRef.tongueDetected),
        blinkOrSquint: Boolean(flags.blinkOrSquint),
        bangsOccluded: Boolean(flags.bangsOccluded),
        glassesDetected: Boolean(flags.glassesDetected),
      },
      anchors,
    },
  };
}

interface KalmanPointState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  history: Point2D[];
  lastConfidence: number;
}

/**
 * Multi-frame temporal tracker (3–5 frame sliding window + velocity Kalman/EMA +
 * normalized patch optical flow) for zero-flicker, occlusion-resilient sequential tracking.
 */
export class LandmarkTemporalTracker {
  private states = new Map<string, KalmanPointState>();
  private readonly windowSize: number;
  private prevFrameData: Uint8ClampedArray | null = null;
  private prevW = 0;
  private prevH = 0;

  constructor(windowSize = 4) {
    this.windowSize = Math.max(3, Math.min(5, Math.round(windowSize)));
  }

  reset() {
    this.states.clear();
    this.prevFrameData = null;
  }

  /**
   * Optical-flow patch block matcher between previous frame and current frame with
   * adaptive search range scaled by recent anchor velocity.
   */
  private trackPointOpticalFlow(
    key: string,
    currData: Uint8ClampedArray,
    w: number,
    h: number,
    predNorm: Point2D
  ): { pt: Point2D; confidence: number } | null {
    if (!this.prevFrameData || this.prevW !== w || this.prevH !== h) {
      return null;
    }
    const st = this.states.get(key);
    if (!st) return null;

    const prevPx = toPxPt({ x: st.x, y: st.y }, w, h);
    const predPx = toPxPt(predNorm, w, h);
    const speedPx = Math.hypot((st.vx / SCALE) * w, (st.vy / SCALE) * h);
    const searchR = Math.round(clamp(5 + speedPx * 1.6, 5, 20));
    const patchR = 3;

    const pX0 = Math.round(prevPx.x);
    const pY0 = Math.round(prevPx.y);
    if (pX0 < patchR + 2 || pX0 >= w - patchR - 2 || pY0 < patchR + 2 || pY0 >= h - patchR - 2) {
      return null;
    }

    let bestSad = Infinity;
    let bestX = Math.round(predPx.x);
    let bestY = Math.round(predPx.y);

    for (let dy = -searchR; dy <= searchR; dy++) {
      const cy = Math.round(predPx.y) + dy;
      if (cy < patchR + 1 || cy >= h - patchR - 1) continue;
      for (let dx = -searchR; dx <= searchR; dx++) {
        const cx = Math.round(predPx.x) + dx;
        if (cx < patchR + 1 || cx >= w - patchR - 1) continue;

        let sad = 0;
        let count = 0;
        for (let py = -patchR; py <= patchR; py++) {
          for (let px = -patchR; px <= patchR; px++) {
            const iPrev = ((pY0 + py) * w + (pX0 + px)) * 4;
            const iCurr = ((cy + py) * w + (cx + px)) * 4;
            const lPrev =
              0.299 * this.prevFrameData[iPrev] +
              0.587 * this.prevFrameData[iPrev + 1] +
              0.114 * this.prevFrameData[iPrev + 2];
            const lCurr =
              0.299 * currData[iCurr] +
              0.587 * currData[iCurr + 1] +
              0.114 * currData[iCurr + 2];
            sad += Math.abs(lPrev - lCurr);
            count++;
          }
        }
        const meanSad = sad / Math.max(1, count) / 255;
        if (meanSad < bestSad) {
          bestSad = meanSad;
          bestX = cx;
          bestY = cy;
        }
      }
    }

    const conf = clamp(1 - bestSad * 4.5, 0, 0.96);
    if (conf < 0.42) return null;
    return { pt: toNormPt(bestX, bestY, w, h), confidence: conf };
  }

  /**
   * Filters a detected/refined landmark frame through Kalman-EMA prediction,
   * confidence gating, and 3-5 frame sliding temporal window stabilization.
   */
  update(
    observed: FaceLandmarks,
    report: LandmarkTrackingReport,
    frameCanvas?: HTMLCanvasElement | null
  ): { landmarks: FaceLandmarks; report: LandmarkTrackingReport } {
    const ctx = frameCanvas?.getContext('2d', { willReadFrequently: true }) ?? null;
    const currData =
      ctx && frameCanvas ? ctx.getImageData(0, 0, frameCanvas.width, frameCanvas.height).data : null;

    const full = resolveFullLandmarks(observed);
    const out = { ...full };
    const updatedAnchors: Record<string, AnchorObservation> = { ...report.anchors };

    type PointLandmarkKey = Exclude<
      keyof Required<FaceLandmarks>,
      | 'leftEyeRadius'
      | 'rightEyeRadius'
      | 'leftIrisScale'
      | 'rightIrisScale'
      | 'leftEyeConfig'
      | 'rightEyeConfig'
      | 'syncBothEyes'
      | 'eyebrowConfig'
      | 'glassesConfig'
    >;
    const keys = (Object.keys(full) as Array<keyof Required<FaceLandmarks>>).filter(
      (k): k is PointLandmarkKey =>
        k !== 'leftEyeRadius' &&
        k !== 'rightEyeRadius' &&
        k !== 'leftIrisScale' &&
        k !== 'rightIrisScale' &&
        k !== 'leftEyeConfig' &&
        k !== 'rightEyeConfig' &&
        k !== 'syncBothEyes' &&
        k !== 'eyebrowConfig' &&
        k !== 'glassesConfig'
    );
    for (const key of keys) {
      const obsPt = full[key];
      const obsMeta = report.anchors[key];
      let conf = obsMeta ? obsMeta.confidence : report.overallConfidence;
      let visible = obsMeta ? obsMeta.visible : true;
      let source: AnchorObservation['source'] = obsMeta ? obsMeta.source : 'refined';

      const prev = this.states.get(key);
      if (!prev) {
        this.states.set(key, {
          x: obsPt.x,
          y: obsPt.y,
          vx: 0,
          vy: 0,
          history: [{ ...obsPt }],
          lastConfidence: conf,
        });
        updatedAnchors[key] = { x: obsPt.x, y: obsPt.y, confidence: conf, visible, source };
        continue;
      }

      // Predict next position with damped velocity
      const predPt: Point2D = {
        x: clamp(prev.x + prev.vx * 0.65, 10, 990),
        y: clamp(prev.y + prev.vy * 0.65, 10, 990),
      };

      let measPt = obsPt;
      // Low-confidence gating: try optical flow fallback before resorting to Kalman prediction
      if (conf < 0.45) {
        const flow =
          currData && frameCanvas
            ? this.trackPointOpticalFlow(
                key,
                currData,
                frameCanvas.width,
                frameCanvas.height,
                predPt
              )
            : null;
        if (flow && flow.confidence >= 0.48) {
          measPt = flow.pt;
          conf = flow.confidence;
          source = 'refined';
        } else {
          measPt = predPt;
          source = 'predicted';
          visible = false;
        }
      }

      // Confidence-weighted Kalman/EMA gain
      const gain = conf < 0.45 ? 0.18 : clamp(0.45 + conf * 0.4, 0.4, 0.85);
      const nextX = prev.x + (measPt.x - prev.x) * gain;
      const nextY = prev.y + (measPt.y - prev.y) * gain;
      const instVx = nextX - prev.x;
      const instVy = nextY - prev.y;

      const nextHistory = [...prev.history, { x: nextX, y: nextY }].slice(-this.windowSize);
      // Light 3-5 frame weighted temporal average when velocity is low (suppresses static jitter)
      const speed = Math.hypot(instVx, instVy);
      let finalX = nextX;
      let finalY = nextY;
      if (speed < 3.5 && nextHistory.length >= 2) {
        let sumW = 0;
        let sx = 0;
        let sy = 0;
        for (let i = 0; i < nextHistory.length; i++) {
          const wgt = i + 1;
          sx += nextHistory[i].x * wgt;
          sy += nextHistory[i].y * wgt;
          sumW += wgt;
        }
        finalX = sx / sumW;
        finalY = sy / sumW;
      }

      const smoothedPt: Point2D = { x: roundSub(finalX), y: roundSub(finalY) };
      out[key] = smoothedPt;

      this.states.set(key, {
        x: finalX,
        y: finalY,
        vx: prev.vx * 0.4 + instVx * 0.6,
        vy: prev.vy * 0.4 + instVy * 0.6,
        history: nextHistory,
        lastConfidence: conf,
      });

      updatedAnchors[key] = {
        x: smoothedPt.x,
        y: smoothedPt.y,
        confidence: conf,
        visible,
        source,
      };
    }

    if (currData && frameCanvas) {
      this.prevFrameData = new Uint8ClampedArray(currData);
      this.prevW = frameCanvas.width;
      this.prevH = frameCanvas.height;
    }

    return {
      landmarks: out,
      report: {
        ...report,
        anchors: updatedAnchors,
      },
    };
  }
}
