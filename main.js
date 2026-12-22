// === REFERENSI ELEMEN DOM ===
const el = (id) => document.getElementById(id);
const inputCitra = el('inputCitra');
const kategori = el('pilihKategori');
const metode = el('pilihMetode');
const wrapA = el('wrapParamA'), wrapB = el('wrapParamB');
const labelA = el('labelParamA'), labelB = el('labelParamB');
const paramA = el('paramA'), paramB = el('paramB');
const canvasAsli = el('canvasAsli'), ctxAsli = canvasAsli.getContext('2d');
const canvasHasil = el('canvasHasil'), ctxHasil = canvasHasil.getContext('2d');
const infoStatus = el('infoStatus');
const labelHasil = el('labelHasil');

let dataAsli = null;
const MAX_DIM = 500;

// === UTILITAS DASAR ===
const clamp = (v, min = 0, max = 255) => Math.min(Math.max(v, min), max);

function grayscaleValues(imageData) {
  const out = new Uint8Array(imageData.width * imageData.height);
  const d = imageData.data;
  for (let i = 0; i < out.length; i++) {
    const idx = i * 4;
    out[i] = Math.round(0.299 * d[idx] + 0.587 * d[idx + 1] + 0.114 * d[idx + 2]);
  }
  return out;
}

function cloneImageData(img) {
  return new ImageData(new Uint8ClampedArray(img.data), img.width, img.height);
}

// Membuat pasangan citra otomatis (cermin horizontal) untuk operasi 2 citra
function buatPasanganOtomatis(src) {
  const w = src.width, h = src.height;
  const out = new ImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const iSrc = (y * w + (w - 1 - x)) * 4;
      const iDst = (y * w + x) * 4;
      out.data[iDst] = src.data[iSrc];
      out.data[iDst + 1] = src.data[iSrc + 1];
      out.data[iDst + 2] = src.data[iSrc + 2];
      out.data[iDst + 3] = 255;
    }
  }
  return out;
}

function hitungHistogramGray(imageData) {
  const hist = new Array(256).fill(0);
  const g = grayscaleValues(imageData);
  for (let i = 0; i < g.length; i++) hist[g[i]]++;
  return hist;
}

function hitungHistogramRGB(imageData) {
  const r = new Array(256).fill(0);
  const g = new Array(256).fill(0);
  const b = new Array(256).fill(0);
  const d = imageData.data;
  for (let i = 0; i < d.length; i += 4) {
    r[d[i]]++; g[d[i + 1]]++; b[d[i + 2]]++;
  }
  return { r, g, b };
}

function gambarHistogramGray(canvasId, imageData, normalized = false) {
  const c = el(canvasId), ctx = c.getContext('2d');
  const hist = hitungHistogramGray(imageData);
  const total = imageData.width * imageData.height;
  const data = normalized ? hist.map(v => v / total) : hist;
  const max = Math.max(...data) || 1;
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.fillStyle = '#1d4ed8';
  for (let k = 0; k < 256; k++) {
    const h = (data[k] / max) * c.height;
    ctx.fillRect(k, c.height - h, 1, h);
  }
}

function gambarHistogramRGB(canvasId, imageData) {
  const c = el(canvasId), ctx = c.getContext('2d');
  const { r, g, b } = hitungHistogramRGB(imageData);
  const max = Math.max(...r, ...g, ...b) || 1;
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.globalAlpha = 0.6;
  const draw = (arr, color) => {
    ctx.fillStyle = color;
    for (let k = 0; k < 256; k++) {
      const h = (arr[k] / max) * c.height;
      ctx.fillRect(k, c.height - h, 1, h);
    }
  };
  draw(r, '#ef4444'); draw(g, '#22c55e'); draw(b, '#3b82f6');
  ctx.globalAlpha = 1.0;
}

