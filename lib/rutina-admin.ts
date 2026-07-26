import "server-only";
import { supabaseAdmin } from "./supabase/admin";
import { hoyArgentina, fechaISO } from "./fecha";
import type {
  BloquePlanificado,
  EjercicioPlanificado,
  HistorialEjercicio,
  MediaEjercicio,
  SesionRegistrada,
} from "./rutinas";

export type EstadoPeriodo = "vencido" | "proximo" | "activo" | "sin-periodo";

export type AlumnoResumen = {
  id: string;
  nombre: string;
  email: string;
  activo: boolean;
  periodoInicio: string | null;
  periodoFin: string | null;
  estadoPeriodo: EstadoPeriodo;
};
export type Ejercicio = {
  id: string;
  nombre: string;
  categoria: string | null;
  favorito: boolean;
  media: MediaEjercicio[];
};

type MediaRow = { id: string; tipo: "imagen" | "youtube"; valor: string; orden: number };

/** `ejercicio_media.valor` es la URL directa para YouTube, y una key de Storage para imágenes. */
function resolverUrlMedia(m: MediaRow): string {
  return m.tipo === "imagen"
    ? (supabaseAdmin?.storage.from("ejercicio-media").getPublicUrl(m.valor).data.publicUrl ?? "")
    : m.valor;
}

function mapearMedia(filas: MediaRow[] | null): MediaEjercicio[] {
  return (filas ?? [])
    .slice()
    .sort((a, b) => a.orden - b.orden)
    .map((m) => ({ id: m.id, tipo: m.tipo, url: resolverUrlMedia(m) }));
}

/**
 * Adjunta la media a una lista de ejercicios ya resuelta (para las listas
 * cortas que salen de un RPC con columnas fijas, sin el embed de
 * `ejercicio_media` disponible). Una sola query filtrada por esos ids, no
 * por cada ejercicio.
 */
async function adjuntarMedia(
  base: { id: string; nombre: string; categoria: string | null; favorito: boolean }[],
): Promise<Ejercicio[]> {
  if (!supabaseAdmin || base.length === 0) return base.map((e) => ({ ...e, media: [] }));

  const { data } = await supabaseAdmin
    .from("ejercicio_media")
    .select("id, ejercicio_id, tipo, valor, orden")
    .in(
      "ejercicio_id",
      base.map((e) => e.id),
    )
    .order("orden", { ascending: true });

  const porEjercicio = new Map<string, MediaRow[]>();
  for (const m of (data ?? []) as (MediaRow & { ejercicio_id: string })[]) {
    const lista = porEjercicio.get(m.ejercicio_id) ?? [];
    lista.push(m);
    porEjercicio.set(m.ejercicio_id, lista);
  }

  return base.map((e) => ({ ...e, media: mapearMedia(porEjercicio.get(e.id) ?? null) }));
}

export const DIAS_AVISO_VENCIMIENTO = 7;

/** "vencido" si ya pasó, "proximo" si vence dentro de 7 días, "activo" si le queda margen, "sin-periodo" si no tiene fecha de fin. */
export function calcularEstadoPeriodo(periodoFin: string | null, hoy = hoyArgentina()): EstadoPeriodo {
  if (!periodoFin) return "sin-periodo";
  const hoyISO = fechaISO(hoy);
  if (periodoFin < hoyISO) return "vencido";
  const limiteAviso = new Date(hoy);
  limiteAviso.setDate(limiteAviso.getDate() + DIAS_AVISO_VENCIMIENTO);
  const limiteISO = fechaISO(limiteAviso);
  return periodoFin <= limiteISO ? "proximo" : "activo";
}

export async function listarAlumnos(): Promise<AlumnoResumen[]> {
  if (!supabaseAdmin) return [];
  const { data } = await supabaseAdmin
    .from("alumnos")
    .select("id, nombre, email, activo, periodo_inicio, periodo_fin")
    .order("nombre");
  return (data ?? []).map((a) => ({
    id: a.id,
    nombre: a.nombre,
    email: a.email,
    activo: a.activo,
    periodoInicio: a.periodo_inicio,
    periodoFin: a.periodo_fin,
    estadoPeriodo: calcularEstadoPeriodo(a.periodo_fin),
  }));
}

