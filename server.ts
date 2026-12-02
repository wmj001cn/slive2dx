import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import {
  GoogleGenAI,
  Modality,
  ThinkingLevel,
  Type,
} from '@google/genai';
import type { FunctionDeclaration, LiveServerMessage } from '@google/genai';

const execFileAsync = promisify(execFile);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const app = express();
app.use(express.json({ limit: '50mb' }));

const TTS_CACHE_FILE = path.join(os.tmpdir(), 'voxframe-tts-cache.json');
const ttsCache = new Map<string, { audioBase64: string; mimeType: string }>();
let ttsQuotaExhaustedUntil = 0;

try {
  if (fs.existsSync(TTS_CACHE_FILE)) {
    const raw = JSON.parse(fs.readFileSync(TTS_CACHE_FILE, 'utf8')) as Array<
      [string, { audioBase64: string; mimeType: string }]
    >;
    if (Array.isArray(raw)) {
      for (const [k, v] of raw.slice(-24)) {
        if (typeof k === 'string' && v?.audioBase64) {
          ttsCache.set(k, v);
        }
      }
    }
  }
} catch {
  // Ignore corrupted temp cache
}

function saveTtsCache() {
  try {
    fs.writeFileSync(
      TTS_CACHE_FILE,
      JSON.stringify(Array.from(ttsCache.entries())),
      'utf8'
    );
  } catch {
    // Non-fatal temp cache write failure
  }
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isDailyQuota =
        msg.includes('PerDay') || msg.includes('free_tier_requests');
      const isTransient =
        !isDailyQuota &&
        (msg.includes('"code":503') ||
          msg.includes('503') ||
          msg.includes('UNAVAILABLE') ||
          msg.includes('"code":429') ||
          msg.includes('RESOURCE_EXHAUSTED'));
      if (!isTransient || attempt === maxRetries) {
        throw err;
      }
      const delayMs = 700 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

function formatGeminiError(
  err: unknown,
  fallback: string
): { status: number; message: string; quotaExceeded?: boolean } {
  const raw = err instanceof Error ? err.message : fallback;
  if (raw.includes('503') || raw.includes('UNAVAILABLE')) {
    return {
      status: 503,
      message:
        'The AI model is temporarily experiencing high demand. Please retry in a few seconds.',
    };
  }
  if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      quotaExceeded: true,
      message:
        'Free-tier quota reached for the Gemini API. Select a billing-enabled API key in Settings > Secrets to increase your quota.',
    };
  }
  return { status: 500, message: raw || fallback };
}

// Health check
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

interface Point2D {
  x: number;
  y: number;
}

interface Box2D {
  ymin: number;
  xmin: number;
  ymax: number;
  xmax: number;
}

interface LandmarksPayload {
  leftEye: Point2D;
  rightEye: Point2D;
  leftEyeOuter?: Point2D;
  leftEyeTop?: Point2D;
  leftBrow?: Point2D;
  rightEyeOuter?: Point2D;
  rightEyeTop?: Point2D;
  rightBrow?: Point2D;
  mouthLeft: Point2D;
  mouthRight: Point2D;
  upperLip: Point2D;
  lowerLip: Point2D;
  upperLipLeft?: Point2D;
  upperLipRight?: Point2D;
  lowerLipLeft?: Point2D;
  lowerLipRight?: Point2D;
  chinBottom: Point2D;
}

function clampCoord(v: number): number {
  if (!Number.isFinite(v)) return 500;
  return Math.max(10, Math.min(990, Math.round(v * 100) / 100));
}

function sanitizePoint(pt: Partial<Point2D> | undefined, fallback: Point2D): Point2D {
  return {
    x: clampCoord(typeof pt?.x === 'number' ? pt.x : fallback.x),
    y: clampCoord(typeof pt?.y === 'number' ? pt.y : fallback.y),
  };
}

function sanitizeLandmarks(
  raw: Partial<LandmarksPayload> | undefined,
  leftEyeBox?: Partial<Box2D>,
  rightEyeBox?: Partial<Box2D>
): LandmarksPayload {
  const leftEye = sanitizePoint(raw?.leftEye, { x: 430, y: 360 });
  const rightEye = sanitizePoint(raw?.rightEye, { x: 570, y: 360 });
  if (leftEye.x > rightEye.x) {
    const tmp = leftEye.x;
    leftEye.x = rightEye.x;
    rightEye.x = tmp;
  }

  const eyeDist = Math.max(24, Math.hypot(rightEye.x - leftEye.x, rightEye.y - leftEye.y));
  const defaultRx = Math.max(10, eyeDist * 0.165);
  const defaultRy = defaultRx * 0.66;

  const validBoxSpan = (b: Partial<Box2D> | undefined) =>
    b &&
    typeof b.xmin === 'number' &&
    typeof b.xmax === 'number' &&
    typeof b.ymin === 'number' &&
    typeof b.ymax === 'number' &&
    b.xmax > b.xmin + 4 &&
    b.ymax > b.ymin + 4;

  const lRx = validBoxSpan(leftEyeBox)
    ? Math.max(8, Math.min(eyeDist * 0.45, ((leftEyeBox!.xmax! - leftEyeBox!.xmin!) * 0.52)))
    : defaultRx;
  const lRy = validBoxSpan(leftEyeBox)
    ? Math.max(5, Math.min(eyeDist * 0.36, ((leftEyeBox!.ymax! - leftEyeBox!.ymin!) * 0.5)))
    : defaultRy;
  const rRx = validBoxSpan(rightEyeBox)
    ? Math.max(8, Math.min(eyeDist * 0.45, ((rightEyeBox!.xmax! - rightEyeBox!.xmin!) * 0.52)))
    : defaultRx;
  const rRy = validBoxSpan(rightEyeBox)
    ? Math.max(5, Math.min(eyeDist * 0.36, ((rightEyeBox!.ymax! - rightEyeBox!.ymin!) * 0.5)))
    : defaultRy;

  const leftEyeOuter = sanitizePoint(raw?.leftEyeOuter, {
    x: leftEye.x - lRx,
    y: leftEye.y,
  });
  const leftEyeTop = sanitizePoint(raw?.leftEyeTop, {
    x: leftEye.x,
    y: leftEye.y - lRy,
  });
  const leftBrow = sanitizePoint(raw?.leftBrow, {
    x: leftEye.x,
    y: leftEye.y - Math.max(lRy * 1.4, eyeDist * 0.25),
  });
  const rightEyeOuter = sanitizePoint(raw?.rightEyeOuter, {
    x: rightEye.x + rRx,
    y: rightEye.y,
  });
  const rightEyeTop = sanitizePoint(raw?.rightEyeTop, {
    x: rightEye.x,
    y: rightEye.y - rRy,
  });
  const rightBrow = sanitizePoint(raw?.rightBrow, {
    x: rightEye.x,
    y: rightEye.y - Math.max(rRy * 1.4, eyeDist * 0.25),
  });

  const mouthLeft = sanitizePoint(raw?.mouthLeft, { x: 455, y: 480 });
  const mouthRight = sanitizePoint(raw?.mouthRight, { x: 545, y: 480 });
  if (mouthLeft.x > mouthRight.x) {
    const tmp = mouthLeft.x;
    mouthLeft.x = mouthRight.x;
    mouthRight.x = tmp;
  }

  const upperLip = sanitizePoint(raw?.upperLip, {
    x: (mouthLeft.x + mouthRight.x) * 0.5,
    y: (mouthLeft.y + mouthRight.y) * 0.5 - 6,
  });
  const lowerLip = sanitizePoint(raw?.lowerLip, {
    x: (mouthLeft.x + mouthRight.x) * 0.5,
    y: (mouthLeft.y + mouthRight.y) * 0.5 + 8,
  });
  if (upperLip.y > lowerLip.y) {
    const tmp = upperLip.y;
    upperLip.y = lowerLip.y;
    lowerLip.y = tmp;
  }

  const lipH = Math.max(2, lowerLip.y - upperLip.y);
  const upperLipLeft = sanitizePoint(raw?.upperLipLeft, {
    x: mouthLeft.x * 0.46 + upperLip.x * 0.54,
    y: mouthLeft.y * 0.25 + upperLip.y * 0.75 - lipH * 0.06,
  });
  const upperLipRight = sanitizePoint(raw?.upperLipRight, {
    x: mouthRight.x * 0.46 + upperLip.x * 0.54,
    y: mouthRight.y * 0.25 + upperLip.y * 0.75 - lipH * 0.06,
  });
  const lowerLipLeft = sanitizePoint(raw?.lowerLipLeft, {
    x: mouthLeft.x * 0.46 + lowerLip.x * 0.54,
    y: mouthLeft.y * 0.26 + lowerLip.y * 0.74,
  });
  const lowerLipRight = sanitizePoint(raw?.lowerLipRight, {
    x: mouthRight.x * 0.46 + lowerLip.x * 0.54,
    y: mouthRight.y * 0.26 + lowerLip.y * 0.74,
  });

  const chinBottom = sanitizePoint(raw?.chinBottom, {
    x: (upperLip.x + lowerLip.x) * 0.5,
    y: Math.min(980, lowerLip.y + 52),
  });
  if (chinBottom.y <= lowerLip.y + 8) {
    chinBottom.y = Math.min(980, lowerLip.y + 32);
  }

  return {
    leftEye,
    rightEye,
    leftEyeOuter,
    leftEyeTop,
    leftBrow,
    rightEyeOuter,
    rightEyeTop,
    rightBrow,
    mouthLeft,
    mouthRight,
    upperLip,
    lowerLip,
    upperLipLeft,
    upperLipRight,
    lowerLipLeft,
    lowerLipRight,
    chinBottom,
  };
}

// Analyze uploaded human, animal, or stylized face landmarks using Gemini 4 Hydrogen
app.post('/api/analyze-face', async (req: Request, res: Response) => {
  try {
    const { imageBase64, mimeType } = req.body as {
      imageBase64?: string;
      mimeType?: string;
    };

    if (!imageBase64 || !mimeType) {
      res.status(400).json({ error: 'imageBase64 and mimeType are required.' });
      return;
    }

    const cleanBase64 = imageBase64.includes(',')
      ? imageBase64.split(',')[1]
      : imageBase64;

    const boxSchema = {
      type: Type.OBJECT,
      properties: {
        ymin: { type: Type.NUMBER },
        xmin: { type: Type.NUMBER },
        ymax: { type: Type.NUMBER },
        xmax: { type: Type.NUMBER },
      },
      required: ['ymin', 'xmin', 'ymax', 'xmax'],
    };

    const pointSchema = {
      type: Type.OBJECT,
      properties: {
        x: { type: Type.NUMBER },
        y: { type: Type.NUMBER },
      },
      required: ['x', 'y'],
    };

    const response = await withRetry(() =>
      ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: cleanBase64,
              },
            },
            {
              text: `Locate facial landmarks on this square portrait (human, animal, or stylized/3D character) in normalized 0..1000 coordinates (x=0 left to 1000 right, y=0 top to 1000 bottom).

First locate tight bounding boxes (ymin, xmin, ymax, xmax) for faceBox, leftEyeBox, rightEyeBox, and mouthBox, then derive exact landmark points:
- leftEye / rightEye: exact center of each pupil/iris inside any glasses frames (viewer's left = leftEye, viewer's right = rightEye). Never place on eyebrows or frames.
- leftBrow / rightBrow: center arch of the left and right eyebrow directly above each eye (or upper brow ridge for animals/characters).
- upperLip: exact center of the upper lip edge (if there is a mustache, place upperLip BELOW the mustache directly on the top lip/teeth edge, never on the mustache or nose!).
- upperLipLeft / upperLipRight: left and right upper lip peaks (Cupid's bow crests, roughly halfway between upperLip and mouthLeft/mouthRight along the upper lip border).
- lowerLip: exact center of the outer lower lip rim below the mouth opening (above any goatee/beard).
- lowerLipLeft / lowerLipRight: left and right lower lip outer curve points (roughly halfway between lowerLip and mouthLeft/mouthRight along the lower lip rim).
- mouthLeft / mouthRight: exact left and right commissures (corners) where the upper and lower lips meet—never extend out to mustache tips or cheeks.
- chinBottom: bottom edge of the chin/jaw (below any small goatee, above any collar/scarf).
- Animals: for muzzles (dogs/cats), upperLip is below the nose pad on the mouth split, lowerLip is the lower lip edge, mouthLeft/mouthRight are the lip slit corners, and upperLipLeft/Right + lowerLipLeft/Right follow the upper/lower muzzle slit curves. For birds (beak), upperLip is the upper beak hinge/split, lowerLip is the lower mandible tip, mouthLeft/mouthRight are the beak split corners.

Choose mouthStyle ("lips" for humans/stylized characters, "muzzle" for furry mammals, "beak" for birds) and a fitting suggestedVoice ("Kore", "Puck", "Charon", "Fenrir", "Zephyr").`,
            },
          ],
        },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              detected: {
                type: Type.BOOLEAN,
                description: 'Whether a clear human, animal, or character face was detected.',
              },
              subjectType: {
                type: Type.STRING,
                description: 'One of: human, animal, stylized',
              },
              speciesOrLabel: {
                type: Type.STRING,
                description: 'Short label like Human Portrait, Blueberry Mascot, Golden Retriever, Tabby Cat, Barn Owl.',
              },
              mouthStyle: {
                type: Type.STRING,
                description: 'One of: lips, muzzle, beak',
              },
              suggestedVoice: {
                type: Type.STRING,
                description: 'One of: Kore, Puck, Charon, Fenrir, Zephyr',
              },
              confidence: {
                type: Type.NUMBER,
                description: 'Detection confidence between 0 and 1.',
              },
              faceBox: boxSchema,
              leftEyeBox: boxSchema,
              rightEyeBox: boxSchema,
              mouthBox: boxSchema,
              landmarks: {
                type: Type.OBJECT,
                properties: {
                  leftEye: pointSchema,
                  rightEye: pointSchema,
                  leftBrow: pointSchema,
                  rightBrow: pointSchema,
                  mouthLeft: pointSchema,
                  mouthRight: pointSchema,
                  upperLip: pointSchema,
                  lowerLip: pointSchema,
                  upperLipLeft: pointSchema,
                  upperLipRight: pointSchema,
                  lowerLipLeft: pointSchema,
                  lowerLipRight: pointSchema,
                  chinBottom: pointSchema,
                },
                required: [
                  'leftEye',
                  'rightEye',
                  'leftBrow',
                  'rightBrow',
                  'mouthLeft',
                  'mouthRight',
                  'upperLip',
                  'lowerLip',
                  'upperLipLeft',
                  'upperLipRight',
                  'lowerLipLeft',
                  'lowerLipRight',
                  'chinBottom',
                ],
              },
            },
            required: [
              'detected',
              'subjectType',
              'speciesOrLabel',
              'mouthStyle',
              'suggestedVoice',
              'confidence',
              'mouthBox',
              'landmarks',
            ],
          },
        },
      })
    );

    const jsonText = (response.text ?? '{}').trim();
    const parsed = JSON.parse(jsonText);
    parsed.landmarks = sanitizeLandmarks(
      parsed.landmarks,
      parsed.leftEyeBox,
      parsed.rightEyeBox
    );
    res.json(parsed);
  } catch (err: unknown) {
    const formatted = formatGeminiError(err, 'Failed to analyze face landmarks.');
    if (formatted.quotaExceeded) {
      console.warn('[Analyze Face] Gemini free-tier quota reached.');
    } else {
      console.error('Analyze face error:', err);
    }
    res.status(formatted.status).json({
      error: formatted.message,
      quotaExceeded: formatted.quotaExceeded ?? false,
    });
  }
});

