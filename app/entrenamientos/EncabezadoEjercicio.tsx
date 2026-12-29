import { History, MessageSquareQuote, Target } from "lucide-react";
import type { EjercicioPlanificado, UltimoRegistroEjercicio } from "@/lib/rutinas";
import { fechaCorta } from "@/lib/fecha";
import { formatearObjetivo } from "@/lib/repeticiones";
import { AvisoDelProfe } from "@/components/conversacion/AvisoDelProfe";

/**
 * Presentación de UN ejercicio: nombre, observaciones del profe y los chips de
 * objetivo y última vez. La comparten la tarjeta de ejercicio suelto
 * (`RegistrarEntrenamiento`) y cada pestaña de un grupo alternado
 * (`SelectorEjercicioGrupo`), que antes repetían este mismo bloque a mano.
 *
 * Colores de siempre: amarillo para el objetivo y verde para lo que dice el profe.
 */
export function EncabezadoEjercicio({
  ejercicio,
  ultimoRegistro,
}: {
  ejercicio: EjercicioPlanificado;
  ultimoRegistro: UltimoRegistroEjercicio | undefined;
}) {
  const objetivo = formatearObjetivo(ejercicio.series, ejercicio.repeticiones, {
    porLado: ejercicio.porLado,
    tipoMedida: ejercicio.tipoMedida,
    unidadTiempo: ejercicio.unidadTiempo,
    alFallo: ejercicio.alFallo,
    bajadas: ejercicio.bajadas,
  });

  // El kilo más alto de la última vez, para compararlo con lo que sugiere el profe.
  const pesos = ultimoRegistro?.series.map((s) => s.peso).filter((p): p is number => p !== null) ?? [];
  const ultimoPeso = pesos.length > 0 ? Math.max(...pesos) : null;

  return (
    <div className="flex flex-col gap-2.5">
      <span className="font-display text-[1.75rem] leading-none text-ink">{ejercicio.nombre}</span>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
        <span className="flex items-center gap-1.5 text-base font-bold text-ambar-light">
          <Target className="h-4 w-4" />
          Objetivo {objetivo}
        </span>
        {ultimoRegistro && (
          <span className="flex items-center gap-1.5 text-sm text-muted">
            <History className="h-4 w-4" />
            Última vez: {fechaCorta(ultimoRegistro.fecha)}
          </span>
        )}
      </div>

      {ejercicio.observaciones && (
        <p className="flex items-start gap-2.5 text-base leading-snug text-emerald-400">
          <MessageSquareQuote className="mt-0.5 h-5 w-5 shrink-0" />
          <span>{ejercicio.observaciones}</span>
        </p>
      )}

      <AvisoDelProfe rutinaEjercicioId={ejercicio.id} ejercicioId={ejercicio.ejercicioId} ultimoPeso={ultimoPeso} />
    </div>
  );
}
