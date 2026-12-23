// tools.afno.top - browser tools. Everything runs locally; nothing is uploaded.
const CDN = "https://cdn.jsdelivr.net/npm/";

/* ---------- lazy library loaders ---------- */
const loadPdfLib = () => import(CDN + "pdf-lib@1.17.1/+esm");
const loadJSZip = () => import(CDN + "jszip@3/+esm");
const loadBgRemover = () => import(CDN + "@imgly/background-removal@1/+esm");
const loadQrGen = () => import(CDN + "qrcode-generator@1/+esm");
let pdfjsPromise;
function loadPdfJs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import(CDN + "pdfjs-dist@4/+esm").then((m) => {
      m.GlobalWorkerOptions.workerSrc = CDN + "pdfjs-dist@4/build/pdf.worker.min.mjs";
      return m;
    });
  }
  return pdfjsPromise;
}

/* ---------- small helpers ---------- */
const $ = (sel, el = document) => el.querySelector(sel);
const fmtSize = (b) => b > 1048576 ? (b / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(b / 1024)) + " KB";
const readBuf = (file) => file.arrayBuffer();
const readUrl = (file) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });

function download(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

function setStatus(el, msg, type = "") {
  el.textContent = msg;
  el.className = "status" + (type ? " " + type : "");
}

function copyText(txt) {
  if (navigator.clipboard) return navigator.clipboard.writeText(txt);
  const ta = document.createElement("textarea");
  ta.value = txt;
  document.body.append(ta);
  ta.select();
  document.execCommand("copy");
  ta.remove();
  return Promise.resolve();
}

function el(tag, cls, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
}

function field(label, inner) {
  const f = el("div", "field", `<label>${label}</label>` + inner);
  return f;
}

function dropZone(container, { multiple = false, accept = "", onFiles }) {
  const zone = el("label", "drop",
    `<div class="big">📄</div><div>Drop files here or <b>tap to browse</b></div><small>${accept ? accept.split(",").join(" · ") : "any file"}${multiple ? " · multiple allowed" : ""}</small>`);
  const inp = document.createElement("input");
  inp.type = "file";
  inp.accept = accept;
  inp.multiple = multiple;
  zone.appendChild(inp);
  zone.addEventListener("dragover", (e) => { e.preventDefault(); zone.classList.add("over"); });
  zone.addEventListener("dragleave", () => zone.classList.remove("over"));
  zone.addEventListener("drop", (e) => {
    e.preventDefault();
    zone.classList.remove("over");
    if (e.dataTransfer.files.length) onFiles([...e.dataTransfer.files]);
  });
  inp.addEventListener("change", () => { if (inp.files.length) onFiles([...inp.files]); inp.value = ""; });
  container.appendChild(zone);
  return zone;
}

function fileList(container, files, { onRemove, onMove } = {}) {
  container.innerHTML = "";
  files.forEach((f, i) => {
    const row = el("div", "file-row", `<span class="name"></span><span class="size">${fmtSize(f.size)}</span>`);
    $(".name", row).textContent = f.name;
    if (onMove && files.length > 1) {
      const up = Object.assign(el("button", "mini"), { textContent: "↑" });
      up.onclick = () => { if (i > 0) { [files[i - 1], files[i]] = [files[i], files[i - 1]]; onMove(); } };
      const down = Object.assign(el("button", "mini"), { textContent: "↓" });
      down.onclick = () => { if (i < files.length - 1) { [files[i + 1], files[i]] = [files[i], files[i + 1]]; onMove(); } };
      row.append(up, down);
    }
    if (onRemove) {
      const rm = Object.assign(el("button", "mini"), { textContent: "✕" });
      rm.onclick = () => { files.splice(i, 1); onRemove(); };
      row.append(rm);
    }
    container.appendChild(row);
  });
}

function parseRanges(str, max) {
  const set = new Set();
  for (const part of str.split(",")) {
    const p = part.trim();
    if (!p) continue;
    const m = p.match(/^(\d+)(?:\s*-\s*(\d+))?$/);
    if (!m) throw new Error(`Invalid range: "${p}"`);
    const a = parseInt(m[1]), b = m[2] ? parseInt(m[2]) : a;
    if (a < 1 || b > max || a > b) throw new Error(`Range "${p}" is outside 1-${max}`);
    for (let i = a; i <= b; i++) set.add(i - 1);
  }
  if (!set.size) throw new Error("Enter at least one page, e.g. 1-3,5");
  return [...set].sort((x, y) => x - y);
}

function singlePdfPicker(body) {
  const files = [];
  const list = el("div");
  const refresh = () => fileList(list, files, { onRemove: refresh });
  dropZone(body, { accept: ".pdf", onFiles: (fs) => { files.splice(0, files.length, fs[0]); refresh(); } });
  body.append(list);
  return files;
}

function resultsRow(container, blob, name) {
  const row = el("div", "result-item", `<span class="name">${name}</span><span class="size">${fmtSize(blob.size)}</span>`);
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: name, textContent: "Download" });
  row.append(a);
  container.append(row);
}