export async function obtenerAlumnoPorId(id: string): Promise<AlumnoResumen | null> {
  if (!supabaseAdmin) return null;
  const { data } = await supabaseAdmin
    .from("alumnos")
    .select("id, nombre, email, activo, periodo_inicio, periodo_fin")
    .eq("id", id)
    .maybeSingle();
  if (!data) return null;
  return {
    id: data.id,
    nombre: data.nombre,
    email: data.email,
    activo: data.activo,
    periodoInicio: data.periodo_inicio,
    periodoFin: data.periodo_fin,
    estadoPeriodo: calcularEstadoPeriodo(data.periodo_fin),
  };
}

export async function actualizarAlumno(
  id: string,
  nombre: string,
  email: string,
): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const { error: errorPerfil } = await supabaseAdmin.from("alumnos").update({ nombre, email }).eq("id", id);
  if (errorPerfil) {
    return {
      error: errorPerfil.code === "23505" ? "Ya hay un alumno con ese email." : "No se pudo actualizar el alumno.",
    };
  }

  const { error: errorAuth } = await supabaseAdmin.auth.admin.updateUserById(id, {
    email,
    user_metadata: { nombre },
  });
  if (errorAuth) return { error: "El perfil se guardó, pero no se pudo actualizar el email de acceso." };

  return { ok: true };
}

export async function cambiarEstadoAlumno(id: string, activo: boolean): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const { error } = await supabaseAdmin.from("alumnos").update({ activo }).eq("id", id);
  if (error) return { error: "No se pudo actualizar el estado del alumno." };

  return { ok: true };
}

/** Elimina al alumno y, en cascada, toda su rutina/historial. No se puede deshacer. */
export async function eliminarAlumnoPermanente(id: string): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const { error } = await supabaseAdmin.auth.admin.deleteUser(id);
  if (error) return { error: "No se pudo eliminar al alumno." };

  return { ok: true };
}

type EjercicioRowConMedia = {
  id: string;
  nombre: string;
  categoria: string | null;
  favorito: boolean;
  ejercicio_media: MediaRow[] | null;
};

export async function listarEjercicios(): Promise<Ejercicio[]> {
  if (!supabaseAdmin) return [];
  const { data } = await supabaseAdmin
    .from("ejercicios")
    .select("id, nombre, categoria, favorito, ejercicio_media(id, tipo, valor, orden)")
    .order("categoria", { nullsFirst: false })
    .order("nombre");
  return ((data ?? []) as EjercicioRowConMedia[]).map((r) => ({
    id: r.id,
    nombre: r.nombre,
    categoria: r.categoria,
    favorito: r.favorito,
    media: mapearMedia(r.ejercicio_media),
  }));
}

const LIMITE_SUGERENCIAS = 15;

/** Últimos ejercicios usados por el profesor en cualquier planificación (sin duplicados). */
export async function listarEjerciciosRecientes(limite = LIMITE_SUGERENCIAS): Promise<Ejercicio[]> {
  if (!supabaseAdmin) return [];
  const { data } = await supabaseAdmin.rpc("ejercicios_recientes", { p_limit: limite });
  return adjuntarMedia(data ?? []);
}

/** Ejercicios ordenados por cantidad de veces que fueron agregados a una planificación (contador incremental). */
export async function listarEjerciciosMasUtilizados(limite = LIMITE_SUGERENCIAS): Promise<Ejercicio[]> {
  if (!supabaseAdmin) return [];
  const { data } = await supabaseAdmin
    .from("ejercicios")
    .select("id, nombre, categoria, favorito, ejercicio_media(id, tipo, valor, orden)")
    .gt("veces_usado", 0)
    .order("veces_usado", { ascending: false })
    .limit(limite);
  return ((data ?? []) as EjercicioRowConMedia[]).map((r) => ({
    id: r.id,
    nombre: r.nombre,
    categoria: r.categoria,
    favorito: r.favorito,
    media: mapearMedia(r.ejercicio_media),
  }));
}

