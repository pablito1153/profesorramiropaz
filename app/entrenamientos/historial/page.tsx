import { redirect } from "next/navigation";
import { History } from "lucide-react";
import { getAlumnoActual } from "@/lib/alumnos";
import { obtenerUltimoResultadoAntropometria } from "@/lib/antropometria";
import { getHistorialEjercicios, getPeriodosArchivadosAlumno } from "@/lib/rutinas";
import { obtenerUltimaMedicionImc } from "@/lib/nutricion-imc";
import { marcasPorEjercicio } from "@/lib/progreso";
import { fotosProgresoCompartidas, listarFotosProgreso } from "@/lib/fotos-progreso-server";
import { fechaISO, hoyArgentina } from "@/lib/fecha";
import {
  listarActividadesAlumno,
  listarActividadesFijasAlumno,
  listarSesionesRecientes,
} from "@/lib/actividades-extra-server";
import { resumenSemana } from "@/lib/resumen-semanal";
import { ActividadHistorial } from "./ActividadHistorial";
import { EstaSemana } from "./EstaSemana";
import { UltimaAntropometria } from "./UltimaAntropometria";
import { FotosProgreso } from "./FotosProgreso";
import { MisRecords } from "./MisRecords";
import { PeriodosAnteriores } from "./PeriodosAnteriores";
import { UltimoImc } from "./UltimoImc";

export default async function HistorialPage() {
  const alumno = await getAlumnoActual();
  if (!alumno || !alumno.activo) redirect("/entrenamientos");

  const hoyISO = fechaISO(hoyArgentina());

  // Paciente de antropometría: sin rutina, los récords y el calendario quedarían vacíos.
  if (alumno.soloAntropometria) {
    const [ultimaAntropometria, ultimoImc, fotosProgreso, compartidas] = await Promise.all([
      obtenerUltimoResultadoAntropometria(alumno.id),
      obtenerUltimaMedicionImc(),
      listarFotosProgreso(alumno.id),
      fotosProgresoCompartidas(alumno.id),
    ]);
    return (
      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-6 px-4 py-8 sm:py-12 lg:max-w-2xl">
        <EncabezadoHistorial bajada="Tu antropometría y cómo viene cambiando tu cuerpo." />
        <UltimaAntropometria resultado={ultimaAntropometria} />
        <UltimoImc medicion={ultimoImc} />
        <FotosProgreso fotosIniciales={fotosProgreso} compartidasInicial={compartidas} hoy={hoyISO} />
      </main>
    );
  }

  // Rutinas y actividades extra de todo el historial, una lectura cada una:
  // de ahí salen "Esta semana", el calendario (se navega hasta el primer
  // registro) y las últimas actividades. Leer las actividades anota antes los
  // días que llegaron de las actividades fijas.
  const [ultimaAntropometria, fotosProgreso, compartidas, historial, periodos, ultimoImc, actividades, sesiones, fijas] =
    await Promise.all([
      obtenerUltimoResultadoAntropometria(alumno.id),
      listarFotosProgreso(alumno.id),
      fotosProgresoCompartidas(alumno.id),
      getHistorialEjercicios(alumno.id),
      getPeriodosArchivadosAlumno(alumno.id),
      obtenerUltimaMedicionImc(),
      listarActividadesAlumno(null),
      listarSesionesRecientes(alumno.id, null, false),
      listarActividadesFijasAlumno(),
    ]);

  const resumen = resumenSemana({ fechasSesiones: sesiones.map((s) => s.fecha), actividades }, hoyISO);

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-6 px-4 py-8 sm:py-12 lg:max-w-2xl">
      <EncabezadoHistorial bajada="Tu actividad, tus récords y cómo viene cambiando tu cuerpo." />

      <EstaSemana resumen={resumen} fijas={fijas} hoyISO={hoyISO} />
      <ActividadHistorial sesiones={sesiones} actividades={actividades} hoyISO={hoyISO} />
      <UltimoImc medicion={ultimoImc} />
      <FotosProgreso fotosIniciales={fotosProgreso} compartidasInicial={compartidas} hoy={hoyISO} />
      <MisRecords marcas={marcasPorEjercicio(historial)} />
      <UltimaAntropometria resultado={ultimaAntropometria} />
      <PeriodosAnteriores periodos={periodos} />
    </main>
  );
}

function EncabezadoHistorial({ bajada }: { bajada: string }) {
  return (
    <header className="flex flex-col gap-2 items-center text-center lg:items-start lg:text-left">
      <h1 className="flex items-center justify-center gap-2 font-display text-4xl uppercase leading-[0.95] tracking-tight text-ink sm:text-5xl lg:justify-start">
        <History className="h-8 w-8 text-celeste-light" />
        Historial
      </h1>
      <p className="text-body">{bajada}</p>
    </header>
  );
}
