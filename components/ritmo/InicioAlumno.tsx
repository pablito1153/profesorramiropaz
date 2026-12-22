"use client";

import Link from "next/link";
import { Lock, Play } from "lucide-react";
import { primerNombre } from "@/lib/inicio";
import { diaLargo, fechaCorta } from "@/lib/fecha";
import { diaQueToca } from "@/lib/dia-que-toca";
import type { PlanAlumno } from "@/lib/rutinas";
import { Portada } from "./Portada";
import { SobreProfe } from "./SobreProfe";
import { ContenidoDia, DiaGigante, ListaBloques, TarjetaRami, claseDia } from "./Sesion";
import { useRutasAlumno } from "./rutas";

const ENLACE_CTA =
  "corte mx-2 flex min-h-16 items-center justify-center gap-3 font-display text-3xl uppercase leading-none text-ink outline-none";

/** El Inicio del alumno: qué le toca, lo que le dejó dicho el profe y un botón para empezar. */
export function InicioAlumno({
  nombre,
  plan,
  periodoFin,
  hoyISO,
}: {
  nombre: string;
  plan: PlanAlumno;
  periodoFin: string | null;
  hoyISO: string;
}) {
  const { rutas } = useRutasAlumno();
  const vencido = periodoFin !== null && periodoFin < hoyISO;
  const hayDias = plan.semanas.some((s) => s.dias.length > 0);
  const toca = vencido || plan.requierePeriodoInicio ? null : diaQueToca(plan.semanas);
  const enlaceDia = (id: string) => `${rutas.entrenar}?dia=${id}`;

  const saludo = (
    <div className="relative flex items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <span
          aria-hidden="true"
          className="h-9 w-10 shrink-0 bg-white"
          style={{ mask: "url(/logorptransparente.webp) center / contain no-repeat" }}
        />
        <div className="min-w-0 border-l border-white/40 pl-3">
          <p className="truncate text-lg font-bold leading-tight">Hola, {primerNombre(nombre)}</p>
          <p className="text-xs first-letter:uppercase">{diaLargo(hoyISO)}</p>
        </div>
      </div>
      <SobreProfe />
    </div>
  );

  if (!toca) {
    const [titulo, texto] = vencido
      ? ["Período terminado", `Tu período terminó el ${fechaCorta(periodoFin)}. Hablá con el profe para renovarlo.`]
      : plan.requierePeriodoInicio
        ? ["Ya casi", "Tu profe todavía no definió la fecha de inicio de tu ciclo."]
        : hayDias
          ? ["¡Completaste todo!", "Terminaste todos los días de este período. Muy bien."]
          : ["Sin rutina todavía", "Todavía no hay ningún plan cargado. Hablá con el profe."];
    return (
      <>
        <Portada>
          {saludo}
          <h1 className="relative mt-10 font-display text-6xl uppercase leading-[0.9] tracking-tight">{titulo}</h1>
        </Portada>
        <p className="flex items-start gap-3 text-body">
          {!hayDias || vencido ? <Lock className="mt-0.5 h-5 w-5 shrink-0 text-blue-light" /> : null}
          {texto}
        </p>
        <Link href={vencido || !hayDias ? rutas.comidas : rutas.historial} className={ENLACE_CTA}>
          {vencido || !hayDias ? "Ver tus comidas" : "Ver tu historial"}
        </Link>
      </>
    );
  }

  const { semana, dia } = toca;
  const conEjercicios = dia.bloques.some((b) => b.ejercicios.length > 0);
  return (
    <>
      <Portada>
        {saludo}
        <DiaGigante ceja={`Te toca · Semana ${semana.numeroSemana}`} dia={dia} />
      </Portada>

      <nav aria-label={`Días de la semana ${semana.numeroSemana}`} className="relative -mt-20 flex gap-2 px-1.5">
        {semana.dias.map((d) => (
          <Link key={d.id} href={enlaceDia(d.id)} prefetch={false} className={claseDia({ hecho: Boolean(d.sesion), elegido: d.id === dia.id })}>
            <ContenidoDia dia={d} elegido={d.id === dia.id} teToca={d.id === dia.id} />
          </Link>
        ))}
      </nav>

      {dia.mensajePrevio && <TarjetaRami titulo="Rami · Antes de empezar">{dia.mensajePrevio}</TarjetaRami>}

      {conEjercicios ? (
        <>
          <ListaBloques
            bloques={dia.bloques}
            fila={(bloque, contenido, clase) => (
              <Link href={`${enlaceDia(dia.id)}&bloque=${bloque.id}`} prefetch={false} className={clase}>
                {contenido}
              </Link>
            )}
          />
          <Link href={`${enlaceDia(dia.id)}&empezar=1`} className={ENLACE_CTA}>
            <Play className="h-6 w-6" />
            Empezar entrenamiento
          </Link>
        </>
      ) : (
        <p className="text-body">El profe todavía no cargó los ejercicios de este día.</p>
      )}
    </>
  );
}
