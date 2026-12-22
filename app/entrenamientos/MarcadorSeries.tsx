"use client";

import { createContext, useContext, useState } from "react";
import { Check, History, Minus, Plus, Table2, Timer, Trophy } from "lucide-react";
import type { EjercicioPlanificado, UltimoRegistroEjercicio } from "@/lib/rutinas";
import { formatearReloj } from "@/lib/bloques-cronometrados";
import { descansoEfectivo } from "@/lib/descanso";
import { normalizarDecimal } from "@/lib/numero";
import { pesoDeFila, serieRecordDeHoy } from "@/lib/progreso";
import { SERIE_VACIA, type ValorSerie } from "./CampoCargaSerie";
import { TablaSeriesEjercicio } from "./TablaSeriesEjercicio";

/** Arranca el descanso a mano; null donde no corresponde (la vista previa del profe). */
export const DescansoManual = createContext<((segundos: number) => void) | null>(null);

type Props = {
  ejercicio: EjercicioPlanificado;
  valores: Record<string, ValorSerie>;
  ultimoRegistro: UltimoRegistroEjercicio | undefined;
  onCambiarValor: (clave: string, campo: keyof ValorSerie, valor: string) => void;
};

/**
 * Las series de un ejercicio, de a una y en grande. Los drop sets y los
 * ejercicios por tiempo siguen en su tabla (tienen varios campos por serie), y
 * cualquiera se puede pasar a la tabla para ver todo junto.
 */
export function SeriesEjercicio(props: Props) {
  const [enTabla, setEnTabla] = useState(false);
  const soloTabla = Boolean(props.ejercicio.bajadas) || props.ejercicio.tipoMedida === "tiempo";
  return (
    <div className="flex flex-col gap-3">
      {soloTabla || enTabla ? <TablaSeriesEjercicio {...props} /> : <Marcador {...props} />}
      {!soloTabla && (
        <button
          type="button"
          onClick={() => setEnTabla((v) => !v)}
          className="flex min-h-8 items-center gap-1.5 self-end text-xs font-bold text-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-light"
        >
          <Table2 className="h-3.5 w-3.5" />
          {enTabla ? "Ver una serie a la vez" : "Ver todas las series"}
        </button>
      )}
    </div>
  );
}

function Marcador({ ejercicio, valores, ultimoRegistro, onCambiarValor }: Props) {
  const iniciarDescanso = useContext(DescansoManual);
  const numeros = Array.from({ length: ejercicio.series }, (_, i) => i + 1);
  const clave = (n: number) => `${ejercicio.id}-${n}`;
  const valorDe = (n: number) => valores[clave(n)] ?? SERIE_VACIA;

  // La serie elegida a mano (para corregirla); si no, la primera que falta.
  const [elegida, setElegida] = useState<number | null>(null);
  const pendiente = numeros.find((n) => !valorDe(n).completa) ?? null;
  const actual = elegida ?? pendiente;
  const hechas = numeros.filter((n) => valorDe(n).completa);

  const anterior = (n: number) => {
    const series = ultimoRegistro?.series ?? [];
    return series.find((s) => s.numeroSerie === n) ?? series[series.length - 1] ?? null;
  };
  // El kilo que se propone: el de la serie que acaba de hacer hoy o, si es la primera, el de la última vez.
  const sugerido = (n: number): number | null => {
    if (ejercicio.sinPeso) return null;
    const deLaUltimaVez = anterior(n)?.peso ?? null;
    if (deLaUltimaVez !== null && deLaUltimaVez > 0) return deLaUltimaVez;
    return n > 1 ? pesoDeFila(valorDe(n - 1).peso) : null;
  };
  const serieRecord = ejercicio.sinPeso
    ? null
    : serieRecordDeHoy(
        numeros.map((n) => ({ numeroSerie: n, peso: pesoDeFila(valorDe(n).peso), repeticiones: 0 })),
        ultimoRegistro?.mejorPeso ?? null,
      );

  function guardar(n: number) {
    // Lo que ve en grande es lo que se guarda, también el kilo propuesto que no tocó.
    const propuesto = sugerido(n);
    if (valorDe(n).peso === "" && propuesto !== null) onCambiarValor(clave(n), "peso", String(propuesto));
    if (!valorDe(n).completa) onCambiarValor(clave(n), "completa", "1");
    setElegida(null);
  }

  const resumen = (n: number) => {
    const v = valorDe(n);
    return ejercicio.sinPeso ? `${v.repeticiones || "–"} reps` : `${v.peso ? `${v.peso} kg` : "Sin kg"} × ${v.repeticiones || "–"}`;
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Lo que viaja al terminar: todas las series, se vea la que se vea. */}
      {numeros.map((n) => (
        <span key={n} hidden>
          {!ejercicio.sinPeso && <input type="hidden" name={`peso-${clave(n)}`} value={valorDe(n).peso} />}
          <input type="hidden" name={`reps-${clave(n)}`} value={valorDe(n).repeticiones} />
        </span>
      ))}

      {actual !== null ? (
        <>
          <div className="ritmo-marcador -mx-4 px-5 pb-10 pt-9 text-ink">
            <div className="flex items-center justify-between gap-3">
              <p className="font-display text-3xl uppercase leading-none tracking-tight" aria-live="polite">
                Serie {actual} de {ejercicio.series}
              </p>
              <span aria-hidden="true" className="flex w-28 -skew-x-[16deg] gap-1.5">
                {numeros.map((n) => (
                  <i
                    key={n}
                    className={`h-1.5 flex-1 ${valorDe(n).completa ? "bg-white" : n === actual ? "ring-1 ring-inset ring-white" : "bg-black/30"}`}
                  />
                ))}
              </span>
            </div>
            <div className={`mt-3 grid ${ejercicio.sinPeso ? "" : "grid-cols-2 divide-x divide-white/30"}`}>
              {!ejercicio.sinPeso && (
                <Cifra
                  unidad={serieRecord === actual ? "¡récord de kilos!" : "kilos"}
                  record={serieRecord === actual}
                  etiqueta={`Kilos, serie ${actual} de ${ejercicio.nombre}`}
                  valor={valorDe(actual).peso}
                  propuesto={sugerido(actual)}
                  decimal
                  onCambiar={(v) => onCambiarValor(clave(actual), "peso", v)}
                />
              )}
              <Cifra
                unidad={ejercicio.porLado ? "reps por lado" : "repeticiones"}
                etiqueta={`Repeticiones, serie ${actual} de ${ejercicio.nombre}`}
                valor={valorDe(actual).repeticiones}
                propuesto={null}
                onCambiar={(v) => onCambiarValor(clave(actual), "repeticiones", v)}
              />
            </div>
          </div>
          <div className="flex gap-4 px-2">
            <button
              type="button"
              onClick={() => guardar(actual)}
              className="corte corte-blanco flex min-h-16 flex-1 items-center justify-center gap-2.5 font-display text-3xl uppercase leading-none text-blue"
            >
              <Check className="h-6 w-6" strokeWidth={2.5} />
              {valorDe(actual).completa ? "Listo" : "Guardar serie"}
            </button>
            {iniciarDescanso && (
              <button
                type="button"
                onClick={() => iniciarDescanso(descansoEfectivo(ejercicio.descansoSegundos))}
                aria-label="Empezar el descanso"
                className="corte corte-tenue flex w-24 items-center justify-center gap-1.5 font-display text-2xl leading-none text-ink"
              >
                <Timer className="h-5 w-5" />
                {formatearReloj(descansoEfectivo(ejercicio.descansoSegundos) * 1000)}
              </button>
            )}
          </div>
        </>
      ) : (
        <p className="corte corte-verde mx-2 flex min-h-16 items-center justify-center gap-2.5 font-display text-3xl uppercase leading-none text-emerald-300" role="status">
          <Check className="h-6 w-6" strokeWidth={2.5} />
          Ejercicio completo
        </p>
      )}

      {hechas.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-muted">
          Hechas
          {hechas.map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setElegida(n)}
              aria-label={`Corregir la serie ${n}: ${resumen(n)}`}
              className="corte corte-verde flex min-h-8 items-center gap-2 px-2.5 text-xs font-bold tabular-nums text-emerald-300"
            >
              <span>{n}</span>
              {resumen(n)}
              {serieRecord === n && <Trophy className="h-3 w-3 text-yellow-400" />}
            </button>
          ))}
        </div>
      )}

      {actual !== null && anterior(actual) && (
        <p className="flex items-center justify-between gap-3 text-sm text-muted">
          <span className="flex items-center gap-2">
            <History className="h-4 w-4" />
            Última sesión
          </span>
          <span className="font-bold text-ink">
            {!ejercicio.sinPeso && `${anterior(actual)!.peso === null ? "Sin kg" : `${String(anterior(actual)!.peso).replace(".", ",")} kg`} × `}
            {anterior(actual)!.repeticiones} reps
          </span>
        </p>
      )}
    </div>
  );
}

