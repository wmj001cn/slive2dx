import { useEffect, useRef, useState } from 'react';
import {
  applySymmetricPupilPosition,
  clampEyeCustomConfig,
  clampEyeIrisScale,
  clampEyeNormalizedRadius,
  cloneLandmarks,
  computeEyeEllipse,
  computeEyeMaskBezier,
  type EyeMaskBezier,
  DEFAULT_EYE_RADIUS_NORM,
  getEyeCustomConfig,
  getEyeIrisScale,
  getEyeNormalizedRadius,
  getGlassesConfig,
  clampGlassesConfig,
  resolveFullLandmarks,
} from '../lib/anchorStorage';
import { EYE_GEOMETRY_RATIOS } from '../lib/ocularExpression';
import {
  derivePoseHandKeypoints21,
  solveTwoBoneArmIK,
} from '../lib/bodyRigEngine';
import type {
  ArmSkeletonState,
  BodyRigState,
  FaceLandmarks,
  GlassesFrameConfig,
  HandKeypoints21,
  Point2D,
  PupilSymmetryMode,
} from '../types';

export type AnchorOrganTab = 'mouth' | 'eyes' | 'eyebrows' | 'chin' | 'glasses' | 'body' | 'all';

export interface AnchorOverlayProps {
  landmarks: FaceLandmarks;
  zoom?: number;
  detailedLipAnchors?: boolean;
  eyeRigAnchors?: boolean;
  syncJawWithMouth?: boolean;
  syncBrowWithEyes?: boolean;
  onChange: (updated: FaceLandmarks) => void;
  editTarget?: 'face' | 'body';
  bodyRig?: BodyRigState | null;
  bodyDragMode?: 'setup' | 'ik';
  show21HandKeypoints?: boolean;
  onBodyRigChange?: (next: BodyRigState) => void;
  placingEyeStep?: 'idle' | 'left' | 'right';
  onPlaceEyeClick?: (side: 'left' | 'right', pt: Point2D) => void;
  pupilSymmetry?: PupilSymmetryMode;
  isolateGlasses?: boolean;
  glassesSymmetric?: boolean;
  activeOrganTab?: AnchorOrganTab;
  selectedAnchorKey?: string | null;
  onSelectAnchorKey?: (key: string | null) => void;
}

type LandmarkKey = Exclude<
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
type EyeGroupTarget = 'both' | 'left' | 'right';
type EyeMaskHandleKind = 'inner' | 'outer' | 'upperPeak' | 'lowerTrough';

function eyeMaskBezierToSvgPath(b: EyeMaskBezier): string {
  return `M ${b.inner.x.toFixed(1)} ${b.inner.y.toFixed(1)} C ${b.u1c1.x.toFixed(1)} ${b.u1c1.y.toFixed(1)}, ${b.u1c2.x.toFixed(1)} ${b.u1c2.y.toFixed(1)}, ${b.upperPeak.x.toFixed(1)} ${b.upperPeak.y.toFixed(1)} C ${b.u2c1.x.toFixed(1)} ${b.u2c1.y.toFixed(1)}, ${b.u2c2.x.toFixed(1)} ${b.u2c2.y.toFixed(1)}, ${b.outer.x.toFixed(1)} ${b.outer.y.toFixed(1)} C ${b.l1c1.x.toFixed(1)} ${b.l1c1.y.toFixed(1)}, ${b.l1c2.x.toFixed(1)} ${b.l1c2.y.toFixed(1)}, ${b.lowerTrough.x.toFixed(1)} ${b.lowerTrough.y.toFixed(1)} C ${b.l2c1.x.toFixed(1)} ${b.l2c1.y.toFixed(1)}, ${b.l2c2.x.toFixed(1)} ${b.l2c2.y.toFixed(1)}, ${b.inner.x.toFixed(1)} ${b.inner.y.toFixed(1)} Z`;
}

const MOUTH_GROUP_KEYS: LandmarkKey[] = [
  'mouthLeft',
  'mouthRight',
  'innerCornerLeft',
  'innerCornerRight',
  'upperLip',
  'lowerLip',
  'upperLipLeft',
  'upperLipRight',
  'lowerLipLeft',
  'lowerLipRight',
  'upperInnerLip',
  'lowerInnerLip',
  'mouthOpenCenter',
];

const LEFT_EYE_KEYS: LandmarkKey[] = [
  'leftEye',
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
];
const LEFT_BROW_KEYS: LandmarkKey[] = [
  'leftBrow',
  'leftBrowInner',
  'leftBrowPeak',
  'leftBrowTail',
];
const RIGHT_EYE_KEYS: LandmarkKey[] = [
  'rightEye',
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
];
const RIGHT_BROW_KEYS: LandmarkKey[] = [
  'rightBrow',
  'rightBrowInner',
  'rightBrowPeak',
  'rightBrowTail',
];

export function translateMouthAnchors(
  snapshot: FaceLandmarks,
  rawDx: number,
  rawDy: number,
  includeJaw: boolean
): FaceLandmarks {
  const keysToMove: LandmarkKey[] = includeJaw
    ? [...MOUTH_GROUP_KEYS, 'chinBottom']
    : MOUTH_GROUP_KEYS;

  let minDx = -Infinity;
  let maxDx = Infinity;
  let minDy = -Infinity;
  let maxDy = Infinity;

  for (const key of keysToMove) {
    const pt = snapshot[key];
    if (!pt) continue;
    minDx = Math.max(minDx, 10 - pt.x);
    maxDx = Math.min(maxDx, 990 - pt.x);
    minDy = Math.max(minDy, 10 - pt.y);
    maxDy = Math.min(maxDy, 990 - pt.y);
  }

  const dx = Math.round(Math.max(minDx, Math.min(maxDx, rawDx)) * 100) / 100;
  const dy = Math.round(Math.max(minDy, Math.min(maxDy, rawDy)) * 100) / 100;

  const base = cloneLandmarks(snapshot);
  for (const key of keysToMove) {
    const pt = snapshot[key];
    if (pt) {
      base[key] = { x: pt.x + dx, y: pt.y + dy };
    }
  }
  return base;
}

export function translateEyeAnchors(
  snapshot: FaceLandmarks,
  rawDx: number,
  rawDy: number,
  target: EyeGroupTarget,
  includeBrows: boolean
): FaceLandmarks {
  const full = resolveFullLandmarks(snapshot);
  const moveLeft = target === 'both' || target === 'left';
  const moveRight = target === 'both' || target === 'right';

  const keysToMove: LandmarkKey[] = [];
  if (moveLeft) {
    keysToMove.push(...LEFT_EYE_KEYS);
    if (includeBrows) keysToMove.push(...LEFT_BROW_KEYS);
  }
  if (moveRight) {
    keysToMove.push(...RIGHT_EYE_KEYS);
    if (includeBrows) keysToMove.push(...RIGHT_BROW_KEYS);
  }

  let minDx = -Infinity;
  let maxDx = Infinity;
  let minDy = -Infinity;
  let maxDy = Infinity;

  for (const key of keysToMove) {
    const pt = full[key];
    minDx = Math.max(minDx, 10 - pt.x);
    maxDx = Math.min(maxDx, 990 - pt.x);
    minDy = Math.max(minDy, 10 - pt.y);
    maxDy = Math.min(maxDy, 990 - pt.y);
  }

  const dx = Math.round(Math.max(minDx, Math.min(maxDx, rawDx)) * 100) / 100;
  const dy = Math.round(Math.max(minDy, Math.min(maxDy, rawDy)) * 100) / 100;

  const shift = (pt: Point2D): Point2D => ({
    x: Math.round((pt.x + dx) * 100) / 100,
    y: Math.round((pt.y + dy) * 100) / 100,
  });
  const base = cloneLandmarks(snapshot);

  for (const key of keysToMove) {
    const hadKey = Boolean(snapshot[key]);
    const isCore =
      key === 'leftEye' ||
      key === 'rightEye' ||
      key === 'leftEyeOuter' ||
      key === 'leftEyeTop' ||
      key === 'rightEyeOuter' ||
      key === 'rightEyeTop' ||
      key === 'leftBrow' ||
      key === 'rightBrow';
    if (hadKey || isCore) {
      base[key] = shift(full[key]);
    }
  }
  return base;
}

export function syncEyeCircleSubAnchors(
  next: FaceLandmarks,
  side: 'left' | 'right',
  center: Point2D,
  radiusNorm: number
): void {
  const clampedR = clampEyeNormalizedRadius(radiusNorm);
  const curIrisScale = getEyeIrisScale(next, side);
  const rPx = Math.round(clampedR * 1000 * 100) / 100;
  const irisRPx = Math.min(
    rPx * 0.92,
    Math.round(rPx * EYE_GEOMETRY_RATIOS.irisRatio * curIrisScale * 100) / 100
  );
  const clampC = (v: number) => Math.max(10, Math.min(990, Math.round(v * 100) / 100));

  if (side === 'left') {
    next.leftEye = { x: clampC(center.x), y: clampC(center.y) };
    next.leftEyeRadius = clampedR;
    next.leftEyeOuter = { x: clampC(center.x - rPx), y: clampC(center.y) };
    next.leftEyeInner = { x: clampC(center.x + rPx), y: clampC(center.y) };
    next.leftEyeTop = { x: clampC(center.x), y: clampC(center.y - rPx * 0.72) };
    next.leftEyeBottom = { x: clampC(center.x), y: clampC(center.y + rPx * 0.72) };
    next.leftIrisLeft = { x: clampC(center.x - irisRPx), y: clampC(center.y) };
    next.leftIrisRight = { x: clampC(center.x + irisRPx), y: clampC(center.y) };
    next.leftIrisTop = { x: clampC(center.x), y: clampC(center.y - irisRPx) };
    next.leftIrisBottom = { x: clampC(center.x), y: clampC(center.y + irisRPx) };
    delete next.leftUpperLidQ1;
    delete next.leftUpperLidQ2;
    delete next.leftLowerLidQ1;
    delete next.leftLowerLidQ2;
  } else {
    next.rightEye = { x: clampC(center.x), y: clampC(center.y) };
    next.rightEyeRadius = clampedR;
    next.rightEyeInner = { x: clampC(center.x - rPx), y: clampC(center.y) };
    next.rightEyeOuter = { x: clampC(center.x + rPx), y: clampC(center.y) };
    next.rightEyeTop = { x: clampC(center.x), y: clampC(center.y - rPx * 0.72) };
    next.rightEyeBottom = { x: clampC(center.x), y: clampC(center.y + rPx * 0.72) };
    next.rightIrisLeft = { x: clampC(center.x - irisRPx), y: clampC(center.y) };
    next.rightIrisRight = { x: clampC(center.x + irisRPx), y: clampC(center.y) };
    next.rightIrisTop = { x: clampC(center.x), y: clampC(center.y - irisRPx) };
    next.rightIrisBottom = { x: clampC(center.x), y: clampC(center.y + irisRPx) };
    delete next.rightUpperLidQ1;
    delete next.rightUpperLidQ2;
    delete next.rightLowerLidQ1;
    delete next.rightLowerLidQ2;
  }
}

export function placeEyeAnchor(
  snapshot: FaceLandmarks,
  side: 'left' | 'right',
  pt: Point2D,
  radiusNorm = DEFAULT_EYE_RADIUS_NORM
): FaceLandmarks {
  const next = cloneLandmarks(snapshot);
  syncEyeCircleSubAnchors(next, side, pt, radiusNorm);
  return next;
}

export function scaleEyeAnchors(
  snapshot: FaceLandmarks,
  scaleFactor: number,
  target: EyeGroupTarget
): FaceLandmarks {
  const full = resolveFullLandmarks(snapshot);
  const scaleLeft = target === 'both' || target === 'left';
  const scaleRight = target === 'both' || target === 'right';

  const scalePtAround = (center: Point2D, pt: Point2D, minDist: number, maxDist: number): Point2D => {
    const dx = pt.x - center.x;
    const dy = pt.y - center.y;
    const currentDist = Math.hypot(dx, dy);
    if (currentDist < 0.5) return { ...pt };
    const nextDist = Math.max(minDist, Math.min(maxDist, currentDist * scaleFactor));
    const ratio = nextDist / currentDist;
    return {
      x: Math.max(10, Math.min(990, Math.round((center.x + dx * ratio) * 100) / 100)),
      y: Math.max(10, Math.min(990, Math.round((center.y + dy * ratio) * 100) / 100)),
    };
  };

  const base = cloneLandmarks(snapshot);
  if (scaleLeft) {
    base.leftEyeRadius = clampEyeNormalizedRadius(getEyeNormalizedRadius(snapshot, 'left') * scaleFactor);
    base.leftEyeOuter = scalePtAround(full.leftEye, full.leftEyeOuter, 6, 160);
    base.leftEyeTop = scalePtAround(full.leftEye, full.leftEyeTop, 4, 140);
    if (snapshot.leftEyeInner) base.leftEyeInner = scalePtAround(full.leftEye, full.leftEyeInner, 6, 160);
    if (snapshot.leftEyeBottom) base.leftEyeBottom = scalePtAround(full.leftEye, full.leftEyeBottom, 4, 140);
    if (snapshot.leftIrisTop) base.leftIrisTop = scalePtAround(full.leftEye, full.leftIrisTop, 3, 90);
    if (snapshot.leftIrisBottom) base.leftIrisBottom = scalePtAround(full.leftEye, full.leftIrisBottom, 3, 90);
    if (snapshot.leftIrisLeft) base.leftIrisLeft = scalePtAround(full.leftEye, full.leftIrisLeft, 3, 90);
    if (snapshot.leftIrisRight) base.leftIrisRight = scalePtAround(full.leftEye, full.leftIrisRight, 3, 90);
  }
  if (scaleRight) {
    base.rightEyeRadius = clampEyeNormalizedRadius(getEyeNormalizedRadius(snapshot, 'right') * scaleFactor);
    base.rightEyeOuter = scalePtAround(full.rightEye, full.rightEyeOuter, 6, 160);
    base.rightEyeTop = scalePtAround(full.rightEye, full.rightEyeTop, 4, 140);
    if (snapshot.rightEyeInner) base.rightEyeInner = scalePtAround(full.rightEye, full.rightEyeInner, 6, 160);
    if (snapshot.rightEyeBottom) base.rightEyeBottom = scalePtAround(full.rightEye, full.rightEyeBottom, 4, 140);
    if (snapshot.rightIrisTop) base.rightIrisTop = scalePtAround(full.rightEye, full.rightIrisTop, 3, 90);
    if (snapshot.rightIrisBottom) base.rightIrisBottom = scalePtAround(full.rightEye, full.rightIrisBottom, 3, 90);
    if (snapshot.rightIrisLeft) base.rightIrisLeft = scalePtAround(full.rightEye, full.rightIrisLeft, 3, 90);
    if (snapshot.rightIrisRight) base.rightIrisRight = scalePtAround(full.rightEye, full.rightIrisRight, 3, 90);
  }
  return base;
}

export function setIrisScaleAnchors(
  snapshot: FaceLandmarks,
  targetScale: number,
  target: EyeGroupTarget
): FaceLandmarks {
  const nextScale = clampEyeIrisScale(targetScale);
  const base = cloneLandmarks(snapshot);
  const clampC = (v: number) => Math.max(10, Math.min(990, Math.round(v * 100) / 100));

  const applySide = (side: 'left' | 'right') => {
    const center = side === 'left' ? base.leftEye : base.rightEye;
    const rPx = getEyeNormalizedRadius(base, side) * 1000;
    const irisRPx = Math.max(
      1.5,
      Math.min(rPx * 0.92, rPx * EYE_GEOMETRY_RATIOS.irisRatio * nextScale)
    );
    if (side === 'left') {
      base.leftIrisScale = nextScale;
      base.leftIrisLeft = { x: clampC(center.x - irisRPx), y: clampC(center.y) };
      base.leftIrisRight = { x: clampC(center.x + irisRPx), y: clampC(center.y) };
      base.leftIrisTop = { x: clampC(center.x), y: clampC(center.y - irisRPx) };
      base.leftIrisBottom = { x: clampC(center.x), y: clampC(center.y + irisRPx) };
    } else {
      base.rightIrisScale = nextScale;
      base.rightIrisLeft = { x: clampC(center.x - irisRPx), y: clampC(center.y) };
      base.rightIrisRight = { x: clampC(center.x + irisRPx), y: clampC(center.y) };
      base.rightIrisTop = { x: clampC(center.x), y: clampC(center.y - irisRPx) };
      base.rightIrisBottom = { x: clampC(center.x), y: clampC(center.y + irisRPx) };
    }
  };

  if (target === 'both' || target === 'left') applySide('left');
  if (target === 'both' || target === 'right') applySide('right');
  return base;
}

export function scaleIrisAnchors(
  snapshot: FaceLandmarks,
  scaleFactor: number,
  target: EyeGroupTarget
): FaceLandmarks {
  let out = cloneLandmarks(snapshot);
  if (target === 'both' || target === 'left') {
    out = setIrisScaleAnchors(out, getEyeIrisScale(out, 'left') * scaleFactor, 'left');
  }
  if (target === 'both' || target === 'right') {
    out = setIrisScaleAnchors(out, getEyeIrisScale(out, 'right') * scaleFactor, 'right');
  }
  return out;
}

function normalizeAngleDelta(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a <= -Math.PI) a += Math.PI * 2;
  return a;
}

function rotatePointAround(
  pt: Point2D,
  center: Point2D,
  cosA: number,
  sinA: number
): Point2D {
  const dx = pt.x - center.x;
  const dy = pt.y - center.y;
  return {
    x: Math.max(
      10,
      Math.min(990, Math.round((center.x + dx * cosA - dy * sinA) * 100) / 100)
    ),
    y: Math.max(
      10,
      Math.min(990, Math.round((center.y + dx * sinA + dy * cosA) * 100) / 100)
    ),
  };
}

