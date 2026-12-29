import { PDFDocument, StandardFonts, degrees, rgb, type PDFPage } from 'pdf-lib'

export class MeasurePdfError extends Error {}

export interface WatermarkHolder {
  name: string
  email: string
  code: string
  date: Date
}

/** The built-in PDF fonts only hold Latin-1: accents outside it are stripped, anything else becomes "?". */
export const latinOnly = (text: string): string =>
  Array.from(text.normalize('NFC'), (char) => {
    if (/[\x20-\x7e\xa0-\xff]/.test(char)) return char
    const plain = char.normalize('NFKD').replace(/\p{M}/gu, '')
    return /^[\x20-\x7e]+$/.test(plain) ? plain : '?'
  }).join('')

export const watermarkText = (holder: WatermarkHolder): { footer: string; across: string } => {
  const date = new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeZone: 'Asia/Jakarta' }).format(holder.date)
  return {
    footer: latinOnly(`Diberikan kepada ${holder.name} (${holder.email}), ${date}, ID ${holder.code}. Untuk riset, dilarang disebarluaskan.`),
    across: latinOnly(`${holder.name} · ${holder.code}`),
  }
}

/** Page size and a mapper from what the reader sees to the page's own coordinates (pages can be stored rotated or cropped). */
const viewOf = (page: PDFPage) => {
  const box = page.getCropBox()
  const angle = ((page.getRotation().angle % 360) + 360) % 360
  const sideways = angle === 90 || angle === 270
  const width = sideways ? box.height : box.width
  const height = sideways ? box.width : box.height
  const at = (x: number, y: number) => {
    if (angle === 90) return { x: box.x + box.width - y, y: box.y + x }
    if (angle === 180) return { x: box.x + box.width - x, y: box.y + box.height - y }
    if (angle === 270) return { x: box.x + y, y: box.y + box.height - x }
    return { x: box.x + x, y: box.y + y }
  }
  return { width, height, angle, at }
}

export const loadMeasurePdf = async (input: Uint8Array): Promise<PDFDocument> => {
  if (!Buffer.from(input.subarray(0, 1024)).toString('latin1').includes('%PDF-')) throw new MeasurePdfError('File bukan dokumen PDF yang valid.')
  try {
    const document = await PDFDocument.load(input)
    if (document.getPageCount() < 1) throw new Error('empty')
    return document
  } catch {
    throw new MeasurePdfError('PDF tidak dapat dibaca. Pastikan file tidak dilindungi kata sandi atau rusak.')
  }
}

/** A copy of the scale marked on every page with who asked for it. */
export const watermarkMeasure = async (input: Uint8Array, holder: WatermarkHolder): Promise<Uint8Array> => {
  const document = await loadMeasurePdf(input)
  const font = await document.embedFont(StandardFonts.Helvetica)
  const bold = await document.embedFont(StandardFonts.HelveticaBold)
  const { footer, across } = watermarkText(holder)

  for (const page of document.getPages()) {
    const view = viewOf(page)
    const footerSize = Math.min(8, (8 * (view.width - 48)) / font.widthOfTextAtSize(footer, 8))
    page.drawText(footer, { ...view.at(24, 14), size: footerSize, font, color: rgb(0.25, 0.25, 0.3), rotate: degrees(view.angle) })

    const slope = Math.atan2(view.height, view.width)
    const length = Math.hypot(view.width, view.height) * 0.7
    const size = Math.min(48, (48 * length) / bold.widthOfTextAtSize(across, 48))
    const textWidth = bold.widthOfTextAtSize(across, size)
    const start = view.at(view.width / 2 - (Math.cos(slope) * textWidth) / 2, view.height / 2 - (Math.sin(slope) * textWidth) / 2)
    page.drawText(across, {
      ...start,
      size,
      font: bold,
      color: rgb(0.45, 0.45, 0.5),
      opacity: 0.18,
      rotate: degrees(view.angle + (slope * 180) / Math.PI),
    })
  }
  return document.save()
}
