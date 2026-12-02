import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Paintbrush,
  Eraser,
  Undo2,
  Trash2,
  Check,
  X,
  Sparkles,
  Shield,
  Glasses,
} from 'lucide-react';
import type { FaceLandmarks, Point2D } from '../types';
import {
  getGlassesConfig,
  setLivePaintedMaskRaster,
} from '../lib/anchorStorage';

export interface GlassesMaskPainterProps {
  landmarks: FaceLandmarks;
  zoom?: number;
  maskDataUrl?: string;
  onUpdateMask: (dataUrl: string | undefined) => void;
  onClose: () => void;
}

const CANVAS_RES = 1000;

export function GlassesMaskPainter({
  landmarks,
  zoom = 1,
  maskDataUrl,
  onUpdateMask,
  onClose,
}: GlassesMaskPainterProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cursorCanvasRef = useRef<SVGSVGElement | null>(null);

  const [tool, setTool] = useState<'brush' | 'eraser'>('brush');
  const [brushSize, setBrushSize] = useState<number>(20);
  const [maskOpacity, setMaskOpacity] = useState<number>(0.75);
  const [canUndo, setCanUndo] = useState<boolean>(false);
  const [isPointerInside, setIsPointerInside] = useState<boolean>(false);
  const [cursorPos, setCursorPos] = useState<Point2D>({ x: 500, y: 500 });

  const historyRef = useRef<ImageData[]>([]);
  const isDrawingRef = useRef<boolean>(false);
  const lastPointRef = useRef<Point2D | null>(null);
  const activePointerIdRef = useRef<number | null>(null);

  // Synchronize canvas to dataUrl & fast raster
  const syncMaskToApp = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Check if canvas has any painted pixels
    const imgData = ctx.getImageData(0, 0, CANVAS_RES, CANVAS_RES);
    const data = imgData.data;
    let hasPixels = false;

    // Create a 500x500 downsampled alpha raster for 60fps deformation checks
    const rasterW = 500;
    const rasterH = 500;
    const alphaRaster = new Uint8Array(rasterW * rasterH);

    for (let ry = 0; ry < rasterH; ry++) {
      const srcY = ry * 2;
      const rowOffset = srcY * CANVAS_RES * 4;
      const rasterRowOffset = ry * rasterW;
      for (let rx = 0; rx < rasterW; rx++) {
        const srcX = rx * 2;
        const srcIdx = rowOffset + srcX * 4;
        const a = data[srcIdx + 3];
        if (a > 20) {
          hasPixels = true;
          alphaRaster[rasterRowOffset + rx] = 255;
        }
      }
    }

    if (!hasPixels) {
      onUpdateMask(undefined);
      return;
    }

    const nextDataUrl = canvas.toDataURL('image/png');
    setLivePaintedMaskRaster(nextDataUrl, rasterW, rasterH, alphaRaster);
    onUpdateMask(nextDataUrl);
  }, [onUpdateMask]);

  // Push current canvas state to undo history
  const pushHistory = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const snapshot = ctx.getImageData(0, 0, CANVAS_RES, CANVAS_RES);
    historyRef.current.push(snapshot);
    if (historyRef.current.length > 25) {
      historyRef.current.shift();
    }
    setCanUndo(historyRef.current.length > 0);
  }, []);

  const handleUndo = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const last = historyRef.current.pop();
    if (!last) return;
    ctx.putImageData(last, 0, 0);
    setCanUndo(historyRef.current.length > 0);
    syncMaskToApp();
  }, [syncMaskToApp]);

  // Load initial mask on mount
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, CANVAS_RES, CANVAS_RES);

    if (maskDataUrl && maskDataUrl.length > 20) {
      const img = new Image();
      img.onload = () => {
        ctx.clearRect(0, 0, CANVAS_RES, CANVAS_RES);
        ctx.drawImage(img, 0, 0, CANVAS_RES, CANVAS_RES);
        syncMaskToApp();
      };
      img.src = maskDataUrl;
    }
  }, [maskDataUrl, syncMaskToApp]);

  // Keyboard shortcut Ctrl+Z / Cmd+Z for Undo
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z')) {
        e.preventDefault();
        handleUndo();
      } else if (e.key === 'b' || e.key === 'B') {
        setTool('brush');
      } else if (e.key === 'e' || e.key === 'E') {
        setTool('eraser');
      } else if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, onClose]);

  // Stamp current geometric glasses frame (lenses, bridge, temples) onto mask
  const handleStampGeometricFrame = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    pushHistory();

    const glassesCfg = getGlassesConfig(landmarks);
    const rimThick = glassesCfg.rimThickness;
    const leftLens = glassesCfg.left;
    const rightLens = glassesCfg.right;
    const bridgeY =
      (leftLens.cy + rightLens.cy) * 0.5 + glassesCfg.bridgeYOffset * leftLens.ry;

    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#f59e0b';
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = rimThick * 1.35;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Bridge
    if (glassesCfg.bridgeWidth > 0) {
      const leftInnerX = leftLens.cx + leftLens.rx * 0.85;
      const rightInnerX = rightLens.cx - rightLens.rx * 0.85;
      ctx.beginPath();
      ctx.lineWidth = Math.max(6, glassesCfg.bridgeWidth + rimThick * 0.5);
      ctx.moveTo(leftInnerX, bridgeY);
      ctx.lineTo(rightInnerX, bridgeY);
      ctx.stroke();
    }

    // Temples
    if (glassesCfg.templeLength > 0) {
      const leftOuterX = leftLens.cx - leftLens.rx;
      const rightOuterX = rightLens.cx + rightLens.rx;
      const templeY = leftLens.cy - leftLens.ry * 0.25;
      ctx.lineWidth = Math.max(6, rimThick * 0.9);
      ctx.beginPath();
      ctx.moveTo(leftOuterX, templeY);
      ctx.lineTo(leftOuterX - glassesCfg.templeLength, templeY);
      ctx.moveTo(rightOuterX, templeY);
      ctx.lineTo(rightOuterX + glassesCfg.templeLength, templeY);
      ctx.stroke();
    }

    // Lenses
    const drawLensRim = (lens: typeof leftLens) => {
      ctx.save();
      ctx.translate(lens.cx, lens.cy);
      ctx.rotate((lens.tiltDeg * Math.PI) / 180);

      const isRect =
        glassesCfg.preset === 'rectangular' ||
        glassesCfg.preset === 'square' ||
        lens.cornerRadius < 0.75;
      const cr = Math.min(lens.rx, lens.ry) * Math.max(0.15, lens.cornerRadius);

      ctx.lineWidth = rimThick * 1.5;
      ctx.beginPath();
      if (isRect) {
        if (ctx.roundRect) {
          ctx.roundRect(-lens.rx, -lens.ry, lens.rx * 2, lens.ry * 2, cr);
        } else {
          ctx.rect(-lens.rx, -lens.ry, lens.rx * 2, lens.ry * 2);
        }
      } else {
        ctx.ellipse(0, 0, lens.rx, lens.ry, 0, 0, Math.PI * 2);
      }
      ctx.stroke();

      ctx.restore();
    };

    drawLensRim(leftLens);
    drawLensRim(rightLens);

    ctx.restore();
    syncMaskToApp();
  }, [landmarks, pushHistory, syncMaskToApp]);

  // Clear entire mask
  const handleClearMask = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    pushHistory();
    ctx.clearRect(0, 0, CANVAS_RES, CANVAS_RES);
    syncMaskToApp();
  }, [pushHistory, syncMaskToApp]);

  // Coordinate helper: clientX, clientY -> 0..1000 space
  const getCanvasPoint = (clientX: number, clientY: number): Point2D | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const x = Math.max(0, Math.min(CANVAS_RES, ((clientX - rect.left) / rect.width) * CANVAS_RES));
    const y = Math.max(0, Math.min(CANVAS_RES, ((clientY - rect.top) / rect.height) * CANVAS_RES));
    return { x, y };
  };

  const drawSegment = (p1: Point2D, p2: Point2D) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = brushSize * 2;

    if (tool === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.strokeStyle = 'rgba(0, 0, 0, 1)';
      ctx.fillStyle = 'rgba(0, 0, 0, 1)';
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = '#f59e0b';
      ctx.fillStyle = '#f59e0b';
    }

    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(p2.x, p2.y, brushSize, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  };

  // Pointer event handlers
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const pt = getCanvasPoint(e.clientX, e.clientY);
    if (!pt) return;

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture errors on synthetic pointers
    }

    activePointerIdRef.current = e.pointerId;
    isDrawingRef.current = true;
    lastPointRef.current = pt;
    setCursorPos(pt);

    pushHistory();
    drawSegment(pt, pt);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getCanvasPoint(e.clientX, e.clientY);
    if (pt) {
      setCursorPos(pt);
      setIsPointerInside(true);
    }

    if (!isDrawingRef.current || e.pointerId !== activePointerIdRef.current) return;
    if (!pt || !lastPointRef.current) return;

    drawSegment(lastPointRef.current, pt);
    lastPointRef.current = pt;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || e.pointerId !== activePointerIdRef.current) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    isDrawingRef.current = false;
    lastPointRef.current = null;
    activePointerIdRef.current = null;
    syncMaskToApp();
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLCanvasElement>) => {
    handlePointerUp(e);
  };

  // Render floating cursor indicator ring
  const invScale = 1 / Math.max(1, Math.pow(zoom, 0.72));
  const radiusNorm = brushSize;

  return (
    <div className="absolute inset-0 z-30 select-none overflow-hidden">
      {/* Background Dimming for High Contrast Drawing */}
      <div className="pointer-events-none absolute inset-0 bg-slate-950/25" />

      {/* Main Drawing Canvas (0..1000 space) */}
      <canvas
        ref={canvasRef}
        width={CANVAS_RES}
        height={CANVAS_RES}
        style={{ opacity: maskOpacity }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onPointerEnter={() => setIsPointerInside(true)}
        onPointerLeave={() => setIsPointerInside(false)}
        className="absolute inset-0 h-full w-full touch-none cursor-none"
      />

      {/* Floating Brush Cursor SVG Overlay */}
      {isPointerInside && (
        <svg
          ref={cursorCanvasRef}
          viewBox="0 0 1000 1000"
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          <circle
            cx={cursorPos.x}
            cy={cursorPos.y}
            r={radiusNorm}
            fill={tool === 'eraser' ? 'rgba(239, 68, 68, 0.20)' : 'rgba(245, 158, 11, 0.25)'}
            stroke={tool === 'eraser' ? '#ef4444' : '#f59e0b'}
            strokeWidth={2 * invScale}
            strokeDasharray={tool === 'eraser' ? `${4 * invScale} ${3 * invScale}` : undefined}
          />
          <circle
            cx={cursorPos.x}
            cy={cursorPos.y}
            r={2.5 * invScale}
            fill="#ffffff"
          />
        </svg>
      )}

      {/* Top Header Badge */}
      <div className="pointer-events-none absolute inset-x-0 top-3 flex justify-center px-3">
        <div className="flex items-center gap-2 rounded-full border border-amber-400/80 bg-slate-900/90 px-3.5 py-1 text-xs font-semibold text-amber-200 shadow-lg backdrop-blur-md">
          <Paintbrush className="h-3.5 w-3.5 text-amber-400" />
          <span>Interactive Glasses Mask Painter (手绘镜框保护遮罩)</span>
          <span className="text-[10px] font-normal text-slate-400 border-l border-white/20 pl-2">
            Painted amber regions freeze &amp; exclude facial deformation
          </span>
        </div>
      </div>

      {/* Floating Bottom Toolbar Dock */}
      <div className="absolute inset-x-0 bottom-3 flex justify-center px-3 pointer-events-auto">
        <div className="flex flex-wrap items-center justify-center gap-2 rounded-xl border border-white/20 bg-slate-900/95 p-2 text-xs text-white shadow-2xl backdrop-blur-md">
          {/* Tool Mode: Brush vs Eraser */}
          <div className="flex items-center rounded-lg bg-white/10 p-0.5">
            <button
              type="button"
              onClick={() => setTool('brush')}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-all cursor-pointer ${
                tool === 'brush'
                  ? 'bg-amber-500 text-slate-950 shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
              title="Paint protection mask (B)"
            >
              <Paintbrush className="h-3.5 w-3.5" />
              Brush (画笔)
            </button>
            <button
              type="button"
              onClick={() => setTool('eraser')}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-all cursor-pointer ${
                tool === 'eraser'
                  ? 'bg-rose-500 text-white shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
              title="Erase mask (E)"
            >
              <Eraser className="h-3.5 w-3.5" />
              Eraser (橡皮擦)
            </button>
          </div>

          {/* Brush Size Presets */}
          <div className="flex items-center gap-1 border-l border-white/15 pl-2">
            <span className="text-[10.5px] font-medium text-slate-400">Size:</span>
            {[8, 16, 28, 44, 60].map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => setBrushSize(sz)}
                className={`rounded px-1.5 py-0.5 text-[10.5px] font-mono font-medium transition-colors cursor-pointer ${
                  brushSize === sz
                    ? 'bg-white text-slate-950 font-bold'
                    : 'bg-white/10 text-slate-300 hover:bg-white/20'
                }`}
              >
                {sz}
              </button>
            ))}
          </div>

          {/* Mask Opacity Slider */}
          <div className="flex items-center gap-1.5 border-l border-white/15 pl-2">
            <span className="text-[10.5px] font-medium text-slate-400">Opacity:</span>
            <input
              type="range"
              min={0.25}
              max={1.0}
              step={0.05}
              value={maskOpacity}
              onChange={(e) => setMaskOpacity(Number(e.target.value))}
              className="h-1.5 w-16 cursor-pointer accent-amber-500"
              title="Adjust mask preview opacity to see the portrait underneath"
            />
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-1.5 border-l border-white/15 pl-2">
            {/* Undo */}
            <button
              type="button"
              onClick={handleUndo}
              disabled={!canUndo}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors cursor-pointer ${
                canUndo
                  ? 'bg-white/10 text-slate-200 hover:bg-white/20'
                  : 'bg-white/5 text-slate-500 cursor-not-allowed'
              }`}
              title="Undo stroke (Ctrl+Z)"
            >
              <Undo2 className="h-3.5 w-3.5" />
              Undo
            </button>

            {/* Stamp Geometric Frame */}
            <button
              type="button"
              onClick={handleStampGeometricFrame}
              className="inline-flex items-center gap-1 rounded-md border border-amber-500/50 bg-amber-500/20 px-2 py-1 text-xs font-medium text-amber-200 hover:bg-amber-500/35 transition-colors cursor-pointer"
              title="Stamp current geometric glasses frame onto the paint canvas"
            >
              <Glasses className="h-3.5 w-3.5" />
              Stamp Frame (转印镜框)
            </button>

            {/* Clear All */}
            <button
              type="button"
              onClick={handleClearMask}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-300 hover:bg-white/10 hover:text-rose-300 transition-colors cursor-pointer"
              title="Clear all painted mask"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear
            </button>

            {/* Done / Exit */}
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-3 py-1 text-xs font-bold text-white hover:bg-emerald-500 shadow-md transition-colors cursor-pointer"
              title="Save mask and finish painting"
            >
              <Check className="h-3.5 w-3.5" />
              Done (完成)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
