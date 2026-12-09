import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Copy,
  Download,
  Film,
  Image as ImageIcon,
  Loader2,
  Play,
  Pause,
  Scissors,
  Search,
  Sparkles,
  Upload,
} from 'lucide-react';
import type {
  BeatVectorIcon,
  PixelFxPreset,
  PlannerMode,
  RoughCutResult,
  SavedRun,
  VectorPackId,
} from '../types/studio';
import { renderPixelFxLayer } from '../utils/pixelFxRenderer';
import { SavedRunsView } from './SavedRunsView';

export type ToolTab =
  | 'rough_cut'
  | 'broll_media'
  | 'vectors'
  | 'pixelfx'
  | 'screen_capture'
  | 'reverse_video'
  | 'saved_runs';

interface ToolsWorkspaceProps {
  plannerMode: PlannerMode;
  onSendScriptToBrief: (cleanedScript: string) => void;
  savedRuns: SavedRun[];
  onLoadRun: (run: SavedRun) => void;
  onDeleteRun: (id: string) => void;
  initialTab?: ToolTab;
  activeBeatNumber?: number;
  onAssignVectorIcon?: (icon: BeatVectorIcon) => void;
  onAssignBeatImage?: (imageUrl: string, label?: string) => void;
}

const SAMPLE_TRANSCRIPT = `So, um, today we are going to talk about—wait let me start that again. Basically, we built a continuous-camera video tool that, like, replaces clunky slide decks. [pause 2.4s] Um, what makes it different is every scene glides into the next frame using spring physics instead of hard cuts.`;

const PIXEL_PRESETS: { id: PixelFxPreset; label: string }[] = [
  { id: 'fire', label: 'Fire Ember' },
  { id: 'magic_burst', label: 'Magic Burst' },
  { id: 'plasma', label: 'Plasma Field' },
  { id: 'shockwave', label: 'Shockwave Ring' },
  { id: 'cyber_rain', label: 'Cyber Rain' },
  { id: 'starfield', label: 'Starfield Warp' },
  { id: 'portal', label: 'Portal Vortex' },
  { id: 'crt_scan', label: 'CRT Scanlines' },
];

export function ToolsWorkspace({
  plannerMode,
  onSendScriptToBrief,
  savedRuns,
  onLoadRun,
  onDeleteRun,
  initialTab = 'rough_cut',
  activeBeatNumber = 1,
  onAssignVectorIcon,
  onAssignBeatImage,
}: ToolsWorkspaceProps) {
  const [tab, setTab] = useState<ToolTab>(initialTab);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  return (
    <div className="max-w-[1360px] mx-auto px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800 pb-6">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-50">
            Interactive Pipeline Tools & Vector Packs
          </h1>
          <p className="text-sm text-slate-400">
            Browse installed GitHub SVG vector packs, scrub transcripts with Rough Cut, preview
            PixelFX shaders, capture screens, and reopen saved runs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#13161C] border border-slate-800 rounded-lg">
          {[
            { id: 'rough_cut', label: 'Rough Cut' },
            { id: 'broll_media', label: 'B-Roll & Artwork' },
            { id: 'vectors', label: 'Vector Icon Packs' },
            { id: 'pixelfx', label: 'PixelFX Lab' },
            { id: 'screen_capture', label: 'Screen Capture' },
            { id: 'reverse_video', label: 'Reverse Any Video' },
            { id: 'saved_runs', label: `Saved Runs (${savedRuns.length})` },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as ToolTab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tab === item.id
                  ? 'bg-[#1E2430] text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'rough_cut' && (
        <RoughCutTool plannerMode={plannerMode} onSendScriptToBrief={onSendScriptToBrief} />
      )}
      {tab === 'broll_media' && (
        <BrollMediaBrowser
          activeBeatNumber={activeBeatNumber}
          onAssignBeatImage={onAssignBeatImage}
        />
      )}
      {tab === 'vectors' && (
        <VectorPacksBrowser
          activeBeatNumber={activeBeatNumber}
          onAssignVectorIcon={onAssignVectorIcon}
        />
      )}
      {tab === 'pixelfx' && <PixelFxLab />}
      {tab === 'screen_capture' && <ScreenCaptureTool />}
      {tab === 'reverse_video' && <ReverseVideoTool />}
      {tab === 'saved_runs' && (
        <SavedRunsView runs={savedRuns} onLoadRun={onLoadRun} onDeleteRun={onDeleteRun} />
      )}
    </div>
  );
}

