export type SubjectType = 'human' | 'animal' | 'stylized';

export type MouthStyle = 'lips' | 'muzzle' | 'beak' | 'anime' | 'chibi' | 'cartoon';

export type VoiceOption = 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';

export interface Point2D {
  x: number; // Normalized 0..1000 (supports sub-pixel decimal values)
  y: number; // Normalized 0..1000 (supports sub-pixel decimal values)
}

export interface AnchorObservation {
  x: number;
  y: number;
  confidence: number; // 0..1
  visible: boolean;
  source: 'detected' | 'refined' | 'predicted' | 'geometric-fallback';
}

export interface LandmarkTrackingReport {
  overallConfidence: number; // 0..1
  mouthCornerErrorPxEst: number;
  pupilErrorPxEst: number;
  occlusions: {
    mouthOccluded: boolean;
    teethVisible: boolean;
    tongueVisible: boolean;
    blinkOrSquint: boolean;
    bangsOccluded: boolean;
    glassesDetected: boolean;
  };
  anchors: Record<string, AnchorObservation>;
}

export type EyeMaskPreset =
  | 'circle'
  | 'almond'
  | 'cat'
  | 'droopy'
  | 'anime'
  | 'narrow'
  | 'custom';

export interface EyeMaskShape {
  widthScale: number;   // 0.55..1.25 horizontal aperture width relative to orbit radius r
  heightScale: number;  // 0.18..1.15 vertical aperture height relative to orbit radius r
  upperArch: number;    // -0.25..1.0 upper lid curvature fullness
  upperPeakX: number;   // -0.45..0.45 horizontal apex shift (+ toward outer corner)
  lowerArch: number;    // -0.25..1.0 lower lid curvature fullness
  lowerPeakX: number;   // -0.45..0.45 horizontal trough shift (+ toward outer corner)
  tiltDeg: number;      // -35..35 corner axis tilt in degrees (+ outer lift)
  innerLift: number;    // -0.45..0.45 inner corner vertical offset (+ up)
  outerLift: number;    // -0.45..0.45 outer corner vertical offset (+ up)
  feather: number;      // 0..1 natural mask edge feathering softness
}

export type PupilSymmetryMode = 'parallel' | 'mirror';

export type EyelashStyle = 'natural' | 'wispy' | 'anime' | 'dramatic' | 'lower-accent';

export interface EyelashConfig {
  enabled: boolean;        // false by default (optional feature; true draws customizable eyelashes)
  style: EyelashStyle;     // lash silhouette preset style
  length: number;          // 0.25..2.20 upper lash length multiplier
  density: number;         // 4..28 number of lash strands / clusters
  thickness: number;       // 0.40..2.20 lash stroke & root thickness
  curl: number;            // -0.40..1.20 upward sweep curl curvature
  outerFlare: number;      // 0..1.0 cat-eye outer wing elongation
  lowerLashes: boolean;    // whether to draw lower eyelid lashes
  lowerLength: number;     // 0.20..1.50 lower lash length multiplier
  color: string;           // hex lash color, e.g. '#181016'
  opacity: number;         // 0.20..1.00 lash opacity
}

export type EyebrowStylePreset =
  | 'original'
  | 'natural'
  | 'arched'
  | 'straight'
  | 'thick'
  | 'slanted'
  | 'worried'
  | 'thin';

export type EyebrowRenderMode = 'warp' | 'blend' | 'draw';

export interface EyebrowConfig {
  style: EyebrowStylePreset;      // Preset silhouette ('original' = source portrait warp)
  overlayMode: EyebrowRenderMode; // 'warp' | 'blend' | 'draw'
  thickness: number;              // 0.40..2.20 brow silhouette thickness multiplier
  archHeight: number;             // -0.60..1.00 baseline arch curvature
  tailSlope: number;              // -0.80..0.80 outer tail angle (- droopy, + sharp lifted)
  innerTilt: number;              // -0.60..0.60 inner corner tilt (- sad oblique up, + fierce stern down)
  lengthScale: number;            // 0.70..1.35 horizontal brow length multiplier
  verticalOffset: number;         // -0.50..0.50 resting vertical offset
  deformationSensitivity: number; // 0.20..2.50 deformation response sensitivity multiplier
  closureCoupling: number;        // 0.00..2.00 eyelid-closure/blink follow-down linkage strength
  subBrowMuscleDeform?: boolean;  // Optional: deform supraorbital muscle/skin between brow & upper eyelid during brow-lid linkage (default false)
  foreheadWrinkles?: boolean;     // Optional: render dynamic emotion-driven forehead & glabella wrinkles/creases (default false)
  foreheadWrinkleIntensity?: number; // 0.20..2.00 forehead & glabella wrinkle visibility multiplier (default 1.0)
  color: string;                  // hex color for blend/draw modes
  opacity: number;                // 0.15..1.00 brow overlay opacity
}

