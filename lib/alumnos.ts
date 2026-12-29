import "server-only";
import { createClient } from "./supabase/server";
import { supabaseAdmin } from "./supabase/admin";
import { generarPassword } from "./password";
import { guardarAccesoTemporal } from "./accesos-temporales";
import { VERSION_NOVEDADES } from "./novedades";
import { BLOQUEO_CUENTA_CONTROL, correoDeControl } from "./alumnos-control";

export type Alumno = {
  id: string;
  nombre: string;
  email: string;
  activo: boolean;
  /** Paciente de antropometría sin plan de entrenamiento: entra directo a su Historial. */
  soloAntropometria: boolean;
  periodoInicio: string | null;
  periodoFin: string | null;
  /** Meta de entrenamientos por semana que carga el profe; null si todavía no la cargó. */
  entrenamientosPorSemana: number | null;
  /** Nota que el profe escribe junto con las fechas del período (ej. "este mes es para definir"); null si no escribió nada. */
  mensajePeriodo: string | null;
  /**
   * El texto de `mensajePeriodo` que el alumno ya vio en el modal del nav. Se
   * guarda el texto y no un "visto: sí" para que, cuando el profe escriba otra
   * cosa, deje de coincidir y el modal reaparezca solo — sin tener que limpiar
   * la marca al guardar el período ni al abrir uno nuevo.
   */
  mensajePeriodoVisto: string | null;
  /** Última versión de novedades (lib/novedades.ts) que vio u omitió; null = ninguna. */
  novedadesVistas: string | null;
};

/** El alumno logueado en la sesión actual, o null si no hay sesión o Supabase no está configurado. */
export async function getAlumnoActual(): Promise<Alumno | null> {
  const supabase = await createClient();
  if (!supabase) return null;

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data } = await supabase
    .from("alumnos")
    .select(
      "id, nombre, email, activo, es_control, solo_antropometria, periodo_inicio, periodo_fin, entrenamientos_por_semana, mensaje_periodo, mensaje_periodo_visto, novedades_vistas",
    )
    .eq("id", user.id)
    .maybeSingle();

  if (!data) {
    return {
      id: user.id,
      nombre: user.email ?? "Alumno",
      email: user.email ?? "",
      activo: true,
      soloAntropometria: false,
      periodoInicio: null,
      periodoFin: null,
      entrenamientosPorSemana: null,
      mensajePeriodo: null,
      mensajePeriodoVisto: null,
      // Sin fila de alumno (un admin mirando el área): nada que presentarle.
      novedadesVistas: VERSION_NOVEDADES,
    };
  }

  return {
    id: data.id,
    nombre: data.nombre,
    email: data.email,
    // Un alumno de control no tiene acceso: su cuenta nace bloqueada en Auth y,
    // por si alguna vez llegara a tener sesión, acá cuenta como dado de baja
    // (los layouts del alumno no dejan pasar a quien no está activo).
    activo: data.activo && !data.es_control,
    soloAntropometria: data.solo_antropometria,
    periodoInicio: data.periodo_inicio,
    periodoFin: data.periodo_fin,
    entrenamientosPorSemana: data.entrenamientos_por_semana,
    mensajePeriodo: data.mensaje_periodo,
    mensajePeriodoVisto: data.mensaje_periodo_visto,
    novedadesVistas: data.novedades_vistas,
  };
}

/**
 * Da de alta un alumno: crea el usuario en Supabase Auth (con clave
 * service_role, ignora RLS) y su fila en `alumnos`. Devuelve la
 * contraseña temporal generada para que el admin se la pase al alumno.
 */
export async function crearAlumno(
  nombre: string,
  email: string,
  responsableId: string,
  opciones: { soloAntropometria?: boolean } = {},
): Promise<{ id: string; password: string }> {
  if (!supabaseAdmin) {
    throw new Error(
      "Falta SUPABASE_SERVICE_ROLE_KEY en .env.local. Ver SUPABASE_SETUP.md, sección 3.",
    );
  }

  const password = generarPassword();

  const { data, error } = await supabaseAdmin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { nombre },
  });
  if (error || !data.user) {
    throw new Error(error?.message ?? "No se pudo crear el usuario.");
  }

  const { error: errorPerfil } = await supabaseAdmin
    .from("alumnos")
    // Nace con las novedades vigentes ya vistas: para quien recién llega, la app
    // entera es nueva, no una actualización (ver lib/novedades.ts).
    .insert({
      id: data.user.id,
      nombre,
      email,
      owner_admin_id: responsableId,
      novedades_vistas: VERSION_NOVEDADES,
      solo_antropometria: opciones.soloAntropometria ?? false,
    });
  if (errorPerfil) {
    // El usuario de Auth ya se creó pero el perfil falló: deshacer para no dejar cuentas huérfanas.
    await supabaseAdmin.auth.admin.deleteUser(data.user.id);
    throw new Error(errorPerfil.message);
  }

  // Best-effort: si no se guarda, el alta igual sirve; sólo no se va a poder
  // reenviar el acceso desde la ficha.
  await guardarAccesoTemporal(data.user.id, password);

  return { id: data.user.id, password };
}

/**
 * Da de alta un alumno de control (lib/alumnos-control.ts): sin correo real ni
 * acceso a la app, solo para que el profe lleve el registro. La cuenta de Auth
 * se crea con un correo de relleno único, una clave aleatoria que no se guarda
 * en ningún lado y bloqueada desde el primer momento, así que no puede iniciar
 * sesión. No se guarda acceso temporal ni se manda la bienvenida.
 */
export async function crearAlumnoDeControl(nombre: string, responsableId: string): Promise<void> {
  if (!supabaseAdmin) {
    throw new Error(
      "Falta SUPABASE_SERVICE_ROLE_KEY en .env.local. Ver SUPABASE_SETUP.md, sección 3.",
    );
  }

  const email = correoDeControl(crypto.randomUUID());
  const { data, error } = await supabaseAdmin.auth.admin.createUser({
    email,
    password: generarPassword(32),
    email_confirm: true,
    ban_duration: BLOQUEO_CUENTA_CONTROL,
    user_metadata: { nombre, es_control: true },
  });
  if (error || !data.user) {
    throw new Error(error?.message ?? "No se pudo crear el alumno.");
  }

  const { error: errorPerfil } = await supabaseAdmin.from("alumnos").insert({
    id: data.user.id,
    nombre,
    email,
    es_control: true,
    owner_admin_id: responsableId,
    novedades_vistas: VERSION_NOVEDADES,
  });
  if (errorPerfil) {
    // Mismo cuidado que en crearAlumno: sin perfil, la cuenta de Auth no sirve.
    await supabaseAdmin.auth.admin.deleteUser(data.user.id);
    throw new Error(errorPerfil.message);
  }
}
