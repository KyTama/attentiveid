/** Reads ad spend and link clicks from Meta's Marketing API. It only ever reads, and only asks graph.facebook.com. */
import type { AdSpendDay } from '@attentiveid/shared';

const HOST = 'https://graph.facebook.com';
const MAX_PAGES = 40;

export interface MetaAccess {
    adAccountId: string;
    apiVersion: string;
    token: string;
}

export class MetaError extends Error {}

const ask = async (url: string, token: string, request: typeof fetch): Promise<any> => {
    let response: Response;
    try {
        // The token travels in a header, so it does not end up in address logs.
        response = await request(url, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15_000), redirect: 'error' });
    } catch {
        throw new MetaError('Meta could not be reached.');
    }
    const body: any = await response.json().catch(() => null);
    if (!response.ok || !body) {
        const reason = String(body?.error?.message ?? `HTTP ${response.status}`).split(token).join('…');
        throw new MetaError(`Meta refused: ${reason.slice(0, 200)}`);
    }
    return body;
};

export const readAdAccount = async (access: MetaAccess, request: typeof fetch = fetch) => {
    const body = await ask(`${HOST}/${access.apiVersion}/act_${access.adAccountId}?fields=name,currency,timezone_name`, access.token, request);
    return { name: String(body.name ?? ''), currency: String(body.currency ?? ''), timezone: String(body.timezone_name ?? '') };
};

export const readAdSpend = async (access: MetaAccess, from: string, to: string, request: typeof fetch = fetch): Promise<AdSpendDay[]> => {
    const query = new URLSearchParams({
        level: 'ad',
        fields: 'ad_id,ad_name,campaign_name,spend,inline_link_clicks',
        time_increment: '1',
        time_range: JSON.stringify({ since: from, until: to }),
        limit: '500'
    });
    let url: string | undefined = `${HOST}/${access.apiVersion}/act_${access.adAccountId}/insights?${query}`;
    const rows: AdSpendDay[] = [];
    for (let page = 0; url; page += 1) {
        if (page >= MAX_PAGES) throw new MetaError('Meta sent more pages than expected.');
        const body: any = await ask(url, access.token, request);
        for (const item of body.data ?? []) {
            if (!/^\d{1,30}$/.test(String(item.ad_id)) || !/^\d{4}-\d{2}-\d{2}$/.test(String(item.date_start))) continue;
            rows.push({
                day: item.date_start,
                adId: String(item.ad_id),
                adName: String(item.ad_name ?? '').slice(0, 200),
                campaign: String(item.campaign_name ?? '').slice(0, 150),
                spend: Number(item.spend) || 0,
                clicks: Math.round(Number(item.inline_link_clicks) || 0)
            });
        }
        const next: unknown = body.paging?.next;
        url = typeof next === 'string' && next.startsWith(`${HOST}/`) ? next : undefined;
    }
    return rows;
};
