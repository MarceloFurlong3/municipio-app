// ══════════════════════════════════════════════════════════════════════════════
// views/nuevo-pedido.js — Formulario nuevo 2027 (reemplaza a Google Forms)
// Guarda en Supabase (tabla `pedidos`, ver supabase/pedidos.sql) y sube las
// fotos achicadas (shared.js → subirFoto). Con ?prueba=1 en la dirección no
// guarda ni sube nada: solo valida y muestra lo que se mandaría.
// ══════════════════════════════════════════════════════════════════════════════

import { subirFoto, toast, esc } from '../shared.js';

// Prefijo del número: PIB (confirmado por Marcelo 23/12). Queda PIB-0001-27.
const TIPO = 'PIB';

const SECTORES = ['ALMACEN DE REPUESTOS', 'ELECTROMECANICA', 'HERRERIA', 'LUBRICENTRO',
                  'MECANICA LIVIANA', 'MECANICA PESADA', 'MECANICA VIAL'];

const MAX_PRESUPUESTOS = 5;

// ── Validaciones (exportadas para poder probarlas) ────────────────────────────
export function normalizarRI(v) {
  return String(v || '').toUpperCase().replace(/[\s-]/g, '');
}
// RI: una letra y 3 números, obligatorio (pedido de Marcelo 23/12). Ej: T682, X412, V094.
export function riValido(v) {
  return /^[A-Z]\d{3}$/.test(normalizarRI(v));
}
export const MSJ_RI = 'El RI es una letra y 3 números (ej: T682, V094, X412).';
export function esX412(v) {
  return normalizarRI(v) === 'X412';
}
// Lista de RI separada por comas, espacios o renglones
export function listaRI(v) {
  return String(v || '')
    .replace(/([A-Za-z])[\s-]+(\d)/g, '$1$2')   // "x 412" → "x412"
    .split(/[,;\s\n]+/).map(normalizarRI).filter(Boolean);
}

export function validarPedido(d) {
  const err = {};
  const correo = String(d.correo || '').trim();   // opcional: solo sirve para mandarle el pedido por mail
  if (correo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) err.correo = 'Ese correo no es válido. Corregilo o dejalo vacío.';
  if (!String(d.sector || '').trim()) err.sector = 'Elegí o escribí el sector.';
  if (String(d.solicitante || '').trim().length < 3) err.solicitante = 'Poné quién pide.';
  if (!riValido(d.ri)) err.ri = MSJ_RI;

  // Orden de trabajo y vale: pueden decir X412, pero entonces hay que poner los RI de los vehículos
  const reglaRI = (campo, lista, de, en) => {
    if (!lista.length) { err[campo] = `Poné el RI ${de}.`; return; }
    const malos = lista.filter(r => !riValido(r));
    if (malos.length) { err[campo] = `RI mal escrito: ${malos.join(', ')}. ${MSJ_RI}`; return; }
    const usaX412 = lista.some(esX412) || esX412(d.ri);
    if (usaX412 && !lista.some(r => !esX412(r))) {
      err[campo] = `Si es X412, especificá también los RI de los vehículos ${en}.`;
    }
  };
  if (!d.ot) err.ot = 'Adjuntá la foto o el PDF de la orden de trabajo.';
  reglaRI('ot_ris', listaRI(d.ot_ris), 'de la orden de trabajo', 'en la orden de trabajo');
  if (!d.vale) err.vale = 'Adjuntá la foto del vale.';
  reglaRI('vale_ris', listaRI(d.vale_ris), 'del vale', 'en el vale');
  const nPres = (d.presupuestos || []).length;
  if (nPres < 1) err.presupuestos = 'Adjuntá al menos un presupuesto.';
  if (nPres > MAX_PRESUPUESTOS) err.presupuestos = `Máximo ${MAX_PRESUPUESTOS} presupuestos.`;
  if (String(d.detalle || '').trim().length < 5) err.detalle = 'Contá qué se pide.';
  return err;
}

// ── Vista ─────────────────────────────────────────────────────────────────────
const CSS = `
  .np { max-width: 640px; margin: 0 auto; display: flex; flex-direction: column; gap: 12px; }
  .np-card { background: #fff; border: 1.5px solid #e2e8f4; border-radius: 14px; padding: 14px 16px; }
  .np-label { font-size: 13px; font-weight: 700; color: #0f1f3d; margin-bottom: 4px; display: block; }
  .np-ayuda { font-size: 11px; color: #64748b; margin: -2px 0 6px; }
  .np input[type=text], .np input[type=email], .np textarea, .np select {
    width: 100%; padding: 10px 12px; border: 1.5px solid #e4eaf5; border-radius: 10px;
    font-family: 'Barlow', sans-serif; font-size: 14px; background: #fff; outline: none; }
  .np textarea { min-height: 80px; resize: vertical; }
  .np .np-err { color: #dc2626; font-size: 12px; font-weight: 600; margin-top: 4px; min-height: 0; }
  .np .con-error { border-color: #fca5a5 !important; background: #fff8f8 !important; }
  .np-fila { display: flex; gap: 8px; } .np-fila > * { flex: 1; }
  .np-enviar { padding: 14px; background: #0b1b35; color: #fff; border: none; border-radius: 12px;
    font-size: 15px; font-weight: 800; cursor: pointer; font-family: 'Barlow', sans-serif; }
  .np-enviar:disabled { opacity: .5; }
  .np-prueba { background: #fef9c3; color: #92400e; font-size: 12px; font-weight: 700; padding: 8px 12px; border-radius: 10px; }
  .np-resultado { white-space: pre-wrap; font-size: 11px; background: #f8fafd; border: 1px solid #e2e8f4; border-radius: 10px; padding: 10px; }
`;

