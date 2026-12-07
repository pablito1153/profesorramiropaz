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
  obtenerUltimoUsoEjerciciosAlumno,
  obtenerHistorialEjerciciosAlumno,
  obtenerPeriodoDelDia,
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
import { marcaDeTiempo } from "./guardados-recientes";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default async function AdminAlumnoDetallePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ dia?: string | string[] }>;
}) {
  // Antes de cualquier lectura: lo guardado desde el constructor después de
  // esta hora puede no estar en lo que se lee acá (ver guardados-recientes.ts).
  const generadoEn = marcaDeTiempo();
  const admin = await getAdminActual();
  if (!admin) redirect("/admin/login");

  const [{ id }, { dia }] = await Promise.all([params, searchParams]);
  // `?dia=` abre directo ese día (lo usa la campana de notificaciones), en el
  // período donde esté. Uno que no existe o es de otro alumno se ignora.
  const diaPedidoId = typeof dia === "string" && UUID.test(dia) ? dia : null;
  const [alumno, diaPedido] = await Promise.all([
    obtenerAlumnoPorId(id),
    diaPedidoId ? obtenerPeriodoDelDia(id, diaPedidoId) : Promise.resolve(null),
  ]);
  if (!alumno) redirect("/admin/entrenamientos/alumnos");
  const periodoInicialId = diaPedido?.periodoArchivadoId ?? null;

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
    ultimoUso,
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
    listarDiasAlumno(id, periodoInicialId),
    listarSemanasAlumno(id),
    listarPeriodosArchivados(id),
    listarFotosProgresoParaProfe(id),
    ultimoMontoAlumno(id),
    listarAdmins(),
    listarActividadesParaProfe(id, hace30),
    listarSesionesRecientes(id, hace30, true),
    listarActividadesFijasParaProfe(id),
    obtenerUltimoUsoEjerciciosAlumno(id),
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
        // Otra notificación del mismo alumno cambia solo `?dia=`: la clave
        // vuelve a montar el detalle para que arranque en ese día.
        key={diaPedido ? diaPedidoId : "inicio"}
        alumnoInicial={alumno}
        catalogo={catalogo}
        recientes={recientes}
        masUtilizados={masUtilizados}
        entrenados={entrenados}
        usoEjercicios={{ ultimoUso, hoyISO }}
        plantillas={plantillas}
        plantillasDia={plantillasDia}
        rutina={rutina}
        generadoEn={generadoEn}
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
        diaInicialId={diaPedido ? diaPedidoId : null}
        periodoInicialId={periodoInicialId}
        adminId={admin.id}
      />
    </main>
  );
}
