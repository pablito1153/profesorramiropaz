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
  const { data: turnos, error } = await supabaseAdmin
    .from("turnos_antropometria")
    .select("fecha, hora, antropometria_clientes(nombre, email)")
    .eq("estado", "reservado")
    .eq("fecha", manana);
  if (error) {
    console.error("[cron recordatorio-turnos] consulta:", error.message);
    return NextResponse.json({ error: "No se pudieron cargar los turnos." }, { status: 500 });
  }

  let enviados = 0;
  let fallidos = 0;
  const pendientes = (turnos ?? []).filter((t) => {
    const cliente = Array.isArray(t.antropometria_clientes) ? t.antropometria_clientes[0] : t.antropometria_clientes;
    return Boolean(cliente?.email);
  });
  for (let indice = 0; indice < pendientes.length; indice += 5) {
    const resultados = await Promise.allSettled(
      pendientes.slice(indice, indice + 5).map((t) => {
        const cliente = Array.isArray(t.antropometria_clientes)
          ? t.antropometria_clientes[0]!
          : t.antropometria_clientes!;
        return enviarRecordatorioTurno({
          nombre: cliente.nombre ?? "",
          email: cliente.email,
          fecha: t.fecha,
          hora: String(t.hora).slice(0, 5),
        });
      }),
    );
    enviados += resultados.filter((resultado) => resultado.status === "fulfilled").length;
    fallidos += resultados.filter((resultado) => resultado.status === "rejected").length;
  }

  return NextResponse.json({ enviados, fallidos });
}