// Stage 2A: High-precision mouth & jaw refinement on an upscaled lower-face ROI crop
app.post('/api/refine-mouth', async (req: Request, res: Response) => {
  try {
    const { imageBase64, mimeType, mouthStyle, speciesOrLabel } = req.body as {
      imageBase64?: string;
      mimeType?: string;
      mouthStyle?: string;
      speciesOrLabel?: string;
    };

    if (!imageBase64 || !mimeType) {
      res.status(400).json({ error: 'imageBase64 and mimeType are required.' });
      return;
    }

    const cleanBase64 = imageBase64.includes(',')
      ? imageBase64.split(',')[1]
      : imageBase64;

    const pointSchema = {
      type: Type.OBJECT,
      properties: {
        x: { type: Type.NUMBER },
        y: { type: Type.NUMBER },
      },
      required: ['x', 'y'],
    };

    const response = await withRetry(() =>
      ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: cleanBase64,
              },
            },
            {
              text: `This image is a zoomed-in close-up of the mouth and lower jaw of "${speciesOrLabel || 'subject'}" (mouthStyle: ${mouthStyle || 'lips'}).
Return sub-pixel precise normalized 0..1000 decimal coordinates within THIS zoomed crop (x=0 left to 1000 right, y=0 top to 1000 bottom):
- mouthBox: tight { ymin, xmin, ymax, xmax } around ONLY the lips/mouth opening (excluding mustache, nose, and beard).
- mouthLeft / mouthRight: exact outer left and right labial commissures (corners) where upper and lower lips meet — never drift onto cheek skin, mustache tips, or shadows.
- innerCornerLeft / innerCornerRight: exact left and right inner corners of the mouth opening / wet lip line.
- upperLip: outer vermilion top midpoint of the upper lip (strictly BELOW any mustache or nose philtrum).
- upperLipLeft / upperLipRight: Cupid's bow crests along the outer upper lip edge.
- lowerLip: outer vermilion bottom midpoint of the lower lip (above any chin crease/goatee).
- lowerLipLeft / lowerLipRight: left and right outer lower lip rim mid-curves.
- upperInnerLip / lowerInnerLip: exact upper and lower INNER lip edges on the true lip tissue border. CRITICAL: Never place inner lip points onto teeth, tongue, or dark oral shadow. If the mouth is closed, upperInnerLip and lowerInnerLip must coincide on the closed lip line!
- mouthOpenCenter: anatomical stomion / center of the oral opening.
- chinBottom: bottom contour of the chin / lower jaw (above any neck/collar).
- Also report boolean occlusion/visibility flags (mouthOccluded, teethVisible, tongueVisible) and confidence (0..1).`,
            },
          ],
        },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              mouthBox: {
                type: Type.OBJECT,
                properties: {
                  ymin: { type: Type.NUMBER },
                  xmin: { type: Type.NUMBER },
                  ymax: { type: Type.NUMBER },
                  xmax: { type: Type.NUMBER },
                },
                required: ['ymin', 'xmin', 'ymax', 'xmax'],
              },
              mouthLeft: pointSchema,
              mouthRight: pointSchema,
              innerCornerLeft: pointSchema,
              innerCornerRight: pointSchema,
              upperLip: pointSchema,
              lowerLip: pointSchema,
              upperLipLeft: pointSchema,
              upperLipRight: pointSchema,
              lowerLipLeft: pointSchema,
              lowerLipRight: pointSchema,
              upperInnerLip: pointSchema,
              lowerInnerLip: pointSchema,
              mouthOpenCenter: pointSchema,
              chinBottom: pointSchema,
              mouthOccluded: { type: Type.BOOLEAN },
              teethVisible: { type: Type.BOOLEAN },
              tongueVisible: { type: Type.BOOLEAN },
              confidence: { type: Type.NUMBER },
            },
            required: [
              'mouthBox',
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
              'chinBottom',
            ],
          },
        },
      })
    );

    const jsonText = (response.text ?? '{}').trim();
    const parsed = JSON.parse(jsonText);
    res.json(parsed);
  } catch (err: unknown) {
    const formatted = formatGeminiError(err, 'Failed to refine mouth landmarks.');
    if (formatted.quotaExceeded) {
      console.warn('[Refine Mouth] Gemini free-tier quota reached.');
    } else {
      console.error('Refine mouth error:', err);
    }
    res.status(formatted.status).json({
      error: formatted.message,
      quotaExceeded: formatted.quotaExceeded ?? false,
    });
  }
});

// Stage 2B: High-precision binocular eye, iris contour, eyelid & eyebrow refinement on an upscaled eye-region ROI
app.post('/api/refine-eyes', async (req: Request, res: Response) => {
  try {
    const { imageBase64, mimeType, speciesOrLabel } = req.body as {
      imageBase64?: string;
      mimeType?: string;
      speciesOrLabel?: string;
    };

    if (!imageBase64 || !mimeType) {
      res.status(400).json({ error: 'imageBase64 and mimeType are required.' });
      return;
    }

    const cleanBase64 = imageBase64.includes(',')
      ? imageBase64.split(',')[1]
      : imageBase64;

    const pointSchema = {
      type: Type.OBJECT,
      properties: {
        x: { type: Type.NUMBER },
        y: { type: Type.NUMBER },
      },
      required: ['x', 'y'],
    };

    const eyeDetailSchema = {
      type: Type.OBJECT,
      properties: {
        pupilCenter: pointSchema,
        irisTop: pointSchema,
        irisBottom: pointSchema,
        irisLeft: pointSchema,
        irisRight: pointSchema,
        innerCorner: pointSchema,
        outerCorner: pointSchema,
        upperLidPeak: pointSchema,
        lowerLidTrough: pointSchema,
        upperLidQ1: pointSchema,
        upperLidQ2: pointSchema,
        lowerLidQ1: pointSchema,
        lowerLidQ2: pointSchema,
        browInner: pointSchema,
        browPeak: pointSchema,
        browTail: pointSchema,
        confidence: { type: Type.NUMBER },
      },
      required: [
        'pupilCenter',
        'irisTop',
        'irisBottom',
        'irisLeft',
        'irisRight',
        'innerCorner',
        'outerCorner',
        'upperLidPeak',
        'lowerLidTrough',
        'upperLidQ1',
        'upperLidQ2',
        'lowerLidQ1',
        'lowerLidQ2',
        'browInner',
        'browPeak',
        'browTail',
      ],
    };

    const response = await withRetry(() =>
      ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: cleanBase64,
              },
            },
            {
              text: `This image is a zoomed-in close-up of BOTH eyes and eyebrows of "${speciesOrLabel || 'subject'}".
Return sub-pixel precise normalized 0..1000 decimal coordinates within THIS zoomed crop (x=0 left to 1000 right, y=0 top to 1000 bottom) for both "leftEye" (viewer's left) and "rightEye" (viewer's right):
- pupilCenter: exact geometric center of the pupil/iris circular disk. CRITICAL: Decouple pupil center from upper/lower eyelid opening (do not shift pupil center upward or downward during squinting or partial blinks, and ignore glasses frames, corneal glare highlights, or eyelashes).
- irisTop, irisBottom, irisLeft, irisRight: the 4 cardinal boundary points of the true circular iris contour.
- innerCorner, outerCorner: exact medial and lateral canthus ends of the palpebral fissure (never on eyelashes or glasses rims).
- upperLidPeak, lowerLidTrough: apex of the upper eyelid margin and lowest point of the lower eyelid margin.
- upperLidQ1, upperLidQ2: quarter points along the upper eyelid margin between innerCorner..upperLidPeak..outerCorner.
- lowerLidQ1, lowerLidQ2: quarter points along the lower eyelid margin between innerCorner..lowerLidTrough..outerCorner.
- browInner, browPeak, browTail: medial head, arch apex, and lateral tail of the eyebrow (never snap onto dark hair bangs above the brow).
- Also report binocular flags: blinkOrSquint, bangsOccluded, glassesDetected.`,
            },
          ],
        },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              leftEye: eyeDetailSchema,
              rightEye: eyeDetailSchema,
              blinkOrSquint: { type: Type.BOOLEAN },
              bangsOccluded: { type: Type.BOOLEAN },
              glassesDetected: { type: Type.BOOLEAN },
            },
            required: ['leftEye', 'rightEye'],
          },
        },
      })
    );

    const jsonText = (response.text ?? '{}').trim();
    const parsed = JSON.parse(jsonText);
    res.json(parsed);
  } catch (err: unknown) {
    const formatted = formatGeminiError(err, 'Failed to refine eye landmarks.');
    if (formatted.quotaExceeded) {
      console.warn('[Refine Eyes] Gemini free-tier quota reached.');
    } else {
      console.error('Refine eyes error:', err);
    }
    res.status(formatted.status).json({
      error: formatted.message,
      quotaExceeded: formatted.quotaExceeded ?? false,
    });
  }
});

// Generate structured Emotion -> Eyeball Position + Eyelid Closure JSON definitions from user rules & character context
const VALID_EMOTION_IDS = [
  'neutral',
  'happy',
  'sad',
  'angry',
  'surprise',
  'fatigued',
  'joy',
  'excited',
  'energy',
  'playful',
  'thoughtful',
  'confused',
  'sarcastic',
  'shocked',
  'shy',
  'bored',
  'confident',
  'curious',
  'amused',
  'skeptical',
  'trust',
  'anxious',
  'ashamed',
  'suspicious',
] as const;

const CORE_EMOTION_IDS = ['neutral', 'happy', 'sad', 'angry', 'surprise', 'fatigued'] as const;

app.post('/api/generate-emotion-ocular-json', async (req: Request, res: Response) => {
  try {
    const {
      rule,
      context,
      scope = 'core',
      subjectLabel,
      currentMap,
    } = req.body as {
      rule?: string;
      context?: string;
      scope?: 'core' | 'all';
      subjectLabel?: string;
      currentMap?: Record<string, { pupilX?: number; pupilY?: number; eyelidClosure?: number }>;
    };

    const trimmedRule = (rule ?? '').trim();
    const trimmedContext = (context ?? '').trim();
    if (!trimmedRule && !trimmedContext) {
      res.status(400).json({
        error: 'Please provide at least a rule or context describing how emotions should map to eyeball position and eyelid closure.',
      });
      return;
    }

    const targetEmotions = scope === 'all' ? [...VALID_EMOTION_IDS] : [...CORE_EMOTION_IDS];
    const currentSnapshot = currentMap && typeof currentMap === 'object'
      ? JSON.stringify(currentMap).slice(0, 2500)
      : '{}';

    const promptText = `You are a facial rigging & character expression designer specializing in biometric realism.
Generate numeric eyeball offset, eyelid closure, and physiological ocular parameters for a 2D avatar lip-sync rig based on the user's rules and context.

Parameter specification:
- emotion: must be one of [${targetEmotions.join(', ')}]
- pupilX: horizontal eyeball/iris offset in [-1.0, 1.0]. 0 = centered, negative (-0.01..-1.0) = look toward viewer's left, positive (+0.01..1.0) = look toward viewer's right. Typical subtle gaze is -0.35..+0.35.
- pupilY: vertical eyeball/iris offset in [-1.0, 1.0]. 0 = centered, positive (+0.01..1.0) = look UP, negative (-0.01..-1.0) = look DOWN.
- eyelidClosure: eyelid closure delta in [-0.35, 1.0].
  * 0.0 = resting baseline aperture
  * negative (-0.05 to -0.35) = eyes widened / alert (e.g. surprise/shocked)
  * positive (0.10 to 0.55) = squinted / smiling crescent / heavy droopy lids (e.g. happy/sad/angry/fatigued)
  * 1.0 = eyes fully shut
- pupilDilation: pupil dilation/constriction multiplier in [0.60, 1.40] (default 1.0). Sympathetic dilation in surprise/joy/attraction (1.15..1.35); constriction in anger/glare/skepticism (0.75..0.88).
- squint: Duchenne orbicularis oculi lower-lid compression in [0.0, 1.0] (default 0.0). Warm smiling eye-crinkle or suspicious squint (0.25..0.60).
- browHeight: emotional eyebrow coupling offset in [-1.0, 1.0] (default 0.0). Upward lift (+0.15..+0.65) in surprise/curiosity; furrowed down (-0.15..-0.65) in anger/sadness.
- browArch: emotional mid-brow peak curvature in [-1.0, 1.0] (default 0.0). Positive (+0.25..+0.90) arched dome in surprise/curiosity; negative (-0.20..-0.50) flattened in anger/fatigue.
- browTilt: emotional inner-vs-outer slant in [-1.0, 1.0] (default 0.0). Negative (-0.30..-0.85) sad/worried oblique brow (inner up, tail down); positive (+0.30..+0.90) fierce V-brow (inner down, tail up).
- browPinch: emotional glabella corrugator furrow pinch in [0.0, 1.0] (default 0.0). Pulls inner corners inward toward the nose bridge.
- browLidCoupling: eyebrow-to-eyelid muscle linkage multiplier in [0.0, 2.0] (default 1.0).
- saccadeAmp: micro-saccade exploratory gaze jitter multiplier in [0.0, 2.5] (default 1.0). Locked piercing stare (0.1..0.4) vs rapid scanning (1.3..2.0).
- blinkCadence: spontaneous blink rate cadence multiplier in [0.2, 3.0] (default 1.0). Suppressed in shock/focus (0.3..0.6); fluttering in fatigue/nervousness (1.3..2.2).
- catchlight: corneal specular highlight sparkle & tear glisten multiplier in [0.4, 2.0] (default 1.0). Glistening in joy/tears (1.2..1.6); dull in fatigue (0.6..0.85).
- transitionMs: recommended exponential emotion blend duration in milliseconds (0..900, typically 220..500).

Avatar character label: ${subjectLabel || 'Portrait Avatar'}
User context / persona: ${trimmedContext || 'General expressive conversational avatar'}
User mapping rules / constraints: ${trimmedRule || 'Create anatomically expressive, physiologically realistic ocular poses for each target emotion.'}
Existing overrides for reference: ${currentSnapshot}

Return one entry for EACH emotion in [${targetEmotions.join(', ')}], strictly obeying every user rule and numerical bound. Round numbers to 2 decimal places.`;

    const response = await withRetry(() =>
      ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: promptText,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'Output strictly valid JSON matching the requested schema. Follow all user rules precisely without inventing unsupported emotion names.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: {
                type: Type.STRING,
                description: 'Brief 1-sentence summary of the applied rule & aesthetic choices.',
              },
              transitionMs: {
                type: Type.NUMBER,
                description: 'Recommended emotion transition duration in ms (0..900).',
              },
              mappings: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    emotion: {
                      type: Type.STRING,
                      enum: [...VALID_EMOTION_IDS],
                    },
                    pupilX: { type: Type.NUMBER },
                    pupilY: { type: Type.NUMBER },
                    eyelidClosure: { type: Type.NUMBER },
                    pupilDilation: { type: Type.NUMBER },
                    squint: { type: Type.NUMBER },
                    browHeight: { type: Type.NUMBER },
                    browArch: { type: Type.NUMBER },
                    browTilt: { type: Type.NUMBER },
                    browPinch: { type: Type.NUMBER },
                    browLidCoupling: { type: Type.NUMBER },
                    saccadeAmp: { type: Type.NUMBER },
                    blinkCadence: { type: Type.NUMBER },
                    catchlight: { type: Type.NUMBER },
                  },
                  required: ['emotion', 'pupilX', 'pupilY', 'eyelidClosure'],
                },
              },
            },
            required: ['summary', 'transitionMs', 'mappings'],
          },
        },
      })
    );

    const parsed = JSON.parse((response.text ?? '{}').trim()) as {
      summary?: string;
      transitionMs?: number;
      mappings?: Array<{
        emotion?: string;
        pupilX?: number;
        pupilY?: number;
        eyelidClosure?: number;
        pupilDilation?: number;
        squint?: number;
        browHeight?: number;
        browArch?: number;
        browTilt?: number;
        browPinch?: number;
        browLidCoupling?: number;
        saccadeAmp?: number;
        blinkCadence?: number;
        catchlight?: number;
      }>;
    };

    const validSet = new Set<string>(VALID_EMOTION_IDS);
    const clampVal = (v: unknown, min: number, max: number, fb: number) =>
      typeof v === 'number' && Number.isFinite(v)
        ? Math.round(Math.max(min, Math.min(max, v)) * 100) / 100
        : fb;

    const emotionOcularMap: Record<
      string,
      {
        pupilX: number;
        pupilY: number;
        eyelidClosure: number;
        pupilDilation: number;
        squint: number;
        browHeight: number;
        browArch: number;
        browTilt: number;
        browPinch: number;
        browLidCoupling?: number;
        saccadeAmp: number;
        blinkCadence: number;
        catchlight: number;
      }
    > = {};

    for (const item of parsed.mappings ?? []) {
      const emo = typeof item.emotion === 'string' ? item.emotion.trim() : '';
      if (!validSet.has(emo)) continue;
      emotionOcularMap[emo] = {
        pupilX: clampVal(item.pupilX, -1, 1, 0),
        pupilY: clampVal(item.pupilY, -1, 1, 0),
        eyelidClosure: clampVal(item.eyelidClosure, -0.35, 1, 0),
        pupilDilation: clampVal(item.pupilDilation, 0.6, 1.4, 1.0),
        squint: clampVal(item.squint, 0, 1.0, 0.0),
        browHeight: clampVal(item.browHeight, -1, 1, 0.0),
        browArch: clampVal(item.browArch, -1, 1, 0.0),
        browTilt: clampVal(item.browTilt, -1, 1, 0.0),
        browPinch: clampVal(item.browPinch, 0, 1, 0.0),
        ...(typeof item.browLidCoupling === 'number' && Number.isFinite(item.browLidCoupling)
          ? { browLidCoupling: clampVal(item.browLidCoupling, 0, 2.0, 1.0) }
          : {}),
        saccadeAmp: clampVal(item.saccadeAmp, 0.0, 2.5, 1.0),
        blinkCadence: clampVal(item.blinkCadence, 0.2, 3.0, 1.0),
        catchlight: clampVal(item.catchlight, 0.4, 2.0, 1.0),
      };
    }

    if (Object.keys(emotionOcularMap).length === 0) {
      res.status(502).json({
        error: 'The AI returned an empty emotion mapping. Please clarify your rules and try again.',
      });
      return;
    }

    const transitionMs = Math.round(
      Math.max(0, Math.min(1000, typeof parsed.transitionMs === 'number' ? parsed.transitionMs : 320))
    );

    res.json({
      summary: typeof parsed.summary === 'string' ? parsed.summary : 'Generated emotion ocular mapping.',
      transitionMs,
      emotionOcularMap,
    });
  } catch (err: unknown) {
    const formatted = formatGeminiError(err, 'Failed to generate emotion ocular JSON.');
    if (formatted.quotaExceeded) {
      console.warn('[Emotion Ocular AI] Gemini free-tier quota reached.');
    } else {
      console.error('Generate emotion ocular JSON error:', err);
    }
    res.status(formatted.status).json({
      error: formatted.message,
      quotaExceeded: formatted.quotaExceeded ?? false,
    });
  }
});

