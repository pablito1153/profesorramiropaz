/**
 * Comprueba contra la base que el guardado del constructor de rutinas es por
 * diferencia y no rompe el vínculo entre lo planificado y lo efectivamente
 * entrenado.
 *
 * Por qué importa: `sesion_ejercicios.rutina_ejercicio_id` referencia a
 * `rutina_ejercicios(id)` con ON DELETE SET NULL. Si el guardado borrara y
 * recreara las filas del día, cada entrenamiento ya registrado quedaría con esa
 * columna en NULL — sin error, sin constraint violada, en silencio. Los pesos
 * sobreviven, se cae la comparación planificado vs. hecho.
 *
 * Trabaja sobre una fecha centinela lejana (2099-12-31) para no tocar datos
 * reales, y limpia todo lo que crea al terminar.
 *
 *   node --env-file=.env.local scripts/verificar-guardado-rutina.mjs
 */
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const clave = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !clave) {
  console.error("Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY.");
  process.exit(1);
}

const db = createClient(url, clave, { auth: { autoRefreshToken: false, persistSession: false } });
const FECHA = "2099-12-31";

let fallos = 0;
function chequear(descripcion, condicion, detalle = "") {
  const marca = condicion ? "  OK  " : " FALLA";
  console.log(`[${marca}] ${descripcion}${detalle ? ` — ${detalle}` : ""}`);
  if (!condicion) fallos++;
}

function bloquesPorNombre(bloques) {
  return Object.fromEntries(bloques.map((b) => [b.nombre, b]));
}

async function limpiar(alumnoId) {
  await db.from("sesiones").delete().eq("alumno_id", alumnoId).eq("fecha", FECHA);
  await db.from("rutina_bloques").delete().eq("alumno_id", alumnoId).eq("fecha", FECHA);
  await db.from("rutina_ejercicios").delete().eq("alumno_id", alumnoId).eq("fecha", FECHA);
}

