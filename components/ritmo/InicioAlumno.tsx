"use client";

import Link from "next/link";
import { Lock, Play } from "lucide-react";
import { primerNombre } from "@/lib/inicio";
import { diaLargo, fechaCorta } from "@/lib/fecha";
import { diaQueToca, ordenDelDia } from "@/lib/dia-que-toca";
import { fraseDelDia } from "@/lib/frases-dia";
import { ejercicioDelDia, type Ejercicio } from "@/lib/personaje";
import type { PlanAlumno } from "@/lib/rutinas";
import { Portada } from "./Portada";
import { SobreProfe } from "./SobreProfe";
import { ContenidoDia, ResumenSesion, TIRA_DIAS, TarjetaRami, TituloDia, claseDia, contarEjercicios } from "./Sesion";
import { useRutasAlumno } from "./rutas";

const ENLACE_CTA =
  "corte flex min-h-16 items-center justify-center gap-3 whitespace-nowrap px-4 font-display text-[1.6rem] min-[380px]:text-[1.75rem] sm:px-8 sm:text-3xl uppercase leading-none text-ink outline-none";

/** El Inicio del alumno: qué le toca, lo que le dejó dicho el profe y un botón para empezar. */
export function InicioAlumno({
  nombre,
  plan,
  periodoFin,
  hoyISO,
  ejercicio,
}: {
  nombre: string;
  plan: PlanAlumno;
  periodoFin: string | null;
  hoyISO: string;
  /** Lo que hace el personaje de la portada; si no se pide uno, sale solo. */
  ejercicio?: Ejercicio;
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
        <Portada toma="movilidad">
          {saludo}
          <h1 className="relative mt-44 font-display text-6xl uppercase leading-[0.9] lg:mt-14 lg:max-w-[46%] lg:text-7xl">{titulo}</h1>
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

  const { semana, dia } = toca;
  const orden = ordenDelDia(plan.semanas, dia.id);
  const total = contarEjercicios(dia.bloques);
  return (
    <>
      <Portada personaje={ejercicio ?? ejercicioDelDia(hoyISO, orden)} className="lg:min-h-[34rem]">
        {saludo}
        <div className="pointer-events-none relative mt-[var(--alto-personaje)] *:pointer-events-auto lg:mt-24">
          <TituloDia dia={dia} numeroSemana={semana.numeroSemana} frase={fraseDelDia(hoyISO, orden)}>
            {total > 0 ? (
              <>
                <p className="text-base text-ink/90">
                  Te toca hoy: {total} {total === 1 ? "ejercicio" : "ejercicios"}.
                </p>
                <Link href={`${enlaceDia(dia.id)}&empezar=1`} className={`${ENLACE_CTA} mt-3 lg:self-start`}>
                  <Play className="h-6 w-6 fill-current" />
                  Empezar entrenamiento
                </Link>
              </>
            ) : (
              <p className="text-base text-ink/90">El profe todavía no cargó los ejercicios de este día.</p>
            )}
          </TituloDia>
        </div>
      </Portada>

      <nav aria-label={`Días de la semana ${semana.numeroSemana}`} className={TIRA_DIAS}>
        {semana.dias.map((d) => (
          <Link key={d.id} href={enlaceDia(d.id)} prefetch={false} className={claseDia(d.id === dia.id)}>
            <ContenidoDia dia={d} elegido={d.id === dia.id} teToca={d.id === dia.id} />
          </Link>
        ))}
      </nav>

      {dia.mensajePrevio && <TarjetaRami titulo="Antes de empezar">{dia.mensajePrevio}</TarjetaRami>}

      {total > 0 && (
        <section className="mt-2 flex flex-col gap-6">
          <h2 className="font-display text-4xl uppercase leading-none text-ink lg:text-5xl">Lo que vas a hacer</h2>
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
