"use client";

import { useActionState, useEffect, useMemo, useRef, useState, useTransition, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  BookmarkPlus,
  Calendar,
  Check,
  CopyPlus,
  GripVertical,
  Layers,
  Link2,
  Link2Off,
  Loader2,
  Plus,
  Repeat,
  RotateCcw,
  Table2,
  Trash2,
} from "lucide-react";
import type { BloquePlanificado, MediaEjercicio } from "@/lib/rutinas";
import {
  agruparEnCorridas,
  conEjercicioEliminado,
  conEjercicioInsertado,
  esSeleccionContigua,
  nombreDeGrupo,
  tieneSeriesDistintas,
} from "@/lib/agrupamiento";
import type { Plantilla } from "@/lib/plantillas-admin";
import type { PlantillaDia } from "@/lib/plantillas-dia-admin";
import type { DiaAdmin } from "@/lib/rutina-admin";
import { colorDeBloque, esNombreLibre, OPCIONES_BLOQUE, OTRO } from "@/lib/bloque-nombres";
import { ManijaRedimensionar } from "@/components/admin/ManijaRedimensionar";
import { useAnchoRedimensionable } from "@/components/admin/useAnchoRedimensionable";
import {
  crearPlantillaDesdeBloqueAction,
  crearPlantillaDiaDesdeDiaAction,
  duplicarRutinaDiaAction,
  guardarRutinaDiaAction,
  renombrarDiaAction,
} from "../actions";
import { CajonEjercicios } from "./CajonEjercicios";
import { ModalDemoEjercicio, type DemoEjercicio } from "./ModalDemoEjercicio";
import { ModalEditarSeriesDia } from "./ModalEditarSeriesDia";
import { TarjetaEjercicio } from "./TarjetaEjercicio";
import { useArrastre, type Arrastre } from "./useArrastre";
import { useArrastreBloque } from "./useArrastreBloque";
import {
  AGRUPADO_POR_DEFECTO,
  bloquesDesdePlan,
  mismoContenido,
  nombreParaBloqueNuevo,
  nuevaClave,
  POR_LADO_POR_DEFECTO,
  REPETICIONES_POR_DEFECTO,
  SERIES_POR_DEFECTO,
  serializarBorrador,
  SIN_PESO_POR_DEFECTO,
  TIPO_MEDIDA_POR_DEFECTO,
  type BloqueBorrador,
  type Ejercicio,
  type EjercicioBorrador,
} from "./tipos";

const ANCHO_BIBLIOTECA_DEFECTO = 368; // 23rem, lo que medía antes de ser redimensionable
const ANCHO_BIBLIOTECA_MINIMO = 288; // 18rem
const ANCHO_BIBLIOTECA_MAXIMO = 576; // 36rem: nombres largos y compuestos entran sin cortarse

