"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { nutriente, NUTRIENTE_DE_GRUPO } from "@/lib/nutrientes";
import { GRUPOS_PLATO, porcionesConAngulos, type GrupoPlato, type OpcionPlato } from "@/lib/plato-objetivo";
import { useAnimacionDespliegue } from "@/hooks/useAnimacionDespliegue";
import { EjemplosNutriente } from "@/components/nutricion/EjemplosNutriente";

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

/** Debajo de esto la porción es muy angosta para escribirle el nombre adentro: queda sólo en la leyenda. */
const MINIMO_PARA_ETIQUETA = 15;

const CENTRO = 100;
/** Borde del plato y zona de comida adentro. */
const RADIO_PLATO = 96;
const RADIO_COMIDA = 82;

function punto(angulo: number, radio: number): [number, number] {
  const rad = (angulo * Math.PI) / 180;
  return [CENTRO + radio * Math.sin(rad), CENTRO - radio * Math.cos(rad)];
}

function porcionPath(desde: number, hasta: number): string {
  const [x1, y1] = punto(desde, RADIO_COMIDA);
  const [x2, y2] = punto(hasta, RADIO_COMIDA);
  const arcoLargo = hasta - desde > 180 ? 1 : 0;
  return `M ${CENTRO} ${CENTRO} L ${x1} ${y1} A ${RADIO_COMIDA} ${RADIO_COMIDA} 0 ${arcoLargo} 1 ${x2} ${y2} Z`;
}

/** "Verduras y frutas" no entra en una línea dentro de una porción chica: va en dos. */
function lineasEtiqueta(etiqueta: string): string[] {
  const palabras = etiqueta.split(" ");
  return palabras.length > 2 ? [palabras[0], palabras.slice(1).join(" ")] : [etiqueta];
}

/**
 * Plato visto desde arriba, dividido en porciones de torta según el objetivo
 * (ver `lib/plato-objetivo.ts`). Adentro del plato va sólo el nombre de cada
 * grupo; el porcentaje exacto está en la leyenda de al lado, así el dibujo se
 * lee como un plato y no como un gráfico. Tocar un grupo de la leyenda
 * muestra qué alimentos entran en esa porción (ver `lib/nutrientes.ts`). Si
 * el objetivo tiene más de una forma de armar el plato, un selector arriba
 * cambia entre ellas.
 */
export function PlatoObjetivo({ opciones }: { opciones: OpcionPlato[] }) {
  const [indiceOpcion, setIndiceOpcion] = useState(0);
  const [grupoAbierto, setGrupoAbierto] = useState<GrupoPlato | null>(null);
  const ejemplosRef = useAnimacionDespliegue(grupoAbierto !== null);
  const { porciones } = opciones[Math.min(indiceOpcion, opciones.length - 1)];
  const conAngulos = porcionesConAngulos(porciones);
  const descripcion = porciones
    .map((p) => `${GRUPOS_PLATO[p.grupo].etiqueta}: ${p.porcentaje}%`)
    .join(", ");

  return (
    <section className="flex flex-col items-center gap-4 rounded-lg bg-surface p-5 lg:items-start">
      <div className="flex flex-col gap-1 text-center lg:text-left">
        <h2 className="text-lg font-extrabold text-ink">Cómo armar el plato</h2>
        <p className="text-sm text-body">
          {opciones.length > 1
            ? "Dos formas de repartir el plato en las comidas principales. Podés elegir la que prefieras."
            : "Una guía para repartir el plato en las comidas principales."}
        </p>
      </div>

      {opciones.length > 1 && (
        <div className="flex rounded-full bg-surface-high p-1" role="group" aria-label="Opción de plato">
          {opciones.map((opcion, indice) => (
            <button
              key={opcion.nombre}
              type="button"
              aria-pressed={indice === indiceOpcion}
              onClick={() => {
                setIndiceOpcion(indice);
                // El grupo abierto puede no existir en la otra opción (ej. la 2 no tiene hidratos).
                setGrupoAbierto(null);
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

      <div className="flex w-full flex-col items-center gap-5 sm:flex-row sm:items-center sm:gap-8">
        <svg
          viewBox="0 0 200 200"
          role="img"
          aria-label={`Plato dividido en ${descripcion}`}
          className="w-full max-w-[16rem] shrink-0"
        >
          <circle cx={CENTRO} cy={CENTRO} r={RADIO_PLATO} fill="var(--color-surface-high)" />
          <circle cx={CENTRO} cy={CENTRO} r={RADIO_PLATO - 3} fill="none" stroke="var(--color-night)" strokeOpacity={0.5} />
          {conAngulos.map((porcion) => (
            <path
              key={porcion.grupo}
              d={porcionPath(porcion.desde, porcion.hasta)}
              fill={COLOR[porcion.grupo]}
              fillOpacity={0.22}
              stroke="var(--color-surface-high)"
              strokeWidth={2.5}
              strokeLinejoin="round"
            />
          ))}
          {conAngulos.map((porcion) => {
            if (porcion.porcentaje < MINIMO_PARA_ETIQUETA) return null;
            const [x, y] = punto(porcion.medio, RADIO_COMIDA * (porcion.porcentaje >= 50 ? 0.45 : 0.6));
            const lineas = lineasEtiqueta(GRUPOS_PLATO[porcion.grupo].etiqueta);
            // Centrado vertical del bloque de líneas sobre el punto medio de la porción.
            const primeraLinea = y - ((lineas.length - 1) * 11) / 2 + 3;
            return (
              <text key={porcion.grupo} textAnchor="middle" fontSize={9} fontWeight={800} fill={COLOR[porcion.grupo]}>
                {lineas.map((linea, indice) => (
                  <tspan key={linea} x={x} y={primeraLinea + indice * 11}>
                    {linea}
                  </tspan>
                ))}
              </text>
            );
          })}
        </svg>

        <ul className="flex w-full flex-col gap-1 sm:w-auto sm:min-w-56">
          {porciones.map((porcion) => {
            const abierto = grupoAbierto === porcion.grupo;
            return (
              <li key={porcion.grupo}>
                <button
                  type="button"
                  aria-expanded={abierto}
                  onClick={() => setGrupoAbierto(abierto ? null : porcion.grupo)}
                  className={`flex w-full items-center gap-3 rounded-md px-2 py-1.5 text-left text-sm text-body outline-none transition-colors focus-visible:ring-2 focus-visible:ring-verde-light ${
                    abierto ? "bg-surface-high" : "hover:bg-surface-high/60"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="h-3 w-3 shrink-0 rounded-full"
                    style={{ backgroundColor: COLOR[porcion.grupo] }}
                  />
                  <span className="flex-1 font-semibold text-ink">{GRUPOS_PLATO[porcion.grupo].etiqueta}</span>
                  <span className="font-bold tabular-nums" style={{ color: COLOR[porcion.grupo] }}>
                    {porcion.porcentaje}%
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-muted transition-transform duration-200 ${abierto ? "rotate-180" : ""}`}
                  />
                </button>
              </li>
            );
          })}
          <li className="px-2 pt-1 text-xs text-muted">Tocá un grupo para ver qué alimentos entran.</li>
        </ul>
      </div>

      {grupoAbierto && (
        <div ref={ejemplosRef} className="w-full overflow-hidden">
          <div className="rounded-lg bg-surface-high/60 p-4">
            <EjemplosNutriente nutriente={nutriente(NUTRIENTE_DE_GRUPO[grupoAbierto])} />
          </div>
        </div>
      )}

      <p className="text-center text-xs text-muted lg:text-left">Es una referencia general.</p>
    </section>
  );
}
