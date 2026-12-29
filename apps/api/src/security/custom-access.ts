import { hasAccess, type AccessAction, type Permissions } from '@attentiveid/shared';

/**
 * What a "custom" account may call. Every staff route has to be listed here; anything missing is refused, so a new route
 * is closed to custom accounts until someone decides which box opens it. The other roles never read this file.
 */

type Need = readonly [moduleId: string, action: AccessAction];
type Rule = 'always' | { any: Need[] } | { all: Need[] } | ((params: Record<string, string>) => { any: Need[] });

const any = (...needs: string[]): { any: Need[] } => ({ any: needs.map(parse) });
const all = (...needs: string[]): { all: Need[] } => ({ all: needs.map(parse) });
const parse = (need: string): Need => {
    const [moduleId, action] = need.split(':');
    return [moduleId!, action as AccessAction];
};

export const CUSTOM_ROUTE_RULES: Record<string, Rule> = {
    // Everyone's own account and the start page.
    'PUT /api/auth/me/settings': 'always',
    'POST /api/auth/me/password': 'always',
    'GET /api/admin/overview/stats': 'always',
    'GET /api/psychologist/my-profile': any('profile:R'),
    'PUT /api/psychologist/my-profile': any('profile:U'),

    // MHCU and GSC share the single-result routes; the handler checks the box of the result's own form (customMayAccessForm).
    'GET /api/admin/assessment-lists/:instrument': (params) => any(params.instrument === 'gsc' ? 'gsc:R' : 'mhcu:R'),
    'GET /api/admin/assessments/:id': any('mhcu:R', 'gsc:R'),
    'PUT /api/admin/assessments/:id/review': any('mhcu:U', 'gsc:U'),
    'GET /api/admin/assessments/:id/report/:kind': any('mhcu:R', 'gsc:R'),
    'PUT /api/admin/assessments/:id/psychologist': any('mhcu:U', 'gsc:U'),
    'PUT /api/admin/assessments/:id/payment': any('mhcu:U', 'gsc:U'),
    'PUT /api/admin/assessments/:id/price': any('mhcu:U', 'gsc:U'),
    'POST /api/admin/assessments/sync': any('mhcu:U', 'gsc:U'),
    'GET /api/admin/assessment-psychologists': any('mhcu:R'),
    'PUT /api/admin/assessments/:id/note': any('mhcu:U'),
    'POST /api/admin/assessments/:id/release-report': any('mhcu:U'),
    'POST /api/admin/assessments/:id/save-to-drive': any('mhcu:U'),
    'POST /api/admin/assessments/:id/resend-result': any('mhcu:U'),
    'GET /api/admin/assessments/:id/history': any('mhcu:R'),
    'GET /api/admin/assessments/:id/proof': any('mhcu:R'),
    'GET /api/admin/assessments/mhcu/overview': any('mhcu:R'),
    'GET /api/admin/assessments/mhcu/settings': any('mhcu-settings:R', 'mhcu:R'),
    'PUT /api/admin/assessments/mhcu/settings': any('mhcu-settings:U'),
    'GET /api/admin/assessments/mhcu/invites': any('mhcu-invites:R'),
    'POST /api/admin/assessments/mhcu/invites': any('mhcu-invites:C'),
    'DELETE /api/admin/assessments/mhcu/invites/:id': any('mhcu-invites:D'),

    'GET /api/admin/email/chats': any('email-chats:R'),
    'GET /api/admin/email/chats/:contactId': any('email-chats:R'),
    'POST /api/admin/email/chats/:contactId/reply': any('email-chats:C'),
    'GET /api/admin/email/contacts': any('email-contacts:R', 'email-send:R'),
    'GET /api/admin/email/export': any('email-contacts:R'),
    'POST /api/admin/email/contacts': any('email-contacts:C'),
    'PUT /api/admin/email/contacts/:id': any('email-contacts:U'),
    'POST /api/admin/email/contacts/archive': any('email-contacts:U'),
    'POST /api/admin/email/contacts/delete': any('email-contacts:D'),
    'POST /api/admin/email/categories': any('email-contacts:C'),
    'PUT /api/admin/email/categories/:id': any('email-contacts:U'),
    'DELETE /api/admin/email/categories/:id': any('email-contacts:D'),
    // An Excel import both adds and changes contacts.
    'POST /api/admin/email/import': all('email-contacts:C', 'email-contacts:U'),
    'POST /api/admin/email/import/:id/apply': all('email-contacts:C', 'email-contacts:U'),
    'GET /api/admin/email/campaigns': any('email-send:R'),
    'GET /api/admin/email/campaigns/:id': any('email-send:R'),
    'POST /api/admin/email/campaigns': any('email-send:C'),
    'PUT /api/admin/email/campaigns/:id': any('email-send:U'),
    'DELETE /api/admin/email/campaigns/:id': any('email-send:D'),
    'POST /api/admin/email/campaigns/:id/files': any('email-send:C', 'email-send:U'),
    'DELETE /api/admin/email/campaigns/:id/files/:fileId': any('email-send:C', 'email-send:U'),
    'POST /api/admin/email/preview': any('email-send:R'),
    'POST /api/admin/email/audience': any('email-send:R'),
    'POST /api/admin/email/campaigns/:id/test': any('email-send:U'),
    'POST /api/admin/email/campaigns/:id/send': any('email-send:U'),
    'POST /api/admin/email/campaigns/:id/:action': any('email-send:U'),

    // Testimonials live inside the homepage draft; without the landing box only that section can change (see landing-cms.ts).
    'GET /api/admin/landing': any('landing:R', 'testimonials:R'),
    'PUT /api/admin/landing/draft': any('landing:U', 'testimonials:U'),
    'POST /api/admin/landing/publish': any('landing:U', 'testimonials:U'),
    'POST /api/admin/landing/preview': any('landing:U', 'testimonials:U'),
    'POST /api/admin/landing/upload-image': any('landing:U', 'testimonials:U', 'team:C', 'team:U'),
    'POST /api/admin/landing/upload-highlight-media': any('landing:U'),
    'GET /api/admin/landing/history': any('landing:R'),
    'GET /api/admin/landing/history/:id': any('landing:R'),
    'POST /api/admin/landing/history/:id/restore-highlight': any('landing:U'),
    'POST /api/admin/landing/schedule': any('landing:U'),
    'DELETE /api/admin/landing/schedule/:id': any('landing:U'),
    'GET /api/admin/reviews': any('testimonials:R'),
    'POST /api/admin/reviews/import': any('testimonials:U'),
    'PUT /api/admin/reviews/:id': any('testimonials:U'),

    'GET /api/admin/featured-products': any('featured:R'),
    'POST /api/admin/featured-products': any('featured:C'),
    'PUT /api/admin/featured-products/order': any('featured:U'),
    'PUT /api/admin/featured-products/:id': any('featured:U'),
    'DELETE /api/admin/featured-products/:id': any('featured:D'),
    'GET /api/admin/share-previews': any('share-previews:R'),
    'PUT /api/admin/share-previews': any('share-previews:U'),
    'POST /api/admin/share-previews/upload-image': any('share-previews:U'),
    'DELETE /api/admin/share-previews/:id': any('share-previews:D'),
    'GET /api/admin/site-settings': any('site-settings:R'),
    'PUT /api/admin/site-settings/floating-bar': any('site-settings:U'),
    'PUT /api/admin/site-settings/browser-tab': any('site-settings:U'),
    'PUT /api/admin/site-settings/cats': any('site-settings:U'),
    'PUT /api/admin/site-settings/gift': any('site-settings:U'),
    'PUT /api/admin/site-settings/header-footer': any('site-settings:U'),

    // The article editor needs the list of psychologists to pick an author.
    'GET /api/admin/psychologists': any('psychologists:R', 'articles:C', 'articles:U'),
    'GET /api/admin/psychologists/:id': any('psychologists:R'),
    'POST /api/admin/psychologists': any('psychologists:C'),
    'PUT /api/admin/psychologists/:id': any('psychologists:U'),
    'PUT /api/admin/psychologists/featured-order': any('psychologists:U'),
    'PATCH /api/admin/psychologists/:id/status': any('psychologists:U'),
    'POST /api/admin/psychologists/upload-photo': any('psychologists:C', 'psychologists:U'),
    'GET /api/admin/team': any('team:R'),
    'POST /api/admin/team': any('team:C'),
    'PUT /api/admin/team/:id': any('team:U'),
    'DELETE /api/admin/team/:id': any('team:D'),

    'GET /api/admin/articles': any('articles:R'),
    'POST /api/admin/articles': any('articles:C'),
    'POST /api/admin/articles/import-publications': any('articles:C'),
    'PUT /api/admin/articles/:id': any('articles:U'),
    'POST /api/admin/articles/:id/submit': any('articles:C', 'articles:U'),
    'POST /api/admin/articles/:id/approve': any('articles:U'),
    'POST /api/admin/articles/:id/reject': any('articles:U'),
    'POST /api/admin/articles/:id/unpublish': any('articles:U'),
    'DELETE /api/admin/articles/:id': any('articles:D'),
    'GET /api/admin/article-publications/:id': any('articles:R'),
    'PUT /api/admin/article-publications/:id': any('articles:C', 'articles:U'),
    'GET /api/admin/doi': any('articles:C', 'articles:U'),
    'GET /api/admin/sci-briefs': any('sci-brief:R'),
    'GET /api/admin/sci-briefs/:id/document': any('sci-brief:R'),
    'POST /api/admin/sci-briefs': any('sci-brief:C'),
    'PUT /api/admin/sci-briefs/:id': any('sci-brief:U'),
    'POST /api/admin/sci-briefs/:id/document': any('sci-brief:C', 'sci-brief:U'),
    'DELETE /api/admin/sci-briefs/:id': any('sci-brief:D'),
    'GET /api/admin/measures': any('measures:R'),
    'POST /api/admin/measures/:slug/document': any('measures:U'),
    'PUT /api/admin/measures/requests/:id': any('measures:U'),
    'DELETE /api/admin/measures/requests/:id': any('measures:D'),
    'DELETE /api/admin/measures/:slug/document': any('measures:D'),
    'GET /api/admin/publications': any('publications:R'),
    'POST /api/admin/publications/candidates': any('publications:C'),
    'POST /api/admin/publications/researchers': any('publications:C'),
    'PUT /api/admin/publications/researchers/:id': any('publications:U'),
    'POST /api/admin/publications/articles': any('publications:C'),
    'PUT /api/admin/publications/articles/:id': any('publications:U'),
    'PUT /api/admin/publications/settings': any('publications:U'),
    'POST /api/admin/publications/sync': any('publications:U'),
    'POST /api/admin/publications/images': any('publications:U'),
    'GET /api/admin/laboratory': any('laboratory:R'),
    'POST /api/admin/laboratory/projects': any('laboratory:C'),
    'PUT /api/admin/laboratory/projects/:id': any('laboratory:U'),
    'PUT /api/admin/laboratory/ideas/:id': any('laboratory:U'),
    'DELETE /api/admin/laboratory/projects/:id': any('laboratory:D'),
    'DELETE /api/admin/laboratory/messages/:id': any('laboratory:D'),

    'GET /api/admin/bookings': any('bookings:R'),
    'GET /api/admin/bookings/attribution': any('bookings:R'),
    'GET /api/admin/bookings/export.csv': any('bookings:R'),
    'PATCH /api/admin/bookings/:id/status': any('bookings:U'),
    'POST /api/admin/bookings/:id/retry-webhook': any('bookings:U'),
    'GET /api/admin/prayers': any('prayers:R'),
    'PUT /api/admin/prayers/:id/hidden': any('prayers:U'),
    'DELETE /api/admin/prayers/:id': any('prayers:D'),
    'GET /api/admin/ad-tracker': any('ad-tracker:R'),
    'GET /api/admin/ad-tracker/booking': any('ad-tracker:R'),
    'POST /api/admin/ad-tracker/sync': any('ad-tracker:U'),
    'GET /api/admin/traffic': any('traffic:R'),

    'GET /api/admin/qr-codes': any('qr:R'),
    'POST /api/admin/qr-codes': any('qr:C'),
    'PUT /api/admin/qr-codes/:id': any('qr:U'),
    'DELETE /api/admin/qr-codes/:id': any('qr:D'),

    'GET /api/admin/feedback': any('reports:R'),
    'GET /api/admin/update-log': any('updates:R'),
    'GET /api/admin/update-log/files/:fileId': any('updates:R'),
    'GET /api/admin/users': any('users:R')
};