export function getMouthRotationCenter(snapshot: FaceLandmarks): Point2D {
  return {
    x: (snapshot.mouthLeft.x + snapshot.mouthRight.x) * 0.5,
    y: (snapshot.upperLip.y + snapshot.lowerLip.y) * 0.5,
  };
}

export function rotateMouthAnchors(
  snapshot: FaceLandmarks,
  angleRad: number,
  includeJaw: boolean,
  pivot?: Point2D
): FaceLandmarks {
  if (!Number.isFinite(angleRad) || Math.abs(angleRad) < 1e-6) {
    return cloneLandmarks(snapshot);
  }
  const center = pivot ?? getMouthRotationCenter(snapshot);
  const cosA = Math.cos(angleRad);
  const sinA = Math.sin(angleRad);
  const keysToRotate: LandmarkKey[] = includeJaw
    ? [...MOUTH_GROUP_KEYS, 'chinBottom']
    : MOUTH_GROUP_KEYS;

  const base = cloneLandmarks(snapshot);
  for (const key of keysToRotate) {
    const pt = snapshot[key];
    if (pt) {
      base[key] = rotatePointAround(pt, center, cosA, sinA);
    }
  }
  return base;
}

export function scaleMouthAnchors(
  snapshot: FaceLandmarks,
  scaleFactor: number,
  includeJaw: boolean
): FaceLandmarks {
  const center = getMouthRotationCenter(snapshot);
  const keysToScale: LandmarkKey[] = includeJaw
    ? [...MOUTH_GROUP_KEYS, 'chinBottom']
    : MOUTH_GROUP_KEYS;
  const base = cloneLandmarks(snapshot);
  for (const key of keysToScale) {
    const pt = snapshot[key];
    if (!pt) continue;
    const dx = pt.x - center.x;
    const dy = pt.y - center.y;
    base[key] = {
      x: Math.max(10, Math.min(990, Math.round((center.x + dx * scaleFactor) * 100) / 100)),
      y: Math.max(10, Math.min(990, Math.round((center.y + dy * scaleFactor) * 100) / 100)),
    };
  }
  // Clear inner-lip derived points so lip cavity/contours cleanly re-derive from scaled outer anchors
  delete base.innerCornerLeft;
  delete base.innerCornerRight;
  delete base.upperInnerLip;
  delete base.lowerInnerLip;
  delete base.mouthOpenCenter;
  return base;
}

export function getEyeRotationCenter(
  snapshot: FaceLandmarks,
  target: EyeGroupTarget
): Point2D {
  if (target === 'left') return { ...snapshot.leftEye };
  if (target === 'right') return { ...snapshot.rightEye };
  return {
    x: (snapshot.leftEye.x + snapshot.rightEye.x) * 0.5,
    y: (snapshot.leftEye.y + snapshot.rightEye.y) * 0.5,
  };
}

export function rotateEyeAnchors(
  snapshot: FaceLandmarks,
  angleRad: number,
  target: EyeGroupTarget,
  includeBrows: boolean,
  pivot?: Point2D
): FaceLandmarks {
  if (!Number.isFinite(angleRad) || Math.abs(angleRad) < 1e-6) {
    return cloneLandmarks(snapshot);
  }
  const full = resolveFullLandmarks(snapshot);
  const center = pivot ?? getEyeRotationCenter(snapshot, target);
  const cosA = Math.cos(angleRad);
  const sinA = Math.sin(angleRad);
  const moveLeft = target === 'both' || target === 'left';
  const moveRight = target === 'both' || target === 'right';

  const keysToRotate: LandmarkKey[] = [];
  if (moveLeft) {
    keysToRotate.push(...LEFT_EYE_KEYS);
    if (includeBrows) keysToRotate.push(...LEFT_BROW_KEYS);
  }
  if (moveRight) {
    keysToRotate.push(...RIGHT_EYE_KEYS);
    if (includeBrows) keysToRotate.push(...RIGHT_BROW_KEYS);
  }

  const base = cloneLandmarks(snapshot);
  for (const key of keysToRotate) {
    const hadKey = Boolean(snapshot[key]);
    const isCore =
      key === 'leftEye' ||
      key === 'rightEye' ||
      key === 'leftEyeOuter' ||
      key === 'leftEyeTop' ||
      key === 'rightEyeOuter' ||
      key === 'rightEyeTop' ||
      (includeBrows &&
        (key === 'leftBrow' ||
          key === 'leftBrowInner' ||
          key === 'leftBrowPeak' ||
          key === 'leftBrowTail' ||
          key === 'rightBrow' ||
          key === 'rightBrowInner' ||
          key === 'rightBrowPeak' ||
          key === 'rightBrowTail'));
    if (hadKey || isCore) {
      base[key] = rotatePointAround(full[key], center, cosA, sinA);
    }
  }
  return base;
}

export interface AnchorMetaItem {
  key: LandmarkKey;
  label: string;
  zh: string;
  color: string;
  sub?: boolean;
  group: 'eye' | 'eyeRig' | 'mouth' | 'mouthSub';
  organ: 'mouth' | 'eyes' | 'eyebrows' | 'chin';
}

export const ANCHOR_META: AnchorMetaItem[] = [
  { key: 'leftEye', label: 'L Eye', zh: '左眼球中心', color: '#a855f7', group: 'eye', organ: 'eyes' },
  { key: 'leftEyeOuter', label: 'L-W', zh: '左外眼角', color: '#22d3ee', sub: true, group: 'eyeRig', organ: 'eyes' },
  { key: 'leftEyeTop', label: 'L-H', zh: '左上眼睑', color: '#22d3ee', sub: true, group: 'eyeRig', organ: 'eyes' },
  { key: 'leftBrow', label: 'L Brow', zh: '左眉主峰', color: '#818cf8', sub: true, group: 'eyeRig', organ: 'eyebrows' },
  { key: 'rightEye', label: 'R Eye', zh: '右眼球中心', color: '#a855f7', group: 'eye', organ: 'eyes' },
  { key: 'rightEyeOuter', label: 'R-W', zh: '右外眼角', color: '#22d3ee', sub: true, group: 'eyeRig', organ: 'eyes' },
  { key: 'rightEyeTop', label: 'R-H', zh: '右上眼睑', color: '#22d3ee', sub: true, group: 'eyeRig', organ: 'eyes' },
  { key: 'rightBrow', label: 'R Brow', zh: '右眉主峰', color: '#818cf8', sub: true, group: 'eyeRig', organ: 'eyebrows' },
  { key: 'mouthLeft', label: 'M Left', zh: '左嘴角', color: '#fbbf24', group: 'mouth', organ: 'mouth' },
  { key: 'upperLipLeft', label: 'UL-L', zh: '左上唇', color: '#2dd4bf', sub: true, group: 'mouthSub', organ: 'mouth' },
  { key: 'upperLip', label: 'Upper', zh: '上唇中点', color: '#34d399', group: 'mouth', organ: 'mouth' },
  { key: 'upperLipRight', label: 'UL-R', zh: '右上唇', color: '#2dd4bf', sub: true, group: 'mouthSub', organ: 'mouth' },
  { key: 'mouthRight', label: 'M Right', zh: '右嘴角', color: '#fbbf24', group: 'mouth', organ: 'mouth' },
  { key: 'lowerLipRight', label: 'LL-R', zh: '右下唇', color: '#f472b6', sub: true, group: 'mouthSub', organ: 'mouth' },
  { key: 'lowerLip', label: 'Lower', zh: '下唇中点', color: '#fb7185', group: 'mouth', organ: 'mouth' },
  { key: 'lowerLipLeft', label: 'LL-L', zh: '左下唇', color: '#f472b6', sub: true, group: 'mouthSub', organ: 'mouth' },
  { key: 'chinBottom', label: 'Jaw', zh: '下巴底端', color: '#a78bfa', group: 'mouth', organ: 'chin' },
];

/**
 * Generates a smooth closed Catmull-Rom -> Cubic Bezier SVG path through ordered points.
 */
function buildSmoothClosedPath(pts: Point2D[]): string {
  const n = pts.length;
  if (n < 3) return '';
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  const tension = 0.22;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];

    const c1x = p1.x + (p2.x - p0.x) * tension;
    const c1y = p1.y + (p2.y - p0.y) * tension;
    const c2x = p2.x - (p3.x - p1.x) * tension;
    const c2y = p2.y - (p3.y - p1.y) * tension;

    d += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d + ' Z';
}

type BodyDragHandle =
  | { kind: 'torso'; key: 'neck' | 'chestCenter' | 'pelvis' }
  | {
      kind: 'arm';
      side: 'leftArm' | 'rightArm';
      joint: 'shoulder' | 'elbow' | 'wrist' | 'palmCenter';
    }
  | { kind: 'ik'; side: 'left' | 'right' };

