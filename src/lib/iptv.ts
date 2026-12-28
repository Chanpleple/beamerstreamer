/**
 * IPTV: M3U/M3U8 playlist parser + built-in public channel packs
 * (iptv-org.github.io). Live TV is not a SourceAdapter — channels are
 * plain HLS URLs resolved directly by the player.
 */

export interface IptvChannel {
  id: string;
  name: string;
  url: string;
  logo?: string;
  group?: string;
  tvgId?: string;
  language?: string;
}

let hashCounter = 0;
function channelId(name: string, url: string): string {
  // deterministic-ish short id
  let h = 0;
  const s = name + url;
  for (let i = 0; i < s.length; i++) {
    h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0;
  }
  return `iptv-${Math.abs(h).toString(36)}-${(hashCounter++ % 1000).toString(36)}`;
}

const ATTR_RE = /([a-zA-Z0-9-]+)="([^"]*)"/g;

/** Parse an M3U (extended) playlist into channels. Tolerant of junk lines. */
export function parseM3u(text: string): IptvChannel[] {
  const channels: IptvChannel[] = [];
  const lines = text.split(/\r?\n/);
  let pending: { name: string; attrs: Record<string, string>; group?: string } | null =
    null;

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (line.toUpperCase().startsWith('#EXTM3U')) continue;
    if (line.startsWith('#EXTINF')) {
      const attrs: Record<string, string> = {};
      let m: RegExpExecArray | null;
      ATTR_RE.lastIndex = 0;
      while ((m = ATTR_RE.exec(line))) attrs[m[1].toLowerCase()] = m[2];
      // trailing display name after the last comma
      const commaIdx = line.indexOf(',');
      const name = commaIdx >= 0 ? line.slice(commaIdx + 1).trim() : '';
      pending = {
        name: name || attrs['tvg-name'] || 'Unknown channel',
        attrs,
        group: attrs['group-title'] || attrs.group,
      };
      continue;
    }
    if (line.startsWith('#')) continue; // other directives
    if (pending && /^https?:\/\//i.test(line)) {
      channels.push({
        id: channelId(pending.name, line),
        name: pending.name,
        url: line,
        logo: pending.attrs['tvg-logo'] || undefined,
        group: pending.group || undefined,
        tvgId: pending.attrs['tvg-id'] || undefined,
        language: pending.attrs['tvg-language'] || undefined,
      });
      pending = null;
    }
  }
  return channels;
}

/** Built-in public packs — free, ad-free, community-maintained (iptv-org). */
export interface PublicPack {
  name: string;
  category: string;
  url: string;
}

export const PUBLIC_PACKS: PublicPack[] = [
  {
    name: 'IPTV-Org: News',
    category: 'news',
    url: 'https://iptv-org.github.io/iptv/categories/news.m3u',
  },
  {
    name: 'IPTV-Org: Sports',
    category: 'sports',
    url: 'https://iptv-org.github.io/iptv/categories/sports.m3u',
  },
  {
    name: 'IPTV-Org: Music',
    category: 'music',
    url: 'https://iptv-org.github.io/iptv/categories/music.m3u',
  },
  {
    name: 'IPTV-Org: Kids',
    category: 'kids',
    url: 'https://iptv-org.github.io/iptv/categories/kids.m3u',
  },
  {
    name: 'IPTV-Org: USA',
    category: 'international',
    url: 'https://iptv-org.github.io/iptv/countries/us.m3u',
  },
  {
    name: 'IPTV-Org: United Kingdom',
    category: 'international',
    url: 'https://iptv-org.github.io/iptv/countries/uk.m3u',
  },
  {
    name: 'IPTV-Org: Germany',
    category: 'international',
    url: 'https://iptv-org.github.io/iptv/countries/de.m3u',
  },
  {
    name: 'IPTV-Org: France',
    category: 'international',
    url: 'https://iptv-org.github.io/iptv/countries/fr.m3u',
  },
];