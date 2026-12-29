/**
 * Research publications on /laboratory. Every researcher and article keeps two layers: what the sync (or the first
 * import) holds, and what an admin typed. `source` says which one the site shows, so a sync never destroys an edit.
 */

export type PublicationSource = 'sync' | 'edit'

export interface ResearcherFields {
  name: string
  affiliation: string
  interests: string
  citations: number
  hIndex: number
  i10: number
  contactEmail: string
  scholarUrl: string
}

export interface ArticleFields {
  title: string
  /** Names separated by commas. */
  authors: string
  year: number
  venue: string
  abstract: string
  doi: string
  citations: number
  /** Empty = a Google Scholar title search. */
  scholarUrl: string
}

export interface Layered<F> {
  synced: F
  edits: Partial<F>
  source: PublicationSource
}

export const effectiveFields = <F extends object>(record: Layered<F>): F =>
  record.source === 'edit' ? { ...record.synced, ...record.edits } : record.synced

/** Saving from the dashboard: only the differences are kept. Choosing "sync" hides the edits without deleting them. */
export const applyDashboardEdit = <F extends object>(record: Layered<F>, source: PublicationSource, input: Partial<F>): Layered<F> => {
  if (source !== 'edit') return { ...record, source }
  const edits: Partial<F> = { ...record.edits }
  for (const key of Object.keys(input) as (keyof F)[]) {
    if (input[key] === undefined) continue
    if (input[key] === record.synced[key]) delete edits[key]
    else edits[key] = input[key]
  }
  return { ...record, source, edits }
}

/**
 * What a sync may change. Registries are noisier and count fewer citations than what is already on the page, so a sync
 * only fills empty text and raises numbers.
 */
export const mergeSynced = <F extends object>(current: F, incoming: Partial<F>): F => {
  const next = { ...current } as Record<string, unknown>
  for (const [key, value] of Object.entries(incoming)) {
    const old = next[key]
    if (key === 'year') next[key] = old || value || 0
    else if (typeof value === 'number') next[key] = Math.max(typeof old === 'number' ? old : 0, value)
    else if (!old && value) next[key] = value
  }
  return next as F
}

export const titleKey = (title: string) => title.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '')

export const publicationSlug = (title: string) =>
  title.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70).replace(/-+$/, '') || 'artikel'

export const scholarSearchUrl = (title: string) => `https://scholar.google.com/scholar?q=${encodeURIComponent(title)}`

export const splitAuthors = (authors: string) => authors.split(',').map((name) => name.trim()).filter(Boolean)

export interface PublicationPageText {
  eyebrow: string
  title: string
  search: string
  unit: string
  researchers: string
  related: string
  read: string
  scholar: string
  cite: string
  contact: string
}

export const DEFAULT_PUBLICATION_TEXT: Record<'id' | 'en', PublicationPageText> = {
  id: { eyebrow: 'Riset Attentive', title: 'Publikasi ilmiah', search: 'Judul, penulis, atau tahun', unit: 'publikasi', researchers: 'Peneliti Attentive', related: 'Publikasi lain', read: 'Baca artikel', scholar: 'Google Scholar', cite: 'Salin sitasi', contact: 'Hubungi peneliti' },
  en: { eyebrow: 'Attentive research', title: 'Scientific publications', search: 'Title, author, or year', unit: 'publications', researchers: 'Attentive researchers', related: 'More publications', read: 'Read article', scholar: 'Google Scholar', cite: 'Copy citation', contact: 'Contact the researcher' },
}

export const AUTO_SYNC_CHOICES = ['daily', 'weekly', 'monthly', 'off'] as const
export type AutoSync = (typeof AUTO_SYNC_CHOICES)[number]

export interface PublicationSettings {
  text: Record<'id' | 'en', PublicationPageText>
  /** Header photos behind the title, up to four. */
  hero: string[]
  autoSync: AutoSync
}

export const DEFAULT_PUBLICATION_SETTINGS: PublicationSettings = {
  text: DEFAULT_PUBLICATION_TEXT,
  hero: ['/images/figma/consultation-hero.webp', '/images/locations/jakarta.webp', '/images/hero-v3/slide-01-counseling.jpg', '/images/locations/bsd.webp'],
  autoSync: 'weekly',
}

export interface PublicResearcher extends ResearcherFields {
  id: string
  photoUrl: string
}

export interface PublicationCard {
  slug: string
  title: string
  authors: string
  year: number
  researcherIds: string[]
}

export interface PublicArticle extends ArticleFields {
  slug: string
  researcherIds: string[]
  /** Null when there is no DOI or doi.org does not know it. */
  doiUrl: string | null
}

export interface AdminResearcher extends Layered<ResearcherFields> {
  id: string
  openalexId: string
  photoUrl: string
  archived: boolean
  syncedAt: string | null
  syncError: string
}

export interface AdminArticle extends Layered<ArticleFields> {
  id: string
  slug: string
  openalexId: string
  researcherIds: string[]
  /** Hand-picked related articles (ids); empty = chosen automatically. */
  related: string[]
  archived: boolean
  /** Found by a sync and not yet approved, so not on the site. */
  pending: boolean
  doiOk: boolean
  syncedAt: string | null
}

