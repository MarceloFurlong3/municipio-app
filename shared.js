// ══════════════════════════════════════════════════════════════════════════════
// shared.js — Utilidades globales Municipio App
// ══════════════════════════════════════════════════════════════════════════════

const _BASE_URL = '/api/gas';

export async function apiFetch(action, params = {}) {
  const q = new URLSearchParams({ action, ...params }).toString();
  const r = await fetch(`${_BASE_URL}?${q}`);
  return r.json();
}

export async function apiPost(body) {
  const r = await fetch(_BASE_URL, {
    method: 'POST',
    redirect: 'follow',
    body: JSON.stringify(body)
  });
  return r.json();
}

export function toast(msg, tipo = 'ok') {
  let t = document.getElementById('muni-toast');
  if (!t) {
    t = document.createElement('div');
    t.id = 'muni-toast';
    t.style.cssText = 'position:fixed;bottom:80px;left:50%;transform:translateX(-50%);padding:10px 20px;border-radius:10px;font-family:sans-serif;font-size:13px;font-weight:700;z-index:9999;transition:opacity .3s;pointer-events:none';
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.style.background = tipo === 'ok' ? '#16a34a' : '#dc2626';
  t.style.color = '#fff';
  t.style.opacity = '1';
  clearTimeout(t._to);
  t._to = setTimeout(() => t.style.opacity = '0', 2800);
}

export function esc(s) {
  return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

export function fmtFecha(s) {
  if (!s) return '—';
  return s;
}

// ── FOTOS: achicar antes de subir (para no pasar la cuota gratis de Supabase) ──
// Achica la foto a maxLado px (lado más largo) y baja la calidad JPEG hasta
// quedar cerca de objetivoKB. Un PDF o un archivo que no se pueda leer como
// imagen se devuelve tal cual (el servidor igual rechaza lo que pase de 600 KB).
export async function comprimirImagen(file, { maxLado = 1280, objetivoKB = 200, calidad = 0.7, calidadMin = 0.4 } = {}) {
  if (!file || !String(file.type).startsWith('image/')) return file;
  let img;
  try {
    img = await createImageBitmap(file);
  } catch (e) {
    return file; // por ejemplo HEIC en un navegador que no lo lee
  }
  let lado = maxLado;
  let blob = null;
  for (let intento = 0; intento < 3; intento++) {
    const escala = Math.min(1, lado / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width  = Math.round(img.width * escala);
    canvas.height = Math.round(img.height * escala);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';                       // fondo blanco por si la foto tiene transparencia
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    for (let q = calidad; q >= calidadMin - 0.001; q -= 0.1) {
      blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', q));
      if (blob && blob.size <= objetivoKB * 1024) break;
    }
    if (blob && blob.size <= objetivoKB * 1024) break;
    lado = Math.round(lado * 0.8);                // si sigue pesada, achicar más el tamaño
  }
  if (img.close) img.close();
  if (!blob || blob.size >= file.size) return file; // nunca devolver algo más pesado que el original
  const nombre = String(file.name || 'foto').replace(/\.[^.]+$/, '') + '.jpg';
  return new File([blob], nombre, { type: 'image/jpeg' });
}

// Achica (si es foto) y sube a /api/subir. Devuelve { ok, url, kb } o tira error.
export async function subirFoto(file, carpeta, nombre) {
  const listo = await comprimirImagen(file);
  const qs = new URLSearchParams({ carpeta, nombre: nombre || listo.name }).toString();
  const r = await fetch(`/api/subir?${qs}`, {
    method: 'POST',
    headers: { 'Content-Type': listo.type || 'application/octet-stream' },
    body: listo,
  });
  const data = await r.json().catch(() => ({ error: 'Respuesta inválida del servidor' }));
  if (!r.ok || data.error) throw new Error(data.error || 'No se pudo subir el archivo');
  return data;
}
