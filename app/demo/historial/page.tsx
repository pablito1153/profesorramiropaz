import { ActividadHistorial } from "@/app/entrenamientos/historial/ActividadHistorial";
import { EstaSemana } from "@/app/entrenamientos/historial/EstaSemana";
import { FotosProgreso } from "@/app/entrenamientos/historial/FotosProgreso";
import { MisRecords } from "@/app/entrenamientos/historial/MisRecords";
import { UltimoImc } from "@/app/entrenamientos/historial/UltimoImc";
import { PortadaHistorial } from "@/components/ritmo/PortadaHistorial";
import { rachaSemanal } from "@/lib/racha";
import { resumenSemana } from "@/lib/resumen-semanal";
import { META_DEMO, historialDemo, hoyDemo, marcasDemo, mover } from "../datos";

export default function HistorialDemo() {
  const hoy = hoyDemo();
  const mes = hoy.slice(0, 7);
  const { sesiones, actividades } = historialDemo(hoy);
  const fechasSesiones = sesiones.map((s) => s.fecha);
  return (
    <>
      <PortadaHistorial
        {...rachaSemanal(fechasSesiones, META_DEMO, hoy)}
        meta={META_DEMO}
        entrenosDelMes={fechasSesiones.filter((f) => f.startsWith(mes)).length}
        minutosExtraDelMes={actividades.filter((a) => a.fecha.startsWith(mes)).reduce((total, a) => total + a.duracionMinutos, 0)}
      />
      <MisRecords marcas={marcasDemo(hoy)} />
      <EstaSemana resumen={resumenSemana({ fechasSesiones, actividades }, hoy)} fijas={[]} hoyISO={hoy} />
      <ActividadHistorial sesiones={sesiones} actividades={actividades} hoyISO={hoy} />
      <UltimoImc medicion={{ id: "imc-demo", pesoKg: 63.4, alturaCm: 167, fecha: mover(hoy, -6), creadoEn: `${mover(hoy, -6)}T12:00:00Z` }} />
      <FotosProgreso fotosIniciales={[]} compartidasInicial hoy={hoy} />
    </>
  );
}
