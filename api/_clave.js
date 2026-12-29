// Claves de la app (pedido de Marcelo 29/12/2026).
// Las claves NO están en el código: se cargan en Vercel como variables
//   APP_CLAVE           → Solicitudes y todo lo demás (administración)
//   APP_CLAVE_DEPOSITO  → Depósito (solo mira; no cambia solicitudes)
// La app las manda en el encabezado "x-clave".
import { timingSafeEqual } from 'crypto';

function igual(a, b) {
  if (!a || !b) return false;
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
}

export function rolDe(req) {
  const c = req.headers['x-clave'];
  if (igual(c, process.env.APP_CLAVE)) return 'admin';
  if (igual(c, process.env.APP_CLAVE_DEPOSITO)) return 'deposito';
  return '';
}

export function sinPermiso(res, rol) {
  return res.status(rol ? 403 : 401).json({
    clave: true,
    error: rol ? 'Esta clave no permite hacer esto.' : 'Falta la clave o no es correcta.',
  });
}
