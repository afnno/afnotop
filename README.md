# afno.top

Free browser tools - PDF utilities and a background remover - hosted at
**afno.top**.

Everything runs **client-side**: files are processed in the browser and are
never uploaded to a server. That keeps it private, and it keeps hosting free
(a static site on Cloudflare Workers).

## Tools

| Tool | What it does |
|---|---|
| Merge PDFs | Combine several PDFs into one, reorderable |
| Extract pages | Keep only the pages you want |
| Rotate PDF | Rotate all pages 90/180/270 |
| Delete pages | Remove unwanted pages |
| PDF → images | Render pages to PNG/JPG, download as ZIP |
| Images → PDF | Photos/scans into one PDF (A4/Letter/fit) |
| Background remover | AI cutout running locally via ONNX |

Libraries (pdf-lib, pdf.js, JSZip, @imgly/background-removal) are loaded lazily
from jsDelivr only when a tool is used, so the page itself stays tiny.

## Development

```bash
npm install
npm run dev     # http://localhost:8788
```

## Deploy

```bash
npm run deploy  # Cloudflare Workers static assets, custom domain afno.top
```

## Structure

```
public/index.html   shell
public/app.js       tool logic (no build step)
public/styles.css   styles - portfolio-inspired, teal accent
wrangler.jsonc      static assets + afno.top custom domain
```
