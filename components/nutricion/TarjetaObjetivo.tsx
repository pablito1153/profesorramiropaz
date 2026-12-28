import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { ObjetivoNutricion } from "@/lib/nutricion";

/**
 * Lo propio de cada objetivo: fijo por slug, no viene de la base (los cuatro son
 * datos de semilla, el admin no los crea ni los edita). Las imágenes salen de ritmo-rp/objetivos.
 */
const ESTILOS: Record<string, { texto: string; imagen: string }> = {
  "descenso-de-peso": {
    texto: "Comidas livianas, saciantes y nutritivas.",
    imagen: "/objetivos/3d/descenso-de-peso.webp",
  },
  "ganar-masa-muscular": {
    texto: "Más proteína, más energía, mejores resultados.",
    imagen: "/objetivos/3d/ganar-masa-muscular.webp",
  },
  mantenimiento: {
    texto: "Salud, energía y buenos hábitos a largo plazo.",
    imagen: "/objetivos/3d/mantenimiento.webp",
  },
  suplementacion: {
    texto: "Qué es cada suplemento, para qué sirve, cuándo y cuánto.",
    imagen: "/objetivos/3d/suplementacion.webp",
  },
};

const NEUTRO = { texto: "", imagen: "" };

/** La entrada a un objetivo de Nutrición, con su imagen. A lo ancho si quedó sola en la última fila. */
export function TarjetaObjetivo({ objetivo, ancha }: { objetivo: ObjetivoNutricion; ancha: boolean }) {
  const { texto, imagen } = ESTILOS[objetivo.slug] ?? NEUTRO;
  return (
    <Link
      prefetch={false}
      href={objetivo.slug === "suplementacion" ? "/nutricion/suplementacion" : `/nutricion/objetivos/${objetivo.slug}`}
      className={`group relative flex overflow-hidden rounded-[14px] tarjeta-luz aparece outline-none transition-transform duration-200 active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-ink ${
        ancha ? "col-span-2 min-h-40 flex-row-reverse items-center" : "flex-col"
      }`}
    >
      {imagen && (
        <Image
          src={imagen}
          alt=""
          width={560}
          height={440}
          unoptimized
          className={`relative transition-transform duration-500 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:-translate-y-1 group-hover:scale-[1.05] ${
            ancha ? "w-[45%] max-w-64 shrink-0" : "mx-auto w-[92%] max-w-64 pt-2"
          }`}
        />
      )}
      {/* El nombre se achica con la tarjeta: "Suplementación" tiene que entrar entera en el celular más angosto. */}
      <span className="relative flex w-full min-w-0 flex-1 flex-col gap-1.5 p-4 [container-type:inline-size]">
        <span className="font-display text-[clamp(1.05rem,12.5cqi,1.6rem)] leading-[1.05] text-ink">{objetivo.nombre}</span>
        {texto && <span className="text-sm leading-snug text-body">{texto}</span>}
      </span>
      <ArrowRight aria-hidden="true" className="absolute right-3 top-3 h-5 w-5 text-ink/80 transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}
