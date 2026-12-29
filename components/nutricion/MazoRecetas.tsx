"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useMotionValue, useTransform, type PanInfo, type Variants } from "framer-motion";
import { ArrowLeft, ArrowRight } from "lucide-react";
import type { RecetaNutricion } from "@/lib/nutricion";
import { nombreSinObjetivo } from "@/lib/recetas-recomendadas";
import { EASE_OUT } from "@/lib/motion";
import { ImagenReceta } from "./ImagenReceta";

/** Cuántas cartas se ven: la de adelante y las que asoman atrás. */
const A_LA_VISTA = 3;

/** `lado`: hacia dónde sale la carta (-1 izquierda, 1 derecha). Al volver, la anterior entra desde la izquierda. */
type Movimiento = { tipo: "pasar" | "volver"; lado: -1 | 1 };

const enElMazo = (puesto: number) => ({ x: 0, y: puesto * -14, scale: 1 - puesto * 0.06, opacity: 1 });

const VARIANTES: Variants = {
  entra: ({ puesto, movimiento }: { puesto: number; movimiento: Movimiento }) =>
    movimiento.tipo === "volver" && puesto === 0
      ? { x: "-110%", y: 0, scale: 1, opacity: 0 }
      : { ...enElMazo(puesto + 1), opacity: 0 },
  quieta: ({ puesto }: { puesto: number }) => enElMazo(puesto),
  // Acá `custom` llega de AnimatePresence: la carta que se va ya no se vuelve a dibujar.
  sale: ({ movimiento }: { movimiento: Movimiento }) =>
    movimiento.tipo === "pasar" ? { x: `${movimiento.lado * 115}%`, opacity: 0 } : { opacity: 0 },
};

/**
 * Las recetas en un mazo: una grande adelante y las siguientes asomando atrás.
 * Se pasa arrastrando la carta para cualquier lado o con las flechas, y tocarla
 * abre la receta. Después de la última vuelve a la primera.
 */
export function MazoRecetas({ recetas, objetivo }: { recetas: RecetaNutricion[]; objetivo: string }) {
  // Cuenta sin límite: cada puesto del mazo es una carta distinta aunque haya pocas recetas y se repitan.
  const [turno, setTurno] = useState(0);
  const [movimiento, setMovimiento] = useState<Movimiento>({ tipo: "pasar", lado: -1 });
  const total = recetas.length;
  const receta = (n: number) => recetas[((n % total) + total) % total];
  const puestos = Array.from({ length: Math.min(A_LA_VISTA, total) }, (_, i) => i);

  function pasar(lado: -1 | 1) {
    setMovimiento({ tipo: "pasar", lado });
    setTurno((t) => t + 1);
  }
  function volver() {
    setMovimiento({ tipo: "volver", lado: -1 });
    setTurno((t) => t - 1);
  }

  return (
    <div className="flex flex-col gap-4">
      {/* `clip` y no `hidden`: la carta que sale no ensancha la página y las de atrás pueden asomar por arriba. */}
      <div className="-mx-4 overflow-x-clip px-4">
        <div className={`relative isolate aspect-square w-full lg:aspect-[16/11] ${total > 1 ? "mt-7" : ""}`}>
          <AnimatePresence initial={false} custom={{ movimiento }}>
            {puestos.map((puesto) => {
              const n = turno + puesto;
              return (
                <Carta
                  key={n}
                  orden={-n}
                  puesto={puesto}
                  movimiento={movimiento}
                  receta={receta(n)}
                  nombre={nombreSinObjetivo(receta(n).nombre, objetivo)}
                  arrastrable={total > 1}
                  onPasar={pasar}
                />
              );
            })}
          </AnimatePresence>
        </div>
      </div>

      {total > 1 && (
        <div className="flex items-center justify-between gap-3">
          <Flecha etiqueta="Receta anterior" onClick={volver}>
            <ArrowLeft className="h-5 w-5" />
          </Flecha>
          <p aria-live="polite" className="text-base font-bold text-body">
            <span className="sr-only">{nombreSinObjetivo(receta(turno).nombre, objetivo)}, </span>
            {(((turno % total) + total) % total) + 1} de {total}
          </p>
          <Flecha etiqueta="Receta siguiente" onClick={() => pasar(-1)}>
            <ArrowRight className="h-5 w-5" />
          </Flecha>
        </div>
      )}
    </div>
  );
}

