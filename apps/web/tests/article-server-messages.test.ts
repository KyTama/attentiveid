import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ENGLISH_MESSAGE } from '../src/features/articles/server-messages'

describe('article messages on English pages', () => {
  it('has an English sentence for every message the article routes send', () => {
    const route = readFileSync(resolve(process.cwd(), '../api/src/routes/article-extras.routes.ts'), 'utf8')
    const sent = [...route.matchAll(/fail\(set, \d{3}, '([^']+)'\)/g)].map((match) => match[1]!)
    expect(sent.length).toBeGreaterThan(5)
    expect(sent.filter((message) => !ENGLISH_MESSAGE[message])).toEqual([])
  })
})