export interface EyeCustomConfig {
  eyelidClosure: number;    // 0..1 initial resting eyelid closure (0%..100%)
  maxEyelidClosure: number; // 0..1 maximum eyelid closure during blinks/squints (0%..100%)
  pupilOffsetX: number;     // -1..1 initial pupil/iris X offset (+ viewer right)
  pupilOffsetY: number;     // -1..1 initial pupil/iris Y offset (+ up)
  maskPreset: EyeMaskPreset;
  mask: EyeMaskShape;
  lashConfig?: EyelashConfig; // Optional eyelash customization
  eyeStyle?: 'standard' | 'anime' | 'chibi' | 'cartoon'; // Animation character eye rendering style
  eyelidColor?: string;   // 'auto' (default, clean harmonized skin) or '#rrggbb' custom eyelid color
  eyelidShadow?: number;  // 0.0..1.5 upper-lid crease shadow intensity multiplier (default 1.0)
  irisColor?: string;     // 'auto' (default, sampled from portrait) or '#rrggbb' custom iris tint
}

export type GlassesFrameShapePreset =
  | 'round'
  | 'oval'
  | 'rectangular'
  | 'square'
  | 'cat-eye'
  | 'half-rim';

export interface GlassesLensFrame {
  cx: number;           // 0..1000 normalized lens center X
  cy: number;           // 0..1000 normalized lens center Y
  rx: number;           // 15..220 normalized half-width (in 0..1000 space)
  ry: number;           // 12..180 normalized half-height (in 0..1000 space)
  cornerRadius: number; // 0..1 (0 = sharp box, 0.35 = rectangular/wayfarer, 1.0 = round/oval)
  tiltDeg: number;      // -25..25 degrees frame tilt
}

export interface GlassesFrameConfig {
  enabled: boolean;               // When true, anchored glasses rim/bridge/temples are excluded from brow & eye deformation
  preset: GlassesFrameShapePreset;
  rimThickness: number;           // 4..44 (in 0..1000 space) width of frame rim band to protect
  bridgeWidth: number;            // 0..28 (in 0..1000 space) nose bridge bar thickness (0 = disabled)
  bridgeYOffset: number;          // -0.8..0.8 vertical offset relative to lens ry (- = upper rim bridge)
  templeLength: number;           // 0..80 (in 0..1000 space) outer temple hinge/arm stub length
  halfRimTopOnly?: boolean;       // True for browline / half-rim frames (protects upper rim + bridge + temples)
  preserveOverlay?: boolean;      // Default true: composites unwarped original glasses frame cleanly on top after brow/eye passes
  paintedMaskDataUrl?: string;    // Custom hand-painted protection mask PNG/WebP data URL in 1000x1000 coordinate space
  paintedMaskEnabled?: boolean;   // Whether the hand-painted protection mask exclusion is enabled (defaults to true)
  left: GlassesLensFrame;
  right: GlassesLensFrame;
}

