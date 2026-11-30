import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router-dom'
import { TEAM_GROUP_LABELS, teamGroupOfSlug, type TeamMemberDto } from '@attentiveid/shared'
import { SiteFooter } from '@/components/landing/SiteFooter'
import { SiteHeader } from '@/components/landing/SiteHeader'
import { TeamSwitcher } from '@/components/psychologists/TeamSwitcher'
import { listTeam } from '@/features/team/service'
import { NotFoundPage } from '@/pages/NotFoundPage'

function Person({ person, locale }: { person: TeamMemberDto; locale: 'id' | 'en' }) {
  const [open, setOpen] = useState(false)
  const pick = (id?: string, en?: string) => (locale === 'en' ? en || id : id || en) ?? ''
  const shortBio = pick(person.shortBioId, person.shortBioEn)
  const bio = pick(person.bioId, person.bioEn)
  const quote = pick(person.quoteId, person.quoteEn)
  return (
    <li className="flex min-w-0 flex-col rounded-3xl border border-secondary/10 bg-white p-6 [overflow-wrap:anywhere]">
      <div className="flex items-center gap-4">
        {person.photoUrl ? (
          <img alt="" className="size-20 shrink-0 rounded-full object-cover" height="80" loading="lazy" src={person.photoUrl} width="80" />
        ) : (
          <span aria-hidden="true" className="grid size-20 shrink-0 place-items-center rounded-full bg-[#f1e9da] text-2xl font-bold text-secondary">{person.name.slice(0, 1).toUpperCase()}</span>
        )}
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-secondary">{person.name}</h2>
          <p className="text-sm text-secondary/70">{pick(person.roleId, person.roleEn)}</p>
        </div>
      </div>
      {shortBio && <p className="mt-4 text-sm leading-6 text-secondary">{shortBio}</p>}
      {quote && <blockquote className="mt-3 border-l-4 border-[#c08a2c] pl-3 text-sm italic text-secondary/80">“{quote}”</blockquote>}
      {bio && (
        <>
          {open && <p className="mt-4 whitespace-pre-line text-sm leading-6 text-secondary/90">{bio}</p>}
          <button aria-expanded={open} className="mt-4 cursor-pointer self-start rounded-full border border-secondary/25 px-4 py-1.5 text-sm font-semibold text-secondary hover:bg-secondary/5" onClick={() => setOpen(!open)} type="button">
            {open ? (locale === 'id' ? 'Tutup' : 'Close') : (locale === 'id' ? 'Baca profil' : 'Read profile')}
          </button>
        </>
      )}
    </li>
  )
}

/** /teams/<scientists | counselors | operations | advisors> */
export function TeamPage() {
  const { slug } = useParams()
  const group = teamGroupOfSlug(slug)
  const { i18n } = useTranslation()
  const locale = (i18n.language || 'id').startsWith('en') ? 'en' : 'id'
  const [members, setMembers] = useState<TeamMemberDto[] | null>(null)
  const label = group ? TEAM_GROUP_LABELS[group][locale] : ''

  useEffect(() => {
    let active = true
    void listTeam().then((list) => {
      if (active) setMembers(list)
    })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!label) return
    const previous = document.title
    document.title = `${label} — Attentive.id`
    return () => {
      document.title = previous
    }
  }, [label])

  if (!group) return <NotFoundPage />
  const people = (members ?? []).filter((member) => member.team === group)

  return (
    <div className="min-h-screen bg-[#fbf8f2] text-secondary">
      <SiteHeader />
      <main className="pb-16">
        <header className="mx-auto max-w-3xl px-5 pt-10 text-center">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#946a22]">{locale === 'id' ? 'Tim kami' : 'Our teams'}</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight outline-none sm:text-4xl" data-route-heading tabIndex={-1}>{label}</h1>
        </header>
        <TeamSwitcher current={group} />
        <div className="mx-auto max-w-7xl px-5 lg:px-8">
          {members === null && <p className="text-center text-sm text-secondary/60">{locale === 'id' ? 'Memuat...' : 'Loading...'}</p>}
          {members !== null && people.length === 0 && <p className="text-center text-sm text-secondary/70">{locale === 'id' ? 'Profil tim ini sedang disiapkan.' : 'Profiles for this team are being prepared.'}</p>}
          <ul className="grid items-start gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {people.map((person) => <Person key={person.id} locale={locale} person={person} />)}
          </ul>
        </div>
      </main>
      <SiteFooter />
    </div>
  )
}
