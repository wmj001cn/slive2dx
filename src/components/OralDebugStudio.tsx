import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CopyCheck,
  Eye,
  EyeOff,
  Play,
  Plus,
  RotateCcw,
  Square,
  Trash2,
} from 'lucide-react';
import type {
  DentalArchConfig,
  MouthExpressiveConfig,
  MouthStyle,
  ToothSpec,
  ToothType,
} from '../types';
import {
  DEFAULT_BIG_LAUGH_CONFIG,
  DEFAULT_O_PUCKER_CONFIG,
} from '../lib/anchorStorage';
import {
  createDentalPreset,
  getBaseToothWeights,
  makeDefaultTooth,
  type DentalPresetId,
} from '../lib/dentalConfig';

export interface OralDebugPoseParams {
  openness: number;
  spread: number;
  roundness: number;
  lipPress: number;
  labiodental: number;
  tongueLift: number;
  tongueCurl: number;
  tongueBlade: number;
  tongueProtrusion: number;
}

export const DEFAULT_ORAL_DEBUG_POSE: OralDebugPoseParams = {
  openness: 0.48,
  spread: 0.14,
  roundness: 0.08,
  lipPress: 0,
  labiodental: 0,
  tongueLift: 0.24,
  tongueCurl: 0,
  tongueBlade: 0.15,
  tongueProtrusion: 0,
};

export const ORAL_VISEME_PRESETS: ReadonlyArray<{
  id: string;
  label: string;
  zh: string;
  pose: OralDebugPoseParams;
}> = [
  {
    id: 'rest',
    label: 'Rest',
    zh: '闭口',
    pose: {
      openness: 0,
      spread: 0,
      roundness: 0,
      lipPress: 0.12,
      labiodental: 0,
      tongueLift: 0.06,
      tongueCurl: 0,
      tongueBlade: 0,
      tongueProtrusion: 0,
    },
  },
  {
    id: 'aa',
    label: 'A / あ',
    zh: '大张口',
    pose: {
      openness: 0.82,
      spread: 0.08,
      roundness: 0.12,
      lipPress: 0,
      labiodental: 0,
      tongueLift: 0.12,
      tongueCurl: 0,
      tongueBlade: 0.05,
      tongueProtrusion: 0,
    },
  },
  {
    id: 'eh',
    label: 'E / え',
    zh: '微展唇',
    pose: {
      openness: 0.44,
      spread: 0.32,
      roundness: 0,
      lipPress: 0,
      labiodental: 0,
      tongueLift: 0.38,
      tongueCurl: 0.05,
      tongueBlade: 0.34,
      tongueProtrusion: 0,
    },
  },
  {
    id: 'ee',
    label: 'I / い',
    zh: '咧嘴露齿',
    pose: {
      openness: 0.30,
      spread: 0.48,
      roundness: 0,
      lipPress: 0,
      labiodental: 0,
      tongueLift: 0.56,
      tongueCurl: 0.08,
      tongueBlade: 0.54,
      tongueProtrusion: 0,
    },
  },
  {
    id: 'oh',
    label: 'O / お',
    zh: '圆口',
    pose: {
      openness: 0.58,
      spread: -0.18,
      roundness: 0.78,
      lipPress: 0,
      labiodental: 0,
      tongueLift: 0.26,
      tongueCurl: 0.12,
      tongueBlade: 0.08,
      tongueProtrusion: 0,
    },
  },
  {
    id: 'oo',
    label: 'U / う',
    zh: '嘟嘴',
    pose: {
      openness: 0.24,
      spread: -0.30,
      roundness: 0.94,
      lipPress: 0,
      labiodental: 0,
      tongueLift: 0.32,
      tongueCurl: 0.10,
      tongueBlade: 0.10,
      tongueProtrusion: 0,
    },
  },
  {
    id: 'fv',
    label: 'F / V',
    zh: '咬下唇',
    pose: {
      openness: 0.22,
      spread: 0.12,
      roundness: 0,
      lipPress: 0,
      labiodental: 0.92,
      tongueLift: 0.18,
      tongueCurl: 0,
      tongueBlade: 0.12,
      tongueProtrusion: 0,
    },
  },
  {
    id: 'th',
    label: 'TH',
    zh: '吐舌咬齿',
    pose: {
      openness: 0.32,
      spread: 0.16,
      roundness: 0,
      lipPress: 0,
      labiodental: 0,
      tongueLift: 0.72,
      tongueCurl: 0.15,
      tongueBlade: 0.65,
      tongueProtrusion: 0.90,
    },
  },
  {
    id: 'lr',
    label: 'L / R',
    zh: '卷舌音',
    pose: {
      openness: 0.42,
      spread: 0.05,
      roundness: 0.18,
      lipPress: 0,
      labiodental: 0,
      tongueLift: 0.84,
      tongueCurl: 0.92,
      tongueBlade: 0.48,
      tongueProtrusion: 0.12,
    },
  },
  {
    id: 'bpm',
    label: 'B / P / M',
    zh: '双唇紧抿',
    pose: {
      openness: 0.02,
      spread: -0.05,
      roundness: 0.05,
      lipPress: 0.94,
      labiodental: 0,
      tongueLift: 0.12,
      tongueCurl: 0,
      tongueBlade: 0.08,
      tongueProtrusion: 0,
    },
  },
  {
    id: 'smile',
    label: 'Smile',
    zh: '标准露齿',
    pose: {
      openness: 0.46,
      spread: 0.50,
      roundness: 0,
      lipPress: 0,
      labiodental: 0,
      tongueLift: 0.18,
      tongueCurl: 0,
      tongueBlade: 0.10,
      tongueProtrusion: 0,
    },
  },
  {
    id: 'snarl',
    label: 'Fangs',
    zh: '张口露尖牙',
    pose: {
      openness: 0.70,
      spread: 0.40,
      roundness: 0.04,
      lipPress: 0,
      labiodental: 0,
      tongueLift: 0.14,
      tongueCurl: 0.18,
      tongueBlade: 0.05,
      tongueProtrusion: 0,
    },
  },
  {
    id: 'big-laugh',
    label: 'Big Laugh',
    zh: '大笑露齿',
    pose: {
      openness: 0.62,
      spread: 0.78,
      roundness: 0,
      lipPress: 0,
      labiodental: 0,
      tongueLift: 0.14,
      tongueCurl: 0,
      tongueBlade: 0.05,
      tongueProtrusion: 0,
    },
  },
  {
    id: 'o-pucker',
    label: 'O-Pucker',
    zh: 'O型嘟嘴',
    pose: {
      openness: 0.44,
      spread: -0.45,
      roundness: 0.98,
      lipPress: 0,
      labiodental: 0,
      tongueLift: 0.16,
      tongueCurl: 0.05,
      tongueBlade: 0.06,
      tongueProtrusion: 0,
    },
  },
  {
    id: 'kiss-pout',
    label: 'Tight O',
    zh: '紧缩嘟嘴',
    pose: {
      openness: 0.22,
      spread: -0.52,
      roundness: 1.0,
      lipPress: 0,
      labiodental: 0,
      tongueLift: 0.22,
      tongueCurl: 0,
      tongueBlade: 0.08,
      tongueProtrusion: 0,
    },
  },
];

const DENTAL_PRESET_BUTTONS: ReadonlyArray<{ id: DentalPresetId; label: string }> = [
  { id: 'standard', label: '标准齐齿' },
  { id: 'vampire', label: '吸血鬼双尖牙' },
  { id: 'anime-fang', label: '俏皮单虎牙' },
  { id: 'predator', label: '猛兽全尖牙' },
  { id: 'bunny', label: '萌系兔牙' },
  { id: 'gap', label: '搞怪缺牙' },
  { id: 'gold', label: '潮酷镶金牙' },
];

const TOOTH_TYPE_OPTIONS: ReadonlyArray<{
  id: ToothType;
  label: string;
  shortLabel: string;
}> = [
  { id: 'normal', label: '普通牙', shortLabel: '普通' },
  { id: 'fang', label: '长尖牙', shortLabel: '尖牙' },
  { id: 'snaggle', label: '虎牙/斜尖', shortLabel: '虎牙' },
  { id: 'round', label: '圆润兔牙', shortLabel: '圆牙' },
  { id: 'flat', label: '齐平方牙', shortLabel: '方牙' },
  { id: 'gold', label: '镶金牙', shortLabel: '金牙' },
  { id: 'missing', label: '缺牙/空位', shortLabel: '缺牙' },
];

