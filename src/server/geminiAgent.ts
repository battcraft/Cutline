import { GoogleGenAI, Type, type GenerateContentResponse } from '@google/genai';
import { SKILLS_CATALOG } from '../data/skillsCatalog.ts';
import type {
  AspectRatio,
  LicenseScope,
  PlannerMode,
  ProductionPlan,
  RoughCutResult,
  VisualEngineId,
} from '../types/studio.ts';
import {
  generateLocalThinkingPlan,
  refineLocalThinkingPlan,
  scrubRoughCutLocal,
} from './localThinkingEngine.ts';
import { pickStudioArtworkForText, searchWikimediaBroll } from './brollSearch.ts';
import { pickBestIconForBeat } from './vectorPacks.ts';

async function attachImagesToPlan(plan: ProductionPlan): Promise<ProductionPlan> {
  const fallbackTopic = plan.projectTitle.replace(/\([^)]*\)/g, '').replace(/[·—]/g, ' ').trim();
  const enrichedBeats = await Promise.all(
    plan.beats.map(async (beat, i) => {
      if (beat.imageUrl) return beat;
      const studioUrl = pickStudioArtworkForText(
        `${beat.title} ${beat.narration} ${plan.projectTitle}`
      );
      if (studioUrl) {
        return { ...beat, imageUrl: studioUrl };
      }
      const query = beat.bRollQuery || beat.title || fallbackTopic;
      let photos = await searchWikimediaBroll(query, 4);
      if (photos.length === 0 && fallbackTopic) {
        photos = await searchWikimediaBroll(fallbackTopic, 5);
      }
      return {
        ...beat,
        imageUrl: photos[i % Math.max(1, photos.length)]?.proxyUrl ?? photos[0]?.proxyUrl,
      };
    })
  );
  return { ...plan, beats: enrichedBeats };
}

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isTransientDemandError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return (
    msg.includes('503') ||
    msg.includes('unavailable') ||
    msg.includes('high demand') ||
    msg.includes('overloaded')
  );
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function generateWithFailover({
  contents,
  systemInstruction,
  responseSchema,
  plannerMode,
}: {
  contents: string;
  systemInstruction: string;
  responseSchema: Record<string, unknown>;
  plannerMode: PlannerMode;
}): Promise<GenerateContentResponse> {
  const ai = getGeminiClient();
  const modelsToTry =
    plannerMode === 'gemini_lite'
      ? ['gemini-3.1-flash-lite']
      : ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'];

  let lastErr: unknown;
  for (const model of modelsToTry) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return await ai.models.generateContent({
          model,
          contents,
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema,
          },
        });
      } catch (err) {
        lastErr = err;
        if (!isTransientDemandError(err)) {
          throw err;
        }
        await sleep(350 * (attempt + 1));
      }
    }
  }
  throw lastErr;
}

