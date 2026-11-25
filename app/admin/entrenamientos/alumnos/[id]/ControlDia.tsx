"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronDown, CircleHelp, MessageCircleHeart, Moon, Repeat, Smartphone, Trophy } from "lucide-react";
import type { BloquePlanificado, SesionRegistrada } from "@/lib/rutinas";
import { DESCRIPCION_RPE, colorTinteRpe } from "@/lib/rpe";
import { agruparPorSerie } from "@/lib/drop-set";
import { formatearRepeticiones, formatearValorRegistrado } from "@/lib/repeticiones";
import { CaraRpe } from "@/components/CaraRpe";
import { IconoBloque } from "@/components/IconoBloque";
import { ModalDemoEjercicio, type DemoEjercicio } from "../../constructor/ModalDemoEjercicio";
import { ModalVistaPreviaDia } from "../../constructor/ModalVistaPreviaDia";
import {
  BotonGuardarBloqueComoPlantilla,
  BotonGuardarDiaComoPlantilla,
} from "../../constructor/BotonesGuardarPlantilla";
import type { Ejercicio } from "../../constructor/tipos";
import type { DiaAdmin } from "@/lib/rutina-admin";
import { esCronometrada, etiquetaBloque, normalizarConfig, prescripcion } from "@/lib/bloques-cronometrados";
import { ResultadoBloqueCronometrado } from "@/components/ResultadoBloqueCronometrado";
import { ResumenDia } from "@/components/ResumenDia";
import { ProveedorMensajesDia } from "@/components/conversacion/MensajesDelDia";
import { RespuestaPorEjercicio } from "@/components/conversacion/RespuestaPorEjercicio";
import { MensajePrevioDia } from "./MensajePrevioDia";
import { agruparEnCorridas, nombreDeGrupo } from "@/lib/agrupamiento";

/**
 * Vista de solo lectura para un día puntual: lo planificado contra lo que
 * el alumno efectivamente cargó desde su propia app (peso/reps por serie,
 * RPE, comentario por ejercicio, y cómo se sintió ese día). Es el modo por
 * defecto del panel de admin — "control", para chequear el rendimiento sin
 * arriesgarse a tocar la rutina sin querer; el modo edición (ConstructorRutina)
 * se activa aparte.
 *
 * Los bloques arrancan abiertos (a diferencia del lado del alumno): acá el
 * objetivo principal de entrar es justamente revisar el rendimiento, así que
 * conviene verlo todo de una y poder colapsar lo que ya se revisó.
 */
