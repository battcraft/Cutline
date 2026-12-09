import { SKILLS_CATALOG } from '../data/skillsCatalog.ts';
import type {
  AspectRatio,
  LicenseScope,
  PixelFxPreset,
  ProductionPlan,
  RoughCutResult,
  RoughCutSegment,
  StoryBeat,
  VisualEngineId,
} from '../types/studio.ts';
import { pickStudioArtworkForText } from './brollSearch.ts';
import { pickBestIconForBeat } from './vectorPacks.ts';

const SLOP_WORDS =
  /\b(revolutionary|seamlessly|game-changing|cutting-edge|next-gen|unleash|unlock|elevate|hyper-personalized|synergy|transformative|reimagine)\b/gi;

const CAMERA_SEQUENCE: StoryBeat['cameraMove'][] = [
  'dolly_in',
  'pan_right',
  'zoom_out',
  'pan_left',
  'continuous_glide',
  'orbit',
];

const SHOT_RECIPES = [
  'Hero Dolly-In',
  'Triple Marker Highlight',
  'Threshold Band Reveal',
  'Split Tradeoff Card',
  'Metric Lock & Close',
  'Kinetic Bento Reveal',
];

const PALETTES: Record<string, { bg: string; accents: string[] }> = {
  vox_collage: {
    bg: '#F3EFE6',
    accents: ['#D97706', '#2563EB', '#16A34A', '#0284C7', '#DC2626'],
  },
  reelmimic_crayon: {
    bg: '#FAF5E8',
    accents: ['#EA580C', '#0284C7', '#16A34A', '#9333EA', '#D97706'],
  },
  pixelfx_arcade: {
    bg: '#090D16',
    accents: ['#38BDF8', '#F97316', '#22C55E', '#A855F7', '#3B82F6'],
  },
  cinematic: {
    bg: '#0E1117',
    accents: ['#EAB308', '#60A5FA', '#34D399', '#F59E0B', '#F8FAFC'],
  },
  manim_math: {
    bg: '#06080E',
    accents: ['#58C4DD', '#83C167', '#FFFF00', '#FC6255', '#9A72AC'],
  },
  remotion_skills: {
    bg: '#0F172A',
    accents: ['#3B82F6', '#64748B', '#38BDF8', '#94A3B8', '#3B82F6'],
  },
  pixel2motion: {
    bg: '#0B1120',
    accents: ['#22D3EE', '#F59E0B', '#22D3EE', '#94A3B8', '#38BDF8'],
  },
  lottie_vector: {
    bg: '#F8FAFC',
    accents: ['#6366F1', '#0EA5E9', '#10B981', '#F59E0B', '#64748B'],
  },
  hypit_ad: {
    bg: '#18181B',
    accents: ['#EF4444', '#F97316', '#EAB308', '#EF4444', '#F97316'],
  },
  manim_skill_basic: {
    bg: '#111318',
    accents: ['#E2E8F0', '#94A3B8', '#CBD5E1', '#E2E8F0', '#94A3B8'],
  },
  explainroo: {
    bg: '#E5E7EB',
    accents: ['#CA8A04', '#2563EB', '#DC2626', '#CA8A04', '#2563EB'],
  },
  default: {
    bg: '#0F172A',
    accents: ['#3B82F6', '#38BDF8', '#10B981', '#F59E0B', '#60A5FA'],
  },
};

function detectDomain(text: string): 'battery_ee' | 'gaming' | 'software' | 'documentary' | 'explainer' {
  const lower = text.toLowerCase();
  if (/(battery|bms|lithium|cell|voltage|current|soc|soh|thermal|kalman|circuit|ohm|watt|amp)/.test(lower)) {
    return 'battery_ee';
  }
  if (/(game|pixel|arcade|boss|dungeon|trailer|rpg|voxel|shader|sprite|fps)/.test(lower)) {
    return 'gaming';
  }
  if (/(documentary|history|19\d\d|18\d\d|biography|founded|story of|chronicle|film)/.test(lower)) {
    return 'documentary';
  }
  if (/(code|software|app|api|mcp|pull request|dashboard|saas|terminal|developer|ui)/.test(lower)) {
    return 'software';
  }
  return 'explainer';
}