async function main() {
  const { data: alumnos } = await db.from("alumnos").select("id, nombre").limit(1);
  const alumno = alumnos?.[0];
  if (!alumno) {
    console.error("No hay ningún alumno cargado; el script necesita al menos uno.");
    process.exit(1);
  }

  const { data: ejercicios } = await db.from("ejercicios").select("id, nombre").limit(4);
  if (!ejercicios || ejercicios.length < 4) {
    console.error("Se necesitan al menos 4 ejercicios en el catálogo.");
    process.exit(1);
  }
  const [e1, e2, e3, e4] = ejercicios;

  console.log(`Alumno de prueba: ${alumno.nombre}`);
  console.log(`Fecha centinela:  ${FECHA}\n`);

  await limpiar(alumno.id);

  // ---------------------------------------------------------------- v1
  console.log("1. Guardado inicial: Bloque A [e1, e2] · Bloque B [e3]");
  const { data: v1, error: errorV1 } = await db.rpc("guardar_rutina_dia", {
    p_alumno_id: alumno.id,
    p_fecha: FECHA,
    p_bloques: [
      {
        id: null,
        nombre: "Bloque A",
        ejercicios: [
          { id: null, ejercicioId: e1.id, series: 4, repeticiones: 10, observaciones: null },
          { id: null, ejercicioId: e2.id, series: 3, repeticiones: 12, observaciones: "lento" },
        ],
      },
      {
        id: null,
        nombre: "Bloque B",
        ejercicios: [{ id: null, ejercicioId: e3.id, series: 5, repeticiones: 5, observaciones: null }],
      },
    ],
  });
  if (errorV1) throw new Error(`RPC v1: ${errorV1.message}`);

  const b1 = bloquesPorNombre(v1);
  const idE1 = b1["Bloque A"].ejercicios[0].id;
  const idE2 = b1["Bloque A"].ejercicios[1].id;
  const idE3 = b1["Bloque B"].ejercicios[0].id;
  chequear("v1 crea 2 bloques y 3 ejercicios", v1.length === 2 && idE1 && idE2 && idE3);

  // ------------------------------------------------- entrenamiento real
  console.log("\n2. El alumno registra un entrenamiento que apunta a esa prescripción");
  const { data: sesion } = await db
    .from("sesiones")
    .insert({ alumno_id: alumno.id, fecha: FECHA })
    .select("id")
    .single();

  const { data: sesionEjercicios } = await db
    .from("sesion_ejercicios")
    .insert([
      { sesion_id: sesion.id, ejercicio_id: e1.id, rutina_ejercicio_id: idE1, orden: 1 },
      { sesion_id: sesion.id, ejercicio_id: e2.id, rutina_ejercicio_id: idE2, orden: 2 },
      { sesion_id: sesion.id, ejercicio_id: e3.id, rutina_ejercicio_id: idE3, orden: 3 },
    ])
    .select("id, rutina_ejercicio_id, ejercicio_id");

  await db.from("sesion_series").insert(
    sesionEjercicios.map((se, i) => ({
      sesion_ejercicio_id: se.id,
      numero_serie: 1,
      peso: 60 + i * 5,
      repeticiones: 10,
    })),
  );
  chequear("las 3 series quedan vinculadas a su prescripción", sesionEjercicios.length === 3);

  // ---------------------------------------------------------------- v2
  console.log("\n3. Guardado v2: e1 pasa al Bloque B, e2 cambia series, e3 se borra, entra e4");
  const { data: v2, error: errorV2 } = await db.rpc("guardar_rutina_dia", {
    p_alumno_id: alumno.id,
    p_fecha: FECHA,
    p_bloques: [
      {
        id: b1["Bloque A"].id,
        nombre: "Bloque A",
        ejercicios: [{ id: idE2, ejercicioId: e2.id, series: 8, repeticiones: 2, observaciones: null }],
      },
      {
        id: b1["Bloque B"].id,
        nombre: "Bloque B",
        // e1 se reubica acá conservando su id; e3 ya no está; e4 es nuevo.
        ejercicios: [
          { id: idE1, ejercicioId: e1.id, series: 4, repeticiones: 10, observaciones: null },
          { id: null, ejercicioId: e4.id, series: 2, repeticiones: 20, observaciones: null },
        ],
      },
    ],
  });
  if (errorV2) throw new Error(`RPC v2: ${errorV2.message}`);

  const b2 = bloquesPorNombre(v2);
  chequear("e1 conserva su id al cambiar de bloque", b2["Bloque B"].ejercicios[0].id === idE1);
  chequear("e2 conserva su id al editarse", b2["Bloque A"].ejercicios[0].id === idE2);
  chequear("e2 quedó con las series nuevas", b2["Bloque A"].ejercicios[0].series === 8);
  chequear("e4 entró como fila nueva", Boolean(b2["Bloque B"].ejercicios[1].id));

  // ------------------------------------------------------- LA INVARIANTE
  console.log("\n4. Invariante: los entrenamientos ya registrados siguen atados a su prescripción");
  const { data: despues } = await db
    .from("sesion_ejercicios")
    .select("ejercicio_id, rutina_ejercicio_id")
    .eq("sesion_id", sesion.id);

  const porEjercicio = Object.fromEntries(despues.map((s) => [s.ejercicio_id, s.rutina_ejercicio_id]));

  chequear("el vínculo de e1 sobrevive a la mudanza de bloque", porEjercicio[e1.id] === idE1, `→ ${porEjercicio[e1.id]}`);
  chequear("el vínculo de e2 sobrevive a la edición", porEjercicio[e2.id] === idE2, `→ ${porEjercicio[e2.id]}`);
  chequear(
    "e3 queda en NULL sólo porque se lo borró a propósito",
    porEjercicio[e3.id] === null,
    "es la única pérdida aceptable",
  );

  const enNull = despues.filter((s) => s.rutina_ejercicio_id === null).length;
  chequear("no hay más vínculos rotos que el borrado explícito", enNull === 1, `en NULL: ${enNull}`);

  // ------------------------------------------------ chequeos estructurales
  console.log("\n5. Estructura de las filas guardadas");
  const { data: filas } = await db
    .from("rutina_ejercicios")
    .select("id, orden, alumno_id, fecha, bloque_id, rutina_bloques(alumno_id, fecha)")
    .eq("alumno_id", alumno.id)
    .eq("fecha", FECHA);

  chequear("quedan exactamente 3 ejercicios (no sobra ninguno)", filas.length === 3, `hay ${filas.length}`);
  chequear(
    "alumno_id y fecha coinciden con los del bloque",
    filas.every((f) => f.rutina_bloques.alumno_id === f.alumno_id && f.rutina_bloques.fecha === f.fecha),
  );
  chequear("ninguna fila quedó huérfana de bloque", filas.every((f) => f.bloque_id !== null));

  const porBloque = {};
  for (const f of filas) (porBloque[f.bloque_id] ??= []).push(f.orden);
  chequear(
    "el orden es contiguo desde 1 dentro de cada bloque",
    Object.values(porBloque).every((ordenes) => {
      const s = ordenes.slice().sort((a, b) => a - b);
      return s.every((o, i) => o === i + 1);
    }),
    JSON.stringify(Object.values(porBloque)),
  );

  // ------------------------------------ contraste: qué pasaría si se borrara
  console.log("\n6. Contraste — lo que haría un guardado destructivo (borrar y recrear)");
  await db.from("rutina_bloques").delete().eq("alumno_id", alumno.id).eq("fecha", FECHA);
  const { data: trasBorrar } = await db
    .from("sesion_ejercicios")
    .select("rutina_ejercicio_id")
    .eq("sesion_id", sesion.id);
  const rotos = trasBorrar.filter((s) => s.rutina_ejercicio_id === null).length;
  chequear(
    "borrar los bloques deja TODOS los vínculos en NULL (por eso no se hace)",
    rotos === trasBorrar.length,
    `${rotos}/${trasBorrar.length} en NULL, sin un solo error`,
  );

  await limpiar(alumno.id);
  console.log("\nDatos de prueba eliminados.");
  console.log(fallos === 0 ? "\nTodo en orden." : `\n${fallos} chequeo(s) fallaron.`);
  process.exit(fallos === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error("\nError inesperado:", e.message);
  process.exit(1);
});
