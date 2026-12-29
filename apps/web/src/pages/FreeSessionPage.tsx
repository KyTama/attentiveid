import logoUrl from '@/assets/free-session/attentive-logotext-gold.webp'
import teamUrl from '@/assets/free-session/team.webp'
import psy1 from '@/assets/free-session/psy1.webp'
import psy2 from '@/assets/free-session/psy2.webp'
import psy3 from '@/assets/free-session/psy3.webp'
import psy4 from '@/assets/free-session/psy4.webp'
import psy5 from '@/assets/free-session/psy5.webp'
import psy6 from '@/assets/free-session/psy6.webp'
import psy7 from '@/assets/free-session/psy7.webp'
import psy8 from '@/assets/free-session/psy8.webp'
import { Fragment, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { motion, useAnimationControls } from 'framer-motion'
import {
  FREE_SESSION_BOOKING_URL,
  FREE_SESSION_FEE_MAX,
  FREE_SESSION_FEE_MIN,
  FREE_SESSION_GENDER_OPTIONS,
  FREE_SESSION_GOAL_MAX,
  FREE_SESSION_KELUHAN_OPTIONS,
  FREE_SESSION_MAX_DETAIL_LENGTH,
  FREE_SESSION_REASON_MAX,
  validateFreeSessionSubmission,
  type FreeSessionField,
  type FreeSessionPlanField,
} from '@attentiveid/shared'
import {
  FREE_SESSION_WHATSAPP_NUMBER,
  submitFreeSession,
  type FreeSessionFieldErrors,
  type FreeSessionFormValues,
} from '@/features/free-session/service'
import {
  COPY,
  FIRST_SESSION_PRICE,
  GOAL_EXAMPLES,
  LOW_FEE_REASON_THRESHOLD,
  GENDER_EN,
  KELUHAN_EN,
  MHCU_PRICE,
  NORMAL_FEE,
  REFERENCES,
  TRANSPORT_FEE,
  rp,
  type Copy,
  type Lang,
} from '@/features/free-session/copy'
import { cn } from '@/lib/utils'

/* ------------------------------------------------------------------ */
/* Data                                                                */
/* ------------------------------------------------------------------ */

type Step = 1 | 2 | 3

const SPRING = { type: 'spring', stiffness: 400, damping: 30 } as const

const emptyValues: FreeSessionFormValues = {
  eligible: '',
  name: '',
  age: '',
  gender: '',
  phone: '',
  email: '',
  keluhan: '',
  keluhanDetail: '',
  agreed: false,
  website: '',
}

type Plan = {
  intent: '' | 'lanjut' | 'ragu' | 'satu'
  goal: string
  sessions: '' | '3' | '4' | '6' | '8' | '12'
  amount: number | null
  reason: string
  commit: boolean
}
type PlanField = 'intent' | 'goal' | 'sessions' | 'amount' | 'reason' | 'commit'
const PAGE_2_FIELDS: PlanField[] = ['intent', 'goal', 'sessions']
const PAGE_3_FIELDS: PlanField[] = ['amount', 'reason', 'commit']

const SERVER_PLAN_FIELD_MAP: Record<FreeSessionPlanField, PlanField> = {
  intent: 'intent',
  goal: 'goal',
  sessions: 'sessions',
  fee: 'amount',
  reason: 'reason',
  committed: 'commit',
}

const FEE_MIN = FREE_SESSION_FEE_MIN
const FEE_MAX = FREE_SESSION_FEE_MAX
const SLIDER_STEP = 10_000
/** Slider stops: Rp1, then every Rp10.000 up to Rp1.000.000. Typing allows any whole number in between. */
const SLIDER_STOPS = [FEE_MIN, ...Array.from({ length: FEE_MAX / SLIDER_STEP }, (_, i) => (i + 1) * SLIDER_STEP)]
const stopIndex = (amount: number) => {
  if (amount <= FEE_MIN) return 0
  if (amount >= FEE_MAX) return SLIDER_STOPS.length - 1
  return Math.max(1, Math.round(amount / SLIDER_STEP))
}
const stopPercent = (amount: number) => (stopIndex(amount) / (SLIDER_STOPS.length - 1)) * 100

// Nominal sengaja kosong: klien yang menentukan, tanpa angka awal yang menggiring.
const emptyPlan: Plan = { intent: '', goal: '', sessions: '', amount: null, reason: '', commit: false }
const amountOk = (amount: number | null): amount is number => amount !== null && Number.isInteger(amount) && amount >= FEE_MIN && amount <= FEE_MAX
const reasonRequired = (amount: number | null) => amountOk(amount) && amount < LOW_FEE_REASON_THRESHOLD

function validatePlan(plan: Plan): PlanField[] {
  const missing: PlanField[] = []
  if (plan.intent !== 'lanjut' && plan.intent !== 'ragu') missing.push('intent')
  if (plan.goal.trim().length < 3 || plan.goal.trim().length > FREE_SESSION_GOAL_MAX) missing.push('goal')
  if (!plan.sessions) missing.push('sessions')
  if (!amountOk(plan.amount)) missing.push('amount')
  if (plan.reason.trim().length > FREE_SESSION_REASON_MAX) missing.push('reason')
  else if (reasonRequired(plan.amount) && plan.reason.trim().length < 3) missing.push('reason')
  if (!plan.commit) missing.push('commit')
  return missing
}

const keluhanText = (id: string, lang: Lang) =>
  lang === 'en' ? KELUHAN_EN[id] ?? id : FREE_SESSION_KELUHAN_OPTIONS.find((option) => option.id === id)?.label ?? id

const waUrl = (message: string) =>
  `https://wa.me/${FREE_SESSION_WHATSAPP_NUMBER.replace(/\D+/g, '')}?text=${encodeURIComponent(message)}`

function buildPlanMessage(t: Copy, lang: Lang, values: FreeSessionFormValues, plan: Plan) {
  const name = values.name.trim()
  const detail = values.keluhanDetail.trim()
  const concern = keluhanText(values.keluhan, lang)
  return [
    t.wa.hello(name),
    '',
    `${t.wa.name}: ${name}`,
    `${t.wa.keluhan}: ${detail ? `${concern} — ${detail}` : concern}`,
    '',
    plan.intent === 'ragu' ? t.wa.maybe : t.wa.yes,
    `${t.wa.goal}: ${plan.goal.trim()}`,
    t.wa.plan(plan.sessions),
    t.wa.fee(rp(plan.amount ?? 0, lang)),
    ...(plan.reason.trim() ? [`${t.wa.reason}: ${plan.reason.trim()}`] : []),
    '',
    t.wa.commit,
  ].join('\n')
}

/* Tombol uji coba: hanya tampil bila VITE_DEMO_TOOLS=1 saat build, jadi tidak muncul di situs. */
const DEMO_TOOLS = import.meta.env.VITE_DEMO_TOOLS === '1'
const demoValues: FreeSessionFormValues = {
  eligible: 'baru',
  name: 'Sari Dewi (uji coba)',
  age: '27',
  gender: 'perempuan',
  phone: '081234567890',
  email: 'sari@contoh.com',
  keluhan: 'tidur',
  keluhanDetail: 'Sudah 3 bulan susah tidur karena kepikiran kerjaan.',
  agreed: false,
  website: '',
}
const demoPlanPage2: Partial<Plan> = { intent: 'lanjut', goal: 'Bisa tidur tanpa terus kepikiran kerjaan.', sessions: '8' }
const demoPlanPage3: Partial<Plan> = { amount: 300_000, reason: 'Masih menyesuaikan dengan pengeluaran bulanan.', commit: true }

const LANG_KEY = 'attentive-free-session-lang'
const readLang = (): Lang => {
  try {
    return window.localStorage.getItem(LANG_KEY) === 'en' ? 'en' : 'id'
  } catch {
    return 'id'
  }
}

/* ------------------------------------------------------------------ */
/* Small building blocks                                               */
/* ------------------------------------------------------------------ */

const fieldClass =
  'block w-full rounded-lg border border-border bg-white px-4 py-3 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary md:text-sm'

const primaryButton =
  'w-full rounded-full bg-primary px-6 py-3.5 text-sm font-bold text-white transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60'

const secondaryButton =
  'w-full rounded-full border border-border px-6 py-3 text-sm font-semibold text-secondary transition-colors hover:bg-muted-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary'

function Required() {
  return <span aria-hidden="true" className="text-destructive">*</span>
}

function ErrorText({ id, children }: { id?: string; children?: ReactNode }) {
  return children ? (
    <p id={id} role="alert" className="text-sm font-medium text-destructive">
      {children}
    </p>
  ) : null
}

function Field({
  id,
  label,
  optional,
  optionalText,
  hint,
  error,
  children,
}: {
  id: FreeSessionField
  label: string
  optional?: boolean
  optionalText: string
  hint?: string
  error?: string
  children: ReactNode
}) {
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-sm font-semibold text-secondary">
        {label}{' '}
        {optional ? <span className="font-normal text-muted-foreground">{optionalText}</span> : <Required />}
      </label>
      {children}
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
      <ErrorText id={`${id}-error`}>{error}</ErrorText>
    </div>
  )
}

