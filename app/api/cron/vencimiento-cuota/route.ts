import { NextResponse } from "next/server";
import { autorizadoParaCron } from "@/lib/cron-auth";
import { hoyArgentina, fechaISO } from "@/lib/fecha";
import { DIAS_AVISO_VENCIMIENTO } from "@/lib/rutina-admin";
import { enviarAvisoVencimiento } from "@/lib/resend";
import { supabaseAdmin } from "@/lib/supabase/admin";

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

  const objetivo = fechaEnNDias(DIAS_AVISO_VENCIMIENTO);
  const { data: alumnos } = await supabaseAdmin
    .from("alumnos")
    .select("nombre, email, periodo_fin")
    .eq("activo", true)
    .eq("periodo_fin", objetivo);

  let enviados = 0;
  for (const a of alumnos ?? []) {
    await enviarAvisoVencimiento({ nombre: a.nombre, email: a.email, periodoFin: a.periodo_fin }).catch(() => {});
    enviados++;
  }

  return NextResponse.json({ enviados });
}
