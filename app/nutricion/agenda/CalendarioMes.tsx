"use client";

import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { claveMes, construirGrillaMes, MESES } from "@/lib/fecha";
import { EASE_OUT, MOTION_DURATION } from "@/lib/motion";
import { CLASE_FRANJA_ENCABEZADO, DiaCalendario, EsqueletoDias, INICIALES_DIAS } from "./DiaCalendario";
import { useSwipeHorizontal } from "@/hooks/useSwipeHorizontal";

/**
 * Calendario mensual reutilizado tanto por la Agenda (vista "Mes") como por
 * el selector de destino de "Copiar comidas": grilla de 7 columnas hecha a
 * mano (sin librería, ver lib/fecha.ts), hoy resaltado, y un puntito por
 * categoría del día, verde si ya tiene comida (ver `DiaCalendario`). Los días
 * de meses lindantes (relleno de semana) se muestran atenuados y no son clickeables —
 * mantiene la navegación simple: para ver ese día hay que cambiar de mes con
 * las flechas o deslizando.
 */
export function CalendarioMes({
  anio,
  mes,
  hoy,
  fechaSeleccionada,
  coberturaPorDia,
  totalCategorias,
  onSeleccionar,
  onCambiarMes,
  cargando = false,
  encabezadoEnFranja = false,
  fechaDeshabilitada,
}: {
  anio: number;
  mes: number;
  hoy: string;
  fechaSeleccionada: string | null;
  /** Fecha → cuántas categorías ya tienen comida ese día. Sin entrada = día vacío. */
  coberturaPorDia: Map<string, number>;
  totalCategorias: number;
  onSeleccionar: (fecha: string) => void;
  onCambiarMes: (delta: -1 | 1) => void;
  cargando?: boolean;
  /** Encabezado del período como franja separada de los días (ver `CLASE_FRANJA_ENCABEZADO`). */
  encabezadoEnFranja?: boolean;
  /** Ej: el propio día de origen al elegir destino para "Copiar comidas". */
  fechaDeshabilitada?: string;
}) {
  const celdas = construirGrillaMes(anio, mes);
  const clave = claveMes(anio, mes);
  const prefiereMenosMovimiento = useReducedMotion();
  const swipe = useSwipeHorizontal(onCambiarMes, !prefiereMenosMovimiento);

  // De qué lado entra la grilla nueva. Se deduce comparando la clave del mes
  // con la anterior ("2026-09" < "2026-10") en vez de recibir el `delta`: así
  // también sale bien cuando el mes cambia de un salto (el botón "Hoy"), no
  // sólo con las flechas. Ajustado durante el render, mismo patrón que
  // `origenPrevio` en CopiarDia.
  const [clavePrevia, setClavePrevia] = useState(clave);
  const [direccion, setDireccion] = useState(1);
  if (clave !== clavePrevia) {
    setDireccion(clave > clavePrevia ? 1 : -1);
    setClavePrevia(clave);
  }

  const desplazamiento = prefiereMenosMovimiento ? 0 : 24;

  return (
    <div className="flex touch-pan-y flex-col gap-3 will-change-transform" {...swipe}>
      <div className={`flex items-center justify-between gap-2 ${encabezadoEnFranja ? CLASE_FRANJA_ENCABEZADO : ""}`}>
        <button
          type="button"
          onClick={() => onCambiarMes(-1)}
          aria-label="Mes anterior"
          className="flex h-9 w-9 items-center justify-center rounded-full text-body transition-colors hover:bg-surface-high hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-verde-light"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <p className="text-base font-extrabold uppercase tracking-wide text-ink">
          {MESES[mes - 1]} {anio}
        </p>
        <button
          type="button"
          onClick={() => onCambiarMes(1)}
          aria-label="Mes siguiente"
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
        <EsqueletoDias celdas={celdas.length} />
      ) : (
        // `mode="wait"`: el mes que sale termina de irse antes de que entre el
        // que viene, si no los dos se superponen en la misma grilla y se lee
        // como un parpadeo de números encimados.
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={clave}
            initial={{ opacity: 0, transform: `translate3d(${direccion * desplazamiento}px, 0, 0)` }}
            animate={{ opacity: 1, transform: "translate3d(0px, 0, 0)" }}
            exit={{ opacity: 0, transform: `translate3d(${direccion * -desplazamiento}px, 0, 0)` }}
            transition={{ duration: MOTION_DURATION.fast, ease: EASE_OUT }}
            className="grid grid-cols-7 gap-x-1 gap-y-1.5"
          >
            {celdas.map((celda) => (
              <DiaCalendario
                key={celda.fecha}
                fecha={celda.fecha}
                esHoy={celda.fecha === hoy}
                seleccionado={celda.fecha === fechaSeleccionada}
                categoriasCubiertas={celda.delMesActual ? coberturaPorDia.get(celda.fecha) ?? 0 : 0}
                totalCategorias={totalCategorias}
                atenuado={!celda.delMesActual}
                deshabilitado={celda.fecha === fechaDeshabilitada}
                onSeleccionar={onSeleccionar}
              />
            ))}
          </motion.div>
        </AnimatePresence>
      )}
    </div>
  );
}
