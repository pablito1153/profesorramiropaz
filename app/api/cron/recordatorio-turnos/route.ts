import { NextResponse } from "next/server";
import { autorizadoParaCron } from "@/lib/cron-auth";
import { enviarRecordatorioTurno } from "@/lib/resend";
import { supabaseAdmin } from "@/lib/supabase/admin";

function fechaManana(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** Corre una vez por día (ver vercel.json): recordatorio a quien tiene turno reservado para mañana. */
export async function GET(request: Request) {
  if (!autorizadoParaCron(request)) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }
  if (!supabaseAdmin) {
    return NextResponse.json({ enviados: 0 });
  }

  const manana = fechaManana();
  const { data: turnos } = await supabaseAdmin
    .from("turnos_antropometria")
    .select("paciente_nombre, paciente_email, fecha, hora")
    .eq("estado", "reservado")
    .eq("fecha", manana)
    .not("paciente_email", "is", null);

  let enviados = 0;
  for (const t of turnos ?? []) {
    if (!t.paciente_email) continue;
    await enviarRecordatorioTurno({
      nombre: t.paciente_nombre ?? "",
      email: t.paciente_email,
      fecha: t.fecha,
      hora: String(t.hora).slice(0, 5),
    }).catch(() => {});
    enviados++;
  }

  return NextResponse.json({ enviados });
}
