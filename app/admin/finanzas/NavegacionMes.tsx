import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { MESES } from "@/lib/fecha";

function mesAdyacente(anio: number, mes: number, delta: 1 | -1): string {
  const fecha = new Date(anio, mes - 1 + delta, 1);
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, "0")}`;
}

/** Selector ‹ Mes Año › de las pantallas de Finanzas; conserva la ruta y cambia solo `?mes=`. */
export function NavegacionMes({ ruta, anio, mes }: { ruta: string; anio: number; mes: number }) {
  const claseBoton =
    "rounded-full border border-surface-high p-2 text-muted transition-colors hover:border-blue-light hover:text-blue-light";
  return (
    <div className="flex items-center justify-between gap-4">
      <Link href={`${ruta}?mes=${mesAdyacente(anio, mes, -1)}`} aria-label="Mes anterior" className={claseBoton}>
        <ChevronLeft className="h-4 w-4" />
      </Link>
      <h2 className="font-display text-xl uppercase text-ink">
        {MESES[mes - 1]} {anio}
      </h2>
      <Link href={`${ruta}?mes=${mesAdyacente(anio, mes, 1)}`} aria-label="Mes siguiente" className={claseBoton}>
        <ChevronRight className="h-4 w-4" />
      </Link>
    </div>
  );
}
