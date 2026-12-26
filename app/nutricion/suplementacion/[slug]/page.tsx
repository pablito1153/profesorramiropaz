import { cache } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  CircleHelp,
  Lightbulb,
  Scale,
  Target,
  type LucideIcon,
} from "lucide-react";
import { getAlumnoActual } from "@/lib/alumnos";
import { partirFichaSuplemento, type SeccionFicha, type TipoSeccion } from "@/lib/ficha-suplemento";
import { listarTipsPublicados, obtenerFichaSuplemento } from "@/lib/nutricion-tips";
import { TextoTip } from "@/components/nutricion/TextoTip";
import { AvisoSuplementos } from "@/components/nutricion/suplementos/AvisoSuplementos";
import { ImagenSuplemento } from "@/components/nutricion/suplementos/ImagenSuplemento";
import { TarjetaSuplemento } from "@/components/nutricion/suplementos/TarjetaSuplemento";
import { nombreCortoFamilia } from "@/components/nutricion/suplementos/familia";
import { resumirFichas } from "@/components/nutricion/suplementos/resumir";

// La misma ficha la piden la metadata y la página: una sola consulta por request.
const fichaPorSlug = cache(obtenerFichaSuplemento);

export async function generateMetadata({ params }: PageProps<"/nutricion/suplementacion/[slug]">): Promise<Metadata> {
  const ficha = await fichaPorSlug((await params).slug);
  return ficha ? { title: `${ficha.titulo} | Suplementación` } : {};
}

const ICONO_SECCION: Record<TipoSeccion, LucideIcon> = {
  funcion: Target,
  cuando: CalendarClock,
  cuanto: Scale,
  tip: Lightbulb,
  atencion: AlertTriangle,
  otra: CircleHelp,
};

export default async function FichaSuplementoPage({ params }: PageProps<"/nutricion/suplementacion/[slug]">) {
  const alumno = await getAlumnoActual();
  if (!alumno || !alumno.activo) redirect("/entrenamientos");

  const ficha = await fichaPorSlug((await params).slug);
  if (!ficha) notFound();

  const { intro, secciones } = partirFichaSuplemento(ficha.contenido);
  const otros = resumirFichas(await listarTipsPublicados("suplementacion"))
    .filter((s) => s.categoria === ficha.categoria && s.slug !== ficha.slug)
    .slice(0, 4);

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-7 px-4 py-8 sm:py-12 lg:max-w-3xl">
      <Link
        prefetch={false}
        href="/nutricion/suplementacion"
        className="flex w-fit items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:text-verde-light focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-verde-light"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Suplementación
      </Link>

      <article className="flex flex-col gap-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center">
          <ImagenSuplemento
            src={ficha.imagenUrl}
            categoria={ficha.categoria}
            alt={ficha.titulo}
            sizes="(max-width: 1024px) 100vw, 22rem"
            priority
            className="aspect-[4/3] w-full shrink-0 rounded-lg lg:w-[22rem]"
          />
          <header className="flex flex-col gap-3 items-center text-center lg:items-start lg:text-left">
            <span className="rounded-full bg-celeste-light/15 px-3 py-1 text-xs font-bold text-celeste-light">
              {nombreCortoFamilia(ficha.categoria)}
            </span>
            <h1 className="font-display text-4xl uppercase leading-[0.95] tracking-tight text-ink sm:text-5xl">
              {ficha.titulo}
            </h1>
            {intro.split("\n").map((parrafo, i) => (
              <p key={i} className="text-body sm:text-lg">
                {parrafo}
              </p>
            ))}
          </header>
        </div>

        {secciones.length > 0 && (
          <div className="flex flex-col gap-3">
            {secciones.map((seccion, indice) => (
              // Índice en la key: las secciones salen de partir un texto fijo, no se reordenan.
              <TarjetaSeccion key={indice} seccion={seccion} />
            ))}
          </div>
        )}
      </article>

      <AvisoSuplementos />

      {otros.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="font-display text-3xl uppercase leading-none text-ink">Otros de la misma familia</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {otros.map((s) => (
              <TarjetaSuplemento key={s.slug} suplemento={s} compacta />
            ))}
          </div>
        </section>
      )}
    </main>
  );
}

function TarjetaSeccion({ seccion }: { seccion: SeccionFicha }) {
  const Icono = ICONO_SECCION[seccion.tipo];
  // TIP y "A tener en cuenta" se destacan; el resto son tarjetas neutras.
  const estilo =
    seccion.tipo === "atencion"
      ? { caja: "border-ambar-light/40 bg-ambar-light/5", acento: "text-ambar-light", fondoIcono: "bg-ambar-light/15" }
      : seccion.tipo === "tip"
        ? { caja: "border-verde-light/40 bg-verde-light/5", acento: "text-verde-light", fondoIcono: "bg-verde-light/15" }
        : { caja: "border-surface-high bg-surface", acento: "text-verde-light", fondoIcono: "bg-verde/20" };

  return (
    <section className={`flex gap-3 rounded-lg border p-4 ${estilo.caja}`}>
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md ${estilo.fondoIcono} ${estilo.acento}`}>
        <Icono className="h-4.5 w-4.5" />
      </span>
      <div className="flex min-w-0 flex-col gap-1">
        <h2 className={`text-xs font-bold uppercase tracking-wide ${estilo.acento}`}>{seccion.titulo}</h2>
        <TextoTip texto={seccion.texto} />
      </div>
    </section>
  );
}
