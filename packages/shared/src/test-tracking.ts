/**
 * Counting finished tests by the ad that brought the visitor. Only the ad labels and an ID of the submission are kept
 * here: no answers, scores, results, names or contact details.
 */

export const TRACKED_TESTS = [{ key: 'acm', label: 'Attentive Career Map' }] as const

export const UTM_FIELDS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content'] as const

export interface TestCompletion {
  test: string
  submissionId: string
  /** An internal participant ID, when the test system has one. Never an e-mail address or a phone number. */
  participantId: string | null
  utmSource: string
  utmMedium: string
  utmCampaign: string
  /** The ad ID. */
  utmContent: string
  completedAt: string
}

export interface TestRecapRow {
  campaign: string
  adId: string
  source: string
  medium: string
  completions: number
  /** null when not every submission of the row carries a participant ID. */
  people: number | null
}

export interface TestRecap {
  rows: TestRecapRow[]
  completions: number
  people: number | null
  campaigns: string[]
  adIds: string[]
}

const ID = /^[A-Za-z0-9._-]{1,80}$/
const MAX_LABEL = 150
const MAX_BACKDATE_MS = 30 * 24 * 60 * 60 * 1000

/** What the test system sends. Anything beyond these fields is ignored and never stored. */
export function readTestCompletion(body: unknown, now: Date): TestCompletion | null {
  const input = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>
  const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '')
  const test = text(input.test)
  const submissionId = text(input.submissionId)
  const participantId = text(input.participantId)
  if (!TRACKED_TESTS.some((known) => known.key === test) || !ID.test(submissionId) || (participantId && !ID.test(participantId))) return null
  // eslint-disable-next-line no-control-regex
  const label = (value: unknown) => text(value).replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, MAX_LABEL)
  const sent = Date.parse(text(input.completedAt))
  const believable = sent <= now.getTime() && now.getTime() - sent <= MAX_BACKDATE_MS
  return {
    test,
    submissionId,
    participantId: participantId || null,
    utmSource: label(input.utm_source),
    utmMedium: label(input.utm_medium),
    utmCampaign: label(input.utm_campaign),
    utmContent: label(input.utm_content),
    completedAt: new Date(believable ? sent : now.getTime()).toISOString(),
  }
}

const countPeople = (items: TestCompletion[]) =>
  items.length > 0 && items.every((item) => item.participantId) ? new Set(items.map((item) => item.participantId)).size : null

const distinct = (values: string[]) => [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b))

/** Groups completions by campaign, ad, source and medium. The choices offered come from before the two filters. */
export function recapTests(items: TestCompletion[], filter: { campaign?: string; adId?: string } = {}): TestRecap {
  const chosen = items.filter((item) => (!filter.campaign || item.utmCampaign === filter.campaign) && (!filter.adId || item.utmContent === filter.adId))
  const groups = new Map<string, TestCompletion[]>()
  for (const item of chosen) {
    const key = JSON.stringify([item.utmCampaign, item.utmContent, item.utmSource, item.utmMedium])
    groups.set(key, [...(groups.get(key) ?? []), item])
  }
  const rows = [...groups.values()]
    .map((group) => ({ campaign: group[0]!.utmCampaign, adId: group[0]!.utmContent, source: group[0]!.utmSource, medium: group[0]!.utmMedium, completions: group.length, people: countPeople(group) }))
    .sort((a, b) => b.completions - a.completions || a.campaign.localeCompare(b.campaign) || a.adId.localeCompare(b.adId))
  return { rows, completions: chosen.length, people: countPeople(chosen), campaigns: distinct(items.map((item) => item.utmCampaign)), adIds: distinct(items.map((item) => item.utmContent)) }
}
