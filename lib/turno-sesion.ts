import "server-only";
import { createHash, randomBytes, randomInt, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { supabaseAdmin } from "./supabase/admin";
import { enviarCodigoTurno } from "./resend";
import { obtenerTurnoDeCliente } from "./turnos";

/**
 * Prueba de posesión para gestionar un turno de antropometría.
 *
 * Antes alcanzaba con saber un DNI: la búsqueda devolvía nombre, mail,
 * teléfono y el `cliente_id`, y las acciones de cancelar/reprogramar
 * aceptaban ese id como parámetro. Es decir, cualquiera que adivinara un DNI
 * (espacio chico y enumerable) se llevaba los datos personales de la persona
 * y podía manejarle el turno.
 *
 * Ahora: DNI → código de 6 dígitos al mail YA registrado en la base (nunca a
 * uno que provea quien llama) → cookie de sesión httpOnly. De ahí en más la
 * identidad sale siempre de la cookie, verificada contra la base; ninguna
 * action vuelve a aceptar un `cliente_id` ni un `dni` del cliente.
 */

const TABLA = "turno_accesos";
const CLIENTES_TABLA = "antropometria_clientes";

export const COOKIE_SESION = "turno_sesion";
const CODIGO_VIGENCIA_MIN = 10;
const SESION_VIGENCIA_MIN = 30;
export const MAX_INTENTOS = 5;

function hash(valor: string): string {
  return createHash("sha256").update(valor).digest("hex");
}

/** Compara dos hashes hex en tiempo constante (mismo largo siempre, por ser sha256). */
function hashesIguales(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "hex");
  const bufB = Buffer.from(b, "hex");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

function enMinutos(min: number): string {
  return new Date(Date.now() + min * 60_000).toISOString();
}

/** Código numérico de 6 dígitos, uniforme (incluye los que empiezan con cero). */
function generarCodigo(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

/**
 * Manda un código al mail del cliente dueño del DNI, si es que existe y tiene
 * un turno reservado a futuro.
 *
 * Devuelve `void` a propósito: quien llama no puede distinguir "existe" de
 * "no existe". Ese es justamente el arreglo de la enumeración — antes esta
 * consulta devolvía los datos de la persona.
 */
export async function emitirCodigo(dni: string): Promise<void> {
  if (!supabaseAdmin) return;

  const { data: cliente } = await supabaseAdmin
    .from(CLIENTES_TABLA)
    .select("id, nombre, email")
    .eq("dni", dni)
    .maybeSingle();
  if (!cliente) return;

  // Sin turno reservado a futuro no hay nada que gestionar: no mandamos mail
  // (así esto tampoco sirve para molestar a alguien que ya vino y se fue).
  // `obtenerTurnoDeCliente` ya descarta los turnos que pasaron, incluidos los
  // de hoy más temprano.
  const turno = await obtenerTurnoDeCliente(supabaseAdmin, cliente.id);
  if (!turno) return;

  const codigo = generarCodigo();

  // Un código a la vez por cliente: los pendientes anteriores se descartan.
  // Las sesiones vigentes no se tocan — pedir un código nuevo no tiene por
  // qué desloguear a nadie —, pero sí se barren las ya vencidas, que no
  // sirven para nada y sólo hacen crecer la tabla.
  await Promise.all([
    supabaseAdmin.from(TABLA).delete().eq("cliente_id", cliente.id).is("sesion_hash", null),
    supabaseAdmin
      .from(TABLA)
      .delete()
      .eq("cliente_id", cliente.id)
      .lt("sesion_expira_en", new Date().toISOString()),
  ]);

  const { error } = await supabaseAdmin.from(TABLA).insert({
    cliente_id: cliente.id,
    codigo_hash: hash(codigo),
    expira_en: enMinutos(CODIGO_VIGENCIA_MIN),
  });
  if (error) return;

  // Sin await: el envío tarda cientos de ms y esa demora sería visible desde
  // afuera, delatando que el DNI existe. Fire-and-forget iguala los tiempos.
  enviarCodigoTurno({
    nombre: cliente.nombre,
    email: cliente.email,
    codigo,
    minutos: CODIGO_VIGENCIA_MIN,
  }).catch(() => {});
}

export type ResultadoVerificacion =
  | { ok: true }
  | { ok: false; error: string };

const ERROR_GENERICO = "El código no es correcto o ya venció. Pedí uno nuevo.";

/**
 * Valida el código y, si es correcto, deja la cookie de sesión lista. Todos
 * los caminos de falla devuelven el mismo mensaje: distinguir "código
 * equivocado" de "DNI inexistente" volvería a filtrar quién tiene turno.
 */
export async function verificarCodigo(dni: string, codigo: string): Promise<ResultadoVerificacion> {
  if (!supabaseAdmin) return { ok: false, error: ERROR_GENERICO };

  const { data: cliente } = await supabaseAdmin
    .from(CLIENTES_TABLA)
    .select("id")
    .eq("dni", dni)
    .maybeSingle();
  if (!cliente) return { ok: false, error: ERROR_GENERICO };

  const { data: acceso } = await supabaseAdmin
    .from(TABLA)
    .select("id, codigo_hash, intentos, expira_en")
    .eq("cliente_id", cliente.id)
    .is("sesion_hash", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!acceso) return { ok: false, error: ERROR_GENERICO };

  if (new Date(acceso.expira_en) < new Date() || acceso.intentos >= MAX_INTENTOS) {
    await supabaseAdmin.from(TABLA).delete().eq("id", acceso.id);
    return { ok: false, error: ERROR_GENERICO };
  }

  // El intento se cuenta ANTES de comparar: si no, alguien que corta la
  // conexión a mitad de camino probaría infinitas veces sin gastar cupo.
  await supabaseAdmin
    .from(TABLA)
    .update({ intentos: acceso.intentos + 1 })
    .eq("id", acceso.id);

  if (!hashesIguales(acceso.codigo_hash, hash(codigo))) {
    return { ok: false, error: ERROR_GENERICO };
  }

  // Una sesión activa por cliente: verificar de nuevo cierra las anteriores.
  // Antes se acumulaban indefinidamente, y cada una seguía siendo válida sus
  // 30 minutos — si alguien gestionó su turno en una compu prestada, esa
  // sesión seguía viva aunque después entrara desde el celular.
  await supabaseAdmin.from(TABLA).delete().eq("cliente_id", cliente.id).not("sesion_hash", "is", null);

  const token = randomBytes(32).toString("hex");
  const { error } = await supabaseAdmin
    .from(TABLA)
    .update({
      verificado_en: new Date().toISOString(),
      sesion_hash: hash(token),
      sesion_expira_en: enMinutos(SESION_VIGENCIA_MIN),
    })
    .eq("id", acceso.id);
  if (error) return { ok: false, error: ERROR_GENERICO };

  const cookieStore = await cookies();
  cookieStore.set(COOKIE_SESION, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESION_VIGENCIA_MIN * 60,
  });

  return { ok: true };
}

/**
 * El `cliente_id` de la sesión de gestión vigente, o null. Única fuente de
 * identidad para cancelar/reprogramar: se resuelve contra la base, así que
 * manipular la cookie no sirve de nada (sólo guarda un token opaco).
 */
export async function getClienteSesion(): Promise<string | null> {
  if (!supabaseAdmin) return null;

  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_SESION)?.value;
  if (!token) return null;

  const { data: acceso } = await supabaseAdmin
    .from(TABLA)
    .select("cliente_id, sesion_expira_en")
    .eq("sesion_hash", hash(token))
    .maybeSingle();
  if (!acceso?.sesion_expira_en) return null;

  if (new Date(acceso.sesion_expira_en) < new Date()) return null;

  return acceso.cliente_id;
}

/** Cierra la sesión de gestión: borra la fila y la cookie. */
export async function cerrarSesion(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_SESION)?.value;

  if (token && supabaseAdmin) {
    await supabaseAdmin.from(TABLA).delete().eq("sesion_hash", hash(token));
  }

  cookieStore.delete(COOKIE_SESION);
}
