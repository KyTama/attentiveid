import { describe, expect, test } from 'bun:test'
import { applyDashboardEdit, effectiveFields, formatCitation, mergeSynced, missingDetails, publicationSlug, relatedScore, type ArticleFields, type Layered } from './publication'

const base: ArticleFields = { title: 'Skala kontrol diri', authors: 'HH Arifin, MN Milla', year: 2020, venue: 'Jurnal Psikologi Sosial 18 (2)', abstract: '', doi: '10.7454/jps.2020.18', citations: 169, scholarUrl: '' }
const record: Layered<ArticleFields> = { synced: base, edits: {}, source: 'sync' }

describe('the two layers', () => {
  test('an edit is shown, survives a sync, and can be hidden without being lost', () => {
    const edited = applyDashboardEdit(record, 'edit', { ...base, abstract: 'Ditulis admin' })
    expect(edited.edits).toEqual({ abstract: 'Ditulis admin' })
    const synced = { ...edited, synced: mergeSynced(edited.synced, { abstract: 'Dari registry', citations: 200 }) }
    expect(effectiveFields(synced)).toMatchObject({ abstract: 'Ditulis admin', citations: 200 })
    const hidden = applyDashboardEdit(synced, 'sync', {})
    expect(effectiveFields(hidden).abstract).toBe('Dari registry')
    expect(hidden.edits.abstract).toBe('Ditulis admin')
  })

  test('typing the synced value again removes the edit', () => {
    const edited = applyDashboardEdit(record, 'edit', { title: 'Lain' })
    expect(applyDashboardEdit(edited, 'edit', { title: base.title }).edits).toEqual({})
  })

  test('a sync never lowers a number or replaces text that is there', () => {
    expect(mergeSynced(base, { citations: 100, title: 'Other', year: 2021, abstract: 'A' })).toEqual({ ...base, abstract: 'A' })
  })
})

describe('helpers', () => {
  test('citations', () => {
    expect(formatCitation(base, 'APA 7')).toBe('Arifin, H. H., & Milla, M. N. (2020). Skala kontrol diri. Jurnal Psikologi Sosial 18 (2). https://doi.org/10.7454/jps.2020.18')
    expect(formatCitation(base, 'IEEE')).toContain('H. H. Arifin, M. N. Milla,')
    expect(formatCitation(base, 'BibTeX')).toContain('@article{arifin2020,')
  })

  test('slug, missing details and related score', () => {
    expect(publicationSlug('Sin, divine forgiveness: Disrupting!')).toBe('sin-divine-forgiveness-disrupting')
    expect(missingDetails({ ...base, doi: '' })).toEqual(['abstract', 'doi'])
    const from = { title: 'Militant extremist mindset', authors: 'HH Arifin, MN Milla', researcherIds: ['h'] }
    expect(relatedScore(from, { title: 'Extremist mindset scale', authors: 'MN Milla', researcherIds: ['h'] }, ['Haykal Arifin'])).toBe(9)
  })
})