export function ControlDia({
  dia,
  plan,
  sesion,
  catalogo,
  selectorDia,
  permitirCrearPlantillas = false,
  conversacion,
}: {
  dia: DiaAdmin;
  plan: BloquePlanificado[];
  sesion?: SesionRegistrada;
  catalogo: Ejercicio[];
  selectorDia?: React.ReactNode;
  /** En un período archivado la rutina sigue inmutable, pero se puede copiar a plantillas reutilizables. */
  permitirCrearPlantillas?: boolean;
  /**
   * La "Conversación con el profe" del día. Es solo entre el alumno y su
   * responsable: `responsable` es quien está mirando (se muestra la
   * conversación) o, si es otro admin, el nombre del responsable.
   */
  conversacion?: {
    alumnoId: string;
    nombreAlumno: string;
    responsable: { esElQueMira: true } | { esElQueMira: false; nombre: string | null };
  };
}) {
  const bloquesConContenido = plan.filter((b) => b.ejercicios.length > 0);
  const mediaPorEjercicio = useMemo(() => new Map(catalogo.map((e) => [e.id, e.media])), [catalogo]);
  const [demo, setDemo] = useState<DemoEjercicio>(null);
  const [vistaPreviaAbierta, setVistaPreviaAbierta] = useState(false);
  const titulo = `Semana ${dia.numeroSemana} · Día ${dia.numeroDia}${dia.nombre ? ` · ${dia.nombre}` : ""}`;

  // Nombres de cada ejercicio y bloque, para rotular los mensajes anclados.
  const nombresAncla: Record<string, string> = {};
  for (const bloque of plan) {
    nombresAncla[bloque.id] = bloque.nombre;
    for (const ej of bloque.ejercicios) nombresAncla[ej.id] = ej.nombre;
  }
  const nombreAlumno = conversacion?.nombreAlumno ?? "";

  const cuerpo = (
    <div className="flex min-w-0 flex-1 flex-col gap-3">
      {selectorDia}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="px-1 font-bold text-ink">
          Semana {dia.numeroSemana} · Día {dia.numeroDia}
          {dia.nombre && <span className="ml-2 text-blue-light">{dia.nombre}</span>}
        </h3>
        {bloquesConContenido.length > 0 && (
          <div className="flex flex-wrap items-center justify-end gap-2">
            {permitirCrearPlantillas && <BotonGuardarDiaComoPlantilla bloques={bloquesConContenido} />}
            <button
              type="button"
              onClick={() => setVistaPreviaAbierta(true)}
              title="Ver cómo le queda el día al alumno"
              className="flex items-center gap-1.5 rounded-full border border-surface-high px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:border-blue-light hover:text-blue-light"
            >
              <Smartphone className="h-3.5 w-3.5" />
              Vista previa
            </button>
          </div>
        )}
      </div>

      <ModalVistaPreviaDia
        abierto={vistaPreviaAbierta}
        titulo={titulo}
        plan={plan}
        catalogo={catalogo}
        onCerrar={() => setVistaPreviaAbierta(false)}
      />

      {/* Va con `conversacion` porque ahí llega el alumno; el mensaje es de este día y no se copia a plantillas. */}
      {conversacion && (
        <MensajePrevioDia key={dia.id} alumnoId={conversacion.alumnoId} diaId={dia.id} inicial={dia.mensajePrevio} />
      )}

      {sesion && <ResumenDia sesion={sesion} />}

      {bloquesConContenido.length === 0 ? (
        <div className="flex items-center gap-3 rounded-lg bg-surface p-5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-high text-blue-light">
            <Moon className="h-4 w-4" />
          </span>
          <p className="text-sm text-body">No hay rutina cargada para este día.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {bloquesConContenido.map((bloque) => (
            <details key={bloque.id} open className="group rounded-lg bg-surface p-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-1 py-1">
                <span className="flex items-center gap-2">
                  <IconoBloque nombre={bloque.nombre} className="h-8 w-8 shrink-0 text-blue-light group-open:hidden" />
                  <h4 className="text-xs font-bold uppercase tracking-wide text-blue-light">{bloque.nombre}</h4>
                  {esCronometrada(bloque.modalidad) && (
                    <span className="rounded-full bg-yellow-400/15 px-2 py-0.5 text-[0.65rem] font-bold uppercase tracking-wide text-yellow-400">
                      {etiquetaBloque(bloque, bloque.ejercicios)}
                    </span>
                  )}
                </span>
                <ChevronDown className="h-4 w-4 shrink-0 text-muted transition-transform group-open:rotate-180" />
              </summary>

              <div className="flex flex-col gap-2 pt-3">
                {permitirCrearPlantillas && (
                  <div className="flex justify-end">
                    <div className="flex items-center gap-1.5 text-xs text-muted">
                      Guardar bloque como plantilla
                      <BotonGuardarBloqueComoPlantilla
                        nombreSugerido={bloque.nombre}
                        ejercicios={bloque.ejercicios}
                        config={normalizarConfig(bloque)}
                      />
                    </div>
                  </div>
                )}
                {/* AMRAP/EMOM: lo planificado en una línea y, si el día se completó, el resultado. */}
                {esCronometrada(bloque.modalidad) ? (
                  <>
                    <p className="px-1 text-sm text-body">
                      {bloque.ejercicios.map((ej) => `${prescripcion(ej)} ${ej.nombre}`).join(" · ")}
                    </p>
                    {sesion && (
                      <ResultadoBloqueCronometrado
                        registro={sesion.bloques.find((b) => b.rutinaBloqueId === bloque.id) ?? null}
                        mensajeSinRegistro="No registró este bloque."
                      />
                    )}
                    <RespuestaPorEjercicio rutinaBloqueId={bloque.id} nombreAlumno={nombreAlumno} />
                  </>
                ) : agruparEnCorridas(bloque.ejercicios).map((corrida) => {
                  // Biseries/triseries: mismas filas, agrupadas en un recuadro con su rótulo
                  // (igual que en el día completado del alumno, ver PlanSoloLectura).
                  const filas = corrida.map((ej) => {
                    const registrado = sesion?.ejercicios.find((e) => e.rutinaEjercicioId === ej.id);
                    const esRecord = Boolean(registrado && sesion?.records.includes(ej.ejercicioId));
                    const media = mediaPorEjercicio.get(ej.ejercicioId) ?? [];

                    const cargado = registrado && registrado.series.length > 0;
                    // El tinte sale del RPE, así que una fila sin registrar queda
                    // en `surface-high` pelado: un vacío no puede parecerse a un
                    // RPE bajo, que también sería verdoso.
                    const tinte = cargado && registrado.rpe != null ? colorTinteRpe(registrado.rpe) : undefined;

                    return (
                      <div key={ej.id} className="flex flex-col gap-1.5">
                      <div
                        style={tinte ? { backgroundColor: tinte } : undefined}
                        className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2 rounded-md bg-surface-high px-4 py-3 md:grid-cols-[minmax(14rem,26rem)_1fr_auto] md:items-center"
                      >
                        {/* Nada en `muted` acá adentro: sobre el tinte al 40% cae
                            por debajo del piso de contraste (ver colorTinteRpe). */}
                        <div className="col-start-1 row-start-1 flex min-w-0 flex-col">
                          <span className="flex items-center gap-2 text-base font-bold text-ink">
                            {/* Una sola línea siempre: si la fila crece a dos
                                renglones se pierde la grilla horizontal que hace
                                que el día se lea de un vistazo. Los nombres que
                                no entran se cortan con "…" y quedan completos en
                                el title. */}
                            <span className="truncate" title={ej.nombre}>
                              {ej.nombre}
                            </span>
                            {esRecord && (
                              <span className="flex shrink-0 items-center gap-1 rounded-full bg-yellow-400/15 px-2 py-0.5 text-[0.65rem] font-bold uppercase tracking-wide text-yellow-400">
                                <Trophy className="h-3 w-3" />
                                Récord
                              </span>
                            )}
                            {media.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setDemo({ nombre: ej.nombre, media })}
                                aria-label={`Ver demostración de ${ej.nombre}`}
                                className="shrink-0 text-body transition-colors hover:text-ink"
                              >
                                <CircleHelp className="h-4 w-4" />
                              </button>
                            )}
                          </span>
                          <span className="text-xs text-body">
                            {formatearRepeticiones(ej.series, ej.repeticiones, {
                              porLado: ej.porLado,
                              tipoMedida: ej.tipoMedida,
                              unidadTiempo: ej.unidadTiempo,
                              alFallo: ej.alFallo,
                              bajadas: ej.bajadas,
                            })}{" "}
                            objetivo
                          </span>
                        </div>

                        {cargado ? (
                          <>
                            {/* Una caja por serie CARGADA (no por serie planificada):
                                si el plan pedía 4 y cargó 3, se ven 3. El ancho
                                mínimo fijo es lo que las alinea en columna entre
                                filas, que es de dónde sale la lectura rápida. */}
                            <div className="col-span-2 col-start-1 row-start-2 flex flex-wrap gap-2 md:col-span-1 md:col-start-2 md:row-start-1">
                              {/* Un drop set es UNA caja por serie con sus bajadas en fila. */}
                              {agruparPorSerie(registrado.series).map(({ numeroSerie, tramos }) => (
                                <span
                                  key={numeroSerie}
                                  className="min-w-[5.5rem] rounded-md bg-surface px-2.5 py-1.5 text-center text-sm text-body"
                                >
                                  {tramos.map((s, i) => (
                                    <span key={s.bajada ?? 0}>
                                      {i > 0 && <span className="px-1 text-blue-light">→</span>}
                                      {registrado.sinPeso ? "" : s.peso === null ? "— kg × " : `${s.peso}kg × `}
                                      {formatearValorRegistrado(s.repeticiones, registrado)}
                                    </span>
                                  ))}
                                </span>
                              ))}
                            </div>
                            {registrado.rpe != null && (
                              <p className="col-start-2 row-start-1 flex items-center gap-1.5 justify-self-end text-sm text-body md:col-start-3">
                                <CaraRpe valor={registrado.rpe} className="h-5 w-5 shrink-0" />
                                RPE <span className="font-bold text-ink">{registrado.rpe}</span>/10
                                {/* En mobile la descripción se come el ancho y el
                                    tinte de fondo ya dice lo mismo. */}
                                <span className="hidden md:inline">· {DESCRIPCION_RPE[registrado.rpe]}</span>
                              </p>
                            )}
                            {/* Mismo recuadro `surface` que las cajas de series:
                                sobre el tinte, el texto pelado se perdía. `w-fit`
                                para que el recuadro abrace al comentario y no
                                quede un cajón vacío cuando son cuatro palabras. */}
                            {registrado.comentario && (
                              <p className="col-span-2 col-start-1 row-start-3 w-fit max-w-prose rounded-md bg-surface px-3 py-2 text-sm italic text-body md:col-span-3 md:row-start-2">
                                {registrado.comentario}
                              </p>
                            )}
                          </>
                        ) : (
                          <p className="col-span-2 col-start-1 row-start-2 text-xs text-body md:col-span-2 md:col-start-2 md:row-start-1">
                            Todavía no registró este ejercicio.
                          </p>
                        )}
                      </div>
                      <RespuestaPorEjercicio rutinaEjercicioId={ej.id} nombreAlumno={nombreAlumno} />
                      </div>
                    );
                  });

                  if (corrida.length === 1) return filas[0];
                  return (
                    <div key={corrida[0].id} className="flex flex-col gap-2 rounded-md border border-blue-light/40 bg-blue-light/5 p-2">
                      <span className="flex items-center gap-1.5 px-1 text-[0.65rem] font-bold uppercase tracking-wide text-blue-light">
                        <Repeat className="h-3 w-3" />
                        {nombreDeGrupo(corrida.length)} · alternados
                      </span>
                      {filas}
                    </div>
                  );
                })}
              </div>
            </details>
          ))}
        </div>
      )}

      {sesion?.comentario && (
        <div className="flex flex-col items-center gap-1.5 rounded-lg bg-surface p-5">
          <span className="text-xs font-bold uppercase tracking-wide text-muted">Cómo se sintió ese día</span>
          <p className="max-w-prose text-center text-lg italic text-body">{sesion.comentario}</p>
        </div>
      )}

      {conversacion &&
        (conversacion.responsable.esElQueMira ? (
          <Link
            href={`/admin/conversaciones?alumno=${encodeURIComponent(conversacion.alumnoId)}`}
            prefetch={false}
            className="flex items-center justify-center gap-2 rounded-lg border border-surface-high bg-surface p-4 text-sm font-bold text-blue-light transition-colors hover:border-blue-light"
          >
            <MessageCircleHeart className="h-4 w-4" />
            Abrir la conversación con {conversacion.nombreAlumno}
          </Link>
        ) : (
          <p className="rounded-lg border border-surface-high bg-surface p-4 text-sm text-muted">
            La conversación con el profe es entre {conversacion.nombreAlumno} y su responsable
            {conversacion.responsable.nombre ? ` (${conversacion.responsable.nombre})` : ""}.
          </p>
        ))}

      <ModalDemoEjercicio demo={demo} onCerrar={() => setDemo(null)} />
    </div>
  );

  // Con la conversación habilitada (el que mira es el responsable) los mensajes
  // del día se cargan una vez y los comparten las respuestas por ejercicio.
  return conversacion?.responsable.esElQueMira ? (
    <ProveedorMensajesDia diaId={dia.id} alumnoId={conversacion.alumnoId} lado="profe" nombresAncla={nombresAncla}>
      {cuerpo}
    </ProveedorMensajesDia>
  ) : (
    cuerpo
  );
}
