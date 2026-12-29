"use client";

import { useState } from "react";
import Link from "next/link";
import { Lock, Play } from "lucide-react";
import { primerNombre } from "@/lib/inicio";
import { diaLargo, fechaCorta } from "@/lib/fecha";
import { diaQueToca, ordenDelDia } from "@/lib/dia-que-toca";
import { fraseDelDia } from "@/lib/frases-dia";
import { mensajePrevioVisible } from "@/lib/mensaje-previo";
import type { EntrenamientoDia, PlanAlumno } from "@/lib/rutinas";
import { MensajeDelDia } from "./MensajeDelDia";
import { PesasSemana } from "./PesasSemana";
import { Portada } from "./Portada";
import { SobreProfe } from "./SobreProfe";
import { ContenidoDia, ResumenSesion, TiraDias, TituloDia, claseDia, contarEjercicios } from "./Sesion";
import { useRutasAlumno } from "./rutas";

const ENLACE_CTA =
  "corte con-brillo flex min-h-16 items-center justify-center gap-3 whitespace-nowrap px-4 font-display text-[1.6rem] min-[380px]:text-[1.75rem] sm:px-8 sm:text-3xl leading-none text-ink outline-none";

/**
 * El Inicio del alumno: qué le toca, lo que le dejó dicho el profe y un botón
 * para empezar. Los otros días de la semana se miran acá mismo: a Entrenar se
 * pasa recién al empezar.
 */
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
  const [diaElegidoId, setDiaElegidoId] = useState<string | null>(null);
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
        <div className="min-w-0 border-l border-white/25 pl-3">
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
          <h1 className="relative mt-14 font-display text-6xl leading-[0.9] lg:mt-14 lg:max-w-[46%] lg:text-7xl">{titulo}</h1>
        </Portada>
        <p className="flex items-start gap-3 text-body">
          {!hayDias || vencido ? <Lock className="mt-0.5 h-5 w-5 shrink-0 text-blue-light" /> : null}
          {texto}
        </p>
        <Link href={vencido || !hayDias ? rutas.comidas : rutas.historial} className={`${ENLACE_CTA} lg:self-start`}>
          {vencido || !hayDias ? "Ver tus comidas" : "Ver tu historial"}
        </Link>
      </>
    );
  }

  const { semana } = toca;
  const dia = semana.dias.find((d) => d.id === diaElegidoId) ?? toca.dia;
  const hecho = Boolean(dia.sesion);
  const mensaje = mensajePrevioVisible(dia.mensajePrevio, hecho);
  const total = contarEjercicios(dia.bloques);
  const hechos = semana.dias.filter((d) => d.sesion).length;
  return (
    <>
      <Portada fondo={<PesasSemana hechos={hechos} total={semana.dias.length} />} className="modelo-inicio lg:min-h-[30rem]">
        {saludo}
        {/* Los títulos de toda la semana ocupan el mismo lugar y se ve uno: la altura es la del más largo y, al cambiar de día, los botones no se mueven. */}
        <div className="pointer-events-none relative mt-[calc(var(--alto-modelo)+0.5rem)] grid grid-cols-1 items-end lg:mt-20">
          {semana.dias.map((d) => (
            <div key={d.id} className={`col-start-1 row-start-1 min-w-0 *:pointer-events-auto ${d.id === dia.id ? "" : "invisible"}`}>
              <TituloDia dia={d} numeroSemana={semana.numeroSemana} frase={fraseDelDia(hoyISO, ordenDelDia(plan.semanas, d.id))}>
                <Empezar dia={d} teToca={d.id === toca.dia.id} enlace={enlaceDia(d.id)} />
              </TituloDia>
            </div>
          ))}
        </div>
      </Portada>

      <TiraDias>
        {semana.dias.map((d) => (
          <button
            key={d.id}
            type="button"
            onClick={() => setDiaElegidoId(d.id)}
            aria-pressed={d.id === dia.id}
            className={claseDia(d.id === dia.id)}
          >
            <ContenidoDia dia={d} elegido={d.id === dia.id} teToca={d.id === toca.dia.id} />
          </button>
        ))}
      </TiraDias>

      {mensaje && <MensajeDelDia key={dia.id}>{mensaje}</MensajeDelDia>}

      {total > 0 && (
        <section className="mt-2 flex flex-col gap-6">
          <h2 className="font-display text-4xl leading-none text-ink lg:text-5xl">{hecho ? "Los ejercicios de ese día" : "Lo que vas a hacer"}</h2>
          <ResumenSesion
            bloques={dia.bloques}
            fila={(bloque, contenido, clase) => (
              <Link href={`${enlaceDia(dia.id)}&bloque=${bloque.id}`} prefetch={false} className={clase}>
                {contenido}
              </Link>
            )}
          />
        </section>
      )}
    </>
  );
}

/** Cuántos ejercicios tiene el día y el botón que lleva a Entrenar. */
function Empezar({ dia, teToca, enlace }: { dia: EntrenamientoDia; teToca: boolean; enlace: string }) {
  const total = contarEjercicios(dia.bloques);
  const hecho = Boolean(dia.sesion);
  if (total === 0) return <p className="text-base text-ink/90">El profe todavía no cargó los ejercicios de este día.</p>;
  return (
    <>
      <p className="text-base text-ink/90">
        {hecho ? "Ya lo hiciste" : teToca ? "Te toca hoy" : "Por hacer"}: {total} {total === 1 ? "ejercicio" : "ejercicios"}.
      </p>
      {/* Sólo se adelanta la carga del que le toca: están los de toda la semana. */}
      <Link
        href={hecho ? enlace : `${enlace}&empezar=1`}
        prefetch={teToca ? undefined : false}
        className={`${ENLACE_CTA} mt-3 lg:self-start`}
      >
        {!hecho && <Play className="h-5 w-5 fill-current" />}
        {hecho ? "Ver lo que hiciste" : "Empezar entrenamiento"}
      </Link>
    </>
  );
}
