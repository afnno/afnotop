// afno.top - browser tools. Everything runs locally; nothing is uploaded.
const CDN = "https://cdn.jsdelivr.net/npm/";

/* ---------- lazy library loaders ---------- */
const loadPdfLib = () => import(CDN + "pdf-lib@1.17.1/+esm");
const loadJSZip = () => import(CDN + "jszip@3/+esm");
const loadBgRemover = () => import(CDN + "@imgly/background-removal@1/+esm");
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

function dropZone(input, { multiple = false, accept = "", onFiles }) {
  const zone = document.createElement("label");
  zone.className = "drop";
  zone.innerHTML = `<div class="big">📄</div><div>Drop files here or <b>tap to browse</b></div><small>${accept ? accept.split(",").join(" · ") : "any file"}${multiple ? " · multiple allowed" : ""}</small>`;
  const inp = document.createElement("input");
  inp.type = "file";
  inp.accept = accept;
  inp.multiple = multiple;
  input.appendChild(inp);
  zone.appendChild(inp);
  zone.addEventListener("dragover", (e) => { e.preventDefault(); zone.classList.add("over"); });
  zone.addEventListener("dragleave", () => zone.classList.remove("over"));
  zone.addEventListener("drop", (e) => {
    e.preventDefault();
    zone.classList.remove("over");
    if (e.dataTransfer.files.length) onFiles([...e.dataTransfer.files]);
  });
  inp.addEventListener("change", () => { if (inp.files.length) onFiles([...inp.files]); inp.value = ""; });
  return zone;
}

