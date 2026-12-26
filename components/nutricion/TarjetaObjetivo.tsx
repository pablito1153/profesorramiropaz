import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { ObjetivoNutricion } from "@/lib/nutricion";

/**
 * Lo propio de cada objetivo: fijo por slug, no viene de la base (los cuatro son
 * datos de semilla, el admin no los crea ni los edita). `tono` es el fondo y
 * `franja`, la diagonal. Las imágenes salen de ritmo-rp/objetivos.
 */
const ESTILOS: Record<string, { texto: string; imagen: string; tono: string; franja: string }> = {
  "descenso-de-peso": {
    texto: "Comidas livianas, saciantes y nutritivas.",
    imagen: "/objetivos/3d/descenso-de-peso.webp",
    tono: "#17402a",
    franja: "#2f7a4c",
  },
  "ganar-masa-muscular": {
    texto: "Más proteína, más energía, mejores resultados.",
    imagen: "/objetivos/3d/ganar-masa-muscular.webp",
    tono: "#4a2c0e",
    franja: "#9a6420",
  },
  mantenimiento: {
    texto: "Salud, energía y buenos hábitos a largo plazo.",
    imagen: "/objetivos/3d/mantenimiento.webp",
    tono: "#0f3f47",
    franja: "#23808c",
  },
  suplementacion: {
    texto: "Qué es cada suplemento, para qué sirve, cuándo y cuánto.",
    imagen: "/objetivos/3d/suplementacion.webp",
    tono: "#262b57",
    franja: "#4d57a6",
  },
};

const NEUTRO = { texto: "", imagen: "", tono: "#17402a", franja: "#2f7a4c" };

/** La entrada a un objetivo de Nutrición, con su imagen y su color. A lo ancho si quedó sola en la última fila. */
export function TarjetaObjetivo({ objetivo, ancha }: { objetivo: ObjetivoNutricion; ancha: boolean }) {
  const { texto, imagen, tono, franja } = ESTILOS[objetivo.slug] ?? NEUTRO;
  return (
    <Link
      prefetch={false}
      href={objetivo.slug === "suplementacion" ? "/nutricion/suplementacion" : `/nutricion/objetivos/${objetivo.slug}`}
      style={{ background: tono }}
      className={`group relative flex overflow-hidden rounded-2xl outline-none transition-transform duration-200 active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-ink ${
        ancha ? "col-span-2 min-h-40 flex-row-reverse items-center" : "flex-col"
      }`}
    >
      <span
        aria-hidden="true"
        style={{ background: `linear-gradient(to bottom, ${franja}, transparent 85%)` }}
        className={`absolute -top-4 h-3/4 w-16 -skew-x-[18deg] opacity-80 ${ancha ? "right-[18%]" : "right-7"}`}
      />
      {imagen && (
        <Image
          src={imagen}
          alt=""
          width={560}
          height={440}
          unoptimized
          className={`relative transition-transform duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:scale-[1.04] ${
            ancha ? "w-[45%] max-w-64 shrink-0" : "mx-auto w-[92%] max-w-64 pt-2"
          }`}
        />
      )}
      {/* El nombre se achica con la tarjeta: "Suplementación" tiene que entrar entera en el celular más angosto. */}
      <span className="relative flex w-full min-w-0 flex-1 flex-col gap-1.5 p-4 [container-type:inline-size]">
        <span className="font-display text-[clamp(1.15rem,15cqi,1.9rem)] uppercase leading-[0.95] text-ink">{objetivo.nombre}</span>
        {texto && <span className="text-sm leading-snug text-ink/85">{texto}</span>}
      </span>
      <ArrowRight aria-hidden="true" className="absolute right-3 top-3 h-5 w-5 text-ink/80 transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}
