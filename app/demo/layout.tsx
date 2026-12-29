import type { Metadata } from "next";
import { NavEntrenamientos } from "@/app/entrenamientos/NavEntrenamientos";
import { ProveedorCaraProfe } from "@/components/conversacion/ProveedorConversacionAlumno";
import { MotionProvider } from "@/components/MotionProvider";
import { FondoAlumno } from "@/components/ritmo/FondoAlumno";
import { caraDeRami } from "@/lib/fotos-perfil-server";
import { ALUMNO_DEMO } from "./datos";
import { GuardaDemo } from "./GuardaDemo";

export const metadata: Metadata = {
  title: "Versión de prueba",
  robots: { index: false, follow: false },
};

// Las fechas inventadas son relativas a hoy.
export const dynamic = "force-dynamic";

/** La app del alumno con datos inventados, sin cuenta y sin guardar nada: para ver y probar el diseño. Lo único real es la foto de Rami. */
export default async function DemoLayout({ children }: { children: React.ReactNode }) {
  return (
    <MotionProvider>
      <GuardaDemo />
      <div data-area-alumno className="flex w-full flex-1 flex-col lg:flex-row">
        <FondoAlumno />
        <NavEntrenamientos alumno={ALUMNO_DEMO} mensajePeriodo={null} mensajeSinVer={false} novedadesSinVer={false} />
        <div className="flex min-w-0 flex-1 flex-col">
          <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-6 px-4 pb-10 md:max-w-2xl lg:max-w-6xl lg:px-8">
            <ProveedorCaraProfe cara={await caraDeRami()}>{children}</ProveedorCaraProfe>
            <p className="text-center text-xs text-muted">
              Versión de prueba con datos inventados. Nada de lo que hagas se guarda.
            </p>
          </main>
        </div>
      </div>
    </MotionProvider>
  );
}
