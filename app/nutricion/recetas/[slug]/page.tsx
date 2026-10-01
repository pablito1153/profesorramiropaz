import Link from "next/link";
import { ArrowLeft, ListChecks, Play } from "lucide-react";
import { notFound, redirect } from "next/navigation";
import { getAlumnoActual } from "@/lib/alumnos";
import { obtenerRecetaPublicada } from "@/lib/nutricion";
import { DisclaimerNutricion } from "@/components/nutricion/DisclaimerNutricion";
import { ImagenReceta } from "@/components/nutricion/ImagenReceta";
import { textoCantidad, type IngredienteReceta } from "@/lib/ingredientes";

export default async function DetalleRecetaPage({ params }: PageProps<"/nutricion/recetas/[slug]">) {
  const alumno = await getAlumnoActual();
  if (!alumno || !alumno.activo) redirect("/entrenamientos");

  const { slug } = await params;
  const receta = await obtenerRecetaPublicada(slug);
  if (!receta) notFound();

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-7 px-4 py-8 sm:py-12 lg:max-w-3xl">
      <Link
        prefetch={false}
        href="/nutricion"
        className="flex w-fit items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:text-verde-light focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-verde-light"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Volver a Nutrición
      </Link>

      <article className="flex flex-col gap-7">
        {/* Nombre primero, arriba de todo: el resto de la página se organiza debajo, imagen + ingredientes lado a lado y recién después la preparación. */}
        <header className="flex flex-col gap-3 items-center text-center lg:items-start lg:text-left">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.08em] text-verde-light">Receta</p>
            <h1 className="font-display text-4xl uppercase leading-[0.95] tracking-tight text-ink sm:text-5xl">
              {receta.nombre}
            </h1>
          </div>
          <p className="text-body sm:text-lg">{receta.descripcion}</p>
          <div className="flex flex-wrap justify-center gap-2 lg:justify-start">
            {receta.etiquetas.map((etiqueta) => (
              <span key={etiqueta.id} className="rounded-full bg-verde-light/15 px-3 py-1.5 text-xs font-bold text-verde-light">
                {etiqueta.nombre}
              </span>
            ))}
          </div>
        </header>

        {/* Imagen + ingredientes lado a lado siempre, incluso en mobile — a pedido, calcando el boceto tal cual. */}
        <div className="flex items-start gap-4">
          <ImagenReceta
            src={receta.imagenUrl}
            alt={receta.imagenUrl ? receta.nombre : ""}
            sizes="(max-width: 640px) 50vw, 24rem"
            priority
            className="aspect-square w-1/2 shrink-0 rounded-lg"
          />
          <section className="min-w-0 flex-1">
            <h2 className="flex items-center gap-2 text-lg font-extrabold text-ink sm:text-xl">
              <ListChecks className="h-5 w-5 shrink-0 text-verde-light sm:h-6 sm:w-6" />
              Ingredientes
            </h2>
            {receta.ingredientes.some((item) => item.cantidad !== null) && (
              <p className="mt-1 text-xs font-semibold text-muted">Para 1 porción</p>
            )}
            <ul className="mt-4 flex flex-col gap-3.5">
              {receta.ingredientes.map((ingrediente) => (
                <li key={ingrediente.id} className="flex items-start gap-2.5 text-base text-body sm:text-lg">
                  <span aria-hidden="true" className="mt-[0.65rem] h-1.5 w-1.5 shrink-0 rounded-full bg-verde-light" />
                  <TextoIngrediente ingrediente={ingrediente} />
                </li>
              ))}
            </ul>
          </section>
        </div>

        <section className="rounded-lg border border-surface-high p-5">
          <h2 className="text-lg font-extrabold text-ink">Preparación</h2>
          <ol className="mt-4 flex flex-col gap-4">
            {receta.pasos.map((paso) => (
              <li key={paso.id} className="flex items-start gap-3 text-sm text-body">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-verde text-xs font-extrabold text-ink">
                  {paso.orden}
                </span>
                <span className="pt-1">{paso.descripcion}</span>
              </li>
            ))}
          </ol>
        </section>

        {receta.videoUrl && (
          <a
            href={receta.videoUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-12 items-center justify-center gap-2 rounded-full border border-verde-light/40 px-5 text-sm font-bold text-verde-light transition-colors hover:border-verde-light hover:bg-verde-light/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-verde-light"
          >
            <Play className="h-4 w-4" />
            Ver video tutorial
          </a>
        )}

        <section className="flex flex-col gap-4 rounded-lg bg-surface p-5">
          <div>
            <h2 className="font-extrabold text-ink">Ideal para</h2>
            <div className="mt-2 flex flex-wrap gap-2">
              {receta.categorias.map((categoria) => (
                <span key={categoria.id} className="rounded-full bg-surface-high px-3 py-1.5 text-xs font-bold text-body">
                  {categoria.nombre}
                </span>
              ))}
            </div>
          </div>
          <div className="border-t border-surface-high pt-4">
            <h2 className="font-extrabold text-ink">También recomendada para</h2>
            <div className="mt-2 flex flex-wrap gap-2">
              {receta.objetivos.map((objetivo) => (
                <Link
                  prefetch={false}
                  key={objetivo.id}
                  href={`/nutricion/objetivos/${objetivo.slug}`}
                  className="rounded-full border border-verde-light/40 px-3 py-1.5 text-xs font-bold text-verde-light transition-colors hover:border-verde-light hover:bg-verde-light/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-verde-light"
                >
                  {objetivo.nombre}
                </Link>
              ))}
            </div>
          </div>
        </section>
      </article>

      <DisclaimerNutricion />
    </main>
  );
}

/** "**200 g** Pechuga de pollo" / "Sal **a gusto**" / "Tomate" (sin cantidad, como antes). Las cantidades son para 1 porción. */
function TextoIngrediente({ ingrediente }: { ingrediente: IngredienteReceta }) {
  const cantidad = textoCantidad(ingrediente.cantidad, ingrediente.unidad);
  if (!cantidad) return <span>{ingrediente.nombre}</span>;
  if (ingrediente.unidad === "a_gusto") {
    return (
      <span>
        {ingrediente.nombre} <strong className="font-bold text-ink">a gusto</strong>
      </span>
    );
  }
  return (
    <span>
      <strong className="font-bold text-ink">{cantidad}</strong> {ingrediente.nombre}
    </span>
  );
}
