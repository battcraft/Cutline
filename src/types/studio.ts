export type SkillCategory =
  | 'core_pipeline'
  | 'top_picks'
  | 'big_engines'
  | 'new_looks'
  | 'excluded';

export type BenchmarkVerdict =
  | 'recommended'
  | 'top_pick'
  | 'skip'
  | 'degraded';

export type ExecutionMode =
  | 'live_browser'
  | 'agent_module'
  | 'hybrid_cli';

export type AspectRatio = '16:9' | '9:16' | '1:1';

export type LicenseScope = 'personal' | 'commercial';

export type AgentMode = 'auto' | 'checkpoint';

export type PlannerMode = 'local_thinking' | 'gemini_auto' | 'gemini_lite';

export type VisualEngineId =
  | 'onetake'
  | 'cinematic'
  | 'vox_collage'
  | 'reelmimic_crayon'
  | 'lowpoly_reel'
  | 'lemo_popup'
  | 'pixelfx_arcade'
  | 'hyperframes_clean'
  | 'manim_math'
  | 'remotion_skills'
  | 'pixel2motion'
  | 'lottie_vector'
  | 'hypit_ad'
  | 'manim_skill_basic'
  | 'explainroo';

export type VectorPackId = 'tabler' | 'lucide' | 'phosphor' | 'heroicons' | 'remixicon';

export interface BeatVectorIcon {
  pack: VectorPackId;
  name: string;
}

export type PixelFxPreset =
  | 'none'
  | 'fire'
  | 'magic_burst'
  | 'plasma'
  | 'shockwave'
  | 'cyber_rain'
  | 'starfield'
  | 'portal'
  | 'crt_scan';

export interface SkillDefinition {
  id: string;
  name: string;
  repoSlug: string;
  repoUrl: string;
  category: SkillCategory;
  verdict: BenchmarkVerdict;
  executionMode: ExecutionMode;
  role: string;
  summary: string;
  benchmarkNote?: string;
  licenseWarning?: string;
  installCommand: string;
  promptDirective: string;
  enabledByDefault: boolean;
}

export interface StoryBeat {
  id: string;
  index: number;
  title: string;
  kicker: string;
  durationSec: number;
  visualFocus: string;
  narration: string;
  onScreenText: string;
  cameraMove: 'dolly_in' | 'pan_right' | 'pan_left' | 'zoom_out' | 'continuous_glide' | 'orbit';
  shotRecipe: string;
  sfxCue: string;
  bRollQuery: string;
  accentHex: string;
  bgHex: string;
  pixelFx: PixelFxPreset;
  vectorIcon?: BeatVectorIcon;
  imageUrl?: string;
}

export interface ProductionPlan {
  projectTitle: string;
  logline: string;
  carriedThroughMotif: string;
  aspectRatio: AspectRatio;
  licenseScope: LicenseScope;
  visualEngine: VisualEngineId;
  selectedSkillIds: string[];
  agentReasoning: string;
  licenseNotices: string[];
  musicCue: {
    engine: string;
    bpm: number;
    mood: string;
    instrumentation: string;
    aceStepPrompt: string;
  };
  beats: StoryBeat[];
  motionMaxxApplied: boolean;
  motionMaxxCritique?: string;
  cliWorkflowSteps: string[];
}

export interface RoughCutSegment {
  id: string;
  text: string;
  action: 'keep' | 'cut_filler' | 'cut_false_start' | 'cut_pause';
  reason: string;
  estimatedSec: number;
}

export interface RoughCutResult {
  cleanedScript: string;
  originalWordCount: number;
  keptWordCount: number;
  estimatedSecondsSaved: number;
  segments: RoughCutSegment[];
}

export interface SavedRun {
  id: string;
  createdAt: string;
  brief: string;
  plan: ProductionPlan;
}
