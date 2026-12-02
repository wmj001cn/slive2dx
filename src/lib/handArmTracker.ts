import type { HandKeypoints21, HandPoseClass, Point2D } from '../types';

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

/**
 * Derives a full anatomically constrained 21-keypoint hand skeleton from wrist and pose state.
 */
export function deriveHandKeypoints21(
  wrist: Point2D,
  isLeft: boolean,
  poseClass: HandPoseClass = 'open-palm',
  scaleFactor = 1.0
): HandKeypoints21 {
  const wx = wrist.x;
  const wy = wrist.y;
  const dir = isLeft ? -1 : 1;
  const span = 42 * scaleFactor;

  const fingerLen = poseClass === 'fist' ? span * 0.38 : poseClass === 'counting' ? span * 0.72 : span * 0.88;
  const spread = isLeft ? 1 : -1;

  const makeFinger = (baseAngle: number, length: number) => {
    const mcp: Point2D = {
      x: roundSub(wx + Math.cos(baseAngle) * length * 0.35 * dir),
      y: roundSub(wy - Math.sin(Math.abs(baseAngle)) * length * 0.35 - 12),
    };
    const pip: Point2D = {
      x: roundSub(mcp.x + Math.cos(baseAngle) * length * 0.3 * dir),
      y: roundSub(mcp.y - Math.sin(Math.abs(baseAngle)) * length * 0.3 - 10),
    };
    const dip: Point2D = {
      x: roundSub(pip.x + Math.cos(baseAngle) * length * 0.2 * dir),
      y: roundSub(pip.y - Math.sin(Math.abs(baseAngle)) * length * 0.2 - 8),
    };
    const tip: Point2D = {
      x: roundSub(dip.x + Math.cos(baseAngle) * length * 0.15 * dir),
      y: roundSub(dip.y - Math.sin(Math.abs(baseAngle)) * length * 0.15 - 6),
    };
    return { mcp, pip, dip, tip };
  };

  const thumb = makeFinger(0.65 * spread, fingerLen * 0.85);
  const index = makeFinger(0.28 * spread, fingerLen);
  const middle = makeFinger(0.02 * spread, fingerLen * 1.08);
  const ring = makeFinger(-0.24 * spread, fingerLen * 0.98);
  const pinky = makeFinger(-0.52 * spread, fingerLen * 0.82);

  return {
    wrist: { x: wx, y: wy },
    thumbMcp: thumb.mcp,
    thumbPip: thumb.pip,
    thumbDip: thumb.dip,
    thumbTip: thumb.tip,
    indexMcp: index.mcp,
    indexPip: index.pip,
    indexDip: index.dip,
    indexTip: index.tip,
    middleMcp: middle.mcp,
    middlePip: middle.pip,
    middleDip: middle.dip,
    middleTip: middle.tip,
    ringMcp: ring.mcp,
    ringPip: ring.pip,
    ringDip: ring.dip,
    ringTip: ring.tip,
    pinkyMcp: pinky.mcp,
    pinkyPip: pinky.pip,
    pinkyDip: pinky.dip,
    pinkyTip: pinky.tip,
  };
}

interface HandStateKalman {
  keypoints: Record<string, { x: number; y: number; vx: number; vy: number }>;
  confidence: number;
}

/**
 * Temporal smoother and Kalman/EMA tracker for 21-keypoint hands and arms.
 */
export class HandArmTemporalTracker {
  private leftHandState: HandStateKalman | null = null;
  private rightHandState: HandStateKalman | null = null;

  reset() {
    this.leftHandState = null;
    this.rightHandState = null;
  }

  updateHand(
    curr: HandKeypoints21,
    isLeft: boolean,
    confidence: number
  ): HandKeypoints21 {
    const stateKey = isLeft ? 'left' : 'right';
    let st = isLeft ? this.leftHandState : this.rightHandState;

    const keys = Object.keys(curr) as Array<keyof HandKeypoints21>;
    const nextMap: Record<string, { x: number; y: number; vx: number; vy: number }> = {};
    const out: Record<string, Point2D> = {};

    const alpha = clamp(0.45 + confidence * 0.4, 0.35, 0.85);

    for (const k of keys) {
      const pt = curr[k];
      const prev = st?.keypoints[k];
      if (!prev) {
        nextMap[k] = { x: pt.x, y: pt.y, vx: 0, vy: 0 };
        out[k] = { ...pt };
        continue;
      }

      const predX = prev.x + prev.vx * 0.6;
      const predY = prev.y + prev.vy * 0.6;
      const measX = pt.x;
      const measY = pt.y;

      const nextX = predX + (measX - predX) * alpha;
      const nextY = predY + (measY - predY) * alpha;
      const instVx = nextX - prev.x;
      const instVy = nextY - prev.y;

      const smoothedPt = { x: roundSub(nextX), y: roundSub(nextY) };
      out[k] = smoothedPt;
      nextMap[k] = {
        x: nextX,
        y: nextY,
        vx: prev.vx * 0.5 + instVx * 0.5,
        vy: prev.vy * 0.5 + instVy * 0.5,
      };
    }

    const nextState: HandStateKalman = { keypoints: nextMap, confidence };
    if (isLeft) this.leftHandState = nextState;
    else this.rightHandState = nextState;

    return out as unknown as HandKeypoints21;
  }
}
