import { redirect } from "next/navigation";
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
import { rachaSemanal } from "@/lib/racha";
import { PortadaHistorial } from "@/components/ritmo/PortadaHistorial";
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

  const meta = alumno.entrenamientosPorSemana;
  const mes = hoyISO.slice(0, 7);

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-6 px-4 pb-8 lg:max-w-2xl">
      <PortadaHistorial
        {...rachaSemanal(sesiones.map((s) => s.fecha), meta, hoyISO)}
        meta={meta}
        entrenosDelMes={sesiones.filter((s) => s.fecha.startsWith(mes)).length}
        minutosExtraDelMes={actividades.filter((a) => a.fecha.startsWith(mes)).reduce((total, a) => total + a.duracionMinutos, 0)}
      />

      <MisRecords marcas={marcasPorEjercicio(historial)} />
      <EstaSemana resumen={resumen} fijas={fijas} hoyISO={hoyISO} />
      <ActividadHistorial sesiones={sesiones} actividades={actividades} hoyISO={hoyISO} />
      <UltimoImc medicion={ultimoImc} />
      <FotosProgreso fotosIniciales={fotosProgreso} compartidasInicial={compartidas} hoy={hoyISO} />
      <UltimaAntropometria resultado={ultimaAntropometria} />
      <PeriodosAnteriores periodos={periodos} />
    </main>
  );
}