export interface FaceLandmarks {
  leftEye: Point2D;          // Left pupil / iris center
  rightEye: Point2D;         // Right pupil / iris center
  leftEyeRadius?: number;    // Normalized eye orbit radius relative to image width (default 0.06)
  rightEyeRadius?: number;   // Normalized eye orbit radius relative to image width (default 0.06)
  leftIrisScale?: number;    // Independent iris/eyeball size multiplier (0.45..1.45, default 1.0)
  rightIrisScale?: number;   // Independent iris/eyeball size multiplier (0.45..1.45, default 1.0)
  leftEyeConfig?: EyeCustomConfig;  // Independent left eye closure, mask shape, and initial pupil position
  rightEyeConfig?: EyeCustomConfig; // Independent right eye closure, mask shape, and initial pupil position
  syncBothEyes?: boolean;           // Default true: keep both eyes' styles, colors, masks, lashes, and iris synchronized
  eyebrowConfig?: EyebrowConfig;    // Custom eyebrow shape/style, deformation sensitivity & eyelid-closure linkage
  glassesConfig?: GlassesFrameConfig; // Anchored glasses frame rim/bridge to freeze & ignore during brow/eye warp
  leftEyeInner?: Point2D;    // Left medial canthus
  leftEyeOuter?: Point2D;    // Left lateral canthus
  leftEyeTop?: Point2D;      // Left upper eyelid peak
  leftEyeBottom?: Point2D;   // Left lower eyelid trough
  leftUpperLidQ1?: Point2D;  // Left upper eyelid medial quarter
  leftUpperLidQ2?: Point2D;  // Left upper eyelid lateral quarter
  leftLowerLidQ1?: Point2D;  // Left lower eyelid medial quarter
  leftLowerLidQ2?: Point2D;  // Left lower eyelid lateral quarter
  leftIrisTop?: Point2D;
  leftIrisBottom?: Point2D;
  leftIrisLeft?: Point2D;
  leftIrisRight?: Point2D;
  leftBrow?: Point2D;        // Primary brow arch peak
  leftBrowInner?: Point2D;
  leftBrowPeak?: Point2D;
  leftBrowTail?: Point2D;
  rightEyeInner?: Point2D;   // Right medial canthus
  rightEyeOuter?: Point2D;   // Right lateral canthus
  rightEyeTop?: Point2D;     // Right upper eyelid peak
  rightEyeBottom?: Point2D;  // Right lower eyelid trough
  rightUpperLidQ1?: Point2D;
  rightUpperLidQ2?: Point2D;
  rightLowerLidQ1?: Point2D;
  rightLowerLidQ2?: Point2D;
  rightIrisTop?: Point2D;
  rightIrisBottom?: Point2D;
  rightIrisLeft?: Point2D;
  rightIrisRight?: Point2D;
  rightBrow?: Point2D;       // Primary brow arch peak
  rightBrowInner?: Point2D;
  rightBrowPeak?: Point2D;
  rightBrowTail?: Point2D;
  mouthLeft: Point2D;        // Outer left mouth corner
  mouthRight: Point2D;       // Outer right mouth corner
  innerCornerLeft?: Point2D; // Inner wet-line left corner
  innerCornerRight?: Point2D;// Inner wet-line right corner
  upperLip: Point2D;         // Outer upper lip midpoint
  lowerLip: Point2D;         // Outer lower lip midpoint
  upperLipLeft?: Point2D;
  upperLipRight?: Point2D;
  lowerLipLeft?: Point2D;
  lowerLipRight?: Point2D;
  upperInnerLip?: Point2D;   // Inner upper lip midpoint on true lip edge
  lowerInnerLip?: Point2D;   // Inner lower lip midpoint on true lip edge
  mouthOpenCenter?: Point2D; // Stomion / oral opening center
  chinBottom: Point2D;       // Jaw-opening reference
}

export interface FaceAnalysisResult {
  detected: boolean;
  subjectType: SubjectType;
  speciesOrLabel: string;
  mouthStyle: MouthStyle;
  suggestedVoice: VoiceOption;
  confidence: number;
  landmarks: FaceLandmarks;
  trackingReport?: LandmarkTrackingReport;
}

export interface AvatarPreset {
  id: string;
  name: string;
  category: SubjectType;
  imageUrl: string;
  analysis: FaceAnalysisResult;
}

export type AudioInputMode =
  | 'microphone'
  | 'livecall'
  | 'typetotalk'
  | 'tts'
  | 'audiofile';

export interface SearchSource {
  title: string;
  uri: string;
}

export interface AvatarChatMessage {
  id: string;
  role: 'user' | 'avatar';
  text: string;
  expression?: AvatarExpression;
  sources?: SearchSource[];
  searchQueries?: string[];
  timestamp: number;
}

export type DefaultLanguage =
  | 'auto'
  | 'en-US'
  | 'zh-CN'
  | 'ja-JP'
  | 'ko-KR'
  | 'es-ES'
  | 'fr-FR'
  | 'de-DE';

export interface MeetSpaceConfig {
  accessType?: 'ACCESS_TYPE_UNSPECIFIED' | 'OPEN' | 'TRUSTED' | 'RESTRICTED';
  entryPointAccess?: 'ENTRY_POINT_ACCESS_UNSPECIFIED' | 'ALL' | 'CREATOR_APP_ONLY';
}

export interface MeetSpace {
  name: string; // e.g. spaces/abc-defg-hij
  meetingUri: string;
  meetingCode: string;
  config?: MeetSpaceConfig;
  activeConference?: {
    conferenceRecord?: string;
  };
}

