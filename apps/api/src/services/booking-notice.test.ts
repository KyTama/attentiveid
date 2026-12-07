import { describe, expect, it } from 'bun:test';
import { bookingNotice, createBookingNotifier } from './booking-notice';
import type { Mailer, MailMessage } from './mailer';

const booking = {
    bookingCode: 'ATT-1', totalRate: 548000, name: 'Budi <b>\nBcc: x@y.z', whatsapp: '+62812', email: 'budi@example.test',
    consultationMode: 'offline', location: 'BSD', scheduleOption1: 'Senin 10.00',
    // What the person wrote about themselves must never travel by e-mail.
    concernNote: 'rahasia sekali', concernCategory: 'kecemasan'
};

describe('staff notice of a new booking', () => {
    it('carries the contact details safely and nothing about the concern', () => {
        const mail = bookingNotice(booking, 'team@example.test');
        expect(mail).toMatchObject({ to: 'team@example.test', replyTo: 'budi@example.test', subject: 'Booking baru ATT-1' });
        expect(mail.html).toContain('Budi &lt;b&gt; Bcc: x@y.z');
        expect(mail.text).not.toContain('\nBcc:');
        expect(mail.text).toContain('Rp548.000');
        expect(`${mail.text}${mail.html}`).not.toContain('rahasia');
        expect(`${mail.text}${mail.html}`).not.toContain('kecemasan');
    });

    it('sends to each address, and a failing or unset mailer never throws', async () => {
        const sent: MailMessage[] = [];
        const mailer = { isConfigured: true, send: async (m: MailMessage) => { sent.push(m); } } as Mailer;
        await createBookingNotifier(mailer, async () => 'a@example.test, b@example.test')(booking);
        expect(sent.map((m) => m.to)).toEqual(['a@example.test', 'b@example.test']);
        await createBookingNotifier(mailer, async () => '')(booking);
        expect(sent).toHaveLength(2);
        await createBookingNotifier({ isConfigured: true, send: async () => { throw new Error('down'); } } as Mailer, async () => 'a@example.test')(booking);
        await createBookingNotifier(undefined, async () => 'a@example.test')(booking);
    });
});
