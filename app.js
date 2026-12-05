const $ = (id) => document.getElementById(id);
const fileIn = $('file');
const video = $('video');
const overlay = $('overlay');
const startIn = $('start');
const endIn = $('end');
const textIn = $('text');
const sizeIn = $('size');
const colorIn = $('color');
const posIn = $('pos');
const exportBtn = $('export');
const statusEl = $('status');
const resultEl = $('result');

const canvas = document.createElement('canvas');
const ctx = canvas.getContext('2d');
let exporting = false;

// ---------- تحميل الفيديو ----------
fileIn.addEventListener('change', () => {
  const f = fileIn.files[0];
  if (!f) return;
  video.src = URL.createObjectURL(f);
  resultEl.innerHTML = '';
  statusEl.textContent = '';
});

video.addEventListener('loadedmetadata', () => {
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  startIn.value = 0;
  endIn.value = video.duration.toFixed(1);
  exportBtn.disabled = false;
  updateOverlay();
});

// ---------- القص ----------
$('setStart').addEventListener('click', () => {
  startIn.value = video.currentTime.toFixed(1);
});
$('setEnd').addEventListener('click', () => {
  endIn.value = video.currentTime.toFixed(1);
});

// ---------- معاينة النص ----------
function updateOverlay() {
  overlay.textContent = textIn.value;
  overlay.style.color = colorIn.value;
  overlay.style.fontSize = (video.clientHeight * sizeIn.value) / 100 + 'px';
  const top = { top: '12%', center: '50%', bottom: '88%' }[posIn.value];
  overlay.style.top = top;
}
[textIn, sizeIn, colorIn, posIn].forEach((el) => el.addEventListener('input', updateOverlay));
window.addEventListener('resize', updateOverlay);

function drawText() {
  const t = textIn.value.trim();
  if (!t) return;
  const px = (canvas.height * sizeIn.value) / 100;
  ctx.font = `bold ${px}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = px / 8;
  ctx.strokeStyle = 'rgba(0,0,0,0.7)';
  ctx.fillStyle = colorIn.value;
  const y = { top: 0.12, center: 0.5, bottom: 0.88 }[posIn.value] * canvas.height;
  ctx.strokeText(t, canvas.width / 2, y, canvas.width * 0.95);
  ctx.fillText(t, canvas.width / 2, y, canvas.width * 0.95);
}

// ---------- التصدير ----------
function seek(t) {
  return new Promise((resolve) => {
    if (Math.abs(video.currentTime - t) < 0.01) return resolve();
    video.addEventListener('seeked', resolve, { once: true });
    video.currentTime = t;
  });
}

exportBtn.addEventListener('click', async () => {
  if (exporting) return;
  const s = parseFloat(startIn.value) || 0;
  const e = Math.min(parseFloat(endIn.value) || video.duration, video.duration);
  if (e <= s) {
    statusEl.textContent = 'وقت النهاية لازم يكون بعد البداية';
    return;
  }
  if (!window.MediaRecorder) {
    statusEl.textContent = 'المتصفح ما يدعم التصدير. جرّب Chrome.';
    return;
  }

  exporting = true;
  exportBtn.disabled = true;
  resultEl.innerHTML = '';
  video.pause();
  await seek(s);

  const stream = canvas.captureStream(30);
  try {
    const vs = video.captureStream ? video.captureStream() : null;
    if (vs) vs.getAudioTracks().forEach((tr) => stream.addTrack(tr));
  } catch (_) { /* بدون صوت */ }

  const mime = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
    'video/mp4',
  ].find((m) => MediaRecorder.isTypeSupported(m));
  const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
  const chunks = [];
  rec.ondataavailable = (ev) => ev.data.size && chunks.push(ev.data);
  rec.onstop = () => {
    const type = rec.mimeType || 'video/webm';
    const blob = new Blob(chunks, { type });
    const url = URL.createObjectURL(blob);
    const ext = type.includes('mp4') ? 'mp4' : 'webm';
    resultEl.innerHTML =
      `<video src="${url}" controls playsinline></video>` +
      `<p><a href="${url}" download="edited.${ext}">⬇️ تحميل الفيديو</a></p>`;
    statusEl.textContent = 'تم ✅';
    exportBtn.disabled = false;
    exporting = false;
  };

  const finish = () => {
    video.pause();
    if (rec.state !== 'inactive') rec.stop();
  };

  const tick = () => {
    if (!exporting) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    drawText();
    const t = video.currentTime;
    const pct = Math.min(100, Math.round(((t - s) / (e - s)) * 100));
    statusEl.textContent = `جاري التصدير... ${pct}%`;
    if (t >= e || video.ended) return finish();
    requestAnimationFrame(tick);
  };

  rec.start();
  try {
    await video.play();
  } catch (err) {
    statusEl.textContent = 'ما قدرت أشغّل الفيديو. اضغط تشغيل مرة وحدة وجرّب ثاني.';
    exporting = false;
    exportBtn.disabled = false;
    rec.stop();
    return;
  }
  tick();
});
