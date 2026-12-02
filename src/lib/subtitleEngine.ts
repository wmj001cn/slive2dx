import type { PrecomputedAudioTimeline } from './audioFeatures';

export interface SubtitleCue {
  startSec: number;
  endSec: number;
  text: string;
}

export interface SubtitleSchedule {
  durationSec: number;
  cues: SubtitleCue[];
  sourceText: string;
}

export type SubtitleStyle = 'classic' | 'cinema' | 'minimal';

function isCjkChar(ch: string): boolean {
  const code = ch.charCodeAt(0);
  return (
    (code >= 0x4e00 && code <= 0x9fff) ||
    (code >= 0x3400 && code <= 0x4dbf) ||
    (code >= 0x3040 && code <= 0x30ff) ||
    (code >= 0xac00 && code <= 0xd7af)
  );
}

/** Measures visual/spoken width weight (~1 for CJK char, ~0.55 for Latin char). */
function displayWeight(str: string): number {
  let w = 0;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (isCjkChar(ch)) {
      w += 1.05;
    } else if (/[\s]/.test(ch)) {
      w += 0.3;
    } else {
      w += 0.56;
    }
  }
  return w;
}

/** Splits a long segment cleanly at punctuation or spaces into <= maxWeight chunks. */
function splitLongPhrase(phrase: string, maxWeight = 22): string[] {
  const trimmed = phrase.trim();
  if (!trimmed) return [];
  if (displayWeight(trimmed) <= maxWeight) return [trimmed];

  // First split by secondary clause punctuation while keeping punctuation attached
  const clauseParts = trimmed
    .split(/(?<=[，,、：:；;—–])\s*/)
    .map((p) => p.trim())
    .filter(Boolean);

  const mergedClauses: string[] = [];
  for (const part of clauseParts) {
    if (
      mergedClauses.length > 0 &&
      displayWeight(mergedClauses[mergedClauses.length - 1] + part) <= maxWeight
    ) {
      const prev = mergedClauses[mergedClauses.length - 1];
      const joiner = /[\u4e00-\u9fff\u3040-\u30ff]$/.test(prev) ? '' : ' ';
      mergedClauses[mergedClauses.length - 1] = `${prev}${joiner}${part}`.trim();
    } else {
      mergedClauses.push(part);
    }
  }

  const finalChunks: string[] = [];
  for (const seg of mergedClauses) {
    if (displayWeight(seg) <= maxWeight) {
      finalChunks.push(seg);
      continue;
    }

    // Sub-split overly long segments by space words (Latin) or balanced character count (CJK)
    const hasSpaces = /\s/.test(seg) && displayWeight(seg.replace(/\s+/g, '')) < seg.length * 0.85;
    if (hasSpaces) {
      const words = seg.split(/\s+/).filter(Boolean);
      let current = '';
      for (const word of words) {
        const candidate = current ? `${current} ${word}` : word;
        if (current && displayWeight(candidate) > maxWeight) {
          finalChunks.push(current);
          current = word;
        } else {
          current = candidate;
        }
      }
      if (current) finalChunks.push(current);
    } else {
      // CJK / continuous script: balanced split near target weight
      const totalW = displayWeight(seg);
      const numParts = Math.max(2, Math.ceil(totalW / maxWeight));
      const targetW = totalW / numParts;
      let current = '';
      let currentW = 0;
      for (let i = 0; i < seg.length; i++) {
        const ch = seg[i];
        const chW = isCjkChar(ch) ? 1.05 : 0.56;
        if (current && currentW + chW > targetW * 1.12 && finalChunks.length < numParts * 2) {
          finalChunks.push(current.trim());
          current = ch;
          currentW = chW;
        } else {
          current += ch;
          currentW += chW;
        }
      }
      if (current.trim()) finalChunks.push(current.trim());
    }
  }

  return finalChunks;
}

