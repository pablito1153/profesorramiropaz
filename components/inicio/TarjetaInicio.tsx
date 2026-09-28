import Link from "next/link";
import { ArrowRight, Dumbbell, History, Lock, Salad, type LucideIcon } from "lucide-react";
import type { ClaveSeccion, SeccionInicio } from "@/lib/inicio";

/**
 * Cada sección con su color de siempre en la app: rojo el entrenamiento,
 * verde la nutrición, celeste el historial. Clases completas y literales
 * para que Tailwind las genere.
 */
const SECCIONES: Record<
  ClaveSeccion,
  {
    icono: LucideIcon;
    eyebrow: string;
    titulo: string;
    descripcion: string;
    texto: string;
    mosaico: string;
    velo: string;
    marca: string;
    borde: string;
    anillo: string;
  }
> = {
  entrenamiento: {
    icono: Dumbbell,
    eyebrow: "Tu rutina",
    titulo: "Entrenamiento",
    descripcion: "El plan del período, día por día, con tus cargas.",
    texto: "text-blue-light",
    mosaico: "glow-blue bg-blue",
    velo: "bg-[radial-gradient(120%_85%_at_0%_0%,rgb(201_23_37_/_30%),transparent_62%)]",
    marca: "text-blue-light opacity-[0.08]",
    borde: "hover:border-blue-light/45",
    anillo: "focus-visible:ring-blue-light",
  },
  nutricion: {
    icono: Salad,
    eyebrow: "Recetas y hábitos",
    titulo: "Nutrición",
    descripcion: "Recetas por objetivo, suplementación y Mis comidas.",
    texto: "text-verde-light",
    mosaico: "glow-verde bg-verde",
    velo: "bg-[radial-gradient(120%_85%_at_0%_0%,rgb(63_107_76_/_42%),transparent_62%)]",
    marca: "text-verde-light opacity-[0.08]",
    borde: "hover:border-verde-light/45",
    anillo: "focus-visible:ring-verde-light",
  },
  historial: {
    icono: History,
    eyebrow: "Tu progreso",
    titulo: "Historial",
    descripcion: "Calendario, récords, fotos y mediciones.",
    texto: "text-celeste-light",
    mosaico: "bg-celeste shadow-[0_8px_24px_-8px_rgb(58_124_165_/_45%)]",
    velo: "bg-[radial-gradient(120%_85%_at_0%_0%,rgb(58_124_165_/_34%),transparent_62%)]",
    marca: "text-celeste-light opacity-[0.08]",
    borde: "hover:border-celeste-light/45",
    anillo: "focus-visible:ring-celeste-light",
  },
};

/**
 * Base compartida por todas las tarjetas del inicio: misma caja, mismo ritmo.
 * Sin alto ni separación: cada forma de tarjeta pone los suyos, porque dos
 * clases del mismo tipo en un elemento no se pisan por orden de escritura.
 */
export const CAJA_TARJETA =
  "inicio-entrar group relative isolate flex flex-col overflow-hidden rounded-lg border border-surface-high bg-surface p-5 outline-none transition-[transform,border-color,opacity] duration-200";

/** Las tarjetas de sección y la de perfil: altas, con el ícono arriba y el texto abajo. */
export const CAJA_SECCION = `${CAJA_TARJETA} min-h-44 justify-between gap-8`;

/** Bloqueadas: en mobile van apiladas y sin nada que mostrar, así que más bajas; desde `lg`, en fila, igualan a las demás. */
const CAJA_BLOQUEADA = `${CAJA_TARJETA} justify-between gap-5 lg:min-h-44 lg:gap-8`;

/**
 * Tarjeta de una sección. Abierta: el color de la sección, un velo que nace
 * arriba a la izquierda y el ícono gigante apenas visible como marca de agua.
 * Bloqueada: en gris, con candado; si hay a dónde ir (el login), sigue
 * siendo un link.
 */
export function TarjetaSeccion({ seccion, retraso }: { seccion: SeccionInicio; retraso: number }) {
  const s = SECCIONES[seccion.clave];
  const Icono = s.icono;
  const estilo = { animationDelay: `${retraso}ms` };

  if (seccion.bloqueada) {
    const contenido = (
      <>
        <Icono aria-hidden="true" className="absolute -bottom-8 -right-8 -z-10 h-40 w-40 -rotate-12 text-ink opacity-[0.04]" />
        <span className="flex h-11 w-11 items-center justify-center rounded-md bg-surface-high text-muted">
          <Lock className="h-5 w-5" />
        </span>
        <span className="flex flex-col gap-1.5">
          <span className="text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-muted">{s.eyebrow}</span>
          <span className="font-display text-3xl uppercase leading-none tracking-tight text-body">{s.titulo}</span>
          <span className="flex items-center gap-1.5 text-sm text-muted">
            <Lock className="h-3.5 w-3.5" />
            {seccion.href ? "Iniciá sesión para entrar" : "No disponible"}
          </span>
        </span>
      </>
    );

    return seccion.href ? (
      <Link
        href={seccion.href}
        aria-label={`${s.titulo}: iniciá sesión para entrar`}
        style={estilo}
        className={`${CAJA_BLOQUEADA} opacity-75 hover:border-ink/15 hover:opacity-100 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-blue-light`}
      >
        {contenido}
      </Link>
    ) : (
      <div aria-label={`${s.titulo}: no disponible`} style={estilo} className={`${CAJA_BLOQUEADA} opacity-60`}>
        {contenido}
      </div>
    );
  }

  return (
    <Link
      href={seccion.href ?? "/"}
      style={estilo}
      className={`${CAJA_SECCION} hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.99] focus-visible:ring-2 ${s.borde} ${s.anillo}`}
    >
      <span aria-hidden="true" className={`absolute inset-0 -z-10 ${s.velo}`} />
      <Icono
        aria-hidden="true"
        className={`absolute -bottom-8 -right-8 -z-10 h-40 w-40 -rotate-12 transition-transform duration-500 ease-[var(--ease-out-app)] group-hover:-rotate-6 group-hover:scale-105 ${s.marca}`}
      />
      <span className="flex items-start justify-between gap-3">
        <span className={`flex h-11 w-11 items-center justify-center rounded-md text-ink ${s.mosaico}`}>
          <Icono className="h-5 w-5" />
        </span>
        <ArrowRight className={`h-5 w-5 transition-transform group-hover:translate-x-0.5 ${s.texto}`} />
      </span>
      <span className="flex flex-col gap-1.5">
        <span className={`text-[0.6875rem] font-bold uppercase tracking-[0.08em] ${s.texto}`}>{s.eyebrow}</span>
        <span className="font-display text-3xl uppercase leading-none tracking-tight text-ink">{s.titulo}</span>
        <span className="text-sm text-body">{s.descripcion}</span>
      </span>
    </Link>
  );
}
