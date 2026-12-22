"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AlertCircle, CalendarDays, Search, ShoppingBasket } from "lucide-react";
import type { CategoriaNutricion, RecetaNutricion } from "@/lib/nutricion";
import { claveMes, diasDeLaSemana, fechaCorta, fechaISO } from "@/lib/fecha";
import { vibrar } from "@/lib/haptics";
import { useConfirm } from "@/components/useConfirm";
import { SuccessToast } from "@/components/SuccessToast";
import type { ComidaAgenda } from "@/lib/nutricion-agenda";
import * as accionesReales from "./actions";
import { accionesDemo } from "./acciones-demo";
import { useRutasAlumno } from "@/components/ritmo/rutas";
import { nombreDeComida } from "@/lib/comida-libre";
import { CalendarioMes } from "./CalendarioMes";
import { CalendarioSemana } from "./CalendarioSemana";
import { SelectorReceta } from "./SelectorReceta";
import { CopiarDia } from "./CopiarDia";
import { AccionesComida } from "./AccionesComida";
import { DetalleDiaSemana } from "./DetalleDiaSemana";
import { LeyendaPuntos, ResumenDiaMes } from "./ResumenDiaMes";
import { ListaIngredientes } from "./ListaIngredientes";
import { SuplementosDelDia } from "./SuplementosDelDia";
import type { SuplementoDisponible, SuplementoRutina } from "@/lib/suplementos-alumno";
import { EASE_OUT, MOTION_DURATION } from "@/lib/motion";

