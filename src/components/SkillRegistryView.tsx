import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Download,
  ExternalLink,
  FlaskConical,
  Play,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { SKILLS_CATALOG } from '../data/skillsCatalog';
import type { LicenseScope, SkillCategory, SkillDefinition, VisualEngineId } from '../types/studio';
import { buildInstallShellScript } from '../utils/hyperframesExport';

interface SkillRegistryViewProps {
  enabledSkillIds: string[];
  onToggleSkill: (id: string) => void;
  onResetDefaults: () => void;
  onEnableSkippedBenchmark: () => void;
  onTestEngineInWorkbench: (engineId: VisualEngineId, skillId: string) => void;
  licenseScope: LicenseScope;
}

const SKILL_TO_ENGINE: Record<string, VisualEngineId> = {
  onetake: 'onetake',
  'cinematic-skill': 'cinematic',
  'vox-director': 'vox_collage',
  reelmimic: 'reelmimic_crayon',
  'claude-animation-skills': 'lowpoly_reel',
  'lemo-opuscar': 'lemo_popup',
  pixelfx: 'pixelfx_arcade',
  hyperframes: 'hyperframes_clean',
  'manim-ce': 'manim_math',
  'remotion-skills': 'remotion_skills',
  pixel2motion: 'pixel2motion',
  openmotion: 'pixel2motion',
  'text-to-lottie': 'lottie_vector',
  'vibe-motion': 'lottie_vector',
  'agent-video-toolkit': 'lottie_vector',
  hypit: 'hypit_ad',
  'manim-skill': 'manim_skill_basic',
  explainroo: 'explainroo',
};

const CATEGORY_TABS: { id: 'all' | SkillCategory; label: string }[] = [
  { id: 'all', label: 'All Repos' },
  { id: 'top_picks', label: 'The Two Best' },
  { id: 'core_pipeline', label: 'Core 10 Tools' },
  { id: 'big_engines', label: 'The Big Ones' },
  { id: 'new_looks', label: 'New Looks' },
  { id: 'excluded', label: 'Skipped & Warned' },
];