export const PLAN_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    projectTitle: { type: Type.STRING },
    logline: { type: Type.STRING },
    carriedThroughMotif: { type: Type.STRING },
    visualEngine: {
      type: Type.STRING,
      description:
        'One of: onetake, cinematic, vox_collage, reelmimic_crayon, lowpoly_reel, lemo_popup, pixelfx_arcade, hyperframes_clean, manim_math, remotion_skills, pixel2motion, lottie_vector, hypit_ad, manim_skill_basic, explainroo',
    },
    selectedSkillIds: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    agentReasoning: { type: Type.STRING },
    licenseNotices: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    musicCue: {
      type: Type.OBJECT,
      properties: {
        engine: { type: Type.STRING },
        bpm: { type: Type.INTEGER },
        mood: { type: Type.STRING },
        instrumentation: { type: Type.STRING },
        aceStepPrompt: { type: Type.STRING },
      },
      required: ['engine', 'bpm', 'mood', 'instrumentation', 'aceStepPrompt'],
    },
    beats: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          index: { type: Type.INTEGER },
          title: { type: Type.STRING },
          kicker: { type: Type.STRING },
          durationSec: { type: Type.NUMBER },
          visualFocus: { type: Type.STRING },
          narration: { type: Type.STRING },
          onScreenText: { type: Type.STRING },
          cameraMove: {
            type: Type.STRING,
            description:
              'One of: dolly_in, pan_right, pan_left, zoom_out, continuous_glide, orbit',
          },
          shotRecipe: { type: Type.STRING },
          sfxCue: { type: Type.STRING },
          bRollQuery: { type: Type.STRING },
          accentHex: { type: Type.STRING },
          bgHex: { type: Type.STRING },
          pixelFx: {
            type: Type.STRING,
            description:
              'One of: none, fire, magic_burst, plasma, shockwave, cyber_rain, starfield, portal, crt_scan',
          },
        },
        required: [
          'id',
          'index',
          'title',
          'kicker',
          'durationSec',
          'visualFocus',
          'narration',
          'onScreenText',
          'cameraMove',
          'shotRecipe',
          'sfxCue',
          'bRollQuery',
          'accentHex',
          'bgHex',
          'pixelFx',
        ],
      },
    },
    motionMaxxApplied: { type: Type.BOOLEAN },
    motionMaxxCritique: { type: Type.STRING },
    cliWorkflowSteps: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
  },
  required: [
    'projectTitle',
    'logline',
    'carriedThroughMotif',
    'visualEngine',
    'selectedSkillIds',
    'agentReasoning',
    'licenseNotices',
    'musicCue',
    'beats',
    'motionMaxxApplied',
    'cliWorkflowSteps',
  ],
};

const ROUGH_CUT_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    cleanedScript: { type: Type.STRING },
    originalWordCount: { type: Type.INTEGER },
    keptWordCount: { type: Type.INTEGER },
    estimatedSecondsSaved: { type: Type.NUMBER },
    segments: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          text: { type: Type.STRING },
          action: {
            type: Type.STRING,
            description: 'One of: keep, cut_filler, cut_false_start, cut_pause',
          },
          reason: { type: Type.STRING },
          estimatedSec: { type: Type.NUMBER },
        },
        required: ['id', 'text', 'action', 'reason', 'estimatedSec'],
      },
    },
  },
  required: [
    'cleanedScript',
    'originalWordCount',
    'keptWordCount',
    'estimatedSecondsSaved',
    'segments',
  ],
};

export interface PlanVideoArgs {
  brief: string;
  aspectRatio?: AspectRatio;
  licenseScope?: LicenseScope;
  enabledSkillIds?: string[];
  preferredEngine?: string;
  rawTranscript?: string;
  plannerMode?: PlannerMode;
}

