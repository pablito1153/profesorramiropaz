"use client";

import { useEffect, useId, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ChevronDown } from "lucide-react";
import { nutrienteDelPlato, NUTRIENTE_DE_GRUPO } from "@/lib/nutrientes";
import { GRUPOS_PLATO, porcionesConAngulos, type GrupoPlato, type OpcionPlato } from "@/lib/plato-objetivo";
import { EASE_OUT, MOTION_DURATION } from "@/lib/motion";
import { useAnimacionDespliegue } from "@/hooks/useAnimacionDespliegue";
import { EjemplosNutriente } from "@/components/nutricion/EjemplosNutriente";
import { ESTILO_NUTRIENTE } from "@/components/nutricion/estilosNutrientes";

/**
 * Colores de la app por grupo: verde para verduras y frutas, ámbar para
 * hidratos, el rojo claro de la marca para proteínas y gris para grasas, como
 * en los platos de la nutricionista. El gris es slate-400, el mismo del ícono
 * de grasas en `estilosNutrientes.ts`.
 */
const COLOR: Record<GrupoPlato, string> = {
  verduras: "var(--color-verde-light)",
  carbohidratos: "var(--color-ambar-light)",
  proteinas: "var(--color-blue-light)",
  grasas: "#94a3b8",
};

/** Debajo de esto la porción es muy angosta para escribirle el nombre adentro: va sólo el ícono. */
const MINIMO_PARA_ETIQUETA = 15;

const CENTRO = 100;
/** Borde exterior del plato, cara interna y zona de comida. */
const RADIO_PLATO = 97;
const RADIO_CARA = 89;
const RADIO_COMIDA = 80;
/** Cuánto se separa del plato la porción elegida. */
const SEPARACION_ELEGIDA = 5;

/**
 * Redondeado a centésimas: el seno/coseno puede diferir en el último decimal
 * entre el servidor y el navegador, y eso rompía la hidratación del SVG.
 */
function punto(angulo: number, radio: number): [number, number] {
  const rad = (angulo * Math.PI) / 180;
  const redondear = (n: number) => Math.round(n * 100) / 100;
  return [redondear(CENTRO + radio * Math.sin(rad)), redondear(CENTRO - radio * Math.cos(rad))];
}

/** Porción de torta. Con 100% (un solo grupo) el arco degenera: va un círculo entero. */
function porcionPath(desde: number, hasta: number, radio: number): string {
  if (hasta - desde >= 359.99) {
    return `M ${CENTRO} ${CENTRO - radio} A ${radio} ${radio} 0 1 1 ${CENTRO - 0.01} ${CENTRO - radio} Z`;
  }
  const [x1, y1] = punto(desde, radio);
  const [x2, y2] = punto(hasta, radio);
  const arcoLargo = hasta - desde > 180 ? 1 : 0;
  return `M ${CENTRO} ${CENTRO} L ${x1} ${y1} A ${radio} ${radio} 0 ${arcoLargo} 1 ${x2} ${y2} Z`;
}

/** Sólo el arco del borde de una porción: la marca de color firme que la delimita. */
function arcoPath(desde: number, hasta: number, radio: number): string {
  // Un poco de aire en cada punta para que los arcos vecinos no se toquen.
  const margen = Math.min(2, (hasta - desde) / 4);
  const [x1, y1] = punto(desde + margen, radio);
  const [x2, y2] = punto(hasta - margen, radio);
  const arcoLargo = hasta - desde - margen * 2 > 180 ? 1 : 0;
  return `M ${x1} ${y1} A ${radio} ${radio} 0 ${arcoLargo} 1 ${x2} ${y2}`;
}

/** "Verduras y frutas" no entra en una línea dentro de una porción chica: va en dos. */
function lineasEtiqueta(etiqueta: string): string[] {
  const palabras = etiqueta.split(" ");
  return palabras.length > 2 ? [palabras[0], palabras.slice(1).join(" ")] : [etiqueta];
}

function iconoDeGrupo(grupo: GrupoPlato) {
  return ESTILO_NUTRIENTE[NUTRIENTE_DE_GRUPO[grupo]];
}

