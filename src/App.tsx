import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  AudioLines,
  Captions,
  Check,
  CheckCircle2,
  ChevronDown,
  Code2,
  Copy,
  Crosshair,
  Download,
  ExternalLink,
  Eye,
  Glasses,
  Shield,
  FileAudio,
  FileDown,
  FileUp,
  Film,
  Globe,
  Hand,
  HeartPulse,
  ImagePlus,
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
  PersonStanding,
  PhoneCall,
  PhoneOff,
  PictureInPicture2,
  Play,
  RefreshCw,
  Repeat,
  RotateCcw,
  RotateCw,
  Save,
  Search,
  Send,
  SlidersHorizontal,
  Sparkles,
  Square,
  Star,
  Trash2,
  Upload,
  Video,
  VideoOff,
  Volume2,
  Waves,
  ZoomIn,
  ZoomOut,
  Smile,
} from 'lucide-react';
import {
  AnchorOverlay,
  placeEyeAnchor,
  rotateEyeAnchors,
  rotateMouthAnchors,
  scaleEyeAnchors,
  scaleIrisAnchors,
  setIrisScaleAnchors,
  translateEyeAnchors,
  translateMouthAnchors,
  scaleMouthAnchors,
  syncEyeCircleSubAnchors,
  ANCHOR_META,
  type AnchorOrganTab,
} from './components/AnchorOverlay';
import { MeetPanel } from './components/MeetPanel';
import {
  DEFAULT_ORAL_DEBUG_POSE,
  ORAL_VISEME_PRESETS,
  OralDebugStudio,
  type OralDebugPoseParams,
} from './components/OralDebugStudio';
import {
  clampDentalArchConfig,
  createDefaultDentalConfig,
} from './lib/dentalConfig';
import {
  applyDynamicSensitivityCurve,
  buildAudioTimeline,
  createEmptyVisemeState,
  sampleTimelineAtInto,
  VISUAL_AUDIO_LEAD_FRAMES_25FPS,
  type PrecomputedAudioTimeline,
} from './lib/audioFeatures';
import {
  applyPhonemesToAudioTimeline,
  buildSpeechVisemeSchedule,
  preloadCmuDict,
  sampleSpeechScheduleInto,
  type SpeechPlaybackTracker,
} from './lib/phonemeVisemes';
import {
  computeSquareCoverCrop,
  preparePortraitBuffer,
  renderLipSyncFrame,
  sampleCleanEyelidColors,
  sampleLuminanceAt,
  type PreparedPortrait,
} from './lib/lipSyncRenderer';
import {
  computeSegmentedVisemeTrack,
  encodeAudioBufferToWav,
  EXPORT_FPS,
  parsePcm16Wav,
} from './lib/segmentedExport';
import {
  applySymmetricPupilPosition,
  clampEyebrowConfig,
  clampEyeCustomConfig,
  clampMouthExpressiveConfig,
  cloneLandmarks,
  createCompactThumbnail,
  DEFAULT_BIG_LAUGH_CONFIG,
  DEFAULT_EYE_CUSTOM_CONFIG,
  DEFAULT_EYE_RADIUS_NORM,
  DEFAULT_EYEBROW_CONFIG,
  DEFAULT_EYELASH_CONFIG,
  DEFAULT_MOUTH_EXPRESSIVE_CONFIG,
  DEFAULT_O_PUCKER_CONFIG,
  EYE_MASK_PRESETS,
  EYEBROW_STYLE_PRESETS,
  EYELASH_STYLE_PRESETS,
  GLASSES_SHAPE_PRESETS,
  clampGlassesConfig,
  deriveDefaultGlassesConfig,
  getEyebrowConfig,
  getEyeCustomConfig,
  getEyeIrisScale,
  getEyeNormalizedRadius,
  getGlassesConfig,
  loadDefaultAnchorId,
  loadSavedAnchorConfigs,
  MAX_IRIS_SCALE,
  MIN_IRIS_SCALE,
  parseAnchorImportJson,
  persistDefaultAnchorId,
  removeAnchorConfig,
  resolveFullLandmarks,
  syncEyeConfigsConsistent,
  syncSymmetricPupils,
  upsertAnchorConfig,
} from './lib/anchorStorage';
import { computeHeartbeatState } from './lib/physiologyMotion';
import {
  buildBodySegRigCache,
  buildDefaultBodyRigFromFace,
  exportDrivableBodyRigJson,
  normalizeDetectedBodyRig,
  type BodySegRigCache,
} from './lib/bodyRigEngine';
import {
  buildGestureSchedule,
  INTENT_LABELS,
  sampleGesturePoseFromSchedule,
  sampleLiveGesturePose,
  type GestureSchedule,
} from './lib/gestureEngine';
import {
  buildExpressionSchedule,
  classifyTextExpression,
  inferAcousticExpression,
  sampleExpressionFromSchedule,
  stripEmotionTags,
  type ExpressionSchedule,
} from './lib/expressionDetector';
import {
  buildEmotionOcularPromptRules,
  clampEmotionOcularMapping,
  computeOcularTargetsInto,
  createEmptyOcularFrameState,
  DEFAULT_EMOTION_OCULAR_MAP,
  OcularSmoother,
  parseEmotionOcularImportJson,
  serializeEmotionOcularConfigJson,
  setCustomEmotionOcularMap,
} from './lib/ocularExpression';
import {
  compressPortraitForStorage,
  loadSavedPortraits,
  removeSavedPortrait,
  upsertSavedPortrait,
} from './lib/portraitStorage';
import {
  applyTimbreToAudioBuffer,
  createVoiceTimbreChain,
  DEFAULT_VOICE_TIMBRE,
  isNeutralTimbre,
  VOICE_TIMBRE_PRESETS,
  type VoiceTimbreChain,
  type VoiceTimbrePreset,
  type VoiceTimbreSettings,
} from './lib/voiceTimbre';
import {
  buildSrtFromSchedule,
  buildSubtitleScheduleFromCues,
  buildSubtitleScheduleFromText,
  drawCanvasSubtitles,
  formatLiveSubtitleWindow,
  sampleSubtitleAt,
  type SubtitleCue,
  type SubtitleSchedule,
  type SubtitleStyle,
} from './lib/subtitleEngine';
import { AVATAR_PRESETS } from './lib/presets';
import type {
  AudioInputMode,
  AvatarChatMessage,
  AvatarExpression,
  AvatarVfxMode,
  BodyMotionConfig,
  BodyMotionMode,
  BodyRigState,
  DefaultLanguage,
  DentalArchConfig,
  EmotionOcularConfigMap,
  EmotionOcularMapping,
  ExternalMotionDriveFrame,
  EyebrowConfig,
  EyebrowRenderMode,
  EyebrowStylePreset,
  EyeCustomConfig,
  EyelashConfig,
  EyelashStyle,
  EyeMaskPreset,
  EyeMaskShape,
  FaceAnalysisResult,
  FaceLandmarks,
  GlassesFrameConfig,
  GlassesFrameShapePreset,
  GestureIntent,
  GesturePoseState,
  MouthExpressiveConfig,
  MouthStyle,
  Point2D,
  PupilSymmetryMode,
  SavedAnchorConfig,
  SavedPortrait,
  SearchSource,
  SyncExportResult,
  VoiceOption,
} from './types';

const EMOTION_OCULAR_STORAGE_KEY = 'voxframe-emotion-ocular-map';
const EMOTION_TRANSITION_STORAGE_KEY = 'voxframe-emotion-transition-ms';

const CORE_EMOTION_OPTIONS: ReadonlyArray<{
  id: AvatarExpression;
  label: string;
  zh: string;
}> = [
  { id: 'neutral', label: 'Neutral', zh: '中性' },
  { id: 'happy', label: 'Happy', zh: '开心' },
  { id: 'sad', label: 'Sad', zh: '悲伤' },
  { id: 'angry', label: 'Angry', zh: '愤怒' },
  { id: 'surprise', label: 'Surprised', zh: '惊讶' },
  { id: 'fatigued', label: 'Fatigued', zh: '疲惫' },
];

const ALL_EXPRESSION_OPTIONS: ReadonlyArray<{
  id: AvatarExpression;
  label: string;
  zh?: string;
}> = [
  { id: 'neutral', label: 'Neutral', zh: '中性' },
  { id: 'happy', label: 'Happy', zh: '开心' },
  { id: 'sad', label: 'Sad', zh: '悲伤' },
  { id: 'angry', label: 'Angry', zh: '愤怒' },
  { id: 'surprise', label: 'Surprised', zh: '惊讶' },
  { id: 'fatigued', label: 'Fatigued', zh: '疲惫' },
  { id: 'joy', label: 'Joy' },
  { id: 'excited', label: 'Excited' },
  { id: 'energy', label: 'Energy' },
  { id: 'playful', label: 'Playful' },
  { id: 'thoughtful', label: 'Thoughtful' },
  { id: 'confused', label: 'Confused' },
  { id: 'sarcastic', label: 'Sarcastic' },
  { id: 'shocked', label: 'Shocked' },
  { id: 'shy', label: 'Shy' },
  { id: 'bored', label: 'Bored' },
  { id: 'confident', label: 'Confident' },
  { id: 'curious', label: 'Curious' },
  { id: 'amused', label: 'Amused' },
  { id: 'skeptical', label: 'Skeptical' },
  { id: 'trust', label: 'Trust' },
  { id: 'anxious', label: 'Anxious' },
  { id: 'ashamed', label: 'Ashamed' },
  { id: 'suspicious', label: 'Suspicious' },
];

function sanitizeEmotionOcularMap(raw: unknown): EmotionOcularConfigMap {
  if (!raw || typeof raw !== 'object') return {};
  const result: EmotionOcularConfigMap = {};
  const rec = raw as Record<string, Partial<EmotionOcularMapping> | undefined>;
  const keys = Object.keys(rec);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (rec[k] && typeof rec[k] === 'object') {
      const def = DEFAULT_EMOTION_OCULAR_MAP[k as AvatarExpression] ?? DEFAULT_EMOTION_OCULAR_MAP.neutral;
      result[k as AvatarExpression] = clampEmotionOcularMapping(rec[k], def);
    }
  }
  return result;
}

const DEFAULT_LANGUAGE_OPTIONS: Array<{ id: DefaultLanguage; label: string }> = [
  { id: 'auto', label: 'Auto (Bilingual)' },
  { id: 'zh-CN', label: '中文 (普通话)' },
  { id: 'en-US', label: 'English (US)' },
  { id: 'ja-JP', label: '日本語' },
  { id: 'ko-KR', label: '한국어' },
  { id: 'es-ES', label: 'Español' },
  { id: 'fr-FR', label: 'Français' },
  { id: 'de-DE', label: 'Deutsch' },
];

const DEFAULT_SAMPLE_SCRIPTS: Record<DefaultLanguage, string> = {
  auto: "Hello everyone! I'm joining this Google Meet session with my live lip-synced avatar.",
  'en-US': "Hello everyone! I'm joining this Google Meet session with my live lip-synced avatar.",
  'zh-CN': '大家好！我正在使用实时口型同步的虚拟形象参加这次视频会议。',
  'ja-JP': 'みなさんこんにちは！リアルタイムのリップシンクアバターで参加しています。',
  'ko-KR': '안녕하세요 여러분! 실시간 립싱크 아바타로 회의에 참여하고 있습니다.',
  'es-ES': '¡Hola a todos! Me uno a esta reunión con mi avatar con sincronización labial en vivo.',
  'fr-FR': 'Bonjour à tous ! Je rejoins cette réunion avec mon avatar synchronisé en direct.',
  'de-DE': 'Hallo zusammen! Ich nehme mit meinem Live-Lippensynchron-Avatar an diesem Meeting teil.',
};

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToArrayBuffer(b64: string): ArrayBuffer {
  const clean = b64.includes(',') ? b64.split(',')[1] : b64;
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes.buffer;
}

function float32ToPcm16Base64(floatData: Float32Array): string {
  const pcm = new Int16Array(floatData.length);
  for (let i = 0; i < floatData.length; i++) {
    const clamped = Math.max(-1, Math.min(1, floatData[i]));
    pcm[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }
  return arrayBufferToBase64(pcm.buffer);
}

function pcm16Base64ToFloat32(base64: string): Float32Array {
  const buf = base64ToArrayBuffer(base64);
  const view = new DataView(buf);
  const sampleCount = Math.floor(buf.byteLength / 2);
  const float32 = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    float32[i] = view.getInt16(i * 2, true) / 32768;
  }
  return float32;
}

const CANVAS_SIZE = 720;
const VOICE_OPTIONS: Array<{ id: VoiceOption; label: string }> = [
  { id: 'Kore', label: 'Kore (Warm Neutral)' },
  { id: 'Puck', label: 'Puck (Bright Expressive)' },
  { id: 'Zephyr', label: 'Zephyr (Crisp Conversational)' },
  { id: 'Charon', label: 'Charon (Deep Steady)' },
  { id: 'Fenrir', label: 'Fenrir (Bold Resonant)' },
];

const DEFAULT_MANUAL_LANDMARKS: FaceLandmarks = {
  leftEye: { x: 430, y: 360 },
  rightEye: { x: 570, y: 360 },
  mouthLeft: { x: 452, y: 472 },
  upperLip: { x: 500, y: 465 },
  mouthRight: { x: 548, y: 472 },
  lowerLip: { x: 500, y: 484 },
  chinBottom: { x: 500, y: 548 },
};

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function resolveInitialAnchorSetup(): {
  savedAnchors: SavedAnchorConfig[];
  defaultAnchorId: string | null;
  defaultConfig: SavedAnchorConfig | null;
  preset: (typeof AVATAR_PRESETS)[number];
} {
  const savedAnchors = loadSavedAnchorConfigs();
  const storedDefaultId = loadDefaultAnchorId();
  const defaultConfig = storedDefaultId
    ? savedAnchors.find((c) => c.id === storedDefaultId) ?? null
    : null;
  const matchingPreset = defaultConfig
    ? AVATAR_PRESETS.find((p) => p.id === defaultConfig.presetId) ?? AVATAR_PRESETS[0]
    : AVATAR_PRESETS[0];
  return {
    savedAnchors,
    defaultAnchorId: defaultConfig ? defaultConfig.id : null,
    defaultConfig,
    preset: matchingPreset,
  };
}

export default function App() {
  useEffect(() => {
    void preloadCmuDict();
  }, []);

  const initialSetupRef = useRef<ReturnType<typeof resolveInitialAnchorSetup> | null>(
    null
  );
  if (!initialSetupRef.current) {
    initialSetupRef.current = resolveInitialAnchorSetup();
  }
  const initialSetup = initialSetupRef.current;
  const hasPresetDefaultAnchor = Boolean(
    initialSetup.defaultConfig &&
      AVATAR_PRESETS.some((p) => p.id === initialSetup.defaultConfig!.presetId)
  );

  // Portrait & facial landmarks state
  const [selectedPresetId, setSelectedPresetId] = useState<string>(
    initialSetup.preset.id
  );
  const [portraitSrc, setPortraitSrc] = useState<string>(
    initialSetup.preset.imageUrl
  );
  const [analysis, setAnalysis] = useState<FaceAnalysisResult>(() =>
    hasPresetDefaultAnchor && initialSetup.defaultConfig
      ? {
          ...initialSetup.preset.analysis,
          mouthStyle: initialSetup.defaultConfig.mouthStyle,
          speciesOrLabel:
            initialSetup.defaultConfig.speciesOrLabel ||
            initialSetup.preset.analysis.speciesOrLabel,
          landmarks: cloneLandmarks(initialSetup.defaultConfig.landmarks),
        }
      : initialSetup.preset.analysis
  );
  const [landmarks, setLandmarks] = useState<FaceLandmarks>(() =>
    hasPresetDefaultAnchor && initialSetup.defaultConfig
      ? cloneLandmarks(initialSetup.defaultConfig.landmarks)
      : initialSetup.preset.analysis.landmarks
  );
  const [isAnalyzingFace, setIsAnalyzingFace] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [autoDetectMouth, setAutoDetectMouth] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('voxframe-auto-detect-mouth');
      if (saved === 'false') return false;
    } catch {
      // Ignore storage errors
    }
    return true;
  });
  const autoDetectMouthRef = useRef(autoDetectMouth);
  useEffect(() => {
    autoDetectMouthRef.current = autoDetectMouth;
  }, [autoDetectMouth]);
  const [editingAnchors, setEditingAnchors] = useState(false);
  const [placingEyeStep, setPlacingEyeStep] = useState<'idle' | 'left' | 'right'>('idle');
  const [previewEyeInEditor, setPreviewEyeInEditor] = useState<boolean>(false);
  const [previewMaxClosure, setPreviewMaxClosure] = useState<boolean>(false);
  const [anchorFullscreen, setAnchorFullscreen] = useState(false);
  const [anchorOrganTab, setAnchorOrganTab] = useState<AnchorOrganTab>('mouth');
  const [anchorNudgeTarget, setAnchorNudgeTarget] = useState<
    'mouth' | 'eyes' | 'leftEye' | 'rightEye' | 'glasses'
  >('mouth');
  const [selectedAnchorKey, setSelectedAnchorKey] = useState<string | null>(null);
  const [isolateGlassesLayer, setIsolateGlassesLayer] = useState<boolean>(false);
  const [glassesSymmetric, setGlassesSymmetric] = useState<boolean>(true);
  const [irisScaleTarget, setIrisScaleTarget] = useState<'both' | 'left' | 'right'>('both');
  const [pupilSymmetry, setPupilSymmetry] = useState<PupilSymmetryMode>('parallel');
  const [nudgeMouthStep, setNudgeMouthStep] = useState<1 | 5>(1);
  const [syncJawWithMouth, setSyncJawWithMouth] = useState<boolean>(true);
  const [syncBrowWithEyes, setSyncBrowWithEyes] = useState<boolean>(true);
  const [showEyeRigAnchors, setShowEyeRigAnchors] = useState<boolean>(false);
  const [showDetailedLipAnchors, setShowDetailedLipAnchors] = useState<boolean>(false);
  const [anchorZoom, setAnchorZoom] = useState(1);
  const [anchorPan, setAnchorPan] = useState<{ x: number; y: number }>({
    x: 0,
    y: 0,
  });
  const [isPanningStage, setIsPanningStage] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  // Video & lip-sync state
  const [isLive, setIsLive] = useState(false);
  const [sensitivity, setSensitivity] = useState<number>(() =>
    typeof initialSetup.defaultConfig?.sensitivity === 'number'
      ? initialSetup.defaultConfig.sensitivity
      : 1.25
  );
  const [sensitivityInput, setSensitivityInput] = useState<string>(() =>
    (typeof initialSetup.defaultConfig?.sensitivity === 'number'
      ? initialSetup.defaultConfig.sensitivity
      : 1.25
    ).toFixed(2)
  );
  const [teethBalance, setTeethBalance] = useState<number>(() =>
    typeof initialSetup.defaultConfig?.teethBalance === 'number'
      ? initialSetup.defaultConfig.teethBalance
      : 1.0
  );
  const [teethGap, setTeethGap] = useState<number>(() =>
    typeof initialSetup.defaultConfig?.teethGap === 'number'
      ? initialSetup.defaultConfig.teethGap
      : 1.0
  );
  const [smoothing, setSmoothing] = useState<number>(() =>
    typeof initialSetup.defaultConfig?.smoothing === 'number'
      ? initialSetup.defaultConfig.smoothing
      : 0.25
  );
  const [mouthResponse, setMouthResponse] = useState<number>(() =>
    typeof initialSetup.defaultConfig?.mouthResponse === 'number'
      ? initialSetup.defaultConfig.mouthResponse
      : 1.25
  );
  const [mouthDamping, setMouthDamping] = useState<number>(() =>
    typeof initialSetup.defaultConfig?.mouthDamping === 'number'
      ? initialSetup.defaultConfig.mouthDamping
      : 0.25
  );
  const [visualLeadFrames, setVisualLeadFrames] = useState<number>(() =>
    typeof initialSetup.defaultConfig?.visualLeadFrames === 'number'
      ? initialSetup.defaultConfig.visualLeadFrames
      : VISUAL_AUDIO_LEAD_FRAMES_25FPS
  );
  const [visualLeadInput, setVisualLeadInput] = useState<string>(() =>
    (typeof initialSetup.defaultConfig?.visualLeadFrames === 'number'
      ? initialSetup.defaultConfig.visualLeadFrames
      : VISUAL_AUDIO_LEAD_FRAMES_25FPS
    ).toFixed(2)
  );
  const [audioMode, setAudioMode] = useState<AudioInputMode>('microphone');
  const [micActive, setMicActive] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);

  // Avatar scale / Dwarf mode (小矮人模式) & stage backdrop alignment
  const [avatarScale, setAvatarScale] = useState<number>(() =>
    typeof initialSetup.defaultConfig?.avatarScale === 'number'
      ? initialSetup.defaultConfig.avatarScale
      : 1.0
  );
  const [avatarScaleInput, setAvatarScaleInput] = useState<string>(() =>
    (typeof initialSetup.defaultConfig?.avatarScale === 'number'
      ? initialSetup.defaultConfig.avatarScale
      : 1.0
    ).toFixed(2)
  );
  const [avatarOffsetY, setAvatarOffsetY] = useState<number>(() =>
    typeof initialSetup.defaultConfig?.avatarOffsetY === 'number'
      ? initialSetup.defaultConfig.avatarOffsetY
      : 0
  );
  const [backdropMode, setBackdropMode] = useState<'ambient-blur' | 'stage-gradient' | 'none'>(() =>
    initialSetup.defaultConfig?.backdropMode ?? 'ambient-blur'
  );

  // Default Language & TTS state
  const [defaultLanguage, setDefaultLanguage] = useState<DefaultLanguage>(() => {
    try {
      const saved = localStorage.getItem('voxframe-default-language') as DefaultLanguage | null;
      if (saved && DEFAULT_LANGUAGE_OPTIONS.some((o) => o.id === saved)) {
        return saved;
      }
    } catch {
      // Ignore storage errors
    }
    return 'auto';
  });
  const [ttsText, setTtsText] = useState(() => {
    try {
      const saved = localStorage.getItem('voxframe-default-language') as DefaultLanguage | null;
      if (saved && DEFAULT_SAMPLE_SCRIPTS[saved]) {
        return DEFAULT_SAMPLE_SCRIPTS[saved];
      }
    } catch {
      // Ignore storage errors
    }
    return DEFAULT_SAMPLE_SCRIPTS['en-US'];
  });
  const [ttsVoice, setTtsVoice] = useState<VoiceOption>(
    initialSetup.preset.analysis.suggestedVoice
  );
  const [ttsStyle, setTtsStyle] = useState('Friendly, articulate, conversational');
  const [isGeneratingTts, setIsGeneratingTts] = useState(false);
  const [ttsError, setTtsError] = useState<string | null>(null);
  const [isPlayingGeneratedAudio, setIsPlayingGeneratedAudio] = useState(false);
  const [loopAudio, setLoopAudio] = useState(false);
  const [browserVoices, setBrowserVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedBrowserVoiceUri, setSelectedBrowserVoiceUri] = useState<string>('');
  const [browserPitch, setBrowserPitch] = useState<number>(1.0);
  const [browserRate, setBrowserRate] = useState<number>(1.0);
  const [voiceTimbre, setVoiceTimbre] = useState<VoiceTimbreSettings>(() => {
    try {
      const raw = localStorage.getItem('voxframe-voice-timbre');
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<VoiceTimbreSettings>;
        if (typeof parsed.pitchSemitones === 'number') {
          return {
            preset: parsed.preset || 'custom',
            pitchSemitones: Math.max(-10, Math.min(10, parsed.pitchSemitones)),
            lowGainDb: Math.max(-12, Math.min(12, Number(parsed.lowGainDb) || 0)),
            midGainDb: Math.max(-12, Math.min(12, Number(parsed.midGainDb) || 0)),
            highGainDb: Math.max(-12, Math.min(12, Number(parsed.highGainDb) || 0)),
            robotMix: Math.max(0, Math.min(1, Number(parsed.robotMix) || 0)),
          };
        }
      }
    } catch {
      // Ignore storage errors
    }
    return DEFAULT_VOICE_TIMBRE;
  });

  const pickVoiceForLanguage = useCallback(
    (voices: SpeechSynthesisVoice[], lang: DefaultLanguage) => {
      if (voices.length === 0) return '';
      if (lang !== 'auto') {
        const prefix = lang.split('-')[0].toLowerCase();
        const exact = voices.find((v) => v.lang.toLowerCase() === lang.toLowerCase());
        if (exact) return exact.voiceURI;
        const partial = voices.find((v) => v.lang.toLowerCase().startsWith(prefix));
        if (partial) return partial.voiceURI;
      }
      const def =
        voices.find((v) => v.lang.startsWith('en') || v.lang.startsWith('zh')) ||
        voices[0];
      return def ? def.voiceURI : '';
    },
    []
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const updateVoices = () => {
      const voices = window.speechSynthesis.getVoices();
      setBrowserVoices(voices);
      if (voices.length > 0) {
        setSelectedBrowserVoiceUri((curr) => curr || pickVoiceForLanguage(voices, defaultLanguage));
      }
    };
    updateVoices();
    window.speechSynthesis.onvoiceschanged = updateVoices;
  }, [defaultLanguage, pickVoiceForLanguage]);

  const handleDefaultLanguageChange = (nextLang: DefaultLanguage) => {
    setDefaultLanguage(nextLang);
    try {
      localStorage.setItem('voxframe-default-language', nextLang);
    } catch {
      // Ignore storage errors
    }
    if (browserVoices.length > 0) {
      const matched = pickVoiceForLanguage(browserVoices, nextLang);
      if (matched) setSelectedBrowserVoiceUri(matched);
    }
    setTtsText((prev) => {
      const isBuiltInSample = Object.values(DEFAULT_SAMPLE_SCRIPTS).includes(prev.trim());
      return isBuiltInSample ? DEFAULT_SAMPLE_SCRIPTS[nextLang] : prev;
    });
  };

  const injectHesitationScript = useCallback(() => {
    const isZh = defaultLanguage === 'zh-CN' || /[\u4e00-\u9fff]/.test(ttsText);
    const isBuiltIn = Object.values(DEFAULT_SAMPLE_SCRIPTS).includes(ttsText.trim());
    if (!ttsText || ttsText.trim().length === 0 || isBuiltIn) {
      setTtsText(
        isZh
          ? '额……其实我……我当时真的不在场。嗯，怎么说呢……我去的时候，那个东西就已经不见了，真的不是我……'
          : 'Well... honestly, I... I was definitely in the office the whole time. Um, you know... I had no idea about that.'
      );
    } else {
      let modified = ttsText.trim();
      if (!modified.includes('...') && !modified.includes('……')) {
        if (isZh) {
          modified = '额……其实……' + modified.replace(/([，。])/g, '……嗯……');
        } else {
          modified = 'Well... honestly, ' + modified.replace(/([,.])/g, '... um, ');
        }
        setTtsText(modified);
      }
    }
    setTtsStyle(
      isZh
        ? '迟疑心虚、带有停顿与微颤语调、略显闪烁'
        : 'Hesitant, guarded, nervous deception with subtle pauses and vocal pitch strain'
    );
    const deceptivePreset = VOICE_TIMBRE_PRESETS.find((p) => p.id === 'deceptive');
    if (deceptivePreset) {
      setVoiceTimbre({
        preset: 'deceptive',
        ...deceptivePreset.settings,
      });
    }
    setAvatarExpression('thoughtful');
  }, [defaultLanguage, ttsText]);

  // Audio file upload state
  const [audioFileName, setAudioFileName] = useState<string | null>(null);
  const [audioFileUrl, setAudioFileUrl] = useState<string | null>(null);

  // Recording & PiP state
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [recordedClipUrl, setRecordedClipUrl] = useState<string | null>(null);
  const [isPipActive, setIsPipActive] = useState(false);

  // Expression & Subtitles state
  const [avatarExpression, setAvatarExpression] = useState<AvatarExpression>('neutral');
  const [autoExpression, setAutoExpression] = useState(true);
  const [eyebrowRaise, setEyebrowRaise] = useState<number>(() =>
    typeof initialSetup.defaultConfig?.eyebrowRaise === 'number'
      ? initialSetup.defaultConfig.eyebrowRaise
      : 0
  );
  const [browLidCoupling, setBrowLidCoupling] = useState<number>(() =>
    typeof initialSetup.defaultConfig?.browLidCoupling === 'number'
      ? initialSetup.defaultConfig.browLidCoupling
      : 1.0
  );
  const [dentalConfig, setDentalConfig] = useState<DentalArchConfig>(() => {
    const initialMouthStyle =
      hasPresetDefaultAnchor && initialSetup.defaultConfig
        ? initialSetup.defaultConfig.mouthStyle
        : initialSetup.preset.analysis.mouthStyle;
    return initialSetup.defaultConfig?.dentalConfig
      ? clampDentalArchConfig(initialSetup.defaultConfig.dentalConfig, initialMouthStyle)
      : createDefaultDentalConfig(initialMouthStyle);
  });
  const [mouthExpressiveConfig, setMouthExpressiveConfig] = useState<MouthExpressiveConfig>(() =>
    initialSetup.defaultConfig?.mouthExpressiveConfig
      ? clampMouthExpressiveConfig(initialSetup.defaultConfig.mouthExpressiveConfig)
      : {
          bigLaugh: { ...DEFAULT_BIG_LAUGH_CONFIG },
          oPucker: { ...DEFAULT_O_PUCKER_CONFIG },
        }
  );
  const [oralDebugActive, setOralDebugActive] = useState(false);
  const [oralDebugAutoCycle, setOralDebugAutoCycle] = useState(false);
  const [oralDebugParams, setOralDebugParams] = useState<OralDebugPoseParams>(
    DEFAULT_ORAL_DEBUG_POSE
  );
  const [emotionOcularMap, setEmotionOcularMap] = useState<EmotionOcularConfigMap>(() => {
    let loaded: EmotionOcularConfigMap = {};
    if (initialSetup.defaultConfig?.emotionOcularMap) {
      loaded = sanitizeEmotionOcularMap(initialSetup.defaultConfig.emotionOcularMap);
    } else {
      try {
        const raw = localStorage.getItem(EMOTION_OCULAR_STORAGE_KEY);
        if (raw) {
          loaded = sanitizeEmotionOcularMap(JSON.parse(raw));
        }
      } catch {
        // Ignore storage errors
      }
    }
    setCustomEmotionOcularMap(loaded);
    return loaded;
  });
  const [emotionTransitionMs, setEmotionTransitionMs] = useState<number>(() => {
    if (typeof initialSetup.defaultConfig?.emotionTransitionMs === 'number') {
      return Math.max(0, Math.min(1000, initialSetup.defaultConfig.emotionTransitionMs));
    }
    try {
      const raw = localStorage.getItem(EMOTION_TRANSITION_STORAGE_KEY);
      if (raw !== null) {
        const parsed = Number(raw);
        if (Number.isFinite(parsed)) {
          return Math.max(0, Math.min(1000, parsed));
        }
      }
    } catch {
      // Ignore storage errors
    }
    return 500;
  });
  const [configEmotionId, setConfigEmotionId] = useState<AvatarExpression>('happy');
  const [previewEmotionMappingOnStage, setPreviewEmotionMappingOnStage] = useState<boolean>(true);
  const [showEmotionJsonAiPanel, setShowEmotionJsonAiPanel] = useState<boolean>(false);
  const [showEmotionRealismAdvanced, setShowEmotionRealismAdvanced] = useState<boolean>(true);
  const [emotionJsonText, setEmotionJsonText] = useState<string>(() =>
    serializeEmotionOcularConfigJson({}, 320, true)
  );
  const [emotionJsonError, setEmotionJsonError] = useState<string | null>(null);
  const [emotionJsonNotice, setEmotionJsonNotice] = useState<string | null>(null);
  const [emotionAiContext, setEmotionAiContext] = useState<string>('');
  const [emotionAiRule, setEmotionAiRule] = useState<string>('');
  const [emotionAiScope, setEmotionAiScope] = useState<'core' | 'all'>('core');
  const [emotionAiSummary, setEmotionAiSummary] = useState<string | null>(null);
  const [isGeneratingEmotionJson, setIsGeneratingEmotionJson] = useState<boolean>(false);
  const [copiedRules, setCopiedRules] = useState<boolean>(false);
  const [showPromptPreview, setShowPromptPreview] = useState<boolean>(false);
  const emotionJsonFileInputRef = useRef<HTMLInputElement | null>(null);
  const [subtitlesEnabled, setSubtitlesEnabled] = useState(true);
  const [subtitleStyle, setSubtitleStyle] = useState<SubtitleStyle>('classic');
  const [activeSubtitle, setActiveSubtitle] = useState('');
  const [uploadedSubtitleSchedule, setUploadedSubtitleSchedule] =
    useState<SubtitleSchedule | null>(null);
  const [isTranscribingSubtitles, setIsTranscribingSubtitles] = useState(false);
  const [subtitleGenError, setSubtitleGenError] = useState<string | null>(null);

  // Live Audio Call & Type-to-Talk Chat with Avatar state
  const [liveCallStatus, setLiveCallStatus] = useState<'idle' | 'connecting' | 'connected'>('idle');
  const [liveCallMuted, setLiveCallMuted] = useState(false);
  const [liveCallError, setLiveCallError] = useState<string | null>(null);
  const [liveCallSearchingQuery, setLiveCallSearchingQuery] = useState<string | null>(null);
  const [liveCallSources, setLiveCallSources] = useState<SearchSource[]>([]);
  const [avatarSentences, setAvatarSentences] = useState<string[]>([]);
  const [liveCallTextInput, setLiveCallTextInput] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraFacing, setCameraFacing] = useState<'user' | 'environment'>('user');
  const [cameraError, setCameraError] = useState<string | null>(null);

  const [webSearchEnabled, setWebSearchEnabled] = useState(true);
  const [chatMessages, setChatMessages] = useState<AvatarChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [isChatThinking, setIsChatThinking] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [chatVoiceMode, setChatVoiceMode] = useState<'auto' | 'browser'>('auto');
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const subtitleClearTimerRef = useRef<number | null>(null);

  // Deterministic 25fps CFR Export + 16kHz Mono + Segmented Overlap + Sync Check
  const [audioOffsetSec, setAudioOffsetSec] = useState(0);
  const [segmentFrames, setSegmentFrames] = useState(75);
  const [overlapFrames, setOverlapFrames] = useState(10);
  const [hasExportableAudio, setHasExportableAudio] = useState(false);
  const [isSyncExporting, setIsSyncExporting] = useState(false);
  const [syncExportProgress, setSyncExportProgress] = useState<string | null>(null);
  const [syncExportError, setSyncExportError] = useState<string | null>(null);
  const [syncExportResult, setSyncExportResult] = useState<SyncExportResult | null>(null);
  const [isCheckingSync, setIsCheckingSync] = useState(false);

  // Saved facial anchor profiles & saved uploaded portraits
  const [savedAnchors, setSavedAnchors] = useState<SavedAnchorConfig[]>(
    () => initialSetup.savedAnchors
  );
  const [defaultAnchorId, setDefaultAnchorId] = useState<string | null>(
    () => initialSetup.defaultAnchorId
  );
  const [activeAnchorConfigId, setActiveAnchorConfigId] = useState<string | null>(
    () => initialSetup.defaultConfig?.id ?? null
  );
  const activeAnchorConfig = savedAnchors.find((c) => c.id === activeAnchorConfigId);
  const [anchorConfigName, setAnchorConfigName] = useState('');
  const [anchorSaveNotice, setAnchorSaveNotice] = useState<string | null>(null);
  const [studioInspectorTab, setStudioInspectorTab] = useState<
    'voice' | 'cast' | 'oral' | 'performance' | 'export'
  >('voice');
  const [showSavedAnchors, setShowSavedAnchors] = useState(false);
  const [showVoiceTimbre, setShowVoiceTimbre] = useState(false);
  const anchorImportInputRef = useRef<HTMLInputElement | null>(null);

  const [savedPortraits, setSavedPortraits] = useState<SavedPortrait[]>([]);
  const [activeSavedPortraitId, setActiveSavedPortraitId] = useState<string | null>(null);
  const [portraitSaveName, setPortraitSaveName] = useState('');
  const [portraitSaveNotice, setPortraitSaveNotice] = useState<string | null>(null);
  const [isSavingPortrait, setIsSavingPortrait] = useState(false);

  // Heartbeat & Sentence-Synced Gesture/Pose + Optional Body/Limb Motion state
  const [heartbeatEnabled, setHeartbeatEnabled] = useState(true);
  const [heartbeatBpm, setHeartbeatBpm] = useState(72);
  const [gesturesEnabled, setGesturesEnabled] = useState(true);
  const [gestureIntensity, setGestureIntensity] = useState(1.0);
  const [bodyMotionEnabled, setBodyMotionEnabled] = useState(false);
  const [bodyMotionMode, setBodyMotionMode] = useState<BodyMotionMode>('tentacles');
  const [bodyMotionIntensity, setBodyMotionIntensity] = useState(1.0);
  const [vfxMode, setVfxMode] = useState<AvatarVfxMode>('auto-emotion');

  // Direct DOM refs for 10Hz live telemetry/BPM/gesture readouts (zero React tree re-renders during live lip sync)
  const telemetryDbRef = useRef<HTMLSpanElement | null>(null);
  const telemetryHzRef = useRef<HTMLSpanElement | null>(null);
  const telemetryOpenPctRef = useRef<HTMLSpanElement | null>(null);
  const telemetryBarRef = useRef<HTMLDivElement | null>(null);
  const liveBpmTextRef = useRef<HTMLSpanElement | null>(null);
  const activeGestureLabelRef = useRef<HTMLParagraphElement | null>(null);
  const liveUiCacheRef = useRef({
    db: -999,
    hz: -999,
    pct: -999,
    bpm: -999,
    gestureText: '',
  });
  useEffect(() => {
    if (liveBpmTextRef.current) {
      liveBpmTextRef.current.textContent = heartbeatEnabled ? `${heartbeatBpm} BPM` : 'Paused';
    }
    if (activeGestureLabelRef.current) {
      activeGestureLabelRef.current.textContent = gesturesEnabled
        ? isLive
          ? 'Conversational · Natural Sway'
          : 'Sentence-synced'
        : 'Static';
    }
  }, [isLive, heartbeatEnabled, heartbeatBpm, gesturesEnabled]);

  // 2D Body & 21-Keypoint Hand Rig + IK + Semantic Gesture Library + External Drive
  const [bodyRig, setBodyRig] = useState<BodyRigState>(() =>
    buildDefaultBodyRigFromFace(
      hasPresetDefaultAnchor && initialSetup.defaultConfig
        ? initialSetup.defaultConfig.landmarks
        : initialSetup.preset.analysis.landmarks
    )
  );
  const [isDetectingBodyRig, setIsDetectingBodyRig] = useState(false);
  const [bodyRigNotice, setBodyRigNotice] = useState<string | null>(null);
  const [anchorEditTarget, setAnchorEditTarget] = useState<'face' | 'body'>('face');
  const [bodyDragMode, setBodyDragMode] = useState<'setup' | 'ik'>('ik');
  const [showBodySkeleton, setShowBodySkeleton] = useState(false);
  const [manualGestureOverride, setManualGestureOverride] =
    useState<GestureIntent | null>(null);
  const [showExternalDrivePanel, setShowExternalDrivePanel] = useState(false);
  const [externalDriveFrame, setExternalDriveFrame] =
    useState<ExternalMotionDriveFrame | null>(null);
  const [externalDriveJson, setExternalDriveJson] = useState(() =>
    JSON.stringify(
      {
        intent: 'pointing',
        rightWrist: { x: 690, y: 520 },
        rightPose: 'pointing',
        rightHandInFront: true,
      },
      null,
      2
    )
  );
  const [externalDriveError, setExternalDriveError] = useState<string | null>(null);

  // Refs for 60fps canvas & Web Audio pipeline
  const stageViewportRef = useRef<HTMLDivElement | null>(null);
  const panDragStartRef = useRef<{
    clientX: number;
    clientY: number;
    panX: number;
    panY: number;
  } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pipVideoRef = useRef<HTMLVideoElement | null>(null);
  const pipStreamRef = useRef<MediaStream | null>(null);
  const pipVideoTrackRef = useRef<(MediaStreamTrack & { requestFrame?: () => void }) | null>(null);
  const isPipActiveRef = useRef(false);
  const syncBackgroundLoopRef = useRef<(() => void) | null>(null);
  const bufferRef = useRef<PreparedPortrait | null>(null);
  const loadedPortraitSrcRef = useRef<string | null>(null);
  const portraitLoadTokenRef = useRef(0);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const micAnalysisInputRef = useRef<BiquadFilterNode | null>(null);
  const recordDestRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  const micRecordGainRef = useRef<GainNode | null>(null);
  const recordKeepaliveRef = useRef<ConstantSourceNode | null>(null);
  const timbreChainRef = useRef<VoiceTimbreChain | null>(null);
  const voiceTimbreRef = useRef<VoiceTimbreSettings>(voiceTimbre);
  const micStreamRef = useRef<MediaStream | null>(null);
  const micSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const micNoiseFloorRef = useRef(0.012);
  const micVoicedHoldUntilRef = useRef(0);
  const micVocalGateRef = useRef(0);
  const activeBufferSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const playbackTimelineRef = useRef<{
    timeline: PrecomputedAudioTimeline;
    startTime: number;
    gestureSchedule?: GestureSchedule;
    expressionSchedule?: ExpressionSchedule;
    subtitleSchedule?: SubtitleSchedule;
    wasLooped?: boolean;
  } | null>(null);
  const loopAudioRef = useRef(loopAudio);
  const browserLoopTimerRef = useRef<number | null>(null);
  const speechLoopAllowedRef = useRef(false);
  const speechSynthRef = useRef<SpeechPlaybackTracker>({
    active: false,
    startMs: 0,
    lastBoundaryMs: 0,
    hasReceivedBoundary: false,
    currentWordIdx: 0,
    wordStartMs: 0,
    observedSpeedScale: 1,
    schedule: null,
  });
  const speechGestureScheduleRef = useRef<GestureSchedule | null>(null);
  const speechExpressionScheduleRef = useRef<ExpressionSchedule | null>(null);
  const speechSubtitleScheduleRef = useRef<SubtitleSchedule | null>(null);
  const subtitlesEnabledRef = useRef(subtitlesEnabled);
  const subtitleStyleRef = useRef(subtitleStyle);
  const activeSubtitleRef = useRef(activeSubtitle);
  const audioSubtitleCacheRef = useRef<Map<string, SubtitleSchedule>>(new Map());
  const defaultLanguageRef = useRef(defaultLanguage);
  const liveMicSubtitleTimerRef = useRef<number | null>(null);
  const ttsClientCacheRef = useRef<Map<string, AudioBuffer>>(new Map());
  const latestAudioSourceRef = useRef<{
    base64: string;
    mimeType: string;
    scriptText?: string;
    subtitleSchedule?: SubtitleSchedule;
    label: string;
  } | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);

  // Live Audio Call refs
  const audioModeRef = useRef(audioMode);
  const liveCallStatusRef = useRef(liveCallStatus);
  const liveCallMutedRef = useRef(liveCallMuted);
  const liveCallWsRef = useRef<WebSocket | null>(null);
  const liveCallInputCtxRef = useRef<AudioContext | null>(null);
  const liveCallMicStreamRef = useRef<MediaStream | null>(null);
  const liveCallRecordSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const liveCallRecordGainRef = useRef<GainNode | null>(null);
  const liveCallSilentSinkRef = useRef<GainNode | null>(null);
  const liveCallProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const liveCallNextStartTimeRef = useRef(0);
  const liveCallLastAudioEndTimeRef = useRef(0);
  const liveCallActiveSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const liveCallChunksRef = useRef<
    Array<{
      startTime: number;
      endTime: number;
      timeline: PrecomputedAudioTimeline;
    }>
  >([]);
  const liveCallSentenceAccumRef = useRef('');
  const liveCallTurnJustEndedRef = useRef(false);

  // Live Camera Vision refs (1 FPS to Live Call + snapshots for Type-to-Talk)
  const cameraActiveRef = useRef(cameraActive);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const cameraVideoRef = useRef<HTMLVideoElement | null>(null);
  const cameraCaptureCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Live animation refs to avoid restarting RAF loop on slider tweaks
  const isLiveRef = useRef(isLive);
  const editingAnchorsRef = useRef(editingAnchors);
  const placingEyeStepRef = useRef<'idle' | 'left' | 'right'>(placingEyeStep);
  const previewEyeInEditorRef = useRef(previewEyeInEditor);
  const previewMaxClosureRef = useRef(previewMaxClosure);
  const landmarksRef = useRef(landmarks);
  const mouthStyleRef = useRef(analysis.mouthStyle);
  const sensitivityRef = useRef(sensitivity);
  const teethBalanceRef = useRef(teethBalance);
  const teethGapRef = useRef(teethGap);
  const smoothingRef = useRef(smoothing);
  const mouthResponseRef = useRef(mouthResponse);
  const mouthDampingRef = useRef(mouthDamping);
  const visualLeadFramesRef = useRef(visualLeadFrames);
  const heartbeatEnabledRef = useRef(heartbeatEnabled);
  const heartbeatBpmRef = useRef(heartbeatBpm);
  const gesturesEnabledRef = useRef(gesturesEnabled);
  const gestureIntensityRef = useRef(gestureIntensity);
  const bodyMotionEnabledRef = useRef(bodyMotionEnabled);
  const bodyMotionModeRef = useRef(bodyMotionMode);
  const bodyMotionIntensityRef = useRef(bodyMotionIntensity);
  const vfxModeRef = useRef(vfxMode);
  const bodyRigRef = useRef<BodyRigState>(bodyRig);
  const bodySegCacheRef = useRef<BodySegRigCache | null>(null);
  const showBodySkeletonRef = useRef(showBodySkeleton);
  const manualGestureOverrideRef = useRef<GestureIntent | null>(manualGestureOverride);
  const externalDriveFrameRef = useRef<ExternalMotionDriveFrame | null>(externalDriveFrame);
  const avatarExpressionRef = useRef(avatarExpression);
  const autoExpressionRef = useRef(autoExpression);
  const eyebrowRaiseRef = useRef(eyebrowRaise);
  const browLidCouplingRef = useRef(browLidCoupling);
  const emotionTransitionMsRef = useRef(emotionTransitionMs);
  const standbyOcularVersionRef = useRef(0);
  const dentalConfigRef = useRef<DentalArchConfig>(dentalConfig);
  const mouthExpressiveConfigRef = useRef<MouthExpressiveConfig>(mouthExpressiveConfig);
  const oralDebugActiveRef = useRef(oralDebugActive);
  const oralDebugAutoCycleRef = useRef(oralDebugAutoCycle);
  const oralDebugParamsRef = useRef<OralDebugPoseParams>(oralDebugParams);
  const oralDebugVersionRef = useRef(0);
  const avatarScaleRef = useRef(avatarScale);
  const avatarOffsetYRef = useRef(avatarOffsetY);
  const backdropModeRef = useRef(backdropMode);
  const smoothOpenRef = useRef(0);
  const smoothOpenOutRef = useRef(0);
  const smoothSpreadRef = useRef(0);
  const smoothRoundRef = useRef(0);
  const smoothTongueLiftRef = useRef(0.04);
  const smoothTongueCurlRef = useRef(0);
  const smoothTongueBladeRef = useRef(0);
  const smoothTongueProtrusionRef = useRef(0);
  const smoothLipPressRef = useRef(0);
  const smoothLabiodentalRef = useRef(0);
  const smoothVelRef = useRef({
    open: 0,
    spread: 0,
    round: 0,
    lipPress: 0,
    labiodental: 0,
  });
  const smoothPrevTargetRef = useRef({
    open: 0,
    spread: 0,
    round: 0,
    lipPress: 0,
    labiodental: 0,
  });
  const micStopHoldRef = useRef(0);
  const micPrevOpenRef = useRef(0);
  const micOpenEnvRef = useRef(0);
  const micRateRef = useRef(1.0);
  const lastVocalActivityMsRef = useRef(0);
  const lastAcousticExprChangeMsRef = useRef(0);
  const cachedCanvasCtxRef = useRef<{
    canvas: HTMLCanvasElement;
    ctx: CanvasRenderingContext2D;
  } | null>(null);
  const bodyMotionObjRef = useRef({
    enabled: true,
    mode: bodyMotionMode,
    intensity: bodyMotionIntensity,
  });
  const liveOcularSmootherRef = useRef<OcularSmoother>(new OcularSmoother());
  const smoothGestureRef = useRef<GesturePoseState>({
    intent: 'neutral',
    label: 'Conversational · Natural Sway',
    leanX: 0,
    leanY: 0,
    tiltRad: 0,
    poseScale: 1,
    leftShoulderLift: 0,
    rightShoulderLift: 0,
    leftArmAngle: 0,
    rightArmAngle: 0,
    handWavePhase: 0,
    browLift: 0,
    leftWristDelta: { x: 0, y: 0 },
    rightWristDelta: { x: 0, y: 0 },
    leftHandPose: 'neutral',
    rightHandPose: 'neutral',
    leftHandInFront: true,
    rightHandInFront: true,
    countDigit: 5,
  });

  useEffect(() => {
    isLiveRef.current = isLive;
  }, [isLive]);

  useEffect(() => {
    editingAnchorsRef.current = editingAnchors;
  }, [editingAnchors]);

  useEffect(() => {
    placingEyeStepRef.current = placingEyeStep;
  }, [placingEyeStep]);

  useEffect(() => {
    previewEyeInEditorRef.current = previewEyeInEditor;
  }, [previewEyeInEditor]);

  useEffect(() => {
    previewMaxClosureRef.current = previewMaxClosure;
  }, [previewMaxClosure]);

  useEffect(() => {
    landmarksRef.current = landmarks;
  }, [landmarks]);

  useEffect(() => {
    mouthStyleRef.current = analysis.mouthStyle;
    oralDebugVersionRef.current += 1;
  }, [analysis.mouthStyle]);

  useEffect(() => {
    sensitivityRef.current = sensitivity;
  }, [sensitivity]);

  useEffect(() => {
    teethBalanceRef.current = teethBalance;
    oralDebugVersionRef.current += 1;
  }, [teethBalance]);

  useEffect(() => {
    teethGapRef.current = teethGap;
    oralDebugVersionRef.current += 1;
  }, [teethGap]);

  useEffect(() => {
    smoothingRef.current = smoothing;
  }, [smoothing]);

  useEffect(() => {
    mouthResponseRef.current = mouthResponse;
  }, [mouthResponse]);

  useEffect(() => {
    mouthDampingRef.current = mouthDamping;
  }, [mouthDamping]);

  useEffect(() => {
    visualLeadFramesRef.current = visualLeadFrames;
    setVisualLeadInput((prev) => {
      const parsed = Number(prev);
      return Number.isFinite(parsed) && Math.abs(parsed - visualLeadFrames) < 0.0005 && prev.trim() !== ''
        ? prev
        : visualLeadFrames.toFixed(2);
    });
  }, [visualLeadFrames]);

  useEffect(() => {
    heartbeatEnabledRef.current = heartbeatEnabled;
  }, [heartbeatEnabled]);

  useEffect(() => {
    heartbeatBpmRef.current = heartbeatBpm;
  }, [heartbeatBpm]);

  useEffect(() => {
    gesturesEnabledRef.current = gesturesEnabled;
  }, [gesturesEnabled]);

  useEffect(() => {
    gestureIntensityRef.current = gestureIntensity;
  }, [gestureIntensity]);

  useEffect(() => {
    bodyMotionEnabledRef.current = bodyMotionEnabled;
  }, [bodyMotionEnabled]);

  useEffect(() => {
    bodyMotionModeRef.current = bodyMotionMode;
  }, [bodyMotionMode]);

  useEffect(() => {
    bodyMotionIntensityRef.current = bodyMotionIntensity;
  }, [bodyMotionIntensity]);

  useEffect(() => {
    vfxModeRef.current = vfxMode;
  }, [vfxMode]);

  useEffect(() => {
    bodyRigRef.current = bodyRig;
    if (bufferRef.current) {
      bodySegCacheRef.current =
        buildBodySegRigCache(
          bufferRef.current.pixels,
          CANVAS_SIZE,
          bodyRig,
          landmarksRef.current
        ) ?? null;
    }
  }, [bodyRig]);

  useEffect(() => {
    showBodySkeletonRef.current = showBodySkeleton;
  }, [showBodySkeleton]);

  useEffect(() => {
    manualGestureOverrideRef.current = manualGestureOverride;
  }, [manualGestureOverride]);

  useEffect(() => {
    externalDriveFrameRef.current = externalDriveFrame;
  }, [externalDriveFrame]);

  useEffect(() => {
    loadSavedPortraits().then((portraits) => {
      setSavedPortraits(portraits);
      const defCfg = initialSetupRef.current?.defaultConfig;
      if (defCfg && defCfg.presetId === 'custom') {
        const matched = defCfg.savedPortraitId
          ? portraits.find((p) => p.id === defCfg.savedPortraitId)
          : portraits.find(
              (p) =>
                p.name.toLowerCase() === defCfg.name.toLowerCase() ||
                p.analysis.speciesOrLabel === defCfg.speciesOrLabel
            );
        if (matched) {
          setSelectedPresetId('custom');
          setActiveSavedPortraitId(matched.id);
          setPortraitSaveName(matched.name);
          setPortraitSrc(matched.imageDataUrl);
          const clonedLm = cloneLandmarks(defCfg.landmarks);
          if (defCfg.eyebrowConfig && !clonedLm.eyebrowConfig) {
            clonedLm.eyebrowConfig = clampEyebrowConfig(defCfg.eyebrowConfig);
          }
          setLandmarks(clonedLm);
          setAnalysis({
            ...matched.analysis,
            mouthStyle: defCfg.mouthStyle,
            speciesOrLabel: defCfg.speciesOrLabel || matched.analysis.speciesOrLabel,
            landmarks: clonedLm,
          });
          if (matched.analysis.suggestedVoice) {
            setTtsVoice(matched.analysis.suggestedVoice);
          }
        } else {
          const clonedLm = cloneLandmarks(defCfg.landmarks);
          if (defCfg.eyebrowConfig && !clonedLm.eyebrowConfig) {
            clonedLm.eyebrowConfig = clampEyebrowConfig(defCfg.eyebrowConfig);
          }
          setLandmarks(clonedLm);
          setAnalysis((prev) => ({
            ...prev,
            mouthStyle: defCfg.mouthStyle,
            speciesOrLabel: defCfg.speciesOrLabel || prev.speciesOrLabel,
            landmarks: clonedLm,
          }));
        }
        if (defCfg && defCfg.id) {
          setActiveAnchorConfigId(defCfg.id);
        }
        if (typeof defCfg?.sensitivity === 'number') {
          setSensitivity(defCfg.sensitivity);
          setSensitivityInput(defCfg.sensitivity.toFixed(2));
        }
        if (typeof defCfg?.smoothing === 'number') setSmoothing(defCfg.smoothing);
        if (typeof defCfg?.mouthResponse === 'number') setMouthResponse(defCfg.mouthResponse);
        if (typeof defCfg?.mouthDamping === 'number') setMouthDamping(defCfg.mouthDamping);
        if (typeof defCfg?.visualLeadFrames === 'number') {
          setVisualLeadFrames(defCfg.visualLeadFrames);
          setVisualLeadInput(defCfg.visualLeadFrames.toFixed(2));
        }
        if (typeof defCfg?.teethBalance === 'number') setTeethBalance(defCfg.teethBalance);
        if (typeof defCfg?.teethGap === 'number') setTeethGap(defCfg.teethGap);
        if (typeof defCfg?.eyebrowRaise === 'number') setEyebrowRaise(defCfg.eyebrowRaise);
        if (typeof defCfg?.browLidCoupling === 'number') setBrowLidCoupling(defCfg.browLidCoupling);
        if (defCfg?.dentalConfig) {
          setDentalConfig(
            clampDentalArchConfig(
              defCfg.dentalConfig,
              defCfg.mouthStyle || analysis.mouthStyle
            )
          );
        } else if (defCfg?.mouthStyle) {
          setDentalConfig(createDefaultDentalConfig(defCfg.mouthStyle));
        }
        if (defCfg?.mouthExpressiveConfig) {
          setMouthExpressiveConfig(clampMouthExpressiveConfig(defCfg.mouthExpressiveConfig));
        }
        if (defCfg?.emotionOcularMap) {
          const clean = sanitizeEmotionOcularMap(defCfg.emotionOcularMap);
          setCustomEmotionOcularMap(clean);
          setEmotionOcularMap(clean);
        }
        if (typeof defCfg?.emotionTransitionMs === 'number') {
          setEmotionTransitionMs(Math.max(0, Math.min(1000, defCfg.emotionTransitionMs)));
        }
        if (typeof defCfg?.avatarScale === 'number') {
          setAvatarScale(defCfg.avatarScale);
          setAvatarScaleInput(defCfg.avatarScale.toFixed(2));
        }
        if (typeof defCfg?.avatarOffsetY === 'number') setAvatarOffsetY(defCfg.avatarOffsetY);
        if (defCfg?.backdropMode) setBackdropMode(defCfg.backdropMode);
      }
    });
  }, []);

  useEffect(() => {
    avatarExpressionRef.current = avatarExpression;
  }, [avatarExpression]);

  useEffect(() => {
    autoExpressionRef.current = autoExpression;
  }, [autoExpression]);

  useEffect(() => {
    eyebrowRaiseRef.current = eyebrowRaise;
    standbyOcularVersionRef.current += 1;
  }, [eyebrowRaise]);

  useEffect(() => {
    browLidCouplingRef.current = browLidCoupling;
    standbyOcularVersionRef.current += 1;
  }, [browLidCoupling]);

  useEffect(() => {
    dentalConfigRef.current = dentalConfig;
    oralDebugVersionRef.current += 1;
  }, [dentalConfig]);

  useEffect(() => {
    mouthExpressiveConfigRef.current = mouthExpressiveConfig;
    oralDebugVersionRef.current += 1;
    standbyOcularVersionRef.current += 1;
  }, [mouthExpressiveConfig]);

  useEffect(() => {
    oralDebugActiveRef.current = oralDebugActive;
    oralDebugVersionRef.current += 1;
  }, [oralDebugActive]);

  useEffect(() => {
    oralDebugAutoCycleRef.current = oralDebugAutoCycle;
    oralDebugVersionRef.current += 1;
  }, [oralDebugAutoCycle]);

  useEffect(() => {
    oralDebugParamsRef.current = oralDebugParams;
    oralDebugVersionRef.current += 1;
  }, [oralDebugParams]);

  useEffect(() => {
    setCustomEmotionOcularMap(emotionOcularMap);
    standbyOcularVersionRef.current += 1;
    try {
      localStorage.setItem(EMOTION_OCULAR_STORAGE_KEY, JSON.stringify(emotionOcularMap));
    } catch {
      // Ignore storage quota errors
    }
  }, [emotionOcularMap]);

  useEffect(() => {
    emotionTransitionMsRef.current = emotionTransitionMs;
    standbyOcularVersionRef.current += 1;
    try {
      localStorage.setItem(EMOTION_TRANSITION_STORAGE_KEY, String(emotionTransitionMs));
    } catch {
      // Ignore storage errors
    }
  }, [emotionTransitionMs]);

  useEffect(() => {
    avatarScaleRef.current = avatarScale;
  }, [avatarScale]);

  useEffect(() => {
    avatarOffsetYRef.current = avatarOffsetY;
  }, [avatarOffsetY]);

  useEffect(() => {
    backdropModeRef.current = backdropMode;
  }, [backdropMode]);

  useEffect(() => {
    subtitlesEnabledRef.current = subtitlesEnabled;
  }, [subtitlesEnabled]);

  useEffect(() => {
    subtitleStyleRef.current = subtitleStyle;
  }, [subtitleStyle]);

  useEffect(() => {
    activeSubtitleRef.current = activeSubtitle;
  }, [activeSubtitle]);

  useEffect(() => {
    defaultLanguageRef.current = defaultLanguage;
  }, [defaultLanguage]);

  // Real-time speech-to-subtitle capture when Live Microphone + Captions are active
  useEffect(() => {
    if (!isLive || !micActive || audioMode !== 'microphone' || !subtitlesEnabled) {
      if (liveMicSubtitleTimerRef.current !== null) {
        window.clearTimeout(liveMicSubtitleTimerRef.current);
        liveMicSubtitleTimerRef.current = null;
      }
      return;
    }

    type BrowserSpeechRec = {
      continuous: boolean;
      interimResults: boolean;
      lang: string;
      onresult: ((ev: {
        resultIndex: number;
        results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
      }) => void) | null;
      onerror: (() => void) | null;
      onend: (() => void) | null;
      start: () => void;
      stop: () => void;
    };
    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRec;
      webkitSpeechRecognition?: new () => BrowserSpeechRec;
    };
    const RecCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!RecCtor) return;

    let stopped = false;
    const rec = new RecCtor();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang =
      defaultLanguage !== 'auto'
        ? defaultLanguage
        : typeof navigator !== 'undefined' && navigator.language
          ? navigator.language
          : 'zh-CN';

    rec.onresult = (event) => {
      if (stopped) return;
      let latestText = '';
      for (let i = Math.max(0, event.resultIndex); i < event.results.length; i++) {
        const piece = event.results[i]?.[0]?.transcript || '';
        if (piece) latestText += (latestText ? ' ' : '') + piece;
      }
      const formatted = formatLiveSubtitleWindow(latestText);
      if (formatted) {
        activeSubtitleRef.current = formatted;
        setActiveSubtitle(formatted);
        if (liveMicSubtitleTimerRef.current !== null) {
          window.clearTimeout(liveMicSubtitleTimerRef.current);
        }
        liveMicSubtitleTimerRef.current = window.setTimeout(() => {
          activeSubtitleRef.current = '';
          setActiveSubtitle('');
        }, 2400);
      }
    };

    rec.onerror = () => {
      // Non-fatal: audio lip-sync keeps running cleanly even if browser STT pauses
    };

    rec.onend = () => {
      if (!stopped && isLiveRef.current && audioModeRef.current === 'microphone' && subtitlesEnabledRef.current) {
        try {
          rec.start();
        } catch {
          // Ignore restart race
        }
      }
    };

    try {
      rec.start();
    } catch {
      // Ignore permission/busy error
    }

    return () => {
      stopped = true;
      if (liveMicSubtitleTimerRef.current !== null) {
        window.clearTimeout(liveMicSubtitleTimerRef.current);
        liveMicSubtitleTimerRef.current = null;
      }
      try {
        rec.onend = null;
        rec.stop();
      } catch {
        // Ignore stop errors
      }
    };
  }, [isLive, micActive, audioMode, subtitlesEnabled, defaultLanguage]);

  useEffect(() => {
    loopAudioRef.current = loopAudio;
    if (activeBufferSourceRef.current) {
      activeBufferSourceRef.current.loop = loopAudio;
    }
    if (loopAudio && playbackTimelineRef.current) {
      playbackTimelineRef.current.wasLooped = true;
    }
  }, [loopAudio]);

  useEffect(() => {
    voiceTimbreRef.current = voiceTimbre;
    timbreChainRef.current?.update(voiceTimbre);
    try {
      localStorage.setItem('voxframe-voice-timbre', JSON.stringify(voiceTimbre));
    } catch {
      // Ignore storage errors
    }
  }, [voiceTimbre]);

  useEffect(() => {
    audioModeRef.current = audioMode;
  }, [audioMode]);

  useEffect(() => {
    liveCallStatusRef.current = liveCallStatus;
  }, [liveCallStatus]);

  useEffect(() => {
    liveCallMutedRef.current = liveCallMuted;
    if (liveCallRecordGainRef.current) {
      liveCallRecordGainRef.current.gain.value = liveCallMuted ? 0 : 1;
    }
  }, [liveCallMuted]);

  const handleLandmarksChange = useCallback((next: FaceLandmarks) => {
    const prev = landmarksRef.current;
    if (
      next.leftEyeConfig !== prev.leftEyeConfig ||
      next.rightEyeConfig !== prev.rightEyeConfig
    ) {
      previewEyeInEditorRef.current = true;
      setPreviewEyeInEditor(true);
    }
    landmarksRef.current = next;
    setLandmarks(next);
  }, []);

  // Load portrait into offscreen square buffer when portraitSrc changes, and resample eyelid/skin colors synchronously when anchors move
  const refreshPortraitBuffer = useCallback(
    (src: string, anchorLandmarks: FaceLandmarks) => {
      const updateSamplesAndDrawStandby = (prepared: PreparedPortrait, lm: FaceLandmarks) => {
        const sampledLids = sampleCleanEyelidColors(prepared.buffer, lm, prepared.pixels);
        prepared.eyelidColorLeft = sampledLids.left;
        prepared.eyelidColorRight = sampledLids.right;
        prepared.skinLuminance = sampleLuminanceAt(
          prepared.buffer,
          (lm.mouthLeft.x + lm.mouthRight.x) * 0.5,
          Math.max(10, lm.upperLip.y - 32),
          prepared.pixels
        );

        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        if (canvas && ctx && !isLiveRef.current) {
          const useOralPreview =
            oralDebugActiveRef.current &&
            !editingAnchorsRef.current &&
            !oralDebugAutoCycleRef.current;
          const dbg = oralDebugParamsRef.current;
          renderLipSyncFrame({
            ctx,
            sourceCanvas: prepared.buffer,
            sourcePixels: prepared.pixels,
            width: CANVAS_SIZE,
            height: CANVAS_SIZE,
            landmarks: landmarksRef.current,
            mouthStyle: mouthStyleRef.current,
            openness: useOralPreview ? dbg.openness : 0,
            spread: useOralPreview ? dbg.spread : 0,
            roundness: useOralPreview ? dbg.roundness : 0,
            tongueLift: useOralPreview ? dbg.tongueLift : 0.04,
            tongueCurl: useOralPreview ? dbg.tongueCurl : 0,
            tongueBlade: useOralPreview ? dbg.tongueBlade : 0,
            tongueProtrusion: useOralPreview ? dbg.tongueProtrusion : 0,
            lipPress: useOralPreview ? dbg.lipPress : 0,
            labiodental: useOralPreview ? dbg.labiodental : 0,
            timeSec: 0,
            isLive: false,
            eyelidColorLeft: prepared.eyelidColorLeft,
            eyelidColorRight: prepared.eyelidColorRight,
            skinLuminance: prepared.skinLuminance,
            armRig: prepared.armRig,
            teethBalance: teethBalanceRef.current,
            teethGap: teethGapRef.current,
            dentalConfig: dentalConfigRef.current,
            mouthExpressiveConfig: mouthExpressiveConfigRef.current,
            mouthResponse: mouthResponseRef.current,
            mouthDamping: mouthDampingRef.current,
            expression: avatarExpressionRef.current,
            ocular: editingAnchorsRef.current
              ? undefined
              : (liveOcularSmootherRef.current.getCurrentState() ?? undefined),
            eyebrowRaise: eyebrowRaiseRef.current,
            browLidCoupling: browLidCouplingRef.current,
            avatarScale: avatarScaleRef.current,
            avatarOffsetY: avatarOffsetYRef.current,
            backdropMode: backdropModeRef.current,
            vfxMode: vfxModeRef.current,
            bodyRig: bodyRigRef.current,
            bodySegCache: bodySegCacheRef.current,
            externalMotionDrive: externalDriveFrameRef.current,
            showBodySkeletonOverlay: showBodySkeletonRef.current,
            mouseTargetPx: null,
            editingAnchors: editingAnchorsRef.current,
            previewEyeCustomization:
              previewEyeInEditorRef.current && placingEyeStepRef.current === 'idle',
            previewMaxEyelidClosure: previewMaxClosureRef.current,
          });
          if (isPipActiveRef.current && pipVideoTrackRef.current?.readyState === 'live') {
            try {
              pipVideoTrackRef.current.requestFrame?.();
            } catch {
              // Ignore if browser manages captureStream cadence automatically
            }
          }
        }
      };

      if (loadedPortraitSrcRef.current === src && bufferRef.current) {
        updateSamplesAndDrawStandby(bufferRef.current, anchorLandmarks);
        return;
      }

      const loadToken = ++portraitLoadTokenRef.current;
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (portraitLoadTokenRef.current !== loadToken) return;
        const prepared = preparePortraitBuffer(img, CANVAS_SIZE);
        loadedPortraitSrcRef.current = src;
        bufferRef.current = prepared;
        bodySegCacheRef.current =
          buildBodySegRigCache(
            prepared.pixels,
            CANVAS_SIZE,
            bodyRigRef.current,
            landmarksRef.current
          ) ?? null;
        updateSamplesAndDrawStandby(prepared, landmarksRef.current);
      };
      img.src = src;
    },
    []
  );

  // Redraw standby canvas preview once whenever portrait, landmarks, eye config, stature, or backdrop changes
  useEffect(() => {
    refreshPortraitBuffer(portraitSrc, landmarks);
  }, [
    portraitSrc,
    landmarks,
    avatarScale,
    avatarOffsetY,
    backdropMode,
    editingAnchors,
    previewEyeInEditor,
    previewMaxClosure,
    placingEyeStep,
    refreshPortraitBuffer,
  ]);

  // Ensure AudioContext + AnalyserNode + Recording destination exist
  const ensureAudioGraph = useCallback(async () => {
    if (!audioCtxRef.current) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      const ctx = new AudioCtx();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.08;

      // Speech-only bandpass filter (145Hz..3800Hz) feeding analyser so sub-bass rumble,
      // AC hum, drum thuds, and high-frequency hiss/cymbals do not trigger lip-sync.
      const micVocalHpf = ctx.createBiquadFilter();
      micVocalHpf.type = 'highpass';
      micVocalHpf.frequency.value = 145;
      micVocalHpf.Q.value = 0.707;

      const micVocalLpf = ctx.createBiquadFilter();
      micVocalLpf.type = 'lowpass';
      micVocalLpf.frequency.value = 4800;
      micVocalLpf.Q.value = 0.707;

      micVocalHpf.connect(micVocalLpf);
      micVocalLpf.connect(analyser);

      // Silent 0-gain sink from analyser -> ctx.destination forces Chromium to pull
      // MediaStreamAudioSourceNode (mic) continuously with zero speaker feedback.
      const silentAnalyserSink = ctx.createGain();
      silentAnalyserSink.gain.value = 0;
      analyser.connect(silentAnalyserSink);
      silentAnalyserSink.connect(ctx.destination);

      const recordDest = ctx.createMediaStreamDestination();
      const micRecordGain = ctx.createGain();
      micRecordGain.gain.value = 1;
      micRecordGain.connect(recordDest);

      // Inaudible -100dB keepalive ensures recordDest.stream always emits PCM frames
      // so MediaRecorder initializes and keeps the Opus audio track even during silence.
      if (typeof ctx.createConstantSource === 'function') {
        const keepalive = ctx.createConstantSource();
        keepalive.offset.value = 1;
        const keepaliveGain = ctx.createGain();
        keepaliveGain.gain.value = 0.00001;
        keepalive.connect(keepaliveGain);
        keepaliveGain.connect(recordDest);
        keepalive.start();
        recordKeepaliveRef.current = keepalive;
      }

      const timbreChain = createVoiceTimbreChain(ctx);
      timbreChain.update(voiceTimbreRef.current);
      timbreChain.output.connect(ctx.destination);
      timbreChain.output.connect(recordDest);

      audioCtxRef.current = ctx;
      analyserRef.current = analyser;
      micAnalysisInputRef.current = micVocalHpf;
      recordDestRef.current = recordDest;
      micRecordGainRef.current = micRecordGain;
      timbreChainRef.current = timbreChain;
    }

    if (audioCtxRef.current.state === 'suspended') {
      await audioCtxRef.current.resume();
    }

    return {
      ctx: audioCtxRef.current,
      analyser: analyserRef.current!,
      micAnalysisInput: micAnalysisInputRef.current!,
      recordDest: recordDestRef.current!,
      micRecordGain: micRecordGainRef.current!,
      timbreInput: timbreChainRef.current!.input,
    };
  }, []);

  const stopMicrophone = useCallback(() => {
    if (micSourceRef.current) {
      micSourceRef.current.disconnect();
      micSourceRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    micVoicedHoldUntilRef.current = 0;
    micVocalGateRef.current = 0;
    setMicActive(false);
  }, []);

  const startMicrophone = useCallback(async () => {
    setMicError(null);
    try {
      const { ctx, micAnalysisInput, micRecordGain } = await ensureAudioGraph();
      if (
        micStreamRef.current &&
        micStreamRef.current.getAudioTracks().some((t) => t.readyState === 'live')
      ) {
        setMicActive(true);
        return true;
      }
      if (micSourceRef.current) {
        micSourceRef.current.disconnect();
        micSourceRef.current = null;
      }
      if (micStreamRef.current) {
        micStreamRef.current.getTracks().forEach((t) => t.stop());
        micStreamRef.current = null;
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      micNoiseFloorRef.current = 0.012;
      micVoicedHoldUntilRef.current = 0;
      micVocalGateRef.current = 0;
      const source = ctx.createMediaStreamSource(stream);
      // Route mic through 145-3800Hz speech filter for lip-sync analysis, and clean full-band to recorder
      source.connect(micAnalysisInput);
      source.connect(micRecordGain);
      micStreamRef.current = stream;
      micSourceRef.current = source;
      setMicActive(true);
      return true;
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Microphone access denied. You can still drive lip-sync using AI Script Voice or an Audio File.';
      setMicError(msg);
      setMicActive(false);
      return false;
    }
  }, [ensureAudioGraph]);

  // 60fps Animation & Sample-Accurate Audio-Viseme Loop (with 30fps background Web Worker fallback for PiP)
  useEffect(() => {
    let rafId = 0;
    let lastTickMs = performance.now();
    let lastRenderedMs = 0;
    let lastRafMs = 0;
    let lastTelemetryPush = 0;
    const freqData = new Uint8Array(512);
    const timeData = new Float32Array(1024);
    const visemeScratch = createEmptyVisemeState();
    const ocularScratch = createEmptyOcularFrameState();
    let wasLiveInTick = false;
    let lastStandbyPrepared: PreparedPortrait | null = null;
    let lastStandbyExpr: AvatarExpression = avatarExpressionRef.current;
    let lastStandbyVfx: AvatarVfxMode = vfxModeRef.current;
    let lastStandbyMouthStyle = mouthStyleRef.current;
    let lastStandbyOcularVer = standbyOcularVersionRef.current;
    let lastStandbyOralVer = oralDebugVersionRef.current;
    let cachedFftSr = 0;
    let cachedFftBins = 0;
    let bSpeechLo = 0, bSpeechHi = -1, cSpeech = 0;
    let bNonLoA = 0, bNonHiA = -1, bNonLoB = 0, bNonHiB = -1, cNon = 0;
    let bLowLo = 0, bLowHi = -1, cLow = 0;
    let bMidLo = 0, bMidHi = -1, cMid = 0;
    let bHighLo = 0, bHighHi = -1, cHigh = 0;
    let bF1Lo = 0, bF1Hi = -1, cF1 = 0;
    let bF2bLo = 0, bF2bHi = -1, cF2b = 0;
    let bF2fLo = 0, bF2fHi = -1, cF2f = 0;
    let cachedBinHz = 0;

    const runTick = (nowMs: number, _fromBackground = false) => {
      // Guard against 120Hz/144Hz saturation without ever dropping 60Hz frames from rAF jitter
      const isLiveNow = isLiveRef.current;
      const minFrameIntervalMs = isLiveNow ? 10.5 : 27;
      if (nowMs - lastRenderedMs < minFrameIntervalMs) return;

      const prepared = bufferRef.current;
      const curExpr = avatarExpressionRef.current;
      const curVfx = vfxModeRef.current;
      const curMouthStyle = mouthStyleRef.current;
      const curOcularVer = standbyOcularVersionRef.current;
      const curOralVer = oralDebugVersionRef.current;
      const isOcularSettling = liveOcularSmootherRef.current.isSettling();
      const isOralAutoCycling =
        oralDebugActiveRef.current &&
        oralDebugAutoCycleRef.current &&
        !editingAnchorsRef.current;
      const hasStandbyAnim = prepared !== null;

      if (
        !isLiveNow &&
        !hasStandbyAnim &&
        !wasLiveInTick &&
        lastStandbyPrepared === prepared &&
        lastStandbyExpr === curExpr &&
        lastStandbyVfx === curVfx &&
        lastStandbyMouthStyle === curMouthStyle &&
        lastStandbyOcularVer === curOcularVer &&
        lastStandbyOralVer === curOralVer
      ) {
        lastTickMs = nowMs;
        return;
      }

      lastRenderedMs = nowMs;
      wasLiveInTick = isLiveNow;
      lastStandbyPrepared = prepared;
      lastStandbyExpr = curExpr;
      lastStandbyVfx = curVfx;
      lastStandbyMouthStyle = curMouthStyle;
      lastStandbyOcularVer = curOcularVer;
      lastStandbyOralVer = curOralVer;

      const dtMs = Math.min(100, Math.max(4, nowMs - lastTickMs));
      lastTickMs = nowMs;
      const dtFrames = dtMs / 16.667;

      const canvas = canvasRef.current;

      if (canvas && prepared) {
        let ctx: CanvasRenderingContext2D | null = null;
        if (cachedCanvasCtxRef.current && cachedCanvasCtxRef.current.canvas === canvas) {
          ctx = cachedCanvasCtxRef.current.ctx;
        } else {
          ctx = canvas.getContext('2d');
          if (ctx) {
            cachedCanvasCtxRef.current = { canvas, ctx };
          }
        }
        if (ctx) {
          let targetOpen = 0;
          let targetSpread = 0;
          let targetRound = 0;
          let targetTongueLift = 0.04;
          let targetTongueCurl = 0;
          let targetTongueBlade = 0;
          let targetTongueProtrusion = 0;
          let targetLipPress = 0;
          let targetLabiodental = 0;
          let targetSpeechRate = 1.0;
          let volumeDb = -60;
          let peakHz = 0;
          let isPrecomputedSource = false;

          const analyser = analyserRef.current;
          const audioCtx = audioCtxRef.current;
          const activePlayback = playbackTimelineRef.current;
          const visualLeadSec = Math.max(
            -0.4,
            Math.min(0.6, visualLeadFramesRef.current / 25)
          );

          if (isLiveRef.current && activePlayback && audioCtx) {
            isPrecomputedSource = true;
            // Compensate hardware latency + shift mouth keyframes 1-2 frames ahead of acoustic output
            const ctxLatency =
              (audioCtx as AudioContext & { outputLatency?: number }).outputLatency ||
              audioCtx.baseLatency ||
              0.015;
            const speakerLatency = Math.min(0.18, Math.max(0, ctxLatency));
            const rawElapsed =
              audioCtx.currentTime - activePlayback.startTime - speakerLatency + visualLeadSec;
            const dur = activePlayback.timeline.duration;
            const isCurrentlyLooping = Boolean(
              activeBufferSourceRef.current?.loop || activePlayback.wasLooped
            );
            const elapsed =
              isCurrentlyLooping && dur > 0 && rawElapsed >= 0
                ? rawElapsed % dur
                : rawElapsed;
            if (elapsed >= 0 && elapsed <= dur) {
              const viseme = sampleTimelineAtInto(
                activePlayback.timeline,
                elapsed,
                sensitivityRef.current,
                visemeScratch
              );
              targetOpen = viseme.openness;
              targetSpread = viseme.spread;
              targetRound = viseme.roundness;
              targetTongueLift = viseme.tongueLift;
              targetTongueCurl = viseme.tongueCurl;
              targetTongueBlade = viseme.tongueBlade;
              targetTongueProtrusion = viseme.tongueProtrusion;
              targetLipPress = viseme.lipPress;
              targetLabiodental = viseme.labiodental;
              targetSpeechRate = viseme.speechRate;
              volumeDb = viseme.volumeDb;
              peakHz = viseme.peakHz;
            }
          } else if (isLiveRef.current && liveCallChunksRef.current.length > 0 && audioCtx) {
            isPrecomputedSource = true;
            const ctxLatency =
              (audioCtx as AudioContext & { outputLatency?: number }).outputLatency ||
              audioCtx.baseLatency ||
              0.015;
            const speakerLatency = Math.min(0.18, Math.max(0, ctxLatency));
            const nowT = audioCtx.currentTime - speakerLatency + visualLeadSec;
            while (
              liveCallChunksRef.current.length > 0 &&
              liveCallChunksRef.current[0].endTime < nowT - 0.1
            ) {
              liveCallChunksRef.current.shift();
            }
            const chunk = liveCallChunksRef.current.find(
              (c) => nowT >= c.startTime && nowT <= c.endTime
            );
            if (chunk) {
              const viseme = sampleTimelineAtInto(
                chunk.timeline,
                nowT - chunk.startTime,
                sensitivityRef.current,
                visemeScratch
              );
              targetOpen = viseme.openness;
              targetSpread = viseme.spread;
              targetRound = viseme.roundness;
              targetTongueLift = viseme.tongueLift;
              targetTongueCurl = viseme.tongueCurl;
              targetTongueBlade = viseme.tongueBlade;
              targetTongueProtrusion = viseme.tongueProtrusion;
              targetLipPress = viseme.lipPress;
              targetLabiodental = viseme.labiodental;
              targetSpeechRate = viseme.speechRate;
              volumeDb = viseme.volumeDb;
              peakHz = viseme.peakHz;
            }
          } else if (isLiveRef.current && speechSynthRef.current.active) {
            isPrecomputedSource = true;
            // Word-boundary + phoneme-schedule synchronized lip & tongue animation with visual lead
            const vis = sampleSpeechScheduleInto(
              speechSynthRef.current,
              performance.now(),
              sensitivityRef.current,
              visemeScratch,
              visualLeadSec
            );
            targetOpen = vis.openness;
            targetSpread = vis.spread;
            targetRound = vis.roundness;
            targetTongueLift = vis.tongueLift;
            targetTongueCurl = vis.tongueCurl;
            targetTongueBlade = vis.tongueBlade;
            targetTongueProtrusion = vis.tongueProtrusion;
            targetLipPress = vis.lipPress;
            targetLabiodental = vis.labiodental;
            targetSpeechRate = vis.speechRate;
            volumeDb = vis.volumeDb;
            peakHz = vis.peakHz;
          } else if (
            isLiveRef.current &&
            audioModeRef.current === 'microphone' &&
            analyser &&
            audioCtx
          ) {
            // Live microphone (145-3800Hz speech-filtered): strict vocal-only pitch VAD + adaptive noise floor
            analyser.getFloatTimeDomainData(timeData);
            analyser.getByteFrequencyData(freqData);

            let sumSq = 0;
            let zcr = 0;
            let prev = timeData[0] || 0;
            for (let i = 0; i < timeData.length; i++) {
              const s = timeData[i];
              sumSq += s * s;
              if ((s >= 0 && prev < 0) || (s < 0 && prev >= 0)) {
                zcr++;
              }
              prev = s;
            }
            const rms = Math.sqrt(sumSq / timeData.length);
            const zcrHz = ((zcr / timeData.length) * audioCtx.sampleRate) / 2;

            if (cachedFftSr !== audioCtx.sampleRate || cachedFftBins !== freqData.length) {
              cachedFftSr = audioCtx.sampleRate;
              cachedFftBins = freqData.length;
              cachedBinHz = cachedFftSr / 2 / cachedFftBins;
              const maxBin = cachedFftBins - 1;
              const range = (hzLo: number, hzHi: number, strictLo = false) => {
                const i0 = Math.max(0, strictLo ? Math.floor(hzLo / cachedBinHz) + 1 : Math.ceil(hzLo / cachedBinHz));
                const i1 = Math.min(maxBin, Math.floor(hzHi / cachedBinHz));
                return i1 >= i0 ? [i0, i1, i1 - i0 + 1] as const : [0, -1, 0] as const;
              };
              [bSpeechLo, bSpeechHi, cSpeech] = range(140, 3600);
              const [nA0, nA1, nAc] = range(40, 140);
              const [nB0, nB1, nBc] = range(4800, 8000, true);
              // Note: nA1 is strictly < 140Hz and nB0 > 4800Hz so they don't intersect speech band
              bNonLoA = nA0; bNonHiA = Math.min(nA1, bSpeechLo - 1);
              bNonLoB = Math.max(nB0, bSpeechHi + 1); bNonHiB = nB1;
              cNon = Math.max(0, bNonHiA - bNonLoA + 1) + Math.max(0, bNonHiB - bNonLoB + 1);
              void nAc; void nBc;
              [bLowLo, bLowHi, cLow] = range(190, 540);
              [bMidLo, bMidHi, cMid] = range(540, 1800, true);
              [bHighLo, bHighHi, cHigh] = range(1800, 4400, true);
              [bF1Lo, bF1Hi, cF1] = range(520, 1020);
              [bF2bLo, bF2bHi, cF2b] = range(750, 1380);
              [bF2fLo, bF2fHi, cF2f] = range(1650, 2850);
            }

            const binHz = cachedBinHz;
            let maxVal = 0;
            let maxIdx = 0;
            for (let i = 0; i < freqData.length; i++) {
              const val = freqData[i];
              if (val > maxVal) {
                maxVal = val;
                maxIdx = i;
              }
            }

            let speechBandSum = 0;
            let speechMaxVal = 0;
            for (let i = bSpeechLo; i <= bSpeechHi; i++) {
              const val = freqData[i];
              speechBandSum += val;
              if (val > speechMaxVal) speechMaxVal = val;
            }
            const speechBandCount = cSpeech;

            let nonSpeechSum = 0;
            for (let i = bNonLoA; i <= bNonHiA; i++) nonSpeechSum += freqData[i];
            for (let i = bNonLoB; i <= bNonHiB; i++) nonSpeechSum += freqData[i];
            const nonSpeechCount = cNon;

            let lowSum = 0;
            for (let i = bLowLo; i <= bLowHi; i++) lowSum += freqData[i];
            const lowCount = cLow;

            let midSum = 0;
            for (let i = bMidLo; i <= bMidHi; i++) midSum += freqData[i];
            const midCount = cMid;

            let highSum = 0;
            for (let i = bHighLo; i <= bHighHi; i++) highSum += freqData[i];
            const highCount = cHigh;

            let f1OpenSum = 0;
            for (let i = bF1Lo; i <= bF1Hi; i++) f1OpenSum += freqData[i];
            const f1OpenCount = cF1;

            let f2BackSum = 0;
            for (let i = bF2bLo; i <= bF2bHi; i++) f2BackSum += freqData[i];
            const f2BackCount = cF2b;

            let f2FrontSum = 0;
            for (let i = bF2fLo; i <= bF2fHi; i++) f2FrontSum += freqData[i];
            const f2FrontCount = cF2f;

            const lowNorm = lowCount > 0 ? lowSum / lowCount / 255 : 0;
            const midNorm = midCount > 0 ? midSum / midCount / 255 : 0;
            const highNorm = highCount > 0 ? highSum / highCount / 255 : 0;
            const f1OpenNorm = f1OpenCount > 0 ? f1OpenSum / f1OpenCount / 255 : 0;
            const f2BackNorm = f2BackCount > 0 ? f2BackSum / f2BackCount / 255 : 0;
            const f2FrontNorm = f2FrontCount > 0 ? f2FrontSum / f2FrontCount / 255 : 0;
            const speechMean = speechBandCount > 0 ? speechBandSum / speechBandCount : 0;
            const nonSpeechMean = nonSpeechCount > 0 ? nonSpeechSum / nonSpeechCount : 0;

            // Pitch periodicity in human vocal range (85Hz..340Hz) + formant crest prominence
            let pitchCorr = 0;
            if (rms > 0.008) {
              const minLag = Math.max(4, Math.floor(audioCtx.sampleRate / 340));
              const maxLag = Math.min(timeData.length - 16, Math.floor(audioCtx.sampleRate / 85));
              const lagStep = Math.max(1, Math.floor((maxLag - minLag) / 48));
              for (let lag = minLag; lag <= maxLag; lag += lagStep) {
                let dot = 0;
                let e0 = 0;
                let e1 = 0;
                const lim = timeData.length - lag;
                for (let j = 0; j < lim; j += 3) {
                  const a = timeData[j];
                  const b = timeData[j + lag];
                  dot += a * b;
                  e0 += a * a;
                  e1 += b * b;
                }
                const denom = Math.sqrt(e0 * e1);
                if (denom > 1e-7) {
                  const c = dot / denom;
                  if (c > pitchCorr) pitchCorr = c;
                }
              }
            }

            const formantCrest = speechMean > 1 ? speechMaxVal / speechMean : 0;
            const speechConcentration = speechMean / Math.max(2, speechMean + nonSpeechMean * 1.4);
            const pitchScore = Math.max(0, Math.min(1, (pitchCorr - 0.28) / 0.28));
            const crestScore = Math.max(0, Math.min(1, (formantCrest - 1.9) / 1.8));
            const bandScore = Math.max(0, Math.min(1, (speechConcentration - 0.42) / 0.34));
            const vocalConfidence = pitchScore * 0.56 + crestScore * 0.24 + bandScore * 0.20;

            // Adaptive background floor: slowly learns ambient noise/steady BGM when not speaking
            if (vocalConfidence < 0.36 || rms < micNoiseFloorRef.current * 1.35) {
              const alphaFloor = rms < micNoiseFloorRef.current ? 0.14 : 0.035;
              micNoiseFloorRef.current = Math.max(
                0.008,
                Math.min(0.12, micNoiseFloorRef.current + (rms - micNoiseFloorRef.current) * alphaFloor)
              );
            }

            const effectiveMicFloor = Math.max(0.013, micNoiseFloorRef.current * 1.48);
            const cleanVocalRms = Math.max(0, rms - effectiveMicFloor);

            if (vocalConfidence >= 0.4 && cleanVocalRms > 0.004) {
              micVoicedHoldUntilRef.current = nowMs + 150;
            }
            const isVocalActive =
              (vocalConfidence >= 0.38 || nowMs <= micVoicedHoldUntilRef.current) &&
              cleanVocalRms > 0.0025;
            const micGateRate = isVocalActive ? 0.88 : 0.42;
            const micGateAlpha = 1 - Math.pow(1 - micGateRate, dtFrames);
            micVocalGateRef.current +=
              ((isVocalActive ? 1 : 0) - micVocalGateRef.current) * micGateAlpha;

            const f1OpenBoost = Math.max(0, Math.min(0.22, (f1OpenNorm - lowNorm * 0.45) * 0.38));
            const instMicOpen =
              Math.min(1, Math.pow(cleanVocalRms * 5.6, 0.76) * (0.94 + f1OpenBoost)) *
              micVocalGateRef.current;
            const micEnvDamp = Math.max(
              0,
              Math.min(1, mouthDampingRef.current * 0.35 + smoothingRef.current * 0.15)
            );
            const micEnvDiff = instMicOpen - micOpenEnvRef.current;
            if (micEnvDamp <= 0.03) {
              micOpenEnvRef.current = instMicOpen;
            } else if (Math.abs(micEnvDiff) > 0.002 * micEnvDamp) {
              const micEnvRate =
                micEnvDiff > 0
                  ? 0.96 - micEnvDamp * 0.18
                  : 0.90 - micEnvDamp * 0.24;
              const micEnvAlpha = 1 - Math.pow(1 - micEnvRate, dtFrames);
              micOpenEnvRef.current += micEnvDiff * micEnvAlpha;
            }
            const baseMicOpen = micOpenEnvRef.current;
            const spreadMask = baseMicOpen > 0.05 ? 1 : 0;
            const micFormantDenom = Math.max(0.05, lowNorm + f1OpenNorm + f2BackNorm + f2FrontNorm);
            const rawSpreadEst =
              spreadMask > 0
                ? Math.max(
                    -0.24,
                    Math.min(
                      0.40,
                      ((f2FrontNorm - f2BackNorm * 0.65) / micFormantDenom) * 1.25 +
                        (highNorm - lowNorm * 0.45) * 0.65 +
                        (zcrHz - 1400) / 4800
                    )
                  )
                : 0;
            const rawRoundEst =
              spreadMask > 0
                ? Math.max(
                    0,
                    Math.min(
                      1,
                      (((f2BackNorm * 0.9 + lowNorm * 0.48 - f2FrontNorm * 0.85 - f1OpenNorm * 0.36) /
                        micFormantDenom) -
                        0.12) *
                        2.3 *
                        (1 - Math.max(0, rawSpreadEst) * 1.4)
                    )
                  )
                : 0;
            targetOpen = applyDynamicSensitivityCurve(
              baseMicOpen,
              sensitivityRef.current
            );
            const shapeOpen = Math.max(targetOpen, baseMicOpen * 0.72);
            targetSpread = shapeOpen > 0.06 ? rawSpreadEst : 0;
            targetRound = shapeOpen > 0.08 ? rawRoundEst : 0;
            const micActiveFade = Math.min(1, Math.max(0, (targetOpen - 0.04) / 0.08));
            const micOpenAtten =
              targetOpen > 0.62 ? Math.max(0.22, 1 - (targetOpen - 0.62) * 1.65) : 1;
            const micVowelFloorSupp = Math.max(
              0.15,
              Math.min(1, 1 - Math.max(0, lowNorm - highNorm * 0.85 - 0.36) * 1.9)
            );
            const rawMicRetroflex =
              micActiveFade > 0
                ? Math.max(
                    0,
                    Math.min(
                      0.94,
                      (midNorm - lowNorm * 0.4 - 0.06) *
                        2.15 *
                        (1 - Math.max(0, targetSpread) * 1.5) *
                        (1 - targetRound * 0.5) *
                        micOpenAtten *
                        micActiveFade
                    )
                  )
                : 0;
            const rawMicPalatal =
              micActiveFade > 0
                ? Math.max(
                    0,
                    Math.min(
                      0.9,
                      (Math.max(0, highNorm - lowNorm * 0.28) * 1.05 +
                        Math.max(0, targetSpread) * 1.15) *
                        (1 - targetRound * 0.82) *
                        micOpenAtten *
                        micActiveFade
                    )
                  )
                : 0;
            const rawMicAlveolar =
              micActiveFade > 0
                ? Math.max(
                    0,
                    Math.min(
                      0.95,
                      (((zcrHz - 1020) / 1700) * (1 - targetRound * 0.78) +
                        highNorm * 0.45 +
                        midNorm * 0.25) *
                        micOpenAtten *
                        micVowelFloorSupp *
                        micActiveFade
                    )
                  )
                : 0;
            const micRetroWin = rawMicRetroflex > rawMicPalatal * 0.92 ? 1 : 0.38;
            const micPalWin = rawMicPalatal > rawMicRetroflex * 1.08 ? 1 : 0.42;
            const rawMicLift = Math.max(rawMicAlveolar, rawMicRetroflex * micRetroWin * 0.92);
            targetTongueCurl = Math.max(
              0,
              Math.min(1, (rawMicRetroflex * micRetroWin - 0.08) / 0.64)
            );
            targetTongueBlade = rawMicPalatal * micPalWin;
            targetTongueLift = Math.max(
              0,
              Math.min(1, (rawMicLift - 0.10) / 0.62)
            );
            targetTongueProtrusion = 0; // Never protrude tongue unprompted in raw mic mode
            const collapseStopTrigger =
              targetOpen < 0.065 &&
              smoothOpenRef.current > 0.14 &&
              targetOpen - micPrevOpenRef.current < -0.045;
            if (sensitivityRef.current > 0.05 && targetOpen < 0.075 && smoothOpenRef.current > 0.14) {
              micStopHoldRef.current = Math.min(4, micStopHoldRef.current + 1);
            } else {
              micStopHoldRef.current = 0;
            }
            targetLipPress = collapseStopTrigger || micStopHoldRef.current >= 1 ? 0.76 : 0;
            targetLabiodental =
              sensitivityRef.current > 0.05 &&
              targetOpen >= 0.04 &&
              targetOpen <= 0.24 &&
              highNorm > 0.44
                ? Math.min(0.78, (highNorm - 0.44) * 2.5)
                : 0;
            const micFlux = Math.abs(targetOpen - micPrevOpenRef.current) / Math.max(0.01, dtMs / 1000);
            micPrevOpenRef.current = targetOpen;
            if (targetOpen > 0.05) {
              const instRate = Math.max(0.7, Math.min(1.75, micFlux / 3.4));
              const micRateAlpha = 1 - Math.pow(1 - 0.22, dtFrames);
              micRateRef.current += (instRate - micRateRef.current) * micRateAlpha;
            }
            targetSpeechRate = micRateRef.current;

            volumeDb =
              rms > 0.001 ? Math.max(-60, Math.round(20 * Math.log10(rms))) : -60;
            peakHz = maxVal > 18 ? Math.round(maxIdx * binHz) : 0;
          }

          // Velocity-adaptive One-Euro + slew-limited mouth smoothing:
          // - Tunable via Smoothing, Jaw Response (mouthResponse), and Anti-Jitter Damping (mouthDamping)
          // - Eliminates excess lag by default while preserving anti-ghosting protections
          const s = smoothingRef.current;
          const resp = Math.max(0.5, Math.min(2.5, mouthResponseRef.current));
          const damp = Math.max(0, Math.min(1, mouthDampingRef.current));
          const rateGain = Math.max(0.65, Math.min(1.85, targetSpeechRate));
          const dtSec = dtMs / 1000;
          const baseEffS = isPrecomputedSource ? s * 0.14 : s * 0.68;
          const effS = Math.max(0, baseEffS / Math.pow(rateGain, 0.85));
          const dtAlpha = (alpha60: number) =>
            1 - Math.pow(1 - Math.min(0.995, Math.max(0.02, alpha60)), dtFrames);
          const oneEuroAlpha = (cutoffHz: number) => {
            const r = 2 * Math.PI * cutoffHz * dtSec;
            return r / (r + 1);
          };

          // Coarticulatory lateral damping at very fast speeds prevents violent left-right corner whipping
          // while preserving full vertical mouth openness and bilabial closures.
          const fastShapeDamp =
            1 - Math.min(0.2, Math.max(0, rateGain - 1.2) * 0.28) * (0.4 + 0.6 * damp);
          const adjTargetSpread = targetSpread * fastShapeDamp;
          const adjTargetRound = targetRound * fastShapeDamp;

          const dAlpha = oneEuroAlpha(
            (isPrecomputedSource ? 22 : 20) * Math.max(0.85, Math.min(1.6, resp))
          );
          const velState = smoothVelRef.current;
          const prevTgt = smoothPrevTargetRef.current;
          const reversalVelScale = isPrecomputedSource
            ? 1 - damp * 0.3
            : 1 - damp * 0.4;

          const stepOneEuro = (
            cur: number,
            target: number,
            prevTarget: number,
            prevVel: number,
            minCutoff: number,
            beta: number,
            maxStepPerFrame: number
          ): { next: number; vel: number } => {
            const rawVel = (target - prevTarget) / dtSec;
            const isReversing = rawVel * prevVel < -0.5;
            const filtVel = prevVel + dAlpha * (rawVel - prevVel);
            const effectiveVelMag = isReversing
              ? Math.abs(filtVel) * reversalVelScale
              : Math.abs(filtVel);
            const cutoff = minCutoff + beta * effectiveVelMag;
            const alpha = oneEuroAlpha(cutoff);
            let step = (target - cur) * alpha;
            const maxStep = maxStepPerFrame * dtFrames;
            if (Math.abs(step) > maxStep) {
              step = Math.sign(step) * maxStep;
            }
            return { next: cur + step, vel: filtVel };
          };

          const smoothGain = Math.max(
            0.55,
            (1.28 + (resp - 1.0) * 0.72) * (1 - effS * 0.65) * (1 - damp * 0.18)
          );
          const openMinCut =
            ((isPrecomputedSource ? 16.0 : 15.5) + Math.max(0, rateGain - 1.0) * 5.2) *
            smoothGain;
          const isBilabialClose = targetLipPress > 0.5 && targetOpen < smoothOpenRef.current;
          const openBeta = (isBilabialClose ? 4.4 : 3.4) * resp;
          const openMaxStep =
            ((isBilabialClose ? 0.44 : isPrecomputedSource ? 0.38 : 0.40) +
              0.09 * Math.min(1.5, rateGain)) *
            (0.65 + 0.55 * resp) *
            (1.12 - 0.25 * damp);
          const shapeMinCut =
            ((isPrecomputedSource ? 12.0 : 12.0) + Math.max(0, rateGain - 1.0) * 3.8) *
            smoothGain;
          const shapeMaxStep =
            ((isPrecomputedSource ? 0.38 : 0.36) + 0.11 * rateGain) * (0.65 + 0.48 * resp);

          const tongueAlpha = dtAlpha(
            targetTongueLift > smoothTongueLiftRef.current
              ? Math.max(0.55, Math.min(0.98, (0.9 - effS * 0.24) * (0.88 + 0.14 * resp)))
              : Math.max(0.45, Math.min(0.96, (0.82 - effS * 0.24) * (0.88 + 0.14 * resp)))
          );
          const tongueShapeAlpha = dtAlpha(
            Math.max(0.45, Math.min(0.96, (0.84 - effS * 0.22) * (0.88 + 0.14 * resp)))
          );
          const maxTongueStep = Math.min(0.75, 0.36 * rateGain * (0.65 + 0.4 * resp) * dtFrames);
          const dampLimited = (cur: number, target: number, alpha: number) => {
            const step = (target - cur) * alpha;
            if (Math.abs(step) > maxTongueStep) {
              return cur + Math.sign(step) * maxTongueStep;
            }
            return cur + step;
          };

          if (isLiveRef.current) {
            // Bypass causal One-Euro filter completely for precomputed zero-phase timelines (file/TTS/live call)
            // when smoothing is at/below moderate threshold, eliminating ~50-100ms phase lag completely
            if ((isPrecomputedSource && s <= 0.45) || (s <= 0.005 && damp <= 0.02 && resp >= 1.9)) {
              smoothOpenRef.current = targetOpen;
              smoothOpenOutRef.current = targetOpen;
              smoothSpreadRef.current = adjTargetSpread;
              smoothRoundRef.current = adjTargetRound;
              smoothTongueLiftRef.current = targetTongueLift;
              smoothTongueCurlRef.current = targetTongueCurl;
              smoothTongueBladeRef.current = targetTongueBlade;
              smoothTongueProtrusionRef.current = targetTongueProtrusion;
              smoothLipPressRef.current = targetLipPress;
              smoothLabiodentalRef.current = targetLabiodental;
              velState.open = 0;
              velState.spread = 0;
              velState.round = 0;
              velState.lipPress = 0;
              velState.labiodental = 0;
              prevTgt.open = targetOpen;
              prevTgt.spread = adjTargetSpread;
              prevTgt.round = adjTargetRound;
              prevTgt.lipPress = targetLipPress;
              prevTgt.labiodental = targetLabiodental;
            } else {
              const openRes = stepOneEuro(
                smoothOpenRef.current,
                targetOpen,
                prevTgt.open,
                velState.open,
                openMinCut,
                openBeta,
                openMaxStep
              );
              smoothOpenRef.current = openRes.next;
              velState.open = openRes.vel;
              prevTgt.open = targetOpen;
              // Bypass stage-2 cascade unless heavy damping is explicitly dialed in
              if (damp <= 0.38 || (isPrecomputedSource && damp <= 0.55)) {
                smoothOpenOutRef.current = smoothOpenRef.current;
              } else {
                const openStage2Alpha = dtAlpha(
                  Math.max(
                    0.68,
                    Math.min(0.98, isBilabialClose ? 0.97 - damp * 0.1 : 0.97 - damp * 0.2)
                  )
                );
                smoothOpenOutRef.current +=
                  (smoothOpenRef.current - smoothOpenOutRef.current) * openStage2Alpha;
              }

              const spreadRes = stepOneEuro(
                smoothSpreadRef.current,
                adjTargetSpread,
                prevTgt.spread,
                velState.spread,
                shapeMinCut,
                1.65,
                shapeMaxStep
              );
              smoothSpreadRef.current = spreadRes.next;
              velState.spread = spreadRes.vel;
              prevTgt.spread = adjTargetSpread;

              const roundRes = stepOneEuro(
                smoothRoundRef.current,
                adjTargetRound,
                prevTgt.round,
                velState.round,
                shapeMinCut,
                1.75,
                shapeMaxStep
              );
              smoothRoundRef.current = roundRes.next;
              velState.round = roundRes.vel;
              prevTgt.round = adjTargetRound;

              smoothTongueLiftRef.current = dampLimited(
                smoothTongueLiftRef.current,
                targetTongueLift,
                tongueAlpha
              );
              smoothTongueCurlRef.current = dampLimited(
                smoothTongueCurlRef.current,
                targetTongueCurl,
                tongueShapeAlpha
              );
              smoothTongueBladeRef.current = dampLimited(
                smoothTongueBladeRef.current,
                targetTongueBlade,
                tongueShapeAlpha
              );
              smoothTongueProtrusionRef.current = dampLimited(
                smoothTongueProtrusionRef.current,
                targetTongueProtrusion,
                tongueShapeAlpha
              );

              const lpRes = stepOneEuro(
                smoothLipPressRef.current,
                targetLipPress,
                prevTgt.lipPress,
                velState.lipPress,
                openMinCut * 1.15,
                3.0,
                0.44 + 0.1 * rateGain
              );
              smoothLipPressRef.current = lpRes.next;
              velState.lipPress = lpRes.vel;
              prevTgt.lipPress = targetLipPress;

              const labioRes = stepOneEuro(
                smoothLabiodentalRef.current,
                targetLabiodental,
                prevTgt.labiodental,
                velState.labiodental,
                openMinCut * 1.1,
                2.6,
                0.4 + 0.1 * rateGain
              );
              smoothLabiodentalRef.current = labioRes.next;
              velState.labiodental = labioRes.vel;
              prevTgt.labiodental = targetLabiodental;
            }
          } else if (oralDebugActiveRef.current && !editingAnchorsRef.current) {
            if (oralDebugAutoCycleRef.current) {
              const seq = ORAL_VISEME_PRESETS;
              const phase = (nowMs / 920) % seq.length;
              const i0 = Math.floor(phase) % seq.length;
              const i1 = (i0 + 1) % seq.length;
              const frac = phase - Math.floor(phase);
              const u = 0.5 - 0.5 * Math.cos(Math.PI * frac);
              const p0 = seq[i0].pose;
              const p1 = seq[i1].pose;
              const lerpPose = (a: number, b: number) => a + (b - a) * u;
              smoothOpenRef.current = lerpPose(p0.openness, p1.openness);
              smoothOpenOutRef.current = smoothOpenRef.current;
              smoothSpreadRef.current = lerpPose(p0.spread, p1.spread);
              smoothRoundRef.current = lerpPose(p0.roundness, p1.roundness);
              smoothTongueLiftRef.current = lerpPose(p0.tongueLift, p1.tongueLift);
              smoothTongueCurlRef.current = lerpPose(p0.tongueCurl, p1.tongueCurl);
              smoothTongueBladeRef.current = lerpPose(p0.tongueBlade, p1.tongueBlade);
              smoothTongueProtrusionRef.current = lerpPose(p0.tongueProtrusion, p1.tongueProtrusion);
              smoothLipPressRef.current = lerpPose(p0.lipPress, p1.lipPress);
              smoothLabiodentalRef.current = lerpPose(p0.labiodental, p1.labiodental);
            } else {
              const p = oralDebugParamsRef.current;
              smoothOpenRef.current = p.openness;
              smoothOpenOutRef.current = p.openness;
              smoothSpreadRef.current = p.spread;
              smoothRoundRef.current = p.roundness;
              smoothTongueLiftRef.current = p.tongueLift;
              smoothTongueCurlRef.current = p.tongueCurl;
              smoothTongueBladeRef.current = p.tongueBlade;
              smoothTongueProtrusionRef.current = p.tongueProtrusion;
              smoothLipPressRef.current = p.lipPress;
              smoothLabiodentalRef.current = p.labiodental;
            }
          } else {
            smoothOpenRef.current = 0;
            smoothOpenOutRef.current = 0;
            micOpenEnvRef.current = 0;
            smoothSpreadRef.current = 0;
            smoothRoundRef.current = 0;
            smoothTongueLiftRef.current = 0.04;
            smoothTongueCurlRef.current = 0;
            smoothTongueBladeRef.current = 0;
            smoothTongueProtrusionRef.current = 0;
            smoothLipPressRef.current = 0;
            smoothLabiodentalRef.current = 0;
            velState.open = 0;
            velState.spread = 0;
            velState.round = 0;
            velState.lipPress = 0;
            velState.labiodental = 0;
            prevTgt.open = 0;
            prevTgt.spread = 0;
            prevTgt.round = 0;
            prevTgt.lipPress = 0;
            prevTgt.labiodental = 0;
          }

          const openness = smoothOpenOutRef.current;
          const spread = smoothSpreadRef.current;
          const roundness = smoothRoundRef.current;
          const tongueLift = smoothTongueLiftRef.current;
          const tongueCurl = smoothTongueCurlRef.current;
          const tongueBlade = smoothTongueBladeRef.current;
          const tongueProtrusion = smoothTongueProtrusionRef.current;
          const lipPress = smoothLipPressRef.current;
          const labiodental = smoothLabiodentalRef.current;
          const timeSec = nowMs / 1000;

          // Physiological heartbeat simulation (S1 lub + S2 dub + speech arousal)
          const heartbeat =
            isLiveRef.current && heartbeatEnabledRef.current
              ? computeHeartbeatState(timeSec, heartbeatBpmRef.current, openness)
              : null;

          if (openness >= 0.06 || volumeDb >= -44) {
            lastVocalActivityMsRef.current = nowMs;
          }

          // Contextual expression tracking across scripted TTS, audio file, live call, and live mic
          if (isLiveRef.current && autoExpressionRef.current) {
            if (
              activePlayback &&
              activePlayback.expressionSchedule &&
              activePlayback.expressionSchedule.cues.length > 0 &&
              activePlayback.timeline.duration > 0 &&
              audioCtx
            ) {
              const ctxLatency =
                (audioCtx as AudioContext & { outputLatency?: number }).outputLatency ||
                audioCtx.baseLatency ||
                0.015;
              const speakerLatency = Math.min(0.18, Math.max(0, ctxLatency));
              const rawPlayElapsed = Math.max(
                0,
                audioCtx.currentTime - activePlayback.startTime - speakerLatency + 0.014
              );
              const dur = activePlayback.timeline.duration;
              const isCurrentlyLooping = Boolean(
                activeBufferSourceRef.current?.loop || activePlayback.wasLooped
              );
              const playElapsed =
                isCurrentlyLooping && dur > 0 ? rawPlayElapsed % dur : rawPlayElapsed;
              const progress01 = Math.min(0.9999, playElapsed / dur);
              avatarExpressionRef.current = sampleExpressionFromSchedule(
                activePlayback.expressionSchedule,
                progress01
              );
            } else if (
              speechSynthRef.current.active &&
              speechExpressionScheduleRef.current &&
              speechExpressionScheduleRef.current.cues.length > 0 &&
              speechSynthRef.current.schedule
            ) {
              const synth = speechSynthRef.current;
              const synthSchedule = synth.schedule!;
              const totalWords = Math.max(1, synthSchedule.words.length);
              const curWord = synthSchedule.words[synth.currentWordIdx];
              const wordProg = curWord
                ? Math.min(
                    1,
                    Math.max(
                      0,
                      (nowMs - synth.wordStartMs) /
                        1000 /
                        Math.max(0.08, curWord.estDurationSec / synth.observedSpeedScale)
                    )
                  )
                : 0;
              const progress01 = synth.hasReceivedBoundary
                ? Math.min(0.9999, (synth.currentWordIdx + wordProg) / totalWords)
                : Math.min(
                    0.9999,
                    (((nowMs - synth.startMs) / 1000) * synth.observedSpeedScale) /
                      Math.max(0.5, synthSchedule.totalDurationSec)
                  );
              avatarExpressionRef.current = sampleExpressionFromSchedule(
                speechExpressionScheduleRef.current,
                progress01
              );
            } else if (liveCallChunksRef.current.length === 0) {
              const silenceDurationSec = (nowMs - lastVocalActivityMsRef.current) / 1000;
              if (
                activePlayback ||
                audioModeRef.current === 'microphone'
              ) {
                const acousticExpr = inferAcousticExpression({
                  openness,
                  volumeDb,
                  peakHz,
                  speechRate: targetSpeechRate,
                  silenceDurationSec,
                });
                const minHoldMs = acousticExpr === 'neutral' ? 220 : 480;
                if (
                  acousticExpr !== avatarExpressionRef.current &&
                  nowMs - lastAcousticExprChangeMsRef.current > minHoldMs
                ) {
                  avatarExpressionRef.current = acousticExpr;
                  lastAcousticExprChangeMsRef.current = nowMs;
                }
              } else if (silenceDurationSec > 1.35 && avatarExpressionRef.current !== 'neutral') {
                avatarExpressionRef.current = 'neutral';
                lastAcousticExprChangeMsRef.current = nowMs;
              }
            }
          }

          // Sentence-synced, manual pose-library, or live-acoustic posture & gesture pose
          let gestureState: GesturePoseState | null = null;
          if (isLiveRef.current && gesturesEnabledRef.current) {
            let targetGesture: GesturePoseState;
            if (manualGestureOverrideRef.current) {
              targetGesture = sampleLiveGesturePose(
                openness,
                spread,
                roundness,
                peakHz,
                timeSec,
                gestureIntensityRef.current,
                manualGestureOverrideRef.current
              );
            } else if (
              activePlayback &&
              activePlayback.gestureSchedule &&
              activePlayback.timeline.duration > 0 &&
              audioCtx
            ) {
              const ctxLatency =
                (audioCtx as AudioContext & { outputLatency?: number }).outputLatency ||
                audioCtx.baseLatency ||
                0.015;
              const speakerLatency = Math.min(0.18, Math.max(0, ctxLatency));
              const rawPlayElapsed = Math.max(
                0,
                audioCtx.currentTime - activePlayback.startTime - speakerLatency + 0.014
              );
              const dur = activePlayback.timeline.duration;
              const isCurrentlyLooping = Boolean(
                activeBufferSourceRef.current?.loop || activePlayback.wasLooped
              );
              const playElapsed =
                isCurrentlyLooping && dur > 0 ? rawPlayElapsed % dur : rawPlayElapsed;
              const progress01 = Math.min(0.9999, playElapsed / dur);
              targetGesture = sampleGesturePoseFromSchedule(
                activePlayback.gestureSchedule,
                progress01,
                openness,
                timeSec,
                gestureIntensityRef.current
              );
            } else if (
              speechSynthRef.current.active &&
              speechGestureScheduleRef.current &&
              speechSynthRef.current.schedule
            ) {
              const synth = speechSynthRef.current;
              const synthSchedule = synth.schedule!;
              const totalWords = Math.max(1, synthSchedule.words.length);
              const curWord = synthSchedule.words[synth.currentWordIdx];
              const wordProg = curWord
                ? Math.min(
                    1,
                    Math.max(
                      0,
                      (nowMs - synth.wordStartMs) /
                        1000 /
                        Math.max(0.08, curWord.estDurationSec / synth.observedSpeedScale)
                    )
                  )
                : 0;
              const progress01 = synth.hasReceivedBoundary
                ? Math.min(0.9999, (synth.currentWordIdx + wordProg) / totalWords)
                : Math.min(
                    0.9999,
                    (((nowMs - synth.startMs) / 1000) * synth.observedSpeedScale) /
                      Math.max(0.5, synthSchedule.totalDurationSec)
                  );
              targetGesture = sampleGesturePoseFromSchedule(
                speechGestureScheduleRef.current,
                progress01,
                openness,
                timeSec,
                gestureIntensityRef.current
              );
            } else {
              targetGesture = sampleLiveGesturePose(
                openness,
                spread,
                roundness,
                peakHz,
                timeSec,
                gestureIntensityRef.current
              );
            }

            const gAlpha = dtAlpha(0.16);
            const gWaveAlpha = dtAlpha(0.38);
            const sg = smoothGestureRef.current;
            sg.intent = targetGesture.intent;
            sg.label = targetGesture.label;

            sg.leanX += (targetGesture.leanX - sg.leanX) * gAlpha;
            sg.leanY += (targetGesture.leanY - sg.leanY) * gAlpha;
            sg.tiltRad += (targetGesture.tiltRad - sg.tiltRad) * gAlpha;
            sg.poseScale += (targetGesture.poseScale - sg.poseScale) * gAlpha;
            sg.leftShoulderLift +=
              (targetGesture.leftShoulderLift - sg.leftShoulderLift) * gAlpha;
            sg.rightShoulderLift +=
              (targetGesture.rightShoulderLift - sg.rightShoulderLift) * gAlpha;
            sg.leftArmAngle += (targetGesture.leftArmAngle - sg.leftArmAngle) * gAlpha;
            sg.rightArmAngle += (targetGesture.rightArmAngle - sg.rightArmAngle) * gAlpha;
            sg.handWavePhase +=
              (targetGesture.handWavePhase - sg.handWavePhase) * gWaveAlpha;
            sg.browLift += (targetGesture.browLift - sg.browLift) * gAlpha;

            const tLwX = targetGesture.leftWristDelta?.x ?? 0;
            const tLwY = targetGesture.leftWristDelta?.y ?? 0;
            const tRwX = targetGesture.rightWristDelta?.x ?? 0;
            const tRwY = targetGesture.rightWristDelta?.y ?? 0;
            if (!sg.leftWristDelta) sg.leftWristDelta = { x: 0, y: 0 };
            if (!sg.rightWristDelta) sg.rightWristDelta = { x: 0, y: 0 };
            sg.leftWristDelta.x += (tLwX - sg.leftWristDelta.x) * gAlpha;
            sg.leftWristDelta.y += (tLwY - sg.leftWristDelta.y) * gAlpha;
            sg.rightWristDelta.x += (tRwX - sg.rightWristDelta.x) * gAlpha;
            sg.rightWristDelta.y += (tRwY - sg.rightWristDelta.y) * gAlpha;

            if (targetGesture.leftFingerCurls) {
              if (!sg.leftFingerCurls) {
                sg.leftFingerCurls = { ...targetGesture.leftFingerCurls };
              } else {
                sg.leftFingerCurls.thumb += (targetGesture.leftFingerCurls.thumb - sg.leftFingerCurls.thumb) * gAlpha;
                sg.leftFingerCurls.index += (targetGesture.leftFingerCurls.index - sg.leftFingerCurls.index) * gAlpha;
                sg.leftFingerCurls.middle += (targetGesture.leftFingerCurls.middle - sg.leftFingerCurls.middle) * gAlpha;
                sg.leftFingerCurls.ring += (targetGesture.leftFingerCurls.ring - sg.leftFingerCurls.ring) * gAlpha;
                sg.leftFingerCurls.pinky += (targetGesture.leftFingerCurls.pinky - sg.leftFingerCurls.pinky) * gAlpha;
              }
            }
            if (targetGesture.rightFingerCurls) {
              if (!sg.rightFingerCurls) {
                sg.rightFingerCurls = { ...targetGesture.rightFingerCurls };
              } else {
                sg.rightFingerCurls.thumb += (targetGesture.rightFingerCurls.thumb - sg.rightFingerCurls.thumb) * gAlpha;
                sg.rightFingerCurls.index += (targetGesture.rightFingerCurls.index - sg.rightFingerCurls.index) * gAlpha;
                sg.rightFingerCurls.middle += (targetGesture.rightFingerCurls.middle - sg.rightFingerCurls.middle) * gAlpha;
                sg.rightFingerCurls.ring += (targetGesture.rightFingerCurls.ring - sg.rightFingerCurls.ring) * gAlpha;
                sg.rightFingerCurls.pinky += (targetGesture.rightFingerCurls.pinky - sg.rightFingerCurls.pinky) * gAlpha;
              }
            }
            sg.leftHandPose = targetGesture.leftHandPose;
            sg.rightHandPose = targetGesture.rightHandPose;
            sg.leftHandInFront = targetGesture.leftHandInFront;
            sg.rightHandInFront = targetGesture.rightHandInFront;
            sg.countDigit = targetGesture.countDigit;

            gestureState = sg;
          }

          // Resolve exact frame-synced subtitle cue across all voice modes before ocular computation
          let frameSubtitleText = '';
          if (isLiveRef.current) {
            if (activePlayback && activePlayback.subtitleSchedule && audioCtx) {
              const ctxLatency =
                (audioCtx as AudioContext & { outputLatency?: number }).outputLatency ||
                audioCtx.baseLatency ||
                0.015;
              const speakerLatency = Math.min(0.18, Math.max(0, ctxLatency));
              const rawPlayElapsed = Math.max(
                0,
                audioCtx.currentTime - activePlayback.startTime - speakerLatency + 0.014
              );
              const dur = activePlayback.timeline.duration;
              const isCurrentlyLooping = Boolean(
                activeBufferSourceRef.current?.loop || activePlayback.wasLooped
              );
              const playElapsed =
                isCurrentlyLooping && dur > 0 ? rawPlayElapsed % dur : rawPlayElapsed;
              frameSubtitleText = sampleSubtitleAt(
                activePlayback.subtitleSchedule,
                playElapsed
              );
            } else if (
              speechSynthRef.current.active &&
              speechSubtitleScheduleRef.current &&
              speechSynthRef.current.schedule
            ) {
              const synth = speechSynthRef.current;
              const synthSchedule = speechSynthRef.current.schedule;
              const speechSubSchedule = speechSubtitleScheduleRef.current;
              const totalWords = Math.max(1, synthSchedule.words.length);
              const curWord = synthSchedule.words[synth.currentWordIdx];
              const wordProg = curWord
                ? Math.min(
                    1,
                    Math.max(
                      0,
                      (nowMs - synth.wordStartMs) /
                        1000 /
                        Math.max(0.08, curWord.estDurationSec / synth.observedSpeedScale)
                    )
                  )
                : 0;
              const progress01 = synth.hasReceivedBoundary
                ? Math.min(0.9999, (synth.currentWordIdx + wordProg) / totalWords)
                : Math.min(
                    0.9999,
                    (((nowMs - synth.startMs) / 1000) * synth.observedSpeedScale) /
                      Math.max(0.5, synthSchedule.totalDurationSec)
                  );
              frameSubtitleText = sampleSubtitleAt(
                speechSubSchedule,
                progress01 * speechSubSchedule.durationSec
              );
            } else {
              if (
                audioModeRef.current === 'livecall' &&
                liveCallChunksRef.current.length === 0 &&
                liveCallTurnJustEndedRef.current &&
                audioCtx &&
                liveCallLastAudioEndTimeRef.current > 0 &&
                audioCtx.currentTime > liveCallLastAudioEndTimeRef.current + 1.8 &&
                activeSubtitleRef.current
              ) {
                activeSubtitleRef.current = '';
                setActiveSubtitle('');
              }
              frameSubtitleText = activeSubtitleRef.current;
            }
          }

          const livePauseMs = isLiveRef.current
            ? Math.max(0, nowMs - lastVocalActivityMsRef.current)
            : 0;
          const liveOcular = liveOcularSmootherRef.current.update(
            computeOcularTargetsInto(
              {
                timeSec,
                expression: avatarExpressionRef.current,
                gesture: gestureState,
                openness,
                volumeDb,
                peakHz,
                speechRate: targetSpeechRate,
                spokenText: frameSubtitleText,
                pauseMs: livePauseMs,
                isLive: isLiveRef.current,
                previewEmotionOnly: !isLiveRef.current,
                eyebrowRaise: eyebrowRaiseRef.current,
                browLidCoupling: browLidCouplingRef.current,
                browSensitivity:
                  landmarksRef.current.eyebrowConfig?.deformationSensitivity ?? 1.0,
                mouseTargetPx: null,
              },
              ocularScratch
            ),
            dtFrames,
            false,
            emotionTransitionMsRef.current
          );

          let activeBodyMotion: BodyMotionConfig | null = null;
          if (bodyMotionEnabledRef.current) {
            bodyMotionObjRef.current.enabled = true;
            bodyMotionObjRef.current.mode = bodyMotionModeRef.current;
            bodyMotionObjRef.current.intensity = bodyMotionIntensityRef.current;
            activeBodyMotion = bodyMotionObjRef.current;
          }

          // Render directly onto primary canvas context (zero offscreen-buffer double copy overhead)
          renderLipSyncFrame({
            ctx,
            sourceCanvas: prepared.buffer,
            sourcePixels: prepared.pixels,
            width: CANVAS_SIZE,
            height: CANVAS_SIZE,
            landmarks: landmarksRef.current,
            mouthStyle: mouthStyleRef.current,
            openness,
            spread,
            roundness,
            tongueLift,
            tongueCurl,
            tongueBlade,
            tongueProtrusion,
            lipPress,
            labiodental,
            speechRate: targetSpeechRate,
            timeSec,
            isLive: isLiveRef.current,
            eyelidColorLeft: prepared.eyelidColorLeft,
            eyelidColorRight: prepared.eyelidColorRight,
            skinLuminance: prepared.skinLuminance,
            heartbeat,
            heartbeatIntensity: heartbeatEnabledRef.current ? 1 : 0,
            gesture: gestureState,
            armRig: prepared.armRig,
            expression: avatarExpressionRef.current,
            ocular: liveOcular,
            eyebrowRaise: eyebrowRaiseRef.current,
            browLidCoupling: browLidCouplingRef.current,
            avatarScale: avatarScaleRef.current,
            avatarOffsetY: avatarOffsetYRef.current,
            backdropMode: backdropModeRef.current,
            teethBalance: teethBalanceRef.current,
            teethGap: teethGapRef.current,
            dentalConfig: dentalConfigRef.current,
            mouthExpressiveConfig: mouthExpressiveConfigRef.current,
            mouthResponse: mouthResponseRef.current,
            mouthDamping: mouthDampingRef.current,
            vfxMode: vfxModeRef.current,
            bodyRig: bodyRigRef.current,
            bodySegCache: bodySegCacheRef.current,
            externalMotionDrive: externalDriveFrameRef.current,
            showBodySkeletonOverlay: showBodySkeletonRef.current,
            bodyMotion: activeBodyMotion,
            isPrecomputedTimeline: isPrecomputedSource,
            temporalFilterApplied: true,
            mouseTargetPx: null,
            editingAnchors: editingAnchorsRef.current,
            previewEyeCustomization:
              previewEyeInEditorRef.current && placingEyeStepRef.current === 'idle',
          });

          if (
            isLiveRef.current &&
            subtitlesEnabledRef.current &&
            frameSubtitleText.trim()
          ) {
            drawCanvasSubtitles(
              ctx,
              CANVAS_SIZE,
              CANVAS_SIZE,
              frameSubtitleText,
              subtitleStyleRef.current,
              50
            );
          }

          if (
            isPipActiveRef.current &&
            pipVideoTrackRef.current?.readyState === 'live'
          ) {
            try {
              pipVideoTrackRef.current.requestFrame?.();
            } catch {
              // Ignore if browser manages captureStream cadence automatically
            }
          }

          if (!document.hidden && nowMs - lastTelemetryPush > 100) {
            lastTelemetryPush = nowMs;
            const uiCache = liveUiCacheRef.current;
            const rDb = Math.round(volumeDb);
            const rHz = Math.round(peakHz);
            const rPct = Math.round(openness * 100);
            if (uiCache.db !== rDb) {
              uiCache.db = rDb;
              if (telemetryDbRef.current) telemetryDbRef.current.textContent = `${rDb} dB`;
            }
            if (uiCache.hz !== rHz) {
              uiCache.hz = rHz;
              if (telemetryHzRef.current) telemetryHzRef.current.textContent = `${rHz} Hz`;
            }
            if (uiCache.pct !== rPct) {
              uiCache.pct = rPct;
              const pctStr = `${rPct}%`;
              if (telemetryOpenPctRef.current) telemetryOpenPctRef.current.textContent = pctStr;
              if (telemetryBarRef.current) telemetryBarRef.current.style.width = pctStr;
            }
            if (heartbeat && heartbeat.bpm !== uiCache.bpm) {
              uiCache.bpm = heartbeat.bpm;
              if (liveBpmTextRef.current && heartbeatEnabledRef.current) {
                liveBpmTextRef.current.textContent = `${heartbeat.bpm} BPM`;
              }
            }
            if (autoExpressionRef.current) {
              const currAutoExpr = avatarExpressionRef.current;
              setAvatarExpression((prev) => (prev === currAutoExpr ? prev : currAutoExpr));
            }
            const nextGestureText = gesturesEnabledRef.current
              ? isLiveRef.current
                ? gestureState?.label || 'Conversational · Natural Sway'
                : 'Sentence-synced'
              : 'Static';
            if (uiCache.gestureText !== nextGestureText) {
              uiCache.gestureText = nextGestureText;
              if (activeGestureLabelRef.current) {
                activeGestureLabelRef.current.textContent = nextGestureText;
              }
            }
          }
        }
      }
    };

    const tick = (nowMs: number) => {
      lastRafMs = nowMs;
      runTick(nowMs, false);
      rafId = requestAnimationFrame(tick);
    };

    let bgWorker: Worker | null = null;
    let bgWorkerUrl: string | null = null;
    let fallbackIntervalId: number | null = null;
    let workerRunning = false;

    const onBackgroundTick = () => {
      const nowMs = performance.now();
      // Drive at 60Hz when tab is hidden or rAF is throttled/stalled (>24ms), avoiding rAF collision in foreground
      if ((document.hidden || nowMs - lastRafMs > 24) && nowMs - lastRenderedMs >= 13) {
        runTick(nowMs, true);
      }
    };

    const startBgTicker = () => {
      if (workerRunning) return;
      workerRunning = true;
      if (!bgWorker && typeof Worker !== 'undefined') {
        try {
          const code =
            'let t=0;self.onmessage=e=>{if(e.data==="start"&&!t){t=setInterval(()=>self.postMessage(1),16)}else if(e.data==="stop"&&t){clearInterval(t);t=0}};';
          bgWorkerUrl = URL.createObjectURL(
            new Blob([code], { type: 'application/javascript' })
          );
          bgWorker = new Worker(bgWorkerUrl);
          bgWorker.onmessage = onBackgroundTick;
        } catch {
          bgWorker = null;
        }
      }
      if (bgWorker) {
        bgWorker.postMessage('start');
      } else if (fallbackIntervalId === null) {
        fallbackIntervalId = window.setInterval(onBackgroundTick, 16);
      }
    };

    const stopBgTicker = () => {
      if (!workerRunning) return;
      workerRunning = false;
      if (bgWorker) {
        bgWorker.postMessage('stop');
      }
      if (fallbackIntervalId !== null) {
        window.clearInterval(fallbackIntervalId);
        fallbackIntervalId = null;
      }
    };

    const syncBgLoop = () => {
      if (isPipActiveRef.current || document.hidden) {
        startBgTicker();
      } else {
        stopBgTicker();
      }
    };
    syncBackgroundLoopRef.current = syncBgLoop;
    document.addEventListener('visibilitychange', syncBgLoop);
    syncBgLoop();

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', syncBgLoop);
      syncBackgroundLoopRef.current = null;
      stopBgTicker();
      if (bgWorker) {
        bgWorker.terminate();
        bgWorker = null;
      }
      if (bgWorkerUrl) {
        URL.revokeObjectURL(bgWorkerUrl);
        bgWorkerUrl = null;
      }
    };
  }, []);

  // Recording timer
  useEffect(() => {
    if (!isRecording) return;
    const id = window.setInterval(() => {
      setRecordingSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [isRecording]);

  const stopSpeechSynthesis = useCallback(() => {
    speechLoopAllowedRef.current = false;
    if (browserLoopTimerRef.current !== null) {
      window.clearTimeout(browserLoopTimerRef.current);
      browserLoopTimerRef.current = null;
    }
    speechSynthRef.current.active = false;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const stopGeneratedAudioPlayback = useCallback(() => {
    stopSpeechSynthesis();
    if (subtitleClearTimerRef.current !== null) {
      window.clearTimeout(subtitleClearTimerRef.current);
      subtitleClearTimerRef.current = null;
    }
    if (activeBufferSourceRef.current) {
      try {
        activeBufferSourceRef.current.stop();
      } catch {
        // Ignore if already ended
      }
      activeBufferSourceRef.current = null;
    }
    playbackTimelineRef.current = null;
    setIsPlayingGeneratedAudio(false);
    if (audioModeRef.current !== 'livecall') {
      activeSubtitleRef.current = '';
      setActiveSubtitle('');
    }
  }, [stopSpeechSynthesis]);

  const captureCameraFrameBase64 = useCallback((): string | null => {
    const video = cameraVideoRef.current;
    if (!video || !cameraActiveRef.current || video.readyState < 2 || video.videoWidth <= 0) {
      return null;
    }
    const maxDim = 640;
    const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
    const targetW = Math.max(2, Math.round(video.videoWidth * scale));
    const targetH = Math.max(2, Math.round(video.videoHeight * scale));
    let capCanvas = cameraCaptureCanvasRef.current;
    if (!capCanvas) {
      capCanvas = document.createElement('canvas');
      cameraCaptureCanvasRef.current = capCanvas;
    }
    if (capCanvas.width !== targetW) capCanvas.width = targetW;
    if (capCanvas.height !== targetH) capCanvas.height = targetH;
    const cctx = capCanvas.getContext('2d');
    if (!cctx) return null;
    cctx.drawImage(video, 0, 0, targetW, targetH);
    const dataUrl = capCanvas.toDataURL('image/jpeg', 0.72);
    const commaIdx = dataUrl.indexOf(',');
    return commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : null;
  }, []);

  const stopCameraStream = useCallback(() => {
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((t) => t.stop());
      cameraStreamRef.current = null;
    }
    if (cameraVideoRef.current) {
      cameraVideoRef.current.srcObject = null;
    }
    cameraActiveRef.current = false;
    setCameraActive(false);
  }, []);

  const startCameraStream = useCallback(
    async (facingOverride?: 'user' | 'environment') => {
      setCameraError(null);
      const facing = facingOverride ?? cameraFacing;
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Camera API is not supported in this browser.');
        }
        if (cameraStreamRef.current) {
          cameraStreamRef.current.getTracks().forEach((t) => t.stop());
          cameraStreamRef.current = null;
        }
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: facing },
              width: { ideal: 640 },
              height: { ideal: 480 },
            },
            audio: false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }
        cameraStreamRef.current = stream;
        cameraActiveRef.current = true;
        setCameraFacing(facing);
        setCameraActive(true);
        if (cameraVideoRef.current) {
          cameraVideoRef.current.srcObject = stream;
          void cameraVideoRef.current.play().catch(() => {});
        }
        return true;
      } catch (err: unknown) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Camera access denied or no camera detected.';
        setCameraError(msg);
        stopCameraStream();
        return false;
      }
    },
    [cameraFacing, stopCameraStream]
  );

  const toggleCameraStream = useCallback(async () => {
    if (cameraActiveRef.current) {
      stopCameraStream();
      return false;
    }
    return startCameraStream();
  }, [startCameraStream, stopCameraStream]);

  const flipCameraFacing = useCallback(async () => {
    const nextFacing = cameraFacing === 'user' ? 'environment' : 'user';
    setCameraFacing(nextFacing);
    if (cameraActiveRef.current) {
      await startCameraStream(nextFacing);
    }
  }, [cameraFacing, startCameraStream]);

  const stopLiveAudioCall = useCallback(() => {
    if (liveCallWsRef.current) {
      try {
        liveCallWsRef.current.onopen = null;
        liveCallWsRef.current.onmessage = null;
        liveCallWsRef.current.onerror = null;
        liveCallWsRef.current.onclose = null;
        liveCallWsRef.current.close();
      } catch {
        // Ignore close errors
      }
      liveCallWsRef.current = null;
    }

    for (const src of liveCallActiveSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // Ignore already stopped
      }
    }
    liveCallActiveSourcesRef.current.clear();
    liveCallChunksRef.current = [];
    liveCallNextStartTimeRef.current = 0;

    if (liveCallProcessorRef.current) {
      try {
        liveCallProcessorRef.current.onaudioprocess = null;
        liveCallProcessorRef.current.disconnect();
      } catch {
        // Ignore
      }
      liveCallProcessorRef.current = null;
    }

    if (liveCallInputCtxRef.current) {
      liveCallInputCtxRef.current.close().catch(() => {});
      liveCallInputCtxRef.current = null;
    }

    if (liveCallRecordSourceRef.current) {
      try {
        liveCallRecordSourceRef.current.disconnect();
      } catch {
        // Ignore
      }
      liveCallRecordSourceRef.current = null;
    }
    if (liveCallRecordGainRef.current) {
      try {
        liveCallRecordGainRef.current.disconnect();
      } catch {
        // Ignore
      }
      liveCallRecordGainRef.current = null;
    }
    if (liveCallSilentSinkRef.current) {
      try {
        liveCallSilentSinkRef.current.disconnect();
      } catch {
        // Ignore
      }
      liveCallSilentSinkRef.current = null;
    }

    if (liveCallMicStreamRef.current) {
      liveCallMicStreamRef.current.getTracks().forEach((t) => t.stop());
      liveCallMicStreamRef.current = null;
    }

    liveCallSentenceAccumRef.current = '';
    liveCallTurnJustEndedRef.current = false;
    liveCallLastAudioEndTimeRef.current = 0;
    setLiveCallSearchingQuery(null);
    setLiveCallStatus('idle');
    setLiveCallMuted(false);
  }, []);

  const startLiveAudioCall = async () => {
    stopMicrophone();
    stopGeneratedAudioPlayback();
    stopLiveAudioCall();

    setLiveCallError(null);
    setLiveCallSearchingQuery(null);
    setLiveCallSources([]);
    setAvatarSentences([]);
    activeSubtitleRef.current = '';
    setActiveSubtitle('');
    setLiveCallStatus('connecting');

    try {
      const { ctx, timbreInput, recordDest } = await ensureAudioGraph();
      isLiveRef.current = true;
      setIsLive(true);

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
      liveCallMicStreamRef.current = stream;

      // Also route internal mic during Live Call into recordDest (0 speaker feedback)
      const callRecordSource = ctx.createMediaStreamSource(stream);
      const callRecordGain = ctx.createGain();
      callRecordGain.gain.value = liveCallMutedRef.current ? 0 : 1;
      callRecordSource.connect(callRecordGain);
      callRecordGain.connect(recordDest);
      const callSilentSink = ctx.createGain();
      callSilentSink.gain.value = 0;
      callRecordSource.connect(callSilentSink);
      callSilentSink.connect(ctx.destination);
      liveCallRecordSourceRef.current = callRecordSource;
      liveCallRecordGainRef.current = callRecordGain;
      liveCallSilentSinkRef.current = callSilentSink;

      const inputCtx = new AudioContext({ sampleRate: 16000 });
      if (inputCtx.state === 'suspended') {
        await inputCtx.resume();
      }
      liveCallInputCtxRef.current = inputCtx;

      const micSource = inputCtx.createMediaStreamSource(stream);
      const processor = inputCtx.createScriptProcessor(2048, 1, 1);
      const silentGain = inputCtx.createGain();
      silentGain.gain.value = 0;
      micSource.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(inputCtx.destination);
      liveCallProcessorRef.current = processor;

      const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const params = new URLSearchParams({
        voiceName: ttsVoice,
        persona: analysis.speciesOrLabel || 'Portrait Avatar',
        style: ttsStyle,
        lang: defaultLanguage,
        webSearch: webSearchEnabled ? '1' : '0',
      });
      const ws = new WebSocket(`${wsProto}//${window.location.host}/api/live-call?${params.toString()}`);
      liveCallWsRef.current = ws;

      processor.onaudioprocess = (ev) => {
        if (
          liveCallMutedRef.current ||
          !liveCallWsRef.current ||
          liveCallWsRef.current.readyState !== WebSocket.OPEN
        ) {
          return;
        }
        const channelData = ev.inputBuffer.getChannelData(0);
        const audio = float32ToPcm16Base64(channelData);
        liveCallWsRef.current.send(JSON.stringify({ audio }));
      };

      ws.onopen = () => {
        setLiveCallStatus('connecting');
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as {
            type?: string;
            data?: string;
            text?: string;
            query?: string;
            sources?: SearchSource[];
            expression?: AvatarExpression;
            error?: string;
            quotaExceeded?: boolean;
          };

          if (msg.type === 'ready') {
            setLiveCallStatus('connected');
            if (autoExpressionRef.current) {
              avatarExpressionRef.current = 'neutral';
              setAvatarExpression('neutral');
            }
            return;
          }

          if (msg.type === 'searching') {
            setLiveCallSearchingQuery(msg.query ? msg.query : null);
            return;
          }

          if (msg.type === 'sources') {
            setLiveCallSearchingQuery(null);
            if (Array.isArray(msg.sources) && msg.sources.length > 0) {
              setLiveCallSources(msg.sources);
            }
            return;
          }

          if (msg.type === 'expression' && msg.expression) {
            if (autoExpressionRef.current) {
              avatarExpressionRef.current = msg.expression;
              setAvatarExpression(msg.expression);
            }
            return;
          }

          if (msg.type === 'error') {
            setLiveCallError(msg.error || 'Live audio call error.');
            stopLiveAudioCall();
            return;
          }

          if (msg.type === 'interrupted') {
            for (const src of liveCallActiveSourcesRef.current) {
              try {
                src.stop();
              } catch {
                // Ignore
              }
            }
            liveCallActiveSourcesRef.current.clear();
            liveCallChunksRef.current = [];
            liveCallNextStartTimeRef.current = 0;
            liveCallTurnJustEndedRef.current = true;
            setLiveCallSearchingQuery(null);
            return;
          }

          if (msg.type === 'turnComplete') {
            liveCallTurnJustEndedRef.current = true;
            setLiveCallSearchingQuery(null);
            return;
          }

          if (msg.type === 'sentence' && msg.text) {
            setLiveCallSearchingQuery(null);
            if (liveCallTurnJustEndedRef.current) {
              liveCallSentenceAccumRef.current = '';
              liveCallTurnJustEndedRef.current = false;
            }
            const isStartOfTurn = liveCallSentenceAccumRef.current.length === 0;
            liveCallSentenceAccumRef.current += msg.text;
            const nextText = liveCallSentenceAccumRef.current.trim();
            if (nextText) {
              if (autoExpressionRef.current) {
                const fastExpr = classifyTextExpression(
                  nextText,
                  avatarExpressionRef.current
                );
                if (fastExpr !== avatarExpressionRef.current) {
                  avatarExpressionRef.current = fastExpr;
                  setAvatarExpression(fastExpr);
                }
              }
              const formattedWindow = formatLiveSubtitleWindow(nextText);
              activeSubtitleRef.current = formattedWindow;
              setActiveSubtitle(formattedWindow);
              setAvatarSentences((prev) => {
                if (prev.length === 0 || isStartOfTurn) {
                  return [...prev.slice(-11), nextText];
                }
                const updated = [...prev];
                updated[updated.length - 1] = nextText;
                return updated;
              });
            }
            return;
          }

          if (msg.type === 'audio' && msg.data) {
            const floatSamples = pcm16Base64ToFloat32(msg.data);
            if (floatSamples.length === 0) return;

            const audioBuffer = ctx.createBuffer(1, floatSamples.length, 24000);
            audioBuffer.getChannelData(0).set(floatSamples);

            const timeline = buildAudioTimeline(audioBuffer, 120);
            const startCushion = 0;
            const startTime = Math.max(
              ctx.currentTime + startCushion,
              liveCallNextStartTimeRef.current
            );
            const endTime = startTime + audioBuffer.duration;
            liveCallNextStartTimeRef.current = endTime;
            liveCallLastAudioEndTimeRef.current = endTime;

            const source = ctx.createBufferSource();
            source.buffer = audioBuffer;
            source.connect(timbreInput);

            liveCallActiveSourcesRef.current.add(source);
            liveCallChunksRef.current.push({ startTime, endTime, timeline });

            source.onended = () => {
              liveCallActiveSourcesRef.current.delete(source);
            };
            source.start(startTime);
          }
        } catch {
          // Ignore malformed message
        }
      };

      ws.onerror = () => {
        setLiveCallError('Could not maintain live audio call connection.');
      };

      ws.onclose = () => {
        if (liveCallWsRef.current === ws) {
          stopLiveAudioCall();
        }
      };
    } catch (err: unknown) {
      setLiveCallError(
        err instanceof Error
          ? err.message
          : 'Microphone access or audio call initialization failed.'
      );
      stopLiveAudioCall();
    }
  };

  // Bind camera stream to mounted <video> preview whenever camera turns on or mode switches
  useEffect(() => {
    cameraActiveRef.current = cameraActive;
    if (cameraActive && cameraVideoRef.current && cameraStreamRef.current) {
      if (cameraVideoRef.current.srcObject !== cameraStreamRef.current) {
        cameraVideoRef.current.srcObject = cameraStreamRef.current;
      }
      void cameraVideoRef.current.play().catch(() => {});
    }
  }, [cameraActive, audioMode]);

  // Stream live camera frames at 1 FPS during an active Live Call so avatar sees the world
  useEffect(() => {
    if (liveCallStatus !== 'connected' || !cameraActive) return;

    const sendCurrentFrame = () => {
      const ws = liveCallWsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) return;
      const base64 = captureCameraFrameBase64();
      if (!base64) return;
      ws.send(
        JSON.stringify({
          type: 'video',
          data: base64,
          mimeType: 'image/jpeg',
        })
      );
    };

    const initialTimer = window.setTimeout(sendCurrentFrame, 250);
    const intervalId = window.setInterval(sendCurrentFrame, 1000);
    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(intervalId);
    };
  }, [liveCallStatus, cameraActive, captureCameraFrameBase64]);

  useEffect(() => {
    return () => {
      stopSpeechSynthesis();
      stopMicrophone();
      stopLiveAudioCall();
      stopCameraStream();
      if (pipStreamRef.current) {
        pipStreamRef.current.getTracks().forEach((t) => t.stop());
        pipStreamRef.current = null;
      }
      pipVideoTrackRef.current = null;
    };
  }, [stopSpeechSynthesis, stopMicrophone, stopLiveAudioCall, stopCameraStream]);

  const handleToggleLiveVideo = async () => {
    if (isLive) {
      if (isRecording) {
        stopRecording();
      }
      stopMicrophone();
      stopGeneratedAudioPlayback();
      stopLiveAudioCall();
      setIsLive(false);
      return;
    }

    await ensureAudioGraph();
    isLiveRef.current = true;
    setIsLive(true);
    if (audioModeRef.current === 'microphone') {
      await startMicrophone();
    }
  };

  const handleModeChange = async (mode: AudioInputMode) => {
    setAudioMode(mode);
    setMicError(null);
    if (mode !== 'livecall') {
      stopLiveAudioCall();
    }
    if (mode !== 'microphone') {
      stopMicrophone();
    } else {
      stopGeneratedAudioPlayback();
      setActiveSubtitle('');
      if (isLive) {
        await startMicrophone();
      }
    }
    if (mode === 'audiofile') {
      setActiveSubtitle('');
    }
  };

  const handleSendLiveCallText = () => {
    const clean = liveCallTextInput.trim().slice(0, 600);
    if (
      !clean ||
      liveCallStatus !== 'connected' ||
      !liveCallWsRef.current ||
      liveCallWsRef.current.readyState !== WebSocket.OPEN
    ) {
      return;
    }
    liveCallWsRef.current.send(JSON.stringify({ type: 'text', text: clean }));
    setLiveCallTextInput('');
  };

  // Two-stage coarse-to-fine landmark detection on an aligned 1:1 square portrait canvas
  const analyzeSquarePortraitCanvas = async (squareCanvas: HTMLCanvasElement) => {
    setIsAnalyzingFace(true);
    setAnalyzeError(null);
    try {
      const dataUrl = squareCanvas.toDataURL('image/jpeg', 0.92);
      const res = await fetch('/api/analyze-face', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64: dataUrl, mimeType: 'image/jpeg' }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not detect facial landmarks.');
      }

      const stage1 = data as FaceAnalysisResult & {
        mouthBox?: { ymin: number; xmin: number; ymax: number; xmax: number };
      };
      let finalLandmarks = stage1.landmarks;

      // Stage 2: Zoom onto the lower face & mouth region (512x512) for sub-pixel lip/chin precision
      try {
        const l = stage1.landmarks;
        const cx = stage1.mouthBox
          ? (stage1.mouthBox.xmin + stage1.mouthBox.xmax) * 0.5
          : (l.mouthLeft.x + l.mouthRight.x) * 0.5;
        const cy = stage1.mouthBox
          ? (stage1.mouthBox.ymin + stage1.mouthBox.ymax) * 0.5
          : (l.upperLip.y + l.lowerLip.y) * 0.5;
        const mouthW = Math.max(40, Math.abs(l.mouthRight.x - l.mouthLeft.x));
        const eyeDist = Math.hypot(
          l.rightEye.x - l.leftEye.x,
          l.rightEye.y - l.leftEye.y
        );
        const cropSpan = Math.min(
          620,
          Math.max(240, mouthW * 3.1, eyeDist * 1.9)
        );
        const cropLeft = Math.max(
          0,
          Math.min(1000 - cropSpan, cx - cropSpan * 0.5)
        );
        const cropTop = Math.max(
          0,
          Math.min(1000 - cropSpan, cy - cropSpan * 0.4)
        );

        const zoomCanvas = document.createElement('canvas');
        zoomCanvas.width = 512;
        zoomCanvas.height = 512;
        const zctx = zoomCanvas.getContext('2d');
        if (zctx) {
          const sx = (cropLeft / 1000) * squareCanvas.width;
          const sy = (cropTop / 1000) * squareCanvas.height;
          const sw = (cropSpan / 1000) * squareCanvas.width;
          const sh = (cropSpan / 1000) * squareCanvas.height;
          zctx.drawImage(squareCanvas, sx, sy, sw, sh, 0, 0, 512, 512);

          const zoomDataUrl = zoomCanvas.toDataURL('image/jpeg', 0.94);
          const refineRes = await fetch('/api/refine-mouth', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              imageBase64: zoomDataUrl,
              mimeType: 'image/jpeg',
              mouthStyle: stage1.mouthStyle,
              speciesOrLabel: stage1.speciesOrLabel,
            }),
          });

          if (refineRes.ok) {
            const refined = (await refineRes.json()) as {
              mouthLeft?: { x: number; y: number };
              mouthRight?: { x: number; y: number };
              upperLip?: { x: number; y: number };
              lowerLip?: { x: number; y: number };
              chinBottom?: { x: number; y: number };
            };
            const mapBack = (
              pt: { x: number; y: number } | undefined,
              fallback: { x: number; y: number }
            ) => {
              if (
                !pt ||
                !Number.isFinite(pt.x) ||
                !Number.isFinite(pt.y)
              ) {
                return fallback;
              }
              return {
                x: Math.max(
                  10,
                  Math.min(990, Math.round(cropLeft + (pt.x / 1000) * cropSpan))
                ),
                y: Math.max(
                  10,
                  Math.min(990, Math.round(cropTop + (pt.y / 1000) * cropSpan))
                ),
              };
            };

            const mouthLeft = mapBack(refined.mouthLeft, l.mouthLeft);
            const mouthRight = mapBack(refined.mouthRight, l.mouthRight);
            if (mouthLeft.x > mouthRight.x) {
              const tx = mouthLeft.x;
              mouthLeft.x = mouthRight.x;
              mouthRight.x = tx;
            }
            const upperLip = mapBack(refined.upperLip, l.upperLip);
            const lowerLip = mapBack(refined.lowerLip, l.lowerLip);
            if (upperLip.y > lowerLip.y) {
              const ty = upperLip.y;
              upperLip.y = lowerLip.y;
              lowerLip.y = ty;
            }
            const chinBottom = mapBack(refined.chinBottom, l.chinBottom);
            if (chinBottom.y <= lowerLip.y + 8) {
              chinBottom.y = Math.min(980, lowerLip.y + 32);
            }

            finalLandmarks = {
              ...cloneLandmarks(l),
              mouthLeft,
              mouthRight,
              upperLip,
              lowerLip,
              chinBottom,
            };
          }
        }
      } catch {
        // Keep Stage 1 landmarks if zoomed refinement fails
      }

      const finalResult: FaceAnalysisResult = {
        ...stage1,
        landmarks: finalLandmarks,
      };
      setAnalysis(finalResult);
      setLandmarks(finalLandmarks);
      if (finalResult.suggestedVoice) {
        setTtsVoice(finalResult.suggestedVoice);
      }

      // Stage 3: Detect 2D Body Hierarchy & 21-Keypoint Hand Rig automatically
      try {
        const handsRes = await fetch('/api/refine-hands', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageBase64: dataUrl,
            mimeType: 'image/jpeg',
            speciesOrLabel: stage1.speciesOrLabel,
          }),
        });
        if (handsRes.ok) {
          const rawBody = await handsRes.json();
          setBodyRig(normalizeDetectedBodyRig(rawBody, finalLandmarks));
        } else {
          setBodyRig(buildDefaultBodyRigFromFace(finalLandmarks));
        }
      } catch {
        setBodyRig(buildDefaultBodyRigFromFace(finalLandmarks));
      }
    } catch (err: unknown) {
      setAnalyzeError(
        err instanceof Error
          ? err.message
          : 'Auto-detection failed. Enable Edit Face Anchors to align mouth markers manually.'
      );
    } finally {
      setIsAnalyzingFace(false);
    }
  };

  const handleDetectBodyRig = async () => {
    const prepared = bufferRef.current;
    if (!prepared) return;
    setIsDetectingBodyRig(true);
    setBodyRigNotice(null);
    try {
      const dataUrl = prepared.buffer.toDataURL('image/jpeg', 0.92);
      const res = await fetch('/api/refine-hands', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: dataUrl,
          mimeType: 'image/jpeg',
          speciesOrLabel: analysis.speciesOrLabel,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Body & 21-keypoint hand detection failed.');
      }
      const nextRig = normalizeDetectedBodyRig(data, landmarksRef.current);
      setBodyRig(nextRig);
      setBodyRigNotice(
        nextRig.hasVisibleArms
          ? `Detected 2D Rig (${Math.round(nextRig.overallConfidence * 100)}% conf)`
          : 'Headshot fallback rig active (drag anchors in Body Rig mode to customize)'
      );
    } catch (err: unknown) {
      setBodyRigNotice(
        err instanceof Error ? err.message : 'Body rig detection error.'
      );
    } finally {
      setIsDetectingBodyRig(false);
    }
  };

  const handleExportBodyRigJson = () => {
    const json = exportDrivableBodyRigJson(bodyRig);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(analysis.speciesOrLabel || 'avatar').replace(/[^a-zA-Z0-9_-]+/g, '_')}-2d-rig.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBodyRigNotice('Exported 2D Rig JSON');
  };

  const handleApplyExternalDriveJson = () => {
    try {
      const parsed = JSON.parse(externalDriveJson) as ExternalMotionDriveFrame;
      setExternalDriveFrame(parsed);
      setExternalDriveError(null);
      if (parsed.intent) {
        setManualGestureOverride(parsed.intent);
      }
    } catch (err: unknown) {
      setExternalDriveError(
        err instanceof Error ? err.message : 'Invalid JSON drive frame.'
      );
    }
  };

  const handlePhotoUpload = (file: File) => {
    if (!file.type.startsWith('image/')) {
      setAnalyzeError('Please upload a JPG, PNG, or WebP portrait image.');
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = reader.result as string;
      const img = new Image();
      img.onload = async () => {
        // Produce the exact same 1:1 square cover-crop that preparePortraitBuffer renders
        const analyzeSize = 1024;
        const squareCanvas = document.createElement('canvas');
        squareCanvas.width = analyzeSize;
        squareCanvas.height = analyzeSize;
        const sctx = squareCanvas.getContext('2d');
        const { sx, sy, sw, sh } = computeSquareCoverCrop(
          img.naturalWidth,
          img.naturalHeight
        );
        if (sctx) {
          sctx.drawImage(img, sx, sy, sw, sh, 0, 0, analyzeSize, analyzeSize);
        }

        const cleanBaseName = file.name.replace(/\.[^.]+$/, '').trim();
        const wasCustom = selectedPresetId === 'custom';
        setSelectedPresetId('custom');
        setActiveSavedPortraitId(null);
        setActiveAnchorConfigId(null);
        setPortraitSaveName(cleanBaseName);
        setPortraitSrc(dataUrl);
        setAnalyzeError(null);

        if (autoDetectMouthRef.current) {
          await analyzeSquarePortraitCanvas(squareCanvas);
        } else {
          const manualLandmarks = wasCustom
            ? landmarksRef.current
            : {
                leftEye: { ...DEFAULT_MANUAL_LANDMARKS.leftEye },
                rightEye: { ...DEFAULT_MANUAL_LANDMARKS.rightEye },
                mouthLeft: { ...DEFAULT_MANUAL_LANDMARKS.mouthLeft },
                upperLip: { ...DEFAULT_MANUAL_LANDMARKS.upperLip },
                mouthRight: { ...DEFAULT_MANUAL_LANDMARKS.mouthRight },
                lowerLip: { ...DEFAULT_MANUAL_LANDMARKS.lowerLip },
                chinBottom: { ...DEFAULT_MANUAL_LANDMARKS.chinBottom },
              };
          setLandmarks(manualLandmarks);
          setAnalysis((prev) => ({
            detected: false,
            subjectType: prev.subjectType,
            speciesOrLabel: cleanBaseName || 'Custom Portrait (Manual Anchors)',
            mouthStyle: prev.mouthStyle,
            suggestedVoice: prev.suggestedVoice,
            confidence: 1,
            landmarks: manualLandmarks,
          }));
          setEditingAnchors(true);
        }
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleToggleAutoDetectMouth = () => {
    setAutoDetectMouth((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('voxframe-auto-detect-mouth', String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const handleSelectPreset = (presetId: string) => {
    const preset = AVATAR_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setSelectedPresetId(preset.id);
    setActiveSavedPortraitId(null);
    setActiveAnchorConfigId(null);
    setPortraitSaveName('');
    setPortraitSrc(preset.imageUrl);
    setAnalysis(preset.analysis);
    setLandmarks(preset.analysis.landmarks);
    setDentalConfig(createDefaultDentalConfig(preset.analysis.mouthStyle));
    setBodyRig(buildDefaultBodyRigFromFace(preset.analysis.landmarks));
    setBodyRigNotice(null);
    setTtsVoice(preset.analysis.suggestedVoice);
    setAnalyzeError(null);
  };

  const handleSaveUploadedPortrait = async () => {
    if (!portraitSrc || selectedPresetId !== 'custom') return;
    setIsSavingPortrait(true);
    try {
      const { imageDataUrl, thumbnailDataUrl } = await compressPortraitForStorage(
        portraitSrc,
        1024
      );
      const targetName =
        portraitSaveName.trim() ||
        analysis.speciesOrLabel ||
        'Uploaded Portrait';
      const updated = await upsertSavedPortrait(savedPortraits, {
        id: activeSavedPortraitId ?? undefined,
        name: targetName,
        imageDataUrl,
        thumbnailDataUrl,
        analysis: {
          ...analysis,
          landmarks: landmarksRef.current,
        },
      });
      setSavedPortraits(updated);
      const savedEntry = updated.find((p) => p.name === targetName) ?? updated[0];
      if (savedEntry) {
        setActiveSavedPortraitId(savedEntry.id);
      }
      setPortraitSaveNotice(`Saved "${targetName}"`);
      window.setTimeout(() => {
        setPortraitSaveNotice((curr) =>
          curr === `Saved "${targetName}"` ? null : curr
        );
      }, 2200);
    } finally {
      setIsSavingPortrait(false);
    }
  };

  const handleApplySavedPortrait = (item: SavedPortrait) => {
    setSelectedPresetId('custom');
    setActiveSavedPortraitId(item.id);
    setActiveAnchorConfigId(null);
    setPortraitSaveName(item.name);
    setPortraitSrc(item.imageDataUrl);
    setAnalysis(item.analysis);
    setLandmarks(item.analysis.landmarks);
    if (item.analysis.suggestedVoice) {
      setTtsVoice(item.analysis.suggestedVoice);
    }
    setAnalyzeError(null);
  };

  const handleDeleteSavedPortrait = async (id: string) => {
    const updated = await removeSavedPortrait(savedPortraits, id);
    setSavedPortraits(updated);
    if (activeSavedPortraitId === id) {
      setActiveSavedPortraitId(null);
    }
  };

  const handleDownloadCurrentPic = () => {
    if (!portraitSrc) return;
    const isPng = portraitSrc.startsWith('data:image/png');
    const ext = isPng ? 'png' : 'jpg';
    const base = (portraitSaveName.trim() || analysis.speciesOrLabel || 'voxframe-portrait')
      .replace(/[^a-zA-Z0-9\u4e00-\u9fff_-]+/g, '_')
      .slice(0, 48);
    const a = document.createElement('a');
    a.href = portraitSrc;
    a.download = `${base || 'portrait'}.${ext}`;
    a.click();
  };

  const handleSaveAnchorConfig = (
    customName?: string,
    tuningOverrides?: {
      sensitivity?: number;
      smoothing?: number;
      mouthResponse?: number;
      mouthDamping?: number;
      teethBalance?: number;
      teethGap?: number;
      mouthExpressiveConfig?: MouthExpressiveConfig;
      visualLeadFrames?: number;
      eyebrowRaise?: number;
      browLidCoupling?: number;
      avatarScale?: number;
      avatarOffsetY?: number;
      backdropMode?: 'ambient-blur' | 'stage-gradient' | 'none';
    }
  ) => {
    const baseLabel =
      AVATAR_PRESETS.find((p) => p.id === selectedPresetId)?.name.split(' ')[0] ||
      analysis.speciesOrLabel ||
      'Portrait';
    const currentPortraitId =
      selectedPresetId === 'custom'
        ? (activeSavedPortraitId ?? undefined)
        : undefined;
    const canReuseActive = Boolean(
      activeAnchorConfig &&
        activeAnchorConfig.presetId === selectedPresetId &&
        (selectedPresetId !== 'custom' ||
          !activeAnchorConfig.savedPortraitId ||
          activeAnchorConfig.savedPortraitId === currentPortraitId)
    );
    const trimmedInputName = (customName ?? anchorConfigName).trim();
    const targetName =
      trimmedInputName ||
      (canReuseActive && activeAnchorConfig ? activeAnchorConfig.name : `${baseLabel} Anchors`);
    const targetId =
      canReuseActive &&
      activeAnchorConfig &&
      (!trimmedInputName ||
        trimmedInputName.toLowerCase() === activeAnchorConfig.name.toLowerCase())
        ? activeAnchorConfig.id
        : undefined;

    const parsedSens = Number(sensitivityInput);
    const effectiveSensitivity =
      tuningOverrides?.sensitivity ??
      (sensitivityInput.trim() !== '' && Number.isFinite(parsedSens)
        ? Math.round(Math.max(0, Math.min(3.0, parsedSens)) * 100) / 100
        : sensitivity);

    const parsedLead = Number(visualLeadInput);
    const effectiveVisualLead =
      tuningOverrides?.visualLeadFrames ??
      (visualLeadInput.trim() !== '' && Number.isFinite(parsedLead)
        ? Math.round(Math.max(-10, Math.min(15, parsedLead)) * 100) / 100
        : visualLeadFrames);

    const parsedScale = Number(avatarScaleInput);
    const effectiveAvatarScale =
      tuningOverrides?.avatarScale ??
      (avatarScaleInput.trim() !== '' && Number.isFinite(parsedScale)
        ? Math.round(Math.max(0.35, Math.min(1.3, parsedScale)) * 100) / 100
        : avatarScale);

    setSensitivity(effectiveSensitivity);
    setSensitivityInput(effectiveSensitivity.toFixed(2));
    setVisualLeadFrames(effectiveVisualLead);
    setVisualLeadInput(effectiveVisualLead.toFixed(2));
    setAvatarScale(effectiveAvatarScale);
    setAvatarScaleInput(effectiveAvatarScale.toFixed(2));

    const thumb = bufferRef.current
      ? createCompactThumbnail(bufferRef.current.buffer)
      : undefined;

    const updated = upsertAnchorConfig(savedAnchors, {
      ...(targetId ? { id: targetId } : {}),
      name: targetName,
      presetId: selectedPresetId,
      savedPortraitId: currentPortraitId,
      speciesOrLabel: analysis.speciesOrLabel,
      mouthStyle: analysis.mouthStyle,
      landmarks,
      sensitivity: effectiveSensitivity,
      smoothing: tuningOverrides?.smoothing ?? smoothing,
      mouthResponse: tuningOverrides?.mouthResponse ?? mouthResponse,
      mouthDamping: tuningOverrides?.mouthDamping ?? mouthDamping,
      teethBalance: tuningOverrides?.teethBalance ?? teethBalance,
      teethGap: tuningOverrides?.teethGap ?? teethGap,
      dentalConfig,
      mouthExpressiveConfig: tuningOverrides?.mouthExpressiveConfig ?? mouthExpressiveConfig,
      visualLeadFrames: effectiveVisualLead,
      eyebrowRaise: tuningOverrides?.eyebrowRaise ?? eyebrowRaise,
      browLidCoupling: tuningOverrides?.browLidCoupling ?? browLidCoupling,
      emotionOcularMap,
      emotionTransitionMs,
      avatarScale: effectiveAvatarScale,
      avatarOffsetY: tuningOverrides?.avatarOffsetY ?? avatarOffsetY,
      backdropMode: tuningOverrides?.backdropMode ?? backdropMode,
      thumbnailDataUrl: thumb,
    });
    setSavedAnchors(updated);
    if (updated.length > 0) {
      const savedItem = updated[0];
      setActiveAnchorConfigId(savedItem.id);
      setDefaultAnchorId(savedItem.id);
      persistDefaultAnchorId(savedItem.id);
    }
    if (!anchorConfigName.trim()) {
      setAnchorConfigName('');
    }
    const noticeMsg = `Saved "${targetName}" as default`;
    setAnchorSaveNotice(noticeMsg);
    window.setTimeout(() => {
      setAnchorSaveNotice((curr) => (curr === noticeMsg ? null : curr));
    }, 2200);
  };

  const handleApplySavedAnchor = (
    config: SavedAnchorConfig,
    noticeText?: string
  ) => {
    if (config.presetId === 'custom') {
      const matchedPortrait = config.savedPortraitId
        ? savedPortraits.find((p) => p.id === config.savedPortraitId)
        : undefined;
      if (matchedPortrait) {
        setSelectedPresetId('custom');
        setActiveSavedPortraitId(matchedPortrait.id);
        setPortraitSaveName(matchedPortrait.name);
        setPortraitSrc(matchedPortrait.imageDataUrl);
        if (matchedPortrait.analysis.suggestedVoice) {
          setTtsVoice(matchedPortrait.analysis.suggestedVoice);
        }
      }
    } else {
      const matchingPreset = AVATAR_PRESETS.find((p) => p.id === config.presetId);
      if (matchingPreset && selectedPresetId !== matchingPreset.id) {
        setSelectedPresetId(matchingPreset.id);
        setActiveSavedPortraitId(null);
        setPortraitSaveName('');
        setPortraitSrc(matchingPreset.imageUrl);
        setTtsVoice(matchingPreset.analysis.suggestedVoice);
      }
    }
    const cloned = cloneLandmarks(config.landmarks);
    if (config.eyebrowConfig && !cloned.eyebrowConfig) {
      cloned.eyebrowConfig = clampEyebrowConfig(config.eyebrowConfig);
    }
    setLandmarks(cloned);
    standbyOcularVersionRef.current += 1;
    setAnalysis((prev) => ({
      ...prev,
      mouthStyle: config.mouthStyle,
      speciesOrLabel: config.speciesOrLabel || prev.speciesOrLabel,
      landmarks: cloned,
    }));
    if (typeof config.sensitivity === 'number') {
      setSensitivity(config.sensitivity);
      setSensitivityInput(config.sensitivity.toFixed(2));
    }
    if (typeof config.smoothing === 'number') {
      setSmoothing(config.smoothing);
    }
    if (typeof config.mouthResponse === 'number') {
      setMouthResponse(config.mouthResponse);
    }
    if (typeof config.mouthDamping === 'number') {
      setMouthDamping(config.mouthDamping);
    }
    if (typeof config.teethBalance === 'number') {
      setTeethBalance(config.teethBalance);
    }
    if (typeof config.teethGap === 'number') {
      setTeethGap(config.teethGap);
    }
    if (config.dentalConfig) {
      setDentalConfig(clampDentalArchConfig(config.dentalConfig, config.mouthStyle));
    } else {
      setDentalConfig(createDefaultDentalConfig(config.mouthStyle));
    }
    if (config.mouthExpressiveConfig) {
      setMouthExpressiveConfig(clampMouthExpressiveConfig(config.mouthExpressiveConfig));
    } else {
      setMouthExpressiveConfig({
        bigLaugh: { ...DEFAULT_BIG_LAUGH_CONFIG },
        oPucker: { ...DEFAULT_O_PUCKER_CONFIG },
      });
    }
    if (typeof config.visualLeadFrames === 'number') {
      setVisualLeadFrames(config.visualLeadFrames);
      setVisualLeadInput(config.visualLeadFrames.toFixed(2));
    }
    if (typeof config.eyebrowRaise === 'number') {
      setEyebrowRaise(config.eyebrowRaise);
    }
    if (typeof config.browLidCoupling === 'number') {
      setBrowLidCoupling(config.browLidCoupling);
    }
    if (config.emotionOcularMap) {
      const clean = sanitizeEmotionOcularMap(config.emotionOcularMap);
      setCustomEmotionOcularMap(clean);
      setEmotionOcularMap(clean);
    }
    if (typeof config.emotionTransitionMs === 'number') {
      setEmotionTransitionMs(Math.max(0, Math.min(1000, config.emotionTransitionMs)));
    }
    if (typeof config.avatarScale === 'number') {
      setAvatarScale(config.avatarScale);
      setAvatarScaleInput(config.avatarScale.toFixed(2));
    }
    if (typeof config.avatarOffsetY === 'number') {
      setAvatarOffsetY(config.avatarOffsetY);
    }
    if (config.backdropMode) {
      setBackdropMode(config.backdropMode);
    }
    setActiveAnchorConfigId(config.id);
    const msg = noticeText || `Loaded "${config.name}"`;
    setAnchorSaveNotice(msg);
    window.setTimeout(() => {
      setAnchorSaveNotice((curr) => (curr === msg ? null : curr));
    }, 2000);
  };

  const handleToggleDefaultAnchor = (config: SavedAnchorConfig) => {
    const nextId = defaultAnchorId === config.id ? null : config.id;
    setDefaultAnchorId(nextId);
    persistDefaultAnchorId(nextId);
    if (nextId) {
      handleApplySavedAnchor(config, `Set "${config.name}" as default`);
    } else {
      const msg = 'Cleared default anchor profile';
      setAnchorSaveNotice(msg);
      window.setTimeout(() => {
        setAnchorSaveNotice((curr) => (curr === msg ? null : curr));
      }, 2000);
    }
  };

  const handleDeleteSavedAnchor = (id: string) => {
    setSavedAnchors((prev) => removeAnchorConfig(prev, id));
    if (defaultAnchorId === id) {
      setDefaultAnchorId(null);
      persistDefaultAnchorId(null);
    }
  };

  const handleResetPresetAnchors = () => {
    const preset = AVATAR_PRESETS.find((p) => p.id === selectedPresetId);
    if (!preset) return;
    setLandmarks(preset.analysis.landmarks);
    setAnalysis(preset.analysis);
    setAnchorSaveNotice('Reset to preset default');
    window.setTimeout(() => {
      setAnchorSaveNotice((curr) =>
        curr === 'Reset to preset default' ? null : curr
      );
    }, 1800);
  };

  const handleExportAnchorJson = () => {
    const payload = {
      name:
        anchorConfigName.trim() ||
        `${analysis.speciesOrLabel || 'Portrait'} Anchors`,
      presetId: selectedPresetId,
      speciesOrLabel: analysis.speciesOrLabel,
      mouthStyle: analysis.mouthStyle,
      landmarks,
      sensitivity,
      smoothing,
      mouthResponse,
      mouthDamping,
      teethBalance,
      teethGap,
      dentalConfig,
      mouthExpressiveConfig,
      visualLeadFrames,
      eyebrowRaise,
      browLidCoupling,
      eyebrowConfig: getEyebrowConfig(landmarks),
      avatarScale,
      avatarOffsetY,
      backdropMode,
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `voxframe-anchors-${selectedPresetId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportAnchorJson = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = parseAnchorImportJson(text);
      if (!parsed) {
        setAnalyzeError('Invalid anchor JSON file format.');
        return;
      }
      const importedLm =
        parsed.eyebrowConfig && !parsed.landmarks.eyebrowConfig
          ? { ...parsed.landmarks, eyebrowConfig: clampEyebrowConfig(parsed.eyebrowConfig) }
          : parsed.landmarks;
      setLandmarks(importedLm);
      standbyOcularVersionRef.current += 1;
      setAnalysis((prev) => ({
        ...prev,
        mouthStyle: parsed.mouthStyle ?? prev.mouthStyle,
        speciesOrLabel: parsed.speciesOrLabel ?? prev.speciesOrLabel,
        landmarks: importedLm,
      }));
      if (parsed.dentalConfig) {
        const cleanDental = clampDentalArchConfig(
          parsed.dentalConfig,
          parsed.mouthStyle ?? analysis.mouthStyle
        );
        dentalConfigRef.current = cleanDental;
        setDentalConfig(cleanDental);
      }
      if (typeof parsed.sensitivity === 'number') {
        setSensitivity(parsed.sensitivity);
        setSensitivityInput(parsed.sensitivity.toFixed(2));
      }
      if (typeof parsed.smoothing === 'number') setSmoothing(parsed.smoothing);
      if (typeof parsed.mouthResponse === 'number') setMouthResponse(parsed.mouthResponse);
      if (typeof parsed.mouthDamping === 'number') setMouthDamping(parsed.mouthDamping);
      if (typeof parsed.teethBalance === 'number') setTeethBalance(parsed.teethBalance);
      if (typeof parsed.teethGap === 'number') setTeethGap(parsed.teethGap);
      if (typeof parsed.visualLeadFrames === 'number') {
        setVisualLeadFrames(parsed.visualLeadFrames);
        setVisualLeadInput(parsed.visualLeadFrames.toFixed(2));
      }
      if (typeof parsed.eyebrowRaise === 'number') setEyebrowRaise(parsed.eyebrowRaise);
      if (typeof parsed.browLidCoupling === 'number') setBrowLidCoupling(parsed.browLidCoupling);
      if (typeof parsed.avatarScale === 'number') {
        setAvatarScale(parsed.avatarScale);
        setAvatarScaleInput(parsed.avatarScale.toFixed(2));
      }
      if (typeof parsed.avatarOffsetY === 'number') setAvatarOffsetY(parsed.avatarOffsetY);
      if (parsed.backdropMode) setBackdropMode(parsed.backdropMode);
      const cleanExpressive = parsed.mouthExpressiveConfig
        ? clampMouthExpressiveConfig(parsed.mouthExpressiveConfig)
        : undefined;
      if (cleanExpressive) {
        mouthExpressiveConfigRef.current = cleanExpressive;
        setMouthExpressiveConfig(cleanExpressive);
      }
      const importedName =
        parsed.name || file.name.replace(/\.json$/i, '') || 'Imported Anchors';
      handleSaveAnchorConfig(importedName, {
        sensitivity: parsed.sensitivity,
        smoothing: parsed.smoothing,
        mouthResponse: parsed.mouthResponse,
        mouthDamping: parsed.mouthDamping,
        teethBalance: parsed.teethBalance,
        teethGap: parsed.teethGap,
        mouthExpressiveConfig: cleanExpressive,
        visualLeadFrames: parsed.visualLeadFrames,
        eyebrowRaise: parsed.eyebrowRaise,
        browLidCoupling: parsed.browLidCoupling,
        avatarScale: parsed.avatarScale,
        avatarOffsetY: parsed.avatarOffsetY,
        backdropMode: parsed.backdropMode,
      });
    } catch {
      setAnalyzeError('Could not read anchor configuration JSON.');
    }
  };

  const handleReanalyzeCurrent = async () => {
    const prepared = bufferRef.current;
    if (!prepared) return;
    await analyzeSquarePortraitCanvas(prepared.buffer);
  };

  const applyEmotionOcularJsonText = (rawText: string, mode: 'merge' | 'replace' = 'replace') => {
    setEmotionJsonError(null);
    setEmotionJsonNotice(null);
    const parsed = parseEmotionOcularImportJson(rawText);
    if (!parsed.ok) {
      setEmotionJsonError(parsed.error || 'Failed to parse emotion mapping JSON.');
      return;
    }
    const nextTransition =
      typeof parsed.transitionMs === 'number' ? parsed.transitionMs : emotionTransitionMs;
    if (typeof parsed.transitionMs === 'number') {
      setEmotionTransitionMs(parsed.transitionMs);
    }
    setEmotionOcularMap((prev) => {
      const nextMap: EmotionOcularConfigMap =
        mode === 'replace' ? { ...parsed.map } : { ...prev, ...parsed.map };
      setCustomEmotionOcularMap(nextMap);
      standbyOcularVersionRef.current += 1;
      setEmotionJsonText(serializeEmotionOcularConfigJson(nextMap, nextTransition, true));
      return nextMap;
    });
    if (previewEmotionMappingOnStage) {
      const firstKey = Object.keys(parsed.map)[0] as AvatarExpression | undefined;
      if (firstKey) {
        setConfigEmotionId(firstKey);
        setAutoExpression(false);
        setAvatarExpression(firstKey);
        avatarExpressionRef.current = firstKey;
      }
    }
    const warnSuffix =
      parsed.warnings.length > 0 ? ` (${parsed.warnings.slice(0, 2).join('; ')})` : '';
    setEmotionJsonNotice(
      `Applied ${parsed.count} emotion mapping${parsed.count === 1 ? '' : 's'} (${mode})${warnSuffix}.`
    );
  };

  const handleEmotionOcularJsonFile = async (file: File) => {
    try {
      const text = await file.text();
      setEmotionJsonText(text);
      setShowEmotionJsonAiPanel(true);
      applyEmotionOcularJsonText(text, 'replace');
    } catch {
      setEmotionJsonError('Could not read the selected JSON file.');
    }
  };

  const handleExportEmotionOcularJson = () => {
    const payload = serializeEmotionOcularConfigJson(emotionOcularMap, emotionTransitionMs, true);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'voxframe-emotion-ocular-mapping.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleGenerateEmotionOcularWithAi = async () => {
    const trimmedRule = emotionAiRule.trim();
    const trimmedContext = emotionAiContext.trim();
    if (!trimmedRule && !trimmedContext) {
      setEmotionJsonError(
        'Please supply a rule or character/scene context so AI can define the mappings.'
      );
      return;
    }
    setEmotionJsonError(null);
    setEmotionJsonNotice(null);
    setEmotionAiSummary(null);
    setIsGeneratingEmotionJson(true);
    try {
      const res = await fetch('/api/generate-emotion-ocular-json', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rule: trimmedRule,
          context: trimmedContext,
          scope: emotionAiScope,
          subjectLabel: analysis.speciesOrLabel,
          currentMap: emotionOcularMap,
        }),
      });
      const data = (await res.json()) as {
        summary?: string;
        transitionMs?: number;
        emotionOcularMap?: EmotionOcularConfigMap;
        error?: string;
      };
      if (!res.ok) {
        setEmotionJsonError(data.error || 'AI generation failed.');
        return;
      }
      const nextTransition =
        typeof data.transitionMs === 'number'
          ? Math.max(0, Math.min(1000, Math.round(data.transitionMs)))
          : emotionTransitionMs;
      const sanitized = sanitizeEmotionOcularMap(data.emotionOcularMap);
      const count = Object.keys(sanitized).length;
      if (count === 0) {
        setEmotionJsonError('AI response did not contain valid emotion parameters.');
        return;
      }
      setEmotionTransitionMs(nextTransition);
      setEmotionOcularMap((prev) => {
        const nextMap: EmotionOcularConfigMap = { ...prev, ...sanitized };
        setCustomEmotionOcularMap(nextMap);
        standbyOcularVersionRef.current += 1;
        setEmotionJsonText(serializeEmotionOcularConfigJson(nextMap, nextTransition, true));
        return nextMap;
      });
      setEmotionAiSummary(data.summary || `Generated ${count} emotion definitions.`);
      setEmotionJsonNotice(`AI generated & applied ${count} emotion mappings.`);
      if (previewEmotionMappingOnStage) {
        const previewTarget: AvatarExpression = sanitized[configEmotionId]
          ? configEmotionId
          : ((Object.keys(sanitized)[0] as AvatarExpression | undefined) ?? 'neutral');
        setConfigEmotionId(previewTarget);
        setAutoExpression(false);
        setAvatarExpression(previewTarget);
        avatarExpressionRef.current = previewTarget;
      }
    } catch (err) {
      setEmotionJsonError(
        err instanceof Error ? err.message : 'Network error while generating emotion JSON.'
      );
    } finally {
      setIsGeneratingEmotionJson(false);
    }
  };

  const handleCopyPromptRules = async () => {
    const promptText = buildEmotionOcularPromptRules({
      scope: emotionAiScope,
      context: emotionAiContext,
      rule: emotionAiRule,
      subjectLabel: analysis.speciesOrLabel,
      currentMap: emotionOcularMap,
      transitionMs: emotionTransitionMs,
    });
    setEmotionJsonError(null);
    let ok = false;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(promptText);
        ok = true;
      } catch {
        ok = false;
      }
    }
    if (!ok) {
      try {
        const ta = document.createElement('textarea');
        ta.value = promptText;
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        ta.style.top = '-9999px';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        ok = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        ok = false;
      }
    }
    if (ok) {
      setCopiedRules(true);
      setEmotionJsonNotice(
        'Copied eye control prompt rules to clipboard! You can paste this directly into ChatGPT, Claude, DeepSeek, or any LLM.'
      );
      window.setTimeout(() => setCopiedRules(false), 2400);
    } else {
      setShowPromptPreview(true);
      setEmotionJsonNotice('Select and copy the rule prompt text from the preview box below.');
    }
  };

  // Play an AudioBuffer through Speakers + Recorder with sample-accurate viseme & subtitle timeline
  const playAudioBufferWithLipSync = async (
    audioBuffer: AudioBuffer,
    scriptText?: string,
    expressionFallback: AvatarExpression = 'neutral',
    precomputedSubtitles?: SubtitleSchedule | null
  ) => {
    stopSpeechSynthesis();
    const { ctx, timbreInput } = await ensureAudioGraph();
    if (activeBufferSourceRef.current) {
      try {
        activeBufferSourceRef.current.stop();
      } catch {
        // Ignore already stopped
      }
    }

    let timeline = buildAudioTimeline(audioBuffer, 120);
    let gestureSchedule: GestureSchedule | undefined;
    let expressionSchedule: ExpressionSchedule | undefined;
    let subtitleSchedule: SubtitleSchedule | undefined =
      precomputedSubtitles || undefined;
    if (scriptText && scriptText.trim()) {
      const spokenClean = stripEmotionTags(scriptText) || scriptText;
      timeline = applyPhonemesToAudioTimeline(timeline, spokenClean);
      gestureSchedule = buildGestureSchedule(spokenClean);
      expressionSchedule = buildExpressionSchedule(scriptText, expressionFallback);
      if (!subtitleSchedule) {
        subtitleSchedule = buildSubtitleScheduleFromText(
          spokenClean,
          audioBuffer.duration,
          timeline
        );
      }
      if (autoExpressionRef.current && expressionSchedule.cues.length > 0) {
        const initExpr = expressionSchedule.cues[0].expression;
        avatarExpressionRef.current = initExpr;
        setAvatarExpression(initExpr);
      }
    }
    if (subtitleSchedule && latestAudioSourceRef.current) {
      latestAudioSourceRef.current.subtitleSchedule = subtitleSchedule;
    }
    const startCushion = 0;
    const startTime = ctx.currentTime + startCushion;
    const ctxLatency =
      (ctx as AudioContext & { outputLatency?: number }).outputLatency ||
      ctx.baseLatency ||
      0.015;
    const speakerLatencyMs = Math.round(Math.min(180, Math.max(0, ctxLatency * 1000)));

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.loop = loopAudioRef.current;
    source.connect(timbreInput);
    activeBufferSourceRef.current = source;
    const currentTimeline = {
      timeline,
      startTime,
      gestureSchedule,
      expressionSchedule,
      subtitleSchedule,
      wasLooped: loopAudioRef.current,
    };
    playbackTimelineRef.current = currentTimeline;

    isLiveRef.current = true;
    setIsLive(true);
    setIsPlayingGeneratedAudio(true);

    source.onended = () => {
      if (activeBufferSourceRef.current === source) {
        activeBufferSourceRef.current = null;
        window.setTimeout(() => {
          if (playbackTimelineRef.current === currentTimeline) {
            playbackTimelineRef.current = null;
            setIsPlayingGeneratedAudio(false);
            if (!loopAudioRef.current) {
              subtitleClearTimerRef.current = window.setTimeout(() => {
                activeSubtitleRef.current = '';
                setActiveSubtitle('');
              }, 1800);
            }
          }
        }, speakerLatencyMs);
      }
    };
    source.start(startTime);
    return timeline;
  };

  // Fallback local Web Speech Synthesis driven by phoneme-word schedule & charIndex boundaries
  const speakWithBrowserFallback = (
    text: string,
    expressionFallback: AvatarExpression = 'neutral'
  ): boolean => {
    const clean = text.trim();
    const spokenClean = stripEmotionTags(clean) || clean;
    if (!clean) return false;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return false;
    }

    if (activeBufferSourceRef.current) {
      try {
        activeBufferSourceRef.current.stop();
      } catch {
        // Ignore already stopped
      }
      activeBufferSourceRef.current = null;
    }
    playbackTimelineRef.current = null;

    if (browserLoopTimerRef.current !== null) {
      window.clearTimeout(browserLoopTimerRef.current);
      browserLoopTimerRef.current = null;
    }
    speechLoopAllowedRef.current = false;
    window.speechSynthesis.cancel();
    speechLoopAllowedRef.current = true;
    const schedule = buildSpeechVisemeSchedule(spokenClean);
    speechGestureScheduleRef.current = buildGestureSchedule(spokenClean);
    speechSubtitleScheduleRef.current = buildSubtitleScheduleFromText(
      spokenClean,
      schedule.totalDurationSec
    );
    const exprSchedule = buildExpressionSchedule(clean, expressionFallback);
    speechExpressionScheduleRef.current = exprSchedule;
    if (autoExpressionRef.current && exprSchedule.cues.length > 0) {
      const initExpr = exprSchedule.cues[0].expression;
      avatarExpressionRef.current = initExpr;
      setAvatarExpression(initExpr);
    }
    const utterance = new SpeechSynthesisUtterance(spokenClean);
    utterance.lang =
      defaultLanguage === 'auto'
        ? /[\u4e00-\u9fff]/.test(spokenClean)
          ? 'zh-CN'
          : 'en-US'
        : defaultLanguage;
    utterance.rate = browserRate;
    const timbrePitchRatio = Math.pow(2, voiceTimbreRef.current.pitchSemitones / 12);
    utterance.pitch = Math.max(0.3, Math.min(2.0, browserPitch * timbrePitchRatio));

    if (selectedBrowserVoiceUri && browserVoices.length > 0) {
      const v = browserVoices.find((bv) => bv.voiceURI === selectedBrowserVoiceUri);
      if (v) utterance.voice = v;
    }

    const now = performance.now();
    speechSynthRef.current = {
      active: true,
      startMs: now,
      lastBoundaryMs: now,
      hasReceivedBoundary: false,
      currentWordIdx: 0,
      wordStartMs: now,
      observedSpeedScale: 1,
      schedule,
    };

    isLiveRef.current = true;
    setIsLive(true);
    setIsPlayingGeneratedAudio(true);

    utterance.onstart = () => {
      const t0 = performance.now();
      speechSynthRef.current.startMs = t0;
      speechSynthRef.current.wordStartMs = t0;
      speechSynthRef.current.lastBoundaryMs = t0;
    };

    utterance.onboundary = (event: SpeechSynthesisEvent) => {
      const tNow = performance.now();
      const wasFirstBoundary = !speechSynthRef.current.hasReceivedBoundary;
      speechSynthRef.current.lastBoundaryMs = tNow;
      speechSynthRef.current.hasReceivedBoundary = true;

      const words = schedule.words;
      if (typeof event.charIndex === 'number' && words.length > 0) {
        let matchedIdx = speechSynthRef.current.currentWordIdx;
        for (let i = 0; i < words.length; i++) {
          if (event.charIndex < words[i].charEnd) {
            matchedIdx = i;
            break;
          }
          if (i === words.length - 1) matchedIdx = i;
        }
        if (
          matchedIdx !== speechSynthRef.current.currentWordIdx ||
          wasFirstBoundary
        ) {
          speechSynthRef.current.currentWordIdx = matchedIdx;
          speechSynthRef.current.wordStartMs = tNow;
        }

        const elapsedSec = (tNow - speechSynthRef.current.startMs) / 1000;
        const expectedSec = words[matchedIdx].startSec;
        if (matchedIdx > 0 && elapsedSec > 0.25 && expectedSec > 0.25) {
          speechSynthRef.current.observedSpeedScale = Math.max(
            0.7,
            Math.min(1.55, expectedSec / elapsedSec)
          );
        }
      } else {
        speechSynthRef.current.currentWordIdx = Math.min(
          Math.max(0, words.length - 1),
          speechSynthRef.current.currentWordIdx + 1
        );
        speechSynthRef.current.wordStartMs = tNow;
      }
    };

    utterance.onend = () => {
      speechSynthRef.current.active = false;
      if (loopAudioRef.current && speechLoopAllowedRef.current && isLiveRef.current) {
        browserLoopTimerRef.current = window.setTimeout(() => {
          if (loopAudioRef.current && speechLoopAllowedRef.current && isLiveRef.current) {
            speakWithBrowserFallback(clean);
          } else {
            setIsPlayingGeneratedAudio(false);
          }
        }, 120);
      } else {
        setIsPlayingGeneratedAudio(false);
        subtitleClearTimerRef.current = window.setTimeout(() => {
          activeSubtitleRef.current = '';
          setActiveSubtitle('');
        }, 1800);
      }
    };
    utterance.onerror = () => {
      speechSynthRef.current.active = false;
      speechLoopAllowedRef.current = false;
      setIsPlayingGeneratedAudio(false);
    };

    window.speechSynthesis.speak(utterance);
    return true;
  };

  // Shared text-to-avatar voice driver (Gemini TTS with client cache & browser fallback)
  const speakTextWithAvatar = async (
    text: string,
    options?: {
      browserOnly?: boolean;
      label?: string;
      expressionFallback?: AvatarExpression;
      onNotice?: (msg: string | null) => void;
    }
  ) => {
    const cleanText = text.trim();
    const spokenCleanText = stripEmotionTags(cleanText) || cleanText;
    if (!cleanText) return;
    const setNotice = options?.onNotice ?? setTtsError;
    const label = options?.label ?? 'AI Script Voice';
    const expressionFallback = options?.expressionFallback ?? 'neutral';
    setNotice(null);

    if (subtitleClearTimerRef.current !== null) {
      window.clearTimeout(subtitleClearTimerRef.current);
      subtitleClearTimerRef.current = null;
    }
    const initialSub = formatLiveSubtitleWindow(spokenCleanText);
    activeSubtitleRef.current = initialSub;
    setActiveSubtitle(initialSub);

    if (options?.browserOnly) {
      const ok = speakWithBrowserFallback(cleanText, expressionFallback);
      if (!ok) {
        setNotice('Browser speech synthesis is unavailable in this browser.');
      }
      return;
    }

    const cacheKey = `${defaultLanguage}|${ttsVoice}|${ttsStyle.trim()}|${spokenCleanText}`;
    const cachedBuffer = ttsClientCacheRef.current.get(cacheKey);
    if (cachedBuffer) {
      const wavBuf = encodeAudioBufferToWav(cachedBuffer);
      latestAudioSourceRef.current = {
        base64: arrayBufferToBase64(wavBuf),
        mimeType: 'audio/wav',
        scriptText: cleanText,
        label,
      };
      setHasExportableAudio(true);
      await playAudioBufferWithLipSync(cachedBuffer, cleanText, expressionFallback);
      return;
    }

    const res = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: spokenCleanText,
        voiceName: ttsVoice,
        style: ttsStyle,
        lang: defaultLanguage,
      }),
    });
    const data = await res.json();

    if (res.status === 429 || data.quotaExceeded) {
      const startedFallback = speakWithBrowserFallback(cleanText, expressionFallback);
      setNotice(
        startedFallback
          ? `${data.error || 'Free-tier quota reached for Gemini TTS. Select a billing-enabled API key in Settings > Secrets to increase your quota.'} Playing with local browser voice fallback.`
          : data.error ||
              'Free-tier quota reached for Gemini TTS. Select a billing-enabled API key in Settings > Secrets to increase your quota.'
      );
      return;
    }

    if (!res.ok) {
      throw new Error(data.error || 'Failed to synthesize voice.');
    }

    latestAudioSourceRef.current = {
      base64: data.audioBase64,
      mimeType: data.mimeType || 'audio/wav',
      scriptText: cleanText,
      label,
    };
    setHasExportableAudio(true);

    const binary = atob(data.audioBase64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }

    const { ctx } = await ensureAudioGraph();
    const decoded = await ctx.decodeAudioData(bytes.buffer.slice(0));
    if (ttsClientCacheRef.current.size >= 12) {
      const oldestKey = ttsClientCacheRef.current.keys().next().value;
      if (oldestKey) ttsClientCacheRef.current.delete(oldestKey);
    }
    ttsClientCacheRef.current.set(cacheKey, decoded);
    await playAudioBufferWithLipSync(decoded, cleanText, expressionFallback);
  };

  // Generate Gemini TTS speech and drive lip-sync (with local cache & browser fallback on 429 quota)
  const handleSpeakTts = async () => {
    const cleanText = ttsText.trim();
    if (!cleanText) return;
    setIsGeneratingTts(true);
    setTtsError(null);
    try {
      await speakTextWithAvatar(cleanText, {
        label: 'AI Script Voice',
        onNotice: setTtsError,
      });
    } catch (err: unknown) {
      setTtsError(
        err instanceof Error ? err.message : 'Unable to generate speech.'
      );
    } finally {
      setIsGeneratingTts(false);
    }
  };

  // Multi-turn Type-to-Talk conversation with avatar (text -> Gemini reply -> spoken lip-sync)
  const handleSendChatMessage = async (overrideText?: string) => {
    const cleanText = (overrideText ?? chatInput).trim();
    if (!cleanText || isChatThinking) return;

    stopGeneratedAudioPlayback();
    setChatError(null);
    if (!overrideText) {
      setChatInput('');
    }

    const userMsg: AvatarChatMessage = {
      id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      role: 'user',
      text: cleanText,
      timestamp: Date.now(),
    };
    const priorHistory = chatMessages.slice(-12).map((m) => ({
      role: m.role,
      text: m.text,
    }));
    setChatMessages((prev) => [...prev, userMsg]);
    setIsChatThinking(true);
    isLiveRef.current = true;
    setIsLive(true);

    try {
      const cameraFrameBase64 = cameraActiveRef.current
        ? captureCameraFrameBase64()
        : null;
      const res = await fetch('/api/avatar-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: cleanText,
          history: priorHistory,
          persona: analysis.speciesOrLabel || 'Portrait Avatar',
          style: ttsStyle,
          lang: defaultLanguage,
          webSearch: webSearchEnabled,
          ...(cameraFrameBase64
            ? { cameraFrameBase64, cameraMimeType: 'image/jpeg' }
            : {}),
        }),
      });
      const data = (await res.json()) as {
        reply?: string;
        expression?: AvatarExpression;
        sources?: SearchSource[];
        searchQueries?: string[];
        error?: string;
      };

      if (!res.ok || !data.reply) {
        throw new Error(data.error || 'Avatar could not generate a reply.');
      }

      const replyExpr = data.expression || 'neutral';
      if (autoExpressionRef.current) {
        avatarExpressionRef.current = replyExpr;
        setAvatarExpression(replyExpr);
      }

      const avatarMsg: AvatarChatMessage = {
        id: `a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        role: 'avatar',
        text: data.reply,
        expression: replyExpr,
        sources: Array.isArray(data.sources) ? data.sources : [],
        searchQueries: Array.isArray(data.searchQueries) ? data.searchQueries : [],
        timestamp: Date.now(),
      };
      setChatMessages((prev) => [...prev, avatarMsg]);

      window.requestAnimationFrame(() => {
        if (chatScrollRef.current) {
          chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
        }
      });

      await speakTextWithAvatar(data.reply, {
        browserOnly: chatVoiceMode === 'browser',
        label: 'Type-to-Talk Reply',
        expressionFallback: replyExpr,
        onNotice: setChatError,
      });
    } catch (err: unknown) {
      setChatError(
        err instanceof Error ? err.message : 'Unable to send message to avatar.'
      );
    } finally {
      setIsChatThinking(false);
    }
  };

  // Auto-transcribe uploaded speech audio into timed subtitle cues via Gemini 3.5 Transcribe
  const transcribeAudioForSubtitles = async (
    base64: string,
    mimeType: string,
    durationSec: number,
    cacheKey: string,
    timeline?: PrecomputedAudioTimeline
  ): Promise<SubtitleSchedule | null> => {
    const cached = audioSubtitleCacheRef.current.get(cacheKey);
    if (cached) {
      setUploadedSubtitleSchedule(cached);
      setSubtitleGenError(null);
      if (playbackTimelineRef.current) {
        playbackTimelineRef.current.subtitleSchedule = cached;
      }
      if (latestAudioSourceRef.current) {
        latestAudioSourceRef.current.subtitleSchedule = cached;
      }
      return cached;
    }

    setIsTranscribingSubtitles(true);
    setSubtitleGenError(null);
    try {
      const res = await fetch('/api/transcribe-subtitles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64: base64,
          mimeType,
          durationSec,
          lang: defaultLanguageRef.current,
        }),
      });
      const data = (await res.json()) as {
        cues?: SubtitleCue[];
        fullText?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Failed to transcribe audio for subtitles.');
      }

      let schedule: SubtitleSchedule | null = null;
      if (Array.isArray(data.cues) && data.cues.length > 0) {
        schedule = buildSubtitleScheduleFromCues(data.cues, durationSec);
      } else if (data.fullText && data.fullText.trim()) {
        schedule = buildSubtitleScheduleFromText(
          data.fullText.trim(),
          durationSec,
          timeline
        );
      }

      if (schedule && schedule.cues.length > 0) {
        audioSubtitleCacheRef.current.set(cacheKey, schedule);
        setUploadedSubtitleSchedule(schedule);
        if (playbackTimelineRef.current) {
          playbackTimelineRef.current.subtitleSchedule = schedule;
        }
        if (latestAudioSourceRef.current) {
          latestAudioSourceRef.current.subtitleSchedule = schedule;
          latestAudioSourceRef.current.scriptText = schedule.sourceText;
        }
      } else {
        setUploadedSubtitleSchedule(null);
      }
      return schedule;
    } catch (err: unknown) {
      setSubtitleGenError(
        err instanceof Error ? err.message : 'Unable to generate audio captions.'
      );
      return null;
    } finally {
      setIsTranscribingSubtitles(false);
    }
  };

  // Upload & play custom audio file for lip-sync + auto-subtitles
  const handleAudioFileUpload = async (file: File) => {
    setAudioFileName(file.name);
    if (audioFileUrl) {
      URL.revokeObjectURL(audioFileUrl);
    }
    const url = URL.createObjectURL(file);
    setAudioFileUrl(url);
    const arrayBuffer = await file.arrayBuffer();
    const rawCopy = arrayBuffer.slice(0);
    const base64 = arrayBufferToBase64(rawCopy);
    const mime = file.type || 'audio/mpeg';
    const cacheKey = `${file.name}|${rawCopy.byteLength}`;
    const cachedSub = audioSubtitleCacheRef.current.get(cacheKey) ?? null;

    setUploadedSubtitleSchedule(cachedSub);
    setSubtitleGenError(null);
    latestAudioSourceRef.current = {
      base64,
      mimeType: mime,
      scriptText: cachedSub?.sourceText,
      subtitleSchedule: cachedSub ?? undefined,
      label: file.name,
    };
    setHasExportableAudio(true);

    const { ctx } = await ensureAudioGraph();
    const decoded = await ctx.decodeAudioData(arrayBuffer);
    const timeline = await playAudioBufferWithLipSync(
      decoded,
      undefined,
      'neutral',
      cachedSub
    );

    if (!cachedSub) {
      void transcribeAudioForSubtitles(
        base64,
        mime,
        decoded.duration,
        cacheKey,
        timeline
      );
    }
  };

  const handlePlayUploadedAudio = async () => {
    if (!audioFileUrl) return;
    const res = await fetch(audioFileUrl);
    const buf = await res.arrayBuffer();
    const rawCopy = buf.slice(0);
    const base64 = arrayBufferToBase64(rawCopy);
    const cacheKey = `${audioFileName || 'Audio Track'}|${rawCopy.byteLength}`;
    const existingSub =
      uploadedSubtitleSchedule ?? audioSubtitleCacheRef.current.get(cacheKey) ?? null;

    latestAudioSourceRef.current = {
      base64,
      mimeType: 'audio/mpeg',
      scriptText: existingSub?.sourceText,
      subtitleSchedule: existingSub ?? undefined,
      label: audioFileName || 'Audio Track',
    };
    setHasExportableAudio(true);

    const { ctx } = await ensureAudioGraph();
    const decoded = await ctx.decodeAudioData(buf);
    await playAudioBufferWithLipSync(decoded, undefined, 'neutral', existingSub);
  };

  const handleApplyEditedUploadedSubtitles = (editedText: string) => {
    const src = latestAudioSourceRef.current;
    const dur =
      uploadedSubtitleSchedule?.durationSec ||
      playbackTimelineRef.current?.timeline.duration ||
      5;
    const schedule = buildSubtitleScheduleFromText(
      editedText,
      dur,
      playbackTimelineRef.current?.timeline
    );
    setUploadedSubtitleSchedule(schedule);
    if (src) {
      src.subtitleSchedule = schedule;
      src.scriptText = schedule.sourceText;
    }
    if (playbackTimelineRef.current) {
      playbackTimelineRef.current.subtitleSchedule = schedule;
    }
  };

  const handleDownloadUploadedSrt = () => {
    const schedule =
      uploadedSubtitleSchedule ||
      latestAudioSourceRef.current?.subtitleSchedule ||
      playbackTimelineRef.current?.subtitleSchedule;
    if (!schedule || schedule.cues.length === 0) return;
    const srt = buildSrtFromSchedule(schedule);
    const blob = new Blob([srt], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(audioFileName || 'voxframe-captions').replace(/\.[^.]+$/, '')}.srt`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const computeMouthRoiNorm = () => {
    const l = landmarksRef.current;
    const minX = Math.max(0, (l.mouthLeft.x - 45) / 1000);
    const maxX = Math.min(1, (l.mouthRight.x + 45) / 1000);
    const minY = Math.max(0, (l.upperLip.y - 30) / 1000);
    const maxY = Math.min(1, (l.lowerLip.y + 45) / 1000);
    return {
      x: minX,
      y: minY,
      w: Math.max(0.14, maxX - minX),
      h: Math.max(0.1, maxY - minY),
    };
  };

  // Deterministic 25fps CFR + 16kHz Mono + Frame-Aligned Overlapping Segment Export + Sync Check
  const handleExportSynced25fpsMp4 = async () => {
    const prepared = bufferRef.current;
    if (!prepared) {
      setSyncExportError('Portrait buffer is not ready yet.');
      return;
    }

    let audioSrc = latestAudioSourceRef.current;
    if (!audioSrc && audioMode === 'tts' && ttsText.trim()) {
      await handleSpeakTts();
      audioSrc = latestAudioSourceRef.current;
    }

    if (!audioSrc) {
      setSyncExportError(
        'Please upload an audio file or generate AI Script voice first before exporting 25fps synced MP4.'
      );
      return;
    }

    setIsSyncExporting(true);
    setSyncExportError(null);
    setSyncExportProgress('Converting audio to 16kHz mono WAV...');

    try {
      let exportAudioBase64 = audioSrc.base64;
      let exportAudioMime = audioSrc.mimeType;

      if (!isNeutralTimbre(voiceTimbreRef.current)) {
        setSyncExportProgress('Applying voice timbre & EQ effects...');
        const { ctx } = await ensureAudioGraph();
        const rawBuf = base64ToArrayBuffer(audioSrc.base64);
        const decoded = await ctx.decodeAudioData(rawBuf.slice(0));
        const processed = await applyTimbreToAudioBuffer(
          decoded,
          voiceTimbreRef.current
        );
        const wavBuf = encodeAudioBufferToWav(processed);
        exportAudioBase64 = arrayBufferToBase64(wavBuf);
        exportAudioMime = 'audio/wav';
      }

      const prepRes = await fetch('/api/sync-export/prepare-audio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64: exportAudioBase64,
          mimeType: exportAudioMime,
        }),
      });
      const prepData = await prepRes.json();
      if (!prepRes.ok) {
        throw new Error(prepData.error || 'Failed to prepare 16kHz mono audio.');
      }

      const {
        jobId,
        audio16kWavBase64,
        sampleRate,
        durationSec,
        targetFrames,
      } = prepData as {
        jobId: string;
        audio16kWavBase64: string;
        sampleRate: number;
        durationSec: number;
        targetFrames: number;
      };

      const wavBuf = base64ToArrayBuffer(audio16kWavBase64);
      const parsed = parsePcm16Wav(wavBuf);

      setSyncExportProgress(
        `Planning ${targetFrames} frames @ ${EXPORT_FPS}fps (round(${durationSec.toFixed(2)}s × 25))...`
      );

      const exportSpokenText = audioSrc.scriptText?.trim()
        ? stripEmotionTags(audioSrc.scriptText) || audioSrc.scriptText
        : undefined;
      const { segments, frames: visemeFrames } = computeSegmentedVisemeTrack({
        pcm16k: parsed.samples,
        sampleRate: parsed.sampleRate || sampleRate,
        durationSec,
        totalFrames: targetFrames,
        fps: EXPORT_FPS,
        visualLeadFrames: visualLeadFramesRef.current,
        sensitivity: sensitivityRef.current,
        smoothing: smoothingRef.current,
        scriptText: exportSpokenText,
        segmentFrames,
        overlapFrames,
      });

      const offCanvas = document.createElement('canvas');
      offCanvas.width = CANVAS_SIZE;
      offCanvas.height = CANVAS_SIZE;
      const offCtx = offCanvas.getContext('2d');
      if (!offCtx) {
        throw new Error('Could not initialize offscreen 2D canvas for export.');
      }

      const exportExpressionSchedule =
        autoExpressionRef.current && audioSrc.scriptText?.trim()
          ? buildExpressionSchedule(audioSrc.scriptText)
          : null;
      const exportSubtitleSchedule =
        subtitlesEnabledRef.current
          ? audioSrc.subtitleSchedule ||
            (exportSpokenText
              ? buildSubtitleScheduleFromText(exportSpokenText, durationSec)
              : null)
          : null;
      let lastExportVocalSec = 0;
      let lastExportExprChangeSec = -10;
      let exportAutoExpr: AvatarExpression = 'neutral';
      const exportOcularSmoother = new OcularSmoother();
      const exportOcularScratch = createEmptyOcularFrameState();
      const exportGestureSchedule =
        gesturesEnabledRef.current && exportSpokenText
          ? buildGestureSchedule(exportSpokenText)
          : null;
      const exportSmoothGesture: GesturePoseState = {
        intent: 'neutral',
        label: 'Conversational · Natural Sway',
        leanX: 0,
        leanY: 0,
        tiltRad: 0,
        poseScale: 1,
        leftShoulderLift: 0,
        rightShoulderLift: 0,
        leftArmAngle: 0,
        rightArmAngle: 0,
        handWavePhase: 0,
        browLift: 0,
      };

      for (const seg of segments) {
        setSyncExportProgress(
          `Rendering segment ${seg.segmentIndex + 1}/${segments.length} (frames ${seg.coreStart}..${seg.coreEnd - 1}, window ${seg.winStart}..${seg.winEnd - 1})...`
        );
        const framesBase64: string[] = [];
        for (let k = seg.coreStart; k < seg.coreEnd; k++) {
          const v = visemeFrames[k];
          const frameTimeSec = k / EXPORT_FPS;
          const progress01 = k / Math.max(1, targetFrames);
          if (v.openness >= 0.06 || v.volumeDb >= -44) {
            lastExportVocalSec = frameTimeSec;
          }
          if (!exportExpressionSchedule && autoExpressionRef.current) {
            const candidate = inferAcousticExpression({
              openness: v.openness,
              volumeDb: v.volumeDb,
              peakHz: v.peakHz,
              speechRate: v.speechRate,
              silenceDurationSec: Math.max(0, frameTimeSec - lastExportVocalSec),
            });
            const holdSec = candidate === 'neutral' ? 0.22 : 0.48;
            if (
              candidate !== exportAutoExpr &&
              frameTimeSec - lastExportExprChangeSec > holdSec
            ) {
              exportAutoExpr = candidate;
              lastExportExprChangeSec = frameTimeSec;
            }
          }
          const frameExpression = exportExpressionSchedule
            ? sampleExpressionFromSchedule(exportExpressionSchedule, progress01)
            : autoExpressionRef.current
              ? exportAutoExpr
              : avatarExpressionRef.current;
          const hb = heartbeatEnabledRef.current
            ? computeHeartbeatState(
                frameTimeSec,
                heartbeatBpmRef.current,
                v.openness
              )
            : null;

          let frameGesture: GesturePoseState | null = null;
          if (gesturesEnabledRef.current) {
            const targetG = manualGestureOverrideRef.current
              ? sampleLiveGesturePose(
                  v.openness,
                  v.spread,
                  v.roundness,
                  v.peakHz,
                  frameTimeSec,
                  gestureIntensityRef.current,
                  manualGestureOverrideRef.current
                )
              : exportGestureSchedule
                ? sampleGesturePoseFromSchedule(
                    exportGestureSchedule,
                    progress01,
                    v.openness,
                    frameTimeSec,
                    gestureIntensityRef.current
                  )
                : sampleLiveGesturePose(
                    v.openness,
                    v.spread,
                    v.roundness,
                    v.peakHz,
                    frameTimeSec,
                    gestureIntensityRef.current
                  );
            exportSmoothGesture.intent = targetG.intent;
            exportSmoothGesture.label = targetG.label;
            exportSmoothGesture.leanX += (targetG.leanX - exportSmoothGesture.leanX) * 0.34;
            exportSmoothGesture.leanY += (targetG.leanY - exportSmoothGesture.leanY) * 0.34;
            exportSmoothGesture.tiltRad += (targetG.tiltRad - exportSmoothGesture.tiltRad) * 0.34;
            exportSmoothGesture.poseScale +=
              (targetG.poseScale - exportSmoothGesture.poseScale) * 0.34;
            exportSmoothGesture.leftShoulderLift +=
              (targetG.leftShoulderLift - exportSmoothGesture.leftShoulderLift) * 0.34;
            exportSmoothGesture.rightShoulderLift +=
              (targetG.rightShoulderLift - exportSmoothGesture.rightShoulderLift) * 0.34;
            exportSmoothGesture.leftArmAngle +=
              (targetG.leftArmAngle - exportSmoothGesture.leftArmAngle) * 0.34;
            exportSmoothGesture.rightArmAngle +=
              (targetG.rightArmAngle - exportSmoothGesture.rightArmAngle) * 0.34;
            exportSmoothGesture.handWavePhase +=
              (targetG.handWavePhase - exportSmoothGesture.handWavePhase) * 0.58;
            exportSmoothGesture.browLift +=
              (targetG.browLift - exportSmoothGesture.browLift) * 0.34;
            const eLw = targetG.leftWristDelta ?? { x: 0, y: 0 };
            const eRw = targetG.rightWristDelta ?? { x: 0, y: 0 };
            const curELw = exportSmoothGesture.leftWristDelta ?? { x: 0, y: 0 };
            const curERw = exportSmoothGesture.rightWristDelta ?? { x: 0, y: 0 };
            exportSmoothGesture.leftWristDelta = {
              x: curELw.x + (eLw.x - curELw.x) * 0.34,
              y: curELw.y + (eLw.y - curELw.y) * 0.34,
            };
            exportSmoothGesture.rightWristDelta = {
              x: curERw.x + (eRw.x - curERw.x) * 0.34,
              y: curERw.y + (eRw.y - curERw.y) * 0.34,
            };
            exportSmoothGesture.leftHandPose = targetG.leftHandPose;
            exportSmoothGesture.rightHandPose = targetG.rightHandPose;
            exportSmoothGesture.leftFingerCurls = targetG.leftFingerCurls;
            exportSmoothGesture.rightFingerCurls = targetG.rightFingerCurls;
            exportSmoothGesture.leftHandInFront = targetG.leftHandInFront;
            exportSmoothGesture.rightHandInFront = targetG.rightHandInFront;
            exportSmoothGesture.countDigit = targetG.countDigit;
            frameGesture = { ...exportSmoothGesture };
          }

          const subLine = exportSubtitleSchedule
            ? sampleSubtitleAt(exportSubtitleSchedule, frameTimeSec)
            : '';

          const exportPauseMs = Math.max(0, (frameTimeSec - lastExportVocalSec) * 1000);
          const frameOcular = exportOcularSmoother.update(
            computeOcularTargetsInto(
              {
                timeSec: frameTimeSec,
                expression: frameExpression,
                gesture: frameGesture,
                openness: v.openness,
                volumeDb: v.volumeDb,
                peakHz: v.peakHz,
                speechRate: v.speechRate,
                spokenText: subLine,
                pauseMs: exportPauseMs,
                isLive: true,
                eyebrowRaise: eyebrowRaiseRef.current,
                browLidCoupling: browLidCouplingRef.current,
                browSensitivity:
                  landmarksRef.current.eyebrowConfig?.deformationSensitivity ?? 1.0,
              },
              exportOcularScratch
            ),
            60 / EXPORT_FPS,
            false,
            emotionTransitionMsRef.current
          );

          renderLipSyncFrame({
            ctx: offCtx,
            sourceCanvas: prepared.buffer,
            sourcePixels: prepared.pixels,
            width: CANVAS_SIZE,
            height: CANVAS_SIZE,
            landmarks: landmarksRef.current,
            mouthStyle: mouthStyleRef.current,
            openness: v.openness,
            spread: v.spread,
            roundness: v.roundness,
            tongueLift: v.tongueLift,
            tongueCurl: v.tongueCurl,
            tongueBlade: v.tongueBlade,
            tongueProtrusion: v.tongueProtrusion,
            lipPress: v.lipPress,
            labiodental: v.labiodental,
            speechRate: v.speechRate,
            timeSec: frameTimeSec,
            isLive: true,
            eyelidColorLeft: prepared.eyelidColorLeft,
            eyelidColorRight: prepared.eyelidColorRight,
            skinLuminance: prepared.skinLuminance,
            heartbeat: hb,
            heartbeatIntensity: heartbeatEnabledRef.current ? 1 : 0,
            gesture: frameGesture,
            armRig: prepared.armRig,
            expression: frameExpression,
            ocular: frameOcular,
            eyebrowRaise: eyebrowRaiseRef.current,
            browLidCoupling: browLidCouplingRef.current,
            avatarScale: avatarScaleRef.current,
            avatarOffsetY: avatarOffsetYRef.current,
            backdropMode: backdropModeRef.current,
            teethBalance: teethBalanceRef.current,
            teethGap: teethGapRef.current,
            dentalConfig: dentalConfigRef.current,
            mouthExpressiveConfig: mouthExpressiveConfigRef.current,
            mouthResponse: mouthResponseRef.current,
            mouthDamping: mouthDampingRef.current,
            vfxMode: vfxModeRef.current,
            bodyRig: bodyRigRef.current,
            bodySegCache: bodySegCacheRef.current,
            externalMotionDrive: externalDriveFrameRef.current,
            showBodySkeletonOverlay: showBodySkeletonRef.current,
            isPrecomputedTimeline: true,
            editingAnchors: false,
            bodyMotion: bodyMotionEnabledRef.current
              ? {
                  enabled: true,
                  mode: bodyMotionModeRef.current,
                  intensity: bodyMotionIntensityRef.current,
                }
              : null,
          });
          if (subtitlesEnabledRef.current && subLine) {
            drawCanvasSubtitles(
              offCtx,
              CANVAS_SIZE,
              CANVAS_SIZE,
              subLine,
              subtitleStyleRef.current,
              34
            );
          }
          framesBase64.push(offCanvas.toDataURL('image/jpeg', 0.9));
        }

        const segRes = await fetch('/api/sync-export/segment', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jobId,
            coreStart: seg.coreStart,
            coreEnd: seg.coreEnd,
            framesBase64,
          }),
        });
        const segData = await segRes.json();
        if (!segRes.ok) {
          throw new Error(segData.error || `Failed uploading segment ${seg.segmentIndex + 1}.`);
        }

        await new Promise((resolve) => setTimeout(resolve, 0));
      }

      setSyncExportProgress(
        `Muxing ${targetFrames} frames @ 25fps CFR (offset ${audioOffsetSec >= 0 ? '+' : ''}${audioOffsetSec.toFixed(2)}s) & running Sync check...`
      );

      const finRes = await fetch('/api/sync-export/finalize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jobId,
          targetFrames,
          audioOffsetSec,
          mouthRoi: computeMouthRoiNorm(),
        }),
      });
      const finData = await finRes.json();
      if (!finRes.ok) {
        throw new Error(finData.error || 'Failed to finalize 25fps MP4.');
      }

      setSyncExportResult({
        jobId,
        videoUrl: finData.videoUrl,
        durationSec,
        totalFrames: targetFrames,
        segmentCount: segments.length,
        syncReport: finData.syncReport,
      });
    } catch (err: unknown) {
      setSyncExportError(
        err instanceof Error ? err.message : 'Deterministic 25fps export failed.'
      );
    } finally {
      setIsSyncExporting(false);
      setSyncExportProgress(null);
    }
  };

  // Re-mux an already-rendered 25fps frame sequence with a new audioOffsetSec without re-rendering
  const handleReMuxWithOffset = async () => {
    if (!syncExportResult) return;
    setIsSyncExporting(true);
    setSyncExportError(null);
    setSyncExportProgress(
      `Re-muxing 25fps CFR MP4 with audio offset ${audioOffsetSec >= 0 ? '+' : ''}${audioOffsetSec.toFixed(2)}s...`
    );
    try {
      const res = await fetch('/api/sync-export/finalize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jobId: syncExportResult.jobId,
          targetFrames: syncExportResult.totalFrames,
          audioOffsetSec,
          mouthRoi: computeMouthRoiNorm(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to re-mux video with offset.');
      }
      setSyncExportResult((prev) =>
        prev
          ? {
              ...prev,
              videoUrl: data.videoUrl,
              syncReport: data.syncReport,
            }
          : null
      );
    } catch (err: unknown) {
      setSyncExportError(
        err instanceof Error ? err.message : 'Re-mux failed.'
      );
    } finally {
      setIsSyncExporting(false);
      setSyncExportProgress(null);
    }
  };

  // Re-run Sync Check on the current exported MP4
  const handleRunSyncCheck = async () => {
    if (!syncExportResult) return;
    setIsCheckingSync(true);
    setSyncExportError(null);
    try {
      const res = await fetch('/api/sync-export/check-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jobId: syncExportResult.jobId }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Sync check failed.');
      }
      setSyncExportResult((prev) =>
        prev ? { ...prev, syncReport: data.syncReport } : null
      );
    } catch (err: unknown) {
      setSyncExportError(
        err instanceof Error ? err.message : 'Sync check failed.'
      );
    } finally {
      setIsCheckingSync(false);
    }
  };

  // Record canvas + audio stream to WebM
  const startRecording = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const { ctx, recordDest } = await ensureAudioGraph();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    if (!isLiveRef.current) {
      await handleToggleLiveVideo();
    } else if (
      audioModeRef.current === 'microphone' &&
      (!micStreamRef.current ||
        !micStreamRef.current.getAudioTracks().some((t) => t.readyState === 'live'))
    ) {
      await startMicrophone();
    }

    const canvasStream = canvas.captureStream(60);
    const combined = new MediaStream([
      ...canvasStream.getVideoTracks(),
      ...recordDest.stream.getAudioTracks(),
    ]);

    const mimeCandidates = [
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm',
    ];
    const mimeType =
      mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';

    recordedChunksRef.current = [];
    const recorder = new MediaRecorder(
      combined,
      mimeType
        ? { mimeType, videoBitsPerSecond: 5000000, audioBitsPerSecond: 128000 }
        : { videoBitsPerSecond: 5000000, audioBitsPerSecond: 128000 }
    );

    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) {
        recordedChunksRef.current.push(e.data);
      }
    };

    recorder.onstop = () => {
      const blob = new Blob(recordedChunksRef.current, {
        type: mimeType || 'video/webm',
      });
      if (recordedClipUrl) {
        URL.revokeObjectURL(recordedClipUrl);
      }
      const url = URL.createObjectURL(blob);
      setRecordedClipUrl(url);
      setIsRecording(false);
    };

    mediaRecorderRef.current = recorder;
    setRecordingSec(0);
    setIsRecording(true);
    recorder.start(250);
  };

  const stopRecording = () => {
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== 'inactive'
    ) {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  };

  const handleDownloadFile = async (url: string, filename: string) => {
    try {
      const res = await fetch(url);
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
    } catch {
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.target = '_blank';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
  };

  const cleanupPipStream = useCallback(() => {
    if (pipStreamRef.current) {
      pipStreamRef.current.getTracks().forEach((t) => t.stop());
      pipStreamRef.current = null;
    }
    pipVideoTrackRef.current = null;
    if (pipVideoRef.current) {
      pipVideoRef.current.srcObject = null;
    }
  }, []);

  // Picture-in-Picture pop-out for Google Meet tab/window sharing
  const handleTogglePip = async () => {
    const videoEl = pipVideoRef.current;
    const canvas = canvasRef.current;
    if (!videoEl || !canvas) return;

    if (document.pictureInPictureElement) {
      await document.exitPictureInPicture();
      cleanupPipStream();
      isPipActiveRef.current = false;
      setIsPipActive(false);
      syncBackgroundLoopRef.current?.();
      return;
    }

    const shouldStartLive = !isLiveRef.current;
    if (shouldStartLive) {
      isLiveRef.current = true;
      setIsLive(true);
    }

    try {
      cleanupPipStream();
      let stream: MediaStream;
      try {
        stream = canvas.captureStream(60);
      } catch {
        stream = canvas.captureStream(30);
      }
      const videoTrack =
        (stream.getVideoTracks()[0] as (MediaStreamTrack & { requestFrame?: () => void }) | undefined) ??
        null;
      if (videoTrack && 'contentHint' in videoTrack) {
        try {
          videoTrack.contentHint = 'motion';
        } catch {
          // Ignore if read-only on current browser
        }
      }
      pipStreamRef.current = stream;
      pipVideoTrackRef.current = videoTrack;

      videoEl.autoplay = true;
      videoEl.muted = true;
      videoEl.playsInline = true;
      videoEl.playbackRate = 1.0;
      videoEl.srcObject = stream;

      try {
        videoTrack?.requestFrame?.();
      } catch {
        // Ignore if unsupported
      }

      if (videoEl.readyState < 1) {
        await new Promise<void>((resolve) => {
          let settled = false;
          const finish = () => {
            if (settled) return;
            settled = true;
            videoEl.removeEventListener('loadedmetadata', finish);
            window.clearTimeout(timer);
            resolve();
          };
          const timer = window.setTimeout(finish, 400);
          videoEl.addEventListener('loadedmetadata', finish);
          try {
            videoTrack?.requestFrame?.();
          } catch {
            // Ignore
          }
        });
      }

      await videoEl.play();
      await videoEl.requestPictureInPicture();

      isPipActiveRef.current = true;
      setIsPipActive(true);
      syncBackgroundLoopRef.current?.();

      videoEl.onleavepictureinpicture = () => {
        cleanupPipStream();
        isPipActiveRef.current = false;
        setIsPipActive(false);
        syncBackgroundLoopRef.current?.();
      };

      if (shouldStartLive) {
        void ensureAudioGraph().then(() => {
          if (audioModeRef.current === 'microphone' && isLiveRef.current) {
            return startMicrophone();
          }
        });
      }
    } catch (err) {
      console.error('PiP error:', err);
      cleanupPipStream();
      isPipActiveRef.current = false;
      setIsPipActive(false);
      syncBackgroundLoopRef.current?.();
    }
  };

  // Clamp pan offset within zoomed image boundaries
  const clampPan = useCallback(
    (panX: number, panY: number, zoom: number) => {
      if (zoom <= 1) return { x: 0, y: 0 };
      const size = stageViewportRef.current?.clientWidth || 560;
      const maxPan = ((zoom - 1) * size) / 2;
      return {
        x: Math.max(-maxPan, Math.min(maxPan, panX)),
        y: Math.max(-maxPan, Math.min(maxPan, panY)),
      };
    },
    []
  );

  const updateAnchorZoom = useCallback(
    (nextZoom: number, focusPoint?: { x: number; y: number }) => {
      const clampedZoom = Math.max(1, Math.min(4, Number(nextZoom.toFixed(2))));
      setAnchorZoom(clampedZoom);
      if (clampedZoom <= 1) {
        setAnchorPan({ x: 0, y: 0 });
        return;
      }
      const size = stageViewportRef.current?.clientWidth || 560;
      if (focusPoint) {
        const targetPanX = -clampedZoom * ((focusPoint.x - 500) / 1000) * size;
        const targetPanY = -clampedZoom * ((focusPoint.y - 500) / 1000) * size;
        setAnchorPan(clampPan(targetPanX, targetPanY, clampedZoom));
      } else {
        setAnchorPan((prev) => clampPan(prev.x, prev.y, clampedZoom));
      }
    },
    [clampPan]
  );

  const stopAllPerformances = () => {
    setIsLive(false);
    stopGeneratedAudioPlayback();
    stopLiveAudioCall();
    stopMicrophone();
  };

  const handleToggleEditingAnchors = () => {
    setEditingAnchors((prev) => {
      const next = !prev;
      setAnchorEditTarget('face');
      setPlacingEyeStep('idle');
      if (!next) {
        setAnchorFullscreen(false);
        setAnchorZoom(1);
        setAnchorPan({ x: 0, y: 0 });
      }
      return next;
    });
  };

  const handleStartPlaceEyes = () => {
    setEditingAnchors(true);
    setAnchorEditTarget('face');
    setAnchorNudgeTarget('eyes');
    setPlacingEyeStep((prev) => (prev === 'idle' ? 'left' : 'idle'));
  };

  const handleStartPlaceLeftEye = () => {
    setEditingAnchors(true);
    setAnchorEditTarget('face');
    setAnchorNudgeTarget('eyes');
    setPlacingEyeStep('left');
  };

  const handleStartPlaceRightEye = () => {
    setEditingAnchors(true);
    setAnchorEditTarget('face');
    setAnchorNudgeTarget('eyes');
    setPlacingEyeStep('right');
  };

  const handleResetBodyRigToFace = useCallback(() => {
    setBodyRig(buildDefaultBodyRigFromFace(landmarksRef.current));
  }, []);

  const handlePlaceEyeClick = useCallback(
    (side: 'left' | 'right', pt: { x: number; y: number }) => {
      setLandmarks((prev) => {
        const updated = placeEyeAnchor(prev, side, pt, DEFAULT_EYE_RADIUS_NORM);
        landmarksRef.current = updated;
        return updated;
      });
      if (side === 'left') {
        setPlacingEyeStep('right');
      } else {
        setPlacingEyeStep('idle');
      }
    },
    []
  );

  const handleToggleAnchorFullscreen = useCallback(() => {
    const prevWidth = stageViewportRef.current?.clientWidth || 560;
    setAnchorFullscreen((prev) => !prev);
    requestAnimationFrame(() => {
      const nextWidth = stageViewportRef.current?.clientWidth || prevWidth;
      if (nextWidth > 0 && prevWidth > 0 && Math.abs(nextWidth - prevWidth) > 4) {
        const ratio = nextWidth / prevWidth;
        setAnchorPan((p) => clampPan(p.x * ratio, p.y * ratio, anchorZoom));
      } else {
        setAnchorPan((p) => clampPan(p.x, p.y, anchorZoom));
      }
    });
  }, [anchorZoom, clampPan]);

  const handleOpenFullscreenAnchorEditor = () => {
    const prevWidth = stageViewportRef.current?.clientWidth || 560;
    setAnchorEditTarget('face');
    setEditingAnchors(true);
    setAnchorFullscreen(true);
    requestAnimationFrame(() => {
      const nextWidth = stageViewportRef.current?.clientWidth || prevWidth;
      if (nextWidth > 0 && prevWidth > 0 && Math.abs(nextWidth - prevWidth) > 4) {
        const ratio = nextWidth / prevWidth;
        setAnchorPan((p) => clampPan(p.x * ratio, p.y * ratio, anchorZoom));
      }
    });
  };

  const handleFocusMouthZoom = () => {
    const mouthCenterX = (landmarks.mouthLeft.x + landmarks.mouthRight.x) / 2;
    const mouthCenterY = (landmarks.upperLip.y + landmarks.lowerLip.y) / 2;
    updateAnchorZoom(2.6, { x: mouthCenterX, y: mouthCenterY });
  };

  const handleFocusEyesZoom = () => {
    const eyesCenterX = (landmarks.leftEye.x + landmarks.rightEye.x) / 2;
    const eyesCenterY = (landmarks.leftEye.y + landmarks.rightEye.y) / 2;
    updateAnchorZoom(2.6, { x: eyesCenterX, y: eyesCenterY });
  };

  const handleScaleMouth = useCallback(
    (factor: number) => {
      setLandmarks((prev) => {
        const next = scaleMouthAnchors(prev, factor, syncJawWithMouth);
        landmarksRef.current = next;
        standbyOcularVersionRef.current += 1;
        return next;
      });
    },
    [syncJawWithMouth]
  );

  const handleNudgeSelectedAnchors = useCallback(
    (dx: number, dy: number) => {
      if (selectedAnchorKey) {
        setLandmarks((prev) => {
          const curPt = (prev as Record<string, any>)[selectedAnchorKey];
          if (!curPt || typeof curPt.x !== 'number') return prev;
          const next = cloneLandmarks(prev);
          const newX = Math.max(10, Math.min(990, Math.round((curPt.x + dx) * 10) / 10));
          const newY = Math.max(10, Math.min(990, Math.round((curPt.y + dy) * 10) / 10));
          (next as Record<string, any>)[selectedAnchorKey] = { x: newX, y: newY };

          if (['mouthLeft', 'mouthRight', 'upperLip', 'lowerLip'].includes(selectedAnchorKey)) {
            delete next.innerCornerLeft;
            delete next.innerCornerRight;
            delete next.upperInnerLip;
            delete next.lowerInnerLip;
            delete next.mouthOpenCenter;
            if (!showDetailedLipAnchors) {
              delete next.upperLipLeft;
              delete next.upperLipRight;
              delete next.lowerLipLeft;
              delete next.lowerLipRight;
            }
          } else if (selectedAnchorKey === 'leftEye' || selectedAnchorKey === 'rightEye') {
            const side = selectedAnchorKey === 'leftEye' ? 'left' : 'right';
            const curR = getEyeNormalizedRadius(prev, side);
            syncEyeCircleSubAnchors(next, side, { x: newX, y: newY }, curR);
          } else if (selectedAnchorKey === 'leftBrow') {
            const fullCur = resolveFullLandmarks(prev);
            const shiftBrow = (src: Point2D): Point2D => ({
              x: Math.max(10, Math.min(990, Math.round((src.x + dx) * 100) / 100)),
              y: Math.max(10, Math.min(990, Math.round((src.y + dy) * 100) / 100)),
            });
            if (next.leftBrowPeak) next.leftBrowPeak = shiftBrow(fullCur.leftBrowPeak);
            if (next.leftBrowInner) next.leftBrowInner = shiftBrow(fullCur.leftBrowInner);
            if (next.leftBrowTail) next.leftBrowTail = shiftBrow(fullCur.leftBrowTail);
          } else if (selectedAnchorKey === 'rightBrow') {
            const fullCur = resolveFullLandmarks(prev);
            const shiftBrow = (src: Point2D): Point2D => ({
              x: Math.max(10, Math.min(990, Math.round((src.x + dx) * 100) / 100)),
              y: Math.max(10, Math.min(990, Math.round((src.y + dy) * 100) / 100)),
            });
            if (next.rightBrowPeak) next.rightBrowPeak = shiftBrow(fullCur.rightBrowPeak);
            if (next.rightBrowInner) next.rightBrowInner = shiftBrow(fullCur.rightBrowInner);
            if (next.rightBrowTail) next.rightBrowTail = shiftBrow(fullCur.rightBrowTail);
          }
          landmarksRef.current = next;
          standbyOcularVersionRef.current += 1;
          return next;
        });
        return;
      }

      setLandmarks((prev) => {
        if (anchorOrganTab === 'mouth' || anchorNudgeTarget === 'mouth') {
          return translateMouthAnchors(prev, dx, dy, syncJawWithMouth);
        }
        if (anchorOrganTab === 'chin') {
          const next = cloneLandmarks(prev);
          next.chinBottom = {
            x: Math.max(10, Math.min(990, Math.round((prev.chinBottom.x + dx) * 10) / 10)),
            y: Math.max(10, Math.min(990, Math.round((prev.chinBottom.y + dy) * 10) / 10)),
          };
          landmarksRef.current = next;
          standbyOcularVersionRef.current += 1;
          return next;
        }
        if (anchorOrganTab === 'glasses' || anchorNudgeTarget === 'glasses') {
          const cur = getGlassesConfig(prev);
          const next = cloneLandmarks(prev);
          next.glassesConfig = clampGlassesConfig(
            {
              ...cur,
              enabled: true,
              left: { ...cur.left, cx: cur.left.cx + dx, cy: cur.left.cy + dy },
              right: { ...cur.right, cx: cur.right.cx + dx, cy: cur.right.cy + dy },
            },
            next
          );
          landmarksRef.current = next;
          standbyOcularVersionRef.current += 1;
          return next;
        }
        const eyeTarget =
          anchorNudgeTarget === 'leftEye'
            ? 'left'
            : anchorNudgeTarget === 'rightEye'
              ? 'right'
              : 'both';
        return translateEyeAnchors(prev, dx, dy, eyeTarget, syncBrowWithEyes);
      });
    },
    [
      selectedAnchorKey,
      anchorOrganTab,
      anchorNudgeTarget,
      syncJawWithMouth,
      syncBrowWithEyes,
      showDetailedLipAnchors,
    ]
  );

  const handleScaleEyes = useCallback(
    (factor: number) => {
      setLandmarks((prev) => {
        if (anchorNudgeTarget === 'glasses') {
          const cur = getGlassesConfig(prev);
          const next = cloneLandmarks(prev);
          next.glassesConfig = clampGlassesConfig(
            {
              ...cur,
              enabled: true,
              left: {
                ...cur.left,
                rx: Math.max(15, Math.min(240, Math.round(cur.left.rx * factor))),
                ry: Math.max(12, Math.min(200, Math.round(cur.left.ry * factor))),
              },
              right: {
                ...cur.right,
                rx: Math.max(15, Math.min(240, Math.round(cur.right.rx * factor))),
                ry: Math.max(12, Math.min(200, Math.round(cur.right.ry * factor))),
              },
            },
            next
          );
          landmarksRef.current = next;
          standbyOcularVersionRef.current += 1;
          return next;
        }
        const eyeTarget =
          anchorNudgeTarget === 'leftEye'
            ? 'left'
            : anchorNudgeTarget === 'rightEye'
              ? 'right'
              : 'both';
        return scaleEyeAnchors(prev, factor, eyeTarget);
      });
    },
    [anchorNudgeTarget]
  );

  const handleScaleIris = useCallback(
    (factor: number) => {
      setLandmarks((prev) => {
        const eyeTarget =
          anchorNudgeTarget === 'leftEye'
            ? 'left'
            : anchorNudgeTarget === 'rightEye'
              ? 'right'
              : 'both';
        return scaleIrisAnchors(prev, factor, eyeTarget);
      });
    },
    [anchorNudgeTarget]
  );

  const handleSetIrisScale = useCallback(
    (nextScale: number, side: 'both' | 'left' | 'right' = 'both') => {
      previewEyeInEditorRef.current = true;
      setPreviewEyeInEditor(true);
      setLandmarks((prev) => {
        const effSide = prev.syncBothEyes !== false ? 'both' : side;
        const next = setIrisScaleAnchors(prev, nextScale, effSide);
        landmarksRef.current = next;
        standbyOcularVersionRef.current += 1;
        return next;
      });
    },
    []
  );

  const handleUpdateEyeCustomConfig = useCallback(
    (
      updater: (prev: EyeCustomConfig) => EyeCustomConfig,
      side: 'both' | 'left' | 'right' = 'both'
    ) => {
      previewEyeInEditorRef.current = true;
      setPreviewEyeInEditor(true);
      setLandmarks((prev) => {
        const next = cloneLandmarks(prev);
        const effSide = next.syncBothEyes !== false ? 'both' : side;
        if (effSide === 'both') {
          const refSide: 'left' | 'right' = side === 'right' ? 'right' : 'left';
          const updated = clampEyeCustomConfig(updater(getEyeCustomConfig(next, refSide)));
          const leftCur = getEyeCustomConfig(next, 'left');
          const rightCur = getEyeCustomConfig(next, 'right');
          next.leftEyeConfig =
            refSide === 'left'
              ? updated
              : clampEyeCustomConfig({
                  ...updated,
                  mask: { ...updated.mask },
                  ...(updated.lashConfig ? { lashConfig: { ...updated.lashConfig } } : {}),
                  pupilOffsetX: leftCur.pupilOffsetX,
                  pupilOffsetY: updated.pupilOffsetY,
                });
          next.rightEyeConfig =
            refSide === 'right'
              ? updated
              : clampEyeCustomConfig({
                  ...updated,
                  mask: { ...updated.mask },
                  ...(updated.lashConfig ? { lashConfig: { ...updated.lashConfig } } : {}),
                  pupilOffsetX: rightCur.pupilOffsetX,
                  pupilOffsetY: updated.pupilOffsetY,
                });
        } else if (effSide === 'left') {
          next.leftEyeConfig = clampEyeCustomConfig(updater(getEyeCustomConfig(next, 'left')));
        } else if (effSide === 'right') {
          next.rightEyeConfig = clampEyeCustomConfig(updater(getEyeCustomConfig(next, 'right')));
        }
        landmarksRef.current = next;
        standbyOcularVersionRef.current += 1;
        return next;
      });
    },
    []
  );

  const handleToggleSyncBothEyes = useCallback(
    (nextSync: boolean, sourceSide: 'left' | 'right' = 'left') => {
      previewEyeInEditorRef.current = true;
      setPreviewEyeInEditor(true);
      if (nextSync) {
        setIrisScaleTarget('both');
        setLandmarks((prev) => {
          const next = syncEyeConfigsConsistent(prev, sourceSide, pupilSymmetry);
          landmarksRef.current = next;
          standbyOcularVersionRef.current += 1;
          return next;
        });
      } else {
        setLandmarks((prev) => {
          const next = cloneLandmarks(prev);
          next.syncBothEyes = false;
          landmarksRef.current = next;
          standbyOcularVersionRef.current += 1;
          return next;
        });
      }
    },
    [pupilSymmetry]
  );

  const handleUpdateEyeMaskShape = useCallback(
    (patch: Partial<EyeMaskShape>, side: 'both' | 'left' | 'right' = 'both') => {
      handleUpdateEyeCustomConfig(
        (cur) => ({
          ...cur,
          maskPreset: 'custom',
          mask: { ...cur.mask, ...patch },
        }),
        side
      );
    },
    [handleUpdateEyeCustomConfig]
  );

  const handleApplyEyeMaskPreset = useCallback(
    (preset: Exclude<EyeMaskPreset, 'custom'>, side: 'both' | 'left' | 'right' = 'both') => {
      handleUpdateEyeCustomConfig(
        (cur) => ({
          ...cur,
          maskPreset: preset,
          mask: { ...EYE_MASK_PRESETS[preset] },
        }),
        side
      );
    },
    [handleUpdateEyeCustomConfig]
  );

  const handleUpdateSymmetricPupilPosition = useCallback(
    (sourceSide: 'left' | 'right', offsetX: number, offsetY: number) => {
      previewEyeInEditorRef.current = true;
      setPreviewEyeInEditor(true);
      setLandmarks((prev) => {
        const next = applySymmetricPupilPosition(
          prev,
          sourceSide,
          offsetX,
          offsetY,
          pupilSymmetry
        );
        landmarksRef.current = next;
        return next;
      });
    },
    [pupilSymmetry]
  );

  const handleChangePupilSymmetry = useCallback(
    (nextMode: PupilSymmetryMode, referenceSide: 'left' | 'right' = 'left') => {
      setPupilSymmetry(nextMode);
      previewEyeInEditorRef.current = true;
      setPreviewEyeInEditor(true);
      setLandmarks((prev) => {
        const next = syncSymmetricPupils(prev, referenceSide, nextMode);
        landmarksRef.current = next;
        return next;
      });
    },
    []
  );

  const handleResetEyeCustomization = useCallback(
    (side: 'both' | 'left' | 'right' = 'both') => {
      setLandmarks((prev) => {
        const next = cloneLandmarks(prev);
        const fresh = (): EyeCustomConfig => ({
          ...DEFAULT_EYE_CUSTOM_CONFIG,
          mask: { ...EYE_MASK_PRESETS.circle },
        });
        if (side === 'both') {
          next.leftEyeConfig = fresh();
          next.rightEyeConfig = fresh();
        } else if (side === 'left') {
          const rightCur = getEyeCustomConfig(next, 'right');
          const keptX =
            pupilSymmetry === 'mirror' ? -rightCur.pupilOffsetX : rightCur.pupilOffsetX;
          next.leftEyeConfig = {
            ...fresh(),
            pupilOffsetX: keptX === 0 ? 0 : keptX,
            pupilOffsetY: rightCur.pupilOffsetY,
          };
        } else {
          const leftCur = getEyeCustomConfig(next, 'left');
          const keptX =
            pupilSymmetry === 'mirror' ? -leftCur.pupilOffsetX : leftCur.pupilOffsetX;
          next.rightEyeConfig = {
            ...fresh(),
            pupilOffsetX: keptX === 0 ? 0 : keptX,
            pupilOffsetY: leftCur.pupilOffsetY,
          };
        }
        landmarksRef.current = next;
        standbyOcularVersionRef.current += 1;
        return next;
      });
    },
    [pupilSymmetry]
  );

  const handleUpdateEyebrowConfig = useCallback(
    (patch: Partial<EyebrowConfig>) => {
      previewEyeInEditorRef.current = true;
      setPreviewEyeInEditor(true);
      setLandmarks((prev) => {
        const next = cloneLandmarks(prev);
        const cur = getEyebrowConfig(next);
        next.eyebrowConfig = clampEyebrowConfig({ ...cur, ...patch });
        landmarksRef.current = next;
        standbyOcularVersionRef.current += 1;
        return next;
      });
    },
    []
  );

  const handleApplyEyebrowPreset = useCallback((presetId: EyebrowStylePreset) => {
    previewEyeInEditorRef.current = true;
    setPreviewEyeInEditor(true);
    setLandmarks((prev) => {
      const next = cloneLandmarks(prev);
      const cur = getEyebrowConfig(next);
      const preset = EYEBROW_STYLE_PRESETS[presetId];
      next.eyebrowConfig = clampEyebrowConfig({
        ...cur,
        ...preset,
      });
      landmarksRef.current = next;
      standbyOcularVersionRef.current += 1;
      return next;
    });
  }, []);

  const handleResetEyebrowConfig = useCallback(() => {
    setLandmarks((prev) => {
      const next = cloneLandmarks(prev);
      next.eyebrowConfig = { ...DEFAULT_EYEBROW_CONFIG };
      landmarksRef.current = next;
      standbyOcularVersionRef.current += 1;
      return next;
    });
  }, []);

  const handleUpdateGlassesConfig = useCallback(
    (patch: Partial<GlassesFrameConfig>) => {
      setLandmarks((prev) => {
        const next = cloneLandmarks(prev);
        const cur = getGlassesConfig(next);
        next.glassesConfig = clampGlassesConfig({ ...cur, ...patch }, next);
        landmarksRef.current = next;
        standbyOcularVersionRef.current += 1;
        return next;
      });
    },
    []
  );

  const handleApplyGlassesPreset = useCallback((presetId: GlassesFrameShapePreset) => {
    setLandmarks((prev) => {
      const next = cloneLandmarks(prev);
      const cur = getGlassesConfig(next);
      const presetData = GLASSES_SHAPE_PRESETS[presetId];
      next.glassesConfig = clampGlassesConfig(
        {
          ...cur,
          enabled: true,
          preset: presetId,
          ...presetData,
        },
        next
      );
      landmarksRef.current = next;
      standbyOcularVersionRef.current += 1;
      return next;
    });
  }, []);

  const handleResetGlassesConfig = useCallback(() => {
    setLandmarks((prev) => {
      const next = cloneLandmarks(prev);
      next.glassesConfig = deriveDefaultGlassesConfig(next, false);
      landmarksRef.current = next;
      standbyOcularVersionRef.current += 1;
      return next;
    });
  }, []);

  const handleRotateSelectedAnchors = useCallback(
    (deltaDeg: number) => {
      const angleRad = (deltaDeg * Math.PI) / 180;
      setLandmarks((prev) => {
        if (anchorOrganTab === 'mouth' || anchorNudgeTarget === 'mouth') {
          return rotateMouthAnchors(prev, angleRad, syncJawWithMouth);
        }
        if (anchorOrganTab === 'glasses' || anchorNudgeTarget === 'glasses') {
          const cur = getGlassesConfig(prev);
          const next = cloneLandmarks(prev);
          next.glassesConfig = clampGlassesConfig(
            {
              ...cur,
              enabled: true,
              left: { ...cur.left, tiltDeg: Math.round((cur.left.tiltDeg + deltaDeg) * 10) / 10 },
              right: { ...cur.right, tiltDeg: Math.round((cur.right.tiltDeg - deltaDeg) * 10) / 10 },
            },
            next
          );
          landmarksRef.current = next;
          standbyOcularVersionRef.current += 1;
          return next;
        }
        const eyeTarget =
          anchorNudgeTarget === 'leftEye'
            ? 'left'
            : anchorNudgeTarget === 'rightEye'
              ? 'right'
              : 'both';
        return rotateEyeAnchors(prev, angleRad, eyeTarget, syncBrowWithEyes);
      });
    },
    [anchorOrganTab, anchorNudgeTarget, syncJawWithMouth, syncBrowWithEyes]
  );

  useEffect(() => {
    if (!editingAnchors) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'Escape' && anchorFullscreen) {
        e.preventDefault();
        handleToggleAnchorFullscreen();
        return;
      }
      if ((e.key === 'f' || e.key === 'F') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        handleToggleAnchorFullscreen();
        return;
      }
      const step = e.shiftKey ? 5 : nudgeMouthStep;
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        handleNudgeSelectedAnchors(0, -step);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        handleNudgeSelectedAnchors(0, step);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleNudgeSelectedAnchors(-step, 0);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNudgeSelectedAnchors(step, 0);
      } else if (e.key === '[') {
        e.preventDefault();
        handleRotateSelectedAnchors(-step);
      } else if (e.key === ']') {
        e.preventDefault();
        handleRotateSelectedAnchors(step);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    editingAnchors,
    anchorFullscreen,
    nudgeMouthStep,
    handleNudgeSelectedAnchors,
    handleRotateSelectedAnchors,
    handleToggleAnchorFullscreen,
  ]);

  useEffect(() => {
    if (!editingAnchors || !anchorFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [editingAnchors, anchorFullscreen]);

  useEffect(() => {
    const el = stageViewportRef.current;
    if (!el || !editingAnchors) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.25 : -0.25;
      updateAnchorZoom(anchorZoom + delta);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [editingAnchors, anchorZoom, updateAnchorZoom]);

  const handleStagePointerDown = (e: React.PointerEvent) => {
    if (!editingAnchors || placingEyeStep !== 'idle' || anchorZoom <= 1) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    panDragStartRef.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      panX: anchorPan.x,
      panY: anchorPan.y,
    };
    setIsPanningStage(true);
  };

  const handleStagePointerMove = (e: React.PointerEvent) => {
    const start = panDragStartRef.current;
    if (!start) return;
    const dx = e.clientX - start.clientX;
    const dy = e.clientY - start.clientY;
    setAnchorPan(clampPan(start.panX + dx, start.panY + dy, anchorZoom));
  };

  const handleStagePointerUp = (e: React.PointerEvent) => {
    if (!panDragStartRef.current) return;
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if already released
    }
    panDragStartRef.current = null;
    setIsPanningStage(false);
  };

  const handleStagePointerLeave = () => {
    // Mouse tracking removed for extreme lip-sync performance
  };

  return (
    <div className="min-h-screen bg-slate-50/80 text-slate-900">
      {/* Top Studio Bar: 3 clean zones (Brand & Cast | Workspace Nav | Language & Primary Stream CTA) */}
      <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-6 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <a
              href="#studio"
              onClick={() => setStudioInspectorTab('voice')}
              className="text-base font-bold tracking-tight text-slate-950 whitespace-nowrap shrink-0"
            >
              VoxFrame
            </a>
            <span className="hidden sm:inline-block h-4 w-px bg-slate-200 shrink-0" />
            <button
              type="button"
              onClick={() => {
                setStudioInspectorTab('cast');
                document.getElementById('studio')?.scrollIntoView({ behavior: 'smooth' });
              }}
              title="Switch portrait or calibrate face anchors"
              className="hidden sm:inline-flex min-w-0 items-center gap-1.5 text-xs text-slate-500 transition-colors hover:text-slate-900 cursor-pointer"
            >
              <span className="truncate max-w-[140px] font-medium text-slate-800">
                {analysis.speciesOrLabel}
              </span>
              <span aria-hidden="true">·</span>
              <span className="capitalize whitespace-nowrap">{analysis.mouthStyle}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums whitespace-nowrap">
                {analysis.detected ? `${Math.round(analysis.confidence * 100)}%` : 'Manual'}
              </span>
            </button>
          </div>

          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-500">
            {(
              [
                { id: 'voice', label: 'Voice' },
                { id: 'cast', label: 'Cast & Rig' },
                { id: 'oral', label: 'Oral & Teeth' },
                { id: 'performance', label: 'Performance' },
                { id: 'export', label: 'Export' },
              ] as const
            ).map((item) => {
              const active = studioInspectorTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setStudioInspectorTab(item.id);
                    if (item.id === 'oral' && !isLiveRef.current) {
                      setOralDebugActive(true);
                    }
                    document.getElementById('studio')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className={`relative py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active ? 'text-slate-950 font-semibold' : 'hover:text-slate-900'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute inset-x-0 -bottom-[13px] h-0.5 bg-blue-600" />
                  )}
                </button>
              );
            })}
            <a
              href="#meet"
              className="py-1 transition-colors hover:text-slate-900 whitespace-nowrap shrink-0"
            >
              Google Meet
            </a>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <label
              htmlFor="header-default-lang"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 text-xs font-medium text-slate-700"
              title="Default Language for Speech & Live Call"
            >
              <Globe className="h-3.5 w-3.5 text-slate-500 shrink-0" />
              <select
                id="header-default-lang"
                value={defaultLanguage}
                onChange={(e) =>
                  handleDefaultLanguageChange(e.target.value as DefaultLanguage)
                }
                className="bg-transparent text-xs font-semibold text-slate-900 focus:outline-none cursor-pointer"
              >
                {DEFAULT_LANGUAGE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              onClick={handleToggleLiveVideo}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 whitespace-nowrap shrink-0 cursor-pointer ${
                isLive
                  ? 'bg-red-600 text-white hover:bg-red-700 focus-visible:outline-red-600'
                  : 'bg-blue-600 text-white hover:bg-blue-700 focus-visible:outline-blue-600'
              }`}
            >
              {isLive ? (
                <>
                  <VideoOff className="h-4 w-4" />
                  Stop Video
                </>
              ) : (
                <>
                  <Video className="h-4 w-4" />
                  Start Video
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6 lg:py-6">
        {/* Primary 2-Column Studio Workspace: Sticky Stage (Left 5 cols) + Unified Workbench (Right 7 cols) */}
        <section
          id="studio"
          className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12"
        >
          {/* Left Column: Sticky Live Broadcast Stage + Transport + Audio Telemetry (5 cols) */}
          <div className="flex flex-col rounded-xl border border-slate-200/90 bg-white p-4 lg:col-span-5 lg:sticky lg:top-[68px]">
            {/* Compact Stage Telemetry Header */}
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h1 className="truncate text-sm font-semibold text-slate-900">
                  {analysis.speciesOrLabel}
                </h1>
                <p className="text-[11px] text-slate-500">
                  <span className="capitalize">{analysis.mouthStyle} rig</span>
                  <span aria-hidden="true"> · </span>
                  <span className="font-mono tabular-nums">
                    {analysis.detected
                      ? `${Math.round(analysis.confidence * 100)}% landmark fit`
                      : 'Manual anchors'}
                  </span>
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={`inline-flex items-center gap-1.5 text-[11px] font-semibold ${
                    isLive ? 'text-emerald-700' : 'text-slate-500'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      isLive ? 'bg-emerald-600' : 'bg-slate-400'
                    }`}
                  />
                  {isLive ? 'Live' : 'Standby'}
                </span>
                <button
                  type="button"
                  onClick={() => setStudioInspectorTab('cast')}
                  className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                >
                  Change Face
                </button>
              </div>
            </div>

            <div
              onClick={(e) => {
                if (editingAnchors && anchorFullscreen && e.target === e.currentTarget) {
                  handleToggleAnchorFullscreen();
                }
              }}
              className={
                editingAnchors && anchorFullscreen
                  ? 'fixed inset-0 z-50 flex flex-col items-center justify-center gap-2.5 bg-slate-950/95 p-2.5 sm:p-4 backdrop-blur-md'
                  : 'flex flex-col items-center'
              }
            >
              {/* Top Anchor Edit Toolbar — Positioned OUTSIDE above the image */}
              {editingAnchors && (
                <div
                  onPointerDown={(e) => e.stopPropagation()}
                  className={`flex flex-wrap items-center justify-between gap-1.5 rounded-lg border px-2 py-1.5 text-xs text-white shadow-md ${
                    anchorFullscreen
                      ? 'w-full max-w-[min(calc(100vw-20px),860px)] border-white/15 bg-slate-900/95'
                      : 'mb-2.5 w-full max-w-[520px] border-slate-800 bg-slate-900'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      onClick={() => updateAnchorZoom(anchorZoom - 0.5)}
                      disabled={anchorZoom <= 1}
                      title="Zoom Out"
                      aria-label="Zoom Out"
                      className="rounded-md p-1.5 text-slate-200 transition-colors hover:bg-white/10 disabled:opacity-35"
                    >
                      <ZoomOut className="h-3.5 w-3.5" />
                    </button>
                    <span className="min-w-[40px] text-center font-mono tabular-nums text-[11px] text-slate-200">
                      {Math.round(anchorZoom * 100)}%
                    </span>
                    <button
                      type="button"
                      onClick={() => updateAnchorZoom(anchorZoom + 0.5)}
                      disabled={anchorZoom >= 4}
                      title="Zoom In"
                      aria-label="Zoom In"
                      className="rounded-md p-1.5 text-slate-200 transition-colors hover:bg-white/10 disabled:opacity-35"
                    >
                      <ZoomIn className="h-3.5 w-3.5" />
                    </button>
                    <div className="mx-0.5 h-4 w-px bg-white/15" />
                    <button
                      type="button"
                      onClick={handleFocusEyesZoom}
                      title="Zoom directly onto eyes & brows"
                      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-sky-300 transition-colors hover:bg-white/10 whitespace-nowrap"
                    >
                      <Eye className="h-3 w-3" />
                      Focus Eyes
                    </button>
                    <button
                      type="button"
                      onClick={handleFocusMouthZoom}
                      title="Zoom directly onto mouth"
                      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-emerald-300 transition-colors hover:bg-white/10 whitespace-nowrap"
                    >
                      <Crosshair className="h-3 w-3" />
                      Focus Mouth
                    </button>
                    <div className="mx-0.5 h-4 w-px bg-white/15" />
                    <button
                      type="button"
                      onClick={() => {
                        setAnchorEditTarget('face');
                      }}
                      className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                        anchorEditTarget === 'face'
                          ? 'bg-emerald-500/30 text-emerald-200'
                          : 'text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      Face
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPlacingEyeStep('idle');
                        setAnchorEditTarget('body');
                      }}
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                        anchorEditTarget === 'body'
                          ? 'bg-cyan-500/30 text-cyan-200'
                          : 'text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <Hand className="h-3 w-3" />
                      Body &amp; Hands
                    </button>

                    {anchorEditTarget === 'body' ? (
                      <>
                        <div className="mx-0.5 h-4 w-px bg-white/15" />
                        <button
                          type="button"
                          onClick={() => setBodyDragMode('ik')}
                          className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                            bodyDragMode === 'ik'
                              ? 'bg-amber-500/30 text-amber-200'
                              : 'text-slate-300 hover:bg-white/10'
                          }`}
                        >
                          IK Drag
                        </button>
                        <button
                          type="button"
                          onClick={() => setBodyDragMode('setup')}
                          className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                            bodyDragMode === 'setup'
                              ? 'bg-violet-500/30 text-violet-200'
                              : 'text-slate-300 hover:bg-white/10'
                          }`}
                        >
                          Rest Setup
                        </button>
                        {bodyRig.ikTargets && (
                          <button
                            type="button"
                            onClick={() =>
                              setBodyRig((prev) => ({ ...prev, ikTargets: undefined }))
                            }
                            className="rounded-md px-2 py-1 text-[11px] font-medium text-slate-300 hover:bg-white/10 whitespace-nowrap"
                          >
                            Reset IK
                          </button>
                        )}
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={handleStartPlaceEyes}
                          aria-pressed={placingEyeStep !== 'idle'}
                          title="Click Left Eye center then Right Eye center (6% radius, purple move + orange resize)"
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                            placingEyeStep !== 'idle'
                              ? 'bg-purple-500/85 text-white hover:bg-purple-500'
                              : 'bg-purple-500/20 text-purple-200 hover:bg-purple-500/35'
                          }`}
                        >
                          <Crosshair className="h-3 w-3" />
                          {placingEyeStep === 'left'
                            ? 'Click L Eye (1/2)'
                            : placingEyeStep === 'right'
                              ? 'Click R Eye (2/2)'
                              : 'Place Eyes'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowEyeRigAnchors((v) => !v)}
                          aria-pressed={showEyeRigAnchors}
                          title="Toggle eye width, eyelid height, and eyebrow contour handles"
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                            showEyeRigAnchors
                              ? 'bg-sky-500/25 text-sky-200 hover:bg-sky-500/35'
                              : 'text-slate-300 hover:bg-white/10'
                          }`}
                        >
                          Eye Rig {showEyeRigAnchors ? 'On' : 'Off'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowDetailedLipAnchors((v) => !v)}
                          aria-pressed={showDetailedLipAnchors}
                          title="Show or hide 8-point detailed lip curve handles (UL-L, UL-R, LL-L, LL-R)"
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                            showDetailedLipAnchors
                              ? 'bg-emerald-500/25 text-emerald-200 hover:bg-emerald-500/35'
                              : 'text-slate-300 hover:bg-white/10'
                          }`}
                        >
                          Lip Curve {showDetailedLipAnchors ? 'On' : 'Off'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIsolateGlassesLayer((v) => {
                              const next = !v;
                              if (next) {
                                handleUpdateGlassesConfig({ enabled: true });
                              }
                              return next;
                            });
                          }}
                          aria-pressed={isolateGlassesLayer}
                          title="Isolate glasses frame layer and preview the anti-deformation protection mask"
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                            isolateGlassesLayer
                              ? 'bg-amber-500 text-slate-900 shadow-sm ring-1 ring-amber-300'
                              : 'text-amber-300/80 hover:bg-amber-500/20'
                          }`}
                        >
                          <Glasses className="h-3.5 w-3.5" />
                          Glasses {isolateGlassesLayer ? 'Isolated' : 'Layer'}
                        </button>
                      </>
                    )}
                    {anchorZoom > 1 && (
                      <button
                        type="button"
                        onClick={() => updateAnchorZoom(1)}
                        title="Reset zoom to 100%"
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-slate-300 transition-colors hover:bg-white/10 whitespace-nowrap"
                      >
                        <RotateCcw className="h-3 w-3" />
                        1x
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleSaveAnchorConfig()}
                      title="Save current anchor setup"
                      className="inline-flex items-center gap-1 rounded-md bg-blue-600/85 px-2 py-1 text-[11px] font-medium text-white transition-colors hover:bg-blue-500 whitespace-nowrap"
                    >
                      <Save className="h-3 w-3" />
                      Save
                    </button>
                    {selectedPresetId !== 'custom' && (
                      <button
                        type="button"
                        onClick={handleResetPresetAnchors}
                        title="Reset anchors to preset default"
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-slate-300 transition-colors hover:bg-white/10 whitespace-nowrap"
                      >
                        Reset
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleToggleAnchorFullscreen}
                      title={
                        anchorFullscreen
                          ? 'Exit full-screen anchor editor (Esc or F)'
                          : 'Expand anchor editor to full screen (F)'
                      }
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                        anchorFullscreen
                          ? 'bg-amber-500/25 text-amber-200 hover:bg-amber-500/35'
                          : 'text-slate-200 hover:bg-white/10'
                      }`}
                    >
                      {anchorFullscreen ? (
                        <>
                          <Minimize2 className="h-3 w-3" />
                          Exit Full
                        </>
                      ) : (
                        <>
                          <Maximize2 className="h-3 w-3" />
                          Full Screen
                        </>
                      )}
                    </button>
                    {anchorFullscreen && (
                      <button
                        type="button"
                        onClick={handleToggleEditingAnchors}
                        title="Finish editing anchors"
                        className="inline-flex items-center gap-1 rounded-md bg-emerald-600/85 px-2 py-1 text-[11px] font-medium text-white transition-colors hover:bg-emerald-500 whitespace-nowrap"
                      >
                        <Check className="h-3 w-3" />
                        Done
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div
                ref={stageViewportRef}
                onPointerDown={handleStagePointerDown}
                onPointerMove={handleStagePointerMove}
                onPointerUp={handleStagePointerUp}
                onPointerCancel={handleStagePointerUp}
                onPointerLeave={handleStagePointerLeave}
                className={`relative mx-auto aspect-square overflow-hidden bg-slate-950 ${
                  editingAnchors && anchorFullscreen
                    ? 'h-[min(calc(100vw-24px),calc(100vh-190px))] w-[min(calc(100vw-24px),calc(100vh-190px))] sm:h-[min(calc(100vw-48px),calc(100vh-165px))] sm:w-[min(calc(100vw-48px),calc(100vh-165px))] rounded-xl shadow-2xl'
                    : 'w-full max-w-[min(100%,520px)] lg:max-w-[min(100%,calc(100vh-285px))] rounded-lg'
                } ${
                  editingAnchors && placingEyeStep === 'idle' && anchorZoom > 1
                    ? isPanningStage
                      ? 'cursor-grabbing'
                      : 'cursor-grab'
                    : ''
                }`}
              >
                <div
                  className="relative h-full w-full will-change-transform"
                  style={{
                    transform: `translate(${anchorPan.x}px, ${anchorPan.y}px) scale(${anchorZoom})`,
                    transformOrigin: 'center center',
                  }}
                >
                  <canvas
                    ref={canvasRef}
                    width={CANVAS_SIZE}
                    height={CANVAS_SIZE}
                    className="h-full w-full object-cover"
                  />

                  {editingAnchors && (
                    <AnchorOverlay
                      landmarks={landmarks}
                      zoom={anchorZoom}
                      detailedLipAnchors={showDetailedLipAnchors}
                      eyeRigAnchors={showEyeRigAnchors}
                      syncJawWithMouth={syncJawWithMouth}
                      syncBrowWithEyes={syncBrowWithEyes}
                      onChange={handleLandmarksChange}
                      editTarget={anchorEditTarget}
                      bodyRig={bodyRig}
                      bodyDragMode={bodyDragMode}
                      show21HandKeypoints={true}
                      onBodyRigChange={setBodyRig}
                      placingEyeStep={placingEyeStep}
                      onPlaceEyeClick={handlePlaceEyeClick}
                      pupilSymmetry={pupilSymmetry}
                      isolateGlasses={isolateGlassesLayer}
                      glassesSymmetric={glassesSymmetric}
                      activeOrganTab={anchorOrganTab}
                      selectedAnchorKey={selectedAnchorKey}
                      onSelectAnchorKey={(key) => {
                        setSelectedAnchorKey(key);
                        if (key) {
                          const item = ANCHOR_META.find((m) => m.key === key);
                          if (item && anchorOrganTab !== 'all' && anchorOrganTab !== item.organ) {
                            setAnchorOrganTab(item.organ);
                          }
                        }
                      }}
                    />
                  )}
                </div>

                {/* Hidden video element used solely to stream canvas into Picture-in-Picture */}
                <video
                  ref={pipVideoRef}
                  autoPlay
                  muted
                  playsInline
                  className="pointer-events-none fixed bottom-1 right-1 z-0 h-2 w-2 opacity-[0.01]"
                />

                {isAnalyzingFace && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/65 text-white backdrop-blur-[2px]">
                    <RefreshCw className="h-7 w-7 animate-spin text-blue-400" />
                    <p className="mt-3 text-sm font-medium">
                      Detecting mouth, jaw, and eye landmarks...
                    </p>
                  </div>
                )}

                {/* Bottom Scrim Status Bar inside Video Frame */}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/80 via-black/40 to-transparent px-4 py-3 text-xs text-white">
                  <div className="flex items-center gap-2 font-medium">
                    <span className={isLive ? 'text-emerald-400' : 'text-slate-300'}>
                      {isLive ? 'Live Video' : 'Standby'}
                    </span>
                    <span aria-hidden="true" className="text-white/40">
                      ·
                    </span>
                    <span className="text-slate-200">
                      {audioMode === 'microphone'
                        ? micActive
                          ? 'Mic Active'
                          : 'Mic Off'
                        : audioMode === 'livecall'
                          ? liveCallStatus === 'connected'
                            ? liveCallMuted
                              ? 'Call Connected (Muted)'
                              : 'Live Call Active'
                            : liveCallStatus === 'connecting'
                              ? 'Connecting Call...'
                              : 'Live Call Ready'
                          : audioMode === 'typetotalk'
                            ? isChatThinking
                              ? 'Avatar Thinking...'
                              : isPlayingGeneratedAudio
                                ? 'Avatar Replying'
                                : 'Type to Talk'
                            : audioMode === 'tts'
                              ? isPlayingGeneratedAudio
                                ? 'AI Voice Speaking'
                                : 'AI Script Voice'
                              : 'Audio Track'}
                    </span>
                  </div>

                  {isRecording && (
                    <div className="font-mono tabular-nums font-semibold text-red-400">
                      REC {formatDuration(recordingSec)}
                    </div>
                  )}
                </div>
              </div>

              {/* Revamped Organ-Tabbed Anchor Workbench Dock */}
              {editingAnchors && (
                <div
                  onPointerDown={(e) => e.stopPropagation()}
                  className={`mt-2.5 flex flex-col gap-2 rounded-xl border p-3 text-xs text-white shadow-xl transition-all ${
                    anchorFullscreen
                      ? 'w-full max-w-[min(calc(100vw-24px),980px)] border-sky-500/30 bg-slate-900/95 backdrop-blur-md'
                      : 'w-full max-w-[620px] border-slate-800 bg-slate-900/95'
                  }`}
                >
                  {/* Row 1: Organ Tabs Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-white/10 pb-2">
                    <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                      {(
                        [
                          { id: 'mouth', label: '嘴巴', sub: 'Mouth', icon: Smile, color: 'text-emerald-400' },
                          { id: 'eyes', label: '眼睛', sub: 'Eyes', icon: Eye, color: 'text-sky-400' },
                          { id: 'eyebrows', label: '眉毛', sub: 'Brows', icon: Sparkles, color: 'text-indigo-400' },
                          { id: 'chin', label: '下巴', sub: 'Chin', icon: PersonStanding, color: 'text-purple-400' },
                          { id: 'glasses', label: '眼镜', sub: 'Glasses', icon: Glasses, color: 'text-amber-400' },
                          { id: 'body', label: '身体', sub: 'Body', icon: Hand, color: 'text-rose-400' },
                          { id: 'all', label: '全部', sub: 'All', icon: Crosshair, color: 'text-slate-300' },
                        ] as const
                      ).map((tab) => {
                        const active = anchorOrganTab === tab.id;
                        const Icon = tab.icon;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => {
                              setAnchorOrganTab(tab.id);
                              if (tab.id === 'body') {
                                setAnchorEditTarget('body');
                              } else {
                                setAnchorEditTarget('face');
                              }
                              // Clear individual anchor if it belongs to another organ
                              if (selectedAnchorKey) {
                                const m = ANCHOR_META.find((item) => item.key === selectedAnchorKey);
                                if (m && tab.id !== 'all' && m.organ !== tab.id) {
                                  setSelectedAnchorKey(null);
                                }
                              }
                              if (tab.id === 'mouth') setAnchorNudgeTarget('mouth');
                              else if (tab.id === 'glasses') setAnchorNudgeTarget('glasses');
                              else if (tab.id === 'eyes') setAnchorNudgeTarget('eyes');
                            }}
                            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-all whitespace-nowrap cursor-pointer ${
                              active
                                ? tab.id === 'mouth'
                                  ? 'bg-emerald-500 text-white shadow-sm shadow-emerald-500/30'
                                  : tab.id === 'eyes'
                                    ? 'bg-sky-500 text-white shadow-sm shadow-sky-500/30'
                                    : tab.id === 'eyebrows'
                                      ? 'bg-indigo-500 text-white shadow-sm shadow-indigo-500/30'
                                      : tab.id === 'chin'
                                        ? 'bg-purple-500 text-white shadow-sm shadow-purple-500/30'
                                        : tab.id === 'glasses'
                                          ? 'bg-amber-500 text-slate-950 font-bold shadow-sm shadow-amber-500/30'
                                          : tab.id === 'body'
                                            ? 'bg-rose-500 text-white shadow-sm shadow-rose-500/30'
                                            : 'bg-white/20 text-white'
                                : 'bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
                            }`}
                          >
                            <Icon className={`h-3.5 w-3.5 ${active ? (tab.id === 'glasses' ? 'text-slate-950' : 'text-white') : tab.color}`} />
                            <span className="font-semibold">{tab.label}</span>
                            <span className="text-[10px] opacity-75 hidden sm:inline">{tab.sub}</span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {(isLive || liveCallStatus !== 'idle') && (
                        <div
                          className="flex items-center gap-1.5 rounded-full bg-emerald-500/20 border border-emerald-500/40 px-2 py-0.5 text-[11px] text-emerald-300 font-semibold shadow-sm animate-pulse"
                          title="LIVE 通话保持连接中，可边通话边微调锚点"
                        >
                          <span className="relative flex h-2 w-2">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                          </span>
                          <span className="whitespace-nowrap">LIVE 通话中</span>
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => setNudgeMouthStep((s) => (s === 1 ? 5 : 1))}
                        title="切换微调步长 (1px 精细 / 5px 快速，或按住 Shift)"
                        className={`rounded px-2 py-0.5 font-mono text-[11px] font-semibold transition-colors whitespace-nowrap ${
                          nudgeMouthStep === 1
                            ? 'bg-sky-500/25 text-sky-200 border border-sky-500/40'
                            : 'bg-amber-500/25 text-amber-200 border border-amber-500/40'
                        }`}
                      >
                        步长 {nudgeMouthStep}px
                      </button>
                      <button
                        type="button"
                        onClick={handleToggleAnchorFullscreen}
                        title={anchorFullscreen ? '退出全屏 (Esc / F)' : '全屏编辑 (F)'}
                        className="rounded bg-white/10 p-1 text-slate-200 hover:bg-white/20 hover:text-white transition-colors"
                      >
                        {anchorFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  </div>

                  {/* Row 2: Organ Sub-Anchor Focus Selector */}
                  <div className="flex flex-wrap items-center gap-1 bg-white/[0.03] p-1.5 rounded-lg border border-white/5 text-[11px]">
                    <span className="text-[10px] font-medium text-slate-400 pl-1 pr-1.5 whitespace-nowrap">
                      当前专注:
                    </span>
                    {anchorOrganTab === 'mouth' && (
                      <>
                        <button
                          type="button"
                          onClick={() => setSelectedAnchorKey(null)}
                          className={`rounded px-2 py-0.5 font-medium transition-colors whitespace-nowrap ${
                            selectedAnchorKey === null
                              ? 'bg-emerald-500 text-white font-bold'
                              : 'bg-white/10 text-slate-300 hover:bg-white/15'
                          }`}
                        >
                          嘴巴整体
                        </button>
                        {[
                          { key: 'mouthLeft', label: '左嘴角' },
                          { key: 'mouthRight', label: '右嘴角' },
                          { key: 'upperLip', label: '上唇' },
                          { key: 'lowerLip', label: '下唇' },
                          ...(showDetailedLipAnchors
                            ? [
                                { key: 'upperLipLeft', label: '左上唇' },
                                { key: 'upperLipRight', label: '右上唇' },
                                { key: 'lowerLipLeft', label: '左下唇' },
                                { key: 'lowerLipRight', label: '右下唇' },
                              ]
                            : []),
                          { key: 'chinBottom', label: '下巴' },
                        ].map((item) => (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => setSelectedAnchorKey(item.key)}
                            className={`rounded px-2 py-0.5 font-medium transition-colors whitespace-nowrap ${
                              selectedAnchorKey === item.key
                                ? 'bg-sky-500 text-white font-bold shadow-sm'
                                : 'bg-white/10 text-slate-300 hover:bg-white/15'
                            }`}
                          >
                            {item.label}
                          </button>
                        ))}
                      </>
                    )}

                    {anchorOrganTab === 'eyes' && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedAnchorKey(null);
                            setAnchorNudgeTarget('eyes');
                          }}
                          className={`rounded px-2 py-0.5 font-medium transition-colors whitespace-nowrap ${
                            selectedAnchorKey === null && anchorNudgeTarget === 'eyes'
                              ? 'bg-sky-500 text-white font-bold'
                              : 'bg-white/10 text-slate-300 hover:bg-white/15'
                          }`}
                        >
                          双眼整体
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedAnchorKey(null);
                            setAnchorNudgeTarget('leftEye');
                          }}
                          className={`rounded px-2 py-0.5 font-medium transition-colors whitespace-nowrap ${
                            selectedAnchorKey === null && anchorNudgeTarget === 'leftEye'
                              ? 'bg-purple-500 text-white font-bold'
                              : 'bg-white/10 text-slate-300 hover:bg-white/15'
                          }`}
                        >
                          左眼整体
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedAnchorKey(null);
                            setAnchorNudgeTarget('rightEye');
                          }}
                          className={`rounded px-2 py-0.5 font-medium transition-colors whitespace-nowrap ${
                            selectedAnchorKey === null && anchorNudgeTarget === 'rightEye'
                              ? 'bg-purple-500 text-white font-bold'
                              : 'bg-white/10 text-slate-300 hover:bg-white/15'
                          }`}
                        >
                          右眼整体
                        </button>
                        {[
                          { key: 'leftEye', label: '左眼球' },
                          { key: 'leftEyeOuter', label: '左眼宽' },
                          { key: 'leftEyeTop', label: '左眼高' },
                          { key: 'rightEye', label: '右眼球' },
                          { key: 'rightEyeOuter', label: '右眼宽' },
                          { key: 'rightEyeTop', label: '右眼高' },
                        ].map((item) => (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => setSelectedAnchorKey(item.key)}
                            className={`rounded px-2 py-0.5 font-medium transition-colors whitespace-nowrap ${
                              selectedAnchorKey === item.key
                                ? 'bg-sky-500 text-white font-bold shadow-sm'
                                : 'bg-white/10 text-slate-300 hover:bg-white/15'
                            }`}
                          >
                            {item.label}
                          </button>
                        ))}
                      </>
                    )}

                    {anchorOrganTab === 'eyebrows' && (
                      <>
                        <button
                          type="button"
                          onClick={() => setSelectedAnchorKey(null)}
                          className={`rounded px-2 py-0.5 font-medium transition-colors whitespace-nowrap ${
                            selectedAnchorKey === null
                              ? 'bg-indigo-500 text-white font-bold'
                              : 'bg-white/10 text-slate-300 hover:bg-white/15'
                          }`}
                        >
                          双眉整体
                        </button>
                        {[
                          { key: 'leftBrow', label: '左眉主峰' },
                          { key: 'rightBrow', label: '右眉主峰' },
                        ].map((item) => (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => setSelectedAnchorKey(item.key)}
                            className={`rounded px-2 py-0.5 font-medium transition-colors whitespace-nowrap ${
                              selectedAnchorKey === item.key
                                ? 'bg-sky-500 text-white font-bold shadow-sm'
                                : 'bg-white/10 text-slate-300 hover:bg-white/15'
                            }`}
                          >
                            {item.label}
                          </button>
                        ))}
                      </>
                    )}

                    {anchorOrganTab === 'chin' && (
                      <button
                        type="button"
                        onClick={() => setSelectedAnchorKey('chinBottom')}
                        className="rounded bg-purple-500 px-2 py-0.5 font-bold text-white shadow-sm whitespace-nowrap"
                      >
                        下巴底端 (颌骨开合基准)
                      </button>
                    )}

                    {anchorOrganTab === 'glasses' && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedAnchorKey(null);
                            setAnchorNudgeTarget('glasses');
                          }}
                          className="rounded bg-amber-500 px-2.5 py-0.5 font-bold text-slate-950 shadow-sm whitespace-nowrap"
                        >
                          眼镜保护框 (双镜)
                        </button>
                      </>
                    )}

                    {anchorOrganTab === 'body' && (
                      <>
                        <span className="text-slate-300 text-[11px]">
                          2D骨骼锚点 (点击画面中的颈/胸/手腕关节点直接拖动)
                        </span>
                      </>
                    )}

                    {anchorOrganTab === 'all' && (
                      <>
                        <button
                          type="button"
                          onClick={() => setSelectedAnchorKey(null)}
                          className={`rounded px-2 py-0.5 font-medium transition-colors whitespace-nowrap ${
                            selectedAnchorKey === null
                              ? 'bg-white/20 text-white font-bold'
                              : 'bg-white/10 text-slate-300 hover:bg-white/15'
                          }`}
                        >
                          全局模式
                        </button>
                        {ANCHOR_META.map((item) => (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => setSelectedAnchorKey(item.key)}
                            className={`rounded px-1.5 py-0.5 font-medium text-[10px] transition-colors whitespace-nowrap ${
                              selectedAnchorKey === item.key
                                ? 'bg-sky-500 text-white font-bold'
                                : 'bg-white/10 text-slate-300 hover:bg-white/15'
                            }`}
                          >
                            {item.zh}
                          </button>
                        ))}
                      </>
                    )}
                  </div>

                  {/* Row 3: 4-Directional Micro-Nudge & Dedicated Organ Tools */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    {/* 4-Way D-Pad + Single Anchor / Organ Status */}
                    <div className="flex items-center gap-3">
                      <div className="grid grid-cols-3 gap-1">
                        <span />
                        <button
                          type="button"
                          onClick={() => handleNudgeSelectedAnchors(0, -nudgeMouthStep)}
                          title="向上微调 (键盘 ↑ ArrowUp)"
                          aria-label="向上移动锚点"
                          className="flex h-7 w-7 items-center justify-center rounded bg-white/10 text-slate-100 transition-colors hover:bg-sky-500 active:scale-95 cursor-pointer shadow-sm"
                        >
                          <ArrowUp className="h-4 w-4" />
                        </button>
                        <span />
                        <button
                          type="button"
                          onClick={() => handleNudgeSelectedAnchors(-nudgeMouthStep, 0)}
                          title="向左微调 (键盘 ← ArrowLeft)"
                          aria-label="向左移动锚点"
                          className="flex h-7 w-7 items-center justify-center rounded bg-white/10 text-slate-100 transition-colors hover:bg-sky-500 active:scale-95 cursor-pointer shadow-sm"
                        >
                          <ArrowLeft className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleNudgeSelectedAnchors(0, nudgeMouthStep)}
                          title="向下微调 (键盘 ↓ ArrowDown)"
                          aria-label="向下移动锚点"
                          className="flex h-7 w-7 items-center justify-center rounded bg-white/10 text-slate-100 transition-colors hover:bg-sky-500 active:scale-95 cursor-pointer shadow-sm"
                        >
                          <ArrowDown className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleNudgeSelectedAnchors(nudgeMouthStep, 0)}
                          title="向右微调 (键盘 → ArrowRight)"
                          aria-label="向右移动锚点"
                          className="flex h-7 w-7 items-center justify-center rounded bg-white/10 text-slate-100 transition-colors hover:bg-sky-500 active:scale-95 cursor-pointer shadow-sm"
                        >
                          <ArrowRight className="h-4 w-4" />
                        </button>
                      </div>

                      {/* Selected Target Status & Coords Stepper */}
                      {selectedAnchorKey ? (
                        (() => {
                          const meta = ANCHOR_META.find((m) => m.key === selectedAnchorKey);
                          const curPt = (landmarks as Record<string, any>)[selectedAnchorKey] as Point2D | undefined;
                          return (
                            <div className="flex flex-col gap-1 rounded-lg border border-sky-500/35 bg-sky-950/60 p-1.5 text-[11px]">
                              <div className="flex items-center gap-1.5">
                                <span className="font-bold text-sky-300">
                                  {meta?.zh || selectedAnchorKey}
                                </span>
                                <span className="text-[10px] text-slate-400">
                                  ({selectedAnchorKey})
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setSelectedAnchorKey(null)}
                                  className="ml-auto text-[10px] text-sky-400 hover:text-white underline cursor-pointer"
                                >
                                  取消单选
                                </button>
                              </div>
                              {curPt && (
                                <div className="flex items-center gap-2 font-mono text-[11px]">
                                  <div className="flex items-center gap-1">
                                    <span className="text-slate-400">X:</span>
                                    <span className="font-bold text-white">{Math.round(curPt.x)}</span>
                                    <button
                                      type="button"
                                      onClick={() => handleNudgeSelectedAnchors(-nudgeMouthStep, 0)}
                                      className="rounded bg-white/10 px-1 hover:bg-sky-500/70"
                                      title="X -1px"
                                    >
                                      -
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleNudgeSelectedAnchors(nudgeMouthStep, 0)}
                                      className="rounded bg-white/10 px-1 hover:bg-sky-500/70"
                                      title="X +1px"
                                    >
                                      +
                                    </button>
                                  </div>
                                  <div className="flex items-center gap-1 border-l border-white/20 pl-2">
                                    <span className="text-slate-400">Y:</span>
                                    <span className="font-bold text-white">{Math.round(curPt.y)}</span>
                                    <button
                                      type="button"
                                      onClick={() => handleNudgeSelectedAnchors(0, -nudgeMouthStep)}
                                      className="rounded bg-white/10 px-1 hover:bg-sky-500/70"
                                      title="Y -1px"
                                    >
                                      -
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleNudgeSelectedAnchors(0, nudgeMouthStep)}
                                      className="rounded bg-white/10 px-1 hover:bg-sky-500/70"
                                      title="Y +1px"
                                    >
                                      +
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })()
                      ) : (
                        <div className="flex flex-col gap-0.5 border-l border-white/15 pl-2 text-[11px]">
                          <span className="text-[10px] font-medium text-slate-400">
                            移动目标 (整体)
                          </span>
                          <span className="font-semibold text-emerald-300">
                            {anchorOrganTab === 'mouth'
                              ? '嘴巴整体 (+下巴联动)'
                              : anchorOrganTab === 'eyes'
                                ? anchorNudgeTarget === 'leftEye'
                                  ? '左眼整体'
                                  : anchorNudgeTarget === 'rightEye'
                                    ? '右眼整体'
                                    : '双眼整体'
                                : anchorOrganTab === 'eyebrows'
                                  ? '眉毛整体'
                                  : anchorOrganTab === 'chin'
                                    ? '下巴颌骨'
                                    : anchorOrganTab === 'glasses'
                                      ? '眼镜框整体'
                                      : '选中整体'}
                          </span>
                          <span className="text-[9px] text-slate-400">
                            方向键 ↑↓←→ 或点击左侧箭头
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Organ-Specific Action Tools */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      {/* === MOUTH TOOLS === */}
                      {(anchorOrganTab === 'mouth' || anchorOrganTab === 'all') && (
                        <>
                          {/* Overall Mouth Scaling */}
                          <div className="flex items-center gap-1 rounded bg-white/5 border border-emerald-500/30 px-2 py-1">
                            <span className="text-[10px] font-bold text-emerald-300 whitespace-nowrap">
                              嘴巴缩放:
                            </span>
                            <button
                              type="button"
                              onClick={() => handleScaleMouth(0.95)}
                              title="整体缩小嘴巴 5%"
                              className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/40 transition-colors active:scale-95 cursor-pointer whitespace-nowrap"
                            >
                              -5%
                            </button>
                            <button
                              type="button"
                              onClick={() => handleScaleMouth(1.05)}
                              title="整体放大嘴巴 5%"
                              className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/40 transition-colors active:scale-95 cursor-pointer whitespace-nowrap"
                            >
                              +5%
                            </button>
                            <button
                              type="button"
                              onClick={() => handleScaleMouth(0.90)}
                              title="整体缩小嘴巴 10%"
                              className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[11px] text-slate-200 hover:bg-white/20 transition-colors active:scale-95 cursor-pointer whitespace-nowrap"
                            >
                              -10%
                            </button>
                            <button
                              type="button"
                              onClick={() => handleScaleMouth(1.10)}
                              title="整体放大嘴巴 10%"
                              className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[11px] text-slate-200 hover:bg-white/20 transition-colors active:scale-95 cursor-pointer whitespace-nowrap"
                            >
                              +10%
                            </button>
                          </div>

                          {/* Mouth Rotation */}
                          <div className="flex items-center gap-1 rounded bg-white/5 px-1.5 py-1">
                            <span className="text-[10px] text-slate-400">旋转:</span>
                            <button
                              type="button"
                              onClick={() => handleRotateSelectedAnchors(-nudgeMouthStep)}
                              title={`逆时针旋转嘴巴 ${nudgeMouthStep}° ([键)`}
                              className="inline-flex items-center gap-0.5 rounded bg-white/10 px-1.5 py-0.5 font-mono text-[11px] hover:bg-white/20 active:scale-95"
                            >
                              <RotateCcw className="h-3 w-3" />
                              -{nudgeMouthStep}°
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRotateSelectedAnchors(nudgeMouthStep)}
                              title={`顺时针旋转嘴巴 ${nudgeMouthStep}° (]键)`}
                              className="inline-flex items-center gap-0.5 rounded bg-white/10 px-1.5 py-0.5 font-mono text-[11px] hover:bg-white/20 active:scale-95"
                            >
                              <RotateCw className="h-3 w-3" />
                              +{nudgeMouthStep}°
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => setSyncJawWithMouth((v) => !v)}
                            aria-pressed={syncJawWithMouth}
                            title="整体移动或旋转嘴巴时同步联动下巴"
                            className={`rounded px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                              syncJawWithMouth
                                ? 'bg-violet-500/85 text-white hover:bg-violet-500'
                                : 'bg-white/10 text-slate-300 hover:bg-white/20'
                            }`}
                          >
                            +下巴 {syncJawWithMouth ? '开' : '关'}
                          </button>

                          <button
                            type="button"
                            onClick={() => setShowDetailedLipAnchors((v) => !v)}
                            aria-pressed={showDetailedLipAnchors}
                            title="显示并编辑左右侧唇额外微调锚点"
                            className={`rounded px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                              showDetailedLipAnchors
                                ? 'bg-teal-500/85 text-white hover:bg-teal-500'
                                : 'bg-white/10 text-slate-300 hover:bg-white/20'
                            }`}
                          >
                            精细唇线 {showDetailedLipAnchors ? '开' : '关'}
                          </button>

                          <button
                            type="button"
                            onClick={handleFocusMouthZoom}
                            className="rounded bg-white/10 px-2 py-1 text-[11px] text-slate-200 hover:bg-white/20 transition-colors whitespace-nowrap cursor-pointer"
                          >
                            对焦嘴部
                          </button>
                        </>
                      )}

                      {/* === EYES TOOLS === */}
                      {anchorOrganTab === 'eyes' && (
                        <>
                          <div className="flex items-center gap-1 rounded bg-white/5 border border-sky-500/30 px-2 py-1">
                            <span className="text-[10px] font-bold text-sky-300 whitespace-nowrap">
                              眼眶 Orbit:
                            </span>
                            <button
                              type="button"
                              onClick={() => handleScaleEyes(0.9)}
                              title="眼眶缩小 10%"
                              className="rounded bg-sky-500/20 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-sky-200 hover:bg-sky-500/40"
                            >
                              -10%
                            </button>
                            <button
                              type="button"
                              onClick={() => handleScaleEyes(1.1)}
                              title="眼眶放大 10%"
                              className="rounded bg-sky-500/20 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-sky-200 hover:bg-sky-500/40"
                            >
                              +10%
                            </button>
                          </div>

                          <div className="flex items-center gap-1 rounded bg-white/5 border border-cyan-500/30 px-2 py-1">
                            <span className="text-[10px] font-bold text-cyan-300 whitespace-nowrap">
                              眼球 Iris:
                            </span>
                            <button
                              type="button"
                              onClick={() => handleScaleIris(0.9)}
                              title="眼球缩小 10%"
                              className="rounded bg-cyan-500/20 px-1.5 py-0.5 font-mono text-[11px] text-cyan-200 hover:bg-cyan-500/40"
                            >
                              -10%
                            </button>
                            <button
                              type="button"
                              onClick={() => handleScaleIris(1.1)}
                              title="眼球放大 10%"
                              className="rounded bg-cyan-500/20 px-1.5 py-0.5 font-mono text-[11px] text-cyan-200 hover:bg-cyan-500/40"
                            >
                              +10%
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleSetIrisScale(
                                  1.0,
                                  anchorNudgeTarget === 'leftEye'
                                    ? 'left'
                                    : anchorNudgeTarget === 'rightEye'
                                      ? 'right'
                                      : 'both'
                                )
                              }
                              title="重置眼球大小为 100%"
                              className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-cyan-100 hover:bg-white/20"
                            >
                              重置
                            </button>
                          </div>

                          <div className="flex items-center gap-1 rounded bg-white/5 px-1.5 py-1">
                            <span className="text-[10px] text-slate-400">旋转:</span>
                            <button
                              type="button"
                              onClick={() => handleRotateSelectedAnchors(-nudgeMouthStep)}
                              className="inline-flex items-center gap-0.5 rounded bg-white/10 px-1.5 py-0.5 font-mono text-[11px] hover:bg-white/20"
                            >
                              <RotateCcw className="h-3 w-3" />
                              -{nudgeMouthStep}°
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRotateSelectedAnchors(nudgeMouthStep)}
                              className="inline-flex items-center gap-0.5 rounded bg-white/10 px-1.5 py-0.5 font-mono text-[11px] hover:bg-white/20"
                            >
                              <RotateCw className="h-3 w-3" />
                              +{nudgeMouthStep}°
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => setSyncBrowWithEyes((v) => !v)}
                            aria-pressed={syncBrowWithEyes}
                            title="移动眼部时联动眉毛"
                            className={`rounded px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                              syncBrowWithEyes
                                ? 'bg-indigo-500/85 text-white hover:bg-indigo-500'
                                : 'bg-white/10 text-slate-300 hover:bg-white/20'
                            }`}
                          >
                            +眉毛 {syncBrowWithEyes ? '开' : '关'}
                          </button>

                          <button
                            type="button"
                            onClick={handleFocusEyesZoom}
                            className="rounded bg-white/10 px-2 py-1 text-[11px] text-slate-200 hover:bg-white/20 transition-colors whitespace-nowrap cursor-pointer"
                          >
                            对焦眼部
                          </button>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={handleStartPlaceLeftEye}
                              className={`rounded px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                                placingEyeStep === 'left'
                                  ? 'bg-amber-400 text-slate-900 font-bold'
                                  : 'bg-white/10 text-slate-200 hover:bg-white/20'
                              }`}
                            >
                              定左眼
                            </button>
                            <button
                              type="button"
                              onClick={handleStartPlaceRightEye}
                              className={`rounded px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                                placingEyeStep === 'right'
                                  ? 'bg-amber-400 text-slate-900 font-bold'
                                  : 'bg-white/10 text-slate-200 hover:bg-white/20'
                              }`}
                            >
                              定右眼
                            </button>
                          </div>
                        </>
                      )}

                      {/* === EYEBROWS TOOLS === */}
                      {anchorOrganTab === 'eyebrows' && (
                        <>
                          <div className="flex items-center gap-1.5 rounded bg-white/5 border border-indigo-500/30 px-2.5 py-1">
                            <span className="text-[10px] font-bold text-indigo-300 whitespace-nowrap">
                              眉毛高低 (Raise):
                            </span>
                            <button
                              type="button"
                              onClick={() => setEyebrowRaise((v) => Math.max(-20, v - 1))}
                              className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[11px] hover:bg-white/20"
                            >
                              -1
                            </button>
                            <span className="font-mono text-cyan-300 font-bold min-w-5 text-center">
                              {eyebrowRaise > 0 ? `+${eyebrowRaise}` : eyebrowRaise}
                            </span>
                            <button
                              type="button"
                              onClick={() => setEyebrowRaise((v) => Math.min(20, v + 1))}
                              className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[11px] hover:bg-white/20"
                            >
                              +1
                            </button>
                            <button
                              type="button"
                              onClick={() => setEyebrowRaise(0)}
                              className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-slate-300 hover:bg-white/20"
                            >
                              归零
                            </button>
                          </div>

                          <div className="flex items-center gap-1">
                            <span className="text-[10px] text-slate-400">样式预设:</span>
                            {(
                              [
                                { id: 'natural', label: '自然' },
                                { id: 'arched', label: '挑眉' },
                                { id: 'straight', label: '平眉' },
                                { id: 'thick', label: '浓眉' },
                                { id: 'worried', label: '八字' },
                              ] as const
                            ).map((preset) => (
                              <button
                                key={preset.id}
                                type="button"
                                onClick={() => handleApplyEyebrowPreset(preset.id)}
                                className="rounded bg-indigo-500/20 hover:bg-indigo-500/40 text-indigo-200 px-2 py-0.5 text-[11px] transition-colors whitespace-nowrap"
                              >
                                {preset.label}
                              </button>
                            ))}
                          </div>
                        </>
                      )}

                      {/* === CHIN TOOLS === */}
                      {anchorOrganTab === 'chin' && (
                        <div className="flex items-center gap-2">
                          <span className="text-slate-300 text-[11px]">
                            张嘴颌骨开合基准 · 使用左侧 4 向箭头或方向键直接调整下巴高低与偏斜
                          </span>
                          <button
                            type="button"
                            onClick={() => setSyncJawWithMouth((v) => !v)}
                            className={`rounded px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                              syncJawWithMouth ? 'bg-violet-500 text-white' : 'bg-white/10 text-slate-300'
                            }`}
                          >
                            +下巴联动 {syncJawWithMouth ? '开' : '关'}
                          </button>
                        </div>
                      )}

                      {/* === GLASSES TOOLS === */}
                      {anchorOrganTab === 'glasses' && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleScaleEyes(0.95)}
                            className="rounded bg-amber-500/20 px-2 py-1 text-[11px] font-medium text-amber-200 hover:bg-amber-500/30 whitespace-nowrap"
                          >
                            镜框缩小
                          </button>
                          <button
                            type="button"
                            onClick={() => handleScaleEyes(1.05)}
                            className="rounded bg-amber-500/20 px-2 py-1 text-[11px] font-medium text-amber-200 hover:bg-amber-500/30 whitespace-nowrap"
                          >
                            镜框放大
                          </button>
                          <button
                            type="button"
                            onClick={() => setGlassesSymmetric((v) => !v)}
                            className={`rounded px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                              glassesSymmetric ? 'bg-amber-500 text-slate-950 font-bold' : 'bg-white/10 text-slate-300'
                            }`}
                          >
                            双镜对称 {glassesSymmetric ? '开' : '关'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setIsolateGlassesLayer((v) => !v)}
                            className={`rounded px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                              isolateGlassesLayer ? 'bg-sky-500 text-white' : 'bg-white/10 text-slate-300'
                            }`}
                          >
                            隔离图层 {isolateGlassesLayer ? '开' : '关'}
                          </button>
                        </>
                      )}

                      {/* === BODY RIG TOOLS === */}
                      {anchorOrganTab === 'body' && (
                        <>
                          <div className="flex items-center gap-1 rounded bg-white/5 px-2 py-1">
                            <span className="text-[10px] text-slate-400">驱动模式:</span>
                            <button
                              type="button"
                              onClick={() => setBodyDragMode('ik')}
                              className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${
                                bodyDragMode === 'ik' ? 'bg-rose-500 text-white font-bold' : 'bg-white/10 text-slate-300'
                              }`}
                            >
                              IK 动力学
                            </button>
                            <button
                              type="button"
                              onClick={() => setBodyDragMode('setup')}
                              className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${
                                bodyDragMode === 'setup' ? 'bg-rose-500 text-white font-bold' : 'bg-white/10 text-slate-300'
                              }`}
                            >
                              骨骼安装
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={handleResetBodyRigToFace}
                            className="rounded bg-white/10 px-2 py-1 text-[11px] text-slate-200 hover:bg-white/20 whitespace-nowrap"
                          >
                            重置身体骨骼
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Live Signal & Mouth Aperture Telemetry */}
            <div className="mt-3.5 border-t border-slate-100 pt-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-600">Mouth Aperture</span>
                <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums text-slate-500">
                  <span ref={telemetryDbRef}>-60 dB</span>
                  <span aria-hidden="true">·</span>
                  <span ref={telemetryHzRef}>0 Hz</span>
                  <span aria-hidden="true">·</span>
                  <span ref={telemetryOpenPctRef} className="font-semibold text-slate-900">
                    0%
                  </span>
                </div>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  ref={telemetryBarRef}
                  className="h-full rounded-full bg-blue-600"
                  style={{ width: '0%' }}
                />
              </div>
            </div>

            {/* Stage Transport & Rig Controls */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={isRecording ? stopRecording : startRecording}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isRecording
                      ? 'border-red-300 bg-red-50 text-red-700 hover:bg-red-100'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      isRecording ? 'bg-red-600' : 'bg-slate-400'
                    }`}
                  />
                  {isRecording ? 'Stop Recording' : 'Record'}
                </button>

                <button
                  type="button"
                  onClick={handleTogglePip}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isPipActive
                      ? 'border-blue-300 bg-blue-50 text-blue-700'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <PictureInPicture2 className="h-3.5 w-3.5" />
                  {isPipActive ? 'Close Pop-Out' : 'Pop Out'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (avatarScale < 0.9) {
                      setAvatarScale(1.0);
                      setAvatarScaleInput('1.00');
                      setAvatarOffsetY(0);
                    } else {
                      setAvatarScale(0.65);
                      setAvatarScaleInput('0.65');
                      setAvatarOffsetY(0);
                    }
                  }}
                  title="Toggle Dwarf Mode (小矮人模式: 缩小人物至 65% 身形并贴地站立)"
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    avatarScale < 0.9
                      ? 'border-indigo-300 bg-indigo-50 text-indigo-700 font-semibold'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <PersonStanding className="h-3.5 w-3.5 text-indigo-600" />
                  {avatarScale < 0.9 ? `Dwarf (${Math.round(avatarScale * 100)}%)` : 'Dwarf Mode (小矮人)'}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <div className="inline-flex items-center">
                  <button
                    type="button"
                    onClick={handleToggleEditingAnchors}
                    className={`inline-flex items-center gap-1.5 rounded-l-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      editingAnchors
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    {editingAnchors ? 'Done Anchors' : 'Edit Anchors'}
                  </button>
                  <button
                    type="button"
                    onClick={
                      editingAnchors
                        ? handleToggleAnchorFullscreen
                        : handleOpenFullscreenAnchorEditor
                    }
                    title="Edit anchors in full screen (F)"
                    aria-label="Edit anchors in full screen"
                    className={`inline-flex items-center justify-center rounded-r-lg border border-l-0 px-2 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      editingAnchors && anchorFullscreen
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    {editingAnchors && anchorFullscreen ? (
                      <Minimize2 className="h-3.5 w-3.5" />
                    ) : (
                      <Maximize2 className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>

                <div className="inline-flex items-center">
                  <button
                    type="button"
                    onClick={() => setSubtitlesEnabled((v) => !v)}
                    className={`inline-flex items-center gap-1.5 border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      subtitlesEnabled
                        ? 'rounded-l-lg border-blue-300 bg-blue-50 text-blue-700'
                        : 'rounded-lg border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Captions className="h-3.5 w-3.5" />
                    Captions
                  </button>
                  {subtitlesEnabled && (
                    <select
                      aria-label="Subtitle style"
                      value={subtitleStyle}
                      onChange={(e) =>
                        setSubtitleStyle(e.target.value as SubtitleStyle)
                      }
                      title="Subtitle visual style"
                      className="rounded-r-lg border border-l-0 border-blue-300 bg-blue-50/70 px-1.5 py-1.5 text-xs font-medium text-blue-800 focus:outline-none cursor-pointer"
                    >
                      <option value="classic">Classic</option>
                      <option value="cinema">Cinema</option>
                      <option value="minimal">Bold Gold</option>
                    </select>
                  )}
                </div>
              </div>
            </div>

            {recordedClipUrl && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
                <div className="text-xs font-medium text-slate-700 tabular-nums">
                  Recorded clip ready ({formatDuration(recordingSec)})
                </div>
                <button
                  type="button"
                  onClick={() => handleDownloadFile(recordedClipUrl, `voxframe-${selectedPresetId}.webm`)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download WebM
                </button>
              </div>
            )}
          </div>

          {/* Right Column: Unified Domain-First Studio Workbench (7 cols) */}
          <div className="lg:col-span-7">
            <div className="overflow-hidden rounded-xl border border-slate-200/90 bg-white">
              {/* Workbench Workspace Switcher */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/90 bg-slate-50/60 px-4 pt-2.5 sm:px-5">
                <div className="flex items-center gap-1 overflow-x-auto">
                  {(
                    [
                      { id: 'voice', label: 'Voice & Audio', icon: AudioLines },
                      { id: 'cast', label: 'Cast & Calibration', icon: ImagePlus },
                      { id: 'oral', label: '口型与齿舌', icon: SlidersHorizontal },
                      { id: 'performance', label: 'Performance & Rig', icon: Smile },
                      { id: 'export', label: '25fps Export', icon: Film },
                    ] as const
                  ).map((tab) => {
                    const Icon = tab.icon;
                    const active = studioInspectorTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                          setStudioInspectorTab(tab.id);
                          if (tab.id === 'oral' && !isLiveRef.current) {
                            setOralDebugActive(true);
                          }
                        }}
                        className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          active
                            ? 'border-blue-600 text-slate-950 font-semibold'
                            : 'border-transparent text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        <Icon
                          className={`h-3.5 w-3.5 ${
                            active ? 'text-blue-600' : 'text-slate-400'
                          }`}
                        />
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                <div className="hidden pb-2 text-[11px] text-slate-500 sm:flex items-center gap-1.5">
                  <span className="capitalize font-medium text-slate-700">
                    {avatarExpression}
                  </span>
                  {Math.abs(eyebrowRaise) > 0.005 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        Brow {eyebrowRaise > 0 ? '+' : ''}
                        {Math.round(eyebrowRaise * 100)}%
                      </span>
                    </>
                  )}
                  {avatarScale < 0.99 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono font-medium text-indigo-700 tabular-nums">
                        Dwarf {Math.round(avatarScale * 100)}%
                      </span>
                    </>
                  )}
                </div>
              </div>


            {/* Cast & Calibration Tab: Portraits, AI Landmarks, Mouth Calibration & Profiles */}
            {studioInspectorTab === 'cast' && (
              <div id="presets" className="divide-y divide-slate-100 p-5">
                {/* Group A: Portrait Source & AI Landmark Detection */}
                <div className="pb-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900">
                        Portrait Source &amp; Landmarks
                      </h2>
                      <p className="text-[11px] text-slate-500">
                        Upload any human or animal portrait, or choose a studio sample below
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleToggleAutoDetectMouth}
                        aria-pressed={autoDetectMouth}
                        title="Toggle automatic mouth & face detection when uploading a photo"
                        className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          autoDetectMouth
                            ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                            : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        Auto-Detect {autoDetectMouth ? 'On' : 'Off'}
                      </button>
                      <button
                        type="button"
                        onClick={handleReanalyzeCurrent}
                        disabled={isAnalyzingFace}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-blue-600 transition-colors hover:bg-blue-50/60 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                      >
                        <RefreshCw
                          className={`h-3 w-3 ${isAnalyzingFace ? 'animate-spin' : ''}`}
                        />
                        Detect Mouth
                      </button>
                    </div>
                  </div>

              {/* Upload Dropzone */}
              <label
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingFile(true);
                }}
                onDragLeave={() => setIsDraggingFile(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingFile(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) handlePhotoUpload(file);
                }}
                className={`mt-3 flex cursor-pointer items-center gap-3.5 rounded-lg border border-dashed p-3.5 transition-colors ${
                  isDraggingFile
                    ? 'border-blue-600 bg-blue-50/70'
                    : 'border-slate-300 bg-slate-50 hover:border-slate-400 hover:bg-slate-100/70'
                }`}
              >
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handlePhotoUpload(file);
                    e.target.value = '';
                  }}
                />
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white text-slate-700 shadow-xs ring-1 ring-slate-200">
                  <ImagePlus className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-slate-900">
                    Upload human or animal photo
                  </p>
                  <p className="truncate text-xs text-slate-500">
                    {autoDetectMouth
                      ? 'JPG, PNG, or WebP · Auto-detects mouth & eyes on upload'
                      : 'JPG, PNG, or WebP · Manual anchors mode (auto-detect off)'}
                  </p>
                </div>
                <span className="rounded-md bg-white px-2.5 py-1 text-xs font-medium text-slate-700 ring-1 ring-slate-200 whitespace-nowrap">
                  Browse
                </span>
              </label>

              {!analysis.detected &&
                selectedPresetId === 'custom' &&
                !isAnalyzingFace &&
                !analyzeError && (
                  <p className="mt-2.5 text-xs text-slate-600">
                    Manual mode active — drag markers on the portrait to align the mouth, or click{' '}
                    <button
                      type="button"
                      onClick={handleReanalyzeCurrent}
                      className="font-medium text-blue-600 hover:underline"
                    >
                      Detect Mouth
                    </button>{' '}
                    anytime.
                  </p>
                )}

              {selectedPresetId === 'custom' && (
                <div className="mt-3 pt-3 border-t border-slate-100">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={portraitSaveName}
                      onChange={(e) => setPortraitSaveName(e.target.value)}
                      placeholder="Name photo (e.g. Octopus)"
                      className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleSaveUploadedPortrait}
                      disabled={isSavingPortrait}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                    >
                      <Save className="h-3.5 w-3.5" />
                      {isSavingPortrait
                        ? 'Saving...'
                        : activeSavedPortraitId
                          ? 'Update Saved'
                          : 'Save Photo'}
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadCurrentPic}
                      title="Download uploaded picture file"
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download
                    </button>
                  </div>
                  {portraitSaveNotice && (
                    <p className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                      <Check className="h-3 w-3" />
                      {portraitSaveNotice}
                    </p>
                  )}
                </div>
              )}

              {analyzeError && (
                <p className="mt-2.5 text-xs font-medium text-red-600">
                  {analyzeError}
                </p>
              )}

                </div>

                {/* Group B: Sample Faces & Saved Portraits */}
                <div className="py-5 space-y-4">
                  <div>
                    <p className="text-xs font-semibold text-slate-800">
                      Quick Sample Faces
                    </p>
                <div className="mt-2 grid grid-cols-5 gap-2">
                  {AVATAR_PRESETS.map((preset) => {
                    const active = selectedPresetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleSelectPreset(preset.id)}
                        className={`group flex flex-col overflow-hidden rounded-lg border text-left transition-colors ${
                          active
                            ? 'border-blue-600 ring-1 ring-blue-600'
                            : 'border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div className="aspect-square w-full overflow-hidden bg-slate-100">
                          <img
                            src={preset.imageUrl}
                            alt={preset.name}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                          />
                        </div>
                        <span className="truncate px-1.5 py-1 text-[11px] font-medium text-slate-700">
                          {preset.name.split(' ')[0]}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Saved Uploaded Photos */}
              {savedPortraits.length > 0 && (
                <div className="mt-4 border-t border-slate-100 pt-3.5">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-medium text-slate-500">
                      Saved Uploaded Photos ({savedPortraits.length})
                    </p>
                  </div>
                  <div className="mt-2 grid grid-cols-4 gap-2 sm:grid-cols-5">
                    {savedPortraits.map((item) => {
                      const active =
                        selectedPresetId === 'custom' &&
                        activeSavedPortraitId === item.id;
                      return (
                        <div
                          key={item.id}
                          className={`group relative flex flex-col overflow-hidden rounded-lg border transition-colors ${
                            active
                              ? 'border-blue-600 ring-1 ring-blue-600'
                              : 'border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => handleApplySavedPortrait(item)}
                            className="flex flex-1 flex-col text-left cursor-pointer"
                            title={`Load ${item.name}`}
                          >
                            <div className="aspect-square w-full overflow-hidden bg-slate-100">
                              <img
                                src={item.thumbnailDataUrl || item.imageDataUrl}
                                alt={item.name}
                                className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                              />
                            </div>
                            <span className="truncate px-1.5 py-1 text-[11px] font-medium text-slate-700">
                              {item.name}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteSavedPortrait(item.id);
                            }}
                            title={`Delete ${item.name}`}
                            aria-label={`Delete ${item.name}`}
                            className="absolute top-1 right-1 rounded bg-slate-950/70 p-1 text-white opacity-0 transition-opacity group-hover:opacity-100 hover:bg-red-600 cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

                </div>

                {/* Group C: Lip & Teeth Kinematics */}
                <div className="py-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-col gap-0.5">
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-semibold text-slate-900">
                          Mouth &amp; Teeth Calibration
                        </h3>
                        <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700 ring-1 ring-blue-700/10">
                          Active Profile: {activeAnchorConfig ? activeAnchorConfig.name : 'Unsaved / Custom'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Articulation sensitivity, response speed, anti-jitter damping, audio lead, teeth, eyebrows, and stature/dwarf settings saved to active archive profile
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSensitivity(1.25);
                          setSensitivityInput('1.25');
                          setSmoothing(0.25);
                          setMouthResponse(1.25);
                          setMouthDamping(0.25);
                          setVisualLeadFrames(VISUAL_AUDIO_LEAD_FRAMES_25FPS);
                          setVisualLeadInput(VISUAL_AUDIO_LEAD_FRAMES_25FPS.toFixed(2));
                          setTeethBalance(1.0);
                          setTeethGap(1.0);
                          setEyebrowRaise(0);
                          setAvatarScale(1.0);
                          setAvatarScaleInput('1.00');
                          setAvatarOffsetY(0);
                          setBackdropMode('ambient-blur');
                        }}
                        className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                      >
                        Reset Defaults
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveAnchorConfig()}
                        className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                      >
                        <Save className="h-3 w-3" />
                        Save to Profile
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-x-5 gap-y-3.5 sm:grid-cols-3">
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <label
                          htmlFor="jaw-sensitivity"
                          title="Direct lip & jaw opening sensitivity multiplier"
                          className="font-medium text-slate-700"
                        >
                          Lip Sensitivity
                        </label>
                        <div className="flex items-center gap-1">
                          <input
                            id="jaw-sensitivity-number"
                            type="number"
                            min={0}
                            max={3.0}
                            step={0.05}
                            value={sensitivityInput}
                            aria-label="Lip Sensitivity multiplier"
                            onChange={(e) => {
                              const raw = e.target.value;
                              setSensitivityInput(raw);
                              if (raw.trim() === '' || raw === '.' || raw === '-.') {
                                return;
                              }
                              const num = Number(raw);
                              if (Number.isFinite(num)) {
                                const clamped = Math.round(Math.max(0, Math.min(3.0, num)) * 100) / 100;
                                setSensitivity(clamped);
                              }
                            }}
                            onBlur={() => {
                              const num = Number(sensitivityInput);
                              const next = Number.isFinite(num)
                                ? Math.round(Math.max(0, Math.min(3.0, num)) * 100) / 100
                                : sensitivity;
                              setSensitivity(next);
                              setSensitivityInput(next.toFixed(2));
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                (e.currentTarget as HTMLInputElement).blur();
                              }
                            }}
                            className="w-16 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-right font-mono text-[11px] tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none"
                          />
                          <span className="font-mono text-[11px] text-slate-500">x</span>
                        </div>
                      </div>
                      <input
                        id="jaw-sensitivity"
                        type="range"
                        min={0}
                        max={2.2}
                        step={0.05}
                        value={sensitivity}
                        onChange={(e) => {
                          const next = Math.round(Number(e.target.value) * 100) / 100;
                          setSensitivity(next);
                          setSensitivityInput(next.toFixed(2));
                        }}
                        title="Direct lip & jaw opening sensitivity multiplier"
                        className="mt-2 h-1.5 w-full cursor-pointer"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-xs">
                        <label
                          htmlFor="mouth-response"
                          title="Jaw & lip tracking speed — raise for zero-lag snappy speech transitions, lower for heavier inertia"
                          className="font-medium text-slate-700"
                        >
                          Jaw Response
                        </label>
                        <span className="font-mono tabular-nums text-slate-900">
                          {mouthResponse.toFixed(2)}x
                        </span>
                      </div>
                      <input
                        id="mouth-response"
                        type="range"
                        min={0.5}
                        max={2.5}
                        step={0.05}
                        value={mouthResponse}
                        onChange={(e) => setMouthResponse(Number(e.target.value))}
                        title="Jaw & lip tracking speed — raise for zero-lag snappy transitions"
                        className="mt-2 h-1.5 w-full cursor-pointer"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-xs">
                        <label
                          htmlFor="mouth-damping"
                          title="Anti-jitter & C1 turnaround damping — 0% disables extra corner/mic-envelope delay; raise to smooth fast wide chatter"
                          className="font-medium text-slate-700"
                        >
                          Anti-Jitter Damping
                        </label>
                        <span className="font-mono tabular-nums text-slate-900">
                          {Math.round(mouthDamping * 100)}%
                        </span>
                      </div>
                      <input
                        id="mouth-damping"
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={mouthDamping}
                        onChange={(e) => setMouthDamping(Number(e.target.value))}
                        title="Anti-jitter & C1 turnaround damping — 0% for lowest lag, raise to tame rapid jitter"
                        className="mt-2 h-1.5 w-full cursor-pointer"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-xs">
                        <label
                          htmlFor="mouth-smoothing"
                          title="Filter smoothing strength — 0% passes direct curves cleanly; raise to blend noisy mic audio"
                          className="font-medium text-slate-700"
                        >
                          Smoothing
                        </label>
                        <span className="font-mono tabular-nums text-slate-900">
                          {Math.round(smoothing * 100)}%
                        </span>
                      </div>
                      <input
                        id="mouth-smoothing"
                        type="range"
                        min={0}
                        max={0.85}
                        step={0.05}
                        value={smoothing}
                        onChange={(e) => setSmoothing(Number(e.target.value))}
                        className="mt-2 h-1.5 w-full cursor-pointer"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <label
                          htmlFor="visual-lead-frames"
                          title="Shifts mouth keyframes relative to audio at 25fps (+ = mouth leads audio, - = mouth delays; 0.05f = 2ms)"
                          className="font-medium text-slate-700"
                        >
                          Audio Lead
                        </label>
                        <div className="flex items-center gap-1">
                          <span className="font-mono text-[10px] tabular-nums text-slate-400">
                            ({Math.round(visualLeadFrames * 40) >= 0 ? '+' : ''}
                            {Math.round(visualLeadFrames * 40)}ms)
                          </span>
                          <input
                            id="visual-lead-number"
                            type="number"
                            min={-10}
                            max={15}
                            step={0.05}
                            value={visualLeadInput}
                            aria-label="Audio Lead in frames (25fps)"
                            onChange={(e) => {
                              const raw = e.target.value;
                              setVisualLeadInput(raw);
                              if (raw.trim() === '' || raw === '-' || raw === '.' || raw === '-.') {
                                return;
                              }
                              const num = Number(raw);
                              if (Number.isFinite(num)) {
                                const clamped = Math.round(Math.max(-10, Math.min(15, num)) * 100) / 100;
                                setVisualLeadFrames(clamped);
                              }
                            }}
                            onBlur={() => {
                              const num = Number(visualLeadInput);
                              const next = Number.isFinite(num)
                                ? Math.round(Math.max(-10, Math.min(15, num)) * 100) / 100
                                : visualLeadFrames;
                              setVisualLeadFrames(next);
                              setVisualLeadInput(next.toFixed(2));
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                (e.currentTarget as HTMLInputElement).blur();
                              }
                            }}
                            className="w-16 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-right font-mono text-[11px] tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none"
                          />
                          <span className="font-mono text-[11px] text-slate-500">f</span>
                        </div>
                      </div>
                      <input
                        id="visual-lead-frames"
                        type="range"
                        min={-10}
                        max={15}
                        step={0.05}
                        value={visualLeadFrames}
                        onChange={(e) => {
                          const next = Math.round(Number(e.target.value) * 100) / 100;
                          setVisualLeadFrames(next);
                          setVisualLeadInput(next.toFixed(2));
                        }}
                        className="mt-2 h-1.5 w-full cursor-pointer"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-x-5 gap-y-3.5 border-t border-slate-100 pt-3.5 sm:grid-cols-2">
                    <div>
                      <div className="flex items-center justify-between text-xs">
                        <label
                          htmlFor="teeth-balance"
                          className="font-medium text-slate-700"
                        >
                          Teeth Balance
                        </label>
                        <span className="font-mono tabular-nums text-slate-900">
                          {teethBalance.toFixed(2)}x
                        </span>
                      </div>
                      <input
                        id="teeth-balance"
                        type="range"
                        min={0.7}
                        max={1.3}
                        step={0.05}
                        value={teethBalance}
                        onChange={(e) => setTeethBalance(Number(e.target.value))}
                        className="mt-2 h-1.5 w-full cursor-pointer"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-xs">
                        <label
                          htmlFor="teeth-gap"
                          className="font-medium text-slate-700"
                        >
                          Teeth Gap
                        </label>
                        <span className="font-mono tabular-nums text-slate-900">
                          {teethGap.toFixed(2)}x
                        </span>
                      </div>
                      <input
                        id="teeth-gap"
                        type="range"
                        min={-2}
                        max={3}
                        step={0.05}
                        value={teethGap}
                        onChange={(e) => setTeethGap(Number(e.target.value))}
                        className="mt-2 h-1.5 w-full cursor-pointer"
                      />
                    </div>
                  </div>

                  {/* Quick Expressive Mouth Config: Big Laugh & O-Pucker */}
                  <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-semibold text-slate-900">
                        大笑与 O 型嘟嘴快捷配置（Big Laugh &amp; O-Pucker）
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            const preset = ORAL_VISEME_PRESETS.find((p) => p.id === 'big-laugh');
                            if (preset) {
                              setOralDebugActive(true);
                              setOralDebugAutoCycle(false);
                              setOralDebugParams(preset.pose);
                            }
                          }}
                          className="rounded border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-900 hover:bg-amber-100 cursor-pointer"
                        >
                          预览大笑
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const preset = ORAL_VISEME_PRESETS.find((p) => p.id === 'o-pucker');
                            if (preset) {
                              setOralDebugActive(true);
                              setOralDebugAutoCycle(false);
                              setOralDebugParams(preset.pose);
                            }
                          }}
                          className="rounded border border-rose-300 bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-900 hover:bg-rose-100 cursor-pointer"
                        >
                          预览 O 型嘟嘴
                        </button>
                        {oralDebugActive && (
                          <button
                            type="button"
                            onClick={() => setOralDebugActive(false)}
                            className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            关闭预览
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setStudioInspectorTab('oral')}
                          className="rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 cursor-pointer"
                        >
                          打开口腔与大笑/嘟嘴精细配置
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-x-5 gap-y-2.5 sm:grid-cols-2">
                      <div>
                        <div className="flex items-center justify-between text-[11.5px]">
                          <label htmlFor="quick-laugh-width" className="font-medium text-slate-700">
                            大笑展宽 Width Boost
                          </label>
                          <span className="font-mono tabular-nums text-slate-900">
                            {mouthExpressiveConfig.bigLaugh.widthBoost.toFixed(2)}x
                          </span>
                        </div>
                        <input
                          id="quick-laugh-width"
                          type="range"
                          min={0.7}
                          max={2.2}
                          step={0.05}
                          value={mouthExpressiveConfig.bigLaugh.widthBoost}
                          onChange={(e) =>
                            setMouthExpressiveConfig((prev) => ({
                              ...prev,
                              bigLaugh: { ...prev.bigLaugh, widthBoost: Number(e.target.value) },
                            }))
                          }
                          className="mt-1 h-1.5 w-full accent-amber-600 cursor-pointer"
                        />
                      </div>

                      <div>
                        <div className="flex items-center justify-between text-[11.5px]">
                          <label htmlFor="quick-laugh-corner" className="font-medium text-slate-700">
                            嘴角上扬 Corner Lift
                          </label>
                          <span className="font-mono tabular-nums text-slate-900">
                            {mouthExpressiveConfig.bigLaugh.cornerLift.toFixed(2)}x
                          </span>
                        </div>
                        <input
                          id="quick-laugh-corner"
                          type="range"
                          min={0}
                          max={2.5}
                          step={0.05}
                          value={mouthExpressiveConfig.bigLaugh.cornerLift}
                          onChange={(e) =>
                            setMouthExpressiveConfig((prev) => ({
                              ...prev,
                              bigLaugh: { ...prev.bigLaugh, cornerLift: Number(e.target.value) },
                            }))
                          }
                          className="mt-1 h-1.5 w-full accent-amber-600 cursor-pointer"
                        />
                      </div>

                      <div>
                        <div className="flex items-center justify-between text-[11.5px]">
                          <label htmlFor="quick-pucker-pinch" className="font-medium text-slate-700">
                            嘟嘴收窄 O-Pinch Width
                          </label>
                          <span className="font-mono tabular-nums text-slate-900">
                            {mouthExpressiveConfig.oPucker.pinchStrength.toFixed(2)}x
                          </span>
                        </div>
                        <input
                          id="quick-pucker-pinch"
                          type="range"
                          min={0.4}
                          max={2.2}
                          step={0.05}
                          value={mouthExpressiveConfig.oPucker.pinchStrength}
                          onChange={(e) =>
                            setMouthExpressiveConfig((prev) => ({
                              ...prev,
                              oPucker: { ...prev.oPucker, pinchStrength: Number(e.target.value) },
                            }))
                          }
                          className="mt-1 h-1.5 w-full accent-rose-600 cursor-pointer"
                        />
                      </div>

                      <div>
                        <div className="flex items-center justify-between text-[11.5px]">
                          <label htmlFor="quick-pucker-protrude" className="font-medium text-slate-700">
                            嘟唇前凸 Lip Cushion
                          </label>
                          <span className="font-mono tabular-nums text-slate-900">
                            {mouthExpressiveConfig.oPucker.lipProtrusion.toFixed(2)}x
                          </span>
                        </div>
                        <input
                          id="quick-pucker-protrude"
                          type="range"
                          min={0}
                          max={2.2}
                          step={0.05}
                          value={mouthExpressiveConfig.oPucker.lipProtrusion}
                          onChange={(e) =>
                            setMouthExpressiveConfig((prev) => ({
                              ...prev,
                              oPucker: { ...prev.oPucker, lipProtrusion: Number(e.target.value) },
                            }))
                          }
                          className="mt-1 h-1.5 w-full accent-rose-600 cursor-pointer"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Independent Eye Shape Mask, Eyelid Closure (0-100%) & Pupil/Iris Customization */}
                  {(() => {
                    const syncBothEyes = landmarks.syncBothEyes !== false;
                    const effectiveTarget: 'both' | 'left' | 'right' = syncBothEyes
                      ? 'both'
                      : irisScaleTarget;
                    const leftEyeCfg = getEyeCustomConfig(landmarks, 'left');
                    const rightEyeCfg = getEyeCustomConfig(landmarks, 'right');
                    const activeCfg = effectiveTarget === 'right' ? rightEyeCfg : leftEyeCfg;
                    const pupilRefSide: 'left' | 'right' =
                      effectiveTarget === 'right' ? 'right' : 'left';
                    const avgClosure =
                      effectiveTarget === 'right'
                        ? rightEyeCfg.eyelidClosure
                        : effectiveTarget === 'left'
                          ? leftEyeCfg.eyelidClosure
                          : (leftEyeCfg.eyelidClosure + rightEyeCfg.eyelidClosure) * 0.5;
                    const avgMaxClosure =
                      effectiveTarget === 'right'
                        ? rightEyeCfg.maxEyelidClosure
                        : effectiveTarget === 'left'
                          ? leftEyeCfg.maxEyelidClosure
                          : (leftEyeCfg.maxEyelidClosure + rightEyeCfg.maxEyelidClosure) * 0.5;
                    const displayPupilX =
                      pupilRefSide === 'right'
                        ? rightEyeCfg.pupilOffsetX
                        : leftEyeCfg.pupilOffsetX;
                    const displayPupilY =
                      pupilRefSide === 'right'
                        ? rightEyeCfg.pupilOffsetY
                        : leftEyeCfg.pupilOffsetY;
                    const activePreset: EyeMaskPreset =
                      effectiveTarget === 'both'
                        ? leftEyeCfg.maskPreset === rightEyeCfg.maskPreset
                          ? leftEyeCfg.maskPreset
                          : 'custom'
                        : activeCfg.maskPreset;

                    const cssToHex = (css?: string, fallback = '#d8b49e'): string => {
                      if (!css) return fallback;
                      const trim = css.trim();
                      if (/^#[0-9a-fA-F]{6}$/.test(trim)) return trim.toLowerCase();
                      const m = trim.match(/(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
                      if (!m) return fallback;
                      const to2 = (n: number) =>
                        Math.max(0, Math.min(255, Math.round(n)))
                          .toString(16)
                          .padStart(2, '0');
                      return `#${to2(Number(m[1]))}${to2(Number(m[2]))}${to2(Number(m[3]))}`;
                    };
                    const autoSampledLidHex = cssToHex(
                      effectiveTarget === 'right'
                        ? bufferRef.current?.eyelidColorRight
                        : bufferRef.current?.eyelidColorLeft,
                      '#d8b49e'
                    );
                    const currentLidColorValue = activeCfg.eyelidColor ?? 'auto';
                    const lidPickerHex =
                      currentLidColorValue !== 'auto' && /^#[0-9a-fA-F]{6}$/.test(currentLidColorValue)
                        ? currentLidColorValue
                        : autoSampledLidHex;
                    const currentIrisColorValue = activeCfg.irisColor ?? 'auto';
                    const irisPickerHex =
                      currentIrisColorValue !== 'auto' && /^#[0-9a-fA-F]{6}$/.test(currentIrisColorValue)
                        ? currentIrisColorValue
                        : '#3d2419';
                    const currentLidShadow = activeCfg.eyelidShadow ?? 1.0;

                    const applyPadPointer = (e: React.PointerEvent<HTMLDivElement>) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      if (rect.width <= 0 || rect.height <= 0) return;
                      let nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
                      let ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
                      const mag = Math.hypot(nx, ny);
                      if (mag > 1) {
                        nx /= mag;
                        ny /= mag;
                      }
                      if (Math.hypot(nx, ny) < 0.06) {
                        nx = 0;
                        ny = 0;
                      }
                      handleUpdateSymmetricPupilPosition(
                        pupilRefSide,
                        Math.round(nx * 100) / 100,
                        Math.round(ny * 100) / 100
                      );
                    };

                    return (
                      <div className="border-t border-slate-100 pt-4 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h4 className="text-xs font-semibold text-slate-900">
                              Eye Shape Mask, Eyelid Color &amp; Pupil Position
                            </h4>
                            <p className="text-[11px] text-slate-500">
                              自定义眼帘颜色、瞳孔与眼型，可开启「保持双眼一致」避免左右色差或单眼变黑
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                handleToggleSyncBothEyes(
                                  !syncBothEyes,
                                  irisScaleTarget === 'right' ? 'right' : 'left'
                                )
                              }
                              aria-pressed={syncBothEyes}
                              className={`rounded-md border px-2 py-1 text-[10px] font-semibold transition-colors cursor-pointer ${
                                syncBothEyes
                                  ? 'border-cyan-600 bg-cyan-600 text-white'
                                  : 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                              }`}
                            >
                              {syncBothEyes ? '双眼样式一致 · 已锁定' : '左右独立编辑中'}
                            </button>
                            {!syncBothEyes && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleToggleSyncBothEyes(
                                    true,
                                    irisScaleTarget === 'right' ? 'right' : 'left'
                                  )
                                }
                                className="rounded-md border border-cyan-200 bg-cyan-50 px-2 py-1 text-[10px] font-medium text-cyan-700 hover:bg-cyan-100 cursor-pointer"
                              >
                                一键同步双眼
                              </button>
                            )}
                            {!syncBothEyes && (
                              <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5 text-[10px]">
                                {(
                                  [
                                    { id: 'both', label: 'Both' },
                                    { id: 'left', label: 'Left' },
                                    { id: 'right', label: 'Right' },
                                  ] as const
                                ).map((opt) => (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() => setIrisScaleTarget(opt.id)}
                                    className={`rounded px-2 py-0.5 font-medium transition-colors cursor-pointer ${
                                      irisScaleTarget === opt.id
                                        ? 'bg-cyan-600 text-white'
                                        : 'text-slate-600 hover:bg-white'
                                    }`}
                                  >
                                    {opt.label}
                                  </button>
                                ))}
                              </div>
                            )}
                            <button
                              type="button"
                              onClick={() => setPreviewEyeInEditor((v) => !v)}
                              aria-pressed={previewEyeInEditor}
                              className={`rounded-md border px-2 py-1 text-[10px] font-medium transition-colors cursor-pointer ${
                                previewEyeInEditor
                                  ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                              }`}
                            >
                              Preview {previewEyeInEditor ? 'On' : 'Off'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleResetEyeCustomization(effectiveTarget)}
                              className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                            >
                              Reset
                            </button>
                          </div>
                        </div>

                        {/* 1) Initial & Max Eyelid Closure (0-100%) */}
                        <div className="grid gap-x-4 gap-y-2.5 sm:grid-cols-2">
                          <div>
                            <div className="flex items-center justify-between text-xs">
                              <label
                                htmlFor="initial-eyelid-closure"
                                className="font-medium text-slate-700"
                              >
                                Initial Eyelid Closure
                              </label>
                              <span className="font-mono tabular-nums text-slate-900">
                                {effectiveTarget === 'left'
                                  ? `${Math.round(leftEyeCfg.eyelidClosure * 100)}%`
                                  : effectiveTarget === 'right'
                                    ? `${Math.round(rightEyeCfg.eyelidClosure * 100)}%`
                                    : Math.round(leftEyeCfg.eyelidClosure * 100) ===
                                        Math.round(rightEyeCfg.eyelidClosure * 100)
                                      ? `${Math.round(leftEyeCfg.eyelidClosure * 100)}%`
                                      : `L ${Math.round(leftEyeCfg.eyelidClosure * 100)}% · R ${Math.round(rightEyeCfg.eyelidClosure * 100)}%`}
                              </span>
                            </div>
                            <input
                              id="initial-eyelid-closure"
                              type="range"
                              min={0}
                              max={100}
                              step={1}
                              value={Math.round(avgClosure * 100)}
                              onChange={(e) => {
                                const nextCl = Number(e.target.value) / 100;
                                handleUpdateEyeCustomConfig(
                                  (cur) => ({
                                    ...cur,
                                    eyelidClosure: nextCl,
                                    maxEyelidClosure: Math.max(cur.maxEyelidClosure, nextCl),
                                  }),
                                  effectiveTarget
                                );
                              }}
                              className="mt-1.5 h-1.5 w-full cursor-pointer accent-emerald-600"
                            />
                          </div>

                          <div>
                            <div className="flex items-center justify-between text-xs">
                              <label
                                htmlFor="max-eyelid-closure"
                                className="font-medium text-slate-700"
                              >
                                Max Eyelid Closure
                              </label>
                              <span className="font-mono tabular-nums text-slate-900">
                                {effectiveTarget === 'left'
                                  ? `${Math.round(leftEyeCfg.maxEyelidClosure * 100)}%`
                                  : effectiveTarget === 'right'
                                    ? `${Math.round(rightEyeCfg.maxEyelidClosure * 100)}%`
                                    : Math.round(leftEyeCfg.maxEyelidClosure * 100) ===
                                        Math.round(rightEyeCfg.maxEyelidClosure * 100)
                                      ? `${Math.round(leftEyeCfg.maxEyelidClosure * 100)}%`
                                      : `L ${Math.round(leftEyeCfg.maxEyelidClosure * 100)}% · R ${Math.round(rightEyeCfg.maxEyelidClosure * 100)}%`}
                              </span>
                            </div>
                            <input
                              id="max-eyelid-closure"
                              type="range"
                              min={0}
                              max={100}
                              step={1}
                              value={Math.round(avgMaxClosure * 100)}
                              onPointerDown={() => {
                                previewMaxClosureRef.current = true;
                                setPreviewMaxClosure(true);
                              }}
                              onPointerUp={() => {
                                previewMaxClosureRef.current = false;
                                setPreviewMaxClosure(false);
                              }}
                              onPointerCancel={() => {
                                previewMaxClosureRef.current = false;
                                setPreviewMaxClosure(false);
                              }}
                              onBlur={() => {
                                previewMaxClosureRef.current = false;
                                setPreviewMaxClosure(false);
                              }}
                              onChange={(e) => {
                                const nextMax = Number(e.target.value) / 100;
                                handleUpdateEyeCustomConfig(
                                  (cur) => ({
                                    ...cur,
                                    eyelidClosure: Math.min(cur.eyelidClosure, nextMax),
                                    maxEyelidClosure: nextMax,
                                  }),
                                  effectiveTarget
                                );
                              }}
                              className="mt-1.5 h-1.5 w-full cursor-pointer accent-amber-600"
                            />
                          </div>
                        </div>

                        {/* Animation Character Eye Style + Eyelid Color & Iris Customization */}
                        <div className="rounded-lg border border-purple-200 bg-purple-50/40 p-3 space-y-3">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-slate-800 flex items-center gap-1.5">
                              <Sparkles className="h-3.5 w-3.5 text-purple-600" />
                              Animation Eye Style &amp; Color (眼睛与眼帘样式自定义)
                            </span>
                            <span className="text-[11px] font-medium text-purple-700 capitalize">
                              {activeCfg.eyeStyle ?? 'standard'}
                            </span>
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                            {(
                              [
                                { id: 'standard', zh: '写实/自然' },
                                { id: 'anime', zh: '动漫炫光' },
                                { id: 'chibi', zh: 'Q版大眼' },
                                { id: 'cartoon', zh: '美漫向量' },
                              ] as const
                            ).map((st) => (
                              <button
                                key={st.id}
                                type="button"
                                onClick={() => {
                                  handleUpdateEyeCustomConfig(
                                    (cur) => ({ ...cur, eyeStyle: st.id }),
                                    effectiveTarget
                                  );
                                }}
                                className={`rounded-md border px-2 py-1.5 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                                  (activeCfg.eyeStyle ?? 'standard') === st.id
                                    ? 'border-purple-600 bg-purple-600 text-white shadow-xs'
                                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                                }`}
                              >
                                {st.zh}
                              </button>
                            ))}
                          </div>

                          {/* Eyelid Color + Eyelid Crease Shadow */}
                          <div className="border-t border-purple-200/70 pt-2.5 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[11px] font-semibold text-slate-700">
                                Eyelid Color (眼帘颜色 / 眼皮底色)
                              </span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUpdateEyeCustomConfig(
                                      (cur) => ({ ...cur, eyelidColor: 'auto' }),
                                      effectiveTarget
                                    )
                                  }
                                  className={`rounded border px-2 py-0.5 text-[10.5px] font-medium cursor-pointer ${
                                    currentLidColorValue === 'auto'
                                      ? 'border-purple-600 bg-purple-600 text-white'
                                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                                  }`}
                                >
                                  自动肤色 (Auto)
                                </button>
                                <input
                                  type="color"
                                  aria-label="Custom eyelid color"
                                  value={lidPickerHex}
                                  onChange={(e) =>
                                    handleUpdateEyeCustomConfig(
                                      (cur) => ({ ...cur, eyelidColor: e.target.value }),
                                      effectiveTarget
                                    )
                                  }
                                  className="h-6 w-7 cursor-pointer rounded border border-slate-300 bg-white p-0.5"
                                />
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              {[
                                { hex: '#f1d4c4', label: '浅米肤 Porcelain' },
                                { hex: '#e4b398', label: '暖蜜桃 Warm Peach' },
                                { hex: '#cf9b7c', label: '自然小麦 Honey Tan' },
                                { hex: '#d89ca6', label: '柔粉眼影 Rose Pink' },
                                { hex: '#bfa9ce', label: '淡紫眼影 Lavender' },
                                { hex: '#b86e5c', label: '赤陶棕 Terracotta' },
                                { hex: '#754b3e', label: '深棕可可 Cocoa' },
                              ].map((sw) => (
                                <button
                                  key={sw.hex}
                                  type="button"
                                  title={sw.label}
                                  onClick={() =>
                                    handleUpdateEyeCustomConfig(
                                      (cur) => ({ ...cur, eyelidColor: sw.hex }),
                                      effectiveTarget
                                    )
                                  }
                                  className={`h-5 w-5 rounded-full border cursor-pointer transition-transform hover:scale-110 ${
                                    currentLidColorValue.toLowerCase() === sw.hex
                                      ? 'ring-2 ring-purple-600 ring-offset-1 border-white'
                                      : 'border-slate-300'
                                  }`}
                                  style={{ backgroundColor: sw.hex }}
                                />
                              ))}
                              <span className="ml-1 text-[10px] font-mono text-slate-500">
                                {currentLidColorValue === 'auto'
                                  ? `Auto (${autoSampledLidHex})`
                                  : currentLidColorValue.toUpperCase()}
                              </span>
                            </div>

                            <div>
                              <div className="flex items-center justify-between text-[11px]">
                                <label htmlFor="eyelid-shadow-depth" className="font-medium text-slate-700">
                                  Eyelid Crease Shadow (眼帘上缘阴影深浅)
                                </label>
                                <span className="font-mono tabular-nums text-slate-900">
                                  {Math.round(currentLidShadow * 100)}%
                                </span>
                              </div>
                              <input
                                id="eyelid-shadow-depth"
                                type="range"
                                min={0}
                                max={1.5}
                                step={0.05}
                                value={currentLidShadow}
                                onChange={(e) =>
                                  handleUpdateEyeCustomConfig(
                                    (cur) => ({ ...cur, eyelidShadow: Number(e.target.value) }),
                                    effectiveTarget
                                  )
                                }
                                className="mt-1 h-1.5 w-full cursor-pointer accent-purple-600"
                              />
                            </div>
                          </div>

                          {/* Iris / Pupil Color */}
                          <div className="border-t border-purple-200/70 pt-2.5 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[11px] font-semibold text-slate-700">
                                Iris Color (虹膜/瞳孔颜色)
                              </span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUpdateEyeCustomConfig(
                                      (cur) => ({ ...cur, irisColor: 'auto' }),
                                      effectiveTarget
                                    )
                                  }
                                  className={`rounded border px-2 py-0.5 text-[10.5px] font-medium cursor-pointer ${
                                    currentIrisColorValue === 'auto'
                                      ? 'border-purple-600 bg-purple-600 text-white'
                                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                                  }`}
                                >
                                  自动识别 (Auto)
                                </button>
                                <input
                                  type="color"
                                  aria-label="Custom iris color"
                                  value={irisPickerHex}
                                  onChange={(e) =>
                                    handleUpdateEyeCustomConfig(
                                      (cur) => ({ ...cur, irisColor: e.target.value }),
                                      effectiveTarget
                                    )
                                  }
                                  className="h-6 w-7 cursor-pointer rounded border border-slate-300 bg-white p-0.5"
                                />
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {[
                                { hex: '#3d2419', label: '深咖 Espresso' },
                                { hex: '#8b5a2b', label: '琥珀棕 Amber' },
                                { hex: '#2c60a3', label: '海蓝 Sapphire' },
                                { hex: '#2c7858', label: '翡翠绿 Jade' },
                                { hex: '#6f489e', label: '紫罗兰 Violet' },
                                { hex: '#9e2b3e', label: '绯红 Ruby' },
                              ].map((sw) => (
                                <button
                                  key={sw.hex}
                                  type="button"
                                  title={sw.label}
                                  onClick={() =>
                                    handleUpdateEyeCustomConfig(
                                      (cur) => ({ ...cur, irisColor: sw.hex }),
                                      effectiveTarget
                                    )
                                  }
                                  className={`h-5 w-5 rounded-full border cursor-pointer transition-transform hover:scale-110 ${
                                    currentIrisColorValue.toLowerCase() === sw.hex
                                      ? 'ring-2 ring-purple-600 ring-offset-1 border-white'
                                      : 'border-slate-300'
                                  }`}
                                  style={{ backgroundColor: sw.hex }}
                                />
                              ))}
                              <span className="ml-1 text-[10px] font-mono text-slate-500">
                                {currentIrisColorValue === 'auto'
                                  ? 'Auto'
                                  : currentIrisColorValue.toUpperCase()}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* 2) Editable Eye Shape Mask Presets */}
                        <div>
                          <div className="flex items-center justify-between text-xs mb-1.5">
                            <span className="font-medium text-slate-700">
                              Eye Shape Mask Preset
                            </span>
                            <span className="text-[11px] font-medium text-slate-500 capitalize">
                              {activePreset}
                            </span>
                          </div>
                          <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                            {(
                              [
                                { id: 'circle', label: 'Circle' },
                                { id: 'almond', label: 'Almond' },
                                { id: 'cat', label: 'Cat / Fox' },
                                { id: 'droopy', label: 'Droopy' },
                                { id: 'anime', label: 'Anime' },
                                { id: 'narrow', label: 'Narrow' },
                              ] as const
                            ).map((preset) => (
                              <button
                                key={preset.id}
                                type="button"
                                onClick={() =>
                                  handleApplyEyeMaskPreset(preset.id, effectiveTarget)
                                }
                                className={`rounded-md border px-2 py-1.5 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                                  activePreset === preset.id
                                    ? 'border-emerald-600 bg-emerald-600 text-white'
                                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                                }`}
                              >
                                {preset.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* 3) Initial Pupil / Iris Position (Symmetric L/R) & Eyeball Size */}
                        <div className="space-y-2.5 pt-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-medium text-slate-700">
                              Initial Pupil / Iris Position (L/R Symmetric)
                            </span>
                            <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5 text-[10px]">
                              {(
                                [
                                  { id: 'parallel', label: 'Parallel Gaze' },
                                  { id: 'mirror', label: 'Mirror X' },
                                ] as const
                              ).map((mode) => (
                                <button
                                  key={mode.id}
                                  type="button"
                                  onClick={() =>
                                    handleChangePupilSymmetry(mode.id, pupilRefSide)
                                  }
                                  className={`rounded px-2 py-0.5 font-medium transition-colors cursor-pointer ${
                                    pupilSymmetry === mode.id
                                      ? 'bg-cyan-600 text-white'
                                      : 'text-slate-600 hover:bg-white'
                                  }`}
                                >
                                  {mode.label}
                                </button>
                              ))}
                            </div>
                          </div>
                        <div className="grid gap-4 sm:grid-cols-[104px_1fr] items-center">
                          <div className="flex flex-col items-center gap-1.5">
                            <div
                              role="slider"
                              tabIndex={0}
                              aria-label="Initial Pupil Position 2D Pad"
                              aria-valuetext={`X ${Math.round(displayPupilX * 100)}%, Y ${Math.round(displayPupilY * 100)}%`}
                              onPointerDown={(e) => {
                                e.currentTarget.setPointerCapture(e.pointerId);
                                applyPadPointer(e);
                              }}
                              onPointerMove={(e) => {
                                if (e.buttons !== 1) return;
                                applyPadPointer(e);
                              }}
                              className="relative h-24 w-24 rounded-full border border-slate-300 bg-slate-100/80 cursor-crosshair touch-none select-none overflow-hidden"
                            >
                              <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-slate-300/80" />
                              <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-slate-300/80" />
                              <div
                                className="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-cyan-600 shadow-sm"
                                style={{
                                  left: `${(displayPupilX * 0.42 + 0.5) * 100}%`,
                                  top: `${(-displayPupilY * 0.42 + 0.5) * 100}%`,
                                }}
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateSymmetricPupilPosition(pupilRefSide, 0, 0)
                              }
                              className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                            >
                              Center Pupil
                            </button>
                          </div>

                          <div className="space-y-2.5">
                            <div>
                              <div className="flex items-center justify-between text-xs">
                                <label
                                  htmlFor="pupil-pos-x"
                                  className="font-medium text-slate-700"
                                >
                                  Pupil Horizontal Offset
                                </label>
                                <span className="font-mono tabular-nums text-slate-900">
                                  {Math.round(displayPupilX * 100)}%
                                </span>
                              </div>
                              <input
                                id="pupil-pos-x"
                                type="range"
                                min={-100}
                                max={100}
                                step={1}
                                value={Math.round(displayPupilX * 100)}
                                onChange={(e) => {
                                  const nextX = Number(e.target.value) / 100;
                                  handleUpdateSymmetricPupilPosition(
                                    pupilRefSide,
                                    nextX,
                                    displayPupilY
                                  );
                                }}
                                className="mt-1 h-1.5 w-full cursor-pointer accent-cyan-600"
                              />
                            </div>

                            <div>
                              <div className="flex items-center justify-between text-xs">
                                <label
                                  htmlFor="pupil-pos-y"
                                  className="font-medium text-slate-700"
                                >
                                  Pupil Vertical Offset
                                </label>
                                <span className="font-mono tabular-nums text-slate-900">
                                  {Math.round(displayPupilY * 100)}%
                                </span>
                              </div>
                              <input
                                id="pupil-pos-y"
                                type="range"
                                min={-100}
                                max={100}
                                step={1}
                                value={Math.round(displayPupilY * 100)}
                                onChange={(e) => {
                                  const nextY = Number(e.target.value) / 100;
                                  handleUpdateSymmetricPupilPosition(
                                    pupilRefSide,
                                    displayPupilX,
                                    nextY
                                  );
                                }}
                                className="mt-1 h-1.5 w-full cursor-pointer accent-cyan-600"
                              />
                            </div>

                            <div>
                              <div className="flex items-center justify-between text-xs">
                                <label
                                  htmlFor="eyeball-iris-scale"
                                  className="font-medium text-slate-700"
                                >
                                  Eyeball / Iris Size
                                </label>
                                <span className="font-mono tabular-nums text-slate-900">
                                  {effectiveTarget === 'left'
                                    ? `${Math.round(getEyeIrisScale(landmarks, 'left') * 100)}%`
                                    : effectiveTarget === 'right'
                                      ? `${Math.round(getEyeIrisScale(landmarks, 'right') * 100)}%`
                                      : Math.round(getEyeIrisScale(landmarks, 'left') * 100) ===
                                          Math.round(getEyeIrisScale(landmarks, 'right') * 100)
                                        ? `${Math.round(getEyeIrisScale(landmarks, 'left') * 100)}%`
                                        : `L ${Math.round(getEyeIrisScale(landmarks, 'left') * 100)}% · R ${Math.round(getEyeIrisScale(landmarks, 'right') * 100)}%`}
                                </span>
                              </div>
                              <input
                                id="eyeball-iris-scale"
                                type="range"
                                min={MIN_IRIS_SCALE}
                                max={MAX_IRIS_SCALE}
                                step={0.01}
                                value={
                                  effectiveTarget === 'right'
                                    ? getEyeIrisScale(landmarks, 'right')
                                    : effectiveTarget === 'left'
                                      ? getEyeIrisScale(landmarks, 'left')
                                      : (getEyeIrisScale(landmarks, 'left') +
                                          getEyeIrisScale(landmarks, 'right')) *
                                        0.5
                                }
                                onChange={(e) =>
                                  handleSetIrisScale(Number(e.target.value), effectiveTarget)
                                }
                                className="mt-1 h-1.5 w-full cursor-pointer accent-cyan-600"
                              />
                            </div>
                          </div>
                        </div>
                        </div>

                        {/* 4) Mask Aperture & Natural Edge Softness Sliders */}
                        <div className="grid gap-x-4 gap-y-2.5 sm:grid-cols-2 pt-1">
                          <div>
                            <div className="flex items-center justify-between text-xs">
                              <label htmlFor="eye-mask-width" className="font-medium text-slate-700">
                                Mask Width
                              </label>
                              <span className="font-mono tabular-nums text-slate-900">
                                {Math.round(activeCfg.mask.widthScale * 100)}%
                              </span>
                            </div>
                            <input
                              id="eye-mask-width"
                              type="range"
                              min={0.55}
                              max={1.25}
                              step={0.01}
                              value={activeCfg.mask.widthScale}
                              onChange={(e) =>
                                handleUpdateEyeMaskShape(
                                  { widthScale: Number(e.target.value) },
                                  effectiveTarget
                                )
                              }
                              className="mt-1 h-1.5 w-full cursor-pointer accent-emerald-600"
                            />
                          </div>

                          <div>
                            <div className="flex items-center justify-between text-xs">
                              <label htmlFor="eye-mask-height" className="font-medium text-slate-700">
                                Mask Height
                              </label>
                              <span className="font-mono tabular-nums text-slate-900">
                                {Math.round(activeCfg.mask.heightScale * 100)}%
                              </span>
                            </div>
                            <input
                              id="eye-mask-height"
                              type="range"
                              min={0.18}
                              max={1.15}
                              step={0.01}
                              value={activeCfg.mask.heightScale}
                              onChange={(e) =>
                                handleUpdateEyeMaskShape(
                                  { heightScale: Number(e.target.value) },
                                  effectiveTarget
                                )
                              }
                              className="mt-1 h-1.5 w-full cursor-pointer accent-emerald-600"
                            />
                          </div>

                          <div>
                            <div className="flex items-center justify-between text-xs">
                              <label htmlFor="eye-mask-upper-arch" className="font-medium text-slate-700">
                                Upper Lid Arch
                              </label>
                              <span className="font-mono tabular-nums text-slate-900">
                                {Math.round(activeCfg.mask.upperArch * 100)}%
                              </span>
                            </div>
                            <input
                              id="eye-mask-upper-arch"
                              type="range"
                              min={-0.25}
                              max={1.0}
                              step={0.01}
                              value={activeCfg.mask.upperArch}
                              onChange={(e) =>
                                handleUpdateEyeMaskShape(
                                  { upperArch: Number(e.target.value) },
                                  effectiveTarget
                                )
                              }
                              className="mt-1 h-1.5 w-full cursor-pointer accent-emerald-600"
                            />
                          </div>

                          <div>
                            <div className="flex items-center justify-between text-xs">
                              <label htmlFor="eye-mask-lower-arch" className="font-medium text-slate-700">
                                Lower Lid Arch
                              </label>
                              <span className="font-mono tabular-nums text-slate-900">
                                {Math.round(activeCfg.mask.lowerArch * 100)}%
                              </span>
                            </div>
                            <input
                              id="eye-mask-lower-arch"
                              type="range"
                              min={-0.25}
                              max={1.0}
                              step={0.01}
                              value={activeCfg.mask.lowerArch}
                              onChange={(e) =>
                                handleUpdateEyeMaskShape(
                                  { lowerArch: Number(e.target.value) },
                                  effectiveTarget
                                )
                              }
                              className="mt-1 h-1.5 w-full cursor-pointer accent-emerald-600"
                            />
                          </div>

                          <div>
                            <div className="flex items-center justify-between text-xs">
                              <label htmlFor="eye-mask-upper-peak" className="font-medium text-slate-700">
                                Upper Apex Skew
                              </label>
                              <span className="font-mono tabular-nums text-slate-900">
                                {Math.round(activeCfg.mask.upperPeakX * 100)}%
                              </span>
                            </div>
                            <input
                              id="eye-mask-upper-peak"
                              type="range"
                              min={-0.45}
                              max={0.45}
                              step={0.01}
                              value={activeCfg.mask.upperPeakX}
                              onChange={(e) =>
                                handleUpdateEyeMaskShape(
                                  { upperPeakX: Number(e.target.value) },
                                  effectiveTarget
                                )
                              }
                              className="mt-1 h-1.5 w-full cursor-pointer accent-emerald-600"
                            />
                          </div>

                          <div>
                            <div className="flex items-center justify-between text-xs">
                              <label htmlFor="eye-mask-lower-peak" className="font-medium text-slate-700">
                                Lower Trough Skew
                              </label>
                              <span className="font-mono tabular-nums text-slate-900">
                                {Math.round(activeCfg.mask.lowerPeakX * 100)}%
                              </span>
                            </div>
                            <input
                              id="eye-mask-lower-peak"
                              type="range"
                              min={-0.45}
                              max={0.45}
                              step={0.01}
                              value={activeCfg.mask.lowerPeakX}
                              onChange={(e) =>
                                handleUpdateEyeMaskShape(
                                  { lowerPeakX: Number(e.target.value) },
                                  effectiveTarget
                                )
                              }
                              className="mt-1 h-1.5 w-full cursor-pointer accent-emerald-600"
                            />
                          </div>

                          <div>
                            <div className="flex items-center justify-between text-xs">
                              <label htmlFor="eye-mask-tilt" className="font-medium text-slate-700">
                                Mask Slant Tilt
                              </label>
                              <span className="font-mono tabular-nums text-slate-900">
                                {activeCfg.mask.tiltDeg > 0
                                  ? `+${activeCfg.mask.tiltDeg}°`
                                  : `${activeCfg.mask.tiltDeg}°`}
                              </span>
                            </div>
                            <input
                              id="eye-mask-tilt"
                              type="range"
                              min={-35}
                              max={35}
                              step={1}
                              value={activeCfg.mask.tiltDeg}
                              onChange={(e) =>
                                handleUpdateEyeMaskShape(
                                  { tiltDeg: Number(e.target.value) },
                                  effectiveTarget
                                )
                              }
                              className="mt-1 h-1.5 w-full cursor-pointer accent-emerald-600"
                            />
                          </div>

                          <div>
                            <div className="flex items-center justify-between text-xs">
                              <label htmlFor="eye-mask-inner-lift" className="font-medium text-slate-700">
                                Inner Corner Lift
                              </label>
                              <span className="font-mono tabular-nums text-slate-900">
                                {Math.round(activeCfg.mask.innerLift * 100)}%
                              </span>
                            </div>
                            <input
                              id="eye-mask-inner-lift"
                              type="range"
                              min={-0.45}
                              max={0.45}
                              step={0.01}
                              value={activeCfg.mask.innerLift}
                              onChange={(e) =>
                                handleUpdateEyeMaskShape(
                                  { innerLift: Number(e.target.value) },
                                  effectiveTarget
                                )
                              }
                              className="mt-1 h-1.5 w-full cursor-pointer accent-emerald-600"
                            />
                          </div>

                          <div>
                            <div className="flex items-center justify-between text-xs">
                              <label htmlFor="eye-mask-outer-lift" className="font-medium text-slate-700">
                                Outer Corner Lift
                              </label>
                              <span className="font-mono tabular-nums text-slate-900">
                                {Math.round(activeCfg.mask.outerLift * 100)}%
                              </span>
                            </div>
                            <input
                              id="eye-mask-outer-lift"
                              type="range"
                              min={-0.45}
                              max={0.45}
                              step={0.01}
                              value={activeCfg.mask.outerLift}
                              onChange={(e) =>
                                handleUpdateEyeMaskShape(
                                  { outerLift: Number(e.target.value) },
                                  effectiveTarget
                                )
                              }
                              className="mt-1 h-1.5 w-full cursor-pointer accent-emerald-600"
                            />
                          </div>

                          <div>
                            <div className="flex items-center justify-between text-xs">
                              <label htmlFor="eye-mask-feather" className="font-medium text-slate-700">
                                Edge Feather Blend
                              </label>
                              <span className="font-mono tabular-nums text-slate-900">
                                {Math.round(activeCfg.mask.feather * 100)}%
                              </span>
                            </div>
                            <input
                              id="eye-mask-feather"
                              type="range"
                              min={0}
                              max={1}
                              step={0.01}
                              value={activeCfg.mask.feather}
                              onChange={(e) =>
                                handleUpdateEyeMaskShape(
                                  { feather: Number(e.target.value) },
                                  effectiveTarget
                                )
                              }
                              className="mt-1 h-1.5 w-full cursor-pointer accent-emerald-600"
                            />
                          </div>
                        </div>

                        {/* 5) Optional Eyelash Customization (Both / Left / Right) */}
                        {(() => {
                          const lashCfg: EyelashConfig =
                            activeCfg.lashConfig ?? DEFAULT_EYELASH_CONFIG;
                          const updateLash = (patch: Partial<EyelashConfig>) => {
                            handleUpdateEyeCustomConfig(
                              (cur) => ({
                                ...cur,
                                lashConfig: {
                                  ...(cur.lashConfig ?? DEFAULT_EYELASH_CONFIG),
                                  ...patch,
                                },
                              }),
                              effectiveTarget
                            );
                          };
                          const applyLashPreset = (style: EyelashStyle) => {
                            const preset = EYELASH_STYLE_PRESETS[style];
                            updateLash({
                              ...preset,
                              enabled: true,
                              style,
                            });
                          };
                          return (
                            <div className="border-t border-slate-100 pt-3 space-y-2.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                  <span className="text-xs font-medium text-slate-800">
                                    Optional Eyelashes (可选睫毛控制)
                                  </span>
                                  <p className="text-[11px] text-slate-500">
                                    Add tapered anatomical or stylized lashes that follow eye mask &amp; blinks.
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => updateLash({ enabled: !lashCfg.enabled })}
                                  aria-pressed={lashCfg.enabled}
                                  className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                                    lashCfg.enabled
                                      ? 'border-fuchsia-600 bg-fuchsia-600 text-white'
                                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                                  }`}
                                >
                                  {lashCfg.enabled ? 'Lashes On · 已启用' : 'Lashes Off · 未启用'}
                                </button>
                              </div>

                              {lashCfg.enabled && (
                                <div className="space-y-2.5 rounded-lg border border-slate-200/80 bg-slate-50/70 p-2.5">
                                  {/* Style Presets */}
                                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                                    {(
                                      [
                                        { id: 'natural', label: 'Natural 自然' },
                                        { id: 'wispy', label: 'Wispy 轻盈' },
                                        { id: 'anime', label: 'Anime 二次元' },
                                        { id: 'dramatic', label: 'Dramatic 浓密' },
                                        { id: 'lower-accent', label: 'Accent 下睫' },
                                      ] as const
                                    ).map((st) => (
                                      <button
                                        key={st.id}
                                        type="button"
                                        onClick={() => applyLashPreset(st.id)}
                                        className={`rounded-md border px-1.5 py-1 text-[10.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                                          lashCfg.style === st.id
                                            ? 'border-fuchsia-600 bg-fuchsia-600 text-white'
                                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                                        }`}
                                      >
                                        {st.label}
                                      </button>
                                    ))}
                                  </div>

                                  <div className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
                                    <div>
                                      <div className="flex items-center justify-between text-[11px]">
                                        <label htmlFor="lash-length" className="font-medium text-slate-700">
                                          Length (长度)
                                        </label>
                                        <span className="font-mono tabular-nums text-slate-900">
                                          {Math.round(lashCfg.length * 100)}%
                                        </span>
                                      </div>
                                      <input
                                        id="lash-length"
                                        type="range"
                                        min={0.3}
                                        max={2.0}
                                        step={0.05}
                                        value={lashCfg.length}
                                        onChange={(e) => updateLash({ length: Number(e.target.value) })}
                                        className="mt-1 h-1.5 w-full cursor-pointer accent-fuchsia-600"
                                      />
                                    </div>

                                    <div>
                                      <div className="flex items-center justify-between text-[11px]">
                                        <label htmlFor="lash-density" className="font-medium text-slate-700">
                                          Density (根数密度)
                                        </label>
                                        <span className="font-mono tabular-nums text-slate-900">
                                          {lashCfg.density}
                                        </span>
                                      </div>
                                      <input
                                        id="lash-density"
                                        type="range"
                                        min={4}
                                        max={32}
                                        step={1}
                                        value={lashCfg.density}
                                        onChange={(e) => updateLash({ density: Number(e.target.value) })}
                                        className="mt-1 h-1.5 w-full cursor-pointer accent-fuchsia-600"
                                      />
                                    </div>

                                    <div>
                                      <div className="flex items-center justify-between text-[11px]">
                                        <label htmlFor="lash-thickness" className="font-medium text-slate-700">
                                          Thickness (粗细)
                                        </label>
                                        <span className="font-mono tabular-nums text-slate-900">
                                          {Math.round(lashCfg.thickness * 100)}%
                                        </span>
                                      </div>
                                      <input
                                        id="lash-thickness"
                                        type="range"
                                        min={0.4}
                                        max={2.2}
                                        step={0.05}
                                        value={lashCfg.thickness}
                                        onChange={(e) => updateLash({ thickness: Number(e.target.value) })}
                                        className="mt-1 h-1.5 w-full cursor-pointer accent-fuchsia-600"
                                      />
                                    </div>

                                    <div>
                                      <div className="flex items-center justify-between text-[11px]">
                                        <label htmlFor="lash-curl" className="font-medium text-slate-700">
                                          Curl Lift (卷翘弧度)
                                        </label>
                                        <span className="font-mono tabular-nums text-slate-900">
                                          {Math.round(lashCfg.curl * 100)}%
                                        </span>
                                      </div>
                                      <input
                                        id="lash-curl"
                                        type="range"
                                        min={0}
                                        max={1}
                                        step={0.02}
                                        value={lashCfg.curl}
                                        onChange={(e) => updateLash({ curl: Number(e.target.value) })}
                                        className="mt-1 h-1.5 w-full cursor-pointer accent-fuchsia-600"
                                      />
                                    </div>

                                    <div>
                                      <div className="flex items-center justify-between text-[11px]">
                                        <label htmlFor="lash-flare" className="font-medium text-slate-700">
                                          Outer Wing Flare (眼尾飞翘)
                                        </label>
                                        <span className="font-mono tabular-nums text-slate-900">
                                          {Math.round(lashCfg.outerFlare * 100)}%
                                        </span>
                                      </div>
                                      <input
                                        id="lash-flare"
                                        type="range"
                                        min={0}
                                        max={1}
                                        step={0.02}
                                        value={lashCfg.outerFlare}
                                        onChange={(e) => updateLash({ outerFlare: Number(e.target.value) })}
                                        className="mt-1 h-1.5 w-full cursor-pointer accent-fuchsia-600"
                                      />
                                    </div>

                                    <div>
                                      <div className="flex items-center justify-between text-[11px]">
                                        <label htmlFor="lash-opacity" className="font-medium text-slate-700">
                                          Opacity (浓密透明度)
                                        </label>
                                        <span className="font-mono tabular-nums text-slate-900">
                                          {Math.round(lashCfg.opacity * 100)}%
                                        </span>
                                      </div>
                                      <input
                                        id="lash-opacity"
                                        type="range"
                                        min={0.15}
                                        max={1}
                                        step={0.02}
                                        value={lashCfg.opacity}
                                        onChange={(e) => updateLash({ opacity: Number(e.target.value) })}
                                        className="mt-1 h-1.5 w-full cursor-pointer accent-fuchsia-600"
                                      />
                                    </div>
                                  </div>

                                  {/* Color & Lower Lashes row */}
                                  <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-200/70 pt-2">
                                    <div className="flex items-center gap-1.5">
                                      <span className="text-[11px] font-medium text-slate-700">Color</span>
                                      <input
                                        type="color"
                                        aria-label="Eyelash color"
                                        value={lashCfg.color}
                                        onChange={(e) => updateLash({ color: e.target.value })}
                                        className="h-6 w-7 cursor-pointer rounded border border-slate-300 bg-white p-0.5"
                                      />
                                      {[
                                        { hex: '#181016', label: 'Ink Black' },
                                        { hex: '#2d1b18', label: 'Espresso Brown' },
                                        { hex: '#4a2518', label: 'Warm Auburn' },
                                        { hex: '#1e2436', label: 'Deep Indigo' },
                                      ].map((sw) => (
                                        <button
                                          key={sw.hex}
                                          type="button"
                                          title={sw.label}
                                          onClick={() => updateLash({ color: sw.hex })}
                                          className={`h-4 w-4 rounded-full border cursor-pointer ${
                                            lashCfg.color.toLowerCase() === sw.hex
                                              ? 'ring-2 ring-fuchsia-500 ring-offset-1 border-white'
                                              : 'border-slate-300'
                                          }`}
                                          style={{ backgroundColor: sw.hex }}
                                        />
                                      ))}
                                    </div>

                                    <div className="flex items-center gap-2">
                                      <button
                                        type="button"
                                        onClick={() => updateLash({ lowerLashes: !lashCfg.lowerLashes })}
                                        className={`rounded border px-2 py-0.5 text-[10.5px] font-medium cursor-pointer ${
                                          lashCfg.lowerLashes
                                            ? 'border-fuchsia-500 bg-fuchsia-50 text-fuchsia-700'
                                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                                        }`}
                                      >
                                        Lower Lashes {lashCfg.lowerLashes ? 'On' : 'Off'}
                                      </button>
                                      {lashCfg.lowerLashes && (
                                        <div className="flex items-center gap-1.5">
                                          <input
                                            type="range"
                                            aria-label="Lower eyelash length"
                                            min={0.2}
                                            max={1.5}
                                            step={0.05}
                                            value={lashCfg.lowerLength}
                                            onChange={(e) =>
                                              updateLash({ lowerLength: Number(e.target.value) })
                                            }
                                            className="w-20 h-1.5 cursor-pointer accent-fuchsia-600"
                                          />
                                          <span className="font-mono text-[10px] tabular-nums text-slate-700 w-8">
                                            {Math.round(lashCfg.lowerLength * 100)}%
                                          </span>
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })()}

                        {/* 5) Eyebrow Shape, Style, Sensitivity & Eyelid-Closure Linkage */}
                        {(() => {
                          const browCfg = getEyebrowConfig(landmarks);
                          const updateBrow = (patch: Partial<EyebrowConfig>) => {
                            handleUpdateEyebrowConfig(patch);
                          };
                          const browPresetList: Array<{
                            id: EyebrowStylePreset;
                            label: string;
                            zh: string;
                          }> = [
                            { id: 'original', label: 'Original', zh: '原图' },
                            { id: 'natural', label: 'Natural', zh: '自然' },
                            { id: 'arched', label: 'Arched', zh: '挑峰' },
                            { id: 'straight', label: 'Straight', zh: '一字' },
                            { id: 'thick', label: 'Thick', zh: '浓密' },
                            { id: 'slanted', label: 'Slanted', zh: '剑眉' },
                            { id: 'worried', label: 'Worried', zh: '垂尾' },
                            { id: 'thin', label: 'Thin', zh: '细弯' },
                          ];
                          return (
                            <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                  <span className="text-xs font-semibold text-slate-800">
                                    Eyebrow Shape, Style &amp; Linkage (眉毛形状样式 · 敏感度与闭合联动)
                                  </span>
                                  <p className="text-[11px] text-slate-500">
                                    Customize eyebrow preset, deformation sensitivity &amp; eyelid-closure follow-down
                                  </p>
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <span className="text-[10.5px] font-medium text-slate-500 capitalize">
                                    {browCfg.style} · {browCfg.overlayMode}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={handleResetEyebrowConfig}
                                    className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[10.5px] font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                                  >
                                    Reset Brow
                                  </button>
                                </div>
                              </div>

                              {/* Render Mode & Presets */}
                              <div className="space-y-2">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="text-[11px] font-medium text-slate-700">
                                    Render Mode (渲染模式)
                                  </span>
                                  <div className="inline-flex rounded-md border border-slate-200 bg-white p-0.5 text-[10.5px]">
                                    {(
                                      [
                                        { id: 'warp', label: 'Warp 原图变形' },
                                        { id: 'blend', label: 'Blend 融合塑形' },
                                        { id: 'draw', label: 'Draw 重绘眉形' },
                                      ] as Array<{ id: EyebrowRenderMode; label: string }>
                                    ).map((m) => (
                                      <button
                                        key={m.id}
                                        type="button"
                                        onClick={() => updateBrow({ overlayMode: m.id })}
                                        className={`rounded px-2 py-0.5 font-medium transition-colors cursor-pointer ${
                                          browCfg.overlayMode === m.id
                                            ? 'bg-purple-600 text-white'
                                            : 'text-slate-600 hover:bg-slate-50'
                                        }`}
                                      >
                                        {m.label}
                                      </button>
                                    ))}
                                  </div>
                                </div>

                                <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
                                  {browPresetList.map((preset) => (
                                    <button
                                      key={preset.id}
                                      type="button"
                                      onClick={() => handleApplyEyebrowPreset(preset.id)}
                                      className={`rounded-md border px-1.5 py-1 text-[10.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                                        browCfg.style === preset.id
                                          ? 'border-purple-600 bg-purple-600 text-white'
                                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                                      }`}
                                    >
                                      {preset.zh} {preset.label}
                                    </button>
                                  ))}
                                </div>
                              </div>

                              {/* Core Sensitivity & Eyelid-Closure Linkage Sliders */}
                              <div className="grid gap-2.5 sm:grid-cols-2 rounded-md border border-purple-200/80 bg-white p-2.5">
                                <div>
                                  <div className="flex items-center justify-between text-[11px]">
                                    <label htmlFor="brow-sensitivity" className="font-semibold text-slate-800">
                                      Deformation Sensitivity (形变敏感度)
                                    </label>
                                    <span className="font-mono tabular-nums text-purple-700">
                                      {Math.round(browCfg.deformationSensitivity * 100)}%
                                    </span>
                                  </div>
                                  <input
                                    id="brow-sensitivity"
                                    type="range"
                                    min={0.2}
                                    max={2.5}
                                    step={0.05}
                                    value={browCfg.deformationSensitivity}
                                    onChange={(e) =>
                                      updateBrow({ deformationSensitivity: Number(e.target.value) })
                                    }
                                    className="mt-1 h-1.5 w-full cursor-pointer accent-purple-600"
                                  />
                                  <div className="mt-0.5 flex justify-between text-[9px] text-slate-400">
                                    <span>20% Subtle</span>
                                    <span>100% Natural</span>
                                    <span>250% Expressive</span>
                                  </div>
                                </div>

                                <div>
                                  <div className="flex items-center justify-between text-[11px]">
                                    <label htmlFor="brow-closure-coupling" className="font-semibold text-slate-800">
                                      Eyelid-Closure Coupling (闭合联动程度)
                                    </label>
                                    <span className="font-mono tabular-nums text-purple-700">
                                      {Math.round(browCfg.closureCoupling * 100)}%
                                    </span>
                                  </div>
                                  <input
                                    id="brow-closure-coupling"
                                    type="range"
                                    min={0}
                                    max={2.0}
                                    step={0.05}
                                    value={browCfg.closureCoupling}
                                    onChange={(e) =>
                                      updateBrow({ closureCoupling: Number(e.target.value) })
                                    }
                                    className="mt-1 h-1.5 w-full cursor-pointer accent-purple-600"
                                  />
                                  <div className="mt-0.5 flex justify-between text-[9px] text-slate-400">
                                    <span>0% Fixed</span>
                                    <span>75% Natural</span>
                                    <span>200% Deep Follow</span>
                                  </div>
                                </div>
                              </div>

                              {/* Optional Sub-Brow Muscle Deformation & Forehead Wrinkles */}
                              <div className="grid gap-2.5 sm:grid-cols-2 rounded-md border border-purple-200/80 bg-white p-2.5">
                                <div className="flex items-start justify-between gap-2">
                                  <div>
                                    <div className="text-[11px] font-semibold text-slate-800">
                                      Sub-Brow &amp; Lid Muscle Warp (眉下眼帘肌肉微动)
                                    </div>
                                    <p className="mt-0.5 text-[10px] leading-snug text-slate-500">
                                      Optional tissue stretch &amp; lid contour deformation between brow and upper eyelid
                                    </p>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateBrow({
                                        subBrowMuscleDeform: !browCfg.subBrowMuscleDeform,
                                      })
                                    }
                                    className={`shrink-0 rounded-md border px-2.5 py-1 text-[10.5px] font-semibold transition-colors cursor-pointer ${
                                      Boolean(browCfg.subBrowMuscleDeform)
                                        ? 'border-purple-600 bg-purple-600 text-white'
                                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                                    }`}
                                  >
                                    {Boolean(browCfg.subBrowMuscleDeform) ? 'On' : 'Off'}
                                  </button>
                                </div>

                                <div className="space-y-1.5">
                                  <div className="flex items-start justify-between gap-2">
                                    <div>
                                      <div className="text-[11px] font-semibold text-slate-800">
                                        Forehead Emotion Wrinkles (额头情绪褶皱)
                                      </div>
                                      <p className="mt-0.5 text-[10px] leading-snug text-slate-500">
                                        Optional forehead &amp; glabella creases on surprise, anger, worry, or sadness
                                      </p>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateBrow({
                                          foreheadWrinkles: !browCfg.foreheadWrinkles,
                                        })
                                      }
                                      className={`shrink-0 rounded-md border px-2.5 py-1 text-[10.5px] font-semibold transition-colors cursor-pointer ${
                                        browCfg.foreheadWrinkles
                                          ? 'border-purple-600 bg-purple-600 text-white'
                                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                                      }`}
                                    >
                                      {browCfg.foreheadWrinkles ? 'On' : 'Off'}
                                    </button>
                                  </div>
                                  {browCfg.foreheadWrinkles && (
                                    <div className="pt-1 border-t border-slate-100">
                                      <div className="flex items-center justify-between text-[10.5px]">
                                        <label
                                          htmlFor="brow-wrinkle-depth"
                                          className="font-medium text-slate-700"
                                        >
                                          Wrinkle Depth (褶皱深度)
                                        </label>
                                        <span className="font-mono tabular-nums text-purple-700">
                                          {Math.round((browCfg.foreheadWrinkleIntensity ?? 1.0) * 100)}%
                                        </span>
                                      </div>
                                      <input
                                        id="brow-wrinkle-depth"
                                        type="range"
                                        min={0.2}
                                        max={2.0}
                                        step={0.05}
                                        value={browCfg.foreheadWrinkleIntensity ?? 1.0}
                                        onChange={(e) =>
                                          updateBrow({
                                            foreheadWrinkleIntensity: Number(e.target.value),
                                          })
                                        }
                                        className="mt-1 h-1.5 w-full cursor-pointer accent-purple-600"
                                      />
                                    </div>
                                  )}
                                </div>
                              </div>

                              {/* 6 Geometry Sliders */}
                              <div className="grid gap-x-4 gap-y-2.5 sm:grid-cols-3">
                                <div>
                                  <div className="flex items-center justify-between text-[11px]">
                                    <label htmlFor="brow-thickness" className="font-medium text-slate-700">
                                      Thickness (粗细)
                                    </label>
                                    <span className="font-mono tabular-nums text-slate-900">
                                      {Math.round(browCfg.thickness * 100)}%
                                    </span>
                                  </div>
                                  <input
                                    id="brow-thickness"
                                    type="range"
                                    min={0.4}
                                    max={2.2}
                                    step={0.05}
                                    value={browCfg.thickness}
                                    onChange={(e) => updateBrow({ thickness: Number(e.target.value) })}
                                    className="mt-1 h-1.5 w-full cursor-pointer accent-purple-600"
                                  />
                                </div>

                                <div>
                                  <div className="flex items-center justify-between text-[11px]">
                                    <label htmlFor="brow-arch" className="font-medium text-slate-700">
                                      Arch Height (眉峰弧度)
                                    </label>
                                    <span className="font-mono tabular-nums text-slate-900">
                                      {browCfg.archHeight > 0 ? '+' : ''}
                                      {Math.round(browCfg.archHeight * 100)}%
                                    </span>
                                  </div>
                                  <input
                                    id="brow-arch"
                                    type="range"
                                    min={-0.6}
                                    max={1.0}
                                    step={0.02}
                                    value={browCfg.archHeight}
                                    onChange={(e) => updateBrow({ archHeight: Number(e.target.value) })}
                                    className="mt-1 h-1.5 w-full cursor-pointer accent-purple-600"
                                  />
                                </div>

                                <div>
                                  <div className="flex items-center justify-between text-[11px]">
                                    <label htmlFor="brow-tail-slope" className="font-medium text-slate-700">
                                      Tail Slope (眉尾斜度)
                                    </label>
                                    <span className="font-mono tabular-nums text-slate-900">
                                      {browCfg.tailSlope > 0 ? '+' : ''}
                                      {Math.round(browCfg.tailSlope * 100)}%
                                    </span>
                                  </div>
                                  <input
                                    id="brow-tail-slope"
                                    type="range"
                                    min={-0.8}
                                    max={0.8}
                                    step={0.02}
                                    value={browCfg.tailSlope}
                                    onChange={(e) => updateBrow({ tailSlope: Number(e.target.value) })}
                                    className="mt-1 h-1.5 w-full cursor-pointer accent-purple-600"
                                  />
                                </div>

                                <div>
                                  <div className="flex items-center justify-between text-[11px]">
                                    <label htmlFor="brow-inner-tilt" className="font-medium text-slate-700">
                                      Inner Tilt (眉头斜度)
                                    </label>
                                    <span className="font-mono tabular-nums text-slate-900">
                                      {browCfg.innerTilt > 0 ? '+' : ''}
                                      {Math.round(browCfg.innerTilt * 100)}%
                                    </span>
                                  </div>
                                  <input
                                    id="brow-inner-tilt"
                                    type="range"
                                    min={-0.6}
                                    max={0.6}
                                    step={0.02}
                                    value={browCfg.innerTilt}
                                    onChange={(e) => updateBrow({ innerTilt: Number(e.target.value) })}
                                    className="mt-1 h-1.5 w-full cursor-pointer accent-purple-600"
                                  />
                                </div>

                                <div>
                                  <div className="flex items-center justify-between text-[11px]">
                                    <label htmlFor="brow-length" className="font-medium text-slate-700">
                                      Length (眉长)
                                    </label>
                                    <span className="font-mono tabular-nums text-slate-900">
                                      {Math.round(browCfg.lengthScale * 100)}%
                                    </span>
                                  </div>
                                  <input
                                    id="brow-length"
                                    type="range"
                                    min={0.7}
                                    max={1.35}
                                    step={0.02}
                                    value={browCfg.lengthScale}
                                    onChange={(e) => updateBrow({ lengthScale: Number(e.target.value) })}
                                    className="mt-1 h-1.5 w-full cursor-pointer accent-purple-600"
                                  />
                                </div>

                                <div>
                                  <div className="flex items-center justify-between text-[11px]">
                                    <label htmlFor="brow-voffset" className="font-medium text-slate-700">
                                      Base Height (基础高低)
                                    </label>
                                    <span className="font-mono tabular-nums text-slate-900">
                                      {browCfg.verticalOffset > 0 ? '+' : ''}
                                      {Math.round(browCfg.verticalOffset * 100)}%
                                    </span>
                                  </div>
                                  <input
                                    id="brow-voffset"
                                    type="range"
                                    min={-0.5}
                                    max={0.5}
                                    step={0.02}
                                    value={browCfg.verticalOffset}
                                    onChange={(e) => updateBrow({ verticalOffset: Number(e.target.value) })}
                                    className="mt-1 h-1.5 w-full cursor-pointer accent-purple-600"
                                  />
                                </div>
                              </div>

                              {/* Color & Opacity row */}
                              <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-200/70 pt-2">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-[11px] font-medium text-slate-700">Color</span>
                                  <input
                                    type="color"
                                    aria-label="Eyebrow color"
                                    value={browCfg.color}
                                    onChange={(e) => updateBrow({ color: e.target.value })}
                                    className="h-6 w-7 cursor-pointer rounded border border-slate-300 bg-white p-0.5"
                                  />
                                  {[
                                    { hex: '#2a1d1a', label: 'Espresso' },
                                    { hex: '#141418', label: 'Charcoal Black' },
                                    { hex: '#5c3b28', label: 'Chestnut Brown' },
                                    { hex: '#8a6642', label: 'Warm Blonde' },
                                    { hex: '#473642', label: 'Cool Ash' },
                                  ].map((sw) => (
                                    <button
                                      key={sw.hex}
                                      type="button"
                                      title={sw.label}
                                      onClick={() => updateBrow({ color: sw.hex })}
                                      className={`h-4 w-4 rounded-full border cursor-pointer ${
                                        browCfg.color.toLowerCase() === sw.hex
                                          ? 'ring-2 ring-purple-500 ring-offset-1 border-white'
                                          : 'border-slate-300'
                                      }`}
                                      style={{ backgroundColor: sw.hex }}
                                    />
                                  ))}
                                  {browCfg.overlayMode === 'warp' && (
                                    <span className="ml-1 text-[10px] text-slate-400">
                                      (Applies in Blend/Draw mode)
                                    </span>
                                  )}
                                </div>

                                <div className="flex items-center gap-2 min-w-[160px]">
                                  <label htmlFor="brow-opacity" className="text-[11px] font-medium text-slate-700">
                                    Opacity (浓淡)
                                  </label>
                                  <input
                                    id="brow-opacity"
                                    type="range"
                                    min={0.15}
                                    max={1.0}
                                    step={0.02}
                                    value={browCfg.opacity}
                                    onChange={(e) => updateBrow({ opacity: Number(e.target.value) })}
                                    className="w-24 h-1.5 cursor-pointer accent-purple-600"
                                  />
                                  <span className="font-mono text-[10.5px] tabular-nums text-slate-800 w-9 text-right">
                                    {Math.round(browCfg.opacity * 100)}%
                                  </span>
                                </div>
                              </div>
                            </div>
                          );
                        })()}

                        {/* 6) Glasses Frame Anchor & Protection (眼镜框锚定与防形变保护) */}
                        {(() => {
                          const glassesCfg = getGlassesConfig(landmarks);
                          const updateGlasses = (patch: Partial<GlassesFrameConfig>) => {
                            handleUpdateGlassesConfig(patch);
                          };
                          const glassesPresetList: Array<{
                            id: GlassesFrameShapePreset;
                            label: string;
                            zh: string;
                          }> = [
                            { id: 'rectangular', label: 'Rect', zh: '方框' },
                            { id: 'round', label: 'Round', zh: '圆框' },
                            { id: 'oval', label: 'Oval', zh: '椭圆' },
                            { id: 'square', label: 'Square', zh: '方形' },
                            { id: 'cat-eye', label: 'Cat-eye', zh: '猫眼' },
                            { id: 'half-rim', label: 'Half-rim', zh: '半框' },
                          ];
                          return (
                            <div className="mt-3 space-y-3 rounded-lg border border-amber-200/90 bg-amber-50/30 p-3 shadow-xs">
                              {/* Header & Isolation Toggle */}
                              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200/70 pb-2.5">
                                <div>
                                  <div className="flex items-center gap-2">
                                    <span className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                                      <Glasses className="h-3.5 w-3.5 text-amber-600" />
                                      Glasses Frame Anchor &amp; Protection (眼镜框锚定与防形变保护)
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => updateGlasses({ enabled: !glassesCfg.enabled })}
                                      className={`rounded px-2 py-0.5 text-[10.5px] font-semibold transition-colors cursor-pointer ${
                                        glassesCfg.enabled
                                          ? 'bg-amber-600 text-white shadow-xs'
                                          : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                                      }`}
                                    >
                                      {glassesCfg.enabled ? 'Protection Active 开启保护' : 'Disabled 关闭'}
                                    </button>
                                  </div>
                                  <p className="text-[11px] text-slate-500 mt-0.5">
                                    Defines protected glasses frame rim, bridge &amp; temples to ignore eyebrow/eye deformation &amp; prevent warping
                                  </p>
                                </div>
                                <div className="flex items-center gap-1.5">
                                  {/* Visualization Mode: Isolate Glasses & Protection Mask */}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const next = !isolateGlassesLayer;
                                      setIsolateGlassesLayer(next);
                                      if (next) {
                                        setEditingAnchors(true);
                                        updateGlasses({ enabled: true });
                                      }
                                    }}
                                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-all cursor-pointer ${
                                      isolateGlassesLayer
                                        ? 'bg-amber-600 text-white shadow-sm ring-2 ring-amber-400'
                                        : 'border border-amber-300 bg-amber-100/70 text-amber-900 hover:bg-amber-200/80'
                                    }`}
                                    title="Isolate glasses frame layer and preview the deformation freeze protection mask"
                                  >
                                    <Shield className="h-3.5 w-3.5" />
                                    {isolateGlassesLayer ? 'Isolating Frame & Mask (隔离校准中)' : 'Isolate Glasses (仅看镜框与保护区)'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={handleResetGlassesConfig}
                                    className="rounded border border-slate-200 bg-white px-2 py-1 text-[10.5px] font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                                  >
                                    Reset
                                  </button>
                                </div>
                              </div>

                              {glassesCfg.enabled && (
                                <>
                                  {/* Shape Presets & Symmetry Controls */}
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                      <span className="text-[11px] font-medium text-slate-700">
                                        Frame Preset (预设):
                                      </span>
                                      <div className="flex flex-wrap items-center gap-1">
                                        {glassesPresetList.map((preset) => (
                                          <button
                                            key={preset.id}
                                            type="button"
                                            onClick={() => handleApplyGlassesPreset(preset.id)}
                                            className={`rounded border px-2 py-0.5 text-[10.5px] font-medium transition-colors cursor-pointer ${
                                              glassesCfg.preset === preset.id
                                                ? 'border-amber-600 bg-amber-600 text-white shadow-xs'
                                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                                            }`}
                                          >
                                            {preset.zh} {preset.label}
                                          </button>
                                        ))}
                                      </div>
                                    </div>

                                    {/* Symmetry Toggle */}
                                    <label className="flex items-center gap-1.5 cursor-pointer text-[11px] font-medium text-slate-700 bg-white px-2 py-0.5 rounded border border-slate-200 select-none">
                                      <input
                                        type="checkbox"
                                        checked={glassesSymmetric}
                                        onChange={(e) => setGlassesSymmetric(e.target.checked)}
                                        className="h-3.5 w-3.5 rounded border-slate-300 text-amber-600 focus:ring-amber-500 cursor-pointer"
                                      />
                                      <span>Symmetric L/R (左右长宽联动)</span>
                                    </label>
                                  </div>

                                  {/* Primary Dimension Sliders (Width, Height, Protection Radius) */}
                                  <div className="grid gap-x-4 gap-y-2.5 sm:grid-cols-3 bg-white/70 rounded-md p-2.5 border border-amber-200/60">
                                    {/* Lens Width Radius (rx) */}
                                    <div>
                                      <div className="flex items-center justify-between text-[11px]">
                                        <label htmlFor="glasses-width-rx" className="font-medium text-slate-700 flex items-center gap-1">
                                          <span className="inline-block h-2 w-2 rounded-xs bg-sky-500" />
                                          Lens Width 半宽 (rx)
                                        </label>
                                        <span className="font-mono tabular-nums text-slate-900 font-semibold">
                                          {Math.round(glassesCfg.left.rx)}px{' '}
                                          <span className="text-[9.5px] font-normal text-slate-500">
                                            (全宽 {Math.round(glassesCfg.left.rx * 2)})
                                          </span>
                                        </span>
                                      </div>
                                      <input
                                        id="glasses-width-rx"
                                        type="range"
                                        min={20}
                                        max={180}
                                        step={1}
                                        value={glassesCfg.left.rx}
                                        onChange={(e) => {
                                          const nextRx = Number(e.target.value);
                                          if (glassesSymmetric) {
                                            updateGlasses({
                                              left: { ...glassesCfg.left, rx: nextRx },
                                              right: { ...glassesCfg.right, rx: nextRx },
                                            });
                                          } else {
                                            updateGlasses({
                                              left: { ...glassesCfg.left, rx: nextRx },
                                            });
                                          }
                                        }}
                                        className="mt-1 h-1.5 w-full cursor-pointer accent-sky-600"
                                      />
                                    </div>

                                    {/* Lens Height Radius (ry) */}
                                    <div>
                                      <div className="flex items-center justify-between text-[11px]">
                                        <label htmlFor="glasses-height-ry" className="font-medium text-slate-700 flex items-center gap-1">
                                          <span className="inline-block h-2 w-2 rounded-xs bg-emerald-500" />
                                          Lens Height 半高 (ry)
                                        </label>
                                        <span className="font-mono tabular-nums text-slate-900 font-semibold">
                                          {Math.round(glassesCfg.left.ry)}px{' '}
                                          <span className="text-[9.5px] font-normal text-slate-500">
                                            (全高 {Math.round(glassesCfg.left.ry * 2)})
                                          </span>
                                        </span>
                                      </div>
                                      <input
                                        id="glasses-height-ry"
                                        type="range"
                                        min={15}
                                        max={140}
                                        step={1}
                                        value={glassesCfg.left.ry}
                                        onChange={(e) => {
                                          const nextRy = Number(e.target.value);
                                          if (glassesSymmetric) {
                                            updateGlasses({
                                              left: { ...glassesCfg.left, ry: nextRy },
                                              right: { ...glassesCfg.right, ry: nextRy },
                                            });
                                          } else {
                                            updateGlasses({
                                              left: { ...glassesCfg.left, ry: nextRy },
                                            });
                                          }
                                        }}
                                        className="mt-1 h-1.5 w-full cursor-pointer accent-emerald-600"
                                      />
                                    </div>

                                    {/* Protection Rim Radius (rimThickness) */}
                                    <div>
                                      <div className="flex items-center justify-between text-[11px]">
                                        <label htmlFor="glasses-rim" className="font-medium text-slate-700 flex items-center gap-1">
                                          <span className="inline-block h-2 w-2 rounded-xs bg-amber-500" />
                                          Protection Margin 保护半径
                                        </label>
                                        <span className="font-mono tabular-nums text-amber-800 font-bold">
                                          +{Math.round(glassesCfg.rimThickness)}px
                                        </span>
                                      </div>
                                      <input
                                        id="glasses-rim"
                                        type="range"
                                        min={4}
                                        max={44}
                                        step={1}
                                        value={glassesCfg.rimThickness}
                                        onChange={(e) => updateGlasses({ rimThickness: Number(e.target.value) })}
                                        className="mt-1 h-1.5 w-full cursor-pointer accent-amber-600"
                                      />
                                    </div>
                                  </div>

                                  {/* Secondary Frame Structure (Corner radius, Bridge, Temples, Half-Rim) */}
                                  <div className="grid gap-x-4 gap-y-2.5 sm:grid-cols-4 bg-white/50 rounded-md p-2.5 border border-slate-200">
                                    <div>
                                      <div className="flex items-center justify-between text-[11px]">
                                        <label htmlFor="glasses-corner" className="font-medium text-slate-700">
                                          Corner Rounding (圆角曲率)
                                        </label>
                                        <span className="font-mono tabular-nums text-slate-900">
                                          {glassesCfg.left.cornerRadius.toFixed(2)}
                                        </span>
                                      </div>
                                      <input
                                        id="glasses-corner"
                                        type="range"
                                        min={0.15}
                                        max={1.0}
                                        step={0.05}
                                        value={glassesCfg.left.cornerRadius}
                                        onChange={(e) => {
                                          const nextCr = Number(e.target.value);
                                          updateGlasses({
                                            left: { ...glassesCfg.left, cornerRadius: nextCr },
                                            right: { ...glassesCfg.right, cornerRadius: nextCr },
                                          });
                                        }}
                                        className="mt-1 h-1.5 w-full cursor-pointer accent-amber-600"
                                      />
                                    </div>

                                    <div>
                                      <div className="flex items-center justify-between text-[11px]">
                                        <label htmlFor="glasses-bridge" className="font-medium text-slate-700">
                                          Bridge Width (鼻梁条保护跨度)
                                        </label>
                                        <span className="font-mono tabular-nums text-slate-900">
                                          {Math.round(glassesCfg.bridgeWidth)}px
                                        </span>
                                      </div>
                                      <input
                                        id="glasses-bridge"
                                        type="range"
                                        min={0}
                                        max={28}
                                        step={1}
                                        value={glassesCfg.bridgeWidth}
                                        onChange={(e) => updateGlasses({ bridgeWidth: Number(e.target.value) })}
                                        className="mt-1 h-1.5 w-full cursor-pointer accent-amber-600"
                                      />
                                    </div>

                                    <div>
                                      <div className="flex items-center justify-between text-[11px]">
                                        <label htmlFor="glasses-temple" className="font-medium text-slate-700">
                                          Temples (镜腿外延保护)
                                        </label>
                                        <span className="font-mono tabular-nums text-slate-900">
                                          {Math.round(glassesCfg.templeLength)}px
                                        </span>
                                      </div>
                                      <input
                                        id="glasses-temple"
                                        type="range"
                                        min={0}
                                        max={70}
                                        step={2}
                                        value={glassesCfg.templeLength}
                                        onChange={(e) => updateGlasses({ templeLength: Number(e.target.value) })}
                                        className="mt-1 h-1.5 w-full cursor-pointer accent-amber-600"
                                      />
                                    </div>

                                    <div className="flex flex-col justify-center">
                                      <label className="flex items-center gap-1.5 cursor-pointer text-[11px] font-medium text-slate-700 select-none">
                                        <input
                                          type="checkbox"
                                          checked={glassesCfg.halfRimTopOnly}
                                          onChange={(e) => updateGlasses({ halfRimTopOnly: e.target.checked })}
                                          className="h-3.5 w-3.5 rounded border-slate-300 text-amber-600 focus:ring-amber-500 cursor-pointer"
                                        />
                                        <span>Half-Rim Top-Only (仅保护上半框)</span>
                                      </label>
                                      <span className="text-[10px] text-slate-400 mt-0.5">
                                        Protects browline rim only, allows lower lid motion
                                      </span>
                                    </div>
                                  </div>

                                  {/* Asymmetric Individual Lens Fine-Tuning Drawer */}
                                  {!glassesSymmetric && (
                                    <div className="grid gap-3 sm:grid-cols-2 rounded-md border border-amber-200 bg-amber-50/50 p-2.5">
                                      <div className="space-y-1.5">
                                        <span className="text-[11px] font-bold text-amber-900">Left Lens (左侧镜片)</span>
                                        <div className="grid grid-cols-2 gap-2 text-[10.5px]">
                                          <div>
                                            <span className="text-slate-600">Width rx: {glassesCfg.left.rx}px</span>
                                            <input
                                              type="range"
                                              min={20}
                                              max={180}
                                              value={glassesCfg.left.rx}
                                              onChange={(e) =>
                                                updateGlasses({ left: { ...glassesCfg.left, rx: Number(e.target.value) } })
                                              }
                                              className="h-1 w-full accent-sky-600 cursor-pointer"
                                            />
                                          </div>
                                          <div>
                                            <span className="text-slate-600">Height ry: {glassesCfg.left.ry}px</span>
                                            <input
                                              type="range"
                                              min={15}
                                              max={140}
                                              value={glassesCfg.left.ry}
                                              onChange={(e) =>
                                                updateGlasses({ left: { ...glassesCfg.left, ry: Number(e.target.value) } })
                                              }
                                              className="h-1 w-full accent-emerald-600 cursor-pointer"
                                            />
                                          </div>
                                        </div>
                                      </div>

                                      <div className="space-y-1.5">
                                        <span className="text-[11px] font-bold text-amber-900">Right Lens (右侧镜片)</span>
                                        <div className="grid grid-cols-2 gap-2 text-[10.5px]">
                                          <div>
                                            <span className="text-slate-600">Width rx: {glassesCfg.right.rx}px</span>
                                            <input
                                              type="range"
                                              min={20}
                                              max={180}
                                              value={glassesCfg.right.rx}
                                              onChange={(e) =>
                                                updateGlasses({ right: { ...glassesCfg.right, rx: Number(e.target.value) } })
                                              }
                                              className="h-1 w-full accent-sky-600 cursor-pointer"
                                            />
                                          </div>
                                          <div>
                                            <span className="text-slate-600">Height ry: {glassesCfg.right.ry}px</span>
                                            <input
                                              type="range"
                                              min={15}
                                              max={140}
                                              value={glassesCfg.right.ry}
                                              onChange={(e) =>
                                                updateGlasses({ right: { ...glassesCfg.right, ry: Number(e.target.value) } })
                                              }
                                              className="h-1 w-full accent-emerald-600 cursor-pointer"
                                            />
                                          </div>
                                        </div>
                                      </div>
                                    </div>
                                  )}

                                  {/* Quick Actions & Canvas Tooltips */}
                                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-amber-200/60">
                                    <div className="flex items-center gap-2">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setLandmarks((prev) => {
                                            const next = cloneLandmarks(prev);
                                            next.glassesConfig = deriveDefaultGlassesConfig(next, true);
                                            landmarksRef.current = next;
                                            standbyOcularVersionRef.current += 1;
                                            return next;
                                          });
                                        }}
                                        className="rounded border border-amber-300 bg-amber-100/80 px-2.5 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-200 cursor-pointer"
                                      >
                                        Auto-Align to Eyes (自动对齐双眼)
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setIsolateGlassesLayer(true);
                                          setEditingAnchors(true);
                                        }}
                                        className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                                      >
                                        Enter Calibration Canvas (进入校准画布)
                                      </button>
                                    </div>
                                    <span className="text-[10.5px] text-amber-800 font-medium">
                                      💡 Canvas handles: Center (move) · W (width rx) · H (height ry) · Rim (protect radius)
                                    </span>
                                  </div>
                                </>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                    );
                  })()}
                </div>

                {/* Group C2: Avatar Stature & Dwarf Mode (人物身形缩小 / 小矮人模式) */}
                <div className="py-5 border-t border-slate-100">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                          <PersonStanding className="h-4 w-4 text-indigo-600" />
                          Avatar Stature &amp; Dwarf Mode (人物身形与缩小 / 小矮人模式)
                        </h3>
                        {avatarScale < 0.99 && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 ring-1 ring-indigo-600/20">
                            Dwarf Active ({Math.round(avatarScale * 100)}%)
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Scale avatar down into dwarf/chibi miniature (35%–130%) with grounded floor alignment, shadow, and ambient stage backdrop
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setAvatarScale(1.0);
                          setAvatarScaleInput('1.00');
                          setAvatarOffsetY(0);
                          setBackdropMode('ambient-blur');
                        }}
                        className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                      >
                        Reset 100%
                      </button>
                    </div>
                  </div>

                  {/* Stature Quick Presets */}
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    {[
                      { scale: 1.0, label: '100% 正常 (Normal)' },
                      { scale: 0.65, label: '65% 小矮人 (Dwarf)' },
                      { scale: 0.45, label: '45% 袖珍 (Miniature)' },
                      { scale: 1.15, label: '115% 放大特写 (Macro)' },
                    ].map((preset) => {
                      const isSelected = Math.abs(avatarScale - preset.scale) < 0.02;
                      return (
                        <button
                          key={preset.scale}
                          type="button"
                          onClick={() => {
                            setAvatarScale(preset.scale);
                            setAvatarScaleInput(preset.scale.toFixed(2));
                          }}
                          className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                            isSelected
                              ? 'bg-indigo-600 text-white shadow-sm'
                              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-3.5 grid grid-cols-1 gap-x-5 gap-y-3.5 sm:grid-cols-3">
                    {/* Scale Slider & Number input */}
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <label
                          htmlFor="avatar-scale-range"
                          title="Avatar scale multiplier (0.35x dwarf to 1.30x macro)"
                          className="font-medium text-slate-700"
                        >
                          Scale Multiplier (身形缩放)
                        </label>
                        <div className="flex items-center gap-1">
                          <input
                            id="avatar-scale-number"
                            type="number"
                            min={0.35}
                            max={1.3}
                            step={0.05}
                            value={avatarScaleInput}
                            aria-label="Avatar scale multiplier"
                            onChange={(e) => {
                              const raw = e.target.value;
                              setAvatarScaleInput(raw);
                              if (raw.trim() === '' || raw === '.' || raw === '-.') return;
                              const num = Number(raw);
                              if (Number.isFinite(num)) {
                                const clamped = Math.round(Math.max(0.35, Math.min(1.3, num)) * 100) / 100;
                                setAvatarScale(clamped);
                              }
                            }}
                            onBlur={() => {
                              const num = Number(avatarScaleInput);
                              const next = Number.isFinite(num)
                                ? Math.round(Math.max(0.35, Math.min(1.3, num)) * 100) / 100
                                : avatarScale;
                              setAvatarScale(next);
                              setAvatarScaleInput(next.toFixed(2));
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                (e.currentTarget as HTMLInputElement).blur();
                              }
                            }}
                            className="w-16 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-right font-mono text-[11px] tabular-nums text-slate-900 focus:border-indigo-600 focus:outline-none"
                          />
                          <span className="font-mono text-[11px] text-slate-500">x</span>
                        </div>
                      </div>
                      <input
                        id="avatar-scale-range"
                        type="range"
                        min={0.35}
                        max={1.3}
                        step={0.05}
                        value={avatarScale}
                        onChange={(e) => {
                          const next = Math.round(Number(e.target.value) * 100) / 100;
                          setAvatarScale(next);
                          setAvatarScaleInput(next.toFixed(2));
                        }}
                        title="Drag to shrink into dwarf/chibi or enlarge"
                        className="mt-2 h-1.5 w-full cursor-pointer accent-indigo-600"
                      />
                    </div>

                    {/* Ground Y Offset */}
                    <div>
                      <div className="flex items-center justify-between text-xs">
                        <label
                          htmlFor="avatar-offset-y"
                          title="Vertical stage position / Grounding offset (negative moves up, positive lowers)"
                          className="font-medium text-slate-700"
                        >
                          Ground Offset (Y 轴落地高度)
                        </label>
                        <span className="font-mono tabular-nums text-slate-900">
                          {avatarOffsetY > 0 ? `+${avatarOffsetY}px` : `${avatarOffsetY}px`}
                        </span>
                      </div>
                      <input
                        id="avatar-offset-y"
                        type="range"
                        min={-120}
                        max={120}
                        step={2}
                        value={avatarOffsetY}
                        onChange={(e) => setAvatarOffsetY(Number(e.target.value))}
                        title="Adjust vertical grounding height on the stage"
                        className="mt-2 h-1.5 w-full cursor-pointer accent-indigo-600"
                      />
                    </div>

                    {/* Stage Backdrop Mode */}
                    <div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-700">
                          Stage Backdrop (舞台背景)
                        </span>
                        <span className="text-[11px] text-slate-500 capitalize">
                          {backdropMode === 'ambient-blur' ? 'Ambient Blur' : backdropMode === 'stage-gradient' ? 'Gradient' : 'Clean'}
                        </span>
                      </div>
                      <div className="mt-2 flex items-center gap-1.5">
                        {(
                          [
                            { id: 'ambient-blur', label: 'Ambient 虚化' },
                            { id: 'stage-gradient', label: 'Gradient 渐变' },
                            { id: 'none', label: 'Clean 无背景' },
                          ] as const
                        ).map((mode) => (
                          <button
                            key={mode.id}
                            type="button"
                            onClick={() => setBackdropMode(mode.id)}
                            className={`flex-1 rounded-md py-1 text-center text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                              backdropMode === mode.id
                                ? 'bg-slate-900 text-white'
                                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            {mode.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Group D: Saved Anchor Profiles */}
                <div className="pt-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setShowSavedAnchors((v) => !v)}
                    aria-expanded={showSavedAnchors}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 hover:text-blue-600 transition-colors cursor-pointer"
                  >
                    <ChevronDown
                      className={`h-3.5 w-3.5 text-slate-500 transition-transform duration-150 ${
                        showSavedAnchors ? 'rotate-180' : ''
                      }`}
                    />
                    <span>Saved Anchor Profiles</span>
                    <span className="font-normal text-slate-400 tabular-nums">
                      ({savedAnchors.length})
                    </span>
                  </button>
                  <div className="flex items-center gap-1.5">
                    {anchorSaveNotice && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                        <Check className="h-3 w-3" />
                        {anchorSaveNotice}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={handleExportAnchorJson}
                      title="Export anchors as JSON"
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                    >
                      <FileDown className="h-3 w-3" />
                      Export
                    </button>
                    <button
                      type="button"
                      onClick={() => anchorImportInputRef.current?.click()}
                      title="Import anchors JSON"
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                    >
                      <FileUp className="h-3 w-3" />
                      Import
                    </button>
                    <input
                      ref={anchorImportInputRef}
                      type="file"
                      accept="application/json,.json"
                      className="sr-only"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleImportAnchorJson(file);
                        e.target.value = '';
                      }}
                    />
                  </div>
                </div>

                <div className="mt-2.5 flex items-center gap-2">
                  <input
                    type="text"
                    value={anchorConfigName}
                    onChange={(e) => setAnchorConfigName(e.target.value)}
                    placeholder={`Profile name (e.g. ${analysis.speciesOrLabel.split(' ')[0]} Fine-Tune)`}
                    className="min-w-0 flex-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      handleSaveAnchorConfig();
                      setShowSavedAnchors(true);
                    }}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                  >
                    <Save className="h-3.5 w-3.5" />
                    Save Anchors
                  </button>
                </div>

                {showSavedAnchors && (
                  savedAnchors.length > 0 ? (
                    <ul className="mt-2.5 max-h-44 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50/40">
                      {savedAnchors.map((cfg) => {
                        const isDefault = defaultAnchorId === cfg.id;
                        return (
                          <li
                            key={cfg.id}
                            className={`flex items-center justify-between gap-2 px-2.5 py-2 transition-colors ${
                              isDefault ? 'bg-amber-50/50' : 'hover:bg-slate-50'
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              {cfg.thumbnailDataUrl && (
                                <img
                                  src={cfg.thumbnailDataUrl}
                                  alt={cfg.name}
                                  className="h-7 w-7 shrink-0 rounded object-cover ring-1 ring-slate-200"
                                />
                              )}
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <p className="truncate text-xs font-medium text-slate-800">
                                    {cfg.name}
                                  </p>
                                  {isDefault && (
                                    <span className="shrink-0 text-[10px] font-semibold text-amber-700">
                                      · Default
                                    </span>
                                  )}
                                </div>
                                <p className="truncate text-[11px] text-slate-500">
                                  <span className="capitalize">{cfg.mouthStyle}</span>
                                  {typeof cfg.sensitivity === 'number' && (
                                    <>
                                      <span aria-hidden="true"> · </span>
                                      <span className="tabular-nums" title="Lip Sensitivity">
                                        Lip {cfg.sensitivity.toFixed(2)}x
                                      </span>
                                    </>
                                  )}
                                  {typeof cfg.mouthResponse === 'number' && (
                                    <>
                                      <span aria-hidden="true"> · </span>
                                      <span className="tabular-nums" title="Jaw Response Speed">
                                        Resp {cfg.mouthResponse.toFixed(2)}x
                                      </span>
                                    </>
                                  )}
                                  {typeof cfg.mouthDamping === 'number' && (
                                    <>
                                      <span aria-hidden="true"> · </span>
                                      <span className="tabular-nums" title="Anti-Jitter Damping">
                                        Damp {Math.round(cfg.mouthDamping * 100)}%
                                      </span>
                                    </>
                                  )}
                                  {typeof cfg.smoothing === 'number' && (
                                    <>
                                      <span aria-hidden="true"> · </span>
                                      <span className="tabular-nums" title="Mouth Smoothing">
                                        Smooth {Math.round(cfg.smoothing * 100)}%
                                      </span>
                                    </>
                                  )}
                                  {typeof cfg.visualLeadFrames === 'number' && (
                                    <>
                                      <span aria-hidden="true"> · </span>
                                      <span className="tabular-nums" title="Audio Lead (25fps frames)">
                                        Lead {cfg.visualLeadFrames.toFixed(2)}f
                                      </span>
                                    </>
                                  )}
                                  {typeof cfg.teethBalance === 'number' && (
                                    <>
                                      <span aria-hidden="true"> · </span>
                                      <span className="tabular-nums" title="Teeth Size / Balance">
                                        Teeth {cfg.teethBalance.toFixed(2)}x
                                      </span>
                                    </>
                                  )}
                                  {typeof cfg.teethGap === 'number' && (
                                    <>
                                      <span aria-hidden="true"> · </span>
                                      <span className="tabular-nums" title="Teeth Gap / Spacing">
                                        Gap {cfg.teethGap.toFixed(2)}x
                                      </span>
                                    </>
                                  )}
                                  {typeof cfg.avatarScale === 'number' && cfg.avatarScale < 0.99 && (
                                    <>
                                      <span aria-hidden="true"> · </span>
                                      <span className="font-semibold text-indigo-700 tabular-nums" title="Avatar Stature / Dwarf scale">
                                        Dwarf {Math.round(cfg.avatarScale * 100)}%
                                      </span>
                                    </>
                                  )}
                                  <span aria-hidden="true"> · </span>
                                  <span className="tabular-nums">
                                    {new Date(cfg.updatedAt).toLocaleDateString()}
                                  </span>
                                </p>
                              </div>
                            </div>
                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleToggleDefaultAnchor(cfg)}
                                title={
                                  isDefault
                                    ? 'Default anchor profile (click to unset)'
                                    : 'Make default anchor profile on startup'
                                }
                                aria-pressed={isDefault}
                                className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                                  isDefault
                                    ? 'border-amber-300 bg-amber-100 text-amber-900 hover:bg-amber-200/70'
                                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                                }`}
                              >
                                <Star
                                  className={`h-3 w-3 ${
                                    isDefault
                                      ? 'fill-amber-500 text-amber-600'
                                      : 'text-slate-400'
                                  }`}
                                />
                                {isDefault ? 'Default' : 'Set Default'}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleApplySavedAnchor(cfg)}
                                className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap cursor-pointer"
                              >
                                Apply
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteSavedAnchor(cfg.id)}
                                title="Delete saved anchor config"
                                aria-label={`Delete ${cfg.name}`}
                                className="rounded-md p-1 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="mt-2 text-[11px] text-slate-500">
                      Adjust anchors on any portrait and click Save Anchors to reuse them anytime.
                    </p>
                  )
                )}
                </div>
              </div>
            )}

            {/* Dedicated Oral, Per-Tooth & Tongue Debug Workbench */}
            {studioInspectorTab === 'oral' && (
              <OralDebugStudio
                mouthStyle={analysis.mouthStyle}
                onChangeMouthStyle={(nextStyle: MouthStyle) => {
                  setAnalysis((prev) => ({
                    ...prev,
                    mouthStyle: nextStyle,
                  }));
                }}
                teethBalance={teethBalance}
                onChangeTeethBalance={setTeethBalance}
                teethGap={teethGap}
                onChangeTeethGap={setTeethGap}
                sensitivity={sensitivity}
                onChangeSensitivity={(val: number) => {
                  setSensitivity(val);
                  setSensitivityInput(val.toFixed(2));
                }}
                mouthResponse={mouthResponse}
                onChangeMouthResponse={setMouthResponse}
                mouthDamping={mouthDamping}
                onChangeMouthDamping={setMouthDamping}
                smoothing={smoothing}
                onChangeSmoothing={setSmoothing}
                dentalConfig={dentalConfig}
                onChangeDentalConfig={setDentalConfig}
                mouthExpressiveConfig={mouthExpressiveConfig}
                onChangeMouthExpressiveConfig={setMouthExpressiveConfig}
                oralDebugActive={oralDebugActive}
                onToggleOralDebugActive={setOralDebugActive}
                oralDebugAutoCycle={oralDebugAutoCycle}
                onToggleOralDebugAutoCycle={setOralDebugAutoCycle}
                oralParams={oralDebugParams}
                onChangeOralParams={setOralDebugParams}
                isLive={isLive}
              />
            )}

            {/* Voice & Audio Tab: Speech Source, Live Call, Chat, AI Script, Audio File & EQ */}
            {studioInspectorTab === 'voice' && (
              <div className="p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">
                      Speech &amp; Audio Input
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      Select how your avatar hears, speaks, or converses in real time
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {(audioMode === 'tts' || audioMode === 'audiofile') && (
                      <button
                        type="button"
                        onClick={() => setLoopAudio((v) => !v)}
                        aria-pressed={loopAudio}
                        title="Loop AI-generated or uploaded audio"
                        className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          loopAudio
                            ? 'bg-blue-600 text-white hover:bg-blue-700'
                            : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <Repeat className="h-3 w-3" />
                        {loopAudio ? 'Loop On' : 'Loop Off'}
                      </button>
                    )}
                  </div>
                </div>

              {/* Audio Mode Segmented Control */}
              <div className="mt-3 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1 sm:grid-cols-5">
                <button
                  type="button"
                  onClick={() => handleModeChange('microphone')}
                  className={`flex items-center justify-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    audioMode === 'microphone'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Mic className="h-3.5 w-3.5 shrink-0" />
                  Live Mic
                </button>
                <button
                  type="button"
                  onClick={() => handleModeChange('livecall')}
                  className={`flex items-center justify-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    audioMode === 'livecall'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <PhoneCall className="h-3.5 w-3.5 shrink-0" />
                  Live Call
                </button>
                <button
                  type="button"
                  onClick={() => handleModeChange('typetotalk')}
                  className={`flex items-center justify-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    audioMode === 'typetotalk'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <MessageSquare className="h-3.5 w-3.5 shrink-0" />
                  Type to Talk
                </button>
                <button
                  type="button"
                  onClick={() => handleModeChange('tts')}
                  className={`flex items-center justify-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    audioMode === 'tts'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Volume2 className="h-3.5 w-3.5 shrink-0" />
                  AI Script
                </button>
                <button
                  type="button"
                  onClick={() => handleModeChange('audiofile')}
                  className={`flex items-center justify-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap col-span-2 sm:col-span-1 ${
                    audioMode === 'audiofile'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <FileAudio className="h-3.5 w-3.5 shrink-0" />
                  Audio File
                </button>
              </div>

              {/* Mode-Specific Controls */}
              {audioMode === 'microphone' && (
                <div className="mt-4 space-y-3">
                  <p className="text-xs leading-relaxed text-slate-600">
                    Speak into your microphone while live video is running. Your voice frequencies modulate jaw drop and mouth width in real time.
                  </p>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        micActive ? stopMicrophone() : startMicrophone()
                      }
                      className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                        micActive
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {micActive ? (
                        <>
                          <Mic className="h-3.5 w-3.5" />
                          Microphone Listening (Click to Mute)
                        </>
                      ) : (
                        <>
                          <MicOff className="h-3.5 w-3.5" />
                          Enable Microphone
                        </>
                      )}
                    </button>
                  </div>
                  {micError && (
                    <p className="text-xs font-medium text-red-600">
                      {micError}
                    </p>
                  )}
                </div>
              )}

              {audioMode === 'livecall' && (
                <div className="mt-4 space-y-3">
                  <p className="text-xs leading-relaxed text-slate-600">
                    Start a real-time voice or video call with your avatar. Turn on the camera so the avatar can see you and the world around you while talking naturally.
                  </p>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <div>
                      <label
                        htmlFor="livecall-lang"
                        className="block text-xs font-medium text-slate-700"
                      >
                        Default Language
                      </label>
                      <select
                        id="livecall-lang"
                        disabled={liveCallStatus !== 'idle'}
                        value={defaultLanguage}
                        onChange={(e) =>
                          handleDefaultLanguageChange(e.target.value as DefaultLanguage)
                        }
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none disabled:opacity-60"
                      >
                        {DEFAULT_LANGUAGE_OPTIONS.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="livecall-voice"
                        className="block text-xs font-medium text-slate-700"
                      >
                        Avatar Voice
                      </label>
                      <select
                        id="livecall-voice"
                        disabled={liveCallStatus !== 'idle'}
                        value={ttsVoice}
                        onChange={(e) =>
                          setTtsVoice(e.target.value as VoiceOption)
                        }
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none disabled:opacity-60"
                      >
                        {VOICE_OPTIONS.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="livecall-style"
                        className="block text-xs font-medium text-slate-700"
                      >
                        Speaking Style
                      </label>
                      <input
                        id="livecall-style"
                        type="text"
                        disabled={liveCallStatus !== 'idle'}
                        value={ttsStyle}
                        onChange={(e) => setTtsStyle(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none disabled:opacity-60"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {liveCallStatus === 'idle' ? (
                      <button
                        type="button"
                        onClick={startLiveAudioCall}
                        className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-emerald-700 cursor-pointer whitespace-nowrap"
                      >
                        {cameraActive ? (
                          <Video className="h-4 w-4" />
                        ) : (
                          <PhoneCall className="h-4 w-4" />
                        )}
                        {cameraActive ? 'Start Video Call' : 'Start Audio Call'}
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={stopLiveAudioCall}
                          className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-red-700 cursor-pointer whitespace-nowrap"
                        >
                          <PhoneOff className="h-4 w-4" />
                          {liveCallStatus === 'connecting'
                            ? 'Cancel Call...'
                            : cameraActive
                              ? 'End Video Call'
                              : 'End Audio Call'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setLiveCallMuted((m) => !m)}
                          className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3.5 py-2.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                            liveCallMuted
                              ? 'border-amber-300 bg-amber-50 text-amber-800'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {liveCallMuted ? (
                            <>
                              <MicOff className="h-3.5 w-3.5" />
                              Muted
                            </>
                          ) : (
                            <>
                              <Mic className="h-3.5 w-3.5" />
                              Mic Live
                            </>
                          )}
                        </button>
                      </>
                    )}

                    <button
                      type="button"
                      disabled={liveCallStatus !== 'idle'}
                      onClick={() => setWebSearchEnabled((v) => !v)}
                      title="Allow avatar to look up latest real-world knowledge via Google Search"
                      className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60 ${
                        webSearchEnabled
                          ? 'border-sky-300 bg-sky-50 text-sky-800 hover:bg-sky-100'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <Search className="h-3.5 w-3.5" />
                      {webSearchEnabled ? 'Web Search On' : 'Web Search Off'}
                    </button>

                    <button
                      type="button"
                      onClick={() => void toggleCameraStream()}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3.5 py-2.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        cameraActive
                          ? 'border-blue-300 bg-blue-50 text-blue-800 hover:bg-blue-100'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {cameraActive ? (
                        <>
                          <Video className="h-3.5 w-3.5" />
                          Camera On
                        </>
                      ) : (
                        <>
                          <VideoOff className="h-3.5 w-3.5" />
                          Open Camera
                        </>
                      )}
                    </button>
                  </div>

                  {cameraActive && (
                    <div className="relative overflow-hidden rounded-lg border border-slate-200 bg-slate-950">
                      <video
                        ref={cameraVideoRef}
                        autoPlay
                        playsInline
                        muted
                        className={`h-40 w-full object-cover ${
                          cameraFacing === 'user' ? 'scale-x-[-1]' : ''
                        }`}
                      />
                      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between bg-gradient-to-b from-black/60 to-transparent px-2.5 py-2">
                        <span className="inline-flex items-center gap-1.5 rounded bg-black/55 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur-xs">
                          <span
                            className={`h-2 w-2 rounded-full ${
                              liveCallStatus === 'connected'
                                ? 'bg-emerald-400'
                                : 'bg-sky-400'
                            }`}
                          />
                          {liveCallStatus === 'connected'
                            ? 'Avatar Seeing Live Camera (1 FPS)'
                            : 'Camera Ready for Video Call'}
                        </span>
                        <div className="pointer-events-auto flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void flipCameraFacing()}
                            title="Switch front/rear camera"
                            className="inline-flex items-center gap-1 rounded bg-black/55 px-2 py-1 text-[11px] font-medium text-white transition-colors hover:bg-black/75 cursor-pointer"
                          >
                            <RefreshCw className="h-3 w-3" />
                            Flip
                          </button>
                          <button
                            type="button"
                            onClick={stopCameraStream}
                            title="Turn off camera"
                            className="inline-flex items-center gap-1 rounded bg-black/55 px-2 py-1 text-[11px] font-medium text-white transition-colors hover:bg-red-600/80 cursor-pointer"
                          >
                            <VideoOff className="h-3 w-3" />
                            Off
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {cameraError && (
                    <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                      {cameraError}
                    </p>
                  )}

                  {liveCallStatus === 'connected' && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleSendLiveCallText();
                      }}
                      className="flex items-center gap-2"
                    >
                      <input
                        type="text"
                        value={liveCallTextInput}
                        onChange={(e) => setLiveCallTextInput(e.target.value)}
                        placeholder="Type a message to the avatar during this call..."
                        className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={!liveCallTextInput.trim()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-45 cursor-pointer whitespace-nowrap"
                      >
                        <Send className="h-3.5 w-3.5" />
                        Send
                      </button>
                    </form>
                  )}

                  {liveCallError && (
                    <p
                      className={`rounded-lg px-3 py-2 text-xs leading-relaxed font-medium ${
                        liveCallError.includes('quota')
                          ? 'border border-amber-200 bg-amber-50 text-amber-900'
                          : 'border border-red-200 bg-red-50 text-red-700'
                      }`}
                    >
                      {liveCallError}
                    </p>
                  )}

                  {liveCallSearchingQuery && (
                    <div className="inline-flex items-center gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-medium text-sky-800">
                      <Search className="h-3.5 w-3.5" />
                      Searching Google for latest info: {liveCallSearchingQuery}
                    </div>
                  )}

                  {avatarSentences.length > 0 && (
                    <div className="border-t border-slate-100 pt-3">
                      <div className="mb-2 text-xs font-semibold text-slate-700">
                        Live Avatar Transcript
                      </div>
                      <div className="max-h-36 space-y-1.5 overflow-y-auto pr-1">
                        {avatarSentences.map((sentence, idx) => (
                          <p
                            key={`${idx}-${sentence.slice(0, 12)}`}
                            className="rounded-md bg-slate-50 px-2.5 py-1.5 text-xs leading-relaxed text-slate-800"
                          >
                            {sentence}
                          </p>
                        ))}
                      </div>
                    </div>
                  )}

                  {liveCallSources.length > 0 && (
                    <div className="border-t border-slate-100 pt-3">
                      <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-sky-800">
                        <Globe className="h-3.5 w-3.5" />
                        Web Search Sources
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {liveCallSources.map((src) => (
                          <a
                            key={src.uri}
                            href={src.uri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex max-w-[230px] items-center gap-1 truncate rounded-md border border-sky-200 bg-sky-50/40 px-2 py-1 text-[11px] font-medium text-sky-700 transition-colors hover:bg-sky-50 hover:text-sky-900"
                          >
                            <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                            <span className="truncate">{src.title}</span>
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {audioMode === 'typetotalk' && (
                <div className="mt-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs leading-relaxed text-slate-600">
                      Type a message and{' '}
                      <span className="font-medium text-slate-800">
                        {analysis.speciesOrLabel || 'the avatar'}
                      </span>{' '}
                      will reply out loud with lip-sync, eye gaze, and facial expressions.
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setWebSearchEnabled((v) => !v)}
                        title="Let avatar look up real-time news, facts, and latest knowledge via Google Search"
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                          webSearchEnabled
                            ? 'border-sky-300 bg-sky-50 text-sky-800 hover:bg-sky-100'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <Search className="h-3 w-3" />
                        {webSearchEnabled ? 'Search On' : 'Search Off'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void toggleCameraStream()}
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                          cameraActive
                            ? 'border-blue-300 bg-blue-50 text-blue-800 hover:bg-blue-100'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {cameraActive ? (
                          <>
                            <Video className="h-3 w-3" />
                            Camera On
                          </>
                        ) : (
                          <>
                            <VideoOff className="h-3 w-3" />
                            Camera
                          </>
                        )}
                      </button>
                      <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5 text-[11px]">
                        <button
                          type="button"
                          onClick={() => setChatVoiceMode('auto')}
                          className={`rounded px-2 py-1 font-medium transition-colors ${
                            chatVoiceMode === 'auto'
                              ? 'bg-white text-slate-900 shadow-2xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Gemini Voice
                        </button>
                        <button
                          type="button"
                          onClick={() => setChatVoiceMode('browser')}
                          className={`rounded px-2 py-1 font-medium transition-colors ${
                            chatVoiceMode === 'browser'
                              ? 'bg-white text-slate-900 shadow-2xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Browser Voice
                        </button>
                      </div>
                      {chatMessages.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            stopGeneratedAudioPlayback();
                            setChatMessages([]);
                            setChatError(null);
                          }}
                          title="Clear conversation"
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
                        >
                          <Trash2 className="h-3 w-3" />
                          Clear
                        </button>
                      )}
                    </div>
                  </div>

                  {cameraActive && (
                    <div className="relative overflow-hidden rounded-lg border border-slate-200 bg-slate-950">
                      <video
                        ref={cameraVideoRef}
                        autoPlay
                        playsInline
                        muted
                        className={`h-36 w-full object-cover ${
                          cameraFacing === 'user' ? 'scale-x-[-1]' : ''
                        }`}
                      />
                      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between bg-gradient-to-b from-black/60 to-transparent px-2.5 py-2">
                        <span className="inline-flex items-center gap-1.5 rounded bg-black/55 px-2 py-0.5 text-[11px] font-medium text-white">
                          <span className="h-2 w-2 rounded-full bg-emerald-400" />
                          Camera Snapshot Attached on Send
                        </span>
                        <div className="pointer-events-auto flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void flipCameraFacing()}
                            title="Switch front/rear camera"
                            className="inline-flex items-center gap-1 rounded bg-black/55 px-2 py-1 text-[11px] font-medium text-white transition-colors hover:bg-black/75 cursor-pointer"
                          >
                            <RefreshCw className="h-3 w-3" />
                            Flip
                          </button>
                          <button
                            type="button"
                            onClick={stopCameraStream}
                            title="Turn off camera"
                            className="inline-flex items-center gap-1 rounded bg-black/55 px-2 py-1 text-[11px] font-medium text-white transition-colors hover:bg-red-600/80 cursor-pointer"
                          >
                            <VideoOff className="h-3 w-3" />
                            Off
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {cameraError && (
                    <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                      {cameraError}
                    </p>
                  )}

                  {/* Voice & Language quick selectors */}
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="chat-voice"
                        className="block text-xs font-medium text-slate-700"
                      >
                        Avatar Voice
                      </label>
                      <select
                        id="chat-voice"
                        value={ttsVoice}
                        onChange={(e) => setTtsVoice(e.target.value as VoiceOption)}
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                      >
                        {VOICE_OPTIONS.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="chat-style"
                        className="block text-xs font-medium text-slate-700"
                      >
                        Personality / Style
                      </label>
                      <input
                        id="chat-style"
                        type="text"
                        value={ttsStyle}
                        onChange={(e) => setTtsStyle(e.target.value)}
                        placeholder="Friendly, witty, curious..."
                        className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Conversation History */}
                  <div
                    ref={chatScrollRef}
                    className="max-h-52 min-h-[120px] space-y-2 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50/70 p-3"
                  >
                    {chatMessages.length === 0 ? (
                      <div className="flex flex-col items-start gap-2">
                        <p className="text-xs text-slate-500">
                          Start a conversation below or try a quick prompt:
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {(cameraActive
                            ? [
                                'What do you see in front of the camera right now?',
                                '看看我摄像头画面里有什么？',
                                'How is the lighting and background around me?',
                              ]
                            : webSearchEnabled
                              ? [
                                  'Hi! Introduce yourself.',
                                  "What's the latest AI and tech news today?",
                                  '今天有哪些最新热点新闻？',
                                  'What is the weather in Tokyo right now?',
                                ]
                              : [
                                  'Hi! Introduce yourself.',
                                  'What are you thinking about right now?',
                                  'Tell me something surprising!',
                                  '你好！介绍一下你自己吧。',
                                ]
                          ).map((prompt) => (
                            <button
                              key={prompt}
                              type="button"
                              onClick={() => handleSendChatMessage(prompt)}
                              disabled={isChatThinking}
                              className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50/60 hover:text-blue-700 disabled:opacity-50"
                            >
                              {prompt}
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      chatMessages.map((msg) => (
                        <div
                          key={msg.id}
                          className={`flex ${
                            msg.role === 'user' ? 'justify-end' : 'justify-start'
                          }`}
                        >
                          <div
                            className={`max-w-[85%] rounded-lg px-3 py-2 text-xs leading-relaxed ${
                              msg.role === 'user'
                                ? 'bg-slate-900 text-white'
                                : 'border border-slate-200 bg-white text-slate-800 shadow-2xs'
                            }`}
                          >
                            <div className="mb-0.5 flex items-center justify-between gap-2 text-[11px] font-medium opacity-75">
                              <span>
                                {msg.role === 'user'
                                  ? 'You'
                                  : analysis.speciesOrLabel || 'Avatar'}
                              </span>
                              {msg.role === 'avatar' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    stopGeneratedAudioPlayback();
                                    void speakTextWithAvatar(msg.text, {
                                      browserOnly: chatVoiceMode === 'browser',
                                      label: 'Type-to-Talk Reply',
                                      onNotice: setChatError,
                                    }).catch((err: unknown) => {
                                      setChatError(
                                        err instanceof Error
                                          ? err.message
                                          : 'Could not replay avatar reply.'
                                      );
                                    });
                                  }}
                                  title="Replay spoken reply"
                                  className="inline-flex items-center gap-0.5 text-[10px] text-blue-600 hover:text-blue-700"
                                >
                                  <Volume2 className="h-3 w-3" />
                                  Replay
                                </button>
                              )}
                            </div>
                            <p>{msg.text}</p>
                            {msg.role === 'avatar' &&
                              msg.sources &&
                              msg.sources.length > 0 && (
                                <div className="mt-2 border-t border-slate-100 pt-1.5">
                                  <div className="mb-1 flex items-center gap-1 text-[11px] font-medium text-sky-700">
                                    <Globe className="h-2.5 w-2.5" />
                                    Sources
                                  </div>
                                  <div className="flex flex-wrap gap-1">
                                    {msg.sources.map((src) => (
                                      <a
                                        key={src.uri}
                                        href={src.uri}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex max-w-[200px] items-center gap-1 truncate rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-sky-700 transition-colors hover:border-sky-300 hover:bg-sky-50"
                                      >
                                        <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                                        <span className="truncate">{src.title}</span>
                                      </a>
                                    ))}
                                  </div>
                                </div>
                              )}
                          </div>
                        </div>
                      ))
                    )}
                    {isChatThinking && (
                      <div className="flex justify-start">
                        <div className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-500 shadow-2xs">
                          <RefreshCw className="h-3 w-3 animate-spin text-blue-600" />
                          {webSearchEnabled
                            ? 'Searching web & thinking...'
                            : 'Thinking of a reply...'}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Message Composer */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void handleSendChatMessage();
                    }}
                    className="flex items-center gap-2"
                  >
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder="Type what you want to say to the avatar..."
                      className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={isChatThinking || !chatInput.trim()}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    >
                      <Send className="h-4 w-4" />
                      {isChatThinking ? 'Thinking...' : 'Send'}
                    </button>
                    {isPlayingGeneratedAudio && (
                      <button
                        type="button"
                        onClick={stopGeneratedAudioPlayback}
                        className="inline-flex items-center justify-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-medium text-red-700 transition-colors hover:bg-red-100 whitespace-nowrap"
                      >
                        <Square className="h-3 w-3 fill-current" />
                        Stop
                      </button>
                    )}
                  </form>

                  {chatError && (
                    <p
                      className={`rounded-lg px-3 py-2 text-xs leading-relaxed font-medium ${
                        chatError.includes('quota')
                          ? 'border border-amber-200 bg-amber-50 text-amber-900'
                          : 'border border-red-200 bg-red-50 text-red-700'
                      }`}
                    >
                      {chatError}
                    </p>
                  )}
                </div>
              )}

              {audioMode === 'tts' && (
                <div className="mt-4 space-y-3">
                  <div>
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="tts-script"
                        className="block text-xs font-medium text-slate-700"
                      >
                        Script to Speak
                      </label>
                      <button
                        type="button"
                        onClick={injectHesitationScript}
                        className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-900 transition-colors hover:bg-amber-100 cursor-pointer shadow-2xs"
                        title="Inject pauses, hesitations, and vocal tone changes characteristic of convincing lying or guarded speech"
                      >
                        <Sparkles className="h-3 w-3 text-amber-600" />
                        Inject Hesitations (撒谎/迟疑停顿)
                      </button>
                    </div>
                    <textarea
                      id="tts-script"
                      rows={3}
                      value={ttsText}
                      onChange={(e) => setTtsText(e.target.value)}
                      placeholder="Type what you want your avatar to say..."
                      className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="tts-voice"
                        className="block text-xs font-medium text-slate-700"
                      >
                        Voice Persona
                      </label>
                      <select
                        id="tts-voice"
                        value={ttsVoice}
                        onChange={(e) =>
                          setTtsVoice(e.target.value as VoiceOption)
                        }
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                      >
                        {VOICE_OPTIONS.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <div className="flex items-center justify-between">
                        <label
                          htmlFor="tts-style"
                          className="block text-xs font-medium text-slate-700"
                        >
                          Delivery Style
                        </label>
                        <span className="text-[10px] text-slate-400">Tone &amp; Inflection</span>
                      </div>
                      <input
                        id="tts-style"
                        type="text"
                        value={ttsStyle}
                        onChange={(e) => setTtsStyle(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                      />
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            setTtsStyle(
                              'Hesitant, guarded, nervous deception with subtle pauses and vocal pitch strain'
                            )
                          }
                          className="rounded border border-amber-200 bg-amber-50/80 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 hover:bg-amber-100 cursor-pointer"
                        >
                          Hesitant / Deceptive (撒谎迟疑)
                        </button>
                        <button
                          type="button"
                          onClick={() => setTtsStyle('Friendly, articulate, conversational')}
                          className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] text-slate-600 hover:bg-slate-100 cursor-pointer"
                        >
                          Friendly
                        </button>
                        <button
                          type="button"
                          onClick={() => setTtsStyle('Confident, steady, authoritative')}
                          className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] text-slate-600 hover:bg-slate-100 cursor-pointer"
                        >
                          Confident
                        </button>
                      </div>
                    </div>
                  </div>

                  {browserVoices.length > 0 && (
                    <div className="space-y-2.5">
                      <div>
                        <label
                          htmlFor="browser-voice-select"
                          className="block text-xs font-medium text-slate-700"
                        >
                          Browser Voice (Local TTS)
                        </label>
                        <select
                          id="browser-voice-select"
                          value={selectedBrowserVoiceUri}
                          onChange={(e) => setSelectedBrowserVoiceUri(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                        >
                          {browserVoices.map((bv) => (
                            <option key={bv.voiceURI} value={bv.voiceURI}>
                              {bv.name} ({bv.lang})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="grid grid-cols-1 gap-4 pt-1 sm:grid-cols-2">
                        <div>
                          <div className="flex items-center justify-between text-xs">
                            <label htmlFor="browser-pitch" className="font-medium text-slate-700">
                              Local Pitch
                            </label>
                            <span className="font-mono tabular-nums text-slate-900">
                              {browserPitch.toFixed(1)}x
                            </span>
                          </div>
                          <input
                            id="browser-pitch"
                            type="range"
                            min={0.5}
                            max={2.0}
                            step={0.1}
                            value={browserPitch}
                            onChange={(e) => setBrowserPitch(Number(e.target.value))}
                            className="mt-2 h-1.5 w-full cursor-pointer"
                          />
                        </div>

                        <div>
                          <div className="flex items-center justify-between text-xs">
                            <label htmlFor="browser-rate" className="font-medium text-slate-700">
                              Local Speed
                            </label>
                            <span className="font-mono tabular-nums text-slate-900">
                              {browserRate.toFixed(1)}x
                            </span>
                          </div>
                          <input
                            id="browser-rate"
                            type="range"
                            min={0.5}
                            max={2.0}
                            step={0.1}
                            value={browserRate}
                            onChange={(e) => setBrowserRate(Number(e.target.value))}
                            className="mt-2 h-1.5 w-full cursor-pointer"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-col gap-2 sm:flex-row">
                    <button
                      type="button"
                      onClick={handleSpeakTts}
                      disabled={isGeneratingTts || !ttsText.trim()}
                      className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                    >
                      <AudioLines className="h-4 w-4" />
                      {isGeneratingTts
                        ? 'Synthesizing Voice...'
                        : 'Speak & Lip-Sync'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTtsError(null);
                        const ok = speakWithBrowserFallback(ttsText);
                        if (!ok) {
                          setTtsError(
                            'Browser speech synthesis is unavailable in this browser.'
                          );
                        }
                      }}
                      disabled={!ttsText.trim()}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                      Browser Voice
                    </button>
                    {isPlayingGeneratedAudio && (
                      <button
                        type="button"
                        onClick={stopGeneratedAudioPlayback}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-medium text-red-700 transition-colors hover:bg-red-100 whitespace-nowrap"
                      >
                        <Square className="h-3 w-3 fill-current" />
                        Stop
                      </button>
                    )}
                  </div>

                  {ttsError && (
                    <p
                      className={`rounded-lg px-3 py-2 text-xs leading-relaxed font-medium ${
                        ttsError.includes('quota')
                          ? 'border border-amber-200 bg-amber-50 text-amber-900'
                          : 'border border-red-200 bg-red-50 text-red-700'
                      }`}
                    >
                      {ttsError}
                    </p>
                  )}
                </div>
              )}

              {audioMode === 'audiofile' && (
                <div className="mt-4 space-y-3">
                  <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3.5 py-3 hover:border-slate-400">
                    <input
                      type="file"
                      accept="audio/*"
                      className="sr-only"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleAudioFileUpload(f);
                        e.target.value = '';
                      }}
                    />
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Upload className="h-4 w-4 shrink-0 text-slate-600" />
                      <span className="truncate text-xs font-medium text-slate-700">
                        {audioFileName || 'Choose WAV, MP3, or M4A audio file'}
                      </span>
                    </div>
                    <span className="text-xs font-medium text-blue-600 whitespace-nowrap">
                      Select
                    </span>
                  </label>

                  {audioFileUrl && (
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={handlePlayUploadedAudio}
                          className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
                        >
                          <Play className="h-3.5 w-3.5" />
                          Replay Audio with Lip Sync
                        </button>
                        {isPlayingGeneratedAudio && (
                          <button
                            type="button"
                            onClick={stopGeneratedAudioPlayback}
                            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 transition-colors hover:bg-red-100 whitespace-nowrap"
                          >
                            <Square className="h-3 w-3 fill-current" />
                            Stop
                          </button>
                        )}
                      </div>

                      <div className="border-t border-slate-100 pt-3 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5 font-medium text-slate-700">
                            <Captions className="h-3.5 w-3.5 text-blue-600" />
                            {isTranscribingSubtitles
                              ? 'Generating AI timed subtitles...'
                              : uploadedSubtitleSchedule &&
                                  uploadedSubtitleSchedule.cues.length > 0
                                ? `Auto Subtitles Ready (${uploadedSubtitleSchedule.cues.length} cues)`
                                : 'Auto Subtitles'}
                          </span>
                          <div className="flex items-center gap-1.5">
                            {uploadedSubtitleSchedule &&
                              uploadedSubtitleSchedule.cues.length > 0 && (
                                <button
                                  type="button"
                                  onClick={handleDownloadUploadedSrt}
                                  className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                                >
                                  <Download className="h-3 w-3" />
                                  .SRT
                                </button>
                              )}
                            {latestAudioSourceRef.current && !isTranscribingSubtitles && (
                              <button
                                type="button"
                                onClick={() => {
                                  const src = latestAudioSourceRef.current;
                                  if (!src) return;
                                  const dur =
                                    uploadedSubtitleSchedule?.durationSec ||
                                    playbackTimelineRef.current?.timeline.duration ||
                                    5;
                                  const cacheKey = `${audioFileName || src.label}|regen-${Date.now()}`;
                                  void transcribeAudioForSubtitles(
                                    src.base64,
                                    src.mimeType,
                                    dur,
                                    cacheKey,
                                    playbackTimelineRef.current?.timeline
                                  );
                                }}
                                className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                              >
                                <RefreshCw className="h-3 w-3" />
                                Regenerate
                              </button>
                            )}
                          </div>
                        </div>
                        {subtitleGenError && (
                          <p className="mt-1.5 text-[11px] text-amber-700">
                            {subtitleGenError}
                          </p>
                        )}
                        <textarea
                          rows={2}
                          value={uploadedSubtitleSchedule?.sourceText || ''}
                          onChange={(e) =>
                            handleApplyEditedUploadedSubtitles(e.target.value)
                          }
                          placeholder={
                            isTranscribingSubtitles
                              ? 'Transcribing speech into timed captions...'
                              : 'Auto-transcribed captions appear here (or type/paste custom subtitles)...'
                          }
                          className="mt-2 w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}
              {/* Collapsible Voice Timbre & EQ Studio */}
              {audioMode !== 'microphone' && (
                <div className="mt-4 border-t border-slate-100 pt-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setShowVoiceTimbre((v) => !v)}
                      aria-expanded={showVoiceTimbre}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 hover:text-blue-600 transition-colors cursor-pointer"
                    >
                      <ChevronDown
                        className={`h-3.5 w-3.5 text-slate-500 transition-transform duration-150 ${
                          showVoiceTimbre ? 'rotate-180' : ''
                        }`}
                      />
                      <span>Voice Timbre &amp; EQ</span>
                      <span className="font-normal text-slate-500">
                        ·{' '}
                        {VOICE_TIMBRE_PRESETS.find((p) => p.id === voiceTimbre.preset)
                          ?.shortLabel ?? 'Custom'}
                      </span>
                    </button>
                    {!isNeutralTimbre(voiceTimbre) && (
                      <button
                        type="button"
                        onClick={() => setVoiceTimbre(DEFAULT_VOICE_TIMBRE)}
                        className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 transition-colors hover:bg-slate-100 cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                  </div>

                  {showVoiceTimbre && (
                    <div className="mt-3 space-y-3">
                      <div className="flex flex-wrap gap-1.5">
                        {VOICE_TIMBRE_PRESETS.map((preset: VoiceTimbrePreset) => {
                          const active = voiceTimbre.preset === preset.id;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() =>
                                setVoiceTimbre({
                                  preset: preset.id,
                                  ...preset.settings,
                                })
                              }
                              title={preset.label}
                              className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                                active
                                  ? 'bg-blue-600 text-white shadow-2xs'
                                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              {preset.label}
                            </button>
                          );
                        })}
                      </div>

                      <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
                        <div>
                          <div className="flex items-center justify-between text-[11px]">
                            <label htmlFor="timbre-pitch" className="font-medium text-slate-700">
                              Pitch
                            </label>
                            <span className="font-mono tabular-nums text-slate-900">
                              {voiceTimbre.pitchSemitones >= 0 ? '+' : ''}
                              {voiceTimbre.pitchSemitones.toFixed(1)} st
                            </span>
                          </div>
                          <input
                            id="timbre-pitch"
                            type="range"
                            min={-10}
                            max={10}
                            step={0.5}
                            value={voiceTimbre.pitchSemitones}
                            onChange={(e) =>
                              setVoiceTimbre((prev) => ({
                                ...prev,
                                preset: 'custom',
                                pitchSemitones: Number(e.target.value),
                              }))
                            }
                            className="mt-1.5 h-1.5 w-full cursor-pointer"
                          />
                        </div>

                        <div>
                          <div className="flex items-center justify-between text-[11px]">
                            <label htmlFor="timbre-low" className="font-medium text-slate-700">
                              Low EQ
                            </label>
                            <span className="font-mono tabular-nums text-slate-900">
                              {voiceTimbre.lowGainDb >= 0 ? '+' : ''}
                              {voiceTimbre.lowGainDb.toFixed(1)} dB
                            </span>
                          </div>
                          <input
                            id="timbre-low"
                            type="range"
                            min={-12}
                            max={12}
                            step={0.5}
                            value={voiceTimbre.lowGainDb}
                            onChange={(e) =>
                              setVoiceTimbre((prev) => ({
                                ...prev,
                                preset: 'custom',
                                lowGainDb: Number(e.target.value),
                              }))
                            }
                            className="mt-1.5 h-1.5 w-full cursor-pointer"
                          />
                        </div>

                        <div>
                          <div className="flex items-center justify-between text-[11px]">
                            <label htmlFor="timbre-mid" className="font-medium text-slate-700">
                              Mid EQ
                            </label>
                            <span className="font-mono tabular-nums text-slate-900">
                              {voiceTimbre.midGainDb >= 0 ? '+' : ''}
                              {voiceTimbre.midGainDb.toFixed(1)} dB
                            </span>
                          </div>
                          <input
                            id="timbre-mid"
                            type="range"
                            min={-12}
                            max={12}
                            step={0.5}
                            value={voiceTimbre.midGainDb}
                            onChange={(e) =>
                              setVoiceTimbre((prev) => ({
                                ...prev,
                                preset: 'custom',
                                midGainDb: Number(e.target.value),
                              }))
                            }
                            className="mt-1.5 h-1.5 w-full cursor-pointer"
                          />
                        </div>

                        <div>
                          <div className="flex items-center justify-between text-[11px]">
                            <label htmlFor="timbre-high" className="font-medium text-slate-700">
                              High EQ
                            </label>
                            <span className="font-mono tabular-nums text-slate-900">
                              {voiceTimbre.highGainDb >= 0 ? '+' : ''}
                              {voiceTimbre.highGainDb.toFixed(1)} dB
                            </span>
                          </div>
                          <input
                            id="timbre-high"
                            type="range"
                            min={-12}
                            max={12}
                            step={0.5}
                            value={voiceTimbre.highGainDb}
                            onChange={(e) =>
                              setVoiceTimbre((prev) => ({
                                ...prev,
                                preset: 'custom',
                                highGainDb: Number(e.target.value),
                              }))
                            }
                            className="mt-1.5 h-1.5 w-full cursor-pointer"
                          />
                        </div>

                        <div className="col-span-2 sm:col-span-2">
                          <div className="flex items-center justify-between text-[11px]">
                            <label htmlFor="timbre-robot" className="font-medium text-slate-700">
                              Mecha Mod
                            </label>
                            <span className="font-mono tabular-nums text-slate-900">
                              {Math.round(voiceTimbre.robotMix * 100)}%
                            </span>
                          </div>
                          <input
                            id="timbre-robot"
                            type="range"
                            min={0}
                            max={1}
                            step={0.05}
                            value={voiceTimbre.robotMix}
                            onChange={(e) =>
                              setVoiceTimbre((prev) => ({
                                ...prev,
                                preset: 'custom',
                                robotMix: Number(e.target.value),
                              }))
                            }
                            className="mt-1.5 h-1.5 w-full cursor-pointer"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
              </div>
            )}

            {/* Performance & Rig Tab: Expressions, Eyebrow Raise, VFX, Physiology, 2D Body IK & Limb Motion */}
            {studioInspectorTab === 'performance' && (
              <div className="divide-y divide-slate-100 p-5">
                {/* Group A: Facial Expression & Eyebrow Raise */}
                <div className="pb-5">
                    <div className="mb-2.5 flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                        <Smile className="h-3.5 w-3.5 text-blue-600" />
                        Facial Expression
                      </span>
                      <button
                        type="button"
                        onClick={() => setAutoExpression((prev) => !prev)}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          autoExpression
                            ? 'bg-emerald-600 text-white'
                            : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                        }`}
                        title="Automatically adapt facial expression to dialogue emotion"
                      >
                        Auto {autoExpression ? 'On' : 'Off'}
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-4">
                      {(() => {
                        const combinedExpressionOptions = [
                          ...ALL_EXPRESSION_OPTIONS,
                          ...Object.keys(emotionOcularMap)
                            .filter((k) => !ALL_EXPRESSION_OPTIONS.some((o) => o.id === k))
                            .map((k) => ({ id: k as AvatarExpression, label: k.charAt(0).toUpperCase() + k.slice(1), zh: undefined as string | undefined })),
                        ];
                        return combinedExpressionOptions.map((expr) => (
                          <button
                            key={expr.id}
                            type="button"
                            onClick={() => {
                              setAutoExpression(false);
                              setAvatarExpression(expr.id);
                              setConfigEmotionId(expr.id);
                            }}
                            className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                              avatarExpression === expr.id
                                ? 'bg-blue-600 text-white'
                                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            {expr.label}
                            {expr.zh ? ` ${expr.zh}` : ''}
                          </button>
                        ));
                      })()}
                    </div>

                    {/* Emotion -> Pupil Offset & Eyelid Closure Independent Mapping */}
                    {(() => {
                      const combinedExpressionOptions = [
                        ...ALL_EXPRESSION_OPTIONS,
                        ...Object.keys(emotionOcularMap)
                          .filter((k) => !ALL_EXPRESSION_OPTIONS.some((o) => o.id === k))
                          .map((k) => ({ id: k as AvatarExpression, label: k.charAt(0).toUpperCase() + k.slice(1), zh: undefined as string | undefined })),
                      ];
                      const activeCfgMeta =
                        combinedExpressionOptions.find((e) => e.id === configEmotionId) ??
                        combinedExpressionOptions[0];
                      const activeDef = DEFAULT_EMOTION_OCULAR_MAP[configEmotionId] ?? DEFAULT_EMOTION_OCULAR_MAP.neutral;
                      const activeVal = emotionOcularMap[configEmotionId] ?? activeDef;
                      const isCustomized = Boolean(
                        emotionOcularMap[configEmotionId] &&
                          (Math.abs(activeVal.pupilX - activeDef.pupilX) > 0.005 ||
                            Math.abs(activeVal.pupilY - activeDef.pupilY) > 0.005 ||
                            Math.abs(activeVal.eyelidClosure - activeDef.eyelidClosure) > 0.005 ||
                            Math.abs((activeVal.pupilDilation ?? 1.0) - (activeDef.pupilDilation ?? 1.0)) > 0.005 ||
                            Math.abs((activeVal.squint ?? 0.0) - (activeDef.squint ?? 0.0)) > 0.005 ||
                            Math.abs((activeVal.browHeight ?? 0.0) - (activeDef.browHeight ?? 0.0)) > 0.005 ||
                            Math.abs((activeVal.browArch ?? 0.0) - (activeDef.browArch ?? 0.0)) > 0.005 ||
                            Math.abs((activeVal.browTilt ?? 0.0) - (activeDef.browTilt ?? 0.0)) > 0.005 ||
                            Math.abs((activeVal.browPinch ?? 0.0) - (activeDef.browPinch ?? 0.0)) > 0.005 ||
                            Math.abs((activeVal.saccadeAmp ?? 1.0) - (activeDef.saccadeAmp ?? 1.0)) > 0.005 ||
                            Math.abs((activeVal.blinkCadence ?? 1.0) - (activeDef.blinkCadence ?? 1.0)) > 0.005 ||
                            Math.abs((activeVal.catchlight ?? 1.0) - (activeDef.catchlight ?? 1.0)) > 0.005)
                      );

                      const updateMapping = (patch: Partial<EmotionOcularMapping>) => {
                        if (previewEmotionMappingOnStage) {
                          setAutoExpression(false);
                          setAvatarExpression(configEmotionId);
                          avatarExpressionRef.current = configEmotionId;
                        }
                        setEmotionOcularMap((prev) => {
                          const defFallback =
                            DEFAULT_EMOTION_OCULAR_MAP[configEmotionId] ?? DEFAULT_EMOTION_OCULAR_MAP.neutral;
                          const base = prev[configEmotionId] ?? defFallback;
                          const nextEntry = clampEmotionOcularMapping(
                            { ...base, ...patch },
                            defFallback
                          );
                          const nextMap: EmotionOcularConfigMap = {
                            ...prev,
                            [configEmotionId]: nextEntry,
                          };
                          setCustomEmotionOcularMap(nextMap);
                          standbyOcularVersionRef.current += 1;
                          return nextMap;
                        });
                      };

                      const applyMappingPadPointer = (
                        e: React.PointerEvent<HTMLDivElement>
                      ) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        const nx = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2.3;
                        const ny = -((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2.3;
                        updateMapping({
                          pupilX: Math.max(-1, Math.min(1, nx)),
                          pupilY: Math.max(-1, Math.min(1, ny)),
                        });
                      };

                      return (
                        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/75 p-3.5 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-1.5">
                                <Eye className="h-3.5 w-3.5 text-cyan-600" />
                                <span className="text-xs font-semibold text-slate-800">
                                  Emotion → Pupil &amp; Eyelid Mapping (情绪眼部映射)
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-500">
                                Configure independent pupil gaze offset &amp; eyelid closure per emotion with smooth interpolation
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setPreviewEmotionMappingOnStage((p) => !p)}
                                className={`rounded-md px-2 py-1 text-[10px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                                  previewEmotionMappingOnStage
                                    ? 'bg-cyan-600 text-white'
                                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                                }`}
                                title="Auto-switch avatar to the selected emotion while configuring for real-time preview"
                              >
                                Live Preview {previewEmotionMappingOnStage ? 'On' : 'Off'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setCustomEmotionOcularMap({});
                                  setEmotionOcularMap({});
                                  setEmotionTransitionMs(320);
                                  standbyOcularVersionRef.current += 1;
                                }}
                                className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] font-medium text-slate-600 hover:bg-slate-100 cursor-pointer whitespace-nowrap"
                                title="Reset all emotion-ocular mappings and transition speed to defaults"
                              >
                                Reset All
                              </button>
                            </div>
                          </div>

                          {/* Core Emotions Quick Config Tabs + Full Selector */}
                          <div className="flex flex-wrap items-center gap-1.5">
                            {CORE_EMOTION_OPTIONS.map((emo) => {
                              const selected = configEmotionId === emo.id;
                              const hasCustom = Boolean(emotionOcularMap[emo.id]);
                              return (
                                <button
                                  key={emo.id}
                                  type="button"
                                  onClick={() => {
                                    setConfigEmotionId(emo.id);
                                    if (previewEmotionMappingOnStage) {
                                      setAutoExpression(false);
                                      setAvatarExpression(emo.id);
                                    }
                                  }}
                                  className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                                    selected
                                      ? 'bg-slate-900 text-white'
                                      : hasCustom
                                        ? 'border border-cyan-300 bg-cyan-50 text-cyan-800 hover:bg-cyan-100'
                                        : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                                  }`}
                                >
                                  {emo.zh} {emo.label}
                                </button>
                              );
                            })}
                            <select
                              aria-label="Select any emotion to configure"
                              value={configEmotionId}
                              onChange={(e) => {
                                const nextId = e.target.value as AvatarExpression;
                                setConfigEmotionId(nextId);
                                if (previewEmotionMappingOnStage) {
                                  setAutoExpression(false);
                                  setAvatarExpression(nextId);
                                }
                              }}
                              className="ml-auto rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 cursor-pointer"
                            >
                              {(() => {
                                const combinedExpressionOptions = [
                                  ...ALL_EXPRESSION_OPTIONS,
                                  ...Object.keys(emotionOcularMap)
                                    .filter((k) => !ALL_EXPRESSION_OPTIONS.some((o) => o.id === k))
                                    .map((k) => ({ id: k as AvatarExpression, label: k.charAt(0).toUpperCase() + k.slice(1), zh: undefined as string | undefined })),
                                ];
                                return combinedExpressionOptions.map((opt) => (
                                  <option key={opt.id} value={opt.id}>
                                    {opt.label}
                                    {opt.zh ? ` (${opt.zh})` : ''}
                                  </option>
                                ));
                              })()}
                            </select>
                          </div>

                          {/* Active Emotion Pupil 2D Pad + Offset Sliders + Eyelid Closure */}
                          <div className="rounded-lg border border-slate-200/90 bg-white p-3 space-y-3">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-semibold text-slate-800">
                                Editing: {activeCfgMeta.label}
                                {activeCfgMeta.zh ? ` (${activeCfgMeta.zh})` : ''}
                              </span>
                              <div className="flex items-center gap-2">
                                {isCustomized && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEmotionOcularMap((prev) => {
                                        const next = { ...prev };
                                        delete next[configEmotionId];
                                        setCustomEmotionOcularMap(next);
                                        standbyOcularVersionRef.current += 1;
                                        return next;
                                      });
                                    }}
                                    className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                                  >
                                    Reset {activeCfgMeta.label}
                                  </button>
                                )}
                              </div>
                            </div>

                            <div className="grid gap-3.5 sm:grid-cols-[96px_1fr] items-center">
                              <div className="flex flex-col items-center gap-1.5">
                                <div
                                  role="slider"
                                  tabIndex={0}
                                  aria-label="Emotion Pupil Offset 2D Pad"
                                  aria-valuetext={`X ${Math.round(activeVal.pupilX * 100)}%, Y ${Math.round(activeVal.pupilY * 100)}%`}
                                  onPointerDown={(e) => {
                                    e.currentTarget.setPointerCapture(e.pointerId);
                                    applyMappingPadPointer(e);
                                  }}
                                  onPointerMove={(e) => {
                                    if (e.buttons !== 1) return;
                                    applyMappingPadPointer(e);
                                  }}
                                  className="relative h-22 w-22 rounded-full border border-slate-300 bg-slate-100/80 cursor-crosshair touch-none select-none overflow-hidden"
                                >
                                  <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-slate-300/80" />
                                  <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-slate-300/80" />
                                  <div
                                    className="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-cyan-600 shadow-sm"
                                    style={{
                                      left: `${(activeVal.pupilX * 0.42 + 0.5) * 100}%`,
                                      top: `${(-activeVal.pupilY * 0.42 + 0.5) * 100}%`,
                                    }}
                                  />
                                </div>
                                <button
                                  type="button"
                                  onClick={() => updateMapping({ pupilX: 0, pupilY: 0 })}
                                  className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                                >
                                  Center (归中)
                                </button>
                              </div>

                              <div className="space-y-2">
                                <div>
                                  <div className="flex items-center justify-between text-[11px]">
                                    <label
                                      htmlFor="emotion-pupil-x"
                                      className="font-medium text-slate-700"
                                    >
                                      Pupil Horizontal (眼珠水平偏移)
                                    </label>
                                    <span className="font-mono tabular-nums text-slate-900">
                                      {activeVal.pupilX > 0 ? '+' : ''}
                                      {Math.round(activeVal.pupilX * 100)}%
                                    </span>
                                  </div>
                                  <input
                                    id="emotion-pupil-x"
                                    type="range"
                                    min={-100}
                                    max={100}
                                    step={1}
                                    value={Math.round(activeVal.pupilX * 100)}
                                    onChange={(e) =>
                                      updateMapping({ pupilX: Number(e.target.value) / 100 })
                                    }
                                    className="mt-1 h-1.5 w-full cursor-pointer accent-cyan-600"
                                  />
                                </div>

                                <div>
                                  <div className="flex items-center justify-between text-[11px]">
                                    <label
                                      htmlFor="emotion-pupil-y"
                                      className="font-medium text-slate-700"
                                    >
                                      Pupil Vertical (眼珠垂直偏移)
                                    </label>
                                    <span className="font-mono tabular-nums text-slate-900">
                                      {activeVal.pupilY > 0 ? '+' : ''}
                                      {Math.round(activeVal.pupilY * 100)}%
                                    </span>
                                  </div>
                                  <input
                                    id="emotion-pupil-y"
                                    type="range"
                                    min={-100}
                                    max={100}
                                    step={1}
                                    value={Math.round(activeVal.pupilY * 100)}
                                    onChange={(e) =>
                                      updateMapping({ pupilY: Number(e.target.value) / 100 })
                                    }
                                    className="mt-1 h-1.5 w-full cursor-pointer accent-cyan-600"
                                  />
                                </div>

                                <div>
                                  <div className="flex items-center justify-between text-[11px]">
                                    <label
                                      htmlFor="emotion-eyelid-closure"
                                      className="font-medium text-slate-700"
                                    >
                                      Eyelid Closure (眼睑闭合度)
                                    </label>
                                    <span className="font-mono tabular-nums text-slate-900">
                                      {activeVal.eyelidClosure < -0.005
                                        ? `Wide ${Math.round(activeVal.eyelidClosure * 100)}%`
                                        : `${Math.round(activeVal.eyelidClosure * 100)}%`}
                                    </span>
                                  </div>
                                  <input
                                    id="emotion-eyelid-closure"
                                    type="range"
                                    min={-35}
                                    max={100}
                                    step={1}
                                    value={Math.round(activeVal.eyelidClosure * 100)}
                                    onChange={(e) =>
                                      updateMapping({ eyelidClosure: Number(e.target.value) / 100 })
                                    }
                                    className="mt-1 h-1.5 w-full cursor-pointer accent-emerald-600"
                                  />
                                </div>
                              </div>
                            </div>

                            {/* Biometric Realism & Dynamics (生理微动与真实感高级控制) */}
                            <div className="mt-2.5 rounded-lg border border-slate-200/90 bg-slate-50/70 p-2.5 space-y-2.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() => setShowEmotionRealismAdvanced((p) => !p)}
                                  className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-800 hover:text-slate-900 cursor-pointer"
                                >
                                  <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                                  <span>Biometric Realism Controls (生理真实感高级微动)</span>
                                  <ChevronDown
                                    className={`h-3.5 w-3.5 text-slate-400 transition-transform ${
                                      showEmotionRealismAdvanced ? 'rotate-180' : ''
                                    }`}
                                  />
                                </button>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateMapping({
                                        pupilDilation: activeDef.pupilDilation ?? 1.0,
                                        squint: activeDef.squint ?? 0.0,
                                        browHeight: activeDef.browHeight ?? 0.0,
                                        browArch: activeDef.browArch ?? 0.0,
                                        browTilt: activeDef.browTilt ?? 0.0,
                                        browPinch: activeDef.browPinch ?? 0.0,
                                        saccadeAmp: activeDef.saccadeAmp ?? 1.0,
                                        blinkCadence: activeDef.blinkCadence ?? 1.0,
                                        catchlight: activeDef.catchlight ?? 1.0,
                                      })
                                    }
                                    className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                                    title="Reset realism dynamics for active emotion to defaults"
                                  >
                                    Reset Realism
                                  </button>
                                </div>
                              </div>
                              <p className="text-[10px] text-slate-500">
                                Autonomous physiological ocular parameters: pupil sympathetic dilation, Duchenne squint, brow height coupling, micro-saccades, blink cadence, and corneal tear glisten.
                              </p>

                              {showEmotionRealismAdvanced && (
                                <div className="grid gap-2.5 pt-1 sm:grid-cols-2">
                                  {/* 1. Pupil Dilation */}
                                  <div className="rounded-md border border-slate-200/80 bg-white p-2 shadow-xs">
                                    <div className="flex items-center justify-between text-[11px]">
                                      <label
                                        htmlFor="emotion-pupil-dilation"
                                        className="font-medium text-slate-700"
                                        title="Sympathetic nervous system pupil scaling (dilated in surprise/joy, constricted in glare/anger)"
                                      >
                                        Pupil Dilation (瞳孔缩放)
                                      </label>
                                      <span className="font-mono tabular-nums text-slate-900">
                                        {Math.round((activeVal.pupilDilation ?? 1.0) * 100)}%
                                        {(activeVal.pupilDilation ?? 1.0) > 1.05
                                          ? ' ✦'
                                          : (activeVal.pupilDilation ?? 1.0) < 0.95
                                            ? ' ⬝'
                                            : ''}
                                      </span>
                                    </div>
                                    <input
                                      id="emotion-pupil-dilation"
                                      type="range"
                                      min={60}
                                      max={140}
                                      step={1}
                                      value={Math.round((activeVal.pupilDilation ?? 1.0) * 100)}
                                      onChange={(e) =>
                                        updateMapping({ pupilDilation: Number(e.target.value) / 100 })
                                      }
                                      className="mt-1 h-1.5 w-full cursor-pointer accent-amber-500"
                                    />
                                    <div className="mt-0.5 flex justify-between text-[9px] text-slate-400">
                                      <span>60% Constrict</span>
                                      <span>100% Normal</span>
                                      <span>140% Dilate</span>
                                    </div>
                                  </div>

                                  {/* 2. Duchenne Squint */}
                                  <div className="rounded-md border border-slate-200/80 bg-white p-2 shadow-xs">
                                    <div className="flex items-center justify-between text-[11px]">
                                      <label
                                        htmlFor="emotion-squint"
                                        className="font-medium text-slate-700"
                                        title="Duchenne orbicularis oculi contraction lifting the lower lid into a warm smiling eye crinkle"
                                      >
                                        Duchenne Squint (卧蚕眯眼)
                                      </label>
                                      <span className="font-mono tabular-nums text-slate-900">
                                        {Math.round((activeVal.squint ?? 0.0) * 100)}%
                                      </span>
                                    </div>
                                    <input
                                      id="emotion-squint"
                                      type="range"
                                      min={0}
                                      max={100}
                                      step={1}
                                      value={Math.round((activeVal.squint ?? 0.0) * 100)}
                                      onChange={(e) =>
                                        updateMapping({ squint: Number(e.target.value) / 100 })
                                      }
                                      className="mt-1 h-1.5 w-full cursor-pointer accent-emerald-500"
                                    />
                                    <div className="mt-0.5 flex justify-between text-[9px] text-slate-400">
                                      <span>0% Relaxed</span>
                                      <span>50% Crescent</span>
                                      <span>100% Squeeze</span>
                                    </div>
                                  </div>

                                  {/* 3. Eyebrow Coupling */}
                                  <div className="rounded-md border border-slate-200/80 bg-white p-2 shadow-xs">
                                    <div className="flex items-center justify-between text-[11px]">
                                      <label
                                        htmlFor="emotion-brow-height"
                                        className="font-medium text-slate-700"
                                        title="Emotional eyebrow height coupling (raised in surprise/curiosity, furrowed in anger/sadness)"
                                      >
                                        Brow Coupling (眉毛联动)
                                      </label>
                                      <span className="font-mono tabular-nums text-slate-900">
                                        {(activeVal.browHeight ?? 0) > 0 ? '+' : ''}
                                        {Math.round((activeVal.browHeight ?? 0.0) * 100)}%
                                      </span>
                                    </div>
                                    <input
                                      id="emotion-brow-height"
                                      type="range"
                                      min={-100}
                                      max={100}
                                      step={1}
                                      value={Math.round((activeVal.browHeight ?? 0.0) * 100)}
                                      onChange={(e) =>
                                        updateMapping({ browHeight: Number(e.target.value) / 100 })
                                      }
                                      className="mt-1 h-1.5 w-full cursor-pointer accent-purple-500"
                                    />
                                    <div className="mt-0.5 flex justify-between text-[9px] text-slate-400">
                                      <span>-100% Furrow</span>
                                      <span>0 Normal</span>
                                      <span>+100% Lift</span>
                                    </div>
                                    <div className="mt-2 border-t border-slate-100 pt-1.5">
                                      <div className="flex items-center justify-between text-[10px]">
                                        <label
                                          htmlFor="emotion-brow-lid-coupling"
                                          className="font-medium text-slate-600"
                                          title="Override how strongly eyebrow lift/furrow moves the upper eyelid & brow hood for this emotion"
                                        >
                                          Brow-Lid Link (眉睑肌肉联动)
                                        </label>
                                        <div className="flex items-center gap-1.5">
                                          <span className="font-mono tabular-nums text-slate-800">
                                            {typeof activeVal.browLidCoupling === 'number'
                                              ? `${Math.round(activeVal.browLidCoupling * 100)}%`
                                              : `Global (${Math.round(browLidCoupling * 100)}%)`}
                                          </span>
                                          {typeof activeVal.browLidCoupling === 'number' && (
                                            <button
                                              type="button"
                                              onClick={() => updateMapping({ browLidCoupling: undefined })}
                                              className="text-[9.5px] text-purple-600 hover:underline cursor-pointer"
                                            >
                                              Auto
                                            </button>
                                          )}
                                        </div>
                                      </div>
                                      <input
                                        id="emotion-brow-lid-coupling"
                                        type="range"
                                        min={0}
                                        max={200}
                                        step={5}
                                        value={Math.round(
                                          (activeVal.browLidCoupling ?? browLidCoupling) * 100
                                        )}
                                        onChange={(e) =>
                                          updateMapping({ browLidCoupling: Number(e.target.value) / 100 })
                                        }
                                        className="mt-1 h-1.5 w-full cursor-pointer accent-purple-600"
                                      />
                                    </div>

                                    {/* Per-Emotion Eyebrow Shape Deformation (Arch, Slant/Tilt, Glabella Pinch) */}
                                    <div className="mt-2 grid grid-cols-3 gap-2 border-t border-slate-100 pt-1.5">
                                      <div>
                                        <div className="flex items-center justify-between text-[9.5px]">
                                          <label htmlFor="emotion-brow-arch" className="font-medium text-slate-600">
                                            Arch 眉峰
                                          </label>
                                          <span className="font-mono tabular-nums text-slate-800">
                                            {(activeVal.browArch ?? 0) > 0 ? '+' : ''}
                                            {Math.round((activeVal.browArch ?? 0) * 100)}%
                                          </span>
                                        </div>
                                        <input
                                          id="emotion-brow-arch"
                                          type="range"
                                          min={-100}
                                          max={100}
                                          step={2}
                                          value={Math.round((activeVal.browArch ?? 0) * 100)}
                                          onChange={(e) =>
                                            updateMapping({ browArch: Number(e.target.value) / 100 })
                                          }
                                          className="mt-0.5 h-1.5 w-full cursor-pointer accent-purple-500"
                                        />
                                      </div>

                                      <div>
                                        <div className="flex items-center justify-between text-[9.5px]">
                                          <label htmlFor="emotion-brow-tilt" className="font-medium text-slate-600">
                                            Slant 斜度
                                          </label>
                                          <span className="font-mono tabular-nums text-slate-800">
                                            {(activeVal.browTilt ?? 0) > 0 ? '+' : ''}
                                            {Math.round((activeVal.browTilt ?? 0) * 100)}%
                                          </span>
                                        </div>
                                        <input
                                          id="emotion-brow-tilt"
                                          type="range"
                                          min={-100}
                                          max={100}
                                          step={2}
                                          value={Math.round((activeVal.browTilt ?? 0) * 100)}
                                          onChange={(e) =>
                                            updateMapping({ browTilt: Number(e.target.value) / 100 })
                                          }
                                          className="mt-0.5 h-1.5 w-full cursor-pointer accent-purple-500"
                                          title="Negative = oblique sad brow; Positive = fierce V-brow"
                                        />
                                      </div>

                                      <div>
                                        <div className="flex items-center justify-between text-[9.5px]">
                                          <label htmlFor="emotion-brow-pinch" className="font-medium text-slate-600">
                                            Pinch 紧皱
                                          </label>
                                          <span className="font-mono tabular-nums text-slate-800">
                                            {Math.round((activeVal.browPinch ?? 0) * 100)}%
                                          </span>
                                        </div>
                                        <input
                                          id="emotion-brow-pinch"
                                          type="range"
                                          min={0}
                                          max={100}
                                          step={2}
                                          value={Math.round((activeVal.browPinch ?? 0) * 100)}
                                          onChange={(e) =>
                                            updateMapping({ browPinch: Number(e.target.value) / 100 })
                                          }
                                          className="mt-0.5 h-1.5 w-full cursor-pointer accent-purple-500"
                                        />
                                      </div>
                                    </div>
                                  </div>

                                  {/* 4. Micro-Saccade Jitter */}
                                  <div className="rounded-md border border-slate-200/80 bg-white p-2 shadow-xs">
                                    <div className="flex items-center justify-between text-[11px]">
                                      <label
                                        htmlFor="emotion-saccade-amp"
                                        className="font-medium text-slate-700"
                                        title="Physiological gaze tremor & exploratory micro-saccades (0.2x locked glare, 1.8x restless scan)"
                                      >
                                        Micro-Saccades (微扫视动态)
                                      </label>
                                      <span className="font-mono tabular-nums text-slate-900">
                                        {(activeVal.saccadeAmp ?? 1.0).toFixed(2)}x
                                      </span>
                                    </div>
                                    <input
                                      id="emotion-saccade-amp"
                                      type="range"
                                      min={0}
                                      max={250}
                                      step={5}
                                      value={Math.round((activeVal.saccadeAmp ?? 1.0) * 100)}
                                      onChange={(e) =>
                                        updateMapping({ saccadeAmp: Number(e.target.value) / 100 })
                                      }
                                      className="mt-1 h-1.5 w-full cursor-pointer accent-sky-500"
                                    />
                                    <div className="mt-0.5 flex justify-between text-[9px] text-slate-400">
                                      <span>0.0x Fixed Stare</span>
                                      <span>1.0x Baseline</span>
                                      <span>2.5x Restless</span>
                                    </div>
                                  </div>

                                  {/* 5. Blink Cadence */}
                                  <div className="rounded-md border border-slate-200/80 bg-white p-2 shadow-xs">
                                    <div className="flex items-center justify-between text-[11px]">
                                      <label
                                        htmlFor="emotion-blink-cadence"
                                        className="font-medium text-slate-700"
                                        title="Spontaneous blink cadence multiplier (suppressed in shock/freeze, rapid flutter in fatigue/anxiety)"
                                      >
                                        Blink Cadence (眨眼频度)
                                      </label>
                                      <span className="font-mono tabular-nums text-slate-900">
                                        {(activeVal.blinkCadence ?? 1.0).toFixed(2)}x
                                      </span>
                                    </div>
                                    <input
                                      id="emotion-blink-cadence"
                                      type="range"
                                      min={20}
                                      max={300}
                                      step={5}
                                      value={Math.round((activeVal.blinkCadence ?? 1.0) * 100)}
                                      onChange={(e) =>
                                        updateMapping({ blinkCadence: Number(e.target.value) / 100 })
                                      }
                                      className="mt-1 h-1.5 w-full cursor-pointer accent-indigo-500"
                                    />
                                    <div className="mt-0.5 flex justify-between text-[9px] text-slate-400">
                                      <span>0.2x Inhibited</span>
                                      <span>1.0x Normal</span>
                                      <span>3.0x Flutter</span>
                                    </div>
                                  </div>

                                  {/* 6. Catchlight & Glisten */}
                                  <div className="rounded-md border border-slate-200/80 bg-white p-2 shadow-xs">
                                    <div className="flex items-center justify-between text-[11px]">
                                      <label
                                        htmlFor="emotion-catchlight"
                                        className="font-medium text-slate-700"
                                        title="Corneal specular sparkle & tear-film glisten multiplier (tearful sadness/sparkling joy vs dry fatigue)"
                                      >
                                        Catchlight &amp; Glisten (眼神光水润)
                                      </label>
                                      <span className="font-mono tabular-nums text-slate-900">
                                        {Math.round((activeVal.catchlight ?? 1.0) * 100)}%
                                      </span>
                                    </div>
                                    <input
                                      id="emotion-catchlight"
                                      type="range"
                                      min={40}
                                      max={200}
                                      step={5}
                                      value={Math.round((activeVal.catchlight ?? 1.0) * 100)}
                                      onChange={(e) =>
                                        updateMapping({ catchlight: Number(e.target.value) / 100 })
                                      }
                                      className="mt-1 h-1.5 w-full cursor-pointer accent-cyan-500"
                                    />
                                    <div className="mt-0.5 flex justify-between text-[9px] text-slate-400">
                                      <span>40% Dull</span>
                                      <span>100% Clear</span>
                                      <span>200% Glistening</span>
                                    </div>
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Smooth Transition Interpolation Duration */}
                          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                            <div>
                              <label
                                htmlFor="emotion-transition-ms"
                                className="text-[11px] font-medium text-slate-800 whitespace-nowrap"
                              >
                                Transition Smoothness (切换平滑插值)
                              </label>
                              <p className="text-[10px] text-slate-500">
                                Smooth exponential blend duration when switching emotions
                              </p>
                            </div>
                            <div className="flex flex-1 min-w-[170px] max-w-xs items-center gap-2.5">
                              <input
                                id="emotion-transition-ms"
                                type="range"
                                min={0}
                                max={900}
                                step={20}
                                value={emotionTransitionMs}
                                onChange={(e) => setEmotionTransitionMs(Number(e.target.value))}
                                className="h-1.5 flex-1 cursor-pointer accent-blue-600"
                              />
                              <span className="w-14 text-right font-mono text-[11px] tabular-nums text-slate-700">
                                {emotionTransitionMs <= 5 ? 'Instant' : `${emotionTransitionMs}ms`}
                              </span>
                            </div>
                          </div>

                          {/* JSON Import/Export & AI Rule-Driven Definition Drawer */}
                          <div className="border-t border-slate-200/80 pt-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setShowEmotionJsonAiPanel((prev) => {
                                    const next = !prev;
                                    if (next) {
                                      setEmotionJsonText(
                                        serializeEmotionOcularConfigJson(
                                          emotionOcularMap,
                                          emotionTransitionMs,
                                          true
                                        )
                                      );
                                    }
                                    return next;
                                  });
                                }}
                                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                              >
                                <Code2 className="h-3.5 w-3.5 text-indigo-600" />
                                <span>
                                  JSON Import &amp; AI Rule Assistant (JSON 导入 / AI 辅助定义)
                                </span>
                                <ChevronDown
                                  className={`h-3.5 w-3.5 text-slate-500 transition-transform ${
                                    showEmotionJsonAiPanel ? 'rotate-180' : ''
                                  }`}
                                />
                              </button>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => void handleCopyPromptRules()}
                                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-medium transition-colors cursor-pointer ${
                                    copiedRules
                                      ? 'border-emerald-400 bg-emerald-50 text-emerald-700'
                                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                                  }`}
                                  title="Copy formatted prompt rules and parameter definitions to clipboard for other LLMs"
                                >
                                  {copiedRules ? (
                                    <Check className="h-3 w-3 text-emerald-600" />
                                  ) : (
                                    <Copy className="h-3 w-3 text-indigo-600" />
                                  )}
                                  <span>{copiedRules ? 'Copied' : 'Copy Rules'}</span>
                                </button>
                                <input
                                  ref={emotionJsonFileInputRef}
                                  type="file"
                                  accept=".json,application/json"
                                  className="hidden"
                                  onChange={(e) => {
                                    const f = e.target.files?.[0];
                                    if (f) {
                                      void handleEmotionOcularJsonFile(f);
                                    }
                                    e.currentTarget.value = '';
                                  }}
                                />
                                <button
                                  type="button"
                                  onClick={() => emotionJsonFileInputRef.current?.click()}
                                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                                  title="Import emotion eyeball & eyelid closure definitions from a JSON file"
                                >
                                  <FileUp className="h-3 w-3 text-emerald-600" />
                                  Import JSON
                                </button>
                                <button
                                  type="button"
                                  onClick={handleExportEmotionOcularJson}
                                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                                  title="Export current emotion eyeball & eyelid closure JSON"
                                >
                                  <FileDown className="h-3 w-3 text-blue-600" />
                                  Export JSON
                                </button>
                              </div>
                            </div>

                            {showEmotionJsonAiPanel && (
                              <div className="mt-3 space-y-3 rounded-lg border border-slate-200 bg-white p-3">
                                {/* AI Rule + Context Definition Assistant */}
                                <div className="space-y-2 rounded-lg border border-indigo-100 bg-indigo-50/50 p-2.5">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-indigo-950">
                                      <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
                                      AI Rule &amp; Context Generator (输入规则与语境由 AI 生成参数)
                                    </span>
                                    <div className="inline-flex rounded-md border border-indigo-200 bg-white p-0.5 text-[10px]">
                                      <button
                                        type="button"
                                        onClick={() => setEmotionAiScope('core')}
                                        className={`rounded px-2 py-0.5 font-medium cursor-pointer ${
                                          emotionAiScope === 'core'
                                            ? 'bg-indigo-600 text-white'
                                            : 'text-slate-600 hover:bg-slate-50'
                                        }`}
                                      >
                                        Core 6
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setEmotionAiScope('all')}
                                        className={`rounded px-2 py-0.5 font-medium cursor-pointer ${
                                          emotionAiScope === 'all'
                                            ? 'bg-indigo-600 text-white'
                                            : 'text-slate-600 hover:bg-slate-50'
                                        }`}
                                      >
                                        All 24
                                      </button>
                                    </div>
                                  </div>

                                  <div className="flex flex-wrap items-center gap-1">
                                    <span className="text-[10px] text-slate-500">Presets:</span>
                                    {[
                                      {
                                        label: 'Shy Streamer',
                                        ctx: 'Friendly anime VTuber chatting on stream; slightly shy and expressive.',
                                        rule: 'neutral centered at 0 closure; happy has warm +35% Duchenne squint, dilated pupil (1.18x) and 130% catchlight; sad averts gaze down-left (-0.18, -0.32) with 38% closure and 140% tear glisten; surprise widens -28% with 1.28x pupil and 1.5x saccades; fatigued droops 52% with slow blink cadence.',
                                      },
                                      {
                                        label: 'Tired Detective',
                                        ctx: 'Exhausted noir detective working a midnight interrogation case.',
                                        rule: 'Keep baseline heavy-lidded feel: neutral has 14% closure; fatigued >= 60% closure looking down with 65% dull catchlight and 1.6x blink cadence; angry locks center gaze with 0.3x fixed stare, -50% furrowed brows, and 0.78x constricted pupils.',
                                      },
                                      {
                                        label: 'Sharp Anchor',
                                        ctx: 'Crisp studio news presenter maintaining steady camera eye contact.',
                                        rule: 'Restrict |pupilX| <= 0.12 and |pupilY| <= 0.14 across all emotions; confident has 1.15x catchlight and steady 0.85x blink cadence; surprise widens -20% with 1.22x pupil; angry narrows 22% with 0.45x saccade lock.',
                                      },
                                    ].map((ex) => (
                                      <button
                                        key={ex.label}
                                        type="button"
                                        onClick={() => {
                                          setEmotionAiContext(ex.ctx);
                                          setEmotionAiRule(ex.rule);
                                        }}
                                        className="rounded border border-indigo-200 bg-white px-1.5 py-0.5 text-[10px] font-medium text-indigo-700 hover:bg-indigo-50 cursor-pointer"
                                      >
                                        {ex.label}
                                      </button>
                                    ))}
                                  </div>

                                  <div className="space-y-1.5">
                                    <input
                                      type="text"
                                      value={emotionAiContext}
                                      onChange={(e) => setEmotionAiContext(e.target.value)}
                                      placeholder="Context / Persona (e.g., Tired late-night streamer, tsundere character, calm news host...)"
                                      className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] text-slate-800 placeholder:text-slate-400 focus:border-indigo-400 focus:outline-none"
                                    />
                                    <textarea
                                      rows={2}
                                      value={emotionAiRule}
                                      onChange={(e) => setEmotionAiRule(e.target.value)}
                                      placeholder="Mapping Rules (e.g., happy pupilY +0.18 & closure 0.25; sad looks down-left; fatigued closure >= 0.55; keep neutral centered)"
                                      className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] text-slate-800 placeholder:text-slate-400 focus:border-indigo-400 focus:outline-none"
                                    />
                                  </div>

                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                      <button
                                        type="button"
                                        onClick={() => void handleCopyPromptRules()}
                                        className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-semibold border transition-colors cursor-pointer ${
                                          copiedRules
                                            ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                                            : 'border-indigo-300 bg-white text-indigo-700 hover:bg-indigo-100/70'
                                        }`}
                                        title="Copy complete parameter rules and schema specification to clipboard to supply to ChatGPT, Claude, DeepSeek, or other LLMs"
                                      >
                                        {copiedRules ? (
                                          <>
                                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                                            <span>Copied Prompt Rules! (已复制规则)</span>
                                          </>
                                        ) : (
                                          <>
                                            <Copy className="h-3.5 w-3.5 text-indigo-600" />
                                            <span>Copy Rules for External LLM (复制提示词)</span>
                                          </>
                                        )}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setShowPromptPreview((p) => !p)}
                                        className="text-[10px] text-indigo-600 hover:text-indigo-800 underline cursor-pointer"
                                      >
                                        {showPromptPreview ? 'Hide Prompt Spec' : 'Preview Prompt Spec'}
                                      </button>
                                    </div>
                                    <button
                                      type="button"
                                      disabled={isGeneratingEmotionJson}
                                      onClick={() => void handleGenerateEmotionOcularWithAi()}
                                      className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                                    >
                                      <Sparkles className="h-3 w-3" />
                                      {isGeneratingEmotionJson
                                        ? 'Generating...'
                                        : 'Generate JSON with AI'}
                                    </button>
                                  </div>

                                  {showPromptPreview && (
                                    <div className="space-y-1.5 rounded-md border border-indigo-200 bg-white p-2.5">
                                      <div className="flex items-center justify-between text-[10px] text-slate-500">
                                        <span className="font-semibold text-slate-700">
                                          Full LLM Prompt &amp; Parameter Rules Specification:
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => void handleCopyPromptRules()}
                                          className="font-medium text-indigo-600 hover:underline cursor-pointer"
                                        >
                                          {copiedRules ? 'Copied!' : 'Copy to Clipboard'}
                                        </button>
                                      </div>
                                      <textarea
                                        readOnly
                                        rows={8}
                                        value={buildEmotionOcularPromptRules({
                                          scope: emotionAiScope,
                                          context: emotionAiContext,
                                          rule: emotionAiRule,
                                          subjectLabel: analysis.speciesOrLabel,
                                          currentMap: emotionOcularMap,
                                          transitionMs: emotionTransitionMs,
                                        })}
                                        className="w-full rounded border border-slate-200 bg-slate-50 p-2 font-mono text-[10px] leading-relaxed text-slate-800 select-all focus:outline-none"
                                      />
                                      <p className="text-[10px] text-slate-400">
                                        Tip: Paste this prompt into any AI model (ChatGPT, Claude, DeepSeek, etc.). When it responds with JSON, paste the JSON into the editor below or import the file.
                                      </p>
                                    </div>
                                  )}

                                  {emotionAiSummary && (
                                    <p className="rounded bg-white/90 px-2 py-1 text-[10px] text-indigo-900 border border-indigo-100">
                                      {emotionAiSummary}
                                    </p>
                                  )}
                                </div>

                                {/* Direct JSON Editor & Import Actions */}
                                <div className="space-y-1.5">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="text-[11px] font-semibold text-slate-700">
                                      JSON Definition Editor (pupilX/Y: -1..1, eyelidClosure: -0.35..1)
                                    </span>
                                    <div className="flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => void handleCopyPromptRules()}
                                        className="rounded border border-indigo-200 bg-indigo-50/80 px-2 py-0.5 text-[10px] font-medium text-indigo-700 hover:bg-indigo-100 cursor-pointer"
                                        title="Copy formatted prompt rules and coordinate guide to supply to any external LLM"
                                      >
                                        {copiedRules ? 'Copied Prompt Rules' : 'Copy Prompt Rules'}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEmotionJsonError(null);
                                          setEmotionJsonNotice('Loaded current mappings into editor.');
                                          setEmotionJsonText(
                                            serializeEmotionOcularConfigJson(
                                              emotionOcularMap,
                                              emotionTransitionMs,
                                              true
                                            )
                                          );
                                        }}
                                        className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                                      >
                                        Load Current JSON
                                      </button>
                                    </div>
                                  </div>

                                  <textarea
                                    rows={7}
                                    spellCheck={false}
                                    value={emotionJsonText}
                                    onChange={(e) => setEmotionJsonText(e.target.value)}
                                    className="w-full rounded-md border border-slate-200 bg-slate-950 p-2.5 font-mono text-[10.5px] leading-relaxed text-emerald-300 focus:border-cyan-500 focus:outline-none"
                                  />

                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          applyEmotionOcularJsonText(emotionJsonText, 'merge')
                                        }
                                        className="rounded-md bg-cyan-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-cyan-700 cursor-pointer"
                                      >
                                        Apply JSON (Merge)
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          applyEmotionOcularJsonText(emotionJsonText, 'replace')
                                        }
                                        className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                                      >
                                        Replace All
                                      </button>
                                    </div>
                                    <span className="text-[10px] text-slate-400">
                                      Supports normalized (-1..1) or % (-100..100) values
                                    </span>
                                  </div>

                                  {emotionJsonError && (
                                    <p className="rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-700">
                                      {emotionJsonError}
                                    </p>
                                  )}
                                  {emotionJsonNotice && !emotionJsonError && (
                                    <p className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] text-emerald-700">
                                      {emotionJsonNotice}
                                    </p>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })()}

                    <div className="mt-3.5 space-y-3 border-t border-slate-100 pt-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <label
                            htmlFor="eyebrow-raise"
                            className="text-xs font-medium text-slate-800 whitespace-nowrap"
                          >
                            Eyebrow Height (眉毛高低)
                          </label>
                          <p className="text-[11px] text-slate-500">
                            -100% furrow ↔ Auto ↔ +100% lift · coupled with upper eyelid
                          </p>
                        </div>
                        <div className="flex flex-1 min-w-[190px] max-w-xs items-center gap-2.5">
                          <input
                            id="eyebrow-raise"
                            type="range"
                            min={-1}
                            max={1}
                            step={0.05}
                            value={eyebrowRaise}
                            onChange={(e) => setEyebrowRaise(Number(e.target.value))}
                            className="h-1.5 flex-1 cursor-pointer accent-purple-600"
                            title="Manually override eyebrow height (-1 = furrow down, 0 = auto emotion height, +1 = lift up)"
                          />
                          <span className="w-12 text-right font-mono text-xs tabular-nums text-slate-700">
                            {Math.abs(eyebrowRaise) <= 0.005
                              ? 'Auto'
                              : `${eyebrowRaise > 0 ? '+' : ''}${Math.round(eyebrowRaise * 100)}%`}
                          </span>
                          {Math.abs(eyebrowRaise) > 0.005 && (
                            <button
                              type="button"
                              onClick={() => setEyebrowRaise(0)}
                              className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100 cursor-pointer whitespace-nowrap"
                              title="Return brow height to automatic emotion control"
                            >
                              Reset
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <label
                            htmlFor="brow-lid-coupling"
                            className="text-xs font-medium text-slate-800 whitespace-nowrap"
                          >
                            Brow-Lid Muscle Coupling (眉眼肌肉联动)
                          </label>
                          <p className="text-[11px] text-slate-500">
                            Supraorbital &amp; upper eyelid linkage intensity
                          </p>
                        </div>
                        <div className="flex flex-1 min-w-[190px] max-w-xs items-center gap-2.5">
                          <input
                            id="brow-lid-coupling"
                            type="range"
                            min={0}
                            max={2}
                            step={0.05}
                            value={browLidCoupling}
                            onChange={(e) => setBrowLidCoupling(Number(e.target.value))}
                            className="h-1.5 flex-1 cursor-pointer accent-purple-600"
                            title="Controls how strongly eyebrow lift & furrow move upper eyelid crease, aperture, and squint"
                          />
                          <span className="w-12 text-right font-mono text-xs tabular-nums text-slate-700">
                            {Math.round(browLidCoupling * 100)}%
                          </span>
                          {Math.abs(browLidCoupling - 1.0) > 0.02 && (
                            <button
                              type="button"
                              onClick={() => setBrowLidCoupling(1.0)}
                              className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100 cursor-pointer whitespace-nowrap"
                              title="Reset brow-eyelid linkage strength to natural 100%"
                            >
                              Reset
                            </button>
                          )}
                        </div>
                      </div>

                      {(() => {
                        const browCfgPerf = getEyebrowConfig(landmarks);
                        return (
                          <>
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <div>
                                <label
                                  htmlFor="perf-brow-sensitivity"
                                  className="text-xs font-medium text-slate-800 whitespace-nowrap"
                                >
                                  Brow Deformation Sensitivity (眉毛形变敏感度)
                                </label>
                                <p className="text-[11px] text-slate-500">
                                  Scales emotion &amp; manual eyebrow arch/tilt amplitude
                                </p>
                              </div>
                              <div className="flex flex-1 min-w-[190px] max-w-xs items-center gap-2.5">
                                <input
                                  id="perf-brow-sensitivity"
                                  type="range"
                                  min={0.2}
                                  max={2.5}
                                  step={0.05}
                                  value={browCfgPerf.deformationSensitivity}
                                  onChange={(e) =>
                                    handleUpdateEyebrowConfig({
                                      deformationSensitivity: Number(e.target.value),
                                    })
                                  }
                                  className="h-1.5 flex-1 cursor-pointer accent-purple-600"
                                />
                                <span className="w-12 text-right font-mono text-xs tabular-nums text-slate-700">
                                  {Math.round(browCfgPerf.deformationSensitivity * 100)}%
                                </span>
                                {Math.abs(browCfgPerf.deformationSensitivity - 1.0) > 0.02 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleUpdateEyebrowConfig({ deformationSensitivity: 1.0 })
                                    }
                                    className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100 cursor-pointer whitespace-nowrap"
                                  >
                                    Reset
                                  </button>
                                )}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <div>
                                <label
                                  htmlFor="perf-brow-closure-coupling"
                                  className="text-xs font-medium text-slate-800 whitespace-nowrap"
                                >
                                  Closure → Brow Coupling (眼帘闭合联动眉毛)
                                </label>
                                <p className="text-[11px] text-slate-500">
                                  Follow-down strength during blinks &amp; eyelid closure
                                </p>
                              </div>
                              <div className="flex flex-1 min-w-[190px] max-w-xs items-center gap-2.5">
                                <input
                                  id="perf-brow-closure-coupling"
                                  type="range"
                                  min={0}
                                  max={2.0}
                                  step={0.05}
                                  value={browCfgPerf.closureCoupling}
                                  onChange={(e) =>
                                    handleUpdateEyebrowConfig({
                                      closureCoupling: Number(e.target.value),
                                    })
                                  }
                                  className="h-1.5 flex-1 cursor-pointer accent-purple-600"
                                />
                                <span className="w-12 text-right font-mono text-xs tabular-nums text-slate-700">
                                  {Math.round(browCfgPerf.closureCoupling * 100)}%
                                </span>
                                {Math.abs(
                                  browCfgPerf.closureCoupling - DEFAULT_EYEBROW_CONFIG.closureCoupling
                                ) > 0.02 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleUpdateEyebrowConfig({
                                        closureCoupling: DEFAULT_EYEBROW_CONFIG.closureCoupling,
                                      })
                                    }
                                    className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100 cursor-pointer whitespace-nowrap"
                                  >
                                    Reset
                                  </button>
                                )}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <div>
                                <div className="text-xs font-medium text-slate-800 whitespace-nowrap">
                                  Sub-Brow &amp; Lid Muscle Warp (眉下眼帘肌肉微动形变)
                                </div>
                                <p className="text-[11px] text-slate-500">
                                  Optional tissue stretch &amp; lid contour micro-deformation when brows &amp; eyelids link
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateEyebrowConfig({
                                    subBrowMuscleDeform: !browCfgPerf.subBrowMuscleDeform,
                                  })
                                }
                                className={`rounded-md border px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                                  Boolean(browCfgPerf.subBrowMuscleDeform)
                                    ? 'border-purple-600 bg-purple-600 text-white'
                                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                                }`}
                              >
                                {Boolean(browCfgPerf.subBrowMuscleDeform) ? 'Enabled' : 'Disabled'}
                              </button>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <div>
                                <div className="text-xs font-medium text-slate-800 whitespace-nowrap">
                                  Forehead Emotion Wrinkles (额头情绪褶皱)
                                </div>
                                <p className="text-[11px] text-slate-500">
                                  Optional forehead &amp; glabella creases during surprise, anger, worry, or sadness
                                </p>
                              </div>
                              <div className="flex flex-wrap items-center gap-2.5">
                                {browCfgPerf.foreheadWrinkles && (
                                  <div className="flex items-center gap-2">
                                    <label
                                      htmlFor="perf-forehead-wrinkle-intensity"
                                      className="text-[11px] font-medium text-slate-600 whitespace-nowrap"
                                    >
                                      Depth
                                    </label>
                                    <input
                                      id="perf-forehead-wrinkle-intensity"
                                      type="range"
                                      min={0.2}
                                      max={2.0}
                                      step={0.05}
                                      value={browCfgPerf.foreheadWrinkleIntensity ?? 1.0}
                                      onChange={(e) =>
                                        handleUpdateEyebrowConfig({
                                          foreheadWrinkleIntensity: Number(e.target.value),
                                        })
                                      }
                                      className="h-1.5 w-24 cursor-pointer accent-purple-600"
                                    />
                                    <span className="w-10 text-right font-mono text-xs tabular-nums text-slate-700">
                                      {Math.round((browCfgPerf.foreheadWrinkleIntensity ?? 1.0) * 100)}%
                                    </span>
                                  </div>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUpdateEyebrowConfig({
                                      foreheadWrinkles: !browCfgPerf.foreheadWrinkles,
                                    })
                                  }
                                  className={`rounded-md border px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                                    browCfgPerf.foreheadWrinkles
                                      ? 'border-purple-600 bg-purple-600 text-white'
                                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                                  }`}
                                >
                                  {browCfgPerf.foreheadWrinkles ? 'Enabled' : 'Disabled'}
                                </button>
                              </div>
                            </div>
                          </>
                        );
                      })()}
                    </div>

                    <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3.5">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <label
                            htmlFor="performance-avatar-scale"
                            className="text-xs font-medium text-slate-800 whitespace-nowrap"
                          >
                            Dwarf &amp; Stature (身形缩放)
                          </label>
                          {avatarScale < 0.99 && (
                            <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                              Dwarf ({Math.round(avatarScale * 100)}%)
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500">
                          Scale avatar into miniature dwarf proportions
                        </p>
                      </div>
                      <div className="flex flex-1 min-w-[220px] max-w-sm flex-col gap-2">
                        <div className="flex items-center gap-1.5">
                          {[
                            { s: 1.0, l: '100%' },
                            { s: 0.65, l: '65% 矮人' },
                            { s: 0.45, l: '45% 袖珍' },
                            { s: 1.15, l: '115% 特写' },
                          ].map((p) => (
                            <button
                              key={p.s}
                              type="button"
                              onClick={() => {
                                setAvatarScale(p.s);
                                setAvatarScaleInput(p.s.toFixed(2));
                              }}
                              className={`flex-1 rounded px-1.5 py-0.5 text-center text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                                Math.abs(avatarScale - p.s) < 0.02
                                  ? 'bg-indigo-600 text-white'
                                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              {p.l}
                            </button>
                          ))}
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            id="performance-avatar-scale"
                            type="range"
                            min={0.35}
                            max={1.3}
                            step={0.05}
                            value={avatarScale}
                            onChange={(e) => {
                              const s = Math.round(Number(e.target.value) * 100) / 100;
                              setAvatarScale(s);
                              setAvatarScaleInput(s.toFixed(2));
                            }}
                            className="h-1.5 flex-1 cursor-pointer accent-indigo-600"
                            title="Scale avatar down into dwarf or enlarge"
                          />
                          <span className="w-12 text-right font-mono text-xs tabular-nums text-slate-700">
                            {Math.round(avatarScale * 100)}%
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Group B: Scene VFX Overlay */}
                  <div className="py-5">
                    <div className="mb-2.5 flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                        <Sparkles className="h-3.5 w-3.5 text-blue-600" />
                        Special Effects (VFX)
                      </span>
                      <span className="text-[11px] font-medium text-slate-500">
                        {vfxMode === 'auto-emotion'
                          ? `Auto (${avatarExpression})`
                          : vfxMode}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      {(
                        [
                          { id: 'none', label: 'None' },
                          { id: 'auto-emotion', label: 'Auto Match' },
                          { id: 'hearts', label: 'Hearts' },
                          { id: 'blush-glow', label: 'Blush' },
                          { id: 'anger-vein', label: 'Anger Vein' },
                          { id: 'teardrops', label: 'Teardrops' },
                          { id: 'sweatdrop', label: 'Sweatdrop' },
                          { id: 'shock-bolts', label: 'Shock Bolts' },
                          { id: 'thought-bulb', label: 'Idea Bulb' },
                          { id: 'stars-aura', label: 'Stars Aura' },
                          { id: 'fire', label: 'Fire Breath' },
                          { id: 'rolling-eyes', label: 'Roll Eyes' },
                          { id: 'laser-eyes', label: 'Laser Eyes' },
                          { id: 'sparkles', label: 'Sparkles' },
                        ] as const
                      ).map((vfx) => (
                        <button
                          key={vfx.id}
                          type="button"
                          onClick={() => setVfxMode(vfx.id)}
                          className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                            vfxMode === vfx.id
                              ? vfx.id === 'auto-emotion'
                                ? 'bg-emerald-600 text-white'
                                : 'bg-blue-600 text-white'
                              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {vfx.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Group C: Heartbeat & Speech Gestures */}
                  <div className="grid grid-cols-1 gap-4 py-5 sm:grid-cols-2">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setHeartbeatEnabled((v) => !v)}
                          className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                            heartbeatEnabled
                              ? 'bg-slate-900 text-white hover:bg-slate-800'
                              : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          <HeartPulse className="h-3.5 w-3.5" />
                          Heartbeat {heartbeatEnabled ? 'On' : 'Off'}
                        </button>
                        <span
                          ref={liveBpmTextRef}
                          className="font-mono text-xs tabular-nums text-slate-600"
                        >
                          {heartbeatEnabled ? `${heartbeatBpm} BPM` : 'Paused'}
                        </span>
                      </div>
                      <input
                        aria-label="Heartbeat BPM"
                        type="range"
                        min={20}
                        max={115}
                        step={1}
                        disabled={!heartbeatEnabled}
                        value={heartbeatBpm}
                        onChange={(e) => setHeartbeatBpm(Number(e.target.value))}
                        className="h-1.5 w-full cursor-pointer disabled:opacity-40"
                      />
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setGesturesEnabled((v) => !v)}
                          className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                            gesturesEnabled
                              ? 'bg-slate-900 text-white hover:bg-slate-800'
                              : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          <PersonStanding className="h-3.5 w-3.5" />
                          Pose &amp; Gestures {gesturesEnabled ? 'On' : 'Off'}
                        </button>
                        <span className="font-mono text-xs tabular-nums text-slate-600">
                          {gestureIntensity.toFixed(1)}x
                        </span>
                      </div>
                      <input
                        aria-label="Gesture Intensity"
                        type="range"
                        min={0.4}
                        max={1.6}
                        step={0.1}
                        disabled={!gesturesEnabled}
                        value={gestureIntensity}
                        onChange={(e) => setGestureIntensity(Number(e.target.value))}
                        className="h-1.5 w-full cursor-pointer disabled:opacity-40"
                      />
                      <p ref={activeGestureLabelRef} className="truncate text-[11px] text-slate-500">
                        {gesturesEnabled
                          ? isLive
                            ? 'Conversational · Natural Sway'
                            : 'Sentence-synced'
                          : 'Static'}
                      </p>
                    </div>
                  </div>

                  {/* 2D Body Rig, 21-Keypoint Hands & Semantic Gestures */}
                  <div className="py-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs">
                        <Hand className="h-4 w-4 text-blue-600" />
                        <span className="font-semibold text-slate-800">
                          2D Body Rig &amp; 21-Pt Hands
                        </span>
                        <span className="font-mono text-[11px] text-slate-500">
                          ·{' '}
                          {bodyRig.source === 'gemini-vision'
                            ? `${Math.round(bodyRig.overallConfidence * 100)}% AI Rig`
                            : bodyRig.source === 'manual'
                              ? 'Manual Rig'
                              : 'Auto Fallback'}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={handleDetectBodyRig}
                          disabled={isDetectingBodyRig}
                          className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-2.5 py-1 text-[11px] font-medium text-white transition-colors hover:bg-blue-700 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                        >
                          <RefreshCw
                            className={`h-3 w-3 ${isDetectingBodyRig ? 'animate-spin' : ''}`}
                          />
                          {isDetectingBodyRig ? 'Detecting Rig...' : 'Detect Body & Hands'}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setAnchorEditTarget('body');
                            if (!editingAnchors) {
                              setEditingAnchors(true);
                            }
                          }}
                          className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer whitespace-nowrap"
                        >
                          Edit IK Rig
                        </button>

                        <button
                          type="button"
                          onClick={() => setShowBodySkeleton((v) => !v)}
                          className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                            showBodySkeleton
                              ? 'bg-slate-900 text-white'
                              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          Bones {showBodySkeleton ? 'On' : 'Off'}
                        </button>

                        <button
                          type="button"
                          onClick={handleExportBodyRigJson}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer whitespace-nowrap"
                        >
                          <Download className="h-3 w-3" />
                          Export JSON
                        </button>
                      </div>
                    </div>

                    {bodyRigNotice && (
                      <p className="text-[11px] font-medium text-blue-700">
                        {bodyRigNotice}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-medium text-slate-500">Parts:</span>
                        {(
                          [
                            { key: 'leftArm', label: 'L Arm' },
                            { key: 'leftHand', label: 'L Hand' },
                            { key: 'rightArm', label: 'R Arm' },
                            { key: 'rightHand', label: 'R Hand' },
                          ] as const
                        ).map((p) => {
                          const active = bodyRig.partVisibility[p.key];
                          return (
                            <button
                              key={p.key}
                              type="button"
                              onClick={() =>
                                setBodyRig((prev) => ({
                                  ...prev,
                                  partVisibility: {
                                    ...prev.partVisibility,
                                    [p.key]: !active,
                                  },
                                }))
                              }
                              className={`rounded-md px-2 py-0.5 font-medium transition-colors cursor-pointer ${
                                active
                                  ? 'bg-slate-800 text-white'
                                  : 'border border-slate-200 bg-white text-slate-400'
                              }`}
                            >
                              {p.label}
                            </button>
                          );
                        })}

                        <button
                          type="button"
                          onClick={() =>
                            setBodyRig((prev) => ({
                              ...prev,
                              anchors: {
                                ...prev.anchors,
                                leftArm: {
                                  ...prev.anchors.leftArm,
                                  zLayer:
                                    prev.anchors.leftArm.zLayer === 'behind-torso'
                                      ? 'front-of-torso'
                                      : 'behind-torso',
                                },
                              },
                            }))
                          }
                          className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                        >
                          L Depth: {bodyRig.anchors.leftArm.zLayer === 'behind-torso' ? 'Back' : 'Front'}
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setBodyRig((prev) => ({
                              ...prev,
                              anchors: {
                                ...prev.anchors,
                                rightArm: {
                                  ...prev.anchors.rightArm,
                                  zLayer:
                                    prev.anchors.rightArm.zLayer === 'behind-torso'
                                      ? 'front-of-torso'
                                      : 'behind-torso',
                                },
                              },
                            }))
                          }
                          className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                        >
                          R Depth: {bodyRig.anchors.rightArm.zLayer === 'behind-torso' ? 'Back' : 'Front'}
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => setShowExternalDrivePanel((v) => !v)}
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-medium transition-colors cursor-pointer ${
                          externalDriveFrame || showExternalDrivePanel
                            ? 'bg-blue-600 text-white'
                            : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        <Code2 className="h-3 w-3" />
                        External Motion JSON
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setManualGestureOverride(null)}
                        className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                          manualGestureOverride === null
                            ? 'bg-emerald-600 text-white'
                            : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        Auto Speech-Synced
                      </button>
                      {(
                        [
                          { id: 'emphasis', label: 'Emphasis' },
                          { id: 'enumeration', label: 'Counting' },
                          { id: 'question', label: 'Question' },
                          { id: 'negation', label: 'Negation' },
                          { id: 'pointing', label: 'Pointing' },
                          { id: 'thinking', label: 'Chin-Touch' },
                          { id: 'invitation', label: 'Invitation' },
                          { id: 'size-degree', label: 'Size/Degree' },
                          { id: 'excitement', label: 'Excitement' },
                          { id: 'calm', label: 'Calm' },
                        ] as const
                      ).map((g) => (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => {
                            setGesturesEnabled(true);
                            setManualGestureOverride(g.id);
                          }}
                          title={INTENT_LABELS[g.id]}
                          className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                            manualGestureOverride === g.id
                              ? 'bg-blue-600 text-white'
                              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {g.label}
                        </button>
                      ))}
                    </div>

                    {showExternalDrivePanel && (
                      <div className="rounded-lg bg-slate-50 p-3">
                        <div className="mb-1.5 flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-slate-700">
                            External Keypoint / Motion Script Drive (0..1000 coords)
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={handleApplyExternalDriveJson}
                              className="rounded-md bg-blue-600 px-2.5 py-0.5 text-[11px] font-medium text-white hover:bg-blue-700 cursor-pointer"
                            >
                              Apply Drive
                            </button>
                            {externalDriveFrame && (
                              <button
                                type="button"
                                onClick={() => {
                                  setExternalDriveFrame(null);
                                  setManualGestureOverride(null);
                                }}
                                className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                              >
                                Clear
                              </button>
                            )}
                          </div>
                        </div>
                        <textarea
                          value={externalDriveJson}
                          onChange={(e) => setExternalDriveJson(e.target.value)}
                          rows={4}
                          className="w-full rounded-md border border-slate-200 bg-white p-2 font-mono text-[11px] text-slate-800 focus:border-blue-600 focus:outline-none"
                        />
                        {externalDriveError && (
                          <p className="mt-1 text-[11px] text-red-600">{externalDriveError}</p>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Limb / Tentacle / Body Motion */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-5">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setBodyMotionEnabled((v) => !v)}
                        aria-pressed={bodyMotionEnabled}
                        className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          bodyMotionEnabled
                            ? 'bg-blue-600 text-white hover:bg-blue-700'
                            : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        <Waves className="h-3.5 w-3.5" />
                        Limb Motion {bodyMotionEnabled ? 'On' : 'Off'}
                      </button>

                      <div className="flex items-center rounded-md border border-slate-200 bg-slate-50 p-0.5 text-[11px]">
                        {(
                          [
                            { id: 'tentacles', label: 'Tentacles' },
                            { id: 'sway', label: 'Sway' },
                            { id: 'bounce', label: 'Bounce' },
                          ] as const
                        ).map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              setBodyMotionMode(m.id);
                              if (!bodyMotionEnabled) setBodyMotionEnabled(true);
                            }}
                            className={`rounded px-2 py-0.5 font-medium transition-colors cursor-pointer whitespace-nowrap ${
                              bodyMotionMode === m.id && bodyMotionEnabled
                                ? 'bg-white text-slate-900 shadow-2xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-medium text-slate-500">Intensity</span>
                      <input
                        aria-label="Limb Motion Intensity"
                        type="range"
                        min={0.4}
                        max={1.6}
                        step={0.1}
                        disabled={!bodyMotionEnabled}
                        value={bodyMotionIntensity}
                        onChange={(e) => setBodyMotionIntensity(Number(e.target.value))}
                        className="h-1.5 w-24 cursor-pointer disabled:opacity-40"
                      />
                      <span className="w-8 text-right font-mono text-[11px] tabular-nums text-slate-600">
                        {bodyMotionIntensity.toFixed(1)}x
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Export Tab: 25fps CFR Synced MP4 Export & Sync Check */}
              {studioInspectorTab === 'export' && (
                <div className="p-5 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                        <Film className="h-4 w-4 text-blue-600" />
                        25fps CFR Synced Export &amp; Sync Check
                      </h3>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        16kHz mono audio · frame count = round(duration × 25) · overlapped segments
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={handleExportSynced25fpsMp4}
                      disabled={
                        isSyncExporting ||
                        (!hasExportableAudio && !(audioMode === 'tts' && ttsText.trim()))
                      }
                      className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                    >
                      <Film className="h-3.5 w-3.5" />
                      {isSyncExporting ? 'Exporting 25fps MP4...' : 'Export 25fps MP4'}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-4 border-t border-slate-100 pt-3.5 sm:grid-cols-3">
                    <div>
                      <div className="flex items-center justify-between text-xs">
                        <label
                          htmlFor="audio-offset-sec"
                          className="font-medium text-slate-700"
                        >
                          Audio Offset
                        </label>
                        <span className="font-mono tabular-nums text-slate-900">
                          {audioOffsetSec >= 0 ? '+' : ''}
                          {audioOffsetSec.toFixed(2)}s
                        </span>
                      </div>
                      <input
                        id="audio-offset-sec"
                        type="range"
                        min={-0.5}
                        max={0.5}
                        step={0.01}
                        value={audioOffsetSec}
                        onChange={(e) => setAudioOffsetSec(Number(e.target.value))}
                        className="mt-2 h-1.5 w-full cursor-pointer"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-xs">
                        <label
                          htmlFor="segment-frames"
                          className="font-medium text-slate-700"
                        >
                          Segment Frames
                        </label>
                        <span className="font-mono tabular-nums text-slate-900">
                          {segmentFrames}f ({(segmentFrames / 25).toFixed(1)}s)
                        </span>
                      </div>
                      <input
                        id="segment-frames"
                        type="range"
                        min={25}
                        max={150}
                        step={25}
                        value={segmentFrames}
                        onChange={(e) => setSegmentFrames(Number(e.target.value))}
                        className="mt-2 h-1.5 w-full cursor-pointer"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-xs">
                        <label
                          htmlFor="overlap-frames"
                          className="font-medium text-slate-700"
                        >
                          Overlap Frames
                        </label>
                        <span className="font-mono tabular-nums text-slate-900">
                          {overlapFrames}f
                        </span>
                      </div>
                      <input
                        id="overlap-frames"
                        type="range"
                        min={0}
                        max={25}
                        step={5}
                        value={overlapFrames}
                        onChange={(e) => setOverlapFrames(Number(e.target.value))}
                        className="mt-2 h-1.5 w-full cursor-pointer"
                      />
                    </div>
                  </div>

                  {syncExportProgress && (
                    <p className="text-xs font-medium text-blue-700">
                      {syncExportProgress}
                    </p>
                  )}

                  {syncExportError && (
                    <p className="text-xs font-medium text-red-600">
                      {syncExportError}
                    </p>
                  )}

                  {syncExportResult && (
                    <div className="space-y-3 border-t border-slate-100 pt-4">
                      <video
                        key={syncExportResult.videoUrl}
                        src={syncExportResult.videoUrl}
                        controls
                        className="aspect-square w-full max-w-[260px] rounded-lg border border-slate-200 bg-black"
                      />

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleDownloadFile(syncExportResult.videoUrl, `voxframe-25fps-${selectedPresetId}.mp4`)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Download 25fps MP4
                        </button>

                        <button
                          type="button"
                          onClick={handleReMuxWithOffset}
                          disabled={isSyncExporting}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          Apply Offset ({audioOffsetSec >= 0 ? '+' : ''}
                          {audioOffsetSec.toFixed(2)}s)
                        </button>

                        <button
                          type="button"
                          onClick={handleRunSyncCheck}
                          disabled={isCheckingSync}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                        >
                          <RefreshCw
                            className={`h-3.5 w-3.5 ${isCheckingSync ? 'animate-spin' : ''}`}
                          />
                          Re-Check Sync Score
                        </button>
                      </div>

                      <div
                        className={`rounded-lg border p-3 text-xs ${
                          syncExportResult.syncReport.passed
                            ? 'border-emerald-200 bg-emerald-50/70 text-emerald-950'
                            : 'border-amber-200 bg-amber-50/70 text-amber-950'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 font-semibold">
                            {syncExportResult.syncReport.passed ? (
                              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                            ) : (
                              <AlertTriangle className="h-4 w-4 text-amber-600" />
                            )}
                            <span>
                              {syncExportResult.syncReport.engine === 'syncnet-cli'
                                ? 'SyncNet Verification'
                                : 'Post-Mux A/V Sync Check (16kHz × 25fps Cross-Correlation)'}
                            </span>
                          </div>
                          <span className="font-mono font-semibold tabular-nums">
                            Confidence {syncExportResult.syncReport.confidenceScore.toFixed(2)} / 10
                          </span>
                        </div>

                        <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 font-mono text-[11px] tabular-nums sm:grid-cols-4">
                          <div>
                            FPS: {syncExportResult.syncReport.fps} CFR (
                            {syncExportResult.syncReport.isCfr25 ? 'OK' : 'Mismatch'})
                          </div>
                          <div>
                            Audio: {syncExportResult.syncReport.audioSampleRate}Hz /{' '}
                            {syncExportResult.syncReport.audioChannels}ch
                          </div>
                          <div>
                            Frames: {syncExportResult.syncReport.actualVideoFrames} /{' '}
                            {syncExportResult.syncReport.expectedVideoFrames}
                          </div>
                          <div>
                            Est. Offset:{' '}
                            {syncExportResult.syncReport.estimatedOffsetMs >= 0 ? '+' : ''}
                            {syncExportResult.syncReport.estimatedOffsetMs}ms (
                            {syncExportResult.syncReport.estimatedOffsetFrames}f)
                          </div>
                        </div>

                        <p className="mt-1.5 text-[11px] opacity-90">
                          {syncExportResult.syncReport.message}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Google Meet Broadcast Workspace & Guide */}
        <section
          id="meet"
          className="mt-8 grid grid-cols-1 items-stretch gap-5 lg:grid-cols-12"
        >
          <div className="lg:col-span-8">
            <MeetPanel
              isAvatarLive={isLive}
              onTogglePip={handleTogglePip}
              isPipActive={isPipActive}
            />
          </div>

          <div
            id="workflow"
            className="h-full rounded-xl border border-slate-200/90 bg-white p-6 lg:col-span-4"
          >
            <h2 className="text-base font-semibold text-slate-900">
              Broadcast in Google Meet
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              Present your animated human or animal avatar live in any meeting.
            </p>

            <ol className="mt-5 divide-y divide-slate-100 text-sm">
              <li className="pb-4">
                <div className="flex items-baseline gap-2.5">
                  <span className="font-mono text-xs font-semibold tabular-nums text-blue-600">
                    01
                  </span>
                  <h3 className="text-xs font-semibold text-slate-900">
                    Calibrate &amp; Start Video
                  </h3>
                </div>
                <p className="mt-1 pl-6 text-xs leading-relaxed text-slate-600">
                  Verify mouth and jaw anchors under Cast &amp; Calibration, then click Start Video to run live blinking, breathing, and lip sync.
                </p>
              </li>
              <li className="py-4">
                <div className="flex items-baseline gap-2.5">
                  <span className="font-mono text-xs font-semibold tabular-nums text-blue-600">
                    02
                  </span>
                  <h3 className="text-xs font-semibold text-slate-900">
                    Launch Your Meet Space
                  </h3>
                </div>
                <p className="mt-1 pl-6 text-xs leading-relaxed text-slate-600">
                  Sign in with Google, create a Google Meet room, and open the meeting link in a new browser tab.
                </p>
              </li>
              <li className="pt-4">
                <div className="flex items-baseline gap-2.5">
                  <span className="font-mono text-xs font-semibold tabular-nums text-blue-600">
                    03
                  </span>
                  <h3 className="text-xs font-semibold text-slate-900">
                    Share or Pop Out Avatar
                  </h3>
                </div>
                <p className="mt-1 pl-6 text-xs leading-relaxed text-slate-600">
                  Click Pop Out to float your live avatar video window, or use Google Meet&apos;s Present Tab option to broadcast the stage directly.
                </p>
              </li>
            </ol>
          </div>
        </section>
      </main>
    </div>
  );
}
