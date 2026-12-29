// ══════════════════════════════════════════════════════════════════════════════
// views/pedidos-supa.js — Pedidos de los formularios 2027 (tabla `pedidos` en Supabase)
// Los convierte al mismo formato que las filas de la planilla, para que la vista
// de Solicitudes (tarjetas y vista planilla) los muestre junto a los de la hoja.
// También traduce las acciones de Cristian (estado, suministro, OC, rechazo,
// eliminar) a cambios en Supabase.
// ══════════════════════════════════════════════════════════════════════════════

const BASE = '/api/proxy?project=municipio&path=pedidos';

const TIPO_SERVICIO = { REPARACION: 'Reparación', REPUESTOS: 'Repuestos', MANTENIMIENTO: 'Mantenimiento', SERVICE: 'Service' };

// 2026-12-23T13:33:00Z → 23/12/2026 (hora de Bahía Blanca)
export function fechaBA(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d)) return '';
  return d.toLocaleDateString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', day: 'numeric', month: 'numeric', year: 'numeric' });
}
// 2026-12-23 → 23/12/2026
function fechaCorta(ymd) {
  const p = String(ymd || '').split('-');
  return p.length === 3 ? `${Number(p[2])}/${Number(p[1])}/${p[0]}` : '';
}
function hoyISO() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }); // YYYY-MM-DD
}

// Fila de Supabase → fila con los mismos nombres que usa solicitudes.js
export function aFilaVista(p) {
  const esPIB = p.tipo === 'PIB';
  const tipoServ = TIPO_SERVICIO[p.tipo_servicio] || '';
  return {
    origen: 'supa',
    supaId: p.id,
    fila: 'S' + p.id,
    id: p.numero || '',
    fecha: fechaBA(p.creado),
    ri: p.ri || '',
    oficina: esPIB ? (p.sector || '') : (p.oficina || ''),
    detalle: !esPIB && tipoServ ? `${tipoServ}: ${p.detalle || ''}` : (p.detalle || ''),
    memo_vale: (esPIB ? p.vale_url : p.memo_url) || '',
    ot: p.ot_url || '',
    presupuesto: (p.presupuesto_urls || []).join(', '),
    aprobado: !!p.aprobado,
    estado_flujo: p.estado || 'Pendiente',
    rechazo: p.rechazo || '',
    num_suministro: p.suministro || '',
    oc: p.orden_compra || '',
    observaciones: p.observaciones || '',
    fecha_iniciado: fechaCorta(p.fecha_iniciado),
    fecha_fisico: fechaCorta(p.fecha_fisico),
    tipo_oc: '',
    // Datos que la planilla vieja no tenía
    solicitante: p.solicitante || '',
    correo: p.correo || '',
    legajo: p.legajo || '',
    telefono: p.telefono || '',
    tipo_servicio: tipoServ,
    ot_ris: (p.ot_ris || []).join(', '),
    vale_ris: (p.vale_ris || []).join(', '),
  };
}

export async function cargarPedidos() {
  const r = await fetch(`${BASE}&select=*&eliminado=eq.false&order=id.asc`);
  const data = await r.json().catch(() => null);
  if (!r.ok || !Array.isArray(data)) throw new Error((data && (data.message || data.error)) || 'No se pudieron leer los pedidos nuevos');
  const filas = data.map(aFilaVista);
  return {
    bhi: filas.filter((f, i) => data[i].tipo === 'BHI'),
    pib: filas.filter((f, i) => data[i].tipo === 'PIB'),
  };
}

// Pedidos nuevos que están en el basurero
export async function cargarEliminados() {
  const r = await fetch(`${BASE}&select=*&eliminado=eq.true&order=id.desc`);
  const data = await r.json().catch(() => null);
  if (!r.ok || !Array.isArray(data)) throw new Error((data && (data.message || data.error)) || 'No se pudieron leer los pedidos nuevos eliminados');
  return data.map(p => ({ ...aFilaVista(p), fecha_eliminacion: fechaCorta(p.fecha_eliminado) || '—' }));
}

// Acción de Cristian (mismo formato que apiPost) → cambio en Supabase
export function cambiosPara(body) {
  const v = typeof body.valor === 'string' ? body.valor.trim() : body.valor;
  switch (body.action) {
    case 'aprobar':        return { aprobado: true, fecha_aprobado: hoyISO() };
    case 'setSuministro':  return { suministro: v || null };
    case 'setOrdenCompra': return { orden_compra: v || null };
    case 'cambiarEstado': {
      const c = { estado: body.estado };
      if (body.estado === 'Iniciado')      c.fecha_iniciado = hoyISO();
      if (body.estado === 'Pase a Firma')  c.fecha_pase_firma = hoyISO();
      if (body.estado === 'pase a fisico') c.fecha_fisico = hoyISO();
      return c;
    }
    case 'rechazar': {
      const c = { rechazo: body.motivo };
      if (body.detalle) c.observaciones = body.detalle;
      return c;
    }
    case 'limpiarRechazo':    return { rechazo: null };
    case 'eliminarSolicitud': return { eliminado: true, fecha_eliminado: hoyISO() };
    case 'recuperar':         return { eliminado: false, fecha_eliminado: null };
    default: return null;
  }
}

export async function accionPedido(supaId, body) {
  const cambios = cambiosPara(body);
  if (!cambios) return { error: 'Acción no disponible para los pedidos nuevos' };
  const r = await fetch(`${BASE}&id=eq.${encodeURIComponent(supaId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cambios),
  });
  const texto = await r.text();
  if (!r.ok) {
    let msg = texto;
    try { const j = JSON.parse(texto); msg = j.message || j.error || texto; } catch (e) {}
    return { error: msg || 'No se pudo guardar' };
  }
  return { ok: true };
}

// Depósito corrige un pedido PIB rechazado y lo devuelve a Solicitudes sin rechazo.
// El servidor solo deja cambiar archivos, detalle y observaciones de un PIB rechazado.
export async function corregirRechazado(supaId, cambios) {
  const r = await fetch(`${BASE}&id=eq.${encodeURIComponent(supaId)}&tipo=eq.PIB&rechazo=not.is.null`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
    body: JSON.stringify({ ...cambios, rechazo: null }),
  });
  const texto = await r.text();
  let data = null; try { data = JSON.parse(texto); } catch (e) {}
  if (!r.ok) return { error: (data && (data.message || data.error)) || texto || 'No se pudo guardar' };
  if (!Array.isArray(data) || !data.length) return { error: 'Ese pedido ya no figura como rechazado. Actualizá la lista.' };
  return { ok: true };
}
