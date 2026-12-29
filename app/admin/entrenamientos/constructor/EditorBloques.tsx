"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type Dispatch, type SetStateAction } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  Check,
  GripVertical,
  Layers,
  Link2,
  Link2Off,
  ArrowUp,
  ListPlus,
  Plus,
  Repeat,
  Table2,
  Timer,
  Trash2,
} from "lucide-react";
import type { MediaEjercicio } from "@/lib/rutinas";
import {
  agruparEnCorridas,
  conEjercicioEliminado,
  conEjercicioInsertado,
  esGrupoSeguido,
  esSeleccionContigua,
  nombreDeGrupo,
  tieneSeriesDistintas,
} from "@/lib/agrupamiento";
import type { Plantilla } from "@/lib/plantillas-admin";
import type { PlantillaDia } from "@/lib/plantillas-dia-admin";
import { colorDeBloque, esNombreLibre, OPCIONES_BLOQUE, OTRO } from "@/lib/bloque-nombres";
import { EASE_IN_OUT, EASE_OUT, MOTION_DURATION } from "@/lib/motion";
import {
  AMRAP_MINUTOS_MAX,
  AMRAP_MINUTOS_MIN,
  duracionTotalSegundos,
  EMOM_VUELTAS_MAX,
  esCronometrada,
  ETIQUETA_MODALIDAD,
  MODALIDADES,
  minutosDelCiclo,
  validarModalidad,
  type Modalidad,
} from "@/lib/bloques-cronometrados";
import { InputNumeroSerie } from "./InputNumeroSerie";
import { ManijaRedimensionar } from "@/components/admin/ManijaRedimensionar";
import { useAnchoRedimensionable } from "@/components/admin/useAnchoRedimensionable";
import { BotonGuardarBloqueComoPlantilla } from "./BotonesGuardarPlantilla";
import type { UsoEjercicios } from "@/lib/ejercicios-recientes";
import { CajonEjercicios } from "./CajonEjercicios";
import { ModalDemoEjercicio, type DemoEjercicio } from "./ModalDemoEjercicio";
import { ModalEditarSeriesDia } from "./ModalEditarSeriesDia";
import { NotasPorDefectoContext, type NotasPorDefecto } from "./NotaPorDefecto";
import { editarComentarioDefaultAction } from "../ejercicios/actions";
import { TarjetaEjercicio } from "./TarjetaEjercicio";
import { useArrastre, type Arrastre } from "./useArrastre";
import { useArrastreBloque } from "./useArrastreBloque";
import {
  AGRUPADO_POR_DEFECTO,
  bloquesDesdePlantilla,
  bloquesDesdePlantillaDia,
  configDeBloque,
  conModalidad,
  nombreParaBloqueNuevo,
  nuevaClave,
  nuevoBloque,
  POR_LADO_POR_DEFECTO,
  REPETICIONES_POR_DEFECTO,
  SERIES_POR_DEFECTO,
  SIN_PESO_POR_DEFECTO,
  AL_FALLO_POR_DEFECTO,
  TIPO_MEDIDA_POR_DEFECTO,
  UNIDAD_TIEMPO_POR_DEFECTO,
  type BloqueBorrador,
  type Ejercicio,
  type EjercicioBorrador,
  type EjercicioCatalogo,
} from "./tipos";

const ANCHO_BIBLIOTECA_DEFECTO = 368; // 23rem, lo que medía antes de ser redimensionable
const ANCHO_BIBLIOTECA_MINIMO = 288; // 18rem
const ANCHO_BIBLIOTECA_MAXIMO = 576; // 36rem: nombres largos y compuestos entran sin cortarse

/**
 * El cuerpo del editor: arrastre, huecos, agrupamiento en biseries, cajón de
 * ejercicios y los bloques con sus tarjetas. No sabe QUÉ se está editando (el
 * día de un alumno, una plantilla) ni CÓMO se guarda — el borrador entra y
 * sale por `bloques`/`setBloques`, y quien lo use pone su propio encabezado,
 * sus acciones y su forma de persistir.
 */
