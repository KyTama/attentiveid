import { describe, expect, it } from 'bun:test';
import { generatorData } from './mhcu-generator-data';

const row = { code: 'AT-MHCU-2026-115', createdAt: '2026-11-25T04:02:00Z', waveNo: null, name: 'Peserta', sex: null, age: 30, phone: '0812', email: 'p@example.test', lang: 'en', answers: { cc: [0, 4, null], wb: [3], hb: [], ati: [1] } };

describe('generator data', () => {
    it('gives the shape the generator reads, answers as text, and a first check-up when none is recorded', () => {
        expect(generatorData(row)).toEqual({
            ok: true, kode: 'AT-MHCU-2026-115', ts: '2026-11-25T04:02:00.000Z', wave: 1, nama: 'Peserta', gender: '', usia: 30, wa: '0812',
            email: 'p@example.test', bahasa: 'en', jawabanAda: true, S: null, raw: { cc: ['0', '4', ''], wb: ['3'], hb: [], ati: ['1'] }
        });
    });

    it('survives answers that are missing or damaged', () => {
        expect(generatorData({ ...row, answers: null }).jawabanAda).toBe(false);
        expect(generatorData({ ...row, answers: { cc: 'x' } }).raw.cc).toEqual([]);
    });
});