export function SkillRegistryView({
  enabledSkillIds,
  onToggleSkill,
  onResetDefaults,
  onEnableSkippedBenchmark,
  onTestEngineInWorkbench,
  licenseScope,
}: SkillRegistryViewProps) {
  const [filter, setFilter] = useState<'all' | SkillCategory>('all');
  const [query, setQuery] = useState('');

  const excludedCountEnabled = useMemo(
    () =>
      SKILLS_CATALOG.filter(
        (s) => s.category === 'excluded' && enabledSkillIds.includes(s.id)
      ).length,
    [enabledSkillIds]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SKILLS_CATALOG.filter((s) => {
      if (filter !== 'all' && s.category !== filter) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.repoSlug.toLowerCase().includes(q) ||
        s.role.toLowerCase().includes(q) ||
        s.summary.toLowerCase().includes(q)
      );
    });
  }, [filter, query]);

  const handleDownloadBundle = () => {
    const script = buildInstallShellScript(enabledSkillIds, licenseScope);
    const blob = new Blob([script], { type: 'text/x-shellscript' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'install-cutline-skills.sh';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-[1360px] mx-auto px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800 pb-6">
        <div className="space-y-1.5 max-w-2xl">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-50">
            Curated Video Skill Registry
          </h1>
          <p className="text-sm text-slate-400">
            Active skills guide the orchestrator and live stage renderer. Skipped and degraded
            repositories are disabled by default—toggle them on or click Test on Stage to compare
            them directly against Top Picks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => {
              onEnableSkippedBenchmark();
              setFilter('excluded');
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-amber-300 bg-[#13161C] border border-amber-500/40 rounded-md hover:border-amber-400 hover:text-amber-200 transition-colors whitespace-nowrap"
          >
            <FlaskConical className="w-3.5 h-3.5" />
            Enable Skipped for Benchmark ({excludedCountEnabled}/9)
          </button>
          <button
            type="button"
            onClick={onResetDefaults}
            className="px-3.5 py-2 text-xs font-medium text-slate-300 bg-[#13161C] border border-slate-800 rounded-md hover:text-white hover:border-slate-700 transition-colors whitespace-nowrap"
          >
            Reset Recommended
          </button>
          <button
            type="button"
            onClick={handleDownloadBundle}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-md hover:bg-blue-500 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export install-skills.sh ({enabledSkillIds.length})
          </button>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#13161C] border border-slate-800 rounded-lg">
          {CATEGORY_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                filter === tab.id
                  ? 'bg-[#1E2430] text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by repo or capability..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-[#13161C] border border-slate-800 rounded-md text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
      </div>

      {/* Clean Single-Elevation Skill List */}
      <div className="border border-slate-800 rounded-xl overflow-hidden bg-[#13161C] divide-y divide-slate-800/80">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-400">
            No repositories match your current filter.
          </div>
        ) : (
          filtered.map((skill) => (
            <SkillRow
              key={skill.id}
              skill={skill}
              enabled={enabledSkillIds.includes(skill.id)}
              licenseScope={licenseScope}
              mappedEngine={SKILL_TO_ENGINE[skill.id]}
              onToggle={() => onToggleSkill(skill.id)}
              onTestEngine={onTestEngineInWorkbench}
            />
          ))
        )}
      </div>
    </div>
  );
}

function SkillRow({
  skill,
  enabled,
  licenseScope,
  mappedEngine,
  onToggle,
  onTestEngine,
}: {
  skill: SkillDefinition;
  enabled: boolean;
  licenseScope: LicenseScope;
  mappedEngine?: VisualEngineId;
  onToggle: () => void;
  onTestEngine: (engineId: VisualEngineId, skillId: string) => void;
}) {
  const showCommercialWarning =
    skill.id === 'onetake' && licenseScope === 'commercial' && enabled;

  const verdictLabel =
    skill.verdict === 'top_pick'
      ? 'Top Pick'
      : skill.verdict === 'degraded'
        ? 'Degraded (Benchmark)'
        : skill.verdict === 'skip'
          ? 'Skipped (Low Delta)'
          : 'Active Tier';

  const executionLabel =
    skill.executionMode === 'live_browser'
      ? 'Live Browser Engine'
      : skill.executionMode === 'hybrid_cli'
        ? 'Agent Cue + Local CLI'
        : 'Agent Planner Module';

  return (
    <div className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[#161A22] transition-colors">
      <div className="space-y-1.5 min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h3 className="text-sm font-semibold text-slate-100">{skill.name}</h3>
          <span className="text-xs text-slate-500 font-mono">{skill.repoSlug}</span>
          <a
            href={skill.repoUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300 transition-colors"
          >
            GitHub
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>

        <p className="text-xs text-slate-300 leading-relaxed max-w-3xl">{skill.summary}</p>

        {/* Zero-pill metadata line */}
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 pt-0.5">
          <span>{skill.role}</span>
          <span aria-hidden="true">·</span>
          <span>{executionLabel}</span>
          <span aria-hidden="true">·</span>
          <span
            className={
              skill.verdict === 'degraded'
                ? 'text-red-400 font-medium'
                : skill.verdict === 'skip'
                  ? 'text-amber-400'
                  : skill.verdict === 'top_pick'
                    ? 'text-emerald-400 font-medium'
                    : 'text-slate-300'
            }
          >
            {verdictLabel}
          </span>
          {skill.benchmarkNote && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-slate-300">{skill.benchmarkNote}</span>
            </>
          )}
        </div>

        {skill.licenseWarning && (
          <div
            className={`flex items-center gap-2 text-xs pt-1 ${
              showCommercialWarning ? 'text-amber-300 font-medium' : 'text-amber-400/90'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>
              {showCommercialWarning
                ? 'Commercial mode active: agent will avoid onetake unless you switch license scope to Personal.'
                : skill.licenseWarning}
            </span>
          </div>
        )}

        {skill.verdict === 'degraded' && enabled && (
          <div className="flex items-center gap-2 text-xs text-red-400 pt-1">
            <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
            <span>Benchmark test active: expect overcrowded bubbles and high text density for A/B comparison.</span>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        {mappedEngine && (
          <button
            type="button"
            onClick={() => onTestEngine(mappedEngine, skill.id)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 bg-[#0F1218] border border-slate-700 rounded-md hover:text-white hover:border-slate-500 transition-colors whitespace-nowrap"
          >
            <Play className="w-3 h-3" />
            Test on Stage
          </button>
        )}

        <button
          type="button"
          onClick={onToggle}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
            enabled
              ? 'bg-blue-600/15 border-blue-500/50 text-blue-300 hover:bg-blue-600/25'
              : 'bg-[#0F1218] border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
          }`}
        >
          {enabled && <Check className="w-3.5 h-3.5" />}
          {enabled ? 'Enabled in Pipeline' : 'Disabled'}
        </button>
      </div>
    </div>
  );
}

