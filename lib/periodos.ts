import "server-only";
import { supabaseAdmin } from "./supabase/admin";
import { fechaFinDesdeSemanas } from "./fecha";
import { cerrarCuotaVigente, crearCuotaDePeriodo, type EstadoPago } from "./finanzas";

/**
 * Un período de entrenamiento ya cerrado. El período VIGENTE no vive acá: son
 * las columnas `periodo_inicio`/`periodo_fin`/`cantidad_semanas`/
 * `mensaje_periodo` de `alumnos` (de las que dependen la política RLS y el cron
 * de vencimiento). Esta tabla guarda sólo la foto de los que ya terminaron.
 */
export type PeriodoArchivado = {
  id: string;
  numero: number;
  inicio: string | null;
  fin: string | null;
  cantidadSemanas: number | null;
  mensaje: string | null;
  archivadoEn: string;
};

type PeriodoRow = {
  id: string;
  numero: number;
  inicio: string | null;
  fin: string | null;
  cantidad_semanas: number | null;
  mensaje: string | null;
  archivado_en: string;
};

function mapear(row: PeriodoRow): PeriodoArchivado {
  return {
    id: row.id,
    numero: row.numero,
    inicio: row.inicio,
    fin: row.fin,
    cantidadSemanas: row.cantidad_semanas,
    mensaje: row.mensaje,
    archivadoEn: row.archivado_en,
  };
}

const COLUMNAS = "id, numero, inicio, fin, cantidad_semanas, mensaje, archivado_en";

/** Los períodos cerrados de un alumno, del más nuevo al más viejo. Para el panel de admin. */
export async function listarPeriodosArchivados(alumnoId: string): Promise<PeriodoArchivado[]> {
  if (!supabaseAdmin) return [];
  const { data } = await supabaseAdmin
    .from("periodos_archivados")
    .select(COLUMNAS)
    .eq("alumno_id", alumnoId)
    .order("numero", { ascending: false });
  return ((data ?? []) as PeriodoRow[]).map(mapear);
}

/**
 * Cierra el período vigente y arranca uno nuevo en blanco.
 *
 * Lo que ya se entrenó no se toca: los días quedan marcados con el id del
 * período archivado (con sus bloques y sus sesiones colgando), así el alumno y
 * el profe los pueden seguir mirando. Las filas de `entrenamiento_semanas`, en
 * cambio, se borran: son sólo números, y las semanas de un período archivado se
 * derivan de sus días. Eso además deja intacta la unique constraint
 * (alumno, semana) de esa tabla, de la que depende el upsert de `crearDia`.
 *
 * No es atómico (el cliente JS no abre transacciones): el orden está elegido
 * para que un corte a mitad de camino no deje datos colgados sin dueño —
 * primero existe el archivo, después se le cuelgan los días.
 */
