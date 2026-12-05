import { Elysia } from 'elysia';
import type { UserDto, UserRole } from '@attentiveid/shared';
import type { AuthTokenService, AuthUserRepository } from '../routes/auth';
import { authorizeCustom } from './custom-access';

export interface AuthGuardDependencies {
    tokenService: Pick<AuthTokenService, 'verifyAccessToken'>;
    userRepository: Pick<AuthUserRepository, 'findById'>;
}

export type AuthResult =
    | { user: UserDto; error: null }
    | { user: null; error: { status: 401; body: { status: 'unauthorized'; message: string } } };

export const authenticateBearerToken = async (
    authorizationHeader: string | undefined,
    dependencies: AuthGuardDependencies
): Promise<AuthResult> => {
    if (!authorizationHeader || !authorizationHeader.startsWith('Bearer ')) {
        return {
            user: null,
            error: {
                status: 401,
                body: { status: 'unauthorized', message: 'Authorization header missing or invalid.' },
            },
        };
    }

    const token = authorizationHeader.slice(7).trim();
    if (!token) {
        return {
            user: null,
            error: {
                status: 401,
                body: { status: 'unauthorized', message: 'Authorization token missing.' },
            },
        };
    }

    try {
        const payload = dependencies.tokenService.verifyAccessToken(token);
        const user = await dependencies.userRepository.findById(payload.sub);

        if (!user || user.status !== 'active') {
            return {
                user: null,
                error: {
                    status: 401,
                    body: { status: 'unauthorized', message: 'User account inactive or missing.' },
                },
            };
        }

        return { user, error: null };
    } catch {
        return {
            user: null,
            error: {
                status: 401,
                body: { status: 'unauthorized', message: 'Invalid or expired access token.' },
            },
        };
    }
};

const FORBIDDEN = { status: 'forbidden', message: 'Insufficient permissions.' } as const;

/**
 * A custom account passes only when its boxes cover this exact route. While the allowed request runs it counts as an
 * admin (so lists are not narrowed to "own records"); `customGrant` lets handlers check finer things.
 * Owner-only tools stay closed: they need the superadmin role.
 */
const admitCustom = (ctx: any, user: UserDto, elevate: boolean) => {
    const grant = authorizeCustom(ctx.request.method, ctx.route, ctx.params, user.permissions);
    if (!grant) {
        ctx.set.status = 403;
        return FORBIDDEN;
    }
    ctx.currentUser = elevate ? { ...user, role: 'admin', customGrant: grant } : { ...user, customGrant: grant };
    return undefined;
};

export const createRoleGuardPlugin = (dependencies: AuthGuardDependencies) =>
    new Elysia({ name: 'role-guard-plugin' })
        .derive({ as: 'scoped' }, async ({ headers }) => {
            const auth = await authenticateBearerToken(headers.authorization, dependencies);
            return {
                currentUser: auth.user,
                authError: auth.error,
            };
        })
        .macro({
            requireAuth(enabled: boolean) {
                if (!enabled) return {};
                return {
                    async beforeHandle(ctx: any) {
                        const auth = await authenticateBearerToken(ctx.headers.authorization, dependencies);
                        if (auth.error || !auth.user) {
                            ctx.set.status = auth.error?.status || 401;
                            return auth.error?.body || { status: 'unauthorized', message: 'Unauthorized.' };
                        }
                        // Their own account and profile: no raised role here.
                        if (auth.user.role === 'custom') return admitCustom(ctx, auth.user, false);
                        ctx.currentUser = auth.user;
                    },
                };
            },
            requireRole(roles: UserRole | UserRole[]) {
                const allowedRoles = Array.isArray(roles) ? roles : [roles];
                return {
                    async beforeHandle(ctx: any) {
                        const auth = await authenticateBearerToken(ctx.headers.authorization, dependencies);
                        if (auth.error || !auth.user) {
                            ctx.set.status = auth.error?.status || 401;
                            return auth.error?.body || { status: 'unauthorized', message: 'Unauthorized.' };
                        }
                        if (auth.user.role === 'custom') return admitCustom(ctx, auth.user, true);
                        if (auth.user.role !== 'superadmin' && !allowedRoles.includes(auth.user.role)) {
                            ctx.set.status = 403;
                            return { status: 'forbidden', message: 'Insufficient permissions.' };
                        }
                        ctx.currentUser = auth.user;
                    },
                };
            },
            requireSelfOrRole({ paramName = 'userId', roles }: { paramName?: string; roles: UserRole | UserRole[] }) {
                const allowedRoles = Array.isArray(roles) ? roles : [roles];
                return {
                    async beforeHandle(ctx: any) {
                        const auth = await authenticateBearerToken(ctx.headers.authorization, dependencies);
                        if (auth.error || !auth.user) {
                            ctx.set.status = auth.error?.status || 401;
                            return auth.error?.body || { status: 'unauthorized', message: 'Unauthorized.' };
                        }
                        const targetId = ctx.params?.[paramName];
                        if (auth.user.role === 'superadmin' || auth.user.id === targetId || allowedRoles.includes(auth.user.role)) {
                            ctx.currentUser = auth.user;
                            return;
                        }
                        ctx.set.status = 403;
                        return { status: 'forbidden', message: 'Insufficient permissions.' };
                    },
                };
            },
        });
