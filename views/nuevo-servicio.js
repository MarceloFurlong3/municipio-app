// ══════════════════════════════════════════════════════════════════════════════
// views/nuevo-servicio.js — Segundo formulario 2027 (pedidos de servicio)
// Reemplaza a "Respuestas de formulario 3". Numera BHI-0001-27.
// Guarda en la misma tabla `pedidos` (tipo BHI). Con ?prueba=1 no guarda ni sube.
// ══════════════════════════════════════════════════════════════════════════════

import { subirFoto, toast, esc } from '../shared.js';
import { normalizarRI, riValido, ponerCSS, MSJ_RI } from './nuevo-pedido.js';
import { OFICINAS, textoOficina, buscarOficina } from './oficinas.js';

// Prefijo del número: BHI (a confirmar por Marcelo). Queda BHI-0001-27.
const TIPO = 'BHI';
const MAX_PRESUPUESTOS = 5;

// Tipos de servicio y qué tienen que explicar en la descripción
export const TIPOS_SERVICIO = {
  'REPARACION':    'Contá qué se rompió o qué falla y qué hay que reparar.',
  'REPUESTOS':     'Contá qué repuesto es o qué le pasa al vehículo o equipo.',
  'MANTENIMIENTO': 'Contá qué necesita (qué hay que revisar, cambiar o ajustar).',
  'SERVICE':       'Contá por qué se pide el service (kilómetros, horas, fecha del último).',
};
const ETIQUETA_TIPO = { REPARACION: 'Reparación', REPUESTOS: 'Repuestos', MANTENIMIENTO: 'Mantenimiento', SERVICE: 'Service' };
const MIN_DESCRIPCION = 15;

// ── Validaciones (exportadas para poder probarlas) ────────────────────────────
export function validarServicio(d) {
  const err = {};
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(d.correo || '').trim())) err.correo = 'Poné un correo válido.';
  if (!String(d.oficina || '').trim()) err.oficina = 'Elegí la oficina de la lista.';
  else if (!buscarOficina(d.oficina)) err.oficina = 'Esa oficina no está en la lista. Elegila de las opciones.';
  if (!riValido(d.ri)) err.ri = MSJ_RI;
  if (!TIPOS_SERVICIO[d.tipo_servicio]) err.tipo_servicio = 'Elegí el tipo de servicio.';
  const desc = String(d.descripcion || '').trim();
  if (desc.length < MIN_DESCRIPCION) {
    err.descripcion = TIPOS_SERVICIO[d.tipo_servicio] || 'Describí el pedido.';
  }
  if (!d.memo) err.memo = 'Adjuntá la foto o el PDF del memo.';
  const nPres = (d.presupuestos || []).length;
  if (nPres < 1) err.presupuestos = 'Adjuntá al menos un presupuesto.';
  if (nPres > MAX_PRESUPUESTOS) err.presupuestos = `Máximo ${MAX_PRESUPUESTOS} presupuestos.`;
  if (!String(d.legajo || '').trim()) err.legajo = 'Poné tu legajo.';
  const tel = String(d.telefono || '').replace(/\D/g, '');
  if (String(d.telefono || '').trim() && (tel.length < 8 || tel.length > 13)) {
    err.telefono = 'Ese teléfono no parece completo. Corregilo o dejalo vacío.';
  }
  return err;
}

