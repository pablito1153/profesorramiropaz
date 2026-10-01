"use client";

import { useState } from "react";
import Image from "next/image";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronLeft, ChevronRight, Utensils } from "lucide-react";
import { diasDeLaSemana, MESES } from "@/lib/fecha";
import { EASE_OUT, MOTION_DURATION } from "@/lib/motion";
import type { ComidaAgenda } from "@/lib/nutricion-agenda";
import { esComidaLibre } from "@/lib/comida-libre";
import { CLASE_FRANJA_ENCABEZADO, DiaCalendario, EsqueletoDias, INICIALES_DIAS } from "./DiaCalendario";
import { useSwipeHorizontal } from "@/hooks/useSwipeHorizontal";

/**
 * "21 – 27 septiembre", o "31 ago – 6 sep" si la semana pisa dos meses: el
 * mes se nombra una sola vez cuando alcanza, que es el caso de casi todas.
 */
export function etiquetaSemana(desde: string, hasta: string): string {
  const mesDesde = Number(desde.slice(5, 7));
  const mesHasta = Number(hasta.slice(5, 7));
  const diaDesde = Number(desde.slice(-2));
  const diaHasta = Number(hasta.slice(-2));
  if (mesDesde === mesHasta) return `${diaDesde} – ${diaHasta} ${MESES[mesDesde - 1]}`;
  return `${diaDesde} ${MESES[mesDesde - 1].slice(0, 3)} – ${diaHasta} ${MESES[mesHasta - 1].slice(0, 3)}`;
}

/**
 * Semana actual como fila única de 7 días — vista por defecto de la Agenda:
 * para organizar comidas del día a día alcanza con la semana, sin el ruido
 * de un mes entero. El toggle de la pantalla permite pasar a `CalendarioMes`
 * para navegar más lejos. Mismas celdas (`DiaCalendario`) que la vista
 * mensual, así alternar entre las dos no cambia el lenguaje visual.
 *
 * A diferencia del mes, acá sobra alto para una miniatura por día: de un
 * vistazo se ve QUÉ hay planificado en la semana y no sólo cuánto, que es
 * para lo que se entra a esta vista.
 */