/** Splits spoken text into natural, readable 1-2 line subtitle segments. */
export function splitTextIntoSubtitleSegments(text: string): string[] {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) return [];

  // Primary sentence boundaries
  const rawSentences = normalized
    .split(/(?<=[。！？!?；;\n])\s*/)
    .map((s) => s.trim())
    .filter(Boolean);

  const segments: string[] = [];
  for (const sentence of rawSentences) {
    const subParts = splitLongPhrase(sentence, 22);
    for (const p of subParts) {
      if (p) segments.push(p);
    }
  }
  return segments;
}

/** Computes spoken timing weight for proportional subtitle duration allocation. */
function spokenWeight(segment: string): number {
  let w = 0;
  for (let i = 0; i < segment.length; i++) {
    const ch = segment[i];
    if (isCjkChar(ch)) w += 1.45;
    else if (/[。！？!?]/.test(ch)) w += 1.8;
    else if (/[，,、；;：:]/.test(ch)) w += 0.9;
    else if (/[A-Za-z0-9]/.test(ch)) w += 0.55;
    else if (/\s/.test(ch)) w += 0.12;
  }
  return Math.max(1.5, w);
}

/**
 * Finds the active speech span [startSec, endSec] inside an PrecomputedAudioTimeline
 * and returns a helper that nudges cue boundaries to nearby quiet valleys.
 */
function alignToTimelineValleys(
  timeline: PrecomputedAudioTimeline,
  cues: SubtitleCue[]
): SubtitleCue[] {
  if (!timeline || timeline.frames.length < 4 || cues.length === 0) {
    return cues;
  }

  const frames = timeline.frames;
  const fps = timeline.fps || 120;
  let firstActiveIdx = -1;
  let lastActiveIdx = -1;
  for (let i = 0; i < frames.length; i++) {
    if (frames[i].openness > 0.045) {
      if (firstActiveIdx < 0) firstActiveIdx = i;
      lastActiveIdx = i;
    }
  }

  const speechStartSec =
    firstActiveIdx >= 0 ? Math.max(0, firstActiveIdx / fps - 0.08) : 0;
  const speechEndSec =
    lastActiveIdx > firstActiveIdx
      ? Math.min(timeline.duration, lastActiveIdx / fps + 0.16)
      : timeline.duration;

  if (speechEndSec - speechStartSec < 0.35) {
    return cues;
  }

  const origStart = cues[0].startSec;
  const origEnd = cues[cues.length - 1].endSec;
  const origSpan = Math.max(0.1, origEnd - origStart);
  const activeSpan = speechEndSec - speechStartSec;

  const remapped = cues.map((c) => ({
    startSec: speechStartSec + ((c.startSec - origStart) / origSpan) * activeSpan,
    endSec: speechStartSec + ((c.endSec - origStart) / origSpan) * activeSpan,
    text: c.text,
  }));

  // Snap internal boundaries within +-0.26s to local openness minima (breath/pause gaps)
  const searchRadiusFrames = Math.round(0.26 * fps);
  for (let i = 0; i < remapped.length - 1; i++) {
    const boundarySec = remapped[i].endSec;
    const centerIdx = Math.round(boundarySec * fps);
    const lo = Math.max(
      Math.round((remapped[i].startSec + 0.28) * fps),
      centerIdx - searchRadiusFrames
    );
    const hi = Math.min(
      Math.round((remapped[i + 1].endSec - 0.28) * fps),
      centerIdx + searchRadiusFrames
    );
    if (hi > lo) {
      let bestIdx = centerIdx;
      let minVal = Infinity;
      for (let f = lo; f <= hi && f < frames.length; f++) {
        if (f < 0) continue;
        // Prefer actual quiet pauses close to the estimated boundary
        const distPenalty = (Math.abs(f - centerIdx) / searchRadiusFrames) * 0.04;
        const score = frames[f].openness + distPenalty;
        if (score < minVal) {
          minVal = score;
          bestIdx = f;
        }
      }
      const snappedSec = bestIdx / fps;
      remapped[i].endSec = snappedSec;
      remapped[i + 1].startSec = snappedSec;
    }
  }

  return remapped;
}

