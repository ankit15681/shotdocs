// The stylesheet of the page headless Chrome prints. Pagination rules live here:
// figures never split, a heading stays with the block after it, table headers repeat.
import { CONTENT_W, PAGE } from './layout.ts';

// Geist is served by this server at /fonts, so printing needs no network.
const FONT_FACES = [
  ['Geist', 'geist-sans/Geist-Regular.woff2', 400, 'normal'],
  ['Geist', 'geist-sans/Geist-Italic.woff2', 400, 'italic'],
  ['Geist', 'geist-sans/Geist-Medium.woff2', 500, 'normal'],
  ['Geist', 'geist-sans/Geist-SemiBold.woff2', 600, 'normal'],
  ['Geist', 'geist-sans/Geist-Bold.woff2', 700, 'normal'],
  ['Geist', 'geist-sans/Geist-BoldItalic.woff2', 700, 'italic'],
  ['Geist Mono', 'geist-mono/GeistMono-Regular.woff2', 400, 'normal'],
  ['Geist Mono', 'geist-mono/GeistMono-Medium.woff2', 500, 'normal'],
]
  .map(([f, file, w, s]) => `@font-face{font-family:'${f}';src:url('/fonts/${file}') format('woff2');font-weight:${w};font-style:${s};font-display:block}`)
  .join('\n');

export const PRINT_CSS = `
${FONT_FACES}
@page { size: A4; margin: ${PAGE.marginTop}mm ${PAGE.marginX}mm ${PAGE.marginBottom}mm; }
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; font-family: 'Geist', sans-serif; font-size: 10.5pt; line-height: 1.6; color: #1A1A1A; font-kerning: normal; }
.doc { width: ${CONTENT_W}mm; }
h1, h2, h3, h4, h5, h6 { font-weight: 600; line-height: 1.25; letter-spacing: -0.01em; break-after: avoid; break-inside: avoid; margin: 0; }
h1 { font-size: 22pt; margin: 0 0 4mm; letter-spacing: -0.02em; }
h2 { font-size: 15pt; margin: 8mm 0 3mm; padding-top: 1mm; }
h3 { font-size: 12pt; margin: 6mm 0 2.5mm; }
h4, h5, h6 { font-size: 10.5pt; margin: 5mm 0 2mm; }
.keep { break-inside: avoid; }
.keep > :last-child { margin-bottom: 0; }
.keep + * { margin-top: 3mm; }
.doc > .keep:first-child h1:first-child { margin-top: 0; }
p { margin: 0 0 3mm; orphans: 3; widows: 3; }
a { color: #4C5D44; text-decoration: underline; text-decoration-color: #A9B89E; text-underline-offset: 2px; }
strong { font-weight: 600; }
code { font-family: 'Geist Mono', monospace; font-size: 0.88em; background: #F3F1EA; border: 0.2mm solid #E7E3D8; border-radius: 1mm; padding: 0.1mm 1mm; }
pre { font-family: 'Geist Mono', monospace; font-size: 8.5pt; line-height: 1.55; background: #F7F5EF; border: 0.25mm solid #E7E3D8; border-radius: 2mm; padding: 3.5mm 4mm; margin: 0 0 4mm; white-space: pre-wrap; overflow-wrap: anywhere; }
pre code { background: none; border: 0; padding: 0; font-size: inherit; }
blockquote { margin: 0 0 4mm; padding: 3mm 4mm; border-left: 0.8mm solid #63755A; background: #F4F8EE; border-radius: 0 2mm 2mm 0; break-inside: avoid; }
blockquote p:last-child { margin-bottom: 0; }
ul, ol { margin: 0 0 3mm; padding-left: 6mm; }
li { margin: 0 0 1mm; break-inside: avoid; }
li > ul, li > ol { margin: 1mm 0 0; }
li:has(> .cb), li:has(> p > .cb) { list-style: none; position: relative; padding-left: 6mm; margin-left: -6mm; }
.cb { position: absolute; left: 0; top: 0.32em; width: 3.4mm; height: 3.4mm; border: 0.3mm solid #B9B2A3; border-radius: 0.8mm; background: #fff; }
.cb.on { background: #4C5D44; border-color: #4C5D44; }
.cb.on::after { content: ''; position: absolute; left: 1.05mm; top: 0.35mm; width: 0.9mm; height: 1.9mm; border: solid #fff; border-width: 0 0.45mm 0.45mm 0; transform: rotate(45deg); }
hr { border: 0; border-top: 0.25mm solid #E7E3D8; margin: 5mm 0; }
.table { margin: 0 0 4mm; }
table { width: 100%; border-collapse: collapse; font-size: 8.5pt; line-height: 1.45; }
thead { display: table-header-group; }
tr { break-inside: avoid; }
th { text-align: left; font-weight: 600; background: #F3F1EA; }
th, td { border: 0.25mm solid #E7E3D8; padding: 1.6mm 2mm; vertical-align: top; overflow-wrap: break-word; }
td code, th code { font-size: 0.92em; overflow-wrap: anywhere; }
figure.shot { margin: 1mm 0 5mm; break-inside: avoid; text-align: center; }
.frame { position: relative; display: inline-block; vertical-align: top; border: 0.25mm solid #E7E3D8; border-radius: 1.5mm; overflow: hidden; background: #fff; }
.frame img { display: block; width: 100%; height: 100%; }
.frame .overlay { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
img.inline { max-width: 100%; }
.missing { display: block; padding: 3mm; border: 0.25mm dashed #C9C3B5; color: #8A857E; font-size: 9pt; margin-bottom: 4mm; }
`;