function Carta({
  orden,
  puesto,
  movimiento,
  receta,
  nombre,
  arrastrable,
  onPasar,
}: {
  orden: number;
  puesto: number;
  movimiento: Movimiento;
  receta: RecetaNutricion;
  nombre: string;
  arrastrable: boolean;
  onPasar: (lado: -1 | 1) => void;
}) {
  const x = useMotionValue<number | string>(0);
  // Se inclina para el lado al que la llevan.
  const rotate = useTransform(x, (v) => Math.max(-9, Math.min(9, parseFloat(String(v)) / 22)));
  const enlace = useRef<HTMLAnchorElement>(null);
  const adelante = puesto === 0;

  // Mientras se arrastra, el enlace no recibe el puntero: soltar la carta no es tocarla.
  function tocable(si: boolean) {
    if (enlace.current) enlace.current.style.pointerEvents = si ? "" : "none";
  }
  function alSoltar(_: unknown, { offset, velocity }: PanInfo) {
    setTimeout(() => tocable(true));
    if (Math.abs(offset.x) > 80 || (Math.abs(velocity.x) > 450 && Math.abs(offset.x) > 20)) onPasar(offset.x < 0 ? -1 : 1);
  }

  return (
    <motion.div
      custom={{ puesto, movimiento }}
      variants={VARIANTES}
      initial="entra"
      animate="quieta"
      exit="sale"
      transition={{ duration: 0.34, ease: EASE_OUT }}
      style={{ x, rotate, zIndex: orden }}
      drag={adelante && arrastrable ? "x" : false}
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.9}
      dragMomentum={false}
      onDragStart={() => tocable(false)}
      onDragEnd={alSoltar}
      inert={!adelante}
      className="absolute inset-0 origin-top"
    >
      <Link
        ref={enlace}
        prefetch={false}
        draggable={false}
        href={`/nutricion/recetas/${receta.slug}`}
        className="group relative flex h-full select-none flex-col justify-end overflow-hidden rounded-[18px] bg-surface shadow-[0_18px_40px_-18px_rgb(0_0_0/85%)] outline-none [-webkit-touch-callout:none] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink"
      >
        <ImagenReceta
          src={receta.imagenUrl}
          alt=""
          sizes="(max-width: 1023px) 92vw, 600px"
          className="pointer-events-none !absolute inset-0"
        />
        <span aria-hidden="true" className="absolute inset-0 bg-linear-to-t from-night via-night/60 via-30% to-transparent to-60%" />
        {/* Las de atrás van más apagadas, para que la mirada quede en la de adelante. */}
        <span
          aria-hidden="true"
          className="absolute inset-0 bg-night transition-opacity duration-300"
          style={{ opacity: puesto * 0.22 }}
        />
        <span aria-hidden="true" className="absolute inset-0 rounded-[18px] ring-1 ring-inset ring-white/15" />
        {/* Un nombre largo necesita todo el ancho: ahí el botón va abajo. */}
        <span className={`relative flex gap-4 p-5 ${nombre.length > 34 ? "flex-col items-start gap-3 lg:flex-row lg:items-end lg:justify-between" : "items-end justify-between"}`}>
          <span className="font-display text-[1.75rem] leading-[0.98] text-balance text-ink">{nombre}</span>
          <span className="shrink-0 rounded-full bg-verde px-4 py-2.5 text-base font-bold text-ink">Ver receta</span>
        </span>
      </Link>
    </motion.div>
  );
}

function Flecha({ etiqueta, onClick, children }: { etiqueta: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={etiqueta}
      className="flex h-12 w-12 items-center justify-center rounded-full bg-surface-high text-ink outline-none transition-transform duration-150 active:scale-95 focus-visible:ring-2 focus-visible:ring-verde-light"
    >
      {children}
    </button>
  );
}
