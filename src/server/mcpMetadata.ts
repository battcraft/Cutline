export const MCP_PROTOCOL_VERSION = '2025-03-26';

export const MCP_TOOLS = [
  {
    name: 'plan_video',
    description:
      'Orchestrate curated open-source video skills (OneTake, Cinematic-Skill, Vox-Director, HyperFrames, PixelFX, Video-ShotCraft, MotionMaxxing) into a timed storyboard, audio cues, and runnable HyperFrames HTML player.',
    inputSchema: {
      type: 'object',
      properties: {
        brief: {
          type: 'string',
          description: 'Natural-language description of the video to create.',
        },
        aspectRatio: {
          type: 'string',
          enum: ['16:9', '9:16', '1:1'],
          default: '16:9',
        },
        licenseScope: {
          type: 'string',
          enum: ['personal', 'commercial'],
          default: 'commercial',
          description: 'Commercial scope avoids personal-only engines like feitangyuan/onetake.',
        },
        preferredEngine: {
          type: 'string',
          enum: [
            'auto',
            'onetake',
            'cinematic',
            'vox_collage',
            'reelmimic_crayon',
            'lowpoly_reel',
            'lemo_popup',
            'pixelfx_arcade',
            'hyperframes_clean',
            'manim_math',
            'remotion_skills',
            'pixel2motion',
            'lottie_vector',
            'hypit_ad',
            'manim_skill_basic',
            'explainroo',
          ],
          default: 'auto',
        },
        includeHyperFramesHtml: {
          type: 'boolean',
          default: true,
          description: 'Include self-contained HTML5 canvas video composition in output.',
        },
        plannerMode: {
          type: 'string',
          enum: ['local_thinking', 'gemini_auto', 'gemini_lite'],
          default: 'local_thinking',
          description: 'Use local_thinking (zero-AI deterministic) or free-tier Gemini with failover.',
        },
      },
      required: ['brief'],
    },
  },
  {
    name: 'refine_video',
    description:
      'Run an agent-in-the-loop steering pass or Tejashmakwana/motionmaxxing un-slop audit on an existing ProductionPlan.',
    inputSchema: {
      type: 'object',
      properties: {
        plan: {
          type: 'object',
          description: 'Existing ProductionPlan JSON returned by plan_video.',
        },
        feedback: {
          type: 'string',
          description: 'Optional steering instructions to modify beats, tone, or engine.',
        },
        runMotionMaxx: {
          type: 'boolean',
          default: true,
          description: 'Apply motionmaxxing un-slop critique and tightening pass.',
        },
        includeHyperFramesHtml: {
          type: 'boolean',
          default: true,
        },
        plannerMode: {
          type: 'string',
          enum: ['local_thinking', 'gemini_auto', 'gemini_lite'],
          default: 'local_thinking',
        },
      },
      required: ['plan'],
    },
  },
  {
    name: 'compare_formats',
    description:
      'Generate side-by-side video plans in multiple visual formats (e.g. Vox Paper-Collage 16:9, Vertical Reel 9:16, PixelFX Simulation 16:9) for a given topic and student/audience level.',
    inputSchema: {
      type: 'object',
      properties: {
        topic: { type: 'string', description: 'Subject matter, e.g. Battery Management Systems' },
        audience: {
          type: 'string',
          description: 'Target audience, e.g. 10th and 12th grade students',
        },
        licenseScope: {
          type: 'string',
          enum: ['personal', 'commercial'],
          default: 'commercial',
        },
        plannerMode: {
          type: 'string',
          enum: ['local_thinking', 'gemini_auto', 'gemini_lite'],
          default: 'local_thinking',
        },
        includeSkippedModels: {
          type: 'boolean',
          default: false,
          description: 'Include benchmark-skipped/degraded engines (Remotion, pixel2motion, Hypit, Explainroo) alongside recommended formats.',
        },
      },
      required: ['topic', 'audience'],
    },
  },
  {
    name: 'rough_cut_transcript',
    description:
      'Run matt-j-penny/rough-cut transcript scrubbing to strip filler words, dead air, and false starts and return cleaned script + cut EDL.',
    inputSchema: {
      type: 'object',
      properties: {
        transcript: { type: 'string', description: 'Raw spoken transcript text.' },
        plannerMode: {
          type: 'string',
          enum: ['local_thinking', 'gemini_auto', 'gemini_lite'],
          default: 'local_thinking',
        },
      },
      required: ['transcript'],
    },
  },
  {
    name: 'list_curated_skills',
    description:
      'Return the full Cutline Studio repository catalog with benchmark verdicts, license warnings, and excluded/degraded repos.',
    inputSchema: {
      type: 'object',
      properties: {
        category: {
          type: 'string',
          enum: ['all', 'top_picks', 'core_pipeline', 'big_engines', 'new_looks', 'excluded'],
          default: 'all',
        },
      },
    },
  },
  {
    name: 'get_bms_samples',
    description:
      'Retrieve pre-built Battery Management Systems (BMS) multi-format educational video samples for 10th and 12th grade students, including HyperFrames HTML outputs.',
    inputSchema: {
      type: 'object',
      properties: {
        grade: {
          type: 'string',
          enum: ['all', '10th', '12th'],
          default: 'all',
        },
        includeHyperFramesHtml: {
          type: 'boolean',
          default: false,
        },
      },
    },
  },
  {
    name: 'search_vector_icons',
    description:
      'Search 13,000+ locally installed open-source GitHub SVG icons (Tabler, Lucide, Phosphor, Heroicons, RemixIcon) and optionally return raw SVG markup.',
    inputSchema: {
      type: 'object',
      properties: {
        pack: {
          type: 'string',
          enum: ['all', 'tabler', 'lucide', 'phosphor', 'heroicons', 'remixicon'],
          default: 'all',
        },
        query: { type: 'string', description: 'Keyword e.g. battery, bolt, flame, cpu' },
        limit: { type: 'integer', default: 20 },
        includeSvg: { type: 'boolean', default: false },
      },
    },
  },
  {
    name: 'export_manim_python',
    description:
      'Generate runnable Python Manim Community Edition (ManimCommunity/manim) scene.py code from an existing ProductionPlan or a natural-language brief.',
    inputSchema: {
      type: 'object',
      properties: {
        plan: { type: 'object', description: 'Optional existing ProductionPlan JSON' },
        brief: { type: 'string', description: 'Optional video brief if no plan is supplied' },
        plannerMode: {
          type: 'string',
          enum: ['local_thinking', 'gemini_auto', 'gemini_lite'],
          default: 'local_thinking',
        },
      },
    },
  },
  {
    name: 'search_broll_photos',
    description:
      'Search free open-licensed Wikimedia Commons photography and technical diagrams plus local studio illustrations (no API key required).',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'B-roll search query e.g. lithium battery, solar panel' },
        limit: { type: 'integer', default: 6 },
      },
      required: ['query'],
    },
  },
];

export const MCP_RESOURCES = [
  {
    uri: 'cutline://skills/catalog',
    name: 'Cutline Curated Video Skills Catalog',
    description: 'All 31 curated video repos, benchmark timings, and license warnings.',
    mimeType: 'application/json',
  },
  {
    uri: 'cutline://samples/bms-10th-12th',
    name: 'Battery Management Systems (10th & 12th Grade) Multi-Format Samples',
    description:
      'Side-by-side 10th & 12th grade BMS video plans across Vox, OneTake, Vertical Reel, and PixelFX.',
    mimeType: 'application/json',
  },
];

export const MCP_PROMPTS = [
  {
    name: 'bms-lesson-plan',
    description: 'Create a multi-format Battery Management Systems explainer for 10th or 12th grade.',
    arguments: [
      { name: 'grade', description: '10th or 12th', required: true },
      {
        name: 'focus',
        description: 'e.g. Thermal runaway protection or EKF SoC estimation',
        required: false,
      },
    ],
  },
  {
    name: 'unslop-polish',
    description: 'Apply Tejashmakwana/motionmaxxing critique to eliminate generic motion slop.',
    arguments: [{ name: 'projectTitle', description: 'Title of the video plan', required: true }],
  },
];
