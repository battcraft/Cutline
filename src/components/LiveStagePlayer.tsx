import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  FileCode2,
  Pause,
  Play,
  RotateCcw,
  Rewind,
  Volume2,
  VolumeX,
  MessageSquareText,
} from 'lucide-react';
import rough from 'roughjs';
import { ENGINE_LABELS } from '../data/skillsCatalog';
import type { BeatVectorIcon, ProductionPlan, StoryBeat, VisualEngineId } from '../types/studio';
import { buildHyperFramesHtml } from '../utils/hyperframesExport';
import { buildManimPythonScript } from '../utils/manimExporter';
import { renderPixelFxLayer } from '../utils/pixelFxRenderer';
import { soundEngine } from '../utils/soundEngine';

const vectorImageCache = new Map<string, HTMLImageElement | 'loading' | 'error'>();
const beatRasterCache = new Map<string, HTMLImageElement | 'loading' | 'error'>();

function getCachedVectorImage(
  icon: BeatVectorIcon | undefined,
  colorHex: string
): HTMLImageElement | null {
  if (!icon || !icon.pack || !icon.name) return null;
  const cleanColor = /^#[0-9a-fA-F]{3,8}$/.test(colorHex) ? colorHex : '#F8FAFC';
  const key = `${icon.pack}:${icon.name}:${cleanColor}`;
  const existing = vectorImageCache.get(key);
  if (existing instanceof HTMLImageElement && existing.complete && existing.naturalWidth > 0) {
    return existing;
  }
  if (existing === 'loading' || existing === 'error') {
    return null;
  }
  vectorImageCache.set(key, 'loading');
  const img = new Image();
  img.onload = () => {
    vectorImageCache.set(key, img);
  };
  img.onerror = () => {
    vectorImageCache.set(key, 'error');
  };
  img.src = `/api/vectors/svg?pack=${encodeURIComponent(icon.pack)}&name=${encodeURIComponent(
    icon.name
  )}&color=${encodeURIComponent(cleanColor)}`;
  return null;
}