export function EditorBloques({
  bloques,
  setBloques,
  catalogo: catalogoBase,
  recientes,
  masUtilizados,
  entrenados,
  usoEjercicios,
  plantillas,
  plantillasDia,
  titulo,
  acciones,
  formId,
  onGuardar,
  camposOcultos,
  maxBloques,
  nombreBloqueEditable = true,
  onPlantillaCreada,
}: {
  bloques: BloqueBorrador[];
  setBloques: Dispatch<SetStateAction<BloqueBorrador[]>>;
  /** Catálogo que viene del servidor. El editor le suma los que se crean desde la propia biblioteca. */
  catalogo: EjercicioCatalogo[];
  recientes: Ejercicio[];
  masUtilizados: Ejercicio[];
  /** Ejercicios que el alumno ya entrenó. Va `[]` cuando no hay alumno: el cajón omite las secciones vacías. */
  entrenados: Ejercicio[];
  /** Sólo al armar la rutina de un alumno: cuándo usó cada ejercicio. En plantillas no viene. */
  usoEjercicios?: UsoEjercicios;
  plantillas: Plantilla[];
  plantillasDia: PlantillaDia[];
  /** Lo que se lee a la izquierda del contador de ejercicios. */
  /** Sin título cuando ya lo muestra la barra de guardado. */
  titulo?: React.ReactNode;
  /** Botones extra del header, antes de los propios del editor. */
  acciones?: React.ReactNode;
  /** Id del `<form>` de guardado. La barra de guardado lo dispara con `form={formId}` desde afuera. */
  formId: string;
  onGuardar: (formData: FormData) => void;
  /** Los `<input type="hidden">` con el payload que cada editor manda a su action. */
  camposOcultos: React.ReactNode;
  /** Tope de bloques. Con `1` desaparecen "Nuevo bloque" y la zona de soltar al final. */
  maxBloques?: number;
  /** Con `false`, el nombre del bloque no se edita acá (lo define quien contiene al editor). */
  nombreBloqueEditable?: boolean;
  /** Si no viene, no se ofrece "guardar este bloque como plantilla". */
  onPlantillaCreada?: (plantilla: Plantilla) => void;
}) {
  // Los ejercicios creados desde el propio constructor se suman al catálogo
  // que vino del servidor en vez de reemplazarlo: así aparecen al toque en la
  // biblioteca sin recargar, y si el padre vuelve a traer el catálogo fresco
  // (que ya los incluye) no se pisa nada, sólo quedan duplicados por un
  // instante hasta el próximo montaje. Por eso se de-duplica por id.
  // Los ejercicios que ya tiene el día que se está editando (para marcarlos en el cajón).
  // Por la lista de ids y no por `bloques`: así el Set (y con él el cajón)
  // sólo cambia cuando entra o sale un ejercicio, no en cada tecla.
  const firmaIds = bloques.map((b) => b.ejercicios.map((e) => e.ejercicioId).join(",")).join(",");
  const idsEnRutina = useMemo(() => new Set(firmaIds.split(",").filter(Boolean)), [firmaIds]);
  const [creados, setCreados] = useState<EjercicioCatalogo[]>([]);
  const catalogo = useMemo(() => {
    if (creados.length === 0) return catalogoBase;
    const conocidos = new Set(catalogoBase.map((e) => e.id));
    return [...catalogoBase, ...creados.filter((e) => !conocidos.has(e.id))];
  }, [catalogoBase, creados]);

  const { ancho: anchoBiblioteca, alPresionarManija: alPresionarManijaBiblioteca, restaurar: restaurarAnchoBiblioteca } =
    useAnchoRedimensionable({
      clave: "panel-ancho-biblioteca",
      porDefecto: ANCHO_BIBLIOTECA_DEFECTO,
      minimo: ANCHO_BIBLIOTECA_MINIMO,
      maximo: ANCHO_BIBLIOTECA_MAXIMO,
      crecePararDerecha: false, // el cajón está a la derecha: arrastrar hacia la izquierda lo agranda
    });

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
  // Comentarios por defecto guardados desde acá en esta sesión: pisan al del
  // catálogo hasta que la página vuelva a traer los datos del servidor.
  const [comentariosGuardados, setComentariosGuardados] = useState<Map<string, string>>(new Map());
  const comentariosCatalogo = useMemo(
    () => new Map(catalogo.map((e) => [e.id, e.comentarioDefault])),
    [catalogo],
  );
  const comentarioDe = useCallback(
    (ejercicioId: string) => comentariosGuardados.get(ejercicioId) ?? comentariosCatalogo.get(ejercicioId) ?? null,
    [comentariosGuardados, comentariosCatalogo],
  );
  const notasPorDefecto = useMemo<NotasPorDefecto>(
    () => ({
      comentarioDe,
      guardar: async (ejercicioId, comentario) => {
        const r = await editarComentarioDefaultAction(ejercicioId, comentario);
        if (!r || !r.ok) return r?.error ?? "No se pudo guardar.";
        setComentariosGuardados((prev) => new Map(prev).set(ejercicioId, comentario));
        return null;
      },
    }),
    [comentarioDe],
  );
  const [demo, setDemo] = useState<DemoEjercicio>(null);
  const [editorSeriesAbierto, setEditorSeriesAbierto] = useState(false);

  const puedeAgregarBloque = maxBloques === undefined || bloques.length < maxBloques;

  const { arrastre, fantasmaRef, alPresionar } = useArrastre((a, destino) => {
    if (!destino || destino.tipo === "cancelar") return; // vuelve todo como estaba
    // Sin cupo no hay zona de "nuevo bloque" dibujada, así que este destino no
    // debería llegar nunca; el corte está igual para que el tope no dependa de
    // que el DOM haya alcanzado a actualizarse.
    if (destino.tipo === "nuevo-bloque" && !puedeAgregarBloque) return;

    setBloques((prev) => {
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
          // Sola en un bloque nuevo no hay grupo que heredar.
          nuevoBloque(nombreParaBloqueNuevo(base), [{ ...a.ejercicio, agrupadoConAnterior: false }]),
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
    if (!arrastre) return { bloques, hueco: null as null | { bloque: number; indice: number } };

    const cancelando = !arrastre.destino || arrastre.destino.tipo === "cancelar";
    if (cancelando) return { bloques, hueco: null };

    // Misma regla que al soltar: si no, mientras dura el gesto la vista previa
    // muestra un grupo que el drop no va a armar.
    const base = arrastre.desde
      ? bloques.map((b, i) =>
          i === arrastre.desde!.bloque
            ? { ...b, ejercicios: conEjercicioEliminado(b.ejercicios, arrastre.desde!.indice) }
            : b,
        )
      : bloques;

    const hueco =
      arrastre.destino!.tipo === "posicion"
        ? { bloque: arrastre.destino!.bloque, indice: arrastre.destino!.indice }
        : null;

    return { bloques: base, hueco };
  }, [arrastre, bloques]);

  const enNuevoBloque = arrastre?.destino?.tipo === "nuevo-bloque";
  const cancelando = Boolean(arrastre) && (!arrastre?.destino || arrastre.destino.tipo === "cancelar");

  // Todos los manejadores que bajan a bloques, tarjetas y cajón son estables
  // (useCallback sobre `setBloques`): así `memo` puede saltearse lo que no
  // cambió. Sin esto, cada tecla en una nota volvía a dibujar el día entero y
  // la biblioteca completa.
  function agregarBloque() {
    setBloques((prev) => [...prev, nuevoBloque(nombreParaBloqueNuevo(prev))]);
  }

  const aplicarPlantilla = useCallback(
    (plantilla: Plantilla) => setBloques((prev) => [...prev, ...bloquesDesdePlantilla(plantilla)]),
    [setBloques],
  );

  /** Igual que aplicar una plantilla de bloque, pero suma TODOS los bloques de la plantilla de día al final. */
  const aplicarPlantillaDia = useCallback(
    (plantilla: PlantillaDia) => setBloques((prev) => [...prev, ...bloquesDesdePlantillaDia(plantilla)]),
    [setBloques],
  );

  function reordenarBloques(desde: number, hasta: number) {
    setBloques((prev) => {
      const copia = [...prev];
      const [item] = copia.splice(desde, 1);
      copia.splice(hasta, 0, item);
      return copia;
    });
  }

  const { indiceArrastrado: bloqueArrastrado, alPresionar: alPresionarBloque } = useArrastreBloque(reordenarBloques);

  const nuevoDesdeCatalogo = useCallback(
    (ejercicio: Ejercicio): EjercicioBorrador => ({
      id: null,
      clave: nuevaClave("ej"),
      ejercicioId: ejercicio.id,
      nombre: ejercicio.nombre,
      series: SERIES_POR_DEFECTO,
      repeticiones: REPETICIONES_POR_DEFECTO,
      // Copia, no referencia: el profe la sigue editando desde acá (nota de
      // `TarjetaEjercicio`) sin que eso toque el default del catálogo.
      observaciones: comentarioDe(ejercicio.id) ?? ejercicio.comentarioDefault ?? null,
      porLado: POR_LADO_POR_DEFECTO,
      tipoMedida: TIPO_MEDIDA_POR_DEFECTO,
      unidadTiempo: UNIDAD_TIEMPO_POR_DEFECTO,
      sinPeso: SIN_PESO_POR_DEFECTO,
      alFallo: AL_FALLO_POR_DEFECTO,
      agrupadoConAnterior: AGRUPADO_POR_DEFECTO,
      descansoSegundos: null,
      progresionSemanal: 0,
      bajadas: null,
    }),
    [comentarioDe],
  );

  const presionarDesdeCajon = useCallback(
    (e: React.PointerEvent, ejercicio: Ejercicio) =>
      alPresionar(e, { origen: "cajon", desde: null, ejercicio: nuevoDesdeCatalogo(ejercicio) }),
    [alPresionar, nuevoDesdeCatalogo],
  );

  /** Atajo sin arrastre: lo manda al final del último bloque (o crea uno). */
  const agregarAlFinal = useCallback(
    (ejercicio: Ejercicio) =>
      setBloques((prev) => {
        const nuevo = nuevoDesdeCatalogo(ejercicio);
        if (prev.length === 0) {
          return [nuevoBloque(nombreParaBloqueNuevo(prev), [nuevo])];
        }
        return prev.map((b, i) => (i === prev.length - 1 ? { ...b, ejercicios: [...b.ejercicios, nuevo] } : b));
      }),
    [setBloques, nuevoDesdeCatalogo],
  );

  /** Un ejercicio recién creado desde la biblioteca: entra al catálogo y cae al final del día. */
  const agregarEjercicioNuevo = useCallback(
    (ejercicio: EjercicioCatalogo) => {
      setCreados((prev) => [...prev, ejercicio]);
      agregarAlFinal(ejercicio);
    },
    [agregarAlFinal],
  );

  /**
   * Cambia un ejercicio buscándolo por clave de bloque y de ejercicio, no por
   * índice: la usan las tarjetas y `ModalEditarSeriesDia`, que edita
   * ejercicios de cualquier bloque del día.
   */
  const actualizarEjercicioEnBloque = useCallback(
    (bloqueClave: string, ejercicioClave: string, cambios: Partial<EjercicioBorrador>) =>
      setBloques((prev) =>
        prev.map((b) =>
          b.clave === bloqueClave
            ? { ...b, ejercicios: b.ejercicios.map((e) => (e.clave === ejercicioClave ? { ...e, ...cambios } : e)) }
            : b,
        ),
      ),
    [setBloques],
  );

  const eliminarEjercicioDeBloque = useCallback(
    (bloqueClave: string, ejercicioClave: string) =>
      setBloques((prev) =>
        prev.map((b) =>
          b.clave === bloqueClave
            ? {
                ...b,
                // Con `conEjercicioEliminado` y no un filter: borrar la cabeza
                // de un grupo tiene que apagarle el flag al que queda abajo, si
                // no la biserie adopta al de arriba.
                ejercicios: conEjercicioEliminado(
                  b.ejercicios,
                  b.ejercicios.findIndex((e) => e.clave === ejercicioClave),
                ),
              }
            : b,
        ),
      ),
    [setBloques],
  );

  /**
   * Prende o apaga el flag de agrupamiento en un conjunto de tarjetas de un
   * bloque. Agrupar = prenderlo en todas las seleccionadas menos la primera
   * (la primera es la cabeza del grupo). Desagrupar = apagarlo en todas.
   * `seguido`: van en la misma serie, sin parar (ver esGrupoSeguido).
   */
  const cambiarAgrupamiento = useCallback(
    (indiceBloque: number, claves: Set<string>, agrupado: boolean, seguido = false) =>
      setBloques((prev) =>
        prev.map((b, i) => {
          if (i !== indiceBloque) return b;
          let esPrimeraDelGrupo = true;
          return {
            ...b,
            ejercicios: b.ejercicios.map((e, j) => {
              if (!claves.has(e.clave)) return e;
              const valor = agrupado && !esPrimeraDelGrupo && j > 0;
              esPrimeraDelGrupo = false;
              return { ...e, agrupadoConAnterior: valor, seguidoConAnterior: valor && seguido };
            }),
          };
        }),
      ),
    [setBloques],
  );

  const renombrarBloque = useCallback(
    (indiceBloque: number, nombre: string) =>
      setBloques((prev) => prev.map((b, i) => (i === indiceBloque ? { ...b, nombre } : b))),
    [setBloques],
  );
  const cambiarModalidadBloque = useCallback(
    (indiceBloque: number, modalidad: Modalidad) =>
      setBloques((prev) => prev.map((b, i) => (i === indiceBloque ? conModalidad(b, modalidad) : b))),
    [setBloques],
  );
  const cambiarParametrosBloque = useCallback(
    (indiceBloque: number, cambios: { duracionSegundos?: number; vueltas?: number }) =>
      setBloques((prev) => prev.map((b, i) => (i === indiceBloque ? { ...b, ...cambios } : b))),
    [setBloques],
  );
  const eliminarBloque = useCallback(
    (indiceBloque: number) => setBloques((prev) => prev.filter((_, i) => i !== indiceBloque)),
    [setBloques],
  );

  const presionarEnRutina = useCallback(
    (e: React.PointerEvent, ejercicio: EjercicioBorrador, indiceBloque: number, indiceEjercicio: number) =>
      alPresionar(e, { origen: "rutina", ejercicio, desde: { bloque: indiceBloque, indice: indiceEjercicio } }),
    [alPresionar],
  );

  const verDemoDeTarjeta = useCallback(
    (ejercicio: EjercicioBorrador) =>
      setDemo({ nombre: ejercicio.nombre, media: mediaPorEjercicio.get(ejercicio.ejercicioId) ?? [] }),
    [mediaPorEjercicio],
  );
  const verDemoDelCajon = useCallback(
    (ejercicio: Ejercicio) => setDemo({ nombre: ejercicio.nombre, media: ejercicio.media }),
    [],
  );

  /**
   * Cuándo vale la pena que framer-motion mida y anime las tarjetas: sólo si
   * cambió el orden o la composición del día (incluido el hueco del arrastre).
   * Escribir en una nota o cambiar series no mueve nada, y medir ~30 tarjetas
   * en cada tecla era lo que más trababa el editor.
   */
  const firmaDisposicion = useMemo(
    () =>
      vista.bloques
        .map((b) => `${b.clave}/${b.modalidad}:${b.ejercicios.map((e) => (e.agrupadoConAnterior ? `+${e.clave}` : e.clave)).join(",")}`)
        .join("|") +
      `#${vista.hueco ? `${vista.hueco.bloque}.${vista.hueco.indice}` : ""}`,
    [vista],
  );

  const grilla = useRef<HTMLDivElement>(null);
  const totalEjercicios = bloques.reduce((n, b) => n + b.ejercicios.length, 0);

  return (
    <NotasPorDefectoContext.Provider value={notasPorDefecto}>
      {/* El form envuelve sólo la grilla: los modales quedan afuera para que
          un Enter dentro de ellos no dispare el guardado. */}
      <form id={formId} action={onGuardar} className="contents">
        {camposOcultos}

        <div
          style={{ "--ancho-biblioteca": `${anchoBiblioteca}px` } as CSSProperties}
          ref={grilla}
          className="grid-constructor-rutina"
        >
        {/* Medio: lo que se va armando */}
        <div className="flex min-w-0 flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-baseline gap-2 font-bold text-ink">
              {titulo}
              <span className="text-xs font-normal text-muted">
                {totalEjercicios} {totalEjercicios === 1 ? "ejercicio" : "ejercicios"} ·{" "}
                {bloques.length} {bloques.length === 1 ? "bloque" : "bloques"}
              </span>
            </h3>
            {/* En el celular los botones van más angostos, para que entren de a dos por renglón. */}
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 max-sm:[&_button]:px-2.5 max-sm:[&_button]:text-[0.7rem] max-sm:[&_button]:normal-case max-sm:[&_button]:tracking-normal">
              {acciones}
              <button
                type="button"
                onClick={() => setEditorSeriesAbierto(true)}
                disabled={totalEjercicios === 0}
                className="flex items-center gap-1.5 rounded-full border border-surface-high px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:border-blue-light hover:text-blue-light disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-surface-high disabled:hover:text-muted"
              >
                <Table2 className="h-3.5 w-3.5" />
                Editar repeticiones/tiempos
              </button>
              {puedeAgregarBloque && (
                <button
                  type="button"
                  onClick={agregarBloque}
                  className="flex items-center gap-1.5 rounded-full border border-surface-high px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:border-blue-light hover:text-blue-light"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Nuevo bloque
                </button>
              )}
            </div>
          </div>

          {vista.bloques.map((bloque, indiceBloque) => {
            const hueco = vista.hueco?.bloque === indiceBloque ? vista.hueco.indice : null;
            return (
              <BloqueRutina
                key={bloque.clave}
                bloque={bloque}
                indice={indiceBloque}
                // Sólo el bloque con el hueco necesita el gesto (para dibujarlo):
                // a los demás no se les cambia nada mientras dura el arrastre.
                arrastre={hueco !== null ? arrastre : null}
                arrastrando={bloqueArrastrado === indiceBloque}
                firmaDisposicion={firmaDisposicion}
                onPresionarManija={alPresionarBloque}
                categorias={categorias}
                mediaPorEjercicio={mediaPorEjercicio}
                nombreEditable={nombreBloqueEditable}
                onVerDemo={verDemoDeTarjeta}
                onPlantillaCreada={onPlantillaCreada}
                hueco={hueco}
                onPresionar={presionarEnRutina}
                onRenombrar={renombrarBloque}
                onCambiarModalidad={cambiarModalidadBloque}
                onCambiarParametros={cambiarParametrosBloque}
                onEliminar={eliminarBloque}
                onCambiarEjercicio={actualizarEjercicioEnBloque}
                onEliminarEjercicio={eliminarEjercicioDeBloque}
                onCambiarAgrupamiento={cambiarAgrupamiento}
              />
            );
          })}

          {puedeAgregarBloque && <ZonaFinDelDia arrastre={arrastre} activa={enNuevoBloque} />}
        </div>

        <ManijaRedimensionar
          etiqueta="Redimensionar biblioteca"
          onPointerDown={alPresionarManijaBiblioteca}
          onDoubleClick={restaurarAnchoBiblioteca}
          className="sticky top-[4.75rem] hidden h-[calc(100vh-5.75rem)] xl:block"
        />

        {/* Derecha: el cajón. Debajo de xl queda apilado abajo. */}
        <CajonEjercicios
          catalogo={catalogo}
          recientes={recientes}
          masUtilizados={masUtilizados}
          entrenados={entrenados}
          usoEjercicios={usoEjercicios}
          idsEnRutina={idsEnRutina}
          plantillas={plantillas}
          onAplicarPlantilla={aplicarPlantilla}
          plantillasDia={plantillasDia}
          onAplicarPlantillaDia={aplicarPlantillaDia}
          onPresionarEjercicio={presionarDesdeCajon}
          onAgregarEjercicio={agregarAlFinal}
          onEjercicioCreado={agregarEjercicioNuevo}
          onVerDemo={verDemoDelCajon}
          claveArrastrada={arrastre?.origen === "cajon" ? `cajon-${arrastre.ejercicio.ejercicioId}` : null}
          cancelando={cancelando}
        />
        </div>
      </form>
      <AtajoBiblioteca grilla={grilla} />

      <TarjetaFlotante
        arrastre={arrastre}
        fantasmaRef={fantasmaRef}
        categoria={arrastre ? categorias.get(arrastre.ejercicio.ejercicioId) : null}
      />
      <ModalDemoEjercicio demo={demo} onCerrar={() => setDemo(null)} />
      <ModalEditarSeriesDia
        abierto={editorSeriesAbierto}
        bloques={bloques}
        onCerrar={() => setEditorSeriesAbierto(false)}
        onCambiarEjercicio={actualizarEjercicioEnBloque}
      />
    </NotasPorDefectoContext.Provider>
  );
}

/**
 * Debajo de `xl` la biblioteca queda al final de la rutina: este botón fijo
 * lleva directo ahí y, una vez en la biblioteca, vuelve a donde se estaba.
 */
function AtajoBiblioteca({ grilla }: { grilla: React.RefObject<HTMLDivElement | null> }) {
  const [enBiblioteca, setEnBiblioteca] = useState(false);
  const origen = useRef<number | null>(null);

  useEffect(() => {
    const cajon = grilla.current?.querySelector('[data-zona="cajon"]');
    if (!cajon) return;
    // Cuenta como "en la biblioteca" recién cuando pasa la mitad de la pantalla, no cuando asoma.
    const observador = new IntersectionObserver(([e]) => setEnBiblioteca(e.isIntersecting), {
      rootMargin: "0px 0px -50% 0px",
    });
    observador.observe(cajon);
    return () => observador.disconnect();
  }, [grilla]);

  function ir() {
    const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
    if (enBiblioteca) {
      const arriba = (grilla.current?.getBoundingClientRect().top ?? 0) + window.scrollY - 80;
      window.scrollTo({ top: origen.current ?? arriba, behavior });
      origen.current = null;
      return;
    }
    origen.current = window.scrollY;
    grilla.current?.querySelector('[data-zona="cajon"]')?.scrollIntoView({ block: "start", behavior });
  }

  return (
    <button
      type="button"
      onClick={ir}
      className="glow-blue fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom))] right-20 z-40 flex h-11 items-center gap-2 rounded-full bg-blue px-4 text-sm font-extrabold text-ink active:scale-95 lg:bottom-7 lg:right-24 xl:hidden"
    >
      {enBiblioteca ? <ArrowUp className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
      {enBiblioteca ? "Volver a la rutina" : "Agregar ejercicio"}
    </button>
  );
}

/**
 * Un bloque del día. Va con `memo` y todos sus manejadores llegan estables
 * desde `EditorBloques`, con el índice o la clave como argumento: así editar
 * un ejercicio vuelve a dibujar sólo su bloque, y dentro de él sólo su tarjeta.
 */
const BloqueRutina = memo(function BloqueRutina({
  bloque,
  indice,
  arrastre,
  arrastrando,
  firmaDisposicion,
  onPresionarManija: presionarManija,
  categorias,
  mediaPorEjercicio,
  nombreEditable,
  onVerDemo,
  onPlantillaCreada,
  hueco,
  onPresionar,
  onRenombrar: renombrar,
  onCambiarModalidad: cambiarModalidad,
  onCambiarParametros: cambiarParametros,
  onEliminar: eliminar,
  onCambiarEjercicio,
  onEliminarEjercicio,
  onCambiarAgrupamiento: cambiarAgrupamiento,
}: {
  bloque: BloqueBorrador;
  indice: number;
  /** El gesto en curso, sólo si el hueco cae en este bloque. */
  arrastre: Arrastre | null;
  /** Este bloque es el que se está reordenando ahora mismo (ver useArrastreBloque). */
  arrastrando: boolean;
  /** Cambia sólo si se reordenó o recompuso el día: es lo que habilita a animar las tarjetas. */
  firmaDisposicion: string;
  onPresionarManija: (e: React.PointerEvent, indiceBloque: number) => void;
  categorias: Map<string, string | null>;
  mediaPorEjercicio: Map<string, MediaEjercicio[]>;
  nombreEditable: boolean;
  onVerDemo: (ejercicio: EjercicioBorrador) => void;
  onPlantillaCreada?: (plantilla: Plantilla) => void;
  hueco: number | null;
  onPresionar: (
    e: React.PointerEvent,
    ejercicio: EjercicioBorrador,
    indiceBloque: number,
    indiceEjercicio: number,
  ) => void;
  onRenombrar: (indiceBloque: number, nombre: string) => void;
  onCambiarModalidad: (indiceBloque: number, modalidad: Modalidad) => void;
  onCambiarParametros: (indiceBloque: number, cambios: { duracionSegundos?: number; vueltas?: number }) => void;
  onEliminar: (indiceBloque: number) => void;
  onCambiarEjercicio: (bloqueClave: string, ejercicioClave: string, cambios: Partial<EjercicioBorrador>) => void;
  onEliminarEjercicio: (bloqueClave: string, ejercicioClave: string) => void;
  onCambiarAgrupamiento: (indiceBloque: number, claves: Set<string>, agrupado: boolean, seguido?: boolean) => void;
}) {
  // Atados a este bloque. Se rehacen en cada render del bloque, pero sólo los
  // usan controles del propio encabezado, no las tarjetas (que van con memo).
  const onPresionarManija = (e: React.PointerEvent) => presionarManija(e, indice);
  const onRenombrar = (nombre: string) => renombrar(indice, nombre);
  const onCambiarModalidad = (modalidad: Modalidad) => cambiarModalidad(indice, modalidad);
  const onCambiarParametros = (cambios: { duracionSegundos?: number; vueltas?: number }) =>
    cambiarParametros(indice, cambios);
  const onEliminar = () => eliminar(indice);
  const onCambiarAgrupamiento = (claves: Set<string>, agrupado: boolean, seguido = false) =>
    cambiarAgrupamiento(indice, claves, agrupado, seguido);

  const [seleccion, setSeleccion] = useState<Set<string>>(() => new Set());

  // Las corridas con el índice plano donde arranca cada una: el arrastre
  // sigue razonando en índices planos del bloque (data-indice / hueco), así
  // que agrupar visualmente no puede cambiar esa numeración.
  const esAmrap = bloque.modalidad === "amrap";
  const esEmom = bloque.modalidad === "emom";
  const cronometrado = esCronometrada(bloque.modalidad);

  const corridas = useMemo(() => {
    // En AMRAP no hay agrupados: cada ejercicio va suelto aunque arrastre un
    // flag viejo (el guardado lo apaga igual).
    const lista = bloque.modalidad === "amrap"
      ? bloque.ejercicios.map((e) => ({ ...e, agrupadoConAnterior: false }))
      : bloque.ejercicios;
    return agruparEnCorridas(lista).reduce<{ ejercicios: EjercicioBorrador[]; inicio: number }[]>(
      (acumulado, ejercicios) => {
        const anterior = acumulado[acumulado.length - 1];
        const inicio = anterior ? anterior.inicio + anterior.ejercicios.length : 0;
        return [...acumulado, { ejercicios, inicio }];
      },
      [],
    );
  }, [bloque.ejercicios, bloque.modalidad]);

  const errorModalidad = validarModalidad(configDeBloque(bloque), bloque.ejercicios);
  const minutosTotales = Math.round((duracionTotalSegundos(configDeBloque(bloque), bloque.ejercicios) ?? 0) / 60);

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
        : esEmom
          ? "Los ejercicios de un mismo minuto tienen que estar uno al lado del otro."
          : "Los ejercicios de una biserie tienen que estar uno al lado del otro.";

  const alternarSeleccion = useCallback((clave: string, seleccionado: boolean) => {
    setSeleccion((prev) => {
      const next = new Set(prev);
      if (seleccionado) next.add(clave);
      else next.delete(clave);
      return next;
    });
  }, []);

  function agruparSeleccion(seguido = false) {
    onCambiarAgrupamiento(new Set(seleccion), true, seguido);
    setSeleccion(new Set());
  }

  return (
    <div
      data-zona="bloque"
      data-bloque={indice}
      className={`flex flex-col gap-2 rounded-md bg-surface p-3 transition-opacity ${arrastrando ? "opacity-50" : ""}`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onPointerDown={onPresionarManija}
          aria-label={`Mover bloque ${bloque.nombre}`}
          className="shrink-0 cursor-grab touch-none rounded p-1 text-muted transition-colors hover:text-blue-light active:cursor-grabbing"
        >
          <GripVertical className="h-4 w-4" />
        </button>
        {cronometrado ? (
          <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-yellow-400/15 px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-wide text-yellow-400">
            <Timer className="h-3 w-3" />
            {ETIQUETA_MODALIDAD[bloque.modalidad]}
          </span>
        ) : (
          <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-surface-high px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-wide text-muted">
            <Layers className="h-3 w-3" />
            {bloque.ejercicios.length > 1 ? "Circuito" : "Bloque"}
          </span>
        )}
        {nombreEditable && (
          <>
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
                className="hover-field min-w-32 flex-1 rounded-md bg-transparent px-1.5 py-1 text-sm font-bold text-ink outline-none focus:bg-surface-high focus:ring-2 focus:ring-blue-light"
              />
            )}
          </>
        )}
        <select
          value={bloque.modalidad}
          onChange={(e) => onCambiarModalidad(e.target.value as Modalidad)}
          aria-label={`Modalidad del bloque ${indice + 1}`}
          title="Normal: series y repeticiones. AMRAP: todas las rondas posibles en un tiempo. EMOM: un ejercicio por minuto."
          data-sin-arrastre
          className="hover-field shrink-0 rounded-md bg-surface-high px-1.5 py-1 text-xs font-bold text-ink outline-none focus:ring-2 focus:ring-blue-light"
        >
          {MODALIDADES.map((m) => (
            <option key={m} value={m}>
              {ETIQUETA_MODALIDAD[m]}
            </option>
          ))}
        </select>
        <span className="hidden shrink-0 text-xs text-muted sm:inline">
          {bloque.ejercicios.length} {bloque.ejercicios.length === 1 ? "ej." : "ejs."}
        </span>
        {cantidadSeleccionada > 0 && !esAmrap && (
          <button
            type="button"
            data-sin-arrastre
            onClick={() => agruparSeleccion()}
            disabled={!puedeAgrupar}
            title={motivoNoAgrupar}
            className="flex shrink-0 items-center gap-1 rounded-full border border-surface-high px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-wide text-muted transition-colors hover:border-blue-light hover:text-blue-light disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-surface-high disabled:hover:text-muted"
          >
            <Link2 className="h-3 w-3" />
            {esEmom ? "Mismo minuto" : "Agrupar"} ({cantidadSeleccionada})
          </button>
        )}
        {cantidadSeleccionada > 0 && !cronometrado && (
          <button
            type="button"
            data-sin-arrastre
            onClick={() => agruparSeleccion(true)}
            disabled={!puedeAgrupar}
            title={motivoNoAgrupar ?? "Se hacen seguidos, sin parar, adentro de cada serie: 10 bolitas + 10 crunch"}
            className="flex shrink-0 items-center gap-1 rounded-full border border-surface-high px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-wide text-muted transition-colors hover:border-blue-light hover:text-blue-light disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-surface-high disabled:hover:text-muted"
          >
            <ListPlus className="h-3 w-3" />
            Misma serie ({cantidadSeleccionada})
          </button>
        )}
        {onPlantillaCreada && (
          <BotonGuardarBloqueComoPlantilla
            nombreSugerido={bloque.nombre}
            ejercicios={bloque.ejercicios}
            config={configDeBloque(bloque)}
            onCreada={onPlantillaCreada}
          />
        )}
        <button
          type="button"
          onClick={onEliminar}
          aria-label={`Eliminar bloque ${bloque.nombre}`}
          className="ml-auto shrink-0 rounded-md p-2 text-muted transition-colors hover:text-danger"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>

      {cronometrado && (
        <div className="flex flex-col gap-1.5 rounded-md border border-yellow-400/25 bg-yellow-400/5 px-3 py-2" data-sin-arrastre>
          <div className="flex flex-wrap items-center gap-2 text-xs text-body">
            <Timer className="h-3.5 w-3.5 shrink-0 text-yellow-400" />
            {esAmrap ? (
              <>
                <span className="font-bold text-ink">Duración</span>
                <InputNumeroSerie
                  valor={Math.round((bloque.duracionSegundos ?? 0) / 60)}
                  onCommit={(minutos) => onCambiarParametros({ duracionSegundos: minutos * 60 })}
                  ariaLabel={`Minutos del AMRAP del bloque ${indice + 1}`}
                  className="hover-field w-14 rounded-md bg-surface-high px-2 py-1 text-center font-bold text-ink outline-none focus:ring-2 focus:ring-yellow-400"
                />
                <span>min · todas las rondas que salgan</span>
              </>
            ) : (
              <>
                <span className="font-bold text-ink">
                  Ciclo de {minutosDelCiclo(bloque.ejercicios)} min ×
                </span>
                <InputNumeroSerie
                  valor={bloque.vueltas ?? 0}
                  onCommit={(vueltas) => onCambiarParametros({ vueltas })}
                  ariaLabel={`Vueltas del EMOM del bloque ${indice + 1}`}
                  className="hover-field w-14 rounded-md bg-surface-high px-2 py-1 text-center font-bold text-ink outline-none focus:ring-2 focus:ring-yellow-400"
                />
                <span>
                  vueltas = <span className="font-bold text-ink">{minutosTotales} min</span>
                </span>
              </>
            )}
          </div>
          <p className="text-[0.7rem] text-muted">
            {esAmrap
              ? `Cada ejercicio es una serie con sus repeticiones o su tiempo (${AMRAP_MINUTOS_MIN} a ${AMRAP_MINUTOS_MAX} min).`
              : `Cada ejercicio es un minuto, en orden. Para hacer dos en el mismo minuto, tildalos y tocá "Mismo minuto" (hasta ${EMOM_VUELTAS_MAX} vueltas).`}
          </p>
          {errorModalidad && bloque.ejercicios.length > 0 && (
            <p className="flex items-center gap-1.5 text-[0.7rem] font-bold text-amber-500">
              <AlertCircle className="h-3 w-3 shrink-0" />
              {errorModalidad}
            </p>
          )}
        </div>
      )}

      <div className="flex flex-col gap-2">
        {corridas.map((corrida, indiceCorrida) => {
          const tarjetas = corrida.ejercicios.map((ejercicio, j) => {
            const i = corrida.inicio + j;
            return (
              <div key={ejercicio.clave} className="contents">
                {hueco === i && arrastre && <Hueco arrastre={arrastre} />}
                <TarjetaEnBloque
                  ejercicio={ejercicio}
                  indiceBloque={indice}
                  indice={i}
                  bloqueClave={bloque.clave}
                  firmaDisposicion={firmaDisposicion}
                  categoria={categorias.get(ejercicio.ejercicioId)}
                  media={mediaPorEjercicio.get(ejercicio.ejercicioId)}
                  seleccionado={seleccion.has(ejercicio.clave)}
                  seleccionable={!esAmrap}
                  cronometrado={cronometrado}
                  onPresionar={onPresionar}
                  onCambiarEjercicio={onCambiarEjercicio}
                  onEliminarEjercicio={onEliminarEjercicio}
                  onVerDemo={onVerDemo}
                  onAlternarSeleccion={alternarSeleccion}
                />
              </div>
            );
          });

          if (corrida.ejercicios.length === 1 && !esEmom) {
            return (
              <div key={corrida.ejercicios[0].clave} className="contents">
                {tarjetas}
              </div>
            );
          }

          // EMOM: cada corrida es un minuto del ciclo, sola o con compañía.
          if (esEmom) {
            return (
              <div
                key={corrida.ejercicios[0].clave}
                className="flex flex-col gap-2 rounded-md border border-yellow-400/25 bg-yellow-400/5 p-2"
              >
                <div className="flex items-center gap-2">
                  <span className="flex items-center gap-1.5 rounded-full bg-yellow-400/15 px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-wide text-yellow-400">
                    <Timer className="h-3 w-3" />
                    Minuto {indiceCorrida + 1}
                  </span>
                  {corrida.ejercicios.length > 1 && (
                    <button
                      type="button"
                      data-sin-arrastre
                      onClick={() => onCambiarAgrupamiento(new Set(corrida.ejercicios.map((e) => e.clave)), false)}
                      className="ml-auto flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[0.65rem] font-bold uppercase tracking-wide text-muted transition-colors hover:text-danger"
                    >
                      <Link2Off className="h-3 w-3" />
                      Separar
                    </button>
                  )}
                </div>
                {tarjetas}
              </div>
            );
          }

          return (
            <div
              key={corrida.ejercicios[0].clave}
              className="flex flex-col gap-2 rounded-md border border-blue-light/40 bg-blue-light/5 p-2"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="flex items-center gap-1.5 rounded-full bg-blue-light/15 px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-wide text-blue-light">
                  <Repeat className="h-3 w-3" />
                  {esGrupoSeguido(corrida.ejercicios) ? "Misma serie" : nombreDeGrupo(corrida.ejercicios.length)}
                </span>
                <button
                  type="button"
                  data-sin-arrastre
                  aria-pressed={esGrupoSeguido(corrida.ejercicios)}
                  title="Prendido: se hacen uno atrás del otro adentro de cada serie, y se descansa al final. Apagado: se alternan series completas."
                  onClick={() =>
                    onCambiarAgrupamiento(
                      new Set(corrida.ejercicios.map((e) => e.clave)),
                      true,
                      !esGrupoSeguido(corrida.ejercicios),
                    )
                  }
                  className={`flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-wide transition-colors ${
                    esGrupoSeguido(corrida.ejercicios)
                      ? "bg-emerald-500/15 text-emerald-500"
                      : "border border-surface-high text-muted hover:border-blue-light hover:text-blue-light"
                  }`}
                >
                  {esGrupoSeguido(corrida.ejercicios) && <Check className="h-3 w-3" />}
                  Seguidos, sin parar
                </button>
                {!cronometrado && tieneSeriesDistintas(corrida.ejercicios) && (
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
              {esGrupoSeguido(corrida.ejercicios) && (
                <p className="px-1 text-[0.7rem] text-muted">
                  El alumno marca la serie una sola vez. Descansa al terminar{" "}
                  <span className="font-bold text-body">{corrida.ejercicios[corrida.ejercicios.length - 1].nombre}</span>: vale el
                  descanso de ese ejercicio.
                </p>
              )}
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
});

/**
 * Una tarjeta dentro de su bloque, con `memo`: recibe los manejadores del
 * editor tal cual (estables) y los ata acá a su ejercicio, así una tecla en
 * otra tarjeta no la vuelve a dibujar.
 *
 * `layoutDependency` es lo que frena a framer-motion: sin él, cualquier
 * render de una tarjeta con `layout` le hace medir todas las del día. Con la
 * firma de disposición sólo mide (y anima) cuando algo cambió de lugar.
 */
const TarjetaEnBloque = memo(function TarjetaEnBloque({
  ejercicio,
  indiceBloque,
  indice,
  bloqueClave,
  firmaDisposicion,
  categoria,
  media,
  seleccionado,
  seleccionable,
  cronometrado,
  onPresionar,
  onCambiarEjercicio,
  onEliminarEjercicio,
  onVerDemo,
  onAlternarSeleccion,
}: {
  ejercicio: EjercicioBorrador;
  indiceBloque: number;
  /** Índice plano dentro del bloque (el que usa el arrastre). */
  indice: number;
  bloqueClave: string;
  firmaDisposicion: string;
  categoria: string | null | undefined;
  media: MediaEjercicio[] | undefined;
  seleccionado: boolean;
  /** En AMRAP no se agrupa: la tarjeta va sin casilla. */
  seleccionable: boolean;
  cronometrado: boolean;
  onPresionar: (
    e: React.PointerEvent,
    ejercicio: EjercicioBorrador,
    indiceBloque: number,
    indiceEjercicio: number,
  ) => void;
  onCambiarEjercicio: (bloqueClave: string, ejercicioClave: string, cambios: Partial<EjercicioBorrador>) => void;
  onEliminarEjercicio: (bloqueClave: string, ejercicioClave: string) => void;
  onVerDemo: (ejercicio: EjercicioBorrador) => void;
  onAlternarSeleccion: (clave: string, seleccionado: boolean) => void;
}) {
  return (
    <motion.div
      layout
      layoutDependency={firmaDisposicion}
      transition={{ duration: MOTION_DURATION.layout, ease: EASE_OUT }}
      data-zona="slot"
      data-indice={indice}
    >
      <TarjetaEjercicio
        ejercicio={ejercicio}
        categoria={categoria}
        media={media}
        onPointerDown={(e) => onPresionar(e, ejercicio, indiceBloque, indice)}
        onCambiar={(cambios) => onCambiarEjercicio(bloqueClave, ejercicio.clave, cambios)}
        onEliminar={() => onEliminarEjercicio(bloqueClave, ejercicio.clave)}
        onVerDemo={() => onVerDemo(ejercicio)}
        seleccionado={seleccionado}
        onSeleccionar={seleccionable ? (v) => onAlternarSeleccion(ejercicio.clave, v) : undefined}
        cronometrado={cronometrado}
      />
    </motion.div>
  );
});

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
  fantasmaRef,
  categoria,
}: {
  arrastre: Arrastre | null;
  fantasmaRef: React.RefObject<HTMLDivElement | null>;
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
          ref={fantasmaRef}
          initial={{ opacity: 0.85 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: MOTION_DURATION.press }}
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            width: arrastre.ancho,
            transform: `translate3d(${arrastre.x - arrastre.offsetX}px, ${arrastre.y - arrastre.offsetY}px, 0)`,
            pointerEvents: "none",
            zIndex: 60,
          }}
        >
          <motion.div
            initial={{ scale: 1 }}
            animate={{ scale: 1.03, rotate: [-1.4, 1.4, -1.4] }}
            transition={{
              rotate: { duration: 0.4, repeat: Infinity, ease: EASE_IN_OUT },
              scale: { duration: MOTION_DURATION.press },
            }}
          >
            <TarjetaEjercicio ejercicio={arrastre.ejercicio} categoria={categoria} flotante />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