function extractKeyTerms(brief: string): string[] {
  const formulas = brief.match(/[A-Za-z0-9_]+(?:\s*[=+\-*/·]\s*[A-Za-z0-9_.²³]+)+|\d+(?:\.\d+)?\s*(?:V|A|W|Hz|°C|%|s|ms|BPM)/g) ?? [];
  const stop = new Set([
    'about', 'after', 'around', 'audience', 'because', 'before', 'between', 'build', 'collage',
    'create', 'explain', 'explainer', 'explanations', 'every', 'first', 'format', 'grade',
    'into', 'make', 'more', 'on-screen', 'other', 'pacing', 'paper', 'paper-collage', 'reel',
    'short', 'show', 'showing', 'simulation', 'storytelling', 'strictly', 'students', 'tailor',
    'target', 'their', 'these', 'those', 'through', 'topic', 'using', 'vertical', 'video',
    'visual', 'where', 'which', 'while', 'with', 'without', 'would', 'your', '10th', '12th',
  ]);
  const words = brief
    .replace(/[^\w\s.\-°/%]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !stop.has(w.toLowerCase()));

  const unique: string[] = [];
  for (const item of [...formulas, ...words]) {
    const clean = item.trim();
    if (clean && !unique.some((u) => u.toLowerCase() === clean.toLowerCase())) {
      unique.push(clean);
    }
    if (unique.length >= 10) break;
  }
  return unique.length > 0 ? unique : ['Core System', 'Key Signal', 'Safety Bound', 'Final Output'];
}

function extractClauses(brief: string): string[] {
  const raw = brief
    .split(/[.!?;]+|\band\b|\bwhile\b|\bthen\b/i)
    .map((s) => s.replace(SLOP_WORDS, '').replace(/\s+/g, ' ').trim())
    .filter((s) => s.length > 8);
  return raw.length > 0 ? raw : [brief.trim()];
}

function trimWords(input: string, maxWords: number): string {
  const cleaned = input.replace(SLOP_WORDS, '').replace(/\s+/g, ' ').trim();
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length <= maxWords) return cleaned;
  return words.slice(0, maxWords).join(' ').replace(/[,:;]$/, '') + '.';
}

