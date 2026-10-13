// Ensayo local de los mensajes editables, sin tocar la base real:
//
//   node supabase/tests/mensajes_editables.mjs
//
// Arma un Postgres en memoria (PGlite) con el esquema de producción de antes
// de la conversación única, aplica esas tres migraciones y la de mensajes
// editables (dos veces: la segunda no tiene que fallar) y corre
// supabase/tests/mensajes_editables.sql.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const leer = (ruta) => readFileSync(path.join(raiz, ruta), "utf8");
const MIGRACIONES = [
  "supabase/migrations/20261009120000_conversacion_unica_1_columnas_y_funciones.sql",
  "supabase/migrations/20261009120100_conversacion_unica_2_comentarios.sql",
  "supabase/migrations/20261009120200_conversacion_unica_3_datos.sql",
  "supabase/migrations/20261013120000_mensajes_editables.sql",
];

const db = new PGlite();
try {
  await db.exec(leer("supabase/tests/esquema-produccion.sql"));
  for (const archivo of MIGRACIONES) await db.exec(`begin;\n${leer(archivo)}\ncommit;`);
  await db.exec(`begin;\n${leer(MIGRACIONES.at(-1))}\ncommit;`);
  const resultados = await db.exec(`begin;\n${leer("supabase/tests/mensajes_editables.sql")}\nrollback;`);
  const ultimo = resultados.filter((r) => r.rows.length > 0).at(-1)?.rows[0];
  console.log(ultimo?.resultado ?? "sin resultado");
  process.exit(ultimo?.resultado === "TODAS LAS PRUEBAS PASARON" ? 0 : 1);
} catch (error) {
  console.error(`falló: ${error.message}`);
  process.exit(1);
}
