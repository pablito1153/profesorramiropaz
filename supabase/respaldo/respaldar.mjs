// Respaldo verificable de los datos que toca la migración de la conversación
// única (supabase/migrations/20261009120000_conversacion_unica_por_alumno.sql).
//
//   node supabase/respaldo/respaldar.mjs                 -> crea respaldos/<fecha>/ (solo lectura en la base)
//   node supabase/respaldo/respaldar.mjs --verificar DIR -> re-calcula los hashes y compara con la base
//
// Lee con la clave de servicio por la API REST (nunca escribe en la base) y
// guarda una tabla por archivo JSON más un manifiesto con la cantidad de filas
// y el SHA-256 de cada archivo. La carpeta respaldos/ está en .gitignore: tiene
// datos personales, no se sube a ningún lado.
//
// Para restaurar (solo si hiciera falta): las tablas de la conversación se
// vacían y se vuelven a cargar desde estos JSON con la clave de servicio, en
// el orden del manifiesto, después de revertir la migración.

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

// Las que la migración modifica, y las fuentes de los comentarios (no se tocan, por las dudas).
const TABLAS = ["conversaciones", "conversacion_mensajes", "notificaciones", "sesiones", "sesion_ejercicios", "sesion_bloques"];

function credenciales() {
  process.loadEnvFile(path.join(raiz, ".env.local"));
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const clave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !clave) throw new Error("Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en .env.local");
  return { url, clave };
}

async function traerTabla({ url, clave }, tabla) {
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

async function contarEnBase({ url, clave }, tabla) {
  const respuesta = await fetch(`${url}/rest/v1/${tabla}?select=id&limit=1`, {
    headers: { apikey: clave, Authorization: `Bearer ${clave}`, Prefer: "count=exact" },
  });
  if (!respuesta.ok) throw new Error(`${tabla}: ${respuesta.status}`);
  return Number(respuesta.headers.get("content-range")?.split("/")[1] ?? NaN);
}

const sha256 = (texto) => createHash("sha256").update(texto).digest("hex");

async function respaldar() {
  const cred = credenciales();
  const fecha = new Date().toISOString().replace(/[:.]/g, "-");
  const dir = path.join(raiz, "respaldos", `conversacion-unica-${fecha}`);
  mkdirSync(dir, { recursive: true });
  const manifiesto = { creado: new Date().toISOString(), proyecto: cred.url, tablas: [] };
  for (const tabla of TABLAS) {
    const filas = await traerTabla(cred, tabla);
    const contenido = JSON.stringify(filas);
    writeFileSync(path.join(dir, `${tabla}.json`), contenido);
    manifiesto.tablas.push({ tabla, filas: filas.length, sha256: sha256(contenido) });
    console.log(`${tabla}: ${filas.length} filas`);
  }
  writeFileSync(path.join(dir, "manifiesto.json"), JSON.stringify(manifiesto, null, 2));
  console.log(`\nRespaldo en ${path.relative(raiz, dir)}. Verificalo con:\n  node supabase/respaldo/respaldar.mjs --verificar ${path.relative(raiz, dir)}`);
}

async function verificar(dirRelativo) {
  const dir = path.resolve(raiz, dirRelativo);
  const manifiesto = JSON.parse(readFileSync(path.join(dir, "manifiesto.json"), "utf8"));
  const cred = credenciales();
  let bien = true;
  for (const { tabla, filas, sha256: esperado } of manifiesto.tablas) {
    const archivo = path.join(dir, `${tabla}.json`);
    const contenido = existsSync(archivo) ? readFileSync(archivo, "utf8") : "";
    const hashOk = sha256(contenido) === esperado;
    const filasArchivo = contenido ? JSON.parse(contenido).length : -1;
    const enBase = await contarEnBase(cred, tabla);
    const ok = hashOk && filasArchivo === filas;
    if (!ok) bien = false;
    console.log(
      `${ok ? "ok " : "MAL"} ${tabla}: archivo ${filasArchivo} filas, hash ${hashOk ? "coincide" : "NO coincide"}; en la base hoy: ${enBase}${
        enBase !== filas ? " (cambió desde el respaldo)" : ""
      }`,
    );
  }
  console.log(bien ? "\nEl respaldo está íntegro." : "\nEl respaldo NO está íntegro.");
  process.exit(bien ? 0 : 1);
}

const i = process.argv.indexOf("--verificar");
(i >= 0 ? verificar(process.argv[i + 1]) : respaldar()).catch((error) => {
  console.error(error);
  process.exit(1);
});