export function generateLocalThinkingPlan({
  brief,
  aspectRatio = '16:9',
  licenseScope = 'personal',
  enabledSkillIds = [],
  preferredEngine = 'auto',
}: {
  brief: string;
  aspectRatio?: AspectRatio;
  licenseScope?: LicenseScope;
  enabledSkillIds?: string[];
  preferredEngine?: string;
}): ProductionPlan {
  const domain = detectDomain(brief);
  const terms = extractKeyTerms(brief);
  const clauses = extractClauses(brief);
  const lower = brief.toLowerCase();
  const licenseNotices: string[] = [];

  const allRequestedSkills = SKILLS_CATALOG.filter((s) =>
    enabledSkillIds.length > 0 ? enabledSkillIds.includes(s.id) : s.enabledByDefault
  );
  const activeSkills = allRequestedSkills;

  // Engine routing (now honors manually enabled skipped/degraded benchmark skills too)
  let visualEngine: VisualEngineId = 'vox_collage';
  if (preferredEngine !== 'auto') {
    visualEngine = preferredEngine as VisualEngineId;
  } else if (enabledSkillIds.includes('explainroo')) {
    visualEngine = 'explainroo';
  } else if (enabledSkillIds.includes('hypit')) {
    visualEngine = 'hypit_ad';
  } else if (enabledSkillIds.includes('remotion-skills')) {
    visualEngine = 'remotion_skills';
  } else if (enabledSkillIds.includes('pixel2motion') || enabledSkillIds.includes('openmotion') || enabledSkillIds.includes('vibe-motion')) {
    visualEngine = 'pixel2motion';
  } else if (enabledSkillIds.includes('text-to-lottie') || enabledSkillIds.includes('agent-video-toolkit')) {
    visualEngine = 'lottie_vector';
  } else if (enabledSkillIds.includes('manim-skill')) {
    visualEngine = 'manim_skill_basic';
  } else if (aspectRatio === '9:16' && domain !== 'gaming') {
    visualEngine = 'lowpoly_reel';
  } else if (domain === 'gaming') {
    visualEngine = 'pixelfx_arcade';
  } else if (domain === 'documentary') {
    visualEngine = 'cinematic';
  } else if (domain === 'software') {
    visualEngine = licenseScope === 'personal' ? 'onetake' : 'hyperframes_clean';
  } else if (domain === 'battery_ee') {
    visualEngine = 'vox_collage';
  } else {
    visualEngine = 'hyperframes_clean';
  }

  const isBenchmarkLegacy =
    visualEngine === 'remotion_skills' ||
    visualEngine === 'pixel2motion' ||
    visualEngine === 'lottie_vector' ||
    visualEngine === 'hypit_ad' ||
    visualEngine === 'manim_skill_basic' ||
    visualEngine === 'explainroo';

  if (licenseScope === 'commercial' && visualEngine === 'onetake') {
    visualEngine = 'hyperframes_clean';
    licenseNotices.push(
      'Commercial license active: Local Thinking Engine routed away from feitangyuan/onetake (personal-use only) to HyperFrames Launch Motion.'
    );
  } else if (visualEngine === 'onetake') {
    licenseNotices.push(
      'feitangyuan/onetake selected under Personal license scope. Verify terms before paid client work.'
    );
  }
  if (visualEngine === 'explainroo') {
    licenseNotices.push(
      'Benchmark warning: vincentsch/explainroo is running in comparison mode (13.0 vs 7.5 min alone — produced cluttered output in benchmark tests).'
    );
  } else if (isBenchmarkLegacy) {
    licenseNotices.push(
      `Benchmark comparison active: running skipped engine "${visualEngine}" to compare side-by-side against recommended skills.`
    );
  }

  const gradeTag = lower.includes('10th')
    ? '10TH GRADE'
    : lower.includes('12th')
      ? '12TH GRADE'
      : domain === 'gaming'
        ? 'ARCADE'
        : domain === 'software'
          ? 'PRODUCT'
          : 'EXPLAINER';

  const titleTopic = trimWords(terms.slice(0, 3).join(' · ') || clauses[0], 5).replace(/\.$/, '');
  const projectTitle = `${titleTopic} (${visualEngine.replace('_', ' ')})`;

  const motif =
    domain === 'battery_ee'
      ? `A live voltage & thermal threshold marker tracking ${terms[0] ?? 'cell balance'}`
      : domain === 'gaming'
        ? `An 8-bit energy core reacting to ${terms[0] ?? 'each game beat'}`
        : domain === 'software'
          ? `A single cursor focus frame gliding across ${terms[0] ?? 'every workflow step'}`
          : `A continuous visual anchor connecting ${terms[0] ?? 'cause'} to ${terms[1] ?? 'outcome'}`;

  const palette = PALETTES[visualEngine] ?? PALETTES.default;
  const pixelPresets: PixelFxPreset[] =
    visualEngine === 'pixelfx_arcade'
      ? ['starfield', 'fire', 'shockwave', 'plasma', 'crt_scan']
      : ['none', 'none', 'none', 'none', 'none'];

  const dur = aspectRatio === '9:16' ? 3.5 : 4.5;

  const beatSpecs: {
    title: string;
    kicker: string;
    onScreen: string;
    narration: string;
    focus: string;
    sfx: string;
  }[] = [
    {
      title: 'Core Hook & Stakes',
      kicker: `${gradeTag} · HOOK`,
      onScreen: trimWords(`${terms[0] ?? 'Why it matters'} first.`, 4),
      narration: clauses[0] || brief.trim(),
      focus: `Opens directly on ${terms[0] ?? 'the core subject'} inside a clean high-contrast frame.`,
      sfx: 'Soft rising transient into crisp marker hit',
    },
    {
      title: 'Underlying Mechanism',
      kicker: 'MECHANISM',
      onScreen: trimWords(`How ${terms[1] ?? terms[0] ?? 'the system'} works.`, 5),
      narration:
        clauses[1] ||
        `Here is how ${terms[0] ?? 'the system'} coordinates ${terms[1] ?? 'inputs'} and ${terms[2] ?? 'controls'} in real time.`,
      focus: `Step-by-step spatial link between ${terms[0] ?? 'input'} and ${terms[1] ?? 'output'}.`,
      sfx: 'Clean mechanical click + subtle tonal swell',
    },
    {
      title: 'Thresholds & Proof',
      kicker: 'EVIDENCE',
      onScreen: trimWords(`${terms[2] ?? terms[1] ?? 'Measured limits'} in action.`, 5),
      narration:
        clauses[2] ||
        `Watching ${terms[2] ?? 'key measurements'} keeps performance predictable under changing loads.`,
      focus: `Highlighted boundary markers around ${terms[2] ?? 'critical operating limits'}.`,
      sfx: 'Two-tone measurement chime',
    },
    {
      title: 'Tradeoff & Guardrail',
      kicker: 'CONTROL',
      onScreen: trimWords(`Balance ${terms[3] ?? 'efficiency'} & safety.`, 5),
      narration:
        clauses[3] ||
        `Without active guardrails, ${terms[0] ?? 'the system'} drifts—tight feedback keeps every stage balanced.`,
      focus: `Side-by-side contrast between unguarded drift and controlled balance.`,
      sfx: 'Tight relay snap into smooth pad',
    },
    {
      title: 'Actionable Takeaway',
      kicker: 'SUMMARY',
      onScreen: trimWords(`${terms.slice(0, 3).join(' · ') || 'Clear system control'}.`, 5),
      narration:
        clauses[4] ||
        `Remember the core chain: ${terms.slice(0, 3).join(', ')}—working together in one cohesive loop.`,
      focus: `Final lockup uniting ${motif.toLowerCase()}.`,
      sfx: 'Clean harmonic chord resolve',
    },
  ];

  const beats: StoryBeat[] = beatSpecs.map((spec, idx) => {
    const legacyShotRecipe =
      visualEngine === 'remotion_skills'
        ? 'Remotion <Sequence> Box'
        : visualEngine === 'pixel2motion'
          ? 'pixel2motion 8fps Keyframe'
          : visualEngine === 'lottie_vector'
            ? 'Lottie Flat Shape Morph'
            : visualEngine === 'hypit_ad'
              ? `Hypit Cloned Hook #${idx + 1}`
              : visualEngine === 'manim_skill_basic'
                ? 'Basic Chalk Line'
                : visualEngine === 'explainroo'
                  ? 'Cluttered Auto-Bubble'
                  : SHOT_RECIPES[idx % SHOT_RECIPES.length];

    const onScreen =
      visualEngine === 'explainroo'
        ? `${spec.onScreen} — plus dense secondary definition notes and unedited sub-points (${terms.slice(0, 3).join(', ')})`
        : visualEngine === 'hypit_ad'
          ? `STOP SCROLLING: ${spec.onScreen}`
          : spec.onScreen;

    return {
      id: `local-beat-${idx + 1}`,
      index: idx + 1,
      title: spec.title,
      kicker: spec.kicker,
      durationSec: dur,
      visualFocus: spec.focus,
      narration: spec.narration,
      onScreenText: onScreen,
      cameraMove: isBenchmarkLegacy ? 'dolly_in' : CAMERA_SEQUENCE[idx % CAMERA_SEQUENCE.length],
      shotRecipe: legacyShotRecipe,
      sfxCue: spec.sfx,
      bRollQuery:
        terms.length >= 2
          ? `${terms[idx % terms.length]} ${terms[(idx + 1) % terms.length]}`
          : terms[0] ?? (domain === 'battery_ee' ? 'lithium battery' : 'science diagram'),
      accentHex: palette.accents[idx % palette.accents.length],
      bgHex: palette.bg,
      pixelFx: pixelPresets[idx % pixelPresets.length],
      vectorIcon: pickBestIconForBeat(`${spec.title} ${spec.narration} ${spec.focus}`, idx),
      imageUrl: pickStudioArtworkForText(`${spec.title} ${spec.narration} ${brief}`),
    };
  });

  const selectedIds = activeSkills
    .filter((s) =>
      [
        'storyboard',
        'motion-graphics',
        'video-shotcraft',
        'motionmaxxing',
        'hyperframes',
        'mmaudio',
        'ace-step',
        'free-b-roll',
        visualEngine === 'vox_collage' ? 'vox-director' : '',
        visualEngine === 'onetake' ? 'onetake' : '',
        visualEngine === 'cinematic' ? 'cinematic-skill' : '',
        visualEngine === 'pixelfx_arcade' ? 'pixelfx' : '',
        visualEngine === 'lowpoly_reel' ? 'claude-animation-skills' : '',
        visualEngine === 'remotion_skills' ? 'remotion-skills' : '',
        visualEngine === 'pixel2motion' ? 'pixel2motion' : '',
        visualEngine === 'lottie_vector' ? 'text-to-lottie' : '',
        visualEngine === 'hypit_ad' ? 'hypit' : '',
        visualEngine === 'manim_skill_basic' ? 'manim-skill' : '',
        visualEngine === 'explainroo' ? 'explainroo' : '',
      ].includes(s.id)
    )
    .map((s) => s.id);

  const bpm = aspectRatio === '9:16' || domain === 'gaming' ? 124 : domain === 'documentary' ? 96 : 110;

  return {
    projectTitle,
    logline: trimWords(brief, 18),
    carriedThroughMotif: isBenchmarkLegacy
      ? `Benchmark legacy template (${visualEngine}) — uniform card layout without adaptive motif`
      : motif,
    aspectRatio,
    licenseScope,
    visualEngine,
    selectedSkillIds: selectedIds.length > 0 ? selectedIds : ['storyboard', 'motion-graphics', 'hyperframes'],
    agentReasoning: isBenchmarkLegacy
      ? `Running benchmark-skipped engine "${visualEngine}" intentionally so you can compare its output side-by-side against recommended tools (OneTake / Vox / ManimCE).`
      : `Built deterministically by the Local Thinking Engine (No AI API used). Detected "${domain}" domain (${gradeTag}), routed to "${visualEngine}" with alternating ShotCraft camera moves and ${licenseScope} license compliance.`,
    licenseNotices,
    musicCue: {
      engine: 'ACE-Step-1.5',
      bpm,
      mood: domain === 'gaming' ? 'High-energy retro arcade pulse' : 'Focused educational clarity',
      instrumentation:
        domain === 'battery_ee'
          ? 'Marimba pluck, clean electric bass, tight dry percussion'
          : 'Warm analog synth pad, crisp snare, subtle sub pulse',
      aceStepPrompt: `${bpm} BPM ${domain.replace('_', ' ')} underscore, clean rhythmic pulse, zero harsh reverb`,
    },
    beats,
    motionMaxxApplied: !isBenchmarkLegacy,
    motionMaxxCritique: isBenchmarkLegacy
      ? `Skipped MotionMaxx un-slop pass to show raw "${visualEngine}" benchmark baseline behavior.`
      : 'Local Thinking Engine enforced <=5 words per headline, zero consecutive repeated camera moves, and removed filler buzzwords.',
    cliWorkflowSteps: [
      'Built locally with zero LLM calls — export directly to WebM or HyperFrames HTML.',
      'Optionally pair with hkchengrex/MMAudio or ace-step/ACE-Step-1.5 for mastered audio stems.',
    ],
  };
}

