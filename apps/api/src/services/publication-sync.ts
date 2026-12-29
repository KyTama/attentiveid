/** Brings registry data into the synced layer. Dashboard edits are never touched; new works wait for approval. */
import { effectiveFields, mergeSynced, publicationSlug, titleKey, type AdminArticle, type AdminResearcher, type AutoSync } from '@attentiveid/shared';
import type { PublicationsRepository } from '../repositories/publications.repository';
import type { RegistryWork, ResearchRegistry } from './research-registry';

export interface SyncResult {
    updated: number;
    added: number;
    failed: number;
}

export const freeSlug = (title: string, taken: Set<string>) => {
    const base = publicationSlug(title);
    let slug = base;
    for (let n = 2; taken.has(slug); n += 1) slug = `${base}-${n}`;
    taken.add(slug);
    return slug;
};

const inBatches = async <T>(items: T[], size: number, work: (item: T) => Promise<void>) => {
    for (let at = 0; at < items.length; at += size) await Promise.all(items.slice(at, at + size).map(work));
};

const DAYS: Record<AutoSync, number> = { daily: 1, weekly: 7, monthly: 30, off: 0 };

export const createPublicationSync = (repository: PublicationsRepository, registry: ResearchRegistry, now: () => Date = () => new Date()) => {
    // One sync at a time, so two clicks cannot add the same work twice.
    let queue: Promise<unknown> = Promise.resolve();
    const serial = <T>(work: () => Promise<T>) => {
        const next = queue.then(work, work);
        queue = next.catch(() => undefined);
        return next;
    };

    /** Fills a missing abstract and checks the DOI that the site would link to. */
    const complete = async (article: AdminArticle): Promise<AdminArticle> => {
        const next = { ...article };
        if (next.synced.doi && !next.synced.abstract) {
            const abstract = await registry.abstractFor(next.synced.doi).catch(() => '');
            if (abstract) next.synced = { ...next.synced, abstract };
        }
        const doi = effectiveFields(next).doi;
        next.doiOk = doi ? await registry.doiExists(doi) : true;
        return next;
    };

    const matcher = (articles: AdminArticle[]) => {
        const index = new Map<string, AdminArticle>();
        const add = (article: AdminArticle) => {
            const fields = effectiveFields(article);
            for (const key of [article.openalexId, fields.doi.toLowerCase(), article.synced.doi.toLowerCase(), titleKey(fields.title), titleKey(article.synced.title)]) if (key) index.set(key, article);
        };
        articles.forEach(add);
        return { add, find: (work: RegistryWork) => index.get(work.openalexId) ?? (work.fields.doi ? index.get(work.fields.doi.toLowerCase()) : undefined) ?? index.get(titleKey(work.fields.title)) };
    };

    const syncResearcher = async (researcher: AdminResearcher, result: SyncResult) => {
        const stamp = now().toISOString();
        try {
            if (!researcher.openalexId) throw new Error('No registry record is linked to this researcher.');
            const found = await registry.author(researcher.openalexId);
            if (!found) throw new Error('The registry no longer has this researcher.');
            const { name, affiliation, interests, citations, hIndex, i10 } = found;
            const works = await registry.works(researcher.openalexId);
            const articles = await repository.articles();
            const index = matcher(articles);
            const slugs = new Set(articles.map((article) => article.slug));
            const changed = new Map<string, AdminArticle>();
            const fresh: AdminArticle[] = [];
            for (const work of works) {
                const match = index.find(work);
                if (match) {
                    match.synced = mergeSynced(match.synced, work.fields);
                    match.openalexId ||= work.openalexId;
                    if (!match.researcherIds.includes(researcher.id)) match.researcherIds = [...match.researcherIds, researcher.id];
                    match.syncedAt = stamp;
                    if (match.id) changed.set(match.id, match);
                } else {
                    const article: AdminArticle = { id: '', slug: freeSlug(work.fields.title, slugs), openalexId: work.openalexId, synced: work.fields, edits: {}, source: 'sync', researcherIds: [researcher.id], related: [], archived: false, pending: true, doiOk: true, syncedAt: stamp };
                    fresh.push(article);
                    index.add(article);
                }
            }
            await inBatches([...changed.values()], 5, async (article) => {
                await repository.saveArticle(await complete(article));
                result.updated += 1;
            });
            await inBatches(fresh, 5, async (article) => {
                const { id: _, ...record } = await complete(article);
                await repository.addArticle(record);
                result.added += 1;
            });
            await repository.saveResearcher({ ...researcher, synced: mergeSynced(researcher.synced, { name, affiliation, interests, citations, hIndex, i10 }), syncedAt: stamp, syncError: '' });
        } catch (error) {
            result.failed += 1;
            console.error('[publications] sync failed for a researcher:', error instanceof Error ? error.message : error);
            await repository.saveResearcher({ ...researcher, syncError: 'The last sync did not finish. Try again later.' });
        }
    };

    /** `target`: 'all', a researcher id or an article id. Null when there is no such thing. */
    const run = (target: string) => serial(async (): Promise<SyncResult | null> => {
        const result: SyncResult = { updated: 0, added: 0, failed: 0 };
        const researchers = await repository.researchers();
        const chosen = target === 'all' ? researchers.filter((r) => !r.archived) : researchers.filter((r) => r.id === target);
        if (target !== 'all' && !chosen.length) {
            const article = (await repository.articles()).find((item) => item.id === target);
            if (!article) return null;
            let synced = article.synced;
            for (const researcher of researchers.filter((r) => article.researcherIds.includes(r.id) && r.openalexId)) {
                const works = await registry.works(researcher.openalexId).catch(() => null);
                if (!works) result.failed += 1;
                const work = works?.find((item) => matcher([article]).find(item));
                if (work) synced = mergeSynced(synced, work.fields);
            }
            await repository.saveArticle(await complete({ ...article, synced, syncedAt: now().toISOString() }));
            result.updated = 1;
            return result;
        }
        for (const researcher of chosen) await syncResearcher(researcher, result);
        return result;
    });

    /** Called on a timer; syncs when the chosen interval has passed. */
    const runDue = async () => {
        const days = DAYS[(await repository.settings()).autoSync];
        if (!days) return false;
        const last = await repository.lastAutoSync();
        if (last && now().getTime() - new Date(last).getTime() < days * 86_400_000) return false;
        await repository.markAutoSync(now().toISOString());
        await run('all');
        return true;
    };

    return { run, runDue, complete };
};

export type PublicationSync = ReturnType<typeof createPublicationSync>;