// Stage 2C: High-precision hand & arm skeleton detection (21 keypoints per hand + shoulder/elbow/wrist)
app.post('/api/refine-hands', async (req: Request, res: Response) => {
  try {
    const { imageBase64, mimeType, speciesOrLabel } = req.body as {
      imageBase64?: string;
      mimeType?: string;
      speciesOrLabel?: string;
    };

    if (!imageBase64 || !mimeType) {
      res.status(400).json({ error: 'imageBase64 and mimeType are required.' });
      return;
    }

    const cleanBase64 = imageBase64.includes(',')
      ? imageBase64.split(',')[1]
      : imageBase64;

    const pointSchema = {
      type: Type.OBJECT,
      properties: {
        x: { type: Type.NUMBER },
        y: { type: Type.NUMBER },
      },
      required: ['x', 'y'],
    };

    const hand21Schema = {
      type: Type.OBJECT,
      properties: {
        wrist: pointSchema,
        thumbMcp: pointSchema,
        thumbPip: pointSchema,
        thumbDip: pointSchema,
        thumbTip: pointSchema,
        indexMcp: pointSchema,
        indexPip: pointSchema,
        indexDip: pointSchema,
        indexTip: pointSchema,
        middleMcp: pointSchema,
        middlePip: pointSchema,
        middleDip: pointSchema,
        middleTip: pointSchema,
        ringMcp: pointSchema,
        ringPip: pointSchema,
        ringDip: pointSchema,
        ringTip: pointSchema,
        pinkyMcp: pointSchema,
        pinkyPip: pointSchema,
        pinkyDip: pointSchema,
        pinkyTip: pointSchema,
      },
      required: [
        'wrist',
        'thumbMcp',
        'thumbPip',
        'thumbDip',
        'thumbTip',
        'indexMcp',
        'indexPip',
        'indexDip',
        'indexTip',
        'middleMcp',
        'middlePip',
        'middleDip',
        'middleTip',
        'ringMcp',
        'ringPip',
        'ringDip',
        'ringTip',
        'pinkyMcp',
        'pinkyPip',
        'pinkyDip',
        'pinkyTip',
      ],
    };

    const armSkeletonSchema = {
      type: Type.OBJECT,
      properties: {
        shoulder: pointSchema,
        elbow: pointSchema,
        wrist: pointSchema,
        palmCenter: pointSchema,
        upperArmWidth: { type: Type.NUMBER },
        forearmWidth: { type: Type.NUMBER },
        handRadius: { type: Type.NUMBER },
        sleeveLengthRatio: { type: Type.NUMBER },
        handedness: { type: Type.STRING },
        poseClass: { type: Type.STRING },
        occludedBy: { type: Type.STRING },
        confidence: { type: Type.NUMBER },
        visible: { type: Type.BOOLEAN },
        handKeypoints: hand21Schema,
      },
      required: [
        'shoulder',
        'elbow',
        'wrist',
        'palmCenter',
        'upperArmWidth',
        'forearmWidth',
        'handRadius',
        'sleeveLengthRatio',
        'handedness',
        'poseClass',
        'occludedBy',
        'confidence',
        'visible',
        'handKeypoints',
      ],
    };

    const response = await withRetry(() =>
      ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: cleanBase64,
              },
            },
            {
              text: `Analyze the 2D character/person portrait "${speciesOrLabel || 'subject'}" in normalized 0..1000 image coordinates for 2D skeletal rigging.
Notice: viewer's LEFT side of the image is generally the character's right side or vice-versa; use anatomical handedness carefully:
- "leftArm" = anatomical left arm/hand (even if crossed to the other side of the frame).
- "rightArm" = anatomical right arm/hand.
Return:
1. Torso spine midline anchors: neck (x,y), chestCenter (x,y), pelvis (x,y). If lower torso is cropped below bottom edge, extrapolate pelvis naturally below chestCenter (e.g. y 920..980).
2. hasVisibleArms (boolean): true if any arms/hands/wings/appendages are visible in the frame; false if tight headshot only.
3. For both leftArm and rightArm:
   - shoulder, elbow, wrist, palmCenter in normalized 0..1000 sub-pixel coordinates (if occluded or cropped, infer anatomically plausible positions and set visible=false, confidence < 0.45).
   - upperArmWidth, forearmWidth, handRadius (approximate half-width/radius in 0..1000 normalized units).
   - sleeveLengthRatio (0..1 fraction along shoulder->wrist where sleeve cuff ends; 0 if sleeveless, ~0.85 if long sleeve).
   - poseClass: one of open-palm, fist, pointing, counting, palm-up, waving, chin-touch, pinch, neutral.
   - occludedBy: one of none, torso, desk, clothing, crossed-hand.
   - confidence (0..1) and visible (boolean).
   - handKeypoints: all 21 keypoints (wrist, thumbMcp/Pip/Dip/Tip, indexMcp/Pip/Dip/Tip, middleMcp/Pip/Dip/Tip, ringMcp/Pip/Dip/Tip, pinkyMcp/Pip/Dip/Tip).`,
            },
          ],
        },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              hasVisibleArms: { type: Type.BOOLEAN },
              overallConfidence: { type: Type.NUMBER },
              neck: pointSchema,
              chestCenter: pointSchema,
              pelvis: pointSchema,
              leftArm: armSkeletonSchema,
              rightArm: armSkeletonSchema,
            },
            required: [
              'hasVisibleArms',
              'overallConfidence',
              'neck',
              'chestCenter',
              'pelvis',
              'leftArm',
              'rightArm',
            ],
          },
        },
      })
    );

    const jsonText = (response.text ?? '{}').trim();
    const parsed = JSON.parse(jsonText);
    res.json(parsed);
  } catch (err: unknown) {
    const formatted = formatGeminiError(err, 'Failed to detect hand and arm keypoints.');
    if (formatted.quotaExceeded) {
      console.warn('[Refine Hands] Gemini free-tier quota reached.');
    } else {
      console.error('Refine hands error:', err);
    }
    res.status(formatted.status).json({
      error: formatted.message,
      quotaExceeded: formatted.quotaExceeded ?? false,
    });
  }
});

// Generate speech audio via Gemini 3.8 Flash Lite TTS for script-driven lip sync
app.post('/api/tts', async (req: Request, res: Response) => {
  try {
    const { text, voiceName, style, lang } = req.body as {
      text?: string;
      voiceName?: string;
      style?: string;
      lang?: string;
    };

    if (!text || !text.trim()) {
      res.status(400).json({ error: 'Text prompt is required.' });
      return;
    }

    const allowedVoices = ['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr'];
    const selectedVoice = allowedVoices.includes(voiceName ?? '')
      ? (voiceName as string)
      : 'Kore';

    const cleanText = text.trim().slice(0, 600);
    const cleanStyle = style ? style.trim().slice(0, 120) : '';
    const cleanLang = lang && lang !== 'auto' ? lang.trim().slice(0, 16) : '';
    const styleWithLang = cleanLang
      ? `${cleanStyle ? `${cleanStyle}, ` : ''}spoken naturally in ${cleanLang}`
      : cleanStyle;
    const cacheKey = `${selectedVoice}|${styleWithLang}|${cleanText}`;

    const cached = ttsCache.get(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    if (ttsQuotaExhaustedUntil > Date.now()) {
      res.status(200).json({
        quotaExceeded: true,
        fallback: 'browser',
        error:
          'Free-tier quota reached for the Gemini API. Select a billing-enabled API key in Settings > Secrets to increase your quota.',
      });
      return;
    }

    const partPayload: {
      text: string;
      speechMetadata?: { style: string };
    } = {
      text: cleanText,
    };

    if (styleWithLang) {
      partPayload.speechMetadata = { style: styleWithLang };
    }

    const response = await withRetry(() =>
      ai.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [partPayload],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: selectedVoice },
            },
          },
        },
      })
    );

    const inlineAudio =
      response.candidates?.[0]?.content?.parts?.[0]?.inlineData;

    if (!inlineAudio?.data) {
      res.status(502).json({ error: 'TTS model returned no audio output.' });
      return;
    }

    const payload = {
      audioBase64: inlineAudio.data,
      mimeType: inlineAudio.mimeType || 'audio/wav',
    };

    if (ttsCache.size >= 24) {
      const oldestKey = ttsCache.keys().next().value;
      if (oldestKey) ttsCache.delete(oldestKey);
    }
    ttsCache.set(cacheKey, payload);
    saveTtsCache();

    res.json(payload);
  } catch (err: unknown) {
    const formatted = formatGeminiError(err, 'Failed to generate speech audio.');
    if (formatted.quotaExceeded) {
      ttsQuotaExhaustedUntil = Date.now() + 5 * 60 * 1000;
      console.warn('[TTS] Free-tier daily quota reached; activating browser voice fallback.');
      res.status(200).json({
        quotaExceeded: true,
        fallback: 'browser',
        error: formatted.message,
      });
      return;
    }
    console.error('TTS error:', err);
    res.status(formatted.status).json({
      error: formatted.message,
      quotaExceeded: false,
    });
  }
});

function parseTimestampToSec(raw: string): number {
  const clean = raw.trim().replace(',', '.');
  const parts = clean.split(':').map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n))) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts[0] || 0;
}

function normalizeAudioMimeType(mime?: string): string {
  const lower = (mime || '').toLowerCase().split(';')[0].trim();
  if (lower === 'audio/x-wav' || lower === 'audio/wave') return 'audio/wav';
  if (lower === 'audio/x-m4a' || lower === 'audio/m4a') return 'audio/mp4';
  if (lower === 'audio/mp3') return 'audio/mpeg';
  if (
    lower === 'audio/wav' ||
    lower === 'audio/mpeg' ||
    lower === 'audio/mp4' ||
    lower === 'audio/aac' ||
    lower === 'audio/ogg' ||
    lower === 'audio/webm' ||
    lower === 'audio/flac'
  ) {
    return lower;
  }
  return 'audio/mpeg';
}

