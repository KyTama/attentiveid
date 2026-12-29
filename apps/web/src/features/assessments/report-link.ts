export type ReportLink = { demo: true } | { demo?: false; kode: string; key: string }

/** Takes the client code and key out of a "Buat laporan" link (any address that carries them), or null. */
export const readReportLink = (text: string): ReportLink | null => {
  const query = text.slice(text.indexOf('?') + 1).split('#')[0]
  const params = new URLSearchParams(text.includes('?') ? query : '')
  const kode = (params.get('kode') ?? '').trim()
  const key = (params.get('k') ?? '').trim()
  return kode && key ? { kode, key } : null
}

/** Always this site's own copy of the generator, whatever address was pasted. */
export const reportAddress = (link: ReportLink, lang: 'id' | 'en'): string => {
  const params = new URLSearchParams(link.demo ? { demo: '1', lang } : { kode: link.kode, k: link.key, lang })
  return `/assessments-static/mhcu-laporan.html?${params}`
}