export async function crearNuevoPeriodo(
  alumnoId: string,
  inicio: string,
  cantidadSemanas: number,
  cuota: { actorAdminId: string; monto: number | null; estadoPago: EstadoPago },
): Promise<{ ok: true; aviso?: string } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };
  if (!inicio) return { error: "Elegí la fecha de inicio del período nuevo." };
  if (!Number.isInteger(cantidadSemanas) || cantidadSemanas <= 0) {
    return { error: "Elegí una cantidad de semanas válida (mayor a 0)." };
  }

  const { data: alumno } = await supabaseAdmin
    .from("alumnos")
    .select("periodo_inicio, periodo_fin, cantidad_semanas, mensaje_periodo")
    .eq("id", alumnoId)
    .maybeSingle();
  if (!alumno) return { error: "No se encontró el alumno." };

  const { count: diasDelPeriodo } = await supabaseAdmin
    .from("entrenamiento_dias")
    .select("*", { count: "exact", head: true })
    .eq("alumno_id", alumnoId)
    .is("periodo_archivado_id", null);

  // Sin período empezado ni días cargados no hay nada que guardar como
  // historial: sería un período archivado vacío ensuciando la lista.
  const hayAlgoQueArchivar = Boolean(alumno.periodo_inicio) || (diasDelPeriodo ?? 0) > 0;

  if (hayAlgoQueArchivar) {
    const { data: ultimo } = await supabaseAdmin
      .from("periodos_archivados")
      .select("numero")
      .eq("alumno_id", alumnoId)
      .order("numero", { ascending: false })
      .limit(1)
      .maybeSingle();

    const { data: archivado, error: errorArchivo } = await supabaseAdmin
      .from("periodos_archivados")
      .insert({
        alumno_id: alumnoId,
        numero: (ultimo?.numero ?? 0) + 1,
        inicio: alumno.periodo_inicio,
        fin: alumno.periodo_fin,
        cantidad_semanas: alumno.cantidad_semanas,
        mensaje: alumno.mensaje_periodo,
      })
      .select("id")
      .single();
    if (errorArchivo || !archivado) return { error: "No se pudo archivar el período anterior." };

    const { error: errorDias } = await supabaseAdmin
      .from("entrenamiento_dias")
      .update({ periodo_archivado_id: archivado.id })
      .eq("alumno_id", alumnoId)
      .is("periodo_archivado_id", null);
    if (errorDias) {
      // El archivo quedó sin días: se borra para no dejar un período fantasma.
      await supabaseAdmin.from("periodos_archivados").delete().eq("id", archivado.id);
      return { error: "No se pudieron archivar los días del período anterior." };
    }

    const { error: errorSemanas } = await supabaseAdmin
      .from("entrenamiento_semanas")
      .delete()
      .eq("alumno_id", alumnoId);
    if (errorSemanas) return { error: "No se pudieron limpiar las semanas del período anterior." };
  }

  const { error: errorAlumno } = await supabaseAdmin
    .from("alumnos")
    .update({
      periodo_inicio: inicio,
      periodo_fin: fechaFinDesdeSemanas(inicio, cantidadSemanas),
      cantidad_semanas: cantidadSemanas,
      // El mensaje era del período que se acaba de cerrar (y quedó guardado con él).
      mensaje_periodo: null,
    })
    .eq("id", alumnoId);
  if (errorAlumno) return { error: "No se pudo guardar el período nuevo." };

  const semanas = Array.from({ length: cantidadSemanas }, (_, i) => ({
    alumno_id: alumnoId,
    numero_semana: i + 1,
  }));
  const { error: errorNuevas } = await supabaseAdmin.from("entrenamiento_semanas").insert(semanas);
  if (errorNuevas) return { error: "El período se creó pero no se pudieron crear las semanas." };

  // Finanzas. La cuota del período que se acaba de archivar deja de ser la
  // vigente y queda como historial (pendiente o pagada: una deuda no se
  // pierde por renovar). Después se crea la cuota del período nuevo, a nombre
  // del dueño del alumno aunque esto lo ejecute otro admin.
  //
  // Nada de esto bloquea el período, que ya existe y es lo prioritario: si
  // falla, vuelve como aviso para que el admin lo corrija desde Finanzas.
  const cierre = await cerrarCuotaVigente(alumnoId);
  if ("error" in cierre) {
    console.error("Finanzas: no se pudo cerrar la cuota anterior", cierre.error);
    return { ok: true, aviso: "El período se creó, pero no se pudo registrar su cuota. Revisalo en Finanzas → Estado de pagos." };
  }
  const cuotaNueva = await crearCuotaDePeriodo({
    actorAdminId: cuota.actorAdminId,
    alumnoId,
    periodoInicio: inicio,
    monto: cuota.monto,
    estadoPago: cuota.estadoPago,
  });
  if ("error" in cuotaNueva) {
    console.error("Finanzas: no se pudo crear la cuota del período", cuotaNueva.error);
    return { ok: true, aviso: `El período se creó, pero no su cuota: ${cuotaNueva.error}` };
  }

  return { ok: true };
}

/**
 * Deja el período actual en blanco: borra los bloques (y en cascada sus
 * ejercicios) de los días del período vigente que todavía están pendientes.
 * Semanas, días y sesiones registradas quedan como están.
 *
 * Dos cosas que NO hace, a propósito:
 *
 * - No borra días: `sesiones.dia_id` es `on delete cascade`, así que borrar un
 *   día se llevaría puesto el entrenamiento que el alumno ya registró ahí. Esto
 *   es "me equivoqué de rutina, la cargo de nuevo", no "borremos el historial".
 * - No toca los días ya completados: el guardado del constructor rechaza
 *   escribir sobre un día con sesión, así que vaciarlos los dejaría sin plan y
 *   sin forma de volver a cargarlo (para eso está "reabrir día").
 */
export async function vaciarRutinasDelPeriodo(
  alumnoId: string,
): Promise<{ ok: true; diasVaciados: number } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const [{ data: dias }, { data: sesiones }] = await Promise.all([
    supabaseAdmin.from("entrenamiento_dias").select("id").eq("alumno_id", alumnoId).is("periodo_archivado_id", null),
    supabaseAdmin.from("sesiones").select("dia_id").eq("alumno_id", alumnoId),
  ]);

  const completados = new Set((sesiones ?? []).map((s: { dia_id: string }) => s.dia_id));
  const ids = (dias ?? []).map((d: { id: string }) => d.id).filter((id) => !completados.has(id));
  if (ids.length === 0) return { ok: true, diasVaciados: 0 };

  const { error } = await supabaseAdmin.from("rutina_bloques").delete().in("dia_id", ids);
  if (error) return { error: "No se pudieron borrar las rutinas." };

  return { ok: true, diasVaciados: ids.length };
}