export function ConstructorRutina({
  alumnoId,
  diaId,
  dia,
  bloquesIniciales,
  catalogo,
  recientes,
  masUtilizados,
  entrenados,
  plantillas: plantillasIniciales,
  plantillasDia: plantillasDiaIniciales,
  semanasDisponibles,
  selectorDia,
  onRenombrado,
}: {
  alumnoId: string;
  diaId: string;
  dia: DiaAdmin;
  bloquesIniciales: BloquePlanificado[];
  catalogo: Ejercicio[];
  recientes: Ejercicio[];
  masUtilizados: Ejercicio[];
  entrenados: Ejercicio[];
  plantillas: Plantilla[];
  plantillasDia: PlantillaDia[];
  /** Semanas ya existentes del alumno, para el selector de destino al duplicar. */
  semanasDisponibles: number[];
  /** Selector de semana/día, va arriba de la columna del medio. */
  selectorDia?: React.ReactNode;
  onRenombrado: () => void;
}) {
  // Estado propio (no sólo el prop inicial) para que una plantilla creada
  // desde un bloque (o un día entero) aparezca al toque en el cajón, sin
  // recargar la página.
  const [plantillas, setPlantillas] = useState(plantillasIniciales);
  const [plantillasDia, setPlantillasDia] = useState(plantillasDiaIniciales);
  const { ancho: anchoBiblioteca, alPresionarManija: alPresionarManijaBiblioteca, restaurar: restaurarAnchoBiblioteca } =
    useAnchoRedimensionable({
      clave: "panel-ancho-biblioteca",
      porDefecto: ANCHO_BIBLIOTECA_DEFECTO,
      minimo: ANCHO_BIBLIOTECA_MINIMO,
      maximo: ANCHO_BIBLIOTECA_MAXIMO,
      crecePararDerecha: false, // el cajón está a la derecha: arrastrar hacia la izquierda lo agranda
    });

  const guardado = useMemo(() => bloquesDesdePlan(bloquesIniciales), [bloquesIniciales]);
  // Ni la categoría ni la media viven en el borrador (no se guardan con la
  // rutina): se resuelven contra el catálogo al dibujar. Como `catalogo` es
  // el listado completo de ejercicios, cualquier id que aparezca en el
  // borrador —recién arrastrado o ya guardado— está ahí.
  const categorias = useMemo(
    () => new Map(catalogo.map((e) => [e.id, e.categoria])),
    [catalogo],
  );
  const mediaPorEjercicio = useMemo(
    () => new Map(catalogo.map((e) => [e.id, e.media])),
    [catalogo],
  );
  const [demo, setDemo] = useState<DemoEjercicio>(null);
  const [editorSeriesAbierto, setEditorSeriesAbierto] = useState(false);
  // Lo último confirmado contra la base. Se actualiza al guardar, y es contra
  // esto que se decide si hay cambios sin guardar.
  const [referencia, setReferencia] = useState<BloqueBorrador[]>(guardado);
  const [borrador, setBorrador] = useState<BloqueBorrador[]>(guardado);

  const [estado, enviar, guardando] = useActionState(guardarRutinaDiaAction, undefined);

  // Al volver del server action con los ids reales, el borrador local se
  // sincroniza: lo que era `id: null` pasa a tener su id de rutina_ejercicios.
  // Se ajusta durante el render (no en un efecto) para no encadenar un
  // segundo commit con el estado viejo pintado en el medio.
  const [ultimaRespuesta, setUltimaRespuesta] = useState(estado);
  if (estado !== ultimaRespuesta) {
    setUltimaRespuesta(estado);
    if (estado?.ok) {
      const frescos = bloquesDesdePlan(estado.bloques);
      setReferencia(frescos);
      setBorrador(frescos);
    }
  }

  const hayCambios = !mismoContenido(borrador, referencia);

  useEffect(() => {
    if (!hayCambios) return;
    function interceptar(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = "";
    }
    window.addEventListener("beforeunload", interceptar);
    return () => window.removeEventListener("beforeunload", interceptar);
  }, [hayCambios]);

  const { arrastre, alPresionar } = useArrastre((a, destino) => {
    if (!destino || destino.tipo === "cancelar") return; // vuelve todo como estaba

    setBorrador((prev) => {
      // Sacar antes de poner, y con `conEjercicioEliminado` para que la
      // tarjeta que se va no deje enganchado al de abajo con el vecino de
      // arriba (vale igual si el destino es otro bloque). `destino.indice`
      // viene medido sobre la lista SIN la tarjeta en el aire, así que ya está
      // en las coordenadas de `base`.
      const base = a.desde
        ? prev.map((b, i) =>
            i === a.desde!.bloque ? { ...b, ejercicios: conEjercicioEliminado(b.ejercicios, a.desde!.indice) } : b,
          )
        : prev;

      if (destino.tipo === "nuevo-bloque") {
        return [
          ...base,
          {
            id: null,
            clave: nuevaClave("bloque"),
            nombre: nombreParaBloqueNuevo(base),
            // Sola en un bloque nuevo no hay grupo que heredar.
            ejercicios: [{ ...a.ejercicio, agrupadoConAnterior: false }],
          },
        ];
      }

      return base.map((b, i) =>
        i === destino.bloque
          ? { ...b, ejercicios: conEjercicioInsertado(b.ejercicios, destino.indice, a.ejercicio) }
          : b,
      );
    });
  });

  /**
   * Lo que se dibuja mientras dura el gesto: el borrador sin la tarjeta que
   * está en el aire, más la posición del hueco. Al soltar en el cajón el
   * borrador queda intacto, así que el ejercicio que se estaba por agregar
   * simplemente no aparece y el que se reubicaba vuelve a su lugar.
   */
  const vista = useMemo(() => {
    if (!arrastre) return { bloques: borrador, hueco: null as null | { bloque: number; indice: number } };

    const cancelando = !arrastre.destino || arrastre.destino.tipo === "cancelar";
    if (cancelando) return { bloques: borrador, hueco: null };

    // Misma regla que al soltar: si no, mientras dura el gesto la vista previa
    // muestra un grupo que el drop no va a armar.
    const base = arrastre.desde
      ? borrador.map((b, i) =>
          i === arrastre.desde!.bloque
            ? { ...b, ejercicios: conEjercicioEliminado(b.ejercicios, arrastre.desde!.indice) }
            : b,
        )
      : borrador;

    const hueco =
      arrastre.destino!.tipo === "posicion"
        ? { bloque: arrastre.destino!.bloque, indice: arrastre.destino!.indice }
        : null;

    return { bloques: base, hueco };
  }, [arrastre, borrador]);

  const enNuevoBloque = arrastre?.destino?.tipo === "nuevo-bloque";
  const cancelando = Boolean(arrastre) && (!arrastre?.destino || arrastre.destino.tipo === "cancelar");

  function agregarBloque() {
    setBorrador((prev) => [
      ...prev,
      { id: null, clave: nuevaClave("bloque"), nombre: nombreParaBloqueNuevo(prev), ejercicios: [] },
    ]);
  }

  function aplicarPlantilla(plantilla: Plantilla) {
    setBorrador((prev) => [
      ...prev,
      {
        id: null,
        clave: nuevaClave("bloque"),
        nombre: plantilla.nombre,
        ejercicios: plantilla.ejercicios.map((e) => ({
          id: null,
          clave: nuevaClave("ej"),
          ejercicioId: e.ejercicioId,
          nombre: e.nombre,
          series: e.series,
          repeticiones: e.repeticiones,
          observaciones: null,
          porLado: e.porLado,
          tipoMedida: e.tipoMedida,
          sinPeso: e.sinPeso,
          agrupadoConAnterior: e.agrupadoConAnterior,
        })),
      },
    ]);
  }

  /** Igual que aplicar una plantilla de bloque, pero suma TODOS los bloques de la plantilla de día al final. */
  function aplicarPlantillaDia(plantilla: PlantillaDia) {
    setBorrador((prev) => [
      ...prev,
      ...plantilla.bloques.map((b) => ({
        id: null,
        clave: nuevaClave("bloque"),
        nombre: b.nombre,
        ejercicios: b.ejercicios.map((e) => ({
          id: null,
          clave: nuevaClave("ej"),
          ejercicioId: e.ejercicioId,
          nombre: e.nombre,
          series: e.series,
          repeticiones: e.repeticiones,
          observaciones: null,
          porLado: e.porLado,
          tipoMedida: e.tipoMedida,
          sinPeso: e.sinPeso,
          agrupadoConAnterior: e.agrupadoConAnterior,
        })),
      })),
    ]);
  }

  function reordenarBloques(desde: number, hasta: number) {
    setBorrador((prev) => {
      const copia = [...prev];
      const [item] = copia.splice(desde, 1);
      copia.splice(hasta, 0, item);
      return copia;
    });
  }

  const { indiceArrastrado: bloqueArrastrado, alPresionar: alPresionarBloque } = useArrastreBloque(reordenarBloques);

  function nuevoDesdeCatalogo(ejercicio: Ejercicio): EjercicioBorrador {
    return {
      id: null,
      clave: nuevaClave("ej"),
      ejercicioId: ejercicio.id,
      nombre: ejercicio.nombre,
      series: SERIES_POR_DEFECTO,
      repeticiones: REPETICIONES_POR_DEFECTO,
      observaciones: null,
      porLado: POR_LADO_POR_DEFECTO,
      tipoMedida: TIPO_MEDIDA_POR_DEFECTO,
      sinPeso: SIN_PESO_POR_DEFECTO,
      agrupadoConAnterior: AGRUPADO_POR_DEFECTO,
    };
  }

  function presionarDesdeCajon(e: React.PointerEvent, ejercicio: Ejercicio) {
    alPresionar(e, { origen: "cajon", desde: null, ejercicio: nuevoDesdeCatalogo(ejercicio) });
  }

  /** Atajo sin arrastre: lo manda al final del último bloque (o crea uno). */
  function agregarAlFinal(ejercicio: Ejercicio) {
    setBorrador((prev) => {
      const nuevo = nuevoDesdeCatalogo(ejercicio);
      if (prev.length === 0) {
        return [{ id: null, clave: nuevaClave("bloque"), nombre: nombreParaBloqueNuevo(prev), ejercicios: [nuevo] }];
      }
      return prev.map((b, i) =>
        i === prev.length - 1 ? { ...b, ejercicios: [...b.ejercicios, nuevo] } : b,
      );
    });
  }

  /** Igual que `onCambiarEjercicio` de `BloqueRutina`, pero sin depender de un índice de bloque fijo: la usa `ModalEditarSeriesDia`, que edita ejercicios de cualquier bloque del día. */
  function actualizarEjercicioEnBloque(bloqueClave: string, ejercicioClave: string, cambios: Partial<EjercicioBorrador>) {
    setBorrador((prev) =>
      prev.map((b) =>
        b.clave === bloqueClave
          ? { ...b, ejercicios: b.ejercicios.map((e) => (e.clave === ejercicioClave ? { ...e, ...cambios } : e)) }
          : b,
      ),
    );
  }

  /**
   * Prende o apaga el flag de agrupamiento en un conjunto de tarjetas de un
   * bloque. Agrupar = prenderlo en todas las seleccionadas menos la primera
   * (la primera es la cabeza del grupo). Desagrupar = apagarlo en todas.
   */
  function cambiarAgrupamiento(indiceBloque: number, claves: Set<string>, agrupado: boolean) {
    setBorrador((prev) =>
      prev.map((b, i) => {
        if (i !== indiceBloque) return b;
        let esPrimeraDelGrupo = true;
        return {
          ...b,
          ejercicios: b.ejercicios.map((e, j) => {
            if (!claves.has(e.clave)) return e;
            const valor = agrupado && !esPrimeraDelGrupo && j > 0;
            esPrimeraDelGrupo = false;
            return { ...e, agrupadoConAnterior: valor };
          }),
        };
      }),
    );
  }

  function agregarPlantillaCreada(plantilla: Plantilla) {
    setPlantillas((prev) => [...prev, plantilla]);
  }

  function agregarPlantillaDiaCreada(plantilla: PlantillaDia) {
    setPlantillasDia((prev) => [...prev, plantilla]);
  }

  const totalEjercicios = borrador.reduce((n, b) => n + b.ejercicios.length, 0);

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-3">
      {selectorDia}

      <BarraGuardado
        hayCambios={hayCambios}
        guardando={guardando}
        error={estado && !estado.ok ? estado.error : null}
        onDescartar={() => setBorrador(referencia)}
      />

      <form id="constructor-rutina" action={enviar} className="contents">
        <input type="hidden" name="alumnoId" value={alumnoId} />
        <input type="hidden" name="diaId" value={diaId} />
        <input type="hidden" name="borrador" value={JSON.stringify(serializarBorrador(borrador))} />

        <div
          style={{ "--ancho-biblioteca": `${anchoBiblioteca}px` } as CSSProperties}
          className="grid-constructor-rutina"
        >
          {/* Medio: la rutina que se va armando */}
          <div className="flex min-w-0 flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-baseline gap-2 font-bold text-ink">
                Semana {dia.numeroSemana} · Día {dia.numeroDia}
                {dia.nombre && <span className="text-blue-light">{dia.nombre}</span>}
                <span className="text-xs font-normal text-muted">
                  {totalEjercicios} {totalEjercicios === 1 ? "ejercicio" : "ejercicios"} ·{" "}
                  {borrador.length} {borrador.length === 1 ? "bloque" : "bloques"}
                </span>
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <BotonRenombrarDia alumnoId={alumnoId} dia={dia} onRenombrado={onRenombrado} />
                <BotonGuardarDiaComoPlantilla
                  bloques={borrador}
                  disabled={totalEjercicios === 0}
                  onCreada={agregarPlantillaDiaCreada}
                />
                <button
                  type="button"
                  onClick={() => setEditorSeriesAbierto(true)}
                  disabled={totalEjercicios === 0}
                  className="flex items-center gap-1.5 rounded-full border border-surface-high px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:border-blue-light hover:text-blue-light disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-surface-high disabled:hover:text-muted"
                >
                  <Table2 className="h-3.5 w-3.5" />
                  Editar repeticiones/tiempos
                </button>
                <BotonDuplicarDia
                  alumnoId={alumnoId}
                  diaId={diaId}
                  semanasDisponibles={semanasDisponibles}
                  disabled={totalEjercicios === 0 || hayCambios}
                  disabledReason={
                    hayCambios
                      ? "Guardá los cambios de este día antes de duplicarlo."
                      : totalEjercicios === 0
                        ? "Este día no tiene ejercicios para duplicar."
                        : undefined
                  }
                  onDuplicado={onRenombrado}
                />
                <button
                  type="button"
                  onClick={agregarBloque}
                  className="flex items-center gap-1.5 rounded-full border border-surface-high px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:border-blue-light hover:text-blue-light"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Nuevo bloque
                </button>
              </div>
            </div>

            {vista.bloques.map((bloque, indiceBloque) => (
              <BloqueRutina
                key={bloque.clave}
                bloque={bloque}
                indice={indiceBloque}
                arrastre={arrastre}
                arrastrando={bloqueArrastrado === indiceBloque}
                onPresionarManija={(e) => alPresionarBloque(e, indiceBloque)}
                categorias={categorias}
                mediaPorEjercicio={mediaPorEjercicio}
                onVerDemo={(ejercicio) =>
                  setDemo({ nombre: ejercicio.nombre, media: mediaPorEjercicio.get(ejercicio.ejercicioId) ?? [] })
                }
                onPlantillaCreada={agregarPlantillaCreada}
                hueco={vista.hueco?.bloque === indiceBloque ? vista.hueco.indice : null}
                onPresionar={(e, ejercicio, indiceEjercicio) =>
                  alPresionar(e, {
                    origen: "rutina",
                    ejercicio,
                    desde: { bloque: indiceBloque, indice: indiceEjercicio },
                  })
                }
                onRenombrar={(nombre) =>
                  setBorrador((prev) => prev.map((b, i) => (i === indiceBloque ? { ...b, nombre } : b)))
                }
                onEliminar={() => setBorrador((prev) => prev.filter((_, i) => i !== indiceBloque))}
                onCambiarEjercicio={(clave, cambios) =>
                  setBorrador((prev) =>
                    prev.map((b, i) =>
                      i === indiceBloque
                        ? {
                            ...b,
                            ejercicios: b.ejercicios.map((e) => (e.clave === clave ? { ...e, ...cambios } : e)),
                          }
                        : b,
                    ),
                  )
                }
                onEliminarEjercicio={(clave) =>
                  setBorrador((prev) =>
                    prev.map((b, i) =>
                      i === indiceBloque
                        ? {
                            ...b,
                            // Por índice y no por clave: borrar la cabeza de un
                            // grupo tiene que apagarle el flag al que queda
                            // abajo, si no la biserie adopta al de arriba.
                            ejercicios: conEjercicioEliminado(
                              b.ejercicios,
                              b.ejercicios.findIndex((e) => e.clave === clave),
                            ),
                          }
                        : b,
                    ),
                  )
                }
                onCambiarAgrupamiento={(claves, agrupado) => cambiarAgrupamiento(indiceBloque, claves, agrupado)}
              />
            ))}

            <ZonaFinDelDia arrastre={arrastre} activa={enNuevoBloque} />
          </div>

          <ManijaRedimensionar
            etiqueta="Redimensionar biblioteca"
            onPointerDown={alPresionarManijaBiblioteca}
            onDoubleClick={restaurarAnchoBiblioteca}
            className="sticky top-4 hidden h-[calc(100vh-2rem)] xl:block"
          />

          {/* Derecha: el cajón. Debajo de xl queda apilado abajo. */}
          <CajonEjercicios
            catalogo={catalogo}
            recientes={recientes}
            masUtilizados={masUtilizados}
            entrenados={entrenados}
            plantillas={plantillas}
            onAplicarPlantilla={aplicarPlantilla}
            plantillasDia={plantillasDia}
            onAplicarPlantillaDia={aplicarPlantillaDia}
            onPresionarEjercicio={presionarDesdeCajon}
            onAgregarEjercicio={agregarAlFinal}
            onVerDemo={(ejercicio) => setDemo({ nombre: ejercicio.nombre, media: ejercicio.media })}
            claveArrastrada={arrastre?.origen === "cajon" ? `cajon-${arrastre.ejercicio.ejercicioId}` : null}
            cancelando={cancelando}
          />
        </div>
      </form>

      <TarjetaFlotante
        arrastre={arrastre}
        categoria={arrastre ? categorias.get(arrastre.ejercicio.ejercicioId) : null}
      />
      <ModalDemoEjercicio demo={demo} onCerrar={() => setDemo(null)} />
      <ModalEditarSeriesDia
        abierto={editorSeriesAbierto}
        bloques={borrador}
        onCerrar={() => setEditorSeriesAbierto(false)}
        onCambiarEjercicio={actualizarEjercicioEnBloque}
      />
    </div>
  );
}

