import { describe, expect, it } from 'vitest'
import { FIT_QUESTIONS, fitSummary, matchPsychologists } from '../src/features/psychologists/fit'

const person = (slug: string, supportArea: string, specializations: string[], extra: Record<string, unknown> = {}) => ({ slug, name: slug, supportArea, specializations, ...extra })
const people = [
  person('adult-anxiety', 'adultClinical', ['Kecemasan', 'Depresi'], { experienceYears: 4 }),
  person('child-trauma', 'childAdolescent', ['Trauma masa kanak-kanak', 'Pola asuh remaja'], { experienceYears: 10 }),
  person('researcher', 'psychologyScientist', ['Kecemasan']),
  person('full', 'adultClinical', ['Kecemasan'], { acceptingNewClients: false }),
]

describe('find your fit', () => {
  it('sorts by what profiles list and never suggests researchers or full calendars', () => {
    expect(matchPsychologists(people, { who: 'self', concern: 'anxiety' }).map((match) => match.person.slug)).toEqual(['adult-anxiety'])
    expect(matchPsychologists(people, { who: 'child', concern: 'anxiety' }).map((match) => match.person.slug)).toEqual(['child-trauma'])
    expect(matchPsychologists(people, { concern: 'unsure' })).toEqual([])
  })

  it('has six questions and puts the answers in words', () => {
    expect(FIT_QUESTIONS).toHaveLength(6)
    expect(fitSummary({ who: 'teen', language: 'en' }, 'en')).toBe('- Who is the support for? A teenager\n- Session language? English')
  })
})
