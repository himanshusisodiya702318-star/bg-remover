import { processImage } from './bgEngine.js';

/* ================ TOOL TABS (SEPARATE TOOLS + URL HASH) ================ */
const tabBtns = document.querySelectorAll('.tab-btn[data-tab]');
const tabPanels = document.querySelectorAll('.tab-panel');
const TAB_META = {
  'bg-tab': { title: 'AI Background Remover', subtitle: 'Remove photo backgrounds, swap colors, blur BG & touch up edges in your browser.', hash: 'bg-remover' },
  'upscale-tab': { title: 'AI Image Upscaler', subtitle: 'Enlarge photos 2× or 4× and boost crispness — 100% private & on-device.', hash: 'upscaler' },
  'eraser-tab': { title: 'Magic Eraser', subtitle: 'Paint over unwanted spots, dust, or wires to erase them locally on your device.', hash: 'magic-eraser' }
};
const heroTitle = document.getElementById('heroTitle');
const heroSubtitle = document.getElementById('heroSubtitle');

function activateTab(tabId, pushHash = true) {
  if (!TAB_META[tabId]) tabId = 'bg-tab';
  tabBtns.forEach((b) => b.classList.toggle('active', b.dataset.tab === tabId));
  tabPanels.forEach((p) => {
    const active = p.id === tabId;
    p.classList.toggle('active', active);
    p.hidden = !active;
  });
  heroTitle.textContent = TAB_META[tabId].title;
  heroSubtitle.textContent = TAB_META[tabId].subtitle;
  if (pushHash) history.replaceState(null, '', '#' + TAB_META[tabId].hash);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

tabBtns.forEach((btn) => {
  btn.addEventListener('click', () => activateTab(btn.dataset.tab));
});

document.querySelectorAll('[data-goto-tab]').forEach((el) => {
  el.addEventListener('click', () => activateTab(el.dataset.gotoTab));
});

function loadTabFromHash() {
  const h = location.hash.replace('#', '').toLowerCase();
  const match = Object.entries(TAB_META).find(([, m]) => m.hash === h);
  activateTab(match ? match[0] : 'bg-tab', false);
}
window.addEventListener('hashchange', loadTabFromHash);
loadTabFromHash();

function wireDropzone(zone, input, onFile) {
  zone.addEventListener('click', () => input.click());
  zone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') input.click();
  });
  zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('dragover'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('dragover'));
  zone.addEventListener('drop', (e) => {
    e.preventDefault();
    zone.classList.remove('dragover');
    if (e.dataTransfer.files?.[0]) onFile(e.dataTransfer.files[0]);
  });
  input.addEventListener('change', (e) => {
    if (e.target.files?.[0]) onFile(e.target.files[0]);
  });
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image.'));
    img.src = src;
  });
}

function showMsg(el, text) { el.textContent = text; el.hidden = false; }
function clearMsg(el) { el.textContent = ''; el.hidden = true; }

/* ================ TAB 1: PRO BACKGROUND REMOVER ================ */
const bgDropzone = document.getElementById('bgDropzone');
const bgFileInput = document.getElementById('bgFileInput');
const bgStatus = document.getElementById('bgStatus');
const bgProgressBar = document.getElementById('bgProgressBar');
const bgStatusText = document.getElementById('bgStatusText');
const bgError = document.getElementById('bgError');
const bgWorkspace = document.getElementById('bgWorkspace');

const viewCompareBtn = document.getElementById('viewCompareBtn');
const viewBrushBtn = document.getElementById('viewBrushBtn');
const compareBox = document.getElementById('compareBox');
const brushBox = document.getElementById('brushBox');

const compareOrigImg = document.getElementById('compareOrigImg');
const compareAfterClip = document.getElementById('compareAfterClip');
const compareDivider = document.getElementById('compareDivider');
const compareSlider = document.getElementById('compareSlider');
const bgCompositeCanvas = document.getElementById('bgCompositeCanvas');

const brushEraseBtn = document.getElementById('brushEraseBtn');
const brushRestoreBtn = document.getElementById('brushRestoreBtn');
const bgBrushSize = document.getElementById('bgBrushSize');
const brushResetBtn = document.getElementById('brushResetBtn');
const bgBrushCanvas = document.getElementById('bgBrushCanvas');

const swatches = document.querySelectorAll('.swatch');
const customBgPicker = document.getElementById('customBgPicker');
const blurBgBtn = document.getElementById('blurBgBtn');
const blurAmountWrap = document.getElementById('blurAmountWrap');
const blurAmount = document.getElementById('blurAmount');
const bgPhotoInput = document.getElementById('bgPhotoInput');
const bgFormatSelect = document.getElementById('bgFormatSelect');
const bgDownloadBtn = document.getElementById('bgDownloadBtn');
const bgResetBtn = document.getElementById('bgResetBtn');

