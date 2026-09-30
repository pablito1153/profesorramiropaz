"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Check, ChevronLeft, Loader2, Sparkles } from "lucide-react";
import { PortalCuerpo } from "@/components/PortalCuerpo";
import { useSwipeHorizontal } from "@/hooks/useSwipeHorizontal";
import { EASE_DRAWER, EASE_OUT, MOTION_DURATION } from "@/lib/motion";
import { NOVEDADES, VERSION_NOVEDADES, etiquetaVersion, type AcentoNovedad } from "@/lib/novedades";
import { ALTO_VISUAL, ANCHO_VISUAL, VisualNovedades } from "./VisualesNovedades";

export type FinNovedades = "explorar" | "omitir";

/** Clases completas por acento (Tailwind las tiene que ver literales). */
const ACENTO: Record<AcentoNovedad, { texto: string; chip: string; punto: string; boton: string; brillo: string; anillo: string }> = {
  verde: {
    texto: "text-verde-light",
    chip: "border-verde-light/30 bg-verde/25 text-verde-light",
    punto: "bg-verde-light",
    boton: "glow-verde bg-verde",
    brillo: "radial-gradient(ellipse 90% 60% at 50% 0%, rgb(63 107 76 / 0.55), transparent 70%)",
    anillo: "focus-visible:ring-verde-light",
  },
  celeste: {
    texto: "text-celeste-light",
    chip: "border-celeste-light/30 bg-celeste/25 text-celeste-light",
    punto: "bg-celeste-light",
    boton: "bg-celeste shadow-[0_8px_24px_-8px_rgb(58_124_165_/_45%)]",
    brillo: "radial-gradient(ellipse 90% 60% at 50% 0%, rgb(58 124 165 / 0.5), transparent 70%)",
    anillo: "focus-visible:ring-celeste-light",
  },
  rojo: {
    texto: "text-blue-light",
    chip: "border-blue-light/30 bg-blue/25 text-blue-light",
    punto: "bg-blue-light",
    boton: "glow-blue bg-blue",
    brillo: "radial-gradient(ellipse 90% 60% at 50% 0%, rgb(201 23 37 / 0.42), transparent 70%)",
    anillo: "focus-visible:ring-blue-light",
  },
};

/**
 * Presentación de novedades (ver lib/novedades.ts): pantalla completa en el
 * celular, tarjeta centrada en desktop. Las slides se pasan con swipe, con
 * los botones de abajo, con los puntitos o con las flechas del teclado.
 *
 * No decide nada sobre "visto": avisa a `onTerminar` cómo terminó —"explorar"
 * (el botón final) u "omitir" (el link de arriba, Escape)— y quien la abre
 * registra la versión y la cierra (ver `NavEntrenamientos`). Mientras
 * `onTerminar` trabaja, los botones muestran que está guardando.
 */
export function PresentacionNovedades({
  abierto,
  onTerminar,
}: {
  abierto: boolean;
  onTerminar: (fin: FinNovedades) => Promise<void> | void;
}) {
  return (
    <PortalCuerpo>
      <AnimatePresence>{abierto && <Contenido onTerminar={onTerminar} />}</AnimatePresence>
    </PortalCuerpo>
  );
}