/* ---------- video helpers ---------- */
function loadVideo(file) {
  return new Promise((res, rej) => {
    const v = document.createElement("video");
    v.muted = true;
    v.playsInline = true;
    v.preload = "auto";
    v.onloadedmetadata = () => res(v);
    v.onerror = () => rej(new Error("Could not read this video format in the browser"));
    v.src = URL.createObjectURL(file);
  });
}
function seekVideo(v, t) {
  return new Promise((res) => {
    const on = () => { v.removeEventListener("seeked", on); res(); };
    v.addEventListener("seeked", on);
    v.currentTime = Math.min(t, Math.max(0, v.duration - 0.05));
  });
}
function encodeWav(audioBuffer) {
  const numCh = audioBuffer.numberOfChannels, sr = audioBuffer.sampleRate, len = audioBuffer.length;
  const blockAlign = numCh * 2, dataSize = len * blockAlign;
  const buf = new ArrayBuffer(44 + dataSize);
  const dv = new DataView(buf);
  const writeStr = (off, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(off + i, s.charCodeAt(i)); };
  writeStr(0, "RIFF"); dv.setUint32(4, 36 + dataSize, true); writeStr(8, "WAVE");
  writeStr(12, "fmt "); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, numCh, true);
  dv.setUint32(24, sr, true); dv.setUint32(28, sr * blockAlign, true); dv.setUint16(32, blockAlign, true); dv.setUint16(34, 16, true);
  writeStr(36, "data"); dv.setUint32(40, dataSize, true);
  const chans = [...Array(numCh)].map((_, c) => audioBuffer.getChannelData(c));
  let off = 44;
  for (let i = 0; i < len; i++) {
    for (let c = 0; c < numCh; c++) {
      const s = Math.max(-1, Math.min(1, chans[c][i]));
      dv.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      off += 2;
    }
  }
  return new Blob([buf], { type: "audio/wav" });
}

