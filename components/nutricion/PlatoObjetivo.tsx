import {
  GRUPOS_PLATO,
  porcionesConAngulos,
  textoFraccion,
  type GrupoPlato,
  type PorcionPlato,
} from "@/lib/plato-objetivo";

/** Colores de la app por grupo: verde para verduras y frutas, ámbar para carbohidratos, el rojo claro de la marca para proteínas. */
const COLOR: Record<GrupoPlato, string> = {
  verduras: "var(--color-verde-light)",
  carbohidratos: "var(--color-ambar-light)",
  proteinas: "var(--color-blue-light)",
};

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

/** "Verduras y frutas" no entra en una línea dentro de un cuarto de plato: va en dos. */
function lineasEtiqueta(etiqueta: string): string[] {
  const palabras = etiqueta.split(" ");
  return palabras.length > 2 ? [palabras[0], palabras.slice(1).join(" ")] : [etiqueta];
}

/**
 * Plato visto desde arriba, dividido en porciones de torta según el objetivo
 * (ver `lib/plato-objetivo.ts`). Se dibuja en SVG con los tokens de color de
 * la app; la leyenda de abajo repite la información para lectores de
 * pantalla y por si en pantallas chicas las etiquetas quedan apretadas.
 */
export function PlatoObjetivo({ porciones }: { porciones: PorcionPlato[] }) {
  const conAngulos = porcionesConAngulos(porciones);
  const descripcion = porciones
    .map((p) => `${GRUPOS_PLATO[p.grupo].etiqueta}: ${textoFraccion(p.fraccion)}`)
    .join(", ");

  return (
    <section className="flex flex-col items-center gap-4 rounded-lg bg-surface p-5 lg:items-start">
      <div className="flex flex-col gap-1 text-center lg:text-left">
        <h2 className="text-lg font-extrabold text-ink">Cómo armar el plato</h2>
        <p className="text-sm text-body">Una guía para repartir el plato en las comidas principales.</p>
      </div>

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
            const [x, y] = punto(porcion.medio, RADIO_COMIDA * (porcion.fraccion >= 0.5 ? 0.48 : 0.56));
            const lineas = lineasEtiqueta(GRUPOS_PLATO[porcion.grupo].etiqueta);
            return (
              <text key={porcion.grupo} x={x} y={y - 4} textAnchor="middle" fill={COLOR[porcion.grupo]}>
                <tspan x={x} fontSize={17} fontWeight={800}>
                  {textoFraccion(porcion.fraccion)}
                </tspan>
                {lineas.map((linea) => (
                  <tspan key={linea} x={x} dy={11} fontSize={8.5} fontWeight={700} fill="var(--color-ink)">
                    {linea}
                  </tspan>
                ))}
              </text>
            );
          })}
        </svg>

        <ul className="flex w-full flex-col gap-2 sm:w-auto">
          {porciones.map((porcion) => (
            <li key={porcion.grupo} className="flex items-center gap-3 text-sm text-body">
              <span
                aria-hidden="true"
                className="h-3 w-3 shrink-0 rounded-full"
                style={{ backgroundColor: COLOR[porcion.grupo] }}
              />
              <span className="flex-1 font-semibold text-ink">{GRUPOS_PLATO[porcion.grupo].etiqueta}</span>
              <span className="font-bold tabular-nums" style={{ color: COLOR[porcion.grupo] }}>
                {textoFraccion(porcion.fraccion)}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <p className="text-center text-xs text-muted lg:text-left">Es una referencia general: tu profe la puede ajustar a vos.</p>
    </section>
  );
}
