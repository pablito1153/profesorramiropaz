import type { SemanaRacha } from "@/lib/racha";
import { fechaCorta } from "@/lib/fecha";
import { Portada } from "./Portada";
import { SobreProfe } from "./SobreProfe";

/** La constancia del alumno: semanas seguidas cumpliendo la meta y las últimas ocho en barras. */
export function PortadaHistorial({
  racha,
  semanas,
  meta,
  entrenosDelMes,
  extrasDelMes,
}: {
  racha: number;
  semanas: SemanaRacha[];
  meta: number | null;
  entrenosDelMes: number;
  extrasDelMes: number;
}) {
  const tope = Math.max(meta ?? 1, ...semanas.map((s) => s.dias), 1);
  return (
    <Portada>
      <div className="relative flex items-start justify-between gap-4">
        <h1 className="font-display text-4xl uppercase leading-none tracking-tight">Tu constancia</h1>
        <SobreProfe />
      </div>
      <div className="relative mt-5 flex items-end gap-4">
        <p className="ritmo-inclinado font-display text-[8rem] leading-[0.8]">{racha}</p>
        <div className="pb-1">
          <p className="font-display text-3xl uppercase leading-none tracking-tight">
            {racha === 1 ? "semana seguida" : "semanas seguidas"}
          </p>
          <p className="mt-1.5 text-sm">
            {racha === 0
              ? "Esta semana puede ser la primera."
              : meta
                ? `Cumpliendo tu meta de ${meta} por semana.`
                : "Entrenando todas las semanas."}
          </p>
        </div>
      </div>
      <ol aria-label="Días entrenados en las últimas ocho semanas" className="relative mt-7 flex h-24 items-end gap-2.5 px-2">
        {semanas.map((s) => (
          <li key={s.desde} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
            <span className="text-xs font-bold tabular-nums">
              <span className="sr-only">Semana del {fechaCorta(s.desde)}: </span>
              {s.dias}
            </span>
            <span
              aria-hidden="true"
              style={{ height: `${Math.max(6, (s.dias / tope) * 72)}%` }}
              className={`w-full -skew-x-[13deg] rounded-[3px] ${s.cumplida ? "bg-white" : "bg-black/30"}`}
            />
          </li>
        ))}
      </ol>
      <dl className="relative mt-5 flex gap-8">
        {[
          [entrenosDelMes, "Entrenos este mes"],
          [extrasDelMes, "Actividad extra"],
        ].map(([valor, etiqueta]) => (
          <div key={etiqueta} className="flex flex-row-reverse items-center justify-end gap-2">
            <dt className="text-sm leading-tight">{etiqueta}</dt>
            <dd className="font-display text-4xl leading-none tabular-nums">{valor}</dd>
          </div>
        ))}
      </dl>
    </Portada>
  );
}
