/**
 * Tells the team by e-mail that a booking came in from the site. It carries what is needed to call the person back and
 * nothing about why they come: the concern and their note stay in the portal.
 */
import type { Mailer } from './mailer';

export interface BookingNoticeData {
    bookingCode: string;
    totalRate?: number | null;
    name: string;
    whatsapp: string;
    email: string;
    consultationMode: string;
    location?: string | null;
    selectedPsychologistName?: string | null;
    scheduleOption1: string;
    scheduleOption2?: string | null;
    scheduleOption3?: string | null;
}

const escape = (value: string) => value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
// A typed value must not start a new line (and so a new header) in the plain text or the subject.
const oneLine = (value: string) => value.replace(/[\r\n]+/g, ' ').trim();

export const bookingNotice = (data: BookingNoticeData, to: string, portal = 'https://attentiveid.com/dashboard/bookings') => {
    const rows: Array<[string, string]> = [
        ['Kode booking', data.bookingCode],
        ['Nama', data.name],
        ['WhatsApp', data.whatsapp],
        ['E-mail', data.email],
        ['Sesi', data.consultationMode === 'offline' ? `Tatap muka${data.location ? ` (${data.location})` : ''}` : 'Online'],
        ['Psikolog', data.selectedPsychologistName || 'Belum dipilih'],
        ['Jadwal pilihan', [data.scheduleOption1, data.scheduleOption2, data.scheduleOption3].filter(Boolean).join(' / ')],
        ...(data.totalRate ? [['Perkiraan biaya', `Rp${Math.round(data.totalRate).toLocaleString('id-ID')}`] as [string, string]] : [])
    ];
    const clean = rows.map(([label, value]) => [label, oneLine(String(value))] as const);
    return {
        to,
        replyTo: data.email,
        subject: `Booking baru ${oneLine(data.bookingCode)}`,
        text: `${clean.map(([label, value]) => `${label}: ${value}`).join('\n')}\n\nRincian lengkap di portal: ${portal}`,
        html: `<p>Ada booking baru dari attentiveid.com.</p><table cellpadding="4">${clean.map(([label, value]) => `<tr><td><b>${label}</b></td><td>${escape(value)}</td></tr>`).join('')}</table><p><a href="${portal}">Buka di portal</a> untuk rincian lengkap.</p>`
    };
};

/** Sends the notice to every address listed. A mail problem is logged and never fails the booking itself. */
export const createBookingNotifier = (mailer: Mailer | undefined, recipients: () => Promise<string>) => async (data: BookingNoticeData): Promise<void> => {
    try {
        if (!mailer?.isConfigured) return;
        for (const to of (await recipients()).split(',').map((item) => item.trim()).filter(Boolean)) {
            await mailer.send(bookingNotice(data, to));
        }
    } catch (error) {
        console.error('[booking-notice] not sent:', error instanceof Error ? error.name : 'error');
    }
};
