import { Play } from "lucide-react";
import type { EjercicioPlanificado, MediaEjercicio, UltimoRegistroEjercicio } from "@/lib/rutinas";
import { formatearReloj } from "@/lib/bloques-cronometrados";
import { descansoEfectivo } from "@/lib/descanso";
import { formatearObjetivo } from "@/lib/repeticiones";
import { AvisoDelProfe } from "@/components/conversacion/AvisoDelProfe";
import { TarjetaRami } from "@/components/ritmo/Sesion";

/**
 * Presentación de UN ejercicio: objetivo y descanso, nombre en grande y la
 * tarjeta de Rami con su indicación y el botón para ver el video. La comparten
 * el ejercicio suelto (`RegistrarEntrenamiento`) y cada pestaña de un grupo
 * alternado (`SelectorEjercicioGrupo`).
 */
export function EncabezadoEjercicio({
  ejercicio,
  ultimoRegistro,
  onAmpliar,
}: {
  ejercicio: EjercicioPlanificado;
  ultimoRegistro: UltimoRegistroEjercicio | undefined;
  onAmpliar: (media: MediaEjercicio, disparador: HTMLElement) => void;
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

  const demo = ejercicio.media[0];
  // "4 series × 10 reps" se lee mejor que "4x10"; lo que varía por serie, por tiempo o al fallo queda como siempre.
  const enPalabras =
    /^\d+$/.test(ejercicio.repeticiones) && !ejercicio.bajadas && !ejercicio.alFallo && ejercicio.tipoMedida === "repeticiones"
      ? `${ejercicio.series} ${ejercicio.series === 1 ? "serie" : "series"} × ${ejercicio.repeticiones} reps${ejercicio.porLado ? " por lado" : ""}`
      : null;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <p className="text-[0.6875rem] font-extrabold uppercase tracking-[0.12em] text-blue-light">
          {enPalabras ?? objetivo}
          <span className="px-2">/</span>
          {formatearReloj(descansoEfectivo(ejercicio.descansoSegundos) * 1000)} de descanso
        </p>
        <h3 className="font-display text-[2.75rem] uppercase leading-[0.95] tracking-tight text-ink">{ejercicio.nombre}</h3>
      </div>

      {(ejercicio.observaciones || demo) && (
        <TarjetaRami
          titulo="Rami · Técnica"
          accion={
            demo && (
              // `<span role="button">` y no `<button>`: en la vista previa del profe todo vive en un
              // `<fieldset disabled>`, y mirar la demo no es cargar nada (igual que en CarruselDemo).
              <span
                role="button"
                tabIndex={0}
                onClick={(e) => onAmpliar(demo, e.currentTarget)}
                onKeyDown={(e) => {
                  if (e.key !== "Enter" && e.key !== " ") return;
                  e.preventDefault();
                  onAmpliar(demo, e.currentTarget);
                }}
                aria-label={`Ver cómo se hace ${ejercicio.nombre}`}
                className="corte mr-1.5 flex h-12 w-14 shrink-0 cursor-pointer items-center justify-center text-ink"
              >
                <Play className="h-5 w-5" fill="currentColor" />
              </span>
            )
          }
        >
          {ejercicio.observaciones ?? "Mirá cómo se hace antes de empezar."}
        </TarjetaRami>
      )}

      <AvisoDelProfe rutinaEjercicioId={ejercicio.id} ejercicioId={ejercicio.ejercicioId} ultimoPeso={ultimoPeso} />
    </div>
  );
}