function Choice({
  name,
  value,
  checked,
  onChange,
  title,
  subtitle,
  invalid,
}: {
  name: string
  value: string
  checked: boolean
  onChange: () => void
  title: string
  subtitle?: string
  invalid?: boolean
}) {
  return (
    <label
      className={cn(
        'flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary',
        checked ? 'border-primary bg-primary/5' : invalid ? 'border-destructive/60' : 'border-border hover:bg-muted-background',
      )}
    >
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        onChange={onChange}
        aria-invalid={invalid || undefined}
        className="mt-1 accent-primary"
      />
      <span>
        <span className="block text-sm font-semibold text-secondary">{title}</span>
        {subtitle ? <span className="block text-xs leading-relaxed text-muted-foreground">{subtitle}</span> : null}
      </span>
    </label>
  )
}

function Why({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="text-xs text-muted-foreground">
      <summary className="cursor-pointer font-semibold text-secondary">{title}</summary>
      <p className="mt-2 leading-relaxed">{children}</p>
    </details>
  )
}

/** Renders *italic* segments of an APA reference. */
function Apa({ text }: { text: string }) {
  return (
    <>
      {text.split('*').map((part, index) => (index % 2 ? <i key={index}>{part}</i> : <Fragment key={index}>{part}</Fragment>))}
    </>
  )
}

function PageHeading({ step, title, children, t }: { step: Step; title: string; children?: ReactNode; t: Copy }) {
  return (
    <div className="space-y-2">
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">{t.stepOf(step)}</p>
      <h2 className="text-2xl font-bold text-secondary">{title}</h2>
      {children ? <p className="text-sm leading-relaxed text-muted-foreground">{children}</p> : null}
    </div>
  )
}

