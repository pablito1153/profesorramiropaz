"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

const GRID = 22;
const PHASE = GRID / 2; // los puntos del CSS quedan centrados en cada celda
const RADIUS = 230; // hasta dónde llega el efecto, en px desde el cursor

const BASE_R = 0.9; // radio de un punto en reposo
const MOUNTAIN_BOOST = 1.9; // cuánto crece un punto justo debajo del cursor
const RIPPLE_BOOST = 0.45; // amplitud de la ondulación, bien sutil
const RIPPLE_WAVELENGTH = 30;
const RIPPLE_SPEED = 0.0022;

const BASE_ALPHA = 0.16;
const PEAK_EXTRA_ALPHA = 0.44;

const TRAIL_HALF_LIFE_MS = 260; // cuánto tarda la estela en volver a la normalidad
const TRAIL_EPS = 0.02;

type TemaFondo = "rojo" | "verde" | "celeste";

const COLOR_PUNTOS: Record<TemaFondo, string> = {
  rojo: "201, 23, 37",
  verde: "63, 107, 76",
  celeste: "58, 124, 165",
};

/**
 * Fondo de puntos fijo. La grilla en sí vive en CSS (background-image),
 * como fallback para touch/reduced-motion. En desktop con mouse fino, el
 * canvas de pantalla completa toma el control y dibuja la grilla ENTERA
 * él mismo (no solo cerca del cursor) para que no convivan dos fuentes
 * de puntos: un radial-gradient tileado a 22px y un canvas con su propio
 * cálculo de coordenadas terminan levemente desalineados en pantallas
 * con devicePixelRatio fraccional (125%/150% en Windows), porque el CSS
 * tilea en píxeles físicos no enteros y el canvas sí es exacto. Eso se
 * veía como "dos capas" superpuestas y el efecto corrido del cursor.
 * Encima de la grilla base, el canvas suma dos efectos:
 *  - iluminación: pegada al cursor en tiempo real, sin memoria.
 *  - tamaño: cada celda guarda su propio "alto" en un Map (trail), que
 *    sube al instante bajo el cursor pero decae de a poco, dejando una
 *    estela de puntos más grandes por donde pasó el mouse.
 * Todo pisa el canvas directo por rAF, sin useState, para que trackear
 * el mouse no dispare un re-render de React por frame.
 */
