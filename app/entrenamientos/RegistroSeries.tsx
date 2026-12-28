"use client";

import { CopyCheck } from "lucide-react";
import type { EjercicioPlanificado, UltimoRegistroEjercicio } from "@/lib/rutinas";
import { serieHecha } from "@/lib/recorrido-sesion";
import {
  claveDeSerie,
  claveRecordDeHoy,
  kilosConComa,
  kilosSugeridosDeTodas,
  pesoDeLaUltimaVez,
  tramosDe,
  type ValoresCargados,
} from "@/lib/registro-serie";
import { EditorSerie, type CambiarValor } from "./EditorSerie";

/**
 * El registro de UN ejercicio: una barra vertical con un disco por serie (los
 * hechos en verde) y, al lado de cada uno, lo que se carga. Están TODAS a la
 * vista y editables, sin abrir nada: hay quien carga serie a serie y quien hace
 * todo el ejercicio y anota los kilos al final.
 */
export function RegistroSeries({
  ejercicio,
  valores,
  ultimoRegistro,
  delProfe,
  serieActual,
  onMarcarSerie,
  onCambiarValor,
}: {
  ejercicio: EjercicioPlanificado;
  valores: ValoresCargados;
  ultimoRegistro: UltimoRegistroEjercicio | undefined;
  /** Los kilos que sugirió el profe para este ejercicio, o null. */
  delProfe: number | null;
  /** La serie que toca ahora, en grande; null si están todas hechas. */
  serieActual: number | null;
  onMarcarSerie: (numeroSerie: number, hecha: boolean) => void;
  onCambiarValor: CambiarValor;
}) {
  const anteriores = ultimoRegistro?.series ?? [];
  const record = claveRecordDeHoy(ejercicio, valores, ultimoRegistro?.mejorPeso ?? null);
  const series = Array.from({ length: ejercicio.series }, (_, i) => i + 1);
  const sugeridos = kilosSugeridosDeTodas({ ejercicio, valores, anteriores, delProfe });

  // Los kilos que se ven apagados todavía no están cargados: con un toque quedan todos.
  const porCargar = Object.entries(sugeridos).filter((par): par is [string, number] => par[1] !== null && !valores[par[0]]?.peso);
  const distintos = new Set(porCargar.map(([, kilos]) => kilos));

  return (
    <div className="flex flex-col">
      <ol className="series">
        {series.map((n) => (
          <EditorSerie
            key={n}
            ejercicio={ejercicio}
            numeroSerie={n}
            valores={valores}
            hecha={serieHecha(ejercicio.id, n, valores)}
            actual={n === serieActual}
            record={record}
            sugeridoDe={(bajada) => sugeridos[claveDeSerie(ejercicio.id, n, bajada)] ?? null}
            ultimaVezDe={(bajada) => pesoDeLaUltimaVez(anteriores, n, bajada)}
            delProfe={n === 1 ? delProfe : null}
            onCambiarValor={onCambiarValor}
            onMarcar={(si) => onMarcarSerie(n, si)}
          />
        ))}
      </ol>
      {porCargar.length > 1 && (
        <button
          type="button"
          onClick={() => porCargar.forEach(([clave, kilos]) => onCambiarValor(clave, "peso", String(kilos)))}
          className="mt-1 flex min-h-12 w-fit items-center gap-2 rounded-lg text-left font-semibold text-body outline-none transition-colors hover:text-ink focus-visible:ring-2 focus-visible:ring-ink"
        >
          <CopyCheck className="h-5 w-5 shrink-0" />
          {distintos.size === 1 && tramosDe(ejercicio).length === 1
            ? `Poner ${kilosConComa(porCargar[0][1])} kg en las que faltan`
            : "Cargar los kilos de la última vez"}
        </button>
      )}
    </div>
  );
}