/** Builds a timed SubtitleSchedule from plain script text and audio duration. */
export function buildSubtitleScheduleFromText(
  text: string,
  durationSec: number,
  timeline?: PrecomputedAudioTimeline
): SubtitleSchedule {
  const clean = text.replace(/\s+/g, ' ').trim();
  const safeDur = Math.max(0.25, durationSec || 1);
  if (!clean) {
    return { durationSec: safeDur, cues: [], sourceText: '' };
  }

  const segments = splitTextIntoSubtitleSegments(clean);
  if (segments.length === 0) {
    return {
      durationSec: safeDur,
      cues: [{ startSec: 0, endSec: safeDur, text: clean }],
      sourceText: clean,
    };
  }

  const weights = segments.map((s) => spokenWeight(s));
  const totalWeight = weights.reduce((a, b) => a + b, 0) || 1;
  let cursor = 0;
  let cues: SubtitleCue[] = segments.map((seg, idx) => {
    const dur = (weights[idx] / totalWeight) * safeDur;
    const startSec = cursor;
    const endSec = idx === segments.length - 1 ? safeDur : cursor + dur;
    cursor = endSec;
    return { startSec, endSec, text: seg };
  });

  if (timeline) {
    cues = alignToTimelineValleys(timeline, cues);
  }

  return {
    durationSec: safeDur,
    cues,
    sourceText: clean,
  };
}

/** Builds a SubtitleSchedule from AI-transcribed timestamped cues. */
export function buildSubtitleScheduleFromCues(
  rawCues: SubtitleCue[],
  durationSec: number
): SubtitleSchedule {
  const safeDur = Math.max(0.25, durationSec || 1);
  const cleaned: SubtitleCue[] = [];

  for (const cue of rawCues) {
    const txt = (cue.text || '').replace(/\s+/g, ' ').trim();
    if (!txt) continue;
    const startSec = Math.max(0, Math.min(safeDur - 0.1, Number(cue.startSec) || 0));
    const endSec = Math.max(startSec + 0.15, Math.min(safeDur, Number(cue.endSec) || startSec + 1.5));

    // If an AI-transcribed cue is overly long, split it cleanly into sub-cues
    const parts = splitTextIntoSubtitleSegments(txt);
    if (parts.length <= 1) {
      cleaned.push({ startSec, endSec, text: txt });
    } else {
      const span = endSec - startSec;
      const weights = parts.map((p) => spokenWeight(p));
      const totalW = weights.reduce((a, b) => a + b, 0) || 1;
      let cursor = startSec;
      for (let i = 0; i < parts.length; i++) {
        const segDur = (weights[i] / totalW) * span;
        const segEnd = i === parts.length - 1 ? endSec : cursor + segDur;
        cleaned.push({ startSec: cursor, endSec: segEnd, text: parts[i] });
        cursor = segEnd;
      }
    }
  }

  // Ensure monotonic non-overlapping times
  cleaned.sort((a, b) => a.startSec - b.startSec);
  for (let i = 0; i < cleaned.length - 1; i++) {
    if (cleaned[i].endSec > cleaned[i + 1].startSec) {
      const mid = (cleaned[i].endSec + cleaned[i + 1].startSec) * 0.5;
      cleaned[i].endSec = Math.max(cleaned[i].startSec + 0.1, mid);
      cleaned[i + 1].startSec = Math.min(cleaned[i + 1].endSec - 0.1, cleaned[i].endSec);
    }
  }

  return {
    durationSec: safeDur,
    cues: cleaned,
    sourceText: cleaned.map((c) => c.text).join(' '),
  };
}

