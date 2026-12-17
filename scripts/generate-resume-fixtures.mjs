// Writes the small resume files used by unit and browser tests into fixtures/resumes/.
// Everything is generated here byte by byte (no extra dependencies), so the fixtures are reproducible
// and contain only a made-up person. Run: node scripts/generate-resume-fixtures.mjs
import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const OUT = path.resolve(import.meta.dirname, '../fixtures/resumes')

const TEXT_RESUME = [
  'Avery Chen',
  'avery.chen@example.com | (555) 010-2030 | linkedin.com/in/avery-chen-example',
  'Summary',
  'Computer science student who builds reliable web services and data tools.',
  'Education',
  'State University, B.S. Computer Science, expected May 2028',
  'GPA 3.6 / 4.0',
  'Experience',
  'Software Engineering Intern, Northwind Labs (Jun 2026 - Aug 2026)',
  'Built a TypeScript service that cut report generation time by 40 percent.',
  'Projects',
  'Campus Bus Tracker: React and Node.js app used by 300 students.',
  'Technical Skills',
  'Python, Java, TypeScript, React, SQL, Git, Linux',
  'Awards',
  "Dean's List, four semesters",
]

// ---------- PDF ----------

const pdfString = (text) => `(${text.replace(/[\\()]/g, (c) => `\\${c}`)})`

function textContent(lines) {
  let y = 760
  const ops = ['BT', '/F1 11 Tf']
  for (const line of lines) {
    ops.push(`1 0 0 1 56 ${y} Tm`, `${pdfString(line)} Tj`)
    y -= 18
  }
  ops.push('ET')
  return Buffer.from(ops.join('\n'), 'latin1')
}

/** Assembles objects (Buffers, numbered from 1) into a PDF with a correct cross-reference table. */
function buildPdf(objects, { trailerExtra = '' } = {}) {
  const parts = [Buffer.from('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n', 'latin1')]
  const offsets = []
  let length = parts[0].length
  objects.forEach((body, index) => {
    offsets.push(length)
    const chunk = Buffer.concat([Buffer.from(`${index + 1} 0 obj\n`, 'latin1'), body, Buffer.from('\nendobj\n', 'latin1')])
    parts.push(chunk)
    length += chunk.length
  })
  const xref = [`xref\n0 ${objects.length + 1}\n`, '0000000000 65535 f \n', ...offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`)].join('')
  parts.push(Buffer.from(`${xref}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R ${trailerExtra}>>\nstartxref\n${length}\n%%EOF\n`, 'latin1'))
  return Buffer.concat(parts)
}

const dict = (text) => Buffer.from(text, 'latin1')
const stream = (data, extra = '') => Buffer.concat([dict(`<< /Length ${data.length} ${extra}>>\nstream\n`), data, dict('\nendstream')])

function textPdf(lines, transform = (_num, data) => data) {
  return [
    dict('<< /Type /Catalog /Pages 2 0 R >>'),
    dict('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'),
    dict('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>'),
    stream(transform(4, textContent(lines))),
    dict('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'),
  ]
}

/** A page that only draws a picture: what a scanned resume looks like to a text reader. */
function imageOnlyPdf() {
  const width = 8
  const height = 8
  const pixels = Buffer.alloc(width * height, 0x80)
  return [
    dict('<< /Type /Catalog /Pages 2 0 R >>'),
    dict('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'),
    dict('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /XObject << /Im1 5 0 R >> >> /Contents 4 0 R >>'),
    stream(dict('q 500 0 0 700 56 46 cm /Im1 Do Q')),
    stream(pixels, `/Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceGray /BitsPerComponent 8 `),
  ]
}

// RC4 and the PDF standard security handler (revision 2), so the encrypted fixture is a real one.
function rc4(key, data) {
  const s = [...Array(256).keys()]
  let j = 0
  for (let i = 0; i < 256; i++) {
    j = (j + s[i] + key[i % key.length]) & 255
    ;[s[i], s[j]] = [s[j], s[i]]
  }
  const out = Buffer.alloc(data.length)
  let i = 0
  j = 0
  for (let n = 0; n < data.length; n++) {
    i = (i + 1) & 255
    j = (j + s[i]) & 255
    ;[s[i], s[j]] = [s[j], s[i]]
    out[n] = data[n] ^ s[(s[i] + s[j]) & 255]
  }
  return out
}
const md5 = (...parts) => createHash('md5').update(Buffer.concat(parts)).digest()
const PAD = Buffer.from('28bf4e5e4e758a4164004e56fffa01082e2e00b6d0683e802f0ca9fe6453697a', 'hex')
const padPassword = (password) => Buffer.concat([Buffer.from(password, 'latin1'), PAD]).subarray(0, 32)
const hex = (buffer) => `<${buffer.toString('hex')}>`

function encryptedPdf(lines, userPassword, ownerPassword) {
  const fileId = md5(Buffer.from('applywise-encrypted-fixture'))
  const permissions = Buffer.alloc(4)
  permissions.writeInt32LE(-44)
  const owner = rc4(md5(padPassword(ownerPassword)).subarray(0, 5), padPassword(userPassword))
  const key = md5(padPassword(userPassword), owner, permissions, fileId).subarray(0, 5)
  const user = rc4(key, PAD)
  const objectKey = (num) => {
    const suffix = Buffer.from([num & 255, (num >> 8) & 255, (num >> 16) & 255, 0, 0])
    return md5(key, suffix).subarray(0, 10)
  }
  const objects = textPdf(lines, (num, data) => rc4(objectKey(num), data))
  objects.push(dict(`<< /Filter /Standard /V 1 /R 2 /O ${hex(owner)} /U ${hex(user)} /P -44 >>`))
  return buildPdf(objects, { trailerExtra: `/Encrypt ${objects.length} 0 R /ID [${hex(fileId)} ${hex(fileId)}] ` })
}

// ---------- DOCX (a zip archive with stored entries) ----------

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
function crc32(data) {
  let c = 0xffffffff
  for (const byte of data) c = CRC_TABLE[(c ^ byte) & 255] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function zip(files) {
  const locals = []
  const centrals = []
  let offset = 0
  for (const [name, content] of Object.entries(files)) {
    const data = Buffer.from(content, 'utf8')
    const nameBytes = Buffer.from(name, 'utf8')
    const crc = crc32(data)
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(data.length, 18)
    local.writeUInt32LE(data.length, 22)
    local.writeUInt16LE(nameBytes.length, 26)
    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(20, 4)
    central.writeUInt16LE(20, 6)
    central.writeUInt32LE(crc, 16)
    central.writeUInt32LE(data.length, 20)
    central.writeUInt32LE(data.length, 24)
    central.writeUInt16LE(nameBytes.length, 28)
    central.writeUInt32LE(offset, 42)
    locals.push(local, nameBytes, data)
    centrals.push(central, nameBytes)
    offset += local.length + nameBytes.length + data.length
  }
  const centralSize = centrals.reduce((sum, part) => sum + part.length, 0)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(Object.keys(files).length, 8)
  end.writeUInt16LE(Object.keys(files).length, 10)
  end.writeUInt32LE(centralSize, 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat([...locals, ...centrals, end])
}

const xmlEscape = (text) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

function docx(paragraphs) {
  const body = paragraphs.map((text) => `<w:p><w:r><w:t xml:space="preserve">${xmlEscape(text)}</w:t></w:r></w:p>`).join('')
  return zip({
    '[Content_Types].xml':
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    '_rels/.rels':
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    'word/document.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`,
  })
}

