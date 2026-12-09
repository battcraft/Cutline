import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bookmark,
  CheckCircle2,
  Image as ImageIcon,
  Loader2,
  SlidersHorizontal,
  Sparkles,
  Upload,
  Wand2,
} from 'lucide-react';
import { CompareFormatsView } from './components/CompareFormatsView';
import { LiveStagePlayer } from './components/LiveStagePlayer';
import { McpServerView } from './components/McpServerView';
import { SkillRegistryView } from './components/SkillRegistryView';
import { ToolsWorkspace, type ToolTab } from './components/ToolsWorkspace';
import { ENGINE_LABELS, SKILLS_CATALOG } from './data/skillsCatalog';
import type {
  AgentMode,
  AspectRatio,
  BeatVectorIcon,
  LicenseScope,
  PixelFxPreset,
  PlannerMode,
  ProductionPlan,
  SavedRun,
  StoryBeat,
  VisualEngineId,
} from './types/studio';

type NavTab = 'workbench' | 'compare' | 'mcp' | 'registry' | 'tools';
type DetailTab = 'beats' | 'audio_cli';

const STORAGE_SKILLS_KEY = 'cutline_enabled_skills_v1';
const STORAGE_RUNS_KEY = 'cutline_saved_runs_v1';

const BRIEF_PRESETS: { label: string; brief: string; aspectRatio: AspectRatio; engine: VisualEngineId }[] = [
  {
    label: 'BMS 10th Grade',
    brief:
      'Explain how a Battery Management System protects lithium-ion packs from overcharge, over-discharge, and overheating for 10th grade students.',
    aspectRatio: '16:9',
    engine: 'vox_collage',
  },
  {
    label: 'BMS 12th Grade',
    brief:
      'Explain State of Charge estimation (Coulomb Counting + Extended Kalman Filter) and Passive vs Active cell balancing for 12th grade engineering students.',
    aspectRatio: '16:9',
    engine: 'onetake',
  },
  {
    label: 'BMS Manim Math',
    brief:
      'Explain Terminal Voltage (OCV - I*R_int), Coulomb Counting, and Kalman Filter convergence for Battery Management Systems using animated coordinate curves and SVG vector icons.',
    aspectRatio: '16:9',
    engine: 'manim_math',
  },
  {
    label: 'Product Launch',
    brief:
      'A 25-second continuous-camera launch video for Relay, a local-first code review tool that turns pull requests into visual walkthroughs.',
    aspectRatio: '16:9',
    engine: 'onetake',
  },
  {
    label: 'Pixel Game Trailer',
    brief:
      'A high-energy 20-second vertical trailer for Embervault, a retro dungeon crawler with procedural fire spells and boss shockwaves.',
    aspectRatio: '9:16',
    engine: 'pixelfx_arcade',
  },
];