// === DAFTAR MENU & PARAMETER ===
const daftarMetode = {
  warna: [
    { val: 'gray_lum', text: 'RGB ke Grayscale (Luminance BT.601)' },
    { val: 'gray_avg', text: 'RGB ke Grayscale (Average)' },
    { val: 'biner', text: 'RGB ke Biner (Thresholding)', a: ['Threshold (0-255)', 128] },
    { val: 'hsv', text: 'RGB ke HSV (Visualisasi Kanal H,S,V)' },
    { val: 'ycbcr', text: 'RGB ke YCbCr (Visualisasi Kanal Y,Cb,Cr)' }
  ],
  piksel: [
    { val: 'add', text: 'Aritmetika: Penjumlahan (Citra + Flip)' },
    { val: 'sub', text: 'Aritmetika: Pengurangan (Citra - Flip)' },
    { val: 'mul', text: 'Aritmetika: Perkalian (Citra × Flip)' },
    { val: 'div', text: 'Aritmetika: Pembagian (Citra / Flip)' },
    { val: 'and', text: 'Logika: AND (Citra Biner & Flip)' },
    { val: 'or', text: 'Logika: OR (Citra Biner | Flip)' },
    { val: 'not', text: 'Logika: NOT (Inversi Biner)' },
    { val: 'xor', text: 'Logika: XOR (Citra Biner ^ Flip)' },
    { val: 'brightness', text: 'Intensitas: Brightness', a: ['Offset (-255 s/d 255)', 40] },
    { val: 'contrast', text: 'Intensitas: Contrast', a: ['Faktor Kontras (0.1 - 3)', 1.5] },
    { val: 'negative', text: 'Intensitas: Image Negative' },
    { val: 'global_thresh', text: 'Ambang: Global Thresholding', a: ['Nilai T (0-255)', 128] },
    { val: 'adaptive_thresh', text: 'Ambang: Adaptive Mean Thresholding', a: ['Block Size (Ganjil)', 7], b: ['Konstanta C', 5] }
  ],
  histogram: [
    { val: 'hist_gray', text: 'Analisis: Histogram Grayscale' },
    { val: 'hist_rgb', text: 'Analisis: Histogram RGB' },
    { val: 'hist_norm', text: 'Analisis: Histogram Normalisasi' },
    { val: 'hist_stretch', text: 'Pengolahan: Histogram Stretching (Contrast)' },
    { val: 'hist_match', text: 'Pengolahan: Histogram Matching (Target Merata)' }
  ],
  geometri: [
    { val: 'translasi', text: 'Translasi', a: ['Tx (px)', 50], b: ['Ty (px)', 30] },
    { val: 'rotasi', text: 'Rotasi (terhadap pusat)', a: ['Sudut (derajat)', 45] },
    { val: 'scaling', text: 'Scaling (terhadap pusat)', a: ['Sx', 1.3], b: ['Sy', 1.3] },
    { val: 'flip_h', text: 'Flipping Horizontal (Fx = -1)' },
    { val: 'flip_v', text: 'Flipping Vertikal (Fy = -1)' }
  ],
  restorasi: [
    { val: 'sp_noise', text: '1. Degradasi: Salt-and-Pepper Noise', a: ['Probabilitas Noise (0-0.5)', 0.1] },
    { val: 'restore_median', text: '2. Restorasi: Noise + Median Filter 3×3', a: ['Probabilitas Noise (0-0.5)', 0.1] },
    { val: 'restore_mean', text: '3. Pembanding: Noise + Mean Filter 3×3', a: ['Probabilitas Noise (0-0.5)', 0.1] }
  ]
};

function updateMetode() {
  const list = daftarMetode[kategori.value];
  metode.innerHTML = list.map(m => `<option value="${m.val}">${m.text}</option>`).join('');
  updateParamUI();
}

function updateParamUI() {
  const item = daftarMetode[kategori.value].find(m => m.val === metode.value);
  if (item && item.a) {
    wrapA.classList.remove('hidden');
    labelA.textContent = item.a[0];
    paramA.value = item.a[1];
  } else {
    wrapA.classList.add('hidden');
  }
  if (item && item.b) {
    wrapB.classList.remove('hidden');
    labelB.textContent = item.b[0];
    paramB.value = item.b[1];
  } else {
    wrapB.classList.add('hidden');
  }
}

kategori.addEventListener('change', updateMetode);
metode.addEventListener('change', updateParamUI);
updateMetode();