export const missingDetails = (fields: ArticleFields) => [!fields.abstract && 'abstract', !fields.doi && 'doi'].filter(Boolean) as ('abstract' | 'doi')[]

const COMMON = new Set(['the', 'and', 'of', 'in', 'on', 'a', 'an', 'to', 'for', 'with', 'among', 'during', 'study', 'between', 'dan', 'yang', 'di', 'ke', 'pada', 'dari', 'untuk', 'versi', 'indonesia', 'indonesian'])
const topicWords = (title: string) => new Set(title.toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length > 2 && !COMMON.has(word)))

/**
 * "More publications": 3 points per shared title word, 2 per shared co-author who is not one of our researchers,
 * 1 for the same researcher; ties go to the newer, then the more cited.
 */
export const relatedScore = (
  from: { title: string; authors: string; researcherIds: string[] },
  to: { title: string; authors: string; researcherIds: string[] },
  ownNames: string[],
) => {
  const words = topicWords(from.title)
  const own = new Set(ownNames.map((name) => name.toLowerCase().split(' ').pop()))
  const mine = new Set(splitAuthors(from.authors).map((name) => name.toLowerCase()))
  const sharedWords = [...topicWords(to.title)].filter((word) => words.has(word)).length
  const sharedAuthors = splitAuthors(to.authors).filter((name) => mine.has(name.toLowerCase()) && !own.has(name.toLowerCase().split(' ').pop())).length
  return sharedWords * 3 + sharedAuthors * 2 + (to.researcherIds.some((id) => from.researcherIds.includes(id)) ? 1 : 0)
}

/** "HH Arifin" or "Haykal Hafizul Arifin" to surname and initials. */
const nameParts = (name: string) => {
  const words = name.replace(/\./g, '').split(/\s+/).filter(Boolean)
  const last = words.pop() ?? ''
  const initials = words.flatMap((word) => (word === word.toUpperCase() && word.length <= 4 ? word.split('') : [word[0]!]))
  return { last, initials }
}

export const CITATION_STYLES = ['APA 7', 'MLA 9', 'Chicago', 'Harvard', 'IEEE', 'BibTeX'] as const
export type CitationStyle = (typeof CITATION_STYLES)[number]

export const formatCitation = (article: ArticleFields, style: CitationStyle): string => {
  const names = splitAuthors(article.authors).filter((name) => !/^et al\.?$/i.test(name)).map(nameParts)
  const more = /et al\.?/i.test(article.authors)
  const year = article.year || 'n.d.'
  const doi = article.doi ? `https://doi.org/${article.doi}` : ''
  const venue = article.venue
  const tail = (parts: string[]) => parts.filter(Boolean).join(' ')
  const sentence = (text: string) => (text ? `${text.replace(/\.$/, '')}.` : '')
  const apa = names.map((n) => `${n.last}${n.initials.length ? `, ${n.initials.map((i) => `${i}.`).join(' ')}` : ''}`)
  const apaList = more ? `${apa.join(', ')}, et al.` : apa.length > 1 ? `${apa.slice(0, -1).join(', ')}, & ${apa.at(-1)}` : apa[0] ?? ''
  const full = names.map((n, index) => (index === 0 ? `${n.last}, ${n.initials.join('. ')}`.replace(/, $/, '') : `${n.initials.join('. ')}${n.initials.length ? '. ' : ''}${n.last}`))
  const mlaList = names.length > 2 || more ? `${full[0]}, et al` : full.join(', and ')
  if (style === 'APA 7') return tail([apaList, `(${year}).`, sentence(article.title), sentence(venue), doi])
  if (style === 'MLA 9') return tail([sentence(mlaList), `"${article.title}."`, venue ? `${venue},` : '', `${year}${doi ? `, ${doi}` : ''}.`])
  if (style === 'Chicago') return tail([sentence(more ? `${full.join(', ')}, et al` : full.join(', ')), `${year}.`, `"${article.title}."`, sentence(venue), doi])
  if (style === 'Harvard') return tail([apaList, `(${year})`, `'${article.title}',`, sentence(venue), doi])
  if (style === 'IEEE') {
    const ieee = names.map((n) => `${n.initials.map((i) => `${i}.`).join(' ')} ${n.last}`.trim()).join(', ')
    return tail([`${ieee}${more ? ' et al.' : ''},`, `"${article.title},"`, venue ? `${venue},` : '', `${year}.`, article.doi ? `doi: ${article.doi}.` : ''])
  }
  const key = `${(names[0]?.last ?? 'anon').toLowerCase()}${article.year || ''}`
  return [`@article{${key},`, `  title = {${article.title}},`, `  author = {${names.map((n) => `${n.last}, ${n.initials.join(' ')}`).join(' and ')}${more ? ' and others' : ''}},`, venue ? `  journal = {${venue}},` : '', `  year = {${article.year || ''}},`, article.doi ? `  doi = {${article.doi}},` : '', '}'].filter(Boolean).join('\n')
}
