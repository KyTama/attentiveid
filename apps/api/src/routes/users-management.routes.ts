import { Elysia, t } from 'elysia';
import { and, eq, desc, isNull } from 'drizzle-orm';
import { createRoleGuardPlugin } from '../security/role-guard';
import type { AuthTokenService, AuthUserRepository } from './auth';
import { hashPassword } from '../repositories/users.repository';
import { db as defaultDb } from '../db';
import { users, psychologists, userRefreshTokens } from '../db/schema';
import { canAssignRole, canChangeAccess, canManageAccount, MIN_STAFF_PASSWORD_LENGTH, roleForNewAccount } from '../security/user-management-policy';
import { isOwnerEmail as defaultIsOwnerEmail } from '../security/owner';
import { sanitizePermissions, type UserRole } from '@attentiveid/shared';

export interface UsersManagementDependencies {
    tokenService: Pick<AuthTokenService, 'verifyAccessToken'>;
    userRepository: Pick<AuthUserRepository, 'findById'>;
    db?: typeof defaultDb;
    isOwnerEmail?: (email: string) => boolean;
}

const ROLE_BODY = t.Union([t.Literal('superadmin'), t.Literal('admin'), t.Literal('psychologist'), t.Literal('custom')]);
const PERMISSIONS_BODY = t.Optional(t.Record(t.String(), t.String({ maxLength: 8 })));
const LAST_SUPERADMIN = 'Harus selalu ada setidaknya satu superadmin aktif.';