/* ---------- tool definitions ---------- */
const TOOLS = [
  /* ================= PDF ================= */
  {
    id: "merge", cat: "PDF", icon: "🧩", title: "Merge PDFs",
    desc: "Combine several PDFs into one, in any order.",
    render(body) {
      const files = [];
      const list = el("div");
      const status = el("p");
      const btn = Object.assign(el("button", "btn"), { textContent: "Merge PDFs" });
      const refresh = () => fileList(list, files, { onRemove: refresh, onMove: refresh });
      dropZone(body, { multiple: true, accept: ".pdf", onFiles: (fs) => { files.push(...fs); refresh(); } });
      body.append(list, btn, status);
      btn.onclick = async () => {
        if (files.length < 2) return setStatus(status, "Add at least 2 PDFs", "err");
        btn.disabled = true;
        try {
          setStatus(status, "Merging...");
          const { PDFDocument } = await loadPdfLib();
          const out = await PDFDocument.create();
          for (const f of files) {
            const src = await PDFDocument.load(await readBuf(f), { ignoreEncryption: true });
            (await out.copyPages(src, src.getPageIndices())).forEach((p) => out.addPage(p));
          }
          download(new Blob([await out.save()], { type: "application/pdf" }), "merged.pdf");
          setStatus(status, `Merged ${files.length} files → merged.pdf`, "ok");
        } catch (e) { setStatus(status, "Error: " + e.message, "err"); }
        btn.disabled = false;
      };
    }
  },
  {
    id: "extract", cat: "PDF", icon: "✂️", title: "Extract pages",
    desc: "Keep only the pages you want from a PDF.",
    render(body) {
      const files = singlePdfPicker(body);
      const pages = field("Pages to keep (e.g. 1-3,5)", `<input type="text" data-k="pages" placeholder="1-3,5">`);
      const status = el("p");
      const btn = Object.assign(el("button", "btn"), { textContent: "Extract" });
      body.append(pages, btn, status);
      btn.onclick = async () => {
        if (!files.length) return setStatus(status, "Add a PDF first", "err");
        btn.disabled = true;
        try {
          const { PDFDocument } = await loadPdfLib();
          const src = await PDFDocument.load(await readBuf(files[0]), { ignoreEncryption: true });
          const idx = parseRanges($("[data-k=pages]", body).value, src.getPageCount());
          const out = await PDFDocument.create();
          (await out.copyPages(src, idx)).forEach((p) => out.addPage(p));
          download(new Blob([await out.save()], { type: "application/pdf" }), "extracted.pdf");
          setStatus(status, `Kept ${idx.length} page(s) → extracted.pdf`, "ok");
        } catch (e) { setStatus(status, "Error: " + e.message, "err"); }
        btn.disabled = false;
      };
    }
  },
  {
    id: "rotate", cat: "PDF", icon: "🔄", title: "Rotate PDF",
    desc: "Fix sideways scans - rotate every page.",
    render(body) {
      const files = singlePdfPicker(body);
      const rot = field("Rotation", `<select data-k="rot"><option value="90">90° clockwise</option><option value="180">180°</option><option value="270">90° counter-clockwise</option></select>`);
      const status = el("p");
      const btn = Object.assign(el("button", "btn"), { textContent: "Rotate" });
      body.append(rot, btn, status);
      btn.onclick = async () => {
        if (!files.length) return setStatus(status, "Add a PDF first", "err");
        btn.disabled = true;
        try {
          const { PDFDocument, degrees } = await loadPdfLib();
          const doc = await PDFDocument.load(await readBuf(files[0]), { ignoreEncryption: true });
          const angle = parseInt($("[data-k=rot]", body).value, 10);
          doc.getPages().forEach((p) => p.setRotation(degrees((p.getRotation().angle + angle) % 360)));
          download(new Blob([await doc.save()], { type: "application/pdf" }), "rotated.pdf");
          setStatus(status, "Done → rotated.pdf", "ok");
        } catch (e) { setStatus(status, "Error: " + e.message, "err"); }
        btn.disabled = false;
      };
    }
  },
  {
    id: "delete-pages", cat: "PDF", icon: "🗑️", title: "Delete pages",
    desc: "Remove unwanted pages from a PDF.",
    render(body) {
      const files = singlePdfPicker(body);
      const pages = field("Pages to delete (e.g. 2,4-6)", `<input type="text" data-k="pages" placeholder="2,4-6">`);
      const status = el("p");
      const btn = Object.assign(el("button", "btn"), { textContent: "Delete pages" });
      body.append(pages, btn, status);
      btn.onclick = async () => {
        if (!files.length) return setStatus(status, "Add a PDF first", "err");
        btn.disabled = true;
        try {
          const { PDFDocument } = await loadPdfLib();
          const doc = await PDFDocument.load(await readBuf(files[0]), { ignoreEncryption: true });
          const idx = parseRanges($("[data-k=pages]", body).value, doc.getPageCount());
          if (idx.length >= doc.getPageCount()) throw new Error("That would delete every page");
          [...idx].sort((a, b) => b - a).forEach((i) => doc.removePage(i));
          download(new Blob([await doc.save()], { type: "application/pdf" }), "cleaned.pdf");
          setStatus(status, `Removed ${idx.length} page(s) → cleaned.pdf`, "ok");
        } catch (e) { setStatus(status, "Error: " + e.message, "err"); }
        btn.disabled = false;
      };
    }
  },
  {
    id: "split", cat: "PDF", icon: "📑", title: "Split PDF",
    desc: "Split every page into its own PDF (ZIP).",
    render(body) {
      const files = singlePdfPicker(body);
      const status = el("p");
      const btn = Object.assign(el("button", "btn"), { textContent: "Split into pages" });
      body.append(btn, status);
      btn.onclick = async () => {
        if (!files.length) return setStatus(status, "Add a PDF first", "err");
        btn.disabled = true;
        try {
          const { PDFDocument } = await loadPdfLib();
          const JSZip = (await loadJSZip()).default;
          const src = await PDFDocument.load(await readBuf(files[0]), { ignoreEncryption: true });
          const zip = new JSZip();
          for (let i = 0; i < src.getPageCount(); i++) {
            const out = await PDFDocument.create();
            (await out.copyPages(src, [i])).forEach((p) => out.addPage(p));
            zip.file(`page-${String(i + 1).padStart(2, "0")}.pdf`, await out.save());
            setStatus(status, `Splitting ${i + 1}/${src.getPageCount()}...`);
          }
          download(await zip.generateAsync({ type: "blob" }), "split.zip");
          setStatus(status, `Split ${src.getPageCount()} pages → split.zip`, "ok");
        } catch (e) { setStatus(status, "Error: " + e.message, "err"); }
        btn.disabled = false;
      };
    }
  },
  {
    id: "pdf-to-images", cat: "PDF", icon: "🖼️", title: "PDF → images",
    desc: "Turn each page into a PNG or JPG.",
    render(body) {
      const files = singlePdfPicker(body);
      const opts = el("div", "row", `
        <div class="field"><label>Format</label><select data-k="fmt"><option value="png">PNG</option><option value="jpeg">JPG</option></select></div>
        <div class="field"><label>Quality</label><select data-k="scale"><option value="1.5">Fast (1.5x)</option><option value="2" selected>Balanced (2x)</option><option value="3">Sharp (3x)</option></select></div>`);
      const progress = el("div", "progress hidden", "<div></div>");
      const results = el("div", "results");
      const status = el("p");
      const btn = Object.assign(el("button", "btn"), { textContent: "Convert" });
      body.append(opts, btn, progress, status, results);
      btn.onclick = async () => {
        if (!files.length) return setStatus(status, "Add a PDF first", "err");
        btn.disabled = true;
        results.innerHTML = "";
        try {
          const pdfjs = await loadPdfJs();
          const pdf = await pdfjs.getDocument({ data: new Uint8Array(await readBuf(files[0])) }).promise;
          const fmt = $("[data-k=fmt]", body).value;
          const scale = parseFloat($("[data-k=scale]", body).value);
          const blobs = [];
          progress.classList.remove("hidden");
          for (let i = 1; i <= pdf.numPages; i++) {
            setStatus(status, `Rendering page ${i}/${pdf.numPages}...`);
            const page = await pdf.getPage(i);
            const vp = page.getViewport({ scale });
            const canvas = document.createElement("canvas");
            canvas.width = vp.width; canvas.height = vp.height;
            await page.render({ canvasContext: canvas.getContext("2d"), viewport: vp }).promise;
            const blob = await new Promise((res) => canvas.toBlob(res, "image/" + fmt, 0.92));
            blobs.push({ blob, name: `page-${String(i).padStart(2, "0")}.${fmt === "jpeg" ? "jpg" : "png"}` });
            $("div", progress).style.width = (i / pdf.numPages * 100) + "%";
            page.cleanup();
          }
          blobs.forEach(({ blob, name }) => resultsRow(results, blob, name));
          const zipBtn = Object.assign(el("button", "btn ghost"), { textContent: "Download all as ZIP" });
          zipBtn.onclick = async () => {
            const JSZip = (await loadJSZip()).default;
            const zip = new JSZip();
            blobs.forEach(({ blob, name }) => zip.file(name, blob));
            download(await zip.generateAsync({ type: "blob" }), "pages.zip");
          };
          results.append(zipBtn);
          setStatus(status, `Done - ${blobs.length} page(s)`, "ok");
        } catch (e) { setStatus(status, "Error: " + e.message, "err"); }
        progress.classList.add("hidden");
        btn.disabled = false;
      };
    }
  },
  {
    id: "images-to-pdf", cat: "PDF", icon: "📚", title: "Images → PDF",
    desc: "Turn photos or scans into one PDF.",
    render(body) {
      const files = [];
      const list = el("div");
      const opts = el("div", "row", `<div class="field"><label>Page size</label><select data-k="psize"><option value="fit">Fit image (auto)</option><option value="a4">A4</option><option value="letter">Letter</option></select></div>`);
      const status = el("p");
      const btn = Object.assign(el("button", "btn"), { textContent: "Create PDF" });
      const refresh = () => fileList(list, files, { onRemove: refresh, onMove: refresh });
      dropZone(body, { multiple: true, accept: "image/*", onFiles: (fs) => { files.push(...fs); refresh(); } });
      body.append(list, opts, btn, status);
      btn.onclick = async () => {
        if (!files.length) return setStatus(status, "Add at least one image", "err");
        btn.disabled = true;
        try {
          setStatus(status, "Building PDF...");
          const { PDFDocument, PageSizes } = await loadPdfLib();
          const out = await PDFDocument.create();
          const psize = $("[data-k=psize]", body).value;
          for (const f of files) {
            let bytes = new Uint8Array(await readBuf(f));
            let type = f.type;
            if (!/^image\/(png|jpeg)$/.test(type)) {
              const img = new Image();
              img.src = await readUrl(f);
              await img.decode();
              const c = document.createElement("canvas");
              c.width = img.naturalWidth; c.height = img.naturalHeight;
              c.getContext("2d").drawImage(img, 0, 0);
              const jpg = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.92));
              bytes = new Uint8Array(await jpg.arrayBuffer());
              type = "image/jpeg";
            }
            const emb = type === "image/png" ? await out.embedPng(bytes) : await out.embedJpg(bytes);
            let pw, ph;
            if (psize === "fit") { pw = emb.width; ph = emb.height; }
            else { [pw, ph] = psize === "a4" ? PageSizes.A4 : PageSizes.Letter; }
            const page = out.addPage([pw, ph]);
            if (psize === "fit") page.drawImage(emb, { x: 0, y: 0, width: pw, height: ph });
            else {
              const s = Math.min(pw / emb.width, ph / emb.height, 1);
              page.drawImage(emb, { x: (pw - emb.width * s) / 2, y: (ph - emb.height * s) / 2, width: emb.width * s, height: emb.height * s });
            }
          }
          download(new Blob([await out.save()], { type: "application/pdf" }), "images.pdf");
          setStatus(status, `Created images.pdf from ${files.length} image(s)`, "ok");
        } catch (e) { setStatus(status, "Error: " + e.message, "err"); }
        btn.disabled = false;
      };
    }
  },
  {
    id: "watermark", cat: "PDF", icon: "💧", title: "Watermark PDF",
    desc: "Stamp text across every page.",
    render(body) {
      const files = singlePdfPicker(body);
      const opts = el("div", "row");
      opts.append(
        field("Watermark text", `<input type="text" data-k="wm" value="CONFIDENTIAL">`),
        field("Opacity", `<select data-k="op"><option value="0.15">Light</option><option value="0.3" selected>Medium</option><option value="0.5">Strong</option></select>`),
        field("Size", `<select data-k="size"><option value="small">Small</option><option value="medium" selected>Medium</option><option value="large">Large</option></select>`));
      const status = el("p");
      const btn = Object.assign(el("button", "btn"), { textContent: "Add watermark" });
      body.append(opts, btn, status);
      btn.onclick = async () => {
        if (!files.length) return setStatus(status, "Add a PDF first", "err");
        btn.disabled = true;
        try {
          const { PDFDocument, StandardFonts, rgb } = await loadPdfLib();
          const doc = await PDFDocument.load(await readBuf(files[0]), { ignoreEncryption: true });
          const font = await doc.embedFont(StandardFonts.HelveticaBold);
          const text = $("[data-k=wm]", body).value || "CONFIDENTIAL";
          const op = parseFloat($("[data-k=op]", body).value);
          const sizeFactor = { small: 0.05, medium: 0.08, large: 0.12 }[$("[data-k=size]", body).value];
          for (const page of doc.getPages()) {
            const { width, height } = page.getSize();
            const size = Math.min(width, height) * sizeFactor;
            const tw = font.widthOfTextAtSize(text, size);
            page.drawText(text, {
              x: (width - tw) / 2,
              y: height / 2 - size / 2,
              size, font,
              color: rgb(0.4, 0.4, 0.4),
              opacity: op
            });
          }
          download(new Blob([await doc.save()], { type: "application/pdf" }), "watermarked.pdf");
          setStatus(status, "Done → watermarked.pdf", "ok");
        } catch (e) { setStatus(status, "Error: " + e.message, "err"); }
        btn.disabled = false;
      };
    }
  },

  /* ================= Images ================= */
  {
    id: "bg-remover", cat: "Images", icon: "🪄", title: "Background remover",
    desc: "Erase the background of any photo - AI runs locally.",
    render(body) {
      const files = [];
      const list = el("div");
      const status = el("p");
      const note = el("p", "note", "First run downloads the AI model (~40 MB) - it is cached after that. On older phones this can take a minute.");
      const btn = Object.assign(el("button", "btn"), { textContent: "Remove background" });
      const out = el("div", "results");
      const refresh = () => fileList(list, files, { onRemove: refresh });
      dropZone(body, { accept: "image/*", onFiles: (fs) => { files.splice(0, files.length, fs[0]); refresh(); } });
      body.append(list, btn, note, status, out);
      btn.onclick = async () => {
        if (!files.length) return setStatus(status, "Add an image first", "err");
        btn.disabled = true;
        out.innerHTML = "";
        try {
          setStatus(status, "Loading AI model... first run takes a while");
          const { removeBackground } = await loadBgRemover();
          setStatus(status, "Removing background...");
          const blob = await removeBackground(files[0], {
            progress: (key, cur, total) => { if (total) setStatus(status, `${key}: ${Math.round(cur / total * 100)}%`); }
          });
          const png = new Blob([blob], { type: "image/png" });
          const img = Object.assign(el("img", "preview-img"), { src: URL.createObjectURL(png) });
          out.append(img);
          resultsRow(out, png, "cutout.png");
          setStatus(status, "Done!", "ok");
        } catch (e) { setStatus(status, "Error: " + e.message, "err"); }
        btn.disabled = false;
      };
    }
  },
  {
    id: "img-optimizer", cat: "Images", icon: "⚡", title: "Compress & convert",
    desc: "Shrink, convert or resize any image.",
    render(body) {
      const files = [];
      const list = el("div");
      const opts = el("div", "row");
      opts.append(
        field("Format", `<select data-k="fmt"><option value="keep">Keep original</option><option value="image/webp">WebP (smallest)</option><option value="image/jpeg">JPEG</option><option value="image/png">PNG</option></select>`),
        field("Quality", `<select data-k="q"><option value="0.6">60%</option><option value="0.75">75%</option><option value="0.85" selected>85%</option><option value="0.95">95%</option></select>`),
        field("Max width (0 = keep)", `<input type="number" data-k="w" value="0" min="0" max="4096">`));
      const status = el("p");
      const out = el("div", "results");
      const btn = Object.assign(el("button", "btn"), { textContent: "Optimize" });
      const refresh = () => fileList(list, files, { onRemove: refresh });
      dropZone(body, { accept: "image/*", onFiles: (fs) => { files.splice(0, files.length, fs[0]); refresh(); } });
      body.append(list, opts, btn, status, out);
      btn.onclick = async () => {
        if (!files.length) return setStatus(status, "Add an image first", "err");
        btn.disabled = true;
        out.innerHTML = "";
        try {
          const file = files[0];
          const img = new Image();
          img.src = await readUrl(file);
          await img.decode();
          let w = img.naturalWidth, h = img.naturalHeight;
          const maxW = parseInt($("[data-k=w]", body).value, 10) || 0;
          if (maxW > 0 && w > maxW) { h = Math.round(h * maxW / w); w = maxW; }
          const canvas = document.createElement("canvas");
          canvas.width = w; canvas.height = h;
          canvas.getContext("2d").drawImage(img, 0, 0, w, h);
          const fmtSel = $("[data-k=fmt]", body).value;
          const fmt = fmtSel === "keep" ? (file.type === "image/png" || file.type === "image/webp" ? file.type : "image/jpeg") : fmtSel;
          const q = parseFloat($("[data-k=q]", body).value);
          const blob = await new Promise((r) => canvas.toBlob(r, fmt, q));
          const ext = fmt.split("/")[1].replace("jpeg", "jpg");
          const name = file.name.replace(/\.[^.]+$/, "") + "." + ext;
          const saved = Math.round((1 - blob.size / file.size) * 100);
          const img2 = Object.assign(el("img", "preview-img"), { src: URL.createObjectURL(blob) });
          out.append(img2);
          resultsRow(out, blob, name);
          setStatus(status, `${fmtSize(file.size)} → ${fmtSize(blob.size)} (${saved > 0 ? saved + "% smaller" : "no size gain"}), ${w}x${h}`, "ok");
        } catch (e) { setStatus(status, "Error: " + e.message, "err"); }
        btn.disabled = false;
      };
    }
  },

  /* ================= Video ================= */
  {
    id: "video-frames", cat: "Video", icon: "🎞️", title: "Extract frames",
    desc: "Grab still frames from a video as images.",
    render(body) {
      const files = [];
      const list = el("div");
      const opts = el("div", "row");
      opts.append(
        field("Every N seconds", `<input type="number" data-k="step" value="2" min="0.1" step="0.1">`),
        field("Max frames", `<input type="number" data-k="max" value="10" min="1" max="50">`));
      const status = el("p");
      const progress = el("div", "progress hidden", "<div></div>");
      const results = el("div", "results");
      const btn = Object.assign(el("button", "btn"), { textContent: "Extract frames" });
      const refresh = () => fileList(list, files, { onRemove: refresh });
      dropZone(body, { accept: "video/*", onFiles: (fs) => { files.splice(0, files.length, fs[0]); refresh(); } });
      body.append(list, opts, btn, progress, status, results);
      btn.onclick = async () => {
        if (!files.length) return setStatus(status, "Add a video first", "err");
        btn.disabled = true;
        results.innerHTML = "";
        try {
          const v = await loadVideo(files[0]);
          const step = parseFloat($("[data-k=step]", body).value) || 2;
          const max = parseInt($("[data-k=max]", body).value, 10) || 10;
          const canvas = document.createElement("canvas");
          canvas.width = v.videoWidth; canvas.height = v.videoHeight;
          const ctx = canvas.getContext("2d");
          const JSZip = (await loadJSZip()).default;
          const zip = new JSZip();
          progress.classList.remove("hidden");
          let n = 0;
          for (let t = 0; t < v.duration && n < max; t += step, n++) {
            setStatus(status, `Capturing frame at ${t.toFixed(1)}s...`);
            await seekVideo(v, t);
            ctx.drawImage(v, 0, 0);
            const blob = await new Promise((r) => canvas.toBlob(r, "image/png"));
            zip.file(`frame-${String(n + 1).padStart(2, "0")}-${t.toFixed(1)}s.png`, blob);
            resultsRow(results, blob, `frame-${n + 1} @ ${t.toFixed(1)}s`);
            $("div", progress).style.width = (t / v.duration * 100) + "%";
          }
          const zipBtn = Object.assign(el("button", "btn ghost"), { textContent: "Download all frames (ZIP)" });
          zipBtn.onclick = async () => download(await zip.generateAsync({ type: "blob" }), "frames.zip");
          results.append(zipBtn);
          setStatus(status, `Done - ${n} frame(s)`, "ok");
        } catch (e) { setStatus(status, "Error: " + e.message, "err"); }
        progress.classList.add("hidden");
        btn.disabled = false;
      };
    }
  },
  {
    id: "video-audio", cat: "Video", icon: "🎧", title: "Extract audio",
    desc: "Pull the soundtrack out of a video as WAV.",
    render(body) {
      const files = [];
      const list = el("div");
      const status = el("p");
      const btn = Object.assign(el("button", "btn"), { textContent: "Extract audio" });
      const refresh = () => fileList(list, files, { onRemove: refresh });
      dropZone(body, { accept: "video/*,audio/*", onFiles: (fs) => { files.splice(0, files.length, fs[0]); refresh(); } });
      body.append(list, btn, status);
      btn.onclick = async () => {
        if (!files.length) return setStatus(status, "Add a video first", "err");
        btn.disabled = true;
        try {
          setStatus(status, "Decoding audio...");
          const ctx = new OfflineAudioContext(2, 44100, 44100);
          const audioBuf = await ctx.decodeAudioData(await readBuf(files[0]));
          const wav = encodeWav(audioBuf);
          download(wav, files[0].name.replace(/\.[^.]+$/, "") + ".wav");
          setStatus(status, `Done - ${fmtSize(wav.size)} WAV (${Math.round(audioBuf.duration)}s)`, "ok");
        } catch (e) { setStatus(status, "Error: " + e.message, "err"); }
        btn.disabled = false;
      };
    }
  },
  {
    id: "video-info", cat: "Video", icon: "📊", title: "Video info",
    desc: "Duration, resolution and details of a video.",
    render(body) {
      const files = [];
      const list = el("div");
      const status = el("p");
      const out = el("div", "out-box hidden");
      const btn = Object.assign(el("button", "btn"), { textContent: "Inspect video" });
      const refresh = () => fileList(list, files, { onRemove: refresh });
      dropZone(body, { accept: "video/*", onFiles: (fs) => { files.splice(0, files.length, fs[0]); refresh(); } });
      body.append(list, btn, status, out);
      btn.onclick = async () => {
        if (!files.length) return setStatus(status, "Add a video first", "err");
        btn.disabled = true;
        try {
          const v = await loadVideo(files[0]);
          const mins = Math.floor(v.duration / 60), secs = Math.round(v.duration % 60);
          out.textContent =
            `File:      ${files[0].name}\n` +
            `Size:      ${fmtSize(files[0].size)}\n` +
            `Type:      ${files[0].type || "unknown"}\n` +
            `Duration:  ${mins}m ${secs}s (${v.duration.toFixed(2)}s)\n` +
            `Resolution: ${v.videoWidth} x ${v.videoHeight}\n` +
            `Aspect:    ${(v.videoWidth / v.videoHeight).toFixed(2)}:1`;
          out.classList.remove("hidden");
          setStatus(status, "Done", "ok");
          URL.revokeObjectURL(v.src);
        } catch (e) { setStatus(status, "Error: " + e.message, "err"); }
        btn.disabled = false;
      };
    }
  },

  /* ================= Text & Dev ================= */
  {
    id: "json", cat: "Text & Dev", icon: "🧾", title: "JSON formatter",
    desc: "Pretty-print, minify and validate JSON.",
    render(body) {
      const ta = field("JSON", `<textarea data-k="json" placeholder='{"hello":"world"}'></textarea>`);
      const status = el("p");
      const out = el("div", "out-box hidden");
      const row = el("div", "row");
      const fmtBtn = Object.assign(el("button", "btn"), { textContent: "Format" });
      const minBtn = Object.assign(el("button", "btn ghost"), { textContent: "Minify" });
      const copyBtn = Object.assign(el("button", "btn ghost"), { textContent: "Copy" });
      row.append(fmtBtn, minBtn, copyBtn);
      body.append(ta, row, status, out);
      const run = (indent) => {
        try {
          const val = JSON.parse($("[data-k=json]", body).value);
          out.textContent = JSON.stringify(val, null, indent);
          out.classList.remove("hidden");
          setStatus(status, "Valid JSON ✓", "ok");
        } catch (e) {
          out.classList.add("hidden");
          setStatus(status, "Invalid: " + e.message, "err");
        }
      };
      fmtBtn.onclick = () => run(2);
      minBtn.onclick = () => run(0);
      copyBtn.onclick = () => { if (out.textContent) { copyText(out.textContent); setStatus(status, "Copied", "ok"); } };
    }
  },
  {
    id: "base64", cat: "Text & Dev", icon: "🔐", title: "Base64",
    desc: "Encode or decode text as Base64.",
    render(body) {
      const ta = field("Text", `<textarea data-k="b64" placeholder="Hello world"></textarea>`);
      const status = el("p");
      const out = el("div", "out-box hidden");
      const row = el("div", "row");
      const enc = Object.assign(el("button", "btn"), { textContent: "Encode" });
      const dec = Object.assign(el("button", "btn ghost"), { textContent: "Decode" });
      const copyBtn = Object.assign(el("button", "btn ghost"), { textContent: "Copy" });
      row.append(enc, dec, copyBtn);
      body.append(ta, row, status, out);
      enc.onclick = () => {
        const bytes = new TextEncoder().encode($("[data-k=b64]", body).value);
        let bin = "";
        bytes.forEach((b) => bin += String.fromCharCode(b));
        out.textContent = btoa(bin);
        out.classList.remove("hidden");
        setStatus(status, "Encoded", "ok");
      };
      dec.onclick = () => {
        try {
          const bin = atob($("[data-k=b64]", body).value.trim());
          out.textContent = new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
          out.classList.remove("hidden");
          setStatus(status, "Decoded", "ok");
        } catch { setStatus(status, "Invalid Base64", "err"); }
      };
      copyBtn.onclick = () => { if (out.textContent) { copyText(out.textContent); setStatus(status, "Copied", "ok"); } };
    }
  },
  {
    id: "hash", cat: "Text & Dev", icon: "#️⃣", title: "Hash generator",
    desc: "SHA hashes of any text, computed locally.",
    render(body) {
      const ta = field("Text", `<textarea data-k="hash" placeholder="Type anything..."></textarea>`);
      const algo = field("Algorithm", `<select data-k="algo"><option>SHA-256</option><option>SHA-1</option><option>SHA-384</option><option>SHA-512</option></select>`);
      const status = el("p");
      const out = el("div", "out-box hidden");
      const btn = Object.assign(el("button", "btn"), { textContent: "Generate hash" });
      body.append(ta, algo, btn, status, out);
      btn.onclick = async () => {
        const data = new TextEncoder().encode($("[data-k=hash]", body).value);
        const buf = await crypto.subtle.digest($("[data-k=algo]", body).value, data);
        out.textContent = [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
        out.classList.remove("hidden");
        setStatus(status, "Done", "ok");
      };
    }
  },
  {
    id: "uuid", cat: "Text & Dev", icon: "🆔", title: "UUID generator",
    desc: "Generate random v4 UUIDs.",
    render(body) {
      const count = field("How many", `<input type="number" data-k="n" value="5" min="1" max="100">`);
      const status = el("p");
      const out = el("div", "out-box hidden");
      const row = el("div", "row");
      const btn = Object.assign(el("button", "btn"), { textContent: "Generate" });
      const copyBtn = Object.assign(el("button", "btn ghost"), { textContent: "Copy all" });
      row.append(btn, copyBtn);
      body.append(count, row, status, out);
      btn.onclick = () => {
        const n = Math.min(100, Math.max(1, parseInt($("[data-k=n]", body).value, 10) || 5));
        out.textContent = Array.from({ length: n }, () => crypto.randomUUID()).join("\n");
        out.classList.remove("hidden");
        setStatus(status, `Generated ${n}`, "ok");
      };
      copyBtn.onclick = () => { if (out.textContent) { copyText(out.textContent); setStatus(status, "Copied", "ok"); } };
    }
  },
  {
    id: "qr", cat: "Text & Dev", icon: "🔳", title: "QR code",
    desc: "Turn any text or link into a QR code.",
    render(body) {
      const txt = field("Text or URL", `<input type="text" data-k="qr" value="https://afno.top">`);
      const status = el("p");
      const out = el("div", "results");
      const btn = Object.assign(el("button", "btn"), { textContent: "Generate QR" });
      body.append(txt, btn, status, out);
      btn.onclick = async () => {
        btn.disabled = true;
        try {
          const mod = await loadQrGen();
          const qrcode = mod.default || mod;
          const qr = qrcode(0, "M");
          qr.addData($("[data-k=qr]", body).value || " ");
          qr.make();
          const n = qr.getModuleCount(), scale = 8, pad = 4;
          const canvas = document.createElement("canvas");
          canvas.width = canvas.height = n * scale + pad * 2;
          const ctx = canvas.getContext("2d");
          ctx.fillStyle = "#fff";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.fillStyle = "#000";
          for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) ctx.fillRect(pad + c * scale, pad + r * scale, scale, scale);
          const blob = await new Promise((r) => canvas.toBlob(r, "image/png"));
          out.innerHTML = "";
          out.append(Object.assign(el("img", "preview-img"), { src: URL.createObjectURL(blob), style: "max-width:240px" }));
          resultsRow(out, blob, "qr.png");
          setStatus(status, "Done", "ok");
        } catch (e) { setStatus(status, "Error: " + e.message, "err"); }
        btn.disabled = false;
      };
    }
  },
  {
    id: "color", cat: "Text & Dev", icon: "🎨", title: "Color converter",
    desc: "Convert between HEX, RGB and HSL.",
    render(body) {
      const picker = field("Pick a color", `<input type="color" data-k="color" value="#2dd4bf" style="height:44px">`);
      const swatch = el("div", "swatch");
      const out = el("div", "out-box");
      body.append(picker, swatch, out);
      const update = () => {
        const hex = $("[data-k=color]", body).value;
        const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
        const [h, s, l] = (() => {
          const rn = r / 255, gn = g / 255, bn = b / 255;
          const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
          let h = 0, s = 0;
          const l = (max + min) / 2;
          if (max !== min) {
            const d = max - min;
            s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
            if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0));
            else if (max === gn) h = (bn - rn) / d + 2;
            else h = (rn - gn) / d + 4;
            h /= 6;
          }
          return [Math.round(h * 360), Math.round(s * 100), Math.round(l * 100)];
        })();
        swatch.style.background = hex;
        out.textContent = `HEX: ${hex.toUpperCase()}\nRGB: rgb(${r}, ${g}, ${b})\nHSL: hsl(${h}, ${s}%, ${l}%)`;
      };
      picker.querySelector("input").addEventListener("input", update);
      update();
    }
  },
  {
    id: "case", cat: "Text & Dev", icon: "🔤", title: "Case converter",
    desc: "UPPER, lower, Title, camelCase and more.",
    render(body) {
      const ta = field("Text", `<textarea data-k="case" placeholder="hello world"></textarea>`);
      const modes = [
        ["UPPER", (s) => s.toUpperCase()],
        ["lower", (s) => s.toLowerCase()],
        ["Title", (s) => s.replace(/\w\S*/g, (w) => w[0].toUpperCase() + w.slice(1).toLowerCase())],
        ["Sentence", (s) => s.toLowerCase().replace(/(^\s*\w|[.!?]\s+\w)/g, (c) => c.toUpperCase())],
        ["camelCase", (s) => s.trim().split(/[\s_\-]+/).map((w, i) => i ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w.toLowerCase()).join("")],
        ["snake_case", (s) => s.trim().split(/[\s\-]+/).join("_").toLowerCase()],
        ["kebab-case", (s) => s.trim().split(/[\s_]+/).join("-").toLowerCase()]
      ];
      const row = el("div", "row");
      modes.forEach(([label, fn]) => {
        const b = Object.assign(el("button", "btn ghost"), { textContent: label });
        b.onclick = () => { $("[data-k=case]", body).value = fn($("[data-k=case]", body).value); };
        row.append(b);
      });
      body.append(ta, row);
    }
  },
  {
    id: "password", cat: "Text & Dev", icon: "🔑", title: "Password generator",
    desc: "Strong random passwords, generated locally.",
    render(body) {
      const opts = el("div", "row");
      opts.append(
        field("Length", `<input type="number" data-k="len" value="20" min="8" max="128">`),
        field("Options", `<select data-k="opts">
          <option value="all" selected>Letters + numbers + symbols</option>
          <option value="alnum">Letters + numbers</option>
          <option value="alpha">Letters only</option>
        </select>`));
      const out = el("div", "out-box");
      const row = el("div", "row");
      const btn = Object.assign(el("button", "btn"), { textContent: "Generate" });
      const copyBtn = Object.assign(el("button", "btn ghost"), { textContent: "Copy" });
      row.append(btn, copyBtn);
      body.append(opts, row, out);
      btn.onclick = () => {
        const len = Math.min(128, Math.max(8, parseInt($("[data-k=len]", body).value, 10) || 20));
        const mode = $("[data-k=opts]", body).value;
        let chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
        if (mode !== "alpha") chars += "0123456789";
        if (mode === "all") chars += "!@#$%^&*()-_=+[]{};:,.?/";
        const outChars = [];
        const rand = new Uint32Array(len);
        crypto.getRandomValues(rand);
        for (let i = 0; i < len; i++) outChars.push(chars[rand[i] % chars.length]);
        out.textContent = outChars.join("");
      };
      copyBtn.onclick = () => { if (out.textContent) copyText(out.textContent); };
      btn.onclick();
    }
  }
];

