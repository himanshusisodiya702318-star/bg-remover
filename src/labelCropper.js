import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';

// Percentage crop boxes from edges (top, right, bottom, left) for standard A4 marketplace PDFs.
const PRESETS = {
  meesho:   { top: 0, right: 0, bottom: 54, left: 0, label: 'Meesho (Top Label)' },
  flipkart: { top: 2, right: 27, bottom: 52, left: 27, label: 'Flipkart (Center Label)' },
  amazon:   { top: 0, right: 0, bottom: 50, left: 0, label: 'Amazon (Top Half)' },
  custom:   { top: 0, right: 0, bottom: 50, left: 0, label: 'Custom Crop' }
};

export function initLabelCropper() {
  const dropzone = document.getElementById('lcDropzone');
  const fileInput = document.getElementById('lcFileInput');
  const errorBox = document.getElementById('lcError');
  const workspace = document.getElementById('lcWorkspace');
  const fileInfo = document.getElementById('lcFileInfo');
  const presetBtns = document.querySelectorAll('.lc-preset');
  const customBox = document.getElementById('lcCustomBox');
  const cropTop = document.getElementById('lcTop');
  const cropBottom = document.getElementById('lcBottom');
  const cropLeft = document.getElementById('lcLeft');
  const cropRight = document.getElementById('lcRight');
  const cropPreviewText = document.getElementById('lcCropText');
  const layoutSelect = document.getElementById('lcLayout');
  const rotateSelect = document.getElementById('lcRotate');
  const cutLinesCheck = document.getElementById('lcCutLines');
  const skipFirstInput = document.getElementById('lcSkipFirst');
  const reverseCheck = document.getElementById('lcReverse');
  const stampNumCheck = document.getElementById('lcStampNum');
  const cropBtn = document.getElementById('lcCropBtn');
  const resetBtn = document.getElementById('lcResetBtn');
  const statusText = document.getElementById('lcStatus');

  if (!dropzone || !fileInput) return;

  let loadedPdfs = []; // [{ name, bytes, pageCount }]
  let activePreset = 'meesho';

  function showError(msg) {
    errorBox.textContent = msg;
    errorBox.hidden = false;
  }
  function clearError() {
    errorBox.textContent = '';
    errorBox.hidden = true;
  }

  function getCropMargins() {
    return {
      top: Number(cropTop.value),
      right: Number(cropRight.value),
      bottom: Number(cropBottom.value),
      left: Number(cropLeft.value)
    };
  }

  function updateCropText() {
    const m = getCropMargins();
    cropPreviewText.textContent = `Trim — Top: ${m.top}% | Bottom: ${m.bottom}% | Left: ${m.left}% | Right: ${m.right}%`;
  }

  function applyPreset(name) {
    activePreset = name;
    presetBtns.forEach((b) => b.classList.toggle('active', b.dataset.preset === name));
    const p = PRESETS[name] || PRESETS.meesho;
    cropTop.value = String(p.top);
    cropRight.value = String(p.right);
    cropBottom.value = String(p.bottom);
    cropLeft.value = String(p.left);
    customBox.hidden = name !== 'custom';
    updateCropText();
  }

  presetBtns.forEach((btn) => {
    btn.addEventListener('click', () => applyPreset(btn.dataset.preset));
  });

  [cropTop, cropBottom, cropLeft, cropRight].forEach((el) => {
    el.addEventListener('input', updateCropText);
  });

  async function handlePdfFiles(fileList) {
    clearError();
    const files = Array.from(fileList || []);
    if (!files.length) return;

    const valid = [];
    for (const file of files) {
      const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      if (!isPdf) return showError(`"${file.name}" is not a PDF file.`);
      if (file.size > 25 * 1024 * 1024) return showError(`"${file.name}" exceeds the 25 MB limit.`);
      valid.push(file);
    }

    try {
      const parsed = [];
      let totalPages = 0;
      for (const file of valid) {
        const buf = await file.arrayBuffer();
        const doc = await PDFDocument.load(buf, { ignoreEncryption: true });
        const count = doc.getPageCount();
        if (count > 0) {
          parsed.push({ name: file.name, bytes: buf, pageCount: count });
          totalPages += count;
        }
      }
      if (!parsed.length) return showError('No readable pages found in the selected PDF(s).');

      loadedPdfs = parsed;
      fileInfo.textContent = parsed.length === 1
        ? `${parsed[0].name} • ${totalPages} page${totalPages > 1 ? 's' : ''} ready`
        : `${parsed.length} PDFs merged • ${totalPages} total pages ready`;
      workspace.hidden = false;
      statusText.textContent = '';
      applyPreset(activePreset);
    } catch (err) {
      showError(`Could not read PDF: ${err.message || err}`);
    }
  }

  dropzone.addEventListener('click', () => fileInput.click());
  dropzone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') fileInput.click();
  });
  dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('dragover');
  });
  dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('dragover');
    if (e.dataTransfer.files?.length) handlePdfFiles(e.dataTransfer.files);
  });
  fileInput.addEventListener('change', (e) => {
    if (e.target.files?.length) handlePdfFiles(e.target.files);
  });

  cropBtn.addEventListener('click', async () => {
    if (!loadedPdfs.length) return;
    clearError();
    const m = getCropMargins();
    if (m.left + m.right >= 90 || m.top + m.bottom >= 90) {
      return showError('Crop margins are too large. Leave at least 10% visible area.');
    }

    const skipFirst = Math.max(0, Number(skipFirstInput.value) || 0);
    const rotDeg = Number(rotateSelect.value) || 0;
    const drawCutLines = cutLinesCheck.checked;
    const reverseOrder = reverseCheck.checked;
    const stampNum = stampNumCheck.checked;
    const layout = layoutSelect.value; // 'thermal' | 'a4-4up'

    cropBtn.disabled = true;
    statusText.textContent = 'Merging & cropping labels...';

    try {
      const mergedDoc = await PDFDocument.create();
      for (const item of loadedPdfs) {
        const src = await PDFDocument.load(item.bytes, { ignoreEncryption: true });
        const indices = src.getPageIndices().slice(skipFirst);
        if (!indices.length) continue;
        const copied = await mergedDoc.copyPages(src, indices);
        copied.forEach((p) => mergedDoc.addPage(p));
      }

      let pages = mergedDoc.getPages();
      if (reverseOrder) pages = [...pages].reverse();
      if (!pages.length) {
        cropBtn.disabled = false;
        statusText.textContent = '';
        return showError('All pages were skipped. Reduce "Skip first pages" to 0.');
      }

      const outDoc = await PDFDocument.create();
      const stampFont = stampNum ? await outDoc.embedFont(StandardFonts.HelveticaBold) : null;
      const boxes = pages.map((page) => {
        const { width, height } = page.getSize();
        const left = (m.left / 100) * width;
        const right = width - (m.right / 100) * width;
        const bottom = (m.bottom / 100) * height;
        const top = height - (m.top / 100) * height;
        return { page, left, bottom, right, top, w: right - left, h: top - bottom };
      });

      const embedded = await outDoc.embedPages(
        boxes.map((c) => c.page),
        boxes.map((c) => ({ left: c.left, bottom: c.bottom, right: c.right, top: c.top }))
      );

      const rotatedSwap = rotDeg === 90 || rotDeg === 270;

      if (layout === 'thermal' || layout === 'thermal-4x6') {
        embedded.forEach((emb, i) => {
          const { w, h } = boxes[i];
          const ew = rotatedSwap ? h : w;
          const eh = rotatedSwap ? w : h;
          const pw = layout === 'thermal-4x6' ? 288 : ew;
          const ph = layout === 'thermal-4x6' ? 432 : eh;
          const scale = layout === 'thermal-4x6' ? Math.min((pw - 12) / ew, (ph - 16) / eh) : 1;
          const drawW = w * scale;
          const drawH = h * scale;
          const finalW = ew * scale;
          const finalH = eh * scale;
          const p = outDoc.addPage([pw, ph]);
          let x = (pw - finalW) / 2;
          let y = (ph - finalH) / 2;
          if (rotDeg === 90) x += finalW;
          else if (rotDeg === 180) { x += finalW; y += finalH; }
          else if (rotDeg === 270) y += finalH;
          p.drawPage(emb, { x, y, width: drawW, height: drawH, rotate: degrees(rotDeg) });
          if (stampFont) {
            p.drawText(`${i + 1}/${embedded.length}`, { x: pw - 42, y: 4, size: 7, font: stampFont, color: rgb(0.35, 0.35, 0.35) });
          }
        });
      } else {
        const A4_W = 595.28;
        const A4_H = 841.89;
        const pad = 16;
        const cellW = (A4_W - pad * 3) / 2;
        const cellH = (A4_H - pad * 3) / 2;

        let curPage = null;
        embedded.forEach((emb, idx) => {
          const slot = idx % 4;
          if (slot === 0) curPage = outDoc.addPage([A4_W, A4_H]);
          const col = slot % 2;
          const row = Math.floor(slot / 2);
          const x0 = pad + col * (cellW + pad);
          const y0 = row === 0 ? pad * 2 + cellH : pad;

          const { w, h } = boxes[idx];
          const ew = rotatedSwap ? h : w;
          const eh = rotatedSwap ? w : h;
          const scale = Math.min(cellW / ew, cellH / eh);
          const drawW = w * scale;
          const drawH = h * scale;
          const finalW = ew * scale;
          const finalH = eh * scale;
          let dx = x0 + (cellW - finalW) / 2;
          let dy = y0 + (cellH - finalH) / 2;
          if (rotDeg === 90) dx += finalW;
          else if (rotDeg === 180) { dx += finalW; dy += finalH; }
          else if (rotDeg === 270) dy += finalH;

          curPage.drawPage(emb, { x: dx, y: dy, width: drawW, height: drawH, rotate: degrees(rotDeg) });
          if (stampFont) { curPage.drawText(`${idx + 1}/${embedded.length}`, { x: x0 + cellW - 34, y: y0 + 3, size: 7, font: stampFont, color: rgb(0.35, 0.35, 0.35) }); }
          if (drawCutLines) {
            curPage.drawRectangle({
              x: x0, y: y0, width: cellW, height: cellH,
              borderColor: rgb(0.7, 0.7, 0.7), borderWidth: 0.75, borderDashArray: [4, 4]
            });
          }
        });
      }

      const outBytes = await outDoc.save();
      const blob = new Blob([outBytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const baseName = loadedPdfs.length === 1
        ? loadedPdfs[0].name.replace(/\.pdf$/i, '')
        : `merged-${loadedPdfs.length}-pdfs`;
      a.href = url;
      a.download = `${baseName}-${activePreset}-labels.pdf`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      statusText.textContent = `Done! Downloaded ${pages.length} cropped label${pages.length > 1 ? 's' : ''}.`;
    } catch (err) {
      showError(`Cropping failed: ${err.message || err}`);
      statusText.textContent = '';
    } finally {
      cropBtn.disabled = false;
    }
  });

  resetBtn.addEventListener('click', () => {
    loadedPdfs = [];
    fileInput.value = '';
    workspace.hidden = true;
    statusText.textContent = '';
    clearError();
  });
}
