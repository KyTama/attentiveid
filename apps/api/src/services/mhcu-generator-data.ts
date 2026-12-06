/**
 * The data the MHCU report generator page needs for one client, taken from the result saved on this site.
 * It has the same shape the Google Sheet script used to send, so the generator does not care where it came from.
 */
export interface GeneratorSource {
    code: string;
    createdAt: string;
    waveNo: number | null;
    name: string;
    sex: string | null;
    age: number;
    phone: string;
    email: string;
    lang: string;
    answers: unknown;
}

const asText = (value: unknown): string[] => (Array.isArray(value) ? value.map((item) => (item === null || item === undefined ? '' : String(item))) : []);

export const generatorData = (row: GeneratorSource) => {
    const answers = (row.answers && typeof row.answers === 'object' ? row.answers : {}) as Record<string, unknown>;
    const raw = { cc: asText(answers.cc), wb: asText(answers.wb), hb: asText(answers.hb), ati: asText(answers.ati) };
    return {
        ok: true,
        kode: row.code,
        ts: new Date(row.createdAt).toISOString(),
        wave: row.waveNo ?? 1,
        nama: row.name,
        gender: row.sex ?? '',
        usia: row.age,
        wa: row.phone,
        email: row.email,
        bahasa: row.lang === 'en' ? 'en' : 'id',
        jawabanAda: raw.cc.length + raw.wb.length + raw.hb.length + raw.ati.length > 0,
        S: null,
        raw
    };
};
