"use client";

import { useMemo, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { AlertCircle, Copy, ImageOff, Loader2, Plus, RefreshCw, Trash2 } from "lucide-react";
import type { CategoriaNutricion, RecetaNutricion } from "@/lib/nutricion";
import { claveMes, diaLargo, diasDeLaSemana, fechaCorta, fechaISO } from "@/lib/fecha";
import { vibrar } from "@/lib/haptics";
import { useConfirm } from "@/components/useConfirm";
import { SuccessToast } from "@/components/SuccessToast";
import { ImagenReceta } from "@/components/nutricion/ImagenReceta";
import type { ComidaAgenda } from "@/lib/nutricion-agenda";
import { copiarDiaAgendaAction, eliminarComidaAgendaAction, guardarComidaAgendaAction, obtenerAgendaMesAction } from "./actions";
import { CalendarioMes } from "./CalendarioMes";
import { CalendarioSemana } from "./CalendarioSemana";
import { SelectorReceta } from "./SelectorReceta";
import { CopiarDia } from "./CopiarDia";

type Vista = "semana" | "mes";
type SheetSelector = { fecha: string; categoria: CategoriaNutricion; comidaExistente?: ComidaAgenda };
type Toast = { titulo: string; descripcion: string };

/** Meses ("YYYY-MM") que hace falta tener cargados para mostrar `vista` centrada en `foco`. */
function clavesNecesarias(vista: Vista, foco: string): string[] {
  if (vista === "mes") {
    return [claveMes(Number(foco.slice(0, 4)), Number(foco.slice(5, 7)))];
  }
  return [...new Set(diasDeLaSemana(foco).map((f) => f.slice(0, 7)))];
}

/**
 * Orquesta toda la pantalla de Agenda: toggle Semana/Mes + calendario +
 * detalle del día + selector de receta + copiar comidas. `fechaFoco` es la
 * única ancla de navegación (para el mes o la semana que se está mirando);
 * `cache` guarda cada mes calendario ya traído (keyed por "YYYY-MM") y nunca
 * se vuelve a pedir — cambiar de día, o alternar entre las dos vistas sin
 * salir del rango ya cargado, no dispara ninguna consulta nueva.
 */
export function AgendaNutricion({
  categorias,
  recetas,
  comidasInicialesPorMes,
  hoy,
}: {
  categorias: CategoriaNutricion[];
  recetas: RecetaNutricion[];
  comidasInicialesPorMes: { clave: string; comidas: ComidaAgenda[] }[];
  hoy: string;
}) {
  const [vista, setVista] = useState<Vista>("semana");
  const [fechaFoco, setFechaFoco] = useState(hoy);
  const [cache, setCache] = useState<Map<string, ComidaAgenda[]>>(
    () => new Map(comidasInicialesPorMes.map(({ clave, comidas }) => [clave, comidas])),
  );
  const [cargandoMes, setCargandoMes] = useState(false);
  const [errorMes, setErrorMes] = useState<string | null>(null);

  // El día de hoy siempre está en el rango inicial (la semana que lo
  // contiene se carga entera al montar, ver page.tsx), así que arrancar
  // seleccionado no depende de en qué mes/semana caiga.
  const [fechaSeleccionada, setFechaSeleccionada] = useState<string | null>(hoy);

  const [sheetSelector, setSheetSelector] = useState<SheetSelector | null>(null);
  const [guardandoSeleccion, setGuardandoSeleccion] = useState(false);
  const [eliminandoId, setEliminandoId] = useState<string | null>(null);
  const [fechaOrigenCopia, setFechaOrigenCopia] = useState<string | null>(null);
  const [copiando, setCopiando] = useState(false);
  const [errorAccion, setErrorAccion] = useState<string | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);

  const { confirm, dialog: dialogoConfirmar } = useConfirm();

  // Mapa global (todos los meses cargados hasta ahora, no sólo el visible):
  // así una semana que cruza dos meses, o alternar de vista, siempre lee de
  // acá sin tener que fusionar nada aparte.
  const comidasPorDia = useMemo(() => {
    const mapa = new Map<string, ComidaAgenda[]>();
    for (const lista of cache.values()) {
      for (const comida of lista) {
        const arr = mapa.get(comida.fecha) ?? [];
        arr.push(comida);
        mapa.set(comida.fecha, arr);
      }
    }
    return mapa;
  }, [cache]);

  const diasConComida = useMemo(() => new Set(comidasPorDia.keys()), [comidasPorDia]);

  const comidasPorCategoria = useMemo(() => {
    const mapa = new Map<string, ComidaAgenda[]>();
    const lista = fechaSeleccionada ? comidasPorDia.get(fechaSeleccionada) ?? [] : [];
    for (const comida of lista) {
      const arr = mapa.get(comida.categoriaId) ?? [];
      arr.push(comida);
      mapa.set(comida.categoriaId, arr);
    }
    return mapa;
  }, [comidasPorDia, fechaSeleccionada]);

  async function asegurarMesesCargados(claves: string[]) {
    const faltantes = claves.filter((clave) => !cache.has(clave));
    if (faltantes.length === 0) return;

    setCargandoMes(true);
    setErrorMes(null);
    const resultados = await Promise.all(
      faltantes.map(async (clave) => {
        const [a, m] = clave.split("-").map(Number);
        return { clave, res: await obtenerAgendaMesAction(a, m) };
      }),
    );
    setCargandoMes(false);

    const fallo = resultados.find((r) => !r.res.ok);
    if (fallo && !fallo.res.ok) {
      setErrorMes(fallo.res.error);
      return;
    }
    setCache((prev) => {
      const copia = new Map(prev);
      for (const { clave, res } of resultados) {
        if (res.ok) copia.set(clave, res.comidas);
      }
      return copia;
    });
  }

  function moverFoco(nuevaFecha: string, vistaDestino: Vista = vista) {
    setFechaFoco(nuevaFecha);
    setFechaSeleccionada(null);
    setErrorAccion(null);
    void asegurarMesesCargados(clavesNecesarias(vistaDestino, nuevaFecha));
  }

  function cambiarMes(delta: -1 | 1) {
    const anio = Number(fechaFoco.slice(0, 4));
    const mes = Number(fechaFoco.slice(5, 7));
    let nuevoMes = mes + delta;
    let nuevoAnio = anio;
    if (nuevoMes < 1) {
      nuevoMes = 12;
      nuevoAnio -= 1;
    } else if (nuevoMes > 12) {
      nuevoMes = 1;
      nuevoAnio += 1;
    }
    moverFoco(`${nuevoAnio}-${String(nuevoMes).padStart(2, "0")}-01`);
  }

  function cambiarSemana(delta: -1 | 1) {
    const [a, m, d] = fechaFoco.split("-").map(Number);
    moverFoco(fechaISO(new Date(a, m - 1, d + delta * 7)));
  }

  function cambiarVista(nueva: Vista) {
    if (nueva === vista) return;
    setVista(nueva);
    void asegurarMesesCargados(clavesNecesarias(nueva, fechaFoco));
  }

  function abrirSelector(categoria: CategoriaNutricion, comidaExistente?: ComidaAgenda) {
    if (!fechaSeleccionada) return;
    setErrorAccion(null);
    setSheetSelector({ fecha: fechaSeleccionada, categoria, comidaExistente });
  }

  function agregarComidaACache(nueva: ComidaAgenda, idReemplazado?: string) {
    const clave = nueva.fecha.slice(0, 7);
    setCache((prev) => {
      const lista = prev.get(clave) ?? [];
      const filtrada = idReemplazado ? lista.filter((c) => c.id !== idReemplazado) : lista;
      return new Map(prev).set(clave, [...filtrada, nueva]);
    });
  }

  async function confirmarSeleccion(recetaId: string) {
    if (!sheetSelector) return;
    setGuardandoSeleccion(true);
    setErrorAccion(null);
    const res = await guardarComidaAgendaAction(
      sheetSelector.fecha,
      sheetSelector.categoria.id,
      recetaId,
      sheetSelector.comidaExistente?.id,
    );
    setGuardandoSeleccion(false);
    if (!res.ok) {
      setErrorAccion(res.error);
      return;
    }
    agregarComidaACache(res.comida, sheetSelector.comidaExistente?.id);
    vibrar();
    setToast({
      titulo: "Comida guardada",
      descripcion: `${sheetSelector.categoria.nombre} · ${res.comida.receta?.nombre ?? ""}`,
    });
    setSheetSelector(null);
  }

  async function quitarComida(comida: ComidaAgenda) {
    const ok = await confirm({
      title: "Quitar comida",
      description: "Se va a sacar de tu agenda. Podés volver a cargarla cuando quieras.",
      confirmLabel: "Quitar",
    });
    if (!ok) return;

    setEliminandoId(comida.id);
    setErrorAccion(null);
    const res = await eliminarComidaAgendaAction(comida.id);
    setEliminandoId(null);
    if (!res.ok) {
      setErrorAccion(res.error);
      return;
    }
    setCache((prev) => {
      const clave = comida.fecha.slice(0, 7);
      const copia = new Map(prev);
      copia.set(clave, (prev.get(clave) ?? []).filter((c) => c.id !== comida.id));
      return copia;
    });
    setToast({ titulo: "Comida eliminada", descripcion: comida.receta?.nombre ?? "Se quitó de tu agenda." });
  }

  async function elegirDestinoCopia(fechaDestino: string) {
    if (!fechaOrigenCopia || fechaDestino === fechaOrigenCopia) return;
    setCopiando(true);
    setErrorAccion(null);
    const res = await copiarDiaAgendaAction(fechaOrigenCopia, fechaDestino);
    setCopiando(false);
    if (!res.ok) {
      setErrorAccion(res.error);
      setFechaOrigenCopia(null);
      return;
    }
    setCache((prev) => {
      const clave = fechaDestino.slice(0, 7);
      const sinDestino = (prev.get(clave) ?? []).filter((c) => c.fecha !== fechaDestino);
      const copia = new Map(prev);
      copia.set(clave, [...sinDestino, ...res.comidas]);
      return copia;
    });
    vibrar();
    setToast(
      res.copiadas > 0
        ? {
            titulo: "Comidas copiadas",
            descripcion: `${res.copiadas} ${res.copiadas === 1 ? "comida agregada" : "comidas agregadas"} a ${fechaCorta(fechaDestino)}.`,
          }
        : { titulo: "Nada para copiar", descripcion: "Ese día ya tenía esas comidas cargadas." },
    );
    setFechaOrigenCopia(null);
  }

  function obtenerDiasConComidaDeMes(a: number, m: number): Set<string> {
    const lista = cache.get(claveMes(a, m));
    return lista ? new Set(lista.map((c) => c.fecha)) : new Set();
  }

  return (
    <div className="flex flex-col gap-5">
      {errorMes && (
        <div className="flex items-center gap-3 rounded-lg bg-surface p-4 text-sm text-danger">
          <AlertCircle className="h-5 w-5 shrink-0" />
          {errorMes}
        </div>
      )}

      <div className="flex justify-center">
        <div role="tablist" aria-label="Vista de la agenda" className="inline-flex gap-1 rounded-lg bg-surface p-1">
          {(["semana", "mes"] as const).map((opcion) => (
            <button
              key={opcion}
              type="button"
              role="tab"
              aria-selected={vista === opcion}
              onClick={() => cambiarVista(opcion)}
              className={`rounded-md px-6 py-2 text-sm font-bold capitalize outline-none transition-colors focus-visible:ring-2 focus-visible:ring-verde-light ${
                vista === opcion ? "bg-verde text-ink" : "text-muted hover:text-ink"
              }`}
            >
              {opcion}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-lg bg-surface p-4">
        {vista === "semana" ? (
          <CalendarioSemana
            fechaFoco={fechaFoco}
            hoy={hoy}
            fechaSeleccionada={fechaSeleccionada}
            diasConComida={diasConComida}
            onSeleccionar={setFechaSeleccionada}
            onCambiarSemana={cambiarSemana}
            cargando={cargandoMes}
          />
        ) : (
          <CalendarioMes
            anio={Number(fechaFoco.slice(0, 4))}
            mes={Number(fechaFoco.slice(5, 7))}
            hoy={hoy}
            fechaSeleccionada={fechaSeleccionada}
            diasConComida={diasConComida}
            onSeleccionar={setFechaSeleccionada}
            onCambiarMes={cambiarMes}
            cargando={cargandoMes}
          />
        )}
      </div>

      {errorAccion && (
        <div className="flex items-center gap-3 rounded-lg bg-surface p-4 text-sm text-danger">
          <AlertCircle className="h-5 w-5 shrink-0" />
          {errorAccion}
        </div>
      )}

      {fechaSeleccionada && (
        <section className="flex flex-col gap-4 rounded-lg bg-surface p-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-xl uppercase leading-none tracking-tight text-ink">
              {diaLargo(fechaSeleccionada)}
            </h2>
            {(comidasPorDia.get(fechaSeleccionada)?.length ?? 0) > 0 && (
              <button
                type="button"
                onClick={() => setFechaOrigenCopia(fechaSeleccionada)}
                className="flex shrink-0 items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-verde-light transition-colors hover:text-ink"
              >
                <Copy className="h-3.5 w-3.5" />
                Copiar comidas
              </button>
            )}
          </div>

          <div className="flex flex-col gap-4">
            {categorias.map((categoria) => {
              const comidas = comidasPorCategoria.get(categoria.id) ?? [];
              return (
                <div key={categoria.id} className="flex flex-col gap-2">
                  <p className="text-xs font-bold uppercase tracking-wide text-muted">{categoria.nombre}</p>
                  {comidas.length > 0 ? (
                    <div className="flex flex-col gap-2">
                      {comidas.map((comida) => (
                        <ComidaCard
                          key={comida.id}
                          comida={comida}
                          eliminando={eliminandoId === comida.id}
                          onCambiar={() => abrirSelector(categoria, comida)}
                          onQuitar={() => quitarComida(comida)}
                        />
                      ))}
                      <button
                        type="button"
                        onClick={() => abrirSelector(categoria)}
                        className="flex w-fit items-center gap-1.5 text-xs font-bold text-verde-light transition-colors hover:text-ink"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Agregar otra
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => abrirSelector(categoria)}
                      className="flex items-center gap-2 rounded-lg border border-dashed border-surface-high px-3 py-3 text-sm font-bold text-muted transition-colors hover:border-verde-light hover:text-verde-light"
                    >
                      <Plus className="h-4 w-4" />
                      Elegir {categoria.nombre.toLowerCase()}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      <SelectorReceta
        abierto={sheetSelector !== null}
        categoria={sheetSelector?.categoria ?? null}
        recetas={recetas}
        guardando={guardandoSeleccion}
        recetaActualId={sheetSelector?.comidaExistente?.receta?.id}
        onSeleccionar={confirmarSeleccion}
        onCerrar={() => setSheetSelector(null)}
      />

      <CopiarDia
        abierto={fechaOrigenCopia !== null}
        fechaOrigen={fechaOrigenCopia}
        hoy={hoy}
        obtenerDiasConComida={obtenerDiasConComidaDeMes}
        onElegirDestino={elegirDestinoCopia}
        onCerrar={() => setFechaOrigenCopia(null)}
        copiando={copiando}
      />

      <AnimatePresence>
        {toast && (
          <SuccessToast titulo={toast.titulo} descripcion={toast.descripcion} onClose={() => setToast(null)} />
        )}
      </AnimatePresence>

      {dialogoConfirmar}
    </div>
  );
}

function ComidaCard({
  comida,
  eliminando,
  onCambiar,
  onQuitar,
}: {
  comida: ComidaAgenda;
  eliminando: boolean;
  onCambiar: () => void;
  onQuitar: () => void;
}) {
  if (!comida.receta) {
    return (
      <div className="flex items-center gap-3 rounded-lg bg-surface-high p-3">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md bg-surface text-muted">
          <ImageOff className="h-5 w-5" />
        </span>
        <span className="flex-1 text-sm text-muted">Receta ya no disponible</span>
        <button
          type="button"
          onClick={onQuitar}
          disabled={eliminando}
          aria-label="Quitar comida"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted transition-colors hover:bg-surface hover:text-danger disabled:opacity-50"
        >
          {eliminando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3 rounded-lg bg-surface-high p-3">
      <ImagenReceta
        src={comida.receta.imagenUrl}
        alt={comida.receta.imagenUrl ? comida.receta.nombre : ""}
        sizes="48px"
        className="h-12 w-12 shrink-0 rounded-md"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="truncate text-sm font-extrabold text-ink">{comida.receta.nombre}</span>
        {comida.receta.etiquetas.length > 0 && (
          <span className="truncate text-xs text-muted">
            {comida.receta.etiquetas.slice(0, 2).map((e) => e.nombre).join(" · ")}
          </span>
        )}
      </div>
      <div className="flex shrink-0 gap-1">
        <button
          type="button"
          onClick={onCambiar}
          aria-label="Cambiar receta"
          className="flex h-8 w-8 items-center justify-center rounded-md text-muted transition-colors hover:bg-surface hover:text-verde-light"
        >
          <RefreshCw className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onQuitar}
          disabled={eliminando}
          aria-label="Quitar comida"
          className="flex h-8 w-8 items-center justify-center rounded-md text-muted transition-colors hover:bg-surface hover:text-danger disabled:opacity-50"
        >
          {eliminando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );
}
