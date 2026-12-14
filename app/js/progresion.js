/* =====================================================================
 * Alex Training Lab · PROGRESIÓN de fuerza
 * Motor de decisión (funciones puras, sin dependencias) + pestaña «Progresión» de la ficha.
 *
 * Escala interna: RPE. RIR = 10 − RPE. Si el entrenado reporta RIR, se convierte.
 * Tabla (RPE):
 *   < 5           → subir carga (si llegó al tope de repeticiones); si no, +2 repeticiones
 *   5 a < 7       → +2 repeticiones, misma carga
 *   7 a 7,5       → +1 repetición, misma carga
 *   > 7,5 a 8     → mantener carga y repeticiones
 *   > 8           → −2 repeticiones (sin bajar del mínimo); si ya está en el mínimo,
 *                   baja la carga un paso y vuelve al máximo de repeticiones
 * Si al sumar repeticiones se supera el tope del rango: sube carga y vuelve al mínimo.
 * Bloqueos (dolor, mareo) y semana de descarga anulan la progresión.
 * Se expone como window.ATLProgresion (y module.exports en Node).
 * ===================================================================== */
(function (global) {
  'use strict';

  const num = v => {
    if (v === null || v === undefined || v === '') return null;
    const n = parseFloat(String(v).replace(',', '.'));
    return Number.isFinite(n) ? n : null;
  };

  /** RPE efectivo de un registro: RPE directo o 10 − RIR. */
  function esfuerzoRPE(reg) {
    if (!reg) return null;
    const rpe = num(reg.rpe);
    if (rpe !== null) return rpe;
    const rir = num(reg.rir);
    return rir !== null ? 10 - rir : null;
  }

  /** Rango de repeticiones de un texto de plan: "8-10-12" → {min:8,max:12}; "8" → {min:8,max:8}. */
  function rangoReps(rep) {
    const t = String(rep ?? '').trim();
    if (!/^\d+(\s*[-–\/]\s*\d+)*(\s*por lado)?$/i.test(t)) return null;
    const nums = (t.match(/\d+/g) || []).map(Number);
    if (!nums.length) return null;
    return { min: Math.min(...nums), max: Math.max(...nums) };
  }

  /** Repeticiones realizadas: si el registro trae varias series («8/8/7»), la más baja. */
  function repsRealizadas(reg) {
    if (!reg || reg.reps === null || reg.reps === undefined || reg.reps === '') return null;
    const nums = (String(reg.reps).match(/\d+(?:[.,]\d+)?/g) || []).map(x => parseFloat(x.replace(',', '.')));
    return nums.length ? Math.min(...nums) : null;
  }

  /** ¿Es un bloque de parte principal? Solo ahí se progresa (el calentamiento y la movilidad no). */
  const esPrincipal = nombre => /^\s*parte principal/i.test(String(nombre ?? ''));

  /** Carga en kg de un texto de intensidad («20 kg», «10kg · RIR 2», «17,5+17,5kg» por mano). null si no hay cifra en kg. */
  function kgDeInt(int) {
    const m = String(int ?? '').match(/(\d+(?:[.,]\d+)?)(?:\s*\+\s*\d+(?:[.,]\d+)?)?\s*kg/i);
    return m ? parseFloat(m[1].replace(',', '.')) : null;
  }

  /** Reescribe el texto de intensidad con la nueva carga, conservando el resto. */
  function ajustarInt(int, kg) {
    if (kg === null || kg === undefined) return int ?? '';
    const txt = String(int ?? '');
    const carga = /\d+(?:[.,]\d+)?(\s*\+\s*\d+(?:[.,]\d+)?)?\s*kg/i;
    if (carga.test(txt)) {
      // «17,5+17,5kg» (una mancuerna por mano) se reescribe igual para las dos manos
      return txt.replace(carga, m => (/\+/.test(m) ? `${kg}+${kg} kg` : `${kg} kg`));
    }
    return txt ? `${kg} kg · ${txt}` : `${kg} kg`;
  }

  const redondeo = (kg, paso) => Math.round(kg / paso) * paso;

  /**
   * Decide la progresión de un ejercicio para su próxima aparición.
   * o: {rpe, reps, rango:{min,max}, kg, paso, descarga, bloqueo}
   * Devuelve {accion, repsNuevas, kgNuevos, motivo}.
   */
  function decidir(o) {
    const { rpe = null, reps = null, rango = null, kg = null, paso = 2.5, descarga = false, bloqueo = null } = o || {};
    const base = { accion: 'sin_cambio', repsNuevas: reps, kgNuevos: kg, motivo: '' };
    if (bloqueo) return { ...base, accion: 'bloqueado', motivo: `Sin progresar: ${bloqueo}` };
    if (descarga) return { ...base, accion: 'descarga', motivo: 'Semana de descarga: se mantiene el plan' };
    if (rpe === null || reps === null || !rango) return { ...base, accion: 'sin_datos', motivo: 'Faltan RPE/RIR o repeticiones' };

    const { min, max } = rango;
    const sumarReps = (n, motivo) => {
      const r = reps + n;
      if (r <= max) return { accion: 'subir_reps', repsNuevas: r, kgNuevos: kg, motivo };
      if (kg === null) return { accion: 'subir_reps', repsNuevas: max, kgNuevos: null, motivo: 'Tope de repeticiones; sin carga registrada, se queda en el máximo' };
      return { accion: 'subir_carga', repsNuevas: min, kgNuevos: redondeo(kg + paso, paso), motivo: 'Ha superado el tope: sube carga y vuelve al mínimo de repeticiones' };
    };

    if (rpe < 5) {
      if (kg !== null && reps >= max) return { accion: 'subir_carga', repsNuevas: min, kgNuevos: redondeo(kg + paso, paso), motivo: 'RPE < 5 y tope alcanzado: sube carga' };
      return sumarReps(2, 'RPE < 5: +2 repeticiones hasta el tope antes de subir carga');
    }
    if (rpe < 7) return sumarReps(2, 'RPE 5 a 6,9: +2 repeticiones, misma carga');
    if (rpe < 7.5) return sumarReps(1, 'RPE 7 a menos de 7,5: +1 repetición, misma carga');
    if (rpe <= 8) return { accion: 'mantener', repsNuevas: reps, kgNuevos: kg, motivo: 'RPE 7,5 a 8: mantener carga y repeticiones' };
    if (reps > min) return { accion: 'bajar_reps', repsNuevas: Math.max(min, reps - 2), kgNuevos: kg, motivo: 'RPE > 8: baja 2 repeticiones y mantén la carga' };
    if (kg === null) return { ...base, accion: 'sin_datos', motivo: 'RPE > 8 en el mínimo de repeticiones y sin carga registrada: revisa a mano' };
    const nueva = redondeo(kg - paso, paso);
    if (nueva <= 0 || nueva >= kg) return { ...base, accion: 'sin_cambio', motivo: 'RPE > 8 en el mínimo de repeticiones: no hay carga inferior que proponer' };
    return { accion: 'bajar_carga', repsNuevas: max, kgNuevos: nueva, motivo: 'RPE > 8 en el mínimo de repeticiones: baja la carga un paso y vuelve al máximo de repeticiones' };
  }

  /**
   * Última vez que se hizo un ejercicio (por nombre), a partir de sesiones con bloques y registro.
   * sesiones: [{fecha, bloques:[{ejercicios:[{ej}]}], registro:{'bi-ei':{reps,kg,rir,rpe}}}]
   * normNombre: función que devuelve el nombre normalizado del ejercicio (ej. normEj(e).ej)
   */
  function ultimaVez(sesiones, nombre, normNombre) {
    const clave = s => String(s || '').trim().toLowerCase();
    const objetivo = clave(nombre);
    const orden = [...(sesiones || [])].sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
    for (const s of orden) {
      const reg = s.registro || {};
      let encontrado = null;
      (s.bloques || []).forEach((b, bi) => (b.ejercicios || []).forEach((ex, ei) => {
        if (encontrado || !esPrincipal(b.nombre)) return;
        const n = normNombre ? normNombre(ex).ej : ex.ej;
        if (clave(n) !== objetivo) return;
        const r = reg[`${bi}-${ei}`];
        const hay = r && Object.entries(r).some(([f, v]) => f !== 'estado' && v !== '' && v != null);
        if (hay) encontrado = { fecha: s.fecha, reps: repsRealizadas(r), kg: num(r.kg), rpe: esfuerzoRPE(r), ex };
      }));
      if (encontrado) return encontrado;
    }
    return null;
  }

  /**
   * Esquema de repeticiones del método BCP («8-10-12», «6-7-8», «5-4-3»…), columna «Progresión» de la plantilla.
   * Devuelve la lista en orden de sesiones, o null si el texto no es un esquema de al menos dos cifras.
   */
  function esquemaReps(prog) {
    const t = String(prog ?? '').trim();
    if (!/^\d+(\s*[-–\/]\s*\d+)+$/.test(t)) return null;
    const lista = (t.match(/\d+/g) || []).map(Number);
    return lista.length >= 2 ? lista : null;
  }

  /**
   * Progresión por esquema (método BCP, modelos de progresión de cargas):
   * - Dentro de un ciclo la carga no cambia y las repeticiones siguen la lista (8 → 10 → 12).
   * - Si el esquema es ascendente, al terminar el ciclo vuelve a la primera cifra y sube la carga un paso.
   * - Si el esquema es descendente (5 → 4 → 3), cada sesión baja las repeticiones y sube la carga un paso;
   *   al reiniciar el ciclo vuelve a la primera cifra con la carga un paso por debajo (como en el ejemplo
   *   del PDF: 50, 52,5, 55, 52,5, 55, 57,5 kg).
   * Solo avanza si cumplió las repeticiones prescritas; si no, repite la misma sesión.
   * o: {lista, reps (realizadas), prescritas (de la sesión hecha), kg, paso}
   */
  function decidirEsquema(o) {
    const { lista, reps = null, prescritas = null, kg = null, paso = 2.5 } = o || {};
    const base = { accion: 'sin_cambio', repsNuevas: reps, kgNuevos: kg, motivo: '' };
    if (reps === null || prescritas === null) return { ...base, accion: 'sin_datos', motivo: 'Faltan repeticiones realizadas o prescritas' };
    if (reps < prescritas) return { accion: 'mantener', repsNuevas: prescritas, kgNuevos: kg, motivo: 'No llegó a las repeticiones prescritas: repite la misma carga y repeticiones' };

    const idx = lista.indexOf(prescritas);
    if (idx === -1) return { ...base, accion: 'sin_datos', motivo: `Las repeticiones prescritas (${prescritas}) no están en el esquema ${lista.join('-')}` };

    const descendente = lista[0] > lista[lista.length - 1];
    const siguiente = (idx + 1) % lista.length;
    const reinicia = idx + 1 >= lista.length;
    const repsNuevas = lista[siguiente];

    if (kg === null) return { accion: 'sin_datos', repsNuevas, kgNuevos: null, motivo: 'Sin carga registrada: no se puede calcular el paso de carga' };

    if (!descendente) {
      if (!reinicia) return { accion: 'subir_reps', repsNuevas, kgNuevos: kg, motivo: `Esquema ${lista.join('-')}: misma carga, siguiente cifra de repeticiones` };
      return { accion: 'subir_carga', repsNuevas, kgNuevos: redondeo(kg + paso, paso), motivo: `Fin de ciclo del esquema ${lista.join('-')}: sube carga un paso y vuelve a ${repsNuevas} repeticiones` };
    }
    if (!reinicia) return { accion: 'subir_carga', repsNuevas, kgNuevos: redondeo(kg + paso, paso), motivo: `Esquema ${lista.join('-')}: menos repeticiones y carga un paso más` };
    const bajada = redondeo(kg - paso, paso);
    if (bajada <= 0) return { ...base, accion: 'sin_datos', motivo: 'Reinicio de ciclo con carga no válida: revisa a mano' };
    return { accion: 'subir_carga', repsNuevas, kgNuevos: bajada, motivo: `Reinicio del ciclo ${lista.join('-')}: vuelve a ${repsNuevas} repeticiones con un paso menos de carga` };
  }

  /**
   * Microciclos de un entrenado: cada entrenamiento del plan se hace una vez por microciclo (en el orden en que se marcan hechas).
   * Se recorren las sesiones en orden de fecha y se agrupan: un microciclo termina cuando aparece
   * un entrenamiento que ya estaba en él (ese repetido abre el siguiente).
   * Devuelve cuántos microciclos hay hasta la última sesión.
   * sesiones: [{hecha_at, titulo}]
   */
  /** Fecha de sesión a «AAAA-MM-DD». Acepta ISO o «DD/MM/AAAA» (formato al mover una sesión). null si no se entiende. */
  function fechaIso(f) {
    const t = String(f ?? '').trim();
    let m = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return `${m[1]}-${m[2]}-${m[3]}`;
    m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : null;
  }

  /**
   * Microciclo de cada sesión hecha: cada entrenamiento tiene su propio contador, en orden de marcado.
   * La 1.ª vez que se hace es microciclo 1, la 2.ª vez microciclo 2, etc.
   * Devuelve [{s, n}] en orden de marcado.
   */
  /**
   * Identidad de un entrenamiento: sus ejercicios de parte principal (sin calentamiento), normalizados y ordenados.
   * Mismos ejercicios = mismo entrenamiento, aunque el título cambie o la carga sea otra.
   * Si la sesión no tiene ejercicios de parte principal, se usa el título (sin el sufijo de fecha del import).
   */
  function firmaEntreno(s) {
    const norm = t => String(t ?? '').replace(/\s*·\s*\d{1,2}\/\d{1,2}\/\d{2,4}\s*$/, '').trim().toLowerCase();
    const ejs = [];
    (s.bloques || []).forEach(b => {
      if (!esPrincipal(b && b.nombre)) return;
      (b.ejercicios || []).forEach(e => { const n = String(e && e.ej || '').trim().toLowerCase().replace(/\s+/g, ' '); if (n) ejs.push(n); });
    });
    return ejs.length ? 'ej:' + [...new Set(ejs)].sort().join('|') : 'tit:' + norm(s.titulo);
  }

  function microciclosPorSesion(sesiones) {
    const hechas = (sesiones || [])
      .filter(s => s && s.hecha_at)
      .sort((a, b) => String(a.hecha_at).localeCompare(String(b.hecha_at)));
    const cuenta = new Map();
    return hechas.map(s => {
      const t = firmaEntreno(s);
      const n = (cuenta.get(t) || 0) + 1;
      cuenta.set(t, n);
      return { s, n };
    });
  }

  /** Microciclos vividos: el número más alto que ha alcanzado algún entrenamiento. */
  function contarMicrociclos(sesiones) {
    return { microciclos: microciclosPorSesion(sesiones).reduce((m, x) => Math.max(m, x.n), 0) };
  }

  /**
   * Propuesta para la próxima aparición de un ejercicio de parte principal.
   * Orden: bloqueo, descarga; atleta avanzado → reglas de RPE (tabla de decidir) con el rango del esquema;
   * si no es avanzado y hay esquema (8-10-12…) → esquema; si no, reglas de RPE de siempre.
   * El esquema y las reglas de RPE son constantes durante todos los microciclos hasta un cambio de planificación.
   * o: {prog, rep, kg, reps, rpe, paso, descarga, bloqueo, avanzado, rpeObjetivo}
   */
  function proponer(o) {
    const { prog = null, rep = null, kg = null, reps = null, rpe = null, paso = 2.5, descarga = false, bloqueo = null, avanzado = false, rpeObjetivo = null } = o || {};
    if (bloqueo) return { accion: 'bloqueado', repsNuevas: reps, kgNuevos: kg, motivo: `Sin progresar: ${bloqueo}` };
    if (descarga) return { accion: 'descarga', repsNuevas: reps, kgNuevos: kg, motivo: 'Semana de descarga: se mantiene el plan' };
    const lista = esquemaReps(prog);
    const sufijo = avanzado && rpeObjetivo !== null ? ` · Objetivo de la planificación: RPE ${rpeObjetivo}` : '';
    if (avanzado) {
      const rango = lista ? { min: Math.min(...lista), max: Math.max(...lista) } : rangoReps(rep);
      const d = decidir({ rpe, reps: repsRealizadas({ reps }), rango, kg, paso, descarga, bloqueo });
      return { ...d, motivo: d.motivo + sufijo };
    }
    if (lista) {
      const rango = rangoReps(rep);
      return decidirEsquema({ lista, reps: repsRealizadas({ reps }), prescritas: rango ? rango.min : null, kg, paso });
    }
    return decidir({ rpe, reps: repsRealizadas({ reps }), rango: rangoReps(rep), kg, paso, descarga, bloqueo });
  }

  const API = { firmaEntreno, esfuerzoRPE, rangoReps, repsRealizadas, kgDeInt, ajustarInt, decidir, esquemaReps, decidirEsquema, contarMicrociclos, microciclosPorSesion, fechaIso, proponer, ultimaVez, esPrincipal };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  global.ATLProgresion = API;
})(typeof window !== 'undefined' ? window : globalThis);
