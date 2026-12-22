import { Check } from "lucide-react";
import type { EjercicioPlanificado, UltimoRegistroEjercicio } from "@/lib/rutinas";
import { formatearReloj } from "@/lib/bloques-cronometrados";
import { descansoEfectivo } from "@/lib/descanso";
import { fechaCorta } from "@/lib/fecha";
import { formatearObjetivo } from "@/lib/repeticiones";
import { AvisoDelProfe } from "@/components/conversacion/AvisoDelProfe";
import { TarjetaRami } from "@/components/ritmo/Sesion";

/**
 * Presentación de UN ejercicio: nombre, qué hay que hacer en números grandes y
 * la indicación del profe. La comparten el ejercicio suelto y cada pestaña de
 * un grupo alternado (ver `CuerpoEjercicio`).
 */
export function EncabezadoEjercicio({
  ejercicio,
  numero,
  hecho,
  ultimoRegistro,
}: {
  ejercicio: EjercicioPlanificado;
  /** Posición en el día, desde 1. */
  numero: number;
  hecho: boolean;
  ultimoRegistro: UltimoRegistroEjercicio | undefined;
}) {
  // El kilo más alto de la última vez, para compararlo con lo que sugiere el profe.
  const pesos = ultimoRegistro?.series.map((s) => s.peso).filter((p): p is number => p !== null) ?? [];
  const ultimoPeso = pesos.length > 0 ? Math.max(...pesos) : null;

  // "4 series, 10 reps" cuando el plan es parejo; lo demás (variable, por tiempo, al fallo, drop set), en una sola frase.
  const parejo =
    /^\d+$/.test(ejercicio.repeticiones) && !ejercicio.bajadas && !ejercicio.alFallo && ejercicio.tipoMedida === "repeticiones";
  const objetivo = formatearObjetivo(ejercicio.series, ejercicio.repeticiones, {
    porLado: ejercicio.porLado,
    tipoMedida: ejercicio.tipoMedida,
    unidadTiempo: ejercicio.unidadTiempo,
    alFallo: ejercicio.alFallo,
    bajadas: ejercicio.bajadas,
  });
  const datos: [string, string][] = [
    ...(parejo
      ? ([
          [String(ejercicio.series), ejercicio.series === 1 ? "serie" : "series"],
          [ejercicio.repeticiones, ejercicio.porLado ? "reps por lado" : "reps"],
        ] as [string, string][])
      : ([[objetivo, "objetivo"]] as [string, string][])),
    [formatearReloj(descansoEfectivo(ejercicio.descansoSegundos) * 1000), "descanso"],
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start gap-3">
        <span
          className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-display text-xl leading-none transition-colors ${
            hecho ? "bg-emerald-600 text-ink" : "bg-ink text-night"
          }`}
        >
          {hecho ? <Check aria-label="Hecho" className="h-5 w-5" strokeWidth={3} /> : numero}
        </span>
        <h4 className="min-w-0 font-display text-[2rem] uppercase leading-[0.98] text-ink">{ejercicio.nombre}</h4>
      </div>

      <dl className="flex flex-wrap gap-x-7 gap-y-2">
        {datos.map(([valor, etiqueta]) => (
          <div key={etiqueta} className="flex flex-col-reverse justify-end">
            <dt className="text-sm text-muted">{etiqueta}</dt>
            <dd className={`font-display leading-none text-ink ${valor.length > 14 ? "text-2xl" : "text-4xl"}`}>{valor}</dd>
          </div>
        ))}
        {ultimoRegistro && (
          <div className="flex flex-col-reverse justify-end">
            <dt className="text-sm text-muted">el {fechaCorta(ultimoRegistro.fecha)}</dt>
            <dd className="font-display text-4xl leading-none text-muted">
              {ultimoPeso !== null && ultimoPeso > 0 ? `${String(ultimoPeso).replace(".", ",")} kg` : "Hecho"}
            </dd>
          </div>
        )}
      </dl>

      {ejercicio.observaciones && <TarjetaRami chica>{ejercicio.observaciones}</TarjetaRami>}

      <AvisoDelProfe rutinaEjercicioId={ejercicio.id} ejercicioId={ejercicio.ejercicioId} ultimoPeso={ultimoPeso} />
    </div>
  );
}
