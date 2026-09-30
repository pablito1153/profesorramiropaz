"use client";

import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { formatearDuracion } from "@/lib/actividades-extra";
import { construirGrillaMes, diaLargo } from "@/lib/fecha";
import { estiloGradienteTarjeta, RGB_CELESTE } from "@/lib/gradiente-tarjeta";
import { indiceMes, moverMes, type Mes, type ResumenMes } from "@/lib/historial-actividad";
import { EASE_OUT, MOTION_DURATION } from "@/lib/motion";

const MESES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];
// Lunes a domingo, como "Esta semana" y el calendario de Mis comidas.
const INICIALES = ["L", "M", "X", "J", "V", "S", "D"];

/**
 * Verde = rutina del profe (el recuadro del día entero), celeste = actividad
 * extra (un punto). Pedido del profe: en el historial la actividad extra va
 * en el celeste de la sección; el ámbar queda sólo para registrarla ("Esta
 * semana", su botón y la hoja de registro).
 */
const RECUADRO_ENTRENAMIENTO = "bg-emerald-400/15 ring-1 ring-inset ring-emerald-400/45";
const COLOR_EXTRA = "bg-celeste-light";

const BOTON_FLECHA =
  "flex h-9 w-9 items-center justify-center rounded-full text-body transition-colors hover:bg-surface-high hover:text-ink disabled:pointer-events-none disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-celeste-light";

/**
 * Calendario de actividad, un mes a la vez: el día en que completó una rutina
 * se pinta entero de verde suave, y el que tiene actividad extra lleva un
 * punto celeste. Hoy lleva un borde celeste en todo el recuadro. El día
 * tocado no queda marcado (a pedido: con el verde, el punto y el aro de hoy,
 * un cuarto resaltado confundía): tocarlo avisa a `onElegirDia`, que abre su
 * detalle. Los días futuros no se tocan.
 *
 * Se navega mes a mes por todo el historial (`rango`), o tocando el título
 * para saltar a otro mes/año. Arriba, el resumen del mes que se está viendo.
 */
