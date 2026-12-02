import type { DentalArchConfig, MouthStyle, ToothSpec, ToothType } from '../types';

export type DentalPresetId =
  | 'standard'
  | 'vampire'
  | 'anime-fang'
  | 'predator'
  | 'bunny'
  | 'gap'
  | 'gold';

const DEFAULT_UPPER_LIPS_WEIGHTS = [0.76, 0.84, 0.94, 0.84, 1.08, 1.08, 0.84, 0.94, 0.84, 0.76];
const DEFAULT_UPPER_MUZZLE_WEIGHTS = [0.82, 0.98, 1.1, 1.1, 0.98, 0.82];
const DEFAULT_LOWER_LIPS_WEIGHTS = [0.78, 0.86, 0.9, 0.78, 0.7, 0.7, 0.78, 0.9, 0.86, 0.78];

function clampNum(v: unknown, min: number, max: number, fallback: number, prec = 100): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return Math.round(Math.max(min, Math.min(max, v)) * prec) / prec;
}

export function getBaseToothWeights(arch: 'upper' | 'lower', mouthStyle: MouthStyle = 'lips'): readonly number[] {
  if (arch === 'lower') return DEFAULT_LOWER_LIPS_WEIGHTS;
  return mouthStyle === 'muzzle' ? DEFAULT_UPPER_MUZZLE_WEIGHTS : DEFAULT_UPPER_LIPS_WEIGHTS;
}

export function makeDefaultTooth(
  arch: 'upper' | 'lower',
  index: number,
  totalCount: number,
  mouthStyle: MouthStyle = 'lips'
): ToothSpec {
  const isCanine = totalCount >= 8 && (index === 2 || index === totalCount - 3);
  const isMuzzleCanine = mouthStyle === 'muzzle' && totalCount === 6 && (index === 1 || index === 4);
  const isAnimeFang = (mouthStyle === 'anime' || mouthStyle === 'cartoon') && (index === 2 || index === totalCount - 3);
  return {
    id: `${arch}-${index}-${Math.random().toString(36).slice(2, 6)}`,
    enabled: true,
    type: isMuzzleCanine || isAnimeFang ? 'fang' : 'normal',
    widthScale: 1.0,
    heightScale: isMuzzleCanine || isAnimeFang ? 1.3 : isCanine ? 1.05 : 1.0,
    offsetX: 0,
    offsetY: isMuzzleCanine || isAnimeFang ? 0.12 : 0,
    tiltDeg: 0,
    pointiness: isMuzzleCanine || isAnimeFang ? 0.82 : isCanine ? 0.28 : 0.06,
  };
}

export function createDefaultDentalConfig(mouthStyle: MouthStyle = 'lips'): DentalArchConfig {
  const upperN = mouthStyle === 'muzzle' ? 6 : mouthStyle === 'chibi' ? 4 : 8;
  const lowerN = mouthStyle === 'muzzle' ? 6 : mouthStyle === 'chibi' ? 4 : 8;
  return {
    upper: Array.from({ length: upperN }, (_, i) => makeDefaultTooth('upper', i, upperN, mouthStyle)),
    lower: Array.from({ length: lowerN }, (_, i) => makeDefaultTooth('lower', i, lowerN, mouthStyle)),
    upperShow: mouthStyle !== 'chibi',
    lowerShow: true,
    enamelBright: mouthStyle === 'anime' || mouthStyle === 'cartoon' ? 1.15 : 1.0,
  };
}

