import { MEASURE_LINK_DAYS } from '@attentiveid/shared'
import { esc, shell, type BuiltMail } from './mhcu-payment-emails'

const origin = (value?: string) => (value || 'https://attentiveid.com').replace(/\/$/, '')

const paragraphs = (items: string[]) => items.map((text) => `<p style="margin:0 0 12px 0">${text}</p>`).join('')

const button = (link: string, label: string) =>
  `<p style="margin:0 0 16px 0"><a href="${esc(link)}" style="display:inline-block;background:#142B51;color:#FFFFFF;text-decoration:none;font-weight:bold;font-size:13.5px;padding:11px 20px">${esc(label)}</a></p>`

const FOOTER = {
  id: 'Attentive | contact@attentiveid.com | attentiveid.com<br>Anda menerima email ini karena alamat ini diisi pada formulir kami. Jika itu bukan Anda, abaikan saja.',
  en: 'Attentive | contact@attentiveid.com | attentiveid.com<br>You get this e-mail because this address was entered on our form. If that was not you, you can ignore it.',
}
const STAFF_FOOTER = 'Email ini berisi data pribadi untuk staf saja. Jangan diteruskan.'

/**
 * To staff: someone asks for a scale. It only links to the portal, where approving needs a sign-in:
 * mail scanners open links, so there is no approve link in the e-mail.
 */
export const buildMeasureStaffEmail = (input: { name: string; email: string; institution: string; purpose: string; code: string; title: string; siteOrigin?: string }): BuiltMail => {
  const link = `${origin(input.siteOrigin)}/dashboard/measures`
  const rows: Array<[string, string]> = [['Alat ukur', input.title], ['Kode', input.code], ['Nama', input.name], ['Email', input.email], ['Institusi', input.institution], ['Tujuan', input.purpose]]
  const inner = `${paragraphs(rows.map(([label, value]) => `<b>${label}:</b> ${esc(value)}`))}${button(link, 'Setujui atau tolak di dasbor')}`
  return {
    subject: `[Alat ukur] Permintaan baru ${input.code} · ${input.name}`.slice(0, 200),
    html: shell(origin(input.siteOrigin), 'UNTUK STAF', inner, STAFF_FOOTER),
    text: [...rows.map(([label, value]) => `${label}: ${value}`), '', `Setujui atau tolak di dasbor: ${link}`, '', STAFF_FOOTER].join('\n'),
  }
}

/** To the requester after approval. The token sits after "#", so it is never sent to a server or kept in a web log. */
export const buildMeasureApprovedEmail = (input: { name: string; title: string; token: string; lang: 'id' | 'en'; siteOrigin?: string }): BuiltMail => {
  const site = origin(input.siteOrigin)
  const link = `${site}/alat-ukur/unduh#${input.token}`
  const copy =
    input.lang === 'en'
      ? {
          subject: 'Your request is approved: download link',
          hello: `Hello ${input.name},`,
          body: `Your request for the ${input.title} has been approved.`,
          rule: `The link works for one download only and expires in ${MEASURE_LINK_DAYS} days. The file carries your name and e-mail. To get it again, send a new request.`,
          button: 'Open the download page',
        }
      : {
          subject: 'Permintaan Anda disetujui: tautan unduh',
          hello: `Halo ${input.name},`,
          body: `Permintaan Anda untuk ${input.title} telah disetujui.`,
          rule: `Tautan hanya bisa dipakai untuk satu kali unduh dan berlaku ${MEASURE_LINK_DAYS} hari. Berkas diberi tanda nama dan email Anda. Untuk mengunduh lagi, kirim permintaan baru.`,
          button: 'Buka halaman unduh',
        }
  return {
    subject: copy.subject,
    html: shell(site, 'ALAT UKUR', `${paragraphs([esc(copy.hello), esc(copy.body), esc(copy.rule)])}${button(link, copy.button)}`, FOOTER[input.lang]),
    text: [copy.hello, '', copy.body, copy.rule, '', link].join('\n'),
  }
}

export const buildMeasureRejectedEmail = (input: { name: string; title: string; lang: 'id' | 'en'; siteOrigin?: string }): BuiltMail => {
  const site = origin(input.siteOrigin)
  const copy =
    input.lang === 'en'
      ? { subject: 'About your request', hello: `Hello ${input.name},`, body: `We cannot approve your request for the ${input.title}. Reply to this e-mail if you have questions.` }
      : { subject: 'Tentang permintaan Anda', hello: `Halo ${input.name},`, body: `Permintaan Anda untuk ${input.title} belum dapat kami setujui. Balas email ini bila ada pertanyaan.` }
  return {
    subject: copy.subject,
    html: shell(site, 'ALAT UKUR', paragraphs([esc(copy.hello), esc(copy.body)]), FOOTER[input.lang]),
    text: [copy.hello, '', copy.body].join('\n'),
  }
}
