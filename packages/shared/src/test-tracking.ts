import { GOOGLE_CONVERSION_LABEL, GOOGLE_TAG_ID } from './booking-link'
import { jakartaDay } from './traffic'

/**
 * Counting what ads led to on the test sites. Only ad labels and random IDs are kept here: no answers, scores, results,
 * names or contact details.
 */

export const TRACKED_TESTS = [{ key: 'acm', label: 'Attentive Career Map' }] as const

/** A page or test the owner added in the portal. Its own server reports to us with this key as `test`. */
export interface AdPage {
  key: string
  label: string
  url: string
}

export const PAGE_KEY = /^[a-z0-9][a-z0-9-]{1,29}$/
const MAX_PAGES = 20

/** The built-in test plus the pages added in the portal. */
export const trackedPageKeys = (extra: readonly AdPage[] = []): string[] => [...TRACKED_TESTS.map((item) => item.key), ...extra.map((item) => item.key)]

/** Pasted into the ad's "URL parameters" box in Ads Manager; Meta fills the braces in. */
export const AD_URL_PARAMETERS = 'utm_source=meta&utm_medium=paid&utm_campaign={{campaign.name}}&utm_content={{ad.id}}'

export const TEST_EVENT_TYPES = ['visit', 'start'] as const
export type TestEventType = (typeof TEST_EVENT_TYPES)[number]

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

/** A visit or a start, counted once per browser per day. */
export interface TestEvent {
  test: string
  type: TestEventType
  /** A random browser ID made by the test site. */
  ref: string
  /** The day in Jakarta, YYYY-MM-DD. */
  day: string
  utmCampaign: string
  utmContent: string
}

/** What Meta reports for one ad on one day. */
export interface AdSpendDay {
  day: string
  adId: string
  adName: string
  campaign: string
  spend: number
  clicks: number
}

export interface AdTotals {
  spend: number
  clicks: number
  visits: number
  starts: number
  done: number
}

export interface AdRow extends AdTotals {
  adId: string
  adName: string
  campaign: string
}

export interface AdReport {
  /** Everything that carries an ad ID, or that Meta reported. */
  totals: AdTotals
  ads: AdRow[]
  daily: Array<{ day: string } & AdTotals>
  /** Finished tests without an ad ID (shared links, direct visits, ads without URL parameters). */
  unlabeled: number
  /** null unless every finished test counted here carries a participant ID. */
  people: number | null
  campaigns: string[]
  adIds: string[]
}

export type AdVerdict = 'keep' | 'watch' | 'stop' | 'early' | 'nospend'

/** Keep at or under the target cost, watch up to 1.8 times it, stop above; too early until enough has been spent. */
export function adVerdict(row: Pick<AdTotals, 'spend' | 'done'>, target: number, minTimes: number): AdVerdict {
  if (row.spend <= 0) return 'nospend'
  if (row.spend < target * minTimes) return 'early'
  const cost = row.done ? row.spend / row.done : Infinity
  return cost <= target ? 'keep' : cost <= target * 1.8 ? 'watch' : 'stop'
}

const ID = /^[A-Za-z0-9._-]{1,80}$/
const MAX_LABEL = 150
const MAX_BACKDATE_MS = 30 * 24 * 60 * 60 * 1000

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '')
// eslint-disable-next-line no-control-regex
const label = (value: unknown) => text(value).replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, MAX_LABEL)
const fields = (body: unknown) => (body && typeof body === 'object' ? body : {}) as Record<string, unknown>
/** What the test system sends. Anything beyond these fields is ignored and never stored. */
export function readTestCompletion(body: unknown, now: Date, pages: readonly string[] = trackedPageKeys()): TestCompletion | null {
  const input = fields(body)
  const test = text(input.test)
  const submissionId = text(input.submissionId)
  const participantId = text(input.participantId)
  if (!pages.includes(test) || !ID.test(submissionId) || (participantId && !ID.test(participantId))) return null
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

export function readTestEvent(body: unknown, now: Date, pages: readonly string[] = trackedPageKeys()): TestEvent | null {
  const input = fields(body)
  const test = text(input.test)
  const type = TEST_EVENT_TYPES.find((item) => item === text(input.type))
  const ref = text(input.ref)
  if (!pages.includes(test) || !type || !ID.test(ref)) return null
  return { test, type, ref, day: jakartaDay(now), utmCampaign: label(input.utm_campaign), utmContent: label(input.utm_content) }
}

const empty = (): AdTotals => ({ spend: 0, clicks: 0, visits: 0, starts: 0, done: 0 })
const distinct = (values: string[]) => [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b))

