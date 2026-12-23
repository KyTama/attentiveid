import { and, desc, eq, gt, isNull } from 'drizzle-orm'
import type { MeasureFileInfo, MeasureRequestDto, MeasureRequestInput, MeasureRequestStatus } from '@attentiveid/shared'
import { db as defaultDb } from '../db'
import { measureFiles, measureRequests } from '../db/schema'

export type MeasureRequestRecord = MeasureRequestDto & { lang: 'id' | 'en' }

export interface MeasureDecision {
  status: MeasureRequestStatus
  tokenHash: string | null
  linkExpiresAt: Date | null
  decidedAt: Date | null
  decidedBy: string | null
}

export interface MeasuresRepository {
  fileInfo(measure: string): Promise<MeasureFileInfo | null>
  fileData(measure: string): Promise<Buffer | null>
  saveFile(measure: string, fileName: string, data: Buffer): Promise<void>
  /** Takes the file away, which closes the request page again. Requests stay. */
  removeFile(measure: string): Promise<boolean>
  createRequest(measure: string, code: string, input: MeasureRequestInput): Promise<MeasureRequestRecord>
  listRequests(): Promise<MeasureRequestRecord[]>
  getRequest(id: string): Promise<MeasureRequestRecord | null>
  findByTokenHash(tokenHash: string): Promise<MeasureRequestRecord | null>
  /** Sets the decision and forgets any earlier download, so a new link starts unused. */
  decide(id: string, decision: MeasureDecision): Promise<void>
  /** Uses up the link. True for exactly one caller. */
  claimDownload(tokenHash: string, now: Date): Promise<boolean>
  removeRequest(id: string): Promise<boolean>
}

const iso = (value: string | null) => (value ? new Date(value).toISOString() : null)

const toRecord = (row: typeof measureRequests.$inferSelect): MeasureRequestRecord => ({
  id: row.id,
  measure: row.measure,
  code: row.code,
  name: row.name,
  email: row.email,
  institution: row.institution,
  purpose: row.purpose,
  lang: row.lang === 'en' ? 'en' : 'id',
  status: row.status as MeasureRequestStatus,
  createdAt: iso(row.createdAt)!,
  decidedAt: iso(row.decidedAt),
  decidedBy: row.decidedBy,
  linkExpiresAt: iso(row.linkExpiresAt),
  downloadedAt: iso(row.downloadedAt),
})

export const createMeasuresRepository = (database: typeof defaultDb = defaultDb): MeasuresRepository => ({
  async fileInfo(measure) {
    const [row] = await database
      .select({ fileName: measureFiles.fileName, byteSize: measureFiles.byteSize, updatedAt: measureFiles.updatedAt })
      .from(measureFiles)
      .where(eq(measureFiles.measure, measure))
    return row ? { ...row, updatedAt: iso(row.updatedAt)! } : null
  },
  async fileData(measure) {
    const [row] = await database.select({ data: measureFiles.data }).from(measureFiles).where(eq(measureFiles.measure, measure))
    return row?.data ?? null
  },
  async saveFile(measure, fileName, data) {
    const values = { fileName, data, byteSize: data.byteLength, updatedAt: new Date().toISOString() }
    await database.insert(measureFiles).values({ measure, ...values }).onConflictDoUpdate({ target: measureFiles.measure, set: values })
  },
  async removeFile(measure) {
    const rows = await database.delete(measureFiles).where(eq(measureFiles.measure, measure)).returning({ measure: measureFiles.measure })
    return rows.length > 0
  },
  async createRequest(measure, code, input) {
    const [row] = await database
      .insert(measureRequests)
      .values({ measure, code, name: input.name, email: input.email, institution: input.institution, purpose: input.purpose, lang: input.lang })
      .returning()
    return toRecord(row!)
  },
  async listRequests() {
    const rows = await database.select().from(measureRequests).orderBy(desc(measureRequests.createdAt)).limit(500)
    return rows.map(toRecord)
  },
  async getRequest(id) {
    const [row] = await database.select().from(measureRequests).where(eq(measureRequests.id, id))
    return row ? toRecord(row) : null
  },
  async findByTokenHash(tokenHash) {
    const [row] = await database.select().from(measureRequests).where(eq(measureRequests.tokenHash, tokenHash))
    return row ? toRecord(row) : null
  },
  async decide(id, decision) {
    await database
      .update(measureRequests)
      .set({
        status: decision.status,
        tokenHash: decision.tokenHash,
        linkExpiresAt: decision.linkExpiresAt?.toISOString() ?? null,
        decidedAt: decision.decidedAt?.toISOString() ?? null,
        decidedBy: decision.decidedBy,
        downloadedAt: null,
      })
      .where(eq(measureRequests.id, id))
  },
  async claimDownload(tokenHash, now) {
    const rows = await database
      .update(measureRequests)
      .set({ downloadedAt: now.toISOString() })
      .where(and(
        eq(measureRequests.tokenHash, tokenHash),
        eq(measureRequests.status, 'approved'),
        isNull(measureRequests.downloadedAt),
        gt(measureRequests.linkExpiresAt, now.toISOString()),
      ))
      .returning({ id: measureRequests.id })
    return rows.length === 1
  },
  async removeRequest(id) {
    const rows = await database.delete(measureRequests).where(eq(measureRequests.id, id)).returning({ id: measureRequests.id })
    return rows.length > 0
  },
})
