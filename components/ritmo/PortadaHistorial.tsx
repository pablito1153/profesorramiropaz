import type { SemanaRacha } from "@/lib/racha";
import { formatearDuracion } from "@/lib/actividades-extra";
import { fechaCorta } from "@/lib/fecha";
import { Portada } from "./Portada";
import { SobreProfe } from "./SobreProfe";

/** La constancia del alumno: semanas seguidas cumpliendo la meta y las últimas ocho en barras. */
export function PortadaHistorial({
  racha,
  semanas,
  meta,
  entrenosDelMes,
  minutosExtraDelMes,
}: {
  racha: number;
  semanas: SemanaRacha[];
  meta: number | null;
  entrenosDelMes: number;
  minutosExtraDelMes: number;
}) {
  const tope = Math.max(meta ?? 1, ...semanas.map((s) => s.dias), 1);
  return (
    <>
    <Portada>
      <div className="relative flex items-start justify-between gap-4">
        <h1 className="font-display text-5xl uppercase leading-none tracking-tight">Historial</h1>
        <SobreProfe />
      </div>
      <div className="relative mt-6 flex items-center gap-5">
        <p className="ritmo-inclinado font-display text-[9rem] leading-[0.85]">{racha}</p>
        <div className="pb-1">
          <p className="font-display text-[2.5rem] uppercase leading-[0.95] tracking-tight">
            {racha === 1 ? "Semana" : "Semanas"}
            <br />
            {racha === 1 ? "seguida" : "seguidas"}
          </p>
          <p className="mt-1.5 text-sm">
            {racha === 0
              ? "Esta semana puede ser la primera."
              : meta
                ? `Cumpliendo tu meta de ${meta} ${meta === 1 ? "entrenamiento semanal" : "entrenamientos semanales"}.`
                : "Entrenando todas las semanas."}
          </p>
        </div>
      </div>
      <p aria-hidden="true" className="relative mt-7 flex justify-between text-sm">
        <span className="text-[0.6875rem] font-extrabold uppercase tracking-[0.12em]">Últimas {semanas.length} semanas</span>
        {meta && <span>Meta · {meta}</span>}
      </p>
      <ol aria-label="Días entrenados en las últimas ocho semanas" className="relative mt-2 flex h-24 items-end gap-2.5 px-2">
        {semanas.map((s) => (
          <li key={s.desde} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
            <span className="text-xs font-bold tabular-nums">
              <span className="sr-only">Semana del {fechaCorta(s.desde)}: </span>
              {s.dias}
            </span>
            <span
              aria-hidden="true"
              style={{ height: `${Math.max(6, (s.dias / tope) * 72)}%` }}
              className={`w-full -skew-x-[13deg] rounded-[3px] ${s.cumplida ? "bg-white" : "bg-white/30"}`}
            />
          </li>
        ))}
      </ol>
    </Portada>
    <dl className="grid grid-cols-2 divide-x divide-surface-high border-y border-surface-high py-4">
      {[
        [String(entrenosDelMes), entrenosDelMes === 1 ? "Entreno este mes" : "Entrenos este mes"],
        [minutosExtraDelMes > 0 ? formatearDuracion(minutosExtraDelMes) : "—", "Actividad extra este mes"],
      ].map(([valor, etiqueta]) => (
        <div key={etiqueta} className="flex flex-col-reverse justify-end gap-1.5 pl-5 first:pl-0">
          <dt className="text-sm text-muted">{etiqueta}</dt>
          <dd className="font-display text-4xl uppercase leading-none tracking-tight tabular-nums text-ink">{valor}</dd>
        </div>
      ))}
    </dl>
    </>
  );
}
