import { redirect } from "next/navigation";
import { getAlumnoActual } from "@/lib/alumnos";
import { listarCatalogosNutricion, listarRecetasPublicadas } from "@/lib/nutricion";
import { listarAgendaRango } from "@/lib/nutricion-agenda";
import { hoyArgentina, fechaISO, diasDeLaSemana, rangoMes } from "@/lib/fecha";
import { DisclaimerNutricion } from "@/components/nutricion/DisclaimerNutricion";
import { TabsNutricion } from "../TabsNutricion";
import { AgendaNutricion } from "./AgendaNutricion";

export default async function AgendaNutricionPage() {
  const alumno = await getAlumnoActual();
  if (!alumno || !alumno.activo) redirect("/entrenamientos");

  const hoy = hoyArgentina();
  const hoyISO = fechaISO(hoy);

  // La vista por defecto es la semana actual, que puede pisar dos meses
  // (ej. la semana del 31 de agosto al 6 de septiembre). Se traen todos los
  // meses que esa semana toca — casi siempre uno solo — para que la Agenda
  // arranque sin tener que pedir nada más apenas se monta.
  const clavesMeses = [...new Set(diasDeLaSemana(hoyISO).map((f) => f.slice(0, 7)))];

  const catalogosPromise = listarCatalogosNutricion();
  const recetasPromise = listarRecetasPublicadas();
  const comidasPromise = Promise.all(
    clavesMeses.map(async (clave) => {
      const [anio, mes] = clave.split("-").map(Number);
      const { desde, hasta } = rangoMes(anio, mes);
      return { clave, comidas: await listarAgendaRango(desde, hasta) };
    }),
  );

  const [catalogos, recetas, comidasInicialesPorMes] = await Promise.all([
    catalogosPromise,
    recetasPromise,
    comidasPromise,
  ]);

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-6 px-4 py-8 sm:py-12 lg:max-w-2xl">
      <header className="flex flex-col gap-2 items-center text-center lg:items-start lg:text-left">
        <p className="text-xs font-bold uppercase tracking-[0.08em] text-verde-light">Organizá tu semana</p>
        <h1 className="font-display text-4xl uppercase leading-[0.95] tracking-tight text-ink sm:text-5xl">
          Mis comidas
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
        comidasInicialesPorMes={comidasInicialesPorMes}
        hoy={hoyISO}
      />

      <DisclaimerNutricion />
    </main>
  );
}