export interface AdReportInput {
  completions: TestCompletion[]
  events: TestEvent[]
  spend: AdSpendDay[]
  from: string
  to: string
  campaign?: string
  adId?: string
  /** Only this page or test. Meta's spend is kept for the ads that sent people to it. */
  page?: string
}

/** Puts Meta's numbers beside our own counts, matched by ad ID. */
export function buildAdReport(input: AdReportInput): AdReport {
  const inRange = (day: string) => day >= input.from && day <= input.to
  // Meta knows the campaign an ad belongs to; a label typed into the link is only used when Meta does not.
  const fromMeta = new Map<string, AdSpendDay>()
  for (const item of input.spend) fromMeta.set(item.adId, item)
  const campaignOf = (adId: string, typed: string) => fromMeta.get(adId)?.campaign || typed

  type Item = { day: string; adId: string; campaign: string; add: Partial<AdTotals>; participant?: string | null; page?: string }
  const items: Item[] = [
    ...input.spend.map((s) => ({ day: s.day, adId: s.adId, campaign: s.campaign, add: { spend: s.spend, clicks: s.clicks } })),
    ...input.events.map((e) => ({ day: e.day, adId: e.utmContent, campaign: campaignOf(e.utmContent, e.utmCampaign), add: e.type === 'visit' ? { visits: 1 } : { starts: 1 }, page: e.test })),
    ...input.completions.map((c) => ({ day: jakartaDay(new Date(c.completedAt)), adId: c.utmContent, campaign: campaignOf(c.utmContent, c.utmCampaign), add: { done: 1 }, participant: c.participantId, page: c.test })),
  ].filter((item) => inRange(item.day))

  const pageAds = input.page ? new Set(items.filter((item) => item.page === input.page).map((item) => item.adId)) : null
  const chosen = items.filter((item) => (pageAds ? (item.page ? item.page === input.page : pageAds.has(item.adId)) : true) && (!input.campaign || item.campaign === input.campaign) && (!input.adId || item.adId === input.adId))
  const totals = empty()
  const ads = new Map<string, AdRow>()
  const days = new Map<string, { day: string } & AdTotals>()
  const people: Array<string | null | undefined> = []
  let unlabeled = 0
  const plus = (into: AdTotals, add: Partial<AdTotals>) => {
    for (const key of Object.keys(add) as Array<keyof AdTotals>) into[key] += add[key]!
  }
  for (const item of chosen) {
    if (!item.adId) {
      unlabeled += item.add.done ?? 0
      continue
    }
    plus(totals, item.add)
    const row = ads.get(item.adId) ?? { adId: item.adId, adName: fromMeta.get(item.adId)?.adName ?? '', campaign: item.campaign, ...empty() }
    plus(row, item.add)
    ads.set(item.adId, row)
    const day = days.get(item.day) ?? { day: item.day, ...empty() }
    plus(day, item.add)
    days.set(item.day, day)
    if (item.add.done) people.push(item.participant)
  }
  const daily: AdReport['daily'] = []
  for (let at = Date.parse(`${input.from}T00:00:00Z`); at <= Date.parse(`${input.to}T00:00:00Z`) && daily.length < 400; at += 86_400_000) {
    const day = new Date(at).toISOString().slice(0, 10)
    daily.push(days.get(day) ?? { day, ...empty() })
  }
  return {
    totals,
    ads: [...ads.values()].sort((a, b) => b.spend - a.spend || b.done - a.done || a.adId.localeCompare(b.adId)),
    daily,
    unlabeled,
    people: people.length > 0 && people.every(Boolean) ? new Set(people).size : null,
    campaigns: distinct(items.map((item) => item.campaign)),
    adIds: distinct(items.map((item) => item.adId)),
  }
}

export interface AdTrackerSettings {
  careerMapUrl: string
  scriptUrl: string
  adAccountId: string
  businessId: string
  apiVersion: string
  /** Hours between automatic fetches of Meta's numbers; 0 = only when asked. */
  syncHours: number
  targetCost: number
  minSpendTimes: number
  reportRecipients: string
  weeklyReport: 'off' | 'monday'
  pixelId: string
  testEventCode: string
  /** Google tag ID for Google Ads; empty = no Google tag is loaded. */
  googleTagId: string
  /** The conversion label of the booking conversion, when Google Ads gives one. */
  googleConversionLabel: string
  /** The conversion label for a click on the WhatsApp button after a booking; empty = only an event is sent. */
  googleWhatsappLabel: string
  /** Who is e-mailed about a new booking from the site (comma separated); empty = nobody. */
  bookingNotifyEmail: string
  /** Other pages or tests that report to the tracker, besides Career Map. */
  trackedPages: AdPage[]
}

