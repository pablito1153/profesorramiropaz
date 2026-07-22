"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Search, Star, X } from "lucide-react";
import { normalizarTexto } from "@/lib/texto";

type Ejercicio = { id: string; nombre: string; categoria: string | null; favorito: boolean };

const CLAVE_RECIENTES = "entrenamientos:ejercicios-recientes";
const MAX_RECIENTES = 8;
const LIMITE_RESULTADOS = 40;

/**
 * Cuanto más chico el puntaje, mejor el resultado:
 * 0 nombre idéntico a la búsqueda
 * 1 nombre empieza con la búsqueda completa
 * 2 alguna palabra del nombre empieza con una palabra buscada (y están todas)
 * 3 el nombre contiene la búsqueda completa en cualquier posición
 * 4 el nombre contiene todas las palabras buscadas, sueltas
 * 5 sólo matchea por categoría, no por el nombre
 */
function puntuarCoincidencia(nombreNorm: string, qNorm: string, palabras: string[]): number {
  if (nombreNorm === qNorm) return 0;
  if (nombreNorm.startsWith(qNorm)) return 1;

  const nombrePalabras = nombreNorm.split(/\s+/).filter(Boolean);
  const todasEnNombre = palabras.every((p) => nombreNorm.includes(p));
  const algunaPalabraEmpieza = nombrePalabras.some((palabraNombre) =>
    palabras.some((p) => palabraNombre.startsWith(p)),
  );
  if (todasEnNombre && algunaPalabraEmpieza) return 2;
  if (nombreNorm.includes(qNorm)) return 3;
  if (todasEnNombre) return 4;

  return 5; // sólo matchea por categoría
}

function buscarEjercicios(ejercicios: Ejercicio[], query: string): Ejercicio[] {
  const qNorm = normalizarTexto(query.trim());
  const palabras = qNorm.split(/\s+/).filter(Boolean);
  if (palabras.length === 0) return [];

  return ejercicios
    .map((ej) => {
      const nombreNorm = normalizarTexto(ej.nombre);
      const categoriaNorm = normalizarTexto(ej.categoria ?? "");
      const texto = `${nombreNorm} ${categoriaNorm}`;
      if (!palabras.every((p) => texto.includes(p))) return null;

      const puntaje = puntuarCoincidencia(nombreNorm, qNorm, palabras);
      const posicion = nombreNorm.indexOf(qNorm);
      return { ej, puntaje, posicion: posicion === -1 ? nombreNorm.length : posicion };
    })
    .filter((x): x is { ej: Ejercicio; puntaje: number; posicion: number } => x !== null)
    .sort((a, b) => a.puntaje - b.puntaje || a.posicion - b.posicion || a.ej.nombre.localeCompare(b.ej.nombre))
    .slice(0, LIMITE_RESULTADOS)
    .map((x) => x.ej);
}

function resaltar(nombre: string, query: string) {
  const q = query.trim();
  if (!q) return nombre;
  const idx = nombre.toLowerCase().indexOf(q.toLowerCase());
  if (idx === -1) return nombre;
  return (
    <>
      {nombre.slice(0, idx)}
      <mark className="rounded-sm bg-blue-light/30 text-ink">{nombre.slice(idx, idx + q.length)}</mark>
      {nombre.slice(idx + q.length)}
    </>
  );
}

function leerRecientes(): string[] {
  try {
    const crudo = localStorage.getItem(CLAVE_RECIENTES);
    return crudo ? JSON.parse(crudo) : [];
  } catch {
    return [];
  }
}

function guardarReciente(id: string) {
  try {
    const actuales = leerRecientes().filter((r) => r !== id);
    actuales.unshift(id);
    localStorage.setItem(CLAVE_RECIENTES, JSON.stringify(actuales.slice(0, MAX_RECIENTES)));
  } catch {
    // localStorage no disponible (ej: modo privado); no es crítico, se busca igual
  }
}

