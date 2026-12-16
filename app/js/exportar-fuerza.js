/* =====================================================================
 * Exportar entrenamientos de fuerza a Excel con el modelo de ficha de
 * Alex: dos días por banda (izquierda y derecha) con su estilo.
 * Calentamiento: secciones con recuadro de 7 filas fijas (MOVILIDAD,
 * ESTABILIDAD…). Parte principal: bloque propio a la derecha del
 * calentamiento, con su cabecera y sus códigos (A1, A2, B1…).
 * Disposición de la segunda banda del modelo: panel de sesión encima de la
 * parte principal, que empieza a la altura de la tercera sección del calentamiento.
 * Uso: await ATLExportarFuerza.descargar(sesiones, nombreAtleta)
 *   Con ExcelJS: estilo completo. Sin ExcelJS: SheetJS, sin colores.
 * ===================================================================== */
(function () {
  const RIGHT = 14;        // B→P, F→T…: el lado derecho de la banda
  const OFFS = 9;          // el primer ejercicio va en la fila r0+9
  const BAND_HEAD = 3;     // la primera banda empieza en la fila 3
  const SLOT_MIN = 7;      // filas mínimas por sección de calentamiento (como el modelo)
  // Columnas del lado izquierdo (B=2 …). El derecho suma RIGHT.
  const COL = { warm: 2, wser: 3, wrep: 4, wint: 5, code: 6, ej: 7, ser: 8, rep: 9, int: 10, rpe: 11, rir: 12, prog: 13 };

  // Colores y fuente del modelo de ficha
  const NEGRO = 'FF000000', BLANCO = 'FFFFFFFF', ZEBRA = 'FFF3F3F3', CAB = 'FFBDBDBD', AZUL = 'FF1155CC', ROJO = 'FFDF3160';
  const ANCHO = { 1: 5.1, 2: 39.9, 3: 6.9, 4: 12.6, 5: 18.4, 6: 5.1, 7: 37.6, 8: 8.1, 9: 10.4, 10: 16.1, 11: 10, 12: 10, 13: 14,
    16: 37.4, 17: 6.4, 18: 10, 19: 14, 20: 5.1, 21: 24.4, 22: 8.4, 23: 10, 24: 16.1, 25: 10, 26: 10, 27: 14 };

  const colL = n => { let s = ''; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
  const esPrincipal = b => /^(parte )?principal/i.test(String(b.nombre || ''));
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

  // Secciones de calentamiento (sin parte principal) y ejercicios de la parte principal
  function filasDeSesion(sesion) {
    const bloques = Array.isArray(sesion.bloques) ? sesion.bloques : [];
    const secciones = bloques.filter(b => !esPrincipal(b) && (b.ejercicios || []).length)
      .map(b => ({ nombre: String(b.nombre || '').toUpperCase(), items: b.ejercicios }));
    const principal = [];
    bloques.filter(esPrincipal).forEach(b => (b.ejercicios || []).forEach((e, i) => {
      const cod = e.cod || `A${i + 1}.`;
      // Como el modelo: una fila en blanco cuando cambia la letra del grupo (A → B → C…)
      const letra = String(cod).charAt(0);
      if (principal.length && principal[principal.length - 1].letra !== letra) principal.push({ e: null });
      principal.push({ e, cod, letra });
    }));
    const filasWarm = secciones.reduce((a, sec) => a + 1 + Math.max(SLOT_MIN, sec.items.length), 0);
    return { secciones, principal, filas: Math.max(filasWarm, 18 + principal.length) };
  }

  // Plan de celdas con su estilo, fusiones y recuadros
  function planLibro(sesiones, atleta) {
    const M = new Map(), merges = [], cajas = [];
    const at = (r, c) => { const k = r + ':' + c; if (!M.has(k)) M.set(k, { r, c }); return M.get(k); };
    const poner = (r, c, datos) => Object.assign(at(r, c), datos);
    const estilo = (r, c1, c2, st) => { for (let c = c1; c <= c2; c++) { const celda = at(r, c); celda.st = Object.assign({}, celda.st || {}, st); } };
    const fusion = (r1, c1, r2, c2, st) => { merges.push({ r1, c1, r2, c2 }); if (st) estilo(r1, c1, c2, st); };
    const franja = r => (r % 2 === 1 ? ZEBRA : BLANCO);

    const ordenadas = (sesiones || []).filter(s => s && (s.bloques || []).length)
      .map(s => ({ ...s, fecha: isoDe(s.fecha) })).filter(s => s.fecha)
      .sort((a, b) => a.fecha.localeCompare(b.fecha));

    function escribirLado(r0, off, s) {
      const ETQ = 4 + off, ETQ2 = 8 + off, ETQ3 = 12 + off, VAL = 6 + off, VAL2 = 10 + off;

      // Nombre del atleta: como el modelo, solo la etiqueta arriba; el valor va en el panel (fila r0+18)
      poner(r0, ETQ, { v: 'NOMBRE:', st: { bold: true } });

      // Ficha de la izquierda: solo las etiquetas (como el modelo); los valores van en el panel de la parte principal
      const etiquetas = ['Objetivo general:', 'Modelo de progresión:', 'Fase:', 'Duración bloque:', 'Orientación bloque:', 'Microciclo:'];
      etiquetas.forEach((t, i) => {
        const r = r0 + 1 + i, f = franja(r);
        estilo(r, ETQ, ETQ + 1, { fill: f });
        poner(r, ETQ, { v: t, st: { bold: true, size: 12, fill: f } });
        fusion(r, ETQ, r, ETQ + 1);
      });

      // Panel de la parte principal (filas r0+18 … r0+24, como el modelo): datos de la ficha a la izquierda,
      // y a la derecha Sesión, Fecha, Dosificación, RPE SESIÓN y Notas, con Metas 1/2/3 al final
      // Filas r0+18 … r0+24: nombre, Objetivo, Modelo, Fase, Duración, Orientación y Microciclo (como el modelo)
      const valoresFicha = [atleta || '', '', '', '', '', '', numOTexto(s.microciclo || '')];
      valoresFicha.forEach((v, i) => {
        const r = r0 + 18 + i, f = franja(r);
        estilo(r, VAL, VAL + 1, { fill: f });
        if (v !== '') poner(r, VAL, { v, st: { fill: f, bold: i === 0 } });
        fusion(r, VAL, r, VAL + 1);
      });
      const sesionFila = [
        ['Sesión:', s.titulo || 'Entrenamiento', ETQ2, VAL2],
        ['Fecha:', serialExcel(s.fecha), ETQ2, VAL2],
        ['Dosificación:', null, ETQ2, VAL2],
        ['RPE SESIÓN', null, ETQ2, VAL2],
        ['Notas:', null, ETQ2, VAL2]
      ];
      sesionFila.forEach(([l, v], i) => {
        const r = r0 + 19 + i, f = franja(r);
        estilo(r, ETQ2, VAL2 + 1, { fill: f });
        poner(r, ETQ2, { v: l, st: { bold: true, fill: f } });
        fusion(r, ETQ2, r, ETQ2 + 1);
        if (v !== null && v !== '') poner(r, VAL2, l === 'Fecha:' ? { v, fecha: true, st: { fill: f } } : { v, st: { fill: f } });
        fusion(r, VAL2, r, VAL2 + 1);
      });
      ['Metas:', '1: ', '2: ', '3: '].forEach((t, i) => {
        const r = r0 + 19 + i, f = franja(r);
        estilo(r, ETQ3, ETQ3 + 1, { fill: f });
        poner(r, ETQ3, { v: t, st: { bold: true, fill: f } });
        fusion(r, ETQ3, r, ETQ3 + 1);
      });

      const { secciones, principal } = filasDeSesion(s);
      // Barras de bloque (negro, texto blanco centrado) y cabeceras grises
      const barra = { bold: true, color: BLANCO, fill: NEGRO, align: 'center' };
      if (secciones.length) { fusion(r0 + 7, COL.warm + off, r0 + 7, COL.wint + off, barra); poner(r0 + 7, COL.warm + off, { v: 'CALENTAMIENTO', st: barra }); }
      const cab = { bold: true, fill: CAB };
      estilo(r0 + 8, COL.warm + off, COL.wint + off, cab);
      ['Ejercicio', 'Series', 'Reps', 'Intensidad'].forEach((t, i) => poner(r0 + 8, COL.warm + i + off, { v: t, st: cab }));

      // Calentamiento: una sección por bloque, con su cabecera y 7 filas como mínimo
      let cur = r0 + OFFS;
      secciones.forEach(sec => {
        const top = cur, fin = top + Math.max(SLOT_MIN, sec.items.length);
        fusion(top, COL.warm + off, top, COL.wint + off, { bold: true, color: ROJO, align: 'center', fill: BLANCO });
        poner(top, COL.warm + off, { v: sec.nombre, st: { bold: true, color: ROJO, align: 'center', fill: BLANCO } });
        for (let r = top + 1; r <= fin; r++) {
          const f = franja(r), e = sec.items[r - top - 1];
          estilo(r, COL.warm + off, COL.wint + off, { fill: f });
          if (e) {
            poner(r, COL.warm + off, { v: e.ej, link: e.video || '', st: { color: e.video ? AZUL : NEGRO, fill: f } });
            poner(r, COL.wser + off, { v: numOTexto(e.ser), st: { fill: f } });
            poner(r, COL.wrep + off, { v: numOTexto(e.rep), st: { fill: f } });
            poner(r, COL.wint + off, { v: e.int, st: { fill: f } });
          }
        }
        cajas.push({ r1: top, c1: COL.warm + off, r2: fin, c2: COL.wint + off });
        cur = fin + 1;
      });

      // Parte principal: barra y cabecera a la altura de la tercera sección (r0+25 / r0+26), filas desde r0+27
      if (principal.length) {
        fusion(r0 + 25, COL.code + off, r0 + 25, COL.prog + off, barra);
        poner(r0 + 25, COL.code + off, { v: 'PARTE PRINCIPAL', st: barra });
        estilo(r0 + 26, COL.code + off, COL.prog + off, cab);
        ['Ejercicio', 'Series', 'Reps', 'Intensidad', 'RPE', 'RIR', 'Progresión'].forEach((t, i) => poner(r0 + 26, COL.ej + i + off, { v: t, st: cab }));
      }
      principal.forEach((x, i) => {
        if (!x.e) return; // fila en blanco entre grupos
        const r = r0 + 27 + i, e = x.e, f = franja(r);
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
      if (principal.length) cajas.push({ r1: r0 + 27, c1: COL.code + off, r2: r0 + 26 + principal.length, c2: COL.prog + off });
    }

    let r0 = BAND_HEAD;
    for (let i = 0; i < ordenadas.length; i += 2) {
      const izq = ordenadas[i], der = ordenadas[i + 1];
      const nIzq = filasDeSesion(izq).filas, nDer = der ? filasDeSesion(der).filas : 0;
      escribirLado(r0, 0, izq);
      if (der) escribirLado(r0, RIGHT, der);
      r0 += OFFS + Math.max(nIzq, nDer) + 2;
    }
    return { celdas: [...M.values()], merges, cajas, ultimaFila: r0 };
  }

  // Escritor con estilo (ExcelJS)
  async function escribirConEstilo(plan) {
    const wb = new window.ExcelJS.Workbook();
    const ws = wb.addWorksheet('Fuerza', { views: [{ showGridLines: false }] });
    Object.entries(ANCHO).forEach(([c, w]) => { ws.getColumn(Number(c)).width = w; });
    ws.pageSetup = { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
    plan.celdas.forEach(c => {
      const cell = ws.getCell(c.r, c.c);
      if (c.v !== undefined && c.v !== '' && c.v !== null) {
        if (c.fecha) { cell.value = c.v; cell.numFmt = 'dd/mm/yyyy'; }
        else if (c.link) cell.value = { text: String(c.v), hyperlink: c.link };
        else cell.value = c.v;
      }
      const st = c.st || {};
      cell.font = { name: 'Verdana', size: st.size || 11, bold: !!st.bold, color: { argb: st.color || NEGRO }, underline: !!c.link };
      if (st.fill) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: st.fill } };
      if (st.align) cell.alignment = { horizontal: st.align, vertical: 'middle' };
    });
    plan.merges.forEach(m => ws.mergeCells(m.r1, m.c1, m.r2, m.c2));
    // Recuadros de las secciones de calentamiento y de la parte principal
    plan.cajas.forEach(b => {
      for (let r = b.r1; r <= b.r2; r++) for (let c = b.c1; c <= b.c2; c++) {
        const bd = {};
        if (r === b.r1) bd.top = { style: 'medium' };
        if (r === b.r2) bd.bottom = { style: 'medium' };
        if (c === b.c1) bd.left = { style: 'medium' };
        if (c === b.c2) bd.right = { style: 'medium' };
        const cell = ws.getCell(r, c);
        cell.border = Object.assign({}, cell.border || {}, bd);
      }
    });
    return wb.xlsx.writeBuffer();
  }

  // Escritor de respaldo (SheetJS, sin colores ni recuadros)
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
  function construirLibro(XLS, sesiones) {
    return escribirSinEstilo(XLS, planLibro(sesiones));
  }

  async function descargar(sesiones, atleta) {
    if (!(sesiones || []).some(s => (s.bloques || []).length)) throw new Error('No hay entrenamientos de fuerza para exportar.');
    const plan = planLibro(sesiones, atleta || '');
    const nombre = `Fuerza ${String(atleta || 'atleta').replace(/[^\p{L}\p{N} ._-]/gu, '').trim() || 'atleta'}.xlsx`;
    if (window.ExcelJS) {
      const buf = await escribirConEstilo(plan);
      const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = nombre;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
      return;
    }
    if (typeof XLSX === 'undefined') throw new Error('No se ha cargado la librería de Excel. Revisa la conexión.');
    XLSX.writeFile(escribirSinEstilo(XLSX, plan), nombre);
  }

  window.ATLExportarFuerza = { construirLibro, descargar, filasDeSesion, planLibro, escribirConEstilo };
})();
