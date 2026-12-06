import { afterAll, describe, expect, it } from 'bun:test'
import { eq } from 'drizzle-orm'
import postgres from 'postgres'
import { drizzle } from 'drizzle-orm/postgres-js'
import * as schema from '../db/schema'
import { createUpdateLogFilesRepository } from './update-log-files.repository'
import { createUpdateLogRepository } from './update-log.repository'

/** Attached files against a real database (skipped when none is reachable). */
const databaseUrl = process.env.DATABASE_URL
const reachable = await (async () => {
  if (!databaseUrl) return false
  const probe = postgres(databaseUrl, { max: 1, connect_timeout: 2 })
  try {
    await probe`select 1 from update_log_files limit 1`
    return true
  } catch {
    return false
  } finally {
    await probe.end({ timeout: 1 }).catch(() => undefined)
  }
})()

describe.skipIf(!reachable)('update history files against a real database', () => {
  const client = postgres(databaseUrl as string, { max: 2 })
  const db = drizzle(client, { schema })
  const files = createUpdateLogFilesRepository(db)
  const entries = createUpdateLogRepository(db)
  const entry = `it-${crypto.randomUUID().slice(0, 8)}`
  const created: string[] = []

  afterAll(async () => {
    await db.delete(schema.updateLogFiles).where(eq(schema.updateLogFiles.entryId, entry))
    for (const id of created) await entries.delete(id)
    await client.end({ timeout: 2 })
  })

  it('keeps the bytes, lists without them, and tracks the Drive copy', async () => {
    const bytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3])
    const [id] = await files.add(entry, [{ name: 'a.png', mimeType: 'image/png', data: bytes }, { name: 'b.txt', mimeType: 'text/plain', data: Buffer.from('hi') }], 'tester')
    expect((await files.get(id!))?.data.equals(bytes)).toBe(true)
    expect((await files.namesOf(entry)).sort()).toEqual(['a.png', 'b.txt'])

    const listed = (await files.listFor([entry])).get(entry)!
    expect(listed.map((file) => [file.name, file.size, file.inDrive])).toEqual([['a.png', 7, false], ['b.txt', 2, false]])

    const pending = await files.pending(entry)
    expect(pending.files).toHaveLength(2)
    expect(pending.folderId).toBeNull()
    await files.markCopied(entry, 'folder-1', [id!])
    const after = await files.pending(entry)
    expect(after.files.map((file) => file.name)).toEqual(['b.txt'])
    expect(after.folderId).toBe('folder-1')

    expect(await files.remove(id!)).toBe(true)
    expect(await files.remove(id!)).toBe(false)
  })

  it('returns the id of a new typed entry', async () => {
    const id = await entries.save({ commitId: null, at: new Date().toISOString(), title: 'Files test entry', detail: '', removed: false, updatedBy: 'tester' })
    expect(typeof id).toBe('string')
    created.push(id as string)
    expect((await entries.list()).some((edit) => edit.id === id)).toBe(true)
  })
})