export function CalendarioSemana({
  fechaFoco,
  hoy,
  fechaSeleccionada,
  comidasPorDia,
  coberturaPorDia,
  totalCategorias,
  onSeleccionar,
  onCambiarSemana,
  cargando = false,
  encabezadoEnFranja = false,
}: {
  /** Cualquier fecha "YYYY-MM-DD" dentro de la semana a mostrar. */
  fechaFoco: string;
  hoy: string;
  fechaSeleccionada: string | null;
  /** Comidas de cada día, ya ordenadas por categoría (desayuno primero). */
  comidasPorDia: Map<string, ComidaAgenda[]>;
  coberturaPorDia: Map<string, number>;
  totalCategorias: number;
  onSeleccionar: (fecha: string) => void;
  onCambiarSemana: (delta: -1 | 1) => void;
  cargando?: boolean;
  /** Encabezado del período como franja separada de los días (ver `CLASE_FRANJA_ENCABEZADO`). */
  encabezadoEnFranja?: boolean;
}) {
  const dias = diasDeLaSemana(fechaFoco);
  const prefiereMenosMovimiento = useReducedMotion();
  const swipe = useSwipeHorizontal(onCambiarSemana, !prefiereMenosMovimiento);

  // Misma deducción de dirección que en `CalendarioMes`: el lunes de la
  // semana alcanza como clave ordenable.
  const [clavePrevia, setClavePrevia] = useState(dias[0]);
  const [direccion, setDireccion] = useState(1);
  if (dias[0] !== clavePrevia) {
    setDireccion(dias[0] > clavePrevia ? 1 : -1);
    setClavePrevia(dias[0]);
  }

  const desplazamiento = prefiereMenosMovimiento ? 0 : 24;

  return (
    <div className="flex touch-pan-y flex-col gap-3 will-change-transform" {...swipe}>
      <div className={`flex items-center justify-between gap-2 ${encabezadoEnFranja ? CLASE_FRANJA_ENCABEZADO : ""}`}>
        <button
          type="button"
          onClick={() => onCambiarSemana(-1)}
          aria-label="Semana anterior"
          className="flex h-9 w-9 items-center justify-center rounded-full text-body transition-colors hover:bg-surface-high hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-verde-light"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <p className="text-base font-extrabold uppercase tracking-wide text-ink">
          {etiquetaSemana(dias[0], dias[6])}
        </p>
        <button
          type="button"
          onClick={() => onCambiarSemana(1)}
          aria-label="Semana siguiente"
          className="flex h-9 w-9 items-center justify-center rounded-full text-body transition-colors hover:bg-surface-high hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-verde-light"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-[0.6875rem] font-bold uppercase tracking-wide text-muted">
        {INICIALES_DIAS.map((inicial, indice) => (
          // Índice como key: son 7 letras fijas que nunca se reordenan ni cambian, sin identidad propia más allá de la posición.
          <span key={indice}>{inicial}</span>
        ))}
      </div>

      {cargando ? (
        <EsqueletoDias celdas={7} />
      ) : (
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={dias[0]}
            initial={{ opacity: 0, transform: `translate3d(${direccion * desplazamiento}px, 0, 0)` }}
            animate={{ opacity: 1, transform: "translate3d(0px, 0, 0)" }}
            exit={{ opacity: 0, transform: `translate3d(${direccion * -desplazamiento}px, 0, 0)` }}
            transition={{ duration: MOTION_DURATION.fast, ease: EASE_OUT }}
            className="grid grid-cols-7 gap-1"
          >
            {dias.map((fecha) => (
              <div key={fecha} className="flex flex-col gap-1.5">
                <DiaCalendario
                  fecha={fecha}
                  esHoy={fecha === hoy}
                  seleccionado={fecha === fechaSeleccionada}
                  categoriasCubiertas={coberturaPorDia.get(fecha) ?? 0}
                  totalCategorias={totalCategorias}
                  onSeleccionar={onSeleccionar}
                />
                <MiniaturaDelDia comidas={comidasPorDia.get(fecha) ?? []} />
              </div>
            ))}
          </motion.div>
        </AnimatePresence>
      )}
    </div>
  );
}

/**
 * La primera comida del día como foto chiquita, con un contador si hay más.
 * Una sola y no la lista entera: la columna mide ~42px en un teléfono, así
 * que apilar varias estiraría la fila a lo alto sin que ninguna llegue a
 * leerse. Los días vacíos dejan un recuadro punteado en vez de nada, para
 * que las 7 columnas mantengan la misma altura y la fila no quede dentada.
 */
function MiniaturaDelDia({ comidas }: { comidas: ComidaAgenda[] }) {
  const primera = comidas[0];
  const restantes = comidas.length - 1;

  // Una receta que ya no está disponible sigue dejando el recuadro punteado; una comida libre no tiene foto pero sí cubiertos.
  if (!primera || (!primera.receta && !esComidaLibre(primera))) {
    return (
      <span aria-hidden="true" className="aspect-square w-full rounded-lg border border-dashed border-surface-high" />
    );
  }

  return (
    <span aria-hidden="true" className="relative block aspect-square w-full overflow-hidden rounded-lg bg-surface-high">
      {primera.receta?.imagenUrl ? (
        <Image src={primera.receta.imagenUrl} alt="" fill sizes="48px" className="object-cover" />
      ) : (
        <span className="absolute inset-0 flex items-center justify-center">
          <Utensils className="h-3 w-3 text-muted/60" />
        </span>
      )}
      {restantes > 0 && (
        <span className="absolute inset-x-0 bottom-0 bg-night/75 text-center text-[0.5rem] font-bold leading-[10px] text-ink">
          +{restantes}
        </span>
      )}
    </span>
  );
}
