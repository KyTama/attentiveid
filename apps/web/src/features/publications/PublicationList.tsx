import { useEffect, useState, type FormEvent } from 'react'
import { Search } from 'lucide-react'
import { DEFAULT_PUBLICATION_SETTINGS, type PublicationCard, type PublicationPageText, type PublicResearcher } from '@attentiveid/shared'
import { PublicationCards } from './parts'

interface Data {
  text: Record<'id' | 'en', PublicationPageText>
  hero: string[]
  researchers: PublicResearcher[]
  items: PublicationCard[]
}

const FIRST = 10

/** The top of /laboratory: header photos, search, and one card per publication. */
export function PublicationList({ locale }: { locale: 'id' | 'en' }) {
  const [data, setData] = useState<Data | null>(null)
  const [query, setQuery] = useState('')
  const [all, setAll] = useState(false)

  useEffect(() => {
    fetch('/api/content/publications')
      .then((response) => (response.ok ? response.json() : null))
      .then((json) => { if (Array.isArray(json?.items)) setData(json) })
      .catch(() => undefined)
  }, [])

  const text = (data?.text ?? DEFAULT_PUBLICATION_SETTINGS.text)[locale]
  const hero = data?.hero ?? DEFAULT_PUBLICATION_SETTINGS.hero
  const names = new Map(data?.researchers.map((r) => [r.id, r.name]))
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const found = (data?.items ?? []).filter((item) => {
    const hay = `${item.title} ${item.authors} ${item.year} ${item.researcherIds.map((id) => names.get(id)).join(' ')}`.toLowerCase()
    return words.every((word) => hay.includes(word))
  })
  const shown = all || words.length ? found : found.slice(0, FIRST)
  const submit = (event: FormEvent) => {
    event.preventDefault()
    document.getElementById('publications')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className="pub">
      <section className="pub-hero">
        {hero.map((src) => <img alt="" key={src} src={src} />)}
        <div className="pub-glass">
          <div className="pub-eyebrow">{text.eyebrow}</div>
          <h1 className="outline-none" data-route-heading tabIndex={-1}>{text.title}</h1>
          <form className="pub-search" onSubmit={submit} role="search">
            <input aria-label={locale === 'id' ? 'Cari publikasi' : 'Search publications'} onChange={(e) => setQuery(e.target.value)} placeholder={text.search} type="search" value={query} />
            <button aria-label={locale === 'id' ? 'Cari' : 'Search'} type="submit"><Search aria-hidden="true" /></button>
          </form>
        </div>
      </section>
      {data && data.items.length > 0 && (
        <section className="pub-w pub-results" id="publications">
          <h2>{found.length} {text.unit}</h2>
          <div className="pub-list">
            <PublicationCards items={shown} />
            {shown.length < found.length && <button className="pub-more" onClick={() => setAll(true)} type="button">{locale === 'id' ? `Tampilkan semua (${found.length})` : `Show all (${found.length})`}</button>}
          </div>
        </section>
      )}
    </div>
  )
}