// Estilos compartidos con el formulario de servicios (nuevo-servicio.js)
export function ponerCSS() {
  if (document.getElementById('np-css')) return;
  const st = document.createElement('style'); st.id = 'np-css'; st.textContent = CSS;
  document.head.appendChild(st);
}

export function montarNuevoPedido(cont) {
  const prueba = new URLSearchParams(location.search).get('prueba') === '1';
  ponerCSS();
  const campo = (id, label, ayuda, input) => `
    <div class="np-card">
      <label class="np-label" for="np-${id}">${label}</label>
      ${ayuda ? `<div class="np-ayuda">${ayuda}</div>` : ''}
      ${input}
      <div class="np-err" data-err="${id}"></div>
    </div>`;

  cont.innerHTML = `
    <form class="np" id="np-form" novalidate>
      ${prueba ? '<div class="np-prueba">Modo prueba: no se guarda ni se sube nada.</div>' : ''}
      ${campo('correo', 'Correo (opcional)', 'Para que te llegue el pedido al mail.', '<input type="email" id="np-correo" autocomplete="email">')}
      ${campo('sector', 'Sector', 'Elegí de la lista o escribilo.', `
        <input type="text" id="np-sector" list="np-sectores">
        <datalist id="np-sectores">${SECTORES.map(s => `<option value="${s}">`).join('')}</datalist>`)}
      ${campo('solicitante', 'Solicitante', 'Nombre de quien hace el pedido.', '<input type="text" id="np-solicitante">')}
      ${campo('ri', 'RI', 'Una letra y 3 números. Puede ser X412.', '<input type="text" id="np-ri" placeholder="Ej: T682" maxlength="4" autocapitalize="characters">')}
      <div class="np-card">
        <span class="np-label">Orden de trabajo</span>
        <div class="np-ayuda">Puede tener X412, pero se deben especificar los RI.</div>
        <input type="file" id="np-ot" accept="image/*,application/pdf">
        <div class="np-err" data-err="ot"></div>
        <input type="text" id="np-ot_ris" placeholder="RI de la OT (si son varios, separalos con coma)" style="margin-top:8px">
        <div class="np-err" data-err="ot_ris"></div>
      </div>
      <div class="np-card">
        <span class="np-label">Vale</span>
        <div class="np-ayuda">Puede tener X412, pero se deben especificar los RI.</div>
        <input type="file" id="np-vale" accept="image/*,application/pdf">
        <div class="np-err" data-err="vale"></div>
        <input type="text" id="np-vale_ris" placeholder="RI del vale (si son varios, separalos con coma)" style="margin-top:8px">
        <div class="np-err" data-err="vale_ris"></div>
      </div>
      ${campo('presupuestos', 'Presupuesto', `Foto o PDF. Hasta ${MAX_PRESUPUESTOS}.`, '<input type="file" id="np-presupuestos" accept="image/*,application/pdf" multiple>')}
      ${campo('detalle', 'Detalle', 'Qué se pide y por qué.', '<textarea id="np-detalle"></textarea>')}
      <button type="submit" class="np-enviar" id="np-enviar">${prueba ? 'Probar' : 'Enviar pedido'}</button>
      <div id="np-resultado"></div>
    </form>`;

  const $ = id => cont.querySelector('#np-' + id);
  const leer = () => ({
    correo: $('correo').value.trim(),
    sector: $('sector').value.trim().toUpperCase(),
    solicitante: $('solicitante').value.trim(),
    ri: normalizarRI($('ri').value),
    ot: $('ot').files[0] || null,
    ot_ris: $('ot_ris').value,
    vale: $('vale').files[0] || null,
    vale_ris: $('vale_ris').value,
    presupuestos: [...$('presupuestos').files],
    detalle: $('detalle').value.trim(),
  });
  const mostrarErrores = err => {
    cont.querySelectorAll('[data-err]').forEach(el => { el.textContent = err[el.dataset.err] || ''; });
    cont.querySelectorAll('input, textarea').forEach(el => {
      const k = el.id.replace('np-', '');
      el.classList.toggle('con-error', !!err[k]);
    });
  };

  $('form').addEventListener('submit', async ev => {
    ev.preventDefault();
    const d = leer();
    const err = validarPedido(d);
    mostrarErrores(err);
    if (Object.keys(err).length) {
      toast('⚠️ Revisá los campos marcados', 'err');
      cont.querySelector('.np-err:not(:empty)')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    const fila = {
      tipo: TIPO,
      correo: d.correo || null, sector: d.sector, solicitante: d.solicitante, ri: d.ri,
      ot_ris: listaRI(d.ot_ris),
      vale_ris: listaRI(d.vale_ris),
      detalle: d.detalle,
    };
    const btn = $('enviar');
    btn.disabled = true;

    if (prueba) {
      fila.ot_url = `(se subiría ${d.ot.name})`;
      fila.vale_url = `(se subiría ${d.vale.name})`;
      fila.presupuesto_urls = d.presupuestos.map(f => `(se subiría ${f.name})`);
      $('resultado').innerHTML = `<div class="np-resultado">${esc(JSON.stringify(fila, null, 2))}</div>`;
      toast('✅ Validación OK (modo prueba)', 'ok');
      btn.disabled = false;
      return;
    }

    try {
      btn.textContent = 'Subiendo fotos...';
      const carpeta = `${TIPO}-${new Date().getFullYear()}`;
      fila.ot_url = (await subirFoto(d.ot, carpeta, 'ot-' + d.ri)).url;
      fila.vale_url = (await subirFoto(d.vale, carpeta, 'vale-' + d.ri)).url;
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
    } catch (e) {
      toast('❌ ' + e.message, 'err');
    }
    btn.disabled = false;
    btn.textContent = 'Enviar pedido';
  });
}
