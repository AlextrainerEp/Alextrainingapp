/* =====================================================================
 * Exportar entrenamientos de fuerza a Excel con la disposición de la
 * plantilla de Alex (dos días por banda: izquierda y derecha).
 * El importador (leerPlantilla, parte-02.js) lee este mismo formato, así
 * que lo exportado se puede volver a importar.
 * Uso: ATLExportarFuerza.descargar(sesiones, nombreAtleta)
 * ===================================================================== */
(function () {
  const RIGHT = 14;          // desplazamiento de columnas del lado derecho (B→P, F→T…)
  const COL = { warm: 2, wser: 3, wrep: 4, wint: 5, code: 6, ej: 7, ser: 8, rep: 9, int: 10, rpe: 11, rir: 12, prog: 13, dia: 10, micro: 6 };
  const BAND_HEAD = 3;       // la banda empieza en la fila 3, como en la plantilla
  const OFFS = 9;            // el primer ejercicio va en la fila r0+9

  const enc = (r, c) => XLSX_ref.utils.encode_cell({ r: r - 1, c: c - 1 });
  let XLSX_ref = null;

  function esPrincipal(b) { return /^parte principal/i.test(String(b.nombre || '')); }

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
      const letra = String(b.letra || '') || 'A';
      principal.push({ e, cod: e.cod || `${letra}${i + 1}.` });
    }));
    return { warm, principal, filas: Math.max(warm.length, principal.length) };
  }

  // extra.fecha: el valor es un número de serie de Excel con formato de fecha
  // extra.link: la celda lleva un hipervínculo (vídeo del ejercicio)
  function escribir(ws, r, c, valor, extra) {
    if (valor === undefined || valor === null || valor === '') return;
    let celda = typeof valor === 'number' ? { t: 'n', v: valor } : { t: 's', v: String(valor) };
    if (extra && extra.fecha) celda = { t: 'n', v: valor, z: 'dd/mm/yyyy' };
    if (extra && extra.link) celda.l = { Target: extra.link };
    ws[enc(r, c)] = celda;
  }
  const numOTexto = v => { const x = String(v ?? '').trim(); return x !== '' && /^-?\d+([.,]\d+)?$/.test(x) ? Number(x.replace(',', '.')) : x; };
  const serialExcel = iso => { const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number); return (Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 86400000; };

  // Escribe un día en un lado de la banda (off = 0 izquierda, RIGHT derecha)
  // Columnas de etiqueta (D, H, L) y de valor (F, J) de un lado; el derecho suma RIGHT
  function escribirDia(ws, r0, off, sesion, atleta) {
    const ETQ = 4 + off, ETQ2 = 8 + off, ETQ3 = 12 + off;   // D, H, L
    const VAL = 6 + off, VAL2 = 10 + off;                   // F, J
    escribir(ws, r0, ETQ, 'NOMBRE:');                       // D3 / R3
    escribir(ws, r0, VAL, atleta);                          // F3 / T3
    escribir(ws, r0 + 1, ETQ, 'Objetivo general:');
    escribir(ws, r0 + 1, ETQ2, 'Sesión:');
    escribir(ws, r0 + 1, VAL2, sesion.titulo || 'Entrenamiento');   // J4: el importador lo lee como título
    escribir(ws, r0 + 1, ETQ3, 'Metas:');
    escribir(ws, r0 + 2, ETQ, 'Modelo de progresión:');
    escribir(ws, r0 + 2, ETQ2, 'Fecha:');
    escribir(ws, r0 + 2, VAL2, serialExcel(sesion.fecha), { fecha: true });   // J5
    escribir(ws, r0 + 2, ETQ3, '1: ');
    escribir(ws, r0 + 3, ETQ, 'Fase:');
    escribir(ws, r0 + 3, ETQ2, 'Dosificación:');
    escribir(ws, r0 + 3, ETQ3, '2: ');
    escribir(ws, r0 + 4, ETQ, 'Duración bloque:');
    escribir(ws, r0 + 4, ETQ2, 'RPE SESIÓN');
    escribir(ws, r0 + 4, ETQ3, '3: ');
    escribir(ws, r0 + 5, ETQ, 'Orientación bloque:');
    escribir(ws, r0 + 5, ETQ2, 'Notas:');
    escribir(ws, r0 + 6, ETQ, 'Microciclo:');
    escribir(ws, r0 + 6, VAL, numOTexto(sesion.microciclo || ''));   // F9 / T9: el importador lo lee aquí

    const { warm, principal } = filasDeSesion(sesion);
    // Títulos de bloque (fila r0+7) y cabeceras de columnas (fila r0+8)
    if (warm.length) escribir(ws, r0 + 7, COL.warm + off, 'CALENTAMIENTO');
    if (principal.length) escribir(ws, r0 + 7, COL.code + off, 'PARTE PRINCIPAL');
    ['Ejercicio', 'Series', 'Reps', 'Intensidad'].forEach((t, i) => escribir(ws, r0 + 8, COL.warm + i + off, t));
    ['Ejercicio', 'Series', 'Reps', 'Intensidad', 'RPE', 'RIR', 'Progresión'].forEach((t, i) => escribir(ws, r0 + 8, COL.ej + i + off, t));

    warm.forEach((x, i) => {
      const r = r0 + OFFS + i;
      if (x.cabecera) return escribir(ws, r, COL.warm + off, x.cabecera);
      const e = x.e;
      escribir(ws, r, COL.warm + off, e.ej, { link: e.video || '' });
      escribir(ws, r, COL.wser + off, numOTexto(e.ser));
      escribir(ws, r, COL.wrep + off, numOTexto(e.rep));
      escribir(ws, r, COL.wint + off, e.int);
    });
    principal.forEach((x, i) => {
      const r = r0 + OFFS + i, e = x.e;
      escribir(ws, r, COL.code + off, x.cod);
      escribir(ws, r, COL.ej + off, e.ej, { link: e.video || '' });
      escribir(ws, r, COL.ser + off, numOTexto(e.ser));
      escribir(ws, r, COL.rep + off, numOTexto(e.rep));
      escribir(ws, r, COL.int + off, e.int);
      escribir(ws, r, COL.rpe + off, e.rpe);
      escribir(ws, r, COL.rir + off, e.rir);
      escribir(ws, r, COL.prog + off, e.prog);
    });
  }

  // Libro con una banda por cada dos sesiones (izquierda y derecha), en orden de fecha
  function construirLibro(XLS, sesiones, atleta) {
    XLSX_ref = XLS;
    const ordenadas = (sesiones || []).filter(s => s && s.fecha && (s.bloques || []).length)
      .slice().sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
    const ws = {};
    let r0 = BAND_HEAD, maxCol = 1;
    for (let i = 0; i < ordenadas.length; i += 2) {
      const izq = ordenadas[i], der = ordenadas[i + 1];
      const nIzq = filasDeSesion(izq).filas, nDer = der ? filasDeSesion(der).filas : 0;
      escribirDia(ws, r0, 0, izq, atleta);
      if (der) escribirDia(ws, r0, RIGHT, der, atleta);
      r0 += OFFS + Math.max(nIzq, nDer) + 2;
      maxCol = RIGHT + COL.prog;
    }
    const ultima = r0 - 1;
    ws['!ref'] = XLSX_ref.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(ultima, BAND_HEAD), c: maxCol } });
    ws['!cols'] = Array.from({ length: maxCol + 1 }, (_, c) => ({ wch: [1, 3, 8, 8, 12, 10, 28, 8, 8, 14, 6, 6, 12][c] || 12 }));
    const wb = XLSX_ref.utils.book_new();
    XLSX_ref.utils.book_append_sheet(wb, ws, 'Fuerza');
    return wb;
  }

  function descargar(sesiones, atleta) {
    if (typeof XLSX === 'undefined') throw new Error('No se ha cargado la librería de Excel. Revisa la conexión.');
    if (!(sesiones || []).some(s => (s.bloques || []).length)) throw new Error('No hay entrenamientos de fuerza para exportar.');
    const wb = construirLibro(XLSX, sesiones, atleta || '');
    const nombre = `Fuerza ${String(atleta || 'atleta').replace(/[^\p{L}\p{N} ._-]/gu, '').trim() || 'atleta'}.xlsx`;
    XLSX.writeFile(wb, nombre);
  }

  window.ATLExportarFuerza = { construirLibro, descargar, filasDeSesion };
})();