/** Un número gigante que se escribe tocándolo o se ajusta de a uno con − y +. */
function Cifra({
  unidad,
  etiqueta,
  valor,
  propuesto,
  decimal = false,
  record = false,
  onCambiar,
}: {
  unidad: string;
  etiqueta: string;
  valor: string;
  propuesto: number | null;
  decimal?: boolean;
  record?: boolean;
  onCambiar: (valor: string) => void;
}) {
  const visible = valor !== "" ? valor : propuesto !== null ? String(propuesto) : "";
  function sumar(paso: 1 | -1) {
    const nuevo = Math.max(0, (Number(visible) || 0) + paso);
    onCambiar(String(Math.round(nuevo * 100) / 100));
  }
  // Más caracteres, letra más chica: "102.5" tiene que entrar en media pantalla.
  const tamanio = visible.length > 4 ? "text-6xl" : visible.length > 2 ? "text-7xl" : "text-8xl";
  return (
    <div className="flex min-w-0 flex-col items-center px-2 text-center">
      <input
        type="text"
        inputMode={decimal ? "decimal" : "numeric"}
        autoComplete="off"
        value={visible}
        placeholder="–"
        onFocus={(e) => e.target.select()}
        onChange={(e) => onCambiar(decimal ? normalizarDecimal(e.target.value) : e.target.value.replace(/\D/g, ""))}
        aria-label={etiqueta}
        className={`h-24 w-full min-w-0 rounded-md bg-transparent text-center font-display leading-none text-ink outline-none placeholder:text-ink/50 focus:bg-black/15 ${tamanio}`}
      />
      <span className="flex items-center gap-1.5 text-sm font-bold">
        {record && <Trophy className="h-4 w-4 text-yellow-300" />}
        {unidad}
      </span>
      <span className="mt-3 flex w-full gap-1.5 px-1.5">
        <button type="button" onClick={() => sumar(-1)} aria-label={`Restar 1: ${etiqueta}`} className="corte corte-hondo flex h-12 flex-1 items-center justify-center">
          <Minus className="h-5 w-5" strokeWidth={3} />
        </button>
        <button type="button" onClick={() => sumar(1)} aria-label={`Sumar 1: ${etiqueta}`} className="corte corte-blanco flex h-12 flex-1 items-center justify-center text-blue">
          <Plus className="h-5 w-5" strokeWidth={3} />
        </button>
      </span>
    </div>
  );
}
