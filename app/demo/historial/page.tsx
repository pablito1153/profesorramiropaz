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

      {/* Una columna en el celular (en este orden) y dos en compu. */}
      <div className="flex flex-col gap-8 lg:grid lg:grid-cols-2 lg:items-start lg:gap-10">
        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-10">
          <div className="order-1"><EstaSemana resumen={resumenSemana({ fechasSesiones, actividades }, hoy)} fijas={[]} hoyISO={hoy} /></div>
          <div className="order-2"><MisRecords marcas={marcasDemo(hoy)} /></div>
          <div className="order-5 empty:hidden"><FotosProgreso fotosIniciales={[]} compartidasInicial hoy={hoy} /></div>
        </div>
        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-10">
          <div className="order-3 flex flex-col gap-8 lg:gap-10"><ActividadHistorial sesiones={sesiones} actividades={actividades} hoyISO={hoy} /></div>
          <div className="order-4"><UltimoImc medicion={{ id: "imc-demo", pesoKg: 63.4, alturaCm: 167, fecha: mover(hoy, -6), creadoEn: `${mover(hoy, -6)}T12:00:00Z` }} /></div>
        </div>
      </div>
    </>
  );
}