function getCachedBeatImage(url: string | undefined): HTMLImageElement | null {
  if (!url) return null;
  const existing = beatRasterCache.get(url);
  if (existing instanceof HTMLImageElement && existing.complete && existing.naturalWidth > 0) {
    return existing;
  }
  if (existing === 'loading' || existing === 'error') {
    return null;
  }
  beatRasterCache.set(url, 'loading');
  const img = new Image();
  img.onload = () => {
    beatRasterCache.set(url, img);
  };
  img.onerror = () => {
    beatRasterCache.set(url, 'error');
  };
  img.src = url;
  return null;
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  zoom = 1.04,
  panX = 0,
  panY = 0
) {
  const iw = img.naturalWidth || 16;
  const ih = img.naturalHeight || 9;
  const boxRatio = dw / dh;
  const imgRatio = iw / ih;
  let sw = iw;
  let sh = ih;
  let sx = 0;
  let sy = 0;
  if (imgRatio > boxRatio) {
    sw = ih * boxRatio;
    sx = (iw - sw) * 0.5;
  } else {
    sh = iw / boxRatio;
    sy = (ih - sh) * 0.5;
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(dx, dy, dw, dh);
  ctx.clip();
  const zw = dw * zoom;
  const zh = dh * zoom;
  const ox = dx - (zw - dw) * 0.5 + panX;
  const oy = dy - (zh - dh) * 0.5 + panY;
  ctx.drawImage(img, sx, sy, sw, sh, ox, oy, zw, zh);
  ctx.restore();
}

interface LiveStagePlayerProps {
  plan: ProductionPlan;
  activeBeatIndex: number;
  onBeatChange: (index: number) => void;
  onEngineOverride: (engine: VisualEngineId) => void;
  compact?: boolean;
  syncAction?: { type: 'play' | 'pause' | 'restart'; seq: number };
}

function easeOutExpo(x: number): number {
  return x === 1 ? 1 : 1 - Math.pow(2, -10 * x);
}

function springEase(x: number): number {
  const c4 = (2 * Math.PI) / 4.2;
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  return 1 - Math.pow(2, -7 * x) * Math.cos(x * 7 * c4 * 0.45);
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function formatTimecode(sec: number): string {
  const clamped = Math.max(0, sec);
  const mins = Math.floor(clamped / 60);
  const rem = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${rem.toFixed(1).padStart(4, '0')}`;
}

export function LiveStagePlayer({
  plan,
  activeBeatIndex,
  onBeatChange,
  onEngineOverride,
  compact = false,
  syncAction,
}: LiveStagePlayerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isReversed, setIsReversed] = useState(false);
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [isRecording, setIsRecording] = useState(false);
  const [exportMessage, setExportMessage] = useState<string | null>(null);

  const timeRef = useRef(0);
  const lastBeatIdxRef = useRef(-1);
  const pulseStepRef = useRef(-1);

  useEffect(() => {
    if (!syncAction || syncAction.seq === 0) return;
    if (syncAction.type === 'play') {
      setIsPlaying(true);
    } else if (syncAction.type === 'pause') {
      setIsPlaying(false);
    } else if (syncAction.type === 'restart') {
      timeRef.current = 0;
      setCurrentTime(0);
      setIsPlaying(true);
    }
  }, [syncAction]);

  const totalDuration = useMemo(() => {
    const sum = plan.beats.reduce((acc, b) => acc + Math.max(1, b.durationSec), 0);
    return Math.max(1, sum);
  }, [plan.beats]);

  const beatSpans = useMemo(() => {
    let cursor = 0;
    return plan.beats.map((b, i) => {
      const start = cursor;
      const dur = Math.max(1, b.durationSec);
      cursor += dur;
      return { beat: b, index: i, start, end: cursor, dur };
    });
  }, [plan.beats]);

  const dims = useMemo(() => {
    if (plan.aspectRatio === '9:16') return { w: 540, h: 960 };
    if (plan.aspectRatio === '1:1') return { w: 720, h: 720 };
    return { w: 1280, h: 720 };
  }, [plan.aspectRatio]);

  // Jump timeline when user clicks a beat card externally
  useEffect(() => {
    const span = beatSpans[activeBeatIndex];
    if (!span) return;
    if (timeRef.current < span.start || timeRef.current > span.end) {
      timeRef.current = span.start + 0.05;
      setCurrentTime(timeRef.current);
    }
  }, [activeBeatIndex, beatSpans]);

  useEffect(() => {
    if (!voiceEnabled) {
      soundEngine.stopNarration();
    }
    return () => {
      soundEngine.stopNarration();
    };
  }, [voiceEnabled]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();

    const drawFrame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      if (isPlaying) {
        timeRef.current += isReversed ? -dt : dt;
        if (timeRef.current >= totalDuration) {
          timeRef.current = 0;
        } else if (timeRef.current < 0) {
          timeRef.current = totalDuration - 0.05;
        }
        setCurrentTime(timeRef.current);
      }

      const t = timeRef.current;
      const span =
        beatSpans.find((s) => t >= s.start && t <= s.end) ?? beatSpans[0];

      if (span) {
        if (lastBeatIdxRef.current !== span.index) {
          lastBeatIdxRef.current = span.index;
          onBeatChange(span.index);
          if (audioEnabled && isPlaying) {
            soundEngine.playBeatTransition(200 + span.index * 36);
          }
          if (voiceEnabled && isPlaying && span.beat.narration) {
            soundEngine.speakNarration(span.beat.narration);
          }
        }

        if (audioEnabled && isPlaying) {
          const bpm = Math.max(60, Math.min(170, plan.musicCue?.bpm || 110));
          const stepIndex = Math.floor((t * bpm) / 60);
          if (stepIndex !== pulseStepRef.current) {
            pulseStepRef.current = stepIndex;
            soundEngine.playPulseTick(bpm, stepIndex);
          }
        }
      }

      const canvas = canvasRef.current;
      if (canvas && span) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const localProgress = Math.min(
            1,
            Math.max(0, (t - span.start) / Math.max(0.2, span.dur))
          );
          renderEngineScene(
            ctx,
            dims.w,
            dims.h,
            t,
            localProgress,
            span.beat,
            span.index,
            plan.beats.length,
            plan.visualEngine,
            plan.carriedThroughMotif
          );
        }
      }

      rafId = requestAnimationFrame(drawFrame);
    };

    rafId = requestAnimationFrame(drawFrame);
    return () => cancelAnimationFrame(rafId);
  }, [
    isPlaying,
    isReversed,
    audioEnabled,
    voiceEnabled,
    totalDuration,
    beatSpans,
    dims.w,
    dims.h,
    plan.visualEngine,
    plan.carriedThroughMotif,
    plan.musicCue?.bpm,
    plan.beats.length,
    onBeatChange,
  ]);

  const handleScrub = (val: number) => {
    timeRef.current = val;
    setCurrentTime(val);
  };

  const handleExportWebM = async () => {
    const canvas = canvasRef.current;
    if (!canvas || typeof MediaRecorder === 'undefined') {
      setExportMessage('MediaRecorder is unavailable in this browser.');
      return;
    }

    try {
      setIsRecording(true);
      setExportMessage('Recording full timeline to WebM...');
      timeRef.current = 0;
      setIsReversed(false);
      setIsPlaying(true);

      const stream = canvas.captureStream(30);
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';
      const recorder = new MediaRecorder(stream, { mimeType });
      const chunks: BlobPart[] = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: mimeType });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${slugify(plan.projectTitle)}.webm`;
        a.click();
        URL.revokeObjectURL(url);
        setIsRecording(false);
        setExportMessage('Exported WebM video.');
        setTimeout(() => setExportMessage(null), 3500);
      };

      recorder.start();
      const recordMs = Math.min(45000, Math.round(totalDuration * 1000));
      setTimeout(() => {
        if (recorder.state === 'recording') {
          recorder.stop();
        }
      }, recordMs);
    } catch (err) {
      setIsRecording(false);
      setExportMessage(err instanceof Error ? err.message : 'Export failed.');
    }
  };

  const handleDownloadHtml = () => {
    const html = buildHyperFramesHtml(plan);
    const blob = new Blob([html], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slugify(plan.projectTitle)}-hyperframes.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadJson = () => {
    const blob = new Blob([JSON.stringify(plan, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slugify(plan.projectTitle)}-beats.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadManim = () => {
    const py = buildManimPythonScript(plan);
    const blob = new Blob([py], { type: 'text/x-python' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slugify(plan.projectTitle)}-scene.py`;
    a.click();
    URL.revokeObjectURL(url);
    setExportMessage('Downloaded runnable ManimCE Python script (scene.py).');
    setTimeout(() => setExportMessage(null), 3500);
  };

  return (
    <div className="flex flex-col border border-slate-800 bg-[#13161C] rounded-xl overflow-hidden">
      {/* Stage Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-800 bg-[#0F1218]">
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-xs font-medium text-slate-400 whitespace-nowrap">
            Render Engine
          </span>
          <select
            value={plan.visualEngine}
            onChange={(e) => onEngineOverride(e.target.value as VisualEngineId)}
            aria-label="Visual render engine"
            className="bg-[#1A1E26] border border-slate-700/80 text-slate-100 text-xs font-medium rounded-md px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {Object.entries(ENGINE_LABELS).map(([id, meta]) => (
              <option key={id} value={id}>
                {meta.label}
              </option>
            ))}
          </select>
          <span className="hidden xl:inline text-xs text-slate-500 truncate">
            {plan.aspectRatio} · {plan.beats.length} beats · {totalDuration.toFixed(1)}s
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleDownloadJson}
            className="px-2.5 py-1.5 text-xs font-medium text-slate-300 bg-[#1A1E26] border border-slate-700/80 rounded-md hover:text-white hover:border-slate-600 transition-colors whitespace-nowrap shrink-0"
          >
            beats.json
          </button>
          <button
            type="button"
            onClick={handleDownloadManim}
            title="Download runnable Manim Community Edition Python script (scene.py)"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-300 bg-[#1A1E26] border border-slate-700/80 rounded-md hover:text-white hover:border-slate-600 transition-colors whitespace-nowrap shrink-0"
          >
            <FileCode2 className="w-3.5 h-3.5 text-cyan-400" />
            Manim scene.py
          </button>
          <button
            type="button"
            onClick={handleDownloadHtml}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-300 bg-[#1A1E26] border border-slate-700/80 rounded-md hover:text-white hover:border-slate-600 transition-colors whitespace-nowrap shrink-0"
          >
            <FileCode2 className="w-3.5 h-3.5" />
            HyperFrames HTML
          </button>
          <button
            type="button"
            disabled={isRecording}
            onClick={handleExportWebM}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 rounded-md hover:bg-blue-500 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            {isRecording ? 'Recording...' : 'Export WebM'}
          </button>
        </div>
      </div>

      {/* Canvas Viewport */}
      <div
        className={`relative flex items-center justify-center bg-[#080A0D] p-4 ${
          compact ? 'h-[320px]' : 'min-h-[340px]'
        }`}
      >
        <canvas
          ref={canvasRef}
          width={dims.w}
          height={dims.h}
          className={`max-w-full rounded-md border border-slate-800/80 shadow-lg ${
            compact
              ? 'max-h-[288px] w-auto object-contain'
              : plan.aspectRatio === '9:16'
                ? 'max-h-[460px] w-auto'
                : plan.aspectRatio === '1:1'
                  ? 'max-h-[440px] w-auto'
                  : 'w-full max-h-[460px] object-contain'
          }`}
        />
        {exportMessage && (
          <div className="absolute bottom-6 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-md bg-slate-900/95 border border-slate-700 text-xs text-slate-100">
            {exportMessage}
          </div>
        )}
      </div>

      {/* Transport & Scrubber */}
      <div className="px-4 py-3 border-t border-slate-800 bg-[#0F1218] space-y-3">
        {/* Beat Markers Track */}
        <div className="flex items-center gap-1.5">
          {beatSpans.map((s) => {
            const isActive = s.index === activeBeatIndex;
            const widthPct = (s.dur / totalDuration) * 100;
            return (
              <button
                key={s.beat.id}
                type="button"
                onClick={() => handleScrub(s.start + 0.05)}
                style={{ width: `${widthPct}%` }}
                title={`Beat ${s.beat.index}: ${s.beat.title}`}
                className={`h-2 rounded-sm transition-colors ${
                  isActive
                    ? 'bg-blue-500'
                    : 'bg-slate-700/70 hover:bg-slate-600'
                }`}
              />
            );
          })}
        </div>

        {/* Range Scrubber */}
        <input
          type="range"
          min={0}
          max={totalDuration}
          step={0.05}
          value={currentTime}
          onChange={(e) => handleScrub(parseFloat(e.target.value))}
          aria-label="Timeline scrubber"
          className="w-full accent-blue-500 h-1.5 bg-slate-800 rounded-lg cursor-pointer"
        />

        {/* Transport Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1E2430] border border-slate-700 rounded-md hover:bg-slate-700 transition-colors whitespace-nowrap"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {isPlaying ? 'Pause' : 'Play'}
            </button>

            <button
              type="button"
              onClick={() => handleScrub(0)}
              aria-label="Restart playback"
              className="p-1.5 text-slate-300 bg-[#1A1E26] border border-slate-800 rounded-md hover:text-white transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setIsReversed((r) => !r)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                isReversed
                  ? 'bg-amber-500/15 border-amber-500/50 text-amber-300'
                  : 'bg-[#1A1E26] border-slate-800 text-slate-300 hover:text-white'
              }`}
            >
              <Rewind className="w-3.5 h-3.5" />
              {isReversed ? 'Reversed' : 'Reverse'}
            </button>

            <span className="font-mono tabular-nums text-xs text-slate-400 pl-2">
              {formatTimecode(currentTime)} / {formatTimecode(totalDuration)}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAudioEnabled((a) => !a)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                audioEnabled
                  ? 'bg-blue-500/15 border-blue-500/50 text-blue-300'
                  : 'bg-[#1A1E26] border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              {audioEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              SFX Pulse
            </button>

            <button
              type="button"
              onClick={() => setVoiceEnabled((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                voiceEnabled
                  ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300'
                  : 'bg-[#1A1E26] border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              <MessageSquareText className="w-3.5 h-3.5" />
              Voiceover
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function renderEngineScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  globalT: number,
  p: number,
  beat: StoryBeat,
  beatIndex: number,
  totalBeats: number,
  engine: VisualEngineId,
  motif: string
) {
  const eased = engine === 'onetake' ? springEase(p) : easeOutExpo(p);
  const bg = beat.bgHex || '#0f172a';
  const accent = beat.accentHex || '#3b82f6';
  const beatPhoto = getCachedBeatImage(beat.imageUrl);

  ctx.save();
  ctx.clearRect(0, 0, w, h);

  // Base background
  if (engine === 'vox_collage') {
    ctx.fillStyle = '#F3EFE6';
    ctx.fillRect(0, 0, w, h);
    drawEditorialGrid(ctx, w, h, 'rgba(15, 23, 42, 0.06)');
  } else if (engine === 'reelmimic_crayon') {
    ctx.fillStyle = '#FAF5E8';
    ctx.fillRect(0, 0, w, h);
    drawStorybookPaperGrain(ctx, w, h, globalT);
  } else if (engine === 'manim_math') {
    ctx.fillStyle = '#06080E';
    ctx.fillRect(0, 0, w, h);
    if (beatPhoto) {
      ctx.save();
      ctx.globalAlpha = 0.24;
      drawCoverImage(ctx, beatPhoto, 0, 0, w, h, 1.05 + p * 0.05);
      ctx.restore();
    }
    const manimGlow = ctx.createRadialGradient(
      w * 0.68,
      h * 0.45,
      30,
      w * 0.55,
      h * 0.5,
      Math.max(w, h) * 0.8
    );
    manimGlow.addColorStop(0, hexWithAlpha('#38BDF8', 0.16));
    manimGlow.addColorStop(1, 'rgba(6, 8, 14, 0.88)');
    ctx.fillStyle = manimGlow;
    ctx.fillRect(0, 0, w, h);
  } else if (engine === 'lottie_vector') {
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(0, 0, w, h);
  } else if (engine === 'explainroo') {
    ctx.fillStyle = '#E5E7EB';
    ctx.fillRect(0, 0, w, h);
    drawEditorialGrid(ctx, w, h, 'rgba(15, 23, 42, 0.05)');
  } else if (engine === 'manim_skill_basic') {
    ctx.fillStyle = '#111318';
    ctx.fillRect(0, 0, w, h);
  } else if (engine === 'lemo_popup') {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#141824');
    grad.addColorStop(1, bg);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  } else {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    if (beatPhoto && engine !== 'remotion_skills') {
      ctx.save();
      ctx.globalAlpha = engine === 'cinematic' ? 0.56 : engine === 'pixelfx_arcade' ? 0.44 : 0.3;
      drawCoverImage(
        ctx,
        beatPhoto,
        0,
        0,
        w,
        h,
        1.04 + eased * 0.08,
        Math.sin(p * Math.PI) * 14,
        0
      );
      ctx.restore();
    }
    const rad = ctx.createRadialGradient(
      w * 0.72,
      h * 0.25,
      20,
      w * 0.35,
      h * 0.5,
      Math.max(w, h) * 0.88
    );
    rad.addColorStop(0, hexWithAlpha(accent, 0.16));
    rad.addColorStop(0.55, 'rgba(7, 10, 16, 0.68)');
    rad.addColorStop(1, 'rgba(4, 6, 10, 0.88)');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, w, h);
  }

  // Camera transform per beat move & engine
  let camScale = 1;
  let camX = 0;
  let camY = 0;

  if (engine === 'onetake') {
    camScale = 0.96 + eased * 0.08;
    camX = Math.sin(beatIndex * 1.4 + eased * 1.2) * (w * 0.035);
    camY = Math.cos(beatIndex * 1.1 + eased) * (h * 0.025);
  } else if (beat.cameraMove === 'dolly_in') {
    camScale = 0.94 + eased * 0.09;
  } else if (beat.cameraMove === 'zoom_out') {
    camScale = 1.09 - eased * 0.09;
  } else if (beat.cameraMove === 'pan_right') {
    camX = (0.5 - eased) * w * 0.06;
  } else if (beat.cameraMove === 'pan_left') {
    camX = (eased - 0.5) * w * 0.06;
  } else if (beat.cameraMove === 'orbit') {
    camX = Math.sin(p * Math.PI) * w * 0.03;
    camY = Math.cos(p * Math.PI) * h * 0.02;
  }

  ctx.save();
  ctx.translate(w / 2 + camX, h / 2 + camY);
  ctx.scale(camScale, camScale);
  ctx.translate(-w / 2, -h / 2);

  // Engine-specific visual layers
  if (engine === 'onetake') {
    drawOneTakeContinuityPath(ctx, w, h, beatIndex, totalBeats, eased, accent, beatPhoto);
  } else if (engine === 'vox_collage') {
    drawVoxCollageCard(ctx, w, h, eased, beat, accent, beatPhoto);
  } else if (engine === 'reelmimic_crayon') {
    drawCrayonStorybookFrame(ctx, w, h, eased, globalT, beat, accent, beatPhoto);
  } else if (engine === 'lowpoly_reel') {
    drawLowPolyShards(ctx, w, h, globalT, eased, accent, beatPhoto);
  } else if (engine === 'lemo_popup') {
    drawPopUpBookLayers(ctx, w, h, eased, accent, beatPhoto);
  } else if (engine === 'pixelfx_arcade') {
    renderPixelFxLayer(
      ctx,
      w,
      h,
      globalT,
      beat.pixelFx === 'none' ? 'magic_burst' : beat.pixelFx,
      accent,
      Math.max(6, Math.round(w / 110)),
      0.78
    );
  } else if (engine === 'hyperframes_clean') {
    drawHyperFramesDeck(ctx, w, h, eased, beat, accent, beatPhoto);
  } else if (engine === 'manim_math') {
    drawManimMathPlane(ctx, w, h, globalT, eased, beat, beatIndex, accent);
  } else if (engine === 'remotion_skills') {
    drawRemotionTemplateScene(ctx, w, h, globalT, p, beat, beatIndex, totalBeats, accent, beatPhoto);
  } else if (engine === 'pixel2motion') {
    drawPixel2MotionScene(ctx, w, h, p, beat, accent, beatPhoto);
  } else if (engine === 'lottie_vector') {
    drawLottieVectorScene(ctx, w, h, globalT, eased, beat, accent);
  } else if (engine === 'hypit_ad') {
    drawHypitAdClonerScene(ctx, w, h, eased, beat, accent, beatPhoto);
  } else if (engine === 'manim_skill_basic') {
    drawManimSkillBasicScene(ctx, w, h, eased, beat, beatIndex);
  } else if (engine === 'explainroo') {
    drawExplainrooClutteredScene(ctx, w, h, p, beat, beatIndex, accent, beatPhoto);
  } else {
    // Cinematic documentary subtle horizon & frame lines
    drawCinematicBackdrop(ctx, w, h, globalT, eased, accent, beatPhoto);
  }

  // Optional PixelFX accent overlay for non-arcade engines if beat explicitly specifies one
  if (engine !== 'pixelfx_arcade' && beat.pixelFx && beat.pixelFx !== 'none') {
    renderPixelFxLayer(
      ctx,
      w,
      h,
      globalT,
      beat.pixelFx,
      accent,
      Math.max(6, Math.round(w / 120)),
      0.45
    );
  }

  // Primary Typography & Story Content
  if (
    engine !== 'vox_collage' &&
    engine !== 'reelmimic_crayon' &&
    engine !== 'lottie_vector' &&
    engine !== 'explainroo'
  ) {
    drawStandardTypography(
      ctx,
      w,
      h,
      eased,
      beat,
      beatIndex,
      totalBeats,
      accent,
      motif,
      engine,
      Boolean(beatPhoto)
    );
  }

  // GitHub SVG Vector Icon layer (skipped in explainroo / manim_skill_basic to highlight missing craft)
  if (engine !== 'explainroo' && engine !== 'manim_skill_basic') {
    drawBeatVectorBadge(ctx, w, h, globalT, eased, beat, accent, engine, Boolean(beatPhoto));
  }

  ctx.restore();

  // Letterbox for cinematic engine
  if (engine === 'cinematic') {
    const barH = Math.round(h * 0.085);
    ctx.fillStyle = '#050608';
    ctx.fillRect(0, 0, w, barH);
    ctx.fillRect(0, h - barH, w, barH);
  }

  // Progress hairline at bottom
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(0, h - 4, w, 4);
  ctx.fillStyle = accent;
  ctx.fillRect(0, h - 4, w * p, 4);

  ctx.restore();
}

function drawEditorialGrid(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  color: string
) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  const step = Math.round(w / 18);
  for (let x = step; x < w; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = step; y < h; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
}

function drawStorybookPaperGrain(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number
) {
  ctx.fillStyle = 'rgba(180, 145, 95, 0.08)';
  for (let i = 0; i < 45; i++) {
    const x = ((Math.sin(i * 91.7) * 0.5 + 0.5) * w + t * 4) % w;
    const y = (Math.cos(i * 47.3) * 0.5 + 0.5) * h;
    ctx.fillRect(x, y, 3, 3);
  }
}

function drawOneTakeContinuityPath(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  beatIndex: number,
  totalBeats: number,
  eased: number,
  accent: string,
  beatPhoto: HTMLImageElement | null
) {
  drawEditorialGrid(ctx, w, h, 'rgba(148, 163, 184, 0.06)');

  // Floating glassmorphic media frame on right for horizontal scenes
  if (beatPhoto && w > h) {
    const fw = w * 0.36;
    const fh = h * 0.46;
    const fx = w * 0.57;
    const fy = h * 0.22 + (1 - eased) * 18;
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.fillRect(fx, fy, fw, fh);
    drawCoverImage(ctx, beatPhoto, fx + 6, fy + 6, fw - 12, fh - 12, 1.04 + eased * 0.06);
    ctx.strokeStyle = hexWithAlpha(accent, 0.75);
    ctx.lineWidth = 2;
    ctx.strokeRect(fx, fy, fw, fh);
    ctx.restore();
  }

  // Continuous spline node map connecting all beats
  ctx.save();
  ctx.strokeStyle = hexWithAlpha(accent, 0.35);
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < totalBeats; i++) {
    const nx = w * 0.14 + (i / Math.max(1, totalBeats - 1)) * (w * 0.72);
    const ny = h * 0.78 + Math.sin(i * 1.3) * (h * 0.05);
    if (i === 0) ctx.moveTo(nx, ny);
    else ctx.lineTo(nx, ny);
  }
  ctx.stroke();

  for (let i = 0; i < totalBeats; i++) {
    const nx = w * 0.14 + (i / Math.max(1, totalBeats - 1)) * (w * 0.72);
    const ny = h * 0.78 + Math.sin(i * 1.3) * (h * 0.05);
    const active = i === beatIndex;
    ctx.fillStyle = active ? accent : 'rgba(148, 163, 184, 0.35)';
    ctx.beginPath();
    ctx.arc(nx, ny, active ? 7 + Math.sin(eased * Math.PI) * 3 : 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawVoxCollageCard(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  eased: number,
  beat: StoryBeat,
  accent: string,
  beatPhoto: HTMLImageElement | null
) {
  const rc = rough.canvas(ctx.canvas);
  const seed = beat.index * 31 + 7;
  const isVertical = h > w;

  const padX = w * 0.07;
  const cardW = w * 0.86;
  const cardH = h * 0.68;
  const cardY = h * 0.16 + (1 - eased) * 24;

  // Rough hachure offset drop shadow
  rc.rectangle(padX + 12, cardY + 12, cardW, cardH, {
    fill: 'rgba(15, 23, 42, 0.18)',
    fillStyle: 'hachure',
    hachureGap: 7,
    hachureAngle: -42,
    stroke: 'transparent',
    seed,
  });

  // Main paper cutout card with sketchy hand-drawn ink edge
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(padX, cardY, cardW, cardH);
  rc.rectangle(padX, cardY, cardW, cardH, {
    stroke: '#0F172A',
    strokeWidth: 2.6,
    roughness: 1.3,
    seed,
  });

  // Yellow masking tape strip across top center
  rc.rectangle(w * 0.42, cardY - 14, w * 0.16, 26, {
    fill: '#FACC15',
    fillStyle: 'solid',
    stroke: '#CA8A04',
    strokeWidth: 1.2,
    roughness: 1.1,
    seed: seed + 1,
  });

  // Right-side (or lower) taped photo Polaroid cutout when image exists
  const hasPhoto = Boolean(beatPhoto);
  const textMaxW = hasPhoto && !isVertical ? cardW * 0.48 : cardW - 72;

  if (beatPhoto) {
    const pw = isVertical ? cardW * 0.84 : cardW * 0.39;
    const ph = isVertical ? cardH * 0.36 : cardH * 0.7;
    const px = isVertical ? padX + cardW * 0.08 : padX + cardW - pw - 28;
    const py = isVertical ? cardY + cardH * 0.56 : cardY + cardH * 0.14;

    ctx.save();
    ctx.translate(px + pw / 2, py + ph / 2);
    ctx.rotate(-0.025);
    ctx.translate(-(px + pw / 2), -(py + ph / 2));

    // Photo paper backing
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(px - 8, py - 8, pw + 16, ph + 28);
    drawCoverImage(ctx, beatPhoto, px, py, pw, ph, 1.04 + eased * 0.05);
    rc.rectangle(px - 8, py - 8, pw + 16, ph + 28, {
      stroke: '#0F172A',
      strokeWidth: 2,
      roughness: 1.4,
      seed: seed + 2,
    });
    // Corner tape
    ctx.fillStyle = 'rgba(250, 204, 21, 0.85)';
    ctx.fillRect(px + pw * 0.35, py - 16, pw * 0.3, 16);
    ctx.restore();
  }

  // Kicker
  ctx.fillStyle = '#475569';
  ctx.font = `600 ${Math.round(w * 0.017)}px "JetBrains Mono", monospace`;
  ctx.fillText(`BEAT ${String(beat.index).padStart(2, '0')} · ${beat.kicker}`, padX + 34, cardY + 50);

  // Marker highlighter bar + headline
  const titleSize = Math.round(w * (hasPhoto && !isVertical ? 0.036 : 0.044));
  ctx.font = `700 ${titleSize}px "Plus Jakarta Sans", sans-serif`;
  const lines = wrapLines(ctx, beat.onScreenText || beat.title, textMaxW);
  lines.slice(0, 3).forEach((ln, idx) => {
    const y = cardY + 108 + idx * (titleSize * 1.24);
    const mw = ctx.measureText(ln).width * eased;
    rc.rectangle(padX + 32, y - titleSize * 0.78, Math.max(12, mw + 10), titleSize * 0.9, {
      fill: hexWithAlpha(accent, 0.32),
      fillStyle: 'hachure',
      hachureGap: 4,
      fillWeight: 3,
      stroke: 'transparent',
      seed: seed + idx + 5,
    });
    ctx.fillStyle = '#0F172A';
    ctx.fillText(ln, padX + 34, y);
  });

  // Hand-drawn arrow pointing toward the taped photo cutout
  if (hasPhoto && !isVertical) {
    rc.line(padX + textMaxW + 10, cardY + cardH * 0.56, padX + cardW * 0.54, cardY + cardH * 0.5, {
      stroke: accent,
      strokeWidth: 2.5,
      roughness: 1.5,
      seed: seed + 9,
    });
  }

  // Visual focus note
  ctx.fillStyle = '#334155';
  ctx.font = `400 ${Math.round(w * 0.018)}px "DM Sans", sans-serif`;
  const noteLines = wrapLines(ctx, beat.visualFocus, textMaxW);
  noteLines.slice(0, 2).forEach((ln, idx) => {
    ctx.fillText(ln, padX + 34, cardY + cardH - 72 + idx * 25);
  });
}

function drawCrayonStorybookFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  eased: number,
  globalT: number,
  beat: StoryBeat,
  accent: string,
  beatPhoto: HTMLImageElement | null
) {
  const rc = rough.canvas(ctx.canvas);
  const seed = beat.index * 19 + 3;
  const margin = Math.round(w * 0.055);
  const isVertical = h > w;

  // Hand-drawn double storybook border
  rc.rectangle(margin, margin, w - margin * 2, h - margin * 2, {
    stroke: '#3F2E21',
    strokeWidth: 3,
    roughness: 1.8,
    seed,
  });
  rc.rectangle(margin + 7, margin + 7, w - margin * 2 - 14, h - margin * 2 - 14, {
    stroke: hexWithAlpha(accent, 0.7),
    strokeWidth: 2,
    roughness: 1.5,
    seed: seed + 1,
  });

  // Illustrated storybook plate on right if photo exists
  if (beatPhoto) {
    const iw = isVertical ? w * 0.72 : w * 0.36;
    const ih = isVertical ? h * 0.3 : h * 0.58;
    const ix = isVertical ? w * 0.14 : w - margin - iw - 28;
    const iy = isVertical ? h * 0.14 : h * 0.21 + Math.sin(globalT * 1.4) * 4;
    drawCoverImage(ctx, beatPhoto, ix, iy, iw, ih, 1.04 + eased * 0.04);
    rc.rectangle(ix, iy, iw, ih, {
      stroke: '#3F2E21',
      strokeWidth: 2.5,
      roughness: 1.7,
      seed: seed + 4,
    });
  } else {
    const sunX = w * 0.78;
    const sunY = h * 0.28 + Math.sin(globalT * 1.6) * 8;
    rc.circle(sunX, sunY, Math.min(w, h) * 0.26 * eased, {
      fill: hexWithAlpha(accent, 0.35),
      fillStyle: 'cross-hatch',
      hachureGap: 6,
      stroke: accent,
      strokeWidth: 2,
      seed: seed + 5,
    });
  }

  const textW = beatPhoto && !isVertical ? w * 0.44 : w * 0.72;
  const textX = margin + 36;
  const textY = isVertical && beatPhoto ? h * 0.54 : h * 0.38;

  ctx.fillStyle = '#2A1E15';
  const titleSize = Math.round(w * (beatPhoto && !isVertical ? 0.038 : 0.045));
  ctx.font = `700 ${titleSize}px "Plus Jakarta Sans", sans-serif`;
  const lines = wrapLines(ctx, beat.onScreenText || beat.title, textW);
  lines.slice(0, 3).forEach((ln, idx) => {
    ctx.fillText(ln, textX, textY + idx * (titleSize * 1.2));
  });

  // Sketchy crayon underline
  rc.line(textX, textY + titleSize * 2.4, textX + textW * 0.72 * eased, textY + titleSize * 2.38, {
    stroke: accent,
    strokeWidth: 4.5,
    roughness: 2.1,
    seed: seed + 7,
  });

  ctx.fillStyle = '#5C4636';
  ctx.font = `500 ${Math.round(w * 0.018)}px "DM Sans", sans-serif`;
  const subLines = wrapLines(ctx, beat.narration || beat.visualFocus, textW);
  subLines.slice(0, 2).forEach((ln, idx) => {
    ctx.fillText(ln, textX, textY + titleSize * 3.1 + idx * 26);
  });
}

function drawLowPolyShards(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  eased: number,
  accent: string,
  beatPhoto: HTMLImageElement | null
) {
  if (beatPhoto) {
    const pw = w > h ? w * 0.34 : w * 0.76;
    const ph = w > h ? h * 0.48 : h * 0.28;
    const px = w > h ? w * 0.58 : w * 0.12;
    const py = w > h ? h * 0.24 : h * 0.58;
    ctx.save();
    drawCoverImage(ctx, beatPhoto, px, py, pw, ph, 1.05 + eased * 0.06);
    ctx.strokeStyle = hexWithAlpha(accent, 0.8);
    ctx.lineWidth = 2;
    ctx.strokeRect(px, py, pw, ph);
    ctx.restore();
  }

  const facets = 14;
  for (let i = 0; i < facets; i++) {
    const cx = ((i * 197) % w);
    const cy = ((i * 131) % h);
    const r = 60 + (i % 4) * 35;
    const rot = t * 0.25 + i;
    ctx.fillStyle = i % 2 === 0 ? hexWithAlpha(accent, 0.14) : 'rgba(255,255,255,0.04)';
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(rot) * r * eased, cy + Math.sin(rot) * r);
    ctx.lineTo(cx + Math.cos(rot + 2.1) * r, cy + Math.sin(rot + 2.1) * r);
    ctx.lineTo(cx + Math.cos(rot + 4.2) * r, cy + Math.sin(rot + 4.2) * r);
    ctx.closePath();
    ctx.fill();
  }
}

function drawPopUpBookLayers(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  eased: number,
  accent: string,
  beatPhoto: HTMLImageElement | null
) {
  // Ground crease
  const horizonY = h * 0.72;
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(w * 0.08, horizonY);
  ctx.lineTo(w * 0.92, horizonY);
  ctx.stroke();

  if (beatPhoto) {
    const pw = w * 0.34;
    const ph = h * 0.44 * eased;
    const px = w * 0.58;
    const py = horizonY - ph;
    ctx.save();
    ctx.fillStyle = hexWithAlpha(accent, 0.22);
    ctx.fillRect(px - 14, py - 14, pw + 16, ph + 14);
    drawCoverImage(ctx, beatPhoto, px, py, pw, Math.max(20, ph), 1.05);
    ctx.strokeStyle = '#F8FAFC';
    ctx.lineWidth = 2;
    ctx.strokeRect(px, py, pw, Math.max(20, ph));
    ctx.restore();
    return;
  }

  // Rising layered paper planes fallback
  for (let layer = 0; layer < 3; layer++) {
    const lw = w * (0.22 - layer * 0.04);
    const lh = h * (0.28 - layer * 0.05) * eased;
    const lx = w * 0.65 + layer * 24;
    const ly = horizonY - lh;
    ctx.fillStyle =
      layer === 0
        ? hexWithAlpha(accent, 0.24)
        : layer === 1
          ? hexWithAlpha(accent, 0.42)
          : '#F8FAFC';
    ctx.fillRect(lx, ly, lw, lh);
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.5)';
    ctx.strokeRect(lx, ly, lw, lh);
  }
}

function drawHyperFramesDeck(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  eased: number,
  beat: StoryBeat,
  accent: string,
  beatPhoto: HTMLImageElement | null
) {
  // Architectural UI frame card on the right
  const cardW = w * 0.36;
  const cardH = h * 0.56;
  const x = w * 0.56;
  const y = h * 0.21 + (1 - eased) * 24;

  ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
  ctx.fillRect(x, y, cardW, cardH);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x, y, cardW, cardH);

  // Header chrome
  ctx.fillStyle = hexWithAlpha(accent, 0.35);
  ctx.fillRect(x + 16, y + 16, cardW * 0.42, 8);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(x + 16, y + 34, cardW * 0.65, 6);

  if (beatPhoto) {
    drawCoverImage(
      ctx,
      beatPhoto,
      x + 14,
      y + 54,
      cardW - 28,
      cardH - 70,
      1.04 + eased * 0.06
    );
    ctx.strokeStyle = hexWithAlpha(accent, 0.55);
    ctx.strokeRect(x + 14, y + 54, cardW - 28, cardH - 70);
  } else {
    // Animated bar chart / signal inside HyperFrames window
    for (let i = 0; i < 5; i++) {
      const bh = (36 + ((i * 29 + beat.index * 17) % 90)) * eased;
      const bx = x + 20 + i * ((cardW - 40) / 5);
      const by = y + cardH - 28 - bh;
      ctx.fillStyle = i === 3 ? accent : 'rgba(255,255,255,0.22)';
      ctx.fillRect(bx, by, (cardW - 64) / 5, bh);
    }
  }
}

function drawCinematicBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  eased: number,
  accent: string,
  beatPhoto: HTMLImageElement | null
) {
  if (beatPhoto && w > h) {
    const pw = w * 0.34;
    const ph = h * 0.44;
    const px = w * 0.58;
    const py = h * 0.28;
    ctx.save();
    drawCoverImage(ctx, beatPhoto, px, py, pw, ph, 1.05 + eased * 0.05);
    ctx.strokeStyle = hexWithAlpha(accent, 0.5);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(px, py, pw, ph);
    ctx.restore();
    return;
  }
  // Subtle framing rule & slow arc
  ctx.strokeStyle = hexWithAlpha(accent, 0.25);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(w * 0.76, h * 0.5, Math.min(w, h) * 0.22 * eased, 0, Math.PI * 1.4 + Math.sin(t) * 0.2);
  ctx.stroke();
}

function drawManimMathPlane(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  eased: number,
  beat: StoryBeat,
  beatIndex: number,
  accent: string
) {
  // 1. 3Blue1Brown-style faint cyan NumberPlane grid
  const minor = Math.max(24, Math.round(w / 28));
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
  ctx.lineWidth = 1;
  for (let x = minor; x < w; x += minor) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = minor; y < h; y += minor) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // 2. Right/lower mathematical axes box (leaves left-side typography uncluttered)
  const isVertical = h > w;
  const axX = isVertical ? w * 0.12 : w * 0.54;
  const axW = isVertical ? w * 0.76 : w * 0.38;
  const axY = isVertical ? h * 0.74 : h * 0.56;
  const axH = isVertical ? h * 0.18 : h * 0.28;

  ctx.save();
  // Axes background plate
  ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
  ctx.fillRect(axX - 18, axY - axH - 18, axW + 36, axH * 1.85 + 24);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
  ctx.lineWidth = 1;
  ctx.strokeRect(axX - 18, axY - axH - 18, axW + 36, axH * 1.85 + 24);

  // Main horizontal & vertical axes
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(axX, axY);
  ctx.lineTo(axX + axW, axY);
  ctx.moveTo(axX + 12, axY + axH * 0.6);
  ctx.lineTo(axX + 12, axY - axH);
  ctx.stroke();

  // Axes ticks & Manim labels
  ctx.fillStyle = 'rgba(148, 163, 184, 0.85)';
  ctx.font = `500 ${Math.max(11, Math.round(w * 0.013))}px "JetBrains Mono", monospace`;
  ctx.fillText('t', axX + axW - 10, axY + 18);
  ctx.fillText('y(t)', axX + 20, axY - axH + 10);

  // 3. Progressive Create(curve) parametric oscillation plot
  const samples = 90;
  const drawCount = Math.max(2, Math.floor(samples * eased));
  const freq = 1.6 + beatIndex * 0.45;
  const x0 = axX + 14;
  const plotW = axW - 22;

  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.beginPath();
  let lastPx = x0;
  let lastPy = axY;
  for (let i = 0; i <= drawCount; i++) {
    const u = i / samples;
    const px = x0 + u * plotW;
    const wave =
      Math.sin(u * Math.PI * freq + t * 0.35) * Math.exp(-u * 1.15) * (axH * 0.72);
    const py = axY - wave;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
    lastPx = px;
    lastPy = py;
  }
  ctx.stroke();

  // Tangent / moving phase dot + vector arrow
  ctx.fillStyle = '#FACC15';
  ctx.beginPath();
  ctx.arc(lastPx, lastPy, 5.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#FACC15';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(lastPx, axY);
  ctx.lineTo(lastPx, lastPy);
  ctx.stroke();

  // Manim expression caption
  ctx.fillStyle = '#38BDF8';
  ctx.font = `500 ${Math.max(11, Math.round(w * 0.013))}px "JetBrains Mono", monospace`;
  ctx.fillText(
    `ManimCE · ${beat.shotRecipe}`.slice(0, 40),
    axX,
    axY + axH * 0.78
  );
  ctx.restore();
}

function drawBeatVectorBadge(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  globalT: number,
  eased: number,
  beat: StoryBeat,
  accent: string,
  engine: VisualEngineId,
  hasPhoto: boolean
) {
  const icon = beat.vectorIcon;
  if (!icon) return;

  const isLight =
    engine === 'vox_collage' ||
    engine === 'reelmimic_crayon' ||
    engine === 'lottie_vector' ||
    engine === 'explainroo';
  const tint = isLight ? '#0F172A' : '#F8FAFC';
  const img = getCachedVectorImage(icon, tint);

  const isVertical = h > w;
  const compactCorner = hasPhoto && engine !== 'manim_math';
  const size = compactCorner
    ? Math.round(Math.min(w, h) * 0.09)
    : isVertical
      ? Math.round(w * 0.16)
      : Math.round(Math.min(w, h) * 0.14);

  const cx = compactCorner
    ? w * 0.89
    : engine === 'hyperframes_clean'
      ? w * 0.75
      : engine === 'manim_math'
        ? w * 0.87
        : isVertical
          ? w * 0.5
          : w * 0.82;
  const cy = compactCorner
    ? h * 0.16
    : engine === 'hyperframes_clean'
      ? h * 0.44
      : engine === 'manim_math'
        ? h * 0.22
        : isVertical
          ? h * 0.2
          : h * 0.34;

  const floatY = Math.sin(globalT * 2.1) * 4;
  const scale = 0.7 + eased * 0.3;

  ctx.save();
  ctx.translate(cx, cy + floatY);
  ctx.scale(scale, scale);

  // Subtle geometric backing plate (clean single contour, zero slop)
  const box = size * 1.42;
  ctx.fillStyle = isLight ? '#FEF08A' : 'rgba(15, 23, 42, 0.82)';
  ctx.strokeStyle = isLight ? '#0F172A' : hexWithAlpha(accent, 0.75);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-box / 2, -box / 2, box, box, 14);
  ctx.fill();
  ctx.stroke();

  if (img) {
    ctx.drawImage(img, -size / 2, -size / 2, size, size);
  } else {
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.28, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (!compactCorner) {
    ctx.fillStyle = isLight ? '#334155' : 'rgba(148, 163, 184, 0.85)';
    ctx.font = `500 ${Math.max(10, Math.round(w * 0.011))}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.fillText(`${icon.pack}:${icon.name}`.slice(0, 26), 0, box / 2 + 16);
  }
  ctx.restore();
}

function drawStandardTypography(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  eased: number,
  beat: StoryBeat,
  beatIndex: number,
  totalBeats: number,
  accent: string,
  motif: string,
  engine: VisualEngineId,
  hasPhoto: boolean
) {
  const left = Math.round(w * 0.08);
  const rightOccupied =
    engine === 'hyperframes_clean' ||
    engine === 'manim_math' ||
    engine === 'manim_skill_basic' ||
    engine === 'remotion_skills' ||
    engine === 'hypit_ad' ||
    (hasPhoto && w > h && engine !== 'pixelfx_arcade');
  const maxTextW = rightOccupied
    ? w * 0.43
    : beat.vectorIcon && w > h
      ? w * 0.62
      : w * 0.76;
  const yOffset = (1 - eased) * 18;

  // Accent bar
  ctx.fillStyle = accent;
  ctx.fillRect(left, h * 0.26 + yOffset, 56 * eased, 4);

  // Beat kicker
  ctx.fillStyle = 'rgba(226, 232, 240, 0.84)';
  ctx.font = `500 ${Math.max(12, Math.round(w * 0.015))}px "JetBrains Mono", monospace`;
  ctx.fillText(
    `${String(beatIndex + 1).padStart(2, '0')} / ${String(totalBeats).padStart(2, '0')}  ·  ${beat.kicker}`,
    left,
    h * 0.31 + yOffset
  );

  // Main On-Screen Headline
  const titleSize = Math.max(24, Math.round(w * (rightOccupied ? 0.042 : 0.048)));
  ctx.fillStyle = '#F8FAFC';
  ctx.font = `700 ${titleSize}px "Plus Jakarta Sans", sans-serif`;
  const lines = wrapLines(ctx, beat.onScreenText || beat.title, maxTextW);
  lines.slice(0, 3).forEach((ln, idx) => {
    ctx.fillText(ln, left, h * 0.4 + idx * (titleSize * 1.18) + yOffset);
  });

  // Supporting visual focus / shot recipe
  ctx.fillStyle = 'rgba(226, 232, 240, 0.9)';
  ctx.font = `400 ${Math.max(14, Math.round(w * 0.018))}px "DM Sans", sans-serif`;
  const subLines = wrapLines(ctx, beat.visualFocus, maxTextW);
  subLines.slice(0, 2).forEach((ln, idx) => {
    ctx.fillText(ln, left, h * 0.64 + idx * 26 + yOffset);
  });

  // Carried-through motif / shot recipe footer
  ctx.fillStyle = 'rgba(148, 163, 184, 0.78)';
  ctx.font = `400 ${Math.max(11, Math.round(w * 0.013))}px "JetBrains Mono", monospace`;
  ctx.fillText(`${beat.shotRecipe}  ·  ${motif}`.slice(0, 72), left, h * 0.86);
}

// ── Benchmark-Skipped & Degraded Visual Engines ──────────────────────────────

function drawRemotionTemplateScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  globalT: number,
  p: number,
  beat: StoryBeat,
  beatIndex: number,
  totalBeats: number,
  accent: string,
  beatPhoto: HTMLImageElement | null
) {
  // Rigid React Composition Sequence UI + linear spring frame box
  const frameNum = Math.floor(globalT * 30);
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, 0, w, h);

  // Top Remotion composition bar
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(0, 0, w, Math.round(h * 0.08));
  ctx.fillStyle = '#94A3B8';
  ctx.font = `600 ${Math.max(11, Math.round(w * 0.013))}px "JetBrains Mono", monospace`;
  ctx.fillText(
    `<Composition id="Main" frame={${frameNum}} fps={30} />`,
    w * 0.04,
    Math.round(h * 0.05)
  );

  // Rigid right placeholder box (same boxy card layout)
  const bx = w > h ? w * 0.56 : w * 0.1;
  const by = w > h ? h * 0.22 : h * 0.56;
  const bw = w > h ? w * 0.36 : w * 0.8;
  const bh = w > h ? h * 0.48 : h * 0.25;
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(bx, by, bw, bh);
  if (beatPhoto) {
    drawCoverImage(ctx, beatPhoto, bx + 6, by + 6, bw - 12, bh - 12, 1.0 + p * 0.02);
  }
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  ctx.strokeRect(bx, by, bw, bh);

  // Bottom Sequence tracks
  const trackY = h * 0.89;
  for (let i = 0; i < totalBeats; i++) {
    const segW = (w * 0.84) / totalBeats - 4;
    const sx = w * 0.08 + i * ((w * 0.84) / totalBeats);
    ctx.fillStyle = i === beatIndex ? accent : '#334155';
    ctx.fillRect(sx, trackY, segW, 10);
  }
}

function drawPixel2MotionScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  p: number,
  beat: StoryBeat,
  accent: string,
  beatPhoto: HTMLImageElement | null
) {
  // Stepped 8fps sprite-box quantization (demonstrates "same reveal" choppy motion)
  const stepped = Math.floor(p * 8) / 8;
  const rx = w > h ? w * 0.56 : w * 0.12;
  const ry = w > h ? h * 0.22 + (1 - stepped) * 40 : h * 0.56;
  const rw = w > h ? w * 0.34 : w * 0.76;
  const rh = w > h ? h * 0.46 : h * 0.28;

  // Ghost interpolation bounding frames
  for (let g = 1; g <= 3; g++) {
    ctx.strokeStyle = hexWithAlpha(accent, 0.24 / g);
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(rx - g * 12, ry + g * 12, rw, rh);
  }
  ctx.setLineDash([]);

  if (beatPhoto) {
    drawCoverImage(ctx, beatPhoto, rx, ry, rw, rh, 1.0);
  } else {
    ctx.fillStyle = 'rgba(30, 41, 59, 0.75)';
    ctx.fillRect(rx, ry, rw, rh);
  }
  ctx.strokeStyle = '#22D3EE';
  ctx.lineWidth = 2;
  ctx.strokeRect(rx, ry, rw, rh);

  ctx.fillStyle = '#22D3EE';
  ctx.font = `500 ${Math.max(10, Math.round(w * 0.012))}px "JetBrains Mono", monospace`;
  ctx.fillText(`pixel2motion keyframe: ${(stepped * 100).toFixed(0)}% · 8fps step`, rx, ry - 8);
  ctx.fillStyle = 'rgba(148, 163, 184, 0.55)';
  ctx.fillText(beat.kicker, w * 0.08, h * 0.2);
}

function drawLottieVectorScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  globalT: number,
  eased: number,
  beat: StoryBeat,
  accent: string
) {
  // Flat minimal vector shapes with no photographic depth or paper texture
  const isVertical = h > w;
  ctx.fillStyle = hexWithAlpha(accent, 0.14);
  ctx.beginPath();
  ctx.arc(w * 0.75, h * 0.48, Math.min(w, h) * 0.24 * eased, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.roundRect(
    w * 0.68,
    h * 0.36 + Math.sin(globalT * 2) * 8,
    Math.min(w, h) * 0.18,
    Math.min(w, h) * 0.18,
    24
  );
  ctx.fill();

  const left = w * 0.08;
  const maxW = isVertical ? w * 0.82 : w * 0.46;
  ctx.fillStyle = '#64748B';
  ctx.font = `600 ${Math.max(11, Math.round(w * 0.013))}px "JetBrains Mono", monospace`;
  ctx.fillText(`LOTTIE JSON BLOB · BEAT ${beat.index}`, left, h * 0.3);

  ctx.fillStyle = '#0F172A';
  const titleSize = Math.round(w * 0.042);
  ctx.font = `700 ${titleSize}px "Plus Jakarta Sans", sans-serif`;
  wrapLines(ctx, beat.onScreenText || beat.title, maxW)
    .slice(0, 3)
    .forEach((ln, i) => ctx.fillText(ln, left, h * 0.4 + i * (titleSize * 1.18)));

  ctx.fillStyle = '#475569';
  ctx.font = `400 ${Math.round(w * 0.017)}px "DM Sans", sans-serif`;
  wrapLines(ctx, beat.visualFocus, maxW)
    .slice(0, 2)
    .forEach((ln, i) => ctx.fillText(ln, left, h * 0.66 + i * 24));
}

function drawHypitAdClonerScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  eased: number,
  beat: StoryBeat,
  accent: string,
  beatPhoto: HTMLImageElement | null
) {
  // Repetitive loud promo template header & cloned metric footer
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, w, Math.round(h * 0.095));
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 ${Math.max(12, Math.round(w * 0.016))}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillText(
    `HYPIT AD CLONE TEMPLATE #${beat.index} · HIGH-RETENTION HOOK`,
    w * 0.08,
    Math.round(h * 0.06)
  );

  // Right promo cutout card
  const cx = w > h ? w * 0.57 : w * 0.1;
  const cy = w > h ? h * 0.2 : h * 0.56;
  const cw = w > h ? w * 0.35 : w * 0.8;
  const ch = w > h ? h * 0.52 : h * 0.26;
  if (beatPhoto) {
    drawCoverImage(ctx, beatPhoto, cx, cy, cw, ch, 1.08 + eased * 0.04);
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(cx, cy, cw, ch);
  }
  ctx.strokeStyle = '#FACC15';
  ctx.lineWidth = 3;
  ctx.strokeRect(cx, cy, cw, ch);

  // Cloned bottom CTA strip
  ctx.fillStyle = '#FACC15';
  ctx.fillRect(w * 0.08, h * 0.77, w * 0.28, 34);
  ctx.fillStyle = '#0F172A';
  ctx.font = `700 ${Math.max(12, Math.round(w * 0.015))}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillText('LEARN MORE →', w * 0.11, h * 0.77 + 22);
}

function drawManimSkillBasicScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  eased: number,
  beat: StoryBeat,
  beatIndex: number
) {
  // Sparse white chalk polyline without NumberPlane grid, glow, tangent arrow, or SVG icons
  const axX = w > h ? w * 0.55 : w * 0.12;
  const axW = w > h ? w * 0.36 : w * 0.76;
  const axY = w > h ? h * 0.62 : h * 0.78;
  const axH = h * 0.24;

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(axX, axY);
  ctx.lineTo(axX + axW, axY);
  ctx.moveTo(axX + 10, axY + 30);
  ctx.lineTo(axX + 10, axY - axH);
  ctx.stroke();

  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  const steps = Math.max(2, Math.floor(24 * eased));
  for (let i = 0; i <= steps; i++) {
    const u = i / 24;
    const px = axX + 10 + u * (axW - 14);
    const py = axY - Math.sin(u * Math.PI * (1.5 + beatIndex * 0.3)) * (axH * 0.65);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();

  ctx.fillStyle = '#94A3B8';
  ctx.font = `400 ${Math.max(11, Math.round(w * 0.013))}px "JetBrains Mono", monospace`;
  ctx.fillText(`manim_skill basic stroke · ${beat.shotRecipe}`, axX, axY + 26);
}

function drawExplainrooClutteredScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  p: number,
  beat: StoryBeat,
  beatIndex: number,
  accent: string,
  beatPhoto: HTMLImageElement | null
) {
  // Intentionally illustrates why explainroo ranked "Made it worse (13.0 vs 7.5 min)":
  // overlapping bubbles, dense unedited text walls, competing boxes, harsh jitter
  const jitter = Math.round(Math.sin(p * 18) * 3);
  if (beatPhoto) {
    ctx.save();
    ctx.globalAlpha = 0.22;
    drawCoverImage(ctx, beatPhoto, w * 0.52, h * 0.14, w * 0.42, h * 0.5, 1.0);
    ctx.restore();
  }

  // Competing pastel bubble 1 (overlapping corner)
  ctx.fillStyle = '#FEF08A';
  ctx.strokeStyle = '#CA8A04';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(w * 0.05, h * 0.08 + jitter, w * 0.48, h * 0.34, 18);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#1E293B';
  ctx.font = `700 ${Math.round(w * 0.025)}px "Plus Jakarta Sans", sans-serif`;
  wrapLines(ctx, `${beat.title}: ${beat.onScreenText}`, w * 0.44)
    .slice(0, 3)
    .forEach((ln, i) => ctx.fillText(ln, w * 0.075, h * 0.16 + i * 28 + jitter));

  // Competing overlapping bubble 2 (dense wall of narration text)
  ctx.fillStyle = '#DBEAFE';
  ctx.strokeStyle = accent;
  ctx.beginPath();
  ctx.roundRect(w * 0.28, h * 0.34, w * 0.64, h * 0.44, 18);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#0F172A';
  ctx.font = `400 ${Math.round(w * 0.018)}px "DM Sans", sans-serif`;
  const wallText = `${beat.narration} Also note visual focus: ${beat.visualFocus} (Beat ${beatIndex + 1} auto-dump).`;
  wrapLines(ctx, wallText, w * 0.58)
    .slice(0, 5)
    .forEach((ln, i) => ctx.fillText(ln, w * 0.31, h * 0.43 + i * 26));

  // Redundant warning box overlapping bottom
  ctx.fillStyle = '#FEE2E2';
  ctx.strokeStyle = '#DC2626';
  ctx.fillRect(w * 0.07, h * 0.69, w * 0.42, h * 0.16);
  ctx.strokeRect(w * 0.07, h * 0.69, w * 0.42, h * 0.16);
  ctx.fillStyle = '#991B1B';
  ctx.font = `600 ${Math.round(w * 0.015)}px "JetBrains Mono", monospace`;
  ctx.fillText('explainroo · Cluttered Auto-Layout', w * 0.09, h * 0.77);
}

function hexWithAlpha(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(59, 130, 246, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'cutline-project'
  );
}
