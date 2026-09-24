import { getTurnosDisponibles, type Turno } from "@/lib/turnos";
import { TurnosPageClient } from "./TurnosPageClient";

// La disponibilidad cambia durante el día; no debe quedar congelada en el build.
export const dynamic = "force-dynamic";

export default async function TurnosPage() {
  let turnos: Turno[] = [];
  let errorCarga = false;

  try {
    turnos = await getTurnosDisponibles();
  } catch {
    errorCarga = true;
  }

  return <TurnosPageClient turnosIniciales={turnos} errorCargaInicial={errorCarga} />;
}