export function createDentalPreset(
  presetId: DentalPresetId,
  mouthStyle: MouthStyle = 'lips'
): DentalArchConfig {
  const cfg = createDefaultDentalConfig(mouthStyle);
  const uN = cfg.upper.length;
  const lN = cfg.lower.length;
  const uCanineL = uN >= 8 ? 2 : 1;
  const uCanineR = uN >= 8 ? uN - 3 : uN - 2;
  const lCanineL = lN >= 8 ? 2 : 1;
  const lCanineR = lN >= 8 ? lN - 3 : lN - 2;
  const midL = Math.floor(uN / 2) - 1;
  const midR = Math.floor(uN / 2);

  switch (presetId) {
    case 'standard':
      return cfg;
    case 'vampire': {
      [uCanineL, uCanineR].forEach((idx) => {
        if (cfg.upper[idx]) {
          cfg.upper[idx] = {
            ...cfg.upper[idx],
            type: 'fang',
            widthScale: 0.96,
            heightScale: 1.85,
            offsetY: 0.28,
            pointiness: 0.96,
          };
        }
      });
      [lCanineL, lCanineR].forEach((idx) => {
        if (cfg.lower[idx]) {
          cfg.lower[idx] = {
            ...cfg.lower[idx],
            type: 'fang',
            widthScale: 0.92,
            heightScale: 1.38,
            offsetY: 0.14,
            pointiness: 0.82,
          };
        }
      });
      return cfg;
    }
    case 'anime-fang': {
      // Cute single right canine snaggletooth (八重齿/虎牙)
      const targetIdx = uCanineR;
      if (cfg.upper[targetIdx]) {
        cfg.upper[targetIdx] = {
          ...cfg.upper[targetIdx],
          type: 'snaggle',
          widthScale: 1.02,
          heightScale: 1.56,
          offsetX: -0.06,
          offsetY: 0.22,
          tiltDeg: 7,
          pointiness: 0.88,
        };
      }
      return cfg;
    }
    case 'predator': {
      cfg.upper = cfg.upper.map((t, idx) => {
        const distFromMid = Math.abs(idx + 0.5 - uN * 0.5);
        const isBigCanine = idx === uCanineL || idx === uCanineR;
        return {
          ...t,
          type: 'fang',
          widthScale: isBigCanine ? 1.04 : 0.94,
          heightScale: isBigCanine ? 1.95 : distFromMid < 1.5 ? 1.32 : 1.48,
          offsetY: isBigCanine ? 0.3 : 0.14,
          pointiness: 0.94,
        };
      });
      cfg.lower = cfg.lower.map((t, idx) => {
        const isBigCanine = idx === lCanineL || idx === lCanineR;
        return {
          ...t,
          type: 'fang',
          widthScale: 0.94,
          heightScale: isBigCanine ? 1.68 : 1.32,
          offsetY: isBigCanine ? 0.22 : 0.1,
          pointiness: 0.9,
        };
      });
      return cfg;
    }
    case 'bunny': {
      [midL, midR].forEach((idx) => {
        if (cfg.upper[idx]) {
          cfg.upper[idx] = {
            ...cfg.upper[idx],
            type: 'round',
            widthScale: 1.24,
            heightScale: 1.46,
            offsetY: 0.16,
            pointiness: 0,
          };
        }
      });
      return cfg;
    }
    case 'gap': {
      if (cfg.upper[midL + 1]) {
        cfg.upper[midL + 1] = {
          ...cfg.upper[midL + 1],
          enabled: false,
          type: 'missing',
        };
      }
      if (cfg.lower[Math.max(0, midL - 1)]) {
        cfg.lower[Math.max(0, midL - 1)] = {
          ...cfg.lower[Math.max(0, midL - 1)],
          enabled: false,
          type: 'missing',
        };
      }
      return cfg;
    }
    case 'gold': {
      if (cfg.upper[uCanineL]) {
        cfg.upper[uCanineL] = {
          ...cfg.upper[uCanineL],
          type: 'gold',
          heightScale: 1.15,
          pointiness: 0.32,
        };
      }
      if (cfg.upper[midR]) {
        cfg.upper[midR] = {
          ...cfg.upper[midR],
          type: 'gold',
          pointiness: 0.05,
        };
      }
      return cfg;
    }
  }
}

