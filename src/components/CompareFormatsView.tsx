import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Wand2,
} from 'lucide-react';
import {
  BMS_BENCHMARK_SET,
  BMS_SAMPLES,
  type BmsFormatSample,
  type BmsGradeLevel,
} from '../data/bmsSamples';
import { ENGINE_LABELS } from '../data/skillsCatalog';
import type { PlannerMode, ProductionPlan, VisualEngineId } from '../types/studio';
import { LiveStagePlayer } from './LiveStagePlayer';

interface CompareFormatsViewProps {
  plannerMode: PlannerMode;
  onOpenInWorkbench: (plan: ProductionPlan, brief: string) => void;
}

function getEngineTierMeta(engineId: VisualEngineId): {
  tier: NonNullable<BmsFormatSample['benchmarkTier']>;
  delta: string;
} {
  const meta = ENGINE_LABELS[engineId];
  const tier =
    meta?.tier === 'top_pick'
      ? 'Top Pick'
      : meta?.tier === 'degraded'
        ? 'Degraded · Worse'
        : meta?.tier === 'skipped'
          ? 'Skipped · Low Delta'
          : 'Recommended';
  return {
    tier,
    delta: meta?.benchmark ?? 'Standard delta',
  };
}

export function CompareFormatsView({ plannerMode, onOpenInWorkbench }: CompareFormatsViewProps) {
  const [grade, setGrade] = useState<BmsGradeLevel>('benchmark');
  const [customSamples, setCustomSamples] = useState<BmsFormatSample[] | null>(null);
  const [includeSkippedModels, setIncludeSkippedModels] = useState(true);

  const [leftIdx, setLeftIdx] = useState(0);
  const [rightIdx, setRightIdx] = useState(4);

  const [leftBeatIdx, setLeftBeatIdx] = useState(0);
  const [rightBeatIdx, setRightBeatIdx] = useState(0);

  const [leftEngineOverride, setLeftEngineOverride] = useState<Record<string, VisualEngineId>>({});
  const [rightEngineOverride, setRightEngineOverride] = useState<Record<string, VisualEngineId>>({});

  const [syncAction, setSyncAction] = useState<{
    type: 'play' | 'pause' | 'restart';
    seq: number;
  }>({ type: 'play', seq: 0 });

  const [customTopic, setCustomTopic] = useState(
    'Battery Management Systems: Thermal Runaway & Cell Balancing'
  );
  const [customAudience, setCustomAudience] = useState('10th and 12th grade students');
  const [isGenerating, setIsGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);

  const activeSet = useMemo(() => {
    if (customSamples) return customSamples;
    if (grade === 'benchmark') return BMS_BENCHMARK_SET;
    return BMS_SAMPLES.filter((s) => s.grade === grade);
  }, [customSamples, grade]);

  const leftSample = activeSet[leftIdx] ?? activeSet[0];
  const rightSample = activeSet[rightIdx] ?? activeSet[Math.min(1, activeSet.length - 1)];

  const leftPlan: ProductionPlan = useMemo(() => {
    const ov = leftEngineOverride[leftSample.id];
    return ov ? { ...leftSample.plan, visualEngine: ov } : leftSample.plan;
  }, [leftSample, leftEngineOverride]);

  const rightPlan: ProductionPlan = useMemo(() => {
    const ov = rightEngineOverride[rightSample.id];
    return ov ? { ...rightSample.plan, visualEngine: ov } : rightSample.plan;
  }, [rightSample, rightEngineOverride]);

  const handleGenerateCustom = async () => {
    setIsGenerating(true);
    setGenError(null);
    try {
      const res = await fetch('/api/agent/compare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: customTopic,
          audience: customAudience,
          licenseScope: 'commercial',
          plannerMode,
          includeSkippedModels,
        }),
      });
      const data = (await res.json()) as {
        variants?: {
          id: string;
          formatLabel: string;
          bestFor: string;
          pacingNote: string;
          plan: ProductionPlan;
        }[];
        error?: string;
      };
      if (!res.ok || !data.variants) {
        throw new Error(data.error || 'Failed to generate multi-format comparison.');
      }
      const mapped: BmsFormatSample[] = data.variants.map((v) => {
        const meta = getEngineTierMeta(v.plan.visualEngine);
        return {
          id: v.id,
          grade: includeSkippedModels ? 'benchmark' : '12th',
          formatLabel: v.formatLabel,
          bestFor: v.bestFor,
          pacingNote: v.pacingNote,
          benchmarkTier: meta.tier,
          benchmarkDelta: meta.delta,
          plan: v.plan,
        };
      });
      setCustomSamples(mapped);
      setLeftIdx(0);
      const firstSkipped = mapped.findIndex(
        (m) => m.benchmarkTier === 'Degraded · Worse' || m.benchmarkTier === 'Skipped · Low Delta'
      );
      setRightIdx(firstSkipped > 0 ? firstSkipped : Math.min(1, mapped.length - 1));
      setLeftBeatIdx(0);
      setRightBeatIdx(0);
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'Comparison generation failed.');
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-6 space-y-6">
      {/* Header & Grade / Benchmark Switch */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800 pb-5">
        <div className="space-y-1.5 max-w-2xl">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-50">
            Multi-Format Preview & Benchmark Comparison
          </h1>
          <p className="text-sm text-slate-400">
            Compare Top Picks (Vox Collage, OneTake, ManimCE, PixelFX) side-by-side against
            skipped and degraded models (Remotion skills, pixel2motion, text-to-lottie, hypit,
            manim_skill, explainroo).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#13161C] border border-slate-800 rounded-lg">
            <button
              type="button"
              onClick={() => {
                setCustomSamples(null);
                setGrade('10th');
                setLeftIdx(0);
                setRightIdx(2);
                setLeftBeatIdx(0);
                setRightBeatIdx(0);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                !customSamples && grade === '10th'
                  ? 'bg-[#1E2430] text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              10th Grade (Foundations)
            </button>
            <button
              type="button"
              onClick={() => {
                setCustomSamples(null);
                setGrade('12th');
                setLeftIdx(0);
                setRightIdx(2);
                setLeftBeatIdx(0);
                setRightBeatIdx(0);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                !customSamples && grade === '12th'
                  ? 'bg-[#1E2430] text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              12th Grade (Physics & EKF)
            </button>
            <button
              type="button"
              onClick={() => {
                setCustomSamples(null);
                setGrade('benchmark');
                setLeftIdx(0);
                setRightIdx(Math.min(4, BMS_BENCHMARK_SET.length - 1));
                setLeftBeatIdx(0);
                setRightBeatIdx(0);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                !customSamples && grade === 'benchmark'
                  ? 'bg-[#1E2430] text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Skipped vs Top Picks
            </button>
            {customSamples && (
              <button
                type="button"
                className="px-3 py-1.5 text-xs font-medium rounded-md bg-blue-600/20 text-blue-300 whitespace-nowrap"
              >
                Custom Comparison
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSyncAction((s) => ({ type: 'play', seq: s.seq + 1 }))}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-[#13161C] border border-slate-800 rounded-md hover:text-white whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" />
              Sync Play
            </button>
            <button
              type="button"
              onClick={() => setSyncAction((s) => ({ type: 'pause', seq: s.seq + 1 }))}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-[#13161C] border border-slate-800 rounded-md hover:text-white whitespace-nowrap"
            >
              <Pause className="w-3.5 h-3.5" />
              Sync Pause
            </button>
            <button
              type="button"
              onClick={() => setSyncAction((s) => ({ type: 'restart', seq: s.seq + 1 }))}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-[#13161C] border border-slate-800 rounded-md hover:text-white whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Sync Restart
            </button>
          </div>
        </div>
      </div>

      {/* Generate Custom Multi-Format Comparison Bar */}
      <div className="border border-slate-800 bg-[#13161C] rounded-xl p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-3">
            <input
              type="text"
              value={customTopic}
              onChange={(e) => setCustomTopic(e.target.value)}
              placeholder="Topic to compare across formats..."
              aria-label="Comparison topic"
              className="bg-[#0B0D11] border border-slate-800 rounded-md px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <input
              type="text"
              value={customAudience}
              onChange={(e) => setCustomAudience(e.target.value)}
              placeholder="Audience (e.g. 10th and 12th grade students)"
              aria-label="Target audience"
              className="bg-[#0B0D11] border border-slate-800 rounded-md px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <button
            type="button"
            disabled={isGenerating}
            onClick={handleGenerateCustom}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-md hover:bg-blue-500 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            {isGenerating ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Wand2 className="w-3.5 h-3.5" />
            )}
            {isGenerating
              ? includeSkippedModels
                ? 'Generating 7 Formats...'
                : 'Generating 3 Formats...'
              : 'Generate Fresh Comparison'}
          </button>
        </div>

        <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={includeSkippedModels}
            onChange={(e) => setIncludeSkippedModels(e.target.checked)}
            className="rounded border-slate-700 bg-[#0B0D11] text-blue-600 focus:ring-blue-500"
          />
          <span>
            Include skipped & degraded models in comparison (Remotion skills, pixel2motion, hypit, explainroo)
          </span>
        </label>
      </div>
      {genError && <p className="text-xs text-red-400">{genError}</p>}

      {/* Side-by-Side Live Preview Panes */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Pane A */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 px-1">
            <div className="flex items-center gap-2.5">
              <span className="text-xs font-semibold text-blue-400">Format A</span>
              <select
                value={leftIdx}
                onChange={(e) => {
                  setLeftIdx(parseInt(e.target.value, 10));
                  setLeftBeatIdx(0);
                }}
                aria-label="Select Format A"
                className="bg-[#13161C] border border-slate-800 text-slate-100 text-xs font-medium rounded-md px-2.5 py-1.5"
              >
                {activeSet.map((sample, i) => (
                  <option key={sample.id} value={i}>
                    {sample.formatLabel}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => onOpenInWorkbench(leftPlan, leftPlan.logline)}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-400 hover:text-blue-300 whitespace-nowrap"
            >
              Open Format A in Workbench
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <LiveStagePlayer
            plan={leftPlan}
            activeBeatIndex={leftBeatIdx}
            onBeatChange={setLeftBeatIdx}
            onEngineOverride={(engine) =>
              setLeftEngineOverride((prev) => ({ ...prev, [leftSample.id]: engine }))
            }
            compact
            syncAction={syncAction}
          />

          <div className="border border-slate-800 bg-[#13161C] rounded-xl p-4 space-y-1.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-slate-100">{leftPlan.projectTitle}</span>
              <span className="text-slate-400 font-mono tabular-nums">
                {getEngineTierMeta(leftPlan.visualEngine).tier} · {getEngineTierMeta(leftPlan.visualEngine).delta}
              </span>
            </div>
            <p className="text-slate-400">{leftSample.bestFor}</p>
            <div className="text-slate-500">
              Current beat {leftBeatIdx + 1}:{' '}
              <span className="text-slate-200">
                {leftPlan.beats[leftBeatIdx]?.narration ?? leftPlan.logline}
              </span>
            </div>
          </div>
        </div>

        {/* Pane B */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 px-1">
            <div className="flex items-center gap-2.5">
              <span className="text-xs font-semibold text-emerald-400">Format B</span>
              <select
                value={rightIdx}
                onChange={(e) => {
                  setRightIdx(parseInt(e.target.value, 10));
                  setRightBeatIdx(0);
                }}
                aria-label="Select Format B"
                className="bg-[#13161C] border border-slate-800 text-slate-100 text-xs font-medium rounded-md px-2.5 py-1.5"
              >
                {activeSet.map((sample, i) => (
                  <option key={sample.id} value={i}>
                    {sample.formatLabel}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => onOpenInWorkbench(rightPlan, rightPlan.logline)}
              className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400 hover:text-emerald-300 whitespace-nowrap"
            >
              Open Format B in Workbench
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <LiveStagePlayer
            plan={rightPlan}
            activeBeatIndex={rightBeatIdx}
            onBeatChange={setRightBeatIdx}
            onEngineOverride={(engine) =>
              setRightEngineOverride((prev) => ({ ...prev, [rightSample.id]: engine }))
            }
            compact
            syncAction={syncAction}
          />

          <div className="border border-slate-800 bg-[#13161C] rounded-xl p-4 space-y-1.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-slate-100">{rightPlan.projectTitle}</span>
              <span
                className={`font-mono tabular-nums ${
                  getEngineTierMeta(rightPlan.visualEngine).tier === 'Degraded · Worse'
                    ? 'text-red-400'
                    : getEngineTierMeta(rightPlan.visualEngine).tier === 'Skipped · Low Delta'
                      ? 'text-amber-400'
                      : 'text-slate-400'
                }`}
              >
                {getEngineTierMeta(rightPlan.visualEngine).tier} · {getEngineTierMeta(rightPlan.visualEngine).delta}
              </span>
            </div>
            <p className="text-slate-400">{rightSample.bestFor}</p>
            <div className="text-slate-500">
              Current beat {rightBeatIdx + 1}:{' '}
              <span className="text-slate-200">
                {rightPlan.beats[rightBeatIdx]?.narration ?? rightPlan.logline}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Factual Format Comparison Matrix */}
      <div className="border border-slate-800 bg-[#13161C] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-800 bg-[#0F1218]">
          <h2 className="text-sm font-semibold text-slate-100">
            Format Decision Matrix —{' '}
            {customSamples
              ? customTopic
              : grade === 'benchmark'
                ? 'Skipped & Degraded Models vs Top Picks (BMS)'
                : `${grade} Grade BMS`}
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 text-slate-400 bg-[#0F1218]">
              <tr>
                <th className="py-3 px-4 font-medium">Format</th>
                <th className="py-3 px-4 font-medium">Benchmark Tier & Delta</th>
                <th className="py-3 px-4 font-medium">Ratio</th>
                <th className="py-3 px-4 font-medium text-right">Duration</th>
                <th className="py-3 px-4 font-medium text-right">Avg Words/Card</th>
                <th className="py-3 px-4 font-medium">License</th>
                <th className="py-3 px-4 font-medium">Best Use / Finding</th>
                <th className="py-3 px-4 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {activeSet.map((sample, idx) => {
                const dur = sample.plan.beats.reduce((s, b) => s + b.durationSec, 0);
                const avgWords =
                  sample.plan.beats.reduce(
                    (s, b) => s + b.onScreenText.split(/\s+/).filter(Boolean).length,
                    0
                  ) / Math.max(1, sample.plan.beats.length);
                const isSelectedA = idx === leftIdx;
                const isSelectedB = idx === rightIdx;
                const meta = getEngineTierMeta(sample.plan.visualEngine);
                const tier = sample.benchmarkTier ?? meta.tier;
                const delta = sample.benchmarkDelta ?? meta.delta;

                return (
                  <tr key={sample.id} className="hover:bg-[#161A22] transition-colors">
                    <td className="py-3 px-4 font-medium text-slate-100 whitespace-nowrap">
                      {sample.formatLabel}
                      {isSelectedA && <span className="ml-2 text-blue-400">[A]</span>}
                      {isSelectedB && <span className="ml-2 text-emerald-400">[B]</span>}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={
                          tier === 'Degraded · Worse'
                            ? 'text-red-400 font-medium'
                            : tier === 'Skipped · Low Delta'
                              ? 'text-amber-400'
                              : tier === 'Top Pick'
                                ? 'text-emerald-400 font-medium'
                                : 'text-blue-400'
                        }
                      >
                        {tier}
                      </span>
                      <span className="text-slate-500 mx-1.5" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono tabular-nums text-slate-400">{delta}</span>
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-300">
                      {sample.plan.aspectRatio}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-right text-slate-300">
                      {dur.toFixed(1)}s
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-right text-slate-300">
                      {avgWords.toFixed(1)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={
                          sample.plan.licenseScope === 'personal'
                            ? 'text-amber-300'
                            : 'text-emerald-400'
                        }
                      >
                        {sample.plan.licenseScope === 'personal' ? 'Personal Only' : 'Commercial OK'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-300 max-w-xs">{sample.bestFor}</td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                      <button
                        type="button"
                        onClick={() => {
                          setRightIdx(idx);
                          setRightBeatIdx(0);
                        }}
                        className="px-2 py-1 text-xs font-medium text-emerald-400 hover:text-emerald-300"
                      >
                        Compare B
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenInWorkbench(sample.plan, sample.plan.logline)}
                        className="px-2 py-1 text-xs font-medium text-blue-400 hover:text-blue-300"
                      >
                        Load
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