/** Present on the user object while a custom account is handling an allowed request. */
export interface CustomGrant {
    permissions: Permissions;
    /** The action(s) the route asks for. */
    actions: AccessAction[];
}

export const authorizeCustom = (method: string, route: string, params: Record<string, string> | undefined, permissions: Permissions | undefined): CustomGrant | null => {
    const key = `${method.toUpperCase()} ${route.length > 1 ? route.replace(/\/$/, '') : route}`;
    if (!Object.prototype.hasOwnProperty.call(CUSTOM_ROUTE_RULES, key)) return null;
    const entry = CUSTOM_ROUTE_RULES[key]!;
    const granted = permissions ?? {};
    if (entry === 'always') return { permissions: granted, actions: [] };
    const rule = typeof entry === 'function' ? entry(params ?? {}) : entry;
    const needs = 'any' in rule ? rule.any : rule.all;
    const holds = ([moduleId, action]: Need) => hasAccess(granted, moduleId, action);
    const ok = 'any' in rule ? needs.some(holds) : needs.every(holds);
    return ok ? { permissions: granted, actions: [...new Set(needs.map(([, action]) => action))] } : null;
};

type MaybeCustom = { customGrant?: CustomGrant } | null | undefined;

/** False only for a custom account whose ticked boxes do not cover this result's own form. */
export const customMayAccessForm = (user: MaybeCustom, instrument: string): boolean => {
    const grant = user?.customGrant;
    if (!grant) return true;
    return grant.actions.some((action) => hasAccess(grant.permissions, instrument === 'gsc' ? 'gsc' : 'mhcu', action));
};

export const isCustomRequest = (user: unknown): boolean => Boolean((user as MaybeCustom)?.customGrant);

/** For a custom account: is this box ticked? (True for everyone else; their own role checks apply.) */
export const customMay = (user: unknown, moduleId: string, action: AccessAction): boolean => {
    const grant = (user as MaybeCustom)?.customGrant;
    return !grant || hasAccess(grant.permissions, moduleId, action);
};
