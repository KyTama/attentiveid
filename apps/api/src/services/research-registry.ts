/**
 * The free research registries behind the publications sync: OpenAlex (researcher and works), Crossref (abstracts) and
 * doi.org (does a DOI exist). Google Scholar has no API and blocks automated readers, so it is only linked to.
 */
import { normalizeDoi, type ArticleFields } from '@attentiveid/shared';

export interface RegistryAuthor {
    openalexId: string;
    name: string;
    affiliation: string;
    interests: string;
    works: number;
    citations: number;
    hIndex: number;
    i10: number;
}

export interface RegistryWork {
    openalexId: string;
    fields: ArticleFields;
}

export interface ResearchRegistry {
    /** A name, an ORCID (or its link) or an OpenAlex author id. */
    findAuthors(query: string): Promise<RegistryAuthor[]>;
    author(openalexId: string): Promise<RegistryAuthor | null>;
    works(openalexId: string): Promise<RegistryWork[]>;
    abstractFor(doi: string): Promise<string>;
    /** False only when doi.org says it has never heard of it. */
    doiExists(doi: string): Promise<boolean>;
}

const OPENALEX = 'https://api.openalex.org';
const AUTHOR_ID = /^A\d{4,}$/;
const ORCID = /\d{4}-\d{4}-\d{4}-\d{3}[\dX]/i;

const shortId = (url: unknown) => String(url ?? '').split('/').pop() ?? '';

const plain = (value: unknown) => String(value ?? '').replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();

const toAuthor = (item: any): RegistryAuthor => ({
    openalexId: shortId(item.id),
    name: plain(item.display_name),
    affiliation: plain(item.last_known_institutions?.[0]?.display_name),
    interests: (item.topics ?? []).slice(0, 3).map((topic: any) => plain(topic.display_name)).filter(Boolean).join(', '),
    works: Number(item.works_count) || 0,
    citations: Number(item.cited_by_count) || 0,
    hIndex: Number(item.summary_stats?.h_index) || 0,
    i10: Number(item.summary_stats?.i10_index) || 0
});

/** OpenAlex ships abstracts as word -> positions. */
export const abstractFromIndex = (index: Record<string, number[]> | null | undefined): string => {
    const words: string[] = [];
    for (const [word, positions] of Object.entries(index ?? {})) for (const position of positions) words[position] = word;
    return plain(words.join(' '));
};

export const toWork = (item: any): RegistryWork => {
    const biblio = item.biblio ?? {};
    const pages = [biblio.first_page, biblio.last_page !== biblio.first_page ? biblio.last_page : null].filter(Boolean).join('-');
    const volume = biblio.volume ? `${biblio.volume}${biblio.issue ? ` (${biblio.issue})` : ''}` : '';
    const source = plain(item.primary_location?.source?.display_name);
    return {
        openalexId: shortId(item.id),
        fields: {
            title: plain(item.display_name),
            authors: (item.authorships ?? []).map((entry: any) => plain(entry.author?.display_name).replace(/,/g, '')).filter(Boolean).join(', '),
            year: Number(item.publication_year) || 0,
            venue: source ? [`${source}${volume ? ` ${volume}` : ''}`, pages].filter(Boolean).join(', ') : '',
            abstract: abstractFromIndex(item.abstract_inverted_index),
            doi: normalizeDoi(String(item.doi ?? '')),
            citations: Number(item.cited_by_count) || 0,
            scholarUrl: ''
        }
    };
};

export const createResearchRegistry = (fetcher: typeof fetch = fetch): ResearchRegistry => {
    const get = async (url: string): Promise<any> => {
        const response = await fetcher(url, { headers: { 'User-Agent': 'attentiveid.com publications sync' }, signal: AbortSignal.timeout(15_000) });
        if (response.status === 404) return null;
        if (!response.ok) throw new Error(`Registry answered ${response.status}`);
        return response.json();
    };
    return {
        async findAuthors(query) {
            const text = query.trim();
            const orcid = text.match(ORCID)?.[0];
            if (orcid || AUTHOR_ID.test(shortId(text))) {
                const found = await get(`${OPENALEX}/authors/${orcid ? `orcid:${orcid}` : shortId(text)}`);
                return found ? [toAuthor(found)] : [];
            }
            const found = await get(`${OPENALEX}/authors?per-page=8&search=${encodeURIComponent(text)}`);
            return (found?.results ?? []).map(toAuthor);
        },
        async author(openalexId) {
            if (!AUTHOR_ID.test(openalexId)) return null;
            const found = await get(`${OPENALEX}/authors/${openalexId}`);
            return found ? toAuthor(found) : null;
        },
        async works(openalexId) {
            if (!AUTHOR_ID.test(openalexId)) return [];
            const works: RegistryWork[] = [];
            let cursor = '*';
            for (let page = 0; page < 5 && cursor; page += 1) {
                const found = await get(`${OPENALEX}/works?filter=author.id:${openalexId}&per-page=100&cursor=${encodeURIComponent(cursor)}`);
                const results = found?.results ?? [];
                works.push(...results.filter((item: any) => item.type !== 'paratext').map(toWork).filter((work: RegistryWork) => work.fields.title));
                cursor = results.length ? found?.meta?.next_cursor ?? '' : '';
            }
            return works;
        },
        async abstractFor(doi) {
            const found = await get(`https://api.crossref.org/works/${encodeURIComponent(doi)}`);
            return plain(found?.message?.abstract).replace(/^abstract\s*/i, '');
        },
        async doiExists(doi) {
            try {
                const response = await fetcher(`https://doi.org/api/handles/${encodeURIComponent(doi)}`, { signal: AbortSignal.timeout(10_000) });
                return response.status !== 404;
            } catch {
                return true;
            }
        }
    };
};
