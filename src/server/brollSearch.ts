export interface BrollPhotoResult {
  id: string;
  title: string;
  thumbUrl: string;
  proxyUrl: string;
  sourceUrl: string;
  license: string;
  mime: string;
}

export interface StudioArtworkItem {
  id: string;
  label: string;
  url: string;
  keywords: RegExp;
}

export const STUDIO_ARTWORK: StudioArtworkItem[] = [
  {
    id: 'bms-cutaway',
    label: 'BMS 18650 Pack Cutaway (Editorial)',
    url: '/src/assets/images/bms_cutaway_editorial_1796704599918.jpg',
    keywords: /\b(battery|batteries|bms|18650|pack|sense wire|lithium|cutaway)\b/i,
  },
  {
    id: 'bms-thermal',
    label: 'Thermal Runaway & MOSFET Trip',
    url: '/src/assets/images/bms_thermal_runaway_1796704601306.jpg',
    keywords: /\b(thermal runaway|overheat|mosfet|cutoff|shutoff|heat spike|60°c|plating)\b/i,
  },
  {
    id: 'bms-kalman',
    label: 'Kalman Filter & Telemetry Hologram',
    url: '/src/assets/images/bms_kalman_hologram_1796704599550.jpg',
    keywords: /\b(kalman|ekf|manim|ocv|coulomb|thevenin|soh|soc|can-bus|voltage window)\b/i,
  },
  {
    id: 'bms-storybook',
    label: 'Cell Balancing Storybook Illustration',
    url: '/src/assets/images/bms_voltage_storybook_1796704600579.jpg',
    keywords: /\b(cell balancing|passive balancing|active balancing|storybook|crayon|charge shuttle)\b/i,
  },
  {
    id: 'code-launch',
    label: 'Code & Software Glassmorphic Layers',
    url: '/src/assets/images/code_launch_cinematic_1796704601056.jpg',
    keywords: /\b(code review|pull request|raw diff|relay|software launch|terminal|walkthrough)\b/i,
  },
  {
    id: 'pixel-dungeon',
    label: 'Pixel Art Energy Reactor Dungeon',
    url: '/src/assets/images/pixel_arcade_dungeon_1796704602656.jpg',
    keywords: /\b(pixel art|arcade|dungeon|boss|rpg|embervault|8-bit|16-bit)\b/i,
  },
];

const searchCache = new Map<string, BrollPhotoResult[]>();

export function pickStudioArtworkForText(text: string): string | undefined {
  for (const art of STUDIO_ARTWORK) {
    if (art.keywords.test(text)) {
      return art.url;
    }
  }
  return undefined;
}

export async function searchWikimediaBroll(
  query: string,
  limit = 8
): Promise<BrollPhotoResult[]> {
  const cleanQ = query.trim();
  if (!cleanQ) return [];
  const cacheKey = `${cleanQ.toLowerCase()}::${limit}`;
  const cached = searchCache.get(cacheKey);
  if (cached) return cached;

  const url = new URL('https://commons.wikimedia.org/w/api.php');
  url.searchParams.set('action', 'query');
  url.searchParams.set('generator', 'search');
  url.searchParams.set('gsrsearch', cleanQ);
  url.searchParams.set('gsrnamespace', '6');
  url.searchParams.set('gsrlimit', String(Math.min(20, Math.max(4, limit * 2))));
  url.searchParams.set('prop', 'imageinfo');
  url.searchParams.set('iiprop', 'url|mime|extmetadata');
  url.searchParams.set('iiurlwidth', '960');
  url.searchParams.set('format', 'json');

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3200);

  try {
    const res = await fetch(url.toString(), {
      headers: {
        'User-Agent': 'CutlineStudio/1.0 (https://localhost)',
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      query?: {
        pages?: Record<
          string,
          {
            pageid: number;
            title: string;
            imageinfo?: {
              url?: string;
              thumburl?: string;
              mime?: string;
              descriptionurl?: string;
              extmetadata?: {
                LicenseShortName?: { value?: string };
              };
            }[];
          }
        >;
      };
    };

    const pages = Object.values(data.query?.pages ?? {});
    const allowedMimes = new Set(['image/jpeg', 'image/png', 'image/webp']);
    const results: BrollPhotoResult[] = [];

    for (const p of pages) {
      const info = p.imageinfo?.[0];
      const thumb = info?.thumburl || info?.url;
      const mime = info?.mime || '';
      if (!thumb || !allowedMimes.has(mime)) continue;
      const cleanTitle = p.title.replace(/^File:/, '').replace(/\.[^.]+$/, '');
      results.push({
        id: String(p.pageid),
        title: cleanTitle,
        thumbUrl: thumb,
        proxyUrl: `/api/media/proxy?url=${encodeURIComponent(thumb)}`,
        sourceUrl: info?.descriptionurl || thumb,
        license: info?.extmetadata?.LicenseShortName?.value || 'Wikimedia Commons',
        mime,
      });
      if (results.length >= limit) break;
    }

    searchCache.set(cacheKey, results);
    return results;
  } catch {
    return [];
  } finally {
    clearTimeout(timeout);
  }
}

export function isAllowedImageProxyUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    return (
      parsed.hostname.endsWith('.wikimedia.org') ||
      parsed.hostname === 'upload.wikimedia.org' ||
      parsed.hostname === 'thumb.wikimedia.org'
    );
  } catch {
    return false;
  }
}
