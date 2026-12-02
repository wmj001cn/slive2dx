import type { AvatarExpression } from '../types';

export interface ExpressionCue {
  text: string;
  expression: AvatarExpression;
  startSec: number;
  endSec: number;
  weight: number;
}

export interface ExpressionSchedule {
  cues: ExpressionCue[];
  totalDurationSec: number;
}

const SAD_PATTERNS = [
  /(难过|伤心|好哭|想哭|流泪|眼泪|心碎|悲伤|哭了|舍不得|委屈|遗憾|对不起|保重|好想你|孤独|寂寞|失去|告别|再见了|好痛|绝望)/,
  /\b(sad|cry|crying|tears|tearful|heartbroken|heartbreak|grief|mourn|miss you|lonely|sorry|apologize|devastated|tragic|painful|hurt|weep|weeping|sobbing|goodbye|unfortunate|depressed)\b/,
];

const SHY_PATTERNS = [
  /(害羞|脸红|不好意思|羞涩|羞死|别这样|过奖|受宠若惊|扭捏|低下头|不敢看)/,
  /\b(shy|blush|blushing|embarrassed|bashful|making me blush|flattered|timid|coy)\b/,
];

const AMUSED_PATTERNS = [
  /(嘴角上扬|太甜了|讨厌啦|可爱|好帅|心动|hehe|嘿嘿|有趣|逗笑)/,
  /\b(aw stop|oh stop|you're too kind|too sweet|so sweet|chuckle|giggle|smirk|teasing|cute|handsome|adorable|gorgeous|crush|butterflies|amused)\b/,
];

const ANGRY_PATTERNS = [
  /(生气|愤怒|气死|讨厌|烦死|混蛋|闭嘴|够了|凭什么|过分|可恶|荒谬|不爽|别烦我|欺人太甚|太不像话|滚开|懒得理|态度|冒犯|胡说|放肆|发火|恼火|怒了)/,
  /\b(angry|furious|mad|pissed|hate|shut up|enough|ridiculous|unacceptable|annoying|annoyed|irritated|frustrated|outrageous|how dare|stop it|leave me alone|crossed the line|fed up|insult)\b/,
];

const SURPRISE_PATTERNS = [
  /(惊讶|天哪|不会吧|真的吗|不可思议|吓死|吓一跳|哇塞|居然|竟然|怎么可能|震惊|没想到|天啊|卧槽|不是吧)/,
  /\b(wow|omg|oh my god|whoa|unbelievable|shocking|surprised|surprise|no way|seriously|are you kidding|incredible|unexpected|what the)\b/,
  /[!！]{2,}|[?？][!！]|[!！][?？]/,
];

const EXCITED_PATTERNS = [
  /(兴奋|太激动|激动|加油|冲啊|太燃了|超期待|好期待|超级棒|震撼|欢呼|干杯|太兴奋)/,
  /\b(excited|exciting|thrilled|pumped|hyped|hype|let's go|lets go|amazing energy|fired up|cheers|hurray|woo|boom|fantastic news|stoked)\b/,
];

const ENERGY_PATTERNS = [
  /(出发|热情|活力|一起|马上|立刻)/,
  /\b(rock|energetic|high energy|full speed)\b/,
];

const HAPPY_PATTERNS = [
  /(开心|高兴|快乐|哈哈|嘻嘻|太棒了|太好了|喜欢|爱你|谢谢|感谢|幸福|美好|精彩|棒极了|真好|欢迎|愉快|恭喜|赞|好开心|超棒)/,
  /\b(happy|glad|haha|lol|great|awesome|wonderful|amazing|fantastic|love|yay|delighted|pleasure|thank you|thanks|welcome|congrats|brilliant|cheerful|smile)\b/,
];

const THOUGHTFUL_PATTERNS = [
  /(思考|想想|嗯\.+|也许|可能|觉得|如果|分析|考虑|沉思|琢磨|奇怪|让我想想|其实|话说|不过|究竟|为什么|怎么|额\.+|那个\.+|等等|这个嘛|坦白说|老实讲|你听我解释|\.{2,}|…)/,
  /\b(hmm+|let me think|think about|think|wonder|maybe|perhaps|consider|interesting|suppose|ponder|actually|however|what if|why would|well|um+|uh+|er+|erm|honestly|to be honest|the thing is)\b|\.{3,}|…/,
  /[?？]$/,
];

const SKEPTICAL_PATTERNS = [
  /(怀疑|真的假的|确定吗|难道|未必|不见得|不太信|哪有|骗人|靠不靠谱)/,
  /\b(doubt|skeptical|you sure|are you sure|hard to believe|not convinced|questionable|unlikely|no chance)\b/,
];

const TRUST_PATTERNS = [
  /(信任|真诚|真心|托付|依赖|安心|温暖|靠得住|坦诚|亲近|懂得|理解你|陪着你|交心)/,
  /\b(trust|sincere|sincerely|intimate|intimacy|rely on|count on|warmth|honest with you|understand you|feel safe|closeness|heartfelt|gentle)\b/,
];

const ANXIOUS_PATTERNS = [
  /(紧张|焦虑|担心|不安|慌张|害怕|恐惧|着急|发慌|心慌|忐忑|糟了|怎么办|完蛋|急死)/,
  /\b(anxious|anxiety|nervous|worried|worry|stressed|stress|panic|panicking|uneasy|scared|afraid|tense|jittery|frightened|what do i do|oh no)\b/,
];

const BORED_PATTERNS = [
  /(无聊|好无聊|好闷|真无聊|乏味|枯燥|没意思|没劲|提不起劲|懒得动)/,
  /\b(bored|boring|meh|dull|tedious|uninterested|whatever|monotonous|nothing to do)\b/,
];

const FATIGUED_PATTERNS = [
  /(好累|疲惫|疲劳|困了|犯困|打哈欠|没精神|倦了|厌倦|懒洋洋|熬夜|撑不住)/,
  /\b(tired|exhausted|fatigued|fatigue|sleepy|drowsy|yawn|drained|weary|worn out|burnt out|low energy)\b/,
];

const ASHAMED_PATTERNS = [
  /(羞愧|丢脸|惭愧|内疚|愧疚|自责|抱歉啊|不好意思面对|没脸见人|懊悔|理亏|逃避|尴尬死|忏悔)/,
  /\b(ashamed|shame|guilty|guilt|humiliated|mortified|remorse|avoiding|look away|cant face|can't face|deeply sorry|my fault|disgraced)\b/,
];

const SUSPICIOUS_PATTERNS = [
  /(可疑|不对劲|怪怪的|别扭|不舒服|警惕|提防|防备|古怪|蹊跷|鬼鬼祟祟|有鬼|心虚|怀疑你)/,
  /\b(suspicious|suspect|uncomfortable|discomfort|sketchy|shady|fishy|weird|creepy|wary|guarded|on edge|something's off|somethings off)\b/,
];

const SARCASTIC_PATTERNS = [
  /(呵呵|呵|行吧|随你|对对对|真是谢谢|可真厉害|太高明了|算了吧|得了吧|切)/,
  /\b(yeah right|sure thing|oh great|brilliant idea|totally|as if|oh really)\b/,
];

const CONFIDENT_PATTERNS = [
  /(相信我|一定|绝对|必须|当然|肯定|没问题|交给我|稳了|包在我身上|毫无疑问|放心)/,
  /\b(trust me|believe me|definitely|absolutely|of course|certainly|no problem|guaranteed|without a doubt|watch this|easy)\b/,
];

const CURIOUS_PATTERNS = [
  /(好奇|有意思|这是什么|怎么回事|想知道|听说|真的啊|居然是这样)/,
  /\b(curious|tell me more|how come|what is that|intriguing|fascinating|wait what)\b/,
];

const EMOTION_TAG_MAP: Record<string, AvatarExpression> = {
  neutral: 'neutral',
  calm: 'neutral',
  happy: 'happy',
  joy: 'joy',
  smile: 'happy',
  excited: 'excited',
  excite: 'excited',
  energy: 'energy',
  sad: 'sad',
  cry: 'sad',
  angry: 'angry',
  mad: 'angry',
  furious: 'angry',
  surprise: 'surprise',
  surprised: 'surprise',
  shocked: 'shocked',
  shy: 'shy',
  blush: 'shy',
  bashful: 'shy',
  think: 'thoughtful',
  thinking: 'thoughtful',
  thoughtful: 'thoughtful',
  bored: 'bored',
  boring: 'bored',
  fatigued: 'fatigued',
  tired: 'fatigued',
  ashamed: 'ashamed',
  amused: 'amused',
  trust: 'trust',
  anxious: 'anxious',
  nervous: 'anxious',
  suspicious: 'suspicious',
  skeptical: 'skeptical',
  sarcastic: 'sarcastic',
  confident: 'confident',
  curious: 'curious',
};

const INLINE_TAG_RE =
  /(\[(?:neutral|calm|happy|joy|smile|excited|excite|energy|sad|cry|angry|mad|furious|surprise|surprised|shocked|shy|blush|bashful|think|thinking|thoughtful|bored|boring|fatigued|tired|ashamed|amused|trust|anxious|nervous|suspicious|skeptical|sarcastic|confident|curious)\]|<\s*(?:emotion|express|mood)\s+(?:name|type|value)=["']?([a-zA-Z_-]+)["']?\s*\/?>|<\s*\/\s*(?:emotion|express|mood)\s*>)/gi;

export function parseEmotionTagToken(token: string): AvatarExpression | null {
  const mBracket = token.match(/^\[([a-zA-Z_-]+)\]$/);
  if (mBracket) {
    return EMOTION_TAG_MAP[mBracket[1].toLowerCase()] ?? null;
  }
  const mXml = token.match(/<\s*(?:emotion|express|mood)\s+(?:name|type|value)=["']?([a-zA-Z_-]+)["']?\s*\/?>/i);
  if (mXml) {
    return EMOTION_TAG_MAP[mXml[1].toLowerCase()] ?? null;
  }
  if (/^<\s*\/\s*(?:emotion|express|mood)\s*>$/i.test(token)) {
    return 'neutral';
  }
  return null;
}

/**
 * Strips TTS/SSML emotion markers such as `[happy]`, `[sad]`, `<emotion name="shy">`
 * before passing text to speech synthesis or on-screen subtitles.
 */
export function stripEmotionTags(text: string): string {
  if (!text) return '';
  return text
    .replace(INLINE_TAG_RE, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Classifies a spoken sentence or dialogue clause into a fitting facial expression.
 * Priority: 1. Explicit TTS/SSML emotion tags -> 2. Text semantic cues -> fallback.
 */
export function classifyTextExpression(
  text: string,
  fallback: AvatarExpression = 'neutral'
): AvatarExpression {
  const rawClean = text.trim();
  if (!rawClean) return fallback;

  // Priority 1: Explicit TTS/SSML emotion tag in the clause
  const tagMatches = rawClean.match(INLINE_TAG_RE);
  if (tagMatches && tagMatches.length > 0) {
    for (const tok of tagMatches) {
      const mapped = parseEmotionTagToken(tok);
      if (mapped) return mapped;
    }
  }

  const clean = stripEmotionTags(rawClean);
  if (!clean) return fallback;
  const lower = clean.toLowerCase();

  let sadScore = 0;
  let shyScore = 0;
  let amusedScore = 0;
  let angryScore = 0;
  let surpriseScore = 0;
  let excitedScore = 0;
  let energyScore = 0;
  let happyScore = 0;
  let thoughtfulScore = 0;
  let skepticalScore = 0;
  let sarcasticScore = 0;
  let confidentScore = 0;
  let curiousScore = 0;
  let trustScore = 0;
  let anxiousScore = 0;
  let boredScore = 0;
  let fatiguedScore = 0;
  let ashamedScore = 0;
  let suspiciousScore = 0;

  for (const re of SHY_PATTERNS) {
    if (re.test(lower)) shyScore += 2.9;
  }
  for (const re of SAD_PATTERNS) {
    if (re.test(lower)) sadScore += 2.6;
  }
  for (const re of AMUSED_PATTERNS) {
    if (re.test(lower)) amusedScore += 2.6;
  }
  for (const re of ANGRY_PATTERNS) {
    if (re.test(lower)) angryScore += 2.5;
  }
  for (const re of SURPRISE_PATTERNS) {
    if (re.test(lower)) surpriseScore += 2.0;
  }
  for (const re of EXCITED_PATTERNS) {
    if (re.test(lower)) excitedScore += 2.6;
  }
  for (const re of ENERGY_PATTERNS) {
    if (re.test(lower)) energyScore += 1.9;
  }
  for (const re of HAPPY_PATTERNS) {
    if (re.test(lower)) happyScore += 1.9;
  }
  for (const re of THOUGHTFUL_PATTERNS) {
    if (re.test(lower)) thoughtfulScore += 1.4;
  }
  for (const re of SKEPTICAL_PATTERNS) {
    if (re.test(lower)) skepticalScore += 2.2;
  }
  for (const re of TRUST_PATTERNS) {
    if (re.test(lower)) trustScore += 2.4;
  }
  for (const re of ANXIOUS_PATTERNS) {
    if (re.test(lower)) anxiousScore += 2.5;
  }
  for (const re of BORED_PATTERNS) {
    if (re.test(lower)) boredScore += 2.6;
  }
  for (const re of FATIGUED_PATTERNS) {
    if (re.test(lower)) fatiguedScore += 2.4;
  }
  for (const re of ASHAMED_PATTERNS) {
    if (re.test(lower)) ashamedScore += 2.6;
  }
  for (const re of SUSPICIOUS_PATTERNS) {
    if (re.test(lower)) suspiciousScore += 2.4;
  }
  for (const re of SARCASTIC_PATTERNS) {
    if (re.test(lower)) sarcasticScore += 2.3;
  }
  for (const re of CONFIDENT_PATTERNS) {
    if (re.test(lower)) confidentScore += 2.0;
  }
  for (const re of CURIOUS_PATTERNS) {
    if (re.test(lower)) curiousScore += 2.1;
  }

  // Sharp exclamation boosts anger, anxiety, excited, confident, or surprise depending on context
  if (/[!！]$/.test(lower)) {
    if (angryScore > 0) angryScore += 1.0;
    else if (anxiousScore > 0) anxiousScore += 0.8;
    else if (sadScore > 0) sadScore += 0.5;
    else if (shyScore > 0) shyScore += 0.4;
    else if (amusedScore > 0) amusedScore += 0.5;
    else if (confidentScore > 0) confidentScore += 0.7;
    else if (excitedScore > 0) excitedScore += 0.85;
    else if (energyScore > 0) excitedScore += 0.8;
    else if (happyScore > 0) excitedScore += 0.75;
    else if (fallback !== 'amused' && fallback !== 'sad' && fallback !== 'ashamed' && fallback !== 'shy') {
      surpriseScore += 0.65;
    }
  }

  const best = Math.max(
    sadScore,
    shyScore,
    amusedScore,
    angryScore,
    surpriseScore,
    excitedScore,
    energyScore,
    happyScore,
    thoughtfulScore,
    skepticalScore,
    sarcasticScore,
    confidentScore,
    curiousScore,
    trustScore,
    anxiousScore,
    boredScore,
    fatiguedScore,
    ashamedScore,
    suspiciousScore
  );
  if (best <= 0) return fallback;

  if (shyScore === best) return 'shy';
  if (ashamedScore === best) return 'ashamed';
  if (anxiousScore === best) return 'anxious';
  if (suspiciousScore === best) return 'suspicious';
  if (boredScore === best) return 'bored';
  if (fatiguedScore === best) return 'fatigued';
  if (trustScore === best) return 'trust';
  if (sadScore === best) return 'sad';
  if (angryScore === best) return 'angry';
  if (sarcasticScore === best) return 'sarcastic';
  if (skepticalScore === best) return 'skeptical';
  if (surpriseScore === best) return 'surprise';
  if (excitedScore === best) return 'excited';
  if (amusedScore === best) return 'amused';
  if (curiousScore === best) return 'curious';
  if (confidentScore === best) return 'confident';
  if (energyScore === best) return 'energy';
  if (happyScore === best) {
    if (fallback === 'shy') return 'shy';
    if (fallback === 'amused') return 'amused';
    return 'happy';
  }
  return fallback === 'amused' || fallback === 'sad' || fallback === 'ashamed' || fallback === 'shy'
    ? fallback
    : 'thoughtful';
}

/**
 * Splits a multi-sentence script (preserving inline TTS/SSML emotion tags like `[happy]` or `[shy]`)
 * into weighted expression cues so expressions evolve naturally across a dialogue.
 */
export function buildExpressionSchedule(
  text: string,
  fallback: AvatarExpression = 'neutral'
): ExpressionSchedule {
  const clean = text.trim();
  if (!clean) {
    return { cues: [], totalDurationSec: 0 };
  }

  // Split by inline emotion tags first while keeping tags attached to the following segment
  const taggedParts = clean.split(
    /(?=\[(?:neutral|calm|happy|joy|smile|excited|excite|energy|sad|cry|angry|mad|furious|surprise|surprised|shocked|shy|blush|bashful|think|thinking|thoughtful|bored|boring|fatigued|tired|ashamed|amused|trust|anxious|nervous|suspicious|skeptical|sarcastic|confident|curious)\]|<\s*(?:emotion|express|mood)\s+(?:name|type|value)=["']?[a-zA-Z_-]+["']?\s*\/?>)/gi
  );

  const rawClauses: Array<{ text: string; tagExpression: AvatarExpression | null }> = [];
  let activeTagExpr: AvatarExpression | null = null;

  for (const part of taggedParts) {
    const trimmed = part.trim();
    if (!trimmed) continue;

    let remaining = trimmed;
    const leadTag = remaining.match(INLINE_TAG_RE);
    if (leadTag && remaining.startsWith(leadTag[0])) {
      const parsed = parseEmotionTagToken(leadTag[0]);
      if (parsed) {
        activeTagExpr = parsed;
      }
      remaining = remaining.slice(leadTag[0].length).trim();
    }

    if (!remaining) continue;
    const subClauses = remaining.match(/[^.!?。！？；;\n]+[.!?。！？；;]*/g) || [remaining];
    for (const raw of subClauses) {
      const piece = stripEmotionTags(raw);
      if (!piece) continue;
      rawClauses.push({ text: piece, tagExpression: activeTagExpr });
    }
  }

  if (rawClauses.length === 0 && activeTagExpr) {
    return {
      cues: [{ text: '', expression: activeTagExpr, startSec: 0, endSec: 1.0, weight: 1.0 }],
      totalDurationSec: 1.0,
    };
  }

  const cues: ExpressionCue[] = [];
  let cursor = 0;

  for (const item of rawClauses) {
    const cjkCount = (item.text.match(/[\u4e00-\u9fff\u3400-\u4dbf]/g) || []).length;
    const latinWords = (
      item.text.replace(/[\u4e00-\u9fff\u3400-\u4dbf]/g, ' ').match(/[A-Za-z0-9'’-]+/g) || []
    ).length;
    const estDur = Math.max(0.55, cjkCount * 0.24 + latinWords * 0.34);
    const expression = item.tagExpression ?? classifyTextExpression(item.text, fallback);

    cues.push({
      text: item.text,
      expression,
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

export function sampleExpressionFromSchedule(
  schedule: ExpressionSchedule,
  progress01: number
): AvatarExpression {
  if (!schedule.cues.length || schedule.totalDurationSec <= 0) {
    return 'neutral';
  }
  const tSec =
    Math.max(0, Math.min(0.9999, progress01)) * schedule.totalDurationSec;
  for (const cue of schedule.cues) {
    if (tSec >= cue.startSec && tSec <= cue.endSec) {
      return cue.expression;
    }
  }
  return schedule.cues[schedule.cues.length - 1].expression;
}

/**
 * Priority 3 prosodic emotion inference for unscripted audio (microphone or raw audio file):
 * High energy + fast cadence -> excited / angry; low energy + slow cadence -> sad / bored.
 */
export function inferAcousticExpression(params: {
  openness: number;
  volumeDb: number;
  peakHz: number;
  speechRate: number;
  silenceDurationSec: number;
}): AvatarExpression {
  const { openness, volumeDb, peakHz, speechRate, silenceDurationSec } = params;

  if (silenceDurationSec > 0.95) {
    return 'neutral';
  }
  if (openness < 0.06 && volumeDb < -44) {
    return 'neutral';
  }

  // Extreme peak + bright overtones -> shocked / surprise / excited
  if (volumeDb > -12 && openness > 0.7) {
    return peakHz > 2100 ? 'shocked' : peakHz > 1650 ? 'surprise' : 'excited';
  }
  if (volumeDb > -16 && openness > 0.56) {
    return peakHz > 1800 ? 'surprise' : 'excited';
  }
  if (volumeDb > -20 && speechRate > 1.38 && peakHz > 1400 && openness > 0.16 && openness < 0.42) {
    return 'anxious';
  }
  // High energy + fast speech -> excited (bright) or angry (tense low register)
  if (volumeDb > -20 && speechRate > 1.25 && openness > 0.3) {
    return peakHz > 80 && peakHz < 420 ? 'angry' : 'excited';
  }
  // Low, tense, punchy vocal energy -> angry; warm resonant mid-low -> confident
  if (volumeDb > -19 && peakHz > 80 && peakHz < 380 && openness > 0.32) {
    return 'angry';
  }
  if (volumeDb > -24 && peakHz >= 380 && peakHz < 780 && openness > 0.22 && speechRate >= 0.85 && speechRate <= 1.2) {
    return 'confident';
  }
  // Very slow, quiet, flat low-energy cadence -> bored or fatigued
  if (volumeDb < -31 && openness > 0.07 && openness < 0.2 && speechRate < 0.76 && peakHz < 720) {
    return peakHz < 520 ? 'bored' : 'fatigued';
  }
  // Soft, slow, low-energy trail-off -> sad
  if (volumeDb < -28 && openness > 0.08 && openness < 0.26 && speechRate < 0.85 && peakHz < 950) {
    return 'sad';
  }
  // Bright pitch inflection + gentle/moderate speech -> curious, shy/amused, thoughtful, or happy
  if (peakHz > 1950 && openness > 0.16 && openness < 0.48) {
    return speechRate < 0.92 ? 'thoughtful' : speechRate < 1.12 ? 'curious' : 'happy';
  }
  if (openness > 0.15 && openness < 0.32 && volumeDb > -29 && volumeDb < -20 && peakHz > 1350 && speechRate < 0.98) {
    return 'shy';
  }
  if (openness > 0.18 && openness < 0.36 && volumeDb > -27 && peakHz > 1450) {
    return 'amused';
  }
  if (openness > 0.22 && volumeDb > -26 && peakHz > 1150) {
    return 'happy';
  }

  return 'neutral';
}
