import { describe, expect, it } from 'bun:test';
import { defaultSettings, mergeSettings, validateSettings } from './mhcu-settings';

describe('default psychologist of the report generator', () => {
    const base = defaultSettings('a@example.test');
    const id = '0b7e9f3a-1c2d-4e5f-8a9b-0c1d2e3f4a5b';

    it('is optional: old settings without it stay as they were', () => {
        const result = validateSettings(base);
        expect(result.ok && 'reportPsychologistId' in result.value).toBe(false);
        expect('reportPsychologistId' in mergeSettings({ alertLevel: 3 })).toBe(false);
    });

    it('keeps a real id, treats an empty one as none, and refuses anything else', () => {
        expect(validateSettings({ ...base, reportPsychologistId: id })).toMatchObject({ ok: true, value: { reportPsychologistId: id } });
        const cleared = validateSettings({ ...base, reportPsychologistId: '' });
        expect(cleared.ok && 'reportPsychologistId' in cleared.value).toBe(false);
        expect(validateSettings({ ...base, reportPsychologistId: 'someone' }).ok).toBe(false);
        expect(validateSettings({ ...base, reportPsychologistId: 5 }).ok).toBe(false);
    });
});
