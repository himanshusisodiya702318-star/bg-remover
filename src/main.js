import { processImage } from './bgEngine.js';

const dropzone = document.getElementById('dropzone');
const fileInput = document.getElementById('fileInput');
const statusEl = document.getElementById('status');
const progressBar = document.getElementById('progressBar');
const statusText = document.getElementById('statusText');
const errorBox = document.getElementById('errorBox');
const workspace = document.getElementById('workspace');
const originalPreview = document.getElementById('originalPreview');
const resultPreview = document.getElementById('resultPreview');
const resultBgBox = document.getElementById('resultBgBox');
const bgControls = document.getElementById('bgControls');
const customBgPicker = document.getElementById('customBgPicker');
const swatches = document.querySelectorAll('.swatch');
const downloadBtn = document.getElementById('downloadBtn');
const resetBtn = document.getElementById('resetBtn');

let originalUrl = null;
let resultUrl = null;
let selectedBg = 'transparent';
let currentBaseName = 'photo';
let isBusy = false;

function cleanupUrls() {
  if (originalUrl) { URL.revokeObjectURL(originalUrl); originalUrl = null; }
  if (resultUrl) { URL.revokeObjectURL(resultUrl); resultUrl = null; }
}

function showError(message) {
  errorBox.textContent = message;
  errorBox.hidden = false;
}

function clearError() {
  errorBox.hidden = true;
  errorBox.textContent = '';
}

function applyBgColor(color) {
  selectedBg = color;
  if (color === 'transparent') {
    resultBgBox.classList.add('checkerboard');
    resultBgBox.style.backgroundColor = '';
  } else {
    resultBgBox.classList.remove('checkerboard');
    resultBgBox.style.backgroundColor = color;
  }
}

swatches.forEach((btn) => {
  btn.addEventListener('click', () => {
    swatches.forEach((s) => s.classList.remove('active'));
    btn.classList.add('active');
    applyBgColor(btn.dataset.bg);
  });
});

customBgPicker.addEventListener('input', (e) => {
  swatches.forEach((s) => s.classList.remove('active'));
  applyBgColor(e.target.value);
});

async function downloadResult() {
  if (!resultUrl) return;
  const suffix = selectedBg === 'transparent' ? 'no-bg' : 'edited';
  const a = document.createElement('a');
  a.download = `${currentBaseName}-${suffix}.png`;

  if (selectedBg === 'transparent') {
    a.href = resultUrl;
    a.click();
    return;
  }

  const canvas = document.createElement('canvas');
  canvas.width = resultPreview.naturalWidth;
  canvas.height = resultPreview.naturalHeight;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = selectedBg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(resultPreview, 0, 0);

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) return;
  const tempUrl = URL.createObjectURL(blob);
  a.href = tempUrl;
  a.click();
  setTimeout(() => URL.revokeObjectURL(tempUrl), 1000);
}

downloadBtn.addEventListener('click', downloadResult);

async function handleFile(file) {
  if (isBusy) return;
  isBusy = true;
  clearError();
  cleanupUrls();

  currentBaseName = file.name.replace(/\.[^.]+$/, '') || 'photo';
  originalUrl = URL.createObjectURL(file);
  originalPreview.src = originalUrl;
  resultPreview.removeAttribute('src');
  downloadBtn.disabled = true;
  bgControls.hidden = true;
  workspace.hidden = false;
  statusEl.hidden = false;
  progressBar.style.width = '5%';
  statusText.textContent = 'Checking image...';

  swatches.forEach((s) => s.classList.toggle('active', s.dataset.bg === 'transparent'));
  applyBgColor('transparent');

  try {
    const resultBlob = await processImage(file, (pct, label) => {
      progressBar.style.width = `${pct}%`;
      statusText.textContent = `${label} ${pct}%`;
    });

    resultUrl = URL.createObjectURL(resultBlob);
    resultPreview.src = resultUrl;
    downloadBtn.disabled = false;
    bgControls.hidden = false;
    statusText.textContent = 'Done! Pick a background color or download.';
    progressBar.style.width = '100%';
  } catch (err) {
    showError(err.message || 'Could not process image.');
    statusEl.hidden = true;
  } finally {
    isBusy = false;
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
  if (e.dataTransfer.files?.[0]) handleFile(e.dataTransfer.files[0]);
});
fileInput.addEventListener('change', (e) => {
  if (e.target.files?.[0]) handleFile(e.target.files[0]);
});
resetBtn.addEventListener('click', () => {
  cleanupUrls();
  fileInput.value = '';
  workspace.hidden = true;
  bgControls.hidden = true;
  statusEl.hidden = true;
  clearError();
});