let bgBusy = false;
let bgBaseName = 'photo';
let origImgEl = null;
let aiCutoutImgEl = null;
let customBgImgEl = null;
let bgMode = 'transparent';
let bgColor = '#ffffff';
let brushMode = 'erase';
let fgWorkCanvas = document.createElement('canvas');
let fgWorkCtx = fgWorkCanvas.getContext('2d');
let paintingBg = false;
let lastBgPt = null;

function updateSliderUI(val) {
  compareAfterClip.style.clipPath = `inset(0 0 0 ${val}%)`;
  compareDivider.style.left = `${val}%`;
}
compareSlider.addEventListener('input', (e) => updateSliderUI(e.target.value));

function renderComposite() {
  if (!origImgEl || !fgWorkCanvas.width) return;
  const w = fgWorkCanvas.width;
  const h = fgWorkCanvas.height;
  bgCompositeCanvas.width = w;
  bgCompositeCanvas.height = h;
  const ctx = bgCompositeCanvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  if (bgMode === 'color') {
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, w, h);
  } else if (bgMode === 'blur') {
    ctx.save();
    ctx.filter = `blur(${blurAmount.value}px)`;
    ctx.drawImage(origImgEl, -20, -20, w + 40, h + 40);
    ctx.restore();
  } else if (bgMode === 'image' && customBgImgEl) {
    const scale = Math.max(w / customBgImgEl.width, h / customBgImgEl.height);
    const dw = customBgImgEl.width * scale;
    const dh = customBgImgEl.height * scale;
    ctx.drawImage(customBgImgEl, (w - dw) / 2, (h - dh) / 2, dw, dh);
  }

  ctx.drawImage(fgWorkCanvas, 0, 0);
  bgCompositeCanvas.classList.toggle('checkerboard', bgMode === 'transparent');

  bgBrushCanvas.width = w;
  bgBrushCanvas.height = h;
  const bctx = bgBrushCanvas.getContext('2d');
  bctx.clearRect(0, 0, w, h);
  bctx.drawImage(fgWorkCanvas, 0, 0);
}

function resetFgFromAI() {
  if (!aiCutoutImgEl) return;
  fgWorkCanvas.width = aiCutoutImgEl.naturalWidth;
  fgWorkCanvas.height = aiCutoutImgEl.naturalHeight;
  fgWorkCtx.clearRect(0, 0, fgWorkCanvas.width, fgWorkCanvas.height);
  fgWorkCtx.drawImage(aiCutoutImgEl, 0, 0);
  renderComposite();
}

viewCompareBtn.addEventListener('click', () => {
  viewCompareBtn.classList.add('active');
  viewBrushBtn.classList.remove('active');
  compareBox.hidden = false;
  brushBox.hidden = true;
  renderComposite();
});
viewBrushBtn.addEventListener('click', () => {
  viewBrushBtn.classList.add('active');
  viewCompareBtn.classList.remove('active');
  compareBox.hidden = true;
  brushBox.hidden = false;
  renderComposite();
});
brushEraseBtn.addEventListener('click', () => {
  brushMode = 'erase';
  brushEraseBtn.classList.add('active');
  brushRestoreBtn.classList.remove('active');
});
brushRestoreBtn.addEventListener('click', () => {
  brushMode = 'restore';
  brushRestoreBtn.classList.add('active');
  brushEraseBtn.classList.remove('active');
});
brushResetBtn.addEventListener('click', resetFgFromAI);

function getCanvasPoint(canvas, e) {
  const rect = canvas.getBoundingClientRect();
  const clientX = e.touches ? e.touches[0].clientX : e.clientX;
  const clientY = e.touches ? e.touches[0].clientY : e.clientY;
  return {
    x: (clientX - rect.left) * (canvas.width / rect.width),
    y: (clientY - rect.top) * (canvas.height / rect.height)
  };
}