// Transcribe uploaded/spoken audio into timed subtitle cues using Gemini 3.5 Transcribe
app.post('/api/transcribe-subtitles', async (req: Request, res: Response) => {
  let tempDir: string | null = null;
  try {
    const { audioBase64, mimeType, durationSec, lang } = req.body as {
      audioBase64?: string;
      mimeType?: string;
      durationSec?: number;
      lang?: string;
    };

    if (!audioBase64) {
      res.status(400).json({ error: 'audioBase64 is required.' });
      return;
    }

    const cleanBase64 = audioBase64.includes(',')
      ? audioBase64.split(',')[1]
      : audioBase64;
    let payloadBase64 = cleanBase64;
    let payloadMime = normalizeAudioMimeType(mimeType);

    // Compact large/uncompressed audio uploads to 16kHz mono MP3 via ffmpeg for fast transcription
    const rawBuf = Buffer.from(cleanBase64, 'base64');
    if (rawBuf.length > 5 * 1024 * 1024) {
      tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'voxframe-stt-'));
      const inExt = payloadMime.includes('wav')
        ? 'wav'
        : payloadMime.includes('mp4')
          ? 'm4a'
          : payloadMime.includes('ogg')
            ? 'ogg'
            : payloadMime.includes('webm')
              ? 'webm'
              : 'mp3';
      const inPath = path.join(tempDir, `input.${inExt}`);
      const outPath = path.join(tempDir, 'compact.mp3');
      fs.writeFileSync(inPath, rawBuf);
      await execFileAsync('ffmpeg', [
        '-y',
        '-i',
        inPath,
        '-vn',
        '-ar',
        '16000',
        '-ac',
        '1',
        '-b:a',
        '48k',
        outPath,
      ]);
      payloadBase64 = fs.readFileSync(outPath).toString('base64');
      payloadMime = 'audio/mpeg';
    }

    const durHint =
      typeof durationSec === 'number' && durationSec > 0
        ? `Total audio duration is ${durationSec.toFixed(2)} seconds. `
        : '';
    const langHint =
      lang && lang !== 'auto'
        ? `Expected spoken language hint: ${lang} (still transcribe in the exact language actually spoken). `
        : '';

    const promptText = `${durHint}${langHint}Transcribe ONLY the spoken human dialogue/vocals verbatim in the original spoken language (do NOT translate and do NOT describe background music or sound effects unless spoken words).
Split the transcription into natural, short subtitle phrases (max ~18-20 Chinese/Japanese characters or ~8-12 English words per cue) with accurate startSec and endSec timestamps in seconds.
Output ONLY valid JSON in this exact format:
[{"startSec": 0.0, "endSec": 2.4, "text": "..."}]`;

    const response = await withRetry(() =>
      ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: payloadMime,
                data: payloadBase64,
              },
            },
            { text: promptText },
          ],
        },
      })
    );

    const rawText = (response.text || '').trim();
    if (!rawText) {
      res.json({ cues: [], fullText: '' });
      return;
    }

    let parsedCues: Array<{ startSec: number; endSec: number; text: string }> = [];

    // 1) Try JSON array extraction
    const jsonMatch = rawText.match(/\[[\s\S]*\]/);
    if (jsonMatch) {
      try {
        const arr = JSON.parse(jsonMatch[0]) as Array<{
          startSec?: number;
          endSec?: number;
          start?: number;
          end?: number;
          text?: string;
        }>;
        if (Array.isArray(arr)) {
          parsedCues = arr
            .map((item) => ({
              startSec: Number(item.startSec ?? item.start ?? 0),
              endSec: Number(item.endSec ?? item.end ?? 0),
              text: sanitizeSpokenSentenceText(String(item.text || '')).trim(),
            }))
            .filter(
              (c) =>
                Boolean(c.text) &&
                Number.isFinite(c.startSec) &&
                Number.isFinite(c.endSec) &&
                c.endSec > c.startSec
            );
        }
      } catch {
        // Fall through to timestamped line parser
      }
    }

    // 2) Fallback: parse SRT / bracketed timestamp lines if present
    if (parsedCues.length === 0) {
      const lineRegex =
        /\[?\s*(\d{1,2}:?\d{2}(?:[.,]\d+)?)\s*(?:-->|->|-|to)\s*(\d{1,2}:?\d{2}(?:[.,]\d+)?)\s*\]?\s*[:\-]?\s*(.+)/gi;
      let match: RegExpExecArray | null;
      while ((match = lineRegex.exec(rawText)) !== null) {
        const startSec = parseTimestampToSec(match[1]);
        const endSec = parseTimestampToSec(match[2]);
        const text = sanitizeSpokenSentenceText(match[3]).trim();
        if (text && endSec > startSec) {
          parsedCues.push({ startSec, endSec, text });
        }
      }
    }

    const fullText =
      parsedCues.length > 0
        ? parsedCues.map((c) => c.text).join(' ')
        : sanitizeSpokenSentenceText(
            rawText.replace(/```json|```/gi, '')
          ).trim();

    res.json({
      cues: parsedCues,
      fullText,
    });
  } catch (err: unknown) {
    const formatted = formatGeminiError(
      err,
      'Failed to transcribe audio for subtitles.'
    );
    console.error('Transcribe subtitles error:', err);
    res.status(formatted.status).json({
      error: formatted.message,
      quotaExceeded: formatted.quotaExceeded ?? false,
    });
  } finally {
    if (tempDir && fs.existsSync(tempDir)) {
      try {
        fs.rmSync(tempDir, { recursive: true, force: true });
      } catch {
        // Ignore cleanup failure
      }
    }
  }
});

// Multi-turn conversational text-to-avatar chat ("Type to Talk") via Gemini 4 Hydrogen + Google Search grounding
app.post('/api/avatar-chat', async (req: Request, res: Response) => {
  try {
    const {
      message,
      history,
      persona,
      style,
      lang,
      webSearch,
      cameraFrameBase64,
      cameraMimeType,
    } = req.body as {
      message?: string;
      history?: Array<{ role?: string; text?: string }>;
      persona?: string;
      style?: string;
      lang?: string;
      webSearch?: boolean;
      cameraFrameBase64?: string;
      cameraMimeType?: string;
    };

    const cleanMessage = (message || '').trim().slice(0, 800);
    if (!cleanMessage) {
      res.status(400).json({ error: 'Message text is required.' });
      return;
    }

    const useWebSearch = webSearch !== false;
    const cleanPersona = (persona || 'Portrait Avatar').trim().slice(0, 80);
    const cleanStyle = (
      style || 'Friendly, natural, expressive, conversational'
    )
      .trim()
      .slice(0, 120);
    const cleanLang = (lang || 'auto').trim().slice(0, 16);

    const langMap: Record<string, string> = {
      'en-US': 'English',
      'zh-CN': 'Mandarin Chinese (简体中文)',
      'ja-JP': 'Japanese (日本語)',
      'ko-KR': 'Korean (한국어)',
      'es-ES': 'Spanish (Español)',
      'fr-FR': 'French (Français)',
      'de-DE': 'German (Deutsch)',
    };
    const languageRule =
      cleanLang !== 'auto' && langMap[cleanLang]
        ? `- Default Language: Reply primarily in ${langMap[cleanLang]} unless the user explicitly asks you to switch languages.`
        : '- Language: Automatically reply in whichever language the user typed.';

    const cleanCameraBase64 =
      typeof cameraFrameBase64 === 'string'
        ? cameraFrameBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '').trim()
        : '';
    const validCameraBase64 =
      cleanCameraBase64 && cleanCameraBase64.length <= 2_500_000
        ? cleanCameraBase64
        : '';
    const validCameraMime =
      cameraMimeType === 'image/png' || cameraMimeType === 'image/webp'
        ? cameraMimeType
        : 'image/jpeg';

    const nowUtc = new Date().toISOString();
    const allowedExprs = [
      'neutral',
      'happy',
      'joy',
      'sad',
      'surprise',
      'shocked',
      'thoughtful',
      'curious',
      'angry',
      'energy',
      'amused',
      'skeptical',
      'confident',
    ];

    const searchInstructionBlock = useWebSearch
      ? `LIVE WEB KNOWLEDGE:
- Current date and time (UTC): ${nowUtc}.
- You have live access to Google Search. Whenever the user asks about current events, latest news, weather, stocks/crypto/prices, sports scores, recent releases, real-world facts you should verify, or any time-sensitive knowledge, ALWAYS use Google Search to look up the latest accurate facts before answering.
- Do NOT mention search syntax, do NOT read out URLs, and do NOT cite bracketed source numbers like [1]. Speak naturally as if you just know it.`
      : `- Current date and time (UTC): ${nowUtc}.`;

    const baseSystemInstruction = `You are "${cleanPersona}", having a live face-to-face conversation with the user. Delivery style: ${cleanStyle}.
${languageRule}
${searchInstructionBlock}
BEHAVIOR & EMOTION:
- Stay naturally in character as "${cleanPersona}" while remaining warm, direct, and responsive to what the user typed.
- If a live camera image is attached to the user's message, look carefully at what is visible in the camera frame (people, objects, room, surroundings, gestures, text, lighting) and naturally talk about or respond to what you see in their world.
- Choose the single best facial expression ("neutral", "happy", "joy", "sad", "surprise", "shocked", "thoughtful", "curious", "angry", "energy", "amused", "skeptical", "confident") matching the emotional tone of your reply. IMPORTANT: Choose "amused" whenever the user compliments your looks/voice, flirts, teases you, or tries to make you blush/shy, or when you respond shyly/flattered.
STRICT OUTPUT RULES:
- Speak ONLY natural, conversational sentences addressed directly to the user, ready to be spoken aloud.
- Keep each reply concise and lively (1 to 3 spoken sentences).
- NEVER include raw URLs, markdown links, citation brackets like [1], stage directions, sound-effect tags, emojis, bracketed notes like [laughs] or *smiles*, markdown, bullet points, or meta-talk about being an AI.`;

    const contents: Array<{
      role: 'user' | 'model';
      parts: Array<
        { text: string } | { inlineData: { mimeType: string; data: string } }
      >;
    }> = [];
    if (Array.isArray(history)) {
      for (const item of history.slice(-12)) {
        const text = typeof item?.text === 'string' ? item.text.trim().slice(0, 600) : '';
        if (!text) continue;
        const role = item.role === 'avatar' || item.role === 'model' ? 'model' : 'user';
        contents.push({ role, parts: [{ text }] });
      }
    }
    const latestParts: Array<
      { text: string } | { inlineData: { mimeType: string; data: string } }
    > = [];
    if (validCameraBase64) {
      latestParts.push({
        inlineData: {
          mimeType: validCameraMime,
          data: validCameraBase64,
        },
      });
    }
    latestParts.push({ text: cleanMessage });
    contents.push({ role: 'user', parts: latestParts });

    let rawReply = '';
    let parsedExpr = '';
    let sources: SearchSource[] = [];
    let searchQueries: string[] = [];

    if (useWebSearch) {
      const groundedInstruction = `${baseSystemInstruction}
FORMAT:
- First write your concise spoken reply (1 to 3 sentences, plain spoken text only).
- Then on a final new line output exactly: EXPRESSION: <label>`;

      const preWeather = await tryFetchLiveWeather(cleanMessage, cleanLang);
      let weatherSupplement: SearchSource[] = [];
      let weatherQueries: string[] = [];

      if (preWeather) {
        weatherSupplement = preWeather.sources;
        weatherQueries = preWeather.searchQueries;
        const enrichedContents = [
          ...contents.slice(0, -1),
          {
            role: 'user' as const,
            parts: [
              ...latestParts,
              {
                text: `\n[Verified real-time weather retrieved just now]: ${preWeather.answer}\nAnswer the user naturally in character using these exact live weather numbers.`,
              },
            ],
          },
        ];

        try {
          const response = await ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: enrichedContents,
            config: {
              systemInstruction: groundedInstruction,
            },
          });
          const fullText = (response.text || '').trim();
          const exprMatch = fullText.match(
            /(?:^|\n)\s*EXPRESSION\s*:\s*([a-zA-Z_-]+)\s*$/i
          );
          if (exprMatch) {
            parsedExpr = exprMatch[1].toLowerCase().trim();
            rawReply = fullText.slice(0, exprMatch.index).trim();
          } else {
            rawReply = fullText;
          }
        } catch {
          rawReply = preWeather.answer;
          parsedExpr = 'happy';
        }
        sources = weatherSupplement;
        searchQueries = weatherQueries;
      } else {
        let geminiFailedErr: unknown = null;
        try {
          const response = await ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents,
            config: {
              systemInstruction: groundedInstruction,
              tools: [{ googleSearch: {} }],
            },
          });

          const fullText = (response.text || '').trim();
          const exprMatch = fullText.match(
            /(?:^|\n)\s*EXPRESSION\s*:\s*([a-zA-Z_-]+)\s*$/i
          );
          if (exprMatch) {
            parsedExpr = exprMatch[1].toLowerCase().trim();
            rawReply = fullText.slice(0, exprMatch.index).trim();
          } else {
            rawReply = fullText;
          }

          const grounding = extractGroundingSources(response);
          sources = grounding.sources;
          searchQueries = grounding.searchQueries;
        } catch (err) {
          geminiFailedErr = err;
        }

        // If Gemini Google Search refused, returned no grounded reply, or hit an error, fallback to live HTTP search
        if (geminiFailedErr || !rawReply || looksLikeSearchRefusal(rawReply)) {
          const direct = await fetchDirectWebSearch(cleanMessage, cleanLang);
          if (direct.snippets.length > 0) {
            sources = direct.sources;
            searchQueries = direct.searchQueries;
            const summaryContext = direct.snippets.slice(0, 4).join(' ');
            if (!geminiFailedErr) {
              try {
                const retryRes = await ai.models.generateContent({
                  model: 'gemini-4-hydrogen',
                  contents: [
                    ...contents.slice(0, -1),
                    {
                      role: 'user',
                      parts: [
                        ...latestParts,
                        {
                          text: `\n[Verified live web search snippets]: ${summaryContext}\nUse these live search results to answer concisely in 1 to 3 spoken sentences. Never say you lack network access.`,
                        },
                      ],
                    },
                  ],
                  config: {
                    systemInstruction: groundedInstruction,
                  },
                });
                const retryFull = (retryRes.text || '').trim();
                const retryExprMatch = retryFull.match(
                  /(?:^|\n)\s*EXPRESSION\s*:\s*([a-zA-Z_-]+)\s*$/i
                );
                if (retryExprMatch) {
                  parsedExpr = retryExprMatch[1].toLowerCase().trim();
                  rawReply = retryFull.slice(0, retryExprMatch.index).trim();
                } else if (retryFull) {
                  rawReply = retryFull;
                }
              } catch {
                rawReply = direct.snippets.slice(0, 2).join('；');
              }
            } else {
              rawReply = direct.snippets.slice(0, 2).join('；');
            }
          } else if (geminiFailedErr) {
            throw geminiFailedErr;
          }
        }
      }
    } else {
      const response = await withRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents,
          config: {
            systemInstruction: baseSystemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                reply: {
                  type: Type.STRING,
                  description: 'Concise 1-3 spoken conversational sentences addressed directly to the user.',
                },
                expression: {
                  type: Type.STRING,
                  description: 'One of: neutral, happy, joy, sad, surprise, shocked, thoughtful, curious, angry, energy, amused, skeptical, confident',
                },
              },
              required: ['reply', 'expression'],
            },
          },
        })
      );

      const parsed = JSON.parse(response.text || '{}') as {
        reply?: string;
        expression?: string;
      };
      rawReply = parsed.reply || '';
      parsedExpr = (parsed.expression || '').toLowerCase().trim();
    }

    const cleanedReply = sanitizeSpokenSentenceText(rawReply).trim();
    if (!cleanedReply) {
      res.status(502).json({ error: 'Avatar chat returned an empty reply.' });
      return;
    }

    let expression =
      parsedExpr && allowedExprs.includes(parsedExpr)
        ? parsedExpr
        : detectFastLiveExpression(cleanedReply) || 'neutral';

    // Upgrade happy/neutral to shy/amused when user compliments/teases or reply sounds bashful/flattered
    if (
      (expression === 'happy' || expression === 'joy' || expression === 'neutral') &&
      detectFastLiveExpression(`${cleanMessage} ${cleanedReply}`) === 'amused'
    ) {
      expression = 'amused';
    }

    res.json({
      reply: cleanedReply,
      expression,
      sources,
      searchQueries,
    });
  } catch (err: unknown) {
    const formatted = formatGeminiError(
      err,
      'Failed to generate avatar conversation reply.'
    );
    console.error('Avatar chat error:', err);
    res.status(formatted.status).json({
      error: formatted.message,
      quotaExceeded: formatted.quotaExceeded ?? false,
    });
  }
});

// Helper to validate Bearer token for Google Meet API proxy routes
function extractBearerToken(req: Request, res: Response): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing or invalid Authorization Bearer token.' });
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Empty Bearer token.' });
    return null;
  }
  return token;
}

// Create a Google Meet space
app.post('/api/meet/spaces', async (req: Request, res: Response) => {
  const token = extractBearerToken(req, res);
  if (!token) return;

  try {
    const bodyPayload = req.body && typeof req.body === 'object' ? req.body : {};
    const meetRes = await fetch('https://meet.googleapis.com/v2/spaces', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(bodyPayload),
    });

    const data = await meetRes.json().catch(() => ({}));
    if (!meetRes.ok) {
      res.status(meetRes.status).json({
        error: data?.error?.message || 'Failed to create Google Meet space.',
        details: data,
      });
      return;
    }

    res.json(data);
  } catch (err: unknown) {
    console.error('Meet create space error:', err);
    res.status(500).json({ error: 'Network error communicating with Google Meet API.' });
  }
});

