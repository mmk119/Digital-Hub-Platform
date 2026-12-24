import { PDFParse } from 'pdf-parse'

// The AI never needs more than this from one CV or JD
const MAX_TEXT_LENGTH = 20_000

// Tidies the extracted text: no page markers, no empty runs, no extra spaces
export function cleanPdfText(text: string): string {
  return text
    .replace(/\u0000/g, '')
    .replace(/^-- \d+ of \d+ --$/gm, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, MAX_TEXT_LENGTH)
}

// Reads the text of a PDF so the AI can use it. A scan or a broken file gives an empty string.
export async function readPdfText(buffer: Buffer): Promise<string> {
  const parser = new PDFParse({ data: new Uint8Array(buffer) })

  try {
    const result = await parser.getText()
    return cleanPdfText(result.text)
  } catch {
    return ''
  } finally {
    await parser.destroy()
  }
}
