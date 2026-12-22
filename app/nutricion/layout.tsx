import type { Metadata } from "next";
import { getAlumnoActual } from "@/lib/alumnos";
import { BackButton } from "@/components/BackButton";
import { MarcoAlumno } from "@/components/ritmo/MarcoAlumno";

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
    <MarcoAlumno alumno={alumno} verde>
      {children}
    </MarcoAlumno>
  );
}
