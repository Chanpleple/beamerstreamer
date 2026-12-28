import type { SourceAdapter, StreamSub } from '../types';
import { sfJson, sfText } from '../http';

/**
 * OpenSubtitles — subtitle source. Uses the official REST API when
 * OPENSUBTITLES_API_KEY is set, otherwise falls back to scraping
 * subscene.com (no key required).
 */
const LANGS: Record<string, string> = {
  en: 'English',
  es: 'Spanish',
  fr: 'French',
  de: 'German',
  it: 'Italian',
  pt: 'Portuguese',
  ru: 'Russian',
  pl: 'Polish',
  tr: 'Turkish',
  ja: 'Japanese',
  ko: 'Korean',
  zh: 'Chinese',
  ar: 'Arabic',
  hi: 'Hindi',
};

interface OsSearchResponse {
  data?: OsSubtitle[];
}

interface OsSubtitle {
  id: string;
  attributes: {
    files: { file_name: string; file_id: number }[];
    subtitle_language: { language_code: string };
    release?: string;
  };
}

async function fromApi(imdbId: string): Promise<StreamSub[]> {
  const key = process.env.OPENSUBTITLES_API_KEY;
  const data = await sfJson<OsSearchResponse>(
    `https://api.opensubtitles.com/api/v1/subtitles?imdb_id=${imdbId.replace(/^tt/, '')}&languages=en,es,fr,de,it,pt,ru,pl,tr,ja,ko,zh&order_by=download_count`,
    {
      timeoutMs: 12_000,
      headers: { 'Api-Key': key!, 'Content-Type': 'application/json', 'User-Agent': 'BeamerStreamer v1.0' },
    },
  );
  const subs: OsSubtitle[] = data?.data ?? [];
  const out: StreamSub[] = [];
  for (const s of subs.slice(0, 40)) {
    const fileId = s.attributes.files?.[0]?.file_id;
    if (!fileId) continue;
    const lang = s.attributes.subtitle_language.language_code;
    // Resolve the download link (one extra API call per file, capped).
    try {
      const dl = await sfJson<{ link?: string }>('https://api.opensubtitles.com/api/v1/download', {
        method: 'POST',
        timeoutMs: 8_000,
        headers: { 'Api-Key': key!, 'Content-Type': 'application/json' },
        body: JSON.stringify({ file_id: fileId }),
      });
      out.push({
        url: dl?.link ?? '',
        lang,
        label: `${LANGS[lang] ?? lang}${s.attributes.release ? ` — ${s.attributes.release}` : ''}`,
      });
    } catch {
      /* skip file */
    }
  }
  return out;
}

async function fromSubscene(imdbId: string): Promise<StreamSub[]> {
  const html = await sfText(`https://subscene.com/subtitles/title?q=${imdbId}`, { timeoutMs: 12_000 });
  const rows = html.match(/<a class="folder" href="(\/subtitles\/[^"]+)">[\s\S]*?<\/a>/g) ?? [];
  const out: StreamSub[] = [];
  for (const row of rows.slice(0, 10)) {
    const href = row.match(/href="([^"]+)"/)?.[1];
    if (!href) continue;
    try {
      const page = await sfText(`https://subscene.com${href}`, { timeoutMs: 10_000 });
      const dl = page.match(/<a href="([^"]+)"[^>]*class="downloadLink"[^>]*>/)?.[1]
        ?? page.match(/href="(\/subtitles\/download\/[^"]+)"/)?.[1];
      const lang = page.match(/<span class="language">([^<]+)<\/span>/)?.[1]?.trim();
      if (dl) {
        out.push({
          url: dl.startsWith('/') ? `https://subscene.com${dl}` : dl,
          lang: (lang ?? '??').toLowerCase(),
          label: lang ?? undefined,
        });
      }
    } catch {
      /* skip */
    }
  }
  return out;
}

export const opensubtitlesAdapter: SourceAdapter = {
  name: 'opensubtitles',
  tags: ['subtitles', 'movie', 'series', 'anime'],
  languages: Object.keys(LANGS),
  reliability: 0.75,

  async getSubtitles(id: string): Promise<StreamSub[]> {
    const imdb = id.startsWith('tt') ? id : undefined;
    if (imdb && process.env.OPENSUBTITLES_API_KEY) {
      return fromApi(imdb);
    }
    if (imdb) {
      return fromSubscene(imdb);
    }
    // Non-imdb id: search Subscene by title text.
    const html = await sfText(`https://subscene.com/subtitles/title?q=${encodeURIComponent(id)}`, { timeoutMs: 12_000 });
    const href = html.match(/<a class="folder" href="(\/subtitles\/[^"]+)"/)?.[1];
    if (!href) return [];
    const page = await sfText(`https://subscene.com${href}`, { timeoutMs: 10_000 });
    const dl = page.match(/href="(\/subtitles\/download\/[^"]+)"/)?.[1];
    const lang = page.match(/<span class="language">([^<]+)<\/span>/)?.[1]?.trim();
    return dl
      ? [{ url: `https://subscene.com${dl}`, lang: (lang ?? 'en').toLowerCase(), label: lang ?? undefined }]
      : [];
  },
};