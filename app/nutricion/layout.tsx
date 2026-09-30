import type { Metadata } from "next";
import { getAlumnoActual } from "@/lib/alumnos";
import { novedadesPendientes } from "@/lib/novedades";
import { BackButton } from "@/components/BackButton";
import { MotionProvider } from "@/components/MotionProvider";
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
    <MotionProvider>
      <div className="flex w-full flex-1 flex-col lg:flex-row">
        <NavEntrenamientos
          alumno={{ nombre: alumno.nombre, email: alumno.email }}
          mensajePeriodo={alumno.mensajePeriodo}
          mensajeSinVer={false}
          novedadesSinVer={novedadesPendientes(alumno.novedadesVistas)}
          verde
        />
        <div className="flex min-w-0 flex-1 flex-col">
          {children}
          <BackButton conNavLateral />
          <div className="h-20 lg:hidden" aria-hidden="true" />
        </div>
      </div>
    </MotionProvider>
  );
}
