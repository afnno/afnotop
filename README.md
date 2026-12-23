# afno.top

Personal corner of the internet by Afnan Omer:

- **afno.top** - landing page
- **tools.afno.top** - free browser tools (PDF, images, video, text)

Everything runs **client-side**: files are processed in the browser and never
uploaded. Hosting is free static Cloudflare Workers.

## Tools

**PDF** - Merge, Extract pages, Rotate, Delete pages, Split, PDF → images,
Images → PDF, Watermark

**Images** - Background remover (AI, local), Compress & convert

**Video** - Extract frames, Extract audio (WAV), Video info

**Text & Dev** - JSON formatter, Base64, Hash generator, UUID, QR code,
Color converter, Case converter, Password generator

Libraries (pdf-lib, pdf.js, JSZip, @imgly/background-removal, qrcode-generator)
are lazy-loaded from jsDelivr only when a tool is used.

## Development

```bash
npm install
npm run dev         # landing page  -> http://localhost:8787
npm run dev:tools   # tools app     -> http://localhost:8788
```

## Deploy

```bash
npm run deploy      # deploys both workers (afno.top + tools.afno.top)
```

## Structure

```
public/               landing page (afno.top)
tools/                tools app (tools.afno.top)
  index.html          shell
  app.js              tool logic (no build step)
  styles.css          shared design, teal accent
wrangler.jsonc        afno.top worker
wrangler.tools.jsonc  tools.afno.top worker
```