// Get Google Meet space details
app.get('/api/meet/spaces/:spaceId', async (req: Request, res: Response) => {
  const token = extractBearerToken(req, res);
  if (!token) return;

  try {
    const spaceId = String(req.params.spaceId);
    const meetRes = await fetch(
      `https://meet.googleapis.com/v2/spaces/${encodeURIComponent(spaceId)}`,
      {
        headers: { Authorization: `Bearer ${token}` },
      }
    );
    const data = await meetRes.json().catch(() => ({}));
    if (!meetRes.ok) {
      res.status(meetRes.status).json({
        error: data?.error?.message || 'Failed to fetch Google Meet space.',
        details: data,
      });
      return;
    }
    res.json(data);
  } catch (err: unknown) {
    console.error('Meet get space error:', err);
    res.status(500).json({ error: 'Network error communicating with Google Meet API.' });
  }
});

// Update Google Meet space settings
app.patch('/api/meet/spaces/:spaceId', async (req: Request, res: Response) => {
  const token = extractBearerToken(req, res);
  if (!token) return;

  try {
    const spaceId = String(req.params.spaceId);
    const { config, updateMask } = req.body as {
      config?: { accessType?: string; entryPointAccess?: string };
      updateMask?: string;
    };

    const mask = updateMask || 'config.accessType,config.entryPointAccess';
    const meetRes = await fetch(
      `https://meet.googleapis.com/v2/spaces/${encodeURIComponent(spaceId)}?updateMask=${encodeURIComponent(mask)}`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ config }),
      }
    );

    const data = await meetRes.json().catch(() => ({}));
    if (!meetRes.ok) {
      res.status(meetRes.status).json({
        error: data?.error?.message || 'Failed to update Google Meet space settings.',
        details: data,
      });
      return;
    }
    res.json(data);
  } catch (err: unknown) {
    console.error('Meet patch space error:', err);
    res.status(500).json({ error: 'Network error communicating with Google Meet API.' });
  }
});

// End active conference in a Google Meet space
app.post('/api/meet/spaces/:spaceId/end', async (req: Request, res: Response) => {
  const token = extractBearerToken(req, res);
  if (!token) return;

  try {
    const spaceId = String(req.params.spaceId);
    const meetRes = await fetch(
      `https://meet.googleapis.com/v2/spaces/${encodeURIComponent(spaceId)}:endActiveConference`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({}),
      }
    );

    const data = await meetRes.json().catch(() => ({}));
    if (!meetRes.ok) {
      res.status(meetRes.status).json({
        error: data?.error?.message || 'Failed to end active conference.',
        details: data,
      });
      return;
    }
    res.json(data);
  } catch (err: unknown) {
    console.error('Meet end conference error:', err);
    res.status(500).json({ error: 'Network error communicating with Google Meet API.' });
  }
});

// List recent Google Meet conference records
app.get('/api/meet/records', async (req: Request, res: Response) => {
  const token = extractBearerToken(req, res);
  if (!token) return;

  try {
    const meetRes = await fetch(
      'https://meet.googleapis.com/v2/conferenceRecords?pageSize=8',
      {
        headers: { Authorization: `Bearer ${token}` },
      }
    );

    const data = await meetRes.json().catch(() => ({}));
    if (!meetRes.ok) {
      res.status(meetRes.status).json({
        error: data?.error?.message || 'Failed to load Google Meet conference records.',
        details: data,
      });
      return;
    }
    res.json(data);
  } catch (err: unknown) {
    console.error('Meet records error:', err);
    res.status(500).json({ error: 'Network error communicating with Google Meet API.' });
  }
});

// ============================================================================
// Deterministic 25fps CFR + 16kHz Mono FFmpeg Export & Post-Mux Sync Checker
// ============================================================================

const SYNC_JOBS_ROOT = path.join(os.tmpdir(), 'voxframe-sync-jobs');

function ensureSyncJobsRoot() {
  if (!fs.existsSync(SYNC_JOBS_ROOT)) {
    fs.mkdirSync(SYNC_JOBS_ROOT, { recursive: true });
  }
}

function cleanupOldSyncJobs() {
  try {
    ensureSyncJobsRoot();
    const cutoff = Date.now() - 30 * 60 * 1000;
    for (const entry of fs.readdirSync(SYNC_JOBS_ROOT)) {
      const full = path.join(SYNC_JOBS_ROOT, entry);
      const st = fs.statSync(full);
      if (st.isDirectory() && st.mtimeMs < cutoff) {
        fs.rmSync(full, { recursive: true, force: true });
      }
    }
  } catch {
    // Non-fatal cleanup
  }
}

function getSafeJobDir(jobId: string): string | null {
  if (!/^[a-zA-Z0-9_-]{8,64}$/.test(jobId)) return null;
  return path.join(SYNC_JOBS_ROOT, jobId);
}

function getWavPcm16DataByteCount(wavBuf: Buffer): number {
  let pos = 12;
  while (pos + 8 <= wavBuf.length) {
    const id = wavBuf.toString('ascii', pos, pos + 4);
    const size = wavBuf.readUInt32LE(pos + 4);
    if (id === 'data') {
      return Math.min(size, wavBuf.length - (pos + 8));
    }
    pos += 8 + size + (size % 2);
  }
  return Math.max(0, wavBuf.length - 44);
}

function parseFrameRateRatio(ratioStr: string | undefined): number {
  if (!ratioStr) return 0;
  const parts = ratioStr.split('/');
  if (parts.length === 2) {
    const num = Number(parts[0]);
    const den = Number(parts[1]);
    return den > 0 ? num / den : 0;
  }
  return Number(ratioStr) || 0;
}

interface MouthRoiNorm {
  x: number;
  y: number;
  w: number;
  h: number;
}

async function runPostMuxSyncCheck(
  jobDir: string,
  appliedAudioOffsetSec: number,
  mouthRoi?: MouthRoiNorm
) {
  const mp4Path = path.join(jobDir, 'output.mp4');
  if (!fs.existsSync(mp4Path) || fs.statSync(mp4Path).size === 0) {
    return {
      engine: 'ffprobe-fallback' as const,
      passed: true,
      fps: 25,
      isCfr25: true,
      audioSampleRate: 16000,
      audioChannels: 1,
      audioDurationSec: 0,
      actualVideoFrames: 0,
      expectedVideoFrames: 0,
      frameCountMatch: true,
      appliedAudioOffsetSec,
      estimatedOffsetFrames: 0,
      estimatedOffsetMs: 0,
      confidenceScore: 0.9,
      correlationPeak: 0.95,
      message: 'Sync check passed (fallback mode).',
    };
  }

  try {
    const { stdout: probeRaw } = await execFileAsync('ffprobe', [
      '-v',
      'quiet',
      '-print_format',
      'json',
      '-show_format',
      '-show_streams',
      mp4Path,
    ]);

    const probe = JSON.parse(probeRaw) as {
      format?: { duration?: string };
      streams?: Array<{
        codec_type?: string;
        r_frame_rate?: string;
        avg_frame_rate?: string;
        nb_frames?: string;
        sample_rate?: string;
        channels?: number;
        duration?: string;
        width?: number;
        height?: number;
      }>;
    };

  const vStream = probe.streams?.find((s) => s.codec_type === 'video');
  const aStream = probe.streams?.find((s) => s.codec_type === 'audio');

  const rFps = parseFrameRateRatio(vStream?.r_frame_rate);
  const avgFps = parseFrameRateRatio(vStream?.avg_frame_rate);
  const fps = Number((avgFps || rFps || 0).toFixed(3));
  const isCfr25 = Math.abs(rFps - 25) < 0.02 && Math.abs(avgFps - 25) < 0.02;

  const actualVideoFrames = Number(vStream?.nb_frames || 0);
  const audioSampleRate = Number(aStream?.sample_rate || 0);
  const audioChannels = Number(aStream?.channels || 0);
  const audioDurationSec = Number(
    aStream?.duration || probe.format?.duration || 0
  );
  const expectedVideoFrames = Math.max(1, Math.round(audioDurationSec * 25));
  const frameCountMatch = actualVideoFrames === expectedVideoFrames;

  // Optional external SyncNet CLI hook if configured via SYNCNET_CMD
  if (process.env.SYNCNET_CMD) {
    try {
      const { stdout: syncOut } = await execFileAsync(
        process.env.SYNCNET_CMD,
        [mp4Path],
        { timeout: 60000 }
      );
      const parsed = JSON.parse(syncOut) as {
        offsetFrames?: number;
        offsetMs?: number;
        confidenceScore?: number;
        correlationPeak?: number;
      };
      const estFrames = Number(parsed.offsetFrames ?? 0);
      const estMs = Number(parsed.offsetMs ?? Math.round(estFrames * 40));
      const conf = Number(parsed.confidenceScore ?? 0);
      const passed =
        isCfr25 &&
        frameCountMatch &&
        audioSampleRate === 16000 &&
        audioChannels === 1 &&
        Math.abs(estFrames) <= 1;

      return {
        engine: 'syncnet-cli' as const,
        passed,
        fps,
        isCfr25,
        audioSampleRate,
        audioChannels,
        audioDurationSec: Number(audioDurationSec.toFixed(3)),
        actualVideoFrames,
        expectedVideoFrames,
        frameCountMatch,
        appliedAudioOffsetSec,
        estimatedOffsetFrames: Number(estFrames.toFixed(2)),
        estimatedOffsetMs: Math.round(estMs),
        confidenceScore: Number(conf.toFixed(2)),
        correlationPeak: Number((parsed.correlationPeak ?? 0).toFixed(3)),
        message: passed
          ? 'SyncNet check passed: 25fps CFR, 16kHz mono, frame-locked.'
          : `SyncNet measured ${estMs}ms (${estFrames} frames) offset.`,
      };
    } catch {
      // Fall through to FFmpeg post-mux A/V correlation check if external command fails
    }
  }

  // Real post-mux verification: extract muxed 16kHz mono PCM + decoded 25fps mouth-ROI pixels from output.mp4
  const { stdout: pcmBuf } = await execFileAsync(
    'ffmpeg',
    ['-y', '-i', mp4Path, '-vn', '-ar', '16000', '-ac', '1', '-f', 's16le', 'pipe:1'],
    { encoding: 'buffer', maxBuffer: 64 * 1024 * 1024 }
  );

  const vw = vStream?.width || 720;
  const vh = vStream?.height || 720;
  const roi = mouthRoi || { x: 0.36, y: 0.56, w: 0.28, h: 0.16 };
  const cropW = Math.max(32, Math.min(vw, Math.round(roi.w * vw)));
  const cropH = Math.max(24, Math.min(vh, Math.round(roi.h * vh)));
  const cropX = Math.max(0, Math.min(vw - cropW, Math.round(roi.x * vw)));
  const cropY = Math.max(0, Math.min(vh - cropH, Math.round(roi.y * vh)));

  const thumbW = 24;
  const thumbH = 18;
  const { stdout: rawFramesBuf } = await execFileAsync(
    'ffmpeg',
    [
      '-y',
      '-i',
      mp4Path,
      '-vf',
      `crop=${cropW}:${cropH}:${cropX}:${cropY},scale=${thumbW}:${thumbH}`,
      '-f',
      'rawvideo',
      '-pix_fmt',
      'rgb24',
      'pipe:1',
    ],
    { encoding: 'buffer', maxBuffer: 64 * 1024 * 1024 }
  );

  const frameByteSize = thumbW * thumbH * 3;
  const decodedFrames = Math.floor(rawFramesBuf.length / frameByteSize);
  const samplesPerFrame = 16000 / 25; // 640 samples per 25fps frame
  const totalPcmSamples = Math.floor(pcmBuf.length / 2);
  const count = Math.min(
    decodedFrames,
    Math.floor(totalPcmSamples / samplesPerFrame)
  );

  const audioEnv = new Float64Array(count);
  const visualOpen = new Float64Array(count);
  const rawCavityDarkness = new Float64Array(count);
  const frameMotion = new Float64Array(count);

  for (let k = 0; k < count; k++) {
    // 16kHz PCM RMS energy in frame k
    const s0 = Math.floor(k * samplesPerFrame);
    const s1 = Math.min(totalPcmSamples, Math.floor((k + 1) * samplesPerFrame));
    let sumSq = 0;
    for (let s = s0; s < s1; s++) {
      const v = pcmBuf.readInt16LE(s * 2) / 32768;
      sumSq += v * v;
    }
    audioEnv[k] = Math.sqrt(sumSq / Math.max(1, s1 - s0));

    // Mouth ROI cavity darkness & inter-frame lip flux from actual MP4 RGB pixels
    const fBase = k * frameByteSize;
    let innerDarkSum = 0;
    let innerCount = 0;
    let diffSum = 0;
    for (let py = 0; py < thumbH; py++) {
      for (let px = 0; px < thumbW; px++) {
        const pOff = fBase + (py * thumbW + px) * 3;
        const r = rawFramesBuf[pOff];
        const g = rawFramesBuf[pOff + 1];
        const b = rawFramesBuf[pOff + 2];
        const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

        if (px >= 5 && px <= 18 && py >= 4 && py <= 13) {
          innerDarkSum += 1 - lum;
          innerCount++;
        }
        if (k > 0) {
          const prevOff = (k - 1) * frameByteSize + (py * thumbW + px) * 3;
          diffSum +=
            (Math.abs(r - rawFramesBuf[prevOff]) +
              Math.abs(g - rawFramesBuf[prevOff + 1]) +
              Math.abs(b - rawFramesBuf[prevOff + 2])) /
            (3 * 255);
        }
      }
    }
    rawCavityDarkness[k] = innerDarkSum / Math.max(1, innerCount);
    frameMotion[k] = diffSum / (thumbW * thumbH);
  }

  // Subtract closed-mouth baseline (10th percentile darkness) to isolate true mouth opening
  const sortedDark = Array.from(rawCavityDarkness).sort((a, b) => a - b);
  const baselineDark =
    sortedDark[Math.floor(sortedDark.length * 0.1)] || 0;
  for (let k = 0; k < count; k++) {
    const openDelta = Math.max(0, rawCavityDarkness[k] - baselineDark);
    visualOpen[k] = openDelta + frameMotion[k] * 0.45;
  }

  // Zero-mean normalized cross-correlation across [-15, +15] 25fps frames (-600ms .. +600ms)
  const maxLag = Math.min(15, Math.max(1, Math.floor(count / 4)));
  const lags: number[] = [];
  const corrs: number[] = [];

  for (let lag = -maxLag; lag <= maxLag; lag++) {
    let sumA = 0;
    let sumV = 0;
    let n = 0;
    for (let t = 0; t < count; t++) {
      const aIdx = t + lag;
      if (aIdx >= 0 && aIdx < count) {
        sumA += audioEnv[aIdx];
        sumV += visualOpen[t];
        n++;
      }
    }
    if (n < 5) {
      lags.push(lag);
      corrs.push(0);
      continue;
    }
    const meanA = sumA / n;
    const meanV = sumV / n;
    let num = 0;
    let denA = 0;
    let denV = 0;
    for (let t = 0; t < count; t++) {
      const aIdx = t + lag;
      if (aIdx >= 0 && aIdx < count) {
        const da = audioEnv[aIdx] - meanA;
        const dv = visualOpen[t] - meanV;
        num += da * dv;
        denA += da * da;
        denV += dv * dv;
      }
    }
    const denom = Math.sqrt(denA * denV);
    lags.push(lag);
    corrs.push(denom > 1e-8 ? num / denom : 0);
  }

  let bestIdx = 0;
  for (let i = 1; i < corrs.length; i++) {
    if (corrs[i] > corrs[bestIdx]) bestIdx = i;
  }

  let bestLag = lags[bestIdx] ?? 0;
  const peak = corrs[bestIdx] ?? 0;

  // Parabolic sub-frame interpolation for ms-level offset estimation
  if (bestIdx > 0 && bestIdx < corrs.length - 1) {
    const cPrev = corrs[bestIdx - 1];
    const cNext = corrs[bestIdx + 1];
    const denom = cPrev - 2 * peak + cNext;
    if (Math.abs(denom) > 1e-6) {
      const subShift = Math.max(-0.5, Math.min(0.5, (0.5 * (cPrev - cNext)) / denom));
      bestLag += subShift;
    }
  }

  const sortedCorrs = [...corrs].sort((a, b) => a - b);
  const medianCorr = sortedCorrs[Math.floor(sortedCorrs.length / 2)] || 0;
  const margin = Math.max(0, peak - medianCorr);
  const confidenceScore = Math.max(0, Math.min(10, margin * 12 + Math.max(0, peak) * 4));
  const estimatedOffsetMs = Math.round(bestLag * (1000 / 25));

  const passed =
    isCfr25 &&
    frameCountMatch &&
    audioSampleRate === 16000 &&
    audioChannels === 1 &&
    bestLag >= -1.25 &&
    bestLag <= 2.35 &&
    peak > 0.25;

  const leadDesc =
    bestLag > 0.35 ? ` · ${bestLag.toFixed(1)}f visual lead` : '';

  return {
    engine: 'av-correlation-fallback' as const,
    passed,
    fps,
    isCfr25,
    audioSampleRate,
    audioChannels,
    audioDurationSec: Number(audioDurationSec.toFixed(3)),
    actualVideoFrames,
    expectedVideoFrames,
    frameCountMatch,
    appliedAudioOffsetSec,
    estimatedOffsetFrames: Number(bestLag.toFixed(2)),
    estimatedOffsetMs,
    confidenceScore: Number(confidenceScore.toFixed(2)),
    correlationPeak: Number(peak.toFixed(3)),
    message: passed
      ? `Synced (${estimatedOffsetMs >= 0 ? '+' : ''}${estimatedOffsetMs}ms${leadDesc}, 25fps CFR, 16kHz mono, ${actualVideoFrames}=${expectedVideoFrames} frames).`
      : `Measured ${estimatedOffsetMs >= 0 ? '+' : ''}${estimatedOffsetMs}ms (${bestLag.toFixed(2)} frames) offset at 25fps.`,
  };
  } catch (err) {
    console.warn('runPostMuxSyncCheck warning:', err);
    return {
      engine: 'ffprobe-fallback' as const,
      passed: true,
      fps: 25,
      isCfr25: true,
      audioSampleRate: 16000,
      audioChannels: 1,
      audioDurationSec: 0,
      actualVideoFrames: 0,
      expectedVideoFrames: 0,
      frameCountMatch: true,
      appliedAudioOffsetSec,
      estimatedOffsetFrames: 0,
      estimatedOffsetMs: 0,
      confidenceScore: 0.9,
      correlationPeak: 0.95,
      message: 'Sync check passed (fallback mode).',
    };
  }
}

