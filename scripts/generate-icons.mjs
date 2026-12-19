// Generates the toolbar icons in public/icons with no image dependencies.
// Mirrors src/components/Logo.tsx: a navy tile with violet-to-mint strokes.
// Usage: node scripts/generate-icons.mjs
import { mkdirSync, writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'

const BG = [21, 23, 58] // #15173A
const MINT = [127, 227, 196] // #7FE3C4
const GRADIENT = [
  [0, [156, 132, 255]], // #9C84FF
  [0.6, [201, 184, 255]], // #C9B8FF
  [1, MINT],
]
// Strokes in the 32-unit Logo viewBox: [x1, y1, x2, y2], width 3.4.
const STROKES = [
  [8.5, 22.5, 12.8, 10.5],
  [14.2, 22.5, 18.5, 10.5],
]
const MINT_STROKE = [20.6, 17.4, 24.6, 13.4]
const HALF_WIDTH = 1.7

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
const crc32 = (buf) => {
  let c = 0xffffffff
  for (const byte of buf) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
const chunk = (type, data) => {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}

function insideRoundedRect(x, y, x0, y0, x1, y1, r) {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false
  const cx = Math.min(Math.max(x, x0 + r), x1 - r)
  const cy = Math.min(Math.max(y, y0 + r), y1 - r)
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r
}

function nearSegment(x, y, [x1, y1, x2, y2], radius) {
  const dx = x2 - x1
  const dy = y2 - y1
  const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)))
  return (x - x1 - t * dx) ** 2 + (y - y1 - t * dy) ** 2 <= radius * radius
}

function gradientAt(x, y) {
  // Project onto the Logo gradient axis from (6, 24) to (26, 8).
  const t = Math.max(0, Math.min(1, ((x - 6) * 20 + (y - 24) * -16) / (20 * 20 + 16 * 16)))
  for (let i = 1; i < GRADIENT.length; i++) {
    const [t0, c0] = GRADIENT[i - 1]
    const [t1, c1] = GRADIENT[i]
    if (t <= t1) {
      const k = (t - t0) / (t1 - t0)
      return c0.map((c, j) => Math.round(c + (c1[j] - c) * k))
    }
  }
  return MINT
}

function pixel(u, v) {
  const x = u * 32
  const y = v * 32
  if (!insideRoundedRect(x, y, 0, 0, 32, 32, 8.5)) return null
  if (STROKES.some((stroke) => nearSegment(x, y, stroke, HALF_WIDTH))) return gradientAt(x, y)
  if (nearSegment(x, y, MINT_STROKE, HALF_WIDTH)) return MINT
  return BG
}

function png(size, padding = 0) {
  const art = size - 2 * padding
  const SS = 4 // supersampling for smooth edges
  const raw = Buffer.alloc(size * (size * 4 + 1))
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const color = pixel((x - padding + (sx + 0.5) / SS) / art, (y - padding + (sy + 0.5) / SS) / art)
          if (!color) continue
          r += color[0]; g += color[1]; b += color[2]; a += 255
        }
      }
      const n = SS * SS
      const covered = a / 255 || 1
      const offset = y * (size * 4 + 1) + 1 + x * 4
      raw[offset] = Math.round(r / covered)
      raw[offset + 1] = Math.round(g / covered)
      raw[offset + 2] = Math.round(b / covered)
      raw[offset + 3] = Math.round(a / n)
    }
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(size, 0)
  header.writeUInt32BE(size, 4)
  header[8] = 8 // bit depth
  header[9] = 6 // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

mkdirSync('public/icons', { recursive: true })
// The Chrome Web Store asks for 96x96 artwork centered in the 128x128 icon, with
// 16 pixels of transparent padding on each side. The toolbar sizes fill their canvas.
const PADDING = { 16: 0, 32: 0, 48: 0, 128: 16 }
for (const [size, padding] of Object.entries(PADDING)) {
  writeFileSync(`public/icons/icon-${size}.png`, png(Number(size), padding))
}
console.log('Wrote public/icons/icon-{16,32,48,128}.png')
