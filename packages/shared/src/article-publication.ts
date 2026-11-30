/** Publication details of a scientific article, shown like a Google Scholar entry. */
export interface ArticlePublication {
  authors: string[]
  /** As written: "2020/6/6", "2020" ... */
  publicationDate: string
  journal: string
  volume: string
  issue: string
  pages: string
  doi: string
  /** Times cited, when known. */
  citedBy: number | null
}

export const EMPTY_PUBLICATION: ArticlePublication = { authors: [], publicationDate: '', journal: '', volume: '', issue: '', pages: '', doi: '', citedBy: null }

export const DOI_PATTERN = /^10\.\d{4,9}\/[-._;()/:A-Za-z0-9]{1,200}$/

/** "https://doi.org/10.x/y", "doi: 10.x/y" or the bare DOI; empty when it is not a DOI. */
export const normalizeDoi = (value: string): string => {
  const doi = value.trim().replace(/^doi:\s*/i, '').replace(/^https?:\/\/(dx\.)?doi\.org\//i, '').replace(/[.,;]$/, '')
  return DOI_PATTERN.test(doi) ? doi : ''
}

const text = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '')

export const readPublication = (input: unknown): ArticlePublication => {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
  const cited = Number(raw.citedBy)
  return {
    authors: (Array.isArray(raw.authors) ? raw.authors : []).map((author) => text(author, 120)).filter(Boolean).slice(0, 40),
    publicationDate: text(raw.publicationDate, 20),
    journal: text(raw.journal, 200),
    volume: text(raw.volume, 20),
    issue: text(raw.issue, 20),
    pages: text(raw.pages, 30),
    doi: normalizeDoi(text(raw.doi, 260)),
    citedBy: raw.citedBy === null || raw.citedBy === '' || raw.citedBy === undefined || !Number.isInteger(cited) || cited < 0 ? null : Math.min(cited, 1_000_000),
  }
}

export const hasPublication = (publication: ArticlePublication) =>
  publication.authors.length > 0 || Boolean(publication.journal || publication.doi || publication.publicationDate)

/**
 * Reads a pasted APA 7 journal citation:
 * Author, A. A., & Author, B. (2020). Title. Journal Name, 18(2), 179-195. https://doi.org/10...
 * Returns null when it does not look like one.
 */
export const parseApaCitation = (citation: string): { title: string; publication: ArticlePublication } | null => {
  const line = citation.replace(/\s+/g, ' ').trim()
  const match = line.match(/^(.+?) \((\d{4})[a-z]?(?:, [^)]*)?\)\. (.+?[.?!]) ([^,]+), (\d+)(?:\s?\(([^)]+)\))?(?:, (?:Article )?([A-Za-z]?\d+(?:\s?[-–]\s?[A-Za-z]?\d+)?))?\.?(?:\s+((?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s?)?10\.\S+))?\s*$/i)
  if (!match) return null
  const [, authorsPart, year, title, journal, volume, issue, pages, doi] = match
  // "Surname, A. B., & Other, C." — every author ends with initials.
  const authors = (authorsPart!.match(/[^,&][^,]*,\s*(?:\p{Lu}\.[\s-]*)+/gu) ?? [authorsPart!]).map((author) => author.trim().replace(/^&\s*/, ''))
  return {
    title: title!.replace(/\.$/, '').trim(),
    publication: {
      ...EMPTY_PUBLICATION,
      authors,
      publicationDate: year!,
      journal: journal!.trim(),
      volume: volume!,
      issue: issue ?? '',
      pages: (pages ?? '').replace(/\s/g, ''),
      doi: normalizeDoi(doi ?? ''),
    },
  }
}

export const ARTICLE_REQUEST_KINDS = ['scale', 'article', 'supplement'] as const
export type ArticleRequestKind = typeof ARTICLE_REQUEST_KINDS[number]
export const ARTICLE_REQUEST_LABELS: Record<ArticleRequestKind, { id: string; en: string }> = {
  scale: { id: 'Izin memakai skala atau kuesioner', en: 'Permission to use a scale or questionnaire' },
  article: { id: 'Artikel lengkap', en: 'The full article' },
  supplement: { id: 'Materi pendukung', en: 'Supplementary material' },
}
