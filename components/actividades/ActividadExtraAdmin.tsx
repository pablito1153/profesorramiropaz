import { Activity, Repeat } from "lucide-react";
import {
  describirDias,
  etiquetaIntensidad,
  formatearDuracion,
  nombreActividad,
  type ActividadExtra,
  type ActividadFija,
} from "@/lib/actividades-extra";
import { fechaCorta } from "@/lib/fecha";
import { nombreDiaRelativo, type ResumenSemana } from "@/lib/resumen-semanal";

/**
 * Actividad extra en la ficha del alumno (panel admin). Sólo lectura: la
 * declara, edita y borra el alumno desde su Historial. Va en ámbar, el mismo
 * color con que el alumno la ve, para no confundirla con las rutinas. Las
 * actividades fijas ("todas las semanas") se anotan solas cada día que toca;
 * esos días llevan el ícono de repetir.
 */
export function ActividadExtraAdmin({
  resumen,
  actividades,
  fijas,
  hoyISO,
}: {
  resumen: ResumenSemana;
  /** Últimos 30 días, la más reciente primero. */
  actividades: ActividadExtra[];
  fijas: ActividadFija[];
  hoyISO: string;
}) {
  const cifras = [
    { valor: String(resumen.entrenamientos), etiqueta: resumen.entrenamientos === 1 ? "Día entrenado" : "Días entrenados" },
    { valor: String(resumen.actividades), etiqueta: "Actividades extra" },
    { valor: resumen.minutosActividad > 0 ? formatearDuracion(resumen.minutosActividad) : "—", etiqueta: "Tiempo extra" },
  ];

  return (
    <section className="flex flex-col gap-4 rounded-lg bg-surface p-5 lg:col-span-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
          <Activity className="h-5 w-5 text-ambar-light" />
          Actividad extra
        </h2>
        <span className="text-xs text-muted">Declarada por el alumno</span>
      </div>

      <div className="flex flex-col gap-2">
        <h3 className="text-xs font-bold uppercase tracking-wide text-muted">
          Esta semana · {fechaCorta(resumen.desde)} al {fechaCorta(resumen.hasta)}
        </h3>
        <dl className="grid grid-cols-3 gap-2">
          {cifras.map((c) => (
            <div key={c.etiqueta} className="flex flex-col-reverse justify-end gap-1 rounded-lg bg-surface-high/60 px-3 py-2.5">
              <dt className="text-[0.6875rem] font-bold uppercase leading-tight tracking-wide text-muted [overflow-wrap:anywhere]">{c.etiqueta}</dt>
              <dd className="font-display text-2xl leading-none tabular-nums text-ink">{c.valor}</dd>
            </div>
          ))}
        </dl>
      </div>

      {fijas.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-muted">
            <Repeat className="h-3.5 w-3.5 text-ambar-light" aria-hidden="true" />
            Todas las semanas
          </h3>
          <ul className="flex flex-col gap-1">
            {fijas.map((f) => (
              <li key={f.id} className="text-sm text-ink">
                <span className="font-bold">{nombreActividad(f.tipo, f.nombre)}</span>
                <span className="text-body">
                  {" "}
                  · {describirDias(f.diasSemana)} · {formatearDuracion(f.duracionMinutos)} · Intensidad{" "}
                  {etiquetaIntensidad(f.intensidad).toLowerCase()}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-col gap-2">
        <h3 className="text-xs font-bold uppercase tracking-wide text-muted">Últimos 30 días</h3>
        {actividades.length === 0 ? (
          <p className="text-sm text-muted">No registró actividad extra en los últimos 30 días.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-surface-high">
            {actividades.map((a) => (
              <li key={a.id} className="flex flex-col gap-0.5 py-2.5 sm:flex-row sm:items-baseline sm:gap-4">
                <span className="w-24 shrink-0 text-xs font-bold text-muted">{nombreDiaRelativo(a.fecha, hoyISO)}</span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-sm text-ink">
                    <span className="font-bold">{nombreActividad(a.tipo, a.nombre)}</span>
                    {a.actividadFijaId && (
                      <Repeat
                        className="ml-1 inline h-3.5 w-3.5 align-[-0.125em] text-ambar-light"
                        aria-label="Se anotó sola (actividad fija)"
                      />
                    )}
                    <span className="text-body">
                      {" "}
                      · {formatearDuracion(a.duracionMinutos)} · Intensidad {etiquetaIntensidad(a.intensidad).toLowerCase()}
                    </span>
                  </span>
                  {a.notas && <span className="text-xs italic text-muted">{a.notas}</span>}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