/** Ejercicios que un alumno puntual ya entrenó, ordenados por última vez asignado. */
export async function listarEjerciciosEntrenadosAlumno(
  alumnoId: string,
  limite = LIMITE_SUGERENCIAS,
): Promise<Ejercicio[]> {
  if (!supabaseAdmin) return [];
  const { data } = await supabaseAdmin.rpc("ejercicios_entrenados_alumno", {
    p_alumno_id: alumnoId,
    p_limit: limite,
  });
  return adjuntarMedia(data ?? []);
}

/** Plan de un alumno (bloques con sus ejercicios) agrupado por fecha puntual ("YYYY-MM-DD"). */
export async function obtenerRutinaAlumno(alumnoId: string): Promise<Record<string, BloquePlanificado[]>> {
  if (!supabaseAdmin) return {};

  const { data } = await supabaseAdmin
    .from("rutina_bloques")
    .select(
      "id, fecha, nombre, orden, rutina_ejercicios(id, series, repeticiones, orden, observaciones, ejercicio_id, ejercicios(nombre))",
    )
    .eq("alumno_id", alumnoId)
    .order("fecha", { ascending: true })
    .order("orden", { ascending: true })
    .order("orden", { referencedTable: "rutina_ejercicios", ascending: true });

  type EjercicioRow = {
    id: string;
    series: number;
    repeticiones: string;
    orden: number;
    observaciones: string | null;
    ejercicio_id: string;
    ejercicios: { nombre: string } | { nombre: string }[] | null;
  };

  const porFecha: Record<string, BloquePlanificado[]> = {};
  for (const row of data ?? []) {
    const r = row as {
      id: string;
      fecha: string;
      nombre: string;
      orden: number;
      rutina_ejercicios: EjercicioRow[] | null;
    };

    const ejercicios: EjercicioPlanificado[] = (r.rutina_ejercicios ?? [])
      .map((re) => {
        const ejercicio = Array.isArray(re.ejercicios) ? re.ejercicios[0] : re.ejercicios;
        return {
          id: re.id,
          ejercicioId: re.ejercicio_id,
          nombre: ejercicio?.nombre ?? "Ejercicio",
          series: re.series,
          repeticiones: re.repeticiones,
          orden: re.orden,
          observaciones: re.observaciones,
          media: [], // el calendario de admin no necesita mostrar fotos/videos acá
        };
      })
      .sort((a, b) => a.orden - b.orden);

    (porFecha[r.fecha] ??= []).push({ id: r.id, nombre: r.nombre, orden: r.orden, ejercicios });
  }
  return porFecha;
}

/**
 * Lo que el alumno efectivamente registró (peso/reps/RPE/comentario por
 * ejercicio y serie, más el comentario del día), para todas las fechas,
 * agrupado por fecha puntual. Es el equivalente admin de las sesiones que
 * `getDetalleSemana` (lib/rutinas.ts) trae para el propio alumno, con
 * `supabaseAdmin` en vez del cliente con RLS. Se usa en el modo "control"
 * del panel de admin, para ver el rendimiento sin entrar a editar.
 */
