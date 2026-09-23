import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, History } from "lucide-react";
import { getAlumnoActual } from "@/lib/alumnos";
import { obtenerUltimoResultadoAntropometria } from "@/lib/antropometria";
import { getCalendarioActividad } from "@/lib/rutinas";
import { listarFotosProgreso } from "@/lib/fotos-progreso-server";
import { fechaISO, hoyArgentina } from "@/lib/fecha";
import { CalendarioActividad } from "./CalendarioActividad";
import { UltimaAntropometria } from "./UltimaAntropometria";
import { FotosProgreso } from "./FotosProgreso";

export default async function HistorialPage() {
  const alumno = await getAlumnoActual();
  if (!alumno || !alumno.activo) redirect("/entrenamientos");

  const [calendario, ultimaAntropometria, fotosProgreso] = await Promise.all([
    getCalendarioActividad(alumno.id),
    obtenerUltimoResultadoAntropometria(alumno.id),
    listarFotosProgreso(alumno.id),
  ]);

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-6 px-4 py-8 sm:py-12 lg:max-w-2xl">
      <header className="flex flex-col gap-2 items-center text-center lg:items-start lg:text-left">
        <Link
          href="/entrenamientos"
          className="flex w-fit items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:text-celeste-light"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Volver
        </Link>
        <h1 className="flex items-center justify-center gap-2 font-display text-4xl uppercase leading-[0.95] tracking-tight text-ink sm:text-5xl lg:justify-start">
          <History className="h-8 w-8 text-celeste-light" />
          Historial
        </h1>
        <p className="text-body">Revisá tu actividad, tu última antropometría y tus fotos de progreso.</p>
      </header>

      <CalendarioActividad hoyISO={calendario.hoyISO} dias={calendario.dias} />
      <UltimaAntropometria resultado={ultimaAntropometria} />
      <FotosProgreso fotosIniciales={fotosProgreso} hoy={fechaISO(hoyArgentina())} />
    </main>
  );
}