export function DotBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pathname = usePathname();
  const tema: TemaFondo = pathname.startsWith("/nutricion")
    ? "verde"
    : pathname.startsWith("/entrenamientos/historial")
      ? "celeste"
      : "rojo";
  // Ref (no estado): el color lo lee `draw` en cada frame del rAF, que vive
  // en un efecto montado una sola vez — sin esto, cambiar de sección no
  // podría avisarle al loop ya corriendo sin reiniciar todo el canvas.
  const temaRef = useRef<TemaFondo>(tema);
  const requestDrawRef = useRef<() => void>(() => {});

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches)
      return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // El canvas pasa a dibujar la grilla completa: apagamos el fondo CSS
    // para que no queden las dos capas superpuestas.
    canvas.parentElement?.classList.add("rain-bg-canvas-active");

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let cssW = window.innerWidth;
    let cssH = window.innerHeight;

    let mx = -9999;
    let my = -9999;
    let lastTime = 0;
    let raf = 0;
    // El loop se apaga solo cuando no hay nada animándose (estela vacía,
    // cursor lejos de la grilla): sin esto, el canvas redibujaba la
    // pantalla entera a 60fps para siempre, incluso con el mouse quieto
    // hace rato. Cualquier resize o movimiento de mouse lo reactiva.
    let running = false;
    const trail = new Map<string, number>();

    function requestDraw() {
      if (running) return;
      running = true;
      raf = requestAnimationFrame(draw);
    }
    requestDrawRef.current = requestDraw;

    function resize() {
      cssW = window.innerWidth;
      cssH = window.innerHeight;
      // Sin esto, un <canvas> (elemento reemplazado) con "inset: 0" pero
      // sin width/height propios no se estira al contenedor: usa su
      // tamaño intrínseco, que es el del buffer de dibujo (cssW*dpr). Con
      // dpr fraccional (125%/150% de Windows) el canvas terminaba
      // mostrándose más grande que el viewport y sin escalar, corriendo
      // cada punto respecto del cursor real proporcional a la distancia
      // al borde superior izquierdo.
      canvas!.style.width = `${cssW}px`;
      canvas!.style.height = `${cssH}px`;
      canvas!.width = cssW * dpr;
      canvas!.height = cssH * dpr;
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      requestDraw();
    }
    resize();
    window.addEventListener("resize", resize);

    function onMove(e: MouseEvent) {
      mx = e.clientX;
      my = e.clientY;
      requestDraw();
    }

    function draw(time: number) {
      const dt = lastTime ? time - lastTime : 16;
      lastTime = time;

      // la estela decae sola, más lenta de lo que tarda en prenderse
      const decay = Math.pow(0.5, dt / TRAIL_HALF_LIFE_MS);
      for (const [key, h] of trail) {
        const next = h * decay;
        if (next < TRAIL_EPS) trail.delete(key);
        else trail.set(key, next);
      }

      // sube al instante los puntos que están bajo el cursor ahora
      const ixMin = Math.floor((mx - RADIUS - PHASE) / GRID);
      const ixMax = Math.ceil((mx + RADIUS - PHASE) / GRID);
      const iyMin = Math.floor((my - RADIUS - PHASE) / GRID);
      const iyMax = Math.ceil((my + RADIUS - PHASE) / GRID);

      for (let ix = ixMin; ix <= ixMax; ix++) {
        const px = ix * GRID + PHASE;
        const dx = px - mx;
        for (let iy = iyMin; iy <= iyMax; iy++) {
          const py = iy * GRID + PHASE;
          const dy = py - my;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist > RADIUS) continue;

          const t = 1 - dist / RADIUS;
          const smooth = t * t * (3 - 2 * t);
          const mountain = Math.pow(smooth, 1.6);

          const key = `${ix},${iy}`;
          if (mountain > (trail.get(key) || 0)) trail.set(key, mountain);
        }
      }

      ctx!.clearRect(0, 0, cssW, cssH);

      // Grilla completa de la pantalla, no solo lo que tocó el cursor:
      // así el canvas reemplaza del todo al fondo CSS, sin dos fuentes
      // de puntos que puedan desalinearse entre sí.
      const gridIxMin = Math.floor(-PHASE / GRID);
      const gridIxMax = Math.ceil((cssW - PHASE) / GRID);
      const gridIyMin = Math.floor(-PHASE / GRID);
      const gridIyMax = Math.ceil((cssH - PHASE) / GRID);

      for (let ix = gridIxMin; ix <= gridIxMax; ix++) {
        const px = ix * GRID + PHASE;
        const dx = px - mx;
        for (let iy = gridIyMin; iy <= gridIyMax; iy++) {
          const py = iy * GRID + PHASE;
          const dy = py - my;
          const dist = Math.sqrt(dx * dx + dy * dy);
          const height = trail.get(`${ix},${iy}`) || 0;

          // iluminación y ondulación: solo si el cursor está encima ahora,
          // sin memoria (a diferencia del tamaño, que sí queda en la estela)
          let alpha = BASE_ALPHA;
          let ripple = 0;
          if (dist <= RADIUS) {
            const t = 1 - dist / RADIUS;
            const smooth = t * t * (3 - 2 * t);
            alpha = BASE_ALPHA + smooth * PEAK_EXTRA_ALPHA;
            ripple =
              (Math.sin(dist / RIPPLE_WAVELENGTH - time * RIPPLE_SPEED) * 0.5 +
                0.5) *
              smooth;
          }

          const radius =
            BASE_R + height * MOUNTAIN_BOOST + ripple * RIPPLE_BOOST;

          ctx!.beginPath();
          ctx!.arc(px, py, radius, 0, Math.PI * 2);
          ctx!.fillStyle = `rgba(${COLOR_PUNTOS[temaRef.current]}, ${alpha})`;
          ctx!.fill();
        }
      }

      // Sigue animando mientras quede algo en la estela (cursor encima de
      // la grilla o decayendo); si no, corta el rAF hasta el próximo
      // movimiento o resize en vez de seguir pintando lo mismo por siempre.
      if (trail.size > 0) {
        raf = requestAnimationFrame(draw);
      } else {
        running = false;
      }
    }

    window.addEventListener("mousemove", onMove);

    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("resize", resize);
      cancelAnimationFrame(raf);
      canvas.parentElement?.classList.remove("rain-bg-canvas-active");
    };
  }, []);

  // Si el mouse está quieto al navegar, el rAF ya se apagó (`running` en
  // false) y el último frame pintado se queda con el color de la sección
  // anterior hasta el próximo movimiento. Fuerza un redibujado acá.
  useEffect(() => {
    temaRef.current = tema;
    requestDrawRef.current();
  }, [tema]);

  return (
    <div
      className={`rain-bg ${tema === "verde" ? "rain-bg-verde" : tema === "celeste" ? "rain-bg-celeste" : ""}`}
      aria-hidden="true"
    >
      <canvas ref={canvasRef} className="rain-bg-hover" />
    </div>
  );
}