type Vista = "semana" | "mes";
type SheetSelector = { fecha: string; categoria: CategoriaNutricion; comidaExistente?: ComidaAgenda };
type ComidaElegida = { categoria: CategoriaNutricion; comida: ComidaAgenda };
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
  suplementosDisponibles,
  rutinaInicial,
}: {
  categorias: CategoriaNutricion[];
  recetas: RecetaNutricion[];
  comidasInicialesPorMes: { clave: string; comidas: ComidaAgenda[] }[];
  hoy: string;
  suplementosDisponibles: SuplementoDisponible[];
  rutinaInicial: SuplementoRutina[];
}) {
  // En /demo las comidas viven sólo en la pantalla.
  const { esDemo } = useRutasAlumno();
  const acciones = useMemo(() => (esDemo ? accionesDemo(recetas, comidasInicialesPorMes) : accionesReales), [esDemo, recetas, comidasInicialesPorMes]);

  const [rutina, setRutina] = useState(rutinaInicial);
  const [vista, setVista] = useState<Vista>("semana");
  const [direccionVista, setDireccionVista] = useState(1);
  const [direccionDetalle, setDireccionDetalle] = useState(1);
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
  const [accionesComida, setAccionesComida] = useState<ComidaElegida | null>(null);
  const [fechaOrigenCopia, setFechaOrigenCopia] = useState<string | null>(null);
  const [copiando, setCopiando] = useState(false);
  const [errorAccion, setErrorAccion] = useState<string | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [listaAbierta, setListaAbierta] = useState(false);
  const prefiereMenosMovimiento = useReducedMotion();

  const { confirm, dialog: dialogoConfirmar } = useConfirm();

  /** Posición de cada categoría (desayuno → cena) para ordenar las comidas de un día. */
  const ordenCategoria = useMemo(
    () => new Map(categorias.map((c, indice) => [c.id, indice])),
    [categorias],
  );

  // Mapa global (todos los meses cargados hasta ahora, no sólo el visible):
  // así una semana que cruza dos meses, o alternar de vista, siempre lee de
  // acá sin tener que fusionar nada aparte. Cada día queda ordenado por
  // categoría y no por orden de carga: la miniatura de la vista semanal
  // muestra la primera comida del día, y "primera" tiene que querer decir
  // siempre lo mismo (el desayuno, no lo último que se tocó).
  const comidasPorDia = useMemo(() => {
    const mapa = new Map<string, ComidaAgenda[]>();
    for (const lista of cache.values()) {
      for (const comida of lista) {
        const arr = mapa.get(comida.fecha) ?? [];
        arr.push(comida);
        mapa.set(comida.fecha, arr);
      }
    }
    for (const lista of mapa.values()) {
      lista.sort(
        (a, b) =>
          (ordenCategoria.get(a.categoriaId) ?? Infinity) - (ordenCategoria.get(b.categoriaId) ?? Infinity),
      );
    }
    return mapa;
  }, [cache, ordenCategoria]);

  /** Fecha → cuántas categorías distintas ya tienen comida. Es lo que el calendario dibuja como puntitos. */
  const coberturaPorDia = useMemo(() => {
    const mapa = new Map<string, number>();
    for (const [fecha, lista] of comidasPorDia) {
      mapa.set(fecha, new Set(lista.map((c) => c.categoriaId)).size);
    }
    return mapa;
  }, [comidasPorDia]);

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
        return { clave, res: await acciones.obtenerAgendaMesAction(a, m) };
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

  /** Vuelve al día de hoy de un salto, sin tener que caminar mes por mes con las flechas. */
  function volverAHoy() {
    moverFoco(hoy);
    setFechaSeleccionada(hoy);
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
    setDireccionVista(nueva === "mes" ? 1 : -1);
    setVista(nueva);
    void asegurarMesesCargados(clavesNecesarias(nueva, fechaFoco));
  }

  function seleccionarFecha(fecha: string) {
    if (fecha === fechaSeleccionada) return;
    setDireccionDetalle(!fechaSeleccionada || fecha > fechaSeleccionada ? 1 : -1);
    setFechaSeleccionada(fecha);
  }

  /**
   * Flecha del resumen de la vista Mes: pasa a la Semana de ese mismo día,
   * donde está el detalle completo. No usa `moverFoco` porque ése limpia la
   * selección, y acá la idea es justamente conservarla.
   */
  function verDetalleEnSemana() {
    if (!fechaSeleccionada) return;
    setDireccionVista(-1);
    setVista("semana");
    setFechaFoco(fechaSeleccionada);
    void asegurarMesesCargados(clavesNecesarias("semana", fechaSeleccionada));
  }

  function abrirAcciones(categoria: CategoriaNutricion, comida: ComidaAgenda) {
    setErrorAccion(null);
    setAccionesComida({ categoria, comida });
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
    const res = await acciones.guardarComidaAgendaAction(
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

  /** Lo mismo que `confirmarSeleccion`, pero para algo que el alumno escribió y no es una receta de la app. */
  async function confirmarTextoLibre(texto: string) {
    if (!sheetSelector) return;
    setGuardandoSeleccion(true);
    setErrorAccion(null);
    const res = await acciones.guardarComidaLibreAgendaAction(
      sheetSelector.fecha,
      sheetSelector.categoria.id,
      texto,
      sheetSelector.comidaExistente?.id,
    );
    setGuardandoSeleccion(false);
    if (!res.ok) {
      setErrorAccion(res.error);
      return;
    }
    agregarComidaACache(res.comida, sheetSelector.comidaExistente?.id);
    vibrar();
    setToast({ titulo: "Comida guardada", descripcion: `${sheetSelector.categoria.nombre} · ${nombreDeComida(res.comida)}` });
    setSheetSelector(null);
  }

  async function quitarComida(comida: ComidaAgenda) {
    const ok = await confirm({
      title: "Quitar comida",
      description: "Se va a quitar de Mis comidas. Podés volver a cargarla cuando quieras.",
      confirmLabel: "Quitar",
    });
    if (!ok) return;

    setErrorAccion(null);
    const res = await acciones.eliminarComidaAgendaAction(comida.id);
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
    setToast({
      titulo: "Comida eliminada",
      descripcion: comida.receta?.nombre ?? comida.textoLibre ?? "Se quitó de Mis comidas.",
    });
  }

  async function elegirDestinoCopia(fechaDestino: string) {
    if (!fechaOrigenCopia || fechaDestino === fechaOrigenCopia) return;
    setCopiando(true);
    setErrorAccion(null);
    const res = await acciones.copiarDiaAgendaAction(fechaOrigenCopia, fechaDestino);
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

  function obtenerCoberturaDelMes(a: number, m: number): Map<string, number> {
    const lista = cache.get(claveMes(a, m));
    if (!lista) return new Map();
    const porFecha = new Map<string, Set<string>>();
    for (const comida of lista) {
      const set = porFecha.get(comida.fecha) ?? new Set<string>();
      set.add(comida.categoriaId);
      porFecha.set(comida.fecha, set);
    }
    return new Map([...porFecha].map(([fecha, cats]) => [fecha, cats.size]));
  }

  // La lista de ingredientes se ofrece recién cuando hay algo que sumar en lo
  // que se está mirando (la semana, o el mes entero en la vista Mes).
  const hayComidasEnVista =
    vista === "semana"
      ? diasDeLaSemana(fechaFoco).some((fecha) => (comidasPorDia.get(fecha)?.length ?? 0) > 0)
      : (cache.get(fechaFoco.slice(0, 7))?.length ?? 0) > 0;

  // Hoy no está a la vista: recién ahí tiene sentido ofrecer volver.
  const hoyFueraDeVista =
    vista === "semana" ? !diasDeLaSemana(fechaFoco).includes(hoy) : fechaFoco.slice(0, 7) !== hoy.slice(0, 7);

  // En compu, dos columnas: la semana (o el mes) y las acciones a la izquierda; el día elegido, a la derecha.
  return (
    <div className="flex flex-col gap-5 lg:grid lg:grid-cols-2 lg:grid-rows-[repeat(6,auto)_1fr] lg:items-start lg:gap-x-8">
      {errorMes && (
        <div className="flex items-center gap-3 rounded-lg bg-surface p-4 text-sm text-danger">
          <AlertCircle className="h-5 w-5 shrink-0" />
          {errorMes}
        </div>
      )}

      <div className="flex items-center justify-center gap-2 lg:col-span-2 lg:row-start-1 lg:justify-start">
        <div role="tablist" aria-label="Vista de Mis comidas" className="inline-flex gap-1 rounded-lg bg-surface p-1">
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
        {hoyFueraDeVista && (
          <button
            type="button"
            onClick={volverAHoy}
            className="flex items-center gap-1.5 rounded-lg border border-surface-high px-3 py-2 text-sm font-bold text-verde-light outline-none transition-colors hover:border-verde-light hover:text-ink focus-visible:ring-2 focus-visible:ring-verde-light"
          >
            <CalendarDays className="h-4 w-4" />
            Hoy
          </button>
        )}
      </div>

      <div className="fondo-calendario-comidas overflow-hidden rounded-lg p-4">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={vista}
            initial={{
              opacity: 0,
              transform: `translate3d(${prefiereMenosMovimiento ? 0 : direccionVista * 16}px, 0, 0)`,
            }}
            animate={{ opacity: 1, transform: "translate3d(0px, 0, 0)" }}
            exit={{
              opacity: 0,
              transform: `translate3d(${prefiereMenosMovimiento ? 0 : direccionVista * -12}px, 0, 0)`,
            }}
            transition={{ duration: MOTION_DURATION.fast, ease: EASE_OUT }}
          >
            {vista === "semana" ? (
              <CalendarioSemana
                fechaFoco={fechaFoco}
                hoy={hoy}
                fechaSeleccionada={fechaSeleccionada}
                comidasPorDia={comidasPorDia}
                coberturaPorDia={coberturaPorDia}
                totalCategorias={categorias.length}
                onSeleccionar={seleccionarFecha}
                onCambiarSemana={cambiarSemana}
                encabezadoEnFranja
                cargando={cargandoMes}
              />
            ) : (
              <CalendarioMes
                anio={Number(fechaFoco.slice(0, 4))}
                mes={Number(fechaFoco.slice(5, 7))}
                hoy={hoy}
                fechaSeleccionada={fechaSeleccionada}
                coberturaPorDia={coberturaPorDia}
                totalCategorias={categorias.length}
                onSeleccionar={seleccionarFecha}
                onCambiarMes={cambiarMes}
                cargando={cargandoMes}
                encabezadoEnFranja
              />
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {errorAccion && (
        <div className="flex items-center gap-3 rounded-lg bg-surface p-4 text-sm text-danger">
          <AlertCircle className="h-5 w-5 shrink-0" />
          {errorAccion}
        </div>
      )}

      <AnimatePresence mode="wait" initial={false}>
        {fechaSeleccionada && (
        <motion.section
          key={`${vista}-${fechaSeleccionada}`}
          initial={{
            opacity: 0,
            transform: `translate3d(${prefiereMenosMovimiento ? 0 : direccionDetalle * 12}px, 0, 0)`,
          }}
          animate={{ opacity: 1, transform: "translate3d(0px, 0, 0)" }}
          exit={{
            opacity: 0,
            transform: `translate3d(${prefiereMenosMovimiento ? 0 : direccionDetalle * -8}px, 0, 0)`,
          }}
          transition={{ duration: MOTION_DURATION.fast, ease: EASE_OUT }}
          className="fondo-detalle-comidas rounded-lg p-4 lg:col-start-2 lg:row-span-6 lg:row-start-2"
        >
          {vista === "semana" ? (
            <DetalleDiaSemana
              fecha={fechaSeleccionada}
              categorias={categorias}
              comidasPorCategoria={comidasPorCategoria}
              onAbrirComida={abrirAcciones}
              onAgregar={(categoria) => abrirSelector(categoria)}
              onCopiar={
                (comidasPorDia.get(fechaSeleccionada)?.length ?? 0) > 0
                  ? () => setFechaOrigenCopia(fechaSeleccionada)
                  : undefined
              }
            />
          ) : (
            <ResumenDiaMes
              fecha={fechaSeleccionada}
              categorias={categorias}
              comidasPorCategoria={comidasPorCategoria}
              onAbrirComida={abrirAcciones}
              onAgregar={(categoria) => abrirSelector(categoria)}
              onVerDetalle={verDetalleEnSemana}
            />
          )}
        </motion.section>
        )}
      </AnimatePresence>

      {fechaSeleccionada && (
        <SuplementosDelDia disponibles={suplementosDisponibles} rutina={rutina} onCambioRutina={setRutina} />
      )}

      {vista === "mes" && <LeyendaPuntos />}

      {hayComidasEnVista && (
        <button
          type="button"
          onClick={() => setListaAbierta(true)}
          className="flex items-center justify-center gap-2 rounded-xl border border-verde/60 bg-verde/10 py-3.5 text-sm font-bold text-verde-light outline-none transition-colors hover:bg-verde/20 focus-visible:ring-2 focus-visible:ring-verde-light"
        >
          <ShoppingBasket className="h-4 w-4" />
          Ingredientes que vas a necesitar
        </button>
      )}

      <Link
        prefetch={false}
        href="/nutricion/todas"
        className="glow-verde flex items-center justify-center gap-2 rounded-xl bg-verde py-3.5 text-sm font-bold text-ink outline-none transition-colors hover:bg-verde/85 focus-visible:ring-2 focus-visible:ring-verde-light"
      >
        <Search className="h-4 w-4" />
        Explorar recetas
      </Link>

      <ListaIngredientes
        abierto={listaAbierta}
        periodoInicial={vista}
        fechaDia={fechaSeleccionada ?? fechaFoco}
        fechaFoco={fechaFoco}
        comidasPorDia={comidasPorDia}
        recetas={recetas}
        totalCategorias={categorias.length}
        onCerrar={() => setListaAbierta(false)}
      />

      <AccionesComida
        abierto={accionesComida !== null}
        comida={accionesComida?.comida ?? null}
        categoria={accionesComida?.categoria ?? null}
        onCambiar={() => {
          if (!accionesComida) return;
          setAccionesComida(null);
          abrirSelector(accionesComida.categoria, accionesComida.comida);
        }}
        onAgregarOtra={() => {
          if (!accionesComida) return;
          setAccionesComida(null);
          abrirSelector(accionesComida.categoria);
        }}
        onQuitar={() => {
          if (!accionesComida) return;
          setAccionesComida(null);
          void quitarComida(accionesComida.comida);
        }}
        onCerrar={() => setAccionesComida(null)}
      />

      <SelectorReceta
        abierto={sheetSelector !== null}
        categoria={sheetSelector?.categoria ?? null}
        recetas={recetas}
        guardando={guardandoSeleccion}
        recetaActualId={sheetSelector?.comidaExistente?.receta?.id}
        textoActual={sheetSelector?.comidaExistente?.textoLibre ?? undefined}
        onSeleccionar={confirmarSeleccion}
        onGuardarLibre={confirmarTextoLibre}
        onCerrar={() => setSheetSelector(null)}
      />

      <CopiarDia
        abierto={fechaOrigenCopia !== null}
        fechaOrigen={fechaOrigenCopia}
        hoy={hoy}
        obtenerCoberturaDelMes={obtenerCoberturaDelMes}
        totalCategorias={categorias.length}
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