const INITIAL_PLAN: ProductionPlan = {
  projectTitle: 'Relay — Continuous Launch Walkthrough',
  logline: 'One uninterrupted camera glide from messy PR diff to crystal-clear visual review.',
  carriedThroughMotif: 'A single cobalt cursor frame expanding smoothly into each review stage',
  aspectRatio: '16:9',
  licenseScope: 'personal',
  visualEngine: 'onetake',
  selectedSkillIds: [
    'onetake',
    'video-shotcraft',
    'hyperframes',
    'motion-graphics',
    'storyboard',
    'motionmaxxing',
    'mmaudio',
    'ace-step',
  ],
  agentReasoning:
    'Routed through onetake for single-shot spatial continuity, paired with video-shotcraft launch recipes and motionmaxxing pacing gates. Personal license scope permits onetake.',
  licenseNotices: [
    'feitangyuan/onetake is active under Personal license mode. Switch to Commercial if producing paid client work.',
  ],
  musicCue: {
    engine: 'ACE-Step-1.5',
    bpm: 118,
    mood: 'Crisp, forward-driving minimal synth pulse',
    instrumentation: 'Analog bass pluck, tight brushed percussion, warm electric piano chords',
    aceStepPrompt:
      '118 BPM clean tech launch underscore, warm Rhodes stabs, subtle sidechained sub pulse, crisp hi-hats, zero harsh distortion',
  },
  beats: [
    {
      id: 'beat-1',
      index: 1,
      title: 'The PR Bottleneck',
      kicker: 'OPENING HOOK',
      durationSec: 4.5,
      visualFocus: 'Wall of unreviewed diff lines collapsing into a single focused cursor anchor.',
      narration: 'Code ships fast, but reviewing three thousand lines of raw diff stalls every team.',
      onScreenText: 'Stop reading raw diffs.',
      cameraMove: 'dolly_in',
      shotRecipe: 'Hero Dolly-In',
      sfxCue: 'Subtle mechanical click into soft air whoosh',
      bRollQuery: 'developer scrolling long code diff late night',
      accentHex: '#3B82F6',
      bgHex: '#0F172A',
      pixelFx: 'none',
      vectorIcon: { pack: 'lucide', name: 'git-pull-request' },
      imageUrl: '/src/assets/images/code_launch_cinematic_1796704601056.jpg',
    },
    {
      id: 'beat-2',
      index: 2,
      title: 'Continuous Spatial Map',
      kicker: 'MECHANISM',
      durationSec: 5.0,
      visualFocus: 'Camera glides smoothly along connected module nodes without hard cuts.',
      narration: 'Relay maps every changed function into one continuous visual walkthrough.',
      onScreenText: 'Every change, mapped.',
      cameraMove: 'continuous_glide',
      shotRecipe: 'OneTake Spline Glide',
      sfxCue: 'Warm analog synth swell',
      bRollQuery: 'clean node architecture diagram animation',
      accentHex: '#60A5FA',
      bgHex: '#111827',
      pixelFx: 'none',
      vectorIcon: { pack: 'tabler', name: 'route' },
      imageUrl: '/src/assets/images/code_launch_cinematic_1796704601056.jpg',
    },
    {
      id: 'beat-3',
      index: 3,
      title: 'Instant Impact Highlight',
      kicker: 'PROOF',
      durationSec: 4.5,
      visualFocus: 'Risky state mutations surface cleanly with crisp typographic callouts.',
      narration: 'Side effects and schema changes light up before a human reads line one.',
      onScreenText: 'Catch risk in seconds.',
      cameraMove: 'pan_right',
      shotRecipe: 'Whip-Pan UI Zoom',
      sfxCue: 'Crisp glass chime accent',
      bRollQuery: 'software dashboard alert highlight',
      accentHex: '#10B981',
      bgHex: '#0B131E',
      pixelFx: 'none',
      vectorIcon: { pack: 'tabler', name: 'bolt' },
      imageUrl: '/src/assets/images/bms_kalman_hologram_1796704599550.jpg',
    },
    {
      id: 'beat-4',
      index: 4,
      title: 'Local-First Speed',
      kicker: 'ARCHITECTURE',
      durationSec: 4.0,
      visualFocus: 'Zero cloud round-trips; instant local diff indexing frame.',
      narration: 'Everything runs locally on your machine with zero waiting on remote runners.',
      onScreenText: 'Local. Zero wait.',
      cameraMove: 'zoom_out',
      shotRecipe: 'Kinetic Bento Reveal',
      sfxCue: 'Tight percussive snap',
      bRollQuery: 'laptop terminal fast build output',
      accentHex: '#38BDF8',
      bgHex: '#0D1320',
      pixelFx: 'none',
      vectorIcon: { pack: 'lucide', name: 'cpu' },
      imageUrl: '/src/assets/images/code_launch_cinematic_1796704601056.jpg',
    },
    {
      id: 'beat-5',
      index: 5,
      title: 'Ship With Confidence',
      kicker: 'CLOSE',
      durationSec: 4.5,
      visualFocus: 'Cursor frame settles around final title card and clean launch lockup.',
      narration: 'Approve faster, ship cleaner, and keep every review moving forward.',
      onScreenText: 'Review at full speed.',
      cameraMove: 'dolly_in',
      shotRecipe: 'Metric Lock & Close',
      sfxCue: 'Resonant final chord resolve',
      bRollQuery: 'clean minimalist desk setup daylight',
      accentHex: '#3B82F6',
      bgHex: '#0B0D11',
      pixelFx: 'none',
      vectorIcon: { pack: 'tabler', name: 'shield-check' },
      imageUrl: '/src/assets/images/code_launch_cinematic_1796704601056.jpg',
    },
  ],
  motionMaxxApplied: false,
  cliWorkflowSteps: [
    'Use HyperFrames HTML export for frame-accurate MP4 rendering with headless Chromium.',
    'Generate background score stem via ACE-Step-1.5 using the music cue prompt.',
    'Sync beat transition foley cues with hkchengrex/MMAudio if exporting final mastered audio.',
  ],
};

