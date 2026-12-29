import { asc, eq } from 'drizzle-orm';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import { DEFAULT_PUBLICATION_SETTINGS, type AdminArticle, type AdminResearcher, type PublicationSettings } from '@attentiveid/shared';
import * as schema from '../db/schema';

const { researchAuthors, researchPublications, researchSettings } = schema;
const SETTINGS_ID = 'page';
const iso = (value: string | null) => (value ? new Date(value).toISOString() : null);

export interface PublicationsRepository {
    researchers(): Promise<AdminResearcher[]>;
    articles(): Promise<AdminArticle[]>;
    addResearcher(record: Omit<AdminResearcher, 'id'>): Promise<AdminResearcher>;
    saveResearcher(record: AdminResearcher): Promise<void>;
    addArticle(record: Omit<AdminArticle, 'id'>): Promise<AdminArticle>;
    saveArticle(record: AdminArticle): Promise<void>;
    settings(): Promise<PublicationSettings>;
    saveSettings(value: PublicationSettings): Promise<void>;
    lastAutoSync(): Promise<string | null>;
    markAutoSync(at: string): Promise<void>;
}

export const createPublicationsRepository = (database: PostgresJsDatabase<typeof schema>): PublicationsRepository => {
    const settings = async () => {
        const [row] = await database.select().from(researchSettings).where(eq(researchSettings.id, SETTINGS_ID)).limit(1);
        return { ...DEFAULT_PUBLICATION_SETTINGS, ...row?.value };
    };
    const writeSettings = async (value: PublicationSettings, lastAutoAt?: string) => {
        const set = { value, ...(lastAutoAt ? { lastAutoAt } : {}) };
        await database.insert(researchSettings).values({ id: SETTINGS_ID, ...set }).onConflictDoUpdate({ target: researchSettings.id, set });
    };
    return {
        async researchers() {
            const rows = await database.select().from(researchAuthors).orderBy(asc(researchAuthors.createdAt), asc(researchAuthors.id));
            return rows.map(({ createdAt: _, syncedAt, ...row }) => ({ ...row, syncedAt: iso(syncedAt) }));
        },
        async articles() {
            const rows = await database.select().from(researchPublications).orderBy(asc(researchPublications.createdAt), asc(researchPublications.slug));
            return rows.map(({ createdAt: _, syncedAt, ...row }) => ({ ...row, syncedAt: iso(syncedAt) }));
        },
        async addResearcher(record) {
            const [row] = await database.insert(researchAuthors).values(record).returning({ id: researchAuthors.id });
            return { ...record, id: row!.id };
        },
        async saveResearcher({ id, ...record }) {
            await database.update(researchAuthors).set(record).where(eq(researchAuthors.id, id));
        },
        async addArticle(record) {
            const [row] = await database.insert(researchPublications).values(record).returning({ id: researchPublications.id });
            return { ...record, id: row!.id };
        },
        async saveArticle({ id, ...record }) {
            await database.update(researchPublications).set(record).where(eq(researchPublications.id, id));
        },
        settings,
        async saveSettings(value) {
            await writeSettings(value);
        },
        async lastAutoSync() {
            const [row] = await database.select({ at: researchSettings.lastAutoAt }).from(researchSettings).where(eq(researchSettings.id, SETTINGS_ID)).limit(1);
            return iso(row?.at ?? null);
        },
        async markAutoSync(at) {
            await writeSettings(await settings(), at);
        }
    };
};