// === PEMUATAN GAMBAR ===
inputCitra.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    const skala = Math.min(1, MAX_DIM / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * skala));
    const h = Math.max(1, Math.round(img.height * skala));
    canvasAsli.width = canvasHasil.width = w;
    canvasAsli.height = canvasHasil.height = h;
    ctxAsli.drawImage(img, 0, 0, w, h);
    dataAsli = ctxAsli.getImageData(0, 0, w, h);
    ctxHasil.putImageData(dataAsli, 0, 0);
    gambarHistogramGray('histAsli', dataAsli);
    gambarHistogramGray('histHasil', dataAsli);
    labelHasil.textContent = 'Asli';
    infoStatus.textContent = `Citra dimuat (${w} × ${h} piksel, total ${w * h} piksel).`;
    URL.revokeObjectURL(url);
  };
  img.src = url;
});

// === FUNGSI PENGOLAHAN CITRA ===
function konversiHsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), delta = max - min;
  let h = 0;
  if (delta !== 0) {
    if (max === r) h = 60 * (((g - b) / delta) % 6);
    else if (max === g) h = 60 * ((b - r) / delta + 2);
    else h = 60 * ((r - g) / delta + 4);
  }
  if (h < 0) h += 360;
  const s = max === 0 ? 0 : (delta / max);
  const v = max;
  return [Math.round((h / 360) * 255), Math.round(s * 255), Math.round(v * 255)];
}

function konversiYCbCr(r, g, b) {
  const y  = clamp(Math.round(0.299 * r + 0.587 * g + 0.114 * b));
  const cb = clamp(Math.round(128 - 0.168736 * r - 0.331264 * g + 0.5 * b));
  const cr = clamp(Math.round(128 + 0.5 * r - 0.418688 * g - 0.081312 * b));
  return [y, cb, cr];
}

function tambahSaltAndPepper(src, prob) {
  const out = cloneImageData(src);
  const d = out.data;
  for (let i = 0; i < d.length; i += 4) {
    const rand = Math.random();
    if (rand < prob / 2) {
      d[i] = d[i + 1] = d[i + 2] = 0;
    } else if (rand < prob) {
      d[i] = d[i + 1] = d[i + 2] = 255;
    }
  }
  return out;
}

function filterMedian3x3(src) {
  const w = src.width, h = src.height, s = src.data;
  const out = new ImageData(w, h), d = out.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) {
        const arr = [];
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const px = clamp(x + dx, 0, w - 1);
            const py = clamp(y + dy, 0, h - 1);
            arr.push(s[(py * w + px) * 4 + c]);
          }
        }
        arr.sort((a, b) => a - b);
        d[idx + c] = arr[4];
      }
      d[idx + 3] = 255;
    }
  }
  return out;
}

function filterMean3x3(src) {
  const w = src.width, h = src.height, s = src.data;
  const out = new ImageData(w, h), d = out.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) {
        let sum = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const px = clamp(x + dx, 0, w - 1);
            const py = clamp(y + dy, 0, h - 1);
            sum += s[(py * w + px) * 4 + c];
          }
        }
        d[idx + c] = Math.round(sum / 9);
      }
      d[idx + 3] = 255;
    }
  }
  return out;
}

function kalikanMatriks(A, B) {
  const C = [[0,0,0],[0,0,0],[0,0,0]];
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++)
      for (let k = 0; k < 3; k++)
        C[i][j] += A[i][k] * B[k][j];
  return C;
}

function kePusat(M, cx, cy) {
  const ke0 = [[1,0,-cx],[0,1,-cy],[0,0,1]];
  const balik = [[1,0,cx],[0,1,cy],[0,0,1]];
  return kalikanMatriks(balik, kalikanMatriks(M, ke0));
}

function inversMatriks(M) {
  const det = M[0][0] * M[1][1] - M[0][1] * M[1][0];
  if (Math.abs(det) < 1e-9) return null;
  return [
    [ M[1][1] / det, -M[0][1] / det, (M[0][1] * M[1][2] - M[1][1] * M[0][2]) / det ],
    [-M[1][0] / det,  M[0][0] / det, (M[1][0] * M[0][2] - M[0][0] * M[1][2]) / det ],
    [0, 0, 1]
  ];
}