/** Samples the active subtitle phrase at `elapsedSec`. */
export function sampleSubtitleAt(
  schedule: SubtitleSchedule | null | undefined,
  elapsedSec: number
): string {
  if (!schedule || schedule.cues.length === 0) return '';
  if (elapsedSec < -0.05 || elapsedSec > schedule.durationSec + 0.25) return '';

  const t = Math.max(0, elapsedSec);
  for (let i = 0; i < schedule.cues.length; i++) {
    const c = schedule.cues[i];
    if (t >= c.startSec - 0.04 && t <= c.endSec + 0.04) {
      return c.text;
    }
  }
  return '';
}

/**
 * Formats streaming Live Call or Live Mic text into a crisp, readable 1-2 line
 * active subtitle window without dumping paragraphs over the portrait.
 */
export function formatLiveSubtitleWindow(rawText: string): string {
  const clean = rawText.replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  if (displayWeight(clean) <= 24) return clean;

  // Prefer the latest sentence(s) that fit cleanly inside ~24 display weight units
  const parts = splitTextIntoSubtitleSegments(clean);
  if (parts.length === 0) return clean;

  let chosen = parts[parts.length - 1];
  if (parts.length >= 2) {
    const candidate = `${parts[parts.length - 2]} ${chosen}`.trim();
    if (displayWeight(candidate) <= 24) {
      chosen = candidate;
    }
  }
  return chosen;
}

function formatSrtTimestamp(sec: number): string {
  const clamped = Math.max(0, sec);
  const totalMs = Math.round(clamped * 1000);
  const ms = totalMs % 1000;
  const totalSec = Math.floor(totalMs / 1000);
  const s = totalSec % 60;
  const totalMin = Math.floor(totalSec / 60);
  const m = totalMin % 60;
  const h = Math.floor(totalMin / 60);
  const pad2 = (n: number) => String(n).padStart(2, '0');
  const pad3 = (n: number) => String(n).padStart(3, '0');
  return `${pad2(h)}:${pad2(m)}:${pad2(s)},${pad3(ms)}`;
}

/** Converts a SubtitleSchedule into standard .srt subtitle text. */
export function buildSrtFromSchedule(schedule: SubtitleSchedule): string {
  if (!schedule || schedule.cues.length === 0) return '';
  return schedule.cues
    .map(
      (cue, idx) =>
        `${idx + 1}\n${formatSrtTimestamp(cue.startSec)} --> ${formatSrtTimestamp(cue.endSec)}\n${cue.text}`
    )
    .join('\n\n');
}

/** Wraps text into at most 2 visually balanced lines inside `maxLineWidthPx`. */
function wrapCanvasLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxLineWidthPx: number
): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  if (ctx.measureText(clean).width <= maxLineWidthPx) {
    return [clean];
  }

  // Try balanced 2-line split at natural space or CJK boundary
  const hasSpaces = /\s/.test(clean) && clean.split(/\s+/).length >= 2;
  if (hasSpaces) {
    const words = clean.split(/\s+/);
    let bestSplit = Math.ceil(words.length / 2);
    let bestDiff = Infinity;
    for (let i = 1; i < words.length; i++) {
      const l1 = words.slice(0, i).join(' ');
      const l2 = words.slice(i).join(' ');
      const w1 = ctx.measureText(l1).width;
      const w2 = ctx.measureText(l2).width;
      const overflow =
        Math.max(0, w1 - maxLineWidthPx) + Math.max(0, w2 - maxLineWidthPx);
      const diff = Math.abs(w1 - w2) + overflow * 4;
      if (diff < bestDiff) {
        bestDiff = diff;
        bestSplit = i;
      }
    }
    return [words.slice(0, bestSplit).join(' '), words.slice(bestSplit).join(' ')];
  }

  // CJK / no-space text: balance character widths evenly across 2 lines
  let bestIdx = Math.ceil(clean.length / 2);
  let bestDiff = Infinity;
  for (let i = 1; i < clean.length; i++) {
    // Avoid starting line 2 with trailing punctuation
    if (/^[，。！？、；：,.\-!?;:]/.test(clean[i])) continue;
    const w1 = ctx.measureText(clean.slice(0, i)).width;
    const w2 = ctx.measureText(clean.slice(i)).width;
    const overflow =
      Math.max(0, w1 - maxLineWidthPx) + Math.max(0, w2 - maxLineWidthPx);
    const diff = Math.abs(w1 - w2) + overflow * 4;
    if (diff < bestDiff) {
      bestDiff = diff;
      bestIdx = i;
    }
  }
  return [clean.slice(0, bestIdx).trim(), clean.slice(bestIdx).trim()].filter(Boolean);
}

