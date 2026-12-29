import Image from "next/image";
import Link from "next/link";
import type { ObjetivoNutricion } from "@/lib/nutricion";

/**
 * Lo propio de cada objetivo: fijo por slug, no viene de la base (los cuatro son
 * datos de semilla, el admin no los crea ni los edita).
 */
const ESTILOS: Record<string, { texto: string; imagen: string }> = {
  "descenso-de-peso": {
    texto: "Comidas livianas, saciantes y nutritivas.",
    imagen: "/objetivos/descenso-de-peso.webp",
  },
  "ganar-masa-muscular": {
    texto: "Más proteína, más energía, mejores resultados.",
    imagen: "/objetivos/ganar-masa-muscular.webp",
  },
  mantenimiento: {
    texto: "Salud, energía y buenos hábitos a largo plazo.",
    imagen: "/objetivos/mantenimiento.webp",
  },
  suplementacion: {
    texto: "Qué es cada suplemento, para qué sirve, cuándo y cuánto.",
    imagen: "/objetivos/suplementacion.webp",
  },
};

const NEUTRO = { texto: "", imagen: "" };

/** La entrada a un objetivo de Nutrición, con su foto. A lo ancho si quedó sola en la última fila. */
export function TarjetaObjetivo({ objetivo, ancha }: { objetivo: ObjetivoNutricion; ancha: boolean }) {
  const { texto, imagen } = ESTILOS[objetivo.slug] ?? NEUTRO;
  return (
    <Link
      prefetch={false}
      href={objetivo.slug === "suplementacion" ? "/nutricion/suplementacion" : `/nutricion/objetivos/${objetivo.slug}`}
      className={`group relative flex flex-col justify-end overflow-hidden rounded-[14px] bg-surface shadow-(--canto-luz) aparece outline-none transition-transform duration-200 active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-ink ${
        ancha ? "col-span-2 min-h-48" : "min-h-64"
      }`}
    >
      {imagen && (
        // El plato está a la derecha de la foto: se encuadra ahí.
        <Image
          src={imagen}
          alt=""
          fill
          sizes="(max-width: 1024px) 60vw, 480px"
          className="object-cover object-[74%_0%] transition-transform duration-500 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:scale-[1.04]"
        />
      )}
      <span aria-hidden="true" className="absolute inset-0 bg-linear-to-t from-night via-night/80 via-35% to-transparent to-75%" />
      {/* El nombre se achica con la tarjeta: "Suplementación" tiene que entrar entera en el celular más angosto. */}
      <span className="relative flex w-full min-w-0 flex-col gap-1.5 p-4 [container-type:inline-size]">
        <span className="font-display text-[clamp(1.15rem,15cqi,1.9rem)] leading-[0.95] text-ink">{objetivo.nombre}</span>
        {texto && <span className="text-sm leading-snug text-ink/90">{texto}</span>}
      </span>
    </Link>
  );
}
