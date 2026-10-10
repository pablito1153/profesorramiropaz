// Ensayo local de la migración de la conversación única, sin tocar la base real.
//
//   npm run test:sql              -> con una copia en memoria de los datos de producción
//   npm run test:sql -- --sin-datos -> solo el esquema (para correrlo sin la clave de servicio)
//
// Arma un Postgres en memoria (PGlite) con el esquema de producción
// (esquema-produccion.sql), copia los datos por la API REST con la clave de
// servicio (solo lectura; nunca se escriben a disco), corre la migración DOS
// veces (la segunda no tiene que cambiar nada), compara los conteos y corre
// supabase/tests/conversacion_unica.sql. Los avisos `conversacion_sync_error`
// que levantan las fallas forzadas de las pruebas se muestran al final: así se
// ve el formato con el que aparecen en los logs de Postgres.

import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const leer = (ruta) => readFileSync(path.join(raiz, ruta), "utf8");
// La migración va en tres archivos que se aplican en orden, cada uno en su transacción.
const MIGRACIONES = [
  "supabase/migrations/20261009120000_conversacion_unica_1_columnas_y_funciones.sql",
  "supabase/migrations/20261009120100_conversacion_unica_2_comentarios.sql",
  "supabase/migrations/20261009120200_conversacion_unica_3_datos.sql",
];
const PRUEBAS = "supabase/tests/conversacion_unica.sql";

// Orden de carga: primero lo que otros referencian.
const TABLAS = [
  "admins",
  "alumnos",
  "ejercicios",
  "periodos_archivados",
  "entrenamiento_dias",
  "rutina_bloques",
  "rutina_ejercicios",
  "sesiones",
  "sesion_ejercicios",
  "sesion_bloques",
  "conversaciones",
  "conversacion_mensajes",
  "notificaciones",
];

let fallas = 0;
function revisar(condicion, texto) {
  console.log(`${condicion ? "  ok  " : "  MAL "} ${texto}`);
  if (!condicion) fallas++;
}

async function traerTabla(url, clave, tabla) {
  const filas = [];
  for (let desde = 0; ; desde += 1000) {
    const respuesta = await fetch(`${url}/rest/v1/${tabla}?select=*&order=id&limit=1000&offset=${desde}`, {
      headers: { apikey: clave, Authorization: `Bearer ${clave}` },
    });
    if (!respuesta.ok) throw new Error(`${tabla}: ${respuesta.status} ${await respuesta.text()}`);
    const pagina = await respuesta.json();
    filas.push(...pagina);
    if (pagina.length < 1000) return filas;
  }
}

async function cargarDatos(db) {
  const archivoEnv = path.join(raiz, ".env.local");
  if (!existsSync(archivoEnv)) return false;
  process.loadEnvFile(archivoEnv);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const clave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !clave) return false;

  const datos = {};
  for (const tabla of TABLAS) datos[tabla] = await traerTabla(url, clave, tabla);
  const usuarios = [...new Set([...datos.admins, ...datos.alumnos].map((f) => f.id))].map((id) => ({ id }));

  // Sin triggers ni FKs mientras se copia: es una foto, no una operación de la app.
  await db.exec("set session_replication_role = replica;");
  await db.query("insert into auth.users (id) select id from json_populate_recordset(null::auth.users, $1::json)", [
    JSON.stringify(usuarios),
  ]);
  for (const tabla of TABLAS) {
    await db.query(`insert into public.${tabla} select * from json_populate_recordset(null::public.${tabla}, $1::json)`, [
      JSON.stringify(datos[tabla]),
    ]);
  }
  await db.exec("set session_replication_role = origin;");
  console.log(
    `Datos copiados: ${TABLAS.map((t) => `${t} ${datos[t].length}`).join(", ")}.`,
  );
  return true;
}

async function fila(db, sql) {
  return (await db.query(sql)).rows[0];
}