export interface ConferenceRecord {
  name: string;
  startTime?: string;
  endTime?: string;
  expireTime?: string;
  space?: string;
}

export interface LipSyncTelemetry {
  openness: number; // 0..1
  spread: number;   // -0.55..0.85
  roundness?: number; // 0..1
  lipPress?: number;  // 0..1
  labiodental?: number; // 0..1
  tongueLift?: number; // 0..1
  visemeClass?: string; // Classified articulatory posture label
  volumeDb: number;
  peakHz: number;
}

export interface SyncExportConfig {
  audioOffsetSec: number;
  segmentFrames: number;
  overlapFrames: number;
}

export interface SyncSegmentSpec {
  segmentIndex: number;
  coreStart: number;
  coreEnd: number;
  winStart: number;
  winEnd: number;
}

export interface SyncCheckReport {
  engine: 'syncnet-cli' | 'av-correlation-fallback';
  passed: boolean;
  fps: number;
  isCfr25: boolean;
  audioSampleRate: number;
  audioChannels: number;
  audioDurationSec: number;
  actualVideoFrames: number;
  expectedVideoFrames: number;
  frameCountMatch: boolean;
  appliedAudioOffsetSec: number;
  estimatedOffsetFrames: number;
  estimatedOffsetMs: number;
  confidenceScore: number; // 0..10 SyncNet-style confidence margin
  correlationPeak: number; // 0..1 normalized correlation
  message: string;
}

export interface SyncExportResult {
  jobId: string;
  videoUrl: string;
  durationSec: number;
  totalFrames: number;
  segmentCount: number;
  syncReport: SyncCheckReport;
}

export type EyeState =
  | 'eye-open'
  | 'half-closed'
  | 'closed'
  | 'squint'
  | 'wide-eye';

export type EyeTrackingMode =
  | 'viewer'
  | 'cursor'
  | 'target'
  | 'head'
  | 'conversation';

export type AvatarExpression =
  | 'neutral'
  | 'joy'
  | 'happy'
  | 'excited'
  | 'playful'
  | 'surprise'
  | 'thoughtful'
  | 'confused'
  | 'angry'
  | 'energy'
  | 'sarcastic'
  | 'sad'
  | 'shocked'
  | 'confident'
  | 'curious'
  | 'amused'
  | 'shy'
  | 'bored'
  | 'skeptical'
  | 'trust'
  | 'anxious'
  | 'fatigued'
  | 'ashamed'
  | 'suspicious';

export interface EmotionOcularMapping {
  pupilX: number;           // -1..1 horizontal pupil/iris gaze offset (+ viewer right)
  pupilY: number;           // -1..1 vertical pupil/iris gaze offset (+ up, - down)
  eyelidClosure: number;    // -0.35..1.0 eyelid closure delta (- = wide open, + = closed)
  pupilDilation?: number;   // 0.60..1.40 pupil dilation/constriction multiplier (default 1.0)
  squint?: number;          // 0..1.0 Duchenne smiling squint & lower-lid compression (default from emotion profile)
  browHeight?: number;      // -1..1 emotional eyebrow height offset (+ up, - down)
  browArch?: number;        // -1..1 emotional mid-brow peak curvature (+ high arch dome, - flat compress)
  browTilt?: number;        // -1..1 emotional inner-vs-outer slant (- sad inner-up/tail-down, + angry V-brow)
  browPinch?: number;       // 0..1 emotional glabella inward pinch & corrugator furrow tension
  browLidCoupling?: number; // 0..2.0 brow-to-eyelid/periocular muscle linkage multiplier (default 1.0)
  saccadeAmp?: number;      // 0..2.5x micro-saccade & physiological gaze jitter multiplier (default 1.0)
  blinkCadence?: number;    // 0.2..3.0x blink frequency cadence multiplier (default 1.0)
  catchlight?: number;      // 0.4..2.0x corneal specular sparkle & tear glisten multiplier (default 1.0)
}

export type EmotionOcularConfigMap = Partial<Record<AvatarExpression, EmotionOcularMapping>>;

export type ToothType =
  | 'normal'
  | 'fang'
  | 'round'
  | 'flat'
  | 'snaggle'
  | 'gold'
  | 'missing';