function terapkanGeometri(src, M) {
  const inv = inversMatriks(M);
  if (!inv) return null;
  const w = src.width, h = src.height;
  const out = new ImageData(w, h);
  for (let yT = 0; yT < h; yT++) {
    for (let xT = 0; xT < w; xT++) {
      const xS = Math.round(inv[0][0] * xT + inv[0][1] * yT + inv[0][2]);
      const yS = Math.round(inv[1][0] * xT + inv[1][1] * yT + inv[1][2]);
      if (xS >= 0 && xS < w && yS >= 0 && yS < h) {
        const iS = (yS * w + xS) * 4, iT = (yT * w + xT) * 4;
        out.data[iT] = src.data[iS];
        out.data[iT + 1] = src.data[iS + 1];
        out.data[iT + 2] = src.data[iS + 2];
        out.data[iT + 3] = src.data[iS + 3];
      }
    }
  }
  return out;
}

// === EKSEKUSI TOMBOL TERAPKAN ===
el('btnTerapkan').addEventListener('click', () => {
  if (!dataAsli) { alert('Silakan unggah Citra terlebih dahulu!'); return; }
  const m = metode.value;
  const a = parseFloat(paramA.value);
  const b = parseFloat(paramB.value);
  const w = dataAsli.width, h = dataAsli.height;
  let out = cloneImageData(dataAsli);
  let catatan = '';

  if (m === 'gray_lum') {
    const g = grayscaleValues(dataAsli);
    for (let i = 0; i < g.length; i++) {
      out.data[i*4] = out.data[i*4+1] = out.data[i*4+2] = g[i];
    }
    catatan = 'Rumus: Gray = 0.299*R + 0.587*G + 0.114*B (ITU-R BT.601)';
  } else if (m === 'gray_avg') {
    const d = out.data;
    for (let i = 0; i < d.length; i += 4) {
      const avg = Math.round((d[i] + d[i+1] + d[i+2]) / 3);
      d[i] = d[i+1] = d[i+2] = avg;
    }
    catatan = 'Rumus: Gray = (R + G + B) / 3';
  } else if (m === 'biner' || m === 'global_thresh') {
    const g = grayscaleValues(dataAsli);
    const T = clamp(a, 0, 255);
    for (let i = 0; i < g.length; i++) {
      const val = g[i] >= T ? 255 : 0;
      out.data[i*4] = out.data[i*4+1] = out.data[i*4+2] = val;
    }
    catatan = `Thresholding Biner dengan nilai ambang T = ${T}`;
  } else if (m === 'hsv') {
    const d = out.data;
    for (let i = 0; i < d.length; i += 4) {
      const [H, S, V] = konversiHsv(d[i], d[i+1], d[i+2]);
      d[i] = H; d[i+1] = S; d[i+2] = V;
    }
    catatan = 'Konversi RGB ke HSV (ditampilkan sebagai kanal H->R, S->G, V->B dalam skala 0-255)';
  } else if (m === 'ycbcr') {
    const d = out.data;
    for (let i = 0; i < d.length; i += 4) {
      const [Y, Cb, Cr] = konversiYCbCr(d[i], d[i+1], d[i+2]);
      d[i] = Y; d[i+1] = Cb; d[i+2] = Cr;
    }
    catatan = 'Konversi RGB ke YCbCr (Y = Luminance, Cb & Cr = Chrominance)';
  } else if (['add','sub','mul','div','and','or','xor'].includes(m)) {
    const img2 = buatPasanganOtomatis(dataAsli);
    const d1 = out.data, d2 = img2.data;
    if (['and','or','xor'].includes(m)) {
      const g1 = grayscaleValues(dataAsli), g2 = grayscaleValues(img2);
      for (let i = 0; i < g1.length; i++) {
        const b1 = g1[i] >= 128 ? 1 : 0, b2 = g2[i] >= 128 ? 1 : 0;
        let res = 0;
        if (m === 'and') res = b1 & b2;
        if (m === 'or')  res = b1 | b2;
        if (m === 'xor') res = b1 ^ b2;
        d1[i*4] = d1[i*4+1] = d1[i*4+2] = res ? 255 : 0;
      }
      catatan = `Operasi Logika ${m.toUpperCase()} antara citra biner asli dan versi cermin horizontal (T = 128).`;
    } else {
      for (let i = 0; i < d1.length; i += 4) {
        for (let c = 0; c < 3; c++) {
          const p1 = d1[i+c], p2 = d2[i+c];
          if (m === 'add') d1[i+c] = clamp(p1 + p2);
          if (m === 'sub') d1[i+c] = clamp(p1 - p2);
          if (m === 'mul') d1[i+c] = clamp(Math.round((p1 * p2) / 255));
          if (m === 'div') d1[i+c] = clamp(Math.round((p1 / (p2 || 1)) * 255));
        }
      }
      catatan = `Operasi Aritmetika (${m.toUpperCase()}) antara citra asli dan versi cermin horizontal (clamping 0-255).`;
    }
  } else if (m === 'not') {
    const g = grayscaleValues(dataAsli);
    for (let i = 0; i < g.length; i++) {
      const val = g[i] >= 128 ? 0 : 255;
      out.data[i*4] = out.data[i*4+1] = out.data[i*4+2] = val;
    }
    catatan = 'Operasi Logika NOT pada citra biner (T = 128).';
  } else if (m === 'brightness') {
    const d = out.data;
    for (let i = 0; i < d.length; i += 4) {
      d[i] = clamp(d[i] + a); d[i+1] = clamp(d[i+1] + a); d[i+2] = clamp(d[i+2] + a);
    }
    catatan = `Brightness Adjustment: p' = clamp(p + (${a}))`;
  } else if (m === 'contrast') {
    const d = out.data;
    for (let i = 0; i < d.length; i += 4) {
      d[i]   = clamp(Math.round(128 + a * (d[i] - 128)));
      d[i+1] = clamp(Math.round(128 + a * (d[i+1] - 128)));
      d[i+2] = clamp(Math.round(128 + a * (d[i+2] - 128)));
    }
    catatan = `Contrast Adjustment: p' = clamp(128 + ${a} * (p - 128))`;
  } else if (m === 'negative') {
    const d = out.data;
    for (let i = 0; i < d.length; i += 4) {
      d[i] = 255 - d[i]; d[i+1] = 255 - d[i+1]; d[i+2] = 255 - d[i+2];
    }
    catatan = `Image Negative: p' = 255 - p`;
  } else if (m === 'adaptive_thresh') {
    const bs = Math.max(3, Math.floor(a) % 2 === 0 ? Math.floor(a) + 1 : Math.floor(a));
    const r = Math.floor(bs / 2), C = b;
    const gray = grayscaleValues(dataAsli);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let sum = 0, cnt = 0;
        for (let ky = -r; ky <= r; ky++) {
          for (let kx = -r; kx <= r; kx++) {
            sum += gray[clamp(y + ky, 0, h - 1) * w + clamp(x + kx, 0, w - 1)];
            cnt++;
          }
        }
        const T = (sum / cnt) - C;
        const idx = y * w + x;
        const val = gray[idx] > T ? 255 : 0;
        out.data[idx*4] = out.data[idx*4+1] = out.data[idx*4+2] = val;
      }
    }
    catatan = `Adaptive Mean Thresholding: Block ${bs}×${bs}, Konstanta C = ${C}`;
  } else if (m === 'hist_gray') {
    gambarHistogramGray('histHasil', out, false);
    catatan = 'Menampilkan Histogram Grayscale (frekuensi piksel tiap intensitas 0-255).';
  } else if (m === 'hist_rgb') {
    gambarHistogramRGB('histHasil', out);
    catatan = 'Menampilkan Histogram RGB (kanal Merah, Hijau, dan Biru).';
  } else if (m === 'hist_norm') {
    gambarHistogramGray('histHasil', out, true);
    catatan = 'Histogram Normalisasi: p(k) = h(k) / (lebar × tinggi).';
  } else if (m === 'hist_stretch') {
    const gray = grayscaleValues(dataAsli);
    let min = 255, max = 0;
    for (let i = 0; i < gray.length; i++) {
      if (gray[i] < min) min = gray[i];
      if (gray[i] > max) max = gray[i];
    }
    const range = max - min || 1;
    for (let i = 0; i < gray.length; i++) {
      const s = clamp(Math.round(((gray[i] - min) / range) * 255));
      out.data[i*4] = out.data[i*4+1] = out.data[i*4+2] = s;
    }
    catatan = `Histogram Stretching (Grayscale): min=${min}, max=${max} dipetakan ke 0-255.`;
  } else if (m === 'hist_match') {
    const h1 = hitungHistogramGray(dataAsli);
    const N = w * h;
    const cdf1 = [];
    let s1 = 0;
    for (let k = 0; k < 256; k++) {
      s1 += h1[k];
      cdf1.push(s1 / N);
    }
    // Target distribusi seragam (equalized CDF)
    const lut = new Uint8Array(256);
    for (let k = 0; k < 256; k++) {
      lut[k] = clamp(Math.round(cdf1[k] * 255));
    }
    const g1 = grayscaleValues(dataAsli);
    for (let i = 0; i < g1.length; i++) {
      const val = lut[g1[i]];
      out.data[i*4] = out.data[i*4+1] = out.data[i*4+2] = val;
    }
    catatan = 'Histogram Matching (Specification) berhasil memetakan distribusi Citra mengikuti target CDF merata (uniform).';
  } else if (['translasi','rotasi','scaling','flip_h','flip_v'].includes(m)) {
    let M;
    if (m === 'translasi') M = [[1, 0, a], [0, 1, b], [0, 0, 1]];
    else if (m === 'scaling') M = kePusat([[a, 0, 0], [0, b, 0], [0, 0, 1]], w / 2, h / 2);
    else if (m === 'rotasi') {
      const rad = a * Math.PI / 180, c = Math.cos(rad), s = Math.sin(rad);
      M = kePusat([[c, -s, 0], [s, c, 0], [0, 0, 1]], w / 2, h / 2);
    }
    else if (m === 'flip_h') M = kePusat([[-1, 0, 0], [0, 1, 0], [0, 0, 1]], w / 2, h / 2);
    else if (m === 'flip_v') M = kePusat([[1, 0, 0], [0, -1, 0], [0, 0, 1]], w / 2, h / 2);

    const hasilGeo = terapkanGeometri(dataAsli, M);
    if (!hasilGeo) { alert('Matriks tidak dapat dibalik (determinan = 0)!'); return; }
    out = hasilGeo;
    catatan = `Transformasi Geometri (Inverse Mapping + Nearest Neighbor)\nMatriks 3×3:\n` +
      M.map(row => '[ ' + row.map(v => v.toFixed(3).padStart(8)).join(' ') + ' ]').join('\n');
  } else if (m === 'sp_noise') {
    const p = clamp(a, 0, 0.5);
    out = tambahSaltAndPepper(dataAsli, p);
    catatan = `Degradasi: Salt-and-Pepper Noise dengan probabilitas p = ${p} (${Math.round(p*100)}% piksel rusak acak menjadi 0 atau 255).`;
  } else if (m === 'restore_median') {
    const p = clamp(a, 0, 0.5);
    const noisy = tambahSaltAndPepper(dataAsli, p);
    out = filterMedian3x3(noisy);
    catatan = `Restorasi: Salt-and-Pepper Noise (p=${p}) → Median Filter 3×3.\nAnalisis: Nilai ekstrem 0/255 tersingkir saat pengurutan (sort) dan diganti nilai tengah (arr[4]), sehingga derau hilang tanpa mengaburkan tepi objek.`;
  } else if (m === 'restore_mean') {
    const p = clamp(a, 0, 0.5);
    const noisy = tambahSaltAndPepper(dataAsli, p);
    out = filterMean3x3(noisy);
    catatan = `Pembanding: Salt-and-Pepper Noise (p=${p}) → Mean Filter 3×3.\nAnalisis: Nilai ekstrem 0/255 ikut dirata-rata sehingga menyisakan bercak abu-abu dan membuat tepi objek kabur (blur).`;
  }

  ctxHasil.putImageData(out, 0, 0);
  labelHasil.textContent = metode.options[metode.selectedIndex].text;
  if (m === 'hist_rgb') {
    gambarHistogramRGB('histHasil', out);
    el('labelHistHasil').textContent = 'Histogram RGB Citra Hasil';
  } else if (m === 'hist_norm') {
    gambarHistogramGray('histHasil', out, true);
    el('labelHistHasil').textContent = 'Histogram Normalisasi Citra Hasil';
  } else {
    gambarHistogramGray('histHasil', out, false);
    el('labelHistHasil').textContent = 'Histogram Grayscale Citra Hasil';
  }
  infoStatus.textContent = catatan;
});

el('btnReset').addEventListener('click', () => {
  if (!dataAsli) return;
  ctxHasil.putImageData(dataAsli, 0, 0);
  gambarHistogramGray('histHasil', dataAsli);
  labelHasil.textContent = 'Asli';
  infoStatus.textContent = 'Citra hasil dikembalikan ke citra asli.';
});