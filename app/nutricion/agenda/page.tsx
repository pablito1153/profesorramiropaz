import { PortadaTitulo } from "@/components/ritmo/Portada";
import { redirect } from "next/navigation";
import { getAlumnoActual } from "@/lib/alumnos";
import { listarCatalogosNutricion, listarRecetasPublicadas } from "@/lib/nutricion";
import { listarAgendaRango } from "@/lib/nutricion-agenda";
import { listarRutinaSuplementos, listarSuplementosDisponibles } from "@/lib/suplementos-alumno";
import { hoyArgentina, fechaISO, diasDeLaSemana, rangoMes } from "@/lib/fecha";
import { BotonInfoNutricion } from "@/components/nutricion/BotonInfoNutricion";
import { BotonPlatoObjetivo, type ObjetivoConPlato } from "@/components/nutricion/BotonPlatoObjetivo";
import { platoDeObjetivo } from "@/lib/plato-objetivo";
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

  const [catalogos, recetas, comidasInicialesPorMes, suplementosDisponibles, rutinaSuplementos] = await Promise.all([
    catalogosPromise,
    recetasPromise,
    comidasPromise,
    listarSuplementosDisponibles(),
    // Si la rutina no carga, Mis comidas sigue funcionando sin la fila de suplementos vacía.
    listarRutinaSuplementos().catch(() => []),
  ]);

  // Sólo los objetivos con plato (Suplementación no tiene), en el orden del catálogo.
  const objetivosConPlato: ObjetivoConPlato[] = catalogos.objetivos.flatMap((objetivo) => {
    const opciones = platoDeObjetivo(objetivo.slug);
    return opciones ? [{ slug: objetivo.slug, nombre: objetivo.nombre, opciones }] : [];
  });

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-6 px-4 pb-10 md:max-w-2xl lg:max-w-6xl lg:px-8">
      <PortadaTitulo verde titulo="Mis comidas" bajada="Organizá tu semana.">
        <div className="flex items-center gap-3">
          <BotonPlatoObjetivo objetivos={objetivosConPlato} />
          <BotonInfoNutricion />
        </div>
      </PortadaTitulo>

      <TabsNutricion activo="agenda" />

      <AgendaNutricion
        categorias={catalogos.categorias}
        recetas={recetas}
        comidasInicialesPorMes={comidasInicialesPorMes}
        hoy={hoyISO}
        suplementosDisponibles={suplementosDisponibles}
        rutinaInicial={rutinaSuplementos}
      />
    </main>
  );
}
