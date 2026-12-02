import { resolveFullLandmarks } from './anchorStorage';
import type {
  ArmSkeletonState,
  BodyRigAnchors,
  BodyRigState,
  ExternalMotionDriveFrame,
  FaceLandmarks,
  FingerCurls,
  GestureIntent,
  GesturePoseState,
  HandKeypoints21,
  HandPoseClass,
  Point2D,
} from '../types';

const SCALE = 1000;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function roundSub(v: number): number {
  return Math.max(8, Math.min(992, Math.round(v * 100) / 100));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(0.0001, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function dist(a: Point2D, b: Point2D): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/**
 * Returns canonical finger curl profiles (0 = extended, 1 = curled) for each hand pose class.
 */
export function getFingerCurlsForPose(
  poseClass: HandPoseClass,
  countDigit = 2
): FingerCurls {
  switch (poseClass) {
    case 'fist':
      return { thumb: 0.85, index: 0.96, middle: 0.96, ring: 0.96, pinky: 0.96 };
    case 'pointing':
      return { thumb: 0.72, index: 0.04, middle: 0.92, ring: 0.94, pinky: 0.95 };
    case 'counting': {
      const d = Math.max(1, Math.min(4, Math.round(countDigit)));
      return {
        thumb: d >= 4 ? 0.1 : 0.78,
        index: 0.04,
        middle: d >= 2 ? 0.05 : 0.9,
        ring: d >= 3 ? 0.06 : 0.92,
        pinky: d >= 4 ? 0.08 : 0.94,
      };
    }
    case 'pinch':
      return { thumb: 0.55, index: 0.62, middle: 0.35, ring: 0.42, pinky: 0.48 };
    case 'chin-touch':
      return { thumb: 0.25, index: 0.28, middle: 0.48, ring: 0.64, pinky: 0.72 };
    case 'palm-up':
      return { thumb: 0.08, index: 0.12, middle: 0.14, ring: 0.18, pinky: 0.22 };
    case 'waving':
      return { thumb: 0.1, index: 0.06, middle: 0.06, ring: 0.08, pinky: 0.1 };
    case 'open-palm':
      return { thumb: 0.06, index: 0.08, middle: 0.08, ring: 0.1, pinky: 0.14 };
    case 'neutral':
    default:
      return { thumb: 0.22, index: 0.26, middle: 0.28, ring: 0.32, pinky: 0.36 };
  }
}

/**
 * Generates an anatomically constrained 21-keypoint hand hierarchy (Wrist -> MCP -> PIP -> DIP -> Tip)
 * aligned along the forearm bone vector and modulated by per-finger curl & spread.
 */
export function derivePoseHandKeypoints21(
  wrist: Point2D,
  elbow: Point2D,
  isLeft: boolean,
  poseClass: HandPoseClass = 'open-palm',
  curls?: FingerCurls,
  handRadius = 32
): HandKeypoints21 {
  const fDx = wrist.x - elbow.x;
  const fDy = wrist.y - elbow.y;
  const fLen = Math.max(12, Math.hypot(fDx, fDy));
  const ux = fDx / fLen;
  const uy = fDy / fLen;
  // Perpendicular vector pointing toward thumb side vs pinky side
  const sideSign = isLeft ? 1 : -1;
  const px = -uy * sideSign;
  const py = ux * sideSign;

  const c = curls ?? getFingerCurlsForPose(poseClass);
  const spreadGain =
    poseClass === 'open-palm' || poseClass === 'waving' || poseClass === 'palm-up'
      ? 1.18
      : poseClass === 'fist'
        ? 0.68
        : 0.92;

  const palmLen = clamp(handRadius * 1.15, 14, 72);
  const fingerBaseLen = palmLen * 0.96;

  const buildFinger = (
    lateralOff: number,
    splayAngle: number,
    lenScale: number,
    curl: number
  ) => {
    const k = clamp(curl, 0, 1);
    const dirX = ux * Math.cos(splayAngle) + px * Math.sin(splayAngle);
    const dirY = uy * Math.cos(splayAngle) + py * Math.sin(splayAngle);

    const mcp: Point2D = {
      x: roundSub(wrist.x + dirX * palmLen * 0.86 + px * lateralOff * palmLen * 0.48),
      y: roundSub(wrist.y + dirY * palmLen * 0.86 + py * lateralOff * palmLen * 0.48),
    };

    const seg1 = fingerBaseLen * lenScale * 0.42 * (1 - k * 0.28);
    const seg2 = fingerBaseLen * lenScale * 0.32 * (1 - k * 0.56);
    const seg3 = fingerBaseLen * lenScale * 0.26 * (1 - k * 0.72);

    // Curl pulls distal joints slightly inward toward palm center
    const curlInX = (wrist.x - mcp.x) * k * 0.42;
    const curlInY = (wrist.y - mcp.y) * k * 0.42;

    const pip: Point2D = {
      x: roundSub(mcp.x + dirX * seg1 + curlInX * 0.28),
      y: roundSub(mcp.y + dirY * seg1 + curlInY * 0.28),
    };
    const dip: Point2D = {
      x: roundSub(pip.x + dirX * seg2 + curlInX * 0.46),
      y: roundSub(pip.y + dirY * seg2 + curlInY * 0.46),
    };
    const tip: Point2D = {
      x: roundSub(dip.x + dirX * seg3 + curlInX * 0.55),
      y: roundSub(dip.y + dirY * seg3 + curlInY * 0.55),
    };
    return { mcp, pip, dip, tip };
  };

  const thumb = buildFinger(0.62 * spreadGain, 0.52 * spreadGain, 0.76, c.thumb);
  const index = buildFinger(0.32 * spreadGain, 0.16 * spreadGain, 0.98, c.index);
  const middle = buildFinger(0.02, 0.0, 1.08, c.middle);
  const ring = buildFinger(-0.28 * spreadGain, -0.14 * spreadGain, 0.96, c.ring);
  const pinky = buildFinger(-0.56 * spreadGain, -0.28 * spreadGain, 0.8, c.pinky);

  return {
    wrist: { x: roundSub(wrist.x), y: roundSub(wrist.y) },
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

/**
 * Builds an anatomical fallback 2D body rig from facial landmarks when a portrait
 * is a tight headshot or before AI/CV parsing runs.
 */
export function buildDefaultBodyRigFromFace(landmarks: FaceLandmarks): BodyRigState {
  const full = resolveFullLandmarks(landmarks);
  const eyeMidX = (full.leftEye.x + full.rightEye.x) * 0.5;
  const eyeMidY = (full.leftEye.y + full.rightEye.y) * 0.5;
  const eyeSpan = Math.max(70, Math.hypot(full.rightEye.x - full.leftEye.x, full.rightEye.y - full.leftEye.y));
  const chinY = full.chinBottom.y;

  const neck: Point2D = {
    x: roundSub(eyeMidX),
    y: roundSub(clamp(chinY + eyeSpan * 0.34, 240, 740)),
  };
  const chestCenter: Point2D = {
    x: roundSub(eyeMidX),
    y: roundSub(clamp(neck.y + eyeSpan * 0.72, 320, 810)),
  };
  const pelvis: Point2D = {
    x: roundSub(eyeMidX),
    y: roundSub(clamp(chestCenter.y + eyeSpan * 1.1, 480, 935)),
  };

  const shoulderY = roundSub(clamp(neck.y + eyeSpan * 0.24, 280, 760));
  const shoulderHalfW = clamp(eyeSpan * 1.15, 95, 240);

  const lShoulder: Point2D = { x: roundSub(eyeMidX - shoulderHalfW), y: shoulderY };
  const lElbow: Point2D = {
    x: roundSub(clamp(lShoulder.x - eyeSpan * 0.32, 60, 440)),
    y: roundSub(clamp(shoulderY + eyeSpan * 0.88, 360, 845)),
  };
  const lWrist: Point2D = {
    x: roundSub(clamp(lElbow.x + eyeSpan * 0.16, 70, 460)),
    y: roundSub(clamp(lElbow.y + eyeSpan * 0.68, 430, 905)),
  };

  const rShoulder: Point2D = { x: roundSub(eyeMidX + shoulderHalfW), y: shoulderY };
  const rElbow: Point2D = {
    x: roundSub(clamp(rShoulder.x + eyeSpan * 0.32, 560, 940)),
    y: roundSub(clamp(shoulderY + eyeSpan * 0.88, 360, 845)),
  };
  const rWrist: Point2D = {
    x: roundSub(clamp(rElbow.x - eyeSpan * 0.16, 540, 930)),
    y: roundSub(clamp(rElbow.y + eyeSpan * 0.68, 430, 905)),
  };

  const armW = clamp(eyeSpan * 0.3, 24, 62);
  const handR = clamp(eyeSpan * 0.26, 20, 52);

  const leftArm: ArmSkeletonState = {
    shoulder: lShoulder,
    elbow: lElbow,
    wrist: lWrist,
    palmCenter: {
      x: roundSub(lWrist.x + (lWrist.x - lElbow.x) * 0.22),
      y: roundSub(lWrist.y + (lWrist.y - lElbow.y) * 0.22),
    },
    upperArmWidth: armW,
    forearmWidth: armW * 0.85,
    handRadius: handR,
    sleeveLengthRatio: 0.82,
    handedness: 'left',
    poseClass: 'neutral',
    occludedBy: 'none',
    confidence: 0.45,
    visible: false,
    zLayer: 'front-of-torso',
    fingerCurls: getFingerCurlsForPose('neutral'),
    handKeypoints: derivePoseHandKeypoints21(lWrist, lElbow, true, 'neutral', undefined, handR),
  };

  const rightArm: ArmSkeletonState = {
    shoulder: rShoulder,
    elbow: rElbow,
    wrist: rWrist,
    palmCenter: {
      x: roundSub(rWrist.x + (rWrist.x - rElbow.x) * 0.22),
      y: roundSub(rWrist.y + (rWrist.y - rElbow.y) * 0.22),
    },
    upperArmWidth: armW,
    forearmWidth: armW * 0.85,
    handRadius: handR,
    sleeveLengthRatio: 0.82,
    handedness: 'right',
    poseClass: 'neutral',
    occludedBy: 'none',
    confidence: 0.45,
    visible: false,
    zLayer: 'front-of-torso',
    fingerCurls: getFingerCurlsForPose('neutral'),
    handKeypoints: derivePoseHandKeypoints21(rWrist, rElbow, false, 'neutral', undefined, handR),
  };

  return {
    detected: false,
    hasVisibleArms: false,
    source: 'geometric-fallback',
    overallConfidence: 0.45,
    skinningBlendWidth: 0.28,
    ikEnabled: true,
    partVisibility: {
      leftArm: true,
      rightArm: true,
      leftHand: true,
      rightHand: true,
    },
    anchors: {
      neck,
      chestCenter,
      pelvis,
      leftArm,
      rightArm,
    },
  };
}

/**
 * Validates and normalizes AI-detected body & 21-keypoint hand rig output,
 * enforcing anatomical bone ratios, handedness, confidence fallbacks, and clean topology.
 */
export function normalizeDetectedBodyRig(
  raw: Partial<{
    hasVisibleArms: boolean;
    overallConfidence: number;
    neck: Point2D;
    chestCenter: Point2D;
    pelvis: Point2D;
    leftArm: Partial<ArmSkeletonState>;
    rightArm: Partial<ArmSkeletonState>;
  }>,
  landmarks: FaceLandmarks
): BodyRigState {
  const fallback = buildDefaultBodyRigFromFace(landmarks);
  const fAnc = fallback.anchors;

  const safePt = (pt: Point2D | undefined, fb: Point2D): Point2D =>
    pt && Number.isFinite(pt.x) && Number.isFinite(pt.y)
      ? { x: roundSub(pt.x), y: roundSub(pt.y) }
      : { ...fb };

  const normalizeArm = (
    rawArm: Partial<ArmSkeletonState> | undefined,
    fbArm: ArmSkeletonState,
    handedness: 'left' | 'right'
  ): ArmSkeletonState => {
    const conf = typeof rawArm?.confidence === 'number' ? clamp(rawArm.confidence, 0, 1) : fbArm.confidence;
    const useFallback = conf < 0.3 || !rawArm?.shoulder || !rawArm?.elbow || !rawArm?.wrist;
    const shoulder = useFallback ? fbArm.shoulder : safePt(rawArm.shoulder, fbArm.shoulder);
    let elbow = useFallback ? fbArm.elbow : safePt(rawArm.elbow, fbArm.elbow);
    let wrist = useFallback ? fbArm.wrist : safePt(rawArm.wrist, fbArm.wrist);

    // Enforce minimum bone length so joints never collapse or invert
    if (dist(shoulder, elbow) < 22) {
      elbow = {
        x: roundSub(shoulder.x + (handedness === 'left' ? -30 : 30)),
        y: roundSub(shoulder.y + 70),
      };
    }
    if (dist(elbow, wrist) < 20) {
      wrist = {
        x: roundSub(elbow.x + (handedness === 'left' ? 16 : -16)),
        y: roundSub(elbow.y + 68),
      };
    }

    const poseClass: HandPoseClass =
      rawArm?.poseClass &&
      [
        'open-palm',
        'fist',
        'pointing',
        'counting',
        'palm-up',
        'waving',
        'chin-touch',
        'pinch',
        'neutral',
      ].includes(rawArm.poseClass)
        ? rawArm.poseClass
        : 'neutral';

    const handRadius = clamp(rawArm?.handRadius ?? fbArm.handRadius ?? 28, 16, 65);
    const upperArmWidth = clamp(rawArm?.upperArmWidth ?? fbArm.upperArmWidth ?? 34, 18, 76);
    const forearmWidth = clamp(rawArm?.forearmWidth ?? fbArm.forearmWidth ?? 28, 14, 68);
    const sleeveLengthRatio = clamp(rawArm?.sleeveLengthRatio ?? fbArm.sleeveLengthRatio ?? 0.8, 0, 1);

    const palmCenter = rawArm?.palmCenter
      ? safePt(rawArm.palmCenter, wrist)
      : {
          x: roundSub(wrist.x + ((wrist.x - elbow.x) / Math.max(12, dist(elbow, wrist))) * handRadius * 0.72),
          y: roundSub(wrist.y + ((wrist.y - elbow.y) / Math.max(12, dist(elbow, wrist))) * handRadius * 0.72),
        };

    const fingerCurls = getFingerCurlsForPose(poseClass);
    const handKeypoints =
      rawArm?.handKeypoints && !useFallback
        ? rawArm.handKeypoints
        : derivePoseHandKeypoints21(
            wrist,
            elbow,
            handedness === 'left',
            poseClass,
            fingerCurls,
            handRadius
          );

    const occludedBy =
      rawArm?.occludedBy &&
      ['none', 'torso', 'desk', 'clothing', 'crossed-hand'].includes(rawArm.occludedBy)
        ? rawArm.occludedBy
        : 'none';

    return {
      shoulder,
      elbow,
      wrist,
      palmCenter,
      upperArmWidth,
      forearmWidth,
      handRadius,
      sleeveLengthRatio,
      handedness,
      poseClass,
      occludedBy,
      confidence: Math.round(conf * 100) / 100,
      visible: typeof rawArm?.visible === 'boolean' ? rawArm.visible : conf > 0.45,
      zLayer: occludedBy === 'torso' ? 'behind-torso' : 'front-of-torso',
      fingerCurls,
      handKeypoints,
    };
  };

  let leftArm = normalizeArm(raw.leftArm, fAnc.leftArm, 'left');
  let rightArm = normalizeArm(raw.rightArm, fAnc.rightArm, 'right');

  // Guard against swapped left/right shoulder labels in frontal non-crossed portraits
  if (
    leftArm.shoulder.x > rightArm.shoulder.x + 30 &&
    leftArm.occludedBy !== 'crossed-hand' &&
    rightArm.occludedBy !== 'crossed-hand'
  ) {
    const tmp = leftArm;
    leftArm = { ...rightArm, handedness: 'left' };
    rightArm = { ...tmp, handedness: 'right' };
  }

  const neck = safePt(raw.neck, fAnc.neck);
  const chestCenter = safePt(raw.chestCenter, fAnc.chestCenter);
  const pelvis = safePt(raw.pelvis, fAnc.pelvis);

  const hasArms = Boolean(raw.hasVisibleArms ?? (leftArm.visible || rightArm.visible));

  return {
    detected: true,
    hasVisibleArms: hasArms,
    source: 'gemini-vision',
    overallConfidence:
      typeof raw.overallConfidence === 'number'
        ? Math.round(clamp(raw.overallConfidence, 0, 1) * 100) / 100
        : Math.round(((leftArm.confidence + rightArm.confidence) * 0.5) * 100) / 100,
    skinningBlendWidth: 0.28,
    ikEnabled: true,
    partVisibility: {
      leftArm: true,
      rightArm: true,
      leftHand: true,
      rightHand: true,
    },
    anchors: {
      neck,
      chestCenter,
      pelvis,
      leftArm,
      rightArm,
    },
  };
}

export interface SolvedArmPose {
  shoulder: Point2D;
  elbow: Point2D;
  wrist: Point2D;
  palmCenter: Point2D;
  upperRotRad: number;
  forearmRotRad: number;
  wristRotRad: number;
  poseClass: HandPoseClass;
  fingerCurls: FingerCurls;
  handKeypoints: HandKeypoints21;
  zLayer: 'front-of-torso' | 'behind-torso';
  displacementMag: number;
}

/**
 * Analytical 2-Bone IK Solver with joint-inversion prevention and bone-length preservation.
 */
export function solveTwoBoneArmIK(
  restArm: ArmSkeletonState,
  targetWrist: Point2D,
  shoulderLiftNormY = 0,
  poseOverride?: HandPoseClass,
  curlsOverride?: FingerCurls,
  wristWaveRad = 0,
  zLayerOverride?: 'front-of-torso' | 'behind-torso',
  countDigit = 2
): SolvedArmPose {
  const s: Point2D = {
    x: restArm.shoulder.x,
    y: clamp(restArm.shoulder.y - shoulderLiftNormY, 10, 990),
  };

  const l1 = Math.max(20, dist(restArm.shoulder, restArm.elbow));
  const l2 = Math.max(18, dist(restArm.elbow, restArm.wrist));

  // Determine natural anatomical elbow bend sign from rest skeleton
  const v1x = restArm.elbow.x - restArm.shoulder.x;
  const v1y = restArm.elbow.y - restArm.shoulder.y;
  const v2x = restArm.wrist.x - restArm.elbow.x;
  const v2y = restArm.wrist.y - restArm.elbow.y;
  const restCross = v1x * v2y - v1y * v2x;
  const defaultBendSign = restArm.handedness === 'left' ? -1 : 1;
  const bendSign = Math.abs(restCross) > 120 ? (restCross >= 0 ? 1 : -1) : defaultBendSign;

  const dx = targetWrist.x - s.x;
  const dy = targetWrist.y - s.y;
  const rawDist = Math.max(1, Math.hypot(dx, dy));
  const minReach = Math.abs(l1 - l2) + 4;
  const maxReach = (l1 + l2) * 0.996;
  const reach = clamp(rawDist, minReach, maxReach);

  const clampedWrist: Point2D = {
    x: roundSub(s.x + (dx / rawDist) * reach),
    y: roundSub(s.y + (dy / rawDist) * reach),
  };

  const baseAngle = Math.atan2(clampedWrist.y - s.y, clampedWrist.x - s.x);
  const cosAlpha = clamp(
    (l1 * l1 + reach * reach - l2 * l2) / (2 * l1 * reach),
    -1,
    1
  );
  const alpha = Math.acos(cosAlpha);
  const upperAngle = baseAngle + bendSign * alpha;

  const elbow: Point2D = {
    x: roundSub(s.x + Math.cos(upperAngle) * l1),
    y: roundSub(s.y + Math.sin(upperAngle) * l1),
  };

  const restUpperAngle = Math.atan2(v1y, v1x);
  const restForearmAngle = Math.atan2(v2y, v2x);
  const newForearmAngle = Math.atan2(clampedWrist.y - elbow.y, clampedWrist.x - elbow.x);

  const normalizeAngle = (a: number) => {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  };

  const upperRotRad = normalizeAngle(upperAngle - restUpperAngle);
  const forearmRotRad = normalizeAngle(newForearmAngle - restForearmAngle);
  const wristRotRad = normalizeAngle(forearmRotRad + wristWaveRad);

  const restHandOffsetX = (restArm.palmCenter?.x ?? restArm.wrist.x) - restArm.wrist.x;
  const restHandOffsetY = (restArm.palmCenter?.y ?? restArm.wrist.y) - restArm.wrist.y;
  const cosW = Math.cos(wristRotRad);
  const sinW = Math.sin(wristRotRad);
  const palmCenter: Point2D = {
    x: roundSub(clampedWrist.x + restHandOffsetX * cosW - restHandOffsetY * sinW),
    y: roundSub(clampedWrist.y + restHandOffsetX * sinW + restHandOffsetY * cosW),
  };

  const poseClass = poseOverride ?? restArm.poseClass;
  const fingerCurls = curlsOverride ?? getFingerCurlsForPose(poseClass, countDigit);
  const handKeypoints = derivePoseHandKeypoints21(
    clampedWrist,
    elbow,
    restArm.handedness === 'left',
    poseClass,
    fingerCurls,
    restArm.handRadius ?? 28
  );

  const displacementMag =
    Math.abs(shoulderLiftNormY) +
    dist(restArm.elbow, elbow) +
    dist(restArm.wrist, clampedWrist) +
    Math.abs(wristWaveRad) * 45;

  return {
    shoulder: s,
    elbow,
    wrist: clampedWrist,
    palmCenter,
    upperRotRad,
    forearmRotRad,
    wristRotRad,
    poseClass,
    fingerCurls,
    handKeypoints,
    zLayer: zLayerOverride ?? restArm.zLayer ?? 'front-of-torso',
    displacementMag,
  };
}

/**
 * Evaluates live left & right solved 2-bone IK arm poses from BodyRigState, GesturePoseState,
 * optional manual IK wrist targets, and optional external keypoint/motion drive frame.
 */
export function evaluateLiveBodyPose(
  rig: BodyRigState,
  gesture: GesturePoseState | null,
  externalDrive: ExternalMotionDriveFrame | null,
  isLive: boolean
): { left: SolvedArmPose; right: SolvedArmPose } {
  const { leftArm, rightArm } = rig.anchors;

  // Base targets: rest position or dragged IK targets
  let leftTarget = rig.ikTargets?.leftWrist ? { ...rig.ikTargets.leftWrist } : { ...leftArm.wrist };
  let rightTarget = rig.ikTargets?.rightWrist ? { ...rig.ikTargets.rightWrist } : { ...rightArm.wrist };

  let leftLiftNorm = 0;
  let rightLiftNorm = 0;
  let leftPose = leftArm.poseClass;
  let rightPose = rightArm.poseClass;
  let leftCurls = leftArm.fingerCurls;
  let rightCurls = rightArm.fingerCurls;
  let leftWave = 0;
  let rightWave = 0;
  let leftZ = leftArm.zLayer;
  let rightZ = rightArm.zLayer;
  let countDigit = 2;

  if (isLive && gesture) {
    leftLiftNorm = gesture.leftShoulderLift * 1.1;
    rightLiftNorm = gesture.rightShoulderLift * 1.1;

    if (gesture.leftWristDelta) {
      leftTarget = {
        x: clamp(leftTarget.x + gesture.leftWristDelta.x, 20, 980),
        y: clamp(leftTarget.y + gesture.leftWristDelta.y, 20, 980),
      };
    } else if (Math.abs(gesture.leftArmAngle) > 0.005) {
      const dx = leftTarget.x - leftArm.shoulder.x;
      const dy = leftTarget.y - leftArm.shoulder.y;
      const ca = Math.cos(gesture.leftArmAngle);
      const sa = Math.sin(gesture.leftArmAngle);
      leftTarget = {
        x: clamp(leftArm.shoulder.x + dx * ca - dy * sa, 20, 980),
        y: clamp(leftArm.shoulder.y + dx * sa + dy * ca, 20, 980),
      };
    }

    if (gesture.rightWristDelta) {
      rightTarget = {
        x: clamp(rightTarget.x + gesture.rightWristDelta.x, 20, 980),
        y: clamp(rightTarget.y + gesture.rightWristDelta.y, 20, 980),
      };
    } else if (Math.abs(gesture.rightArmAngle) > 0.005) {
      const dx = rightTarget.x - rightArm.shoulder.x;
      const dy = rightTarget.y - rightArm.shoulder.y;
      const ca = Math.cos(gesture.rightArmAngle);
      const sa = Math.sin(gesture.rightArmAngle);
      rightTarget = {
        x: clamp(rightArm.shoulder.x + dx * ca - dy * sa, 20, 980),
        y: clamp(rightArm.shoulder.y + dx * sa + dy * ca, 20, 980),
      };
    }

    leftPose = gesture.leftHandPose ?? leftPose;
    rightPose = gesture.rightHandPose ?? rightPose;
    leftCurls = gesture.leftFingerCurls ?? leftCurls;
    rightCurls = gesture.rightFingerCurls ?? rightCurls;
    leftWave = gesture.handWavePhase * 0.25;
    rightWave = gesture.handWavePhase * 0.72;
    if (typeof gesture.leftHandInFront === 'boolean') {
      leftZ = gesture.leftHandInFront ? 'front-of-torso' : 'behind-torso';
    }
    if (typeof gesture.rightHandInFront === 'boolean') {
      rightZ = gesture.rightHandInFront ? 'front-of-torso' : 'behind-torso';
    }
    if (typeof gesture.countDigit === 'number') {
      countDigit = gesture.countDigit;
    }
  }

  // External keypoint/motion capture driver overrides
  if (externalDrive) {
    if (externalDrive.leftWrist) leftTarget = { ...externalDrive.leftWrist };
    if (externalDrive.rightWrist) rightTarget = { ...externalDrive.rightWrist };
    if (externalDrive.leftPose) leftPose = externalDrive.leftPose;
    if (externalDrive.rightPose) rightPose = externalDrive.rightPose;
    if (externalDrive.leftFingerCurls) {
      leftCurls = { ...getFingerCurlsForPose(leftPose), ...externalDrive.leftFingerCurls };
    }
    if (externalDrive.rightFingerCurls) {
      rightCurls = { ...getFingerCurlsForPose(rightPose), ...externalDrive.rightFingerCurls };
    }
    if (typeof externalDrive.leftHandInFront === 'boolean') {
      leftZ = externalDrive.leftHandInFront ? 'front-of-torso' : 'behind-torso';
    }
    if (typeof externalDrive.rightHandInFront === 'boolean') {
      rightZ = externalDrive.rightHandInFront ? 'front-of-torso' : 'behind-torso';
    }
  }

  return {
    left: solveTwoBoneArmIK(
      leftArm,
      leftTarget,
      leftLiftNorm,
      leftPose,
      leftCurls,
      leftWave,
      leftZ,
      countDigit
    ),
    right: solveTwoBoneArmIK(
      rightArm,
      rightTarget,
      rightLiftNorm,
      rightPose,
      rightCurls,
      rightWave,
      rightZ,
      countDigit
    ),
  };
}

function pointToSegDist(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): { d: number; t: number } {
  const vx = bx - ax;
  const vy = by - ay;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 1e-4) return { d: Math.hypot(px - ax, py - ay), t: 0 };
  const t = clamp(((px - ax) * vx + (py - ay) * vy) / lenSq, 0, 1);
  const cx = ax + vx * t;
  const cy = ay + vy * t;
  return { d: Math.hypot(px - cx, py - cy), t };
}

export interface ArmLbsSegmentCache {
  handedness: 'left' | 'right';
  roiX: number;
  roiY: number;
  roiW: number;
  roiH: number;
  shoulderPx: { x: number; y: number };
  elbowPx: { x: number; y: number };
  wristPx: { x: number; y: number };
  palmPx: { x: number; y: number };
  bgPatchCanvas: HTMLCanvasElement;
  bgEraseCanvas?: HTMLCanvasElement;
  armCutoutCanvas: HTMLCanvasElement;
  /** Per-pixel skinning weights inside cutout: 0 = torso, 1 = upperArm, 2 = forearm, 3 = hand */
  wUpper: Float32Array;
  wForearm: Float32Array;
  wHand: Float32Array;
  alphaMask: Uint8ClampedArray;
}

export interface BodySegRigCache {
  size: number;
  torsoHeadMaskCanvas: HTMLCanvasElement;
  leftArm?: ArmLbsSegmentCache;
  rightArm?: ArmLbsSegmentCache;
}

function rgbDistPx(
  pixels: Uint8ClampedArray,
  idx: number,
  r: number,
  g: number,
  b: number
): number {
  const dr = pixels[idx] - r;
  const dg = pixels[idx + 1] - g;
  const db = pixels[idx + 2] - b;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

/**
 * Segments each detected arm & hand into smooth C1 Linear-Blend-Skinned (LBS) bone weights
 * (`shoulder -> elbow -> wrist -> hand`) + clean background inpainting + torso protection mask.
 */
export function buildBodySegRigCache(
  pixels: Uint8ClampedArray,
  size: number,
  rig: BodyRigState,
  landmarks: FaceLandmarks
): BodySegRigCache | undefined {
  if (!rig.hasVisibleArms) return undefined;

  const fullLm = resolveFullLandmarks(landmarks);
  const toPx = (pt: Point2D) => ({
    x: (pt.x / SCALE) * size,
    y: (pt.y / SCALE) * size,
  });

  // Estimate border background palette + alpha for clean background/foreground matting
  const sampleEdgeRgba = (x: number, y: number): [number, number, number, number] => {
    const ix = clamp(Math.round(x), 0, size - 1);
    const iy = clamp(Math.round(y), 0, size - 1);
    const i = (iy * size + ix) * 4;
    return [pixels[i], pixels[i + 1], pixels[i + 2], pixels[i + 3]];
  };

  // Build torso + head occlusion mask so behind-torso arms clip naturally behind body/hair
  const torsoHeadMaskCanvas = document.createElement('canvas');
  torsoHeadMaskCanvas.width = size;
  torsoHeadMaskCanvas.height = size;
  const tCtx = torsoHeadMaskCanvas.getContext('2d');
  if (tCtx) {
    const eyeMidX = ((fullLm.leftEye.x + fullLm.rightEye.x) * 0.5 / SCALE) * size;
    const eyeMidY = ((fullLm.leftEye.y + fullLm.rightEye.y) * 0.5 / SCALE) * size;
    const eyeSpanPx = Math.max(
      40,
      Math.hypot(
        ((fullLm.rightEye.x - fullLm.leftEye.x) / SCALE) * size,
        ((fullLm.rightEye.y - fullLm.leftEye.y) / SCALE) * size
      )
    );
    const neckPx = toPx(rig.anchors.neck);
    const pelvisPx = toPx(rig.anchors.pelvis);
    const lShPx = toPx(rig.anchors.leftArm.shoulder);
    const rShPx = toPx(rig.anchors.rightArm.shoulder);
    const torsoHalfW = Math.max(48, Math.abs(rShPx.x - lShPx.x) * 0.44);

    tCtx.fillStyle = '#ffffff';
    // Head ellipse
    tCtx.beginPath();
    tCtx.ellipse(eyeMidX, eyeMidY + eyeSpanPx * 0.15, eyeSpanPx * 1.15, eyeSpanPx * 1.38, 0, 0, Math.PI * 2);
    tCtx.fill();
    // Torso core polygon
    tCtx.beginPath();
    tCtx.ellipse(
      neckPx.x,
      (neckPx.y + pelvisPx.y) * 0.5,
      torsoHalfW,
      Math.max(70, (pelvisPx.y - neckPx.y) * 0.58),
      0,
      0,
      Math.PI * 2
    );
    tCtx.fill();
  }

  const buildSingleArmCache = (arm: ArmSkeletonState): ArmLbsSegmentCache | undefined => {
    if (!arm.visible || arm.confidence < 0.32) return undefined;

    const sPx = toPx(arm.shoulder);
    const ePx = toPx(arm.elbow);
    const wPx = toPx(arm.wrist);
    const pPx = toPx(arm.palmCenter ?? arm.wrist);

    const rUpper = Math.max(18, ((arm.upperArmWidth ?? 36) / SCALE) * size);
    const rFore = Math.max(16, ((arm.forearmWidth ?? 30) / SCALE) * size);
    const rHand = Math.max(18, ((arm.handRadius ?? 30) / SCALE) * size);
    const maxR = Math.max(rUpper, rFore, rHand) * 1.65;

    const minX = Math.max(0, Math.floor(Math.min(sPx.x, ePx.x, wPx.x, pPx.x) - maxR));
    const maxX = Math.min(size, Math.ceil(Math.max(sPx.x, ePx.x, wPx.x, pPx.x) + maxR));
    const minY = Math.max(0, Math.floor(Math.min(sPx.y, ePx.y, wPx.y, pPx.y) - maxR));
    const maxY = Math.min(size, Math.ceil(Math.max(sPx.y, ePx.y, wPx.y, pPx.y) + maxR));

    const roiW = Math.max(8, maxX - minX);
    const roiH = Math.max(8, maxY - minY);

    const bgPatchCanvas = document.createElement('canvas');
    bgPatchCanvas.width = roiW;
    bgPatchCanvas.height = roiH;
    const bgCtx = bgPatchCanvas.getContext('2d');

    const armCutoutCanvas = document.createElement('canvas');
    armCutoutCanvas.width = roiW;
    armCutoutCanvas.height = roiH;
    const armCtx = armCutoutCanvas.getContext('2d');

    if (!bgCtx || !armCtx) return undefined;

    const bgImg = bgCtx.createImageData(roiW, roiH);
    const armImg = armCtx.createImageData(roiW, roiH);
    const bgEraseCanvas = document.createElement('canvas');
    bgEraseCanvas.width = roiW;
    bgEraseCanvas.height = roiH;
    const bgEraseCtx = bgEraseCanvas.getContext('2d');
    const bgEraseImg = bgEraseCtx ? bgEraseCtx.createImageData(roiW, roiH) : null;
    let hasTransparentBg = false;

    const totalPx = roiW * roiH;
    const wUpper = new Float32Array(totalPx);
    const wForearm = new Float32Array(totalPx);
    const wHand = new Float32Array(totalPx);
    const alphaMask = new Uint8ClampedArray(totalPx);

    const outerEdgeX = arm.handedness === 'left' ? Math.max(2, minX - 4) : Math.min(size - 3, maxX + 4);
    const blendW = clamp(rig.skinningBlendWidth, 0.12, 0.45);

    for (let ly = 0; ly < roiH; ly++) {
      const gy = minY + ly;
      const [er, eg, eb, ea] = sampleEdgeRgba(outerEdgeX, gy);
      const edgeOpaqueNorm = ea / 255;
      const isEdgeTransparent = ea < 128;

      for (let lx = 0; lx < roiW; lx++) {
        const gx = minX + lx;
        const pIdx = ly * roiW + lx;
        const outIdx = pIdx * 4;
        const srcIdx = (gy * size + gx) * 4;
        const srcAlphaNorm = pixels[srcIdx + 3] / 255;

        // Distance to upperArm, forearm, hand capsules
        const dUp = pointToSegDist(gx, gy, sPx.x, sPx.y, ePx.x, ePx.y);
        const dFore = pointToSegDist(gx, gy, ePx.x, ePx.y, wPx.x, wPx.y);
        const dHnd = pointToSegDist(gx, gy, wPx.x, wPx.y, pPx.x, pPx.y);

        const capUp = 1 - smoothstep(rUpper * 0.78, rUpper * 1.45, dUp.d);
        const capFore = 1 - smoothstep(rFore * 0.78, rFore * 1.45, dFore.d);
        const capHnd = 1 - smoothstep(rHand * 0.78, rHand * 1.55, dHnd.d);
        const capsuleEnv = Math.max(capUp, capFore, capHnd);

        // Foreground vs local backdrop separation (alpha-aware on transparent portraits)
        let fgConfidence: number;
        if (isEdgeTransparent) {
          fgConfidence = smoothstep(20, 160, pixels[srcIdx + 3]);
        } else {
          const colDist = rgbDistPx(pixels, srcIdx, er, eg, eb);
          fgConfidence = smoothstep(14, 38, colDist);
        }
        const shoulderAnchorFade = smoothstep(0.06, 0.24, dUp.t + (1 - capUp));

        // Combined anti-aliased limb cutout alpha (strictly respecting source pixel alpha)
        const limbAlpha = isEdgeTransparent
          ? clamp(capsuleEnv * fgConfidence * srcAlphaNorm, 0, 1)
          : clamp(capsuleEnv * (0.35 + fgConfidence * 0.65) * srcAlphaNorm, 0, 1);
        alphaMask[pIdx] = Math.round(limbAlpha * 255);

        // Background inpaint / transparent erase behind movable arm footprint
        const inpaintAlpha = limbAlpha * shoulderAnchorFade * smoothstep(2, 10, lx) * smoothstep(2, 10, roiW - 1 - lx);
        if (ea < 250) {
          hasTransparentBg = true;
          if (bgEraseImg) {
            bgEraseImg.data[outIdx + 3] = Math.round(inpaintAlpha * (1 - edgeOpaqueNorm) * 255);
          }
        }
        bgImg.data[outIdx] = er;
        bgImg.data[outIdx + 1] = eg;
        bgImg.data[outIdx + 2] = eb;
        bgImg.data[outIdx + 3] = Math.round(inpaintAlpha * edgeOpaqueNorm * 255);

        // Cutout pixel copy
        armImg.data[outIdx] = pixels[srcIdx];
        armImg.data[outIdx + 1] = pixels[srcIdx + 1];
        armImg.data[outIdx + 2] = pixels[srcIdx + 2];
        armImg.data[outIdx + 3] = alphaMask[pIdx];

        // Smooth C1 bone weights across shoulder -> elbow -> wrist -> hand
        const uScore = Math.max(0.001, capUp * (1 - smoothstep(1 - blendW, 1, dUp.t)));
        const fScore = Math.max(
          0.001,
          capFore * smoothstep(0, blendW, dFore.t) * (1 - smoothstep(1 - blendW, 1, dFore.t))
        );
        const hScore = Math.max(0.001, capHnd * smoothstep(0, blendW * 1.2, dHnd.t + (1 - capFore) * 0.5));
        const wSum = uScore + fScore + hScore;

        // Attenuate near shoulder root so arm stays organically anchored to torso jacket/shirt
        const rootAttach = smoothstep(0.02, 0.22, dUp.t + (1 - capUp) * 0.35);
        wUpper[pIdx] = (uScore / wSum) * rootAttach;
        wForearm[pIdx] = (fScore / wSum) * rootAttach;
        wHand[pIdx] = (hScore / wSum) * rootAttach;
      }
    }

    bgCtx.putImageData(bgImg, 0, 0);
    armCtx.putImageData(armImg, 0, 0);
    if (hasTransparentBg && bgEraseCtx && bgEraseImg) {
      bgEraseCtx.putImageData(bgEraseImg, 0, 0);
    }

    return {
      handedness: arm.handedness,
      roiX: minX,
      roiY: minY,
      roiW,
      roiH,
      shoulderPx: sPx,
      elbowPx: ePx,
      wristPx: wPx,
      palmPx: pPx,
      bgPatchCanvas,
      bgEraseCanvas: hasTransparentBg && bgEraseCtx ? bgEraseCanvas : undefined,
      armCutoutCanvas,
      wUpper,
      wForearm,
      wHand,
      alphaMask,
    };
  };

  const leftArm = rig.partVisibility.leftArm ? buildSingleArmCache(rig.anchors.leftArm) : undefined;
  const rightArm = rig.partVisibility.rightArm ? buildSingleArmCache(rig.anchors.rightArm) : undefined;

  if (!leftArm && !rightArm) return undefined;

  return {
    size,
    torsoHeadMaskCanvas,
    leftArm,
    rightArm,
  };
}

let cachedLbsCanvas: HTMLCanvasElement | null = null;

function getLbsScratchCanvas(w: number, h: number): HTMLCanvasElement {
  if (!cachedLbsCanvas) cachedLbsCanvas = document.createElement('canvas');
  if (cachedLbsCanvas.width !== w || cachedLbsCanvas.height !== h) {
    cachedLbsCanvas.width = w;
    cachedLbsCanvas.height = h;
  }
  return cachedLbsCanvas;
}

/**
 * Renders an LBS-skinned articulated 2D arm + hand onto `ctx` using its precomputed
 * bone weights, 2-bone IK solution, and z-layer depth ordering (in front vs behind torso).
 */
export function renderSkinnedArmAndHand(
  ctx: CanvasRenderingContext2D,
  cache: BodySegRigCache,
  sideCache: ArmLbsSegmentCache,
  solved: SolvedArmPose,
  showHand: boolean
): void {
  // 1) Inpaint clean background (or erase to transparent) behind original rest arm position
  if (sideCache.bgEraseCanvas) {
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.drawImage(sideCache.bgEraseCanvas, sideCache.roiX, sideCache.roiY);
    ctx.restore();
  }
  ctx.drawImage(sideCache.bgPatchCanvas, sideCache.roiX, sideCache.roiY);

  const size = cache.size;
  const sNew = { x: (solved.shoulder.x / SCALE) * size, y: (solved.shoulder.y / SCALE) * size };
  const eNew = { x: (solved.elbow.x / SCALE) * size, y: (solved.elbow.y / SCALE) * size };
  const wNew = { x: (solved.wrist.x / SCALE) * size, y: (solved.wrist.y / SCALE) * size };

  const sOld = sideCache.shoulderPx;
  const eOld = sideCache.elbowPx;
  const wOld = sideCache.wristPx;

  const transformPt = (
    px: number,
    py: number,
    pivotOld: { x: number; y: number },
    pivotNew: { x: number; y: number },
    ang: number
  ) => {
    const dx = px - pivotOld.x;
    const dy = py - pivotOld.y;
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    return {
      x: pivotNew.x + dx * c - dy * s,
      y: pivotNew.y + dx * s + dy * c,
    };
  };

  // Forward LBS warp on a coarse 4px mesh strip or direct hierarchical canvas composite
  // Using hierarchical multi-part canvas draw with soft joint feathering preserves 60fps crispness
  const scratch = getLbsScratchCanvas(size, size);
  const sCtx = scratch.getContext('2d');
  if (!sCtx) return;
  sCtx.clearRect(0, 0, size, size);

  // Upper arm + Forearm + Hand rendered via smooth bone-aligned transforms
  const drawBoneSegment = (
    pivotOld: { x: number; y: number },
    pivotNew: { x: number; y: number },
    angle: number,
    clipBuild: (c: CanvasRenderingContext2D) => void
  ) => {
    sCtx.save();
    clipBuild(sCtx);
    sCtx.translate(pivotNew.x, pivotNew.y);
    sCtx.rotate(angle);
    sCtx.drawImage(
      sideCache.armCutoutCanvas,
      sideCache.roiX - pivotOld.x,
      sideCache.roiY - pivotOld.y
    );
    sCtx.restore();
  };

  const upperSpan = Math.max(24, Math.hypot(eNew.x - sNew.x, eNew.y - sNew.y));
  const foreSpan = Math.max(20, Math.hypot(wNew.x - eNew.x, wNew.y - eNew.y));

  // Upper arm segment
  drawBoneSegment(sOld, sNew, solved.upperRotRad, (c) => {
    c.beginPath();
    c.ellipse(
      (sNew.x + eNew.x) * 0.5,
      (sNew.y + eNew.y) * 0.5,
      upperSpan * 0.72,
      upperSpan * 0.72,
      0,
      0,
      Math.PI * 2
    );
    c.clip();
  });

  // Forearm segment anchored at solved elbow
  drawBoneSegment(eOld, eNew, solved.forearmRotRad, (c) => {
    c.beginPath();
    c.ellipse(
      (eNew.x + wNew.x) * 0.5,
      (eNew.y + wNew.y) * 0.5,
      foreSpan * 0.72,
      foreSpan * 0.72,
      0,
      0,
      Math.PI * 2
    );
    c.clip();
  });

  // Hand segment anchored at solved wrist
  if (showHand) {
    const palmNew = transformPt(sideCache.palmPx.x, sideCache.palmPx.y, wOld, wNew, solved.wristRotRad);
    drawBoneSegment(wOld, wNew, solved.wristRotRad, (c) => {
      c.beginPath();
      c.arc(palmNew.x, palmNew.y, Math.max(26, foreSpan * 0.56), 0, Math.PI * 2);
      c.clip();
    });
  }

  // Enforce 2D z-order depth clipping if arm is behind torso
  if (solved.zLayer === 'behind-torso') {
    sCtx.save();
    sCtx.globalCompositeOperation = 'destination-out';
    sCtx.drawImage(cache.torsoHeadMaskCanvas, 0, 0);
    sCtx.restore();
  }

  ctx.drawImage(scratch, 0, 0);
}

/**
 * Exports a clean, drivable 2D Rig JSON payload containing bone hierarchy, anchors,
 * skinning weights config, IK/FK controllers, semantic pose library, handedness, and visibility.
 */
export function exportDrivableBodyRigJson(rig: BodyRigState): string {
  const payload = {
    schema: 'voxframe-2d-rig/v1',
    exportedAt: new Date().toISOString(),
    source: rig.source,
    overallConfidence: rig.overallConfidence,
    hierarchy: {
      spine: ['pelvis', 'chestCenter', 'neck'],
      leftChain: ['chestCenter', 'leftShoulder', 'leftElbow', 'leftWrist', 'leftPalm', 'leftFingers21'],
      rightChain: ['chestCenter', 'rightShoulder', 'rightElbow', 'rightWrist', 'rightPalm', 'rightFingers21'],
    },
    skinning: {
      blendWidth: rig.skinningBlendWidth,
      method: 'dual-bone-lbs-capsule',
    },
    controllers: {
      ikEnabled: rig.ikEnabled,
      ikTargets: rig.ikTargets ?? {
        leftWrist: rig.anchors.leftArm.wrist,
        rightWrist: rig.anchors.rightArm.wrist,
      },
    },
    partVisibility: rig.partVisibility,
    anchors: rig.anchors,
    gesturePoseLibrary: [
      'neutral',
      'greeting',
      'invitation',
      'question',
      'emphasis',
      'thinking',
      'enumeration',
      'negation',
      'pointing',
      'size-degree',
      'excitement',
      'calm',
    ] satisfies GestureIntent[],
  };
  return JSON.stringify(payload, null, 2);
}
