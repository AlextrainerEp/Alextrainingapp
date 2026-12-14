// Pruebas del motor de progresión de fuerza. Ejecutar con: node test/progresion_test.js
const assert = require('assert');
const P = require('../app/js/progresion.js');

let ok = 0;
const t = (nombre, fn) => { fn(); ok++; console.log('OK   ' + nombre); };

const rango = { min: 8, max: 12 };
const d = (o) => P.decidir(Object.assign({ reps: 10, rango, kg: 20, paso: 2.5 }, o));

t('RPE 4 con tope alcanzado sube carga y vuelve al mínimo', () => {
  const r = d({ rpe: 4, reps: 12 });
  assert.equal(r.accion, 'subir_carga'); assert.equal(r.kgNuevos, 22.5); assert.equal(r.repsNuevas, 8);
});
t('RPE 4 sin tope: +2 repeticiones antes de subir carga', () => {
  const r = d({ rpe: 4, reps: 10 });
  assert.equal(r.accion, 'subir_reps'); assert.equal(r.repsNuevas, 12); assert.equal(r.kgNuevos, 20);
});
t('RPE 5 y 6,9: +2 repeticiones, misma carga', () => {
  for (const rpe of [5, 6.9]) { const r = d({ rpe, reps: 9 }); assert.equal(r.repsNuevas, 11); assert.equal(r.kgNuevos, 20); }
});
t('RPE 7 a menos de 7,5: +1 repetición, misma carga', () => {
  for (const rpe of [7, 7.4]) { const r = d({ rpe, reps: 9 }); assert.equal(r.repsNuevas, 10); assert.equal(r.kgNuevos, 20); }
});
t('RPE 7,5 a 8: mantener todo', () => {
  for (const rpe of [7.5, 7.6, 8]) { const r = d({ rpe }); assert.equal(r.accion, 'mantener'); assert.equal(r.repsNuevas, 10); assert.equal(r.kgNuevos, 20); }
});
t('RPE > 8: baja 2 repeticiones y no cambia la carga', () => {
  const r = d({ rpe: 9, reps: 10 });
  assert.equal(r.accion, 'bajar_reps'); assert.equal(r.repsNuevas, 8); assert.equal(r.kgNuevos, 20);
});
t('RPE > 8 con reps en el mínimo baja la carga un paso y vuelve al máximo', () => {
  const r = d({ rpe: 10, reps: 8 });
  assert.equal(r.accion, 'bajar_carga'); assert.equal(r.kgNuevos, 17.5); assert.equal(r.repsNuevas, 12);
});
t('RPE > 8 en el mínimo sin carga registrada no propone cambio automático', () => {
  const r = d({ rpe: 9, reps: 8, kg: null });
  assert.equal(r.accion, 'sin_datos'); assert.equal(r.kgNuevos, null);
});
t('RPE > 8 en el mínimo no baja la carga a cero ni la deja igual', () => {
  const r = d({ rpe: 9, reps: 8, kg: 2.5 });
  assert.equal(r.accion, 'sin_cambio'); assert.equal(r.kgNuevos, 2.5);
});
t('RPE > 8 con reps por encima del mínimo solo baja repeticiones', () => {
  const r = d({ rpe: 9, reps: 9 });
  assert.equal(r.accion, 'bajar_reps'); assert.equal(r.repsNuevas, 8); assert.equal(r.kgNuevos, 20);
});
t('Subir repeticiones que superan el tope sube carga y vuelve al mínimo', () => {
  const r = d({ rpe: 6, reps: 11 });
  assert.equal(r.accion, 'subir_carga'); assert.equal(r.repsNuevas, 8); assert.equal(r.kgNuevos, 22.5);
});
t('Tope sin carga registrada se queda en el máximo', () => {
  const r = d({ rpe: 6, reps: 11, kg: null });
  assert.equal(r.repsNuevas, 12); assert.equal(r.kgNuevos, null);
});
t('Sin RPE ni RIR no cambia nada', () => {
  assert.equal(d({ rpe: null }).accion, 'sin_datos');
});
t('Bloqueo por dolor o mareo anula la progresión', () => {
  const r = d({ rpe: 4, reps: 12, bloqueo: 'dolor de hombro' });
  assert.equal(r.accion, 'bloqueado'); assert.equal(r.kgNuevos, 20); assert.equal(r.repsNuevas, 12);
});
t('Semana de descarga no cambia el plan', () => {
  assert.equal(d({ rpe: 4, reps: 12, descarga: true }).accion, 'descarga');
});