export async function obtenerSesionesAlumno(alumnoId: string): Promise<Record<string, SesionRegistrada>> {
  if (!supabaseAdmin) return {};

  const { data } = await supabaseAdmin
    .from("sesiones")
    .select(
      "fecha, comentario, sesion_ejercicios(ejercicio_id, rutina_ejercicio_id, rpe, comentario, ejercicios(nombre), sesion_series(numero_serie, peso, repeticiones))",
    )
    .eq("alumno_id", alumnoId)
    .order("fecha", { ascending: true });

  type Row = {
    fecha: string;
    comentario: string | null;
    sesion_ejercicios: {
      ejercicio_id: string;
      rutina_ejercicio_id: string | null;
      rpe: number | null;
      comentario: string | null;
      ejercicios: { nombre: string } | { nombre: string }[] | null;
      sesion_series: { numero_serie: number; peso: number; repeticiones: number }[] | null;
    }[];
  };

  const porFecha: Record<string, SesionRegistrada> = {};
  for (const row of (data ?? []) as Row[]) {
    porFecha[row.fecha] = {
      fecha: row.fecha,
      comentario: row.comentario,
      ejercicios: (row.sesion_ejercicios ?? []).map((se) => {
        const ejercicio = Array.isArray(se.ejercicios) ? se.ejercicios[0] : se.ejercicios;
        return {
          rutinaEjercicioId: se.rutina_ejercicio_id,
          ejercicioId: se.ejercicio_id,
          nombre: ejercicio?.nombre ?? "Ejercicio",
          rpe: se.rpe,
          comentario: se.comentario,
          series: (se.sesion_series ?? [])
            .map((ss) => ({
              numeroSerie: ss.numero_serie,
              peso: Number(ss.peso),
              repeticiones: ss.repeticiones,
            }))
            .sort((a, b) => a.numeroSerie - b.numeroSerie),
        };
      }),
    };
  }

  return porFecha;
}

export type EjercicioBorradorPayload = {
  id: string | null;
  ejercicioId: string;
  series: number;
  /** "10" (igual en todas las series) o "8-8-6-4" (una por serie) — ver lib/repeticiones.ts. */
  repeticiones: string;
  observaciones: string | null;
};

export type BloqueBorradorPayload = {
  id: string | null;
  nombre: string;
  ejercicios: EjercicioBorradorPayload[];
};

/**
 * Guarda el día completo en una sola transacción, POR DIFERENCIA.
 *
 * No se puede borrar y recrear: `sesion_ejercicios.rutina_ejercicio_id`
 * referencia estas filas con ON DELETE SET NULL, así que borrarlas dejaría en
 * NULL el vínculo de cada entrenamiento ya registrado con la prescripción que
 * lo originó — sin error, sin constraint violada, en silencio. Los pesos
 * sobreviven pero se cae la comparación planificado/hecho.
 *
 * La diferencia (update de lo existente conservando el id, insert de lo nuevo,
 * delete de lo sobrante al final) vive en el RPC `guardar_rutina_dia`: el
 * cliente JS de Supabase no puede abrir una transacción multi-statement, así
 * que la atomicidad tiene que estar del lado de Postgres.
 */
export async function guardarRutinaDia(
  alumnoId: string,
  fecha: string,
  bloques: BloqueBorradorPayload[],
): Promise<{ bloques: BloquePlanificado[] } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const { data, error } = await supabaseAdmin.rpc("guardar_rutina_dia", {
    p_alumno_id: alumnoId,
    p_fecha: fecha,
    p_bloques: bloques,
  });

  if (error) {
    // Los `raise exception` del RPC llegan acá como message; son mensajes
    // pensados para mostrar (validaciones de series/repeticiones, pertenencia).
    return { error: error.message || "No se pudo guardar la rutina." };
  }

  type BloqueRpc = {
    id: string;
    nombre: string;
    orden: number;
    ejercicios: {
      id: string;
      ejercicioId: string;
      nombre: string;
      series: number;
      repeticiones: string;
      orden: number;
      observaciones: string | null;
    }[];
  };

  const bloquesFrescos: BloquePlanificado[] = ((data ?? []) as BloqueRpc[]).map((b) => ({
    id: b.id,
    nombre: b.nombre,
    orden: b.orden,
    ejercicios: (b.ejercicios ?? []).map((e) => ({
      id: e.id,
      ejercicioId: e.ejercicioId,
      nombre: e.nombre,
      series: e.series,
      repeticiones: e.repeticiones,
      orden: e.orden,
      observaciones: e.observaciones,
      media: [],
    })),
  }));

  return { bloques: bloquesFrescos };
}