export interface ToothSpec {
  id: string;
  enabled: boolean;
  type: ToothType;
  widthScale: number;  // 0.45..1.80 horizontal slot width multiplier
  heightScale: number; // 0.45..2.30 vertical crown length (fangs 1.4..2.2)
  offsetX: number;     // -0.45..0.45 horizontal shift in tooth-width units
  offsetY: number;     // -0.45..0.55 vertical protrusion toward bite plane (+ sticks out further)
  tiltDeg: number;     // -28..28 axis tilt in degrees
  pointiness: number;  // 0..1 cusp sharpness (0 smooth, 1 razor fang)
}

export interface DentalArchConfig {
  upper: ToothSpec[];
  lower: ToothSpec[];
  upperShow: boolean;
  lowerShow: boolean;
  gumHueShift?: number;   // -0.25..0.25 subtle gum tint tweak
  enamelBright?: number;  // 0.65..1.25 overall enamel brightness
}

export interface BigLaughConfig {
  widthBoost: number;       // 0.70..2.20 horizontal stretch boost during laugh/smile
  cornerLift: number;       // 0.00..2.50 upward corner curl & D-crescent lift
  upperTeethReveal: number; // 0.00..2.20 upper-lip retraction & upper teeth arch widening
  cheekLift: number;        // 0.00..2.20 apple-cheek lift & nasolabial smile crease intensity
  idleAmount: number;       // 0.00..1.00 resting smile/big-laugh baseline
  emotionCoupling: number;  // 0.00..1.50 joyful emotion -> smile/laugh mouth coupling
}

export interface OPuckerConfig {
  pinchStrength: number;    // 0.40..2.20 horizontal inward corner pinch (allows tight O narrowing)
  ringRoundness: number;    // 0.40..2.20 circular O-ring fullness & super-ellipse roundness
  lipProtrusion: number;    // 0.00..2.20 forward vermilion lip puff, cushion roll & highlight
  teethRecession: number;   // 0.00..1.00 natural teeth recession/darkening inside tight O-pucker
  idleAmount: number;       // 0.00..1.00 resting O-pucker pout baseline
  emotionCoupling: number;  // 0.00..1.50 surprise/shy emotion -> O-mouth coupling
}

export interface MouthExpressiveConfig {
  bigLaugh: BigLaughConfig;
  oPucker: OPuckerConfig;
}

export interface SavedAnchorConfig {
  id: string;
  name: string;
  presetId: string;
  savedPortraitId?: string;
  speciesOrLabel: string;
  mouthStyle: MouthStyle;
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
  emotionOcularMap?: EmotionOcularConfigMap;
  emotionTransitionMs?: number;
  avatarScale?: number; // 0.35..1.30, e.g. 0.65 for dwarf/chibi
  avatarOffsetY?: number; // -200..200 px vertical offset
  backdropMode?: 'ambient-blur' | 'stage-gradient' | 'none';
  thumbnailDataUrl?: string;
  updatedAt: number;
}

export type GestureIntent =
  | 'neutral'
  | 'greeting'
  | 'question'
  | 'emphasis'
  | 'thinking'
  | 'gratitude'
  | 'negation'
  | 'enumeration'
  | 'pointing'
  | 'invitation'
  | 'size-degree'
  | 'excitement'
  | 'calm';

export interface HandKeypoints21 {
  wrist: Point2D;
  thumbMcp: Point2D;
  thumbPip: Point2D;
  thumbDip: Point2D;
  thumbTip: Point2D;
  indexMcp: Point2D;
  indexPip: Point2D;
  indexDip: Point2D;
  indexTip: Point2D;
  middleMcp: Point2D;
  middlePip: Point2D;
  middleDip: Point2D;
  middleTip: Point2D;
  ringMcp: Point2D;
  ringPip: Point2D;
  ringDip: Point2D;
  ringTip: Point2D;
  pinkyMcp: Point2D;
  pinkyPip: Point2D;
  pinkyDip: Point2D;
  pinkyTip: Point2D;
}

export type HandPoseClass =
  | 'open-palm'
  | 'fist'
  | 'pointing'
  | 'counting'
  | 'palm-up'
  | 'waving'
  | 'chin-touch'
  | 'pinch'
  | 'neutral';

export interface FingerCurls {
  thumb: number;  // 0=extended, 1=curled
  index: number;
  middle: number;
  ring: number;
  pinky: number;
}

