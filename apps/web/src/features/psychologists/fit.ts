/**
 * "Find your fit": a few questions that sort psychologists by what they list on their profile. It is a preference match,
 * never a diagnosis. Only what profiles really hold is used for sorting (who it is for, the concern, a known branch);
 * the other answers travel with the visitor's message to admin.
 */
export type Bilingual = { id: string; en: string }

export interface FitOption { value: string; label: Bilingual }
export interface FitQuestion { key: 'who' | 'concern' | 'format' | 'city' | 'language' | 'style'; question: Bilingual; options: FitOption[] }

const option = (value: string, id: string, en: string): FitOption => ({ value, label: { id, en } })

export const FIT_QUESTIONS: FitQuestion[] = [
  { key: 'who', question: { id: 'Untuk siapa bantuannya?', en: 'Who is the support for?' }, options: [option('self', 'Diri sendiri', 'Myself'), option('child', 'Anak', 'A child'), option('teen', 'Remaja', 'A teenager'), option('couple', 'Aku dan pasangan', 'My partner and me'), option('family', 'Keluarga', 'My family')] },
  { key: 'concern', question: { id: 'Apa yang paling terasa belakangan ini?', en: 'What has been hardest lately?' }, options: [option('anxiety', 'Cemas', 'Anxiety'), option('mood', 'Sedih berkepanjangan', 'Low mood'), option('stress', 'Stres kerja atau kuliah', 'Work or study stress'), option('relationship', 'Hubungan', 'Relationships'), option('trauma', 'Trauma', 'Trauma'), option('unsure', 'Belum tahu', 'Not sure')] },
  { key: 'format', question: { id: 'Lebih nyaman bertemu bagaimana?', en: 'How would you rather meet?' }, options: [option('online', 'Online', 'Online'), option('offline', 'Tatap muka', 'In person'), option('any', 'Bebas', 'Either')] },
  { key: 'city', question: { id: 'Kota terdekat?', en: 'Nearest city?' }, options: [option('tbi', 'Jakarta', 'Jakarta'), option('bsd', 'BSD', 'BSD'), option('malang', 'Malang', 'Malang'), option('online_only', 'Online saja', 'Online only')] },
  { key: 'language', question: { id: 'Bahasa sesi?', en: 'Session language?' }, options: [option('id', 'Indonesia', 'Indonesian'), option('en', 'English', 'English')] },
  { key: 'style', question: { id: 'Gaya yang kamu cari?', en: 'What style are you looking for?' }, options: [option('listen', 'Banyak mendengarkan', 'Mostly listening'), option('structured', 'Terarah dengan latihan', 'Structured, with exercises'), option('unsure', 'Belum tahu', 'Not sure')] },
]

export type FitAnswers = Partial<Record<FitQuestion['key'], string>>

const CONCERN_WORDS: Record<string, RegExp> = {
  anxiety: /cemas|anxiety|anxious|panik|panic|ocd/i,
  mood: /depresi|depress|mood|suicid|bipolar|distimia/i,
  stress: /stres|stress|burnout|kerja|work|karir|career|prokrastinasi|procrastinat|efikasi/i,
  relationship: /hubungan|relationship|relasi|keluarga|family|pernikahan|marriage|pasangan|couple|romantis|romantic/i,
  trauma: /trauma|brainspotting|kekerasan|violence|abuse|ptsd/i,
}
const YOUNG = /\banak\b|remaja|child|adolescen|teen|parenting|pola asuh/i
const PAIRS = /hubungan|relationship|relasi|keluarga|family|pernikahan|marriage|pasangan|couple|parenting|pola asuh/i

export interface FitCandidate {
  slug: string
  name: string
  supportArea: string
  specializations: string[]
  experienceYears?: number
  primaryBranch?: string
  acceptingNewClients?: boolean
}

export interface FitMatch<T> { person: T; matched: string[] }

/** The best three. People who only do research, or are not taking new clients, are left out. */
export const matchPsychologists = <T extends FitCandidate>(people: readonly T[], answers: FitAnswers): Array<FitMatch<T>> =>
  people
    .filter((person) => person.supportArea !== 'psychologyScientist' && person.acceptingNewClients !== false)
    .map((person) => {
      const matched: string[] = []
      let score = 0
      const concern = CONCERN_WORDS[answers.concern ?? '']
      if (concern) {
        const hits = person.specializations.filter((item) => concern.test(item))
        score += Math.min(hits.length, 2) * 3
        matched.push(...hits.slice(0, 2))
      }
      const young = answers.who === 'child' || answers.who === 'teen'
      if (young && person.supportArea === 'childAdolescent') score += 5
      if (young && person.specializations.some((item) => YOUNG.test(item))) score += 2
      if (answers.who === 'self' && person.supportArea === 'adultClinical') score += 3
      if ((answers.who === 'couple' || answers.who === 'family') && person.specializations.some((item) => PAIRS.test(item))) score += 5
      // A child or teenager is only matched with someone who lists that age group.
      if (young && person.supportArea !== 'childAdolescent' && !person.specializations.some((item) => YOUNG.test(item))) score = 0
      if (score > 0 && answers.city && person.primaryBranch === answers.city) score += 1
      return { person, matched, score }
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || (b.person.experienceYears ?? 0) - (a.person.experienceYears ?? 0) || a.person.name.localeCompare(b.person.name))
    .slice(0, 3)
    .map(({ person, matched }) => ({ person, matched }))

/** The answers in words, for the message to admin. */
export const fitSummary = (answers: FitAnswers, locale: 'id' | 'en'): string =>
  FIT_QUESTIONS.flatMap((item) => {
    const chosen = item.options.find((candidate) => candidate.value === answers[item.key])
    return chosen ? [`- ${item.question[locale]} ${chosen.label[locale]}`] : []
  }).join('\n')
