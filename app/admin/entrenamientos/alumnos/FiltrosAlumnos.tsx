"use client";

import { useState } from "react";
import { ListChecks, Loader2, Plus, Search } from "lucide-react";
import { LARGO_MAXIMO_NOMBRE_LISTA } from "@/lib/nombre-lista-alumnos";
import { FILTROS, type Filtro } from "./tipos";

export type ChipLista = { id: string; nombre: string; cantidad: number };

/**
 * Buscador y chips de estado. Los conteos van en el chip a propósito: son los
 * que dejan ver de un vistazo si hay algo urgente sin tener que ordenar la
 * tabla por vencimiento.
 *
 * Un chip con conteo 0 se muestra igual (apagado, no se esconde): que "Vencidos
 * 0" esté ahí es información — si desapareciera, no se sabría si es que no hay
 * o que el filtro no existe.
 *
 * Después de los fijos van las listas propias del admin ("Por terminar"…), con
 * borde para que no se confundan con los de estado. Con una lista elegida,
 * ningún chip de estado queda prendido: la lista muestra a todos los que el
 * profe metió ahí, estén como estén.
 */
export function FiltrosAlumnos({
  busqueda,
  onBuscar,
  filtro,
  onFiltrar,
  conteos,
  listas,
  listaActiva,
  onElegirLista,
  onCrearLista,
  onRenombrarLista,
  onBorrarLista,
}: {
  busqueda: string;
  onBuscar: (valor: string) => void;
  filtro: Filtro;
  onFiltrar: (valor: Filtro) => void;
  conteos: Record<Filtro, number>;
  listas: ChipLista[];
  listaActiva: string | null;
  onElegirLista: (id: string) => void;
  /** Devuelven el error, o null si salió bien. */
  onCrearLista: (nombre: string) => Promise<string | null>;
  onRenombrarLista: (id: string, nombre: string) => Promise<string | null>;
  onBorrarLista: (id: string) => Promise<string | null>;
}) {
  const [creando, setCreando] = useState(false);
  const lista = listas.find((l) => l.id === listaActiva) ?? null;

  return (
    // Fijo al bajar: buscar o cambiar de filtro no obliga a volver arriba. z-30
    // para tapar los botones de las filas (z-10) y a un fijado que se arrastra (z-20).
    <div className="sticky top-0 z-30 -mx-4 flex flex-col gap-2.5 bg-surface px-4 py-2">
      <label className="relative flex items-center">
        <Search className="pointer-events-none absolute left-3 h-4 w-4 text-muted" />
        <span className="sr-only">Buscar alumno</span>
        <input
          type="search"
          value={busqueda}
          onChange={(e) => onBuscar(e.target.value)}
          placeholder="Buscar por nombre o email…"
          className="hover-field w-full rounded-md bg-surface-high py-2.5 pl-9 pr-3 text-sm text-ink outline-none transition-shadow placeholder:text-muted focus:ring-2 focus:ring-blue-light"
        />
      </label>

      {/* En el celular van en una sola fila que se desliza, para no ocupar media pantalla. */}
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 py-0.5 [scrollbar-width:none] *:shrink-0 lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0 [&::-webkit-scrollbar]:hidden">
        {FILTROS.map(({ valor, label }) => {
          const activo = !listaActiva && filtro === valor;
          return (
            <button
              key={valor}
              type="button"
              aria-pressed={activo}
              onClick={() => onFiltrar(valor)}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition-colors ${
                activo ? "bg-blue text-ink" : "bg-surface-high text-body hover:text-ink"
              }`}
            >
              {label}
              <span className={activo ? "text-ink/70" : "text-muted"}>{conteos[valor]}</span>
            </button>
          );
        })}

        {listas.map((l) => {
          const activo = listaActiva === l.id;
          return (
            <button
              key={l.id}
              type="button"
              aria-pressed={activo}
              onClick={() => onElegirLista(l.id)}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold ring-1 transition-colors ${
                activo ? "bg-blue text-ink ring-blue" : "text-body ring-blue-light/40 hover:text-ink hover:ring-blue-light"
              }`}
            >
              <ListChecks className="h-3.5 w-3.5" />
              {l.nombre}
              <span className={activo ? "text-ink/70" : "text-muted"}>{l.cantidad}</span>
            </button>
          );
        })}

        {creando ? (
          <CampoNombreLista
            placeholder="Ej: Por terminar"
            etiqueta="Nombre de la lista nueva"
            onGuardar={async (nombre) => {
              const error = await onCrearLista(nombre);
              if (!error) setCreando(false);
              return error;
            }}
            onCancelar={() => setCreando(false)}
          />
        ) : (
          <button
            type="button"
            onClick={() => setCreando(true)}
            className="flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold border border-dashed border-muted/40 text-muted transition-colors hover:text-blue-light"
          >
            <Plus className="h-3.5 w-3.5" />
            Nueva lista
          </button>
        )}
      </div>

      {lista && (
        <AdministrarLista
          key={lista.id}
          lista={lista}
          onRenombrar={(nombre) => onRenombrarLista(lista.id, nombre)}
          onBorrar={() => onBorrarLista(lista.id)}
        />
      )}
    </div>
  );
}