export function refineLocalThinkingPlan({
  plan,
  feedback = '',
  runMotionMaxx = true,
}: {
  plan: ProductionPlan;
  feedback?: string;
  runMotionMaxx?: boolean;
}): ProductionPlan {
  const lower = feedback.toLowerCase();
  let nextEngine = plan.visualEngine;
  let nextRatio = plan.aspectRatio;
  let durationScale = 1;

  if (lower.includes('vox') || lower.includes('paper') || lower.includes('collage')) {
    nextEngine = 'vox_collage';
  } else if (lower.includes('pixel') || lower.includes('arcade') || lower.includes('fire')) {
    nextEngine = 'pixelfx_arcade';
  } else if (lower.includes('cinematic') || lower.includes('documentary')) {
    nextEngine = 'cinematic';
  } else if (lower.includes('crayon') || lower.includes('storybook')) {
    nextEngine = 'reelmimic_crayon';
  } else if (lower.includes('pop') || lower.includes('lemo')) {
    nextEngine = 'lemo_popup';
  } else if (lower.includes('reel') || lower.includes('lowpoly') || lower.includes('vertical')) {
    nextEngine = 'lowpoly_reel';
    nextRatio = '9:16';
  } else if (lower.includes('onetake') && plan.licenseScope === 'personal') {
    nextEngine = 'onetake';
  } else if (lower.includes('hyperframes')) {
    nextEngine = 'hyperframes_clean';
  } else if (lower.includes('manim_skill') || lower.includes('basic manim')) {
    nextEngine = 'manim_skill_basic';
  } else if (lower.includes('manim') || lower.includes('math') || lower.includes('3b1b')) {
    nextEngine = 'manim_math';
  } else if (lower.includes('remotion')) {
    nextEngine = 'remotion_skills';
  } else if (lower.includes('pixel2motion') || lower.includes('openmotion') || lower.includes('vibe')) {
    nextEngine = 'pixel2motion';
  } else if (lower.includes('lottie')) {
    nextEngine = 'lottie_vector';
  } else if (lower.includes('hypit')) {
    nextEngine = 'hypit_ad';
  } else if (lower.includes('explainroo')) {
    nextEngine = 'explainroo';
  }

  if (lower.includes('9:16')) nextRatio = '9:16';
  else if (lower.includes('16:9')) nextRatio = '16:9';
  else if (lower.includes('1:1')) nextRatio = '1:1';

  if (lower.includes('shorter') || lower.includes('faster') || lower.includes('punchier') || lower.includes('20s')) {
    durationScale = 0.82;
  } else if (lower.includes('longer') || lower.includes('slower')) {
    durationScale = 1.2;
  }

  const palette = PALETTES[nextEngine] ?? PALETTES.default;
  const maxHeadlineWords = runMotionMaxx || lower.includes('punch') ? 5 : 6;

  const updatedBeats: StoryBeat[] = plan.beats.map((beat, idx) => {
    const cleanText = trimWords(beat.onScreenText, maxHeadlineWords);
    const cleanNarration = beat.narration.replace(SLOP_WORDS, '').replace(/\s+/g, ' ').trim();
    const cameraMove = CAMERA_SEQUENCE[idx % CAMERA_SEQUENCE.length];
    const nextDur = Math.max(2.5, Math.min(7.5, Number((beat.durationSec * durationScale).toFixed(1))));

    return {
      ...beat,
      index: idx + 1,
      onScreenText: cleanText,
      narration: cleanNarration,
      durationSec: nextDur,
      cameraMove,
      bgHex: nextEngine === 'vox_collage' ? '#F3EFE6' : nextEngine === 'reelmimic_crayon' ? '#FAF5E8' : beat.bgHex,
      accentHex: palette.accents[idx % palette.accents.length],
      pixelFx:
        nextEngine === 'pixelfx_arcade' && beat.pixelFx === 'none'
          ? (['starfield', 'fire', 'shockwave', 'plasma', 'crt_scan'][idx % 5] as PixelFxPreset)
          : beat.pixelFx,
    };
  });

  const actionsTaken: string[] = [];
  if (nextEngine !== plan.visualEngine) actionsTaken.push(`switched engine to ${nextEngine}`);
  if (nextRatio !== plan.aspectRatio) actionsTaken.push(`reframed to ${nextRatio}`);
  if (durationScale !== 1) actionsTaken.push(`adjusted beat pacing (${durationScale}x)`);
  if (runMotionMaxx) {
    actionsTaken.push('clamped headlines <=5 words, stripped filler buzzwords, and alternated camera moves');
  }

  return {
    ...plan,
    aspectRatio: nextRatio,
    visualEngine: nextEngine,
    beats: updatedBeats,
    motionMaxxApplied: runMotionMaxx || plan.motionMaxxApplied,
    motionMaxxCritique:
      actionsTaken.length > 0
        ? `Local Thinking Polish: ${actionsTaken.join('; ')}.`
        : 'Verified alternating camera moves, compact headlines, and motif continuity.',
  };
}

