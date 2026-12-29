// Ensayo local de los ejercicios seguidos (misma serie), sin tocar la base real:
//
//   node supabase/tests/ejercicios_seguidos.mjs
//
// Arma un Postgres en memoria (PGlite) con el esquema de producción, le suma
// las columnas que llegaron después, aplica la migración dos veces (la segunda
// no tiene que fallar) y prueba guardar_rutina_dia.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const leer = (ruta) => readFileSync(path.join(raiz, ruta), "utf8");
const MIGRACION = "supabase/migrations/20261228120000_ejercicios_seguidos.sql";
const ALUMNO = "00000000-0000-0000-0000-00000000000a";
const DIA = "00000000-0000-0000-0000-0000000000d1";
const EJERCICIO = "00000000-0000-0000-0000-0000000000e1";

let fallas = 0;
function revisar(condicion, texto) {
  console.log(`${condicion ? "  ok  " : "  MAL "} ${texto}`);
  if (!condicion) fallas++;
}

const db = new PGlite();
try {
  await db.exec(leer("supabase/tests/esquema-produccion.sql"));
  await db.exec(`
    alter table public.rutina_ejercicios add column if not exists progresion_semanal smallint not null default 0;
    alter table public.rutina_ejercicios add column if not exists bajadas text;
    create table if not exists public.plantilla_ejercicios (id uuid);
    create table if not exists public.plantilla_dia_ejercicios (id uuid);
  `);
  await db.exec("set session_replication_role = replica;");
  await db.exec(`
    insert into public.alumnos (id, nombre, email) values ('${ALUMNO}', 'Prueba', 'prueba@example.invalid');
    insert into public.ejercicios (id, nombre) values ('${EJERCICIO}', 'Bolitas');
    insert into public.entrenamiento_dias (id, alumno_id, numero_semana, numero_dia) values ('${DIA}', '${ALUMNO}', 1, 1);
  `);
  await db.exec("set session_replication_role = origin;");
  await db.exec(leer(MIGRACION));
  await db.exec(leer(MIGRACION));

  const ej = (cambios = {}) => ({ id: null, ejercicioId: EJERCICIO, series: 3, repeticiones: "10", observaciones: null, porLado: false, tipoMedida: "repeticiones", unidadTiempo: "segundos", sinPeso: true, alFallo: false, agrupadoConAnterior: false, descansoSegundos: null, progresionSemanal: 0, bajadas: null, ...cambios });
  const guardar = async (bloques) =>
    (await db.query("select public.guardar_rutina_dia($1, $2, $3::jsonb) as r", [ALUMNO, DIA, JSON.stringify(bloques)])).rows[0].r;
  const marcas = (bloques) => bloques[0].ejercicios.map((e) => e.seguidoConAnterior);
  const bloque = (ejercicios, cambios = {}) => ({ id: null, nombre: "Core", modalidad: "normal", duracionSegundos: null, vueltas: null, ejercicios, ...cambios });
  const par = [ej(), ej({ agrupadoConAnterior: true, seguidoConAnterior: true })];

  let r = await guardar([bloque(par)]);
  revisar(JSON.stringify(marcas(r)) === "[false,true]", "guarda y devuelve los dos seguidos");

  const conIds = (sinClave) => r[0].ejercicios.map((e) => { const c = { ...e }; if (sinClave) delete c.seguidoConAnterior; return c; });
  r = await guardar([{ ...bloque(conIds(true)), id: r[0].id }]);
  revisar(JSON.stringify(marcas(r)) === "[false,true]", "un cliente viejo, sin la clave, lo conserva");

  r = await guardar([{ ...bloque(conIds(false).map((e) => ({ ...e, seguidoConAnterior: false }))), id: r[0].id }]);
  revisar(JSON.stringify(marcas(r)) === "[false,false]", "se puede apagar");

  r = await guardar([bloque([ej({ agrupadoConAnterior: true, seguidoConAnterior: true }), ej({ seguidoConAnterior: true })])]);
  revisar(JSON.stringify(marcas(r)) === "[false,false]", "el primero y los sueltos quedan sin la marca");

  r = await guardar([bloque(par, { modalidad: "emom", vueltas: 4 })]);
  revisar(JSON.stringify(marcas(r)) === "[false,false]" && r[0].ejercicios[1].agrupadoConAnterior, "en EMOM no aplica y el agrupado sigue");

  r = await guardar([bloque([ej(), ej({ agrupadoConAnterior: true, bajadas: "8-6", sinPeso: false })])]);
  revisar(r[0].ejercicios[1].bajadas === "8-6" && !r[0].ejercicios[1].seguidoConAnterior, "biserie y drop set siguen igual");
} catch (error) {
  console.error(`falló: ${error.message}`);
  fallas++;
}
console.log(fallas === 0 ? "TODAS LAS PRUEBAS PASARON" : `${fallas} fallas`);
process.exit(fallas === 0 ? 0 : 1);
