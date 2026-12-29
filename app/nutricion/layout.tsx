import type { Metadata } from "next";
import { getAlumnoActual } from "@/lib/alumnos";
import { novedadesPendientes } from "@/lib/novedades";
import { BackButton } from "@/components/BackButton";
import { MotionProvider } from "@/components/MotionProvider";
import { NavEntrenamientos } from "@/app/entrenamientos/NavEntrenamientos";
import { obtenerConversacionDelAlumno } from "@/lib/conversaciones-server";
import { ProveedorConversacionAlumno } from "@/components/conversacion/ProveedorConversacionAlumno";
import { obtenerFotosConversacion } from "@/lib/fotos-perfil-server";
import { RecordatorioInstalar } from "@/components/inicio/RecordatorioInstalar";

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

  // La conversación con el profe también se abre desde acá (el sobre del dock).
  const [conversacion, fotos] = await Promise.all([
    obtenerConversacionDelAlumno(alumno.id),
    obtenerFotosConversacion(alumno.id),
  ]);

  return (
    <MotionProvider>
      <ProveedorConversacionAlumno alumnoId={alumno.id} conversacionInicial={conversacion} fotos={fotos}>
      <div className="flex w-full flex-1 flex-col lg:flex-row">
        <NavEntrenamientos
          alumno={{ nombre: alumno.nombre, email: alumno.email, fotoUrl: fotos.alumno }}
          sinEntrenamiento={alumno.soloAntropometria}
          mensajePeriodo={alumno.mensajePeriodo}
          mensajeSinVer={false}
          novedadesSinVer={novedadesPendientes(alumno.novedadesVistas)}
          verde
        />
        <div className="flex min-w-0 flex-1 flex-col">
          <RecordatorioInstalar verde />
          {children}
          <BackButton conNavLateral />
          <div className="h-20 lg:hidden" aria-hidden="true" />
        </div>
      </div>
      </ProveedorConversacionAlumno>
    </MotionProvider>
  );
}
