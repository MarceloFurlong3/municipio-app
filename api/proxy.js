import { rolDe, sinPermiso } from './_clave.js';

// Lo único que se puede hacer sin clave: cargar un pedido desde los formularios.
// Se guardan solo estos campos; el estado arranca siempre en Pendiente.
const CAMPOS_FORMULARIO = ['tipo', 'correo', 'sector', 'solicitante', 'oficina', 'tipo_servicio', 'memo_url',
  'legajo', 'telefono', 'ri', 'ot_url', 'ot_ris', 'vale_url', 'vale_ris', 'presupuesto_urls', 'detalle'];
function limpiarPedido(b) {
  const d = typeof b === 'string' ? JSON.parse(b) : (b || {});
  if (Array.isArray(d) || !['PIB', 'BHI'].includes(d.tipo)) return null;
  const fila = {};
  for (const k of CAMPOS_FORMULARIO) if (d[k] !== undefined) fila[k] = d[k];
  return { ...fila, estado: 'Pendiente', aprobado: false, eliminado: false };
}

const CAMPOS_CORRECCION = ['vale_url', 'ot_url', 'presupuesto_urls', 'detalle', 'observaciones', 'rechazo'];
function correccionDeposito(q, b) {
  let d; try { d = typeof b === 'string' ? JSON.parse(b) : b; } catch (e) { return false; }
  if (!d || typeof d !== 'object' || d.rechazo !== null) return false;
  if (!Object.keys(d).every(k => CAMPOS_CORRECCION.includes(k))) return false;
  const claves = Object.keys(q).sort().join(',');
  return claves === 'id,rechazo,tipo' && /^eq\.\d+$/.test(q.id) && q.tipo === 'eq.PIB' && q.rechazo === 'not.is.null';
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const { project, path: tabla, ...queryParams } = req.query;
  if (!/^[a-z_]+$/.test(String(tabla || ''))) return res.status(400).json({ error: 'tabla no válida' });

  const rol = rolDe(req);
  const esPedidos = project === 'municipio' && tabla === 'pedidos';
  const cargaFormulario = req.method === 'POST' && esPedidos && Object.keys(queryParams).length === 0;
  if (!cargaFormulario) {
    if (!rol) return sinPermiso(res, '');
    if (rol === 'deposito' && esPedidos && req.method !== 'GET') {
      // Depósito solo puede corregir un PIB rechazado: archivos, detalle y observaciones, y sacarle el rechazo
      if (req.method !== 'PATCH' || !correccionDeposito(queryParams, req.body)) return sinPermiso(res, rol);
    }
  }
  let cuerpo = req.body;
  if (cargaFormulario && rol !== 'admin') {
    cuerpo = limpiarPedido(req.body);
    if (!cuerpo) return res.status(400).json({ error: 'pedido no válido' });
  }

  const configs = {
    municipio: {
      url: process.env.SUPA_MUNICIPIO_URL,
      // Con la llave de servicio la base puede quedar cerrada para el público
      key: process.env.SUPA_MUNICIPIO_SERVICE_KEY || process.env.SUPA_MUNICIPIO_KEY,
    },
    nk: {
      url: process.env.SUPA_NK_URL,
      key: process.env.SUPA_NK_KEY,
    },
  };

  const config = configs[project];
  if (!config?.url || !config?.key) {
    return res.status(400).json({ error: 'proyecto no válido o keys no configuradas' });
  }

  const qs = new URLSearchParams(queryParams).toString();
  const upstream = `${config.url}/rest/v1/${tabla}${qs ? '?' + qs : ''}`;

  const headers = {
    apikey: config.key,
    Authorization: 'Bearer ' + config.key,
    'Content-Type': 'application/json',
  };
  if (req.method === 'POST' || req.method === 'PATCH') headers['Prefer'] = 'return=representation';

  const upstream_res = await fetch(upstream, {
    method: req.method,
    headers,
    body: req.method !== 'GET' ? JSON.stringify(cuerpo) : undefined,
  });

  // Algunas respuestas vienen vacías (por ejemplo un DELETE): no romper al leerlas
  const texto = await upstream_res.text();
  if (!texto) return res.status(upstream_res.status).end();
  let data;
  try { data = JSON.parse(texto); } catch (e) { data = { error: texto }; }
  res.status(upstream_res.status).json(data);
}