function buildToothSvgPath(
  cx: number,
  gumY: number,
  w: number,
  h: number,
  isUpper: boolean,
  tooth: ToothSpec
): string {
  const dir = isUpper ? 1 : -1;
  const hw = w * 0.48;
  const tipY = gumY + dir * h;
  const point = Math.max(0, Math.min(1, tooth.pointiness));

  if (tooth.type === 'fang' || tooth.type === 'snaggle' || point > 0.6) {
    const neckY = gumY + dir * h * 0.24;
    const shoulder = hw * (0.94 - point * 0.2);
    const tipX = cx + (tooth.type === 'snaggle' ? (tooth.tiltDeg >= 0 ? hw * 0.16 : -hw * 0.16) : 0);
    return [
      `M ${(cx - hw).toFixed(1)} ${gumY.toFixed(1)}`,
      `L ${(cx - shoulder).toFixed(1)} ${neckY.toFixed(1)}`,
      `Q ${(cx - hw * 0.35).toFixed(1)} ${(gumY + dir * h * 0.72).toFixed(1)} ${tipX.toFixed(1)} ${tipY.toFixed(1)}`,
      `Q ${(cx + hw * 0.35).toFixed(1)} ${(gumY + dir * h * 0.72).toFixed(1)} ${(cx + shoulder).toFixed(1)} ${neckY.toFixed(1)}`,
      `L ${(cx + hw).toFixed(1)} ${gumY.toFixed(1)} Z`,
    ].join(' ');
  }

  if (tooth.type === 'round') {
    const ctrlY = tipY + dir * h * 0.14;
    return [
      `M ${(cx - hw).toFixed(1)} ${gumY.toFixed(1)}`,
      `L ${(cx - hw * 0.94).toFixed(1)} ${(gumY + dir * h * 0.56).toFixed(1)}`,
      `Q ${(cx - hw * 0.88).toFixed(1)} ${ctrlY.toFixed(1)} ${cx.toFixed(1)} ${tipY.toFixed(1)}`,
      `Q ${(cx + hw * 0.88).toFixed(1)} ${ctrlY.toFixed(1)} ${(cx + hw * 0.94).toFixed(1)} ${(gumY + dir * h * 0.56).toFixed(1)}`,
      `L ${(cx + hw).toFixed(1)} ${gumY.toFixed(1)} Z`,
    ].join(' ');
  }

  if (tooth.type === 'flat') {
    const r = Math.min(hw * 0.22, h * 0.18);
    const bodyEnd = tipY - dir * r;
    return [
      `M ${(cx - hw).toFixed(1)} ${gumY.toFixed(1)}`,
      `L ${(cx - hw).toFixed(1)} ${bodyEnd.toFixed(1)}`,
      `Q ${(cx - hw).toFixed(1)} ${tipY.toFixed(1)} ${(cx - hw + r).toFixed(1)} ${tipY.toFixed(1)}`,
      `L ${(cx + hw - r).toFixed(1)} ${tipY.toFixed(1)}`,
      `Q ${(cx + hw).toFixed(1)} ${tipY.toFixed(1)} ${(cx + hw).toFixed(1)} ${bodyEnd.toFixed(1)}`,
      `L ${(cx + hw).toFixed(1)} ${gumY.toFixed(1)} Z`,
    ].join(' ');
  }

  // Normal tooth with customizable subtle cusp pointiness
  const cornerY = tipY - dir * h * (0.14 + point * 0.28);
  return [
    `M ${(cx - hw).toFixed(1)} ${gumY.toFixed(1)}`,
    `L ${(cx - hw * 0.94).toFixed(1)} ${cornerY.toFixed(1)}`,
    `Q ${(cx - hw * 0.45).toFixed(1)} ${tipY.toFixed(1)} ${cx.toFixed(1)} ${tipY.toFixed(1)}`,
    `Q ${(cx + hw * 0.45).toFixed(1)} ${tipY.toFixed(1)} ${(cx + hw * 0.94).toFixed(1)} ${cornerY.toFixed(1)}`,
    `L ${(cx + hw).toFixed(1)} ${gumY.toFixed(1)} Z`,
  ].join(' ');
}

interface OralDebugStudioProps {
  mouthStyle: MouthStyle;
  onChangeMouthStyle: (style: MouthStyle) => void;
  teethBalance: number;
  onChangeTeethBalance: (val: number) => void;
  teethGap: number;
  onChangeTeethGap: (val: number) => void;
  sensitivity: number;
  onChangeSensitivity: (val: number) => void;
  mouthResponse: number;
  onChangeMouthResponse: (val: number) => void;
  mouthDamping: number;
  onChangeMouthDamping: (val: number) => void;
  smoothing: number;
  onChangeSmoothing: (val: number) => void;
  dentalConfig: DentalArchConfig;
  onChangeDentalConfig: (next: DentalArchConfig) => void;
  mouthExpressiveConfig: MouthExpressiveConfig;
  onChangeMouthExpressiveConfig: (next: MouthExpressiveConfig) => void;
  oralDebugActive: boolean;
  onToggleOralDebugActive: (active: boolean) => void;
  oralDebugAutoCycle: boolean;
  onToggleOralDebugAutoCycle: (auto: boolean) => void;
  oralParams: OralDebugPoseParams;
  onChangeOralParams: (next: OralDebugPoseParams) => void;
  isLive: boolean;
}