/* ---------- categories ---------- */
const CATEGORIES = [
  { id: "PDF", icon: "📄", desc: "anything about PDF files" },
  { id: "Images", icon: "🖼️", desc: "clean, shrink and convert pictures" },
  { id: "Video", icon: "🎬", desc: "work with videos locally" },
  { id: "Text & Dev", icon: "🧑‍💻", desc: "quick utilities for text and code" }
];

/* ---------- router + rendering ---------- */
const sections = $("#toolSections");
const home = $("#home");
const panel = $("#tool");
const body = $("#toolBody");
const title = $("#toolTitle");

for (const cat of CATEGORIES) {
  const tools = TOOLS.filter((t) => t.cat === cat.id);
  if (!tools.length) continue;
  const sec = el("section", "category", `
    <div class="category-head">
      <h2>${cat.icon} ${cat.id}</h2>
      <span class="count">${tools.length} tool${tools.length > 1 ? "s" : ""}</span>
      <div class="line"></div>
    </div>
    <div class="tools"></div>`);
  const grid = $(".tools", sec);
  for (const t of tools) {
    const card = el("button", "tool-card", `<span class="ico">${t.icon}</span><h3>${t.title}</h3><p>${t.desc}</p>`);
    card.onclick = () => { location.hash = t.id; };
    grid.append(card);
  }
  sections.append(sec);
}

function route() {
  const id = location.hash.slice(1);
  const tool = TOOLS.find((t) => t.id === id);
  if (!tool) {
    home.classList.remove("hidden");
    panel.classList.add("hidden");
    document.title = "Tools - afno.top";
    return;
  }
  home.classList.add("hidden");
  panel.classList.remove("hidden");
  title.textContent = tool.title;
  document.title = tool.title + " - afno.top tools";
  body.innerHTML = "";
  tool.render(body);
  window.scrollTo(0, 0);
}
addEventListener("hashchange", route);
route();

$("#backBtn").onclick = () => { location.hash = ""; };

/* ---------- theme ---------- */
const root = document.documentElement;
const toggle = $("#themeToggle");
const paint = () => { toggle.textContent = root.dataset.theme === "dark" ? "☀" : "☾"; };
paint();
toggle.onclick = () => {
  root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
  localStorage.setItem("theme", root.dataset.theme);
  paint();
};