export default function App() {
  const [nav, setNav] = useState<NavTab>('workbench');
  const [toolsInitialTab, setToolsInitialTab] = useState<ToolTab>('rough_cut');
  const [detailTab, setDetailTab] = useState<DetailTab>('beats');

  const [enabledSkillIds, setEnabledSkillIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_SKILLS_KEY);
      if (saved) return JSON.parse(saved) as string[];
    } catch {
      // ignore storage errors
    }
    return SKILLS_CATALOG.filter((s) => s.enabledByDefault).map((s) => s.id);
  });

  const [savedRuns, setSavedRuns] = useState<SavedRun[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_RUNS_KEY);
      if (raw) return JSON.parse(raw) as SavedRun[];
    } catch {
      // ignore storage errors
    }
    return [];
  });

  const [brief, setBrief] = useState(BRIEF_PRESETS[0].brief);
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('16:9');
  const [licenseScope, setLicenseScope] = useState<LicenseScope>('personal');
  const [agentMode, setAgentMode] = useState<AgentMode>('checkpoint');
  const [plannerMode, setPlannerMode] = useState<PlannerMode>('local_thinking');
  const [preferredEngine, setPreferredEngine] = useState<string>('auto');

  const [plan, setPlan] = useState<ProductionPlan>(INITIAL_PLAN);
  const [activeBeatIndex, setActiveBeatIndex] = useState(0);
  const [checkpointPending, setCheckpointPending] = useState(false);
  const [steeringInput, setSteeringInput] = useState('');

  const [isPlanning, setIsPlanning] = useState(false);
  const [isRefining, setIsRefining] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const briefInputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SKILLS_KEY, JSON.stringify(enabledSkillIds));
    } catch {
      // ignore
    }
  }, [enabledSkillIds]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_RUNS_KEY, JSON.stringify(savedRuns));
    } catch {
      // ignore
    }
  }, [savedRuns]);

  const commercialOneTakeConflict = useMemo(() => {
    return (
      licenseScope === 'commercial' &&
      (enabledSkillIds.includes('onetake') || preferredEngine === 'onetake')
    );
  }, [licenseScope, enabledSkillIds, preferredEngine]);

  const handleToggleSkill = (id: string) => {
    setEnabledSkillIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleResetSkillDefaults = () => {
    setEnabledSkillIds(SKILLS_CATALOG.filter((s) => s.enabledByDefault).map((s) => s.id));
  };

  const handleEnableSkippedBenchmark = () => {
    const excludedIds = SKILLS_CATALOG.filter((s) => s.category === 'excluded').map((s) => s.id);
    setEnabledSkillIds((prev) => Array.from(new Set([...prev, ...excludedIds])));
    setStatusNotice('Enabled all 9 skipped & degraded benchmark models for comparison.');
  };

  const handleGeneratePlan = async (
    overridePlannerMode?: PlannerMode,
    overrideEngine?: string,
    overrideSkills?: string[]
  ) => {
    const modeToUse = overridePlannerMode ?? plannerMode;
    const engineToUse = overrideEngine ?? preferredEngine;
    const skillsToUse = overrideSkills ?? enabledSkillIds;
    setIsPlanning(true);
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const res = await fetch('/api/agent/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          brief,
          aspectRatio,
          licenseScope,
          enabledSkillIds: skillsToUse,
          preferredEngine: engineToUse,
          plannerMode: modeToUse,
        }),
      });
      const data = (await res.json()) as { plan?: ProductionPlan; error?: string };
      if (!res.ok || !data.plan) {
        throw new Error(data.error || 'Agent failed to generate production plan.');
      }
      setPlan(data.plan);
      setActiveBeatIndex(0);
      if (agentMode === 'checkpoint') {
        setCheckpointPending(true);
        setStatusNotice(
          modeToUse === 'local_thinking'
            ? 'Local Thinking Engine paused at checkpoint. Review beats or run MotionMaxx polish.'
            : 'Agent paused at checkpoint. Review beats or steer before final polish.'
        );
      } else {
        setCheckpointPending(false);
        setStatusNotice('Production plan compiled to live stage.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to run planner.');
    } finally {
      setIsPlanning(false);
    }
  };

  const handleTestEngineInWorkbench = (engineId: VisualEngineId, skillId: string) => {
    const nextSkills = enabledSkillIds.includes(skillId)
      ? enabledSkillIds
      : [...enabledSkillIds, skillId];
    setEnabledSkillIds(nextSkills);
    setPreferredEngine(engineId);
    setNav('workbench');
    void handleGeneratePlan(undefined, engineId, nextSkills);
  };

  const handleRefinePlan = async (runMotionMaxx: boolean) => {
    setIsRefining(true);
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const res = await fetch('/api/agent/refine', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plan,
          feedback: steeringInput,
          runMotionMaxx,
          plannerMode,
        }),
      });
      const data = (await res.json()) as { plan?: ProductionPlan; error?: string };
      if (!res.ok || !data.plan) {
        throw new Error(data.error || 'Agent refinement failed.');
      }
      setPlan(data.plan);
      setSteeringInput('');
      setCheckpointPending(false);
      setStatusNotice(
        runMotionMaxx
          ? 'MotionMaxx un-slop pass completed and applied to stage.'
          : 'Steering applied to production plan.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Refinement failed.');
    } finally {
      setIsRefining(false);
    }
  };

  const handleBeatEdit = (idx: number, patch: Partial<StoryBeat>) => {
    setPlan((prev) => ({
      ...prev,
      beats: prev.beats.map((b, i) => (i === idx ? { ...b, ...patch } : b)),
    }));
  };

  const handleSaveCurrentRun = () => {
    const newRun: SavedRun = {
      id: `run-${Date.now()}`,
      createdAt: new Date().toISOString(),
      brief,
      plan,
    };
    setSavedRuns((prev) => [newRun, ...prev]);
    setStatusNotice('Saved current production run locally.');
  };

  const handleNewBrief = () => {
    setNav('workbench');
    setBrief('');
    setCheckpointPending(false);
    setTimeout(() => briefInputRef.current?.focus(), 60);
  };

  return (
    <div className="min-h-screen bg-[#0B0D11] text-slate-100 flex flex-col">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="border-b border-slate-800/90 bg-[#0B0D11] px-6 py-3.5">
        <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-8">
          {/* Zone 1: Single-line brand wordmark */}
          <button
            type="button"
            onClick={() => setNav('workbench')}
            className="font-display text-lg font-bold tracking-tight text-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Cutline Studio
          </button>

          {/* Zone 2: 5 clean single-line navigation links */}
          <nav className="flex items-center gap-6 overflow-x-auto">
            {(
              [
                { id: 'workbench', label: 'Workbench' },
                { id: 'compare', label: 'Compare Formats' },
                { id: 'mcp', label: 'MCP Server' },
                { id: 'registry', label: 'Skill Registry' },
                { id: 'tools', label: 'Tools & Runs' },
              ] as { id: NavTab; label: string }[]
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setNav(item.id)}
                className={`py-1 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  nav === item.id
                    ? 'border-blue-500 text-white'
                    : 'border-transparent text-slate-400 hover:text-slate-100'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={handleNewBrief}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-md hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0"
            >
              New Brief
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {nav === 'workbench' && (
          <div className="max-w-[1440px] mx-auto px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Control Column: Brief, License, Mode & Agent-in-the-Loop */}
            <section className="lg:col-span-5 xl:col-span-4 space-y-5">
              <div className="border border-slate-800 bg-[#13161C] rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h1 className="text-base font-semibold text-slate-50">01. Production Brief</h1>
                  <span className="text-xs text-slate-400 font-mono tabular-nums">
                    {enabledSkillIds.length} skills active
                  </span>
                </div>

                {/* Preset Starter Chips (Interactive selector buttons) */}
                <div className="flex flex-wrap gap-1.5">
                  {BRIEF_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setBrief(preset.brief);
                        setAspectRatio(preset.aspectRatio);
                        setPreferredEngine(preset.engine);
                      }}
                      className="px-2.5 py-1 text-xs font-medium text-slate-300 bg-[#0F1218] border border-slate-800 rounded-md hover:text-white hover:border-slate-700 transition-colors whitespace-nowrap"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                <textarea
                  ref={briefInputRef}
                  rows={4}
                  value={brief}
                  onChange={(e) => setBrief(e.target.value)}
                  placeholder="Describe the video you want to create, target audience, pacing, and visual feel..."
                  className="w-full rounded-lg bg-[#0B0D11] border border-slate-800 p-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />

                {/* Format, License & Engine Controls */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-400">Aspect Ratio</label>
                    <div className="grid grid-cols-3 gap-1 p-1 bg-[#0B0D11] border border-slate-800 rounded-md">
                      {(['16:9', '9:16', '1:1'] as AspectRatio[]).map((ar) => (
                        <button
                          key={ar}
                          type="button"
                          onClick={() => setAspectRatio(ar)}
                          className={`py-1 text-xs font-mono rounded transition-colors ${
                            aspectRatio === ar
                              ? 'bg-[#1E2430] text-white font-semibold'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {ar}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-400">License Scope</label>
                    <div className="grid grid-cols-2 gap-1 p-1 bg-[#0B0D11] border border-slate-800 rounded-md">
                      {(['personal', 'commercial'] as LicenseScope[]).map((scope) => (
                        <button
                          key={scope}
                          type="button"
                          onClick={() => setLicenseScope(scope)}
                          className={`py-1 text-xs font-medium capitalize rounded transition-colors ${
                            licenseScope === scope
                              ? 'bg-[#1E2430] text-white'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {scope}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-400">Agent Workflow</label>
                    <div className="grid grid-cols-2 gap-1 p-1 bg-[#0B0D11] border border-slate-800 rounded-md">
                      <button
                        type="button"
                        onClick={() => setAgentMode('checkpoint')}
                        className={`py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                          agentMode === 'checkpoint'
                            ? 'bg-[#1E2430] text-white'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        Checkpoint
                      </button>
                      <button
                        type="button"
                        onClick={() => setAgentMode('auto')}
                        className={`py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                          agentMode === 'auto'
                            ? 'bg-[#1E2430] text-white'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        Auto-Pilot
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="preferred-engine" className="text-xs font-medium text-slate-400">
                      Visual Engine
                    </label>
                    <select
                      id="preferred-engine"
                      value={preferredEngine}
                      onChange={(e) => setPreferredEngine(e.target.value)}
                      className="w-full bg-[#0B0D11] border border-slate-800 text-slate-100 text-xs rounded-md px-2.5 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="auto">Auto-Select (Recommended)</option>
                      <optgroup label="Top Picks & Recommended">
                        {Object.entries(ENGINE_LABELS)
                          .filter(([, meta]) => meta.tier !== 'skipped' && meta.tier !== 'degraded')
                          .map(([id, meta]) => (
                            <option key={id} value={id}>
                              {meta.label}
                            </option>
                          ))}
                      </optgroup>
                      <optgroup label="Skipped & Degraded (Benchmark Comparison)">
                        {Object.entries(ENGINE_LABELS)
                          .filter(([, meta]) => meta.tier === 'skipped' || meta.tier === 'degraded')
                          .map(([id, meta]) => (
                            <option key={id} value={id}>
                              {meta.label}
                            </option>
                          ))}
                      </optgroup>
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="planner-mode" className="text-xs font-medium text-slate-400">
                    Planner Intelligence
                  </label>
                  <select
                    id="planner-mode"
                    value={plannerMode}
                    onChange={(e) => setPlannerMode(e.target.value as PlannerMode)}
                    className="w-full bg-[#0B0D11] border border-slate-800 text-slate-100 text-xs rounded-md px-2.5 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="local_thinking">Local Thinking Engine (No AI · Instant Offline)</option>
                    <option value="gemini_lite">Gemini 3.1 Flash Lite (Free Tier)</option>
                    <option value="gemini_auto">Gemini 4 Hydrogen → 3.1 Flash Lite Failover</option>
                  </select>
                </div>

                {commercialOneTakeConflict && (
                  <div className="flex items-start gap-2 p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200">
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <span>
                      Commercial scope selected: the planner will route away from{' '}
                      <span className="font-mono">feitangyuan/onetake</span> due to its personal-use
                      license.
                    </span>
                  </div>
                )}

                {errorMsg && (
                  <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300 space-y-2">
                    <p>{errorMsg}</p>
                    {plannerMode !== 'local_thinking' && (
                      <button
                        type="button"
                        onClick={() => {
                          setPlannerMode('local_thinking');
                          void handleGeneratePlan('local_thinking');
                        }}
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 rounded-md hover:bg-blue-500 transition-colors"
                      >
                        Switch to Local Thinking (No AI) & Run
                      </button>
                    )}
                  </div>
                )}

                {statusNotice && !errorMsg && (
                  <div className="p-3 rounded-lg bg-blue-500/10 border border-blue-500/30 text-xs text-blue-200">
                    {statusNotice}
                  </div>
                )}

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={isPlanning}
                    onClick={() => handleGeneratePlan()}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-blue-600 rounded-md hover:bg-blue-500 disabled:opacity-50 transition-colors"
                  >
                    {isPlanning ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Wand2 className="w-4 h-4" />
                    )}
                    {isPlanning
                      ? 'Orchestrating Pipeline...'
                      : agentMode === 'checkpoint'
                        ? 'Run Stage 1 (Checkpoint)'
                        : 'Generate & Compile Stage'}
                  </button>

                  <button
                    type="button"
                    onClick={handleSaveCurrentRun}
                    title="Save current production run"
                    className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium text-slate-300 bg-[#0F1218] border border-slate-800 rounded-md hover:text-white hover:border-slate-700 transition-colors whitespace-nowrap"
                  >
                    <Bookmark className="w-3.5 h-3.5" />
                    Save
                  </button>
                </div>
              </div>

              {/* Agent-in-the-Loop Steering & MotionMaxx Card */}
              <div className="border border-slate-800 bg-[#13161C] rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <SlidersHorizontal className="w-4 h-4 text-blue-400" />
                    <h2 className="text-sm font-semibold text-slate-100">
                      02. Agent-in-the-Loop & Polish
                    </h2>
                  </div>
                  {checkpointPending ? (
                    <span className="text-xs font-medium text-amber-400">Awaiting Approval</span>
                  ) : plan.motionMaxxApplied ? (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      MotionMaxx Applied
                    </span>
                  ) : null}
                </div>

                <div className="space-y-2 text-xs text-slate-300">
                  <p className="leading-relaxed">{plan.agentReasoning}</p>
                  <div className="pt-1 text-slate-400">
                    <span className="text-slate-200 font-medium">Carried-through motif:</span>{' '}
                    {plan.carriedThroughMotif}
                  </div>
                  <div className="text-slate-400">
                    <span className="text-slate-200 font-medium">Routed skills:</span>{' '}
                    {plan.selectedSkillIds.join(' · ')}
                  </div>
                </div>

                {plan.licenseNotices.length > 0 && (
                  <div className="space-y-1 pt-1 border-t border-slate-800/80">
                    {plan.licenseNotices.map((notice, idx) => (
                      <p key={idx} className="text-xs text-amber-300 flex items-start gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>{notice}</span>
                      </p>
                    ))}
                  </div>
                )}

                {plan.motionMaxxCritique && (
                  <div className="p-3 rounded-lg bg-[#0B0D11] border border-slate-800 text-xs text-slate-300 space-y-1">
                    <div className="font-medium text-emerald-400">MotionMaxx Critique</div>
                    <p>{plan.motionMaxxCritique}</p>
                  </div>
                )}

                <div className="space-y-2 pt-1">
                  <input
                    type="text"
                    value={steeringInput}
                    onChange={(e) => setSteeringInput(e.target.value)}
                    placeholder="Steer agent in between (e.g. 'Make beat 2 punchier, switch to Vox collage')..."
                    className="w-full rounded-md bg-[#0B0D11] border border-slate-800 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={isRefining || !steeringInput.trim()}
                      onClick={() => handleRefinePlan(false)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 bg-[#1A1E26] border border-slate-700 rounded-md hover:text-white disabled:opacity-40 transition-colors whitespace-nowrap"
                    >
                      {isRefining ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <ArrowRight className="w-3.5 h-3.5" />
                      )}
                      Apply Steering
                    </button>

                    <button
                      type="button"
                      disabled={isRefining}
                      onClick={() => handleRefinePlan(true)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-md hover:bg-emerald-500 disabled:opacity-50 transition-colors whitespace-nowrap"
                    >
                      {isRefining ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      Run MotionMaxx Polish
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* Right Viewport Column: Live Stage + Storyboard Beats & Cues */}
            <section className="lg:col-span-7 xl:col-span-8 space-y-5">
              <LiveStagePlayer
                plan={plan}
                activeBeatIndex={activeBeatIndex}
                onBeatChange={setActiveBeatIndex}
                onEngineOverride={(engine) =>
                  setPlan((prev) => ({ ...prev, visualEngine: engine }))
                }
              />

              {/* Project Summary & Detail Tabs */}
              <div className="border border-slate-800 bg-[#13161C] rounded-xl overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 border-b border-slate-800 bg-[#0F1218]">
                  <div className="min-w-0">
                    <h2 className="text-sm font-semibold text-slate-100 truncate">
                      {plan.projectTitle}
                    </h2>
                    <p className="text-xs text-slate-400 truncate">{plan.logline}</p>
                  </div>

                  <div className="flex items-center gap-1 p-1 bg-[#13161C] border border-slate-800 rounded-lg shrink-0">
                    <button
                      type="button"
                      onClick={() => setDetailTab('beats')}
                      className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        detailTab === 'beats'
                          ? 'bg-[#1E2430] text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Storyboard Beats ({plan.beats.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setDetailTab('audio_cli')}
                      className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        detailTab === 'audio_cli'
                          ? 'bg-[#1E2430] text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Audio, B-Roll & CLI
                    </button>
                  </div>
                </div>

                {detailTab === 'beats' ? (
                  <div className="divide-y divide-slate-800/80">
                    {plan.beats.map((beat, idx) => {
                      const active = idx === activeBeatIndex;
                      return (
                        <div
                          key={beat.id}
                          onClick={() => setActiveBeatIndex(idx)}
                          className={`p-4 cursor-pointer transition-colors ${
                            active ? 'bg-[#181D27]' : 'hover:bg-[#161A22]'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
                            <div className="flex items-center gap-2 text-xs">
                              <span className="font-mono tabular-nums font-semibold text-blue-400">
                                {String(beat.index).padStart(2, '0')}
                              </span>
                              <span className="font-semibold text-slate-100">{beat.title}</span>
                              <span aria-hidden="true" className="text-slate-600">
                                ·
                              </span>
                              <span className="text-slate-400">{beat.shotRecipe}</span>
                              <span aria-hidden="true" className="text-slate-600">
                                ·
                              </span>
                              <span className="font-mono tabular-nums text-slate-400">
                                {beat.durationSec.toFixed(1)}s
                              </span>
                            </div>

                            <select
                              value={beat.pixelFx}
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) =>
                                handleBeatEdit(idx, {
                                  pixelFx: e.target.value as PixelFxPreset,
                                })
                              }
                              aria-label={`PixelFX overlay for beat ${beat.index}`}
                              className="bg-[#0B0D11] border border-slate-800 text-slate-300 text-xs rounded px-2 py-1"
                            >
                              <option value="none">PixelFX: None</option>
                              <option value="fire">PixelFX: Fire</option>
                              <option value="magic_burst">PixelFX: Magic Burst</option>
                              <option value="plasma">PixelFX: Plasma</option>
                              <option value="shockwave">PixelFX: Shockwave</option>
                              <option value="cyber_rain">PixelFX: Cyber Rain</option>
                              <option value="starfield">PixelFX: Starfield</option>
                              <option value="portal">PixelFX: Portal</option>
                              <option value="crt_scan">PixelFX: CRT Scan</option>
                            </select>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-[11px] text-slate-500 mb-1">
                                On-Screen Text
                              </label>
                              <input
                                type="text"
                                value={beat.onScreenText}
                                onClick={(e) => e.stopPropagation()}
                                onChange={(e) =>
                                  handleBeatEdit(idx, { onScreenText: e.target.value })
                                }
                                className="w-full bg-[#0B0D11] border border-slate-800 rounded px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] text-slate-500 mb-1">
                                Voiceover / Narration
                              </label>
                              <input
                                type="text"
                                value={beat.narration}
                                onClick={(e) => e.stopPropagation()}
                                onChange={(e) =>
                                  handleBeatEdit(idx, { narration: e.target.value })
                                }
                                className="w-full bg-[#0B0D11] border border-slate-800 rounded px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500"
                              />
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 pt-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span>Visual: {beat.visualFocus}</span>
                              <span aria-hidden="true">·</span>
                              <span>SFX: {beat.sfxCue}</span>
                            </div>

                            <div
                              className="flex flex-wrap items-center gap-2 shrink-0"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {beat.imageUrl && (
                                <img
                                  src={beat.imageUrl}
                                  alt={`Beat ${beat.index} media`}
                                  className="w-8 h-5 object-cover rounded border border-slate-700"
                                />
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveBeatIndex(idx);
                                  setToolsInitialTab('broll_media');
                                  setNav('tools');
                                }}
                                className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-emerald-400 bg-[#0B0D11] border border-slate-800 rounded hover:border-slate-700 hover:text-emerald-300 whitespace-nowrap"
                              >
                                <ImageIcon className="w-3 h-3" />
                                {beat.imageUrl ? 'Swap Photo' : 'Add Photo'}
                              </button>
                              <label className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-slate-300 bg-[#0B0D11] border border-slate-800 rounded hover:border-slate-700 hover:text-white cursor-pointer whitespace-nowrap">
                                <Upload className="w-3 h-3" />
                                Upload
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    if (!file) return;
                                    const reader = new FileReader();
                                    reader.onload = () => {
                                      if (typeof reader.result === 'string') {
                                        handleBeatEdit(idx, { imageUrl: reader.result });
                                        setStatusNotice(`Uploaded "${file.name}" to Beat ${beat.index}.`);
                                      }
                                    };
                                    reader.readAsDataURL(file);
                                  }}
                                />
                              </label>
                              {beat.vectorIcon ? (
                                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-slate-300">
                                  <img
                                    src={`/api/vectors/svg?pack=${encodeURIComponent(
                                      beat.vectorIcon.pack
                                    )}&name=${encodeURIComponent(
                                      beat.vectorIcon.name
                                    )}&color=%23E2E8F0`}
                                    alt={beat.vectorIcon.name}
                                    className="w-4 h-4"
                                  />
                                  {beat.vectorIcon.pack}:{beat.vectorIcon.name}
                                </span>
                              ) : (
                                <span className="text-[11px] text-slate-500">No SVG icon</span>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveBeatIndex(idx);
                                  setToolsInitialTab('vectors');
                                  setNav('tools');
                                }}
                                className="px-2 py-0.5 text-[11px] font-medium text-blue-400 bg-[#0B0D11] border border-slate-800 rounded hover:border-slate-700 hover:text-blue-300 whitespace-nowrap"
                              >
                                Browse Icons
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="p-5 space-y-5 text-xs">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      <div className="space-y-2">
                        <h3 className="text-sm font-semibold text-slate-100">
                          Background Score (ACE-Step-1.5)
                        </h3>
                        <div className="text-slate-300 space-y-1">
                          <div>
                            <span className="text-slate-500">Tempo:</span>{' '}
                            <span className="font-mono tabular-nums">{plan.musicCue.bpm} BPM</span>
                          </div>
                          <div>
                            <span className="text-slate-500">Mood:</span> {plan.musicCue.mood}
                          </div>
                          <div>
                            <span className="text-slate-500">Instrumentation:</span>{' '}
                            {plan.musicCue.instrumentation}
                          </div>
                        </div>
                        <div className="p-3 rounded-md bg-[#0B0D11] border border-slate-800 font-mono text-slate-300">
                          {plan.musicCue.aceStepPrompt}
                        </div>
                      </div>

                      <div className="space-y-2">
                        <h3 className="text-sm font-semibold text-slate-100">
                          Local Pipeline Handoff Steps
                        </h3>
                        <ul className="space-y-2 text-slate-300">
                          {plan.cliWorkflowSteps.map((step, i) => (
                            <li key={i} className="flex gap-2">
                              <span className="font-mono tabular-nums text-blue-400">
                                {String(i + 1).padStart(2, '0')}.
                              </span>
                              <span>{step}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    <div className="space-y-2 pt-3 border-t border-slate-800">
                      <h3 className="text-sm font-semibold text-slate-100">
                        Per-Beat B-Roll & MMAudio Foley Cues
                      </h3>
                      <div className="divide-y divide-slate-800/70 border border-slate-800 rounded-lg">
                        {plan.beats.map((b) => (
                          <div
                            key={b.id}
                            className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                          >
                            <span className="font-medium text-slate-200">
                              Beat {b.index}: {b.title}
                            </span>
                            <span className="text-slate-400">
                              B-Roll: <span className="text-slate-200">{b.bRollQuery}</span> · SFX:{' '}
                              <span className="text-slate-200">{b.sfxCue}</span>
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </section>
          </div>
        )}

        {nav === 'compare' && (
          <CompareFormatsView
            plannerMode={plannerMode}
            onOpenInWorkbench={(selectedPlan, selectedBrief) => {
              setPlan(selectedPlan);
              setBrief(selectedBrief);
              setAspectRatio(selectedPlan.aspectRatio);
              setLicenseScope(selectedPlan.licenseScope);
              setActiveBeatIndex(0);
              setNav('workbench');
              setStatusNotice(`Loaded "${selectedPlan.projectTitle}" into Workbench.`);
            }}
          />
        )}

        {nav === 'mcp' && <McpServerView />}

        {nav === 'registry' && (
          <SkillRegistryView
            enabledSkillIds={enabledSkillIds}
            onToggleSkill={handleToggleSkill}
            onResetDefaults={handleResetSkillDefaults}
            onEnableSkippedBenchmark={handleEnableSkippedBenchmark}
            onTestEngineInWorkbench={handleTestEngineInWorkbench}
            licenseScope={licenseScope}
          />
        )}

        {nav === 'tools' && (
          <ToolsWorkspace
            plannerMode={plannerMode}
            initialTab={toolsInitialTab}
            activeBeatNumber={activeBeatIndex + 1}
            onAssignVectorIcon={(icon: BeatVectorIcon) => {
              handleBeatEdit(activeBeatIndex, { vectorIcon: icon });
              setNav('workbench');
              setStatusNotice(`Assigned ${icon.pack}:${icon.name} SVG icon to Beat ${activeBeatIndex + 1}.`);
            }}
            onAssignBeatImage={(imageUrl: string, label?: string) => {
              handleBeatEdit(activeBeatIndex, { imageUrl });
              setNav('workbench');
              setStatusNotice(
                `Assigned ${label ? `"${label}"` : 'selected media'} to Beat ${activeBeatIndex + 1}.`
              );
            }}
            onSendScriptToBrief={(cleanedScript) => {
              setBrief(`Create a tightly paced video from this cleaned script:\n\n${cleanedScript}`);
              setNav('workbench');
              setStatusNotice('Loaded cleaned Rough Cut script into Workbench brief.');
            }}
            savedRuns={savedRuns}
            onLoadRun={(run) => {
              setBrief(run.brief);
              setPlan(run.plan);
              setAspectRatio(run.plan.aspectRatio);
              setLicenseScope(run.plan.licenseScope);
              setActiveBeatIndex(0);
              setNav('workbench');
              setStatusNotice(`Loaded "${run.plan.projectTitle}" into Workbench.`);
            }}
            onDeleteRun={(id) =>
              setSavedRuns((prev) => prev.filter((item) => item.id !== id))
            }
          />
        )}
      </main>
    </div>
  );
}