export const OralDebugStudio: React.FC<OralDebugStudioProps> = ({
  mouthStyle,
  onChangeMouthStyle,
  teethBalance,
  onChangeTeethBalance,
  teethGap,
  onChangeTeethGap,
  sensitivity,
  onChangeSensitivity,
  mouthResponse,
  onChangeMouthResponse,
  mouthDamping,
  onChangeMouthDamping,
  smoothing,
  onChangeSmoothing,
  dentalConfig,
  onChangeDentalConfig,
  mouthExpressiveConfig,
  onChangeMouthExpressiveConfig,
  oralDebugActive,
  onToggleOralDebugActive,
  oralDebugAutoCycle,
  onToggleOralDebugAutoCycle,
  oralParams,
  onChangeOralParams,
  isLive,
}) => {
  const [activeArch, setActiveArch] = useState<'upper' | 'lower'>('upper');
  const [selectedIndex, setSelectedIndex] = useState<number>(2);

  const activeRow = activeArch === 'upper' ? dentalConfig.upper : dentalConfig.lower;
  const safeIndex = Math.max(0, Math.min(activeRow.length - 1, selectedIndex));
  const selectedTooth = activeRow[safeIndex] ?? activeRow[0];

  const updateRow = (arch: 'upper' | 'lower', nextRow: ToothSpec[]) => {
    onChangeDentalConfig({
      ...dentalConfig,
      [arch]: nextRow,
    });
  };

  const updateSelectedTooth = (updater: (t: ToothSpec) => ToothSpec) => {
    const nextRow = activeRow.map((t, idx) => (idx === safeIndex ? updater(t) : t));
    updateRow(activeArch, nextRow);
  };

  const handleSelectToothType = (type: ToothType) => {
    updateSelectedTooth((cur) => {
      if (type === 'missing') {
        return { ...cur, type, enabled: false };
      }
      if (type === 'fang') {
        return {
          ...cur,
          type,
          enabled: true,
          widthScale: cur.type === 'fang' ? cur.widthScale : 0.96,
          heightScale: cur.type === 'fang' ? cur.heightScale : 1.8,
          offsetY: cur.type === 'fang' ? cur.offsetY : 0.26,
          pointiness: cur.type === 'fang' ? cur.pointiness : 0.94,
        };
      }
      if (type === 'snaggle') {
        return {
          ...cur,
          type,
          enabled: true,
          heightScale: cur.type === 'snaggle' ? cur.heightScale : 1.54,
          offsetY: cur.type === 'snaggle' ? cur.offsetY : 0.2,
          tiltDeg: cur.tiltDeg !== 0 ? cur.tiltDeg : safeIndex < activeRow.length / 2 ? -7 : 7,
          pointiness: cur.type === 'snaggle' ? cur.pointiness : 0.88,
        };
      }
      if (type === 'round') {
        return {
          ...cur,
          type,
          enabled: true,
          widthScale: 1.18,
          heightScale: 1.32,
          offsetY: 0.1,
          pointiness: 0,
        };
      }
      if (type === 'flat') {
        return {
          ...cur,
          type,
          enabled: true,
          widthScale: 1.04,
          heightScale: 1.0,
          offsetY: 0,
          pointiness: 0,
        };
      }
      if (type === 'gold') {
        return {
          ...cur,
          type,
          enabled: true,
        };
      }
      // normal
      return {
        ...cur,
        type: 'normal',
        enabled: true,
        widthScale: 1.0,
        heightScale: 1.0,
        offsetX: 0,
        offsetY: 0,
        tiltDeg: 0,
        pointiness: 0.08,
      };
    });
  };

  const handleMoveTooth = (dir: -1 | 1) => {
    const targetIdx = safeIndex + dir;
    if (targetIdx < 0 || targetIdx >= activeRow.length) return;
    const copy = [...activeRow];
    const tmp = copy[safeIndex];
    copy[safeIndex] = copy[targetIdx];
    copy[targetIdx] = tmp;
    updateRow(activeArch, copy);
    setSelectedIndex(targetIdx);
  };

  const handleAddTooth = () => {
    if (activeRow.length >= 16) return;
    const insertAt = safeIndex + 1;
    const added = makeDefaultTooth(activeArch, insertAt, activeRow.length + 1, mouthStyle);
    const nextRow = [
      ...activeRow.slice(0, insertAt),
      added,
      ...activeRow.slice(insertAt),
    ];
    updateRow(activeArch, nextRow);
    setSelectedIndex(insertAt);
  };

  const handleRemoveTooth = () => {
    if (activeRow.length <= 2) return;
    const nextRow = activeRow.filter((_, idx) => idx !== safeIndex);
    updateRow(activeArch, nextRow);
    setSelectedIndex(Math.max(0, Math.min(nextRow.length - 1, safeIndex)));
  };

  const handleMirrorToPair = () => {
    if (!selectedTooth) return;
    const mirrorIdx = activeRow.length - 1 - safeIndex;
    if (mirrorIdx === safeIndex) return;
    const nextRow = activeRow.map((t, idx) =>
      idx === mirrorIdx
        ? {
            ...selectedTooth,
            id: t.id,
            offsetX: -selectedTooth.offsetX,
            tiltDeg: -selectedTooth.tiltDeg,
          }
        : t
    );
    updateRow(activeArch, nextRow);
  };

  const handleApplyTypeToArch = () => {
    if (!selectedTooth) return;
    const nextRow = activeRow.map((t) => ({
      ...selectedTooth,
      id: t.id,
      offsetX: 0,
      tiltDeg: 0,
    }));
    updateRow(activeArch, nextRow);
  };

  // Precompute interactive schematic SVG geometry
  const schematic = useMemo(() => {
    const svgW = 360;
    const svgH = 190;
    const cx = svgW * 0.5;
    const cy = svgH * 0.5;

    const laughCfg = mouthExpressiveConfig.bigLaugh;
    const puckerCfg = mouthExpressiveConfig.oPucker;
    const effOpen = Math.min(1, Math.max(oralParams.openness, laughCfg.idleAmount * 0.35));
    const effSpread = Math.max(
      -0.55,
      Math.min(0.85, oralParams.spread + laughCfg.idleAmount * 0.45 - puckerCfg.idleAmount * 0.35)
    );
    const effRound = Math.min(1, Math.max(oralParams.roundness, puckerCfg.idleAmount * 0.8));

    const laughRatio = Math.max(0, Math.min(1, (effSpread - 0.16) / 0.58)) * (1 - effRound * 0.72);
    const puckerRatio = Math.max(0, effRound * 0.75 + Math.max(0, -effSpread) * 0.55);

    const spreadScaleRaw =
      1 +
      effSpread * (0.36 + laughRatio * (laughCfg.widthBoost - 1) * 0.28) -
      effRound * (0.28 + (puckerCfg.pinchStrength - 1) * 0.24);
    const spreadScale = Math.max(0.24, Math.min(1.52, spreadScaleRaw));
    const mouthHalfW = 114 * spreadScale;
    const rawOpenPx =
      Math.max(0, effOpen - oralParams.lipPress * 0.45) * 62 +
      oralParams.tongueProtrusion * 8;
    const openHalfH = Math.max(2.5, Math.min(68, rawOpenPx));

    const cornerLiftPx = laughRatio * laughCfg.cornerLift * 15;
    const cornerY = cy - cornerLiftPx;
    const upperLipY = cy - openHalfH * (0.44 + oralParams.labiodental * 0.08);
    const lowerLipY =
      cy + openHalfH * (0.56 - oralParams.labiodental * 0.26) + oralParams.labiodental * 4;
    const cupidDip = 6 * (1 - effRound * 0.65);

    const upperGumY = upperLipY - 3 - laughRatio * (laughCfg.upperTeethReveal - 1) * 2.5;
    const lowerGumY = lowerLipY + 3;

    const layoutRow = (arch: 'upper' | 'lower', row: ToothSpec[]) => {
      const baseW = getBaseToothWeights(arch, mouthStyle);
      const weights: number[] = [];
      let totalW = 0;
      for (let i = 0; i < row.length; i++) {
        const bw = baseW[Math.min(i, baseW.length - 1)] ?? 0.9;
        const w = bw * Math.max(0.45, Math.min(1.8, row[i].widthScale));
        weights.push(w);
        totalW += w;
      }
      const archHalfW = mouthHalfW * (0.9 + laughRatio * 0.05);
      const items: Array<{
        index: number;
        tooth: ToothSpec;
        cx: number;
        gumY: number;
        widthPx: number;
        heightPx: number;
        curveY: number;
      }> = [];
      let acc = 0;
      const toothBias = (teethBalance - 1.0) * 10;
      const gapOffset = (teethGap - 1.0) * 3.5;

      for (let i = 0; i < row.length; i++) {
        const t = row[i];
        const sCenter = (acc + weights[i] * 0.5) / Math.max(0.01, totalW);
        acc += weights[i];
        const normX = (sCenter - 0.5) * 2; // -1..1
        const slotW = (weights[i] / Math.max(0.01, totalW)) * archHalfW * 2;
        const archCurve = normX * normX * (arch === 'upper' ? -8 : 7);
        const laughUpperBoost = arch === 'upper' ? laughRatio * (laughCfg.upperTeethReveal - 1) * 5 : 0;
        const baseToothH =
          (arch === 'upper' ? 22 : 18) +
          (arch === 'upper' ? toothBias : -toothBias * 0.7) +
          laughUpperBoost -
          gapOffset * 0.3;
        const hPx = Math.max(6, baseToothH * t.heightScale);
        const dir = arch === 'upper' ? 1 : -1;
        const gumY =
          (arch === 'upper' ? upperGumY : lowerGumY) +
          archCurve +
          dir * (t.offsetY * baseToothH * 0.48);
        const tx = cx + normX * archHalfW + t.offsetX * slotW;
        items.push({
          index: i,
          tooth: t,
          cx: tx,
          gumY,
          widthPx: Math.max(5.5, slotW * 0.94),
          heightPx: hPx,
          curveY: archCurve,
        });
      }
      return items;
    };

    const upperTeeth = layoutRow('upper', dentalConfig.upper);
    const lowerTeeth = layoutRow('lower', dentalConfig.lower);

    // Tongue geometry
    const tongueWidth = Math.max(24, mouthHalfW * (0.62 - oralParams.tongueCurl * 0.14));
    const tongueTopY =
      lowerLipY -
      Math.max(4, openHalfH * (0.16 + oralParams.tongueLift * 0.62)) -
      oralParams.tongueCurl * 8;
    const tongueTipShiftY = -oralParams.tongueCurl * 10 + oralParams.tongueProtrusion * 12;
    const tongueBaseY = Math.min(svgH - 8, lowerLipY + 18 + oralParams.tongueProtrusion * 12);

    const puckerPad = puckerRatio * puckerCfg.lipProtrusion * 11;
    const ringCtrl = 0.48 + puckerRatio * puckerCfg.ringRoundness * 0.32;
    const laughArchCtrl = Math.max(0.32, 0.48 - laughRatio * 0.14);

    const lipOuterPath = [
      `M ${(cx - mouthHalfW - 8 - puckerPad * 0.5).toFixed(1)} ${cornerY.toFixed(1)}`,
      `Q ${(cx - mouthHalfW * (puckerRatio > 0.25 ? ringCtrl : 0.48)).toFixed(1)} ${(upperLipY - 12 - puckerPad).toFixed(1)} ${cx.toFixed(1)} ${(upperLipY - 6 - puckerPad * 0.75 + cupidDip * 0.35).toFixed(1)}`,
      `Q ${(cx + mouthHalfW * (puckerRatio > 0.25 ? ringCtrl : 0.48)).toFixed(1)} ${(upperLipY - 12 - puckerPad).toFixed(1)} ${(cx + mouthHalfW + 8 + puckerPad * 0.5).toFixed(1)} ${cornerY.toFixed(1)}`,
      `Q ${(cx + mouthHalfW * (puckerRatio > 0.25 ? ringCtrl : 0.5)).toFixed(1)} ${(lowerLipY + 14 + puckerPad).toFixed(1)} ${cx.toFixed(1)} ${(lowerLipY + 16 + puckerPad * 0.85).toFixed(1)}`,
      `Q ${(cx - mouthHalfW * (puckerRatio > 0.25 ? ringCtrl : 0.5)).toFixed(1)} ${(lowerLipY + 14 + puckerPad).toFixed(1)} ${(cx - mouthHalfW - 8 - puckerPad * 0.5).toFixed(1)} ${cornerY.toFixed(1)} Z`,
    ].join(' ');

    const innerUpperCtrlX = puckerRatio > 0.25 ? ringCtrl : laughArchCtrl;
    const innerLowerCtrlX = puckerRatio > 0.25 ? ringCtrl : 0.54;
    const innerCavityPath = [
      `M ${(cx - mouthHalfW).toFixed(1)} ${cornerY.toFixed(1)}`,
      `Q ${(cx - mouthHalfW * innerUpperCtrlX).toFixed(1)} ${(upperLipY - puckerRatio * 4).toFixed(1)} ${cx.toFixed(1)} ${(upperLipY + cupidDip * 0.2).toFixed(1)}`,
      `Q ${(cx + mouthHalfW * innerUpperCtrlX).toFixed(1)} ${(upperLipY - puckerRatio * 4).toFixed(1)} ${(cx + mouthHalfW).toFixed(1)} ${cornerY.toFixed(1)}`,
      `Q ${(cx + mouthHalfW * innerLowerCtrlX).toFixed(1)} ${(lowerLipY + puckerRatio * 4).toFixed(1)} ${cx.toFixed(1)} ${lowerLipY.toFixed(1)}`,
      `Q ${(cx - mouthHalfW * innerLowerCtrlX).toFixed(1)} ${(lowerLipY + puckerRatio * 4).toFixed(1)} ${(cx - mouthHalfW).toFixed(1)} ${cornerY.toFixed(1)} Z`,
    ].join(' ');

    const tonguePath = [
      `M ${(cx - tongueWidth).toFixed(1)} ${tongueBaseY.toFixed(1)}`,
      `Q ${(cx - tongueWidth * 0.72).toFixed(1)} ${(tongueTopY - oralParams.tongueBlade * 7).toFixed(1)} ${cx.toFixed(1)} ${(tongueTopY + tongueTipShiftY).toFixed(1)}`,
      `Q ${(cx + tongueWidth * 0.72).toFixed(1)} ${(tongueTopY - oralParams.tongueBlade * 7).toFixed(1)} ${(cx + tongueWidth).toFixed(1)} ${tongueBaseY.toFixed(1)} Z`,
    ].join(' ');

    const teethRecessOpacity = Math.max(0.18, 1 - puckerRatio * puckerCfg.teethRecession * 0.78);

    return {
      svgW,
      svgH,
      cx,
      cy,
      lipOuterPath,
      innerCavityPath,
      tonguePath,
      tongueTopY,
      tongueTipShiftY,
      tongueWidth,
      upperTeeth,
      lowerTeeth,
      teethRecessOpacity,
      enamelBright: dentalConfig.enamelBright ?? 1.0,
    };
  }, [dentalConfig, mouthExpressiveConfig, mouthStyle, oralParams, teethBalance, teethGap]);

  const enamelHex = useMemo(() => {
    const b = Math.max(0.65, Math.min(1.25, dentalConfig.enamelBright ?? 1));
    const r = Math.min(255, Math.round(244 * b));
    const g = Math.min(255, Math.round(241 * b));
    const bl = Math.min(255, Math.round(234 * b));
    return `rgb(${r}, ${g}, ${bl})`;
  }, [dentalConfig.enamelBright]);

  return (
    <div className="divide-y divide-slate-100 p-5 space-y-5">
      {/* 1. Live Stage Oral Debug Bar + Interactive SVG + Viseme Chips */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              口型 · 牙齿 · 舌头 专属调试台
            </h2>
            <p className="text-[11px] text-slate-500">
              定义每一颗牙齿的类型（普通 / 长尖牙 / 虎牙 / 兔牙 / 金牙 / 缺牙）与位置，并在左侧数字人画布实时调试张合、音素口型及三维舌位
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => onToggleOralDebugActive(!oralDebugActive)}
              aria-pressed={oralDebugActive}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                oralDebugActive
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {oralDebugActive ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              画布实时预览 {oralDebugActive ? '开启' : '关闭'}
            </button>
            <button
              type="button"
              onClick={() => {
                if (!oralDebugActive) onToggleOralDebugActive(true);
                onToggleOralDebugAutoCycle(!oralDebugAutoCycle);
              }}
              aria-pressed={oralDebugAutoCycle}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                oralDebugAutoCycle
                  ? 'border-emerald-600 bg-emerald-600 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {oralDebugAutoCycle ? <Square className="h-3 w-3" /> : <Play className="h-3 w-3" />}
              自动音素演示
            </button>
            <button
              type="button"
              onClick={() => {
                onToggleOralDebugAutoCycle(false);
                onChangeOralParams(ORAL_VISEME_PRESETS[0].pose);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              归位闭口
            </button>
          </div>
        </div>

        {isLive && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
            当前正在实时语音驱动中：牙齿排布修改会立即生效于正在说话的数字人；如需手动测试静态口型/舌头姿态，请先暂停当前语音。
          </div>
        )}

        {/* Interactive Schematic Viewer */}
        <div className="grid gap-3 md:grid-cols-[1.05fr_1fr] items-start">
          <div className="rounded-lg border border-slate-200 bg-slate-950 p-2.5">
            <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-400">
              <span>口腔实时结构视图（点击任意牙齿即可选中编辑）</span>
              <span className="font-mono tabular-nums text-slate-300">
                张口 {Math.round(oralParams.openness * 100)}% · 展唇{' '}
                {oralParams.spread >= 0 ? '+' : ''}
                {Math.round(oralParams.spread * 100)}%
              </span>
            </div>
            <svg
              viewBox={`0 0 ${schematic.svgW} ${schematic.svgH}`}
              className="w-full h-auto rounded border border-slate-800 bg-[#17090d]"
            >
              <defs>
                <clipPath id="oral-debug-cavity-clip">
                  <path d={schematic.innerCavityPath} />
                </clipPath>
                <linearGradient id="oral-debug-gold" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#fde68a" />
                  <stop offset="45%" stopColor="#f59e0b" />
                  <stop offset="100%" stopColor="#b45309" />
                </linearGradient>
                <linearGradient id="oral-debug-tongue" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#ef6c7c" />
                  <stop offset="55%" stopColor="#cf495c" />
                  <stop offset="100%" stopColor="#942b3c" />
                </linearGradient>
              </defs>

              {/* Outer soft lip tint */}
              <path d={schematic.lipOuterPath} fill="#6b2b39" opacity={0.48} />

              {/* Dark oral cavity interior */}
              <path d={schematic.innerCavityPath} fill="#16060b" />

              {/* Clipped interior: Tongue + Upper/Lower teeth */}
              <g clipPath="url(#oral-debug-cavity-clip)">
                {/* Lower tongue behind lower teeth tip */}
                <path d={schematic.tonguePath} fill="url(#oral-debug-tongue)" />
                {/* Median sulcus crease on tongue */}
                <path
                  d={`M ${schematic.cx} ${(schematic.tongueTopY + schematic.tongueTipShiftY + 4).toFixed(1)} Q ${(schematic.cx + 1).toFixed(1)} ${(schematic.tongueTopY + 26).toFixed(1)} ${schematic.cx} ${(schematic.svgH - 6).toFixed(1)}`}
                  stroke="#7f1d2e"
                  strokeWidth={2}
                  strokeLinecap="round"
                  fill="none"
                  opacity={0.55}
                />

                {/* Upper Teeth */}
                <g opacity={schematic.teethRecessOpacity}>
                {dentalConfig.upperShow &&
                  schematic.upperTeeth.map((item) => {
                    const isSelected =
                      activeArch === 'upper' && item.index === safeIndex;
                    const path = buildToothSvgPath(
                      item.cx,
                      item.gumY,
                      item.widthPx,
                      item.heightPx,
                      true,
                      item.tooth
                    );
                    const isMissing = !item.tooth.enabled || item.tooth.type === 'missing';
                    return (
                      <g
                        key={`u-${item.tooth.id}-${item.index}`}
                        transform={`rotate(${item.tooth.tiltDeg} ${item.cx} ${item.gumY})`}
                        onClick={() => {
                          setActiveArch('upper');
                          setSelectedIndex(item.index);
                        }}
                        className="cursor-pointer"
                      >
                        {isMissing ? (
                          <path
                            d={path}
                            fill="transparent"
                            stroke={isSelected ? '#38bdf8' : 'rgba(255,255,255,0.22)'}
                            strokeDasharray="3 2"
                            strokeWidth={isSelected ? 2 : 1}
                          />
                        ) : (
                          <path
                            d={path}
                            fill={
                              item.tooth.type === 'gold'
                                ? 'url(#oral-debug-gold)'
                                : enamelHex
                            }
                            stroke={isSelected ? '#2563eb' : 'rgba(71,52,48,0.45)'}
                            strokeWidth={isSelected ? 2.2 : 0.9}
                          />
                        )}
                      </g>
                    );
                  })}

                {/* Lower Teeth */}
                {dentalConfig.lowerShow &&
                  schematic.lowerTeeth.map((item) => {
                    const isSelected =
                      activeArch === 'lower' && item.index === safeIndex;
                    const path = buildToothSvgPath(
                      item.cx,
                      item.gumY,
                      item.widthPx,
                      item.heightPx,
                      false,
                      item.tooth
                    );
                    const isMissing = !item.tooth.enabled || item.tooth.type === 'missing';
                    return (
                      <g
                        key={`l-${item.tooth.id}-${item.index}`}
                        transform={`rotate(${item.tooth.tiltDeg} ${item.cx} ${item.gumY})`}
                        onClick={() => {
                          setActiveArch('lower');
                          setSelectedIndex(item.index);
                        }}
                        className="cursor-pointer"
                      >
                        {isMissing ? (
                          <path
                            d={path}
                            fill="transparent"
                            stroke={isSelected ? '#38bdf8' : 'rgba(255,255,255,0.22)'}
                            strokeDasharray="3 2"
                            strokeWidth={isSelected ? 2 : 1}
                          />
                        ) : (
                          <path
                            d={path}
                            fill={
                              item.tooth.type === 'gold'
                                ? 'url(#oral-debug-gold)'
                                : enamelHex
                            }
                            stroke={isSelected ? '#2563eb' : 'rgba(71,52,48,0.45)'}
                            strokeWidth={isSelected ? 2.2 : 0.9}
                          />
                        )}
                      </g>
                    );
                  })}
                </g>
              </g>

              {/* Protruding tongue tip overlay for TH posture */}
              {oralParams.tongueProtrusion > 0.25 && (
                <ellipse
                  cx={schematic.cx}
                  cy={schematic.cy + 14}
                  rx={Math.max(14, schematic.tongueWidth * 0.42)}
                  ry={8 + oralParams.tongueProtrusion * 9}
                  fill="url(#oral-debug-tongue)"
                  opacity={Math.min(1, oralParams.tongueProtrusion)}
                />
              )}

              {/* Crisp lip border contour */}
              <path
                d={schematic.innerCavityPath}
                fill="none"
                stroke="#d67887"
                strokeWidth={2.2}
                opacity={0.85}
              />
            </svg>
          </div>

          {/* Right column: 12 Viseme Quick Presets */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-800">快速音素与口型预设</span>
              <span className="text-[11px] text-slate-400">点击立即应用到画布</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {ORAL_VISEME_PRESETS.map((vp) => {
                const isMatch =
                  Math.abs(oralParams.openness - vp.pose.openness) < 0.03 &&
                  Math.abs(oralParams.spread - vp.pose.spread) < 0.04 &&
                  Math.abs(oralParams.roundness - vp.pose.roundness) < 0.04 &&
                  Math.abs(oralParams.tongueProtrusion - vp.pose.tongueProtrusion) < 0.05 &&
                  Math.abs(oralParams.labiodental - vp.pose.labiodental) < 0.05;
                return (
                  <button
                    key={vp.id}
                    type="button"
                    onClick={() => {
                      if (!oralDebugActive) onToggleOralDebugActive(true);
                      if (oralDebugAutoCycle) onToggleOralDebugAutoCycle(false);
                      onChangeOralParams({ ...vp.pose });
                    }}
                    className={`rounded-md border px-2 py-1.5 text-left transition-colors cursor-pointer ${
                      isMatch
                        ? 'border-blue-600 bg-blue-50 text-blue-800'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="text-[11px] font-semibold leading-tight whitespace-nowrap truncate">
                      {vp.label}
                    </div>
                    <div className="text-[10px] text-slate-500 leading-tight whitespace-nowrap truncate">
                      {vp.zh}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* 2. Per-Tooth Arch Arranger & Type Editor */}
      <div className="pt-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-semibold text-slate-900">
              单颗牙齿排布与类型自定义（Per-Tooth Arranger）
            </h3>
            <p className="text-[11px] text-slate-500">
              为上下牙列的每一颗牙齿指定类型（普通牙、长尖牙、虎牙、圆牙、方牙、金牙或缺失），支持拖拽式排布顺序、单独伸长与倾斜
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                onChangeDentalConfig({
                  ...dentalConfig,
                  upperShow: !dentalConfig.upperShow,
                })
              }
              className={`rounded-md border px-2 py-1 text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                dentalConfig.upperShow
                  ? 'border-blue-200 bg-blue-50 text-blue-700'
                  : 'border-slate-200 bg-white text-slate-500'
              }`}
            >
              上牙列: {dentalConfig.upperShow ? '显示' : '隐藏'}
            </button>
            <button
              type="button"
              onClick={() =>
                onChangeDentalConfig({
                  ...dentalConfig,
                  lowerShow: !dentalConfig.lowerShow,
                })
              }
              className={`rounded-md border px-2 py-1 text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                dentalConfig.lowerShow
                  ? 'border-blue-200 bg-blue-50 text-blue-700'
                  : 'border-slate-200 bg-white text-slate-500'
              }`}
            >
              下牙列: {dentalConfig.lowerShow ? '显示' : '隐藏'}
            </button>
          </div>
        </div>

        {/* Dental Style Presets */}
        <div className="flex flex-wrap items-center gap-1.5">
          {DENTAL_PRESET_BUTTONS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                onChangeDentalConfig(createDentalPreset(p.id, mouthStyle));
              }}
              className="rounded-md border border-slate-200 bg-slate-50/70 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 transition-colors whitespace-nowrap cursor-pointer"
            >
              {p.label}
            </button>
          ))}
        </div>

        {/* Arch Switcher + Row Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2">
          <div className="inline-flex rounded-md border border-slate-200 bg-white p-0.5 text-xs">
            <button
              type="button"
              onClick={() => {
                setActiveArch('upper');
                setSelectedIndex((i) => Math.min(dentalConfig.upper.length - 1, i));
              }}
              className={`rounded px-2.5 py-1 font-medium transition-colors whitespace-nowrap cursor-pointer ${
                activeArch === 'upper'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              上排牙列 ({dentalConfig.upper.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveArch('lower');
                setSelectedIndex((i) => Math.min(dentalConfig.lower.length - 1, i));
              }}
              className={`rounded px-2.5 py-1 font-medium transition-colors whitespace-nowrap cursor-pointer ${
                activeArch === 'lower'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              下排牙列 ({dentalConfig.lower.length})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleMoveTooth(-1)}
              disabled={safeIndex <= 0}
              className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer whitespace-nowrap"
              title="向左移动当前牙齿排布顺位"
            >
              <ArrowLeft className="h-3 w-3" />
              左移
            </button>
            <button
              type="button"
              onClick={() => handleMoveTooth(1)}
              disabled={safeIndex >= activeRow.length - 1}
              className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer whitespace-nowrap"
              title="向右移动当前牙齿排布顺位"
            >
              右移
              <ArrowRight className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={handleAddTooth}
              disabled={activeRow.length >= 16}
              className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-3 w-3" />
              加一颗
            </button>
            <button
              type="button"
              onClick={handleRemoveTooth}
              disabled={activeRow.length <= 2}
              className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-rose-600 hover:bg-rose-50 disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              <Trash2 className="h-3 w-3" />
              删除
            </button>
          </div>
        </div>

        {/* Clickable Tooth Row Strip */}
        <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
          {activeRow.map((tooth, idx) => {
            const isSel = idx === safeIndex;
            const typeMeta =
              TOOTH_TYPE_OPTIONS.find((o) => o.id === tooth.type) ??
              TOOTH_TYPE_OPTIONS[0];
            const isMissing = !tooth.enabled || tooth.type === 'missing';
            return (
              <button
                key={`${tooth.id}-${idx}`}
                type="button"
                onClick={() => setSelectedIndex(idx)}
                className={`flex flex-col items-center justify-between rounded-lg border px-1 py-1.5 transition-colors cursor-pointer ${
                  isSel
                    ? 'border-blue-600 bg-blue-50/90 text-blue-900'
                    : isMissing
                      ? 'border-dashed border-slate-300 bg-slate-50 text-slate-400 hover:border-slate-400'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                }`}
              >
                <span className="font-mono text-[10px] tabular-nums text-slate-400">
                  #{idx + 1}
                </span>
                <svg viewBox="0 0 28 32" className="my-0.5 h-6 w-5 overflow-visible">
                  {isMissing ? (
                    <rect
                      x={6}
                      y={5}
                      width={16}
                      height={18}
                      rx={3}
                      fill="none"
                      stroke="currentColor"
                      strokeDasharray="2 2"
                      strokeWidth={1.4}
                    />
                  ) : (
                    <path
                      d={buildToothSvgPath(
                        14,
                        activeArch === 'upper' ? 3 : 29,
                        Math.min(20, 14 * tooth.widthScale),
                        Math.min(27, 13 * tooth.heightScale),
                        activeArch === 'upper',
                        tooth
                      )}
                      fill={tooth.type === 'gold' ? '#f59e0b' : '#f8fafc'}
                      stroke={isSel ? '#2563eb' : '#475569'}
                      strokeWidth={1.4}
                    />
                  )}
                </svg>
                <span className="text-[10px] font-medium whitespace-nowrap truncate max-w-full">
                  {typeMeta.shortLabel}
                </span>
              </button>
            );
          })}
        </div>

        {/* Selected Tooth Detailed Inspector */}
        {selectedTooth && (
          <div className="rounded-lg border border-slate-200 bg-slate-50/40 p-4 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs">
                <span className="font-semibold text-slate-900">
                  当前编辑：{activeArch === 'upper' ? '上排' : '下排'}第 {safeIndex + 1} 颗
                </span>
                <span className="text-slate-400">·</span>
                <span className="font-mono text-[11px] tabular-nums text-slate-600">
                  宽 {selectedTooth.widthScale.toFixed(2)}x · 长 {selectedTooth.heightScale.toFixed(2)}x
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleMirrorToPair}
                  className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                  title="将当前牙齿的类型与对称几何复制到另一侧对应牙位"
                >
                  <CopyCheck className="h-3 w-3 text-blue-600" />
                  同步对称牙 (#{activeRow.length - safeIndex})
                </button>
                <button
                  type="button"
                  onClick={handleApplyTypeToArch}
                  className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                >
                  应用到整排
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateSelectedTooth(() =>
                      makeDefaultTooth(activeArch, safeIndex, activeRow.length, mouthStyle)
                    )
                  }
                  className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                >
                  重置此颗
                </button>
              </div>
            </div>

            {/* 7 Tooth Types */}
            <div>
              <div className="mb-1.5 text-[11px] font-medium text-slate-600">
                牙齿形态与材质类型
              </div>
              <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
                {TOOTH_TYPE_OPTIONS.map((opt) => {
                  const active = selectedTooth.type === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleSelectToothType(opt.id)}
                      className={`rounded-md border px-2 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? 'border-blue-600 bg-blue-600 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Individual Tooth Sliders */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-4 gap-y-3">
              <div>
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="tooth-width" className="font-medium text-slate-700">
                    宽度 Width
                  </label>
                  <span className="font-mono tabular-nums text-slate-900">
                    {selectedTooth.widthScale.toFixed(2)}x
                  </span>
                </div>
                <input
                  id="tooth-width"
                  type="range"
                  min={0.45}
                  max={1.8}
                  step={0.02}
                  value={selectedTooth.widthScale}
                  onChange={(e) =>
                    updateSelectedTooth((t) => ({
                      ...t,
                      widthScale: Number(e.target.value),
                    }))
                  }
                  className="mt-1.5 h-1.5 w-full cursor-pointer"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="tooth-height" className="font-medium text-slate-700">
                    长度 / 尖牙伸长
                  </label>
                  <span className="font-mono tabular-nums text-slate-900">
                    {selectedTooth.heightScale.toFixed(2)}x
                  </span>
                </div>
                <input
                  id="tooth-height"
                  type="range"
                  min={0.45}
                  max={2.3}
                  step={0.02}
                  value={selectedTooth.heightScale}
                  onChange={(e) =>
                    updateSelectedTooth((t) => ({
                      ...t,
                      heightScale: Number(e.target.value),
                    }))
                  }
                  className="mt-1.5 h-1.5 w-full cursor-pointer"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="tooth-pointiness" className="font-medium text-slate-700">
                    尖锐度 Pointiness
                  </label>
                  <span className="font-mono tabular-nums text-slate-900">
                    {Math.round(selectedTooth.pointiness * 100)}%
                  </span>
                </div>
                <input
                  id="tooth-pointiness"
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={selectedTooth.pointiness}
                  onChange={(e) =>
                    updateSelectedTooth((t) => ({
                      ...t,
                      pointiness: Number(e.target.value),
                    }))
                  }
                  className="mt-1.5 h-1.5 w-full cursor-pointer"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="tooth-offset-x" className="font-medium text-slate-700">
                    横向偏移 Offset X
                  </label>
                  <span className="font-mono tabular-nums text-slate-900">
                    {selectedTooth.offsetX >= 0 ? '+' : ''}
                    {selectedTooth.offsetX.toFixed(2)}
                  </span>
                </div>
                <input
                  id="tooth-offset-x"
                  type="range"
                  min={-0.45}
                  max={0.45}
                  step={0.02}
                  value={selectedTooth.offsetX}
                  onChange={(e) =>
                    updateSelectedTooth((t) => ({
                      ...t,
                      offsetX: Number(e.target.value),
                    }))
                  }
                  className="mt-1.5 h-1.5 w-full cursor-pointer"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="tooth-offset-y" className="font-medium text-slate-700">
                    牙尖探出 Offset Y
                  </label>
                  <span className="font-mono tabular-nums text-slate-900">
                    {selectedTooth.offsetY >= 0 ? '+' : ''}
                    {selectedTooth.offsetY.toFixed(2)}
                  </span>
                </div>
                <input
                  id="tooth-offset-y"
                  type="range"
                  min={-0.45}
                  max={0.55}
                  step={0.02}
                  value={selectedTooth.offsetY}
                  onChange={(e) =>
                    updateSelectedTooth((t) => ({
                      ...t,
                      offsetY: Number(e.target.value),
                    }))
                  }
                  className="mt-1.5 h-1.5 w-full cursor-pointer"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="tooth-tilt" className="font-medium text-slate-700">
                    倾斜角 Tilt
                  </label>
                  <span className="font-mono tabular-nums text-slate-900">
                    {selectedTooth.tiltDeg > 0 ? '+' : ''}
                    {selectedTooth.tiltDeg.toFixed(1)}°
                  </span>
                </div>
                <input
                  id="tooth-tilt"
                  type="range"
                  min={-28}
                  max={28}
                  step={0.5}
                  value={selectedTooth.tiltDeg}
                  onChange={(e) =>
                    updateSelectedTooth((t) => ({
                      ...t,
                      tiltDeg: Number(e.target.value),
                    }))
                  }
                  className="mt-1.5 h-1.5 w-full cursor-pointer"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 3. Mouth Pose & 3-Part Tongue Articulation Debugger */}
      <div className="pt-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-xs font-semibold text-slate-900">
              口型张合与三维舌位调试（Mouth &amp; 3-Part Tongue Debugger）
            </h3>
            <p className="text-[11px] text-slate-500">
              直接拖动参数调试张口、圆唇、咬唇以及舌体升降、卷曲、贴腭与吐舌
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-4 gap-y-3">
          {(
            [
              {
                key: 'openness',
                label: '张口幅度 Openness',
                min: 0,
                max: 1,
                step: 0.01,
                fmt: (v: number) => `${Math.round(v * 100)}%`,
              },
              {
                key: 'spread',
                label: '嘴角展收 Spread',
                min: -0.55,
                max: 0.85,
                step: 0.01,
                fmt: (v: number) => `${v >= 0 ? '+' : ''}${Math.round(v * 100)}%`,
              },
              {
                key: 'roundness',
                label: '圆唇嘟嘴 Roundness',
                min: 0,
                max: 1,
                step: 0.01,
                fmt: (v: number) => `${Math.round(v * 100)}%`,
              },
              {
                key: 'lipPress',
                label: '双唇抿紧 Lip Press',
                min: 0,
                max: 1,
                step: 0.01,
                fmt: (v: number) => `${Math.round(v * 100)}%`,
              },
              {
                key: 'labiodental',
                label: '上齿咬唇 Labiodental',
                min: 0,
                max: 1,
                step: 0.01,
                fmt: (v: number) => `${Math.round(v * 100)}%`,
              },
              {
                key: 'tongueLift',
                label: '舌体抬升 Tongue Lift',
                min: 0,
                max: 1,
                step: 0.01,
                fmt: (v: number) => `${Math.round(v * 100)}%`,
              },
              {
                key: 'tongueCurl',
                label: '舌尖卷曲 Tongue Curl',
                min: 0,
                max: 1,
                step: 0.01,
                fmt: (v: number) => `${Math.round(v * 100)}%`,
              },
              {
                key: 'tongueBlade',
                label: '舌面贴腭 Tongue Blade',
                min: 0,
                max: 1,
                step: 0.01,
                fmt: (v: number) => `${Math.round(v * 100)}%`,
              },
              {
                key: 'tongueProtrusion',
                label: '吐舌伸出 Protrusion',
                min: 0,
                max: 1,
                step: 0.01,
                fmt: (v: number) => `${Math.round(v * 100)}%`,
              },
            ] as const
          ).map((ctrl) => {
            const val = oralParams[ctrl.key];
            return (
              <div key={ctrl.key}>
                <div className="flex items-center justify-between text-xs">
                  <label
                    htmlFor={`oral-dbg-${ctrl.key}`}
                    className="font-medium text-slate-700"
                  >
                    {ctrl.label}
                  </label>
                  <span className="font-mono tabular-nums text-slate-900">
                    {ctrl.fmt(val)}
                  </span>
                </div>
                <input
                  id={`oral-dbg-${ctrl.key}`}
                  type="range"
                  min={ctrl.min}
                  max={ctrl.max}
                  step={ctrl.step}
                  value={val}
                  onChange={(e) => {
                    if (!oralDebugActive) onToggleOralDebugActive(true);
                    if (oralDebugAutoCycle) onToggleOralDebugAutoCycle(false);
                    onChangeOralParams({
                      ...oralParams,
                      [ctrl.key]: Number(e.target.value),
                    });
                  }}
                  className="mt-1.5 h-1.5 w-full cursor-pointer"
                />
              </div>
            );
          })}
        </div>
      </div>

      {/* 3.5 Big Laugh & O-Pucker Expressive Mouth Config */}
      <div className="pt-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-semibold text-slate-900">
              大笑与 O 型嘟嘴专项配置（Big Laugh &amp; O-Pucker Config）
            </h3>
            <p className="text-[11px] text-slate-500">
              强化大笑时的横向拉伸、上扬嘴角、上排亮齿与提肌笑纹，以及 O 型嘟嘴时的紧缩圆孔、唇缘前凸高光与牙齿内隐
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Big Laugh Card */}
          <div className="rounded-xl border border-amber-200/80 bg-amber-50/40 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-amber-950">大笑配置（Big Laugh）</div>
                <div className="text-[10.5px] text-amber-800/80">
                  控制开心/欢呼及高展唇口型的横向张力、嘴角上挑弧度与露齿亮度
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const preset = ORAL_VISEME_PRESETS.find((p) => p.id === 'big-laugh');
                    if (preset) {
                      onToggleOralDebugActive(true);
                      onToggleOralDebugAutoCycle(false);
                      onChangeOralParams(preset.pose);
                    }
                  }}
                  className="rounded-md border border-amber-300 bg-amber-100 px-2 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-200 cursor-pointer whitespace-nowrap"
                >
                  预览大笑口型
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChangeMouthExpressiveConfig({
                      ...mouthExpressiveConfig,
                      bigLaugh: { ...DEFAULT_BIG_LAUGH_CONFIG },
                    })
                  }
                  className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                >
                  重置
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2.5">
              {(
                [
                  {
                    key: 'widthBoost',
                    label: '大笑展宽 Width Boost',
                    min: 0.7,
                    max: 2.2,
                    step: 0.05,
                    fmt: (v: number) => `${v.toFixed(2)}x`,
                  },
                  {
                    key: 'cornerLift',
                    label: '嘴角上扬 Corner Lift',
                    min: 0,
                    max: 2.5,
                    step: 0.05,
                    fmt: (v: number) => `${v.toFixed(2)}x`,
                  },
                  {
                    key: 'upperTeethReveal',
                    label: '上齿外露 Teeth Reveal',
                    min: 0,
                    max: 2.2,
                    step: 0.05,
                    fmt: (v: number) => `${v.toFixed(2)}x`,
                  },
                  {
                    key: 'cheekLift',
                    label: '苹果肌笑纹 Cheek Lift',
                    min: 0,
                    max: 2.2,
                    step: 0.05,
                    fmt: (v: number) => `${v.toFixed(2)}x`,
                  },
                  {
                    key: 'emotionCoupling',
                    label: '情绪联动 Emotion Link',
                    min: 0,
                    max: 1.5,
                    step: 0.05,
                    fmt: (v: number) => `${Math.round(v * 100)}%`,
                  },
                  {
                    key: 'idleAmount',
                    label: '待机大笑幅度 Idle Laugh',
                    min: 0,
                    max: 1,
                    step: 0.02,
                    fmt: (v: number) => `${Math.round(v * 100)}%`,
                  },
                ] as const
              ).map((ctrl) => {
                const val = mouthExpressiveConfig.bigLaugh[ctrl.key];
                return (
                  <div key={ctrl.key}>
                    <div className="flex items-center justify-between text-[11.5px]">
                      <label htmlFor={`expr-laugh-${ctrl.key}`} className="font-medium text-slate-700">
                        {ctrl.label}
                      </label>
                      <span className="font-mono tabular-nums text-slate-900">{ctrl.fmt(val)}</span>
                    </div>
                    <input
                      id={`expr-laugh-${ctrl.key}`}
                      type="range"
                      min={ctrl.min}
                      max={ctrl.max}
                      step={ctrl.step}
                      value={val}
                      onChange={(e) =>
                        onChangeMouthExpressiveConfig({
                          ...mouthExpressiveConfig,
                          bigLaugh: {
                            ...mouthExpressiveConfig.bigLaugh,
                            [ctrl.key]: Number(e.target.value),
                          },
                        })
                      }
                      className="mt-1 h-1.5 w-full accent-amber-600 cursor-pointer"
                    />
                  </div>
                );
              })}
            </div>
          </div>

          {/* O-Pucker Card */}
          <div className="rounded-xl border border-rose-200/80 bg-rose-50/40 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-rose-950">O 型嘟嘴配置（O-Pucker）</div>
                <div className="text-[10.5px] text-rose-800/80">
                  突破横向最小限制实现紧缩圆孔，增强唇瓣前凸高光圈、收角褶皱与齿列内退
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const preset = ORAL_VISEME_PRESETS.find((p) => p.id === 'o-pucker');
                    if (preset) {
                      onToggleOralDebugActive(true);
                      onToggleOralDebugAutoCycle(false);
                      onChangeOralParams(preset.pose);
                    }
                  }}
                  className="rounded-md border border-rose-300 bg-rose-100 px-2 py-1 text-[11px] font-semibold text-rose-900 hover:bg-rose-200 cursor-pointer whitespace-nowrap"
                >
                  预览 O 型嘟嘴
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const preset = ORAL_VISEME_PRESETS.find((p) => p.id === 'kiss-pout');
                    if (preset) {
                      onToggleOralDebugActive(true);
                      onToggleOralDebugAutoCycle(false);
                      onChangeOralParams(preset.pose);
                    }
                  }}
                  className="rounded-md border border-rose-200 bg-white px-2 py-1 text-[11px] font-medium text-rose-800 hover:bg-rose-100 cursor-pointer whitespace-nowrap"
                >
                  紧缩嘟嘴
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChangeMouthExpressiveConfig({
                      ...mouthExpressiveConfig,
                      oPucker: { ...DEFAULT_O_PUCKER_CONFIG },
                    })
                  }
                  className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                >
                  重置
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2.5">
              {(
                [
                  {
                    key: 'pinchStrength',
                    label: '聚拢收窄 Pinch Width',
                    min: 0.4,
                    max: 2.2,
                    step: 0.05,
                    fmt: (v: number) => `${v.toFixed(2)}x`,
                  },
                  {
                    key: 'ringRoundness',
                    label: '圆孔弧度 O-Ring Shape',
                    min: 0.4,
                    max: 2.2,
                    step: 0.05,
                    fmt: (v: number) => `${v.toFixed(2)}x`,
                  },
                  {
                    key: 'lipProtrusion',
                    label: '嘟唇外凸 Lip Cushion',
                    min: 0,
                    max: 2.2,
                    step: 0.05,
                    fmt: (v: number) => `${v.toFixed(2)}x`,
                  },
                  {
                    key: 'teethRecession',
                    label: '牙齿内隐 Teeth Hide',
                    min: 0,
                    max: 1,
                    step: 0.02,
                    fmt: (v: number) => `${Math.round(v * 100)}%`,
                  },
                  {
                    key: 'emotionCoupling',
                    label: '惊讶/害羞联动 Emotion',
                    min: 0,
                    max: 1.5,
                    step: 0.05,
                    fmt: (v: number) => `${Math.round(v * 100)}%`,
                  },
                  {
                    key: 'idleAmount',
                    label: '待机嘟嘴幅度 Idle Pout',
                    min: 0,
                    max: 1,
                    step: 0.02,
                    fmt: (v: number) => `${Math.round(v * 100)}%`,
                  },
                ] as const
              ).map((ctrl) => {
                const val = mouthExpressiveConfig.oPucker[ctrl.key];
                return (
                  <div key={ctrl.key}>
                    <div className="flex items-center justify-between text-[11.5px]">
                      <label htmlFor={`expr-pucker-${ctrl.key}`} className="font-medium text-slate-700">
                        {ctrl.label}
                      </label>
                      <span className="font-mono tabular-nums text-slate-900">{ctrl.fmt(val)}</span>
                    </div>
                    <input
                      id={`expr-pucker-${ctrl.key}`}
                      type="range"
                      min={ctrl.min}
                      max={ctrl.max}
                      step={ctrl.step}
                      value={val}
                      onChange={(e) =>
                        onChangeMouthExpressiveConfig({
                          ...mouthExpressiveConfig,
                          oPucker: {
                            ...mouthExpressiveConfig.oPucker,
                            [ctrl.key]: Number(e.target.value),
                          },
                        })
                      }
                      className="mt-1 h-1.5 w-full accent-rose-600 cursor-pointer"
                    />
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* 4. Global Oral Rig & Enamel Mechanics */}
      <div className="pt-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-slate-900">
            全局口腔结构与响应参数（Global Oral Rig）
          </h3>
          <div className="inline-flex flex-wrap rounded-md border border-slate-200 bg-slate-50 p-0.5 text-[11px]">
            {(['lips', 'muzzle', 'beak', 'anime', 'chibi', 'cartoon'] as const).map((ms) => (
              <button
                key={ms}
                type="button"
                onClick={() => onChangeMouthStyle(ms)}
                className={`rounded px-2 py-0.5 font-medium capitalize transition-colors cursor-pointer ${
                  mouthStyle === ms
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-white'
                }`}
              >
                {ms}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-4 gap-y-3">
          <div>
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="oral-enamel-bright" className="font-medium text-slate-700">
                牙釉亮度 Enamel
              </label>
              <span className="font-mono tabular-nums text-slate-900">
                {Math.round((dentalConfig.enamelBright ?? 1) * 100)}%
              </span>
            </div>
            <input
              id="oral-enamel-bright"
              type="range"
              min={0.65}
              max={1.25}
              step={0.02}
              value={dentalConfig.enamelBright ?? 1.0}
              onChange={(e) =>
                onChangeDentalConfig({
                  ...dentalConfig,
                  enamelBright: Number(e.target.value),
                })
              }
              className="mt-1.5 h-1.5 w-full cursor-pointer"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="oral-teeth-balance" className="font-medium text-slate-700">
                上下牙露齿比 Teeth Balance
              </label>
              <span className="font-mono tabular-nums text-slate-900">
                {teethBalance.toFixed(2)}x
              </span>
            </div>
            <input
              id="oral-teeth-balance"
              type="range"
              min={0.7}
              max={1.3}
              step={0.05}
              value={teethBalance}
              onChange={(e) => onChangeTeethBalance(Number(e.target.value))}
              className="mt-1.5 h-1.5 w-full cursor-pointer"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="oral-teeth-gap" className="font-medium text-slate-700">
                牙列间距 Teeth Gap
              </label>
              <span className="font-mono tabular-nums text-slate-900">
                {teethGap.toFixed(2)}x
              </span>
            </div>
            <input
              id="oral-teeth-gap"
              type="range"
              min={-2}
              max={3}
              step={0.05}
              value={teethGap}
              onChange={(e) => onChangeTeethGap(Number(e.target.value))}
              className="mt-1.5 h-1.5 w-full cursor-pointer"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="oral-sensitivity" className="font-medium text-slate-700">
                音频驱动灵敏度
              </label>
              <span className="font-mono tabular-nums text-slate-900">
                {sensitivity.toFixed(2)}x
              </span>
            </div>
            <input
              id="oral-sensitivity"
              type="range"
              min={0}
              max={2.2}
              step={0.05}
              value={sensitivity}
              onChange={(e) => onChangeSensitivity(Number(e.target.value))}
              className="mt-1.5 h-1.5 w-full cursor-pointer"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="oral-response" className="font-medium text-slate-700">
                下颌追踪响应 Jaw Response
              </label>
              <span className="font-mono tabular-nums text-slate-900">
                {mouthResponse.toFixed(2)}x
              </span>
            </div>
            <input
              id="oral-response"
              type="range"
              min={0.5}
              max={2.5}
              step={0.05}
              value={mouthResponse}
              onChange={(e) => onChangeMouthResponse(Number(e.target.value))}
              className="mt-1.5 h-1.5 w-full cursor-pointer"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="oral-damping" className="font-medium text-slate-700">
                防抖阻尼 Damping
              </label>
              <span className="font-mono tabular-nums text-slate-900">
                {Math.round(mouthDamping * 100)}%
              </span>
            </div>
            <input
              id="oral-damping"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={mouthDamping}
              onChange={(e) => onChangeMouthDamping(Number(e.target.value))}
              className="mt-1.5 h-1.5 w-full cursor-pointer"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="oral-smoothing" className="font-medium text-slate-700">
                时间平滑 Smoothing
              </label>
              <span className="font-mono tabular-nums text-slate-900">
                {Math.round(smoothing * 100)}%
              </span>
            </div>
            <input
              id="oral-smoothing"
              type="range"
              min={0}
              max={0.85}
              step={0.05}
              value={smoothing}
              onChange={(e) => onChangeSmoothing(Number(e.target.value))}
              className="mt-1.5 h-1.5 w-full cursor-pointer"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