/** Buscador tipo-y-filtrá para elegir un ejercicio entre los ~800 del catálogo. */
export function ComboboxEjercicio({
  ejercicios,
  value,
  onChange,
  placeholder = "Buscar ejercicio…",
}: {
  ejercicios: Ejercicio[];
  value: string;
  onChange: (id: string) => void;
  placeholder?: string;
}) {
  const seleccionado = useMemo(() => ejercicios.find((e) => e.id === value) ?? null, [ejercicios, value]);
  const [query, setQuery] = useState(seleccionado?.nombre ?? "");
  const [abierto, setAbierto] = useState(false);
  const [indiceActivo, setIndiceActivo] = useState(0);
  const [recientesIds, setRecientesIds] = useState<string[]>(() =>
    typeof window === "undefined" ? [] : leerRecientes(),
  );
  const raiz = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function alHacerClickFuera(e: MouseEvent) {
      if (raiz.current && !raiz.current.contains(e.target as Node)) {
        setAbierto(false);
      }
    }
    document.addEventListener("mousedown", alHacerClickFuera);
    return () => document.removeEventListener("mousedown", alHacerClickFuera);
  }, []);

  const favoritos = useMemo(
    () => ejercicios.filter((e) => e.favorito).sort((a, b) => a.nombre.localeCompare(b.nombre)),
    [ejercicios],
  );

  const recientes = useMemo(() => {
    const idsFavoritos = new Set(favoritos.map((e) => e.id));
    return recientesIds
      .map((id) => ejercicios.find((e) => e.id === id))
      .filter((e): e is Ejercicio => !!e && !idsFavoritos.has(e.id));
  }, [recientesIds, ejercicios, favoritos]);

  const sinBusqueda = useMemo(() => [...favoritos, ...recientes], [favoritos, recientes]);
  const resultados = query.trim() ? buscarEjercicios(ejercicios, query) : sinBusqueda;

  function elegir(ej: Ejercicio) {
    onChange(ej.id);
    setQuery(ej.nombre);
    setAbierto(false);
    guardarReciente(ej.id);
    setRecientesIds(leerRecientes());
  }

  function limpiar() {
    onChange("");
    setQuery("");
    setAbierto(true);
    setIndiceActivo(0);
  }

  function alTeclear(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!abierto && (e.key === "ArrowDown" || e.key === "Enter")) {
      setAbierto(true);
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setIndiceActivo((i) => Math.min(i + 1, resultados.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setIndiceActivo((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const elegido = resultados[indiceActivo];
      if (elegido) elegir(elegido);
    } else if (e.key === "Escape") {
      setAbierto(false);
    }
  }

  return (
    <div ref={raiz} className="relative">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
        <input
          type="text"
          role="combobox"
          aria-expanded={abierto}
          aria-controls="lista-ejercicios"
          value={query}
          placeholder={placeholder}
          onChange={(e) => {
            setQuery(e.target.value);
            setAbierto(true);
            setIndiceActivo(0);
            if (value) onChange("");
          }}
          onFocus={() => setAbierto(true)}
          onKeyDown={alTeclear}
          className="hover-field w-full rounded-md bg-surface py-2 pl-9 pr-8 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
        />
        {query && (
          <button
            type="button"
            onClick={limpiar}
            aria-label="Limpiar búsqueda"
            className="absolute right-2 top-1/2 -translate-y-1/2 text-muted transition-colors hover:text-danger"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {abierto && (
        <ul
          id="lista-ejercicios"
          role="listbox"
          className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-md border border-surface-high bg-surface-high shadow-lg"
        >
          {resultados.length === 0 ? (
            <li className="px-3 py-2 text-sm text-muted">
              {query.trim() ? "Sin resultados." : "Escribí para buscar entre los ejercicios."}
            </li>
          ) : (
            resultados.map((ej, i) => (
              <Fragment key={ej.id}>
                {!query.trim() && i === 0 && favoritos.length > 0 && (
                  <li className="px-3 pt-2 text-xs font-bold uppercase tracking-wide text-muted">Favoritos</li>
                )}
                {!query.trim() && i === favoritos.length && recientes.length > 0 && (
                  <li className="px-3 pt-2 text-xs font-bold uppercase tracking-wide text-muted">
                    Usados recientemente
                  </li>
                )}
                <li role="option" aria-selected={i === indiceActivo}>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => elegir(ej)}
                    onMouseEnter={() => setIndiceActivo(i)}
                    className={`flex w-full items-start gap-1.5 px-3 py-2 text-left text-sm transition-colors ${
                      i === indiceActivo ? "bg-blue/20 text-ink" : "text-body"
                    }`}
                  >
                    {ej.favorito && (
                      <Star className="mt-0.5 h-3.5 w-3.5 shrink-0 fill-blue-light text-blue-light" />
                    )}
                    <span className="flex flex-col gap-0.5">
                      <span>{resaltar(ej.nombre, query)}</span>
                      {ej.categoria && <span className="text-xs text-muted">{ej.categoria}</span>}
                    </span>
                  </button>
                </li>
              </Fragment>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
