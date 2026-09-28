import { redirect } from "next/navigation";
import { History } from "lucide-react";
import { getAlumnoActual } from "@/lib/alumnos";
import { obtenerUltimoResultadoAntropometria } from "@/lib/antropometria";
import { getCalendarioActividad, getHistorialEjercicios, getPeriodosArchivadosAlumno } from "@/lib/rutinas";
import { obtenerUltimaMedicionImc } from "@/lib/nutricion-imc";
import { marcasPorEjercicio } from "@/lib/progreso";
import { fotosProgresoCompartidas, listarFotosProgreso } from "@/lib/fotos-progreso-server";
import { fechaISO, hoyArgentina } from "@/lib/fecha";
import { listarActividadesAlumno, listarSesionesRecientes } from "@/lib/actividades-extra-server";
import { mezclarPorDia, resumenSemana } from "@/lib/resumen-semanal";
import { ActividadReciente } from "./ActividadReciente";
import { CalendarioActividad } from "./CalendarioActividad";
import { EstaSemana } from "./EstaSemana";
import { UltimaAntropometria } from "./UltimaAntropometria";
import { FotosProgreso } from "./FotosProgreso";
import { MisRecords } from "./MisRecords";
import { PeriodosAnteriores } from "./PeriodosAnteriores";
import { UltimoImc } from "./UltimoImc";

export default async function HistorialPage() {
  const alumno = await getAlumnoActual();
  if (!alumno || !alumno.activo) redirect("/entrenamientos");

  // Actividad extra: desde el primer día que muestra el calendario (3 meses),
  // para sus puntitos; la lista y el resumen usan los últimos 30 días.
  const hoy = hoyArgentina();
  const hoyISO = fechaISO(hoy);
  const desdeCalendario = fechaISO(new Date(hoy.getFullYear(), hoy.getMonth() - 2, 1));
  const hace30 = fechaISO(new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - 29));

  const [
    calendario,
    ultimaAntropometria,
    fotosProgreso,
    compartidas,
    historial,
    periodos,
    ultimoImc,
    actividades,
    sesionesRecientes,
  ] = await Promise.all([
    getCalendarioActividad(alumno.id),
    obtenerUltimoResultadoAntropometria(alumno.id),
    listarFotosProgreso(alumno.id),
    fotosProgresoCompartidas(alumno.id),
    getHistorialEjercicios(alumno.id),
    getPeriodosArchivadosAlumno(alumno.id),
    obtenerUltimaMedicionImc(),
    listarActividadesAlumno(desdeCalendario),
    listarSesionesRecientes(alumno.id, hace30, false),
  ]);

  const actividadesRecientes = actividades.filter((a) => a.fecha >= hace30);
  const resumen = resumenSemana(
    { fechasSesiones: sesionesRecientes.map((s) => s.fecha), actividades: actividadesRecientes },
    hoyISO,
  );

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-6 px-4 py-8 sm:py-12 lg:max-w-2xl">
      <header className="flex flex-col gap-2 items-center text-center lg:items-start lg:text-left">
        <h1 className="flex items-center justify-center gap-2 font-display text-4xl uppercase leading-[0.95] tracking-tight text-ink sm:text-5xl lg:justify-start">
          <History className="h-8 w-8 text-celeste-light" />
          Historial
        </h1>
        <p className="text-body">Tu actividad, tus récords y cómo viene cambiando tu cuerpo.</p>
      </header>

      <EstaSemana resumen={resumen} hoyISO={hoyISO} />
      <CalendarioActividad
        hoyISO={calendario.hoyISO}
        dias={calendario.dias}
        fechasExtra={[...new Set(actividades.map((a) => a.fecha))]}
      />
      <ActividadReciente dias={mezclarPorDia(sesionesRecientes, actividadesRecientes)} hoyISO={hoyISO} />
      <UltimoImc medicion={ultimoImc} />
      <FotosProgreso fotosIniciales={fotosProgreso} compartidasInicial={compartidas} hoy={hoyISO} />
      <MisRecords marcas={marcasPorEjercicio(historial)} />
      <UltimaAntropometria resultado={ultimaAntropometria} />
      <PeriodosAnteriores periodos={periodos} />
    </main>
  );
}
