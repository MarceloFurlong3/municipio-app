// ── Subida de fotos a Supabase Storage (proyecto municipio) ───────────────────
// La app achica la foto antes de mandarla (shared.js → comprimirImagen).
// Acá se controla el tamaño otra vez para no gastar la cuota gratis (1 GB).
//
// Uso: POST /api/subir?carpeta=pedidos&nombre=PIB-0001-27-vale.jpg
//      body = la imagen (binario), Content-Type: image/jpeg | image/png | image/webp | application/pdf
// Respuesta: { ok: true, url, kb }  ó  { error }
//
// Antes de publicar hace falta crear el bucket BUCKET en Supabase (público para lectura).

const BUCKET   = 'pedidos-fotos';
const MAX_KB     = 600;    // tope para fotos; las fotos achicadas pesan menos de 200 KB
const MAX_KB_PDF = 2048;   // los PDF no se achican (OK de Marcelo 23/12: 2 MB)
const TIPOS_OK = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Solo POST' });

  const url = process.env.SUPA_MUNICIPIO_URL;
  const key = process.env.SUPA_MUNICIPIO_KEY;
  if (!url || !key) return res.status(500).json({ error: 'Keys de Supabase no configuradas' });

  const tipo = String(req.headers['content-type'] || '').split(';')[0].trim();
  if (!TIPOS_OK.includes(tipo)) return res.status(400).json({ error: 'Tipo de archivo no permitido: ' + tipo });

  const esPdf = tipo === 'application/pdf';
  const tope  = esPdf ? MAX_KB_PDF : MAX_KB;
  const aviso = esPdf
    ? 'El PDF pesa más de 2 MB. Escanealo con menos calidad o mandá una foto.'
    : `La foto pesa más de ${MAX_KB} KB. Sacala de nuevo o achicala.`;

  // Leer el cuerpo binario
  const partes = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > tope * 1024) {
      return res.status(413).json({ error: aviso });
    }
    partes.push(chunk);
  }
  const cuerpo = Buffer.concat(partes);
  if (!cuerpo.length) return res.status(400).json({ error: 'Archivo vacío' });

  const limpiar = s => String(s || '').replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 80);
  const carpeta = limpiar(req.query.carpeta) || 'varios';
  const nombre  = `${Date.now()}-${limpiar(req.query.nombre) || 'archivo'}`;
  const ruta    = `${carpeta}/${nombre}`;

  const r = await fetch(`${url}/storage/v1/object/${BUCKET}/${ruta}`, {
    method: 'POST',
    headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': tipo, 'x-upsert': 'false' },
    body: cuerpo,
  });
  if (!r.ok) return res.status(r.status).json({ error: 'Supabase: ' + (await r.text()) });

  return res.status(200).json({
    ok: true,
    url: `${url}/storage/v1/object/public/${BUCKET}/${ruta}`,
    kb: Math.round(cuerpo.length / 1024),
  });
}
