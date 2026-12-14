import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { ResumeError } from '@/domain/resume'
import { extractPdfText } from './pdf-text'

const TIMEOUT_MS = 30_000

const workerFailed = (cause?: unknown) =>
  new ResumeError('extraction_failed', "ApplyWise's PDF reader couldn't start, so nothing was read. Reload the panel and try again.", { cause })

/**
 * Reads a PDF in the extension using pdf.js's worker, which ships inside the extension (no CDN).
 * We create the worker ourselves and hand pdf.js its port: if the worker can't load, this fails with a
 * clear error instead of pdf.js silently falling back to parsing on the page's main thread.
 */
export async function extractPdfInBrowser(data: Uint8Array) {
  const pdfjs = await import('pdfjs-dist')
  let worker: Worker
  try {
    worker = new Worker(workerUrl, { type: 'module' })
  } catch (error) {
    throw workerFailed(error)
  }
  const pdfWorker = pdfjs.PDFWorker.create({ port: worker })
  let timer: ReturnType<typeof setTimeout> | undefined
  const failure = new Promise<never>((_, reject) => {
    worker.addEventListener('error', (event) => reject(workerFailed(event.message)))
    timer = setTimeout(
      () => reject(new ResumeError('extraction_failed', 'Reading this PDF took too long, so it was stopped. Try a smaller or simpler file.')),
      TIMEOUT_MS,
    )
  })
  try {
    return await Promise.race([extractPdfText(pdfjs, data, pdfWorker), failure])
  } finally {
    clearTimeout(timer)
    pdfWorker.destroy()
    worker.terminate()
  }
}
