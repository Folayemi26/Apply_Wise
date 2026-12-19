import { readFileSync } from 'node:fs'
import path from 'node:path'

// Layouts for the store images. Everything is inline, so the pages render offline.
const FONT = readFileSync(
  path.resolve(import.meta.dirname, '../node_modules/@fontsource-variable/plus-jakarta-sans/files/plus-jakarta-sans-latin-wght-normal.woff2'),
).toString('base64')

const BASE = `
  @font-face { font-family: 'Jakarta'; src: url(data:font/woff2;base64,${FONT}) format('woff2'); font-weight: 200 800; }
  * { box-sizing: border-box; margin: 0; }
  html { width: 100%; height: 100%; background: radial-gradient(120% 90% at 85% 0%, #3a2f8f 0%, #15173a 55%, #0e1030 100%); }
  body { width: 100%; height: 100%; font-family: 'Jakarta', sans-serif; color: #fff; overflow: hidden; position: relative; }
`

/** The ApplyWise mark, as drawn by src/components/Logo.tsx. */
export const LOGO = `<svg viewBox="0 0 32 32" width="100%" height="100%" aria-hidden="true">
  <defs><linearGradient id="s" x1="6" y1="24" x2="26" y2="8" gradientUnits="userSpaceOnUse">
    <stop offset="0" stop-color="#9C84FF"/><stop offset="0.6" stop-color="#C9B8FF"/><stop offset="1" stop-color="#7FE3C4"/>
  </linearGradient></defs>
  <rect width="32" height="32" rx="8.5" fill="#15173A"/>
  <rect x="0.5" y="0.5" width="31" height="31" rx="8" fill="none" stroke="white" stroke-opacity="0.12"/>
  <g stroke="url(#s)" stroke-width="3.4" stroke-linecap="round" fill="none"><path d="M8.5 22.5 12.8 10.5"/><path d="M14.2 22.5 18.5 10.5"/></g>
  <path d="M20.6 17.4 24.6 13.4" stroke="#7FE3C4" stroke-width="3.4" stroke-linecap="round"/>
</svg>`

const png = (buffer: Buffer) => `data:image/png;base64,${buffer.toString('base64')}`
const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;')

/** A 1280x800 screenshot: a caption, the job page in a browser frame, and the side panel beside it. */
export function screenshotPage({ title, subtitle, page, panel, url }: { title: string; subtitle: string; page: Buffer; panel: Buffer; url: string }) {
  return `<!doctype html><html><head><style>${BASE}
    .caption { position: absolute; left: 64px; top: 52px; width: 700px; }
    .brand { display: flex; align-items: center; gap: 10px; font-weight: 700; font-size: 17px; color: #c9b8ff; margin-bottom: 18px; }
    .brand i { width: 28px; height: 28px; display: block; }
    h1 { font-size: 38px; font-weight: 700; letter-spacing: -0.02em; line-height: 1.1; }
    p { margin-top: 10px; font-size: 18px; line-height: 1.45; color: #d7d4f5; }
    .browser { position: absolute; left: 64px; top: 236px; width: 820px; height: 600px; border-radius: 14px; overflow: hidden;
      background: #fff; box-shadow: 0 24px 60px rgba(0,0,0,.45); }
    .bar { height: 36px; background: #eceef3; display: flex; align-items: center; gap: 7px; padding: 0 14px; }
    .bar b { width: 11px; height: 11px; border-radius: 50%; background: #c9ccd6; }
    .bar span { margin-left: 14px; flex: 1; height: 22px; border-radius: 11px; background: #fff; color: #555a6e; font-size: 12px;
      display: flex; align-items: center; padding: 0 12px; white-space: nowrap; overflow: hidden; }
    .browser img { display: block; }
    .panel { position: absolute; right: 64px; top: 120px; width: 400px; height: 640px; border-radius: 16px; overflow: hidden;
      box-shadow: 0 28px 70px rgba(0,0,0,.55), 0 0 0 1px rgba(255,255,255,.12); }
    .panel img { display: block; }
  </style></head><body>
    <div class="caption">
      <div class="brand"><i>${LOGO}</i>ApplyWise</div>
      <h1>${escape(title)}</h1>
      <p>${escape(subtitle)}</p>
    </div>
    <div class="browser"><div class="bar"><b></b><b></b><b></b><span>${escape(url)}</span></div><img src="${png(page)}" width="820" /></div>
    <div class="panel"><img src="${png(panel)}" width="400" height="640" /></div>
  </body></html>`
}

/** The 440x280 small promo tile. */
export function promoTilePage() {
  return `<!doctype html><html><head><style>${BASE}
    body { width: 440px; height: 280px; padding: 40px 36px; }
    .row { display: flex; align-items: center; gap: 14px; }
    .row i { width: 56px; height: 56px; display: block; }
    h1 { font-size: 34px; font-weight: 700; letter-spacing: -0.02em; }
    p { margin-top: 22px; font-size: 21px; font-weight: 600; line-height: 1.3; color: #e4defd; }
    ul { list-style: none; padding: 0; margin-top: 18px; display: flex; gap: 8px; }
    li { font-size: 12.5px; font-weight: 600; color: #7fe3c4; border: 1px solid rgba(127,227,196,.4); border-radius: 999px; padding: 4px 10px; }
  </style></head><body>
    <div class="row"><i>${LOGO}</i><h1>ApplyWise</h1></div>
    <p>Know before you apply.</p>
    <ul><li>Requirements</li><li>Sponsorship</li><li>Checklists</li></ul>
  </body></html>`
}
