import { redirect } from "next/navigation";
import { getAdminActual, listarAdmins } from "@/lib/admin-auth";
import { ultimoMontoAlumno } from "@/lib/finanzas";
import {
  listarDiasAlumno,
  listarEjercicios,
  listarEjerciciosEntrenadosAlumno,
  listarEjerciciosMasUtilizados,
  listarEjerciciosRecientes,
  listarSemanasAlumno,
  obtenerAlumnoPorId,
  obtenerHistorialEjerciciosAlumno,
  obtenerRutinaAlumno,
  obtenerSesionesAlumno,
} from "@/lib/rutina-admin";
import { listarPeriodosArchivados } from "@/lib/periodos";
import { listarPlantillas } from "@/lib/plantillas-admin";
import { listarPlantillasDia } from "@/lib/plantillas-dia-admin";
import { getPerfilAlumnoAdmin } from "@/lib/perfil-alumno";
import { listarResultadosAntropometria } from "@/lib/antropometria";
import { listarFotosProgresoParaProfe } from "@/lib/fotos-progreso-server";
import {
  listarActividadesFijasParaProfe,
  listarActividadesParaProfe,
  listarSesionesRecientes,
} from "@/lib/actividades-extra-server";
import { fechaISO, hoyArgentina } from "@/lib/fecha";
import { resumenSemana } from "@/lib/resumen-semanal";
import { AlumnoDetalle } from "./AlumnoDetalle";

export default async function AdminAlumnoDetallePage({ params }: { params: Promise<{ id: string }> }) {
  const admin = await getAdminActual();
  if (!admin) redirect("/admin/login");

  const { id } = await params;
  const alumno = await obtenerAlumnoPorId(id);
  if (!alumno) redirect("/admin/entrenamientos/alumnos");

  // Actividad extra de los últimos 30 días (la declara el alumno; acá sólo se ve).
  const hoy = hoyArgentina();
  const hoyISO = fechaISO(hoy);
  const hace30 = fechaISO(new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - 29));

  // Todo lo que necesita el constructor se carga acá, en el servidor, y baja
  // como props. El cliente no vuelve a pedir nada: filtra y arma sobre estos
  // mismos datos, y sólo hace una petición al confirmar los cambios.
  const [
    catalogo,
    recientes,
    masUtilizados,
    entrenados,
    plantillas,
    plantillasDia,
    rutina,
    sesiones,
    historial,
    perfil,
    resultadosAntropometria,
    dias,
    semanas,
    periodosArchivados,
    fotosProgreso,
    ultimaCuota,
    admins,
    actividadesExtra,
    sesionesRecientes,
    actividadesFijas,
  ] = await Promise.all([
    listarEjercicios(),
    listarEjerciciosRecientes(),
    listarEjerciciosMasUtilizados(),
    listarEjerciciosEntrenadosAlumno(id),
    listarPlantillas(),
    listarPlantillasDia(),
    obtenerRutinaAlumno(id),
    obtenerSesionesAlumno(id),
    obtenerHistorialEjerciciosAlumno(id),
    getPerfilAlumnoAdmin(id),
    listarResultadosAntropometria(id),
    listarDiasAlumno(id),
    listarSemanasAlumno(id),
    listarPeriodosArchivados(id),
    listarFotosProgresoParaProfe(id),
    ultimoMontoAlumno(id),
    listarAdmins(),
    listarActividadesParaProfe(id, hace30),
    listarSesionesRecientes(id, hace30, true),
    listarActividadesFijasParaProfe(id),
  ]);

  const actividadExtra = {
    hoyISO,
    actividades: actividadesExtra,
    fijas: actividadesFijas,
    resumen: resumenSemana(
      { fechasSesiones: sesionesRecientes.map((s) => s.fecha), actividades: actividadesExtra },
      hoyISO,
    ),
  };

  return (
    <main className="flex w-full flex-1 flex-col">
      <AlumnoDetalle
        alumnoInicial={alumno}
        catalogo={catalogo}
        recientes={recientes}
        masUtilizados={masUtilizados}
        entrenados={entrenados}
        plantillas={plantillas}
        plantillasDia={plantillasDia}
        rutina={rutina}
        sesiones={sesiones}
        historial={historial}
        perfil={perfil}
        resultadosAntropometriaInicial={resultadosAntropometria}
        fotosProgreso={fotosProgreso}
        dias={dias}
        semanas={semanas}
        periodosArchivados={periodosArchivados}
        montoSugerido={ultimaCuota.ok ? ultimaCuota.data : null}
        admins={admins}
        actividadExtra={actividadExtra}
      />
    </main>
  );
}
