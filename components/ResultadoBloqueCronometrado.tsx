import { CheckCircle2, MessageSquare, Timer } from "lucide-react";
import { agruparEnCorridas } from "@/lib/agrupamiento";
import {
  prescripcion,
  resumenResultado,
  type BloqueRegistrado,
  type EjercicioEjecutado,
} from "@/lib/bloques-cronometrados";
import { DESCRIPCION_RPE } from "@/lib/rpe";
import { CaraRpe } from "@/components/CaraRpe";

/**
 * Un AMRAP/EMOM ya registrado, de solo lectura: lo usan el día completado del
 * alumno (`PlanSoloLectura`) y el control del profe (`ControlDia`). Muestra la
 * COPIA guardada con el resultado (`sesion_bloques.configuracion`), no el plan
 * de hoy: si el profe después cambió el bloque, esto sigue diciendo lo que el
 * alumno realmente hizo.
 *
 * `null` en `registro` es un bloque cronometrado que el alumno no llegó a hacer.
 */
export function ResultadoBloqueCronometrado({
  registro,
  acento = "text-emerald-500",
  mensajeSinRegistro = "No registraste este bloque.",
}: {
  registro: BloqueRegistrado | null;
  /** Color del tilde y del rótulo (celeste en Historial). */
  acento?: string;
  /** El profe lee "No lo registró"; el alumno, "No registraste este bloque". */
  mensajeSinRegistro?: string;
}) {
  if (!registro) {
    return <p className="rounded-md bg-surface-high p-4 text-sm text-muted">{mensajeSinRegistro}</p>;
  }

  const totalMinutos = Math.round(registro.duracionSegundos / 60);
  const minutos = registro.modalidad === "emom" ? agruparPorMinuto(registro.ejercicios) : null;

  return (
    <div className="flex flex-col gap-3 rounded-md border border-yellow-400/25 bg-surface-high p-4">
      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-yellow-400">
        <Timer className="h-3.5 w-3.5" />
        {registro.modalidad === "amrap" ? "AMRAP" : "EMOM"} · {totalMinutos} min
        {registro.modalidad === "emom" && registro.vueltas && (
          <span className="font-semibold normal-case tracking-normal text-muted">
            ({totalMinutos / registro.vueltas} × {registro.vueltas})
          </span>
        )}
      </div>

      <div className="flex items-center gap-2">
        <CheckCircle2 className={`h-5 w-5 shrink-0 ${acento}`} />
        <span className="font-display text-3xl leading-none text-ink">{resumenResultado(registro)}</span>
      </div>

      {minutos ? (
        <div className="flex flex-col gap-1.5">
          {minutos.map((grupo, i) => (
            <p key={i} className="text-sm text-body">
              <span className="font-bold text-yellow-400">Min {i + 1}:</span> {lineaEjercicios(grupo)}
            </p>
          ))}
        </div>
      ) : (
        <p className="text-sm text-body">{lineaEjercicios(registro.ejercicios)}</p>
      )}

      {(registro.rpe !== null || registro.comentario) && (
        <div className="flex flex-col gap-1.5 border-t border-surface pt-3">
          {registro.rpe !== null && (
            <span className="flex items-center gap-2 text-sm text-body">
              <CaraRpe valor={registro.rpe} className="h-5 w-5 shrink-0" />
              Esfuerzo {registro.rpe} · {DESCRIPCION_RPE[registro.rpe]}
            </span>
          )}
          {registro.comentario && (
            <span className="flex items-start gap-2 text-sm italic text-muted">
              <MessageSquare className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              {registro.comentario}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

function lineaEjercicios(ejercicios: EjercicioEjecutado[]): string {
  return ejercicios.map((e) => `${prescripcion(e)} ${e.nombre}`).join(" · ");
}

/** La copia trae el minuto de cada ejercicio; se vuelve a agrupar por ese número. */
function agruparPorMinuto(ejercicios: EjercicioEjecutado[]): EjercicioEjecutado[][] {
  return agruparEnCorridas(
    ejercicios.map((e, i) => ({ ...e, agrupadoConAnterior: i > 0 && e.minuto !== null && e.minuto === ejercicios[i - 1].minuto })),
  );
}
