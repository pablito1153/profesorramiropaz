import { NextResponse } from "next/server";
import { autorizadoParaCron } from "@/lib/cron-auth";
import { hoyArgentina, fechaISO } from "@/lib/fecha";
import { enviarRecordatorioTurno } from "@/lib/resend";
import { supabaseAdmin } from "@/lib/supabase/admin";

function fechaManana(): string {
  const d = hoyArgentina();
  d.setDate(d.getDate() + 1);
  return fechaISO(d);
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
    .select("fecha, hora, antropometria_clientes(nombre, email)")
    .eq("estado", "reservado")
    .eq("fecha", manana);

  let enviados = 0;
  for (const t of turnos ?? []) {
    const cliente = Array.isArray(t.antropometria_clientes) ? t.antropometria_clientes[0] : t.antropometria_clientes;
    if (!cliente?.email) continue;
    await enviarRecordatorioTurno({
      nombre: cliente.nombre ?? "",
      email: cliente.email,
      fecha: t.fecha,
      hora: String(t.hora).slice(0, 5),
    }).catch(() => {});
    enviados++;
  }

  return NextResponse.json({ enviados });
}
