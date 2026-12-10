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

  const API = { esfuerzoRPE, rangoReps, repsRealizadas, kgDeInt, ajustarInt, decidir, ultimaVez, esPrincipal };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  global.ATLProgresion = API;
})(typeof window !== 'undefined' ? window : globalThis);
