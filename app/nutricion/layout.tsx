import type { Metadata } from "next";
import { Salad, Sparkles } from "lucide-react";
import { getAlumnoActual } from "@/lib/alumnos";
import { BackButton } from "@/components/BackButton";
import { NavEntrenamientos } from "@/app/entrenamientos/NavEntrenamientos";

export const metadata: Metadata = { title: "Nutrición" };

export default async function NutricionLayout({ children }: { children: React.ReactNode }) {
  const alumno = await getAlumnoActual();

  if (!alumno || !alumno.activo) {
    return (
      <>
        {children}
        <BackButton conNavLateral />
      </>
    );
  }

  return (
    <div className="flex w-full flex-1 flex-col lg:flex-row">
      <NavEntrenamientos
        alumno={{ nombre: alumno.nombre, email: alumno.email }}
        mensajePeriodo={alumno.mensajePeriodo}
        mensajeSinVer={false}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <Proximamente />
        <BackButton conNavLateral />
        <div className="h-20 lg:hidden" aria-hidden="true" />
      </div>
    </div>
  );
}

/**
 * Cierre temporal de toda la sección del alumno. Vive en el layout para que
 * también tape recetas, objetivos y cualquier enlace interno que haya quedado
 * guardado mientras el contenido termina de probarse.
 */
function Proximamente() {
  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 items-center px-4 py-12 sm:py-16 lg:max-w-2xl">
      <section className="relative w-full overflow-hidden rounded-2xl border border-blue-light/25 bg-surface p-7 text-center shadow-[0_24px_80px_-48px_rgb(237_100_110_/_0.65)] sm:p-10">
        <div
          aria-hidden="true"
          className="absolute -right-14 -top-14 h-40 w-40 rounded-full bg-blue-light/10 blur-3xl"
        />

        <div className="relative flex flex-col items-center">
          <span className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-light/15 text-blue-light">
            <Salad className="h-8 w-8" />
          </span>
          <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.1em] text-blue-light">
            <Sparkles className="h-3.5 w-3.5" />
            Estamos preparando algo nuevo
          </p>
          <h1 className="font-display text-5xl uppercase leading-none tracking-tight text-ink sm:text-6xl">
            Próximamente
          </h1>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-body sm:text-base">
            La sección de nutrición está en sus últimos ajustes. Cuando esté lista, vas a encontrar acá recetas e
            ideas prácticas para acompañar tus entrenamientos.
          </p>
        </div>
      </section>
    </main>
  );
}
