import type { ReactNode } from "react";
import type { Alumno } from "@/lib/alumnos";
import { obtenerConversacionDelAlumno } from "@/lib/conversaciones-server";
import { obtenerFotosConversacion } from "@/lib/fotos-perfil-server";
import { novedadesPendientes } from "@/lib/novedades";
import { NavEntrenamientos } from "@/app/entrenamientos/NavEntrenamientos";
import { BackButton } from "@/components/BackButton";
import { MotionProvider } from "@/components/MotionProvider";
import { FondoAlumno } from "@/components/ritmo/FondoAlumno";
import { ProveedorConversacionAlumno } from "@/components/conversacion/ProveedorConversacionAlumno";
import { RecordatorioInstalar } from "@/components/inicio/RecordatorioInstalar";

/**
 * Lo que rodea a todas las pantallas del alumno (Inicio, Entrenar, Comidas,
 * Historial y Perfil): la navegación, la conversación con el profe y el aviso
 * de instalar la app. Sin ancho máximo: el nav de compu queda pegado al borde
 * izquierdo y cada página centra su propio `<main>`.
 */
export async function MarcoAlumno({
  alumno,
  verde = false,
  conMensaje = false,
  children,
}: {
  alumno: Alumno;
  verde?: boolean;
  /** La nota del profe se abre sola si no la vio (sólo en las pantallas de entrenamiento). */
  conMensaje?: boolean;
  children: ReactNode;
}) {
  const [conversacion, fotos] = await Promise.all([
    obtenerConversacionDelAlumno(alumno.id),
    obtenerFotosConversacion(alumno.id),
  ]);

  return (
    <MotionProvider>
      <ProveedorConversacionAlumno alumnoId={alumno.id} conversacionInicial={conversacion} fotos={fotos}>
        <div data-area-alumno className="flex w-full flex-1 flex-col lg:flex-row">
          <FondoAlumno />
          <NavEntrenamientos
            alumno={{ nombre: alumno.nombre, email: alumno.email, fotoUrl: fotos.alumno }}
            mensajePeriodo={alumno.mensajePeriodo}
            // Se decide en el servidor para que ningún modal parpadee al hidratar.
            mensajeSinVer={
              conMensaje && alumno.mensajePeriodo !== null && alumno.mensajePeriodo !== alumno.mensajePeriodoVisto
            }
            novedadesSinVer={novedadesPendientes(alumno.novedadesVistas)}
            verde={verde}
          />
          <div className="flex min-w-0 flex-1 flex-col">
            <div>
              <RecordatorioInstalar verde={verde} />
            </div>
            {children}
            <BackButton conNavLateral />
          </div>
        </div>
      </ProveedorConversacionAlumno>
    </MotionProvider>
  );
}