export const DEFAULT_AD_SETTINGS: AdTrackerSettings = {
  careerMapUrl: 'https://careermap.attentiveid.com/',
  scriptUrl: '',
  adAccountId: '',
  businessId: '',
  apiVersion: 'v25.0',
  syncHours: 6,
  targetCost: 25000,
  minSpendTimes: 3,
  reportRecipients: '',
  weeklyReport: 'off',
  pixelId: '',
  testEventCode: '',
  googleTagId: '',
  googleConversionLabel: '',
  googleWhatsappLabel: '',
  bookingNotifyEmail: 'contact@attentiveid.com',
  trackedPages: [],
}

export const AD_SECRETS = ['metaToken', 'capiToken'] as const
export type AdSecret = (typeof AD_SECRETS)[number]

const digits = (value: string) => value === '' || /^\d{5,25}$/.test(value)
const https = (value: string) => value === '' || (/^https:\/\/[^\s]{3,300}$/.test(value))
const EMAIL = /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/

/** Applies a change to the settings; returns the names of the fields that were not acceptable. */
export function changeAdSettings(current: AdTrackerSettings, change: unknown): { settings: AdTrackerSettings; invalid: string[] } {
  const input = fields(change)
  const settings = { ...current }
  const invalid: string[] = []
  const apply = <K extends keyof AdTrackerSettings>(key: K, read: (value: unknown) => AdTrackerSettings[K] | undefined) => {
    if (!(key in input)) return
    const value = read(input[key])
    if (value === undefined) invalid.push(key)
    else settings[key] = value
  }
  const string = (test: (value: string) => boolean) => (value: unknown) => (typeof value === 'string' && test(value.trim()) ? value.trim() : undefined)
  const number = (min: number, max: number) => (value: unknown) => {
    const read = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN
    return Number.isInteger(read) && read >= min && read <= max ? read : undefined
  }
  apply('careerMapUrl', string(https))
  apply('scriptUrl', string(https))
  apply('adAccountId', (value) => string(digits)(typeof value === 'string' ? value.trim().replace(/^act_/, '') : value))
  apply('businessId', string(digits))
  apply('apiVersion', string((value) => /^v\d{2}\.\d$/.test(value)))
  apply('syncHours', number(0, 168))
  apply('targetCost', number(1000, 100_000_000))
  apply('minSpendTimes', number(1, 20))
  apply('reportRecipients', string((value) => value === '' || (value.length <= 500 && value.split(',').every((item) => EMAIL.test(item.trim())))))
  apply('weeklyReport', (value) => (value === 'off' || value === 'monday' ? value : undefined))
  apply('pixelId', string(digits))
  apply('testEventCode', string((value) => /^[A-Za-z0-9]{0,40}$/.test(value)))
  apply('googleTagId', string((value) => value === '' || GOOGLE_TAG_ID.test(value)))
  apply('bookingNotifyEmail', string((value) => value === '' || (value.length <= 500 && value.split(',').every((item) => EMAIL.test(item.trim())))))
  apply('googleConversionLabel', string((value) => value === '' || GOOGLE_CONVERSION_LABEL.test(value)))
  apply('googleWhatsappLabel', string((value) => value === '' || GOOGLE_CONVERSION_LABEL.test(value)))
  if ('trackedPages' in input) {
    const list = Array.isArray(input.trackedPages) ? input.trackedPages : null
    const read = list?.map((item) => {
      const page = fields(item)
      return { key: text(page.key), label: text(page.label), url: text(page.url) }
    })
    const keys = read?.map((page) => page.key) ?? []
    const fine = read && read.length <= MAX_PAGES && keys.length === new Set(keys).size
      && read.every((page) => PAGE_KEY.test(page.key) && !TRACKED_TESTS.some((item) => item.key === page.key) && page.label.length >= 1 && page.label.length <= 60 && https(page.url))
    if (fine) settings.trackedPages = read
    else invalid.push('trackedPages')
  }
  return { settings, invalid }
}

export interface AdTrackerHealth {
  keySet: boolean
  tokenSet: boolean
  accountSet: boolean
  lastRecordAt: string | null
  lastSyncAt: string | null
  syncError: string
}

export interface AdTrackerView {
  from: string
  to: string
  /** Every page or test that can report, for the filter. */
  pages: Array<{ key: string; label: string }>
  report: AdReport
  /** The same length of time just before. */
  previous: AdTotals
  targetCost: number
  minSpendTimes: number
  health: AdTrackerHealth
  isOwner: boolean
}
