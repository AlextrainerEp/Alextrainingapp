/* =====================================================================
 * Vista común de sesiones de resistencia (entrenador y atleta).
 * Calendario semanal + detalle con barra de intensidad por zonas y
 * tabla de pasos. Solo lectura: no escribe en la base de datos.
 * Uso: ATLVistaSesion.montar(host, sesiones, zonas, { fecha })
 *   sesiones: filas de sesiones_planificadas (con fecha, tipo, pasos…)
 *   zonas:    filas de la tabla zonas (tipo "ritmo" | "fc", zona, minimo, maximo)
 * ===================================================================== */
(function () {
  const ZCOL = { 1: '#9fb3c8', 2: '#4caf50', 3: '#f2c230', 4: '#f08a24', 5: '#e0463c' };
  const TIPO_COL = { rodaje: '#1976d2', series: '#d32f2f', tirada: '#2e7d32', fuerza: '#7b1fa2', bici: '#f57c00', test: '#00838f', otro: '#607d8b' };
  const TIPO_NOM = { rodaje: 'Rodaje', series: 'Series', tirada: 'Tirada larga', fuerza: 'Fuerza', bici: 'Bici', test: 'Test', otro: 'Otro' };
  const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  let OCULTO = false;   // el calendario semanal se puede ocultar y se recuerda al guardar
  const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const lunesDe = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
  const sumarDias = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const fmtMin = seg => { const m = Math.floor(seg / 60), s = Math.round(seg % 60); return `${m}:${String(s).padStart(2, '0')}`; };
  const minTxt = m => (Math.round(m * 10) / 10) + ' min';
  const ESTADOS = { pendiente: 'Pendiente', hecha: 'Hecha ✓', omitida: 'No la he hecho' };

  // "53:45" → 53,75 min · "1:25:40" → 85,67 min · "45" → 45 min · vacío → null · texto raro → NaN
  function aMinutos(t) {
    const x = String(t ?? '').trim().replace(',', '.');
    if (!x) return null;
    if (/^\d+(\.\d+)?$/.test(x)) return Number(x);
    const p = x.split(':').map(Number);
    if (p.length < 2 || p.length > 3 || p.some(v => !Number.isFinite(v))) return NaN;
    return p.length === 2 ? p[0] + p[1] / 60 : p[0] * 60 + p[1] + p[2] / 60;
  }
  // 85.67 min → "1:25:40" · 53.75 → "53:45"
  function hms(m) {
    if (m === null || m === undefined || m === '') return '';
    const seg = Math.round(Number(m) * 60);
    const h = Math.floor(seg / 3600), mi = Math.floor((seg % 3600) / 60), s = seg % 60;
    const p2 = v => String(v).padStart(2, '0');
    return h ? `${h}:${p2(mi)}:${p2(s)}` : `${mi}:${p2(s)}`;
  }

  // Minutos de un paso según su unidad (km y m no tienen tiempo fijo)
  function minutosPaso(ps) {
    const c = Number(ps.cantidad) || 0, u = String(ps.unidad || 'min').toLowerCase();
    if (u === 'min') return c;
    if (u === 's') return c / 60;
    if (u === 'h') return c * 60;
    return 0;
  }

  function rangoZona(zonas, tipo, n) {
    const z = (zonas || []).find(x => x.tipo === tipo && Number(x.zona) === Number(n));
    return z || null;
  }

  // Pasos expandidos por repetición: trabajo y recuperación entre repeticiones
  function pasosExpandidos(sesion, zonas) {
    const out = [];
    (Array.isArray(sesion.pasos) ? sesion.pasos : []).forEach(ps => {
      const reps = Math.max(1, Number(ps.rep) || 1);
      const zr = rangoZona(zonas, 'ritmo', ps.zona), zf = rangoZona(zonas, 'fc', ps.zona);
      const ritmo = zr ? `${fmtMin(zr.minimo)}–${fmtMin(zr.maximo)} /km` : '';
      const fc = zf ? `${zf.minimo}–${zf.maximo} ppm` : '';
      const unidad = String(ps.unidad || 'min').toLowerCase();
      const cant = Number(ps.cantidad) || 0;
      for (let i = 0; i < reps; i++) {
        out.push({ nombre: ps.nombre || 'Trabajo', tipo: 'trabajo', min: minutosPaso(ps), cant, unidad,
          zona: Number(ps.zona) || 0, ritmo, fc, rep: reps > 1 ? i + 1 : 0, reps });
        if (ps.rec && reps > 1 && i < reps - 1) {
          out.push({ nombre: 'Recuperación', tipo: 'recuperacion', min: Number(ps.rec) || 0, cant: Number(ps.rec) || 0, unidad: 'min',
            zona: 1, ritmo: '', fc: '', rep: 0, reps: 0 });
        }
      }
    });
    return out;
  }

  // Totales de la sesión: planificado (a partir de los pasos; si no hay, duracion_min)
  function totales(sesion, zonas) {
    const pasos = pasosExpandidos(sesion, zonas);
    const min = pasos.reduce((a, p) => a + p.min, 0) || Number(sesion.duracion_min) || 0;
    const km = (Array.isArray(sesion.pasos) ? sesion.pasos : [])
      .filter(ps => String(ps.unidad || '').toLowerCase() === 'km')
      .reduce((a, ps) => a + (Number(ps.cantidad) || 0) * Math.max(1, Number(ps.rep) || 1), 0);
    return { min, km, pasos };
  }

  function titulo(sesion) {
    const d = String(sesion.descripcion || ''), i = d.indexOf(' — ');
    return i > 0 ? d.slice(0, i) : (d || TIPO_NOM[sesion.tipo] || 'Resistencia');
  }
  function notasExtra(sesion) {
    const d = String(sesion.descripcion || ''), i = d.indexOf(' — ');
    return i > 0 ? d.slice(i + 3) : '';
  }
  function estadoTxt(s) {
    if (s.estado === 'hecha') return '<span class="vs-ok">✓ Hecha</span>';
    if (s.estado === 'omitida') return '<span class="vs-pend">No la ha hecho</span>';
    return '<span class="vs-pend">Pendiente</span>';
  }

  function css() {
    if (document.getElementById('vs-css')) return;
    const st = document.createElement('style');
    st.id = 'vs-css';
    st.textContent = `
.vs-wrap{margin:10px 0 14px;border:1px solid #d9dee5;border-radius:10px;background:#fff;padding:12px;color:#1d2630;font-size:14px;min-width:0}
.vs-wrap h4{margin:0 0 8px;font-size:12px;text-transform:uppercase;letter-spacing:.06em;color:#6b7785}
.vs-nav{display:flex;align-items:center;gap:8px;margin-bottom:8px}
.vs-nav b{flex:1;text-align:center;font-size:14px}
.vs-nav button{border:1px solid #d9dee5;background:#f7f9fb;border-radius:6px;padding:4px 10px;cursor:pointer;font:inherit}
.vs-scroll{overflow-x:auto}
.vs-week{display:grid;grid-template-columns:repeat(7,minmax(86px,1fr));gap:6px;min-width:600px}
.vs-day{border:1px dashed #d9dee5;border-radius:8px;padding:5px;min-height:90px;display:flex;flex-direction:column;gap:5px}
.vs-day.hoy{border-color:#1f6fd1}
.vs-day .dn{font-size:11px;color:#6b7785;font-weight:600}
.vs-day .dd{font-size:15px;font-weight:700;margin-bottom:2px}
.vs-card{border:0;border-radius:6px;padding:5px 6px;color:#fff;text-align:left;cursor:pointer;font:inherit;width:100%}
.vs-card .t{font-weight:700;font-size:12px;line-height:1.2}
.vs-card .m{font-size:11px;opacity:.95}
.vs-card.hecha::after{content:" ✓";font-weight:800}
.vs-card.sel{outline:2px solid #1d2630;outline-offset:1px}
.vs-det{margin-top:12px;border-top:1px solid #e5e9ee;padding-top:12px}
.vs-det h3{margin:0 0 4px;font-size:16px}
.vs-meta{color:#6b7785;font-size:13px;margin:0 0 10px}
.vs-ok{color:#2e9e5b;font-weight:700}
.vs-pend{color:#6b7785}
.vs-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:8px;margin-bottom:12px}
.vs-stat{border:1px solid #e5e9ee;border-radius:8px;padding:8px}
.vs-stat b{display:block;font-size:17px;font-variant-numeric:tabular-nums}
.vs-stat span{font-size:11px;color:#6b7785;text-transform:uppercase;letter-spacing:.04em}
.vs-bar{display:flex;height:56px;border-radius:6px;overflow:hidden;border:1px solid #d9dee5;background:#f7f9fb}
.vs-seg{display:flex;align-items:flex-end;justify-content:center;min-width:4px;border-right:1px solid rgba(255,255,255,.7)}
.vs-seg.rec{opacity:.55}
.vs-seg span{font-size:10px;font-weight:700;color:#111;padding-bottom:3px;white-space:nowrap;overflow:hidden}
.vs-axis{display:flex;justify-content:space-between;font-size:11px;color:#6b7785;margin-top:3px}
.vs-leg{display:flex;gap:10px;flex-wrap:wrap;margin:8px 0 12px;font-size:12px;color:#6b7785}
.vs-leg i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:4px;vertical-align:middle}
.vs-table{width:100%;border-collapse:collapse;font-size:13px}
.vs-table th,.vs-table td{text-align:left;padding:6px 5px;border-bottom:1px solid #e5e9ee;vertical-align:top}
.vs-table th{font-size:11px;text-transform:uppercase;letter-spacing:.04em;color:#6b7785;font-weight:600}
.vs-table td.n{font-variant-numeric:tabular-nums}
.vs-zona{display:inline-block;min-width:32px;text-align:center;border-radius:4px;padding:1px 6px;font-weight:700;font-size:12px;color:#111}
.vs-note{font-size:12px;color:#6b7785;margin:8px 0 0}
.vs-wrap [hidden]{display:none!important}
.vs-explica{margin:6px 0 10px;padding:10px 12px;border-radius:8px;background:#f7f9fb;border:1px solid #d9dee5}
.vs-explica h4{margin:0 0 4px}
.vs-explica p{margin:0;white-space:pre-line;line-height:1.45}
.vs-ocultar{display:block;margin:10px 0 0 auto;font:inherit;font-size:13px;padding:6px 12px;border:1px solid #d9dee5;background:#f7f9fb;border-radius:6px;cursor:pointer}
.vs-mini-week{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px}
.vs-mini-day{min-width:0;text-align:center;font-size:12px;padding:4px 2px;border-radius:6px;background:#f7f9fb}
.vs-mini-day.hoy{outline:1px solid #1155cc}
.vs-mini-day .dn{color:#6b7785;font-size:11px}
.vs-mini-day .dd{font-weight:700}
.vs-mini-card{display:block;width:100%;margin-top:4px;height:8px;padding:0;border:0;border-radius:4px;cursor:pointer}
.vs-mini-card:hover{filter:brightness(.9)}
.vs-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin-top:6px}
.vs-form label{font-size:12px;color:#6b7785;display:flex;flex-direction:column;gap:3px;min-width:0}
.vs-form input,.vs-form select,.vs-form textarea{font:inherit;color:#1d2630;padding:6px;border:1px solid #d9dee5;border-radius:6px;background:#fff;min-width:0;width:100%}
.vs-form .vs-wide{grid-column:1/-1}
.vs-acc{display:flex;align-items:center;gap:10px;margin-top:10px;flex-wrap:wrap}
.vs-save{background:#1d2630;color:#fff;border:0;border-radius:6px;padding:8px 14px;font:inherit;font-weight:700;cursor:pointer}
.vs-save:disabled{opacity:.6;cursor:default}
@media (max-width:520px){.vs-stats{grid-template-columns:repeat(2,minmax(0,1fr))}}
`;
    document.head.appendChild(st);
  }

  function montar(host, sesiones, zonas, opts) {
    if (!host) return;
    css();
    const lista = (sesiones || []).filter(s => s && s.fecha).map(s => ({ ...s, fecha: String(s.fecha).slice(0, 10) }));
    const hoyIso = iso(new Date());
    const ref = (opts && opts.fecha) ? new Date(String(opts.fecha).slice(0, 10) + 'T00:00:00') : (lista[0] ? new Date(lista[0].fecha + 'T00:00:00') : new Date());
    const st = { semana: lunesDe(ref), sel: null };
    if (lista.length) {
      const pend = lista.find(s => s.estado !== 'hecha' && s.fecha >= hoyIso) || lista[lista.length - 1];
      st.sel = pend.id;
      st.semana = lunesDe(new Date(pend.fecha + 'T00:00:00'));
    }

    host.innerHTML = `<div class="vs-wrap">
      <h4>Vista de resistencia</h4>
      <div data-vs="calbox">
        <div class="vs-nav"><button type="button" data-vs="prev" aria-label="Semana anterior">‹</button><b data-vs="tit"></b><button type="button" data-vs="next" aria-label="Semana siguiente">›</button></div>
        <div class="vs-scroll"><div class="vs-week" data-vs="semana"></div></div>
        <button type="button" class="vs-ocultar" data-vs="ocultar">▲ Ocultar calendario</button>
      </div>
      <div class="vs-mini" data-vs="mini"><div class="vs-mini-week" data-vs="minisem"></div></div>
      <div class="vs-det" data-vs="det"></div></div>`;

    const pintarSemana = () => {
      const ini = st.semana, fin = sumarDias(ini, 6);
      host.querySelector('[data-vs="tit"]').textContent = `${ini.getDate()} ${MESES[ini.getMonth()]} – ${fin.getDate()} ${MESES[fin.getMonth()]} ${fin.getFullYear()}`;
      const cont = host.querySelector('[data-vs="semana"]');
      cont.innerHTML = '';
      for (let i = 0; i < 7; i++) {
        const d = sumarDias(ini, i), di = iso(d);
        const dia = document.createElement('div');
        dia.className = 'vs-day' + (di === hoyIso ? ' hoy' : '');
        dia.innerHTML = `<div class="dn">${DIAS[i]}</div><div class="dd">${d.getDate()}</div>`;
        lista.filter(s => s.fecha === di).forEach(s => {
          const t = totales(s, zonas);
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'vs-card' + (s.estado === 'hecha' ? ' hecha' : '') + (st.sel === s.id ? ' sel' : '');
          b.style.background = TIPO_COL[s.tipo] || TIPO_COL.otro;
          b.setAttribute('aria-label', `${titulo(s)}, ${Math.round(t.min)} minutos`);
          b.innerHTML = `<div class="t">${esc(titulo(s))}</div><div class="m">${Math.round(t.min)} min${t.km ? ' · ' + t.km + ' km' : ''}</div>`;
          b.onclick = () => { st.sel = s.id; pintarSemana(); pintarDetalle(); };
          dia.appendChild(b);
        });
        cont.appendChild(dia);
      }
      pintarMini();
    };

    // Modo oculto: solo los días de la semana; las sesiones de resistencia abren el calendario
    const pintarMini = () => {
      const cont = host.querySelector('[data-vs="minisem"]');
      const ini = st.semana;
      cont.innerHTML = '';
      for (let i = 0; i < 7; i++) {
        const d = sumarDias(ini, i), di = iso(d);
        const dia = document.createElement('div');
        dia.className = 'vs-mini-day' + (di === hoyIso ? ' hoy' : '');
        dia.innerHTML = `<div class="dn">${DIAS[i]}</div><div class="dd">${d.getDate()}</div>`;
        lista.filter(s => s.fecha === di).forEach(s => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'vs-mini-card';
          b.style.background = TIPO_COL[s.tipo] || TIPO_COL.otro;
          b.setAttribute('aria-label', `Abrir calendario: ${titulo(s)}`);
          b.title = titulo(s);
          b.onclick = () => { st.sel = s.id; OCULTO = false; aplicarOculto(); pintarSemana(); pintarDetalle(); };
          dia.appendChild(b);
        });
        cont.appendChild(dia);
      }
    };

    const pintarDetalle = () => {
      const det = host.querySelector('[data-vs="det"]');
      const s = lista.find(x => x.id === st.sel);
      if (!s) { det.innerHTML = '<p class="vs-meta">Toca una sesión de la semana para ver sus pasos.</p>'; return; }
      const t = totales(s, zonas);
      const color = TIPO_COL[s.tipo] || TIPO_COL.otro;
      const cronometrados = t.pasos.filter(p => p.min > 0);
      const total = cronometrados.reduce((a, p) => a + p.min, 0);
      const barra = cronometrados.map(p => {
        const z = p.zona >= 1 && p.zona <= 5 ? p.zona : 0;
        const bg = z ? ZCOL[z] : '#b8c2cc';
        const etiq = z ? `Z${z}` : '';
        return `<div class="vs-seg${p.tipo === 'recuperacion' ? ' rec' : ''}" style="flex:${p.min} 1 0;background:${bg}" title="${esc(p.nombre)} · ${minTxt(p.min)}${z ? ' · Z' + z : ''}${p.ritmo ? ' · ' + esc(p.ritmo) : ''}"><span>${etiq}</span></div>`;
      }).join('');
      const filas = t.pasos.map((p, i) => {
        const dur = p.unidad === 'min' || p.unidad === 's' || p.unidad === 'h' ? minTxt(p.min)
          : `${p.cant} ${esc(p.unidad)}`;
        const zona = p.zona >= 1 && p.zona <= 5
          ? `<span class="vs-zona" style="background:${ZCOL[p.zona]}">Z${p.zona}</span>` : '<span class="vs-pend">—</span>';
        const nombre = `${esc(p.nombre)}${p.rep ? ` <span class="vs-pend">(${p.rep}/${p.reps})</span>` : ''}`;
        return `<tr><td class="n">${i + 1}</td><td>${nombre}</td><td class="n">${dur}</td><td>${zona}</td><td>${p.ritmo ? esc(p.ritmo) : '<span class="vs-pend">—</span>'}</td><td>${p.fc ? esc(p.fc) : '<span class="vs-pend">—</span>'}</td></tr>`;
      }).join('');
      const extra = notasExtra(s);
      det.innerHTML = `
        <h3>${esc(titulo(s))}</h3>
        <p class="vs-meta"><span style="color:${color};font-weight:700">${esc(TIPO_NOM[s.tipo] || 'Resistencia')}</span> · ${s.fecha.split('-').reverse().join('/')} · ${estadoTxt(s)}</p>
        ${extra ? `<div class="vs-explica"><h4>Explicación del entrenamiento</h4><p>${esc(extra)}</p></div>` : ''}
        <div class="vs-stats">
          <div class="vs-stat"><b>${Math.round(t.min)}</b><span>min planificados</span></div>
          <div class="vs-stat"><b>${t.km ? t.km : '—'}</b><span>km planificados</span></div>
          <div class="vs-stat"><b>${s.km_reales ?? '—'}</b><span>km reales</span></div>
          <div class="vs-stat"><b>${s.duracion_real_min ? esc(minTxt(Number(s.duracion_real_min))) : '—'}</b><span>tiempo real</span></div>
          <div class="vs-stat"><b>${s.rpe ?? '—'}</b><span>RPE real</span></div>
        </div>
        ${cronometrados.length ? `
        <h4>Intensidad por bloque</h4>
        <div class="vs-bar" role="img" aria-label="Barra de intensidad por zonas">${barra}</div>
        <div class="vs-axis"><span>0 min</span><span>${Math.round(total)} min</span></div>
        <div class="vs-leg">${[1, 2, 3, 4, 5].map(z => `<span><i style="background:${ZCOL[z]}"></i>Z${z}</span>`).join('')}</div>` : ''}
        <h4>Pasos</h4>
        ${t.pasos.length ? `<div class="vs-scroll"><table class="vs-table">
          <thead><tr><th>Nº</th><th>Paso</th><th>Duración</th><th>Zona</th><th>Ritmo objetivo</th><th>FC</th></tr></thead>
          <tbody>${filas}</tbody></table></div>` : '<p class="vs-meta">Esta sesión no tiene pasos detallados.</p>'}
        ${cronometrados.length < t.pasos.length ? '<p class="vs-note">Los pasos en km no tienen tiempo fijo, así que no aparecen en la barra.</p>' : ''}
        ${formRegistro(s)}`;

      const btn = det.querySelector('[data-vs="guardar"]');
      if (btn) btn.onclick = async () => {
        const q = k => det.querySelector(`[data-vs="${k}"]`);
        const msg = det.querySelector('[data-vs="msg"]');
        const num = v => { const x = String(v).trim().replace(',', '.'); if (!x) return null; const n = Number(x); return Number.isFinite(n) ? n : NaN; };
        const km = num(q('km').value), min = aMinutos(q('tiempo').value);
        if (Number.isNaN(km) || Number.isNaN(min)) { msg.textContent = 'Km y tiempo tienen que ser números (tiempo: 53:45 o 1:25:40).'; return; }
        const rpeTxt = q('rpe').value;
        const cambios = {
          estado: q('estado').value,
          rpe: rpeTxt ? Number(rpeTxt) : null,
          km_reales: km,
          duracion_real_min: min === null ? null : Math.round(min * 100) / 100,
          notas_atleta: q('notas').value.trim() || null
        };
        btn.disabled = true; msg.textContent = 'Guardando…';
        try { await opts.guardar(s.id, cambios, s.fecha); }
        catch (e) { msg.textContent = 'Error: ' + (e && e.message ? e.message : e); btn.disabled = false; }
      };
    };

    const formRegistro = s => {
      const sel = (valor, o) => Object.entries(o).map(([k, t]) => `<option value="${k}"${String(valor ?? '') === k ? ' selected' : ''}>${t}</option>`).join('');
      const rpes = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => `<option${String(s.rpe) === String(n) ? ' selected' : ''}>${n}</option>`).join('');
      const puede = !!(opts && typeof opts.guardar === 'function');
      return `<h4>Registro de la sesión</h4>
        <div class="vs-form">
          <label>Estado <select data-vs="estado"${puede ? '' : ' disabled'}>${sel(s.estado || 'pendiente', ESTADOS)}</select></label>
          <label>RPE (1-10) <select data-vs="rpe"${puede ? '' : ' disabled'}><option value="">–</option>${rpes}</select></label>
          <label>Km reales <input data-vs="km" inputmode="decimal" value="${esc(s.km_reales ?? '')}"${puede ? '' : ' disabled'}></label>
          <label>Tiempo real <input data-vs="tiempo" inputmode="text" placeholder="53:45 o 1:25:40" value="${esc(hms(s.duracion_real_min))}"${puede ? '' : ' disabled'}></label>
          <label class="vs-wide">Notas <textarea data-vs="notas" rows="2"${puede ? '' : ' disabled'}>${esc(s.notas_atleta || '')}</textarea></label>
        </div>
        ${puede ? '<div class="vs-acc"><button type="button" class="vs-save" data-vs="guardar">Guardar registro</button><span class="vs-pend" data-vs="msg"></span></div>' : ''}`;
    };

    host.querySelector('[data-vs="prev"]').onclick = () => { st.semana = sumarDias(st.semana, -7); pintarSemana(); };
    host.querySelector('[data-vs="next"]').onclick = () => { st.semana = sumarDias(st.semana, 7); pintarSemana(); };
    const aplicarOculto = () => {
      host.querySelector('[data-vs="calbox"]').hidden = OCULTO;
      host.querySelector('[data-vs="mini"]').hidden = !OCULTO;
      host.querySelector('[data-vs="det"]').hidden = OCULTO;
    };
    host.querySelector('[data-vs="ocultar"]').onclick = () => { OCULTO = true; aplicarOculto(); };
    aplicarOculto();
    pintarSemana();
    pintarDetalle();
  }

  window.ATLVistaSesion = { montar, pasosExpandidos, totales, titulo, aMinutos, hms };
})();
