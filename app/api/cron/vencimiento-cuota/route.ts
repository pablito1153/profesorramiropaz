import { NextResponse } from "next/server";
import { autorizadoParaCron } from "@/lib/cron-auth";
import { hoyArgentina, fechaISO } from "@/lib/fecha";
import { DIAS_AVISO_VENCIMIENTO } from "@/lib/rutina-admin";
import { enviarAvisoVencimiento } from "@/lib/resend";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { limpiarAudiosHuerfanos, limpiarVideosHuerfanos } from "@/lib/limpiar-videos-server";
import { reconciliarComentarios } from "@/lib/conversaciones-server";
import { lineaDeLogSincronizacion } from "@/lib/conversaciones";

function fechaEnNDias(n: number): string {
  const d = hoyArgentina();
  d.setDate(d.getDate() + n);
  return fechaISO(d);
}

/**
 * Corre una vez por día (ver vercel.json). Manda el aviso de vencimiento a
 * los alumnos activos cuyo periodo_fin cae justo hoy + DIAS_AVISO_VENCIMIENTO
 * — al ser una igualdad exacta de fecha, cada alumno recibe el aviso una
 * sola vez por período (el cron del día siguiente ya no los vuelve a matchear).
 */
export async function GET(request: Request) {
  if (!autorizadoParaCron(request)) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }
  if (!supabaseAdmin) {
    return NextResponse.json({ enviados: 0 });
  }

  // Aprovecha este cron diario (Vercel Hobby limita la cantidad de crons) para
  // liberar los archivos de video con más de 15 días (el mensaje queda). Si
  // falla no frena los avisos.
  try {
    const limpieza = await limpiarVideosHuerfanos();
    if (limpieza.error) console.error("[cron vencimiento-cuota] limpieza de videos:", limpieza.error);
  } catch (error) {
    console.error("[cron vencimiento-cuota] limpieza de videos:", error);
  }
  try {
    const limpieza = await limpiarAudiosHuerfanos();
    if (limpieza.error) console.error("[cron vencimiento-cuota] limpieza de audios:", limpieza.error);
  } catch (error) {
    console.error("[cron vencimiento-cuota] limpieza de audios:", error);
  }

  // Y para poner la conversación de acuerdo con los comentarios por si un
  // trigger falló (raro: el guardado nunca se frena por eso). No frena nada.
  const reconciliados = await reconciliarComentarios();
  if (reconciliados && (reconciliados.creados > 0 || reconciliados.retirados > 0)) {
    console.warn(
      `[cron vencimiento-cuota] ${lineaDeLogSincronizacion("reconciliado", `creados ${reconciliados.creados}, retirados ${reconciliados.retirados}`)}`,
    );
  }

  const objetivo = fechaEnNDias(DIAS_AVISO_VENCIMIENTO);
  const { data: alumnos, error } = await supabaseAdmin
    .from("alumnos")
    .select("nombre, email, periodo_fin")
    .eq("activo", true)
    // Los alumnos de control no tienen mail real (lib/alumnos-control.ts).
    .eq("es_control", false)
    .eq("periodo_fin", objetivo);
  if (error) {
    console.error("[cron vencimiento-cuota] consulta:", error.message);
    return NextResponse.json({ error: "No se pudieron cargar los alumnos." }, { status: 500 });
  }

  let enviados = 0;
  let fallidos = 0;
  for (let indice = 0; indice < (alumnos ?? []).length; indice += 5) {
    const resultados = await Promise.allSettled(
      (alumnos ?? []).slice(indice, indice + 5).map((alumno) =>
        enviarAvisoVencimiento({
          nombre: alumno.nombre,
          email: alumno.email,
          periodoFin: alumno.periodo_fin,
        }),
      ),
    );
    enviados += resultados.filter((resultado) => resultado.status === "fulfilled").length;
    fallidos += resultados.filter((resultado) => resultado.status === "rejected").length;
  }

  return NextResponse.json({ enviados, fallidos });
}