interface StudioArtItem {
  id: string;
  title: string;
  imageUrl: string;
  tags: string[];
}

interface BrollPhotoItem {
  id: string;
  title: string;
  thumbUrl: string;
  proxyUrl: string;
  sourceUrl: string;
  license: string;
  mime: string;
}

function BrollMediaBrowser({
  activeBeatNumber,
  onAssignBeatImage,
}: {
  activeBeatNumber: number;
  onAssignBeatImage?: (imageUrl: string, label?: string) => void;
}) {
  const [studioArt, setStudioArt] = useState<StudioArtItem[]>([]);
  const [query, setQuery] = useState('lithium battery pack');
  const [photos, setPhotos] = useState<BrollPhotoItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/media/studio-art')
      .then((r) => r.json())
      .then((data: { studioArt?: StudioArtItem[] }) => {
        if (data.studioArt) setStudioArt(data.studioArt);
      })
      .catch(() => {});
  }, []);

  const runSearch = async (searchText: string) => {
    const clean = searchText.trim();
    if (!clean) return;
    setLoading(true);
    try {
      const res = await fetch(
        `/api/media/broll?q=${encodeURIComponent(clean)}&limit=9`
      );
      const data = (await res.json()) as { photos?: BrollPhotoItem[] };
      setPhotos(data.photos ?? []);
    } catch {
      setPhotos([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void runSearch('lithium battery pack');
  }, []);

  const handleUploadImage = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onAssignBeatImage?.(reader.result, file.name);
        setNotice(`Uploaded "${file.name}" to Beat ${activeBeatNumber}.`);
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-6">
      {/* Studio Artwork Strip */}
      <div className="border border-slate-800 bg-[#13161C] rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              Custom Studio Editorial Illustrations
            </h2>
            <p className="text-xs text-slate-400">
              Locally bundled 16:9 illustrations rendered directly onto the live stage with Rough.js
              cutouts and Ken Burns motion.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 rounded-md hover:bg-blue-500 cursor-pointer transition-colors">
            <Upload className="w-3.5 h-3.5" />
            Upload Custom Image to Beat {activeBeatNumber}
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => handleUploadImage(e.target.files?.[0])}
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {studioArt.map((art) => (
            <div
              key={art.id}
              className="border border-slate-800 bg-[#0B0D11] rounded-lg overflow-hidden flex flex-col"
            >
              <img
                src={art.imageUrl}
                alt={art.title}
                className="w-full aspect-video object-cover border-b border-slate-800"
                loading="lazy"
              />
              <div className="p-3 flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-200 truncate">{art.title}</span>
                {onAssignBeatImage && (
                  <button
                    type="button"
                    onClick={() => {
                      onAssignBeatImage(art.imageUrl, art.title);
                      setNotice(`Assigned "${art.title}" to Beat ${activeBeatNumber}.`);
                    }}
                    className="px-2.5 py-1 text-[11px] font-semibold text-white bg-blue-600 rounded hover:bg-blue-500 shrink-0"
                  >
                    Use Beat {activeBeatNumber}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Wikimedia Commons Free B-Roll Search */}
      <div className="border border-slate-800 bg-[#13161C] rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              Free Wikimedia Commons B-Roll Photos
            </h2>
            <p className="text-xs text-slate-400">
              Live Open-License Photo Search · Safe same-origin proxy for WebM canvas recording
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {['lithium battery', 'microchip circuit', 'electric car', 'DNA crispr', 'solar panel'].map(
              (term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => {
                    setQuery(term);
                    void runSearch(term);
                  }}
                  className="px-2.5 py-1 text-xs rounded-md bg-[#0B0D11] border border-slate-800 text-slate-400 hover:text-slate-200"
                >
                  {term}
                </button>
              )
            )}
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runSearch(query);
          }}
          className="flex items-center gap-2"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search real photography & diagrams (e.g. battery cell, rocket launch, quantum chip)..."
              className="w-full bg-[#0B0D11] border border-slate-800 rounded-md pl-9 pr-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-md hover:bg-blue-500 disabled:opacity-50"
          >
            {loading ? 'Searching...' : 'Search Photos'}
          </button>
        </form>

        {notice && (
          <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300">
            {notice}
          </div>
        )}

        {loading ? (
          <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-400">
            <Loader2 className="w-4 h-4 animate-spin" />
            Querying Wikimedia Commons...
          </div>
        ) : photos.length === 0 ? (
          <div className="py-12 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
            <ImageIcon className="w-6 h-6 text-slate-600" />
            <span>No photos matched "{query}". Try broader keywords.</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {photos.map((photo) => (
              <div
                key={photo.id}
                className="border border-slate-800 bg-[#0B0D11] rounded-lg overflow-hidden flex flex-col"
              >
                <img
                  src={photo.proxyUrl}
                  alt={photo.title}
                  className="w-full aspect-video object-cover border-b border-slate-800"
                  loading="lazy"
                />
                <div className="p-3 space-y-2 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="text-xs font-medium text-slate-200 line-clamp-1" title={photo.title}>
                      {photo.title}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 truncate">
                      {photo.license}
                    </div>
                  </div>
                  {onAssignBeatImage && (
                    <button
                      type="button"
                      onClick={() => {
                        onAssignBeatImage(photo.proxyUrl, photo.title);
                        setNotice(`Assigned "${photo.title}" to Beat ${activeBeatNumber}.`);
                      }}
                      className="w-full px-2.5 py-1.5 text-[11px] font-semibold text-white bg-blue-600 rounded hover:bg-blue-500"
                    >
                      Use on Beat {activeBeatNumber}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

interface VectorPackMeta {
  id: VectorPackId;
  name: string;
  repoSlug: string;
  license: string;
  count: number;
}

function VectorPacksBrowser({
  activeBeatNumber,
  onAssignVectorIcon,
}: {
  activeBeatNumber: number;
  onAssignVectorIcon?: (icon: BeatVectorIcon) => void;
}) {
  const [packs, setPacks] = useState<VectorPackMeta[]>([]);
  const [selectedPack, setSelectedPack] = useState<VectorPackId | 'all'>('all');
  const [query, setQuery] = useState('battery');
  const [icons, setIcons] = useState<BeatVectorIcon[]>([]);
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [assignedMsg, setAssignedMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/vectors/packs')
      .then((r) => r.json())
      .then((data: { packs?: VectorPackMeta[] }) => {
        if (data.packs) setPacks(data.packs);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const params = new URLSearchParams({
      pack: selectedPack,
      q: query,
      limit: '60',
    });
    fetch(`/api/vectors/search?${params.toString()}`)
      .then((r) => r.json())
      .then((data: { icons?: BeatVectorIcon[] }) => {
        if (!cancelled) {
          setIcons(data.icons ?? []);
        }
      })
      .catch(() => {
        if (!cancelled) setIcons([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedPack, query]);

  const totalVectors = packs.reduce((sum, p) => sum + p.count, 0);

  const handleCopySvg = async (icon: BeatVectorIcon) => {
    try {
      const res = await fetch(
        `/api/vectors/svg?pack=${encodeURIComponent(icon.pack)}&name=${encodeURIComponent(icon.name)}`
      );
      const svgText = await res.text();
      await navigator.clipboard.writeText(svgText);
      const id = `${icon.pack}:${icon.name}`;
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="space-y-5">
      {/* Installed GitHub Packs Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {packs.map((pack) => {
          const isSelected = selectedPack === pack.id;
          return (
            <button
              key={pack.id}
              type="button"
              onClick={() => setSelectedPack(isSelected ? 'all' : pack.id)}
              className={`text-left p-4 rounded-xl border transition-colors ${
                isSelected
                  ? 'bg-[#181D27] border-blue-500'
                  : 'bg-[#13161C] border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-100">{pack.name}</span>
                <span className="font-mono tabular-nums text-xs text-blue-400">
                  {pack.count.toLocaleString()}
                </span>
              </div>
              <div className="text-xs font-mono text-slate-400 pt-1 truncate">
                {pack.repoSlug} · {pack.license}
              </div>
            </button>
          );
        })}
      </div>

      {/* Search & Quick Filter Bar */}
      <div className="border border-slate-800 bg-[#13161C] rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-1">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search installed GitHub SVG vectors (e.g. battery, flame, bolt, cpu, scale, shield)..."
            className="w-full bg-[#0B0D11] border border-slate-800 rounded-md px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {['battery', 'bolt', 'flame', 'cpu', 'chart', 'shield', 'scale', 'film'].map((term) => (
            <button
              key={term}
              type="button"
              onClick={() => setQuery(term)}
              className={`px-2.5 py-1 text-xs rounded-md border transition-colors ${
                query === term
                  ? 'bg-blue-600/20 border-blue-500 text-blue-200'
                  : 'bg-[#0B0D11] border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              {term}
            </button>
          ))}
        </div>
      </div>

      {assignedMsg && (
        <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300">
          {assignedMsg}
        </div>
      )}

      {/* Results Grid */}
      <div className="border border-slate-800 bg-[#13161C] rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>
            Showing {icons.length} matches across{' '}
            <span className="font-mono tabular-nums text-slate-200">
              {totalVectors.toLocaleString()}
            </span>{' '}
            local GitHub SVG files
          </span>
          {selectedPack !== 'all' && (
            <button
              type="button"
              onClick={() => setSelectedPack('all')}
              className="text-blue-400 hover:text-blue-300"
            >
              Show all 5 packs
            </button>
          )}
        </div>

        {loading ? (
          <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-400">
            <Loader2 className="w-4 h-4 animate-spin" />
            Scanning installed SVG packs...
          </div>
        ) : icons.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-500">
            No SVG icons matched "{query}". Try battery, bolt, cpu, flame, or clear the search.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
            {icons.map((icon) => {
              const id = `${icon.pack}:${icon.name}`;
              return (
                <div
                  key={id}
                  className="border border-slate-800 bg-[#0B0D11] rounded-lg p-3 flex flex-col items-center gap-2.5"
                >
                  <img
                    src={`/api/vectors/svg?pack=${encodeURIComponent(icon.pack)}&name=${encodeURIComponent(icon.name)}&color=%23E2E8F0`}
                    alt={`${icon.pack} ${icon.name}`}
                    className="w-9 h-9 object-contain"
                    loading="lazy"
                  />
                  <div className="text-center w-full">
                    <div className="text-xs font-medium text-slate-200 truncate" title={icon.name}>
                      {icon.name}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500">{icon.pack}</div>
                  </div>
                  <div className="flex items-center gap-1.5 w-full pt-1">
                    {onAssignVectorIcon && (
                      <button
                        type="button"
                        onClick={() => {
                          onAssignVectorIcon(icon);
                          setAssignedMsg(
                            `Assigned ${icon.pack}:${icon.name} to Beat ${activeBeatNumber}. Returning to Workbench...`
                          );
                        }}
                        className="flex-1 px-2 py-1 text-[11px] font-semibold text-white bg-blue-600 rounded hover:bg-blue-500 transition-colors truncate"
                      >
                        Use Beat {activeBeatNumber}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleCopySvg(icon)}
                      title="Copy SVG source"
                      className="p-1.5 text-slate-400 bg-[#13161C] border border-slate-800 rounded hover:text-white"
                    >
                      {copiedId === id ? (
                        <Check className="w-3 h-3 text-emerald-400" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function RoughCutTool({
  plannerMode,
  onSendScriptToBrief,
}: {
  plannerMode: PlannerMode;
  onSendScriptToBrief: (s: string) => void;
}) {
  const [transcript, setTranscript] = useState(SAMPLE_TRANSCRIPT);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RoughCutResult | null>(null);

  const runRoughCut = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/tools/rough-cut', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transcript, plannerMode }),
      });
      const data = (await res.json()) as { result?: RoughCutResult; error?: string };
      if (!res.ok || !data.result) {
        throw new Error(data.error || 'Rough Cut failed.');
      }
      setResult(data.result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to scrub transcript.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div className="border border-slate-800 bg-[#13161C] rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-100">01. Raw Transcript Input</h2>
            <p className="text-xs text-slate-400">matt-j-penny/rough-cut · Dead air & filler scrubber</p>
          </div>
          <button
            type="button"
            onClick={() => setTranscript(SAMPLE_TRANSCRIPT)}
            className="text-xs text-blue-400 hover:text-blue-300 whitespace-nowrap"
          >
            Load Sample
          </button>
        </div>

        <textarea
          rows={10}
          value={transcript}
          onChange={(e) => setTranscript(e.target.value)}
          placeholder="Paste raw spoken transcript or SRT text..."
          className="w-full rounded-lg bg-[#0B0D11] border border-slate-800 p-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
        />

        {error && <p className="text-xs text-red-400">{error}</p>}

        <button
          type="button"
          disabled={loading}
          onClick={runRoughCut}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-md hover:bg-blue-500 disabled:opacity-50 transition-colors"
        >
          {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Scissors className="w-3.5 h-3.5" />}
          {loading ? 'Scrubbing Transcript...' : 'Run Rough Cut'}
        </button>
      </div>

      <div className="border border-slate-800 bg-[#13161C] rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-100">02. Cleaned Edit Decision List</h2>
            <p className="text-xs text-slate-400">
              {result
                ? `${result.originalWordCount} words → ${result.keptWordCount} kept · ~${result.estimatedSecondsSaved.toFixed(1)}s saved`
                : 'Run Rough Cut to inspect kept vs trimmed segments'}
            </p>
          </div>
          {result && (
            <button
              type="button"
              onClick={() => onSendScriptToBrief(result.cleanedScript)}
              className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 rounded-md hover:bg-emerald-500 transition-colors whitespace-nowrap"
            >
              Use in Workbench Brief
            </button>
          )}
        </div>

        {!result ? (
          <div className="h-64 flex items-center justify-center border border-dashed border-slate-800 rounded-lg text-xs text-slate-500">
            Cleaned script and cut annotations will appear here.
          </div>
        ) : (
          <div className="space-y-4">
            <div className="p-3.5 rounded-lg bg-[#0B0D11] border border-slate-800 text-sm text-slate-100 leading-relaxed">
              {result.cleanedScript}
            </div>
            <div className="max-h-56 overflow-y-auto divide-y divide-slate-800/80 border border-slate-800 rounded-lg">
              {result.segments.map((seg) => {
                const isKeep = seg.action === 'keep';
                return (
                  <div key={seg.id} className="p-3 flex items-start justify-between gap-3 text-xs">
                    <span className={isKeep ? 'text-slate-100' : 'text-slate-500 line-through'}>
                      {seg.text}
                    </span>
                    <span
                      className={`shrink-0 font-mono tabular-nums ${
                        isKeep ? 'text-emerald-400' : 'text-amber-400'
                      }`}
                    >
                      {isKeep ? 'KEEP' : seg.action.replace('cut_', 'CUT ').toUpperCase()}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function PixelFxLab() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [preset, setPreset] = useState<PixelFxPreset>('fire');
  const [accentHex, setAccentHex] = useState('#3b82f6');
  const [pixelSize, setPixelSize] = useState(8);

  useEffect(() => {
    let rafId = 0;
    const start = performance.now();
    const loop = (now: number) => {
      const t = (now - start) / 1000;
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#090B10';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          renderPixelFxLayer(ctx, canvas.width, canvas.height, t, preset, accentHex, pixelSize, 0.95);
        }
      }
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [preset, accentHex, pixelSize]);

  const handleSavePng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `pixelfx-${preset}.png`;
    a.click();
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-4 border border-slate-800 bg-[#13161C] rounded-xl p-5 space-y-5">
        <div>
          <h2 className="text-base font-semibold text-slate-100">PixelFX Shader Controls</h2>
          <p className="text-xs text-slate-400">patch-gg/pixelfx · Dependency-free procedural canvas</p>
        </div>

        <div className="space-y-2">
          <label className="text-xs font-medium text-slate-300">Effect Preset</label>
          <div className="grid grid-cols-2 gap-2">
            {PIXEL_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPreset(p.id)}
                className={`px-3 py-2 text-xs font-medium rounded-md border text-left transition-colors ${
                  preset === p.id
                    ? 'bg-blue-600/20 border-blue-500 text-blue-200'
                    : 'bg-[#0B0D11] border-slate-800 text-slate-300 hover:border-slate-700'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex justify-between text-xs">
            <span className="text-slate-300">Pixel Grid Size</span>
            <span className="font-mono tabular-nums text-slate-400">{pixelSize}px</span>
          </div>
          <input
            type="range"
            min={4}
            max={16}
            step={2}
            value={pixelSize}
            onChange={(e) => setPixelSize(parseInt(e.target.value, 10))}
            className="w-full accent-blue-500"
          />
        </div>

        <div className="flex items-center justify-between">
          <span className="text-xs text-slate-300">Accent Palette</span>
          <input
            type="color"
            value={accentHex}
            onChange={(e) => setAccentHex(e.target.value)}
            aria-label="Effect accent color"
            className="w-10 h-8 rounded bg-transparent cursor-pointer"
          />
        </div>

        <button
          type="button"
          onClick={handleSavePng}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-md hover:bg-blue-500 transition-colors"
        >
          <Download className="w-3.5 h-3.5" />
          Export Frame PNG
        </button>
      </div>

      <div className="lg:col-span-8 border border-slate-800 bg-[#080A0D] rounded-xl p-4 flex items-center justify-center">
        <canvas
          ref={canvasRef}
          width={800}
          height={450}
          className="w-full max-h-[440px] rounded-lg border border-slate-800 object-contain"
        />
      </div>
    </div>
  );
}

function ScreenCaptureTool() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [recording, setRecording] = useState(false);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const startCapture = async () => {
    setError(null);
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setError('Screen capture API is not available in this browser context.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      const chunks: BlobPart[] = [];
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: 'video/webm' });
        setDownloadUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((tr) => tr.stop());
        setRecording(false);
      };
      recorder.start();
      setRecording(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? `${err.message} (Note: embedded iframe previews may restrict screen capture permissions.)`
          : 'Screen capture was cancelled or blocked.'
      );
    }
  };

  const stopCapture = () => {
    recorderRef.current?.stop();
  };

  return (
    <div className="border border-slate-800 bg-[#13161C] rounded-xl p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-100">Screen Capture Recorder</h2>
          <p className="text-xs text-slate-400">
            getopenscreen/openscreen · Capture tab or window demos directly to WebM
          </p>
        </div>
        <div className="flex items-center gap-3">
          {!recording ? (
            <button
              type="button"
              onClick={startCapture}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-md hover:bg-blue-500 transition-colors"
            >
              <Camera className="w-3.5 h-3.5" />
              Start Screen Capture
            </button>
          ) : (
            <button
              type="button"
              onClick={stopCapture}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-red-600 rounded-md hover:bg-red-500 transition-colors"
            >
              Stop Recording
            </button>
          )}
          {downloadUrl && (
            <a
              href={downloadUrl}
              download="openscreen-capture.webm"
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-emerald-300 bg-emerald-500/15 border border-emerald-500/40 rounded-md"
            >
              <Download className="w-3.5 h-3.5" />
              Download WebM
            </a>
          )}
        </div>
      </div>

      {error && <p className="text-xs text-amber-300">{error}</p>}

      <video
        ref={videoRef}
        autoPlay
        muted
        playsInline
        className="w-full max-h-[420px] rounded-lg bg-[#080A0D] border border-slate-800"
      />
    </div>
  );
}

function ReverseVideoTool() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [playingReverse, setPlayingReverse] = useState(false);
  const [duration, setDuration] = useState(0);
  const [current, setCurrent] = useState(0);

  useEffect(() => {
    if (!playingReverse || !videoRef.current) return;
    let rafId = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      const vid = videoRef.current;
      if (vid && vid.duration > 0) {
        let next = vid.currentTime - dt;
        if (next <= 0) next = vid.duration - 0.05;
        vid.currentTime = next;
        setCurrent(next);
      }
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [playingReverse]);

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    setPlayingReverse(false);
    const url = URL.createObjectURL(file);
    setVideoUrl(url);
  };

  return (
    <div className="border border-slate-800 bg-[#13161C] rounded-xl p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-100">Reverse Any Video</h2>
          <p className="text-xs text-slate-400">
            heygen-com/hyperframes · Load a local MP4 or WebM clip and play backwards frame-by-frame
          </p>
        </div>

        <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-md hover:bg-blue-500 cursor-pointer transition-colors">
          <Upload className="w-3.5 h-3.5" />
          Upload Video Clip
          <input
            type="file"
            accept="video/*"
            className="hidden"
            onChange={(e) => handleFile(e.target.files?.[0])}
          />
        </label>
      </div>

      {!videoUrl ? (
        <div className="h-64 flex flex-col items-center justify-center gap-2 border border-dashed border-slate-800 rounded-lg text-xs text-slate-500">
          <Film className="w-6 h-6 text-slate-600" />
          <span>Choose a local MP4 or WebM video to inspect and play in reverse.</span>
        </div>
      ) : (
        <div className="space-y-3">
          <video
            ref={videoRef}
            src={videoUrl}
            onLoadedMetadata={(e) => {
              const d = e.currentTarget.duration;
              setDuration(d);
              e.currentTarget.currentTime = Math.max(0, d - 0.05);
              setCurrent(d);
            }}
            className="w-full max-h-[420px] rounded-lg bg-[#080A0D] border border-slate-800"
          />

          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setPlayingReverse((p) => !p)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1E2430] border border-slate-700 rounded-md hover:bg-slate-700"
            >
              {playingReverse ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {playingReverse ? 'Pause Reverse' : 'Play in Reverse'}
            </button>

            <input
              type="range"
              min={0}
              max={duration || 1}
              step={0.05}
              value={current}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                setCurrent(v);
                if (videoRef.current) videoRef.current.currentTime = v;
              }}
              className="flex-1 accent-blue-500"
            />
            <span className="font-mono tabular-nums text-xs text-slate-400">
              {current.toFixed(1)}s / {duration.toFixed(1)}s
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