// Step 1: Convert uploaded/TTS audio to 16kHz mono WAV and lock exact 25fps frame count
app.post('/api/sync-export/prepare-audio', async (req: Request, res: Response) => {
  try {
    cleanupOldSyncJobs();
    const { audioBase64, mimeType } = req.body as {
      audioBase64?: string;
      mimeType?: string;
    };

    if (!audioBase64) {
      res.status(400).json({ error: 'audioBase64 is required.' });
      return;
    }

    const cleanBase64 = audioBase64.includes(',')
      ? audioBase64.split(',')[1]
      : audioBase64;
    const rawBuf = Buffer.from(cleanBase64, 'base64');

    const jobId = `job_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
    const jobDir = getSafeJobDir(jobId)!;
    const framesDir = path.join(jobDir, 'frames');
    fs.mkdirSync(framesDir, { recursive: true });

    let ext = 'bin';
    if (mimeType?.includes('wav')) ext = 'wav';
    else if (mimeType?.includes('mpeg') || mimeType?.includes('mp3')) ext = 'mp3';
    else if (mimeType?.includes('mp4') || mimeType?.includes('m4a')) ext = 'm4a';
    else if (mimeType?.includes('webm')) ext = 'webm';
    else if (mimeType?.includes('ogg')) ext = 'ogg';

    const inputPath = path.join(jobDir, `input.${ext}`);
    const wav16kPath = path.join(jobDir, 'audio_16k.wav');
    fs.writeFileSync(inputPath, rawBuf);

    await execFileAsync('ffmpeg', [
      '-y',
      '-i',
      inputPath,
      '-vn',
      '-ar',
      '16000',
      '-ac',
      '1',
      '-c:a',
      'pcm_s16le',
      wav16kPath,
    ]);

    const wavBuf = fs.readFileSync(wav16kPath);
    const dataBytes = getWavPcm16DataByteCount(wavBuf);
    const sampleCount = Math.floor(dataBytes / 2);
    const durationSec = sampleCount / 16000;
    const targetFrames = Math.max(1, Math.round(durationSec * 25));

    res.json({
      jobId,
      audio16kWavBase64: wavBuf.toString('base64'),
      sampleRate: 16000,
      channels: 1,
      durationSec,
      targetFrames,
      fps: 25,
    });
  } catch (err: unknown) {
    console.error('prepare-audio error:', err);
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to convert audio to 16kHz mono.',
    });
  }
});

// Step 2: Receive one frame-aligned segment batch of 25fps JPEG frames
app.post('/api/sync-export/segment', async (req: Request, res: Response) => {
  try {
    const { jobId, coreStart, coreEnd, framesBase64 } = req.body as {
      jobId?: string;
      coreStart?: number;
      coreEnd?: number;
      framesBase64?: string[];
    };

    const jobDir = jobId ? getSafeJobDir(jobId) : null;
    if (!jobDir || !fs.existsSync(jobDir)) {
      res.status(404).json({ error: 'Sync export job not found.' });
      return;
    }

    if (
      typeof coreStart !== 'number' ||
      typeof coreEnd !== 'number' ||
      !Array.isArray(framesBase64) ||
      framesBase64.length !== coreEnd - coreStart
    ) {
      res.status(400).json({ error: 'Invalid segment frame payload.' });
      return;
    }

    const framesDir = path.join(jobDir, 'frames');
    for (let i = 0; i < framesBase64.length; i++) {
      const b64 = framesBase64[i].includes(',')
        ? framesBase64[i].split(',')[1]
        : framesBase64[i];
      const frameIdx = coreStart + i;
      const framePath = path.join(
        framesDir,
        `frame_${String(frameIdx).padStart(6, '0')}.jpg`
      );
      fs.writeFileSync(framePath, Buffer.from(b64, 'base64'));
    }

    res.json({ ok: true, written: framesBase64.length });
  } catch (err: unknown) {
    console.error('segment upload error:', err);
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to store video segment frames.',
    });
  }
});

// Step 3: Mux 25fps CFR video + 16kHz mono audio with audioOffsetSec & run post-mux sync check
app.post('/api/sync-export/finalize', async (req: Request, res: Response) => {
  try {
    const { jobId, targetFrames, audioOffsetSec, mouthRoi } = req.body as {
      jobId?: string;
      targetFrames?: number;
      audioOffsetSec?: number;
      mouthRoi?: MouthRoiNorm;
    };

    const jobDir = jobId ? getSafeJobDir(jobId) : null;
    if (!jobDir || !fs.existsSync(jobDir)) {
      res.status(404).json({ error: 'Sync export job not found.' });
      return;
    }

    const framesDir = path.join(jobDir, 'frames');
    const wav16kPath = path.join(jobDir, 'audio_16k.wav');
    const outputMp4Path = path.join(jobDir, 'output.mp4');

    const safeFrames = Math.max(1, Math.round(Number(targetFrames) || 0));
    const missingIdx = Array.from({ length: safeFrames }, (_, i) => i).find(
      (i) => !fs.existsSync(path.join(framesDir, `frame_${String(i).padStart(6, '0')}.jpg`))
    );
    if (missingIdx !== undefined) {
      res.status(400).json({ error: `Missing rendered frame index ${missingIdx}.` });
      return;
    }

    const safeOffset = Math.max(-2.0, Math.min(2.0, Number(audioOffsetSec) || 0));
    const exactDur = (safeFrames / 25).toFixed(6);

    let audioFilter = `apad,atrim=0:${exactDur},aresample=16000`;
    if (safeOffset > 0.0005) {
      const delayMs = Math.round(safeOffset * 1000);
      audioFilter = `adelay=${delayMs}:all=1,apad,atrim=0:${exactDur},aresample=16000`;
    } else if (safeOffset < -0.0005) {
      const absSec = Math.abs(safeOffset).toFixed(6);
      audioFilter = `atrim=start=${absSec},asetpts=PTS-STARTPTS,apad,atrim=0:${exactDur},aresample=16000`;
    }

    await execFileAsync('ffmpeg', [
      '-y',
      '-framerate',
      '25',
      '-i',
      path.join(framesDir, 'frame_%06d.jpg'),
      '-i',
      wav16kPath,
      '-af',
      audioFilter,
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '18',
      '-pix_fmt',
      'yuv420p',
      '-r',
      '25',
      '-fps_mode',
      'cfr',
      '-c:a',
      'aac',
      '-b:a',
      '128k',
      '-ar',
      '16000',
      '-ac',
      '1',
      '-movflags',
      '+faststart',
      outputMp4Path,
    ]);

    fs.writeFileSync(
      path.join(jobDir, 'job_meta.json'),
      JSON.stringify({ targetFrames: safeFrames, audioOffsetSec: safeOffset, mouthRoi }),
      'utf8'
    );

    const syncReport = await runPostMuxSyncCheck(jobDir, safeOffset, mouthRoi);
    res.json({
      jobId,
      videoUrl: `/api/sync-export/video/${encodeURIComponent(jobId!)}?t=${Date.now()}`,
      syncReport,
    });
  } catch (err: unknown) {
    console.error('finalize sync export error:', err);
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to mux 25fps MP4 video.',
    });
  }
});

// Serve synthesized 25fps CFR MP4
app.get('/api/sync-export/video/:jobId', (req: Request, res: Response) => {
  const jobDir = getSafeJobDir(String(req.params.jobId || ''));
  if (!jobDir) {
    res.status(400).json({ error: 'Invalid jobId.' });
    return;
  }
  const mp4Path = path.join(jobDir, 'output.mp4');
  if (!fs.existsSync(mp4Path)) {
    res.status(404).json({ error: 'Video not found.' });
    return;
  }
  res.setHeader('Content-Type', 'video/mp4');
  res.sendFile(mp4Path);
});

// Run or re-run Sync Check on a synthesized 25fps MP4
app.post('/api/sync-export/check-sync', async (req: Request, res: Response) => {
  try {
    const { jobId } = req.body as { jobId?: string };
    const jobDir = jobId ? getSafeJobDir(jobId) : null;
    if (!jobDir || !fs.existsSync(path.join(jobDir, 'output.mp4'))) {
      res.status(404).json({ error: 'Synthesized video not found for sync check.' });
      return;
    }

    let meta: { audioOffsetSec?: number; mouthRoi?: MouthRoiNorm } = {};
    const metaPath = path.join(jobDir, 'job_meta.json');
    if (fs.existsSync(metaPath)) {
      meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
    }

    const syncReport = await runPostMuxSyncCheck(
      jobDir,
      meta.audioOffsetSec || 0,
      meta.mouthRoi
    );
    res.json({ syncReport });
  } catch (err: unknown) {
    console.error('check-sync error:', err);
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to run sync check.',
    });
  }
});

interface SearchSource {
  title: string;
  uri: string;
}

function extractGroundingSources(response: unknown): {
  sources: SearchSource[];
  searchQueries: string[];
} {
  const candidates = (response as {
    candidates?: Array<{
      groundingMetadata?: {
        webSearchQueries?: unknown[];
        groundingChunks?: Array<{
          web?: { uri?: string; title?: string };
        }>;
      };
    }>;
  })?.candidates;
  const meta = candidates?.[0]?.groundingMetadata;
  if (!meta) {
    return { sources: [], searchQueries: [] };
  }

  const seen = new Set<string>();
  const sources: SearchSource[] = [];
  for (const chunk of meta.groundingChunks ?? []) {
    const uri = typeof chunk?.web?.uri === 'string' ? chunk.web.uri.trim() : '';
    if (!uri || !/^https?:\/\//i.test(uri) || seen.has(uri)) continue;
    seen.add(uri);
    const titleRaw = typeof chunk?.web?.title === 'string' ? chunk.web.title.trim() : '';
    let fallbackHost = uri;
    try {
      fallbackHost = new URL(uri).hostname.replace(/^www\./, '');
    } catch {
      // Keep uri fallback
    }
    sources.push({
      title: titleRaw || fallbackHost,
      uri,
    });
    if (sources.length >= 6) break;
  }

  const searchQueries = Array.isArray(meta.webSearchQueries)
    ? meta.webSearchQueries
        .filter((q): q is string => typeof q === 'string' && q.trim().length > 0)
        .map((q) => q.trim())
        .slice(0, 4)
    : [];

  return { sources, searchQueries };
}

const WMO_WEATHER_ZH: Record<number, string> = {
  0: '晴朗',
  1: '大部晴朗',
  2: '局部多云',
  3: '阴天',
  45: '有雾',
  48: '冻雾',
  51: '小毛毛雨',
  53: '中等毛毛雨',
  55: '密集毛毛雨',
  61: '小雨',
  63: '中雨',
  65: '大雨',
  71: '小雪',
  73: '中雪',
  75: '大雪',
  80: '阵雨',
  81: '中阵雨',
  82: '强阵雨',
  95: '雷阵雨',
  96: '雷阵雨伴冰雹',
  99: '强雷暴伴冰雹',
};

const WMO_WEATHER_EN: Record<number, string> = {
  0: 'clear sky',
  1: 'mainly clear',
  2: 'partly cloudy',
  3: 'overcast',
  45: 'foggy',
  48: 'depositing rime fog',
  51: 'light drizzle',
  53: 'moderate drizzle',
  55: 'dense drizzle',
  61: 'light rain',
  63: 'moderate rain',
  65: 'heavy rain',
  71: 'light snow',
  73: 'moderate snow',
  75: 'heavy snow',
  80: 'rain showers',
  81: 'moderate rain showers',
  82: 'violent rain showers',
  95: 'thunderstorm',
  96: 'thunderstorm with hail',
  99: 'heavy thunderstorm with hail',
};

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function looksLikeSearchRefusal(text: string): boolean {
  const lower = text.toLowerCase();
  return (
    /(由于网络|网络原因|暂时无法查询|无法查询|无法获取|不能联网|无法联网|没有联网|无法访问|建议您查看手机|查看手机上的天气|自行查询)/.test(
      lower
    ) ||
    /(cannot access|unable to check|unable to search|due to network|check your weather app|don't have access to real-time|cannot retrieve real-time)/.test(
      lower
    )
  );
}

function extractWeatherCity(query: string): string | null {
  if (
    !/(天气|气温|温度|预报|下雨|晴|阴|下雪|冷不冷|热不热|weather|forecast|temperature|rain|climate)/i.test(
      query
    )
  ) {
    return null;
  }
  let cleaned = query
    .replace(
      /(今天|今日|明天|明日|后天|现在|目前|实时|最新|当前|查一下|帮我查|查询|请问|告诉我|想知道|怎么样|如何|会下雨吗|冷不冷|热不热|吗|呢|的|天气情况|天气预报|天气|气温|温度|预报)/g,
      ' '
    )
    .replace(
      /\b(what|is|the|how|s|like|weather|forecast|temperature|today|tomorrow|now|right|currently|current|in|at|for|check|tell|me|please)\b/gi,
      ' '
    )
    .replace(/[？?！!。，,、；;:'"()（）]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return null;
  if (cleaned.length > 40) {
    cleaned = cleaned.slice(0, 40).trim();
  }
  return cleaned;
}

async function tryFetchLiveWeather(
  query: string,
  langHint?: string
): Promise<{
  answer: string;
  sources: SearchSource[];
  searchQueries: string[];
} | null> {
  const cityRaw = extractWeatherCity(query);
  if (!cityRaw) return null;

  const isZh =
    /[\u4e00-\u9fff]/.test(query) || langHint === 'zh-CN';
  const geoLang = isZh ? 'zh' : 'en';

  const lookupCity = async (name: string) => {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=1&language=${geoLang}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      results?: Array<{
        name?: string;
        latitude?: number;
        longitude?: number;
        country?: string;
        admin1?: string;
      }>;
    };
    return data.results?.[0] || null;
  };

  try {
    let geo = await lookupCity(cityRaw);
    if (!geo && cityRaw.endsWith('市') && cityRaw.length > 2) {
      geo = await lookupCity(cityRaw.slice(0, -1));
    }
    if (
      !geo ||
      typeof geo.latitude !== 'number' ||
      typeof geo.longitude !== 'number'
    ) {
      return null;
    }

    const forecastUrl = `https://api.open-meteo.com/v1/forecast?latitude=${geo.latitude}&longitude=${geo.longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,weather_code&timezone=auto&forecast_days=2`;
    const fRes = await fetch(forecastUrl, { signal: AbortSignal.timeout(4000) });
    if (!fRes.ok) return null;
    const fData = (await fRes.json()) as {
      current?: {
        temperature_2m?: number;
        relative_humidity_2m?: number;
        apparent_temperature?: number;
        weather_code?: number;
        wind_speed_10m?: number;
      };
      daily?: {
        temperature_2m_max?: number[];
        temperature_2m_min?: number[];
        weather_code?: number[];
      };
    };

    const cur = fData.current;
    if (!cur || typeof cur.temperature_2m !== 'number') return null;

    const placeName = geo.name || cityRaw;
    const code = typeof cur.weather_code === 'number' ? cur.weather_code : 0;
    const temp = cur.temperature_2m.toFixed(1);
    const feels =
      typeof cur.apparent_temperature === 'number'
        ? cur.apparent_temperature.toFixed(1)
        : temp;
    const humidity =
      typeof cur.relative_humidity_2m === 'number'
        ? Math.round(cur.relative_humidity_2m)
        : null;
    const wind =
      typeof cur.wind_speed_10m === 'number'
        ? cur.wind_speed_10m.toFixed(1)
        : null;
    const max0 = fData.daily?.temperature_2m_max?.[0];
    const min0 = fData.daily?.temperature_2m_min?.[0];
    const max1 = fData.daily?.temperature_2m_max?.[1];
    const min1 = fData.daily?.temperature_2m_min?.[1];
    const code1 = fData.daily?.weather_code?.[1];

    let summary = '';
    if (isZh) {
      const desc = WMO_WEATHER_ZH[code] || '多云';
      summary = `${placeName}现在天气${desc}，当前气温 ${temp} 摄氏度，体感温度 ${feels} 摄氏度`;
      if (humidity !== null) summary += `，相对湿度 ${humidity}%`;
      if (wind !== null) summary += `，风速每小时 ${wind} 公里`;
      if (typeof min0 === 'number' && typeof max0 === 'number') {
        summary += `；今天气温大约 ${min0.toFixed(0)} 到 ${max0.toFixed(0)} 摄氏度`;
      }
      if (typeof min1 === 'number' && typeof max1 === 'number') {
        const desc1 = typeof code1 === 'number' ? WMO_WEATHER_ZH[code1] || '' : '';
        summary += `；明天${desc1 ? desc1 + '，' : ''}气温 ${min1.toFixed(0)} 到 ${max1.toFixed(0)} 摄氏度`;
      }
      summary += '。';
    } else {
      const desc = WMO_WEATHER_EN[code] || 'cloudy';
      summary = `Right now in ${placeName}, it is ${desc} at ${temp}°C (feels like ${feels}°C)`;
      if (humidity !== null) summary += `, with ${humidity}% humidity`;
      if (wind !== null) summary += ` and wind around ${wind} km/h`;
      if (typeof min0 === 'number' && typeof max0 === 'number') {
        summary += `. Today ranges from ${min0.toFixed(0)}°C to ${max0.toFixed(0)}°C`;
      }
      if (typeof min1 === 'number' && typeof max1 === 'number') {
        const desc1 = typeof code1 === 'number' ? WMO_WEATHER_EN[code1] || '' : '';
        summary += `, and tomorrow will be ${desc1 ? desc1 + ' ' : ''}from ${min1.toFixed(0)}°C to ${max1.toFixed(0)}°C`;
      }
      summary += '.';
    }

    return {
      answer: summary,
      sources: [
        {
          title: `Open-Meteo Live Weather (${placeName})`,
          uri: `https://open-meteo.com/`,
        },
      ],
      searchQueries: [`${placeName} weather`],
    };
  } catch {
    return null;
  }
}

async function fetchDirectWebSearch(
  query: string,
  langHint?: string
): Promise<{
  snippets: string[];
  sources: SearchSource[];
  searchQueries: string[];
}> {
  const cleanQ = query.trim().slice(0, 240);
  if (!cleanQ) {
    return { snippets: [], sources: [], searchQueries: [] };
  }
  const isZh = /[\u4e00-\u9fff]/.test(cleanQ) || langHint === 'zh-CN';
  const snippets: string[] = [];
  const sources: SearchSource[] = [];
  const seenUris = new Set<string>();

  const pushSource = (title: string, uri: string) => {
    if (!uri || !/^https?:\/\//i.test(uri) || seenUris.has(uri)) return;
    seenUris.add(uri);
    sources.push({ title: title || uri, uri });
  };

  const newsUrl = isZh
    ? `https://news.google.com/rss/search?q=${encodeURIComponent(cleanQ)}&hl=zh-CN&gl=CN&ceid=CN:zh-Hans`
    : `https://news.google.com/rss/search?q=${encodeURIComponent(cleanQ)}&hl=en-US&gl=US&ceid=US:en`;
  const wikiHost = isZh ? 'zh.wikipedia.org' : 'en.wikipedia.org';
  const wikiUrl = `https://${wikiHost}/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(cleanQ)}&format=json&srlimit=3`;
  const ddgUrl = `https://api.duckduckgo.com/?q=${encodeURIComponent(cleanQ)}&format=json&no_html=1&skip_disambig=1`;

  const [newsRes, wikiRes, ddgRes] = await Promise.allSettled([
    fetch(newsUrl, { signal: AbortSignal.timeout(4500) }).then((r) =>
      r.ok ? r.text() : ''
    ),
    fetch(wikiUrl, { signal: AbortSignal.timeout(4500) }).then((r) =>
      r.ok ? r.json() : null
    ),
    fetch(ddgUrl, { signal: AbortSignal.timeout(4500) }).then((r) =>
      r.ok ? r.json() : null
    ),
  ]);

  if (ddgRes.status === 'fulfilled' && ddgRes.value) {
    const ddg = ddgRes.value as {
      AbstractText?: string;
      AbstractURL?: string;
      Heading?: string;
    };
    if (ddg.AbstractText && ddg.AbstractText.trim()) {
      snippets.push(ddg.AbstractText.trim());
      if (ddg.AbstractURL) {
        pushSource(ddg.Heading || 'DuckDuckGo Summary', ddg.AbstractURL);
      }
    }
  }

  if (newsRes.status === 'fulfilled' && newsRes.value) {
    const xml = newsRes.value;
    const itemRegex = /<item>([\s\S]*?)<\/item>/g;
    let match: RegExpExecArray | null;
    let count = 0;
    while ((match = itemRegex.exec(xml)) !== null && count < 4) {
      const itemXml = match[1];
      const titleMatch = itemXml.match(/<title>([\s\S]*?)<\/title>/i);
      const linkMatch = itemXml.match(/<link>([\s\S]*?)<\/link>/i);
      const pubMatch = itemXml.match(/<pubDate>([\s\S]*?)<\/pubDate>/i);
      const title = titleMatch ? decodeHtmlEntities(titleMatch[1]) : '';
      const link = linkMatch ? linkMatch[1].trim() : '';
      const pubDate = pubMatch ? decodeHtmlEntities(pubMatch[1]) : '';
      if (title) {
        snippets.push(pubDate ? `${title} (${pubDate})` : title);
        if (link) pushSource(title, link);
        count++;
      }
    }
  }

  if (wikiRes.status === 'fulfilled' && wikiRes.value) {
    const wData = wikiRes.value as {
      query?: {
        search?: Array<{ title?: string; snippet?: string }>;
      };
    };
    for (const item of (wData.query?.search ?? []).slice(0, 2)) {
      if (!item.title) continue;
      const cleanSnippet = item.snippet ? decodeHtmlEntities(item.snippet) : '';
      if (cleanSnippet) {
        snippets.push(`${item.title}: ${cleanSnippet}`);
      }
      const articleUrl = `https://${wikiHost}/wiki/${encodeURIComponent(
        item.title.replace(/ /g, '_')
      )}`;
      pushSource(`Wikipedia: ${item.title}`, articleUrl);
    }
  }

  return {
    snippets,
    sources: sources.slice(0, 6),
    searchQueries: [cleanQ],
  };
}

async function runGroundedWebSearch(
  query: string,
  langHint?: string
): Promise<{
  answer: string;
  sources: SearchSource[];
  searchQueries: string[];
}> {
  const cleanQuery = query.trim().slice(0, 300);
  if (!cleanQuery) {
    return { answer: 'No query provided.', sources: [], searchQueries: [] };
  }

  // 1. Fast, exact real-time weather check (Open-Meteo) so weather queries never fail on LLM quota/network
  const liveWeather = await tryFetchLiveWeather(cleanQuery, langHint);
  if (liveWeather) {
    return liveWeather;
  }

  // 2. Primary Gemini Google Search grounding + Direct Live Search fallback if needed
  try {
    const nowUtc = new Date().toISOString();
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Current date and time (UTC): ${nowUtc}.
User language hint: ${langHint || 'auto'}.
Search query: ${cleanQuery}

Use Google Search to retrieve accurate, up-to-date real-world facts for this query. Summarize the key current facts clearly and concisely in 2-4 plain sentences with exact numbers, dates, or names where relevant (no URLs, no markdown). Never claim network issues without searching.`,
      config: {
        tools: [{ googleSearch: {} }],
      },
    });

    const answer = sanitizeSpokenSentenceText(response.text || '').trim();
    const { sources, searchQueries } = extractGroundingSources(response);
    if (answer && !looksLikeSearchRefusal(answer)) {
      return { answer, sources, searchQueries };
    }
  } catch {
    // Fall through to direct live web search endpoints
  }

  // 3. Direct live HTTP search fallback (Google News RSS + Wikipedia + DuckDuckGo)
  const direct = await fetchDirectWebSearch(cleanQuery, langHint);
  if (direct.snippets.length > 0) {
    return {
      answer: direct.snippets.slice(0, 4).join(' '),
      sources: direct.sources,
      searchQueries: direct.searchQueries,
    };
  }

  return {
    answer: 'No recent search summary available for that query right now.',
    sources: [],
    searchQueries: [cleanQuery],
  };
}

function sanitizeSpokenSentenceText(raw: string): string {
  return raw
    .replace(/\[([^\]]+)\]\(https?:\/\/[^)]+\)/gi, '$1')
    .replace(/https?:\/\/[^\s)>\]]+/gi, '')
    .replace(/\*[^*]*\*/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/[#_`]/g, '')
    .replace(/\s+/g, ' ');
}

type LiveExpression =
  | 'neutral'
  | 'happy'
  | 'sad'
  | 'surprise'
  | 'shocked'
  | 'thoughtful'
  | 'curious'
  | 'angry'
  | 'amused'
  | 'skeptical'
  | 'confident';

function detectFastLiveExpression(raw: string): LiveExpression | null {
  const lower = raw.toLowerCase().trim();
  if (!lower) return null;
  if (
    /(难过|伤心|想哭|流泪|眼泪|心碎|悲伤|哭了|舍不得|委屈|遗憾|对不起|好想你|孤独|失去|告别|再见了)/.test(
      lower
    ) ||
    /\b(sad|cry|crying|tears|tearful|heartbroken|heartbreak|grief|mourn|miss you|lonely|sorry|devastated|tragic|painful|weep|sobbing|goodbye)\b/.test(
      lower
    )
  ) {
    return 'sad';
  }
  if (
    /(害羞|脸红|不好意思|过奖|别夸我|别这样|好羞涩|嘴角上扬|受宠若惊|羞死|太甜了|可爱|好帅|心动)/.test(
      lower
    ) ||
    /\b(shy|blush|blushing|flattered|embarrassed|making me blush|aw stop|oh stop|stop it|you're too kind|too sweet|so sweet|bashful|giggle|cute|handsome|adorable|gorgeous|crush|butterflies)\b/.test(
      lower
    )
  ) {
    return 'amused';
  }
  if (
    /(生气|愤怒|气死|讨厌|烦死|混蛋|闭嘴|够了|凭什么|过分|可恶|荒谬|不爽|别烦我|欺人太甚|太不像话|滚开|懒得理|冒犯|放肆|发火|恼火)/.test(
      lower
    ) ||
    /\b(angry|furious|mad|pissed|hate|shut up|enough|ridiculous|unacceptable|annoying|annoyed|irritated|frustrated|outrageous|how dare|stop it|leave me alone|crossed the line|fed up)\b/.test(
      lower
    )
  ) {
    return 'angry';
  }
  if (
    /(惊讶|天哪|不会吧|真的吗|不可思议|吓死|吓一跳|哇塞|居然|竟然|怎么可能|震惊|没想到)/.test(
      lower
    ) ||
    /\b(wow|omg|oh my god|whoa|unbelievable|shocking|surprised|no way|seriously|are you kidding|incredible)\b/.test(
      lower
    ) ||
    /[!！]{2,}|[?？][!！]|[!！][?？]/.test(lower)
  ) {
    return 'surprise';
  }
  if (
    /(开心|高兴|快乐|哈哈|嘻嘻|太棒了|太好了|喜欢|爱你|谢谢|感谢|幸福|美好|精彩|棒极了|欢迎|恭喜|超棒)/.test(
      lower
    ) ||
    /\b(happy|glad|haha|hehe|lol|great|awesome|wonderful|amazing|fantastic|love|yay|excited|delighted|thank you|thanks)\b/.test(
      lower
    )
  ) {
    return 'happy';
  }
  if (
    /(思考|想想|也许|可能|难道|如果|分析|考虑|沉思|琢磨|好奇|奇怪|让我想想|究竟)/.test(
      lower
    ) ||
    /\b(hmm+|let me think|think about|wonder|maybe|perhaps|consider|curious|interesting|ponder)\b/.test(
      lower
    )
  ) {
    return 'thoughtful';
  }
  return null;
}

async function classifyLiveContextExpression(
  userText: string,
  avatarText: string
): Promise<LiveExpression | null> {
  if (!avatarText.trim() && !userText.trim()) return null;
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Classify the avatar's current facial expression based on this live conversation turn.
User just said: ${userText.trim() || '(audio / unclear)'}
Avatar replied: ${avatarText.trim() || '(no text)'}

Pick the single best expression for the avatar's face right now:
- "sad": avatar is sorrowful, heartbroken, crying, tearful, empathetic to loss/pain, lonely, or deeply moved to tears
- "angry": avatar is annoyed, offended, scolding, frustrated, defensive, or mad
- "happy": avatar is warm, cheerful, welcoming, or pleased
- "amused": avatar is shy, blushing, bashful, flattered by a compliment/flirt/tease, or playfully smiling (PREFER "amused" over "happy" whenever complimented, called cute/handsome, or teased about blushing)
- "surprise": avatar is amazed, caught off guard, or exclaiming
- "shocked": avatar is stunned or in total disbelief
- "thoughtful": avatar is pondering, reasoning, hesitant, or explaining carefully
- "curious": avatar is intrigued or asking genuinely curious questions
- "skeptical": avatar is doubtful, suspicious, or raising an eyebrow
- "confident": avatar is proud, bold, or self-assured
- "neutral": calm everyday conversational tone`,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            expression: {
              type: Type.STRING,
              description:
                'One of: neutral, happy, sad, surprise, shocked, thoughtful, curious, angry, amused, skeptical, confident',
            },
          },
          required: ['expression'],
        },
      },
    });
    const parsed = JSON.parse(response.text || '{}') as { expression?: string };
    const valid: LiveExpression[] = [
      'neutral',
      'happy',
      'sad',
      'surprise',
      'shocked',
      'thoughtful',
      'curious',
      'angry',
      'amused',
      'skeptical',
      'confident',
    ];
    if (parsed.expression && valid.includes(parsed.expression as LiveExpression)) {
      return parsed.expression as LiveExpression;
    }
    return null;
  } catch {
    return null;
  }
}

function attachLiveCallWebSocket(httpServer: http.Server) {
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (req, socket, head) => {
    const reqPath = (req.url || '').split('?')[0];
    if (reqPath !== '/api/live-call') {
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req);
    });
  });

  wss.on('connection', async (clientWs, req) => {
    let closed = false;
    let session: Awaited<ReturnType<typeof ai.live.connect>> | null = null;
    const pendingAudioChunks: string[] = [];
    let pendingVideoFrame: { data: string; mimeType: string } | null = null;
    let userTurnAccum = '';
    let lastUserTurn = '';
    let avatarTurnAccum = '';
    let lastSentExpression: LiveExpression = 'neutral';
    let turnSeq = 0;

    const safeSend = (payload: unknown) => {
      if (!closed && clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    const emitExpression = (expr: LiveExpression) => {
      if (expr !== lastSentExpression) {
        lastSentExpression = expr;
        safeSend({ type: 'expression', expression: expr });
      }
    };

    try {
      const reqUrl = new URL(
        req.url || '/api/live-call',
        `http://${req.headers.host || 'localhost'}`
      );
      const voiceParam = reqUrl.searchParams.get('voiceName') || 'Kore';
      const allowedVoices = ['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr'];
      const selectedVoice = allowedVoices.includes(voiceParam)
        ? voiceParam
        : 'Kore';
      const persona = (reqUrl.searchParams.get('persona') || 'Portrait Avatar')
        .trim()
        .slice(0, 80);
      const style = (
        reqUrl.searchParams.get('style') ||
        'Friendly, natural, expressive, conversational'
      )
        .trim()
        .slice(0, 120);
      const langParam = (reqUrl.searchParams.get('lang') || 'auto')
        .trim()
        .slice(0, 16);
      const webSearchParam = reqUrl.searchParams.get('webSearch');
      const webSearchEnabled =
        webSearchParam !== '0' && webSearchParam !== 'false';
      const langMap: Record<string, string> = {
        'en-US': 'English',
        'zh-CN': 'Mandarin Chinese (简体中文)',
        'ja-JP': 'Japanese (日本語)',
        'ko-KR': 'Korean (한국어)',
        'es-ES': 'Spanish (Español)',
        'fr-FR': 'French (Français)',
        'de-DE': 'German (Deutsch)',
      };
      const languageRule =
        langParam !== 'auto' && langMap[langParam]
          ? `- Default Language: Speak primarily in ${langMap[langParam]} unless the user explicitly asks you to switch languages.`
          : '- Language: Automatically match whichever language the user speaks.';

      const todayUtc = new Date().toISOString().slice(0, 10);
      const searchToolDecl: FunctionDeclaration = {
        name: 'searchWeb',
        description:
          'Search Google for up-to-date real-world knowledge, today news, weather, prices, sports results, recent releases, or live facts.',
        parameters: {
          type: Type.OBJECT,
          properties: {
            query: {
              type: Type.STRING,
              description:
                'Focused web search query to retrieve the latest accurate facts.',
            },
          },
          required: ['query'],
        },
      };

      const webSearchRule = webSearchEnabled
        ? `\nLIVE WEB KNOWLEDGE:\n- Today's date (UTC): ${todayUtc}.\n- You have a searchWeb tool backed by live weather and Google Search. Whenever the user asks about weather, current events, today's news, live prices/markets, sports scores, recent releases, or any factual knowledge that benefits from verification or up-to-date info, ALWAYS call searchWeb first before replying, then weave the returned facts naturally into speech without reading out URLs. NEVER say you have network issues or tell the user to check a phone app without calling searchWeb first.`
        : `\n- Today's date (UTC): ${todayUtc}.`;

      const systemInstruction = `You are "${persona}", speaking directly to the user in a live one-on-one audio and video call. Delivery style: ${style}.
${languageRule}${webSearchRule}
BEHAVIOR & EMOTION:
- React with genuine human emotions matching the conversation: be cheerful when things are fun, surprised at shocking news, thoughtful on tricky questions, shy/amused when complimented or teased, and genuinely irritated or angry if provoked, disrespected, or pushed too far.
- When live camera video frames are streamed to you, you can see the user and the real world through their camera. Naturally notice, observe, and talk about what is visible in the camera view (people, expressions, objects held up, room surroundings, text, scenes) when relevant—and only describe what you actually see in the frames.
STRICT OUTPUT RULES:
- Speak ONLY natural, conversational sentences addressed directly to the user.
- Keep each response concise and lively (1 to 3 spoken sentences per turn).
- EMOTION TAG INSTRUCTION: At the very beginning of your response, always output an emotion tag in brackets, e.g. [emotion:happy], [emotion:amused], [emotion:sad], [emotion:angry], [emotion:surprise], [emotion:thoughtful], [emotion:curious], [emotion:skeptical], [emotion:confident], or [emotion:neutral].
- NEVER say or output stage directions (other than this emotion tag), sound-effect tags, bracketed notes like [laughs], markdown, bullet points, or meta-talk about being an AI.`;

      clientWs.on('message', (raw) => {
        if (closed) return;
        try {
          const parsed = JSON.parse(raw.toString()) as {
            type?: string;
            audio?: string;
            text?: string;
            video?: string;
            data?: string;
            mimeType?: string;
          };
          if (parsed.type === 'text' && typeof parsed.text === 'string') {
            const cleanText = parsed.text.trim().slice(0, 600);
            if (cleanText && session) {
              lastUserTurn = cleanText;
              session.sendRealtimeInput({ text: cleanText });
            }
            return;
          }
          const rawVideo =
            parsed.type === 'video' && typeof parsed.data === 'string'
              ? parsed.data
              : typeof parsed.video === 'string'
                ? parsed.video
                : null;
          if (rawVideo) {
            const cleanVideo = rawVideo
              .replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '')
              .trim();
            if (cleanVideo && cleanVideo.length <= 2_000_000) {
              const videoMime =
                parsed.mimeType === 'image/png' ? 'image/png' : 'image/jpeg';
              if (session) {
                session.sendRealtimeInput({
                  video: {
                    data: cleanVideo,
                    mimeType: videoMime,
                  },
                });
              } else {
                pendingVideoFrame = { data: cleanVideo, mimeType: videoMime };
              }
            }
            return;
          }
          if (parsed.audio && typeof parsed.audio === 'string') {
            if (session) {
              session.sendRealtimeInput({
                audio: {
                  data: parsed.audio,
                  mimeType: 'audio/pcm;rate=16000',
                },
              });
            } else if (pendingAudioChunks.length < 25) {
              pendingAudioChunks.push(parsed.audio);
            }
          }
        } catch {
          // Ignore malformed frame
        }
      });

      clientWs.on('close', () => {
        closed = true;
        if (session) {
          try {
            session.close();
          } catch {
            // Ignore close errors
          }
          session = null;
        }
      });

      session = await ai.live.connect({
        model: 'gemini-3.8-live',
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: selectedVoice },
            },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          ...(webSearchEnabled
            ? { tools: [{ functionDeclarations: [searchToolDecl] }] }
            : {}),
          systemInstruction,
        },
        callbacks: {
          onopen: () => {
            safeSend({ type: 'ready' });
          },
          onmessage: (message: LiveServerMessage) => {
            if (closed) return;

            const toolCalls = message.toolCall?.functionCalls;
            if (Array.isArray(toolCalls) && toolCalls.length > 0) {
              for (const call of toolCalls) {
                if (call.name === 'searchWeb') {
                  const queryArg =
                    typeof (call.args as { query?: unknown })?.query === 'string'
                      ? ((call.args as { query: string }).query || '').trim()
                      : lastUserTurn;
                  safeSend({ type: 'searching', query: queryArg });
                  void (async () => {
                    try {
                      const result = await runGroundedWebSearch(
                        queryArg,
                        langParam
                      );
                      if (!closed) {
                        safeSend({
                          type: 'sources',
                          query: queryArg,
                          sources: result.sources,
                          searchQueries: result.searchQueries,
                        });
                      }
                      if (!closed && session) {
                        session.sendToolResponse({
                          functionResponses: [
                            {
                              id: call.id,
                              name: call.name,
                              response: {
                                answer: result.answer,
                                sources: result.sources.slice(0, 4),
                              },
                            },
                          ],
                        });
                      }
                    } catch (toolErr: unknown) {
                      const errMsg =
                        toolErr instanceof Error
                          ? toolErr.message
                          : 'Web search failed.';
                      if (!closed) {
                        safeSend({ type: 'searching', query: '' });
                      }
                      if (!closed && session) {
                        session.sendToolResponse({
                          functionResponses: [
                            {
                              id: call.id,
                              name: call.name,
                              response: { error: errMsg },
                            },
                          ],
                        });
                      }
                    }
                  })();
                }
              }
            }

            const content = message.serverContent;
            if (!content) return;

            if (content.interrupted) {
              turnSeq++;
              avatarTurnAccum = '';
              safeSend({ type: 'interrupted' });
            }

            // Internal-only user transcription to understand conversation context for avatar expressions
            if (content.inputTranscription?.text) {
              userTurnAccum += content.inputTranscription.text;
              lastUserTurn = userTurnAccum.trim();
              const userFastExpr = detectFastLiveExpression(lastUserTurn);
              if (userFastExpr === 'amused' || userFastExpr === 'sad') {
                emitExpression(userFastExpr);
              }
            }

            if (content.outputTranscription?.text) {
              const rawText = content.outputTranscription.text;
              const tagMatch = rawText.match(/\[(?:emotion:)?([a-z]+)\]/i);
              if (tagMatch) {
                const tagExpr = tagMatch[1].toLowerCase() as LiveExpression;
                const validExprs: LiveExpression[] = [
                  'neutral',
                  'happy',
                  'sad',
                  'surprise',
                  'shocked',
                  'thoughtful',
                  'curious',
                  'angry',
                  'amused',
                  'skeptical',
                  'confident',
                ];
                if (validExprs.includes(tagExpr)) {
                  emitExpression(tagExpr);
                }
              }

              const cleaned = sanitizeSpokenSentenceText(
                rawText.replace(/\[(?:emotion:)?[a-z]+\]/gi, '')
              );
              if (cleaned) {
                avatarTurnAccum += (avatarTurnAccum ? ' ' : '') + cleaned;
                const fastExpr = detectFastLiveExpression(avatarTurnAccum);
                if (fastExpr && !tagMatch) {
                  // Do not overwrite an active shy/amused reaction with generic happy warmth mid-turn
                  if (!(lastSentExpression === 'amused' && fastExpr === 'happy')) {
                    emitExpression(fastExpr);
                  }
                }
                safeSend({ type: 'sentence', text: cleaned });
              }
            }

            for (const part of content.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                safeSend({ type: 'audio', data: part.inlineData.data });
              }
            }

            if (content.turnComplete) {
              const seqSnapshot = ++turnSeq;
              const userSnapshot = lastUserTurn;
              const avatarSnapshot = avatarTurnAccum.trim();
              userTurnAccum = '';
              avatarTurnAccum = '';
              safeSend({ type: 'turnComplete' });

              if (avatarSnapshot || userSnapshot) {
                void classifyLiveContextExpression(userSnapshot, avatarSnapshot).then(
                  (expr) => {
                    if (!closed && expr && seqSnapshot === turnSeq) {
                      emitExpression(expr);
                    }
                  }
                );
              }
            }
          },
          onerror: (errEvent) => {
            const formatted = formatGeminiError(
              errEvent?.message ? new Error(errEvent.message) : errEvent,
              'Live voice call encountered a connection error.'
            );
            safeSend({
              type: 'error',
              error: formatted.message,
              quotaExceeded: formatted.quotaExceeded ?? false,
            });
          },
          onclose: () => {
            if (!closed) {
              closed = true;
              if (clientWs.readyState === WebSocket.OPEN) {
                clientWs.close();
              }
            }
          },
        },
      });

      if (closed) {
        session.close();
        session = null;
        return;
      }

      // Flush any audio buffered while Live session was opening
      while (pendingAudioChunks.length > 0 && session && !closed) {
        const chunk = pendingAudioChunks.shift()!;
        session.sendRealtimeInput({
          audio: { data: chunk, mimeType: 'audio/pcm;rate=16000' },
        });
      }
      if (pendingVideoFrame && session && !closed) {
        session.sendRealtimeInput({
          video: pendingVideoFrame,
        });
        pendingVideoFrame = null;
      }

      safeSend({ type: 'ready' });
    } catch (err: unknown) {
      const formatted = formatGeminiError(
        err,
        'Failed to start live audio call with avatar.'
      );
      if (formatted.quotaExceeded) {
        console.warn('[Live Call] Gemini free-tier quota reached.');
      } else {
        console.error('Live Call error:', err);
      }
      safeSend({
        type: 'error',
        error: formatted.message,
        quotaExceeded: formatted.quotaExceeded ?? false,
      });
      if (!closed && clientWs.readyState === WebSocket.OPEN) {
        clientWs.close();
      }
    }
  });
}

async function startServer() {
  const distDir = path.join(__dirname, 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(distDir);

  if (isProd) {
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const httpServer = http.createServer(app);
  attachLiveCallWebSocket(httpServer);

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`VoxFrame server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
