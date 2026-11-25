import { Dumbbell, History, MessageSquareQuote, Target } from "lucide-react";
import type { EjercicioPlanificado, UltimoRegistroEjercicio } from "@/lib/rutinas";
import { fechaCorta } from "@/lib/fecha";
import { formatearObjetivo } from "@/lib/repeticiones";
import { claseTamanioNombre } from "@/lib/texto";
import { AvisoDelProfe } from "@/components/conversacion/AvisoDelProfe";

/**
 * Presentación de UN ejercicio: nombre, observaciones del profe y los chips de
 * objetivo y última vez. La comparten la tarjeta de ejercicio suelto
 * (`RegistrarEntrenamiento`) y cada pestaña de un grupo alternado
 * (`SelectorEjercicioGrupo`), que antes repetían este mismo bloque a mano.
 *
 * Colores de siempre: rojo de marca en el ícono, amarillo para el objetivo y
 * verde esmeralda para lo que dice el profe.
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
      <div className="flex items-center gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-blue/20 text-blue-light">
          <Dumbbell className="h-4 w-4" />
        </span>
        <span className={`min-w-0 font-extrabold leading-tight text-ink ${claseTamanioNombre(ejercicio.nombre)}`}>
          {ejercicio.nombre}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="flex items-center gap-1.5 rounded-full border border-yellow-400/30 bg-yellow-400/10 px-2.5 py-1 text-[0.6875rem] font-bold uppercase tracking-wide text-yellow-400">
          <Target className="h-3 w-3" />
          Objetivo {objetivo}
        </span>
        {ultimoRegistro && (
          <span className="flex items-center gap-1.5 rounded-full bg-ink/5 px-2.5 py-1 text-[0.6875rem] font-semibold text-muted">
            <History className="h-3 w-3 text-blue-light" />
            Última vez: {fechaCorta(ultimoRegistro.fecha)}
          </span>
        )}
      </div>

      {ejercicio.observaciones && (
        <p className="flex items-start gap-2 rounded-md border-l-2 border-emerald-500/70 bg-emerald-500/5 px-3 py-2 text-xs italic leading-relaxed text-emerald-500">
          <MessageSquareQuote className="mt-0.5 h-3.5 w-3.5 shrink-0 not-italic" />
          <span>{ejercicio.observaciones}</span>
        </p>
      )}

      <AvisoDelProfe rutinaEjercicioId={ejercicio.id} ejercicioId={ejercicio.ejercicioId} ultimoPeso={ultimoPeso} />
    </div>
  );
}