export function CalendarioActividad({
  mes,
  rango,
  onCambiarMes,
  resumen,
  marcas,
  hoyISO,
  onElegirDia,
}: {
  mes: Mes;
  rango: { desde: Mes; hasta: Mes };
  onCambiarMes: (mes: Mes) => void;
  resumen: ResumenMes;
  marcas: Map<string, { entrenamiento: boolean; extra: boolean }>;
  hoyISO: string;
  onElegirDia: (fecha: string) => void;
}) {
  const prefiereMenosMovimiento = useReducedMotion();
  const [eligiendoMes, setEligiendoMes] = useState(false);

  // Dirección del deslizamiento: se ajusta durante el render al cambiar el
  // mes, así sale bien también con un salto desde el selector (mismo patrón
  // que `CalendarioMes` de Mis comidas).
  const clave = indiceMes(mes);
  const [clavePrevia, setClavePrevia] = useState(clave);
  const [direccion, setDireccion] = useState(1);
  if (clave !== clavePrevia) {
    setDireccion(clave > clavePrevia ? 1 : -1);
    setClavePrevia(clave);
  }
  const desplazamiento = prefiereMenosMovimiento ? 0 : 20;

  const hayAnterior = clave > indiceMes(rango.desde);
  const haySiguiente = clave < indiceMes(rango.hasta);
  const titulo = `${MESES[mes.mes - 1]} ${mes.anio}`;
  const celdas = construirGrillaMes(mes.anio, mes.mes);

  const cifras = [
    { valor: String(resumen.entrenamientos), etiqueta: resumen.entrenamientos === 1 ? "Entrenamiento" : "Entrenamientos", clase: "text-emerald-400" },
    { valor: String(resumen.actividades), etiqueta: resumen.actividades === 1 ? "Actividad extra" : "Actividades extra", clase: "text-celeste-light" },
    { valor: resumen.minutosActividad > 0 ? formatearDuracion(resumen.minutosActividad) : "—", etiqueta: "Tiempo extra", clase: "text-celeste-light" },
  ];

  return (
    <section className="flex flex-col gap-4 rounded-lg bg-surface p-4 sm:p-5" style={estiloGradienteTarjeta(0, 1, RGB_CELESTE)}>
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={() => onCambiarMes(moverMes(mes, -1))} disabled={!hayAnterior} aria-label="Mes anterior" className={BOTON_FLECHA}>
          <ChevronLeft className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={() => setEligiendoMes((v) => !v)}
          aria-expanded={eligiendoMes}
          aria-label={`${titulo}. Elegir otro mes`}
          className="flex items-center gap-2 rounded-full px-3 py-1.5 text-base font-extrabold text-ink transition-colors hover:bg-surface-high/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-celeste-light"
        >
          <CalendarDays className="h-4 w-4 text-celeste-light" aria-hidden="true" />
          {titulo}
          <ChevronDown className={`h-4 w-4 text-muted transition-transform duration-200 ${eligiendoMes ? "rotate-180" : ""}`} aria-hidden="true" />
        </button>
        <button type="button" onClick={() => onCambiarMes(moverMes(mes, 1))} disabled={!haySiguiente} aria-label="Mes siguiente" className={BOTON_FLECHA}>
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>

      <dl className="grid grid-cols-3 divide-x divide-surface-high/80 rounded-lg bg-surface-high/50">
        {cifras.map((c) => (
          // `dt` antes que `dd` en el DOM (así se asocian) y dado vuelta en pantalla: la cifra arriba.
          <div key={c.etiqueta} className="flex flex-col-reverse justify-end gap-1 px-3 py-2.5">
            {/* Sin mayúsculas: "Entrenamientos" no entra en un tercio de pantalla de celular y se partía al medio. */}
            <dt className="text-[0.6875rem] font-semibold leading-tight text-muted">{c.etiqueta}</dt>
            <dd className={`font-display text-2xl leading-none tabular-nums ${c.clase}`}>{c.valor}</dd>
          </div>
        ))}
      </dl>

      <AnimatePresence mode="wait" initial={false}>
        {eligiendoMes ? (
          <SelectorMes
            key="selector"
            mes={mes}
            rango={rango}
            onElegir={(m) => {
              onCambiarMes(m);
              setEligiendoMes(false);
            }}
          />
        ) : (
          <motion.div
            key="grilla"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: MOTION_DURATION.fast, ease: EASE_OUT }}
          >
            <div className="mb-1 grid grid-cols-7 text-center text-[0.6875rem] font-bold text-muted" aria-hidden="true">
              {INICIALES.map((inicial, i) => (
                // Índice como key: siete letras fijas que nunca se reordenan.
                <span key={i}>{inicial}</span>
              ))}
            </div>

            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={clave}
                initial={{ opacity: 0, transform: `translate3d(${direccion * desplazamiento}px, 0, 0)` }}
                animate={{ opacity: 1, transform: "translate3d(0px, 0, 0)" }}
                exit={{ opacity: 0, transform: `translate3d(${direccion * -desplazamiento}px, 0, 0)` }}
                transition={{ duration: MOTION_DURATION.fast, ease: EASE_OUT }}
                className="grid grid-cols-7 gap-y-0.5"
                role="grid"
                aria-label={`Actividad de ${titulo}`}
              >
                {celdas.map(({ fecha, delMesActual }) => {
                  const dia = Number(fecha.slice(8));
                  if (!delMesActual) {
                    return (
                      <span key={fecha} aria-hidden="true" className="flex h-12 items-start justify-center pt-2 text-sm font-semibold text-muted/30">
                        {dia}
                      </span>
                    );
                  }
                  const marca = marcas.get(fecha);
                  const esHoy = fecha === hoyISO;
                  const futuro = fecha > hoyISO;
                  const descripcion = [
                    diaLargo(fecha),
                    esHoy ? "hoy" : null,
                    marca?.entrenamiento ? "entrenamiento" : null,
                    marca?.extra ? "actividad extra" : null,
                    !marca && !futuro ? "sin registro" : null,
                  ]
                    .filter(Boolean)
                    .join(", ");
                  return (
                    <button
                      key={fecha}
                      type="button"
                      role="gridcell"
                      disabled={futuro}
                      onClick={() => onElegirDia(fecha)}
                      aria-label={descripcion}
                      className={`relative flex h-12 flex-col items-center justify-start gap-1 rounded-lg pt-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-celeste-light disabled:cursor-default ${
                        // Hoy: borde celeste en todo el recuadro (pedido del profe). Si además
                        // entrenó, conserva el relleno verde y el borde pasa a ser el celeste.
                        esHoy
                          ? `ring-2 ring-inset ring-celeste-light ${marca?.entrenamiento ? "bg-emerald-400/15" : "bg-celeste/10"}`
                          : marca?.entrenamiento
                            ? `${RECUADRO_ENTRENAMIENTO} hover:bg-emerald-400/25`
                            : "hover:bg-surface-high/60"
                      }`}
                    >
                      <span
                        className={`flex h-7 w-7 items-center justify-center rounded-full text-sm tabular-nums ${
                          esHoy
                            ? "font-extrabold text-celeste-light"
                            : futuro
                              ? "font-semibold text-muted/50"
                              : marca
                                ? "font-bold text-ink"
                                : "font-semibold text-body"
                        }`}
                      >
                        {dia}
                      </span>
                      <span className="flex h-1.5 items-center gap-1" aria-hidden="true">
                        {marca?.extra && <span className={`h-1.5 w-1.5 rounded-full ${COLOR_EXTRA}`} />}
                      </span>
                    </button>
                  );
                })}
              </motion.div>
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted">
        <span className="flex items-center gap-1.5">
          <span className={`h-3 w-3 rounded-[3px] ${RECUADRO_ENTRENAMIENTO}`} />
          Entrenamiento
        </span>
        <span className="flex items-center gap-1.5">
          <span className={`h-2 w-2 rounded-full ${COLOR_EXTRA}`} />
          Actividad extra
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-[3px] ring-[1.5px] ring-inset ring-celeste-light" />
          Hoy
        </span>
      </div>
    </section>
  );
}