function drawBrushStroke(pt) {
  const r = (Number(bgBrushSize.value) / bgBrushCanvas.getBoundingClientRect().width) * fgWorkCanvas.width;
  if (brushMode === 'erase') {
    fgWorkCtx.save();
    fgWorkCtx.globalCompositeOperation = 'destination-out';
    fgWorkCtx.lineCap = 'round';
    fgWorkCtx.lineJoin = 'round';
    fgWorkCtx.lineWidth = r * 2;
    fgWorkCtx.beginPath();
    if (lastBgPt) fgWorkCtx.moveTo(lastBgPt.x, lastBgPt.y);
    else fgWorkCtx.moveTo(pt.x, pt.y);
    fgWorkCtx.lineTo(pt.x + 0.1, pt.y + 0.1);
    fgWorkCtx.stroke();
    fgWorkCtx.restore();
  } else if (origImgEl) {
    fgWorkCtx.save();
    fgWorkCtx.beginPath();
    fgWorkCtx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
    fgWorkCtx.clip();
    fgWorkCtx.drawImage(origImgEl, 0, 0, fgWorkCanvas.width, fgWorkCanvas.height);
    fgWorkCtx.restore();
  }
  lastBgPt = pt;
  const bctx = bgBrushCanvas.getContext('2d');
  bctx.clearRect(0, 0, bgBrushCanvas.width, bgBrushCanvas.height);
  bctx.drawImage(fgWorkCanvas, 0, 0);
}

bgBrushCanvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  paintingBg = true;
  lastBgPt = null;
  bgBrushCanvas.setPointerCapture(e.pointerId);
  drawBrushStroke(getCanvasPoint(bgBrushCanvas, e));
});
bgBrushCanvas.addEventListener('pointermove', (e) => {
  if (!paintingBg) return;
  e.preventDefault();
  drawBrushStroke(getCanvasPoint(bgBrushCanvas, e));
});
['pointerup', 'pointercancel'].forEach((ev) => {
  bgBrushCanvas.addEventListener(ev, () => {
    paintingBg = false;
    lastBgPt = null;
    renderComposite();
  });
});

function clearActiveBgButtons() {
  swatches.forEach((s) => s.classList.remove('active'));
  blurBgBtn.classList.remove('active');
  blurAmountWrap.hidden = true;
}

swatches.forEach((btn) => {
  btn.addEventListener('click', () => {
    clearActiveBgButtons();
    btn.classList.add('active');
    if (btn.dataset.bg === 'transparent') bgMode = 'transparent';
    else { bgMode = 'color'; bgColor = btn.dataset.bg; }
    renderComposite();
  });
});
customBgPicker.addEventListener('input', (e) => {
  clearActiveBgButtons();
  bgMode = 'color';
  bgColor = e.target.value;
  renderComposite();
});
blurBgBtn.addEventListener('click', () => {
  clearActiveBgButtons();
  blurBgBtn.classList.add('active');
  blurAmountWrap.hidden = false;
  bgMode = 'blur';
  renderComposite();
});
blurAmount.addEventListener('input', () => {
  if (bgMode === 'blur') renderComposite();
});
bgPhotoInput.addEventListener('change', async (e) => {
  const f = e.target.files?.[0];
  if (!f) return;
  clearActiveBgButtons();
  const url = URL.createObjectURL(f);
  customBgImgEl = await loadImage(url);
  URL.revokeObjectURL(url);
  bgMode = 'image';
  renderComposite();
});