// ── Vista ─────────────────────────────────────────────────────────────────────
export function montarNuevoServicio(cont) {
  const prueba = new URLSearchParams(location.search).get('prueba') === '1';
  ponerCSS();
  const campo = (id, label, ayuda, input) => `
    <div class="np-card">
      <label class="np-label" for="ns-${id}">${label}</label>
      ${ayuda ? `<div class="np-ayuda" id="ns-ayuda-${id}">${ayuda}</div>` : ''}
      ${input}
      <div class="np-err" data-err="${id}"></div>
    </div>`;

  cont.innerHTML = `
    <form class="np" id="ns-form" novalidate>
      ${prueba ? '<div class="np-prueba">Modo prueba: no se guarda ni se sube nada.</div>' : ''}
      ${campo('correo', 'Correo', '', '<input type="email" id="ns-correo" autocomplete="email">')}
      ${campo('oficina', 'Oficina', 'Escribí parte del nombre o el número y elegila de la lista.', `
        <input type="text" id="ns-oficina" list="ns-oficinas" autocomplete="off">
        <datalist id="ns-oficinas">${OFICINAS.map(o => `<option value="${esc(textoOficina(o))}">`).join('')}</datalist>`)}
      ${campo('ri', 'RI', 'Una letra y 3 números.', '<input type="text" id="ns-ri" placeholder="Ej: T682" maxlength="4" autocapitalize="characters">')}
      ${campo('tipo_servicio', 'Tipo de servicio', '', `
        <select id="ns-tipo_servicio">
          <option value="">Elegí una opción</option>
          ${Object.keys(TIPOS_SERVICIO).map(k => `<option value="${k}">${ETIQUETA_TIPO[k]}</option>`).join('')}
        </select>`)}
      ${campo('descripcion', 'Descripción', 'Primero elegí el tipo de servicio.', '<textarea id="ns-descripcion"></textarea>')}
      ${campo('memo', 'Memo', 'Foto o PDF.', '<input type="file" id="ns-memo" accept="image/*,application/pdf">')}
      ${campo('presupuestos', 'Presupuesto', `Foto o PDF. Hasta ${MAX_PRESUPUESTOS}.`, '<input type="file" id="ns-presupuestos" accept="image/*,application/pdf" multiple>')}
      ${campo('legajo', 'Legajo', '', '<input type="text" id="ns-legajo" inputmode="numeric">')}
      ${campo('telefono', 'Teléfono (opcional)', 'Para avisarte del pedido.', '<input type="text" id="ns-telefono" inputmode="tel" placeholder="Ej: 291 4123456">')}
      <button type="submit" class="np-enviar" id="ns-enviar">${prueba ? 'Probar' : 'Enviar pedido'}</button>
      <div id="ns-resultado"></div>
    </form>`;

  const $ = id => cont.querySelector('#ns-' + id);

  // La ayuda de la descripción cambia según el tipo elegido
  $('tipo_servicio').addEventListener('change', () => {
    $('ayuda-descripcion').textContent = TIPOS_SERVICIO[$('tipo_servicio').value] || 'Primero elegí el tipo de servicio.';
  });

  const leer = () => ({
    correo: $('correo').value.trim(),
    oficina: buscarOficina($('oficina').value) || $('oficina').value.trim(),
    ri: normalizarRI($('ri').value),
    tipo_servicio: $('tipo_servicio').value,
    descripcion: $('descripcion').value.trim(),
    memo: $('memo').files[0] || null,
    presupuestos: [...$('presupuestos').files],
    legajo: $('legajo').value.trim(),
    telefono: $('telefono').value.trim(),
  });
  const mostrarErrores = err => {
    cont.querySelectorAll('[data-err]').forEach(el => { el.textContent = err[el.dataset.err] || ''; });
    cont.querySelectorAll('input, textarea, select').forEach(el => {
      el.classList.toggle('con-error', !!err[el.id.replace('ns-', '')]);
    });
  };

  $('form').addEventListener('submit', async ev => {
    ev.preventDefault();
    const d = leer();
    const err = validarServicio(d);
    mostrarErrores(err);
    if (Object.keys(err).length) {
      toast('⚠️ Revisá los campos marcados', 'err');
      cont.querySelector('.np-err:not(:empty)')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    const fila = {
      tipo: TIPO,
      correo: d.correo, oficina: d.oficina, ri: d.ri,
      tipo_servicio: d.tipo_servicio, detalle: d.descripcion,
      legajo: d.legajo, telefono: d.telefono || null,
    };
    const btn = $('enviar');
    btn.disabled = true;

    if (prueba) {
      fila.memo_url = `(se subiría ${d.memo.name})`;
      fila.presupuesto_urls = d.presupuestos.map(f => `(se subiría ${f.name})`);
      $('resultado').innerHTML = `<div class="np-resultado">${esc(JSON.stringify(fila, null, 2))}</div>`;
      toast('✅ Validación OK (modo prueba)', 'ok');
      btn.disabled = false;
      return;
    }

    try {
      btn.textContent = 'Subiendo archivos...';
      const carpeta = `${TIPO}-${new Date().getFullYear()}`;
      fila.memo_url = (await subirFoto(d.memo, carpeta, 'memo-' + d.ri)).url;
      fila.presupuesto_urls = [];
      for (const [i, f] of d.presupuestos.entries()) {
        fila.presupuesto_urls.push((await subirFoto(f, carpeta, `presupuesto${i + 1}-` + d.ri)).url);
      }
      btn.textContent = 'Guardando...';
      const r = await fetch('/api/proxy?project=municipio&path=pedidos', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(fila),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.message || data.error || 'No se pudo guardar');
      const numero = Array.isArray(data) ? data[0]?.numero : data.numero;
      $('resultado').innerHTML = `<div class="np-card" style="text-align:center">
        <div style="font-size:13px;color:#64748b">Pedido registrado</div>
        <div style="font-size:30px;font-weight:800;color:#16a34a">${esc(numero || '')}</div></div>`;
      toast('✅ Pedido enviado', 'ok');
      $('form').reset();
      $('ayuda-descripcion').textContent = 'Primero elegí el tipo de servicio.';
    } catch (e) {
      toast('❌ ' + e.message, 'err');
    }
    btn.disabled = false;
    btn.textContent = 'Enviar pedido';
  });
}