export async function generateProductionPlan({
  brief,
  aspectRatio = '16:9',
  licenseScope = 'personal',
  enabledSkillIds = [],
  preferredEngine = 'auto',
  rawTranscript = '',
  plannerMode = 'local_thinking',
}: PlanVideoArgs): Promise<ProductionPlan> {
  if (plannerMode === 'local_thinking') {
    const localPlan = generateLocalThinkingPlan({
      brief,
      aspectRatio,
      licenseScope,
      enabledSkillIds,
      preferredEngine,
    });
    return await attachImagesToPlan(localPlan);
  }

  const activeSkills = SKILLS_CATALOG.filter((s) =>
    enabledSkillIds.length > 0 ? enabledSkillIds.includes(s.id) : s.enabledByDefault
  );

  const skippedOrDegraded = activeSkills.filter(
    (s) => s.verdict === 'skip' || s.verdict === 'degraded'
  );

  const skillManifest = activeSkills
    .map(
      (s) =>
        `- ${s.id} (${s.name}, ${s.repoSlug}, verdict=${s.verdict}${
          s.licenseWarning ? `, LICENSE_WARNING="${s.licenseWarning}"` : ''
        }): ${s.promptDirective}`
    )
    .join('\n');

  const systemInstruction = `You are the Cutline Studio Production Agent. You orchestrate curated open-source video creation skills into a single coherent, high-craft production plan.

RULES:
1. Prefer top-performing engines (onetake, cinematic-skill, hyperframes, video-shotcraft, vox-director, reelmimic, claude-animation-skills, lemo-opuscar, pixelfx, motionmaxxing) and core pipeline modules (storyboard, motion-graphics, free-b-roll, rough-cut, mmaudio, ace-step, openscreen, gaze-correction, robust-video-matting).
2. NEVER recommend excluded skills (explainroo, remotion-skills, pixel2motion, text-to-lottie, hypit, openmotion, vibe-motion, agent-video-toolkit, manim-skill) unless the user specifically enabled them, and even then prefer better alternatives.
3. LICENSE CHECK: If licenseScope is "commercial", NEVER pick "onetake" as visualEngine because feitangyuan/onetake is personal-use licensed. Add a clear note in licenseNotices explaining why onetake was avoided (or flagging it if the user forced it).
4. ONE CARRIED-THROUGH MOTIF: Define a single concrete visual idea (carriedThroughMotif) that connects Beat 1 through the final beat. Avoid generic AI filler slogans.
5. VISUAL ENGINE SELECTION:
   - "onetake": continuous shot product launches (only when licenseScope is "personal")
   - "cinematic": narrated documentaries, stories, essays, historical pieces
   - "vox_collage": explainers, journalism, economics, breakdowns
   - "reelmimic_crayon": warm 2D storybook, kids/educational, illustrated tales
   - "lowpoly_reel": vertical 9:16 tech/geography/data reels
   - "lemo_popup": architectural, pop-up book, tactile cultural shorts
   - "pixelfx_arcade": gaming trailers, retro tech, indie devlogs (use pixelFx values like fire, magic_burst, plasma, shockwave, cyber_rain, starfield, portal, crt_scan!)
   - "hyperframes_clean": crisp SaaS product demos and UI launch videos
   - "manim_math": 3Blue1Brown-style mathematical animations, coordinate grids, equations, and plots
   - Benchmark-skipped comparison engines (use only when preferredEngine matches or user enables them): "remotion_skills", "pixel2motion", "lottie_vector", "hypit_ad", "manim_skill_basic", "explainroo".
   If preferredEngine is not "auto", honor preferredEngine (unless commercial license blocks onetake, in which case use hyperframes_clean and explain in licenseNotices).
6. BEAT TIMING: Generate 5 to 6 crisp beats. Each beat's onScreenText must be 2 to 6 punchy words. Each beat's durationSec must be between 3 and 7 seconds.
7. COLOR DISCIPLINE: Choose high-contrast bgHex (dark or rich editorial tone) and accentHex per beat that harmonize across the film.
8. CLI WORKFLOW STEPS: Include 3 to 5 practical command/workflow hints referencing only the heavy local tools actually selected.`;

  const userPrompt = `Brief: ${brief.trim()}
Aspect Ratio: ${aspectRatio}
License Scope: ${licenseScope}
Preferred Visual Engine: ${preferredEngine}
${rawTranscript.trim() ? `Attached Raw Transcript:\n${rawTranscript.trim()}\n` : ''}
${
  skippedOrDegraded.length > 0
    ? `Note: User manually enabled benchmark-warned skills: ${skippedOrDegraded.map((s) => s.name).join(', ')}. Address quality tradeoffs in agentReasoning.\n`
    : ''
}
Available Active Skills:
${skillManifest}`;

  const response = await generateWithFailover({
    contents: userPrompt,
    systemInstruction,
    responseSchema: PLAN_RESPONSE_SCHEMA,
    plannerMode,
  });

  const rawText = (response.text ?? '{}').trim();
  const parsed = JSON.parse(rawText) as Omit<
    ProductionPlan,
    'aspectRatio' | 'licenseScope'
  >;

  const built: ProductionPlan = {
    ...parsed,
    aspectRatio,
    licenseScope,
    beats: (parsed.beats ?? []).map((b, i) => ({
      ...b,
      index: i + 1,
      id: b.id || `beat-${i + 1}`,
      vectorIcon: b.vectorIcon ?? pickBestIconForBeat(`${b.title} ${b.narration} ${b.visualFocus}`, i),
    })),
  };
  return await attachImagesToPlan(built);
}

