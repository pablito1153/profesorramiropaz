"use client";

import Link from "next/link";
import { BookOpen, ImageOff, PencilLine, Plus, RefreshCw, Trash2, Utensils } from "lucide-react";
import type { CategoriaNutricion } from "@/lib/nutricion";
import { esComidaLibre, nombreDeComida } from "@/lib/comida-libre";
import type { ComidaAgenda } from "@/lib/nutricion-agenda";
import { HojaInferior } from "@/components/HojaInferior";
import { ImagenReceta } from "@/components/nutricion/ImagenReceta";

const CLASE_ACCION =
  "flex items-center gap-3 rounded-lg bg-surface px-4 py-3.5 text-sm font-bold outline-none transition-colors hover:bg-night focus-visible:ring-2 focus-visible:ring-verde-light";

/**
 * Hoja con lo que se puede hacer con una comida ya planificada. Antes
 * Cambiar y Quitar eran dos íconos sueltos en cada tarjeta; juntarlos acá
 * deja la fila del día limpia (foto + nombre + ✓, como el resto de la
 * pantalla) y suma "Ver receta", que antes no había forma de alcanzar desde
 * la Agenda sin volver a buscarla en la biblioteca.
 */
export function AccionesComida({
  abierto,
  comida,
  categoria,
  onCambiar,
  onAgregarOtra,
  onQuitar,
  onCerrar,
}: {
  abierto: boolean;
  comida: ComidaAgenda | null;
  categoria: CategoriaNutricion | null;
  onCambiar: () => void;
  onAgregarOtra: () => void;
  onQuitar: () => void;
  onCerrar: () => void;
}) {
  if (!comida || !categoria) return null;
  const receta = comida.receta;
  const libre = esComidaLibre(comida);

  return (
    <HojaInferior abierto={abierto} etiqueta={`Opciones de ${categoria.nombre.toLowerCase()}`} onCerrar={onCerrar}>
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-3 pr-10">
          {receta ? (
            <ImagenReceta
              src={receta.imagenUrl}
              alt=""
              sizes="56px"
              className="h-14 w-14 shrink-0 rounded-lg"
            />
          ) : (
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-surface text-muted">
              {libre ? <Utensils className="h-5 w-5 text-verde-light" /> : <ImageOff className="h-5 w-5" />}
            </span>
          )}
          <div className="flex min-w-0 flex-col gap-0.5">
            <p className="text-xs font-bold uppercase tracking-[0.08em] text-verde-light">{categoria.nombre}</p>
            <p className="line-clamp-2 break-words font-extrabold text-ink">{nombreDeComida(comida)}</p>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          {receta && (
            <Link prefetch={false} href={`/nutricion/recetas/${receta.slug}`} className={`${CLASE_ACCION} text-ink`}>
              <BookOpen className="h-4 w-4 text-verde-light" />
              Ver receta
            </Link>
          )}
          <button type="button" onClick={onCambiar} className={`${CLASE_ACCION} text-ink`}>
            {libre ? <PencilLine className="h-4 w-4 text-verde-light" /> : <RefreshCw className="h-4 w-4 text-verde-light" />}
            {libre ? "Editar o cambiar" : "Cambiar receta"}
          </button>
          <button type="button" onClick={onAgregarOtra} className={`${CLASE_ACCION} text-ink`}>
            <Plus className="h-4 w-4 text-verde-light" />
            Agregar otra a {categoria.nombre.toLowerCase()}
          </button>
          <button type="button" onClick={onQuitar} className={`${CLASE_ACCION} text-danger`}>
            <Trash2 className="h-4 w-4" />
            Quitar de Mis comidas
          </button>
        </div>
      </div>
    </HojaInferior>
  );
}
