import "server-only";
import { supabaseAdmin } from "./supabase/admin";
import { fechaFinDesdeSemanas } from "./fecha";
import { cerrarCuotaVigente, crearCuotaDePeriodo, type EstadoPago } from "./finanzas";
import { esModalidad, type Modalidad } from "./finanzas-modalidad";
import { MAX_SEMANAS_A_SUMAR, sumarDias } from "./renovacion";
import { leerRutinaDelPeriodo, repetirRutina, type DiaParaCopiar } from "./rutina-admin";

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
 * Cierra el período vigente y arranca uno nuevo, en blanco o (con
 * `repetirRutina`) con la misma rutina que tenía el que se cierra.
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
  cuota: { actorAdminId: string; monto: number | null; estadoPago: EstadoPago; fechaPago?: string | null },
  opciones: {
    repetirRutina?: boolean;
    /**
     * El vencimiento que tenía el alumno en la pantalla. Si ya no coincide, otro
     * lo renovó en el medio (o se tocó dos veces): se frena antes de archivar.
     */
    finEsperado?: string | null;
  } = {},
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
  if (opciones.finEsperado !== undefined && alumno.periodo_fin !== opciones.finEsperado) return { error: PERIODO_CAMBIO };

  // Se lee antes de tocar nada: si falla, el alumno queda como estaba.
  let rutina: DiaParaCopiar[] = [];
  if (opciones.repetirRutina) {
    const leida = await leerRutinaDelPeriodo(alumnoId);
    if (leida === null) return { error: "No se pudo leer la rutina actual para repetirla. Probá de nuevo." };
    rutina = leida;
  }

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
      // Un paciente de antropometría que arranca un período ya es un alumno más.
      solo_antropometria: false,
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
  const avisos: string[] = [];
  const cierre = await cerrarCuotaVigente(alumnoId);
  if ("error" in cierre) {
    console.error("Finanzas: no se pudo cerrar la cuota anterior", cierre.error);
    avisos.push("El período se creó, pero no se pudo registrar su cuota. Revisalo en Finanzas → Estado de pagos.");
  } else {
    const cuotaNueva = await crearCuotaDePeriodo({
      actorAdminId: cuota.actorAdminId,
      alumnoId,
      periodoInicio: inicio,
      monto: cuota.monto,
      estadoPago: cuota.estadoPago,
      fechaPago: cuota.fechaPago,
    });
    if ("error" in cuotaNueva) {
      console.error("Finanzas: no se pudo crear la cuota del período", cuotaNueva.error);
      avisos.push(`El período se creó, pero no su cuota: ${cuotaNueva.error}`);
    }
  }

  if (opciones.repetirRutina) {
    const copia = await repetirRutina(alumnoId, rutina, cantidadSemanas);
    if ("error" in copia) avisos.push(`El período se creó, pero vacío: no se pudo repetir la rutina (${copia.error})`);
    else if (copia.fallidos > 0) {
      avisos.push(
        `El período se creó, pero ${copia.fallidos === 1 ? "1 día quedó" : `${copia.fallidos} días quedaron`} sin su rutina. Revisalo en la ficha.`,
      );
    } else if (copia.copiados === 0) avisos.push("El período se creó vacío: el anterior no tenía rutina para repetir.");
  }

  return avisos.length > 0 ? { ok: true, aviso: avisos.join(" ") } : { ok: true };
}

const PERIODO_CAMBIO = "Su período cambió desde que abriste la lista. Actualizá la página y fijate cómo quedó.";

/**
 * Estira el período vigente: le corre el vencimiento y le agrega las semanas
 * vacías al final. No toca la rutina cargada ni crea otra cuota: es el mismo
 * período, más largo.
 */
export async function sumarSemanas(
  alumnoId: string,
  semanas: number,
  /** Ver `finEsperado` en crearNuevoPeriodo: evita sumar dos veces. */
  finEsperado: string,
): Promise<{ ok: true; periodoFin: string } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };
  if (!Number.isInteger(semanas) || semanas < 1 || semanas > MAX_SEMANAS_A_SUMAR) {
    return { error: `Se pueden sumar entre 1 y ${MAX_SEMANAS_A_SUMAR} semanas.` };
  }

  const { data: alumno, error: errorLectura } = await supabaseAdmin
    .from("alumnos")
    .select("periodo_inicio, periodo_fin, cantidad_semanas")
    .eq("id", alumnoId)
    .maybeSingle();
  if (errorLectura) return { error: "No se pudo leer el período del alumno." };
  if (!alumno) return { error: "No se encontró el alumno." };
  if (!alumno.periodo_inicio || !alumno.periodo_fin || !alumno.cantidad_semanas) {
    return { error: "No tiene un período para estirar: hay que renovarlo." };
  }
  if (alumno.periodo_fin !== finEsperado) return { error: PERIODO_CAMBIO };

  const antes = Number(alumno.cantidad_semanas);
  // Primero las semanas: si después falla el alumno, sobra una semana vacía y
  // reintentar no la duplica. Al revés quedaría un vencimiento sin semanas.
  const { error: errorSemanas } = await supabaseAdmin.from("entrenamiento_semanas").upsert(
    Array.from({ length: semanas }, (_, i) => ({ alumno_id: alumnoId, numero_semana: antes + i + 1 })),
    { onConflict: "alumno_id,numero_semana", ignoreDuplicates: true },
  );
  if (errorSemanas) return { error: "No se pudieron agregar las semanas." };

  const periodoFin = sumarDias(alumno.periodo_fin, semanas * 7);
  const { data: actualizado, error } = await supabaseAdmin
    .from("alumnos")
    .update({ periodo_fin: periodoFin, cantidad_semanas: antes + semanas })
    .eq("id", alumnoId)
    // Sólo si nadie lo cambió recién: dos toques seguidos no suman dos veces.
    .eq("periodo_fin", finEsperado)
    .select("id");
  if (error) return { error: "No se pudo correr el vencimiento." };
  if (!actualizado || actualizado.length === 0) return { error: PERIODO_CAMBIO };
  return { ok: true, periodoFin };
}

