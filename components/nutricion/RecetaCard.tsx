import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { RecetaNutricion } from "@/lib/nutricion";
import { GRADIENTE_TARJETA_RECETA } from "@/lib/gradiente-tarjeta";
import { ImagenReceta } from "./ImagenReceta";

export function RecetaCard({ receta }: { receta: RecetaNutricion }) {
  return (
    // Sin precarga: las listas muestran decenas de recetas y Next precargaría cada
    // una (una invocación del servidor por link visible) aunque casi nunca se abran.
    <Link
      prefetch={false}
      href={`/nutricion/recetas/${receta.slug}`}
      style={GRADIENTE_TARJETA_RECETA}
      className="group flex min-h-28 items-center gap-3 rounded-lg border border-surface-high bg-surface p-3 outline-none transition-colors hover:border-verde-light focus-visible:ring-2 focus-visible:ring-verde-light sm:gap-4"
    >
      <ImagenReceta
        src={receta.imagenUrl}
        alt={receta.imagenUrl ? receta.nombre : ""}
        sizes="(max-width: 640px) 96px, 112px"
        className="h-24 w-24 shrink-0 rounded-md sm:h-28 sm:w-28"
      />
      <span className="flex min-w-0 flex-1 flex-col gap-2">
        <span className="text-base font-extrabold leading-tight text-ink sm:text-lg">{receta.nombre}</span>
        <span className="flex flex-wrap gap-1.5">
          {receta.etiquetas.slice(0, 3).map((etiqueta) => (
            <span
              key={etiqueta.id}
              className="rounded-full bg-surface-high px-2 py-1 text-[0.6875rem] font-bold text-body"
            >
              {etiqueta.nombre}
            </span>
          ))}
        </span>
      </span>
      <ChevronRight className="h-5 w-5 shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-verde-light" />
    </Link>
  );
}