t('esfuerzoRPE: RPE directo o 10 − RIR', () => {
  assert.equal(P.esfuerzoRPE({ rpe: '7,5' }), 7.5);
  assert.equal(P.esfuerzoRPE({ rir: 2 }), 8);
  assert.equal(P.esfuerzoRPE({}), null);
});
t('rangoReps lee progresiones y rechaza tiempos', () => {
  assert.deepEqual(P.rangoReps('8-10-12'), { min: 8, max: 12 });
  assert.deepEqual(P.rangoReps('10'), { min: 10, max: 10 });
  assert.deepEqual(P.rangoReps('8 por lado'), { min: 8, max: 8 });
  assert.equal(P.rangoReps('20-30 s'), null);
});
t('kgDeInt y ajustarInt conservan el resto del texto', () => {
  assert.equal(P.kgDeInt('20 kg · Goma'), 20);
  assert.equal(P.ajustarInt('20 kg · Goma', 22.5), '22.5 kg · Goma');
  assert.equal(P.ajustarInt('Mismo peso', 10), '10 kg · Mismo peso');
});
t('ultimaVez toma la sesión más reciente con registro', () => {
  const norm = e => ({ ej: e.ej });
  const sesiones = [
    { fecha: '2026-11-30', bloques: [{ nombre: 'Parte principal', ejercicios: [{ ej: 'Sentadilla' }] }], registro: { '0-0': { reps: '8', kg: '20', rpe: '8' } } },
    { fecha: '2026-11-25', bloques: [{ nombre: 'Parte principal', ejercicios: [{ ej: 'Sentadilla' }] }], registro: { '0-0': { reps: '6', kg: '18', rpe: '9' } } },
    { fecha: '2026-12-02', bloques: [{ nombre: 'Parte principal', ejercicios: [{ ej: 'Sentadilla' }] }], registro: {} }
  ];
  const u = P.ultimaVez(sesiones, 'Sentadilla', norm);
  assert.equal(u.fecha, '2026-11-30'); assert.equal(u.reps, 8); assert.equal(u.kg, 20); assert.equal(u.rpe, 8);
});

t('ultimaVez ignora el calentamiento y la movilidad: solo parte principal', () => {
  const norm = e => ({ ej: e.ej });
  const sesiones = [
    { fecha: '2026-11-30', bloques: [
      { nombre: 'MOVILIDAD', ejercicios: [{ ej: 'Cat camel' }] },
      { nombre: 'Parte principal', ejercicios: [{ ej: 'Cat camel' }] }],
      registro: { '0-0': { reps: '10', rpe: '3' }, '1-0': { reps: '12', rpe: '7' } } }
  ];
  const u = P.ultimaVez(sesiones, 'Cat camel', norm);
  assert.equal(u.reps, 12); assert.equal(u.rpe, 7);
  assert.equal(P.ultimaVez(sesiones.map(s => ({ ...s, bloques: [s.bloques[0]] })), 'Cat camel', norm), null);
});
t('esPrincipal reconoce solo los bloques de parte principal', () => {
  assert.equal(P.esPrincipal('Parte principal'), true);
  assert.equal(P.esPrincipal('Parte principal · B'), true);
  assert.equal(P.esPrincipal('MOVILIDAD'), false);
  assert.equal(P.esPrincipal('Calentamiento'), false);
});
t('kgDeInt y ajustarInt con mancuernas «17,5+17,5kg» (por mano)', () => {
  assert.equal(P.kgDeInt('17,5+17,5kg'), 17.5);
  assert.equal(P.ajustarInt('17,5+17,5kg', 20), '20+20 kg');
  assert.equal(P.ajustarInt('22,5kg', 25), '25 kg');
});
t('esquemaReps lee 8-10-12 y 5-4-3, y descarta «8» o texto', () => {
  assert.deepEqual(P.esquemaReps('8-10-12'), [8, 10, 12]);
  assert.deepEqual(P.esquemaReps('5-4-3'), [5, 4, 3]);
  assert.equal(P.esquemaReps('8'), null);
  assert.equal(P.esquemaReps('Parte principal'), null);
});
t('esquema ascendente 8-10-12: misma carga dentro del ciclo, sube carga al reiniciar', () => {
  let r = P.proponer({ prog: '8-10-12', rep: '8', kg: 20, reps: 8 });
  assert.equal(r.accion, 'subir_reps'); assert.equal(r.repsNuevas, 10); assert.equal(r.kgNuevos, 20);
  r = P.proponer({ prog: '8-10-12', rep: '12', kg: 20, reps: 12 });
  assert.equal(r.accion, 'subir_carga'); assert.equal(r.repsNuevas, 8); assert.equal(r.kgNuevos, 22.5);
  r = P.proponer({ prog: '8-10-12', rep: '10', kg: 20, reps: 9 });
  assert.equal(r.accion, 'mantener'); assert.equal(r.kgNuevos, 20);
});
t('esquema descendente 5-4-3 reproduce el ejemplo del PDF (50, 52,5, 55, 52,5, 55, 57,5)', () => {
  let kg = 50, rep = '5';
  const cargas = [kg];
  const seq = [];
  for (let i = 0; i < 5; i++) {
    const r = P.proponer({ prog: '5-4-3', rep, kg, reps: Number(rep) });
    seq.push(r.repsNuevas); kg = r.kgNuevos; cargas.push(kg); rep = String(r.repsNuevas);
  }
  assert.deepEqual(cargas, [50, 52.5, 55, 52.5, 55, 57.5]);
  assert.deepEqual(seq, [4, 3, 5, 4, 3]);
});
t('esquema: bloqueo y descarga anulan la propuesta', () => {
  assert.equal(P.proponer({ prog: '8-10-12', rep: '8', kg: 20, reps: 8, bloqueo: 'dolor' }).accion, 'bloqueado');
  assert.equal(P.proponer({ prog: '8-10-12', rep: '8', kg: 20, reps: 8, descarga: true }).accion, 'descarga');
});

