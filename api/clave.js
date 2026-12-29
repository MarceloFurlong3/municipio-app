// La app pregunta si la clave escrita sirve y para qué área.
import { rolDe } from './_clave.js';

export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const rol = rolDe(req);
  if (!rol) return res.status(401).json({ ok: false });
  return res.json({ ok: true, rol });
}