/**
 * Plato visto desde arriba, dividido en porciones según el objetivo (ver
 * `lib/plato-objetivo.ts`). Adentro de cada porción va el ícono y el nombre
 * del grupo; el porcentaje exacto está en la leyenda, así el dibujo se lee
 * como un plato y no como un gráfico.
 *
 * Cada porción se delimita con un relleno en degradé, un arco de color firme
 * en el borde y una separación del color del plato. Tocar una porción (en el
 * plato o en la leyenda) la resalta —se separa un poco y las demás se
 * atenúan— y muestra abajo qué alimentos entran (ver `lib/nutrientes.ts`). Si
 * el objetivo tiene más de una forma de armar el plato, un selector arriba
 * cambia entre ellas.
 *
 * `enHoja` es para mostrarlo dentro de una hoja (ver `BotonPlatoObjetivo` en
 * Mis comidas): sin marco de tarjeta ni título propio, que ya los pone la
 * hoja, y con el plato siempre arriba de la leyenda porque no hay ancho para
 * ponerlos lado a lado. Además, en la hoja los ejemplos se abren adentro de
 * la fila tocada y las demás filas se achican a una línea, para que todo
 * entre sin tener que bajar hasta el fondo.
 */
export function PlatoObjetivo({
  opciones,
  objetivo,
  enHoja = false,
}: {
  opciones: OpcionPlato[];
  /** Slug del objetivo: si tiene ejemplos por comida (`lib/ejemplos-plato.ts`), se muestran esos. */
  objetivo?: string;
  enHoja?: boolean;
}) {
  const [indiceOpcion, setIndiceOpcion] = useState(0);
  const [grupoElegido, setGrupoElegido] = useState<GrupoPlato | null>(null);
  const ejemplosRef = useAnimacionDespliegue(grupoElegido !== null);
  const reducirMovimiento = useReducedMotion();
  const idBase = useId().replace(/:/g, "");

  const { porciones } = opciones[Math.min(indiceOpcion, opciones.length - 1)];
  const conAngulos = porcionesConAngulos(porciones);
  const descripcion = porciones.map((p) => `${GRUPOS_PLATO[p.grupo].etiqueta}: ${p.porcentaje}%`).join(", ");

  // Resaltado de la fila elegida y del recuadro de ejemplos: en la hoja el fondo ya es surface-high.
  const fondoResaltado = enHoja ? "bg-surface" : "bg-surface-high";

  function alternar(grupo: GrupoPlato) {
    setGrupoElegido((actual) => (actual === grupo ? null : grupo));
  }

  return (
    // Mismo brillo verde de esquina que las otras tarjetas de Nutrición (tips, guía, nutrientes).
    <section
      className={
        enHoja
          ? "flex flex-col items-center gap-4"
          : "flex flex-col items-center gap-4 rounded-lg border border-surface-high bg-surface bg-[radial-gradient(circle_at_0%_0%,rgb(63_107_76_/_32%),transparent_55%)] p-5 lg:items-start"
      }
    >
      {!enHoja && (
        <div className="flex flex-col gap-1 text-center lg:text-left">
          <h2 className="font-display text-3xl uppercase leading-none text-ink">Cómo armar el plato</h2>
          <p className="text-sm text-body">
            {opciones.length > 1
              ? "Dos formas de repartir el plato en las comidas principales. Podés elegir la que prefieras."
              : "Una guía para repartir el plato en las comidas principales."}
          </p>
        </div>
      )}

      {opciones.length > 1 && (
        // En la hoja el fondo ya es surface-high: el riel va un tono más oscuro para que se vea.
        <div className={`flex rounded-full p-1 ${enHoja ? "bg-surface" : "bg-surface-high"}`} role="group" aria-label="Opción de plato">
          {opciones.map((opcion, indice) => (
            <button
              key={opcion.nombre}
              type="button"
              aria-pressed={indice === indiceOpcion}
              onClick={() => {
                setIndiceOpcion(indice);
                // El grupo elegido puede no existir en la otra opción (ej. la 2 no tiene hidratos).
                setGrupoElegido(null);
              }}
              className={`rounded-full px-4 py-1.5 text-xs font-bold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-verde-light ${
                indice === indiceOpcion ? "bg-verde text-ink" : "text-muted hover:text-ink"
              }`}
            >
              {opcion.nombre}
            </button>
          ))}
        </div>
      )}

      <div
        className={`flex w-full flex-col items-center gap-6 ${enHoja ? "" : "sm:flex-row sm:items-center sm:gap-8"}`}
      >
        <svg
          viewBox="0 0 200 200"
          role="group"
          aria-label={`Plato dividido en ${descripcion}`}
          className={`w-full ${enHoja ? "max-w-[15rem]" : "max-w-[17rem]"} shrink-0 overflow-visible drop-shadow-[0_18px_28px_rgb(0_0_0_/_0.45)]`}
        >
          <defs>
            {/* Borde del plato: un poco más claro arriba, como si le diera la luz. */}
            <linearGradient id={`${idBase}-borde`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2a3547" />
              <stop offset="100%" stopColor="#141d2b" />
            </linearGradient>
            <radialGradient id={`${idBase}-cara`} cx="50%" cy="40%" r="60%">
              <stop offset="0%" stopColor="#1f2a3b" />
              <stop offset="100%" stopColor="var(--color-surface-high)" />
            </radialGradient>
            {conAngulos.map((porcion) => (
              <radialGradient
                key={porcion.grupo}
                id={`${idBase}-${porcion.grupo}`}
                cx={CENTRO}
                cy={CENTRO}
                r={RADIO_COMIDA}
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor={COLOR[porcion.grupo]} stopOpacity={0.2} />
                <stop offset="100%" stopColor={COLOR[porcion.grupo]} stopOpacity={0.5} />
              </radialGradient>
            ))}
          </defs>

          <circle cx={CENTRO} cy={CENTRO} r={RADIO_PLATO} fill={`url(#${idBase}-borde)`} />
          <circle cx={CENTRO} cy={CENTRO} r={RADIO_CARA} fill={`url(#${idBase}-cara)`} />
          <circle cx={CENTRO} cy={CENTRO} r={RADIO_CARA} fill="none" stroke="rgb(0 0 0 / 0.35)" strokeWidth={1.5} />

          <motion.g
            key={indiceOpcion}
            initial={reducirMovimiento ? { opacity: 0 } : { opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: MOTION_DURATION.base, ease: EASE_OUT }}
            style={{ transformOrigin: `${CENTRO}px ${CENTRO}px` }}
          >
            {conAngulos.map((porcion) => {
              const elegida = grupoElegido === porcion.grupo;
              const atenuada = grupoElegido !== null && !elegida;
              const [dx, dy] = punto(porcion.medio, SEPARACION_ELEGIDA);
              const etiqueta = GRUPOS_PLATO[porcion.grupo].etiqueta;
              const { icono: Icono } = iconoDeGrupo(porcion.grupo);
              const conNombre = porcion.porcentaje >= MINIMO_PARA_ETIQUETA;
              const [x, y] = punto(
                porcion.medio,
                RADIO_COMIDA * (porcion.porcentaje >= 50 ? 0.42 : conNombre ? 0.58 : 0.68),
              );
              const lineas = conNombre ? lineasEtiqueta(etiqueta) : [];
              // Ícono arriba y las líneas del nombre debajo, centrado todo sobre el punto medio.
              const altoBloque = 16 + lineas.length * 10;
              const arriba = y - altoBloque / 2;

              return (
                <g
                  key={porcion.grupo}
                  role="button"
                  tabIndex={0}
                  aria-pressed={elegida}
                  aria-label={`${etiqueta}, ${porcion.porcentaje}% del plato`}
                  onClick={() => alternar(porcion.grupo)}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter" && e.key !== " ") return;
                    e.preventDefault();
                    alternar(porcion.grupo);
                  }}
                  className="cursor-pointer outline-none [&:focus-visible>path:first-child]:stroke-ink"
                  style={{
                    transform: elegida && !reducirMovimiento ? `translate(${dx - CENTRO}px, ${dy - CENTRO}px)` : undefined,
                    opacity: atenuada ? 0.35 : 1,
                    transition: "transform 260ms cubic-bezier(0.23, 1, 0.32, 1), opacity 200ms ease-out",
                  }}
                >
                  <path
                    d={porcionPath(porcion.desde, porcion.hasta, RADIO_COMIDA)}
                    fill={`url(#${idBase}-${porcion.grupo})`}
                    stroke="var(--color-surface-high)"
                    strokeWidth={3}
                    strokeLinejoin="round"
                  />
                  <path
                    d={arcoPath(porcion.desde, porcion.hasta, RADIO_COMIDA - 3)}
                    fill="none"
                    stroke={COLOR[porcion.grupo]}
                    strokeWidth={elegida ? 5 : 3.5}
                    strokeLinecap="round"
                    style={{ transition: "stroke-width 200ms ease-out" }}
                  />
                  <Icono x={x - 8} y={arriba} width={16} height={16} color={COLOR[porcion.grupo]} strokeWidth={2.2} aria-hidden="true" />
                  {lineas.length > 0 && (
                    <text textAnchor="middle" fontSize={8.5} fontWeight={800} fill="var(--color-ink)">
                      {lineas.map((linea, indice) => (
                        <tspan key={linea} x={x} y={arriba + 25 + indice * 10}>
                          {linea}
                        </tspan>
                      ))}
                    </text>
                  )}
                </g>
              );
            })}
          </motion.g>
        </svg>

        <ul className={`flex w-full flex-col gap-1.5 ${enHoja ? "" : "sm:w-auto sm:min-w-64"}`}>
          {porciones.map((porcion) => {
            const elegida = grupoElegido === porcion.grupo;
            const compacta = enHoja && grupoElegido !== null && !elegida;
            const { icono: Icono, circulo } = iconoDeGrupo(porcion.grupo);
            return (
              <li key={porcion.grupo}>
                <button
                  type="button"
                  aria-expanded={elegida}
                  onClick={() => alternar(porcion.grupo)}
                  className={`flex w-full items-center gap-3 rounded-lg border px-2.5 text-left transition-[padding,background-color,border-color] duration-200 ${compacta ? "py-1" : "py-2"} outline-none focus-visible:ring-2 focus-visible:ring-verde-light ${
                    elegida
                      ? `border-surface-high ${fondoResaltado}`
                      : `border-transparent ${enHoja ? "hover:bg-surface/60" : "hover:bg-surface-high/60"}`
                  }`}
                >
                  <span
                    className={`flex shrink-0 items-center justify-center rounded-full transition-[width,height] duration-200 ${circulo} ${
                      compacta ? "h-7 w-7" : "h-9 w-9"
                    }`}
                  >
                    <Icono className="h-4 w-4" />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-sm font-bold leading-none text-ink">{GRUPOS_PLATO[porcion.grupo].etiqueta}</span>
                    {/* La barra se pliega (grid 1fr → 0fr) cuando la fila se achica. */}
                    <span
                      className={`grid transition-[grid-template-rows,opacity] duration-200 ${
                        compacta ? "grid-rows-[0fr] opacity-0" : "grid-rows-[1fr] opacity-100"
                      }`}
                      aria-hidden="true"
                    >
                      <span className="overflow-hidden">
                        <span className={`mt-1.5 block h-1.5 w-full overflow-hidden rounded-full ${enHoja ? "bg-surface" : "bg-surface-high"}`}>
                          <span
                            className="block h-full rounded-full"
                            style={{ width: `${porcion.porcentaje}%`, backgroundColor: COLOR[porcion.grupo] }}
                          />
                        </span>
                      </span>
                    </span>
                  </span>
                  <span
                    className={`font-display leading-none tabular-nums transition-[font-size] duration-200 ${compacta ? "text-lg" : "text-2xl"}`}
                    style={{ color: COLOR[porcion.grupo] }}
                  >
                    {porcion.porcentaje}%
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-muted transition-transform duration-200 ${elegida ? "rotate-180" : ""}`}
                  />
                </button>
                {enHoja && elegida && <EjemplosEnFila grupo={porcion.grupo} objetivo={objetivo} />}
              </li>
            );
          })}
          {!(enHoja && grupoElegido) && (
            <li className="px-2.5 pt-1 text-xs text-muted">Tocá una porción para ver qué alimentos entran.</li>
          )}
        </ul>
      </div>

      {!enHoja && grupoElegido && (
        <div ref={ejemplosRef} className="w-full overflow-hidden">
          <div className={`rounded-lg p-4 ${enHoja ? "bg-surface/70" : "bg-surface-high/60"}`}>
            <EjemplosNutriente nutriente={nutrienteDelPlato(grupoElegido, objetivo)} />
          </div>
        </div>
      )}

      <p className={`text-center text-xs text-muted ${enHoja ? "" : "lg:text-left"}`}>Es una referencia general.</p>
    </section>
  );
}

/**
 * Ejemplos abiertos adentro de la fila (sólo en la hoja). Se monta de nuevo en
 * cada fila elegida, así el despliegue se anima también al pasar directo de
 * una porción a otra.
 */
function EjemplosEnFila({ grupo, objetivo }: { grupo: GrupoPlato; objetivo?: string }) {
  const ref = useAnimacionDespliegue(true);
  const reducirMovimiento = useReducedMotion();

  // Terminado el despliegue, la hoja baja lo justo
  // para que la lista entera —ejemplos incluidos— quede a la vista.
  useEffect(() => {
    const espera = window.setTimeout(() => {
      ref.current?.closest("ul")?.scrollIntoView({ block: "nearest", behavior: reducirMovimiento ? "auto" : "smooth" });
    }, reducirMovimiento ? 0 : 380);
    return () => window.clearTimeout(espera);
  }, [ref, reducirMovimiento]);
  return (
    <div ref={ref} className="overflow-hidden">
      <div className="mt-1.5 rounded-lg bg-surface/70 p-4">
        <EjemplosNutriente nutriente={nutrienteDelPlato(grupo, objetivo)} />
      </div>
    </div>
  );
}