export function scrubRoughCutLocal(transcript: string): RoughCutResult {
  const originalWordCount = transcript.split(/\s+/).filter(Boolean).length;
  const rawChunks = transcript
    .split(/(?<=[.!?])\s+|(\[[^\]]+\]|\.{3}|—wait[^.!?]*)/gi)
    .map((c) => (c ?? '').trim())
    .filter(Boolean);

  const fillerRegex = /\b(um+|uh+|er+|ah+|you know|so basically|basically|literally|kind of|sort of|i mean)\b,?/gi;
  const segments: RoughCutSegment[] = [];
  const keptPieces: string[] = [];
  let secondsSaved = 0;

  rawChunks.forEach((chunk, idx) => {
    if (/^\[.*\]$|^\.{3}$/.test(chunk)) {
      secondsSaved += 1.8;
      segments.push({
        id: `seg-${idx + 1}`,
        text: chunk,
        action: 'cut_pause',
        reason: 'Dead air / pause marker removed',
        estimatedSec: 1.8,
      });
      return;
    }

    if (/—wait|let me start|actually no/i.test(chunk)) {
      const words = chunk.split(/\s+/).length;
      const sec = Number((words / 2.4).toFixed(1));
      secondsSaved += sec;
      segments.push({
        id: `seg-${idx + 1}`,
        text: chunk,
        action: 'cut_false_start',
        reason: 'False start / retake stripped',
        estimatedSec: sec,
      });
      return;
    }

    const fillerMatches = chunk.match(fillerRegex);
    const cleaned = chunk
      .replace(fillerRegex, '')
      .replace(/,\s*,+/g, ',')
      .replace(/\s+/g, ' ')
      .replace(/^\s*,\s*/, '')
      .trim();

    if (fillerMatches && fillerMatches.length > 0) {
      secondsSaved += Number((fillerMatches.length * 0.45).toFixed(1));
      segments.push({
        id: `seg-${idx + 1}-f`,
        text: fillerMatches.join(', '),
        action: 'cut_filler',
        reason: 'Spoken filler words removed',
        estimatedSec: Number((fillerMatches.length * 0.45).toFixed(1)),
      });
    }

    if (cleaned) {
      const words = cleaned.split(/\s+/).filter(Boolean).length;
      keptPieces.push(cleaned);
      segments.push({
        id: `seg-${idx + 1}-k`,
        text: cleaned,
        action: 'keep',
        reason: 'Clean spoken content',
        estimatedSec: Number((words / 2.4).toFixed(1)),
      });
    }
  });

  const cleanedScript = keptPieces.join(' ').replace(/\s+/g, ' ').trim();
  const keptWordCount = cleanedScript.split(/\s+/).filter(Boolean).length;

  return {
    cleanedScript,
    originalWordCount,
    keptWordCount,
    estimatedSecondsSaved: Number(secondsSaved.toFixed(1)),
    segments,
  };
}