/** Saltar a cualquier mes del historial: año con flechas y los doce meses; los que quedan fuera del rango, apagados. */
function SelectorMes({ mes, rango, onElegir }: { mes: Mes; rango: { desde: Mes; hasta: Mes }; onElegir: (mes: Mes) => void }) {
  const [anio, setAnio] = useState(mes.anio);
  const minimo = indiceMes(rango.desde);
  const maximo = indiceMes(rango.hasta);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: MOTION_DURATION.fast, ease: EASE_OUT }}
      className="flex flex-col gap-3"
    >
      <div className="flex items-center justify-between">
        <button type="button" onClick={() => setAnio((a) => a - 1)} disabled={anio <= rango.desde.anio} aria-label="Año anterior" className={BOTON_FLECHA}>
          <ChevronLeft className="h-5 w-5" />
        </button>
        <span className="font-display text-2xl tabular-nums text-ink">{anio}</span>
        <button type="button" onClick={() => setAnio((a) => a + 1)} disabled={anio >= rango.hasta.anio} aria-label="Año siguiente" className={BOTON_FLECHA}>
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>
      <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
        {MESES.map((nombre, i) => {
          const opcion = { anio, mes: i + 1 };
          const indice = indiceMes(opcion);
          const actual = indice === indiceMes(mes);
          return (
            <button
              key={nombre}
              type="button"
              disabled={indice < minimo || indice > maximo}
              onClick={() => onElegir(opcion)}
              aria-pressed={actual}
              className={`h-11 rounded-lg text-sm font-bold transition-colors disabled:pointer-events-none disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-celeste-light ${
                actual ? "bg-celeste/30 text-ink ring-1 ring-inset ring-celeste-light/60" : "bg-surface-high/50 text-body hover:text-ink"
              }`}
            >
              {nombre.slice(0, 3)}
            </button>
          );
        })}
      </div>
    </motion.div>
  );
}