const DOCX_RESUME = [
  'AVERY CHEN',
  'avery.chen@example.com · (555) 010-2030',
  'PROFESSIONAL EXPERIENCE',
  'Data Analyst Intern, Contoso Health (May 2025 - Aug 2025)',
  'Automated weekly dashboards in Python and SQL for a team of 12.',
  'EDUCATION',
  'State University, B.S. Computer Science, expected May 2028',
  'SKILLS',
  'Python, SQL, Tableau, Excel, Git',
  'RESEARCH POSTERS',
  'Predicting bus delays from open city data, Undergraduate Research Day 2026.',
  'VOLUNTEERING',
  'Coding mentor at a weekend program for high school students.',
]

const NO_HEADINGS = [
  'I have spent the last two years building small tools for my university library.',
  'Most of that work was in Python, with some JavaScript for the front end.',
  'I am looking for an internship where I can learn from experienced engineers.',
]

// An encrypted Word file is an OLE compound file holding an "EncryptionInfo" stream. This mimics that
// container's signature and stream name (enough for format detection), without real encrypted content.
function encryptedWordLike() {
  const header = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])
  const body = Buffer.alloc(1024)
  Buffer.from('EncryptionInfo', 'utf16le').copy(body, 512)
  Buffer.from('EncryptedPackage', 'utf16le').copy(body, 640)
  return Buffer.concat([header, body])
}

const PNG = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da6364f8cf00000301010018dd8db00000000049454e44ae426082',
  'hex',
)

mkdirSync(OUT, { recursive: true })
const files = {
  'resume-text.pdf': buildPdf(textPdf(TEXT_RESUME)),
  'resume-data.docx': docx(DOCX_RESUME),
  // The same resume as a DOCX: it shows exactly the same skills, so it ties with resume-text.pdf.
  'resume-text-copy.docx': docx(TEXT_RESUME),
  'resume-no-headings.docx': docx(NO_HEADINGS),
  'resume-scanned.pdf': buildPdf(imageOnlyPdf()),
  'resume-encrypted.pdf': encryptedPdf(TEXT_RESUME, 'secret', 'owner-secret'),
  'resume-encrypted.docx': encryptedWordLike(),
  'resume-corrupted.pdf': Buffer.concat([Buffer.from('%PDF-1.4\n', 'latin1'), Buffer.from('this is not a valid pdf body '.repeat(40), 'latin1')]),
  'resume-corrupted.docx': docx(DOCX_RESUME).subarray(0, 300),
  'not-a-resume.docx': zip({ 'xl/workbook.xml': '<workbook/>', '[Content_Types].xml': '<Types/>' }),
  'picture.pdf': PNG,
  'empty.pdf': Buffer.alloc(0),
}
for (const [name, data] of Object.entries(files)) writeFileSync(path.join(OUT, name), data)
console.log(`Wrote ${Object.keys(files).length} files to ${path.relative(process.cwd(), OUT)}`)