function fileList(container, files, { onRemove, onMove } = {}) {
  container.innerHTML = "";
  files.forEach((f, i) => {
    const row = document.createElement("div");
    row.className = "file-row";
    row.innerHTML = `<span class="name">${f.name}</span><span class="size">${fmtSize(f.size)}</span>`;
    if (onMove && files.length > 1) {
      const up = Object.assign(document.createElement("button"), { className: "mini", textContent: "↑" });
      up.onclick = () => { if (i > 0) { [files[i - 1], files[i]] = [files[i], files[i - 1]]; onMove(); } };
      const down = Object.assign(document.createElement("button"), { className: "mini", textContent: "↓" });
      down.onclick = () => { if (i < files.length - 1) { [files[i + 1], files[i]] = [files[i], files[i + 1]]; onMove(); } };
      row.append(up, down);
    }
    if (onRemove) {
      const rm = Object.assign(document.createElement("button"), { className: "mini", textContent: "✕" });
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

/* ---------- tool definitions ---------- */
const TOOLS = [
  {
    id: "merge", icon: "🧩", tag: "PDF", title: "Merge PDFs",
    desc: "Combine several PDFs into one, in any order.",
    render(body) {
      const files = [];
      const list = document.createElement("div");
      const status = document.createElement("p");
      const btn = Object.assign(document.createElement("button"), { className: "btn", textContent: "Merge PDFs" });
      const refresh = () => fileList(list, files, { onRemove: refresh, onMove: refresh });
      body.append(dropZone(body, { multiple: true, accept: ".pdf", onFiles: (fs) => { files.push(...fs); refresh(); } }), list, btn, status);
      btn.onclick = async () => {
        if (files.length < 2) return setStatus(status, "Add at least 2 PDFs", "err");
        btn.disabled = true;
        try {
          setStatus(status, "Merging...");
          const { PDFDocument } = await loadPdfLib();
          const out = await PDFDocument.create();
          for (const f of files) {
            const src = await PDFDocument.load(await readBuf(f), { ignoreEncryption: true });
            const pages = await out.copyPages(src, src.getPageIndices());
            pages.forEach((p) => out.addPage(p));
          }
          download(new Blob([await out.save()], { type: "application/pdf" }), "merged.pdf");
          setStatus(status, `Merged ${files.length} files → merged.pdf`, "ok");
        } catch (e) { setStatus(status, "Error: " + e.message, "err"); }
        btn.disabled = false;
      };
    }
  },
  {
    id: "extract", icon: "✂️", tag: "PDF", title: "Extract pages",
    desc: "Keep only the pages you want from a PDF.",
    render(body) {
      const files = [];
      const list = document.createElement("div");
      const field = document.createElement("div");
      field.className = "field";
      field.innerHTML = `<label>Pages to keep (e.g. 1-3,5)</label><input type="text" id="pages" placeholder="1-3,5">`;
      const status = document.createElement("p");
      const btn = Object.assign(document.createElement("button"), { className: "btn", textContent: "Extract" });
      const refresh = () => fileList(list, files, { onRemove: refresh });
      body.append(dropZone(body, { accept: ".pdf", onFiles: (fs) => { files.splice(0, files.length, fs[0]); refresh(); } }), list, field, btn, status);
      btn.onclick = async () => {
        if (!files.length) return setStatus(status, "Add a PDF first", "err");
        btn.disabled = true;
        try {
          const { PDFDocument } = await loadPdfLib();
          const src = await PDFDocument.load(await readBuf(files[0]), { ignoreEncryption: true });
          const idx = parseRanges($("#pages", body).value, src.getPageCount());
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
    id: "rotate", icon: "🔄", tag: "PDF", title: "Rotate PDF",
    desc: "Fix sideways scans - rotate every page.",
    render(body) {
      const files = [];
      const list = document.createElement("div");
      const field = document.createElement("div");
      field.className = "field";
      field.innerHTML = `<label>Rotation</label><select><option value="90">90° clockwise</option><option value="180">180°</option><option value="270">90° counter-clockwise</option></select>`;
      const status = document.createElement("p");
      const btn = Object.assign(document.createElement("button"), { className: "btn", textContent: "Rotate" });
      const refresh = () => fileList(list, files, { onRemove: refresh });
      body.append(dropZone(body, { accept: ".pdf", onFiles: (fs) => { files.splice(0, files.length, fs[0]); refresh(); } }), list, field, btn, status);
      btn.onclick = async () => {
        if (!files.length) return setStatus(status, "Add a PDF first", "err");
        btn.disabled = true;
        try {
          const { PDFDocument, degrees } = await loadPdfLib();
          const doc = await PDFDocument.load(await readBuf(files[0]), { ignoreEncryption: true });
          const angle = parseInt($("select", field).value, 10);
          doc.getPages().forEach((p) => p.setRotation(degrees((p.getRotation().angle + angle) % 360)));
          download(new Blob([await doc.save()], { type: "application/pdf" }), "rotated.pdf");
          setStatus(status, "Done → rotated.pdf", "ok");
        } catch (e) { setStatus(status, "Error: " + e.message, "err"); }
        btn.disabled = false;
      };
    }
  },
  {
    id: "delete-pages", icon: "🗑️", tag: "PDF", title: "Delete pages",
    desc: "Remove unwanted pages from a PDF.",
    render(body) {
      const files = [];
      const list = document.createElement("div");
      const field = document.createElement("div");
      field.className = "field";
      field.innerHTML = `<label>Pages to delete (e.g. 2,4-6)</label><input type="text" id="delpages" placeholder="2,4-6">`;
      const status = document.createElement("p");
      const btn = Object.assign(document.createElement("button"), { className: "btn", textContent: "Delete pages" });
      const refresh = () => fileList(list, files, { onRemove: refresh });
      body.append(dropZone(body, { accept: ".pdf", onFiles: (fs) => { files.splice(0, files.length, fs[0]); refresh(); } }), list, field, btn, status);
      btn.onclick = async () => {
        if (!files.length) return setStatus(status, "Add a PDF first", "err");
        btn.disabled = true;
        try {
          const { PDFDocument } = await loadPdfLib();
          const doc = await PDFDocument.load(await readBuf(files[0]), { ignoreEncryption: true });
          const idx = parseRanges($("#delpages", body).value, doc.getPageCount());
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
    id: "pdf-to-images", icon: "🖼️", tag: "PDF", title: "PDF → images",
    desc: "Turn each page into a PNG or JPG.",
    render(body) {
      const files = [];
      const list = document.createElement("div");
      const opts = document.createElement("div");
      opts.className = "row";
      opts.innerHTML = `
        <div class="field"><label>Format</label><select id="fmt"><option value="png">PNG</option><option value="jpeg">JPG</option></select></div>
        <div class="field"><label>Quality / scale</label><select id="scale"><option value="1.5">Fast (1.5x)</option><option value="2" selected>Balanced (2x)</option><option value="3">Sharp (3x)</option></select></div>`;
      const progress = document.createElement("div");
      progress.className = "progress";
      progress.innerHTML = "<div></div>";
      progress.classList.add("hidden");
      const results = document.createElement("div");
      results.className = "results";
      const status = document.createElement("p");
      const btn = Object.assign(document.createElement("button"), { className: "btn", textContent: "Convert" });
      const refresh = () => fileList(list, files, { onRemove: refresh });
      body.append(dropZone(body, { accept: ".pdf", onFiles: (fs) => { files.splice(0, files.length, fs[0]); refresh(); } }), list, opts, btn, progress, status, results);
      btn.onclick = async () => {
        if (!files.length) return setStatus(status, "Add a PDF first", "err");
        btn.disabled = true;
        results.innerHTML = "";
        try {
          const pdfjs = await loadPdfJs();
          const pdf = await pdfjs.getDocument({ data: new Uint8Array(await readBuf(files[0])) }).promise;
          const fmt = $("#fmt", opts).value;
          const scale = parseFloat($("#scale", opts).value);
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
          for (const { blob, name } of blobs) {
            const row = document.createElement("div");
            row.className = "result-item";
            row.innerHTML = `<span class="name">${name}</span><span class="size">${fmtSize(blob.size)}</span>`;
            const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: name, textContent: "Download" });
            row.append(a);
            results.append(row);
          }
          const zipBtn = Object.assign(document.createElement("button"), { className: "btn ghost", textContent: "Download all as ZIP" });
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
    id: "images-to-pdf", icon: "📚", tag: "PDF", title: "Images → PDF",
    desc: "Turn photos or scans into one PDF.",
    render(body) {
      const files = [];
      const list = document.createElement("div");
      const opts = document.createElement("div");
      opts.className = "row";
      opts.innerHTML = `<div class="field"><label>Page size</label><select id="psize"><option value="fit">Fit image (auto)</option><option value="a4">A4</option><option value="letter">Letter</option></select></div>`;
      const status = document.createElement("p");
      const btn = Object.assign(document.createElement("button"), { className: "btn", textContent: "Create PDF" });
      const refresh = () => fileList(list, files, { onRemove: refresh, onMove: refresh });
      body.append(dropZone(body, { multiple: true, accept: "image/*", onFiles: (fs) => { files.push(...fs); refresh(); } }), list, opts, btn, status);
      btn.onclick = async () => {
        if (!files.length) return setStatus(status, "Add at least one image", "err");
        btn.disabled = true;
        try {
          setStatus(status, "Building PDF...");
          const { PDFDocument, PageSizes } = await loadPdfLib();
          const out = await PDFDocument.create();
          const psize = $("#psize", opts).value;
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
            const img = type === "image/png" ? await out.embedPng(bytes) : await out.embedJpg(bytes);
            let pw, ph;
            if (psize === "fit") { pw = img.width; ph = img.height; }
            else { [pw, ph] = psize === "a4" ? PageSizes.A4 : PageSizes.Letter; }
            const page = out.addPage([pw, ph]);
            if (psize === "fit") page.drawImage(img, { x: 0, y: 0, width: pw, height: ph });
            else {
              const s = Math.min(pw / img.width, ph / img.height, 1);
              page.drawImage(img, { x: (pw - img.width * s) / 2, y: (ph - img.height * s) / 2, width: img.width * s, height: img.height * s });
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
    id: "bg-remover", icon: "🪄", tag: "IMAGE", title: "Background remover",
    desc: "Erase the background of any photo - AI runs locally.",
    render(body) {
      const files = [];
      const list = document.createElement("div");
      const status = document.createElement("p");
      const note = document.createElement("p");
      note.className = "note";
      note.textContent = "First run downloads the AI model (~40 MB) - it is cached after that. On older phones this can take a minute.";
      const btn = Object.assign(document.createElement("button"), { className: "btn", textContent: "Remove background" });
      const out = document.createElement("div");
      out.className = "results";
      const refresh = () => fileList(list, files, { onRemove: refresh });
      body.append(dropZone(body, { accept: "image/*", onFiles: (fs) => { files.splice(0, files.length, fs[0]); refresh(); } }), list, btn, note, status, out);
      btn.onclick = async () => {
        if (!files.length) return setStatus(status, "Add an image first", "err");
        btn.disabled = true;
        out.innerHTML = "";
        try {
          setStatus(status, "Loading AI model... first run takes a while");
          const { removeBackground } = await loadBgRemover();
          setStatus(status, "Removing background...");
          const blob = await removeBackground(files[0], {
            progress: (key, cur, total) => {
              if (total) setStatus(status, `${key}: ${Math.round(cur / total * 100)}%`);
            }
          });
          const png = new Blob([blob], { type: "image/png" });
          const row = document.createElement("div");
          row.className = "result-item";
          row.innerHTML = `<span class="name">cutout.png</span><span class="size">${fmtSize(png.size)}</span>`;
          const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(png), download: "cutout.png", textContent: "Download" });
          row.append(a);
          const img = Object.assign(document.createElement("img"), { className: "preview-img", src: URL.createObjectURL(png) });
          out.append(img, row);
          setStatus(status, "Done!", "ok");
        } catch (e) { setStatus(status, "Error: " + e.message, "err"); }
        btn.disabled = false;
      };
    }
  }
];

/* ---------- router + rendering ---------- */
const grid = $("#toolGrid");
const home = $("#home");
const panel = $("#tool");
const body = $("#toolBody");
const title = $("#toolTitle");

for (const t of TOOLS) {
  const card = document.createElement("button");
  card.className = "tool-card";
  card.innerHTML = `<span class="ico">${t.icon}</span><span class="tag">${t.tag}</span><h3>${t.title}</h3><p>${t.desc}</p>`;
  card.onclick = () => { location.hash = t.id; };
  grid.append(card);
}

function route() {
  const id = location.hash.slice(1);
  const tool = TOOLS.find((t) => t.id === id);
  if (!tool) {
    home.classList.remove("hidden");
    panel.classList.add("hidden");
    document.title = "afno.top - Free browser tools";
    return;
  }
  home.classList.add("hidden");
  panel.classList.remove("hidden");
  title.textContent = tool.title;
  document.title = tool.title + " - afno.top";
  body.innerHTML = "";
  tool.render(body);
  window.scrollTo({ top: 0, behavior: "instant" });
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