/**
 * Renders crisp, broadcast-grade subtitles directly onto the output canvas so
 * Live Preview, Pop-Out PiP, Record Clip, and 25fps MP4 Export all include captions.
 */
export function drawCanvasSubtitles(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  text: string,
  style: SubtitleStyle = 'classic',
  bottomMarginPx = 46
): void {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return;

  ctx.save();

  const baseFontPx = Math.max(18, Math.round(height * 0.032));
  const maxBoxWidth = width * 0.86;
  let fontPx = baseFontPx;
  ctx.font = `600 ${fontPx}px "PingFang SC", "Microsoft YaHei", "Hiragino Sans GB", "Inter", system-ui, -apple-system, sans-serif`;

  let lines = wrapCanvasLines(ctx, clean, maxBoxWidth - 36);
  // Shrink slightly if even 2 lines remain wider than maxBoxWidth
  while (
    fontPx > 14 &&
    lines.some((l) => ctx.measureText(l).width > maxBoxWidth - 28)
  ) {
    fontPx -= 1;
    ctx.font = `600 ${fontPx}px "PingFang SC", "Microsoft YaHei", "Hiragino Sans GB", "Inter", system-ui, -apple-system, sans-serif`;
    lines = wrapCanvasLines(ctx, clean, maxBoxWidth - 28);
  }

  const lineHeight = Math.round(fontPx * 1.38);
  const maxLineW = lines.reduce(
    (acc, l) => Math.max(acc, ctx.measureText(l).width),
    0
  );
  const padX = style === 'cinema' ? 12 : 18;
  const padY = style === 'cinema' ? 6 : 9;
  const boxW = Math.min(width * 0.92, maxLineW + padX * 2);
  const boxH = lines.length * lineHeight + padY * 2 - (lineHeight - fontPx) * 0.35;
  const boxX = (width - boxW) * 0.5;
  const boxY = height - bottomMarginPx - boxH;
  const centerX = width * 0.5;

  if (style === 'classic') {
    const r = Math.min(12, boxH * 0.32);
    ctx.fillStyle = 'rgba(10, 14, 24, 0.78)';
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, boxW, boxH, r);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1;
    ctx.stroke();
  } else if (style === 'minimal') {
    const r = Math.min(10, boxH * 0.28);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.56)';
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, boxW, boxH, r);
    ctx.fill();
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let i = 0; i < lines.length; i++) {
    const lineY = boxY + padY + lineHeight * (i + 0.5) - (lineHeight - fontPx) * 0.16;

    if (style === 'cinema') {
      // Soft dark outline + deep shadow for film-style legibility without background box
      ctx.lineJoin = 'round';
      ctx.lineWidth = Math.max(3, Math.round(fontPx * 0.17));
      ctx.strokeStyle = 'rgba(8, 10, 18, 0.85)';
      ctx.strokeText(lines[i], centerX, lineY);

      ctx.shadowColor = 'rgba(0, 0, 0, 0.88)';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 2;
      ctx.fillStyle = '#fffdf5';
      ctx.fillText(lines[i], centerX, lineY);
    } else if (style === 'minimal') {
      ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
      ctx.shadowBlur = 4;
      ctx.shadowOffsetY = 1;
      ctx.fillStyle = '#fde047';
      ctx.fillText(lines[i], centerX, lineY);
    } else {
      ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
      ctx.shadowBlur = 4;
      ctx.shadowOffsetY = 1;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(lines[i], centerX, lineY);
    }
  }

  ctx.restore();
}
