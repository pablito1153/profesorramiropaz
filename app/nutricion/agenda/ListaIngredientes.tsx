"use client";

import { useMemo, useState } from "react";
import { Check, Info, ShoppingBasket } from "lucide-react";
import type { RecetaNutricion } from "@/lib/nutricion";
import type { ComidaAgenda } from "@/lib/nutricion-agenda";
import { diaLargo, diasDeLaSemana, diasDelMes, MESES } from "@/lib/fecha";
import { juntarIngredientes, type RecetaConIngredientes } from "@/lib/lista-ingredientes";
import { HojaInferior } from "@/components/HojaInferior";
import { etiquetaSemana } from "./CalendarioSemana";

export type PeriodoLista = "dia" | "semana" | "mes";

const PERIODOS: { valor: PeriodoLista; etiqueta: string }[] = [
  { valor: "dia", etiqueta: "Día" },
  { valor: "semana", etiqueta: "Semana" },
  { valor: "mes", etiqueta: "Mes" },
];

const CLAVE_STORAGE = "mis-comidas:tildados";
/** Períodos que se recuerdan; el resto se descarta para que el storage no crezca para siempre. */
const MAX_PERIODOS_GUARDADOS = 12;

type Tildados = Record<string, string[]>;

function leerTildados(): Tildados {
  try {
    const crudo = window.localStorage.getItem(CLAVE_STORAGE);
    const valor: unknown = crudo ? JSON.parse(crudo) : {};
    return valor && typeof valor === "object" && !Array.isArray(valor) ? (valor as Tildados) : {};
  } catch {
    return {};
  }
}

function guardarTildados(tildados: Tildados) {
  try {
    window.localStorage.setItem(CLAVE_STORAGE, JSON.stringify(tildados));
  } catch {
    // Modo incógnito, storage lleno o bloqueado: la lista sigue andando, sólo que no recuerda.
  }
}

/**
 * Qué ingredientes ya se tildaron, por período ("semana:2026-09-21"). Se lee
 * una vez al montar: la hoja arranca cerrada, así que lo que devuelve el
 * servidor (vacío) y lo que ve el cliente no difieren en nada visible.
 */
function useIngredientesTildados(clavePeriodo: string) {
  const [todos, setTodos] = useState<Tildados>(() => (typeof window === "undefined" ? {} : leerTildados()));
  const tildados = useMemo(() => new Set(todos[clavePeriodo] ?? []), [todos, clavePeriodo]);

  function escribir(lista: string[]) {
    setTodos((previos) => {
      // Se borra y se vuelve a agregar para que quede última (la más reciente).
      const siguientes: Tildados = { ...previos };
      delete siguientes[clavePeriodo];
      if (lista.length > 0) siguientes[clavePeriodo] = lista;
      // El orden de inserción de las claves hace de "más reciente al final".
      const claves = Object.keys(siguientes);
      for (const clave of claves.slice(0, Math.max(0, claves.length - MAX_PERIODOS_GUARDADOS))) {
        delete siguientes[clave];
      }
      guardarTildados(siguientes);
      return siguientes;
    });
  }

  return {
    tildados,
    alternar: (clave: string) =>
      escribir(tildados.has(clave) ? [...tildados].filter((c) => c !== clave) : [...tildados, clave]),
    desmarcarTodo: () => escribir([]),
  };
}

function fechasDelPeriodo(periodo: PeriodoLista, fechaDia: string, fechaFoco: string): string[] {
  if (periodo === "dia") return [fechaDia];
  if (periodo === "semana") return diasDeLaSemana(fechaFoco);
  const anio = Number(fechaFoco.slice(0, 4));
  const mes = Number(fechaFoco.slice(5, 7));
  const prefijo = fechaFoco.slice(0, 8);
  return Array.from({ length: diasDelMes(mes, anio) }, (_, i) => `${prefijo}${String(i + 1).padStart(2, "0")}`);
}

function etiquetaPeriodo(periodo: PeriodoLista, fechas: string[]): string {
  if (periodo === "dia") return diaLargo(fechas[0]);
  if (periodo === "semana") return etiquetaSemana(fechas[0], fechas[6]);
  return `${MESES[Number(fechas[0].slice(5, 7)) - 1]} ${fechas[0].slice(0, 4)}`;
}

function clavePeriodo(periodo: PeriodoLista, fechas: string[]): string {
  if (periodo === "mes") return `mes:${fechas[0].slice(0, 7)}`;
  return `${periodo}:${fechas[0]}`;
}

/**
 * "Ingredientes que vas a necesitar": suma los ingredientes de las comidas
 * planificadas del día, la semana o el mes, contando cada comida como 1
 * porción (ver `juntarIngredientes`). Todo sale de datos que la pantalla ya
 * tiene — las recetas completas vienen de page.tsx y las comidas del cache
 * de meses — así que cambiar de período no hace ninguna consulta.
 */