const VALID_TOOTH_TYPES: readonly ToothType[] = [
  'normal',
  'fang',
  'round',
  'flat',
  'snaggle',
  'gold',
  'missing',
];

export function clampToothSpec(raw: unknown, fallbackId = 'tooth'): ToothSpec {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Partial<ToothSpec>;
  const type: ToothType =
    typeof s.type === 'string' && VALID_TOOTH_TYPES.includes(s.type as ToothType)
      ? (s.type as ToothType)
      : 'normal';
  const enabled = type === 'missing' ? false : typeof s.enabled === 'boolean' ? s.enabled : true;
  return {
    id: typeof s.id === 'string' && s.id.trim() ? s.id.trim() : fallbackId,
    enabled,
    type,
    widthScale: clampNum(s.widthScale, 0.45, 1.8, 1.0),
    heightScale: clampNum(s.heightScale, 0.45, 2.3, 1.0),
    offsetX: clampNum(s.offsetX, -0.45, 0.45, 0),
    offsetY: clampNum(s.offsetY, -0.45, 0.55, 0),
    tiltDeg: clampNum(s.tiltDeg, -28, 28, 0, 10),
    pointiness: clampNum(s.pointiness, 0, 1, type === 'fang' || type === 'snaggle' ? 0.9 : 0.08),
  };
}

export function clampDentalArchConfig(
  raw: unknown,
  mouthStyle: MouthStyle = 'lips'
): DentalArchConfig {
  const def = createDefaultDentalConfig(mouthStyle);
  if (!raw || typeof raw !== 'object') return def;
  const src = raw as Partial<DentalArchConfig>;
  const upper =
    Array.isArray(src.upper) && src.upper.length >= 2 && src.upper.length <= 16
      ? src.upper.map((t, i) => clampToothSpec(t, `upper-${i}`))
      : def.upper;
  const lower =
    Array.isArray(src.lower) && src.lower.length >= 2 && src.lower.length <= 16
      ? src.lower.map((t, i) => clampToothSpec(t, `lower-${i}`))
      : def.lower;
  return {
    upper,
    lower,
    upperShow: typeof src.upperShow === 'boolean' ? src.upperShow : true,
    lowerShow: typeof src.lowerShow === 'boolean' ? src.lowerShow : true,
    enamelBright: clampNum(src.enamelBright, 0.65, 1.25, 1.0),
  };
}

/**
 * Fast deterministic integer fingerprint of a DentalArchConfig for 60fps sprite cache validation.
 */
export function computeDentalConfigHash(cfg?: DentalArchConfig | null): number {
  if (!cfg) return 0;
  let h = (cfg.upperShow ? 1 : 0) | ((cfg.lowerShow ? 1 : 0) << 1);
  h = (h * 31 + Math.round((cfg.enamelBright ?? 1) * 100)) | 0;
  const hashRow = (row: ToothSpec[]) => {
    h = (h * 31 + row.length) | 0;
    for (let i = 0; i < row.length; i++) {
      const t = row[i];
      const typeIdx =
        t.type === 'fang'
          ? 1
          : t.type === 'round'
            ? 2
            : t.type === 'flat'
              ? 3
              : t.type === 'snaggle'
                ? 4
                : t.type === 'gold'
                  ? 5
                  : t.type === 'missing'
                    ? 6
                    : 0;
      h = (h * 31 + ((t.enabled ? 1 : 0) | (typeIdx << 1))) | 0;
      h = (h * 31 + Math.round(t.widthScale * 100)) | 0;
      h = (h * 31 + Math.round(t.heightScale * 100)) | 0;
      h = (h * 31 + Math.round(t.offsetX * 100)) | 0;
      h = (h * 31 + Math.round(t.offsetY * 100)) | 0;
      h = (h * 31 + Math.round(t.tiltDeg * 10)) | 0;
      h = (h * 31 + Math.round(t.pointiness * 100)) | 0;
    }
  };
  hashRow(cfg.upper);
  hashRow(cfg.lower);
  return h;
}
