"use client";

import { useCallback, useMemo, useState } from "react";
import { topeDeDias, type SemanaRacha } from "@/lib/racha";
import { formatearDuracion } from "@/lib/actividades-extra";
import { fechaCorta } from "@/lib/fecha";
import { Cifras } from "./Cifras";
import { Modelo3D } from "./Modelo3D";
import { Portada } from "./Portada";
import { SobreProfe } from "./SobreProfe";

/** La constancia del alumno: las últimas semanas en barras 3D y cuántas seguidas lleva cumpliendo la meta. */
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
  const [elegida, setElegida] = useState<number | null>(null);
  // Como texto: la página las manda en un objeto nuevo cada vez y las barras se armarían de nuevo.
  const datos = JSON.stringify(semanas);
  const crear = useCallback(
    async (canvas: HTMLCanvasElement) =>
      (await import("./barras-escena")).crearBarras(canvas, JSON.parse(datos), meta, setElegida),
    [datos, meta],
  );
  const quieto = useMemo(() => <BarrasQuietas semanas={semanas} meta={meta} />, [semanas, meta]);
  const semana = elegida === null ? null : semanas[elegida];

  return (
    <>
      <Portada
        fondo={
          <Modelo3D
            crear={crear}
            quieto={quieto}
            pista="Tocá una semana"
            recuerdo="rp-semanas-tocadas"
            className="personaje-celeste personaje-ancho"
          />
        }
        className="personaje-bajo lg:min-h-[26rem]"
      >
        <div className="pointer-events-none relative flex items-start justify-between gap-4 *:pointer-events-auto">
          <h1 className="text-base font-bold">Historial</h1>
          <SobreProfe />
        </div>
        <div className="pointer-events-none relative mt-[calc(var(--alto-personaje)+1rem)] flex flex-col gap-2 lg:mt-16 lg:max-w-[42%]">
          <p aria-hidden="true" className="min-h-6 text-base font-semibold">
            {semana
              ? `Semana del ${fechaCorta(semana.desde)}: ${semana.dias} ${semana.dias === 1 ? "día" : "días"}${meta && semana.cumplida ? ", meta cumplida" : ""}`
              : `Tus últimas ${semanas.length} semanas`}
          </p>
          <div className="flex items-end gap-4">
            <p className="ritmo-inclinado font-display text-[7.5rem] leading-[0.76] lg:text-[9rem]">{racha}</p>
            <p className="font-display text-4xl uppercase leading-[0.92]">
              {racha === 1 ? "Semana" : "Semanas"}
              <br />
              {racha === 1 ? "seguida" : "seguidas"}
            </p>
          </div>
          <p className="mt-2 text-base text-ink/90">
            {racha === 0
              ? "Esta semana puede ser la primera."
              : meta
                ? `Cumpliendo tu meta de ${meta} ${meta === 1 ? "entrenamiento semanal" : "entrenamientos semanales"}.`
                : "Entrenando todas las semanas."}
          </p>
          <ol aria-label={`Días entrenados en las últimas ${semanas.length} semanas`} className="sr-only">
            {semanas.map((s) => (
              <li key={s.desde}>
                Semana del {fechaCorta(s.desde)}: {s.dias}
              </li>
            ))}
          </ol>
        </div>
      </Portada>
      <Cifras
        datos={[
          { valor: entrenosDelMes, etiqueta: entrenosDelMes === 1 ? "Entreno este mes" : "Entrenos este mes" },
          { valor: minutosExtraDelMes > 0 ? formatearDuracion(minutosExtraDelMes) : "—", etiqueta: "Actividad extra este mes" },
        ]}
      />
    </>
  );
}

/** Las mismas barras sin 3D: mientras carga, con ahorro de datos o con "reducir movimiento". */
function BarrasQuietas({ semanas, meta }: { semanas: SemanaRacha[]; meta: number | null }) {
  const tope = topeDeDias(semanas, meta);
  return (
    <div className="barras-quietas absolute inset-x-6 bottom-6 flex h-1/2 items-end gap-2">
      {semanas.map((s) => (
        <span key={s.desde} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
          <span className="text-sm font-bold tabular-nums">{s.dias}</span>
          <span
            style={{ height: `${Math.max(6, (s.dias / tope) * 78)}%` }}
            className={`w-full -skew-x-[13deg] rounded-[3px] ${s.cumplida ? "bg-celeste-light" : "bg-ink/25"}`}
          />
        </span>
      ))}
    </div>
  );
}