export const createUsersManagementRoutes = (dependencies: UsersManagementDependencies) => {
    const roleGuard = createRoleGuardPlugin({
        tokenService: dependencies.tokenService,
        userRepository: dependencies.userRepository,
    });
    const db = dependencies.db || defaultDb;

    /** Ends every sign-in of this account (its refresh tokens stop working), e.g. after a password reset or a suspension. */
    const signOutEverywhere = async (userId: string) => {
        await db
            .update(userRefreshTokens)
            .set({ revokedAt: new Date().toISOString() })
            .where(and(eq(userRefreshTokens.userId, userId), isNull(userRefreshTokens.revokedAt)));
    };

    const isOwnerEmail = dependencies.isOwnerEmail ?? defaultIsOwnerEmail;

    const findTarget = async (id: string) => {
        const [row] = await db.select({ id: users.id, role: users.role, email: users.email }).from(users).where(eq(users.id, id)).limit(1);
        return row ?? null;
    };

    /**
     * Runs a change that takes a superadmin out of service, only if another active one remains. The superadmin rows are
     * locked first, so two superadmins removing each other at the same moment cannot leave the site with none.
     */
    const keepingOneSuperadmin = <T,>(targetId: string, change: (tx: typeof db) => Promise<T>): Promise<T | null> =>
        db.transaction(async (tx) => {
            const active = await tx
                .select({ id: users.id })
                .from(users)
                .where(and(eq(users.role, 'superadmin'), eq(users.status, 'active')))
                .orderBy(users.id)
                .for('update');
            if (!active.some((row) => row.id !== targetId)) return null;
            return change(tx as unknown as typeof db);
        });

    return new Elysia({ name: 'users-management-routes' })
        .use(roleGuard)
        .get(
            '/api/admin/users',
            async () => {
                const rows = await db
                    .select({
                        id: users.id,
                        email: users.email,
                        name: users.name,
                        role: users.role,
                        status: users.status,
                        permissions: users.permissions,
                        psychologistId: users.psychologistId,
                        psychologistName: psychologists.name,
                        lastLoginAt: users.lastLoginAt,
                        createdAt: users.createdAt
                    })
                    .from(users)
                    .leftJoin(psychologists, eq(users.psychologistId, psychologists.id))
                    .orderBy(desc(users.createdAt));

                return {
                    status: 'success',
                    data: rows.map((row) => ({ ...row, isOwner: isOwnerEmail(row.email) }))
                };
            },
            {
                requireRole: 'admin'
            }
        )
        .post(
            '/api/admin/users',
            async ({ body, set, currentUser }: any) => {
                const roleCheck = canAssignRole(currentUser, body.role);
                if (!roleCheck.ok) {
                    set.status = roleCheck.status;
                    return { status: 'forbidden', message: roleCheck.message };
                }
                const email = body.email.trim().toLowerCase();

                // Check existing
                const existing = await db
                    .select({ id: users.id })
                    .from(users)
                    .where(eq(users.email, email))
                    .limit(1);

                if (existing.length > 0) {
                    set.status = 400;
                    return {
                        status: 'error',
                        message: 'Email sudah terdaftar untuk pengguna lain.'
                    };
                }

                const passwordHash = await hashPassword(body.password);

                const newUsers = await db
                    .insert(users)
                    .values({
                        email,
                        name: body.name.trim(),
                        passwordHash,
                        role: roleForNewAccount(body.role),
                        permissions: body.role === 'custom' ? sanitizePermissions(body.permissions) : {},
                        psychologistId: body.psychologistId || null,
                        status: 'active'
                    })
                    .returning({
                        id: users.id,
                        email: users.email,
                        name: users.name,
                        role: users.role,
                        status: users.status
                    });

                return {
                    status: 'success',
                    message: 'Pengguna baru berhasil ditambahkan!',
                    data: newUsers[0]
                };
            },
            {
                requireRole: 'admin',
                body: t.Object({
                    email: t.String(),
                    name: t.String(),
                    password: t.String({ minLength: MIN_STAFF_PASSWORD_LENGTH, maxLength: 128 }),
                    role: ROLE_BODY,
                    permissions: PERMISSIONS_BODY,
                    psychologistId: t.Optional(t.Nullable(t.String()))
                })
            }
        )
        .patch(
            '/api/admin/users/:id/status',
            async ({ params, body, set, currentUser }: any) => {
                const target = await findTarget(params.id);
                if (!target) {
                    set.status = 404;
                    return { status: 'error', message: 'Pengguna tidak ditemukan.' };
                }
                const decision = canManageAccount(currentUser, target, 'status');
                if (!decision.ok) {
                    set.status = decision.status;
                    return { status: decision.status === 403 ? 'forbidden' : 'error', message: decision.message };
                }
                const apply = (target: typeof db) => target
                    .update(users)
                    .set({
                        status: body.status,
                        updatedAt: new Date().toISOString()
                    })
                    .where(eq(users.id, params.id))
                    .returning({ id: users.id, status: users.status });
                const updated = target.role === 'superadmin' && body.status === 'suspended'
                    ? await keepingOneSuperadmin(params.id, apply)
                    : await apply(db);
                if (!updated) {
                    set.status = 400;
                    return { status: 'error', message: LAST_SUPERADMIN };
                }

                if (updated.length === 0) {
                    set.status = 404;
                    return { status: 'error', message: 'Pengguna tidak ditemukan.' };
                }
                if (body.status === 'suspended') await signOutEverywhere(params.id);

                return {
                    status: 'success',
                    message: `Status pengguna berhasil diubah menjadi ${body.status}!`,
                    data: updated[0]
                };
            },
            {
                requireRole: 'admin',
                body: t.Object({
                    status: t.Union([t.Literal('active'), t.Literal('suspended')])
                })
            }
        )
        .put(
            '/api/admin/users/:id/access',
            async ({ params, body, set, currentUser }: any) => {
                const target = await findTarget(params.id);
                if (!target) {
                    set.status = 404;
                    return { status: 'error', message: 'Pengguna tidak ditemukan.' };
                }
                const decision = canChangeAccess(currentUser, target, isOwnerEmail(target.email));
                if (!decision.ok) {
                    set.status = decision.status;
                    return { status: decision.status === 403 ? 'forbidden' : 'error', message: decision.message };
                }
                const role = body.role as UserRole;
                const apply = (connection: typeof db) => connection
                    .update(users)
                    .set({
                        role,
                        permissions: role === 'custom' ? sanitizePermissions(body.permissions) : {},
                        ...(body.psychologistId === undefined ? {} : { psychologistId: body.psychologistId || null }),
                        updatedAt: new Date().toISOString()
                    })
                    .where(eq(users.id, params.id))
                    .returning({ id: users.id, role: users.role, permissions: users.permissions, psychologistId: users.psychologistId });
                const updated = target.role === 'superadmin' && role !== 'superadmin'
                    ? await keepingOneSuperadmin(params.id, apply)
                    : await apply(db);
                if (!updated) {
                    set.status = 400;
                    return { status: 'error', message: LAST_SUPERADMIN };
                }
                // The new access applies from the next request: the guard reads the account from the database each time.
                return { status: 'success', message: 'Peran dan akses disimpan.', data: updated[0] };
            },
            {
                requireRole: 'superadmin',
                body: t.Object({
                    role: ROLE_BODY,
                    permissions: PERMISSIONS_BODY,
                    psychologistId: t.Optional(t.Nullable(t.String({ format: 'uuid' })))
                })
            }
        )
        .post(
            '/api/admin/users/:id/reset-password',
            async ({ params, body, set, currentUser }: any) => {
                const target = await findTarget(params.id);
                if (!target) {
                    set.status = 404;
                    return { status: 'error', message: 'Pengguna tidak ditemukan.' };
                }
                const decision = canManageAccount(currentUser, target, 'reset-password');
                if (!decision.ok) {
                    set.status = decision.status;
                    return { status: decision.status === 403 ? 'forbidden' : 'error', message: decision.message };
                }
                const newHash = await hashPassword(body.password);

                const updated = await db
                    .update(users)
                    .set({
                        passwordHash: newHash,
                        updatedAt: new Date().toISOString()
                    })
                    .where(eq(users.id, params.id))
                    .returning({ id: users.id });

                if (updated.length === 0) {
                    set.status = 404;
                    return { status: 'error', message: 'Pengguna tidak ditemukan.' };
                }
                // the old password may be in someone else's hands: end every sign-in made with it
                await signOutEverywhere(params.id);

                return {
                    status: 'success',
                    message: 'Password pengguna berhasil direset!'
                };
            },
            {
                requireRole: 'admin',
                body: t.Object({
                    password: t.String({ minLength: MIN_STAFF_PASSWORD_LENGTH, maxLength: 128 })
                })
            }
        );
};