/** Lo que hace falta mostrar de un alumno antes de renovarlo junto con otros. */
export type DatosDeRenovacion = {
  /** La última cuota con monto: la que se propone para el período nuevo. */
  monto: number | null;
  /** Días con rutina que todavía no hizo: al renovar pasan al historial. */
  diasPendientes: number;
  /** false = no hay ninguna rutina para repetir. */
  tieneRutina: boolean;
};

/** De a cuántos alumnos se consulta: la base devuelve hasta 1000 filas por vez. */
const ALUMNOS_POR_CONSULTA = 10;

export async function listarDatosDeRenovacion(alumnoIds: string[]): Promise<Record<string, DatosDeRenovacion> | null> {
  const cliente = supabaseAdmin;
  if (!cliente) return null;
  const datos: Record<string, DatosDeRenovacion> = Object.fromEntries(
    alumnoIds.map((id) => [id, { monto: null, diasPendientes: 0, tieneRutina: false }]),
  );
  const tandas = Array.from({ length: Math.ceil(alumnoIds.length / ALUMNOS_POR_CONSULTA) }, (_, i) =>
    alumnoIds.slice(i * ALUMNOS_POR_CONSULTA, (i + 1) * ALUMNOS_POR_CONSULTA),
  );
  const resultados = await Promise.all(
    tandas.map(async (ids) => {
      const [cuotas, dias] = await Promise.all([
        cliente
          .from("finanzas_mensualidades")
          .select("alumno_id, monto")
          .in("alumno_id", ids)
          .gt("monto", 0)
          .order("periodo_inicio", { ascending: false }),
        cliente
          .from("entrenamiento_dias")
          .select("alumno_id, sesiones(id), rutina_bloques(id)")
          .in("alumno_id", ids)
          .is("periodo_archivado_id", null),
      ]);
      const error = cuotas.error ?? dias.error;
      if (error) {
        console.error(`[periodos:listarDatosDeRenovacion] ${error.message}`);
        return false;
      }
      for (const c of (cuotas.data ?? []) as { alumno_id: string; monto: number }[]) {
        // Vienen de la más nueva a la más vieja: vale la primera de cada uno.
        if (datos[c.alumno_id] && datos[c.alumno_id].monto === null) datos[c.alumno_id].monto = c.monto;
      }
      // `sesiones` llega como objeto o null (hay una sola por día); se acepta también como lista.
      for (const d of (dias.data ?? []) as unknown as {
        alumno_id: string;
        sesiones: { id: string } | { id: string }[] | null;
        rutina_bloques: { id: string }[] | null;
      }[]) {
        const dato = datos[d.alumno_id];
        if (!dato || (d.rutina_bloques ?? []).length === 0) continue;
        dato.tieneRutina = true;
        const hecho = Array.isArray(d.sesiones) ? d.sesiones.length > 0 : Boolean(d.sesiones);
        if (!hecho) dato.diasPendientes += 1;
      }
      return true;
    }),
  );
  return resultados.every(Boolean) ? datos : null;
}

/** La modalidad (presencial / online) de la cuota vigente de cada alumno que la tenga marcada. */
export async function listarModalidades(): Promise<Record<string, Modalidad>> {
  if (!supabaseAdmin) return {};
  const { data, error } = await supabaseAdmin
    .from("finanzas_mensualidades")
    .select("alumno_id, modalidad")
    .eq("vigente", true)
    .not("alumno_id", "is", null)
    .not("modalidad", "is", null);
  if (error) {
    console.error(`[periodos:listarModalidades] ${error.message}`);
    return {};
  }
  const porAlumno: Record<string, Modalidad> = {};
  for (const fila of (data ?? []) as { alumno_id: string; modalidad: string }[]) {
    if (esModalidad(fila.modalidad)) porAlumno[fila.alumno_id] = fila.modalidad;
  }
  return porAlumno;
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