export interface ArmSkeletonState {
  shoulder: Point2D;
  elbow: Point2D;
  wrist: Point2D;
  palmCenter?: Point2D;
  upperArmWidth?: number; // Normalized 0..1000 capsule radius
  forearmWidth?: number;
  handRadius?: number;
  sleeveLengthRatio?: number; // 0..1 along shoulder->wrist
  handedness: 'left' | 'right';
  poseClass: HandPoseClass;
  confidence: number; // 0..1
  visible: boolean;
  occludedBy?: 'none' | 'torso' | 'desk' | 'clothing' | 'crossed-hand';
  handKeypoints?: HandKeypoints21;
  fingerCurls?: FingerCurls;
  zLayer?: 'front-of-torso' | 'behind-torso';
}

export interface BodyRigAnchors {
  neck: Point2D;
  chestCenter: Point2D;
  pelvis: Point2D;
  leftArm: ArmSkeletonState;
  rightArm: ArmSkeletonState;
}

export interface BodyRigState {
  detected: boolean;
  hasVisibleArms: boolean;
  source: 'gemini-vision' | 'geometric-fallback' | 'manual';
  overallConfidence: number;
  anchors: BodyRigAnchors;
  skinningBlendWidth: number; // 0.1..0.5 soft joint transition factor
  ikEnabled: boolean;
  partVisibility: {
    leftArm: boolean;
    rightArm: boolean;
    leftHand: boolean;
    rightHand: boolean;
  };
  ikTargets?: {
    leftWrist?: Point2D;
    rightWrist?: Point2D;
  };
}

export interface ExternalMotionDriveFrame {
  intent?: GestureIntent;
  leftWrist?: Point2D;
  rightWrist?: Point2D;
  leftElbow?: Point2D;
  rightElbow?: Point2D;
  leftPose?: HandPoseClass;
  rightPose?: HandPoseClass;
  leftFingerCurls?: Partial<FingerCurls>;
  rightFingerCurls?: Partial<FingerCurls>;
  leftHandInFront?: boolean;
  rightHandInFront?: boolean;
  headTiltRad?: number;
}

export interface GesturePoseState {
  intent: GestureIntent;
  label: string;
  leanX: number;           // px horizontal sway/lean
  leanY: number;           // px vertical nod/posture drop
  tiltRad: number;         // radians head/body tilt
  poseScale: number;       // 1.0 = neutral, >1.0 = lean in
  leftShoulderLift: number;  // px upward lift (>0 = up)
  rightShoulderLift: number; // px upward lift (>0 = up)
  leftArmAngle: number;    // radians rotation around left shoulder (+ = raise outward/up)
  rightArmAngle: number;   // radians rotation around right shoulder (- = raise outward/up)
  handWavePhase: number;   // oscillating wrist/forearm wave radians
  browLift: number;        // -0.3..1.0 subtle brow/eye expression
  leftWristDelta?: Point2D;  // normalized 0..1000 delta for 2-bone IK target
  rightWristDelta?: Point2D; // normalized 0..1000 delta for 2-bone IK target
  leftHandPose?: HandPoseClass;
  rightHandPose?: HandPoseClass;
  leftFingerCurls?: FingerCurls;
  rightFingerCurls?: FingerCurls;
  leftHandInFront?: boolean;
  rightHandInFront?: boolean;
  countDigit?: number; // 1..3 for enumeration finger counting
}

export interface HeartbeatState {
  bpm: number;
  phase01: number;     // 0..1 within current cardiac cycle
  lub: number;         // 0..1 S1 primary pulse
  dub: number;         // 0..1 S2 secondary pulse
  pulse: number;       // 0..1 combined arterial envelope
  breathPhase: number; // -1..1 respiratory wave
}

export type BodyMotionMode = 'tentacles' | 'sway' | 'bounce';

export interface BodyMotionConfig {
  enabled: boolean;
  mode: BodyMotionMode;
  intensity: number; // 0.4..1.6
}

export interface SavedPortrait {
  id: string;
  name: string;
  imageDataUrl: string;
  thumbnailDataUrl?: string;
  analysis: FaceAnalysisResult;
  updatedAt: number;
}

export type AvatarVfxMode =
  | 'none'
  | 'auto-emotion'
  | 'hearts'
  | 'anger-vein'
  | 'teardrops'
  | 'sweatdrop'
  | 'shock-bolts'
  | 'blush-glow'
  | 'thought-bulb'
  | 'stars-aura'
  | 'fire'
  | 'rolling-eyes'
  | 'laser-eyes'
  | 'sparkles';
