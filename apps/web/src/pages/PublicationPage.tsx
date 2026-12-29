import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, BookOpen, ChevronDown, Copy, GraduationCap } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router-dom'
import { CITATION_STYLES, formatCitation, type CitationStyle, type PublicArticle, type PublicationCard, type PublicationPageText, type PublicResearcher } from '@attentiveid/shared'
import { SiteFooter } from '@/components/landing/SiteFooter'
import { SiteHeader } from '@/components/landing/SiteHeader'
import { PublicationCards, ResearcherCard } from '@/features/publications/parts'

interface Data {
  text: Record<'id' | 'en', PublicationPageText>
  article: PublicArticle
  researchers: PublicResearcher[]
  related: PublicationCard[]
}

function CiteMenu({ article, label }: { article: PublicArticle; label: string }) {
  const [open, setOpen] = useState(false)
  const [style, setStyle] = useState<CitationStyle | null>(null)
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent ? event.key === 'Escape' : !root.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', close)
    }
  }, [open])

  return (
    <div className="pub-citewrap" ref={root}>
      <button aria-expanded={open} className="pub-btn" onClick={() => setOpen((value) => !value)} type="button">
        <span className="pub-ic"><Copy aria-hidden="true" /></span>{label}<ChevronDown aria-hidden="true" className="pub-chev" />
      </button>
      {open && (
        <div className="pub-menu">
          {CITATION_STYLES.map((name) => (
            <button aria-pressed={style === name} key={name} onClick={() => { setStyle(name); void navigator.clipboard?.writeText(formatCitation(article, name)).catch(() => undefined) }} type="button">{name}</button>
          ))}
          {style && <output>{formatCitation(article, style)}</output>}
        </div>
      )}
    </div>
  )
}

/** /laboratory/publications/:slug */
export function PublicationPage() {
  const { slug = '' } = useParams()
  const { i18n } = useTranslation()
  const locale = (i18n.language || 'id').startsWith('en') ? 'en' : 'id'
  const t = (id: string, en: string) => (locale === 'id' ? id : en)
  const [state, setState] = useState<{ slug: string; data: Data | null }>({ slug: '', data: null })

  useEffect(() => {
    let current = true
    window.scrollTo?.(0, 0)
    fetch(`/api/content/publications/${encodeURIComponent(slug)}`)
      .then((response) => (response.ok ? response.json() : null))
      .catch(() => null)
      .then((json) => { if (current) setState({ slug, data: json?.article ? json : null }) })
    return () => { current = false }
  }, [slug])

  const data = state.slug === slug ? state.data : null
  const article = data?.article
  const text = data?.text[locale]

  useEffect(() => {
    if (!article) return
    const previous = document.title
    document.title = `${article.title} — Attentive.id`
    return () => { document.title = previous }
  }, [article])

  return (
    <div className="min-h-screen bg-white">
      <SiteHeader />
      <main className="pub pub-w [overflow-wrap:anywhere]">
        {state.slug !== slug && <p className="py-16 text-center text-sm">{t('Memuat...', 'Loading...')}</p>}
        {state.slug === slug && !data && (
          <p className="py-16 text-center text-sm">{t('Publikasi tidak ditemukan.', 'Publication not found.')} <Link className="font-bold underline" to="/laboratory">{t('Kembali ke publikasi', 'Back to publications')}</Link></p>
        )}
        {article && text && data && (
          <>
            <div className="pub-art">
              <article>
                <Link className="pub-back" to="/laboratory"><ArrowLeft aria-hidden="true" /><span>{t('Kembali ke publikasi', 'Back to publications')}</span></Link>
                <h1 className="outline-none" data-route-heading tabIndex={-1}>{article.title}</h1>
                <div className="pub-cite">
                  <p>{article.authors}{article.year ? <span className="pub-year">({article.year})</span> : null}</p>
                  {article.venue && <p><i>{article.venue}</i></p>}
                  {article.citations > 0 && <p className="pub-count">{t(`Dikutip ${article.citations} kali`, `Cited ${article.citations} times`)}</p>}
                </div>
                <div className="pub-abstract">
                  {article.abstract || <a href={article.scholarUrl} rel="noopener noreferrer" target="_blank">{t('Baca abstrak di Google Scholar ↗', 'Read the abstract on Google Scholar ↗')}</a>}
                </div>
              </article>
              <aside className="pub-aside">
                {data.researchers.length > 0 && <p className="pub-eyebrow">{text.researchers}</p>}
                {data.researchers.map((researcher) => <ResearcherCard isEn={locale === 'en'} key={researcher.id} researcher={researcher} text={text} />)}
                <div className="pub-actions">
                  {article.doiUrl && <a className="pub-btn pub-btn-navy" href={article.doiUrl} rel="noopener noreferrer" target="_blank"><span className="pub-ic"><BookOpen aria-hidden="true" /></span>{text.read}</a>}
                  <a className={`pub-btn ${article.doiUrl ? '' : 'pub-btn-navy'}`} href={article.scholarUrl} rel="noopener noreferrer" target="_blank"><span className="pub-ic"><GraduationCap aria-hidden="true" /></span>{text.scholar}</a>
                  <CiteMenu article={article} key={article.slug} label={text.cite} />
                </div>
              </aside>
            </div>
            {data.related.length > 0 && (
              <section className="pub-related">
                <h2>{text.related}</h2>
                <div className="pub-list"><PublicationCards items={data.related} /></div>
              </section>
            )}
          </>
        )}
      </main>
      <SiteFooter />
    </div>
  )
}