export async function refineProductionPlan({
  plan,
  feedback = '',
  runMotionMaxx = false,
  plannerMode = 'local_thinking',
}: {
  plan: ProductionPlan;
  feedback?: string;
  runMotionMaxx?: boolean;
  plannerMode?: PlannerMode;
}): Promise<ProductionPlan> {
  if (plannerMode === 'local_thinking') {
    return refineLocalThinkingPlan({ plan, feedback, runMotionMaxx });
  }

  const systemInstruction = `You are the Cutline Studio Agent performing an in-between review and polish pass.
${
  runMotionMaxx
    ? `MODE: MOTIONMAXXING UN-SLOP PASS (Tejashmakwana/motionmaxxing).
Audit the existing storyboard and motion plan ruthlessly:
1. Eliminate generic corporate clichés, filler phrases, and redundant beats.
2. Enforce ONE carried-through visual motif across every beat.
3. Tighten onScreenText to 2-5 razor-sharp words per beat.
4. Upgrade shotRecipe and cameraMove so no two consecutive beats feel static or repetitive.
5. Set motionMaxxApplied = true and write a concrete, honest motionMaxxCritique explaining what was fixed.`
    : `MODE: AGENT-IN-THE-LOOP STEERING.
Apply the user's feedback directly to the production plan while preserving aspectRatio (${plan.aspectRatio}) and licenseScope (${plan.licenseScope}).`
}`;

  const response = await generateWithFailover({
    contents: `Current Plan JSON:\n${JSON.stringify(plan, null, 2)}\n\nUser Feedback / Instruction:\n${
      feedback.trim() || 'Run full motionmaxxing un-slop polish pass.'
    }`,
    systemInstruction,
    responseSchema: PLAN_RESPONSE_SCHEMA,
    plannerMode,
  });

  const rawText = (response.text ?? '{}').trim();
  const parsed = JSON.parse(rawText) as Omit<
    ProductionPlan,
    'aspectRatio' | 'licenseScope'
  >;

  return {
    ...parsed,
    aspectRatio: plan.aspectRatio,
    licenseScope: plan.licenseScope,
    motionMaxxApplied: runMotionMaxx ? true : Boolean(parsed.motionMaxxApplied),
    beats: (parsed.beats ?? []).map((b, i) => ({
      ...b,
      index: i + 1,
      id: b.id || `beat-${i + 1}`,
      vectorIcon:
        b.vectorIcon ??
        plan.beats[i]?.vectorIcon ??
        pickBestIconForBeat(`${b.title} ${b.narration} ${b.visualFocus}`, i),
      imageUrl: b.imageUrl ?? plan.beats[i]?.imageUrl,
    })),
  };
}

export async function scrubRoughCutTranscript(
  transcript: string,
  plannerMode: PlannerMode = 'local_thinking'
): Promise<RoughCutResult> {
  if (plannerMode === 'local_thinking') {
    return scrubRoughCutLocal(transcript);
  }

  const systemInstruction = `You are implementing the Rough Cut transcript scrubbing workflow (matt-j-penny/rough-cut).
Break the input transcript into sequential spoken segments.
Classify each segment as:
- "keep": crisp, intentional content to keep in the cut
- "cut_filler": filler words ("um", "uh", "like", "you know", "so basically")
- "cut_false_start": stumbled starts, repeated half-sentences, or self-corrections before the clean take
- "cut_pause": explicit dead air markers ([pause], ..., [silence], stage directions)