// Lo que no puede cambiar con la migración, medido antes y después.
async function medir(db, despues) {
  const columnaImportado = despues ? "not importado" : "true";
  return fila(
    db,
    `select
      (select count(*)::int from public.conversacion_mensajes where ${columnaImportado}) as mensajes,
      (select count(*)::int from public.sesiones where btrim(coalesce(comentario, '')) <> '')
        + (select count(*)::int from public.sesion_ejercicios where btrim(coalesce(comentario, '')) <> '')
        + (select count(*)::int from public.sesion_bloques where btrim(coalesce(comentario, '')) <> '') as comentarios,
      (select coalesce(string_agg(distinct alumno_id::text, ',' order by alumno_id::text), '') from public.conversaciones
        where ultimo_del_profe_at > coalesce(leida_alumno_at, '-infinity')) as alumnos_sin_leer_lado_alumno,
      (select coalesce(string_agg(distinct alumno_id::text, ',' order by alumno_id::text), '') from public.conversaciones
        where ultimo_del_alumno_at > coalesce(leida_profe_at, '-infinity')) as alumnos_sin_leer_lado_profe,
      (select count(*)::int from public.notificaciones where tipo = 'mensaje_alumno' and leida_at is null) as notificaciones_pendientes`,
  );
}

async function main() {
  const conDatos = !process.argv.includes("--sin-datos");
  const avisos = [];
  const db = new PGlite();
  const conAvisos = { onNotice: (aviso) => avisos.push(`${aviso.severity}: ${aviso.message}`) };

  await db.exec(leer("supabase/tests/esquema-produccion.sql"));
  const hayDatos = conDatos && (await cargarDatos(db));
  if (!hayDatos) console.log("Sin datos de producción: solo esquema.");
  // Escenario armado a mano para la parte de datos (se verifica con valores exactos).
  await db.exec(leer("supabase/tests/escenario-migracion.sql"));

  const antes = await medir(db, false);
  const cuantos = (lista) => (lista ? lista.split(",").length : 0);
  console.log("Antes:", {
    ...antes,
    alumnos_sin_leer_lado_alumno: cuantos(antes.alumnos_sin_leer_lado_alumno),
    alumnos_sin_leer_lado_profe: cuantos(antes.alumnos_sin_leer_lado_profe),
  });

  // Cada archivo de la migración corre en su transacción, como en Supabase.
  async function migrar() {
    for (const archivo of MIGRACIONES) await db.exec(`begin;\n${leer(archivo)}\ncommit;`);
  }
  await migrar();
  const despues = await medir(db, true);
  const resumen = await fila(
    db,
    `select
      (select count(*)::int from public.conversaciones) as conversaciones,
      (select count(*)::int from (select alumno_id from public.conversaciones group by 1 having count(*) > 1) x) as duplicadas,
      (select count(*)::int from public.conversacion_mensajes where importado) as importados,
      (select count(*)::int from public.conversacion_mensajes where origen <> 'mensaje' and not importado) as copias_convertidas,
      (select count(*)::int from public.conversacion_mensajes where origen <> 'mensaje') as renglones_de_comentarios,
      (select count(*)::int from cron.job where jobname = 'limpiar-conversaciones-vencidas') as cron_viejo`,
  );
  console.log("Después:", {
    ...despues,
    alumnos_sin_leer_lado_alumno: cuantos(despues.alumnos_sin_leer_lado_alumno),
    alumnos_sin_leer_lado_profe: cuantos(despues.alumnos_sin_leer_lado_profe),
    ...resumen,
  });

  console.log("\nMigración");
  revisar(despues.mensajes === antes.mensajes, `no se perdió ni duplicó ningún mensaje (${antes.mensajes})`);
  revisar(resumen.duplicadas === 0, "una conversación por alumno");
  revisar(resumen.renglones_de_comentarios === antes.comentarios, `cada comentario tiene su renglón (${antes.comentarios})`);
  revisar(
    despues.alumnos_sin_leer_lado_alumno === antes.alumnos_sin_leer_lado_alumno,
    `los mismos alumnos con algo del profe sin leer (${cuantos(antes.alumnos_sin_leer_lado_alumno)})`,
  );
  revisar(
    despues.alumnos_sin_leer_lado_profe === antes.alumnos_sin_leer_lado_profe,
    `los mismos alumnos con algo sin leer para el profe (${cuantos(antes.alumnos_sin_leer_lado_profe)}): lo importado nace leído`,
  );
  try {
    const escenario = await db.exec(leer("supabase/tests/escenario-migracion-verificar.sql"));
    revisar(escenario.at(-1)?.rows[0]?.escenario === "ESCENARIO OK", "escenario armado: unión, lectura, copias y notificaciones exactas");
  } catch (error) {
    revisar(false, `escenario armado: ${error.message}`);
  }
  revisar(resumen.cron_viejo === 0, "se desprogramó la limpieza de vencidas");

  await migrar();
  const otraVez = await fila(
    db,
    `select (select count(*)::int from public.conversaciones) as conversaciones,
            (select count(*)::int from public.conversacion_mensajes) as mensajes`,
  );
  revisar(
    otraVez.conversaciones === resumen.conversaciones &&
      otraVez.mensajes === despues.mensajes + resumen.importados,
    "correrla dos veces no cambia nada",
  );

  console.log("\nPruebas (supabase/tests/conversacion_unica.sql)");
  try {
    const resultados = await db.exec(`begin;\n${leer(PRUEBAS)}\nrollback;`, conAvisos);
    const ultimo = resultados.filter((r) => r.rows.length > 0).at(-1)?.rows[0];
    revisar(ultimo?.resultado === "TODAS LAS PRUEBAS PASARON", ultimo?.resultado ?? "sin resultado");
  } catch (error) {
    revisar(false, `falló: ${error.message}`);
    await db.exec("rollback;").catch(() => {});
  }

  // Transición con el código anterior: en una base aparte, con las funciones
  // EXACTAS de producción, se aplica la migración archivo por archivo y en el
  // medio la app vieja manda mensajes y guarda un entrenamiento con comentarios.
  console.log("\nTransición con el código anterior (supabase/tests/transicion.sql)");
  try {
    const vieja = new PGlite();
    await vieja.exec(leer("supabase/tests/esquema-produccion.sql"));
    await vieja.exec(leer("supabase/respaldo/funciones-antes-de-conversacion-unica.sql").replace(/^select cron\.schedule[\s\S]*$/m, ""));
    const bloques = leer("supabase/tests/transicion.sql").split(/^-- @aplicar (\d)\s*$/m);
    await vieja.exec(bloques[0]);
    let ultimo;
    for (let i = 1; i < bloques.length; i += 2) {
      await vieja.exec(`begin;\n${leer(MIGRACIONES[Number(bloques[i]) - 1])}\ncommit;`);
      ultimo = await vieja.exec(bloques[i + 1], conAvisos);
    }
    revisar(
      ultimo.filter((r) => r.rows.length > 0).at(-1)?.rows[0]?.transicion === "TRANSICION OK",
      "la app vieja manda y guarda entre cada archivo, y al final no hay duplicados",
    );
    await vieja.close();
  } catch (error) {
    revisar(false, `transición: ${error.message}`);
  }

  const sincronizacion = avisos.filter((a) => a.includes("conversacion_sync_error"));
  revisar(sincronizacion.length > 0, `las fallas forzadas quedaron en el log (${sincronizacion.length} avisos)`);
  for (const aviso of sincronizacion.slice(0, process.env.TODOS_LOS_AVISOS ? 99 : 3)) console.log(`        ${aviso}`);

  console.log(fallas === 0 ? "\nTodo bien." : `\n${fallas} chequeo(s) fallaron.`);
  await db.close();
  process.exit(fallas === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
