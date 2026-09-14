"use client";

import { useMemo, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { AlertCircle, Copy, ImageOff, Loader2, Plus, RefreshCw, Trash2 } from "lucide-react";
import type { CategoriaNutricion, RecetaNutricion } from "@/lib/nutricion";
import { diaLargo, fechaCorta } from "@/lib/fecha";
import { vibrar } from "@/lib/haptics";
import { useConfirm } from "@/components/useConfirm";
import { SuccessToast } from "@/components/SuccessToast";
import { ImagenReceta } from "@/components/nutricion/ImagenReceta";
import type { ComidaAgenda } from "@/lib/nutricion-agenda";
import { copiarDiaAgendaAction, eliminarComidaAgendaAction, guardarComidaAgendaAction, obtenerAgendaMesAction } from "./actions";
import { CalendarioMes } from "./CalendarioMes";
import { SelectorReceta } from "./SelectorReceta";
import { CopiarDia } from "./CopiarDia";

/** "YYYY-MM" a partir de un año y mes (1-12), o de una fecha "YYYY-MM-DD". */
function claveMes(anio: number, mes: number): string {
  return `${anio}-${String(mes).padStart(2, "0")}`;
}

type SheetSelector = { fecha: string; categoria: CategoriaNutricion; comidaExistente?: ComidaAgenda };
type Toast = { titulo: string; descripcion: string };

/**
 * Orquesta toda la pantalla de Agenda: calendario mensual + detalle del día
 * + selector de receta + copiar comidas. El mes se trae una única vez por
 * mes visitado (`cache`, keyed por "YYYY-MM") — cambiar de día nunca dispara
 * una consulta nueva, sólo lee de lo que ya está en memoria.
 */
export function AgendaNutricion({
  categorias,
  recetas,
  anioInicial,
  mesInicial,
  comidasIniciales,
  hoy,
}: {
  categorias: CategoriaNutricion[];
  recetas: RecetaNutricion[];
  anioInicial: number;
  mesInicial: number;
  comidasIniciales: ComidaAgenda[];
  hoy: string;
}) {
  const [anio, setAnio] = useState(anioInicial);
  const [mes, setMes] = useState(mesInicial);
  const [cache, setCache] = useState<Map<string, ComidaAgenda[]>>(
    () => new Map([[claveMes(anioInicial, mesInicial), comidasIniciales]]),
  );
  const [cargandoMes, setCargandoMes] = useState(false);
  const [errorMes, setErrorMes] = useState<string | null>(null);

  const [fechaSeleccionada, setFechaSeleccionada] = useState<string | null>(
    hoy.startsWith(claveMes(anioInicial, mesInicial)) ? hoy : null,
  );

  const [sheetSelector, setSheetSelector] = useState<SheetSelector | null>(null);
  const [guardandoSeleccion, setGuardandoSeleccion] = useState(false);
  const [eliminandoId, setEliminandoId] = useState<string | null>(null);
  const [fechaOrigenCopia, setFechaOrigenCopia] = useState<string | null>(null);
  const [copiando, setCopiando] = useState(false);
  const [errorAccion, setErrorAccion] = useState<string | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);

  const { confirm, dialog: dialogoConfirmar } = useConfirm();

  const comidasPorDia = useMemo(() => {
    const comidasDelMes = cache.get(claveMes(anio, mes)) ?? [];
    const mapa = new Map<string, ComidaAgenda[]>();
    for (const comida of comidasDelMes) {
      const lista = mapa.get(comida.fecha) ?? [];
      lista.push(comida);
      mapa.set(comida.fecha, lista);
    }
    return mapa;
  }, [cache, anio, mes]);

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

  async function cargarMesSiHaceFalta(a: number, m: number) {
    if (cache.has(claveMes(a, m))) return;
    setCargandoMes(true);
    setErrorMes(null);
    const res = await obtenerAgendaMesAction(a, m);
    setCargandoMes(false);
    if (!res.ok) {
      setErrorMes(res.error);
      return;
    }
    setCache((prev) => new Map(prev).set(claveMes(a, m), res.comidas));
  }

  function cambiarMes(delta: -1 | 1) {
    let nuevoMes = mes + delta;
    let nuevoAnio = anio;
    if (nuevoMes < 1) {
      nuevoMes = 12;
      nuevoAnio -= 1;
    } else if (nuevoMes > 12) {
      nuevoMes = 1;
      nuevoAnio += 1;
    }
    setAnio(nuevoAnio);
    setMes(nuevoMes);
    setFechaSeleccionada(null);
    setErrorAccion(null);
    void cargarMesSiHaceFalta(nuevoAnio, nuevoMes);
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

      <div className="rounded-lg bg-surface p-4">
        <CalendarioMes
          anio={anio}
          mes={mes}
          hoy={hoy}
          fechaSeleccionada={fechaSeleccionada}
          diasConComida={diasConComida}
          onSeleccionar={setFechaSeleccionada}
          onCambiarMes={cambiarMes}
          cargando={cargandoMes}
        />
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
                className="flex shrink-0 items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-blue-light transition-colors hover:text-ink"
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
                        className="flex w-fit items-center gap-1.5 text-xs font-bold text-blue-light transition-colors hover:text-ink"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Agregar otra
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => abrirSelector(categoria)}
                      className="flex items-center gap-2 rounded-lg border border-dashed border-surface-high px-3 py-3 text-sm font-bold text-muted transition-colors hover:border-blue-light hover:text-blue-light"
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
          className="flex h-8 w-8 items-center justify-center rounded-md text-muted transition-colors hover:bg-surface hover:text-blue-light"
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