/** Progress through the three pages, shown in the blue panel. */
function Steps({ t, step, compact }: { t: Copy; step: number; compact?: boolean }) {
  return (
    <ol className={cn(compact ? 'grid grid-cols-3 gap-2' : 'space-y-1')} aria-label={t.stepOf(Math.min(step, 3))}>
      {t.steps.map(([title, subtitle], index) => {
        const n = (index + 1) as Step
        const state = n < step ? 'done' : n === step ? 'now' : 'next'
        return (
          <li
            key={n}
            aria-current={state === 'now' ? 'step' : undefined}
            className={cn(
              'flex items-center gap-3 rounded-xl transition-colors',
              compact ? 'flex-col gap-1.5 text-center' : 'px-3 py-3',
              !compact && state === 'now' && 'bg-white/10',
            )}
          >
            <span
              className={cn(
                'grid size-8 shrink-0 place-items-center rounded-full text-sm font-bold',
                state === 'done' && 'bg-primary text-secondary',
                state === 'now' && 'bg-white text-secondary ring-4 ring-primary/50',
                state === 'next' && 'border border-white/40 text-white/70',
              )}
            >
              {state === 'done' ? '✓' : n}
              <span className="sr-only">{state === 'done' ? ` ${t.stepDone}` : state === 'now' ? ` ${t.stepNow}` : ''}</span>
            </span>
            <span className={cn('min-w-0', compact && 'text-[11px] leading-tight')}>
              <span className={cn('block font-semibold', state === 'next' ? 'text-white/70' : 'text-white', !compact && 'text-sm')}>{title}</span>
              {!compact ? <span className="block text-xs text-white/60">{subtitle}</span> : null}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

function Simulation({ t, lang, plan }: { t: Copy; lang: Lang; plan: Plan }) {
  const followUps = Number(plan.sessions) || 0
  const amountValid = amountOk(plan.amount)
  // Sesi 1 berisi MHCU dan pembahasan hasilnya; sesi lanjutan dirancang psikolog sesuai tujuan dan kondisi klien.
  const last = 1 + followUps

  const free = (was: ReactNode) => (
    <span className="flex flex-col items-end leading-tight">
      <del className="text-xs text-muted-foreground">
        <span className="sr-only">{t.wasPrice} </span>
        {was}
      </del>
      <span className="mt-0.5 font-bold text-primary">{t.simFree}</span>
    </span>
  )
  const paid = (
    <span className="flex flex-col items-end leading-tight">
      <span className="font-semibold text-secondary">{amountValid ? rp(plan.amount as number, lang) : '–'}</span>
      {amountValid ? <span className="text-xs text-muted-foreground">{t.perSession}</span> : null}
    </span>
  )
  const rows: [string, ReactNode, ReactNode][] = [
    [
      t.simFirst[0],
      t.simFirst[1],
      free(
        <>
          {rp(MHCU_PRICE, lang)} +
          <br />
          {rp(FIRST_SESSION_PRICE[0], lang)}–
          <br />
          {rp(FIRST_SESSION_PRICE[1], lang)}
        </>,
      ),
    ],
    [
      t.simRange(2, last),
      <>
        <span className="block italic">{t.simTailored}</span>
        <span className="mt-1 block text-xs text-primary">{t.simTailoredNote}</span>
      </>,
      paid,
    ],
  ]
  return (
    <details className="group rounded-xl ring-1 ring-border">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-4 py-3 hover:bg-muted-background">
        <span>
          <span className="block text-sm font-bold text-secondary">{t.simOpen}</span>
          <span className="block text-xs text-muted-foreground">
            {t.simSummary(t.simRange(2, last), amountValid ? `${rp(plan.amount as number, lang)}${t.perSession}` : '–')}
          </span>
        </span>
        <span aria-hidden="true" className="text-primary transition-transform group-open:rotate-180">▾</span>
      </summary>
      <div className="space-y-3 border-t border-border p-4">
        <div className="rounded-xl border-l-4 border-primary bg-primary/5 px-4 py-3">
          <p className="text-xs font-bold uppercase tracking-[0.15em] text-primary">{t.simGoal}</p>
          <p className="mt-1 text-base font-semibold text-secondary">
            {plan.goal.trim() ? plan.goal.trim() : <span className="font-normal italic text-muted-foreground">{t.simGoalEmpty}</span>}
          </p>
        </div>
        <div className="overflow-hidden rounded-xl ring-1 ring-border">
          <table className="w-full table-fixed border-collapse text-left text-sm">
            <thead className="bg-secondary text-xs text-white">
              <tr>
                <th scope="col" className="w-[68px] px-3 py-2.5 font-semibold sm:w-[104px]">{t.simCols[0]}</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">{t.simCols[1]}</th>
                <th scope="col" className="w-[112px] px-3 py-2.5 text-right font-semibold sm:w-[140px]">{t.simCols[2]}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([session, text, cost], index) => (
                <tr key={session} className={cn('border-t border-border align-top', index === 0 && 'bg-primary/5')}>
                  <th scope="row" className="px-3 py-3 font-semibold text-secondary">{session}</th>
                  <td className="px-3 py-3 leading-snug text-muted-foreground">{text}</td>
                  <td className="px-3 py-3 text-right">{cost}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-muted-foreground">{t.simNote}</p>
      </div>
    </details>
  )
}

const PSYCHOLOGISTS = [psy1, psy2, psy3, psy4, psy5, psy6, psy7, psy8]

function Avatars({ size = 'md' }: { size?: 'sm' | 'md' }) {
  return (
    <div className="flex shrink-0 -space-x-2" aria-hidden="true">
      {PSYCHOLOGISTS.map((src) => (
        <img
          key={src}
          src={src}
          alt=""
          width={40}
          height={40}
          loading="lazy"
          className={cn('rounded-full object-cover ring-2 ring-secondary', size === 'sm' ? 'size-8' : 'size-10')}
        />
      ))}
    </div>
  )
}

function DemoButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="rounded-full border border-primary bg-white px-3 py-1.5 font-semibold text-secondary hover:bg-primary/10">
      {children}
    </button>
  )
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export function FreeSessionPage() {
  const [lang, setLang] = useState<Lang>(readLang)
  const t = COPY[lang]
  const [step, setStep] = useState<Step>(1)
  const [values, setValues] = useState<FreeSessionFormValues>(emptyValues)
  const [errors, setErrors] = useState<FreeSessionFieldErrors>({})
  const [plan, setPlan] = useState<Plan>(emptyPlan)
  const [amountText, setAmountText] = useState('')
  const [trialSent, setTrialSent] = useState(false)
  const [shown, setShown] = useState<PlanField[]>([]) // fields whose errors may be shown
  const [serverPlanErrors, setServerPlanErrors] = useState<Partial<Record<PlanField, boolean>>>({})
  const commitShakeControls = useAnimationControls()
  const [submitting, setSubmitting] = useState(false)
  // State updates are not instant, so two quick clicks could both pass `submitting`; a ref blocks the second at once.
  const submitLock = useRef(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [whatsappUrl, setWhatsappUrl] = useState<string | null>(null)
  const formRef = useRef<HTMLFormElement>(null)

  useEffect(() => {
    const previousTitle = document.title
    const previousLang = document.documentElement.lang
    document.title = t.pageTitle
    document.documentElement.lang = lang
    return () => {
      document.title = previousTitle
      document.documentElement.lang = previousLang
    }
  }, [lang, t.pageTitle])

  function switchLang(next: Lang) {
    setLang(next)
    try {
      window.localStorage.setItem(LANG_KEY, next)
    } catch {
      /* storage unavailable: the choice lasts for this visit only */
    }
  }

  const update = <K extends keyof FreeSessionFormValues>(key: K, value: FreeSessionFormValues[K]) => {
    setValues((current) => ({ ...current, [key]: value }))
    setErrors((current) => (current[key as FreeSessionField] ? { ...current, [key]: undefined } : current))
  }
  const updatePlan = <K extends keyof Plan>(key: K, value: Plan[K]) => {
    setPlan((current) => ({ ...current, [key]: value }))
    setServerPlanErrors((current) => (current[key] ? { ...current, [key]: false } : current))
  }
  const setAmount = (amount: number | null) => {
    updatePlan('amount', amount)
    setAmountText(amount === null ? '' : String(amount))
  }

  const missing = validatePlan(plan)
  // Validator messages come in Indonesian; show them in the chosen language by field.
  const errorText = (field: FreeSessionField) => (errors[field] ? t.errors[field] : undefined)
  const planError = (field: PlanField) =>
    shown.includes(field) && (missing.includes(field) || serverPlanErrors[field]) ? t.errors[field] : undefined
  const describe = (field: FreeSessionField) => (errors[field] ? `${field}-error` : undefined)

  const focusFirstError = () =>
    window.requestAnimationFrame(() => {
      const target =
        formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]') ??
        formRef.current?.querySelector<HTMLElement>('[role="alert"]')
      try {
        target?.scrollIntoView?.({ block: 'center' })
      } catch {
        /* jsdom */
      }
      target?.focus({ preventScroll: true })
    })

  const goTo = (next: Step) => {
    setStep(next)
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      try {
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
      } catch {
        /* jsdom */
      }
    }
  }

  function nextFromPage1() {
    // Consent is on page 3, so it is not checked yet.
    const checked = validateFreeSessionSubmission({ ...values, agreed: true })
    if (!checked.ok) {
      setErrors(checked.errors)
      focusFirstError()
      return
    }
    setErrors({})
    goTo(2)
  }

  function nextFromPage2() {
    setShown((current) => [...new Set([...current, ...PAGE_2_FIELDS])])
    if (PAGE_2_FIELDS.some((field) => missing.includes(field))) {
      focusFirstError()
      return
    }
    setErrors((current) => (current.agreed ? { ...current, agreed: undefined } : current))
    goTo(3)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (step !== 3 || submitting || submitLock.current) return
    setFormError(null)
    setServerPlanErrors({})

    const checked = validateFreeSessionSubmission(values)
    if (!checked.ok && Object.keys(checked.errors).some((key) => key !== 'agreed')) {
      setErrors(checked.errors)
      goTo(1)
      focusFirstError()
      return
    }
    if (PAGE_2_FIELDS.some((field) => missing.includes(field))) {
      setShown((current) => [...new Set([...current, ...PAGE_2_FIELDS])])
      goTo(2)
      focusFirstError()
      return
    }
    setShown((current) => [...new Set([...current, ...PAGE_3_FIELDS])])
    setErrors(checked.ok ? {} : checked.errors)
    if (!checked.ok || PAGE_3_FIELDS.some((field) => missing.includes(field))) {
      if (missing.includes('commit')) {
        void commitShakeControls.start({
          x: [0, -7, 7, -5, 5, -2, 2, 0],
          transition: { duration: 0.36, ease: [0.23, 1, 0.32, 1] },
        })
      }
      focusFirstError()
      return
    }

    submitLock.current = true
    setSubmitting(true)
    let result: Awaited<ReturnType<typeof submitFreeSession>>
    try {
      result = await submitFreeSession(values, {
        intent: plan.intent as 'lanjut' | 'ragu',
        goal: plan.goal.trim(),
        sessions: Number(plan.sessions),
        fee: plan.amount ?? undefined,
        reason: plan.reason.trim(),
        committed: plan.commit,
        lang,
      })
    } finally {
      submitLock.current = false
      setSubmitting(false)
    }

    if (result.status === 'success') {
      setWhatsappUrl(waUrl(buildPlanMessage(t, lang, values, plan)))
      return
    }
    if (result.status === 'invalid') {
      const hasStep1Errors = Object.keys(result.errors).some((key) => key !== 'agreed')
      const failedPlanFields = result.planErrors
        ? (Object.keys(result.planErrors) as FreeSessionPlanField[])
            .filter((key) => Boolean(result.planErrors?.[key]))
            .map((key) => SERVER_PLAN_FIELD_MAP[key])
        : []

      if (hasStep1Errors) {
        setErrors(result.errors)
        goTo(1)
        focusFirstError()
        return
      }
      if (failedPlanFields.length > 0) {
        setErrors(result.errors)
        setShown((current) => [...new Set([...current, ...failedPlanFields])])
        setServerPlanErrors(Object.fromEntries(failedPlanFields.map((field) => [field, true])))
        goTo(failedPlanFields.some((field) => PAGE_2_FIELDS.includes(field)) ? 2 : 3)
        focusFirstError()
        return
      }
      if (Object.keys(result.errors).length > 0) {
        setErrors(result.errors)
        goTo(3)
        focusFirstError()
        return
      }
    }
    setFormError(result.status === 'rateLimited' || result.status === 'duplicate' ? result.message : t.networkError)
  }

  /** Hanya ingin satu sesi: data halaman 1 dicatat (supaya admin bisa menghubungi), tanpa mendaftar sesi gratis. */
  async function submitTrial() {
    if (submitting || submitLock.current) return
    setFormError(null)
    const checked = validateFreeSessionSubmission(values)
    if (!checked.ok && Object.keys(checked.errors).some((key) => key !== 'agreed')) {
      setErrors(checked.errors)
      goTo(1)
      focusFirstError()
      return
    }
    setErrors(checked.ok ? {} : checked.errors)
    if (!checked.ok) {
      focusFirstError()
      return
    }
    submitLock.current = true
    setSubmitting(true)
    let result: Awaited<ReturnType<typeof submitFreeSession>>
    try {
      result = await submitFreeSession(values, { intent: 'satu', lang })
    } finally {
      submitLock.current = false
      setSubmitting(false)
    }
    if (result.status === 'success') {
      setTrialSent(true)
      setWhatsappUrl(waUrl(t.wa.trial(values.name.trim())))
      return
    }
    if (result.status === 'invalid') {
      const hasStep1Errors = Object.keys(result.errors).some((key) => key !== 'agreed')
      setErrors(result.errors)
      if (hasStep1Errors) goTo(1)
      focusFirstError()
      return
    }
    setFormError(result.status === 'rateLimited' || result.status === 'duplicate' ? result.message : t.networkError)
  }

  function sendAnother() {
    setValues(emptyValues)
    setPlan(emptyPlan)
    setAmountText('')
    setTrialSent(false)
    setShown([])
    setServerPlanErrors({})
    setErrors({})
    setFormError(null)
    setWhatsappUrl(null)
    goTo(1)
  }

  const normalRange = `${rp(NORMAL_FEE[0], lang)}–${rp(NORMAL_FEE[1], lang)}`
  const feeTone: 'below' | 'normal' | 'above' =
    (plan.amount ?? 0) < NORMAL_FEE[0] ? 'below' : (plan.amount ?? 0) <= NORMAL_FEE[1] ? 'normal' : 'above'
  const feeMessage = feeTone === 'below' ? t.feeBelow(rp(TRANSPORT_FEE, lang)) : feeTone === 'normal' ? t.feeNormal : t.feeAbove
  const amountValid = amountOk(plan.amount)
  const needReason = reasonRequired(plan.amount)
  const shownStep = whatsappUrl ? 4 : step

  const langToggle = (
    <div
      role="group"
      aria-label="Bahasa / Language"
      className="relative inline-grid grid-cols-2 rounded-full bg-white/10 p-1 text-xs font-bold"
    >
      <motion.span
        aria-hidden="true"
        initial={false}
        animate={{ x: lang === 'en' ? '100%' : '0%' }}
        transition={SPRING}
        className="pointer-events-none absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-full bg-primary"
      />
      {(['id', 'en'] as const).map((code) => {
        const active = lang === code
        return (
          <button
            key={code}
            type="button"
            onClick={() => switchLang(code)}
            aria-pressed={active}
            className={cn(
              'relative z-10 rounded-full px-3 py-1.5 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
              active ? 'text-secondary' : 'text-white/80 hover:text-white',
            )}
          >
            {code === 'id' ? 'IND' : 'ENG'}
          </button>
        )
      })}
    </div>
  )

  return (
    <main className="min-h-screen bg-dominant lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      {/* ======================= Panel biru ======================= */}
      <aside className="relative bg-secondary px-6 py-6 text-white sm:px-10 lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto lg:px-14 lg:py-14">
        <div className="relative z-10 flex h-full flex-col gap-6 lg:gap-10">
          <div className="flex items-center justify-between gap-4">
            <Link to="/" className="rounded-md outline-none focus-visible:ring-2 focus-visible:ring-primary">
              <img src={logoUrl} alt="attentive." width={177} height={48} className="h-10 w-auto sm:h-12" />
            </Link>
            {langToggle}
          </div>

          <div className="space-y-3">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">{t.asideEyebrow}</p>
            <h1 className="text-2xl font-bold leading-tight outline-none sm:text-3xl lg:text-4xl" data-route-heading tabIndex={-1}>
              {t.asideTitle}
            </h1>
          </div>

          <div className="flex items-center gap-3">
            <Avatars size="sm" />
            <p className="text-xs leading-snug text-white/80 lg:text-sm">
              <strong className="block text-white">{t.teamTitle}</strong>
              <span className="hidden sm:inline">{t.teamBody}</span>
            </p>
          </div>

          <div className="lg:hidden">
            <Steps t={t} step={shownStep} compact />
          </div>
          <div className="hidden lg:block">
            <Steps t={t} step={shownStep} />
          </div>

          <div className="mt-auto hidden space-y-3 text-xs leading-relaxed text-white/70 lg:block">
            <p className="text-base font-bold text-primary">{t.tagline}</p>
            <p>
              <strong className="font-semibold text-white">{t.asideOrg}</strong>
              <br />
              {t.privacy}
            </p>
          </div>
        </div>
      </aside>

      {/* ======================= Formulir ======================= */}
      <section className="flex flex-col items-center px-4 py-6 sm:px-8 lg:py-14">
        <div className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-sm ring-1 ring-border sm:p-10">
          {whatsappUrl ? (
            <motion.div
              key="free-session-status"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={SPRING}
              className="space-y-5"
              role="status"
            >
              <img src={teamUrl} alt={t.teamAlt} width={900} height={791} loading="lazy" className="h-auto w-full rounded-xl object-cover" />
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">{t.thanks}</p>
              <h2 className="text-2xl font-bold text-secondary">{trialSent ? t.trialSentTitle : t.sentTitle}</h2>
              <p className="text-sm leading-relaxed text-muted-foreground">{trialSent ? t.trialSentBody : t.sentBody}</p>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center justify-center rounded-full bg-[#25D366] px-6 py-3.5 text-sm font-bold text-white transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary focus-visible:ring-offset-2"
              >
                {t.toWhatsapp}
              </a>
              <button type="button" onClick={sendAnother} className={secondaryButton}>
                {t.sendAgain}
              </button>
            </motion.div>
          ) : (
            <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-6" aria-label={t.formTitle}>
              {DEMO_TOOLS ? (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-primary bg-primary/5 p-3 text-xs">
                  <span className="font-bold text-secondary">Mode uji:</span>
                  <DemoButton onClick={() => { setValues((v) => ({ ...demoValues, agreed: v.agreed })); setErrors({}); if (step === 1) goTo(2) }}>
                    Isi halaman 1
                  </DemoButton>
                  <DemoButton onClick={() => { setValues((v) => ({ ...v, eligible: 'baru' })); setPlan((p) => ({ ...p, ...demoPlanPage2 })); goTo(step === 1 ? 2 : step) }}>
                    Isi halaman 2
                  </DemoButton>
                  <DemoButton onClick={() => { setPlan((p) => ({ ...p, ...demoPlanPage3 })); setAmountText(String(demoPlanPage3.amount ?? '')); update('agreed', true) }}>
                    Isi halaman 3
                  </DemoButton>
                  {([1, 2, 3] as Step[]).map((n) => (
                    <DemoButton key={n} onClick={() => { if (n > 1) update('eligible', 'baru'); goTo(n) }}>
                      Ke {n}
                    </DemoButton>
                  ))}
                </div>
              ) : null}

              {/* Honeypot: hidden from people and assistive tech; bots fill it. */}
              <div className="absolute -left-[9999px] h-0 w-0 overflow-hidden" aria-hidden="true">
                <input
                  type="text"
                  name="website"
                  tabIndex={-1}
                  readOnly
                  autoComplete="new-password"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  data-form-type="other"
                  value={values.website}
                  onChange={(event) => update('website', event.target.value)}
                />
              </div>

              {/* ============================ HALAMAN 1 · Tentang kamu ============================ */}
              {step === 1 ? (
                <motion.div
                  key="step-1"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={SPRING}
                  className="space-y-6"
                >
                  <div className="space-y-2">
                    <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">{t.welcome}</p>
                    <h2 className="text-2xl font-bold text-secondary">{t.formTitle}</h2>
                    <p className="text-sm leading-relaxed text-muted-foreground">{t.formIntro}</p>
                    <p className="text-xs leading-relaxed text-muted-foreground lg:hidden">
                      {t.formIntroSmall} {t.privacy}
                    </p>
                  </div>

                  <fieldset className="space-y-3">
                    <legend className="mb-3 text-sm font-semibold text-secondary">
                      {t.eligibleLegend} <Required />
                    </legend>
                    <Choice name="eligible" value="baru" checked={values.eligible === 'baru'} onChange={() => update('eligible', 'baru')} title={t.eligibleNew[0]} subtitle={t.eligibleNew[1]} invalid={Boolean(errors.eligible)} />
                    <Choice name="eligible" value="lama" checked={values.eligible === 'lama'} onChange={() => update('eligible', 'lama')} title={t.eligibleOld[0]} subtitle={t.eligibleOld[1]} invalid={Boolean(errors.eligible)} />
                    <ErrorText>{errorText('eligible')}</ErrorText>
                  </fieldset>

                  {values.eligible === 'lama' ? (
                    <div className="space-y-3 rounded-xl bg-muted-background p-5" role="status">
                      <p className="text-sm font-bold text-secondary">{t.oldTitle}</p>
                      <p className="text-sm text-muted-foreground">{t.oldBody}</p>
                      <a href={FREE_SESSION_BOOKING_URL} target="_blank" rel="noopener noreferrer" className="inline-flex rounded-full bg-primary px-6 py-3 text-sm font-bold text-white">
                        {t.booking}
                      </a>
                    </div>
                  ) : null}

                  {values.eligible === 'baru' ? (
                    <div className="space-y-5">
                      <Field id="name" label={t.name} optionalText={t.optional} error={errorText('name')}>
                        <input id="name" name="name" type="text" maxLength={80} autoComplete="name" placeholder={t.namePh} value={values.name} onChange={(event) => update('name', event.target.value)} aria-invalid={Boolean(errors.name)} aria-describedby={describe('name')} className={fieldClass} />
                      </Field>

                      <Field id="age" label={t.age} optionalText={t.optional} error={errorText('age')}>
                        <input id="age" name="age" type="number" inputMode="numeric" min={15} max={99} placeholder={t.agePh} value={values.age} onChange={(event) => update('age', event.target.value)} aria-invalid={Boolean(errors.age)} aria-describedby={describe('age')} className={fieldClass} />
                      </Field>

                      <Field id="phone" label={t.phone} optionalText={t.optional} error={errorText('phone')}>
                        <input id="phone" name="phone" type="tel" inputMode="numeric" maxLength={18} autoComplete="tel" placeholder={t.phonePh} value={values.phone} onChange={(event) => update('phone', event.target.value.replace(/[^\d+\s-]/g, ''))} aria-invalid={Boolean(errors.phone)} aria-describedby={describe('phone')} className={fieldClass} />
                      </Field>

                      <Field id="email" label={t.email} optionalText={t.optional} error={errorText('email')}>
                        <input id="email" name="email" type="email" maxLength={120} autoComplete="email" placeholder={t.emailPh} value={values.email} onChange={(event) => update('email', event.target.value)} aria-invalid={Boolean(errors.email)} aria-describedby={describe('email')} className={fieldClass} />
                      </Field>

                      <Field id="gender" label={t.gender} optional optionalText={t.optional} error={errorText('gender')}>
                        <select id="gender" name="gender" value={values.gender} onChange={(event) => update('gender', event.target.value)} aria-invalid={Boolean(errors.gender)} aria-describedby={describe('gender')} className={fieldClass}>
                          <option value="">{t.genderNone}</option>
                          {FREE_SESSION_GENDER_OPTIONS.map((option) => (
                            <option key={option.id} value={option.id}>
                              {lang === 'en' ? GENDER_EN[option.id] : option.label}
                            </option>
                          ))}
                        </select>
                      </Field>

                      <Field id="keluhan" label={t.keluhan} optionalText={t.optional} hint={t.keluhanHint} error={errorText('keluhan')}>
                        <select id="keluhan" name="keluhan" value={values.keluhan} onChange={(event) => update('keluhan', event.target.value)} aria-invalid={Boolean(errors.keluhan)} aria-describedby={describe('keluhan')} className={fieldClass}>
                          <option value="" disabled>
                            {t.keluhanPick}
                          </option>
                          {FREE_SESSION_KELUHAN_OPTIONS.map((option) => (
                            <option key={option.id} value={option.id}>
                              {keluhanText(option.id, lang)}
                            </option>
                          ))}
                        </select>
                      </Field>

                      <Field id="keluhanDetail" label={t.detail} optional optionalText={t.optional} error={errorText('keluhanDetail')}>
                        <textarea id="keluhanDetail" name="keluhanDetail" rows={4} maxLength={FREE_SESSION_MAX_DETAIL_LENGTH} placeholder={t.detailPh} value={values.keluhanDetail} onChange={(event) => update('keluhanDetail', event.target.value)} aria-invalid={Boolean(errors.keluhanDetail)} aria-describedby={describe('keluhanDetail')} className={fieldClass} />
                        <p className="text-right text-xs text-muted-foreground" aria-live="polite">
                          {values.keluhanDetail.length} / {FREE_SESSION_MAX_DETAIL_LENGTH}
                        </p>
                      </Field>

                      <button type="button" onClick={nextFromPage1} className={primaryButton}>
                        {t.next} →
                      </button>
                    </div>
                  ) : null}
                </motion.div>
              ) : null}

              {/* ============================ HALAMAN 2 · Rencanamu ============================ */}
              {step === 2 ? (
                <motion.div
                  key="step-2"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={SPRING}
                  className="space-y-7"
                >
                  <PageHeading step={2} title={t.p2Title} t={t}>
                    {t.p2Body}
                  </PageHeading>

                  <section aria-labelledby="notice-title" className="rounded-2xl border-2 border-primary bg-primary/5 p-5">
                    <h3 id="notice-title" className="text-base font-bold text-secondary">
                      {t.noticeTitle}
                    </h3>
                    <ul className="mt-3 space-y-2.5">
                      {t.notice.map(([title, body]) => (
                        <li key={title} className="flex gap-3 text-sm leading-relaxed">
                          <span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" />
                          <span>
                            <strong className="text-secondary">{title}</strong>{' '}
                            <span className="text-muted-foreground">{body}</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </section>

                  <fieldset className="space-y-3">
                    <legend className="mb-3 text-sm font-semibold text-secondary">
                      {t.intentLegend} <Required />
                    </legend>
                    {(
                      [
                        ['lanjut', t.intentYes],
                        ['ragu', t.intentMaybe],
                        ['satu', t.intentTrial],
                      ] as const
                    ).map(([value, [title, subtitle]]) => (
                      <Choice key={value} name="intent" value={value} checked={plan.intent === value} onChange={() => updatePlan('intent', value)} title={title} subtitle={subtitle} invalid={Boolean(planError('intent'))} />
                    ))}
                    {plan.intent !== 'satu' ? <ErrorText>{planError('intent')}</ErrorText> : null}
                    <Why title={t.why}>{t.intentWhy}</Why>
                  </fieldset>

                  {plan.intent === 'satu' ? (
                    <div className="space-y-3 rounded-xl bg-muted-background p-5" role="status">
                      <p className="text-sm font-bold text-secondary">{t.trialTitle}</p>
                      <p className="text-sm leading-relaxed text-muted-foreground">{t.trialBody}</p>
                      <div className="space-y-2">
                        <label className="flex cursor-pointer items-start gap-3 text-sm text-secondary">
                          <input id="agreed" type="checkbox" checked={values.agreed} onChange={(event) => update('agreed', event.target.checked)} aria-invalid={Boolean(errors.agreed)} aria-describedby={describe('agreed')} className="mt-1 size-4 accent-primary" />
                          <span>
                            {t.trialAgreed} <Required />
                          </span>
                        </label>
                        <ErrorText id="agreed-error">{errorText('agreed')}</ErrorText>
                      </div>
                      {formError ? (
                        <p role="alert" className="rounded-lg bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive">
                          {formError}
                        </p>
                      ) : null}
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <button type="button" onClick={submitTrial} disabled={submitting} className="inline-flex justify-center rounded-full bg-primary px-6 py-3 text-sm font-bold text-white disabled:opacity-60">
                          {submitting ? t.submitting : t.trialSubmit}
                        </button>
                        <a href={FREE_SESSION_BOOKING_URL} target="_blank" rel="noopener noreferrer" className="inline-flex justify-center rounded-full border border-border bg-white px-6 py-3 text-sm font-semibold text-secondary">
                          {t.trialBooking}
                        </a>
                      </div>
                      <div className="space-y-1 border-t border-border pt-3">
                        <p className="text-sm text-secondary">{t.trialOpenText}</p>
                        <button type="button" onClick={() => updatePlan('intent', 'ragu')} className="text-sm font-bold text-primary underline underline-offset-4">
                          {t.trialOpen} →
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="space-y-3 rounded-2xl border-2 border-primary bg-primary/5 p-5">
                        <span className="inline-flex items-center gap-2 rounded-full bg-primary px-3 py-1 text-xs font-bold uppercase tracking-[0.15em] text-white">
                          <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                            <circle cx="12" cy="12" r="9" />
                            <circle cx="12" cy="12" r="5" />
                            <circle cx="12" cy="12" r="1.2" fill="currentColor" />
                          </svg>
                          {t.goalBadge}
                        </span>
                        <label htmlFor="goal" className="block text-base font-bold leading-snug text-secondary">
                          {t.goal} <Required />
                        </label>
                        <textarea id="goal" rows={3} maxLength={FREE_SESSION_GOAL_MAX} placeholder={GOAL_EXAMPLES[lang][values.keluhan] ?? t.goalPhDefault} value={plan.goal} onChange={(event) => updatePlan('goal', event.target.value)} aria-invalid={Boolean(planError('goal'))} className={cn(fieldClass, 'text-base')} />
                        <ErrorText>{planError('goal')}</ErrorText>
                        <p className="text-xs leading-relaxed text-secondary/80">{t.goalProgress}</p>
                        <Why title={t.why}>{t.goalWhy}</Why>
                      </div>

                      <fieldset className="space-y-2">
                        <legend className="mb-3 text-sm font-semibold text-secondary">
                          {t.sessions} <Required />
                        </legend>
                        <div className="grid grid-cols-5 gap-2">
                          {t.sessionOptions.map(([n]) => (
                            <label
                              key={n}
                              className={cn(
                                'flex cursor-pointer flex-col items-center rounded-xl border py-3 text-secondary transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary',
                                plan.sessions === n ? 'border-primary bg-primary text-white' : planError('sessions') ? 'border-destructive/60' : 'border-border hover:bg-muted-background',
                              )}
                            >
                              <input type="radio" name="sessions" value={n} checked={plan.sessions === n} onChange={() => updatePlan('sessions', n as Plan['sessions'])} aria-invalid={Boolean(planError('sessions')) || undefined} className="sr-only" />
                              <span className="text-lg font-bold leading-none">{n}</span>
                              <span className={cn('mt-1 text-[11px]', plan.sessions === n ? 'text-white/90' : 'text-muted-foreground')}>{t.sessionsUnit}</span>
                            </label>
                          ))}
                        </div>
                        {(() => {
                          const picked = t.sessionOptions.find(([n]) => n === plan.sessions)
                          return picked ? (
                            <p className="rounded-xl bg-primary/5 px-4 py-3 text-sm leading-relaxed text-secondary" aria-live="polite">
                              <strong>{picked[1]}.</strong>{' '}
                              <span className="text-muted-foreground">{picked[2]}</span>
                            </p>
                          ) : null
                        })()}
                        <p className="text-xs text-muted-foreground">{t.sessionsHint}</p>
                        <ErrorText>{planError('sessions')}</ErrorText>
                      </fieldset>

                      <button type="button" onClick={nextFromPage2} className={primaryButton}>
                        {t.next} →
                      </button>
                    </>
                  )}

                  <button type="button" onClick={() => goTo(1)} className={secondaryButton}>
                    ← {t.back}
                  </button>
                </motion.div>
              ) : null}

              {/* ============================ HALAMAN 3 · Sesi lanjutan ============================ */}
              {step === 3 ? (
                <motion.div
                  key="step-3"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={SPRING}
                  className="space-y-7"
                >
                  <PageHeading step={3} title={t.p3Title} t={t} />

                  <div className="rounded-2xl bg-secondary p-5 text-white">
                    <p className="text-base font-bold text-primary">{t.firstFree}</p>
                    <p className="mt-1 text-sm leading-relaxed text-white/90">{t.firstFreeBody}</p>
                  </div>

                  <div className="space-y-4">
                    <p className="text-sm leading-relaxed text-muted-foreground">{t.feeBody}</p>
                    <div className="rounded-xl border-l-4 border-primary bg-primary/5 px-4 py-3">
                      <p className="text-sm font-bold text-secondary">{t.principleTitle}</p>
                      <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-secondary">
                        {t.principle.map((line) => {
                          const [lead, ...rest] = line.split('. ')
                          return (
                            <li key={line}>
                              <strong className="font-semibold">{lead}.</strong> {rest.join('. ')}
                            </li>
                          )
                        })}
                      </ul>
                    </div>

                    <label htmlFor="amount" className="block pt-1 text-sm font-semibold text-secondary">
                      {t.feeLabel} <Required />
                    </label>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-secondary" aria-hidden="true">Rp</span>
                      <input
                        id="amount"
                        type="text"
                        inputMode="numeric"
                        value={amountText}
                        placeholder={t.feePh}
                        onChange={(event) => {
                          const digits = event.target.value.replace(/\D+/g, '').slice(0, 7)
                          setAmountText(digits)
                          updatePlan('amount', digits === '' ? null : Number(digits))
                        }}
                        aria-invalid={Boolean(planError('amount'))}
                        aria-describedby="amount-hint"
                        className={cn(fieldClass, 'max-w-[200px] text-lg font-bold')}
                      />
                    </div>
                    <input
                      type="range"
                      aria-label={t.feeLabel}
                      min={0}
                      max={SLIDER_STOPS.length - 1}
                      step={1}
                      value={plan.amount === null ? 0 : stopIndex(plan.amount)}
                      aria-valuetext={plan.amount === null ? t.feePh : rp(plan.amount, lang)}
                      onChange={(event) => setAmount(SLIDER_STOPS[Number(event.target.value)])}
                      className={cn('w-full accent-primary', plan.amount === null && 'opacity-50')}
                    />
                    <div className="relative h-9 text-xs text-muted-foreground">
                      <span
                        aria-hidden="true"
                        className="absolute top-0 h-1.5 rounded-full bg-primary/40"
                        style={{ left: `${stopPercent(NORMAL_FEE[0])}%`, width: `${stopPercent(NORMAL_FEE[1]) - stopPercent(NORMAL_FEE[0])}%` }}
                      />
                      <span className="absolute left-0 top-3">{rp(FEE_MIN, lang)}</span>
                      <span className="absolute right-0 top-3">{rp(FEE_MAX, lang)}</span>
                    </div>
                    <p className="flex items-center gap-2 text-xs text-secondary">
                      <span aria-hidden="true" className="inline-block h-1.5 w-6 rounded-full bg-primary/40" />
                      <span>
                        <strong className="font-semibold">{t.feeNormalLabel}:</strong> {normalRange}
                      </span>
                    </p>
                    <p id="amount-hint" className="text-xs leading-relaxed text-muted-foreground">
                      {t.feeHint}
                    </p>
                    {amountValid ? (
                      <p className={cn('rounded-xl px-4 py-3 text-sm leading-relaxed text-secondary', feeTone === 'below' ? 'bg-muted-background' : 'bg-primary/10')}>
                        {feeMessage}
                      </p>
                    ) : null}
                    <ErrorText>{planError('amount')}</ErrorText>

                    <div className="space-y-2 pt-2">
                      <label htmlFor="reason" className="block text-sm font-semibold text-secondary">
                        {t.reason} {needReason ? <Required /> : <span className="font-normal text-muted-foreground">{t.optional}</span>}
                      </label>
                      <textarea id="reason" rows={2} maxLength={FREE_SESSION_REASON_MAX} placeholder={t.reasonPh} value={plan.reason} onChange={(event) => updatePlan('reason', event.target.value)} aria-invalid={Boolean(planError('reason'))} aria-describedby="reason-hint" className={fieldClass} />
                      <p id="reason-hint" className="text-xs text-muted-foreground">
                        {needReason ? t.reasonRequired(rp(LOW_FEE_REASON_THRESHOLD, lang)) : t.reasonHint}
                      </p>
                      <ErrorText>{planError('reason')}</ErrorText>
                    </div>
                  </div>

                  <Simulation t={t} lang={lang} plan={plan} />

                  <div
                    className={cn(
                      'space-y-3 rounded-2xl bg-secondary p-5 text-white transition-shadow sm:p-6',
                      planError('commit') && 'ring-2 ring-destructive ring-offset-2',
                    )}
                  >
                    <h3 className="text-lg font-bold">{t.commitTitle}</h3>
                    <p className="text-sm leading-relaxed text-white/80">{t.commitBody}</p>
                    <ol className="space-y-2 text-sm leading-relaxed">
                      {t.commitItems.map((item, index) => (
                        <li key={item} className="flex gap-3">
                          <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center rounded-full bg-primary text-xs font-bold text-secondary">
                            {index + 1}
                          </span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ol>
                    <motion.div animate={commitShakeControls}>
                      <label
                        className={cn(
                          'flex cursor-pointer items-start gap-3 rounded-xl border-2 p-4 text-sm leading-relaxed transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary',
                          plan.commit
                            ? 'border-primary bg-white/10'
                            : planError('commit')
                              ? 'border-red-400 bg-red-500/20 ring-2 ring-red-400/40'
                              : 'border-white/35 bg-white/5 hover:border-white/60 hover:bg-white/10',
                        )}
                      >
                        <input
                          id="commit"
                          type="checkbox"
                          checked={plan.commit}
                          onChange={(event) => updatePlan('commit', event.target.checked)}
                          aria-invalid={Boolean(planError('commit'))}
                          aria-describedby={planError('commit') ? 'commit-error' : undefined}
                          className="mt-0.5 size-5 shrink-0 accent-primary"
                        />
                        <span className="font-semibold text-white">
                          {t.commit}{' '}
                          <span aria-hidden="true" className="font-bold text-red-300">
                            *
                          </span>
                        </span>
                      </label>
                    </motion.div>
                    {planError('commit') ? (
                      <div
                        id="commit-error"
                        role="alert"
                        className="flex items-start gap-2.5 rounded-xl border border-red-400/80 bg-red-500/25 px-3.5 py-2.5 text-sm font-semibold text-red-100"
                      >
                        <svg
                          aria-hidden="true"
                          viewBox="0 0 20 20"
                          fill="currentColor"
                          className="mt-0.5 size-4 shrink-0 text-red-300"
                        >
                          <path
                            fillRule="evenodd"
                            d="M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-8-5a.75.75 0 0 1 .75.75v4.5a.75.75 0 0 1-1.5 0v-4.5A.75.75 0 0 1 10 5Zm0 10a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z"
                            clipRule="evenodd"
                          />
                        </svg>
                        <span>{planError('commit')}</span>
                      </div>
                    ) : null}
                    <details className="text-xs text-white/70">
                      <summary className="cursor-pointer font-semibold text-white">{t.research}</summary>
                      <p className="mt-2 leading-relaxed">{t.commitWhy}</p>
                    </details>
                  </div>

                  <div className="space-y-2">
                    <label
                      className={cn(
                        'flex cursor-pointer items-start gap-3 rounded-xl border p-4 text-sm text-secondary transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary',
                        values.agreed
                          ? 'border-primary bg-primary/5'
                          : errors.agreed
                            ? 'border-destructive bg-destructive/5'
                            : 'border-border hover:bg-muted-background',
                      )}
                    >
                      <input id="agreed" type="checkbox" checked={values.agreed} onChange={(event) => update('agreed', event.target.checked)} aria-invalid={Boolean(errors.agreed)} aria-describedby={describe('agreed')} className="mt-0.5 size-5 shrink-0 accent-primary" />
                      <span className="font-medium leading-relaxed">
                        {t.agreed} <Required />
                      </span>
                    </label>
                    <ErrorText id="agreed-error">{errorText('agreed')}</ErrorText>
                  </div>

                  {planError('commit') || errorText('agreed') ? (
                    <div
                      data-testid="step3-submit-warning"
                      role="alert"
                      className="flex items-start gap-2.5 rounded-xl border border-destructive/50 bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive"
                    >
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 20 20"
                        fill="currentColor"
                        className="mt-0.5 size-4 shrink-0 text-destructive"
                      >
                        <path
                          fillRule="evenodd"
                          d="M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-8-5a.75.75 0 0 1 .75.75v4.5a.75.75 0 0 1-1.5 0v-4.5A.75.75 0 0 1 10 5Zm0 10a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z"
                          clipRule="evenodd"
                        />
                      </svg>
                      <span>{planError('commit') ? t.commitSubmitWarning : t.agreedSubmitWarning}</span>
                    </div>
                  ) : null}

                  {formError ? (
                    <p role="alert" className="rounded-lg bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive">
                      {formError}
                    </p>
                  ) : null}

                  <div className="space-y-3">
                    <button type="submit" disabled={submitting} className={primaryButton}>
                      {submitting ? t.submitting : t.submit}
                    </button>
                    <p className="text-center text-xs text-muted-foreground">{t.submitNote}</p>
                    <button type="button" onClick={() => goTo(2)} className={secondaryButton}>
                      ← {t.back}
                    </button>
                  </div>
                </motion.div>
              ) : null}

              {step > 1 ? (
                <details className="border-t border-border pt-4 text-xs text-muted-foreground">
                  <summary className="cursor-pointer font-semibold text-secondary">{t.references}</summary>
                  <ul className="mt-3 space-y-2">
                    {REFERENCES.map((reference) => (
                      <li key={reference} className="break-words pl-6 -indent-6 leading-relaxed">
                        <Apa text={reference} />
                      </li>
                    ))}
                  </ul>
                </details>
              ) : null}
            </form>
          )}
        </div>
        <p className="mt-4 max-w-xl text-center text-xs leading-relaxed text-muted-foreground">{t.emergency}</p>
        <p className="mt-2 text-center text-sm font-bold text-primary lg:hidden">{t.tagline}</p>
      </section>
    </main>
  )
}