bgDownloadBtn.addEventListener('click', async () => {
  if (!fgWorkCanvas.width) return;
  renderComposite();
  const mime = bgFormatSelect.value;
  const ext = mime === 'image/jpeg' ? 'jpg' : mime === 'image/webp' ? 'webp' : 'png';
  const exportCanvas = document.createElement('canvas');
  exportCanvas.width = bgCompositeCanvas.width;
  exportCanvas.height = bgCompositeCanvas.height;
  const ectx = exportCanvas.getContext('2d');
  if (mime === 'image/jpeg' && bgMode === 'transparent') {
    ectx.fillStyle = '#ffffff';
    ectx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);
  }
  ectx.drawImage(bgCompositeCanvas, 0, 0);
  const blob = await new Promise((resolve) => exportCanvas.toBlob(resolve, mime, 0.92));
  if (!blob) return;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${bgBaseName}-studio.${ext}`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

async function handleBgFile(file) {
  if (bgBusy) return;
  bgBusy = true;
  clearMsg(bgError);
  bgBaseName = file.name.replace(/\.[^.]+$/, '') || 'photo';
  bgWorkspace.hidden = true;
  bgDownloadBtn.disabled = true;
  bgStatus.hidden = false;
  bgProgressBar.style.width = '5%';
  bgStatusText.textContent = 'Checking image...';

  try {
    const origUrl = URL.createObjectURL(file);
    origImgEl = await loadImage(origUrl);
    compareOrigImg.src = origUrl;

    const resultBlob = await processImage(file, (pct, label) => {
      bgProgressBar.style.width = `${pct}%`;
      bgStatusText.textContent = `${label} ${pct}%`;
    });

    const resUrl = URL.createObjectURL(resultBlob);
    aiCutoutImgEl = await loadImage(resUrl);
    URL.revokeObjectURL(resUrl);

    clearActiveBgButtons();
    swatches[0].classList.add('active');
    bgMode = 'transparent';
    resetFgFromAI();
    updateSliderUI(50);
    compareSlider.value = '50';

    viewCompareBtn.click();
    bgWorkspace.hidden = false;
    bgDownloadBtn.disabled = false;
    bgStatus.hidden = true;
  } catch (err) {
    showMsg(bgError, err.message || 'Could not process image.');
    bgStatus.hidden = true;
  } finally {
    bgBusy = false;
  }
}
wireDropzone(bgDropzone, bgFileInput, handleBgFile);
bgResetBtn.addEventListener('click', () => {
  bgFileInput.value = '';
  bgWorkspace.hidden = true;
  bgStatus.hidden = true;
  clearMsg(bgError);
});

/* ================ TAB 2: IMAGE UPSCALER ================ */
const upDropzone = document.getElementById('upDropzone');
const upFileInput = document.getElementById('upFileInput');
const upError = document.getElementById('upError');
const upWorkspace = document.getElementById('upWorkspace');
const upCanvas = document.getElementById('upCanvas');
const upScaleBtns = document.querySelectorAll('.up-scale');
const upSharpen = document.getElementById('upSharpen');
const upDimText = document.getElementById('upDimText');
const upDownloadBtn = document.getElementById('upDownloadBtn');
const upResetBtn = document.getElementById('upResetBtn');

let upImg = null;
let upScale = 2;
let upBaseName = 'photo';

function renderUpscale() {
  if (!upImg) return;
  const maxSide = 4096;
  let targetW = Math.round(upImg.naturalWidth * upScale);
  let targetH = Math.round(upImg.naturalHeight * upScale);
  if (Math.max(targetW, targetH) > maxSide) {
    const k = maxSide / Math.max(targetW, targetH);
    targetW = Math.round(targetW * k);
    targetH = Math.round(targetH * k);
  }
  let curW = upImg.naturalWidth, curH = upImg.naturalHeight;
  let src = document.createElement('canvas');
  src.width = curW; src.height = curH;
  src.getContext('2d').drawImage(upImg, 0, 0);
  while (curW * 2 < targetW) {
    const nxt = document.createElement('canvas');
    nxt.width = curW * 2; nxt.height = curH * 2;
    const nctx = nxt.getContext('2d');
    nctx.imageSmoothingEnabled = true;
    nctx.imageSmoothingQuality = 'high';
    nctx.drawImage(src, 0, 0, nxt.width, nxt.height);
    src = nxt;
    curW = nxt.width; curH = nxt.height;
  }
  upCanvas.width = targetW; upCanvas.height = targetH;
  const ctx = upCanvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, 0, 0, targetW, targetH);

  const amt = Number(upSharpen.value) / 100;
  if (amt > 0.02) {
    const imgData = ctx.getImageData(0, 0, targetW, targetH);
    const d = imgData.data;
    const copy = new Uint8ClampedArray(d);
    const w = targetW, strength = amt * 0.6;
    for (let y = 1; y < targetH - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = (y * w + x) * 4;
        for (let c = 0; c < 3; c++) {
          const lap = 4 * copy[i + c] - copy[i - 4 + c] - copy[i + 4 + c] - copy[i - w * 4 + c] - copy[i + w * 4 + c];
          d[i + c] = Math.max(0, Math.min(255, copy[i + c] + lap * strength));
        }
      }
    }
    ctx.putImageData(imgData, 0, 0);
  }
  upDimText.textContent = `${upImg.naturalWidth}×${upImg.naturalHeight} px → ${targetW}×${targetH} px`;
}
upScaleBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    upScaleBtns.forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    upScale = Number(btn.dataset.scale);
    renderUpscale();
  });
});
upSharpen.addEventListener('input', renderUpscale);
wireDropzone(upDropzone, upFileInput, async (file) => {
  clearMsg(upError);
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    return showMsg(upError, 'Please upload a PNG, JPG, or WebP image.');
  }
  upBaseName = file.name.replace(/\.[^.]+$/, '') || 'photo';
  const url = URL.createObjectURL(file);
  upImg = await loadImage(url);
  URL.revokeObjectURL(url);
  upWorkspace.hidden = false;
  renderUpscale();
});
upDownloadBtn.addEventListener('click', async () => {
  const blob = await new Promise((resolve) => upCanvas.toBlob(resolve, 'image/png'));
  if (!blob) return;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `${upBaseName}-${upScale}x.png`; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
upResetBtn.addEventListener('click', () => {
  upFileInput.