Return the reassembled cleanedScript containing ONLY the "keep" segments cleanly punctuated, plus accurate word counts and estimatedSecondsSaved (assume ~2.4 words/sec plus pause durations).`;

  const response = await generateWithFailover({
    contents: `Transcript to scrub:\n${transcript.trim()}`,
    systemInstruction,
    responseSchema: ROUGH_CUT_SCHEMA,
    plannerMode,
  });

  const rawText = (response.text ?? '{}').trim();
  return JSON.parse(rawText) as RoughCutResult;
}

export interface ComparisonVariant {
  id: string;
  formatLabel: string;
  bestFor: string;
  pacingNote: string;
  plan: ProductionPlan;
}

export async function generateMultiFormatComparison({
  topic,
  audience,
  licenseScope = 'commercial',
  formats,
  plannerMode = 'local_thinking',
  includeSkippedModels = false,
}: {
  topic: string;
  audience: string;
  licenseScope?: LicenseScope;
  formats?: { engine: VisualEngineId; aspectRatio: AspectRatio; label: string }[];
  plannerMode?: PlannerMode;
  includeSkippedModels?: boolean;
}): Promise<ComparisonVariant[]> {
  const defaultFormats = [
    {
      engine: 'vox_collage' as VisualEngineId,
      aspectRatio: '16:9' as AspectRatio,
      label: 'Vox Paper-Collage (Recommended · 16:9)',
    },
    {
      engine: 'lowpoly_reel' as VisualEngineId,
      aspectRatio: '9:16' as AspectRatio,
      label: 'Vertical Reel (Recommended · 9:16)',
    },
    {
      engine: 'pixelfx_arcade' as VisualEngineId,
      aspectRatio: '16:9' as AspectRatio,
      label: 'PixelFX Simulation (Recommended · 16:9)',
    },
  ];

  const skippedBenchmarkFormats = includeSkippedModels
    ? [
        {
          engine: 'remotion_skills' as VisualEngineId,
          aspectRatio: '16:9' as AspectRatio,
          label: 'Remotion Skills (Skipped · 5.8 vs 7.1m)',
        },
        {
          engine: 'pixel2motion' as VisualEngineId,
          aspectRatio: '16:9' as AspectRatio,
          label: 'pixel2motion + OpenMotion (Skipped · 2.3 vs 6.0m)',
        },
        {
          engine: 'hypit_ad' as VisualEngineId,
          aspectRatio: '16:9' as AspectRatio,
          label: 'hypit Ad Cloner (Skipped · 5.2 vs 19.1m)',
        },
        {
          engine: 'explainroo' as VisualEngineId,
          aspectRatio: '16:9' as AspectRatio,
          label: 'explainroo (Degraded · 13.0 vs 7.5m Worse)',
        },
      ]
    : [];

  const targets =
    formats && formats.length > 0 ? formats : [...defaultFormats, ...skippedBenchmarkFormats];

  const results = await Promise.all(
    targets.map(async (target, idx) => {
      const effectiveLicense: LicenseScope =
        target.engine === 'onetake' ? 'personal' : licenseScope;
      const plan = await generateProductionPlan({
        brief: `Topic: ${topic}. Target audience: ${audience}. Tailor visual storytelling, pacing, and on-screen explanations strictly for ${target.label}.`,
        aspectRatio: target.aspectRatio,
        licenseScope: effectiveLicense,
        preferredEngine: target.engine,
        plannerMode,
      });
      const totalSec = plan.beats.reduce((s, b) => s + b.durationSec, 0);
      return {
        id: `cmp-${idx + 1}-${target.engine}`,
        formatLabel: target.label,
        bestFor:
          target.engine === 'explainroo'
            ? 'Benchmark warning: overcrowded bubbles & worse pacing (13.0 vs 7.5 min)'
            : target.engine === 'hypit_ad'
              ? 'Ad-template cloner with high runtime cost (5.2 vs 19.1 min)'
              : target.engine === 'remotion_skills'
                ? 'Rigid React composition wrapper — low delta over baseline (5.8 vs 7.1 min)'
                : target.engine === 'pixel2motion'
                  ? 'Stepped keyframe sprite reveal (2.3 vs 6.0 min)'
                  : target.aspectRatio === '9:16'
                    ? 'Short-form mobile revision and rapid hook retention'
                    : target.engine === 'vox_collage'
                      ? 'Structured conceptual breakdown with highlighted thresholds'
                      : target.engine === 'pixelfx_arcade'
                        ? 'Interactive simulation and hazard/threshold visualization'
                        : 'Continuous spatial flow without jarring slide cuts',
        pacingNote: `${plan.beats.length} beats · ${totalSec.toFixed(1)}s · ${target.aspectRatio}`,
        plan,
      };
    })
  );

  return results;
}
