"use client";

import { memo, useMemo, useState } from "react";
import {
  Calendar,
  ChevronDown,
  CircleHelp,
  Clock,
  Flame,
  GripVertical,
  Layers,
  Plus,
  Search,
  Sparkles,
  Star,
  Undo2,
  User,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { buscarEjercicios, LIMITE_RESULTADOS, partirPorCoincidencia } from "@/lib/buscar-ejercicios";
import {
  esReciente,
  etiquetaUso,
  fechaDesdeISO,
  ordenarMenosUsadosPrimero,
  SEMANAS_RECIENTE,
  type UsoEjercicios,
} from "@/lib/ejercicios-recientes";
import { ultimosCreados } from "@/lib/orden-ejercicios";
import { normalizarTexto } from "@/lib/texto";
import { ModalNuevoEjercicio } from "./ModalNuevoEjercicio";
import type { Plantilla } from "@/lib/plantillas-admin";
import type { PlantillaDia } from "@/lib/plantillas-dia-admin";
import type { Ejercicio, EjercicioCatalogo } from "./tipos";

const POR_SECCION = 8;

type InfoUso = { etiqueta: string | null; enRutina: boolean };

type Seccion = { titulo: string; icono: LucideIcon; items: Ejercicio[] };

/**
 * Secciones sugeridas sin repetir un mismo ejercicio en más de una. "Nuevos" va
 * primera a propósito: un ejercicio recién dado de alta es justo el que cuesta
 * encontrar, porque todavía no es favorito ni fue usado nunca.
 */
function armarSecciones(
  nuevos: Ejercicio[],
  favoritos: Ejercicio[],
  recientes: Ejercicio[],
  entrenados: Ejercicio[],
  masUtilizados: Ejercicio[],
): Seccion[] {
  const usados = new Set<string>();
  function tomar(lista: Ejercicio[]): Ejercicio[] {
    const elegidos = lista.filter((e) => !usados.has(e.id)).slice(0, POR_SECCION);
    elegidos.forEach((e) => usados.add(e.id));
    return elegidos;
  }

  return [
    { titulo: "Nuevos", icono: Sparkles, items: tomar(nuevos) },
    { titulo: "Favoritos", icono: Star, items: tomar(favoritos) },
    { titulo: "Recientes", icono: Clock, items: tomar(recientes) },
    { titulo: "Ya entrenados", icono: User, items: tomar(entrenados) },
    { titulo: "Más utilizados", icono: Flame, items: tomar(masUtilizados) },
  ].filter((s) => s.items.length > 0);
}

/**
 * Biblioteca de ejercicios. Por defecto muestra sólo las listas cortas
 * (favoritos, recientes, ya entrenados, más usados): el catálogo completo son
 * ~800 filas y queda detrás de la búsqueda, con tope de resultados
 * renderizados.
 *
 * Va con `memo`: el editor le pasa todo estable, así que escribir en una
 * tarjeta no vuelve a dibujar la biblioteca.
 */
export const CajonEjercicios = memo(function CajonEjercicios({
  catalogo,
  recientes,
  masUtilizados,
  entrenados,
  usoEjercicios,
  idsEnRutina,
  plantillas,
  onAplicarPlantilla,
  plantillasDia,
  onAplicarPlantillaDia,
  onPresionarEjercicio,
  onAgregarEjercicio,
  onEjercicioCreado,
  onVerDemo,
  claveArrastrada,
  cancelando,
}: {
  catalogo: EjercicioCatalogo[];
  recientes: Ejercicio[];
  masUtilizados: Ejercicio[];
  entrenados: Ejercicio[];
  /** Sólo con un alumno adelante; sin esto el cajón se comporta como siempre. */
  usoEjercicios?: UsoEjercicios;
  /** Ejercicios que ya tiene el día que se está editando. */
  idsEnRutina: Set<string>;
  plantillas: Plantilla[];
  onAplicarPlantilla: (plantilla: Plantilla) => void;
  plantillasDia: PlantillaDia[];
  onAplicarPlantillaDia: (plantilla: PlantillaDia) => void;
  onPresionarEjercicio: (e: React.PointerEvent, ejercicio: Ejercicio) => void;
  onAgregarEjercicio: (ejercicio: Ejercicio) => void;
  /** Un ejercicio recién creado desde acá: va al catálogo y al día que se está editando. */
  onEjercicioCreado: (ejercicio: EjercicioCatalogo) => void;
  onVerDemo: (ejercicio: Ejercicio) => void;
  claveArrastrada: string | null;
  cancelando: boolean;
}) {
  const [query, setQuery] = useState("");
  const [categoria, setCategoria] = useState("todas");
  const [modalNuevoAbierto, setModalNuevoAbierto] = useState(false);

  const [ocultarUsados, setOcultarUsados] = useState(false);
  const [menosUsadosPrimero, setMenosUsadosPrimero] = useState(false);
  const mapaUso = usoEjercicios?.ultimoUso;
  const hoy = useMemo(() => (usoEjercicios ? fechaDesdeISO(usoEjercicios.hoyISO) : null), [usoEjercicios]);

  const categoriasDisponibles = useMemo(() => {
    const set = new Set<string>();
    for (const e of catalogo) if (e.categoria) set.add(e.categoria);
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [catalogo]);

  const porCategoria = useMemo(
    () =>
      <T extends Ejercicio>(lista: T[]): T[] => {
        let res = categoria === "todas" ? lista : lista.filter((e) => e.categoria === categoria);
        if (mapaUso && hoy) {
          if (ocultarUsados) res = res.filter((e) => !esReciente(mapaUso[e.id], hoy));
          if (menosUsadosPrimero) res = ordenarMenosUsadosPrimero(res, mapaUso);
        }
        return res;
      },
    [categoria, mapaUso, hoy, ocultarUsados, menosUsadosPrimero],
  );

  const favoritos = useMemo(
    () => porCategoria(catalogo.filter((e) => e.favorito)).sort((a, b) =>
        menosUsadosPrimero && mapaUso ? 0 : a.nombre.localeCompare(b.nombre),
      ),
    [catalogo, porCategoria, menosUsadosPrimero, mapaUso],
  );
  // Sale del catálogo que ya está en memoria, así que un ejercicio creado desde
  // esta misma biblioteca aparece acá al toque, sin volver a pedir nada.
  const nuevos = useMemo(
    () => ultimosCreados(porCategoria(catalogo), POR_SECCION),
    [catalogo, porCategoria],
  );
  const secciones = useMemo(
    () =>
      armarSecciones(
        nuevos,
        favoritos,
        porCategoria(recientes),
        porCategoria(entrenados),
        porCategoria(masUtilizados),
      ),
    [nuevos, favoritos, recientes, entrenados, masUtilizados, porCategoria],
  );

  function infoUso(id: string): InfoUso | undefined {
    if (!mapaUso || !hoy) return undefined;
    return { etiqueta: etiquetaUso(mapaUso[id], hoy), enRutina: idsEnRutina.has(id) };
  }

  const buscando = query.trim().length > 0;
  const resultados = useMemo(
    () => (buscando ? buscarEjercicios(porCategoria(catalogo), query) : { items: [], total: 0 }),
    [buscando, catalogo, query, porCategoria],
  );

  return (
    <aside
      data-zona="cajon"
      // Se pega debajo de la barra de guardado, que también queda fija arriba.
      className={`flex scroll-mt-20 flex-col gap-3 rounded-lg border p-4 transition-colors xl:sticky xl:top-[4.75rem] xl:max-h-[calc(100vh-5.75rem)] ${
        cancelando ? "border-danger bg-surface-high" : "border-surface-high bg-surface"
      }`}
    >
      <div className="flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 font-bold text-ink">
          <Layers className="h-4 w-4 text-blue-light" />
          Biblioteca
        </h3>
        {!cancelando && (
          <button
            type="button"
            onClick={() => setModalNuevoAbierto(true)}
            title="Crear un ejercicio que no está en la biblioteca"
            className="flex shrink-0 items-center gap-1 rounded-full border border-dashed border-blue-light/50 px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-wide text-blue-light transition-colors hover:border-blue-light"
          >
            <Plus className="h-3 w-3" />
            Nuevo
          </button>
        )}
        {cancelando && (
          <span className="flex items-center gap-1.5 rounded-full bg-danger/15 px-3 py-1 text-xs font-bold uppercase tracking-wide text-danger">
            <Undo2 className="h-3.5 w-3.5" />
            Soltá para cancelar
          </span>
        )}
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar ejercicio…"
          className="hover-field w-full rounded-md bg-surface-high py-2 pl-9 pr-8 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            aria-label="Limpiar búsqueda"
            className="absolute right-2 top-1/2 -translate-y-1/2 text-muted transition-colors hover:text-danger"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {categoriasDisponibles.length > 0 && (
        <select
          value={categoria}
          onChange={(e) => setCategoria(e.target.value)}
          aria-label="Filtrar por categoría"
          className="hover-field w-full rounded-md bg-surface-high px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
        >
          <option value="todas">Todas las categorías</option>
          {categoriasDisponibles.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      )}

      {mapaUso && (
        <div className="flex flex-col gap-1.5 text-xs text-body">
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={menosUsadosPrimero}
              onChange={(e) => setMenosUsadosPrimero(e.target.checked)}
              className="h-3.5 w-3.5 accent-blue-light"
            />
            Menos usados primero
          </label>
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={ocultarUsados}
              onChange={(e) => setOcultarUsados(e.target.checked)}
              className="h-3.5 w-3.5 accent-blue-light"
            />
            Ocultar usados en las últimas {SEMANAS_RECIENTE} semanas
          </label>
        </div>
      )}

      {!buscando && (plantillas.length > 0 || plantillasDia.length > 0) && (
        <div className="flex flex-col gap-2">
          {plantillas.length > 0 && (
            <ListaPlantillas
              clave="bloque"
              titulo="Plantillas de bloque"
              icono={Layers}
              plantillas={plantillas}
              tituloDe={(p) => `Agregar el bloque "${p.nombre}" al final del día`}
              onAplicar={onAplicarPlantilla}
            />
          )}
          {plantillasDia.length > 0 && (
            <ListaPlantillas
              clave="dia"
              titulo="Días completos"
              icono={Calendar}
              plantillas={plantillasDia}
              tituloDe={(p) => `Agregar los ${p.bloques.length} bloques de "${p.nombre}" al final del día`}
              onAplicar={onAplicarPlantillaDia}
            />
          )}
        </div>
      )}

      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
        {buscando ? (
          resultados.items.length === 0 ? (
            <p className="text-sm text-muted">Sin resultados para “{query.trim()}”.</p>
          ) : (
            <div className="flex flex-col gap-1">
              {resultados.items.map((ej) => (
                <FilaEjercicio
                  key={ej.id}
                  ejercicio={ej}
                  query={query}
                  onPointerDown={(e) => onPresionarEjercicio(e, ej)}
                  onAgregar={() => onAgregarEjercicio(ej)}
                  onVerDemo={ej.media.length > 0 ? () => onVerDemo(ej) : undefined}
                  atenuada={claveArrastrada === `cajon-${ej.id}`}
                  uso={infoUso(ej.id)}
                />
              ))}
              {resultados.total > LIMITE_RESULTADOS && (
                <p className="px-1 pt-2 text-xs text-muted">
                  Mostrando {LIMITE_RESULTADOS} de {resultados.total}: refiná la búsqueda para ver el resto.
                </p>
              )}
            </div>
          )
        ) : (
          secciones.map((seccion) => (
            <div key={seccion.titulo} className="flex flex-col gap-1">
              <span className="flex items-center gap-1.5 text-[0.65rem] font-bold uppercase tracking-wide text-muted">
                <seccion.icono className="h-3 w-3" />
                {seccion.titulo}
              </span>
              {seccion.items.map((ej) => (
                <FilaEjercicio
                  key={ej.id}
                  ejercicio={ej}
                  query=""
                  onPointerDown={(e) => onPresionarEjercicio(e, ej)}
                  onAgregar={() => onAgregarEjercicio(ej)}
                  onVerDemo={ej.media.length > 0 ? () => onVerDemo(ej) : undefined}
                  atenuada={claveArrastrada === `cajon-${ej.id}`}
                  uso={infoUso(ej.id)}
                />
              ))}
            </div>
          ))
        )}

        {!buscando && secciones.length === 0 && (
          <p className="text-sm text-muted">
            No hay favoritos ni usados recientes con este filtro. Buscá por nombre.
          </p>
        )}
      </div>

      <p className="shrink-0 border-t border-surface-high pt-2 text-[0.65rem] text-muted">
        Arrastralo a la rutina, o tocá <Plus className="inline h-3 w-3" /> para mandarlo al final.
      </p>

      <ModalNuevoEjercicio
        abierto={modalNuevoAbierto}
        onCerrar={() => setModalNuevoAbierto(false)}
        onCreado={onEjercicioCreado}
      />
    </aside>
  );
});

/**
 * Qué listas de plantillas dejó abiertas el profe en esta pestaña. Fuera de
 * React para que sobreviva al cambiar de día (el editor se vuelve a montar).
 * Arrancan cerradas: con muchas plantillas ocupaban la mitad del cajón.
 */
const listasAbiertas = new Set<string>();

/**
 * Una lista de plantillas plegable, con su propio buscador: se abre para
 * elegir una y el resto del tiempo es una sola fila.
 */
function ListaPlantillas<P extends { id: string; nombre: string }>({
  clave,
  titulo,
  icono: Icono,
  plantillas,
  tituloDe,
  onAplicar,
}: {
  clave: string;
  titulo: string;
  icono: LucideIcon;
  plantillas: P[];
  tituloDe: (plantilla: P) => string;
  onAplicar: (plantilla: P) => void;
}) {
  const [abierta, setAbierta] = useState(() => listasAbiertas.has(clave));
  const [query, setQuery] = useState("");

  function alternar() {
    const siguiente = !abierta;
    if (siguiente) listasAbiertas.add(clave);
    else listasAbiertas.delete(clave);
    setAbierta(siguiente);
  }

  const q = normalizarTexto(query.trim());
  const visibles = q ? plantillas.filter((p) => normalizarTexto(p.nombre).includes(q)) : plantillas;

  return (
    <div className="flex flex-col gap-2 rounded-md border border-dashed border-surface-high p-2.5">
      <button
        type="button"
        onClick={alternar}
        aria-expanded={abierta}
        className="flex items-center gap-1.5 text-left text-[0.65rem] font-bold uppercase tracking-wide text-muted transition-colors hover:text-blue-light"
      >
        <Icono className="h-3 w-3 shrink-0" />
        <span className="flex-1">{titulo}</span>
        <span className="rounded-full bg-surface-high px-1.5 py-0.5 tabular-nums">{plantillas.length}</span>
        <ChevronDown className={`h-3.5 w-3.5 shrink-0 transition-transform ${abierta ? "rotate-180" : ""}`} />
      </button>

      {abierta && (
        <>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Buscar en ${titulo.toLowerCase()}…`}
              aria-label={`Buscar en ${titulo.toLowerCase()}`}
              className="hover-field w-full rounded-md bg-surface-high py-1.5 pl-8 pr-7 text-xs text-ink outline-none focus:ring-2 focus:ring-blue-light"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Limpiar búsqueda"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted transition-colors hover:text-danger"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          {visibles.length === 0 ? (
            <p className="text-xs text-muted">Sin resultados para “{query.trim()}”.</p>
          ) : (
            <div className="scroll-blue flex max-h-48 flex-wrap gap-1.5 overflow-y-auto">
              {visibles.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onAplicar(p)}
                  title={tituloDe(p)}
                  className="flex items-center gap-1.5 rounded-full border border-dashed border-blue-light/50 px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-wide text-blue-light transition-colors hover:border-blue-light"
                >
                  <Icono className="h-3 w-3" />
                  {p.nombre}
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function FilaEjercicio({
  ejercicio,
  query,
  onPointerDown,
  onAgregar,
  onVerDemo,
  atenuada,
  uso,
}: {
  ejercicio: Ejercicio;
  query: string;
  onPointerDown: (e: React.PointerEvent) => void;
  onAgregar: () => void;
  onVerDemo?: () => void;
  atenuada: boolean;
  uso?: InfoUso;
}) {
  const { antes, medio, despues } = partirPorCoincidencia(ejercicio.nombre, query);

  return (
    <div
      onPointerDown={onPointerDown}
      className={`flex cursor-grab items-center gap-2 rounded-md bg-surface-high px-2 py-1.5 text-sm transition-opacity active:cursor-grabbing ${
        atenuada ? "opacity-40" : ""
      }`}
    >
      <GripVertical className="h-4 w-4 shrink-0 text-muted/60" />

      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-body">
          {antes}
          {medio && <mark className="rounded-sm bg-blue-light/30 text-ink">{medio}</mark>}
          {despues}
        </span>
        {ejercicio.categoria && (
          <span className="truncate text-[0.65rem] text-muted">{ejercicio.categoria}</span>
        )}
        {uso && (uso.enRutina || uso.etiqueta) && (
          <span className="truncate text-[0.65rem] text-blue-light">
            {[uso.enRutina ? "ya está en esta rutina" : null, uso.etiqueta].filter(Boolean).join(" · ")}
          </span>
        )}
      </span>

      {ejercicio.favorito && <Star className="h-3.5 w-3.5 shrink-0 fill-blue-light text-blue-light" />}

      {onVerDemo && (
        <button
          type="button"
          onClick={onVerDemo}
          aria-label={`Ver demostración de ${ejercicio.nombre}`}
          className="shrink-0 rounded p-1 text-muted transition-colors hover:bg-surface hover:text-blue-light"
        >
          <CircleHelp className="h-4 w-4" />
        </button>
      )}

      <button
        type="button"
        onClick={onAgregar}
        aria-label={`Agregar ${ejercicio.nombre} al final`}
        className="shrink-0 rounded p-1 text-muted transition-colors hover:bg-surface hover:text-blue-light"
      >
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );
}
