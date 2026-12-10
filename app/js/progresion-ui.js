/* =====================================================================
 * Alex Training Lab · Pestaña «Progresión» de la ficha (solo entrenador)
 * Lee lo que hizo el entrenado (sesiones.registro) y propone la progresión
 * de cada ejercicio con ATLProgresion.decidir. El entrenador puede aplicar
 * la propuesta o ajustar reps y kg a mano, y lo aplica a las sesiones pendientes.
 * ===================================================================== */
(function (global) {
  'use strict';

  const esc2 = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtKg = v => (v === null || v === undefined ? '—' : `${v} kg`);

  /** Nombres de ejercicio de las sesiones pendientes y de las 4 últimas realizadas. */
  function ejerciciosDelCliente(ses, hoy) {
    const nombres = new Set();
    const pendientes = ses.filter(s => s.fecha >= hoy && !hecho(s));
    const realizadas = ses.filter(s => hecho(s)).slice(0, 4);
    [...pendientes, ...realizadas].forEach(s => (s.bloques || []).filter(b => ATLProgresion.esPrincipal(b.nombre)).forEach(b => (b.ejercicios || []).forEach(ex => {
      const n = normEj(ex).ej; if (n) nombres.add(n);
    })));
    return [...nombres];
  }

  /** Primer ejercicio plan (rep, int, ser) con ese nombre en las sesiones pendientes, o en la última realizada. */
  function planDe(ses, hoy, nombre) {
    const pendientes = ses.filter(s => s.fecha >= hoy && !hecho(s)).sort((a, b) => a.fecha.localeCompare(b.fecha));
    const realizadas = ses.filter(s => hecho(s));
    for (const s of [...pendientes, ...realizadas]) {
      for (const b of (s.bloques || []).filter(b => ATLProgresion.esPrincipal(b.nombre))) for (const ex of (b.ejercicios || [])) {
        if (normEj(ex).ej === nombre) return normEj(ex);
      }
    }
    return null;
  }

  /** Aplica reps y kg a ese ejercicio en todas las sesiones pendientes del calendario. */
  async function aplicarAPendientes(clienteId, ses, hoy, nombre, reps, kg) {
    const pendientes = ses.filter(s => s.fecha >= hoy && !hecho(s));
    let cambios = 0;
    for (const s of pendientes) {
      let tocado = false;
      const bloques = (s.bloques || []).map(b => ({
        ...b,
        ejercicios: (b.ejercicios || []).map(ex => {
          if (!ATLProgresion.esPrincipal(b.nombre) || normEj(ex).ej !== nombre) return ex;
          tocado = true;
          const nuevo = { ...ex };
          if (reps !== null && reps !== undefined) nuevo.rep = String(reps);
          if (kg !== null && kg !== undefined) nuevo.int = ATLProgresion.ajustarInt(ex.int ?? ex.intensidad ?? '', kg);
          return nuevo;
        })
      }));
      if (tocado) {
        await db('PATCH', 'sesiones', `?id=eq.${s.id}`, { bloques }, 'return=minimal');
        cambios++;
      }
    }
    return cambios;
  }

  /** Pestaña Progresión: propuesta automática por ejercicio y ajuste manual. */
  async function tabProgresion(host, clienteId, nombre) {
    const el = $(host);
    const pasoDefecto = 2.5;
    // Estado por ejercicio (sobrevive a los repintados de la lista)
    const bloqueos = {};   // nombre → 'dolor' | 'mareo' | undefined
    const pasos = {};      // nombre → paso de carga en kg
    const niveles = {};    // nombre → 'avanzado' (ajuste por RPE/RIR); por defecto, principiante
    el.innerHTML = `<div class="prog">
      <p class="muted">Propuesta de progresión según lo que ha hecho ${esc2(nombre || 'el entrenado')}. Se aplica a sus sesiones pendientes; el entrenado no tiene que hacer nada.</p>
      <p><b id="pg-ciclo">Microciclos vividos: —</b></p>
      <div class="card" id="pg-bloque">
        <label>Microciclos del bloque <input id="pg-bloque-n" type="number" min="1" step="1"></label>
        <label>Ajuste manual del contador <input id="pg-bloque-aj" type="number" step="1" value="0"></label>
        <button class="sec" id="pg-bloque-g">Guardar bloque</button>
        <p class="muted" id="pg-bloque-msg"></p>
      </div>
      <div class="card">
        <label>Paso de carga por defecto (kg)
          <input id="pg-paso" type="number" step="0.5" min="0.5" value="${pasoDefecto}"></label>
        <label><input type="checkbox" id="pg-desc"> Las próximas sesiones son de descarga</label>
        <p class="muted">Dolor o mareo se marcan en cada ejercicio; el paso se puede cambiar en cada uno.</p>
      </div>
      <div id="pg-lista"><p class="muted">Cargando…</p></div></div>`;

    const ses = await db('GET', 'sesiones', `?cliente_id=eq.${clienteId}&select=id,fecha,titulo,bloques,registro,microciclo,hecha_at&order=fecha.desc`).catch(() => []);
    const hoy = ATLCarga.fecha.hoyISO();
    // Microciclos ya vividos por este entrenado (sesiones hasta hoy): solo informativo: la progresión no cambia por microciclo
    const ciclo = ATLProgresion.contarMicrociclos(ses.filter(x => ATLProgresion.fechaIso(x.fecha) && ATLProgresion.fechaIso(x.fecha) <= hoy)).microciclos || null;
    // Duración del bloque y ajuste manual del contador (columnas de atletas; ver sql/2026-12-microciclos-bloque.sql)
    let bloque = null;
    try {
      const fila = (await db('GET', 'atletas', `?id=eq.${clienteId}&select=microciclos_bloque,microciclos_ajuste`))[0] || {};
      bloque = { n: fila.microciclos_bloque ?? null, aj: fila.microciclos_ajuste ?? 0 };
      el.querySelector('#pg-bloque-n').value = bloque.n ?? '';
      el.querySelector('#pg-bloque-aj').value = bloque.aj;
    } catch (e) {
      el.querySelector('#pg-bloque-msg').textContent = 'No se puede leer el bloque: ejecuta sql/2026-12-microciclos-bloque.sql en Supabase.';
      el.querySelector('#pg-bloque-g').disabled = true;
    }
    el.querySelector('#pg-bloque-g').onclick = async () => {
      const n = parseInt(el.querySelector('#pg-bloque-n').value, 10) || null;
      const aj = parseInt(el.querySelector('#pg-bloque-aj').value, 10) || 0;
      const msg = el.querySelector('#pg-bloque-msg');
      try {
        await db('PATCH', 'atletas', `?id=eq.${clienteId}`, { microciclos_bloque: n, microciclos_ajuste: aj }, 'return=minimal');
        bloque = { n, aj };
        msg.textContent = 'Bloque guardado.';
        pintar();
      } catch (e) {
        msg.textContent = `No se pudo guardar: ${e.message || e}`;
      }
    };
    const lista = el.querySelector('#pg-lista');
    const nombres = ejerciciosDelCliente(ses, hoy);
    if (!nombres.length) { lista.innerHTML = '<p class="muted">Todavía no hay ejercicios planificados ni realizados.</p>'; return; }

    const pasoDe = n => pasos[n] ?? (parseFloat(el.querySelector('#pg-paso').value) || pasoDefecto);
    const bloqueoDe = n => {
      const b = bloqueos[n];
      return b === 'dolor' ? 'dolor en este ejercicio' : b === 'mareo' ? 'mareo o desvanecimiento' : null;
    };

    const pintar = () => {
      const desc = el.querySelector('#pg-desc').checked;
      const actual = ciclo ? ciclo + (bloque ? bloque.aj : 0) : null;
      const txtCiclo = actual === null ? 'Microciclo actual: ninguno con fecha hasta hoy'
        : bloque && bloque.n ? `Microciclo ${actual} de ${bloque.n}${actual > bloque.n ? ' · bloque terminado: revisa la planificación' : ''}`
        : `Microciclo ${actual} (sin duración de bloque)`;
      el.querySelector('#pg-ciclo').textContent = txtCiclo;
      lista.innerHTML = nombres.map((n, i) => {
        const plan = planDe(ses, hoy, n) || {};
        const u = ATLProgresion.ultimaVez(ses, n, e => normEj(e));
        const kg = ATLProgresion.kgDeInt(plan.int);
        const rpe = u ? u.rpe : null;
        const reps = u ? u.reps : null;
        const pasoE = pasoDe(n);
        const avanzado = niveles[n] === 'avanzado';
        const d = ATLProgresion.proponer({ prog: plan.prog, rep: plan.rep, kg, reps, rpe, paso: pasoE, descarga: desc, bloqueo: bloqueoDe(n), avanzado, rpeObjetivo: ATLProgresion.esfuerzoRPE({ rpe: plan.rpe, rir: plan.rir }) });
        const ultima = u ? `${esc2(u.fecha)}: ${u.reps ?? '—'} reps · ${fmtKg(u.kg)} · RPE ${u.rpe ?? '—'}` : 'Sin datos todavía';
        const cambia = ['subir_reps', 'subir_carga', 'bajar_reps', 'bajar_carga'].includes(d.accion);
        return `<div class="card prog-ej" data-i="${i}">
          <b>${esc2(n)}</b>
          <p class="muted">Plan: ${esc2(plan.ser || '—')} × ${esc2(plan.rep || '—')} · ${esc2(plan.int || '—')}</p>
          <p class="muted">Última vez: ${ultima}</p>
          <div class="row">
            <label>Estado de este ejercicio
              <select data-bloq="${i}">
                <option value=""${!bloqueos[n] ? ' selected' : ''}>Sin bloqueo</option>
                <option value="dolor"${bloqueos[n] === 'dolor' ? ' selected' : ''}>Dolor: no progresar</option>
                <option value="mareo"${bloqueos[n] === 'mareo' ? ' selected' : ''}>Mareo o desvanecimiento: no progresar</option>
              </select></label>
            <label>Nivel
              <select data-nivel="${i}">
                <option value=""${!avanzado ? ' selected' : ''}>Principiante: por esquema</option>
                <option value="avanzado"${avanzado ? ' selected' : ''}>Avanzado: ajusta por RPE/RIR</option>
              </select></label>
            <label>Paso (kg)
              <input type="number" min="0.5" step="0.5" value="${pasoE}" data-paso="${i}"></label>
          </div>
          <p><b>Propuesta:</b> ${cambia ? `${d.repsNuevas ?? '—'} reps · ${fmtKg(d.kgNuevos)}` : 'sin cambio'}<br><span class="muted">${esc2(d.motivo)}</span></p>
          <div class="row">
            <button data-apl="${i}" ${cambia ? '' : 'disabled'}>Aplicar propuesta</button>
            <button class="sec" data-man="${i}">Ajustar a mano</button>
          </div>
          <div class="prog-man" data-manedit="${i}" hidden>
            <label>Repeticiones <input type="number" min="1" step="1" value="${d.repsNuevas ?? ''}" data-f="reps"></label>
            <label>Kg <input type="number" min="0" step="0.5" value="${d.kgNuevos ?? ''}" data-f="kg"></label>
            <div class="row">
              <button class="sec" data-pm="reps" data-d="-1">− rep</button><button class="sec" data-pm="reps" data-d="1">+ rep</button>
              <button class="sec" data-pm="kg" data-d="${-pasoE}">− kg</button><button class="sec" data-pm="kg" data-d="${pasoE}">+ kg</button>
            </div>
            <button data-aplman="${i}">Aplicar a sesiones pendientes</button>
          </div>
          <p class="muted" data-est="${i}"></p>
        </div>`;
      }).join('');

      const guardar = async (n, reps, kg, boton, est) => {
        if (!confirm(`Aplicar a ${n} en las sesiones pendientes: ${reps ?? '—'} reps · ${fmtKg(kg)}?`)) return;
        boton.disabled = true;
        try {
          const c = await aplicarAPendientes(clienteId, ses, hoy, n, reps, kg);
          est.textContent = c ? `Aplicado en ${c} sesión(es) pendiente(s).` : 'No hay sesiones pendientes con este ejercicio.';
        } catch (e) {
          est.textContent = `No se pudo aplicar: ${e.message || e}`;
        } finally { boton.disabled = false; }
      };

      lista.querySelectorAll('[data-apl]').forEach(b => b.onclick = () => {
        const i = +b.dataset.apl, n = nombres[i];
        const card = b.closest('.prog-ej');
        const plan = planDe(ses, hoy, n) || {};
        const u = ATLProgresion.ultimaVez(ses, n, e => normEj(e));
        const desc = el.querySelector('#pg-desc').checked;
        const dd = ATLProgresion.proponer({ prog: plan.prog, rep: plan.rep, kg: ATLProgresion.kgDeInt(plan.int), reps: u ? u.reps : null, rpe: u ? u.rpe : null, paso: pasoDe(n), descarga: desc, bloqueo: bloqueoDe(n), avanzado: niveles[n] === 'avanzado', rpeObjetivo: ATLProgresion.esfuerzoRPE({ rpe: plan.rpe, rir: plan.rir }) });
        guardar(n, dd.repsNuevas, dd.kgNuevos, b, card.querySelector(`[data-est="${i}"]`));
      });
      lista.querySelectorAll('[data-bloq]').forEach(s => s.onchange = () => {
        bloqueos[nombres[+s.dataset.bloq]] = s.value || undefined;
        pintar();
      });
      lista.querySelectorAll('[data-nivel]').forEach(s => s.onchange = () => {
        const n = nombres[+s.dataset.nivel];
        if (s.value) niveles[n] = s.value; else delete niveles[n];
        pintar();
      });
      lista.querySelectorAll('[data-paso]').forEach(s => s.onchange = () => {
        const n = nombres[+s.dataset.paso], v = parseFloat(s.value);
        if (v > 0) pasos[n] = v; else delete pasos[n];
        pintar();
      });
      lista.querySelectorAll('[data-man]').forEach(b => b.onclick = () => {
        const ed = lista.querySelector(`[data-manedit="${b.dataset.man}"]`);
        ed.hidden = !ed.hidden;
      });
      lista.querySelectorAll('[data-pm]').forEach(b => b.onclick = () => {
        const inp = b.closest('[data-manedit]').querySelector(`[data-f="${b.dataset.pm}"]`);
        const v = (parseFloat(inp.value) || 0) + parseFloat(b.dataset.d);
        inp.value = Math.max(0, Math.round(v * 10) / 10);
      });
      lista.querySelectorAll('[data-aplman]').forEach(b => b.onclick = () => {
        const i = +b.dataset.aplman, n = nombres[i];
        const ed = b.closest('[data-manedit]');
        const reps = parseInt(ed.querySelector('[data-f="reps"]').value, 10);
        const kgV = ed.querySelector('[data-f="kg"]').value;
        guardar(n, Number.isFinite(reps) ? reps : null, kgV === '' ? null : parseFloat(kgV), b, b.closest('.prog-ej').querySelector(`[data-est="${i}"]`));
      });
    };

    el.querySelector('#pg-paso').onchange = pintar;
    el.querySelector('#pg-desc').onchange = pintar;
    pintar();
  }

  global.tabProgresion = tabProgresion;
})(typeof window !== 'undefined' ? window : globalThis);
