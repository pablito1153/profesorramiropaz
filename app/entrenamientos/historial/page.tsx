import { redirect } from "next/navigation";
import { History } from "lucide-react";
import { getAlumnoActual } from "@/lib/alumnos";
import { obtenerUltimoResultadoAntropometria } from "@/lib/antropometria";
import { getCalendarioActividad, getHistorialEjercicios, getPeriodosArchivadosAlumno } from "@/lib/rutinas";
import { obtenerUltimaMedicionImc } from "@/lib/nutricion-imc";
import { marcasPorEjercicio } from "@/lib/progreso";
import { fotosProgresoCompartidas, listarFotosProgreso } from "@/lib/fotos-progreso-server";
import { fechaISO, hoyArgentina } from "@/lib/fecha";
import { CalendarioActividad } from "./CalendarioActividad";
import { UltimaAntropometria } from "./UltimaAntropometria";
import { FotosProgreso } from "./FotosProgreso";
import { MisRecords } from "./MisRecords";
import { PeriodosAnteriores } from "./PeriodosAnteriores";
import { UltimoImc } from "./UltimoImc";

export default async function HistorialPage() {
  const alumno = await getAlumnoActual();
  if (!alumno || !alumno.activo) redirect("/entrenamientos");

  const [calendario, ultimaAntropometria, fotosProgreso, compartidas, historial, periodos, ultimoImc] = await Promise.all([
    getCalendarioActividad(alumno.id),
    obtenerUltimoResultadoAntropometria(alumno.id),
    listarFotosProgreso(alumno.id),
    fotosProgresoCompartidas(alumno.id),
    getHistorialEjercicios(alumno.id),
    getPeriodosArchivadosAlumno(alumno.id),
    obtenerUltimaMedicionImc(),
  ]);

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-6 px-4 py-8 sm:py-12 lg:max-w-2xl">
      <header className="flex flex-col gap-2 items-center text-center lg:items-start lg:text-left">
        <h1 className="flex items-center justify-center gap-2 font-display text-4xl uppercase leading-[0.95] tracking-tight text-ink sm:text-5xl lg:justify-start">
          <History className="h-8 w-8 text-celeste-light" />
          Historial
        </h1>
        <p className="text-body">Tu actividad, tus récords y cómo viene cambiando tu cuerpo.</p>
      </header>

      <CalendarioActividad hoyISO={calendario.hoyISO} dias={calendario.dias} />
      <MisRecords marcas={marcasPorEjercicio(historial)} />
      <UltimaAntropometria resultado={ultimaAntropometria} />
      <UltimoImc medicion={ultimoImc} />
      <FotosProgreso fotosIniciales={fotosProgreso} compartidasInicial={compartidas} hoy={fechaISO(hoyArgentina())} />
      <PeriodosAnteriores periodos={periodos} />
    </main>
  );
}