/** Renombrar o borrar la lista elegida. Borrar pide confirmación: se pierde quién estaba adentro. */
function AdministrarLista({
  lista,
  onRenombrar,
  onBorrar,
}: {
  lista: ChipLista;
  onRenombrar: (nombre: string) => Promise<string | null>;
  onBorrar: () => Promise<string | null>;
}) {
  const [modo, setModo] = useState<"nada" | "renombrar" | "borrar">("nada");
  const [borrando, setBorrando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (modo === "renombrar") {
    return (
      <CampoNombreLista
        valorInicial={lista.nombre}
        etiqueta={`Nuevo nombre para ${lista.nombre}`}
        onGuardar={async (nombre) => {
          const fallo = await onRenombrar(nombre);
          if (!fallo) setModo("nada");
          return fallo;
        }}
        onCancelar={() => setModo("nada")}
      />
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-1 text-xs">
      {modo === "borrar" ? (
        <>
          <span className="text-body">
            ¿Borrar «{lista.nombre}»? A los alumnos no les pasa nada.
          </span>
          <button
            type="button"
            disabled={borrando}
            onClick={async () => {
              setBorrando(true);
              setError(await onBorrar());
              setBorrando(false);
            }}
            className="flex items-center gap-1 rounded-full bg-danger/15 px-2.5 py-1 font-bold text-danger disabled:opacity-60"
          >
            {borrando && <Loader2 className="h-3 w-3 animate-spin" />}
            Borrar
          </button>
          <button type="button" onClick={() => setModo("nada")} className="font-bold text-muted hover:text-body">
            No
          </button>
        </>
      ) : (
        <>
          <span className="text-muted">
            Agregá alumnos con el botón <ListChecks className="inline h-3.5 w-3.5 align-[-2px]" /> de cada fila y sacalos
            cuando estén listos.
          </span>
          <button type="button" onClick={() => setModo("renombrar")} className="font-bold text-muted hover:text-blue-light">
            Renombrar
          </button>
          <button type="button" onClick={() => setModo("borrar")} className="font-bold text-muted hover:text-danger">
            Borrar lista
          </button>
        </>
      )}
      {error && <span className="text-danger">{error}</span>}
    </div>
  );
}

/** Campo chico para el nombre: Enter guarda, Escape cancela. */
export function CampoNombreLista({
  valorInicial = "",
  placeholder,
  etiqueta,
  onGuardar,
  onCancelar,
}: {
  valorInicial?: string;
  placeholder?: string;
  etiqueta: string;
  onGuardar: (nombre: string) => Promise<string | null>;
  onCancelar: () => void;
}) {
  const [valor, setValor] = useState(valorInicial);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function guardar() {
    setGuardando(true);
    setError(await onGuardar(valor));
    setGuardando(false);
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void guardar();
      }}
      className="flex flex-wrap items-center gap-2"
    >
      <input
        autoFocus
        value={valor}
        onChange={(e) => setValor(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") onCancelar();
        }}
        maxLength={LARGO_MAXIMO_NOMBRE_LISTA}
        placeholder={placeholder}
        aria-label={etiqueta}
        className="hover-field w-44 rounded-full bg-surface-high px-3 py-1.5 text-xs text-ink outline-none placeholder:text-muted focus:ring-2 focus:ring-blue-light"
      />
      <button
        type="submit"
        disabled={guardando}
        className="flex items-center gap-1 rounded-full bg-blue px-3 py-1.5 text-xs font-bold text-ink disabled:opacity-60"
      >
        {guardando && <Loader2 className="h-3 w-3 animate-spin" />}
        Guardar
      </button>
      <button type="button" onClick={onCancelar} className="text-xs font-bold text-muted hover:text-body">
        Cancelar
      </button>
      {error && <span className="w-full px-1 text-xs text-danger">{error}</span>}
    </form>
  );
}
