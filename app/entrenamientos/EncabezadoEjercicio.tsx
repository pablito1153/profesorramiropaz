import { Hourglass } from "lucide-react";
import type { EjercicioPlanificado } from "@/lib/rutinas";
import { formatearReloj } from "@/lib/bloques-cronometrados";
import { descansoEfectivo } from "@/lib/descanso";
import { formatearBajadas, parsearBajadas } from "@/lib/drop-set";
import { aSegundos, esRepeticionesVariable, formatearTiempo, parsearRepeticiones } from "@/lib/repeticiones";

/** El objetivo dicho como lo diría el profe: "4 series de 10 reps por lado". */
function objetivoDe(ej: EjercicioPlanificado): string {
  const lado = ej.porLado ? " por lado" : "";
  const series = `${ej.series} ${ej.series === 1 ? "serie" : "series"}`;
  const bajadas = parsearBajadas(ej.bajadas);
  if (bajadas) return ej.alFallo ? `${series} de ${bajadas.length} bajadas al fallo${lado}` : `${series} de ${formatearBajadas(bajadas)} reps${lado}`;
  if (ej.alFallo) return `${series} al fallo${lado}`;
  const valores = parsearRepeticiones(ej.repeticiones);
  const cuanto =
    ej.tipoMedida === "tiempo" ? valores.map((v) => formatearTiempo(aSegundos(v, ej.unidadTiempo))).join(", ") : `${valores.join(", ")} reps`;
  return esRepeticionesVariable(ej.repeticiones) ? `${series}: ${cuanto}${lado}` : `${series} de ${cuanto}${lado}`;
}

/** Lo primero que se lee del ejercicio que se está haciendo: el nombre, qué hay que hacer y cuánto se descansa. */
export function EncabezadoEjercicio({ ejercicio }: { ejercicio: EjercicioPlanificado }) {
  return (
    <div className="flex flex-col gap-2.5 @min-[38rem]:gap-4">
      <h3 className="font-display text-[2.125rem] leading-none text-ink @min-[38rem]:text-5xl">{ejercicio.nombre}</h3>
      <p className="flex flex-wrap items-center gap-x-5 gap-y-1 text-lg font-semibold leading-snug text-ink">
        {objetivoDe(ejercicio)}
        <span className="flex items-center gap-1.5 text-body">
          <Hourglass aria-hidden="true" className="h-[1.125rem] w-[1.125rem]" strokeWidth={2.5} />
          {formatearReloj(descansoEfectivo(ejercicio.descansoSegundos) * 1000)}
          <span className="sr-only">de descanso</span>
        </span>
      </p>
    </div>
  );
}
