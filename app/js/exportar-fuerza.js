/* =====================================================================
 * Exportar entrenamientos de fuerza a Excel con el modelo de ficha de
 * Alex (dos días por banda: izquierda y derecha, con su estilo).
 * Las posiciones de celda son las mismas que lee el importador
 * (leerPlantilla, parte-02.js), así que lo exportado se puede volver a
 * importar.
 * Uso: await ATLExportarFuerza.descargar(sesiones, nombreAtleta)
 *   Con ExcelJS (estilo completo). Sin ExcelJS, con SheetJS (sin colores).
 * ===================================================================== */
(function () {
  const RIGHT = 14;        // B→P, F→T…: el lado derecho de la banda
  const OFFS = 9;          // el primer ejercicio va en la fila r0+9
  const BAND_HEAD = 3;     // la primera banda empieza en la fila 3
  // Columnas del lado izquierdo (B=2 …). El derecho suma RIGHT.
  const COL = { warm: 2, wser: 3, wrep: 4, wint: 5, code: 6, ej: 7, ser: 8, rep: 9, int: 10, rpe: 11, rir: 12, prog: 13 };

  // Estilo del modelo: Verdana, colores de la ficha de referencia
  const NEGRO = 'FF000000', BLANCO = 'FFFFFFFF', ZEBRA = 'FFF3F3F3', CAB = 'FFBDBDBD', AZUL = 'FF1155CC', ROJO = 'FFDF3160';
  const ANCHO = { 1: 5.1, 2: 39.9, 3: 6.9, 4: 12.6, 5: 18.4, 6: 5.1, 7: 37.6, 8: 8.1, 9: 10.4, 10: 16.1, 11: 10, 12: 10, 13: 14,
    16: 37.4, 17: 6.4, 18: 10, 19: 14, 20: 5.1, 21: 24.4, 22: 8.4, 23: 10, 24: 16.1, 25: 10, 26: 10, 27: 14 };

  const colL = n => { let s = ''; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
  const esPrincipal = b => /^parte principal/i.test(String(b.nombre || ''));
  const numOTexto = v => { const x = String(v ?? '').trim(); return x !== '' && /^-?\d+([.,]\d+)?$/.test(x) ? Number(x.replace(',', '.')) : x; };
  const serialExcel = iso => { const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number); return (Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 86400000; };
  const fechaDate = iso => { const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d, 12); };
  // Fecha de sesión en ISO (AAAA-MM-DD). Acepta también DD/MM/AAAA; si no se entiende, devuelve ''
  const isoDe = f => {
    const t = String(f ?? '').trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(t)) return t.slice(0, 10);
    const m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : '';
  };

  // Filas de ejercicios de un lado: calentamiento/movilidad y parte principal por separado
  function filasDeSesion(sesion) {
    const bloques = Array.isArray(sesion.bloques) ? sesion.bloques : [];
    const warm = [];
    bloques.filter(b => !esPrincipal(b) && (b.ejercicios || []).length).forEach(b => {
      warm.push({ cabecera: String(b.nombre || '').toUpperCase() });
      (b.ejercicios || []).forEach(e => warm.push({ e }));
    });
    const principal = [];
    bloques.filter(esPrincipal).forEach(b => (b.ejercicios || []).forEach((e, i) => {
      principal.push({ e, cod: e.cod || `A${i + 1}.` });
    }));
    return { warm, principal, filas: Math.max(warm.length, principal.length) };
  }

  // Plan de celdas: cada celda con valor y estilo; las fusiones y anchos aparte
  function planLibro(sesiones, atleta) {
    const M = new Map(), merges = [];
    const at = (r, c) => { const k = r + ':' + c; if (!M.has(k)) M.set(k, { r, c }); return M.get(k); };
    const poner = (r, c, datos) => Object.assign(at(r, c), datos);
    const estilo = (r, c1, c2, st) => { for (let c = c1; c <= c2; c++) Object.assign(at(r, c), { st: Object.assign({}, at(r, c).st || {}, st) }); };
    const fusion = (r1, c1, r2, c2, st) => { merges.push({ r1, c1, r2, c2 }); if (st) estilo(r1, c1, c2, st); };

    const ordenadas = (sesiones || []).filter(s => s && (s.bloques || []).length)
      .map(s => ({ ...s, fecha: isoDe(s.fecha) })).filter(s => s.fecha)
      .sort((a, b) => a.fecha.localeCompare(b.fecha));
    let r0 = BAND_HEAD;
    for (let i = 0; i < ordenadas.length; i += 2) {
      const izq = ordenadas[i], der = ordenadas[i + 1];
      const nIzq = filasDeSesion(izq).filas, nDer = der ? filasDeSesion(der).filas : 0;
      escribirLado(r0, 0, izq);
      if (der) escribirLado(r0, RIGHT, der);
      r0 += OFFS + Math.max(nIzq, nDer) + 2;
    }

    function escribirLado(r0, off, s) {
      const ETQ = 4 + off, ETQ2 = 8 + off, ETQ3 = 12 + off, VAL = 6 + off, VAL2 = 10 + off;
      // Nombre del atleta: barra negra con texto claro (F3:M3 del modelo)
      poner(r0, ETQ, { v: 'NOMBRE:', st: { bold: true } });
      fusion(r0, VAL, r0, VAL + 7, { fill: NEGRO, color: ZEBRA, bold: true });
      poner(r0, VAL, { v: atleta || '', st: { fill: NEGRO, color: ZEBRA, bold: true } });

      // Ficha: filas r0+1 … r0+6 con franjas blanca y gris (como el modelo)
      const filasInfo = [
        [1, 'Objetivo general:', '', 'Sesión:', s.titulo || 'Entrenamiento', 'Metas:', ''],
        [2, 'Modelo de progresión:', '', 'Fecha:', serialExcel(s.fecha), '1: ', ''],
        [3, 'Fase:', '', 'Dosificación:', '', '2: ', ''],
        [4, 'Duración bloque:', '', 'RPE SESIÓN', '', '3: ', ''],
        [5, 'Orientación bloque:', '', '', '', '', ''],
        [6, 'Microciclo:', numOTexto(s.microciclo || ''), '', '', '', '']
      ];
      filasInfo.forEach(([k, l1, v1, l2, v2, l3, v3]) => {
        const r = r0 + k, zebra = k % 2 === 0 ? ZEBRA : BLANCO;
        estilo(r, ETQ, ETQ + 9, { fill: zebra });
        poner(r, ETQ, { v: l1, st: { bold: true, size: 12 } });
        fusion(r, ETQ, r, ETQ + 1, null);
        if (v1 !== '') poner(r, VAL, { v: v1, st: {} });
        fusion(r, VAL, r, VAL + 1, null);
        poner(r, ETQ2, { v: l2, st: { bold: true } });
        fusion(r, ETQ2, r, ETQ2 + 1, null);
        if (k === 2) poner(r, VAL2, { v: serialExcel(s.fecha), fecha: true, st: {} });
        else if (v2 !== '' && v2 !== undefined) poner(r, VAL2, { v: v2, st: {} });
        fusion(r, VAL2, r, VAL2 + 1, null);
        if (l3) poner(r, ETQ3, { v: l3, st: {} });
        fusion(r, ETQ3, r, ETQ3 + 1, null);
      });
      // Fila del microciclo: su valor queda en VAL (F9 / T9), que es donde lo lee el importador
      if (s.microciclo) poner(r0 + 6, VAL, { v: numOTexto(s.microciclo), st: {} });
      // La fila 2 lleva la fecha en VAL2 (J5), como la plantilla
      poner(r0 + 2, VAL2, { v: serialExcel(s.fecha), fecha: true, st: {} });
      // Título de la sesión en VAL2 de la fila 1 (J4): lo lee el importador como título
      poner(r0 + 1, VAL2, { v: s.titulo || 'Entrenamiento', st: {} });

      const { warm, principal } = filasDeSesion(s);
      // Barras de bloque (negro, texto blanco centrado) y cabeceras grises
      const ctr = { bold: true, color: BLANCO, fill: NEGRO, align: 'center' };
      if (warm.length) { fusion(r0 + 7, COL.warm + off, r0 + 7, COL.wint + off, ctr); poner(r0 + 7, COL.warm + off, { v: 'CALENTAMIENTO', st: ctr }); }
      if (principal.length) { fusion(r0 + 7, COL.code + off, r0 + 7, COL.prog + off, ctr); poner(r0 + 7, COL.code + off, { v: 'PARTE PRINCIPAL', st: ctr }); }
      const cab = { bold: true, fill: CAB };
      ['Ejercicio', 'Series', 'Reps', 'Intensidad'].forEach((t, i) => poner(r0 + 8, COL.warm + i + off, { v: t, st: cab }));
      estilo(r0 + 8, COL.warm + off, COL.prog + off, cab);
      ['Ejercicio', 'Series', 'Reps', 'Intensidad', 'RPE', 'RIR', 'Progresión'].forEach((t, i) => poner(r0 + 8, COL.ej + i + off, { v: t, st: cab }));
      estilo(r0 + 8, COL.code + off, COL.prog + off, cab);

      warm.forEach((x, i) => {
        const r = r0 + OFFS + i;
        if (x.cabecera) { fusion(r, COL.warm + off, r, COL.wint + off, { bold: true, color: ROJO, align: 'center', fill: BLANCO }); return poner(r, COL.warm + off, { v: x.cabecera, st: { bold: true, color: ROJO, align: 'center', fill: BLANCO } }); }
        const e = x.e, f = (r % 2 === 1) ? ZEBRA : BLANCO;
        estilo(r, COL.warm + off, COL.prog + off, { fill: f });
        poner(r, COL.warm + off, { v: e.ej, link: e.video || '', st: { color: e.video ? AZUL : NEGRO, fill: f } });
        poner(r, COL.wser + off, { v: numOTexto(e.ser), st: { fill: f } });
        poner(r, COL.wrep + off, { v: numOTexto(e.rep), st: { fill: f } });
        poner(r, COL.wint + off, { v: e.int, st: { fill: f } });
      });
      principal.forEach((x, i) => {
        const r = r0 + OFFS + i, e = x.e, f = (r % 2 === 1) ? ZEBRA : BLANCO;
        estilo(r, COL.code + off, COL.prog + off, { fill: f });
        poner(r, COL.code + off, { v: x.cod, st: { fill: f } });
        poner(r, COL.ej + off, { v: e.ej, link: e.video || '', st: { color: e.video ? AZUL : NEGRO, fill: f } });
        poner(r, COL.ser + off, { v: numOTexto(e.ser), st: { fill: f } });
        poner(r, COL.rep + off, { v: numOTexto(e.rep), st: { fill: f } });
        poner(r, COL.int + off, { v: e.int, st: { fill: f } });
        poner(r, COL.rpe + off, { v: e.rpe, st: { fill: f } });
        poner(r, COL.rir + off, { v: e.rir, st: { fill: f } });
        poner(r, COL.prog + off, { v: e.prog, st: { fill: f } });
      });
    }

    return { celdas: [...M.values()], merges, ultimaFila: r0 };
  }

  // Escritor con estilo (ExcelJS)
  async function escribirConEstilo(plan, atleta) {
    const wb = new window.ExcelJS.Workbook();
    const ws = wb.addWorksheet('Fuerza', { views: [{ showGridLines: false }] });
    Object.entries(ANCHO).forEach(([c, w]) => { ws.getColumn(Number(c)).width = w; });
    plan.celdas.forEach(c => {
      const cell = ws.getCell(c.r, c.c);
      if (c.v !== undefined && c.v !== '' && c.v !== null) {
        if (c.fecha) { cell.value = fechaDate(new Date(Math.round((c.v - 25569) * 86400000)).toISOString().slice(0, 10)); cell.numFmt = 'dd/mm/yyyy'; }
        else if (c.link) cell.value = { text: String(c.v), hyperlink: c.link };
        else cell.value = c.v;
      }
      const st = c.st || {};
      cell.font = { name: 'Verdana', size: st.size || 11, bold: !!st.bold, color: { argb: st.color || NEGRO }, underline: !!c.link };
      if (st.fill) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: st.fill } };
      if (st.align) cell.alignment = { horizontal: st.align, vertical: 'middle' };
    });
    plan.merges.forEach(m => ws.mergeCells(m.r1, m.c1, m.r2, m.c2));
    return wb.xlsx.writeBuffer();
  }

  // Escritor de respaldo (SheetJS, sin colores)
  function escribirSinEstilo(XLS, plan) {
    const ws = {};
    plan.celdas.forEach(c => {
      if (c.v === undefined || c.v === '' || c.v === null) return;
      const ref = colL(c.c) + c.r;
      let celda = typeof c.v === 'number' ? { t: 'n', v: c.v } : { t: 's', v: String(c.v) };
      if (c.fecha) celda = { t: 'n', v: c.v, z: 'dd/mm/yyyy' };
      if (c.link) celda.l = { Target: c.link };
      ws[ref] = celda;
    });
    ws['!merges'] = plan.merges.map(m => ({ s: { r: m.r1 - 1, c: m.c1 - 1 }, e: { r: m.r2 - 1, c: m.c2 - 1 } }));
    ws['!ref'] = XLS.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(plan.ultimaFila, BAND_HEAD), c: 27 } });
    const wb = XLS.utils.book_new();
    XLS.utils.book_append_sheet(wb, ws, 'Fuerza');
    return wb;
  }

  // Libro para leerlo con el importador (SheetJS): misma disposición, sin estilo
  function construirLibro(XLS, sesiones, atleta) {
    return escribirSinEstilo(XLS, planLibro(sesiones, atleta));
  }

  async function descargar(sesiones, atleta) {
    if (!(sesiones || []).some(s => (s.bloques || []).length)) throw new Error('No hay entrenamientos de fuerza para exportar.');
    const plan = planLibro(sesiones, atleta || '');
    const nombre = `Fuerza ${String(atleta || 'atleta').replace(/[^\p{L}\p{N} ._-]/gu, '').trim() || 'atleta'}.xlsx`;
    let blob;
    if (window.ExcelJS) {
      const buf = await escribirConEstilo(plan, atleta || '');
      blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    } else {
      if (typeof XLSX === 'undefined') throw new Error('No se ha cargado la librería de Excel. Revisa la conexión.');
      const wb = escribirSinEstilo(XLSX, plan);
      XLSX.writeFile(wb, nombre);
      return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = nombre;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  window.ATLExportarFuerza = { construirLibro, descargar, filasDeSesion, planLibro, escribirConEstilo };
})();
