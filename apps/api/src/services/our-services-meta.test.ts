import { describe, expect, test } from 'bun:test';
import { createServiceMetaReader, readServiceMeta } from './our-services-meta';

const page = '<html><head><meta property="og:title" content="Konseling Couple &amp; Keluarga"><meta property="og:description" content="Untuk pasangan"><meta property="og:image" content="/img/couple.jpg"></head></html>';

describe('catalog service previews', () => {
    test('reads the title, description and picture of a service page', () => {
        expect(readServiceMeta(page)).toEqual({ title: 'Konseling Couple & Keluarga', description: 'Untuk pasangan', imageUrl: 'https://ourservices.attentiveid.com/img/couple.jpg' });
        expect(readServiceMeta('<html></html>')).toBeNull();
    });

    test('asks only the catalog with a plain slug, remembers the answer, and keeps "unknown" apart from "no such page"', async () => {
        const asked: string[] = [];
        let status = 200;
        const reader = createServiceMetaReader((async (url: string) => { asked.push(url); return new Response(status === 200 ? page : '', { status }); }) as never);
        expect(await reader('../admin')).toBeNull();
        expect(await reader('a.b')).toBeNull();
        expect((await reader('couple-counseling'))?.title).toBe('Konseling Couple & Keluarga');
        await reader('couple-counseling');
        expect(asked).toEqual(['https://ourservices.attentiveid.com/couple-counseling']);
        status = 404;
        expect(await reader('nope')).toBeNull();
        status = 502;
        expect(await reader('later')).toBeUndefined();
    });
});
