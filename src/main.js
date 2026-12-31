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
const downloadBtn = document.getElementById('downloadBtn');
const resetBtn = document.getElementById('resetBtn');

let originalUrl = null;
let resultUrl = null;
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

async function handleFile(file) {
  if (isBusy) return;
  isBusy = true;
  clearError();
  cleanupUrls();

  originalUrl = URL.createObjectURL(file);
  originalPreview.src = originalUrl;
  resultPreview.removeAttribute('src');
  downloadBtn.disabled = true;
  workspace.hidden = false;
  statusEl.hidden = false;
  progressBar.style.width = '5%';
  statusText.textContent = 'Checking image...';

  try {
    const resultBlob = await processImage(file, (pct, label) => {
      progressBar.style.width = `${pct}%`;
      statusText.textContent = `${label} ${pct}%`;
    });

    resultUrl = URL.createObjectURL(resultBlob);
    resultPreview.src = resultUrl;
    downloadBtn.disabled = false;
    downloadBtn.onclick = () => {
      const a = document.createElement('a');
      const baseName = file.name.replace(/\.[^.]+$/, '') || 'photo';
      a.href = resultUrl;
      a.download = `${baseName}-no-bg.png`;
      a.click();
    };

    statusText.textContent = 'Done! Ready to download.';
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
  statusEl.hidden = true;
  clearError();
});
