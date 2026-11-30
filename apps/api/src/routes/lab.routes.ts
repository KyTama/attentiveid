/** The Laboratory: public teaser, idea board and messages; moderation and projects for admins. */
import { createHash } from 'node:crypto';
import { Elysia, t } from 'elysia';
import { LAB_IDEA_MAX, LAB_IDEA_MIN, LAB_MESSAGE_KINDS, validateLabProject, type LabIdeaStatus, type LabMessageKind } from '@attentiveid/shared';
import { createRoleGuardPlugin } from '../security/role-guard';
import { clientAddress } from '../security/login-throttle';
import { createWindowLimit } from '../security/window-limit';
import type { LabRepository } from '../repositories/lab.repository';
import { escapeHtml } from '../services/email-content';
import type { Mailer } from '../services/mailer';
import type { AuthTokenService, AuthUserRepository } from './auth';

export interface LabRoutesDependencies {
    tokenService: Pick<AuthTokenService, 'verifyAccessToken'>;
    userRepository: Pick<AuthUserRepository, 'findById'>;
    repository: LabRepository;
    mailer?: Mailer;
    /** Who hears about support and collaboration messages. */
    notifyEmail: string;
    /** Mixed into the visitor mark, so stored marks cannot be turned back into addresses. */
    secret: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[^\s@<>(),;:"]{2,}$/;
const HOUR = 60 * 60 * 1000;
/** Ideas waiting for an admin; past this the board stops taking new ones until some are handled. */
const MAX_PENDING = 200;

export const createLabRoutes = (dependencies: LabRoutesDependencies) => {
    const roleGuard = createRoleGuardPlugin({ tokenService: dependencies.tokenService, userRepository: dependencies.userRepository });
    const { repository } = dependencies;
    const ideaLimit = createWindowLimit(3, HOUR);
    const voteLimit = createWindowLimit(60, HOUR);
    const messageLimit = createWindowLimit(3, HOUR);
    const messageCeiling = createWindowLimit(30, 24 * HOUR);
    const fail = (set: { status?: number | string }, status: number, message: string) => {
        set.status = status;
        return { status: 'error', message };
    };
    // One vote per visitor and idea, without storing the address itself.
    const mark = (headers: Record<string, string | undefined>) =>
        createHash('sha256').update(`${dependencies.secret}|${clientAddress(headers)}|${headers['user-agent'] ?? ''}`).digest('hex').slice(0, 32);

    return new Elysia({ name: 'lab-routes' })
        .use(roleGuard)
        .get('/api/content/laboratory', async ({ set, headers }: any) => {
            set.headers['cache-control'] = 'no-store';
            const voter = mark(headers);
            const voted = new Set(await repository.votedBy(voter));
            return {
                status: 'success',
                projects: (await repository.projects()).filter((project) => project.visible),
                ideas: (await repository.ideas('approved')).map((idea) => ({ id: idea.id, text: idea.text, votes: idea.votes, voted: voted.has(idea.id) }))
            };
        }, { detail: { tags: ['Laboratory'], summary: 'Projects and approved ideas' } })
        .post('/api/public/laboratory/ideas', async ({ body, set, headers }: any) => {
            if (typeof body?.website === 'string' && body.website.trim()) return { status: 'success' };
            const text = typeof body?.text === 'string' ? body.text.replace(/\s+/g, ' ').trim() : '';
            if (text.length < LAB_IDEA_MIN || text.length > LAB_IDEA_MAX) return fail(set, 400, `Ide ditulis dalam ${LAB_IDEA_MIN} sampai ${LAB_IDEA_MAX} huruf.`);
            if (!ideaLimit.take(clientAddress(headers))) return fail(set, 429, 'Terlalu banyak kiriman. Coba lagi nanti.');
            if ((await repository.ideas('pending')).length >= MAX_PENDING) return fail(set, 429, 'Papan ide sedang penuh. Coba lagi lain waktu.');
            await repository.addIdea(text);
            return { status: 'success' };
        }, { body: t.Any(), detail: { tags: ['Laboratory'], summary: 'Send an anonymous idea (waits for approval)' } })
        .post('/api/public/laboratory/ideas/:id/vote', async ({ params, set, headers }: any) => {
            if (!UUID.test(params.id)) return fail(set, 404, 'Ide tidak ditemukan.');
            if (!voteLimit.take(clientAddress(headers))) return fail(set, 429, 'Terlalu banyak suara. Coba lagi nanti.');
            const result = await repository.toggleVote(params.id, mark(headers));
            return result ? { status: 'success', ...result } : fail(set, 404, 'Ide tidak ditemukan.');
        }, { detail: { tags: ['Laboratory'], summary: 'Add or take back a vote' } })
        .post('/api/public/laboratory/messages', async ({ body, set, headers }: any) => {
            if (typeof body?.website === 'string' && body.website.trim()) return { status: 'success' };
            const kind = LAB_MESSAGE_KINDS.find((item) => item === body?.kind) as LabMessageKind | undefined;
            const name = typeof body?.name === 'string' ? body.name.replace(/[\r\n]+/g, ' ').trim() : '';
            const email = typeof body?.email === 'string' ? body.email.trim() : '';
            const message = typeof body?.message === 'string' ? body.message.trim() : '';
            if (!kind || name.length < 2 || name.length > 120 || email.length > 200 || !EMAIL.test(email) || message.length < 10 || message.length > 3000) {
                return fail(set, 400, 'Lengkapi nama, e-mail, dan pesanmu (minimal 10 huruf).');
            }
            if (!messageLimit.take(clientAddress(headers)) || !messageCeiling.take('all')) return fail(set, 429, 'Terlalu banyak kiriman. Coba lagi nanti.');
            const project = typeof body?.projectId === 'string' && UUID.test(body.projectId) ? (await repository.projects()).find((item) => item.id === body.projectId) : undefined;
            await repository.addMessage({ kind, projectTitle: project?.titleId ?? '', name, email, message });
            // The message is stored; the e-mail is only a notice, so its failure is not the visitor's problem.
            if (dependencies.mailer?.isConfigured) {
                const lines = [`Jenis: ${kind === 'support' ? 'Dukungan' : 'Kolaborasi'}`, `Proyek: ${project?.titleId ?? '-'}`, `Nama: ${name}`, `E-mail: ${email}`, '', message].join('\n');
                void dependencies.mailer.send({
                    to: dependencies.notifyEmail,
                    replyTo: email,
                    subject: `[Laboratorium] ${kind === 'support' ? 'Dukungan' : 'Kolaborasi'} dari ${name}`.slice(0, 200),
                    text: lines,
                    html: `<div style="font:14px/1.6 Arial,sans-serif;white-space:pre-wrap">${escapeHtml(lines)}</div>`
                }).catch(() => console.error('[laboratory] notice e-mail failed'));
            }
            return { status: 'success' };
        }, { body: t.Any(), detail: { tags: ['Laboratory'], summary: 'Offer support or collaboration' } })
        .get('/api/admin/laboratory', async ({ set }: any) => {
            set.headers['cache-control'] = 'no-store';
            return { status: 'success', projects: await repository.projects(), ideas: await repository.ideas(), messages: await repository.messages() };
        }, { requireRole: 'admin', detail: { tags: ['Laboratory'], summary: 'Everything, for moderation' } })
        .post('/api/admin/laboratory/projects', async ({ body, set }: any) => {
            const parsed = validateLabProject(body);
            if (!parsed.ok) return fail(set, 400, parsed.message);
            await repository.saveProject(null, parsed.value);
            return { status: 'success' };
        }, { requireRole: 'admin', body: t.Any(), detail: { tags: ['Laboratory'], summary: 'Add a project' } })
        .put('/api/admin/laboratory/projects/:id', async ({ params, body, set }: any) => {
            const parsed = validateLabProject(body);
            if (!parsed.ok) return fail(set, 400, parsed.message);
            return UUID.test(params.id) && (await repository.saveProject(params.id, parsed.value)) ? { status: 'success' } : fail(set, 404, 'Proyek tidak ditemukan.');
        }, { requireRole: 'admin', body: t.Any(), detail: { tags: ['Laboratory'], summary: 'Change a project' } })
        .delete('/api/admin/laboratory/projects/:id', async ({ params, set }: any) =>
            UUID.test(params.id) && (await repository.removeProject(params.id)) ? { status: 'success' } : fail(set, 404, 'Proyek tidak ditemukan.'),
        { requireRole: 'admin', detail: { tags: ['Laboratory'], summary: 'Remove a project' } })
        .put('/api/admin/laboratory/ideas/:id', async ({ params, body, set }: any) => {
            const status = (['approved', 'rejected', 'pending'] as LabIdeaStatus[]).find((item) => item === body?.status);
            if (!status) return fail(set, 400, 'Status tidak valid.');
            return UUID.test(params.id) && (await repository.setIdeaStatus(params.id, status)) ? { status: 'success' } : fail(set, 404, 'Ide tidak ditemukan.');
        }, { requireRole: 'admin', body: t.Any(), detail: { tags: ['Laboratory'], summary: 'Approve or reject an idea' } })
        .delete('/api/admin/laboratory/messages/:id', async ({ params, set }: any) =>
            UUID.test(params.id) && (await repository.removeMessage(params.id)) ? { status: 'success' } : fail(set, 404, 'Pesan tidak ditemukan.'),
        { requireRole: 'admin', detail: { tags: ['Laboratory'], summary: 'Delete a handled message' } });
};
