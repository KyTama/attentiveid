import { useEffect } from 'react'
import { ArrowRight, ArrowUpRight, Mail } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { PublicationCard, PublicationPageText, PublicResearcher } from '@attentiveid/shared'
import './publications.css'

export function PublicationCards({ items }: { items: PublicationCard[] }) {
  useScrollHighlight(items)
  return (
    <>
      {items.map((item) => (
        <Link className="pub-card" key={item.slug} to={`/laboratory/publications/${item.slug}`}>
          <span className="pub-card-body">
            <h3>{item.title}</h3>
            <span className="pub-who">{item.authors}{item.year ? <span className="pub-year">({item.year})</span> : null}</span>
          </span>
          <span aria-hidden="true" className="pub-go"><ArrowRight /></span>
        </Link>
      ))}
    </>
  )
}

/** On phones: exactly one card, the one crossing 2/5 of the screen, is lit; none before the page is scrolled. */
function useScrollHighlight(items: unknown) {
  useEffect(() => {
    let frame = 0
    const light = () => {
      frame = 0
      const line = window.innerHeight * 0.4
      const cards = [...document.querySelectorAll<HTMLElement>('.pub-card')]
      const hit = window.matchMedia?.('(max-width: 640px)').matches && window.scrollY > 0
        ? cards.find((card) => { const box = card.getBoundingClientRect(); return box.top <= line && box.bottom + 12 > line })
        : undefined
      for (const card of cards) card.classList.toggle('lit', card === hit)
    }
    const queue = () => { frame ||= window.requestAnimationFrame(light) }
    window.addEventListener('scroll', queue, { passive: true })
    window.addEventListener('resize', queue)
    return () => {
      window.removeEventListener('scroll', queue)
      window.removeEventListener('resize', queue)
      window.cancelAnimationFrame(frame)
    }
  }, [items])
}

export function ResearcherCard({ researcher, text, isEn }: { researcher: PublicResearcher; text: PublicationPageText; isEn: boolean }) {
  return (
    <div className="pub-profile">
      {researcher.photoUrl && <img alt="" src={researcher.photoUrl} />}
      <h2>{researcher.name}</h2>
      {researcher.affiliation && <p>{researcher.affiliation}</p>}
      {researcher.interests && <p>{researcher.interests}</p>}
      <dl>
        <div><dt>{isEn ? 'Citations' : 'Sitasi'}</dt><dd>{researcher.citations}</dd></div>
        <div><dt>h-index</dt><dd>{researcher.hIndex}</dd></div>
        <div><dt>i10-index</dt><dd>{researcher.i10}</dd></div>
      </dl>
      {researcher.contactEmail && (
        <a className="pub-btn pub-btn-gold" href={`mailto:${researcher.contactEmail}?subject=${encodeURIComponent(researcher.name)}`}>
          <span className="pub-ic"><Mail aria-hidden="true" /></span>{text.contact}
        </a>
      )}
      {researcher.scholarUrl && (
        <a className="pub-scholar-link" href={researcher.scholarUrl} rel="noopener noreferrer" target="_blank">
          {isEn ? 'Google Scholar profile' : 'Profil Google Scholar'} <ArrowUpRight aria-hidden="true" className="inline size-3.5" />
        </a>
      )}
    </div>
  )
}
