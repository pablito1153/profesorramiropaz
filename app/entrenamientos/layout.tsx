import type { Metadata } from "next";
import { getAlumnoActual } from "@/lib/alumnos";
import { obtenerConversacionDelAlumno } from "@/lib/conversaciones-server";
import { novedadesPendientes } from "@/lib/novedades";
import { BackButton } from "@/components/BackButton";
import { MotionProvider } from "@/components/MotionProvider";
import { ProveedorConversacionAlumno } from "@/components/conversacion/ProveedorConversacionAlumno";
import { obtenerFotosConversacion } from "@/lib/fotos-perfil-server";
import { RecordatorioInstalar } from "@/components/inicio/RecordatorioInstalar";
import { NavEntrenamientos } from "./NavEntrenamientos";

/** Va en el layout y no en cada página para que lo hereden las subrutas. */
export const metadata: Metadata = {
  title: "Entrenamientos",
};

/**
 * Envuelve todas las rutas bajo /entrenamientos, incluida
 * `actualizar-password` (Next.js aplica el layout a toda la subcarpeta).
 * Ahí igual no se ve el nav: esa página se abre desde un link de email sin
 * sesión todavía (la arma después, del lado del cliente — ver
 * `RecuperarSesion`), así que `getAlumnoActual()` da `null` en el primer
 * render del server y el nav no se monta. Cada página sigue manejando su
 * propio caso de "no logueado" (redirect o pantalla vacía) como antes.
 *
 * Tampoco se monta si el alumno está dado de baja: esa pantalla
 * (`page.tsx`, rama `alumno && !alumno.activo`) es un punto muerto a
 * propósito, y páginas como `cuestionario` no tienen su propio chequeo de
 * `activo` — si el nav se mostrara ahí, "Mis datos" quedaría funcionando
 * para alguien que no debería poder seguir editando su perfil.
 *
 * Sin `mx-auto max-w-*` a propósito (mismo criterio que
 * `app/admin/entrenamientos/layout.tsx`): así el nav queda pegado al borde
 * izquierdo real de la pantalla en vez de centrado junto con el contenido.
 * Cada página sigue centrando su propio `<main>` en el espacio que le
 * queda a la derecha del nav.
 */
export default async function EntrenamientosLayout({ children }: { children: React.ReactNode }) {
  const alumno = await getAlumnoActual();

  if (!alumno || !alumno.activo) {
    return (
      <>
        {children}
        <BackButton conNavLateral />
      </>
    );
  }

  // La cabecera de la conversación: el puntito del sobre arranca bien desde el servidor.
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
          // Sin ver = hay nota y no coincide con la última que el alumno cerró.
          // Se calcula acá, en el server, para que el nav no tenga que decidirlo
          // en la hidratación (y no haya un parpadeo del modal).
          mensajeSinVer={alumno.mensajePeriodo !== null && alumno.mensajePeriodo !== alumno.mensajePeriodoVisto}
          // Mismo criterio: se decide en el server, así la presentación no parpadea al hidratar.
          novedadesSinVer={novedadesPendientes(alumno.novedadesVistas)}
        />
        {/* El botón de volver va acá adentro, al fondo de la columna de
            contenido: así el nav baja a la par en vez de cortarse arriba de él,
            y el footer del layout raíz cruza abajo de los dos. */}
        <div className="flex min-w-0 flex-1 flex-col">
          <RecordatorioInstalar />
          {children}
          <BackButton conNavLateral />
          <div className="h-20 lg:hidden" aria-hidden="true" />
        </div>
      </div>
      </ProveedorConversacionAlumno>
    </MotionProvider>
  );
}
