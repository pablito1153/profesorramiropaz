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
    <Portada toma="correr" celeste>
      <div className="relative flex items-start justify-between gap-4">
        <h1 className="text-base font-bold">Historial</h1>
        <SobreProfe />
      </div>
      <div className="relative mt-36 flex flex-col gap-7 lg:mt-8 lg:max-w-[46%]">
        <div className="flex items-end gap-4">
          <p className="ritmo-inclinado font-display text-[9rem] leading-[0.72]">{racha}</p>
          <p className="font-display text-4xl uppercase leading-[0.92]">
            {racha === 1 ? "Semana" : "Semanas"}
            <br />
            {racha === 1 ? "seguida" : "seguidas"}
          </p>
        </div>
        <p className="text-base text-ink/90">
          {racha === 0
            ? "Esta semana puede ser la primera."
            : meta
              ? `Cumpliendo tu meta de ${meta} ${meta === 1 ? "entrenamiento semanal" : "entrenamientos semanales"}.`
              : "Entrenando todas las semanas."}
        </p>
        <div>
          <ol aria-label="Días entrenados en las últimas ocho semanas" className="flex h-24 items-end gap-2 px-2">
            {semanas.map((s) => (
              <li key={s.desde} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                <span className="text-sm font-bold tabular-nums">
                  <span className="sr-only">Semana del {fechaCorta(s.desde)}: </span>
                  {s.dias}
                </span>
                <span
                  aria-hidden="true"
                  style={{ height: `${Math.max(6, (s.dias / tope) * 70)}%` }}
                  className={`w-full -skew-x-[13deg] rounded-[3px] ${s.cumplida ? "bg-celeste-light" : "bg-ink/25"}`}
                />
              </li>
            ))}
          </ol>
          <p aria-hidden="true" className="mt-2.5 text-sm text-ink/80">
            Días entrenados, últimas {semanas.length} semanas
          </p>
        </div>
      </div>
    </Portada>
    <dl className="grid grid-cols-2 gap-3">
      {[
        [String(entrenosDelMes), entrenosDelMes === 1 ? "Entreno este mes" : "Entrenos este mes"],
        [minutosExtraDelMes > 0 ? formatearDuracion(minutosExtraDelMes) : "—", "Actividad extra este mes"],
      ].map(([valor, etiqueta]) => (
        <div key={etiqueta} className="flex flex-col-reverse justify-end gap-1.5 rounded-2xl bg-surface p-4 lg:p-5">
          <dt className="text-sm text-muted">{etiqueta}</dt>
          <dd className="font-display text-4xl uppercase leading-none tabular-nums lg:text-5xl text-ink">{valor}</dd>
        </div>
      ))}
    </dl>
    </>
  );
}