t('avanzado: aplica las reglas de RPE y muestra el objetivo del ciclo', () => {
  const base = { prog: '8-10-12', rep: '10', kg: 40, reps: 12, avanzado: true, rpeObjetivo: 6 };
  let r = P.proponer({ ...base, rpe: 6 });
  assert.equal(r.accion, 'subir_carga'); assert.equal(r.kgNuevos, 42.5);
  assert.match(r.motivo, /Objetivo de la planificación: RPE 6/);
  r = P.proponer({ ...base, rpe: 9, reps: 9 });
  assert.equal(r.accion, 'bajar_reps'); assert.equal(r.repsNuevas, 8);
});
t('microciclos: se cuentan solo las hechas, en orden de marcado; un repetido abre microciclo nuevo', () => {
  const h = (titulo, hecha_at) => ({ titulo, hecha_at });
  // Semana 1: A y B. Semana 2: solo A. Semana 3: B primero y luego A.
  const s = [h('A', '2026-11-02T10:00Z'), h('B', '2026-11-04T10:00Z'), h('A', '2026-11-09T10:00Z'), h('B', '2026-11-16T10:00Z'), h('A', '2026-11-18T10:00Z')];
  assert.equal(P.contarMicrociclos(s).microciclos, 3);
  assert.equal(P.contarMicrociclos([{ titulo: 'A', hecha_at: null }, { titulo: 'A' }]).microciclos, 0);
  assert.equal(P.contarMicrociclos([]).microciclos, 0);
});
t('microciclo por sesión: cada entrenamiento cuenta sus propias repeticiones', () => {
  const h = (titulo, hecha_at) => ({ titulo, hecha_at });
  const s = [h('A', '2026-11-02T10:00Z'), h('B', '2026-11-04T10:00Z'), h('A', '2026-11-09T10:00Z'), h('B', '2026-11-16T10:00Z'), h('A', '2026-11-18T10:00Z')];
  assert.deepEqual(P.microciclosPorSesion(s).map(x => x.n), [1, 1, 2, 2, 3]);
});
t('microciclos: el sufijo de fecha del import no cuenta como otro entrenamiento', () => {
  const s = [{ titulo: 'Día 1 · 04/12/2026', hecha_at: '2026-12-04T10:00Z' }, { titulo: 'Día 2 · 14/12/2026', hecha_at: '2026-12-14T10:00Z' }, { titulo: 'Día 1 · 17/12/2026', hecha_at: '2026-12-17T10:00Z' }];
  assert.equal(P.contarMicrociclos(s).microciclos, 2);
  assert.deepEqual(P.microciclosPorSesion(s).map(x => x.n), [1, 1, 2]);
});
t('mismo entrenamiento = mismos ejercicios de parte principal, aunque el título o la carga cambien', () => {
  const pp = ejs => [{ nombre: 'Parte principal', ejercicios: ejs.map(ej => ({ ej })) }];
  const s = [
    { titulo: 'Fuerza', hecha_at: '2026-12-04T10:00Z', bloques: [{ nombre: 'MOVILIDAD', ejercicios: [{ ej: 'Cat camel' }] }, ...pp(['Sentadilla', 'Remo'])] },
    { titulo: 'Fuerza · 09/12/2026', hecha_at: '2026-12-09T10:00Z', bloques: pp(['Press banca', 'Dominadas']) },
    { titulo: 'Otro título', hecha_at: '2026-12-11T10:00Z', bloques: pp(['Remo', 'Sentadilla']) }
  ];
  assert.deepEqual(P.microciclosPorSesion(s).map(x => x.n), [1, 1, 2]);
  assert.equal(P.firmaEntreno({ bloques: pp(['b', 'a']) }), P.firmaEntreno({ bloques: pp(['A ', 'B']) }));
});
t('avanzado sin objetivo de planificación no muestra objetivo; principiante ignora el nivel', () => {
  const r = P.proponer({ prog: '8-10-12', rep: '8', kg: 20, reps: 8, rpe: 9, avanzado: true });
  assert.doesNotMatch(r.motivo, /Objetivo/);
  assert.equal(P.proponer({ prog: '8-10-12', rep: '8', kg: 20, reps: 8, rpe: 9, avanzado: false, rpeObjetivo: 7 }).accion, 'subir_reps');
});

console.log(`\n${ok} pruebas correctas`);
