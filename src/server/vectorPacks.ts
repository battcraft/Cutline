import fs from 'node:fs';
import path from 'node:path';
import type { BeatVectorIcon, VectorPackId } from '../types/studio.ts';

export interface VectorPackMeta {
  id: VectorPackId;
  name: string;
  repoSlug: string;
  license: string;
  count: number;
}

interface IndexedSvg {
  pack: VectorPackId;
  name: string;
  filePath: string;
}

const PACK_META_BASE: Omit<VectorPackMeta, 'count'>[] = [
  { id: 'tabler', name: 'Tabler Icons', repoSlug: 'tabler/tabler-icons', license: 'MIT' },
  { id: 'lucide', name: 'Lucide Icons', repoSlug: 'lucide-icons/lucide', license: 'ISC' },
  { id: 'phosphor', name: 'Phosphor Icons', repoSlug: 'phosphor-icons/core', license: 'MIT' },
  { id: 'heroicons', name: 'Heroicons', repoSlug: 'tailwindlabs/heroicons', license: 'MIT' },
  { id: 'remixicon', name: 'Remix Icon', repoSlug: 'Remix-Design/RemixIcon', license: 'Apache-2.0' },
];

let cachedIndex: IndexedSvg[] | null = null;

function walkSvgDir(dir: string, pack: VectorPackId, out: IndexedSvg[], stripSuffix = ''): void {
  if (!fs.existsSync(dir)) return;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkSvgDir(full, pack, out, stripSuffix);
    } else if (entry.isFile() && entry.name.endsWith('.svg')) {
      let name = entry.name.slice(0, -4);
      if (stripSuffix && name.endsWith(stripSuffix)) {
        name = name.slice(0, -stripSuffix.length);
      }
      out.push({ pack, name, filePath: full });
    }
  }
}

function getVectorIndex(): IndexedSvg[] {
  if (cachedIndex) return cachedIndex;

  const root = process.cwd();
  const list: IndexedSvg[] = [];

  walkSvgDir(path.join(root, 'node_modules/@tabler/icons/icons/outline'), 'tabler', list);
  walkSvgDir(path.join(root, 'node_modules/lucide-static/icons'), 'lucide', list);
  walkSvgDir(path.join(root, 'node_modules/@phosphor-icons/core/assets/regular'), 'phosphor', list);
  walkSvgDir(path.join(root, 'node_modules/heroicons/24/outline'), 'heroicons', list);
  walkSvgDir(path.join(root, 'node_modules/remixicon/icons'), 'remixicon', list);

  cachedIndex = list;
  return cachedIndex;
}

export function getVectorPacksSummary(): VectorPackMeta[] {
  const index = getVectorIndex();
  return PACK_META_BASE.map((meta) => ({
    ...meta,
    count: index.filter((item) => item.pack === meta.id).length,
  }));
}

export function searchVectorIcons(
  pack: VectorPackId | 'all' = 'all',
  query = '',
  limit = 60
): BeatVectorIcon[] {
  const index = getVectorIndex();
  const q = query.trim().toLowerCase();
  const terms = q.split(/\s+/).filter(Boolean);

  const matches: BeatVectorIcon[] = [];
  for (const item of index) {
    if (pack !== 'all' && item.pack !== pack) continue;
    if (terms.length > 0 && !terms.every((t) => item.name.toLowerCase().includes(t))) continue;
    matches.push({ pack: item.pack, name: item.name });
    if (matches.length >= limit) break;
  }
  return matches;
}

export function loadVectorSvg(
  pack: VectorPackId,
  name: string,
  color = '#F8FAFC'
): string | null {
  const index = getVectorIndex();
  const safeName = name.replace(/[^a-zA-Z0-9_-]/g, '');
  const safeColor = /^#[0-9a-fA-F]{3,8}$/.test(color) ? color : '#F8FAFC';

  const entry = index.find((i) => i.pack === pack && i.name === safeName);
  if (!entry || !fs.existsSync(entry.filePath)) return null;

  let svg = fs.readFileSync(entry.filePath, 'utf8');

  // Ensure explicit width/height for canvas Image rendering
  if (!/\bwidth=/.test(svg)) {
    svg = svg.replace('<svg', '<svg width="128" height="128"');
  } else {
    svg = svg.replace(/width="[^"]*"/, 'width="128"').replace(/height="[^"]*"/, 'height="128"');
  }

  // Colorize currentColor or monochrome fill/stroke cleanly
  svg = svg.replaceAll('currentColor', safeColor);
  if (pack === 'phosphor' || pack === 'remixicon') {
    if (!/\bfill=/.test(svg.slice(0, svg.indexOf('>')))) {
      svg = svg.replace('<svg', `<svg fill="${safeColor}"`);
    }
  }

  return svg;
}

const KEYWORD_ICON_MAP: { match: RegExp; icon: BeatVectorIcon }[] = [
  { match: /(battery|cell|charge|soc|pack|4\.2v|2\.5v|lithium)/i, icon: { pack: 'tabler', name: 'battery-charging' } },
  { match: /(thermal|heat|temp|fire|60°c|runaway|bleed|i²r)/i, icon: { pack: 'tabler', name: 'flame' } },
  { match: /(voltage|current|volt|shunt|afe|mosfet|switch|relay|cutoff|trip)/i, icon: { pack: 'tabler', name: 'bolt' } },
  { match: /(balance|equal|shuttle|active|passive|level)/i, icon: { pack: 'lucide', name: 'scale' } },
  { match: /(kalman|ekf|estimate|model|graph|curve|math|formula|ocv)/i, icon: { pack: 'tabler', name: 'chart-line' } },
  { match: /(chip|mcu|bms|sensor|can-bus|telemetry|hardware|cpu)/i, icon: { pack: 'lucide', name: 'cpu' } },
  { match: /(shield|safe|protect|guard|soa|soh)/i, icon: { pack: 'tabler', name: 'shield-check' } },
  { match: /(code|diff|pr|pull request|git|review|terminal|relay)/i, icon: { pack: 'lucide', name: 'git-pull-request' } },
  { match: /(game|arcade|boss|pixel|level|portal)/i, icon: { pack: 'tabler', name: 'device-gamepad-2' } },
  { match: /(film|story|documentary|history|1968|demo)/i, icon: { pack: 'lucide', name: 'film' } },
];

export function pickBestIconForBeat(text: string, fallbackIndex = 0): BeatVectorIcon {
  for (const rule of KEYWORD_ICON_MAP) {
    if (rule.match.test(text)) {
      // Verify it exists in installed packs
      const found = searchVectorIcons(rule.icon.pack, rule.icon.name, 1);
      if (found.length > 0) return found[0];
    }
  }
  const fallbacks: BeatVectorIcon[] = [
    { pack: 'tabler', name: 'sparkles' },
    { pack: 'lucide', name: 'layers' },
    { pack: 'tabler', name: 'activity' },
    { pack: 'lucide', name: 'compass' },
    { pack: 'tabler', name: 'check' },
  ];
  return fallbacks[fallbackIndex % fallbacks.length];
}
