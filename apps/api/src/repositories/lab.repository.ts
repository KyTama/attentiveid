import { and, asc, desc, eq, sql } from 'drizzle-orm';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import type { LabIdea, LabIdeaStatus, LabMessage, LabProject, LabProjectInput } from '@attentiveid/shared';
import * as schema from '../db/schema';

const { labProjects, labIdeas, labIdeaVotes, labMessages } = schema;
const iso = (value: string) => new Date(value).toISOString();

export interface LabRepository {
    projects(): Promise<LabProject[]>;
    saveProject(id: string | null, input: LabProjectInput): Promise<boolean>;
    removeProject(id: string): Promise<boolean>;
    /** Most voted first. */
    ideas(status?: LabIdeaStatus): Promise<LabIdea[]>;
    addIdea(text: string): Promise<void>;
    setIdeaStatus(id: string, status: LabIdeaStatus): Promise<boolean>;
    /** Null when the idea is not on the board. */
    toggleVote(ideaId: string, voter: string): Promise<{ votes: number; voted: boolean } | null>;
    votedBy(voter: string): Promise<string[]>;
    messages(): Promise<LabMessage[]>;
    addMessage(message: Omit<LabMessage, 'id' | 'createdAt'>): Promise<void>;
    removeMessage(id: string): Promise<boolean>;
}

export const createLabRepository = (database: PostgresJsDatabase<typeof schema>): LabRepository => ({
    async projects() {
        const rows = await database.select().from(labProjects).orderBy(asc(labProjects.sortOrder), asc(labProjects.createdAt));
        return rows.map(({ id, titleId, titleEn, summaryId, summaryEn, visible, sortOrder }) => ({ id, titleId, titleEn, summaryId, summaryEn, visible, sortOrder }));
    },
    async saveProject(id, input) {
        if (!id) {
            await database.insert(labProjects).values(input);
            return true;
        }
        return (await database.update(labProjects).set(input).where(eq(labProjects.id, id)).returning({ id: labProjects.id })).length > 0;
    },
    async removeProject(id) {
        return (await database.delete(labProjects).where(eq(labProjects.id, id)).returning({ id: labProjects.id })).length > 0;
    },
    async ideas(status) {
        const rows = await database
            .select({
                id: labIdeas.id,
                text: labIdeas.text,
                status: labIdeas.status,
                createdAt: labIdeas.createdAt,
                votes: sql<number>`(select count(*)::int from lab_idea_votes v where v.idea_id = ${labIdeas.id})`
            })
            .from(labIdeas)
            .where(status ? eq(labIdeas.status, status) : undefined)
            .orderBy(desc(labIdeas.createdAt))
            .limit(500);
        return rows
            .map((row) => ({ ...row, status: row.status as LabIdeaStatus, createdAt: iso(row.createdAt) }))
            .sort((a, b) => b.votes - a.votes || b.createdAt.localeCompare(a.createdAt));
    },
    async addIdea(text) {
        await database.insert(labIdeas).values({ text });
    },
    async setIdeaStatus(id, status) {
        return (await database.update(labIdeas).set({ status }).where(eq(labIdeas.id, id)).returning({ id: labIdeas.id })).length > 0;
    },
    async toggleVote(ideaId, voter) {
        const [idea] = await database.select({ id: labIdeas.id }).from(labIdeas).where(and(eq(labIdeas.id, ideaId), eq(labIdeas.status, 'approved'))).limit(1);
        if (!idea) return null;
        const removed = await database.delete(labIdeaVotes).where(and(eq(labIdeaVotes.ideaId, ideaId), eq(labIdeaVotes.voter, voter))).returning({ ideaId: labIdeaVotes.ideaId });
        if (removed.length === 0) await database.insert(labIdeaVotes).values({ ideaId, voter }).onConflictDoNothing();
        const [count] = await database.select({ n: sql<number>`count(*)::int` }).from(labIdeaVotes).where(eq(labIdeaVotes.ideaId, ideaId));
        return { votes: count!.n, voted: removed.length === 0 };
    },
    async votedBy(voter) {
        return (await database.select({ ideaId: labIdeaVotes.ideaId }).from(labIdeaVotes).where(eq(labIdeaVotes.voter, voter))).map((row) => row.ideaId);
    },
    async messages() {
        const rows = await database.select().from(labMessages).orderBy(desc(labMessages.createdAt)).limit(200);
        return rows.map((row) => ({ id: row.id, kind: row.kind as LabMessage['kind'], projectTitle: row.projectTitle, name: row.name, email: row.email, message: row.message, createdAt: iso(row.createdAt) }));
    },
    async addMessage(message) {
        await database.insert(labMessages).values(message);
    },
    async removeMessage(id) {
        return (await database.delete(labMessages).where(eq(labMessages.id, id)).returning({ id: labMessages.id })).length > 0;
    }
});
