import { redirect } from "next/navigation";
import { getAlumnoActual } from "@/lib/alumnos";
import { listarCatalogosNutricion, listarRecetasPublicadas } from "@/lib/nutricion";
import { listarAgendaRango } from "@/lib/nutricion-agenda";
import { hoyArgentina, fechaISO, rangoMes } from "@/lib/fecha";
import { DisclaimerNutricion } from "@/components/nutricion/DisclaimerNutricion";
import { TabsNutricion } from "../TabsNutricion";
import { AgendaNutricion } from "./AgendaNutricion";

export default async function AgendaNutricionPage() {
  const alumno = await getAlumnoActual();
  if (!alumno || !alumno.activo) redirect("/entrenamientos");

  const hoy = hoyArgentina();
  const anio = hoy.getFullYear();
  const mes = hoy.getMonth() + 1;
  const { desde, hasta } = rangoMes(anio, mes);

  const [catalogos, recetas, comidas] = await Promise.all([
    listarCatalogosNutricion(),
    listarRecetasPublicadas(),
    listarAgendaRango(desde, hasta),
  ]);

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-6 px-4 py-8 sm:py-12 lg:max-w-2xl">
      <header className="flex flex-col gap-2 pr-12 lg:pr-0">
        <p className="text-xs font-bold uppercase tracking-[0.08em] text-blue-light">Organizá tu semana</p>
        <h1 className="font-display text-4xl uppercase leading-[0.95] tracking-tight text-ink sm:text-5xl">
          Agenda
        </h1>
        <p className="max-w-xl text-body">
          Elegí qué receta querés comer en cada momento del día, usando las recetas de la biblioteca. Es una
          herramienta de organización personal, no reemplaza el plan de tu profe.
        </p>
      </header>

      <TabsNutricion activo="agenda" />

      <AgendaNutricion
        categorias={catalogos.categorias}
        recetas={recetas}
        anioInicial={anio}
        mesInicial={mes}
        comidasIniciales={comidas}
        hoy={fechaISO(hoy)}
      />

      <DisclaimerNutricion />
    </main>
  );
}