/**
 * Duplica la rutina ya guardada de un día a otros días del mismo alumno,
 * reemplazando por completo lo que esos días tuvieran cargado. Reusa
 * `guardarRutinaDia` (mismo RPC por diferencia) con `id: null` en todo el
 * payload: al no matchear ningún id existente en el día destino, la
 * diferencia inserta todo como nuevo y borra lo que sobra — el destino
 * termina idéntico al origen. Cada copia queda independiente: editarla
 * después no afecta al día de origen ni a las demás copias.
 */
export async function duplicarRutinaDia(
  alumnoId: string,
  fechaOrigen: string,
  fechasDestino: string[],
): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };
  if (fechasDestino.length === 0) return { error: "Elegí al menos un día." };

  const rutina = await obtenerRutinaAlumno(alumnoId);
  const bloquesOrigen = rutina[fechaOrigen] ?? [];
  if (bloquesOrigen.length === 0) return { error: "Ese día no tiene ninguna rutina cargada para duplicar." };

  const payload: BloqueBorradorPayload[] = bloquesOrigen.map((b) => ({
    id: null,
    nombre: b.nombre,
    ejercicios: b.ejercicios.map((e) => ({
      id: null,
      ejercicioId: e.ejercicioId,
      series: e.series,
      repeticiones: e.repeticiones,
      observaciones: e.observaciones,
    })),
  }));

  for (const fecha of fechasDestino) {
    const resultado = await guardarRutinaDia(alumnoId, fecha, payload);
    if ("error" in resultado) return { error: `No se pudo duplicar al ${fecha}: ${resultado.error}` };
  }

  return { ok: true };
}

/**
 * Equivalente admin de `getHistorialEjercicios` (lib/rutinas.ts): los
 * récords reales del alumno (mejor peso por ejercicio, a partir de las
 * sesiones que registró desde su propia app), con `supabaseAdmin`.
 */
export async function obtenerHistorialEjerciciosAlumno(alumnoId: string): Promise<HistorialEjercicio[]> {
  if (!supabaseAdmin) return [];

  const { data } = await supabaseAdmin
    .from("sesiones")
    .select(
      "fecha, sesion_ejercicios(ejercicio_id, ejercicios(nombre), sesion_series(numero_serie, peso, repeticiones))",
    )
    .eq("alumno_id", alumnoId)
    .order("fecha", { ascending: false });

  type Row = {
    fecha: string;
    sesion_ejercicios: {
      ejercicio_id: string;
      ejercicios: { nombre: string } | { nombre: string }[] | null;
      sesion_series: { numero_serie: number; peso: number; repeticiones: number }[] | null;
    }[];
  };

  const porEjercicio = new Map<string, HistorialEjercicio>();

  for (const row of (data ?? []) as Row[]) {
    for (const se of row.sesion_ejercicios ?? []) {
      const series = (se.sesion_series ?? [])
        .map((ss) => ({ numeroSerie: ss.numero_serie, peso: Number(ss.peso), repeticiones: ss.repeticiones }))
        .sort((a, b) => a.numeroSerie - b.numeroSerie);
      if (series.length === 0) continue;

      const ejercicio = Array.isArray(se.ejercicios) ? se.ejercicios[0] : se.ejercicios;
      const nombre = ejercicio?.nombre ?? "Ejercicio";
      const maxSerie = Math.max(...series.map((s) => s.peso));

      const entrada = porEjercicio.get(se.ejercicio_id);
      if (entrada) {
        entrada.sesiones.push({ fecha: row.fecha, series });
        entrada.mejorPeso = Math.max(entrada.mejorPeso, maxSerie);
      } else {
        porEjercicio.set(se.ejercicio_id, {
          ejercicioId: se.ejercicio_id,
          nombre,
          mejorPeso: maxSerie,
          sesiones: [{ fecha: row.fecha, series }],
        });
      }
    }
  }

  return Array.from(porEjercicio.values());
}
