import { NextResponse } from "next/server";
import { enviarConfirmacionTurno } from "@/lib/resend";

/**
 * Envía el mail de confirmación de turno. Corre en el servidor: acá y
 * solo acá se puede usar la API key de Resend sin exponerla al navegador.
 * Best-effort desde el cliente — si esto falla, la reserva ya está hecha
 * en la base, no se rompe el flujo.
 */
export async function POST(request: Request) {
  const { nombre, email, fecha, hora } = await request.json();

  if (!nombre || !email || !fecha || !hora) {
    return NextResponse.json({ ok: false, error: "Faltan datos" }, { status: 400 });
  }

  try {
    await enviarConfirmacionTurno({ nombre, email, fecha, hora });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Error enviando confirmación de turno:", error);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
