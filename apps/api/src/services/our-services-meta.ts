/**
 * The catalog (ourservices.attentiveid.com) gives every service its own page with its own title, description and picture.
 * This reads those, so attentiveid.com/our-services/<slug> shows the same link preview and follows the catalog when a
 * service is renamed there. Only that one host is ever asked, and only with a plain slug.
 */
export const OUR_SERVICES_ORIGIN = 'https://ourservices.attentiveid.com';
export const OUR_SERVICES_SLUG = /^[a-z0-9][a-z0-9-]{0,99}$/;

export interface ServiceMeta {
    title: string;
    description: string;
    imageUrl: string;
}

const TTL_MS = 10 * 60_000;
const MAX_BYTES = 2 * 1024 * 1024;

const decode = (value: string) => value
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

const meta = (html: string, property: string) => {
    const tag = html.match(new RegExp(`<meta[^>]+property=["']${property}["'][^>]*>`, 'i'))?.[0] ?? '';
    return decode(tag.match(/content=("([^"]*)"|'([^']*)')/i)?.slice(2).find((part) => part !== undefined) ?? '').trim();
};

export const readServiceMeta = (html: string): ServiceMeta | null => {
    const title = meta(html, 'og:title').slice(0, 200);
    if (!title) return null;
    const image = meta(html, 'og:image');
    let imageUrl = '';
    try {
        const url = new URL(image, OUR_SERVICES_ORIGIN);
        if (image && url.protocol === 'https:') imageUrl = url.href;
    } catch {
        // no picture
    }
    return { title, description: meta(html, 'og:description').slice(0, 400), imageUrl };
};

/** `null`: the catalog has no such page. `undefined`: it could not be asked just now. */
export const createServiceMetaReader = (request: typeof fetch = fetch, now: () => number = Date.now) => {
    const cache = new Map<string, { until: number; value: ServiceMeta | null }>();
    return async (slug: string): Promise<ServiceMeta | null | undefined> => {
        if (!OUR_SERVICES_SLUG.test(slug)) return null;
        const cached = cache.get(slug);
        if (cached && cached.until > now()) return cached.value;
        try {
            const response = await request(`${OUR_SERVICES_ORIGIN}/${slug}`, { signal: AbortSignal.timeout(5000), redirect: 'error' });
            if (response.status !== 404 && !response.ok) return undefined;
            const html = response.ok ? await response.text() : '';
            const value = html.length > 0 && html.length <= MAX_BYTES ? readServiceMeta(html) : null;
            // Many made-up addresses must not grow the memory without end.
            if (cache.size >= 200) cache.clear();
            cache.set(slug, { until: now() + TTL_MS, value });
            return value;
        } catch {
            return undefined;
        }
    };
};