function Contenido({ onTerminar }: { onTerminar: (fin: FinNovedades) => Promise<void> | void }) {
  const prefiereMenosMovimiento = useReducedMotion();
  const idBase = useId();
  const dialogoRef = useRef<HTMLDivElement>(null);
  const [indice, setIndice] = useState(0);
  // Cada dibujo se monta la primera vez que se llega a su slide (así su animación de entrada se ve) y queda montado.
  const [visitadas, setVisitadas] = useState<Set<number>>(() => new Set([0]));
  const [terminando, setTerminando] = useState<FinNovedades | null>(null);

  const ultima = NOVEDADES.length - 1;
  const actual = NOVEDADES[indice];
  const acento = ACENTO[actual.acento];

  function ir(destino: number) {
    const siguiente = Math.max(0, Math.min(ultima, destino));
    setIndice(siguiente);
    setVisitadas((v) => (v.has(siguiente) ? v : new Set(v).add(siguiente)));
  }

  async function terminar(fin: FinNovedades) {
    if (terminando) return;
    setTerminando(fin);
    try {
      await onTerminar(fin);
    } finally {
      setTerminando(null);
    }
  }

  const swipe = useSwipeHorizontal((delta) => ir(indice + delta), !prefiereMenosMovimiento);

  // Foco adentro al abrir, scroll de la página bloqueado y teclado: Escape omite, flechas cambian de slide.
  useEffect(() => {
    dialogoRef.current?.focus();
    const overflowPrevio = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflowPrevio;
    };
  }, []);

  useEffect(() => {
    function alTeclear(e: KeyboardEvent) {
      if (e.key === "Escape") void terminar("omitir");
      else if (e.key === "ArrowRight") ir(indice + 1);
      else if (e.key === "ArrowLeft") ir(indice - 1);
    }
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  });

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: MOTION_DURATION.panel }}
      className="fixed inset-0 z-[80] flex items-stretch justify-center bg-night sm:items-center sm:bg-night/90 sm:p-6"
    >
      <motion.div
        ref={dialogoRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${idBase}-titulo-${indice}`}
        tabIndex={-1}
        initial={{ opacity: 0, transform: prefiereMenosMovimiento ? "none" : "translate3d(0, 24px, 0) scale(0.98)" }}
        animate={{ opacity: 1, transform: "translate3d(0, 0, 0) scale(1)" }}
        exit={{ opacity: 0, transform: prefiereMenosMovimiento ? "none" : "translate3d(0, 16px, 0) scale(0.98)" }}
        transition={{ duration: 0.36, ease: EASE_DRAWER }}
        className="relative flex h-full w-full flex-col overflow-hidden bg-night outline-none sm:h-[min(52rem,94vh)] sm:max-w-md sm:rounded-3xl sm:border sm:border-surface-high"
      >
        {/* Brillo del color de la sección que presenta cada slide; se funde al pasar de una a otra. */}
        <AnimatePresence initial={false}>
          <motion.div
            key={actual.acento}
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.5, ease: EASE_OUT }}
            className="pointer-events-none absolute inset-0"
            style={{ background: acento.brillo }}
          />
        </AnimatePresence>

        <div className="relative flex items-center justify-between gap-3 px-5 pt-[max(1rem,env(safe-area-inset-top))]">
          <span className="flex items-center gap-1.5 text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-muted">
            <Sparkles className={`h-3.5 w-3.5 ${acento.texto}`} aria-hidden="true" />
            Novedades · {etiquetaVersion(VERSION_NOVEDADES)}
          </span>
          {indice < ultima && (
            <button
              type="button"
              onClick={() => void terminar("omitir")}
              disabled={terminando !== null}
              className={`flex min-h-10 items-center gap-1.5 rounded-full px-3 text-sm font-bold text-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 ${acento.anillo}`}
            >
              {terminando === "omitir" && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
              Omitir
            </button>
          )}
        </div>

        <div className="relative min-h-0 flex-1 touch-pan-y overflow-hidden" {...swipe}>
          <motion.div
            className="flex h-full"
            animate={{ x: `${-indice * 100}%` }}
            transition={prefiereMenosMovimiento ? { duration: 0 } : { duration: 0.45, ease: EASE_DRAWER }}
          >
            {NOVEDADES.map((novedad, i) => {
              const a = ACENTO[novedad.acento];
              return (
                <section
                  key={novedad.id}
                  aria-hidden={i !== indice}
                  inert={i !== indice}
                  className="flex h-full w-full shrink-0 flex-col px-6"
                >
                  <div className="min-h-0 flex-1 py-4">
                    {visitadas.has(i) && <VisualEscalado visual={novedad.visual} />}
                  </div>

                  <div className="flex flex-col gap-3 pb-2">
                    <span className={`w-fit rounded-full border px-2.5 py-0.5 text-[0.6875rem] font-bold uppercase tracking-[0.08em] ${a.chip}`}>
                      {novedad.eyebrow}
                    </span>
                    <h2
                      id={`${idBase}-titulo-${i}`}
                      className="font-display text-[2.35rem] uppercase leading-[0.92] tracking-tight text-ink sm:text-[2.6rem] [@media(max-height:44rem)]:text-[2rem]"
                    >
                      {novedad.titulo}
                    </h2>
                    <p className="text-[0.9375rem] leading-snug text-body">{novedad.texto}</p>
                    {/* En pantallas bajas (celulares chicos) la lista se esconde: el dibujo tiene que seguir siendo lo principal. */}
                    {novedad.puntos.length > 0 && (
                      <ul className="novedad-puntos flex flex-col gap-1.5">
                        {novedad.puntos.map((punto) => (
                          <li key={punto} className="flex items-start gap-2 text-sm leading-snug text-body">
                            <Check className={`mt-0.5 h-4 w-4 shrink-0 ${a.texto}`} aria-hidden="true" />
                            {punto}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </section>
              );
            })}
          </motion.div>
        </div>

        <div className="relative flex flex-col gap-4 px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-3">
          <div className="flex items-center justify-center gap-2" role="group" aria-label="Novedades">
            {NOVEDADES.map((novedad, i) => (
              <button
                key={novedad.id}
                type="button"
                onClick={() => ir(i)}
                aria-label={`Novedad ${i + 1} de ${NOVEDADES.length}: ${novedad.titulo}`}
                aria-current={i === indice ? "step" : undefined}
                className="flex h-6 items-center px-0.5 focus-visible:outline-none"
              >
                <span
                  className={`block h-2 rounded-full transition-all duration-300 ${
                    i === indice ? `w-6 ${acento.punto}` : "w-2 bg-muted/40 hover:bg-muted/70"
                  }`}
                />
              </button>
            ))}
          </div>

          {indice < ultima ? (
            <div className="flex gap-3">
              {indice > 0 && (
                <button
                  type="button"
                  onClick={() => ir(indice - 1)}
                  aria-label="Anterior"
                  className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-surface-high text-body transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 ${acento.anillo}`}
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => ir(indice + 1)}
                className={`flex h-12 flex-1 items-center justify-center gap-2 rounded-full font-extrabold text-ink transition-[transform,background-color] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-night ${acento.boton} ${acento.anillo}`}
              >
                Siguiente
                <ArrowRight className="h-5 w-5" />
              </button>
            </div>
          ) : (
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => ir(indice - 1)}
                aria-label="Anterior"
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-surface-high text-body transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 ${acento.anillo}`}
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => void terminar("explorar")}
                disabled={terminando !== null}
                className={`flex h-12 flex-1 items-center justify-center gap-2 rounded-full font-extrabold text-ink transition-[transform,background-color] active:scale-[0.98] disabled:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-night ${acento.boton} ${acento.anillo}`}
              >
                {terminando === "explorar" ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> : null}
                Explorar la nueva app
                {terminando !== "explorar" && <ArrowRight className="h-5 w-5" />}
              </button>
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}

/** El dibujo de la slide, escalado para entrar en el alto que le deje la pantalla (nunca más grande que su tamaño de diseño). */
function VisualEscalado({ visual }: { visual: Parameters<typeof VisualNovedades>[0]["visual"] }) {
  const cajaRef = useRef<HTMLDivElement>(null);
  const [escala, setEscala] = useState(1);

  useLayoutEffect(() => {
    const caja = cajaRef.current;
    if (!caja) return;
    const medir = () => {
      const { width, height } = caja.getBoundingClientRect();
      if (width === 0 || height === 0) return;
      setEscala(Math.min(1, width / ANCHO_VISUAL, height / ALTO_VISUAL));
    };
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(caja);
    return () => observador.disconnect();
  }, []);

  return (
    <div ref={cajaRef} className="flex h-full w-full items-center justify-center">
      <div style={{ width: ANCHO_VISUAL * escala, height: ALTO_VISUAL * escala }}>
        <div style={{ transform: `scale(${escala})`, transformOrigin: "top left" }}>
          <VisualNovedades visual={visual} />
        </div>
      </div>
    </div>
  );
}
