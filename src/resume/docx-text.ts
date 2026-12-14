import { ResumeError } from '@/domain/resume'

/** Reads the text of a .docx with mammoth (paragraphs only; no formatting, images, or macros). */
export async function extractDocxText(data: ArrayBuffer): Promise<{ text: string }> {
  const mammoth = (await import('mammoth')).default
  try {
    // The browser build of mammoth reads `arrayBuffer`; the Node build (unit tests) reads `buffer`.
    const input = { arrayBuffer: data, buffer: new Uint8Array(data) } as unknown as { arrayBuffer: ArrayBuffer }
    const result = await mammoth.extractRawText(input)
    return { text: result.value }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (/main document part|word\/document\.xml|could not find file/i.test(message)) {
      throw new ResumeError('unsupported', "This file isn't a Word document. Upload a PDF or DOCX resume.", { cause: error })
    }
    throw new ResumeError('corrupted', "This Word file looks damaged and couldn't be read. Try saving it again.", { cause: error })
  }
}
