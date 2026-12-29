import "server-only";
import { supabaseAdmin } from "../supabase/admin";
import { listarPeriodosArchivados } from "../periodos";
import { obtenerAlumnoPorId } from "../rutina-admin";
import { armarDiasEntrada, type FilaBloque, type FilaDia } from "./mapeo";
import type { DiaEntrada, PeriodoEntrada } from "./modelo";
import type { PedidoExport } from "./tipos";

/**
 * Lectura para el PDF. Sólo lee, con el mismo cliente de admin que usa el
 * panel; el permiso se chequea antes, en el endpoint. Trae únicamente los días
 * pedidos y SIEMPRE filtrando por el alumno, así un id ajeno no devuelve nada.
 */

export type DatosExport = {
  alumno: string;
  periodo: PeriodoEntrada;
  dias: DiaEntrada[];
};

const SELECT_BLOQUES =
  "dia_id, nombre, orden, modalidad, duracion_segundos, vueltas, rutina_ejercicios(series, repeticiones, orden, observaciones, por_lado, tipo_medida, unidad_tiempo, sin_peso, al_fallo, agrupado_con_anterior, seguido_con_anterior, descanso_segundos, bajadas, ejercicios(nombre, ejercicio_media(tipo, valor)))";

export type ResultadoDatos = { ok: true; datos: DatosExport } | { ok: false; estado: 404 | 500; error: string };

export async function cargarDatosExport(pedido: PedidoExport): Promise<ResultadoDatos> {
  if (!supabaseAdmin) return { ok: false, estado: 500, error: "Falta configurar Supabase." };

  const alumno = await obtenerAlumnoPorId(pedido.alumnoId);
  if (!alumno) return { ok: false, estado: 404, error: "No encontramos al alumno." };

  let periodo: PeriodoEntrada;
  if (pedido.periodoArchivadoId) {
    const archivados = await listarPeriodosArchivados(pedido.alumnoId);
    const p = archivados.find((a) => a.id === pedido.periodoArchivadoId);
    if (!p) return { ok: false, estado: 404, error: "No encontramos ese período." };
    periodo = { numero: p.numero, inicio: p.inicio, fin: p.fin, mensaje: p.mensaje };
  } else {
    periodo = { numero: null, inicio: alumno.periodoInicio, fin: alumno.periodoFin, mensaje: alumno.mensajePeriodo };
  }

  const consultaDias = supabaseAdmin
    .from("entrenamiento_dias")
    .select("id, numero_semana, numero_dia, nombre, mensaje_previo")
    .eq("alumno_id", pedido.alumnoId)
    .in("id", pedido.diaIds);
  const { data: diaRows, error: errorDias } = await (pedido.periodoArchivadoId
    ? consultaDias.eq("periodo_archivado_id", pedido.periodoArchivadoId)
    : consultaDias.is("periodo_archivado_id", null));
  if (errorDias) {
    console.error(`[exportar-rutina] días: ${errorDias.message}`);
    return { ok: false, estado: 500, error: "No pudimos leer los días." };
  }
  // Si falta alguno, no es de este alumno o período: se rechaza todo en vez de exportar a medias.
  if ((diaRows ?? []).length !== pedido.diaIds.length) {
    return { ok: false, estado: 404, error: "Alguno de los días no existe en este período." };
  }

  const { data: bloqueRows, error: errorBloques } = await supabaseAdmin
    .from("rutina_bloques")
    .select(SELECT_BLOQUES)
    .eq("alumno_id", pedido.alumnoId)
    .in("dia_id", pedido.diaIds)
    .order("orden", { ascending: true });
  if (errorBloques) {
    console.error(`[exportar-rutina] bloques: ${errorBloques.message}`);
    return { ok: false, estado: 500, error: "No pudimos leer los ejercicios." };
  }

  const urlPublica = (ruta: string) => supabaseAdmin!.storage.from("ejercicio-media").getPublicUrl(ruta).data.publicUrl;
  const dias = armarDiasEntrada((diaRows ?? []) as FilaDia[], (bloqueRows ?? []) as unknown as FilaBloque[], urlPublica);

  return { ok: true, datos: { alumno: alumno.nombre, periodo, dias } };
}