export function ListaIngredientes({
  abierto,
  periodoInicial,
  fechaDia,
  fechaFoco,
  comidasPorDia,
  recetas,
  totalCategorias,
  onCerrar,
}: {
  abierto: boolean;
  periodoInicial: PeriodoLista;
  /** El día elegido en el calendario (o el foco, si no hay ninguno). */
  fechaDia: string;
  /** Define qué semana y qué mes se muestran. */
  fechaFoco: string;
  comidasPorDia: Map<string, ComidaAgenda[]>;
  recetas: RecetaNutricion[];
  totalCategorias: number;
  onCerrar: () => void;
}) {
  const [periodo, setPeriodo] = useState<PeriodoLista>(periodoInicial);

  // Cada vez que se abre, arranca en el período de la vista desde la que se
  // abrió. Ajustado durante el render, mismo patrón que `origenPrevio` en
  // CopiarDia.
  const [abiertoPrevio, setAbiertoPrevio] = useState(abierto);
  if (abierto !== abiertoPrevio) {
    setAbiertoPrevio(abierto);
    if (abierto) setPeriodo(periodoInicial);
  }

  const recetasPorId = useMemo(
    () => new Map<string, RecetaConIngredientes>(recetas.map((r) => [r.id, r])),
    [recetas],
  );

  const fechas = fechasDelPeriodo(periodo, fechaDia, fechaFoco);
  const clave = clavePeriodo(periodo, fechas);
  const { tildados, alternar, desmarcarTodo } = useIngredientesTildados(clave);

  const comidas = fechas.flatMap((fecha) => comidasPorDia.get(fecha) ?? []);
  const { items, comidasSinReceta } = juntarIngredientes(
    comidas.map((comida) => comida.receta?.id ?? null),
    recetasPorId,
  );
  const cubiertas = fechas.reduce(
    (total, fecha) => total + new Set((comidasPorDia.get(fecha) ?? []).map((c) => c.categoriaId)).size,
    0,
  );
  const faltantes = fechas.length * totalCategorias - cubiertas;
  const hayTildados = items.some((item) => tildados.has(item.clave));

  return (
    <HojaInferior abierto={abierto} etiqueta="Ingredientes que vas a necesitar" onCerrar={onCerrar}>
      <div className="flex flex-col gap-4">
        <div className="pr-10">
          <p className="text-xs font-bold uppercase tracking-[0.08em] text-verde-light">Ingredientes</p>
          <h2 className="font-display text-2xl uppercase leading-none tracking-tight text-ink">
            {etiquetaPeriodo(periodo, fechas)}
          </h2>
        </div>

        <div role="tablist" aria-label="Período" className="grid grid-cols-3 gap-1 rounded-lg bg-surface p-1">
          {PERIODOS.map((opcion) => (
            <button
              key={opcion.valor}
              type="button"
              role="tab"
              aria-selected={periodo === opcion.valor}
              onClick={() => setPeriodo(opcion.valor)}
              className={`rounded-md py-2 text-sm font-bold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-verde-light ${
                periodo === opcion.valor ? "bg-verde text-ink" : "text-muted hover:text-ink"
              }`}
            >
              {opcion.etiqueta}
            </button>
          ))}
        </div>

        {comidas.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-8 text-center text-sm text-muted">
            <ShoppingBasket className="h-6 w-6" />
            No hay comidas planificadas en este período.
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-2">
              <p className="text-sm text-body">
                {items.length} {items.length === 1 ? "ingrediente" : "ingredientes"} · de {comidas.length}{" "}
                {comidas.length === 1 ? "comida planificada" : "comidas planificadas"}
              </p>
              {faltantes > 0 && (
                <p className="flex items-start gap-2 rounded-md bg-surface px-3 py-2 text-xs text-muted">
                  <Info className="mt-px h-3.5 w-3.5 shrink-0" />
                  {faltantes === 1 ? "Falta 1 comida" : `Faltan ${faltantes} comidas`} por planificar en este período.
                </p>
              )}
              {comidasSinReceta > 0 && (
                <p className="flex items-start gap-2 rounded-md bg-surface px-3 py-2 text-xs text-muted">
                  <Info className="mt-px h-3.5 w-3.5 shrink-0" />
                  {comidasSinReceta === 1
                    ? "1 comida tiene una receta que ya no está disponible y no se cuenta."
                    : `${comidasSinReceta} comidas tienen recetas que ya no están disponibles y no se cuentan.`}
                </p>
              )}
            </div>

            <ul className="flex flex-col gap-1.5">
              {items.map((item) => {
                const tildado = tildados.has(item.clave);
                return (
                  <li key={item.clave}>
                    <button
                      type="button"
                      onClick={() => alternar(item.clave)}
                      aria-pressed={tildado}
                      className="flex w-full items-start gap-3 rounded-lg bg-surface px-3 py-2.5 text-left outline-none transition-colors hover:bg-night focus-visible:ring-2 focus-visible:ring-verde-light"
                    >
                      <span
                        aria-hidden="true"
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                          tildado ? "border-verde-light bg-verde-light text-night" : "border-muted/60"
                        }`}
                      >
                        {tildado && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                      </span>
                      <span className={`flex min-w-0 flex-1 flex-col gap-0.5 ${tildado ? "opacity-50" : ""}`}>
                        <span className="flex items-baseline justify-between gap-3">
                          <span className={`text-sm font-bold text-ink ${tildado ? "line-through" : ""}`}>{item.nombre}</span>
                          {item.cantidad && (
                            <span className="shrink-0 text-right text-sm font-bold text-verde-light">{item.cantidad}</span>
                          )}
                        </span>
                        <span className="truncate text-xs text-muted">
                          en {item.comidas} {item.comidas === 1 ? "comida" : "comidas"} · {item.recetas.join(", ")}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>

            {hayTildados && (
              <button
                type="button"
                onClick={desmarcarTodo}
                className="w-fit self-center text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:text-verde-light"
              >
                Desmarcar todo
              </button>
            )}
          </>
        )}
      </div>
    </HojaInferior>
  );
}