function BarraGuardado({
  hayCambios,
  guardando,
  error,
  onDescartar,
}: {
  hayCambios: boolean;
  guardando: boolean;
  error: string | null;
  onDescartar: () => void;
}) {
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 transition-colors ${
        hayCambios ? "border-amber-500/40 bg-amber-500/5" : "border-surface-high bg-surface"
      }`}
    >
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        {hayCambios ? (
          <span className="flex items-center gap-2 text-sm font-bold text-amber-500">
            <span className="h-2 w-2 rounded-full bg-amber-500" />
            Cambios sin guardar
          </span>
        ) : (
          <span className="text-sm font-bold text-muted">Sin cambios pendientes</span>
        )}
        {error && (
          <span className="flex items-center gap-1.5 text-xs font-bold text-danger">
            <AlertCircle className="h-3.5 w-3.5" />
            {error}
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onDescartar}
          disabled={!hayCambios || guardando}
          className="flex items-center gap-1.5 rounded-full border border-surface-high px-3 py-2 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:border-danger hover:text-danger disabled:opacity-40 disabled:hover:border-surface-high disabled:hover:text-muted"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Descartar
        </button>
        <button
          type="submit"
          form="constructor-rutina"
          disabled={!hayCambios || guardando}
          className="flex items-center gap-2 rounded-full bg-blue px-4 py-2 text-xs font-extrabold uppercase tracking-wide text-ink transition-opacity disabled:opacity-40"
        >
          {guardando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
          Confirmar cambios
        </button>
      </div>
    </div>
  );
}

function BloqueRutina({
  bloque,
  indice,
  arrastre,
  arrastrando,
  onPresionarManija,
  categorias,
  mediaPorEjercicio,
  onVerDemo,
  onPlantillaCreada,
  hueco,
  onPresionar,
  onRenombrar,
  onEliminar,
  onCambiarEjercicio,
  onEliminarEjercicio,
  onCambiarAgrupamiento,
}: {
  bloque: BloqueBorrador;
  indice: number;
  arrastre: Arrastre | null;
  /** Este bloque es el que se está reordenando ahora mismo (ver useArrastreBloque). */
  arrastrando: boolean;
  onPresionarManija: (e: React.PointerEvent) => void;
  categorias: Map<string, string | null>;
  mediaPorEjercicio: Map<string, MediaEjercicio[]>;
  onVerDemo: (ejercicio: EjercicioBorrador) => void;
  onPlantillaCreada: (plantilla: Plantilla) => void;
  hueco: number | null;
  onPresionar: (e: React.PointerEvent, ejercicio: EjercicioBorrador, indiceEjercicio: number) => void;
  onRenombrar: (nombre: string) => void;
  onEliminar: () => void;
  onCambiarEjercicio: (clave: string, cambios: Partial<EjercicioBorrador>) => void;
  onEliminarEjercicio: (clave: string) => void;
  onCambiarAgrupamiento: (claves: Set<string>, agrupado: boolean) => void;
}) {
  const [seleccion, setSeleccion] = useState<Set<string>>(() => new Set());

  // Las corridas con el índice plano donde arranca cada una: el arrastre
  // sigue razonando en índices planos del bloque (data-indice / hueco), así
  // que agrupar visualmente no puede cambiar esa numeración.
  const corridas = useMemo(() => {
    return agruparEnCorridas(bloque.ejercicios).reduce<{ ejercicios: EjercicioBorrador[]; inicio: number }[]>(
      (acumulado, ejercicios) => {
        const anterior = acumulado[acumulado.length - 1];
        const inicio = anterior ? anterior.inicio + anterior.ejercicios.length : 0;
        return [...acumulado, { ejercicios, inicio }];
      },
      [],
    );
  }, [bloque.ejercicios]);

  // `seleccion` guarda claves y no se limpia cuando una tarjeta tildada se
  // borra o se va a otro bloque, así que el contador y el botón se cuelgan de
  // los índices, que sólo incluyen a las que siguen existiendo acá.
  const indicesSeleccionados = bloque.ejercicios
    .map((e, i) => (seleccion.has(e.clave) ? i : -1))
    .filter((i) => i >= 0);
  const cantidadSeleccionada = indicesSeleccionados.length;
  const puedeAgrupar = esSeleccionContigua(indicesSeleccionados);
  const motivoNoAgrupar =
    cantidadSeleccionada < 2
      ? "Elegí al menos dos ejercicios para agrupar."
      : puedeAgrupar
        ? undefined
        : "Los ejercicios de una biserie tienen que estar uno al lado del otro.";

  function alternarSeleccion(clave: string, seleccionado: boolean) {
    setSeleccion((prev) => {
      const next = new Set(prev);
      if (seleccionado) next.add(clave);
      else next.delete(clave);
      return next;
    });
  }

  function agruparSeleccion() {
    onCambiarAgrupamiento(new Set(seleccion), true);
    setSeleccion(new Set());
  }

  return (
    <div
      data-zona="bloque"
      data-bloque={indice}
      className={`flex flex-col gap-2 rounded-md bg-surface p-3 transition-opacity ${arrastrando ? "opacity-50" : ""}`}
    >
      <div className="flex items-center gap-2">
        <button
          type="button"
          onPointerDown={onPresionarManija}
          aria-label={`Mover bloque ${bloque.nombre}`}
          className="shrink-0 cursor-grab touch-none rounded p-1 text-muted transition-colors hover:text-blue-light active:cursor-grabbing"
        >
          <GripVertical className="h-4 w-4" />
        </button>
        <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-surface-high px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-wide text-muted">
          <Layers className="h-3 w-3" />
          {bloque.ejercicios.length > 1 ? "Circuito" : "Bloque"}
        </span>
        <span
          aria-hidden="true"
          className="h-2.5 w-2.5 shrink-0 rounded-full border border-surface-high"
          style={{ backgroundColor: colorDeBloque(bloque.nombre) ?? "transparent" }}
        />
        <select
          value={esNombreLibre(bloque.nombre) ? OTRO : bloque.nombre}
          onChange={(e) => onRenombrar(e.target.value === OTRO ? "" : e.target.value)}
          aria-label={`Tipo de bloque ${indice + 1}`}
          data-sin-arrastre
          className="hover-field shrink-0 rounded-md bg-surface-high px-1.5 py-1 text-sm font-bold text-ink outline-none focus:ring-2 focus:ring-blue-light"
        >
          {OPCIONES_BLOQUE.map((o) => (
            <option key={o.nombre} value={o.nombre}>
              {o.nombre}
            </option>
          ))}
          <option value={OTRO}>{OTRO}</option>
        </select>
        {esNombreLibre(bloque.nombre) && (
          <input
            type="text"
            value={bloque.nombre}
            onChange={(e) => onRenombrar(e.target.value)}
            placeholder="Nombre del bloque"
            aria-label={`Nombre del bloque ${indice + 1}`}
            data-sin-arrastre
            className="hover-field min-w-0 flex-1 rounded-md bg-transparent px-1.5 py-1 text-sm font-bold text-ink outline-none focus:bg-surface-high focus:ring-2 focus:ring-blue-light"
          />
        )}
        <span className="shrink-0 text-xs text-muted">
          {bloque.ejercicios.length} {bloque.ejercicios.length === 1 ? "ej." : "ejs."}
        </span>
        {cantidadSeleccionada > 0 && (
          <button
            type="button"
            data-sin-arrastre
            onClick={agruparSeleccion}
            disabled={!puedeAgrupar}
            title={motivoNoAgrupar}
            className="flex shrink-0 items-center gap-1 rounded-full border border-surface-high px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-wide text-muted transition-colors hover:border-blue-light hover:text-blue-light disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-surface-high disabled:hover:text-muted"
          >
            <Link2 className="h-3 w-3" />
            Agrupar ({cantidadSeleccionada})
          </button>
        )}
        <BotonGuardarPlantilla
          nombreSugerido={bloque.nombre}
          ejercicios={bloque.ejercicios}
          onCreada={onPlantillaCreada}
        />
        <button
          type="button"
          onClick={onEliminar}
          aria-label={`Eliminar bloque ${bloque.nombre}`}
          className="shrink-0 rounded p-1 text-muted transition-colors hover:text-danger"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>

      <div className="flex flex-col gap-2">
        {corridas.map((corrida) => {
          const tarjetas = corrida.ejercicios.map((ejercicio, j) => {
            const i = corrida.inicio + j;
            return (
              <div key={ejercicio.clave} className="contents">
                {hueco === i && arrastre && <Hueco arrastre={arrastre} />}
                <motion.div layout transition={{ duration: 0.18, ease: "easeOut" }} data-zona="slot" data-indice={i}>
                  <TarjetaEjercicio
                    ejercicio={ejercicio}
                    categoria={categorias.get(ejercicio.ejercicioId)}
                    media={mediaPorEjercicio.get(ejercicio.ejercicioId)}
                    onPointerDown={(e) => onPresionar(e, ejercicio, i)}
                    onCambiar={(cambios) => onCambiarEjercicio(ejercicio.clave, cambios)}
                    onEliminar={() => onEliminarEjercicio(ejercicio.clave)}
                    onVerDemo={() => onVerDemo(ejercicio)}
                    seleccionado={seleccion.has(ejercicio.clave)}
                    onSeleccionar={(v) => alternarSeleccion(ejercicio.clave, v)}
                  />
                </motion.div>
              </div>
            );
          });

          if (corrida.ejercicios.length === 1) {
            return (
              <div key={corrida.ejercicios[0].clave} className="contents">
                {tarjetas}
              </div>
            );
          }

          return (
            <div
              key={corrida.ejercicios[0].clave}
              className="flex flex-col gap-2 rounded-md border border-blue-light/40 bg-blue-light/5 p-2"
            >
              <div className="flex items-center gap-2">
                <span className="flex items-center gap-1.5 rounded-full bg-blue-light/15 px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-wide text-blue-light">
                  <Repeat className="h-3 w-3" />
                  {nombreDeGrupo(corrida.ejercicios.length)}
                </span>
                {tieneSeriesDistintas(corrida.ejercicios) && (
                  <span className="flex items-center gap-1 text-[0.65rem] font-bold text-amber-500">
                    <AlertCircle className="h-3 w-3 shrink-0" />
                    Series distintas ({corrida.ejercicios.map((e) => e.series).join(" y ")}): la última vuelta la hace
                    uno solo.
                  </span>
                )}
                <button
                  type="button"
                  data-sin-arrastre
                  onClick={() => onCambiarAgrupamiento(new Set(corrida.ejercicios.map((e) => e.clave)), false)}
                  className="ml-auto flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[0.65rem] font-bold uppercase tracking-wide text-muted transition-colors hover:text-danger"
                >
                  <Link2Off className="h-3 w-3" />
                  Desagrupar
                </button>
              </div>
              {tarjetas}
            </div>
          );
        })}
        {hueco === bloque.ejercicios.length && arrastre && <Hueco arrastre={arrastre} />}

        {bloque.ejercicios.length === 0 && hueco === null && (
          <p className="rounded-md border border-dashed border-surface-high px-3 py-4 text-center text-xs text-muted">
            Soltá ejercicios acá para armar el circuito.
          </p>
        )}
      </div>
    </div>
  );
}

/**
 * Guarda los ejercicios de un bloque como plantilla nueva y reutilizable —
 * el camino inverso de "aplicar plantilla". Popover chico con nombre
 * sugerido (el del bloque); no pide confirmación aparte porque no es
 * destructivo, sólo crea.
 */
function BotonGuardarPlantilla({
  nombreSugerido,
  ejercicios,
  onCreada,
}: {
  nombreSugerido: string;
  ejercicios: EjercicioBorrador[];
  onCreada: (plantilla: Plantilla) => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const [nombre, setNombre] = useState(nombreSugerido);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const raiz = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!abierto) return;
    function alHacerClickFuera(e: MouseEvent) {
      if (raiz.current && !raiz.current.contains(e.target as Node)) setAbierto(false);
    }
    document.addEventListener("mousedown", alHacerClickFuera);
    return () => document.removeEventListener("mousedown", alHacerClickFuera);
  }, [abierto]);

  function abrir() {
    setNombre(nombreSugerido);
    setError(null);
    setAbierto(true);
  }

  function guardar() {
    const limpio = nombre.trim();
    if (!limpio) {
      setError("Ponele un nombre.");
      return;
    }
    setError(null);
    const formData = new FormData();
    formData.set("nombre", limpio);
    formData.set(
      "ejercicios",
      JSON.stringify(
        ejercicios.map((e) => ({
          ejercicioId: e.ejercicioId,
          series: e.series,
          repeticiones: e.repeticiones,
          porLado: e.porLado,
          tipoMedida: e.tipoMedida,
          sinPeso: e.sinPeso,
          agrupadoConAnterior: e.agrupadoConAnterior,
        })),
      ),
    );

    startTransition(async () => {
      const res = await crearPlantillaDesdeBloqueAction(undefined, formData);
      if (res?.ok) {
        onCreada(res.plantilla);
        setAbierto(false);
      } else {
        setError(res?.error ?? "No se pudo guardar la plantilla.");
      }
    });
  }

  if (ejercicios.length === 0) return null; // no tiene sentido ofrecerlo para un bloque vacío

  return (
    <div ref={raiz} className="relative">
      <button
        type="button"
        data-sin-arrastre
        onClick={abrir}
        aria-label="Guardar este bloque como plantilla"
        className="shrink-0 rounded p-1 text-muted transition-colors hover:text-blue-light"
      >
        <BookmarkPlus className="h-4 w-4" />
      </button>

      {abierto && (
        <div
          data-sin-arrastre
          className="absolute right-0 top-full z-20 mt-1.5 flex w-64 flex-col gap-2 rounded-md border border-surface-high bg-surface-high p-3 shadow-xl"
        >
          <span className="text-xs font-bold uppercase tracking-wide text-muted">Guardar como plantilla</span>
          <input
            autoFocus
            type="text"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && guardar()}
            className="hover-field rounded-md bg-surface px-2.5 py-1.5 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
          />
          {error && <p className="text-xs text-danger">{error}</p>}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={guardar}
              disabled={pending}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-blue py-1.5 text-xs font-extrabold text-ink disabled:opacity-70"
            >
              {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Guardar"}
            </button>
            <button
              type="button"
              onClick={() => setAbierto(false)}
              className="rounded-full border border-surface-high px-3 text-xs font-bold text-muted"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Igual que BotonGuardarPlantilla pero para el día entero: guarda todos los
 * bloques del borrador (con su agrupación) como una plantilla de día, para
 * cuando un día completo salió tan bien que vale la pena reusarlo entero en
 * vez de bloque por bloque.
 */
function BotonGuardarDiaComoPlantilla({
  bloques,
  disabled,
  onCreada,
}: {
  bloques: BloqueBorrador[];
  disabled: boolean;
  onCreada: (plantilla: PlantillaDia) => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const [nombre, setNombre] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const raiz = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!abierto) return;
    function alHacerClickFuera(e: MouseEvent) {
      if (raiz.current && !raiz.current.contains(e.target as Node)) setAbierto(false);
    }
    document.addEventListener("mousedown", alHacerClickFuera);
    return () => document.removeEventListener("mousedown", alHacerClickFuera);
  }, [abierto]);

  function abrir() {
    setNombre("");
    setError(null);
    setAbierto(true);
  }

  function guardar() {
    const limpio = nombre.trim();
    if (!limpio) {
      setError("Ponele un nombre.");
      return;
    }
    setError(null);
    const formData = new FormData();
    formData.set("nombre", limpio);
    formData.set("borrador", JSON.stringify(serializarBorrador(bloques)));

    startTransition(async () => {
      const res = await crearPlantillaDiaDesdeDiaAction(undefined, formData);
      if (res?.ok) {
        onCreada(res.plantilla);
        setAbierto(false);
      } else {
        setError(res?.error ?? "No se pudo guardar la plantilla.");
      }
    });
  }

  return (
    <div ref={raiz} className="relative">
      <button
        type="button"
        onClick={abrir}
        disabled={disabled}
        className="flex items-center gap-1.5 rounded-full border border-surface-high px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:border-blue-light hover:text-blue-light disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-surface-high disabled:hover:text-muted"
      >
        <Calendar className="h-3.5 w-3.5" />
        Guardar día como plantilla
      </button>

      {abierto && (
        <div className="absolute left-0 top-full z-20 mt-1.5 flex w-64 flex-col gap-2 rounded-md border border-surface-high bg-surface-high p-3 shadow-xl">
          <span className="text-xs font-bold uppercase tracking-wide text-muted">Guardar día como plantilla</span>
          <input
            autoFocus
            type="text"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && guardar()}
            placeholder="Ej: Full body A"
            className="hover-field rounded-md bg-surface px-2.5 py-1.5 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
          />
          {error && <p className="text-xs text-danger">{error}</p>}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={guardar}
              disabled={pending}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-blue py-1.5 text-xs font-extrabold text-ink disabled:opacity-70"
            >
              {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Guardar"}
            </button>
            <button
              type="button"
              onClick={() => setAbierto(false)}
              className="rounded-full border border-surface-high px-3 text-xs font-bold text-muted"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Copia la rutina ya guardada de este día a otras semanas, creando SIEMPRE un
 * día nuevo en cada una (nunca sobreescribe un día existente) en el próximo
 * número de día libre de esa semana.
 */
function BotonDuplicarDia({
  alumnoId,
  diaId,
  semanasDisponibles,
  disabled,
  disabledReason,
  onDuplicado,
}: {
  alumnoId: string;
  diaId: string;
  semanasDisponibles: number[];
  disabled: boolean;
  disabledReason?: string;
  /** Avisa al padre que refresque su lista de días: los nuevos días duplicados no aparecen solos. */
  onDuplicado: () => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const [semanas, setSemanas] = useState<Set<number>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [exito, setExito] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const raiz = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!abierto) return;
    function alHacerClickFuera(e: MouseEvent) {
      if (raiz.current && !raiz.current.contains(e.target as Node)) setAbierto(false);
    }
    document.addEventListener("mousedown", alHacerClickFuera);
    return () => document.removeEventListener("mousedown", alHacerClickFuera);
  }, [abierto]);

  function abrir() {
    setSemanas(new Set());
    setError(null);
    setExito(null);
    setAbierto(true);
  }

  function toggleSemana(n: number) {
    setSemanas((prev) => {
      const next = new Set(prev);
      if (next.has(n)) next.delete(n);
      else next.add(n);
      return next;
    });
  }

  function confirmar() {
    if (semanas.size === 0) {
      setError("Elegí al menos una semana.");
      return;
    }
    setError(null);
    setExito(null);
    startTransition(async () => {
      const res = await duplicarRutinaDiaAction(alumnoId, diaId, [...semanas]);
      if (res?.ok) {
        setExito(`Duplicado a ${semanas.size} semana${semanas.size > 1 ? "s" : ""}.`);
        setSemanas(new Set());
        onDuplicado();
      } else {
        setError(res?.error ?? "No se pudo duplicar.");
      }
    });
  }

  return (
    <div ref={raiz} className="relative">
      <button
        type="button"
        onClick={abrir}
        disabled={disabled}
        title={disabled ? disabledReason : undefined}
        className="flex items-center gap-1.5 rounded-full border border-surface-high px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:border-blue-light hover:text-blue-light disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-surface-high disabled:hover:text-muted"
      >
        <CopyPlus className="h-3.5 w-3.5" />
        Duplicar a otras semanas
      </button>

      {abierto && (
        <div className="absolute right-0 top-full z-20 mt-1.5 flex w-72 flex-col gap-3 rounded-md border border-surface-high bg-surface-high p-3 shadow-xl">
          <div className="flex flex-col gap-1">
            <span className="text-xs font-bold uppercase tracking-wide text-muted">Duplicar a otras semanas</span>
            <span className="text-xs text-muted">
              Se crea un día nuevo (con el mismo contenido) en cada semana elegida, en su próximo número de día libre.
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {semanasDisponibles.map((n) => {
              const seleccionada = semanas.has(n);
              return (
                <button
                  key={n}
                  type="button"
                  onClick={() => toggleSemana(n)}
                  aria-pressed={seleccionada}
                  className={`rounded-md px-3 py-1.5 text-xs font-bold transition-colors ${
                    seleccionada ? "bg-blue text-ink" : "bg-surface text-body hover:bg-surface/70"
                  }`}
                >
                  Semana {n}
                </button>
              );
            })}
          </div>

          {error && (
            <p className="flex items-center gap-1.5 text-xs text-danger">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              {error}
            </p>
          )}
          {exito && (
            <p className="flex items-center gap-1.5 text-xs text-blue-light">
              <Check className="h-3.5 w-3.5 shrink-0" />
              {exito}
            </p>
          )}

          <div className="flex gap-2">
            <button
              type="button"
              onClick={confirmar}
              disabled={pending || semanas.size === 0}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-blue py-1.5 text-xs font-extrabold text-ink disabled:opacity-50"
            >
              {pending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                `Duplicar${semanas.size > 0 ? ` a ${semanas.size}` : ""}`
              )}
            </button>
            <button
              type="button"
              onClick={() => setAbierto(false)}
              className="rounded-full border border-surface-high px-3 text-xs font-bold text-muted"
            >
              Cerrar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Cambia el apodo del día (por ejemplo "Piernas") sin tocar su ubicación en
 * la grilla semana/día. Popover chico, igual patrón que las otras acciones
 * de este header.
 */
function BotonRenombrarDia({
  alumnoId,
  dia,
  onRenombrado,
}: {
  alumnoId: string;
  dia: DiaAdmin;
  onRenombrado: () => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const [nombre, setNombre] = useState(dia.nombre ?? "");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function abrir() {
    setNombre(dia.nombre ?? "");
    setError(null);
    setAbierto(true);
  }

  function guardar() {
    setError(null);
    startTransition(async () => {
      const res = await renombrarDiaAction(alumnoId, dia.id, nombre);
      if (res?.ok) {
        setAbierto(false);
        onRenombrado();
      } else {
        setError(res?.error ?? "No se pudo renombrar.");
      }
    });
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => (abierto ? setAbierto(false) : abrir())}
        className="flex items-center gap-1.5 rounded-full border border-surface-high px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:border-blue-light hover:text-blue-light"
      >
        Nombrar día
      </button>
      {abierto && (
        <div className="absolute left-0 top-full z-20 mt-1.5 flex w-56 flex-col gap-2 rounded-md border border-surface-high bg-surface-high p-3 shadow-xl">
          <input
            autoFocus
            type="text"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && guardar()}
            placeholder="Ej: Piernas"
            className="hover-field rounded-md bg-surface px-2.5 py-1.5 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
          />
          {error && <p className="text-xs text-danger">{error}</p>}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={guardar}
              disabled={pending}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-blue py-1.5 text-xs font-extrabold text-ink disabled:opacity-70"
            >
              {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Guardar"}
            </button>
            <button
              type="button"
              onClick={() => setAbierto(false)}
              className="rounded-full border border-surface-high px-3 text-xs font-bold text-muted"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * El hueco tiene el alto exacto de la tarjeta que está en el aire, con barras
 * arriba y abajo que delimitan contra qué vecinos queda. Distingue agregar de
 * mover sólo mientras dura el gesto: una vez soltada, toda tarjeta es igual.
 */
function Hueco({ arrastre }: { arrastre: Arrastre }) {
  const esNuevo = arrastre.origen === "cajon";
  const color = esNuevo ? "bg-blue-light" : "bg-muted";

  return (
    <div
      data-zona="hueco"
      style={{ height: arrastre.alto }}
      className="flex flex-col justify-between overflow-hidden rounded-md"
    >
      <span className={`h-[3px] shrink-0 rounded-full ${color}`} />
      <span
        className={`flex items-center justify-center gap-1.5 truncate px-2 text-xs font-bold ${
          esNuevo ? "text-blue-light" : "text-muted"
        }`}
      >
        {esNuevo && <Plus className="h-3.5 w-3.5 shrink-0" />}
        <span className="truncate">
          {esNuevo ? "Agregar acá: " : "Mover acá: "}
          {arrastre.ejercicio.nombre}
        </span>
      </span>
      <span className={`h-[3px] shrink-0 rounded-full ${color}`} />
    </div>
  );
}

function ZonaFinDelDia({ arrastre, activa }: { arrastre: Arrastre | null; activa: boolean }) {
  return (
    <div data-zona="fin" className="rounded-md border border-dashed border-surface-high p-3">
      {activa && arrastre ? (
        <Hueco arrastre={arrastre} />
      ) : (
        <p className="text-center text-xs text-muted">
          {arrastre
            ? "Soltá acá para armar un bloque nuevo."
            : "Arrastrá un ejercicio acá para armar un bloque nuevo."}
        </p>
      )}
    </div>
  );
}

/** La misma tarjeta de la lista, siguiendo al cursor: elevada y con un temblor sutil. */
function TarjetaFlotante({
  arrastre,
  categoria,
}: {
  arrastre: Arrastre | null;
  categoria?: string | null;
}) {
  // En el servidor no hay `document`. No hay riesgo de desajuste de
  // hidratación: `arrastre` recién deja de ser null tras un gesto del usuario,
  // así que el primer render del cliente también es vacío.
  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {arrastre && (
        <motion.div
          initial={{ scale: 1 }}
          animate={{ scale: 1.03, rotate: [-1.4, 1.4, -1.4] }}
          exit={{ opacity: 0, scale: 0.98 }}
          transition={{
            rotate: { duration: 0.4, repeat: Infinity, ease: "easeInOut" },
            scale: { duration: 0.12 },
          }}
          style={{
            position: "fixed",
            top: arrastre.y - arrastre.offsetY,
            left: arrastre.x - arrastre.offsetX,
            width: arrastre.ancho,
            pointerEvents: "none",
            zIndex: 60,
          }}
        >
          <TarjetaEjercicio ejercicio={arrastre.ejercicio} categoria={categoria} flotante />
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
