import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, ClipboardList } from "lucide-react";
import { getAlumnoActual } from "@/lib/alumnos";
import { getPerfilAlumno } from "@/lib/perfil-alumno";
import { CuestionarioForm } from "./CuestionarioForm";

export default async function CuestionarioPage() {
  const alumno = await getAlumnoActual();
  if (!alumno) redirect("/login");
  if (!alumno.activo) redirect("/entrenamientos");

  const perfil = await getPerfilAlumno(alumno.id);

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-6 px-4 py-8 sm:py-12 lg:max-w-2xl">
      <header className="flex flex-col gap-2 items-center text-center lg:items-start lg:text-left">
        <Link
          href="/entrenamientos"
          className="flex w-fit items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:text-blue-light"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Volver
        </Link>
        <h1 className="flex items-center justify-center gap-2 font-display text-4xl uppercase leading-[0.95] tracking-tight text-ink sm:text-5xl lg:justify-start">
          <ClipboardList className="h-8 w-8 text-blue-light" />
          Contanos sobre vos
        </h1>
        <p className="text-body">
          {perfil
            ? "Podés actualizar tus respuestas cuando quieras."
            : "Antes de arrancar, el profe necesita conocerte un poco para armar tu plan a medida."}
        </p>
      </header>

      <CuestionarioForm perfil={perfil} />
    </main>
  );
}
