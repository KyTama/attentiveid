import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { TEAM_GROUP_LABELS, TEAM_PAGE_SLUGS, type TeamPageGroup } from '@attentiveid/shared'

/** The links between the team pages, shown on each of them. */
export function TeamSwitcher({ current }: { current: 'psych' | TeamPageGroup }) {
  const { i18n } = useTranslation()
  const locale = (i18n.language || 'id').startsWith('en') ? 'en' : 'id'
  const teams: Array<{ key: 'psych' | TeamPageGroup; to: string }> = [
    { key: 'psych', to: '/psychologists' },
    ...(Object.keys(TEAM_PAGE_SLUGS) as TeamPageGroup[]).map((group) => ({ key: group, to: `/teams/${TEAM_PAGE_SLUGS[group]}` })),
  ]
  return (
    <nav aria-label={locale === 'id' ? 'Tim kami' : 'Our teams'} className="mx-auto flex max-w-7xl flex-wrap justify-center gap-2 px-4 py-5">
      {teams.map((team) => (
        <Link
          aria-current={team.key === current ? 'page' : undefined}
          className={`rounded-full border px-4 py-2 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-primary ${team.key === current ? 'border-secondary bg-secondary text-white' : 'border-secondary/20 bg-white text-secondary hover:bg-secondary/5'}`}
          key={team.key}
          to={team.to}
        >
          {TEAM_GROUP_LABELS[team.key][locale]}
        </Link>
      ))}
    </nav>
  )
}