export function AnchorOverlay({
  landmarks,
  zoom = 1,
  detailedLipAnchors = false,
  eyeRigAnchors = true,
  syncJawWithMouth = true,
  syncBrowWithEyes = true,
  onChange,
  editTarget = 'face',
  bodyRig = null,
  bodyDragMode = 'ik',
  show21HandKeypoints = true,
  onBodyRigChange,
  placingEyeStep = 'idle',
  onPlaceEyeClick,
  pupilSymmetry = 'parallel',
  isolateGlasses = false,
  glassesSymmetric = true,
  activeOrganTab = 'mouth',
  selectedAnchorKey = null,
  onSelectAnchorKey,
}: AnchorOverlayProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [draggingKey, setDraggingKey] = useState<LandmarkKey | null>(null);
  const [hoveredKey, setHoveredKey] = useState<LandmarkKey | null>(null);
  const [draggingMouthGroup, setDraggingMouthGroup] = useState(false);
  const [hoveredMouthGroup, setHoveredMouthGroup] = useState(false);
  const [draggingEyeGroup, setDraggingEyeGroup] = useState<EyeGroupTarget | null>(null);
  const [hoveredEyeGroup, setHoveredEyeGroup] = useState<EyeGroupTarget | null>(null);
  const [resizingEye, setResizingEye] = useState<'left' | 'right' | null>(null);
  const [hoveredEyeResize, setHoveredEyeResize] = useState<'left' | 'right' | null>(null);
  const [eyeResizeHud, setEyeResizeHud] = useState<{
    cx: number;
    cy: number;
    r: number;
    pct: number;
  } | null>(null);
  const [resizingIris, setResizingIris] = useState<'left' | 'right' | null>(null);
  const [hoveredIrisResize, setHoveredIrisResize] = useState<'left' | 'right' | null>(null);
  const [irisResizeHud, setIrisResizeHud] = useState<{
    cx: number;
    cy: number;
    irisR: number;
    pct: number;
  } | null>(null);
  const [rotatingMouth, setRotatingMouth] = useState(false);
  const [hoveredMouthRotate, setHoveredMouthRotate] = useState(false);
  const [rotatingEye, setRotatingEye] = useState<EyeGroupTarget | null>(null);
  const [hoveredEyeRotate, setHoveredEyeRotate] = useState<EyeGroupTarget | null>(null);
  const [rotationHud, setRotationHud] = useState<{
    pivot: Point2D;
    handlePt: Point2D;
    deg: number;
    color: string;
  } | null>(null);
  const [draggingBodyHandle, setDraggingBodyHandle] = useState<BodyDragHandle | null>(null);
  const [hoveredBodyLabel, setHoveredBodyLabel] = useState<string | null>(null);
  const [draggingPupil, setDraggingPupil] = useState<'left' | 'right' | null>(null);
  const [hoveredPupil, setHoveredPupil] = useState<'left' | 'right' | null>(null);
  const [draggingMaskHandle, setDraggingMaskHandle] = useState<{
    side: 'left' | 'right';
    handle: EyeMaskHandleKind;
  } | null>(null);
  const [hoveredMaskHandle, setHoveredMaskHandle] = useState<{
    side: 'left' | 'right';
    handle: EyeMaskHandleKind;
  } | null>(null);
  const [draggingGlassesHandle, setDraggingGlassesHandle] = useState<{
    side: 'left' | 'right';
    kind: 'center' | 'width' | 'height' | 'rim';
  } | null>(null);
  const [hoveredGlassesHandle, setHoveredGlassesHandle] = useState<{
    side: 'left' | 'right';
    kind: 'center' | 'width' | 'height' | 'rim';
  } | null>(null);
  const [glassesHud, setGlassesHud] = useState<{
    x: number;
    y: number;
    title: string;
    detail: string;
  } | null>(null);

  type ActiveDrag =
    | { kind: 'key'; key: LandmarkKey; pointerId: number }
    | { kind: 'mouth'; pointerId: number; startPt: Point2D; snapshot: FaceLandmarks }
    | {
        kind: 'dragGlasses';
        side: 'left' | 'right';
        pointerId: number;
        startPt: Point2D;
        snapshot: FaceLandmarks;
      }
    | {
        kind: 'resizeGlassesWidth';
        side: 'left' | 'right';
        pointerId: number;
        center: Point2D;
        startRx: number;
        startPt: Point2D;
        snapshot: FaceLandmarks;
      }
    | {
        kind: 'resizeGlassesHeight';
        side: 'left' | 'right';
        pointerId: number;
        center: Point2D;
        startRy: number;
        startPt: Point2D;
        snapshot: FaceLandmarks;
      }
    | {
        kind: 'resizeGlassesRim';
        side: 'left' | 'right';
        pointerId: number;
        center: Point2D;
        lensRy: number;
        startRim: number;
        startPt: Point2D;
        snapshot: FaceLandmarks;
      }
    | {
        kind: 'eye';
        target: EyeGroupTarget;
        pointerId: number;
        startPt: Point2D;
        snapshot: FaceLandmarks;
      }
    | {
        kind: 'resizeEye';
        side: 'left' | 'right';
        pointerId: number;
        center: Point2D;
        snapshot: FaceLandmarks;
      }
    | {
        kind: 'resizeIris';
        side: 'left' | 'right';
        pointerId: number;
        center: Point2D;
        orbitR: number;
        snapshot: FaceLandmarks;
      }
    | {
        kind: 'dragPupil';
        side: 'left' | 'right';
        pointerId: number;
        center: Point2D;
        maxOffset: number;
        snapshot: FaceLandmarks;
      }
    | {
        kind: 'dragMask';
        side: 'left' | 'right';
        handle: EyeMaskHandleKind;
        pointerId: number;
        center: Point2D;
        orbitR: number;
        snapshot: FaceLandmarks;
      }
    | {
        kind: 'rotateMouth';
        pointerId: number;
        pivot: Point2D;
        lastAngle: number;
        accumulatedDelta: number;
        snapshot: FaceLandmarks;
      }
    | {
        kind: 'rotateEye';
        target: EyeGroupTarget;
        pointerId: number;
        pivot: Point2D;
        lastAngle: number;
        accumulatedDelta: number;
        snapshot: FaceLandmarks;
      }
    | { kind: 'body'; handle: BodyDragHandle; pointerId: number };

  const activeDragRef = useRef<ActiveDrag | null>(null);
  const latestPropsRef = useRef({
    landmarks,
    detailedLipAnchors,
    syncJawWithMouth,
    syncBrowWithEyes,
    onChange,
    bodyRig,
    onBodyRigChange,
    pupilSymmetry,
    glassesSymmetric,
  });
  latestPropsRef.current = {
    landmarks,
    detailedLipAnchors,
    syncJawWithMouth,
    syncBrowWithEyes,
    onChange,
    bodyRig,
    onBodyRigChange,
    pupilSymmetry,
    glassesSymmetric,
  };

  const full = resolveFullLandmarks(landmarks);

  // Keep handles crisp & compact when zoomed in for precise placement
  const invScale = 1 / Math.max(1, Math.pow(zoom, 0.72));

  const clampPoint = (clientX: number, clientY: number): Point2D | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const rawX = ((clientX - rect.left) / rect.width) * 1000;
    const rawY = ((clientY - rect.top) / rect.height) * 1000;
    if (!Number.isFinite(rawX) || !Number.isFinite(rawY)) return null;
    const x = Math.max(10, Math.min(990, rawX));
    const y = Math.max(10, Math.min(990, rawY));
    return { x: Math.round(x), y: Math.round(y) };
  };

  const captureSvgPointer = (pointerId: number) => {
    try {
      svgRef.current?.setPointerCapture(pointerId);
    } catch {
      // Ignore capture errors on synthetic/unmounted pointers; window listeners still track drag
    }
  };

  const releaseSvgPointer = (pointerId: number) => {
    try {
      if (svgRef.current?.hasPointerCapture?.(pointerId)) {
        svgRef.current.releasePointerCapture(pointerId);
      }
    } catch {
      // Ignore release errors
    }
  };

  const applySingleLandmarkEdit = (key: LandmarkKey, pt: Point2D) => {
    const { landmarks: curLm, detailedLipAnchors: showDetailedLips, onChange: emit } =
      latestPropsRef.current;
    const curFull = resolveFullLandmarks(curLm);
    const next = cloneLandmarks(curLm);
    next[key] = pt;

    const isMainMouthAnchor =
      key === 'mouthLeft' ||
      key === 'mouthRight' ||
      key === 'upperLip' ||
      key === 'lowerLip';

    if (isMainMouthAnchor) {
      // Clear inner-lip derived points so lip cavity/contours never lag behind edited outer anchors
      delete next.innerCornerLeft;
      delete next.innerCornerRight;
      delete next.upperInnerLip;
      delete next.lowerInnerLip;
      delete next.mouthOpenCenter;
      if (!showDetailedLips) {
        // Clear hidden sub-anchors so PCHIP contour immediately re-derives from main anchors
        delete next.upperLipLeft;
        delete next.upperLipRight;
        delete next.lowerLipLeft;
        delete next.lowerLipRight;
      } else {
        next.upperLipLeft = next.upperLipLeft ?? curFull.upperLipLeft;
        next.upperLipRight = next.upperLipRight ?? curFull.upperLipRight;
        next.lowerLipLeft = next.lowerLipLeft ?? curFull.lowerLipLeft;
        next.lowerLipRight = next.lowerLipRight ?? curFull.lowerLipRight;
      }
    } else if (key === 'leftEyeOuter' || key === 'leftEyeTop') {
      next.leftEyeOuter = key === 'leftEyeOuter' ? pt : curFull.leftEyeOuter;
      next.leftEyeTop = key === 'leftEyeTop' ? pt : curFull.leftEyeTop;
      // Clear asymmetric inner/bottom lid points so computeEyeEllipse follows L-W / L-H 1:1
      delete next.leftEyeInner;
      delete next.leftEyeBottom;
      delete next.leftUpperLidQ1;
      delete next.leftUpperLidQ2;
      delete next.leftLowerLidQ1;
      delete next.leftLowerLidQ2;
    } else if (key === 'rightEyeOuter' || key === 'rightEyeTop') {
      next.rightEyeOuter = key === 'rightEyeOuter' ? pt : curFull.rightEyeOuter;
      next.rightEyeTop = key === 'rightEyeTop' ? pt : curFull.rightEyeTop;
      delete next.rightEyeInner;
      delete next.rightEyeBottom;
      delete next.rightUpperLidQ1;
      delete next.rightUpperLidQ2;
      delete next.rightLowerLidQ1;
      delete next.rightLowerLidQ2;
    } else if (key === 'leftBrow') {
      const dx = pt.x - curFull.leftBrow.x;
      const dy = pt.y - curFull.leftBrow.y;
      const shiftBrow = (src: Point2D): Point2D => ({
        x: Math.max(10, Math.min(990, Math.round((src.x + dx) * 100) / 100)),
        y: Math.max(10, Math.min(990, Math.round((src.y + dy) * 100) / 100)),
      });
      next.leftBrow = pt;
      if (next.leftBrowPeak) next.leftBrowPeak = shiftBrow(curFull.leftBrowPeak);
      if (next.leftBrowInner) next.leftBrowInner = shiftBrow(curFull.leftBrowInner);
      if (next.leftBrowTail) next.leftBrowTail = shiftBrow(curFull.leftBrowTail);
    } else if (key === 'rightBrow') {
      const dx = pt.x - curFull.rightBrow.x;
      const dy = pt.y - curFull.rightBrow.y;
      const shiftBrow = (src: Point2D): Point2D => ({
        x: Math.max(10, Math.min(990, Math.round((src.x + dx) * 100) / 100)),
        y: Math.max(10, Math.min(990, Math.round((src.y + dy) * 100) / 100)),
      });
      next.rightBrow = pt;
      if (next.rightBrowPeak) next.rightBrowPeak = shiftBrow(curFull.rightBrowPeak);
      if (next.rightBrowInner) next.rightBrowInner = shiftBrow(curFull.rightBrowInner);
      if (next.rightBrowTail) next.rightBrowTail = shiftBrow(curFull.rightBrowTail);
    }

    emit(next);
  };

  useEffect(() => {
    const clearDragState = () => {
      const active = activeDragRef.current;
      if (!active) return;
      releaseSvgPointer(active.pointerId);
      activeDragRef.current = null;
      setDraggingKey(null);
      setDraggingMouthGroup(false);
      setDraggingEyeGroup(null);
      setResizingEye(null);
      setEyeResizeHud(null);
      setResizingIris(null);
      setIrisResizeHud(null);
      setRotatingMouth(false);
      setRotatingEye(null);
      setRotationHud(null);
      setDraggingBodyHandle(null);
      setDraggingPupil(null);
      setDraggingMaskHandle(null);
      setDraggingGlassesHandle(null);
      setGlassesHud(null);
    };

    const onWindowPointerMove = (e: PointerEvent) => {
      const drag = activeDragRef.current;
      if (!drag || e.pointerId !== drag.pointerId) return;
      const pt = clampPoint(e.clientX, e.clientY);
      if (!pt) return;

      const {
        syncJawWithMouth: includeJaw,
        syncBrowWithEyes: includeBrows,
        onChange: emitLandmarks,
        bodyRig: curBodyRig,
        onBodyRigChange: emitBodyRig,
        pupilSymmetry: curPupilSymmetry,
      } = latestPropsRef.current;

      if (drag.kind === 'body') {
        if (!curBodyRig || !emitBodyRig) return;
        const handle = drag.handle;

        if (handle.kind === 'ik') {
          const sideKey = handle.side === 'left' ? 'leftArm' : 'rightArm';
          const curArm = curBodyRig.anchors[sideKey];
          const nextTargets = {
            ...(curBodyRig.ikTargets ?? {}),
            ...(handle.side === 'left' ? { leftWrist: pt } : { rightWrist: pt }),
          };
          emitBodyRig({
            ...curBodyRig,
            detected: true,
            hasVisibleArms: true,
            anchors: {
              ...curBodyRig.anchors,
              [sideKey]: {
                ...curArm,
                visible: true,
                confidence: Math.max(0.75, curArm.confidence),
              },
            },
            ikTargets: nextTargets,
          });
          return;
        }

        if (handle.kind === 'torso') {
          emitBodyRig({
            ...curBodyRig,
            source: 'manual',
            anchors: {
              ...curBodyRig.anchors,
              [handle.key]: pt,
            },
          });
          return;
        }

        const sideKey = handle.side;
        const curArm = curBodyRig.anchors[sideKey];
        const nextArm: ArmSkeletonState = {
          ...curArm,
          visible: true,
          confidence: Math.max(0.75, curArm.confidence),
          [handle.joint]: pt,
        };
        if (handle.joint !== 'palmCenter') {
          const elbow = handle.joint === 'elbow' ? pt : nextArm.elbow;
          const wrist = handle.joint === 'wrist' ? pt : nextArm.wrist;
          const handR = nextArm.handRadius ?? 28;
          const fLen = Math.max(12, Math.hypot(wrist.x - elbow.x, wrist.y - elbow.y));
          nextArm.palmCenter = {
            x: Math.max(10, Math.min(990, Math.round(wrist.x + ((wrist.x - elbow.x) / fLen) * handR * 0.72))),
            y: Math.max(10, Math.min(990, Math.round(wrist.y + ((wrist.y - elbow.y) / fLen) * handR * 0.72))),
          };
          nextArm.handKeypoints = derivePoseHandKeypoints21(
            wrist,
            elbow,
            sideKey === 'leftArm',
            nextArm.poseClass,
            nextArm.fingerCurls,
            handR
          );
        }

        const nextIkTargets = curBodyRig.ikTargets ? { ...curBodyRig.ikTargets } : undefined;
        if (nextIkTargets && handle.joint !== 'shoulder') {
          if (sideKey === 'leftArm') delete nextIkTargets.leftWrist;
          else delete nextIkTargets.rightWrist;
        }
        const hasRemainingIk =
          nextIkTargets && (nextIkTargets.leftWrist || nextIkTargets.rightWrist);

        emitBodyRig({
          ...curBodyRig,
          source: 'manual',
          detected: true,
          hasVisibleArms: true,
          ikTargets: hasRemainingIk ? nextIkTargets : undefined,
          anchors: {
            ...curBodyRig.anchors,
            [sideKey]: nextArm,
          },
        });
        return;
      }

      if (drag.kind === 'dragGlasses') {
        const dx = pt.x - drag.startPt.x;
        const dy = pt.y - drag.startPt.y;
        const next = cloneLandmarks(drag.snapshot);
        const curGlasses = getGlassesConfig(next);
        const updatedGlasses = { ...curGlasses, enabled: true };
        const snapGlasses = drag.snapshot.glassesConfig ?? curGlasses;
        if (latestPropsRef.current.glassesSymmetric) {
          updatedGlasses.left = {
            ...curGlasses.left,
            cx: Math.max(20, Math.min(980, Math.round(snapGlasses.left.cx + dx))),
            cy: Math.max(20, Math.min(980, Math.round(snapGlasses.left.cy + dy))),
          };
          updatedGlasses.right = {
            ...curGlasses.right,
            cx: Math.max(20, Math.min(980, Math.round(snapGlasses.right.cx + dx))),
            cy: Math.max(20, Math.min(980, Math.round(snapGlasses.right.cy + dy))),
          };
        } else if (drag.side === 'left') {
          updatedGlasses.left = {
            ...curGlasses.left,
            cx: Math.max(20, Math.min(980, Math.round(snapGlasses.left.cx + dx))),
            cy: Math.max(20, Math.min(980, Math.round(snapGlasses.left.cy + dy))),
          };
        } else if (drag.side === 'right') {
          updatedGlasses.right = {
            ...curGlasses.right,
            cx: Math.max(20, Math.min(980, Math.round(snapGlasses.right.cx + dx))),
            cy: Math.max(20, Math.min(980, Math.round(snapGlasses.right.cy + dy))),
          };
        }
        next.glassesConfig = clampGlassesConfig(updatedGlasses, next);
        setGlassesHud({
          x: pt.x,
          y: pt.y - 25 * invScale,
          title: drag.side === 'left' ? 'L Center (左镜片中心)' : 'R Center (右镜片中心)',
          detail: `X: ${Math.round(drag.side === 'left' ? updatedGlasses.left.cx : updatedGlasses.right.cx)} | Y: ${Math.round(drag.side === 'left' ? updatedGlasses.left.cy : updatedGlasses.right.cy)}`,
        });
        emitLandmarks(next);
        return;
      }

      if (drag.kind === 'resizeGlassesWidth') {
        const snapLens = drag.side === 'left' ? drag.snapshot.glassesConfig?.left : drag.snapshot.glassesConfig?.right;
        const tiltDeg = snapLens?.tiltDeg ?? 0;
        const rad = (tiltDeg * Math.PI) / 180;
        const cosR = Math.cos(-rad);
        const sinR = Math.sin(-rad);
        const dx = pt.x - drag.center.x;
        const dy = pt.y - drag.center.y;
        const lx = dx * cosR - dy * sinR;
        const newRx = Math.max(15, Math.min(240, Math.round(Math.abs(lx))));
        const next = cloneLandmarks(drag.snapshot);
        const curGlasses = getGlassesConfig(next);
        const updatedGlasses = { ...curGlasses, enabled: true };
        if (latestPropsRef.current.glassesSymmetric) {
          updatedGlasses.left = { ...curGlasses.left, rx: newRx };
          updatedGlasses.right = { ...curGlasses.right, rx: newRx };
        } else if (drag.side === 'left') {
          updatedGlasses.left = { ...curGlasses.left, rx: newRx };
        } else {
          updatedGlasses.right = { ...curGlasses.right, rx: newRx };
        }
        next.glassesConfig = clampGlassesConfig(updatedGlasses, next);
        setGlassesHud({
          x: pt.x,
          y: pt.y - 25 * invScale,
          title: 'Lens Width Radius / 镜框半宽 (rx)',
          detail: `rx: ${newRx}px (全宽: ${newRx * 2}px) ${latestPropsRef.current.glassesSymmetric ? '[双镜对称]' : '[单侧]'}`,
        });
        emitLandmarks(next);
        return;
      }

      if (drag.kind === 'resizeGlassesHeight') {
        const snapLens = drag.side === 'left' ? drag.snapshot.glassesConfig?.left : drag.snapshot.glassesConfig?.right;
        const tiltDeg = snapLens?.tiltDeg ?? 0;
        const rad = (tiltDeg * Math.PI) / 180;
        const cosR = Math.cos(-rad);
        const sinR = Math.sin(-rad);
        const dx = pt.x - drag.center.x;
        const dy = pt.y - drag.center.y;
        const ly = dx * sinR + dy * cosR;
        const newRy = Math.max(12, Math.min(200, Math.round(Math.abs(ly))));
        const next = cloneLandmarks(drag.snapshot);
        const curGlasses = getGlassesConfig(next);
        const updatedGlasses = { ...curGlasses, enabled: true };
        if (latestPropsRef.current.glassesSymmetric) {
          updatedGlasses.left = { ...curGlasses.left, ry: newRy };
          updatedGlasses.right = { ...curGlasses.right, ry: newRy };
        } else if (drag.side === 'left') {
          updatedGlasses.left = { ...curGlasses.left, ry: newRy };
        } else {
          updatedGlasses.right = { ...curGlasses.right, ry: newRy };
        }
        next.glassesConfig = clampGlassesConfig(updatedGlasses, next);
        setGlassesHud({
          x: pt.x,
          y: pt.y - 25 * invScale,
          title: 'Lens Height Radius / 镜框半高 (ry)',
          detail: `ry: ${newRy}px (全高: ${newRy * 2}px) ${latestPropsRef.current.glassesSymmetric ? '[双镜对称]' : '[单侧]'}`,
        });
        emitLandmarks(next);
        return;
      }

      if (drag.kind === 'resizeGlassesRim') {
        const snapLens = drag.side === 'left' ? drag.snapshot.glassesConfig?.left : drag.snapshot.glassesConfig?.right;
        const tiltDeg = snapLens?.tiltDeg ?? 0;
        const rad = (tiltDeg * Math.PI) / 180;
        const cosR = Math.cos(-rad);
        const sinR = Math.sin(-rad);
        const dx = pt.x - drag.center.x;
        const dy = pt.y - drag.center.y;
        const ly = dx * sinR + dy * cosR;
        const rawOffset = Math.abs(ly) - drag.lensRy;
        const newRim = Math.max(4, Math.min(48, Math.round(rawOffset)));
        const next = cloneLandmarks(drag.snapshot);
        const curGlasses = getGlassesConfig(next);
        const updatedGlasses = { ...curGlasses, enabled: true, rimThickness: newRim };
        next.glassesConfig = clampGlassesConfig(updatedGlasses, next);
        setGlassesHud({
          x: pt.x,
          y: pt.y - 25 * invScale,
          title: 'Protection Margin / 保护外扩半径 (rimThickness)',
          detail: `厚度: +${newRim}px (形变冻结保护区)`,
        });
        emitLandmarks(next);
        return;
      }

      if (drag.kind === 'mouth') {
        emitLandmarks(
          translateMouthAnchors(
            drag.snapshot,
            pt.x - drag.startPt.x,
            pt.y - drag.startPt.y,
            includeJaw
          )
        );
        return;
      }

      if (drag.kind === 'eye') {
        emitLandmarks(
          translateEyeAnchors(
            drag.snapshot,
            pt.x - drag.startPt.x,
            pt.y - drag.startPt.y,
            drag.target,
            includeBrows
          )
        );
        return;
      }

      if (drag.kind === 'resizeEye') {
        const distPx = Math.hypot(pt.x - drag.center.x, pt.y - drag.center.y);
        const nextRadiusNorm = clampEyeNormalizedRadius(distPx / 1000);
        const next = cloneLandmarks(drag.snapshot);
        syncEyeCircleSubAnchors(next, drag.side, drag.center, nextRadiusNorm);
        setEyeResizeHud({
          cx: drag.center.x,
          cy: drag.center.y,
          r: nextRadiusNorm * 1000,
          pct: Math.round(nextRadiusNorm * 1000) / 10,
        });
        emitLandmarks(next);
        return;
      }

      if (drag.kind === 'resizeIris') {
        const distPx = Math.hypot(pt.x - drag.center.x, pt.y - drag.center.y);
        const baseIrisPx = Math.max(2, drag.orbitR * EYE_GEOMETRY_RATIOS.irisRatio);
        const nextScale = clampEyeIrisScale(distPx / baseIrisPx);
        const nextIrisPx = Math.max(
          1.5,
          Math.min(drag.orbitR * 0.92, baseIrisPx * nextScale)
        );
        const next = setIrisScaleAnchors(drag.snapshot, nextScale, drag.side);
        setIrisResizeHud({
          cx: drag.center.x,
          cy: drag.center.y,
          irisR: nextIrisPx,
          pct: Math.round(nextScale * 100),
        });
        emitLandmarks(next);
        return;
      }

      if (drag.kind === 'dragPupil') {
        const dx = pt.x - drag.center.x;
        const dy = pt.y - drag.center.y;
        const maxOff = Math.max(2, drag.maxOffset);
        let nx = Math.max(-1, Math.min(1, dx / maxOff));
        let ny = Math.max(-1, Math.min(1, -dy / maxOff));
        const mag = Math.hypot(nx, ny);
        if (mag > 1) {
          nx /= mag;
          ny /= mag;
        }
        if (Math.hypot(dx, dy) < 2.2) {
          nx = 0;
          ny = 0;
        }
        const next = applySymmetricPupilPosition(
          drag.snapshot,
          drag.side,
          Math.round(nx * 100) / 100,
          Math.round(ny * 100) / 100,
          curPupilSymmetry
        );
        emitLandmarks(next);
        return;
      }

      if (drag.kind === 'dragMask') {
        const next = cloneLandmarks(drag.snapshot);
        const curCfg = getEyeCustomConfig(next, drag.side);
        const m = { ...curCfg.mask };
        const sign = drag.side === 'left' ? -1 : 1;
        const tiltRad = (m.tiltDeg * Math.PI) / 180;
        const rotBack = sign * tiltRad;
        const cosR = Math.cos(rotBack);
        const sinR = Math.sin(rotBack);
        const dx = pt.x - drag.center.x;
        const dy = pt.y - drag.center.y;
        const lx = dx * cosR - dy * sinR;
        const ly = dx * sinR + dy * cosR;
        const rPx = Math.max(8, drag.orbitR);
        const halfW = Math.max(4, rPx * m.widthScale);

        if (drag.handle === 'inner') {
          m.widthScale = Math.max(0.55, Math.min(1.25, (-sign * lx) / rPx));
          m.innerLift = Math.max(-0.45, Math.min(0.45, -ly / rPx));
        } else if (drag.handle === 'outer') {
          m.widthScale = Math.max(0.55, Math.min(1.25, (sign * lx) / rPx));
          m.outerLift = Math.max(-0.45, Math.min(0.45, -ly / rPx));
        } else if (drag.handle === 'upperPeak') {
          const cl = curCfg.eyelidClosure;
          const openDenom = Math.max(0.18, 1 - cl * 0.78);
          m.heightScale = Math.max(0.18, Math.min(1.15, -ly / (rPx * openDenom)));
          m.upperPeakX = Math.max(-0.45, Math.min(0.45, (sign * lx) / halfW));
        } else if (drag.handle === 'lowerTrough') {
          const cl = curCfg.eyelidClosure;
          const openDenom = Math.max(0.22, 1 - cl * 0.22);
          m.heightScale = Math.max(0.18, Math.min(1.15, ly / (rPx * openDenom)));
          m.lowerPeakX = Math.max(-0.45, Math.min(0.45, (sign * lx) / halfW));
        }

        const updatedCfg = clampEyeCustomConfig({
          ...curCfg,
          maskPreset: 'custom',
          mask: m,
        });
        if (drag.side === 'left') next.leftEyeConfig = updatedCfg;
        else next.rightEyeConfig = updatedCfg;
        emitLandmarks(next);
        return;
      }

      if (drag.kind === 'rotateMouth') {
        const curAngle = Math.atan2(pt.y - drag.pivot.y, pt.x - drag.pivot.x);
        const step = normalizeAngleDelta(curAngle - drag.lastAngle);
        drag.accumulatedDelta += step;
        drag.lastAngle = curAngle;
        const effectiveAngle = e.shiftKey
          ? Math.round((drag.accumulatedDelta * 180) / Math.PI / 5) * 5 * (Math.PI / 180)
          : drag.accumulatedDelta;
        setRotationHud({
          pivot: drag.pivot,
          handlePt: pt,
          deg: Math.round((effectiveAngle * 180) / Math.PI),
          color: '#34d399',
        });
        emitLandmarks(
          rotateMouthAnchors(drag.snapshot, effectiveAngle, includeJaw, drag.pivot)
        );
        return;
      }

      if (drag.kind === 'rotateEye') {
        const curAngle = Math.atan2(pt.y - drag.pivot.y, pt.x - drag.pivot.x);
        const step = normalizeAngleDelta(curAngle - drag.lastAngle);
        drag.accumulatedDelta += step;
        drag.lastAngle = curAngle;
        const effectiveAngle = e.shiftKey
          ? Math.round((drag.accumulatedDelta * 180) / Math.PI / 5) * 5 * (Math.PI / 180)
          : drag.accumulatedDelta;
        setRotationHud({
          pivot: drag.pivot,
          handlePt: pt,
          deg: Math.round((effectiveAngle * 180) / Math.PI),
          color: drag.target === 'both' ? '#38bdf8' : '#22d3ee',
        });
        emitLandmarks(
          rotateEyeAnchors(drag.snapshot, effectiveAngle, drag.target, includeBrows, drag.pivot)
        );
        return;
      }

      if (drag.kind === 'key') {
        applySingleLandmarkEdit(drag.key, pt);
      }
    };

    const onWindowPointerEnd = (e: PointerEvent) => {
      const drag = activeDragRef.current;
      if (!drag || e.pointerId !== drag.pointerId) return;
      clearDragState();
    };

    window.addEventListener('pointermove', onWindowPointerMove);
    window.addEventListener('pointerup', onWindowPointerEnd);
    window.addEventListener('pointercancel', onWindowPointerEnd);
    window.addEventListener('blur', clearDragState);
    return () => {
      window.removeEventListener('pointermove', onWindowPointerMove);
      window.removeEventListener('pointerup', onWindowPointerEnd);
      window.removeEventListener('pointercancel', onWindowPointerEnd);
      window.removeEventListener('blur', clearDragState);
    };
  }, []);

  const startEyeGroupDrag = (target: EyeGroupTarget, e: React.PointerEvent) => {
    if (placingEyeStep !== 'idle') return;
    if (target === 'left') onSelectAnchorKey?.('leftEye');
    else if (target === 'right') onSelectAnchorKey?.('rightEye');
    else onSelectAnchorKey?.(null);
    e.preventDefault();
    e.stopPropagation();
    const pt = clampPoint(e.clientX, e.clientY);
    if (!pt) return;
    captureSvgPointer(e.pointerId);
    activeDragRef.current = {
      kind: 'eye',
      target,
      pointerId: e.pointerId,
      startPt: pt,
      snapshot: cloneLandmarks(landmarks),
    };
    setDraggingEyeGroup(target);
  };

  const startEyeResizeDrag = (side: 'left' | 'right', e: React.PointerEvent) => {
    if (placingEyeStep !== 'idle') return;
    e.preventDefault();
    e.stopPropagation();
    captureSvgPointer(e.pointerId);
    const center = side === 'left' ? { ...full.leftEye } : { ...full.rightEye };
    const curR = getEyeNormalizedRadius(landmarks, side);
    activeDragRef.current = {
      kind: 'resizeEye',
      side,
      pointerId: e.pointerId,
      center,
      snapshot: cloneLandmarks(landmarks),
    };
    setResizingEye(side);
    setEyeResizeHud({
      cx: center.x,
      cy: center.y,
      r: curR * 1000,
      pct: Math.round(curR * 1000) / 10,
    });
  };

  const startIrisResizeDrag = (side: 'left' | 'right', e: React.PointerEvent) => {
    if (placingEyeStep !== 'idle') return;
    e.preventDefault();
    e.stopPropagation();
    captureSvgPointer(e.pointerId);
    const center = side === 'left' ? { ...full.leftEye } : { ...full.rightEye };
    const orbitR = getEyeNormalizedRadius(landmarks, side) * 1000;
    const curScale = getEyeIrisScale(landmarks, side);
    const curIrisR = Math.max(
      1.5,
      Math.min(orbitR * 0.92, orbitR * EYE_GEOMETRY_RATIOS.irisRatio * curScale)
    );
    activeDragRef.current = {
      kind: 'resizeIris',
      side,
      pointerId: e.pointerId,
      center,
      orbitR,
      snapshot: cloneLandmarks(landmarks),
    };
    setResizingIris(side);
    setIrisResizeHud({
      cx: center.x,
      cy: center.y,
      irisR: curIrisR,
      pct: Math.round(curScale * 100),
    });
  };

  const startPupilDrag = (side: 'left' | 'right', e: React.PointerEvent) => {
    if (placingEyeStep !== 'idle') return;
    e.preventDefault();
    e.stopPropagation();
    captureSvgPointer(e.pointerId);
    const center = side === 'left' ? { ...full.leftEye } : { ...full.rightEye };
    const orbitR = getEyeNormalizedRadius(landmarks, side) * 1000;
    const curScale = getEyeIrisScale(landmarks, side);
    const curIrisR = Math.max(
      1.5,
      Math.min(orbitR * 0.92, orbitR * EYE_GEOMETRY_RATIOS.irisRatio * curScale)
    );
    const maxOffset = Math.max(2, orbitR - curIrisR);
    activeDragRef.current = {
      kind: 'dragPupil',
      side,
      pointerId: e.pointerId,
      center,
      maxOffset,
      snapshot: cloneLandmarks(landmarks),
    };
    setDraggingPupil(side);
  };

  const startMaskHandleDrag = (
    side: 'left' | 'right',
    handle: EyeMaskHandleKind,
    e: React.PointerEvent
  ) => {
    if (placingEyeStep !== 'idle') return;
    e.preventDefault();
    e.stopPropagation();
    captureSvgPointer(e.pointerId);
    const center = side === 'left' ? { ...full.leftEye } : { ...full.rightEye };
    const orbitR = getEyeNormalizedRadius(landmarks, side) * 1000;
    activeDragRef.current = {
      kind: 'dragMask',
      side,
      handle,
      pointerId: e.pointerId,
      center,
      orbitR,
      snapshot: cloneLandmarks(landmarks),
    };
    setDraggingMaskHandle({ side, handle });
  };

  const handleSvgBackdropPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (editTarget === 'body') return;
    if (placingEyeStep !== 'left' && placingEyeStep !== 'right') return;
    e.preventDefault();
    e.stopPropagation();
    const pt = clampPoint(e.clientX, e.clientY);
    if (!pt) return;
    onPlaceEyeClick?.(placingEyeStep, pt);
  };

  const handlePointerDown = (key: LandmarkKey, e: React.PointerEvent) => {
    onSelectAnchorKey?.(key);
    if (key === 'leftEye') {
      startEyeGroupDrag('left', e);
      setHoveredKey('leftEye');
      return;
    }
    if (key === 'rightEye') {
      startEyeGroupDrag('right', e);
      setHoveredKey('rightEye');
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    captureSvgPointer(e.pointerId);
    activeDragRef.current = {
      kind: 'key',
      key,
      pointerId: e.pointerId,
    };
    setDraggingKey(key);
  };

  const handleMouthGroupPointerDown = (e: React.PointerEvent) => {
    onSelectAnchorKey?.(null);
    e.preventDefault();
    e.stopPropagation();
    const pt = clampPoint(e.clientX, e.clientY);
    if (!pt) return;
    captureSvgPointer(e.pointerId);
    activeDragRef.current = {
      kind: 'mouth',
      pointerId: e.pointerId,
      startPt: pt,
      snapshot: cloneLandmarks(landmarks),
    };
    setDraggingMouthGroup(true);
  };

  const startMouthRotateDrag = (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const pt = clampPoint(e.clientX, e.clientY);
    if (!pt) return;
    const snapshot = cloneLandmarks(landmarks);
    const pivot = getMouthRotationCenter(snapshot);
    captureSvgPointer(e.pointerId);
    activeDragRef.current = {
      kind: 'rotateMouth',
      pointerId: e.pointerId,
      pivot,
      lastAngle: Math.atan2(pt.y - pivot.y, pt.x - pivot.x),
      accumulatedDelta: 0,
      snapshot,
    };
    setRotatingMouth(true);
    setRotationHud({ pivot, handlePt: pt, deg: 0, color: '#34d399' });
  };

  const startEyeRotateDrag = (target: EyeGroupTarget, e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const pt = clampPoint(e.clientX, e.clientY);
    if (!pt) return;
    const snapshot = cloneLandmarks(landmarks);
    const pivot = getEyeRotationCenter(snapshot, target);
    captureSvgPointer(e.pointerId);
    activeDragRef.current = {
      kind: 'rotateEye',
      target,
      pointerId: e.pointerId,
      pivot,
      lastAngle: Math.atan2(pt.y - pivot.y, pt.x - pivot.x),
      accumulatedDelta: 0,
      snapshot,
    };
    setRotatingEye(target);
    setRotationHud({
      pivot,
      handlePt: pt,
      deg: 0,
      color: target === 'both' ? '#38bdf8' : '#22d3ee',
    });
  };

  const handleBodyPointerDown = (
    handle: BodyDragHandle,
    e: React.PointerEvent
  ) => {
    e.preventDefault();
    e.stopPropagation();
    captureSvgPointer(e.pointerId);
    activeDragRef.current = {
      kind: 'body',
      handle,
      pointerId: e.pointerId,
    };
    setDraggingBodyHandle(handle);
  };

  const visibleAnchors = ANCHOR_META.filter((a) => {
    if (a.group === 'mouthSub') return detailedLipAnchors;
    if (a.group === 'eyeRig') return eyeRigAnchors;
    return true;
  });

  const lipRingPath = detailedLipAnchors
    ? buildSmoothClosedPath([
        full.mouthLeft,
        full.upperLipLeft,
        full.upperLip,
        full.upperLipRight,
        full.mouthRight,
        full.lowerLipRight,
        full.lowerLip,
        full.lowerLipLeft,
      ])
    : '';

  const mouthCenterX = (full.mouthLeft.x + full.mouthRight.x) * 0.5;
  const mouthCenterY = (full.upperLip.y + full.lowerLip.y) * 0.5;
  const mouthGroupActive = draggingMouthGroup || hoveredMouthGroup;

  const baseEyeAngle = Math.max(
    -0.35,
    Math.min(
      0.35,
      Math.atan2(
        full.rightEye.y - full.leftEye.y,
        Math.max(8, full.rightEye.x - full.leftEye.x)
      )
    )
  );
  const leftEllipse = computeEyeEllipse(
    full.leftEye,
    full.leftEyeOuter,
    full.leftEyeTop,
    true,
    baseEyeAngle,
    landmarks.leftEyeInner ? full.leftEyeInner : undefined,
    landmarks.leftEyeBottom ? full.leftEyeBottom : undefined
  );
  const rightEllipse = computeEyeEllipse(
    full.rightEye,
    full.rightEyeOuter,
    full.rightEyeTop,
    false,
    baseEyeAngle,
    landmarks.rightEyeInner ? full.rightEyeInner : undefined,
    landmarks.rightEyeBottom ? full.rightEyeBottom : undefined
  );

  const eyeMidX = (full.leftEye.x + full.rightEye.x) * 0.5;
  const eyeMidY = (full.leftEye.y + full.rightEye.y) * 0.5;
  const eyeBridgeDx = full.rightEye.x - full.leftEye.x;
  const eyeBridgeDy = full.rightEye.y - full.leftEye.y;
  const eyeBridgeLen = Math.max(16, Math.hypot(eyeBridgeDx, eyeBridgeDy));
  // Perpendicular upward unit vector relative to inter-eye axis
  const eyeUpX = eyeBridgeDy / eyeBridgeLen;
  const eyeUpY = -eyeBridgeDx / eyeBridgeLen;
  const bothEyesRotateHandlePt: Point2D = {
    x: eyeMidX + eyeUpX * (34 * invScale),
    y: eyeMidY + eyeUpY * (34 * invScale),
  };

  const leftEyeRotateHandlePt: Point2D = {
    x: leftEllipse.centerX - Math.sin(leftEllipse.angle) * (leftEllipse.ry + 24 * invScale),
    y: leftEllipse.centerY + Math.cos(leftEllipse.angle) * (leftEllipse.ry + 24 * invScale),
  };
  const rightEyeRotateHandlePt: Point2D = {
    x: rightEllipse.centerX - Math.sin(rightEllipse.angle) * (rightEllipse.ry + 24 * invScale),
    y: rightEllipse.centerY + Math.cos(rightEllipse.angle) * (rightEllipse.ry + 24 * invScale),
  };

  const mouthAxisDx = full.mouthRight.x - full.mouthLeft.x;
  const mouthAxisDy = full.mouthRight.y - full.mouthLeft.y;
  const mouthAxisLen = Math.max(12, Math.hypot(mouthAxisDx, mouthAxisDy));
  const mouthRotateHandlePt: Point2D = {
    x: full.mouthRight.x + (mouthAxisDx / mouthAxisLen) * (34 * invScale),
    y: full.mouthRight.y + (mouthAxisDy / mouthAxisLen) * (34 * invScale),
  };

  const leftEyeGroupActive =
    draggingEyeGroup === 'left' ||
    draggingEyeGroup === 'both' ||
    rotatingEye === 'left' ||
    rotatingEye === 'both' ||
    hoveredEyeGroup === 'left' ||
    hoveredEyeGroup === 'both' ||
    hoveredEyeRotate === 'left' ||
    hoveredEyeRotate === 'both';
  const rightEyeGroupActive =
    draggingEyeGroup === 'right' ||
    draggingEyeGroup === 'both' ||
    rotatingEye === 'right' ||
    rotatingEye === 'both' ||
    hoveredEyeGroup === 'right' ||
    hoveredEyeGroup === 'both' ||
    hoveredEyeRotate === 'right' ||
    hoveredEyeRotate === 'both';
  const bothEyesActive =
    draggingEyeGroup === 'both' ||
    rotatingEye === 'both' ||
    hoveredEyeGroup === 'both' ||
    hoveredEyeRotate === 'both';

  const leftOrbitR = getEyeNormalizedRadius(landmarks, 'left') * 1000;
  const rightOrbitR = getEyeNormalizedRadius(landmarks, 'right') * 1000;
  const leftIrisScale = getEyeIrisScale(landmarks, 'left');
  const rightIrisScale = getEyeIrisScale(landmarks, 'right');
  const leftIrisPreviewR = Math.max(
    1.5,
    Math.min(leftOrbitR * 0.92, leftOrbitR * EYE_GEOMETRY_RATIOS.irisRatio * leftIrisScale)
  );
  const rightIrisPreviewR = Math.max(
    1.5,
    Math.min(rightOrbitR * 0.92, rightOrbitR * EYE_GEOMETRY_RATIOS.irisRatio * rightIrisScale)
  );
  const leftResizeHandlePt: Point2D = {
    x: Math.min(985, full.leftEye.x + leftOrbitR),
    y: full.leftEye.y,
  };
  const rightResizeHandlePt: Point2D = {
    x: Math.min(985, full.rightEye.x + rightOrbitR),
    y: full.rightEye.y,
  };
  const leftIrisHandlePt: Point2D = {
    x: full.leftEye.x,
    y: Math.min(985, full.leftEye.y + leftIrisPreviewR),
  };
  const rightIrisHandlePt: Point2D = {
    x: full.rightEye.x,
    y: Math.min(985, full.rightEye.y + rightIrisPreviewR),
  };

  const leftBrowRx = Math.max(12, leftEllipse.rx * 1.35);
  const rightBrowRx = Math.max(12, rightEllipse.rx * 1.35);

  if (editTarget === 'body' && bodyRig) {
    const { neck, chestCenter, pelvis, leftArm, rightArm } = bodyRig.anchors;
    const isIkMode = bodyDragMode === 'ik';
    const leftSolved =
      isIkMode && bodyRig.ikTargets?.leftWrist
        ? solveTwoBoneArmIK(
            leftArm,
            bodyRig.ikTargets.leftWrist,
            0,
            leftArm.poseClass,
            leftArm.fingerCurls,
            0,
            leftArm.zLayer
          )
        : null;
    const rightSolved =
      isIkMode && bodyRig.ikTargets?.rightWrist
        ? solveTwoBoneArmIK(
            rightArm,
            bodyRig.ikTargets.rightWrist,
            0,
            rightArm.poseClass,
            rightArm.fingerCurls,
            0,
            rightArm.zLayer
          )
        : null;

    const renderHand21 = (hk: HandKeypoints21 | undefined, strokeColor: string, visible: boolean) => {
      if (!show21HandKeypoints || !hk || !visible) return null;
      const chains: Point2D[][] = [
        [hk.wrist, hk.thumbMcp, hk.thumbPip, hk.thumbDip, hk.thumbTip],
        [hk.wrist, hk.indexMcp, hk.indexPip, hk.indexDip, hk.indexTip],
        [hk.wrist, hk.middleMcp, hk.middlePip, hk.middleDip, hk.middleTip],
        [hk.wrist, hk.ringMcp, hk.ringPip, hk.ringDip, hk.ringTip],
        [hk.wrist, hk.pinkyMcp, hk.pinkyPip, hk.pinkyDip, hk.pinkyTip],
      ];
      return (
        <g pointerEvents="none">
          {chains.map((chain, cIdx) => (
            <g key={cIdx}>
              <polyline
                points={chain.map((p) => `${p.x},${p.y}`).join(' ')}
                fill="none"
                stroke={strokeColor}
                strokeWidth={2.0 * invScale}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={0.9}
              />
              {chain.slice(1).map((pt, jIdx) => (
                <circle
                  key={jIdx}
                  cx={pt.x}
                  cy={pt.y}
                  r={(jIdx === 3 ? 3.8 : 2.6) * invScale}
                  fill={jIdx === 3 ? '#ffffff' : strokeColor}
                  stroke="#0f172a"
                  strokeWidth={1.1 * invScale}
                />
              ))}
            </g>
          ))}
        </g>
      );
    };

    const renderJoint = (
      id: string,
      pt: Point2D,
      label: string,
      color: string,
      radius: number,
      handle: BodyDragHandle,
      subLabel?: string
    ) => {
      const hovered = hoveredBodyLabel === id;
      return (
        <g
          key={id}
          transform={`translate(${pt.x}, ${pt.y})`}
          onPointerDown={(e) => handleBodyPointerDown(handle, e)}
          onPointerEnter={() => setHoveredBodyLabel(id)}
          onPointerLeave={() => setHoveredBodyLabel((curr) => (curr === id ? null : curr))}
          className="cursor-grab active:cursor-grabbing"
        >
          <circle
            r={Math.max(22, radius * 2.1) * invScale}
            fill="transparent"
            pointerEvents="all"
          />
          <circle
            r={(hovered ? radius + 2.5 : radius) * invScale}
            fill="rgba(15, 23, 42, 0.78)"
            stroke={color}
            strokeWidth={3.0 * invScale}
            pointerEvents="none"
          />
          <circle r={Math.max(2.6, radius * 0.35) * invScale} fill={color} pointerEvents="none" />
          <text
            y={-(radius + 8) * invScale}
            textAnchor="middle"
            fill="#ffffff"
            fontSize={16 * invScale}
            fontWeight="600"
            pointerEvents="none"
            style={{
              paintOrder: 'stroke',
              stroke: '#0f172a',
              strokeWidth: `${4 * invScale}px`,
            }}
          >
            {label}
          </text>
          {subLabel && (
            <text
              y={(radius + 17) * invScale}
              textAnchor="middle"
              fill={color}
              fontSize={12.5 * invScale}
              fontWeight="600"
              pointerEvents="none"
              style={{
                paintOrder: 'stroke',
                stroke: '#0f172a',
                strokeWidth: `${3.5 * invScale}px`,
              }}
            >
              {subLabel}
            </text>
          )}
        </g>
      );
    };

    const lDisplay = leftSolved ?? {
      shoulder: leftArm.shoulder,
      elbow: leftArm.elbow,
      wrist: leftArm.wrist,
      palmCenter: leftArm.palmCenter ?? leftArm.wrist,
      handKeypoints: leftArm.handKeypoints,
      poseClass: leftArm.poseClass,
      zLayer: leftArm.zLayer ?? 'front-of-torso',
    };
    const rDisplay = rightSolved ?? {
      shoulder: rightArm.shoulder,
      elbow: rightArm.elbow,
      wrist: rightArm.wrist,
      palmCenter: rightArm.palmCenter ?? rightArm.wrist,
      handKeypoints: rightArm.handKeypoints,
      poseClass: rightArm.poseClass,
      zLayer: rightArm.zLayer ?? 'front-of-torso',
    };

    return (
      <svg
        ref={svgRef}
        viewBox="0 0 1000 1000"
        className="absolute inset-0 z-10 h-full w-full touch-none select-none"
      >
        {/* Spine Midline Hierarchy */}
        <polyline
          points={`${pelvis.x},${pelvis.y} ${chestCenter.x},${chestCenter.y} ${neck.x},${neck.y}`}
          fill="none"
          stroke="rgba(167, 139, 250, 0.9)"
          strokeWidth={4.2 * invScale}
          strokeLinecap="round"
          strokeLinejoin="round"
          pointerEvents="none"
        />

        {/* Left & Right Arm Bone Hierarchies */}
        {bodyRig.partVisibility.leftArm && (
          <g pointerEvents="none">
            <polyline
              points={`${chestCenter.x},${chestCenter.y} ${lDisplay.shoulder.x},${lDisplay.shoulder.y} ${lDisplay.elbow.x},${lDisplay.elbow.y} ${lDisplay.wrist.x},${lDisplay.wrist.y} ${lDisplay.palmCenter.x},${lDisplay.palmCenter.y}`}
              fill="none"
              stroke="#22d3ee"
              strokeWidth={4.2 * invScale}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={lDisplay.zLayer === 'behind-torso' ? `${8 * invScale} ${6 * invScale}` : undefined}
            />
          </g>
        )}
        {bodyRig.partVisibility.rightArm && (
          <g pointerEvents="none">
            <polyline
              points={`${chestCenter.x},${chestCenter.y} ${rDisplay.shoulder.x},${rDisplay.shoulder.y} ${rDisplay.elbow.x},${rDisplay.elbow.y} ${rDisplay.wrist.x},${rDisplay.wrist.y} ${rDisplay.palmCenter.x},${rDisplay.palmCenter.y}`}
              fill="none"
              stroke="#fb923c"
              strokeWidth={4.2 * invScale}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={rDisplay.zLayer === 'behind-torso' ? `${8 * invScale} ${6 * invScale}` : undefined}
            />
          </g>
        )}

        {/* 21 Hand Keypoints per hand */}
        {renderHand21(lDisplay.handKeypoints, '#22d3ee', bodyRig.partVisibility.leftArm && bodyRig.partVisibility.leftHand)}
        {renderHand21(rDisplay.handKeypoints, '#fb923c', bodyRig.partVisibility.rightArm && bodyRig.partVisibility.rightHand)}

        {isIkMode ? (
          <>
            {/* Draggable Torso & Shoulder/Elbow joints in IK mode */}
            {renderJoint('neck', neck, 'Neck', '#a78bfa', 10, { kind: 'torso', key: 'neck' })}
            {renderJoint('chest', chestCenter, 'Chest', '#a78bfa', 11, { kind: 'torso', key: 'chestCenter' })}
            {renderJoint('pelvis', pelvis, 'Pelvis', '#a78bfa', 11, { kind: 'torso', key: 'pelvis' })}

            {bodyRig.partVisibility.leftArm && (
              <>
                {renderJoint('l-shoulder', lDisplay.shoulder, 'L Shld', '#22d3ee', 10.5, {
                  kind: 'arm',
                  side: 'leftArm',
                  joint: 'shoulder',
                })}
                {renderJoint('l-elbow', lDisplay.elbow, 'L Elbow', '#22d3ee', 9.5, {
                  kind: 'arm',
                  side: 'leftArm',
                  joint: 'elbow',
                })}
                {renderJoint(
                  'ik-left',
                  lDisplay.wrist,
                  'L IK Wrist',
                  '#22d3ee',
                  15,
                  { kind: 'ik', side: 'left' },
                  `${Math.round(leftArm.confidence * 100)}% · ${lDisplay.poseClass}`
                )}
              </>
            )}
            {bodyRig.partVisibility.rightArm && (
              <>
                {renderJoint('r-shoulder', rDisplay.shoulder, 'R Shld', '#fb923c', 10.5, {
                  kind: 'arm',
                  side: 'rightArm',
                  joint: 'shoulder',
                })}
                {renderJoint('r-elbow', rDisplay.elbow, 'R Elbow', '#fb923c', 9.5, {
                  kind: 'arm',
                  side: 'rightArm',
                  joint: 'elbow',
                })}
                {renderJoint(
                  'ik-right',
                  rDisplay.wrist,
                  'R IK Wrist',
                  '#fb923c',
                  15,
                  { kind: 'ik', side: 'right' },
                  `${Math.round(rightArm.confidence * 100)}% · ${rDisplay.poseClass}`
                )}
              </>
            )}
          </>
        ) : (
          <>
            {renderJoint('neck', neck, 'Neck', '#a78bfa', 11, { kind: 'torso', key: 'neck' })}
            {renderJoint('chest', chestCenter, 'Chest', '#a78bfa', 12, { kind: 'torso', key: 'chestCenter' })}
            {renderJoint('pelvis', pelvis, 'Pelvis', '#a78bfa', 12, { kind: 'torso', key: 'pelvis' })}

            {bodyRig.partVisibility.leftArm && (
              <>
                {renderJoint('l-shoulder', leftArm.shoulder, 'L Shoulder', '#22d3ee', 12, {
                  kind: 'arm',
                  side: 'leftArm',
                  joint: 'shoulder',
                })}
                {renderJoint('l-elbow', leftArm.elbow, 'L Elbow', '#22d3ee', 11, {
                  kind: 'arm',
                  side: 'leftArm',
                  joint: 'elbow',
                })}
                {renderJoint('l-wrist', leftArm.wrist, 'L Wrist', '#22d3ee', 12, {
                  kind: 'arm',
                  side: 'leftArm',
                  joint: 'wrist',
                })}
                {leftArm.palmCenter &&
                  renderJoint('l-palm', leftArm.palmCenter, 'L Palm', '#67e8f9', 8.5, {
                    kind: 'arm',
                    side: 'leftArm',
                    joint: 'palmCenter',
                  })}
              </>
            )}

            {bodyRig.partVisibility.rightArm && (
              <>
                {renderJoint('r-shoulder', rightArm.shoulder, 'R Shoulder', '#fb923c', 12, {
                  kind: 'arm',
                  side: 'rightArm',
                  joint: 'shoulder',
                })}
                {renderJoint('r-elbow', rightArm.elbow, 'R Elbow', '#fb923c', 11, {
                  kind: 'arm',
                  side: 'rightArm',
                  joint: 'elbow',
                })}
                {renderJoint('r-wrist', rightArm.wrist, 'R Wrist', '#fb923c', 12, {
                  kind: 'arm',
                  side: 'rightArm',
                  joint: 'wrist',
                })}
                {rightArm.palmCenter &&
                  renderJoint('r-palm', rightArm.palmCenter, 'R Palm', '#fdba74', 8.5, {
                    kind: 'arm',
                    side: 'rightArm',
                    joint: 'palmCenter',
                  })}
              </>
            )}
          </>
        )}
      </svg>
    );
  }

  return (
    <svg
      ref={svgRef}
      viewBox="0 0 1000 1000"
      onPointerDown={handleSvgBackdropPointerDown}
      className={`absolute inset-0 z-10 h-full w-full touch-none select-none ${
        placingEyeStep !== 'idle' ? 'cursor-crosshair' : ''
      }`}
    >
      {placingEyeStep !== 'idle' && (
        <g pointerEvents="none">
          <rect
            x={16}
            y={16}
            width={968}
            height={968}
            rx={18}
            fill="rgba(15, 23, 42, 0.14)"
            stroke="#a855f7"
            strokeWidth={3 * invScale}
            strokeDasharray={`${10 * invScale} ${7 * invScale}`}
          />
          <rect
            x={210}
            y={28}
            width={580}
            height={44 * invScale}
            rx={12}
            fill="rgba(15, 23, 42, 0.88)"
            stroke="#a855f7"
            strokeWidth={2 * invScale}
          />
          <text
            x={500}
            y={28 + 28 * invScale}
            textAnchor="middle"
            fill="#f5f3ff"
            fontSize={19 * invScale}
            fontWeight="700"
          >
            {placingEyeStep === 'left'
              ? '1/2 Click Left Eye Center (6% radius)'
              : '2/2 Click Right Eye Center (6% radius)'}
          </text>
        </g>
      )}

      {!isolateGlasses && (
        <>
          {/* Inter-eye bridge + whole-eyes drag handle */}
      <line
        x1={full.leftEye.x}
        y1={full.leftEye.y}
        x2={full.rightEye.x}
        y2={full.rightEye.y}
        stroke={bothEyesActive ? 'rgba(56, 189, 248, 0.85)' : 'rgba(56, 189, 248, 0.35)'}
        strokeWidth={(bothEyesActive ? 2.6 : 1.8) * invScale}
        strokeDasharray={`${6 * invScale} ${5 * invScale}`}
        pointerEvents="none"
      />
      <g
        transform={`translate(${eyeMidX}, ${eyeMidY})`}
        onPointerDown={(e) => startEyeGroupDrag('both', e)}
        onPointerEnter={() => setHoveredEyeGroup('both')}
        onPointerLeave={() =>
          setHoveredEyeGroup((curr) => (curr === 'both' ? null : curr))
        }
        className="cursor-move"
      >
        <circle r={18 * invScale} fill="transparent" pointerEvents="all" />
        <polygon
          points={`0,${-8.5 * invScale} ${8.5 * invScale},0 0,${8.5 * invScale} ${-8.5 * invScale},0`}
          fill={bothEyesActive ? 'rgba(56, 189, 248, 0.92)' : 'rgba(15, 23, 42, 0.72)'}
          stroke="#38bdf8"
          strokeWidth={2.2 * invScale}
          pointerEvents="none"
        />
        {bothEyesActive && (
          <text
            y={18 * invScale}
            textAnchor="middle"
            fill="#e0f2fe"
            fontSize={15 * invScale}
            fontWeight="600"
            pointerEvents="none"
            style={{
              paintOrder: 'stroke',
              stroke: '#0f172a',
              strokeWidth: `${4 * invScale}px`,
            }}
          >
            Both Eyes
          </text>
        )}
      </g>

      {/* Both-Eyes whole rotation stem & handle */}
      <line
        x1={eyeMidX}
        y1={eyeMidY}
        x2={bothEyesRotateHandlePt.x}
        y2={bothEyesRotateHandlePt.y}
        stroke={
          rotatingEye === 'both' || hoveredEyeRotate === 'both'
            ? 'rgba(125, 211, 252, 0.95)'
            : 'rgba(56, 189, 248, 0.55)'
        }
        strokeWidth={1.8 * invScale}
        strokeDasharray={`${3 * invScale} ${3 * invScale}`}
        pointerEvents="none"
      />
      <g
        transform={`translate(${bothEyesRotateHandlePt.x}, ${bothEyesRotateHandlePt.y})`}
        onPointerDown={(e) => startEyeRotateDrag('both', e)}
        onPointerEnter={() => setHoveredEyeRotate('both')}
        onPointerLeave={() =>
          setHoveredEyeRotate((curr) => (curr === 'both' ? null : curr))
        }
        className="cursor-grab active:cursor-grabbing"
      >
        <circle r={18 * invScale} fill="transparent" pointerEvents="all" />
        <circle
          r={(rotatingEye === 'both' || hoveredEyeRotate === 'both' ? 11 : 9) * invScale}
          fill={
            rotatingEye === 'both' || hoveredEyeRotate === 'both'
              ? 'rgba(56, 189, 248, 0.95)'
              : 'rgba(15, 23, 42, 0.82)'
          }
          stroke="#38bdf8"
          strokeWidth={2.0 * invScale}
          pointerEvents="none"
        />
        <path
          d={`M ${-3.8 * invScale} ${-1.5 * invScale} A ${4.2 * invScale} ${4.2 * invScale} 0 1 1 ${-2.4 * invScale} ${3.4 * invScale}`}
          fill="none"
          stroke={rotatingEye === 'both' || hoveredEyeRotate === 'both' ? '#0f172a' : '#e0f2fe'}
          strokeWidth={1.6 * invScale}
          strokeLinecap="round"
          pointerEvents="none"
        />
        <polygon
          points={`${-4.8 * invScale},${-3.4 * invScale} ${-1.6 * invScale},${-2.6 * invScale} ${-4.2 * invScale},${0.1 * invScale}`}
          fill={rotatingEye === 'both' || hoveredEyeRotate === 'both' ? '#0f172a' : '#e0f2fe'}
          pointerEvents="none"
        />
        {hoveredEyeRotate === 'both' && rotatingEye !== 'both' && (
          <text
            y={-15 * invScale}
            textAnchor="middle"
            fill="#e0f2fe"
            fontSize={14 * invScale}
            fontWeight="600"
            pointerEvents="none"
            style={{
              paintOrder: 'stroke',
              stroke: '#0f172a',
              strokeWidth: `${4 * invScale}px`,
            }}
          >
            Rotate Eyes
          </text>
        )}
      </g>

      {/* Anchored Eye Orbit Circles + Editable Mask Contours + Initial Pupil Handles + Resize Handles */}
      {(
        [
          {
            side: 'left' as const,
            center: full.leftEye,
            orbitR: leftOrbitR,
            irisR: leftIrisPreviewR,
            irisScale: leftIrisScale,
            resizePt: leftResizeHandlePt,
            irisResizePt: leftIrisHandlePt,
            groupActive: leftEyeGroupActive,
            resizeActive: resizingEye === 'left' || hoveredEyeResize === 'left',
            irisResizeActive: resizingIris === 'left' || hoveredIrisResize === 'left',
          },
          {
            side: 'right' as const,
            center: full.rightEye,
            orbitR: rightOrbitR,
            irisR: rightIrisPreviewR,
            irisScale: rightIrisScale,
            resizePt: rightResizeHandlePt,
            irisResizePt: rightIrisHandlePt,
            groupActive: rightEyeGroupActive,
            resizeActive: resizingEye === 'right' || hoveredEyeResize === 'right',
            irisResizeActive: resizingIris === 'right' || hoveredIrisResize === 'right',
          },
        ] as const
      ).map(({ side, center, orbitR, irisR, irisScale, resizePt, irisResizePt, groupActive, resizeActive, irisResizeActive }) => {
        const eyeCfg = getEyeCustomConfig(landmarks, side);
        const maskBez = computeEyeMaskBezier(
          center.x,
          center.y,
          orbitR,
          side,
          eyeCfg,
          eyeCfg.eyelidClosure
        );
        const maxCl =
          typeof eyeCfg.maxEyelidClosure === 'number'
            ? Math.max(eyeCfg.eyelidClosure, eyeCfg.maxEyelidClosure)
            : 1;
        const maxMaskBez =
          maxCl < 0.995
            ? computeEyeMaskBezier(center.x, center.y, orbitR, side, eyeCfg, maxCl)
            : null;
        const maskPathD = eyeMaskBezierToSvgPath(maskBez);
        const maxUpperPathD = maxMaskBez
          ? `M ${maxMaskBez.inner.x} ${maxMaskBez.inner.y} C ${maxMaskBez.u1c1.x} ${maxMaskBez.u1c1.y}, ${maxMaskBez.u1c2.x} ${maxMaskBez.u1c2.y}, ${maxMaskBez.upperPeak.x} ${maxMaskBez.upperPeak.y} C ${maxMaskBez.u2c1.x} ${maxMaskBez.u2c1.y}, ${maxMaskBez.u2c2.x} ${maxMaskBez.u2c2.y}, ${maxMaskBez.outer.x} ${maxMaskBez.outer.y}`
          : null;
        const maxPupilOffset = Math.max(2, orbitR - irisR);
        const pupilPt: Point2D = {
          x: center.x + eyeCfg.pupilOffsetX * maxPupilOffset,
          y: center.y - eyeCfg.pupilOffsetY * maxPupilOffset,
        };
        const pupilActive = draggingPupil === side || hoveredPupil === side;
        const maskHandles: Array<{ kind: EyeMaskHandleKind; pt: Point2D; title: string }> = [
          { kind: 'inner', pt: maskBez.inner, title: 'Inner Mask Corner' },
          { kind: 'outer', pt: maskBez.outer, title: 'Outer Mask Corner' },
          { kind: 'upperPeak', pt: maskBez.upperPeak, title: 'Upper Mask Lid' },
          { kind: 'lowerTrough', pt: maskBez.lowerTrough, title: 'Lower Mask Lid' },
        ];

        return (
          <g key={side}>
            {/* Eye orbit circle (drag interior/edge to move center, orange handle to resize orbit) */}
            <circle
              cx={center.x}
              cy={center.y}
              r={orbitR}
              fill={groupActive ? 'rgba(168, 85, 247, 0.14)' : 'rgba(168, 85, 247, 0.05)'}
              stroke={groupActive || resizeActive ? '#c084fc' : 'rgba(168, 85, 247, 0.85)'}
              strokeWidth={(groupActive || resizeActive ? 2.8 : 2.1) * invScale}
              pointerEvents={placingEyeStep === 'idle' ? 'all' : 'none'}
              onPointerDown={(e) => startEyeGroupDrag(side, e)}
              onPointerEnter={() => setHoveredEyeGroup(side)}
              onPointerLeave={() =>
                setHoveredEyeGroup((curr) => (curr === side ? null : curr))
              }
              className="cursor-move"
            />

            {/* Editable Eye Shape Mask Contour over Circular Base */}
            <path
              d={maskPathD}
              fill="rgba(16, 185, 129, 0.06)"
              stroke={
                draggingMaskHandle?.side === side || hoveredMaskHandle?.side === side
                  ? '#34d399'
                  : 'rgba(16, 185, 129, 0.88)'
              }
              strokeWidth={2.0 * invScale}
              strokeDasharray={`${5 * invScale} ${3 * invScale}`}
              pointerEvents="none"
            />

            {/* Optional Max Eyelid Closure upper-lid limit guide */}
            {maxUpperPathD && (
              <path
                d={maxUpperPathD}
                fill="none"
                stroke="rgba(251, 191, 36, 0.82)"
                strokeWidth={1.6 * invScale}
                strokeDasharray={`${3 * invScale} ${2.5 * invScale}`}
                pointerEvents="none"
              />
            )}

            {/* Inner iris ring guide centered at Initial Pupil Position */}
            <circle
              cx={pupilPt.x}
              cy={pupilPt.y}
              r={irisR}
              fill="none"
              stroke={irisResizeActive || pupilActive ? '#22d3ee' : 'rgba(6, 182, 212, 0.72)'}
              strokeWidth={(irisResizeActive || pupilActive ? 2.4 : 1.6) * invScale}
              strokeDasharray={`${4 * invScale} ${3 * invScale}`}
              pointerEvents="none"
            />

            {/* Pupil offset stem when displaced from eye base center */}
            {(Math.abs(eyeCfg.pupilOffsetX) > 0.02 || Math.abs(eyeCfg.pupilOffsetY) > 0.02) && (
              <line
                x1={center.x}
                y1={center.y}
                x2={pupilPt.x}
                y2={pupilPt.y}
                stroke="rgba(16, 185, 129, 0.78)"
                strokeWidth={1.6 * invScale}
                pointerEvents="none"
              />
            )}

            {/* Draggable Initial Pupil Position Handle (emerald ring) */}
            <g
              transform={`translate(${pupilPt.x}, ${pupilPt.y})`}
              onPointerDown={(e) => startPupilDrag(side, e)}
              onPointerEnter={() => setHoveredPupil(side)}
              onPointerLeave={() =>
                setHoveredPupil((curr) => (curr === side ? null : curr))
              }
              className={placingEyeStep === 'idle' ? 'cursor-grab active:cursor-grabbing' : 'pointer-events-none'}
            >
              <circle r={13 * invScale} fill="transparent" pointerEvents="all" />
              <circle
                r={(pupilActive ? 6.8 : 5.4) * invScale}
                fill="#10b981"
                stroke="#ffffff"
                strokeWidth={1.8 * invScale}
                pointerEvents="none"
              />
              {pupilActive && (
                <text
                  x={0}
                  y={-12 * invScale}
                  textAnchor="middle"
                  fill="#a7f3d0"
                  fontSize={12 * invScale}
                  fontWeight="700"
                  pointerEvents="none"
                  style={{
                    paintOrder: 'stroke',
                    stroke: '#0f172a',
                    strokeWidth: `${4 * invScale}px`,
                  }}
                >
                  Pupil ({Math.round(eyeCfg.pupilOffsetX * 100)}, {Math.round(eyeCfg.pupilOffsetY * 100)})
                </text>
              )}
            </g>

            {/* 4 Draggable Mask Corner / Lid Handles */}
            {maskHandles.map(({ kind, pt, title }) => {
              const isHandleActive =
                (draggingMaskHandle?.side === side && draggingMaskHandle?.handle === kind) ||
                (hoveredMaskHandle?.side === side && hoveredMaskHandle?.handle === kind);
              return (
                <g
                  key={kind}
                  transform={`translate(${pt.x}, ${pt.y})`}
                  onPointerDown={(e) => startMaskHandleDrag(side, kind, e)}
                  onPointerEnter={() => setHoveredMaskHandle({ side, handle: kind })}
                  onPointerLeave={() =>
                    setHoveredMaskHandle((curr) =>
                      curr?.side === side && curr?.handle === kind ? null : curr
                    )
                  }
                  className={placingEyeStep === 'idle' ? 'cursor-pointer' : 'pointer-events-none'}
                >
                  <circle r={13 * invScale} fill="transparent" pointerEvents="all" />
                  <rect
                    x={(-4.4 * (isHandleActive ? 1.25 : 1)) * invScale}
                    y={(-4.4 * (isHandleActive ? 1.25 : 1)) * invScale}
                    width={(8.8 * (isHandleActive ? 1.25 : 1)) * invScale}
                    height={(8.8 * (isHandleActive ? 1.25 : 1)) * invScale}
                    rx={2 * invScale}
                    transform="rotate(45)"
                    fill={isHandleActive ? '#34d399' : '#059669'}
                    stroke="#ffffff"
                    strokeWidth={1.6 * invScale}
                    pointerEvents="none"
                  />
                  {isHandleActive && (
                    <text
                      x={0}
                      y={-12 * invScale}
                      textAnchor="middle"
                      fill="#d1fae5"
                      fontSize={11.5 * invScale}
                      fontWeight="700"
                      pointerEvents="none"
                      style={{
                        paintOrder: 'stroke',
                        stroke: '#0f172a',
                        strokeWidth: `${4 * invScale}px`,
                      }}
                    >
                      {title}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Radius stem to orange orbit handle */}
            <line
              x1={center.x}
              y1={center.y}
              x2={resizePt.x}
              y2={resizePt.y}
              stroke={resizeActive ? '#fb923c' : 'rgba(249, 115, 22, 0.72)'}
              strokeWidth={1.8 * invScale}
              strokeDasharray={`${4 * invScale} ${3 * invScale}`}
              pointerEvents="none"
            />

            {/* Orange Perimeter Handle (#f97316): drag to resize eye circle orbit radius */}
            <g
              transform={`translate(${resizePt.x}, ${resizePt.y})`}
              onPointerDown={(e) => startEyeResizeDrag(side, e)}
              onPointerEnter={() => setHoveredEyeResize(side)}
              onPointerLeave={() =>
                setHoveredEyeResize((curr) => (curr === side ? null : curr))
              }
              className={placingEyeStep === 'idle' ? 'cursor-ew-resize' : 'pointer-events-none'}
            >
              <circle r={17 * invScale} fill="transparent" pointerEvents="all" />
              <circle
                r={(resizeActive ? 10.5 : 8.5) * invScale}
                fill="#f97316"
                stroke="#ffffff"
                strokeWidth={2.2 * invScale}
                pointerEvents="none"
              />
              {(resizeActive || zoom >= 1.4) && (
                <text
                  x={14 * invScale}
                  y={4 * invScale}
                  textAnchor="start"
                  fill="#ffedd5"
                  fontSize={13 * invScale}
                  fontWeight="700"
                  pointerEvents="none"
                  style={{
                    paintOrder: 'stroke',
                    stroke: '#0f172a',
                    strokeWidth: `${4 * invScale}px`,
                  }}
                >
                  {(orbitR / 10).toFixed(1)}%
                </text>
              )}
            </g>

            {/* Cyan Inner Handle (#06b6d4): drag to scale eyeball/iris size independently */}
            <g
              transform={`translate(${irisResizePt.x}, ${irisResizePt.y})`}
              onPointerDown={(e) => startIrisResizeDrag(side, e)}
              onPointerEnter={() => setHoveredIrisResize(side)}
              onPointerLeave={() =>
                setHoveredIrisResize((curr) => (curr === side ? null : curr))
              }
              className={placingEyeStep === 'idle' ? 'cursor-ns-resize' : 'pointer-events-none'}
            >
              <circle r={16 * invScale} fill="transparent" pointerEvents="all" />
              <circle
                r={(irisResizeActive ? 9 : 7) * invScale}
                fill="#06b6d4"
                stroke="#ffffff"
                strokeWidth={2.0 * invScale}
                pointerEvents="none"
              />
              {(irisResizeActive || zoom >= 1.4 || Math.abs(irisScale - 1) > 0.02) && (
                <text
                  x={0}
                  y={18 * invScale}
                  textAnchor="middle"
                  fill="#cffafe"
                  fontSize={12 * invScale}
                  fontWeight="700"
                  pointerEvents="none"
                  style={{
                    paintOrder: 'stroke',
                    stroke: '#0f172a',
                    strokeWidth: `${4 * invScale}px`,
                  }}
                >
                  Iris {Math.round(irisScale * 100)}%
                </text>
              )}
            </g>
          </g>
        );
      })}

      {/* Optional Eye Rig Blink/Brow Ellipses when Eye Rig toggle is active */}
      {eyeRigAnchors && (
        <>
          <g
            transform={`translate(${leftEllipse.centerX}, ${leftEllipse.centerY}) rotate(${(leftEllipse.angle * 180) / Math.PI})`}
          >
            <ellipse
              cx={0}
              cy={0}
              rx={leftEllipse.rx}
              ry={leftEllipse.ry}
              fill="none"
              stroke={leftEyeGroupActive ? 'rgba(125, 211, 252, 0.92)' : 'rgba(56, 189, 248, 0.65)'}
              strokeWidth={(leftEyeGroupActive ? 2.4 : 1.7) * invScale}
              strokeDasharray={`${5 * invScale} ${4 * invScale}`}
              pointerEvents="none"
            />
          </g>

          <g
            transform={`translate(${rightEllipse.centerX}, ${rightEllipse.centerY}) rotate(${(rightEllipse.angle * 180) / Math.PI})`}
          >
            <ellipse
              cx={0}
              cy={0}
              rx={rightEllipse.rx}
              ry={rightEllipse.ry}
              fill="none"
              stroke={rightEyeGroupActive ? 'rgba(125, 211, 252, 0.92)' : 'rgba(56, 189, 248, 0.65)'}
              strokeWidth={(rightEyeGroupActive ? 2.4 : 1.7) * invScale}
              strokeDasharray={`${5 * invScale} ${4 * invScale}`}
              pointerEvents="none"
            />
          </g>
        </>
      )}

      {/* Eyebrow contour curves, iris rings, and inner-lip line when rig/detail overlay is active */}
      {eyeRigAnchors && (
        <g pointerEvents="none">
          <circle
            cx={full.leftEye.x}
            cy={full.leftEye.y}
            r={Math.max(3, Math.hypot(full.leftIrisRight.x - full.leftIrisLeft.x, full.leftIrisRight.y - full.leftIrisLeft.y) * 0.5)}
            fill="none"
            stroke="rgba(56, 189, 248, 0.65)"
            strokeWidth={1.3 * invScale}
          />
          <circle
            cx={full.rightEye.x}
            cy={full.rightEye.y}
            r={Math.max(3, Math.hypot(full.rightIrisRight.x - full.rightIrisLeft.x, full.rightIrisRight.y - full.rightIrisLeft.y) * 0.5)}
            fill="none"
            stroke="rgba(56, 189, 248, 0.65)"
            strokeWidth={1.3 * invScale}
          />
          <line
            x1={full.leftEye.x}
            y1={full.leftEye.y}
            x2={full.leftBrow.x}
            y2={full.leftBrow.y}
            stroke="rgba(129, 140, 248, 0.55)"
            strokeWidth={1.5 * invScale}
            strokeDasharray={`${3 * invScale} ${4 * invScale}`}
          />
          <path
            d={`M ${full.leftBrowTail.x} ${full.leftBrowTail.y} Q ${full.leftBrowPeak.x} ${full.leftBrowPeak.y - 3 * invScale} ${full.leftBrowInner.x} ${full.leftBrowInner.y}`}
            fill="none"
            stroke="rgba(129, 140, 248, 0.88)"
            strokeWidth={2.2 * invScale}
            strokeLinecap="round"
          />

          <line
            x1={full.rightEye.x}
            y1={full.rightEye.y}
            x2={full.rightBrow.x}
            y2={full.rightBrow.y}
            stroke="rgba(129, 140, 248, 0.55)"
            strokeWidth={1.5 * invScale}
            strokeDasharray={`${3 * invScale} ${4 * invScale}`}
          />
          <path
            d={`M ${full.rightBrowInner.x} ${full.rightBrowInner.y} Q ${full.rightBrowPeak.x} ${full.rightBrowPeak.y - 3 * invScale} ${full.rightBrowTail.x} ${full.rightBrowTail.y}`}
            fill="none"
            stroke="rgba(129, 140, 248, 0.88)"
            strokeWidth={2.2 * invScale}
            strokeLinecap="round"
          />
        </g>
      )}

      {/* Individual Left & Right Eye rotation handles (when Eye Rig is active) */}
      {eyeRigAnchors && (
        <g>
          {(
            [
              {
                target: 'left' as const,
                center: { x: leftEllipse.centerX, y: leftEllipse.centerY },
                handlePt: leftEyeRotateHandlePt,
                label: 'Rotate L Eye',
              },
              {
                target: 'right' as const,
                center: { x: rightEllipse.centerX, y: rightEllipse.centerY },
                handlePt: rightEyeRotateHandlePt,
                label: 'Rotate R Eye',
              },
            ] as const
          ).map(({ target, center, handlePt, label }) => {
            const active = rotatingEye === target || hoveredEyeRotate === target;
            return (
              <g key={target}>
                <line
                  x1={center.x}
                  y1={center.y}
                  x2={handlePt.x}
                  y2={handlePt.y}
                  stroke={active ? 'rgba(103, 232, 249, 0.92)' : 'rgba(34, 211, 238, 0.45)'}
                  strokeWidth={1.5 * invScale}
                  strokeDasharray={`${3 * invScale} ${3 * invScale}`}
                  pointerEvents="none"
                />
                <g
                  transform={`translate(${handlePt.x}, ${handlePt.y})`}
                  onPointerDown={(e) => startEyeRotateDrag(target, e)}
                  onPointerEnter={() => setHoveredEyeRotate(target)}
                  onPointerLeave={() =>
                    setHoveredEyeRotate((curr) => (curr === target ? null : curr))
                  }
                  className="cursor-grab active:cursor-grabbing"
                >
                  <circle r={15 * invScale} fill="transparent" pointerEvents="all" />
                  <circle
                    r={(active ? 9.5 : 7.8) * invScale}
                    fill={active ? 'rgba(34, 211, 238, 0.95)' : 'rgba(15, 23, 42, 0.8)'}
                    stroke="#22d3ee"
                    strokeWidth={1.8 * invScale}
                    pointerEvents="none"
                  />
                  <path
                    d={`M ${-3.2 * invScale} ${-1.2 * invScale} A ${3.5 * invScale} ${3.5 * invScale} 0 1 1 ${-2.0 * invScale} ${2.8 * invScale}`}
                    fill="none"
                    stroke={active ? '#0f172a' : '#cffafe'}
                    strokeWidth={1.4 * invScale}
                    strokeLinecap="round"
                    pointerEvents="none"
                  />
                  <polygon
                    points={`${-4.0 * invScale},${-2.8 * invScale} ${-1.3 * invScale},${-2.1 * invScale} ${-3.5 * invScale},${0.2 * invScale}`}
                    fill={active ? '#0f172a' : '#cffafe'}
                    pointerEvents="none"
                  />
                  {hoveredEyeRotate === target && rotatingEye !== target && (
                    <text
                      y={22 * invScale}
                      textAnchor="middle"
                      fill="#cffafe"
                      fontSize={13 * invScale}
                      fontWeight="600"
                      pointerEvents="none"
                      style={{
                        paintOrder: 'stroke',
                        stroke: '#0f172a',
                        strokeWidth: `${4 * invScale}px`,
                      }}
                    >
                      {label}
                    </text>
                  )}
                </g>
              </g>
            );
          })}
        </g>
      )}

      {/* Lip wireframe / contour guide (draggable as a whole mouth group) */}
      {detailedLipAnchors ? (
        <path
          d={lipRingPath}
          fill={mouthGroupActive ? 'rgba(52, 211, 153, 0.28)' : 'rgba(52, 211, 153, 0.14)'}
          stroke={mouthGroupActive ? 'rgba(110, 231, 183, 0.98)' : 'rgba(255, 255, 255, 0.88)'}
          strokeWidth={(mouthGroupActive ? 2.8 : 2.2) * invScale}
          strokeDasharray={`${7 * invScale} ${5 * invScale}`}
          pointerEvents="all"
          onPointerDown={handleMouthGroupPointerDown}
          onPointerEnter={() => setHoveredMouthGroup(true)}
          onPointerLeave={() => setHoveredMouthGroup(false)}
          className="cursor-move"
        />
      ) : (
        <polygon
          points={`${full.mouthLeft.x},${full.mouthLeft.y} ${full.upperLip.x},${full.upperLip.y} ${full.mouthRight.x},${full.mouthRight.y} ${full.lowerLip.x},${full.lowerLip.y}`}
          fill={mouthGroupActive ? 'rgba(52, 211, 153, 0.28)' : 'rgba(52, 211, 153, 0.14)'}
          stroke={mouthGroupActive ? 'rgba(110, 231, 183, 0.98)' : 'rgba(255, 255, 255, 0.8)'}
          strokeWidth={(mouthGroupActive ? 3.2 : 2.5) * invScale}
          strokeDasharray={`${8 * invScale} ${6 * invScale}`}
          pointerEvents="all"
          onPointerDown={handleMouthGroupPointerDown}
          onPointerEnter={() => setHoveredMouthGroup(true)}
          onPointerLeave={() => setHoveredMouthGroup(false)}
          className="cursor-move"
        />
      )}

      {/* Subtle whole-mouth center move crosshair */}
      <g
        transform={`translate(${mouthCenterX}, ${mouthCenterY})`}
        pointerEvents="none"
        opacity={mouthGroupActive || rotatingMouth ? 0.95 : 0.65}
      >
        <line
          x1={-7 * invScale}
          y1={0}
          x2={7 * invScale}
          y2={0}
          stroke="#6ee7b7"
          strokeWidth={1.8 * invScale}
        />
        <line
          x1={0}
          y1={-7 * invScale}
          x2={0}
          y2={7 * invScale}
          stroke="#6ee7b7"
          strokeWidth={1.8 * invScale}
        />
      </g>

      {/* Whole-mouth rotation stem & handle */}
      {(!activeOrganTab || activeOrganTab === 'all' || activeOrganTab === 'mouth') && (
        <>
          <line
            x1={full.mouthRight.x}
            y1={full.mouthRight.y}
            x2={mouthRotateHandlePt.x}
            y2={mouthRotateHandlePt.y}
            stroke={
              rotatingMouth || hoveredMouthRotate
                ? 'rgba(110, 231, 183, 0.95)'
                : 'rgba(52, 211, 153, 0.58)'
            }
            strokeWidth={1.8 * invScale}
            strokeDasharray={`${3 * invScale} ${3 * invScale}`}
            pointerEvents="none"
          />
          <g
            transform={`translate(${mouthRotateHandlePt.x}, ${mouthRotateHandlePt.y})`}
            onPointerDown={startMouthRotateDrag}
            onPointerEnter={() => setHoveredMouthRotate(true)}
            onPointerLeave={() => setHoveredMouthRotate(false)}
            className="cursor-grab active:cursor-grabbing"
          >
            <circle r={18 * invScale} fill="transparent" pointerEvents="all" />
            <circle
              r={(rotatingMouth || hoveredMouthRotate ? 11 : 9) * invScale}
              fill={
                rotatingMouth || hoveredMouthRotate
                  ? 'rgba(52, 211, 153, 0.95)'
                  : 'rgba(15, 23, 42, 0.82)'
              }
              stroke="#34d399"
              strokeWidth={2.0 * invScale}
              pointerEvents="none"
            />
            <path
              d={`M ${-3.8 * invScale} ${-1.5 * invScale} A ${4.2 * invScale} ${4.2 * invScale} 0 1 1 ${-2.4 * invScale} ${3.4 * invScale}`}
              fill="none"
              stroke={rotatingMouth || hoveredMouthRotate ? '#0f172a' : '#d1fae5'}
              strokeWidth={1.6 * invScale}
              strokeLinecap="round"
              pointerEvents="none"
            />
            <polygon
              points={`${-4.8 * invScale},${-3.4 * invScale} ${-1.6 * invScale},${-2.6 * invScale} ${-4.2 * invScale},${0.1 * invScale}`}
              fill={rotatingMouth || hoveredMouthRotate ? '#0f172a' : '#d1fae5'}
              pointerEvents="none"
            />
            {hoveredMouthRotate && !rotatingMouth && (
              <text
                y={-15 * invScale}
                textAnchor="middle"
                fill="#d1fae5"
                fontSize={14 * invScale}
                fontWeight="600"
                pointerEvents="none"
                style={{
                  paintOrder: 'stroke',
                  stroke: '#0f172a',
                  strokeWidth: `${4 * invScale}px`,
                }}
              >
                Rotate Mouth
              </text>
            )}
          </g>
        </>
      )}

      {/* Midline jaw guide */}
      <line
        x1={full.lowerLip.x}
        y1={full.lowerLip.y}
        x2={full.chinBottom.x}
        y2={full.chinBottom.y}
        stroke="rgba(167, 139, 250, 0.85)"
        strokeWidth={2.2 * invScale}
        strokeDasharray={`${6 * invScale} ${6 * invScale}`}
        pointerEvents="none"
      />

      {visibleAnchors.map(({ key, label, color, sub, organ }) => {
        const pt = full[key];
        const isEyeCenter = key === 'leftEye' || key === 'rightEye';
        const isActive =
          draggingKey === key ||
          (key === 'leftEye' && draggingEyeGroup === 'left') ||
          (key === 'rightEye' && draggingEyeGroup === 'right');
        const isHovered = hoveredKey === key;
        const isSelected = selectedAnchorKey === key;
        const isOrganMatch =
          !activeOrganTab ||
          activeOrganTab === 'all' ||
          (activeOrganTab === 'mouth' && (organ === 'mouth' || key === 'chinBottom')) ||
          (activeOrganTab === 'chin' && key === 'chinBottom') ||
          (activeOrganTab === 'eyebrows' && organ === 'eyebrows') ||
          (activeOrganTab === 'eyes' && organ === 'eyes') ||
          (activeOrganTab === 'glasses' && false) ||
          (activeOrganTab === 'body' && false);

        const nodeOpacity = isSelected ? 1 : isOrganMatch ? 1 : 0.22;
        const baseOuter = sub ? 9.5 : isEyeCenter ? 12.5 : 14.5;
        const outerR = (isActive || isSelected ? baseOuter + 4.5 : isHovered ? baseOuter + 2 : baseOuter) * invScale;
        const innerR = (sub ? 2.8 : isEyeCenter ? 5.2 : 4) * invScale;
        const strokeW = (sub ? 2.4 : isEyeCenter ? 2.8 : 3.4) * invScale;
        const fontSize = (sub ? 14 : 19) * invScale;
        const labelOffset = (sub && (key.startsWith('lower') || key.endsWith('Outer')) ? 22 : isEyeCenter ? -18 : -17) * invScale;
        const showLabel = isSelected || isHovered || (isOrganMatch && (!sub || zoom >= 1.35));

        return (
          <g
            key={key}
            transform={`translate(${pt.x}, ${pt.y})`}
            opacity={nodeOpacity}
            onPointerDown={(e) => handlePointerDown(key, e)}
            onPointerEnter={() => setHoveredKey(key)}
            onPointerLeave={() => setHoveredKey((curr) => (curr === key ? null : curr))}
            className="cursor-pointer active:cursor-grabbing"
          >
            {/* Larger invisible hit area for easy touch/mouse grabbing */}
            <circle
              r={(sub ? 18 : 25) * invScale}
              fill="transparent"
              pointerEvents="all"
            />
            {isSelected && (
              <circle
                r={outerR + 7 * invScale}
                fill="none"
                stroke="#38bdf8"
                strokeWidth={2.6 * invScale}
                strokeDasharray={`${5 * invScale} ${4 * invScale}`}
                pointerEvents="none"
              />
            )}
            <circle
              r={outerR}
              fill={isSelected ? '#0284c7' : isEyeCenter ? '#a855f7' : 'rgba(15, 23, 42, 0.74)'}
              stroke={isSelected ? '#38bdf8' : isEyeCenter ? '#ffffff' : color}
              strokeWidth={isSelected ? strokeW + 1.2 * invScale : strokeW}
              pointerEvents="none"
            />
            <circle
              r={innerR}
              fill={isSelected ? '#ffffff' : isEyeCenter ? '#f3e8ff' : color}
              pointerEvents="none"
            />
            {showLabel && (
              <text
                y={labelOffset}
                textAnchor="middle"
                fill={isSelected ? '#38bdf8' : '#ffffff'}
                fontSize={fontSize}
                fontWeight={isSelected ? '700' : '600'}
                pointerEvents="none"
                style={{
                  paintOrder: 'stroke',
                  stroke: '#0f172a',
                  strokeWidth: `${4 * invScale}px`,
                }}
              >
                {label}
              </text>
            )}
            {isSelected && (
              <g pointerEvents="none">
                <rect
                  x={-34 * invScale}
                  y={labelOffset - (labelOffset < 0 ? 17 : -7) * invScale}
                  width={68 * invScale}
                  height={14 * invScale}
                  rx={3 * invScale}
                  fill="rgba(14, 165, 233, 0.95)"
                />
                <text
                  y={labelOffset - (labelOffset < 0 ? 6.5 : -17.5) * invScale}
                  textAnchor="middle"
                  fill="#ffffff"
                  fontSize={9.5 * invScale}
                  fontWeight="700"
                >
                  X:{Math.round(pt.x)} Y:{Math.round(pt.y)}
                </text>
              </g>
            )}
          </g>
        );
      })}

      {/* Live eye radius % readout HUD during orange perimeter handle drag */}
      {eyeResizeHud && (
        <g pointerEvents="none">
          <circle
            cx={eyeResizeHud.cx}
            cy={eyeResizeHud.cy}
            r={eyeResizeHud.r}
            fill="none"
            stroke="#fb923c"
            strokeWidth={2 * invScale}
            strokeDasharray={`${4 * invScale} ${4 * invScale}`}
          />
          <text
            x={eyeResizeHud.cx}
            y={eyeResizeHud.cy - eyeResizeHud.r - 14 * invScale}
            textAnchor="middle"
            fill="#ffedd5"
            fontSize={16 * invScale}
            fontWeight="700"
            style={{
              paintOrder: 'stroke',
              stroke: '#0f172a',
              strokeWidth: `${5 * invScale}px`,
            }}
          >
            Eye Radius {eyeResizeHud.pct.toFixed(1)}%
          </text>
        </g>
      )}

      {/* Live iris scale % readout HUD during cyan inner handle drag */}
      {irisResizeHud && (
        <g pointerEvents="none">
          <circle
            cx={irisResizeHud.cx}
            cy={irisResizeHud.cy}
            r={irisResizeHud.irisR}
            fill="none"
            stroke="#22d3ee"
            strokeWidth={2.2 * invScale}
            strokeDasharray={`${4 * invScale} ${3 * invScale}`}
          />
          <text
            x={irisResizeHud.cx}
            y={irisResizeHud.cy - irisResizeHud.irisR - 14 * invScale}
            textAnchor="middle"
            fill="#cffafe"
            fontSize={16 * invScale}
            fontWeight="700"
            style={{
              paintOrder: 'stroke',
              stroke: '#0f172a',
              strokeWidth: `${5 * invScale}px`,
            }}
          >
            Iris Size {irisResizeHud.pct}%
          </text>
        </g>
      )}

      {/* Live rotation pivot & angle readout HUD during interactive drag */}
      {rotationHud && (
        <g pointerEvents="none">
          <line
            x1={rotationHud.pivot.x}
            y1={rotationHud.pivot.y}
            x2={rotationHud.handlePt.x}
            y2={rotationHud.handlePt.y}
            stroke={rotationHud.color}
            strokeWidth={1.8 * invScale}
            strokeDasharray={`${4 * invScale} ${4 * invScale}`}
            opacity={0.9}
          />
          <circle
            cx={rotationHud.pivot.x}
            cy={rotationHud.pivot.y}
            r={6 * invScale}
            fill="rgba(15, 23, 42, 0.85)"
            stroke={rotationHud.color}
            strokeWidth={2 * invScale}
          />
          <text
            x={rotationHud.pivot.x}
            y={rotationHud.pivot.y - 16 * invScale}
            textAnchor="middle"
            fill="#ffffff"
            fontSize={16 * invScale}
            fontWeight="700"
            style={{
              paintOrder: 'stroke',
              stroke: '#0f172a',
              strokeWidth: `${5 * invScale}px`,
            }}
          >
            {rotationHud.deg > 0 ? `+${rotationHud.deg}°` : `${rotationHud.deg}°`}
          </text>
        </g>
      )}
        </>
      )}

      {/* ------------------------------------------------------------- */}
      {/* Glasses Frame Layer, Protection Mask & Calibration Handles    */}
      {/* ------------------------------------------------------------- */}
      {(() => {
        const rawCfg = getGlassesConfig(landmarks);
        const glassesCfg = isolateGlasses ? { ...rawCfg, enabled: true } : rawCfg;
        if (!glassesCfg.enabled && !isolateGlasses) return null;

        const leftLens = glassesCfg.left;
        const rightLens = glassesCfg.right;
        const rimThick = glassesCfg.rimThickness;
        const bridgeY = (leftLens.cy + rightLens.cy) * 0.5 + glassesCfg.bridgeYOffset * leftLens.ry;

        const startGlassesDrag = (side: 'left' | 'right', e: React.PointerEvent) => {
          if (placingEyeStep !== 'idle') return;
          e.preventDefault();
          e.stopPropagation();
          const pt = clampPoint(e.clientX, e.clientY);
          if (!pt) return;
          captureSvgPointer(e.pointerId);
          activeDragRef.current = {
            kind: 'dragGlasses',
            side,
            pointerId: e.pointerId,
            startPt: pt,
            snapshot: cloneLandmarks(landmarks),
          };
          setDraggingGlassesHandle({ side, kind: 'center' });
        };

        const startResizeWidth = (side: 'left' | 'right', center: Point2D, startRx: number, e: React.PointerEvent) => {
          if (placingEyeStep !== 'idle') return;
          e.preventDefault();
          e.stopPropagation();
          const pt = clampPoint(e.clientX, e.clientY);
          if (!pt) return;
          captureSvgPointer(e.pointerId);
          activeDragRef.current = {
            kind: 'resizeGlassesWidth',
            side,
            pointerId: e.pointerId,
            center,
            startRx,
            startPt: pt,
            snapshot: cloneLandmarks(landmarks),
          };
          setDraggingGlassesHandle({ side, kind: 'width' });
        };

        const startResizeHeight = (side: 'left' | 'right', center: Point2D, startRy: number, e: React.PointerEvent) => {
          if (placingEyeStep !== 'idle') return;
          e.preventDefault();
          e.stopPropagation();
          const pt = clampPoint(e.clientX, e.clientY);
          if (!pt) return;
          captureSvgPointer(e.pointerId);
          activeDragRef.current = {
            kind: 'resizeGlassesHeight',
            side,
            pointerId: e.pointerId,
            center,
            startRy,
            startPt: pt,
            snapshot: cloneLandmarks(landmarks),
          };
          setDraggingGlassesHandle({ side, kind: 'height' });
        };

        const startResizeRim = (side: 'left' | 'right', center: Point2D, lensRy: number, e: React.PointerEvent) => {
          if (placingEyeStep !== 'idle') return;
          e.preventDefault();
          e.stopPropagation();
          const pt = clampPoint(e.clientX, e.clientY);
          if (!pt) return;
          captureSvgPointer(e.pointerId);
          activeDragRef.current = {
            kind: 'resizeGlassesRim',
            side,
            pointerId: e.pointerId,
            center,
            lensRy,
            startRim: rimThick,
            startPt: pt,
            snapshot: cloneLandmarks(landmarks),
          };
          setDraggingGlassesHandle({ side, kind: 'rim' });
        };

        // Bridge geometry
        const leftInnerX = leftLens.cx + leftLens.rx * 0.85;
        const rightInnerX = rightLens.cx - rightLens.rx * 0.85;
        const bridgeMinX = Math.min(leftInnerX, rightInnerX);
        const bridgeMaxX = Math.max(leftInnerX, rightInnerX);
        const bridgeW = Math.max(1, bridgeMaxX - bridgeMinX);
        const bridgeH = Math.max(4, glassesCfg.bridgeWidth);

        // Temples geometry
        const leftOuterX = leftLens.cx - leftLens.rx;
        const rightOuterX = rightLens.cx + rightLens.rx;
        const templeY = leftLens.cy - leftLens.ry * 0.25;
        const templeThick = Math.max(3, rimThick * 0.65);

        return (
          <g pointerEvents="all">
            <defs>
              <pattern
                id="glasses-protect-stripes"
                width={14 * invScale}
                height={14 * invScale}
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(45)"
              >
                <line
                  x1={0}
                  y1={0}
                  x2={0}
                  y2={14 * invScale}
                  stroke="#f59e0b"
                  strokeWidth={2.4 * invScale}
                  strokeOpacity={0.45}
                />
              </pattern>
            </defs>

            {/* In isolation mode, dim the avatar backdrop slightly for high-contrast calibration */}
            {isolateGlasses && (
              <rect
                x={0}
                y={0}
                width={1000}
                height={1000}
                fill="rgba(15, 23, 42, 0.40)"
                pointerEvents="none"
              />
            )}

            {/* Top Isolation Header Badge */}
            {isolateGlasses && (
              <g pointerEvents="none">
                <rect
                  x={120}
                  y={24}
                  width={760}
                  height={52 * invScale}
                  rx={14 * invScale}
                  fill="rgba(15, 23, 42, 0.90)"
                  stroke="#f59e0b"
                  strokeWidth={2.2 * invScale}
                />
                <text
                  x={500}
                  y={24 + 22 * invScale}
                  textAnchor="middle"
                  fill="#fde68a"
                  fontSize={14 * invScale}
                  fontWeight="800"
                >
                  👓 GLASSES ISOLATION &amp; PROTECTION MASK (镜框校准与防形变保护区)
                </text>
                <text
                  x={500}
                  y={24 + 40 * invScale}
                  textAnchor="middle"
                  fill="#fef3c7"
                  fontSize={11.5 * invScale}
                  fontWeight="500"
                >
                  Underlying features isolated · Amber mask area completely blocks eyebrow &amp; eye warp (形变冻结保护区)
                </text>
              </g>
            )}

            {/* Protection Mask Layers (Rendered underneath lenses) */}
            {/* 1. Bridge Protection Band */}
            {glassesCfg.bridgeWidth > 0 && (
              <rect
                x={bridgeMinX}
                y={bridgeY - (bridgeH * 0.5 + rimThick * 0.35)}
                width={bridgeW}
                height={bridgeH + rimThick * 0.7}
                rx={4 * invScale}
                fill="url(#glasses-protect-stripes)"
                stroke="#f59e0b"
                strokeWidth={1.8 * invScale}
                strokeDasharray={`${4 * invScale} ${3 * invScale}`}
                pointerEvents="none"
              />
            )}

            {/* 2. Temples Protection Band */}
            {glassesCfg.templeLength > 0 && (
              <>
                <rect
                  x={leftOuterX - glassesCfg.templeLength}
                  y={templeY - templeThick * 0.5}
                  width={glassesCfg.templeLength}
                  height={templeThick}
                  rx={3 * invScale}
                  fill="url(#glasses-protect-stripes)"
                  stroke="#f59e0b"
                  strokeWidth={1.8 * invScale}
                  strokeDasharray={`${4 * invScale} ${3 * invScale}`}
                  pointerEvents="none"
                />
                <rect
                  x={rightOuterX}
                  y={templeY - templeThick * 0.5}
                  width={glassesCfg.templeLength}
                  height={templeThick}
                  rx={3 * invScale}
                  fill="url(#glasses-protect-stripes)"
                  stroke="#f59e0b"
                  strokeWidth={1.8 * invScale}
                  strokeDasharray={`${4 * invScale} ${3 * invScale}`}
                  pointerEvents="none"
                />
              </>
            )}

            {/* 3. Render each lens (Left and Right) */}
            {(['left', 'right'] as const).map((side) => {
              const lens = side === 'left' ? leftLens : rightLens;
              const outerRx = lens.rx + rimThick;
              const outerRy = lens.ry + rimThick;
              const rad = (lens.tiltDeg * Math.PI) / 180;
              const cosR = Math.cos(rad);
              const sinR = Math.sin(rad);
              const getRotated = (lx: number, ly: number) => ({
                x: lens.cx + (lx * cosR - ly * sinR),
                y: lens.cy + (lx * sinR + ly * cosR),
              });

              const isRect =
                glassesCfg.preset === 'rectangular' ||
                glassesCfg.preset === 'square' ||
                lens.cornerRadius < 0.75;
              const outerCr = Math.min(outerRx, outerRy) * Math.max(0.12, lens.cornerRadius);
              const innerCr = Math.min(lens.rx, lens.ry) * Math.max(0.12, lens.cornerRadius);

              const widthPt = getRotated(lens.rx, 0);
              const heightPt = getRotated(0, lens.ry);
              const rimPt = getRotated(0, -outerRy);

              const isDraggingThis = draggingGlassesHandle?.side === side;
              const isCenterActive =
                (isDraggingThis && draggingGlassesHandle?.kind === 'center') ||
                (hoveredGlassesHandle?.side === side && hoveredGlassesHandle?.kind === 'center');
              const isWidthActive =
                (isDraggingThis && draggingGlassesHandle?.kind === 'width') ||
                (hoveredGlassesHandle?.side === side && hoveredGlassesHandle?.kind === 'width');
              const isHeightActive =
                (isDraggingThis && draggingGlassesHandle?.kind === 'height') ||
                (hoveredGlassesHandle?.side === side && hoveredGlassesHandle?.kind === 'height');
              const isRimActive =
                (isDraggingThis && draggingGlassesHandle?.kind === 'rim') ||
                (hoveredGlassesHandle?.side === side && hoveredGlassesHandle?.kind === 'rim');

              return (
                <g key={side}>
                  {/* Outer Protection Boundary (Deformation Freeze Region) */}
                  {isRect ? (
                    <g transform={`rotate(${lens.tiltDeg}, ${lens.cx}, ${lens.cy})`}>
                      <rect
                        x={lens.cx - outerRx}
                        y={lens.cy - outerRy}
                        width={outerRx * 2}
                        height={outerRy * 2}
                        rx={outerCr}
                        fill="rgba(245, 158, 11, 0.20)"
                        stroke="#f59e0b"
                        strokeWidth={2.4 * invScale}
                        strokeDasharray={`${6 * invScale} ${4 * invScale}`}
                        pointerEvents="none"
                      />
                      <rect
                        x={lens.cx - outerRx}
                        y={lens.cy - outerRy}
                        width={outerRx * 2}
                        height={outerRy * 2}
                        rx={outerCr}
                        fill="url(#glasses-protect-stripes)"
                        pointerEvents="none"
                      />
                    </g>
                  ) : (
                    <g transform={`rotate(${lens.tiltDeg}, ${lens.cx}, ${lens.cy})`}>
                      <ellipse
                        cx={lens.cx}
                        cy={lens.cy}
                        rx={outerRx}
                        ry={outerRy}
                        fill="rgba(245, 158, 11, 0.20)"
                        stroke="#f59e0b"
                        strokeWidth={2.4 * invScale}
                        strokeDasharray={`${6 * invScale} ${4 * invScale}`}
                        pointerEvents="none"
                      />
                      <ellipse
                        cx={lens.cx}
                        cy={lens.cy}
                        rx={outerRx}
                        ry={outerRy}
                        fill="url(#glasses-protect-stripes)"
                        pointerEvents="none"
                      />
                    </g>
                  )}

                  {/* Inner Lens Aperture / Rim Boundary */}
                  {isRect ? (
                    <rect
                      x={lens.cx - lens.rx}
                      y={lens.cy - lens.ry}
                      width={lens.rx * 2}
                      height={lens.ry * 2}
                      rx={innerCr}
                      transform={`rotate(${lens.tiltDeg}, ${lens.cx}, ${lens.cy})`}
                      fill="rgba(56, 189, 248, 0.08)"
                      stroke="#38bdf8"
                      strokeWidth={2.2 * invScale}
                      pointerEvents="none"
                    />
                  ) : (
                    <ellipse
                      cx={lens.cx}
                      cy={lens.cy}
                      rx={lens.rx}
                      ry={lens.ry}
                      transform={`rotate(${lens.tiltDeg}, ${lens.cx}, ${lens.cy})`}
                      fill="rgba(56, 189, 248, 0.08)"
                      stroke="#38bdf8"
                      strokeWidth={2.2 * invScale}
                      pointerEvents="none"
                    />
                  )}

                  {/* Half-Rim top-only dashed bottom marker */}
                  {glassesCfg.halfRimTopOnly && (
                    <line
                      x1={lens.cx - lens.rx}
                      y1={lens.cy}
                      x2={lens.cx + lens.rx}
                      y2={lens.cy}
                      transform={`rotate(${lens.tiltDeg}, ${lens.cx}, ${lens.cy})`}
                      stroke="rgba(245, 158, 11, 0.6)"
                      strokeWidth={1.5 * invScale}
                      strokeDasharray={`${3 * invScale} ${3 * invScale}`}
                      pointerEvents="none"
                    />
                  )}

                  {/* Stem lines connecting handles */}
                  {/* Width stem */}
                  <line
                    x1={lens.cx}
                    y1={lens.cy}
                    x2={widthPt.x}
                    y2={widthPt.y}
                    stroke={isWidthActive ? '#38bdf8' : 'rgba(56, 189, 248, 0.5)'}
                    strokeWidth={1.5 * invScale}
                    strokeDasharray={`${3 * invScale} ${2.5 * invScale}`}
                    pointerEvents="none"
                  />
                  {/* Height stem */}
                  <line
                    x1={lens.cx}
                    y1={lens.cy}
                    x2={heightPt.x}
                    y2={heightPt.y}
                    stroke={isHeightActive ? '#10b981' : 'rgba(16, 185, 129, 0.5)'}
                    strokeWidth={1.5 * invScale}
                    strokeDasharray={`${3 * invScale} ${2.5 * invScale}`}
                    pointerEvents="none"
                  />
                  {/* Rim stem */}
                  <line
                    x1={lens.cx}
                    y1={lens.cy}
                    x2={rimPt.x}
                    y2={rimPt.y}
                    stroke={isRimActive ? '#f59e0b' : 'rgba(245, 158, 11, 0.5)'}
                    strokeWidth={1.5 * invScale}
                    strokeDasharray={`${3 * invScale} ${2.5 * invScale}`}
                    pointerEvents="none"
                  />

                  {/* 1. Center Anchor Handle */}
                  <g
                    transform={`translate(${lens.cx}, ${lens.cy})`}
                    onPointerDown={(e) => startGlassesDrag(side, e)}
                    onPointerEnter={() => setHoveredGlassesHandle({ side, kind: 'center' })}
                    onPointerLeave={() =>
                      setHoveredGlassesHandle((curr) =>
                        curr?.side === side && curr?.kind === 'center' ? null : curr
                      )
                    }
                    className="cursor-move"
                  >
                    <circle r={20 * invScale} fill="transparent" pointerEvents="all" />
                    <circle
                      r={(isCenterActive ? 10 : 8) * invScale}
                      fill="#f59e0b"
                      stroke="#ffffff"
                      strokeWidth={2.4 * invScale}
                    />
                    <circle r={2.5 * invScale} fill="#ffffff" pointerEvents="none" />
                    <text
                      y={-14 * invScale}
                      textAnchor="middle"
                      fill="#fde68a"
                      fontSize={12.5 * invScale}
                      fontWeight="700"
                      style={{
                        paintOrder: 'stroke',
                        stroke: '#0f172a',
                        strokeWidth: `${4 * invScale}px`,
                      }}
                    >
                      {side === 'left' ? 'L Center (左中心)' : 'R Center (右中心)'}
                    </text>
                  </g>

                  {/* 2. Width Radius Handle (长/半宽 rx) */}
                  <g
                    transform={`translate(${widthPt.x}, ${widthPt.y})`}
                    onPointerDown={(e) => startResizeWidth(side, { x: lens.cx, y: lens.cy }, lens.rx, e)}
                    onPointerEnter={() => setHoveredGlassesHandle({ side, kind: 'width' })}
                    onPointerLeave={() =>
                      setHoveredGlassesHandle((curr) =>
                        curr?.side === side && curr?.kind === 'width' ? null : curr
                      )
                    }
                    className="cursor-ew-resize"
                  >
                    <circle r={17 * invScale} fill="transparent" pointerEvents="all" />
                    <rect
                      x={-7 * invScale}
                      y={-7 * invScale}
                      width={14 * invScale}
                      height={14 * invScale}
                      rx={3.5 * invScale}
                      fill={isWidthActive ? '#38bdf8' : '#0284c7'}
                      stroke="#ffffff"
                      strokeWidth={2 * invScale}
                    />
                    <text
                      x={14 * invScale}
                      y={4.5 * invScale}
                      textAnchor="start"
                      fill="#bae6fd"
                      fontSize={11.5 * invScale}
                      fontWeight="700"
                      style={{
                        paintOrder: 'stroke',
                        stroke: '#0f172a',
                        strokeWidth: `${3.5 * invScale}px`,
                      }}
                    >
                      W:{lens.rx}
                    </text>
                  </g>

                  {/* 3. Height Radius Handle (高/半高 ry) */}
                  <g
                    transform={`translate(${heightPt.x}, ${heightPt.y})`}
                    onPointerDown={(e) => startResizeHeight(side, { x: lens.cx, y: lens.cy }, lens.ry, e)}
                    onPointerEnter={() => setHoveredGlassesHandle({ side, kind: 'height' })}
                    onPointerLeave={() =>
                      setHoveredGlassesHandle((curr) =>
                        curr?.side === side && curr?.kind === 'height' ? null : curr
                      )
                    }
                    className="cursor-ns-resize"
                  >
                    <circle r={17 * invScale} fill="transparent" pointerEvents="all" />
                    <rect
                      x={-7 * invScale}
                      y={-7 * invScale}
                      width={14 * invScale}
                      height={14 * invScale}
                      rx={3.5 * invScale}
                      fill={isHeightActive ? '#10b981' : '#059669'}
                      stroke="#ffffff"
                      strokeWidth={2 * invScale}
                    />
                    <text
                      y={18 * invScale}
                      textAnchor="middle"
                      fill="#a7f3d0"
                      fontSize={11.5 * invScale}
                      fontWeight="700"
                      style={{
                        paintOrder: 'stroke',
                        stroke: '#0f172a',
                        strokeWidth: `${3.5 * invScale}px`,
                      }}
                    >
                      H:{lens.ry}
                    </text>
                  </g>

                  {/* 4. Protection Rim Radius Handle (外扩保护厚度 rimThickness) */}
                  <g
                    transform={`translate(${rimPt.x}, ${rimPt.y})`}
                    onPointerDown={(e) => startResizeRim(side, { x: lens.cx, y: lens.cy }, lens.ry, e)}
                    onPointerEnter={() => setHoveredGlassesHandle({ side, kind: 'rim' })}
                    onPointerLeave={() =>
                      setHoveredGlassesHandle((curr) =>
                        curr?.side === side && curr?.kind === 'rim' ? null : curr
                      )
                    }
                    className="cursor-ns-resize"
                  >
                    <circle r={17 * invScale} fill="transparent" pointerEvents="all" />
                    <polygon
                      points={`0,${-8 * invScale} ${7.5 * invScale},${-2 * invScale} ${4.5 * invScale},${7 * invScale} ${-4.5 * invScale},${7 * invScale} ${-7.5 * invScale},${-2 * invScale}`}
                      fill={isRimActive ? '#fbbf24' : '#d97706'}
                      stroke="#ffffff"
                      strokeWidth={2 * invScale}
                    />
                    <text
                      y={-14 * invScale}
                      textAnchor="middle"
                      fill="#fef08a"
                      fontSize={11.5 * invScale}
                      fontWeight="700"
                      style={{
                        paintOrder: 'stroke',
                        stroke: '#0f172a',
                        strokeWidth: `${3.5 * invScale}px`,
                      }}
                    >
                      Rim:+{rimThick}
                    </text>
                  </g>
                </g>
              );
            })}

            {/* Inner Bridge Line */}
            {glassesCfg.bridgeWidth > 0 && (
              <line
                x1={leftInnerX}
                y1={bridgeY}
                x2={rightInnerX}
                y2={bridgeY}
                stroke="#38bdf8"
                strokeWidth={Math.max(2, glassesCfg.bridgeWidth * 0.45) * invScale}
                pointerEvents="none"
              />
            )}

            {/* Real-Time Drag HUD Tooltip */}
            {glassesHud && (
              <g
                transform={`translate(${glassesHud.x}, ${glassesHud.y})`}
                pointerEvents="none"
              >
                <rect
                  x={-110 * invScale}
                  y={-38 * invScale}
                  width={220 * invScale}
                  height={42 * invScale}
                  rx={8 * invScale}
                  fill="rgba(15, 23, 42, 0.94)"
                  stroke="#f59e0b"
                  strokeWidth={2 * invScale}
                />
                <text
                  x={0}
                  y={-22 * invScale}
                  textAnchor="middle"
                  fill="#fde68a"
                  fontSize={11.5 * invScale}
                  fontWeight="700"
                >
                  {glassesHud.title}
                </text>
                <text
                  x={0}
                  y={-7 * invScale}
                  textAnchor="middle"
                  fill="#ffffff"
                  fontSize={12 * invScale}
                  fontWeight="800"
                >
                  {glassesHud.detail}
                </text>
              </g>
            )}
          </g>
        );
      })()}
    </svg>
  );
}
