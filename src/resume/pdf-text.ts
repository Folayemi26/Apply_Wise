import { ResumeError } from '@/domain/resume'

type PdfJs = typeof import('pdfjs-dist')
type PdfWorker = InstanceType<PdfJs['PDFWorker']>

/** Resumes are short; reading more pages than this only slows down a mistaken upload. */
export const MAX_PDF_PAGES = 20

interface TextItemLike {
  str: string
  hasEOL: boolean
  transform: number[]
}

function isTextItem(item: unknown): item is TextItemLike {
  return typeof item === 'object' && item !== null && 'str' in item && 'transform' in item
}

/** Joins pdf.js text items into lines, breaking on explicit line ends and on a change of baseline. */
export function textFromItems(items: unknown[]): string {
  let out = ''
  let lastY: number | null = null
  for (const item of items) {
    if (!isTextItem(item)) continue
    const y = item.transform[5] ?? 0
    if (lastY !== null && Math.abs(y - lastY) > 2 && !out.endsWith('\n')) out += '\n'
    out += item.str
    if (item.hasEOL) out += '\n'
    lastY = y
  }
  return out
}

function classifyPdfError(error: unknown): ResumeError {
  if (error instanceof ResumeError) return error
  const name = error instanceof Error ? error.name : ''
  if (name === 'PasswordException') {
    return new ResumeError('encrypted', 'This PDF is password-protected. Remove the password, then upload it again.', { cause: error })
  }
  if (name === 'InvalidPDFException' || name === 'FormatError' || name === 'UnknownErrorException') {
    return new ResumeError('corrupted', "This PDF looks damaged and couldn't be read. Try exporting it again.", { cause: error })
  }
  return new ResumeError('extraction_failed', "ApplyWise couldn't read this PDF. Try exporting it again, or upload a DOCX.", { cause: error })
}

/** Reads the text layer of a PDF with the given pdf.js build and worker. Images are never decoded. */
export async function extractPdfText(pdfjs: PdfJs, data: Uint8Array, worker?: PdfWorker): Promise<{ text: string; pageCount: number }> {
  const task = pdfjs.getDocument({
    data,
    worker,
    disableFontFace: true,
    useSystemFonts: false,
    useWorkerFetch: false,
    stopAtErrors: false,
    verbosity: 0,
  })
  try {
    const pdf = await task.promise
    const pages: string[] = []
    for (let number = 1; number <= Math.min(pdf.numPages, MAX_PDF_PAGES); number++) {
      const page = await pdf.getPage(number)
      const content = await page.getTextContent()
      pages.push(textFromItems(content.items))
      page.cleanup()
    }
    return { text: pages.join('\n\n'), pageCount: pdf.numPages }
  } catch (error) {
    throw classifyPdfError(error)
  } finally {
    await task.destroy()
  }
}
