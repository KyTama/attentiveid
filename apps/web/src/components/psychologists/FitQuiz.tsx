import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import type { PsychologistSummary } from '@/features/psychologists/types'
import { listPsychologists } from '@/features/psychologists'
import { FIT_QUESTIONS, fitSummary, matchPsychologists, type FitAnswers } from '@/features/psychologists/fit'

interface Props {
  locale: 'id' | 'en'
  /** A WhatsApp link to admin carrying the given message. */
  askAdmin: (message: string) => string
  onClose: () => void
}

const chip = 'cursor-pointer rounded-full border border-primary bg-white px-4 py-2 text-sm font-semibold text-secondary outline-none hover:bg-primary/10 focus-visible:ring-2 focus-visible:ring-secondary'
const quiet = 'cursor-pointer text-sm font-semibold text-secondary underline underline-offset-4'

export function FitQuiz({ locale, askAdmin, onClose }: Props) {
  const t = (id: string, en: string) => (locale === 'id' ? id : en)
  const [step, setStep] = useState(0)
  const [answers, setAnswers] = useState<FitAnswers>({})
  const [people, setPeople] = useState<PsychologistSummary[] | null | 'error'>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const done = step >= FIT_QUESTIONS.length
  const question = FIT_QUESTIONS[step]

  useEffect(() => {
    let active = true
    // Specialisations are matched in Indonesian or English words alike, in the visitor's language.
    listPsychologists({ locale })
      .then((result) => active && setPeople(result.status === 'success' ? result.psychologists : result.status === 'empty' ? [] : 'error'))
      .catch(() => active && setPeople('error'))
    return () => {
      active = false
    }
  }, [locale])

  useEffect(() => {
    heading.current?.focus()
  }, [step])

  const matches = done && Array.isArray(people) ? matchPsychologists(people, answers) : []
  const message = `${t('Halo admin Attentive, aku ingin dibantu memilih psikolog.', 'Hello Attentive admin, I would like help choosing a psychologist.')}\n${fitSummary(answers, locale)}`

  return (
    <section aria-label={t('Bantu pilih psikolog', 'Help me choose a psychologist')} className="mx-auto mt-8 max-w-2xl rounded-3xl border border-secondary/10 bg-[#fbf8f2] p-5 text-left sm:p-8">
      <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-secondary/10"><div className="h-full bg-primary transition-[width]" style={{ width: `${(step / FIT_QUESTIONS.length) * 100}%` }} /></div>
      {!done && question && (
        <>
          <p className="mt-4 text-xs font-semibold text-secondary/60">{t(`Pertanyaan ${step + 1} dari ${FIT_QUESTIONS.length}`, `Question ${step + 1} of ${FIT_QUESTIONS.length}`)}</p>
          <h2 className="mt-1 text-xl font-bold text-secondary outline-none" ref={heading} tabIndex={-1}>{question.question[locale]}</h2>
          <div className="mt-4 flex flex-wrap gap-2">
            {question.options.map((option) => (
              <button aria-pressed={answers[question.key] === option.value} className={chip} key={option.value} onClick={() => { setAnswers({ ...answers, [question.key]: option.value }); setStep(step + 1) }} type="button">
                {option.label[locale]}
              </button>
            ))}
          </div>
        </>
      )}
      {done && (
        <>
          <h2 className="mt-4 text-xl font-bold text-secondary outline-none" ref={heading} tabIndex={-1}>{t('Yang mungkin cocok untukmu', 'Who might suit you')}</h2>
          {people === null && <p className="mt-3 text-sm text-secondary/70">{t('Memuat...', 'Loading...')}</p>}
          {people === 'error' && <p className="mt-3 text-sm text-rose-700" role="alert">{t('Daftar psikolog belum bisa dimuat. Tanya admin saja ya.', 'The list could not be loaded. Please ask admin.')}</p>}
          {Array.isArray(people) && matches.length === 0 && <p className="mt-3 text-sm text-secondary">{t('Belum ada yang pas dari jawabanmu. Admin bisa bantu memilihkan.', 'No clear match from your answers. Admin can help you choose.')}</p>}
          <ul className="mt-4 space-y-3">
            {matches.map(({ person, matched }) => (
              <li className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-secondary/10 bg-white p-4 [overflow-wrap:anywhere]" key={person.slug}>
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-secondary">{person.name}</p>
                  <p className="text-xs text-secondary/60">{person.credential}</p>
                  {matched.length > 0 && <p className="mt-1 text-sm text-secondary/80">{t('Cocok karena', 'Matches')}: {matched.join(', ')}</p>}
                </div>
                <Link className="rounded-full bg-secondary px-4 py-2 text-sm font-semibold text-white" to={`/psychologists/${person.slug}`}>{t('Lihat profil', 'View profile')}</Link>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-xs leading-5 text-secondary/70">{t('Ini bukan diagnosis. Kalau kamu sedang dalam keadaan darurat, hubungi layanan darurat atau datang ke IGD terdekat.', 'This is not a diagnosis. If you are in an emergency, call emergency services or go to the nearest emergency room.')}</p>
          <a className="mt-3 inline-block rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-secondary" href={askAdmin(message)} rel="noopener noreferrer" target="_blank">{t('Tanya admin dengan jawabanku', 'Ask admin with my answers')}</a>
        </>
      )}
      <div className="mt-5 flex flex-wrap gap-5">
        {step > 0 && !done && <button className={quiet} onClick={() => setStep(step - 1)} type="button">{t('Kembali', 'Back')}</button>}
        {done && <button className={quiet} onClick={() => { setStep(0); setAnswers({}) }} type="button">{t('Ulangi', 'Start over')}</button>}
        <button className={quiet} onClick={onClose} type="button">{t('Tutup', 'Close')}</button>
      </div>
    </section>
  )
}
