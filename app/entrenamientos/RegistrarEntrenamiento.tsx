"use client";

import type { DetalleEjercicio } from "@/lib/borrador-sesion";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useActionState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AlertCircle, ArrowDown, Check, Loader2, X } from "lucide-react";
import type { BloquePlanificado, MediaEjercicio, UltimoRegistroEjercicio } from "@/lib/rutinas";
import { vibrar } from "@/lib/haptics";
import { borrarBorradorSesion, guardarBorradorSesion, leerBorradorSesion } from "@/lib/borrador-sesion";
import { aSegundos, partirTiempo, repeticionesDeLaSerie } from "@/lib/repeticiones";
import { SERIE_VACIA, type ValorSerie } from "./CampoCargaSerie";
import { parsearBajadas, sufijoBajada } from "@/lib/drop-set";
import { CuerpoEjercicio, ejercicioHecho } from "./CuerpoEjercicio";
import { agruparEnCorridas } from "@/lib/agrupamiento";
import { EASE_OUT, MOTION_DURATION } from "@/lib/motion";
import { AcordeonBloques, BloqueDesplegable } from "@/components/AcordeonBloques";
import { Franjas } from "@/components/ritmo/Franjas";
import { detalleBloque } from "@/components/ritmo/Sesion";
import { SuccessToast } from "@/components/SuccessToast";
import { PortalCuerpo } from "@/components/PortalCuerpo";
import { BarraTeclado, manejarEnterEnFormulario } from "@/components/BarraTeclado";
import { AvisoDelProfe } from "@/components/conversacion/AvisoDelProfe";
import { GrupoAlternado, TARJETA_EJERCICIO } from "./GrupoAlternado";
import { BloqueCronometrado } from "./BloqueCronometrado";
import { TemporizadorDescanso } from "./TemporizadorDescanso";
import { CronometroSesion } from "./CronometroSesion";
import { HojaDuracionManual } from "./HojaDuracionManual";
import { descansoEfectivo } from "@/lib/descanso";
import { prepararSonido } from "@/lib/sonido";
import {
  esCronometrada,
  firmaBloque,
  type BloqueRegistrado,
  type EjecucionEnCurso,
  type ResultadoBloque,
} from "@/lib/bloques-cronometrados";
import { guardarSesionAction, type GuardarSesionState } from "./actions";

export function RegistrarEntrenamiento({
  diaId,
  plan,
  ultimosRegistros,
  ultimosBloques = {},
  vistaPrevia = false,
  demo = false,
}: {
  diaId: string;
  plan: BloquePlanificado[];
  ultimosRegistros: Record<string, UltimoRegistroEjercicio>;
  /** Último resultado de cada AMRAP/EMOM por firma, para mostrar "La última vez" (ver PlanAlumno). */
  ultimosBloques?: Record<string, { fecha: string; bloque: BloqueRegistrado }>;
  /**
   * Modo mirador: el profe viendo desde el admin cómo le queda el día al
   * alumno. Se renderiza exactamente lo mismo (por eso el preview no se puede
   * despegar de la realidad: es la realidad), pero envuelto en un fieldset
   * deshabilitado y sin `action`, así no hay forma de guardar una sesión a
   * nombre del alumno desde acá.
   */
  vistaPrevia?: boolean;
  /** En /demo: se puede probar todo, pero terminar no manda nada al servidor. */
  demo?: boolean;
}) {
  const [state, action, pending] = useActionState<GuardarSesionState, FormData>(
    guardarSesionAction,
    undefined,
  );
  const [mediaAmpliada, setMediaAmpliada] = useState<{ media: MediaEjercicio; nombreEjercicio: string } | null>(
    null,
  );
  const focoPrevioRef = useRef<HTMLElement | null>(null);
  const cerrarModalRef = useRef<HTMLButtonElement>(null);
  const [comentariosAbiertos, setComentariosAbiertos] = useState<Set<string>>(() => new Set());
  const [mostrarToast, setMostrarToast] = useState(false);

  // Inputs controlados (no defaultValue/uncontrolled): React resetea los
  // <input> de un <form action={...}> a su defaultValue después de CADA
  // submit, incluso si el server action devuelve un error. Como ahora
  // "terminar entrenamiento" exige que todo esté cargado, un intento
  // fallido con inputs sin controlar le borraba al alumno todo lo que ya
  // había tipeado. Con estado propio, el valor sobrevive al re-render que
  // dispara el error.
  const [valores, setValores] = useState<Record<string, ValorSerie>>(() => {
    const iniciales: Record<string, ValorSerie> = {};
    for (const bloque of plan) {
      for (const ej of bloque.ejercicios) {
        const porTiempo = ej.tipoMedida === "tiempo";
        for (let numeroSerie = 1; numeroSerie <= ej.series; numeroSerie++) {
          // Al fallo el objetivo no es un número: arranca vacío para que el
          // alumno escriba lo que le salió, sin un valor sugerido que copiar.
          const objetivo = ej.alFallo ? null : repeticionesDeLaSerie(ej.repeticiones, numeroSerie);
          const duracion = objetivo === null ? null : partirTiempo(aSegundos(objetivo, ej.unidadTiempo));
          iniciales[`${ej.id}-${numeroSerie}`] = {
            peso: "",
            repeticiones: objetivo === null || porTiempo ? "" : String(objetivo),
            minutos: duracion && porTiempo ? String(duracion.minutos) : "",
            segundos: duracion && porTiempo ? String(duracion.segundos) : "",
            completa: "",
          };
          // Drop set: cada bajada tiene su propia carga (kilos y reps). La
          // entrada de la serie de arriba sigue existiendo para la marca de
          // "hecha", que es la que arranca el descanso.
          (parsearBajadas(ej.bajadas) ?? []).forEach((objetivoBajada, indice) => {
            iniciales[`${ej.id}-${sufijoBajada(numeroSerie, indice + 1)}`] = {
              ...SERIE_VACIA,
              repeticiones: ej.alFallo ? "" : String(objetivoBajada),
            };
          });
        }
      }
    }
    return iniciales;
  });

  const [detalleEjercicio, setDetalleEjercicio] = useState<Record<string, DetalleEjercicio>>(
    () => {
      const iniciales: Record<string, DetalleEjercicio> = {};
      for (const bloque of plan) {
        for (const ej of bloque.ejercicios) {
          iniciales[ej.id] = { rpe: null, comentario: "" };
        }
      }
      return iniciales;
    },
  );

  const [comentarioSesion, setComentarioSesion] = useState("");

  // Instante en que el alumno tocó "Empezar" (null = todavía no).
  const [inicioMs, setInicioMs] = useState<number | null>(null);
  // Lo que llevaba el cronómetro (ms) si el alumno lo pausó; null = corriendo.
  const [pausadoMs, setPausadoMs] = useState<number | null>(null);
  // Sin "Empezar", al terminar se pide el tiempo a mano: los segundos que
  // cargó, "sin" si eligió terminar sin cargarlo, o null si todavía no se le
  // preguntó. Si el guardado falla queda, así no se le vuelve a preguntar.
  const [duracionManual, setDuracionManual] = useState<number | "sin" | null>(null);
  const [pidiendoDuracion, setPidiendoDuracion] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  // El bloque desplegado de la lista. Arranca en el primero y, si había algo cargado, sigue por donde quedó.
  const bloques = plan.filter((b) => b.ejercicios.length > 0);
  const [bloqueAbierto, setBloqueAbierto] = useState<string | null>(bloques[0]?.id ?? null);

  /** Abre un bloque y lleva la pantalla a su título, ya con el otro cerrado. */
  function irABloque(id: string) {
    setBloqueAbierto(id);
    setTimeout(() => document.getElementById(`bloque-${id}`)?.scrollIntoView({ block: "start" }), 60);
  }

  function alEnviar(e: React.FormEvent<HTMLFormElement>) {
    if (demo) {
      e.preventDefault();
      setMostrarToast(true);
      return;
    }
    if (inicioMs !== null || duracionManual !== null) return;
    e.preventDefault();
    setPidiendoDuracion(true);
  }

  /** Cierra la hoja y manda el formulario ya con la duración elegida en el DOM. */
  function terminarCon(duracion: number | "sin") {
    flushSync(() => {
      setDuracionManual(duracion);
      setPidiendoDuracion(false);
    });
    formRef.current?.requestSubmit();
  }

  // AMRAP/EMOM, por id de bloque: el reloj en curso y el resultado ya cargado.
  const [ejecuciones, setEjecuciones] = useState<Record<string, EjecucionEnCurso>>({});
  const [resultadosBloque, setResultadosBloque] = useState<Record<string, ResultadoBloque>>({});

  function cambiarEjecucion(bloqueId: string, ejecucion: EjecucionEnCurso | null) {
    setEjecuciones((prev) => {
      const next = { ...prev };
      if (ejecucion) next[bloqueId] = ejecucion;
      else delete next[bloqueId];
      return next;
    });
  }

  function cambiarResultado(bloqueId: string, cambios: Partial<ResultadoBloque> | null) {
    setResultadosBloque((prev) => {
      const next = { ...prev };
      if (cambios === null) {
        delete next[bloqueId];
        return next;
      }
      // El esfuerzo arranca sin marcar, como el de cada ejercicio: sólo se guarda si el alumno lo elige.
      const actual: ResultadoBloque = prev[bloqueId] ?? {
        rondas: null,
        repsExtra: null,
        minutosCompletados: null,
        rpe: null,
        comentario: null,
        ficha: null,
      };
      next[bloqueId] = { ...actual, ...cambios };
      return next;
    });
  }

  // Se lee después del primer render, no antes: el server no tiene
  // localStorage, así que aplicar el borrador antes del primer paint
  // desincroniza la hidratación (mismo motivo que `useAnchoRedimensionable`).
  // Sin `vistaPrevia`: ahí el profe está mirando, no cargando una sesión de
  // verdad, y ese formulario ni siquiera tiene `action` para guardarla.
  const borradorAplicado = useRef(false);
  useEffect(() => {
    if (vistaPrevia || borradorAplicado.current) return;
    borradorAplicado.current = true;
    const borrador = leerBorradorSesion(diaId);
    const pendiente = plan.find(
      (b) => b.ejercicios.length > 0 && !bloqueHecho(b, borrador?.valores ?? {}, borrador?.resultadosBloque ?? {}),
    );
    // eslint-disable-next-line react-hooks/set-state-in-effect -- se lee lo guardado una sola vez, al montar
    if (borrador && pendiente) setBloqueAbierto(pendiente.id);
    // Desde el Inicio: ?empezar=1 arranca el cronómetro y ?bloque=<id> abre ese bloque. Se leen una sola vez.
    const url = new URL(window.location.href);
    const empezar = url.searchParams.get("empezar") === "1" && url.searchParams.get("dia") === diaId;
    const bloquePedido = plan.find((b) => b.id === url.searchParams.get("bloque")) ?? (empezar ? pendiente : undefined);
    if (empezar || url.searchParams.has("bloque")) {
      url.searchParams.delete("empezar");
      url.searchParams.delete("bloque");
      window.history.replaceState(window.history.state, "", url.toString());
      if (bloquePedido) irABloque(bloquePedido.id);
      if (empezar && typeof borrador?.inicioMs !== "number") setInicioMs(Date.now());
    }
    if (!borrador) return;
    setValores((prev) => ({ ...prev, ...borrador.valores }));
    setDetalleEjercicio((prev) => ({ ...prev, ...borrador.detalleEjercicio }));
    if (borrador.comentarioSesion) setComentarioSesion(borrador.comentarioSesion);
    if (borrador.ejecuciones) setEjecuciones(borrador.ejecuciones);
    if (borrador.resultadosBloque) setResultadosBloque(borrador.resultadosBloque);
    if (typeof borrador.inicioMs === "number") setInicioMs(borrador.inicioMs);
    if (typeof borrador.pausadoMs === "number") setPausadoMs(borrador.pausadoMs);
  }, [diaId, vistaPrevia, plan]);

  // Cada tecleo queda guardado: si el alumno cierra el navegador o cambia de
  // pestaña a mitad de carga, al volver sigue todo tal cual lo dejó.
  useEffect(() => {
    if (vistaPrevia) return;
    guardarBorradorSesion(diaId, { valores, detalleEjercicio, comentarioSesion, ejecuciones, resultadosBloque, inicioMs, pausadoMs });
  }, [diaId, vistaPrevia, valores, detalleEjercicio, comentarioSesion, ejecuciones, resultadosBloque, inicioMs, pausadoMs]);

  function actualizarValor(clave: string, campo: keyof ValorSerie, valor: string) {
    setValores((prev) => ({
      ...prev,
      [clave]: { ...prev[clave], [campo]: valor },
    }));
    // Marcar una serie como hecha arranca el descanso de ESE ejercicio (el que
    // puso el profe, o 1:30). No en la vista previa del profe. La clave es
    // `<id del ejercicio>-<número de serie>`, y el id es un uuid con guiones.
    if (campo === "completa" && valor === "1" && !vistaPrevia) {
      iniciarDescanso(descansoEfectivo(descansoPorEjercicio.get(clave.slice(0, clave.lastIndexOf("-")))));
    }
  }

  // El descanso de cada ejercicio del día; sólo lo usa el temporizador.
  const descansoPorEjercicio = new Map(plan.flatMap((b) => b.ejercicios.map((e) => [e.id, e.descansoSegundos] as const)));

  // Descanso entre series en curso, o null. Los − / + de la píldora ajustan
  // sólo este descanso: el de cada ejercicio lo define el profe.
  const [descanso, setDescanso] = useState<{ fin: number; duracion: number } | null>(null);

  function iniciarDescanso(segundos: number) {
    prepararSonido(); // el toque habilita el audio en Safari
    setDescanso({ fin: instanteDentroDe(segundos), duracion: segundos });
  }

  function cambiarDuracionDescanso(segundos: number) {
    setDescanso((actual) => (actual ? { ...actual, duracion: segundos } : actual));
  }

  function actualizarDetalle(ejercicioId: string, campo: "rpe" | "comentario" | "ficha", valor: number | string | null) {
    setDetalleEjercicio((prev) => ({
      ...prev,
      [ejercicioId]: { ...prev[ejercicioId], [campo]: valor },
    }));
  }

  function toggleComentario(ejercicioId: string) {
    setComentariosAbiertos((prev) => {
      const next = new Set(prev);
      if (next.has(ejercicioId)) next.delete(ejercicioId);
      else next.add(ejercicioId);
      return next;
    });
  }

  // El toast se dispara ajustando estado durante el render al detectar que
  // `state` cambió (patrón recomendado por React para esto, ver "Adjusting
  // some state when a prop changes"), no en un efecto: evita el set-state-
  // en-efecto que dispararía un render en cascada solo para reflejar algo
  // que ya sabemos durante el render mismo. La vibración sí va en un
  // efecto aparte porque es una llamada a una API externa, no estado.
  const [ultimoStateVisto, setUltimoStateVisto] = useState(state);
  if (state !== ultimoStateVisto) {
    setUltimoStateVisto(state);
    if (state?.ok === true) setMostrarToast(true);
  }

  useEffect(() => {
    if (state?.ok !== true) return;
    vibrar(15);
    // Se guardó de verdad: el borrador de este día ya cumplió su función. Si
    // se lo entrena de nuevo la semana que viene, arranca limpio.
    borrarBorradorSesion(diaId);
  }, [state, diaId]);

  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    if (!mediaAmpliada) return;
    // Mueve el foco al modal al abrir y lo devuelve a la miniatura que lo
    // disparó al cerrar (Escape, click afuera, o navegar a otro ejercicio):
    // sin esto, un usuario de teclado/lector de pantalla pierde el lugar.
    cerrarModalRef.current?.focus();
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      // En captura y frenando la propagación: en la vista previa del profe esta
      // pantalla vive adentro de otro modal que también cierra con Escape, y si
      // el evento sigue viaje se cierran los dos de un saque — el profe pierde
      // la vista previa entera por cerrar un video.
      e.stopPropagation();
      setMediaAmpliada(null);
    }
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      focoPrevioRef.current?.focus();
    };
  }, [mediaAmpliada]);

  const cronometro = inicioMs === null ? null : { inicioMs, pausadoMs };
  function cambiarCronometro(nuevo: { inicioMs: number; pausadoMs: number | null } | null) {
    setInicioMs(nuevo?.inicioMs ?? null);
    setPausadoMs(nuevo?.pausadoMs ?? null);
  }
  const ejercicios = bloques.flatMap((b) => b.ejercicios);
  const numeros = Object.fromEntries(ejercicios.map((e, i) => [e.id, i + 1]));
  const hechosDe = (b: BloquePlanificado) =>
    esCronometrada(b.modalidad)
      ? resultadosBloque[b.id] ? b.ejercicios.length : 0
      : b.ejercicios.filter((e) => ejercicioHecho(e, valores)).length;
  const totalHechos = bloques.reduce((suma, b) => suma + hechosDe(b), 0);
  function ampliarMedia(media: MediaEjercicio, nombreEjercicio: string, disparador: HTMLElement) {
    focoPrevioRef.current = disparador;
    setMediaAmpliada({ media, nombreEjercicio });
  }

  const contenido = (
    <>
      <input type="hidden" name="diaId" value={diaId} />
      {inicioMs === null && typeof duracionManual === "number" && (
        <input type="hidden" name="duracionSegundos" value={duracionManual} />
      )}

      {/* Queda siempre a mano: fijo arriba en el celular, al costado en compu (ahí suma el índice de la sesión). */}
      {!vistaPrevia && (
        <aside className="sticky top-0 z-30 -mx-4 border-b border-surface-high bg-night px-4 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top))] lg:top-6 lg:mx-0 lg:self-start lg:rounded-2xl lg:border-0 lg:bg-surface lg:p-5">
          <div className="grid grid-cols-[1fr_minmax(8.5rem,auto)] items-center gap-4 lg:grid-cols-1 lg:gap-5">
            <div className="flex min-w-0 flex-col gap-2">
              <p className="text-sm font-semibold text-ink">
                {totalHechos === ejercicios.length ? "¡Todo hecho!" : `${totalHechos} de ${ejercicios.length} ejercicios`}
              </p>
              <Franjas total={ejercicios.length} hechas={totalHechos} />
            </div>
            <CronometroSesion cronometro={cronometro} onCambiar={cambiarCronometro} />
          </div>
          <nav aria-label="Bloques de la sesión" className="mt-5 hidden border-t border-surface-high pt-3 lg:block">
            <ul className="flex flex-col gap-0.5">
              {bloques.map((b) => {
                const completo = hechosDe(b) === b.ejercicios.length;
                return (
                  <li key={b.id}>
                    <button
                      type="button"
                      onClick={() => irABloque(b.id)}
                      aria-current={b.id === bloqueAbierto ? "true" : undefined}
                      className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-lg px-3 text-left font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-blue-light ${
                        b.id === bloqueAbierto ? "bg-surface-high text-ink" : "text-body hover:bg-surface-high/60"
                      }`}
                    >
                      <span className="min-w-0 truncate">{b.nombre}</span>
                      {completo ? (
                        <Check aria-label="Hecho" className="h-4 w-4 shrink-0 text-emerald-400" strokeWidth={3} />
                      ) : (
                        <span className="shrink-0 text-sm tabular-nums text-muted">
                          {hechosDe(b)}/{b.ejercicios.length}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>
        </aside>
      )}

      <div className="flex min-w-0 flex-col gap-6">
      <AcordeonBloques abierto={bloqueAbierto} onAbrir={setBloqueAbierto}>
        {bloques.map((bloque, indice) => {
          const siguiente = bloques[indice + 1];
          return (
            <BloqueDesplegable
              key={bloque.id}
              id={bloque.id}
              nombre={bloque.nombre}
              detalle={detalleBloque(bloque)}
              avance={vistaPrevia ? undefined : { hechos: hechosDe(bloque), total: bloque.ejercicios.length }}
            >
              {/* AMRAP/EMOM: una tarjeta con reloj en vez de las series de cada ejercicio. */}
              {esCronometrada(bloque.modalidad) ? (
                <>
                  <AvisoDelProfe rutinaBloqueId={bloque.id} conSugerencia={false} />
                  <BloqueCronometrado
                    bloque={bloque}
                    ejecucion={ejecuciones[bloque.id] ?? null}
                    resultado={resultadosBloque[bloque.id] ?? null}
                    anterior={ultimosBloques[firmaBloque(bloque, bloque.ejercicios)] ?? null}
                    comentarioAbierto={comentariosAbiertos.has(bloque.id)}
                    onCambiarEjecucion={(ejecucion) => cambiarEjecucion(bloque.id, ejecucion)}
                    onGuardarResultado={(resultado) => cambiarResultado(bloque.id, resultado)}
                    onCambiarDetalle={(cambios) => cambiarResultado(bloque.id, cambios)}
                    onBorrarResultado={() => {
                      cambiarResultado(bloque.id, null);
                      cambiarEjecucion(bloque.id, null);
                    }}
                    onToggleComentario={() => toggleComentario(bloque.id)}
                    onAmpliarMedia={ampliarMedia}
                  />
                </>
              ) : (
                agruparEnCorridas(bloque.ejercicios).map((corrida) => {
                  if (corrida.length > 1) {
                    return (
                      <GrupoAlternado
                        key={corrida[0].id}
                        grupo={corrida}
                        numeros={numeros}
                        ultimosRegistros={ultimosRegistros}
                        valores={valores}
                        detalleEjercicio={detalleEjercicio}
                        comentariosAbiertos={comentariosAbiertos}
                        onCambiarValor={actualizarValor}
                        onCambiarDetalle={actualizarDetalle}
                        onToggleComentario={toggleComentario}
                        onAmpliarMedia={ampliarMedia}
                      />
                    );
                  }

                  const ej = corrida[0];
                  return (
                    <fieldset key={ej.id} className={TARJETA_EJERCICIO}>
                      <input type="hidden" name={`ejercicio-${ej.id}`} value={ej.ejercicioId} />
                      <input type="hidden" name={`porLado-${ej.id}`} value={ej.porLado ? "1" : "0"} />
                      <input type="hidden" name={`tipoMedida-${ej.id}`} value={ej.tipoMedida} />
                      {/* Siempre "segundos", nunca la unidad del plan: los campos
                          de duración mandan el total en segundos aunque el
                          ejercicio se haya planificado en minutos hace tiempo. */}
                      <input type="hidden" name={`unidadTiempo-${ej.id}`} value="segundos" />
                      <input type="hidden" name={`alFallo-${ej.id}`} value={ej.alFallo ? "1" : "0"} />
                      <input type="hidden" name={`sinPeso-${ej.id}`} value={ej.sinPeso ? "1" : "0"} />
                      {/* Oculto: un <legend> visible se monta sobre el borde del fieldset. El nombre va en el encabezado. */}
                      <legend className="sr-only">{ej.nombre}</legend>
                      <CuerpoEjercicio
                        ejercicio={ej}
                        numero={numeros[ej.id]}
                        ultimoRegistro={ultimosRegistros[ej.ejercicioId]}
                        valores={valores}
                        detalle={detalleEjercicio[ej.id] ?? { rpe: null, comentario: "" }}
                        comentarioAbierto={comentariosAbiertos.has(ej.id)}
                        onCambiarValor={actualizarValor}
                        onCambiarDetalle={actualizarDetalle}
                        onToggleComentario={toggleComentario}
                        onAmpliarMedia={ampliarMedia}
                      />
                    </fieldset>
                  );
                })
              )}
              {siguiente && !vistaPrevia && (
                <button
                  type="button"
                  onClick={() => irABloque(siguiente.id)}
                  className="corte corte-tenue flex min-h-14 items-center justify-between gap-3 px-5 text-left font-bold text-ink"
                >
                  <span className="min-w-0 truncate">Seguir con {siguiente.nombre}</span>
                  <ArrowDown className="h-5 w-5 shrink-0" />
                </button>
              )}
            </BloqueDesplegable>
          );
        })}
      </AcordeonBloques>

      <section className="flex flex-col gap-4 rounded-2xl bg-surface p-4 sm:p-5">
        <div className="flex flex-col gap-3">
          <label htmlFor="comentarioSesion" className="font-display text-3xl uppercase leading-none text-ink">
            ¿Cómo te sentiste hoy?
          </label>
          <textarea
            id="comentarioSesion"
            name="comentarioSesion"
            value={comentarioSesion}
            onChange={(e) => setComentarioSesion(e.target.value)}
            placeholder="Contale al profe si tuviste algún dolor, malestar o algo para destacar del entrenamiento de hoy."
            rows={4}
            className="hover-field w-full rounded-xl bg-surface-high px-4 py-3 text-base text-ink outline-none transition-shadow focus:ring-2 focus:ring-blue-light"
          />
        </div>

        {state?.ok === false && (
          <div className="flex items-center gap-3 rounded-lg bg-surface-high p-4 text-sm text-danger">
            <AlertCircle className="h-5 w-5 shrink-0" />
            {state.error}
          </div>
        )}

        <button
          type="submit"
          disabled={pending}
          className="corte flex min-h-16 items-center justify-center gap-2.5 whitespace-nowrap px-3 font-display text-[1.6rem] uppercase sm:text-3xl leading-none text-ink disabled:cursor-not-allowed disabled:opacity-70"
        >
          {pending ? <Loader2 className="h-6 w-6 animate-spin" /> : <Check className="h-6 w-6" strokeWidth={2.5} />}
          Terminar entrenamiento
        </button>
      </section>
      </div>
    </>
  );

  return (
    <>
    {vistaPrevia ? (
      <fieldset disabled className="m-0 flex min-w-0 flex-col gap-4 border-0 p-0">
        {contenido}
      </fieldset>
    ) : (
      <form ref={formRef} action={action} onSubmit={alEnviar} onKeyDown={manejarEnterEnFormulario} className="flex flex-col gap-4 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-8">
        {contenido}
      </form>
    )}
    {!vistaPrevia && <BarraTeclado />}

    {/* Por portal: el día vive adentro de un contenedor animado con transform,
        que desplaza cualquier `fixed` (el video salía corrido a la derecha). */}
    <PortalCuerpo>
    {!vistaPrevia && (
      <HojaDuracionManual
        abierto={pidiendoDuracion}
        onConfirmar={terminarCon}
        onSaltear={() => terminarCon("sin")}
        onCerrar={() => setPidiendoDuracion(false)}
      />
    )}
    <AnimatePresence>
      {descanso && (
        <TemporizadorDescanso
          key={descanso.fin}
          fin={descanso.fin}
          duracion={descanso.duracion}
          onCambiarFin={(fin) => setDescanso((actual) => (actual ? { ...actual, fin } : actual))}
          onCambiarDuracion={cambiarDuracionDescanso}
          onCerrar={() => setDescanso(null)}
        />
      )}
    </AnimatePresence>
    <AnimatePresence>
      {mostrarToast && (
        <SuccessToast
          titulo="¡Entrenamiento terminado!"
          descripcion="Sumaste un entrenamiento más a tu racha."
          onClose={() => setMostrarToast(false)}
        />
      )}
    </AnimatePresence>

    <AnimatePresence>
      {mediaAmpliada && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: MOTION_DURATION.overlay }}
          role="dialog"
          aria-modal="true"
          onClick={() => setMediaAmpliada(null)}
          className="fixed inset-0 z-[90] flex items-center justify-center bg-night/90 p-4"
        >
          <button
            ref={cerrarModalRef}
            type="button"
            onClick={() => setMediaAmpliada(null)}
            aria-label="Cerrar"
            className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-surface-high text-ink transition-colors hover:text-blue-light"
          >
            <X className="h-5 w-5" />
          </button>
          <motion.div
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97 }}
            transition={{ duration: MOTION_DURATION.base, ease: EASE_OUT }}
            onClick={(e) => e.stopPropagation()}
            className="max-h-full max-w-full"
          >
            {mediaAmpliada.media.tipo === "imagen" ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={mediaAmpliada.media.url}
                alt={mediaAmpliada.nombreEjercicio}
                className="max-h-[85vh] max-w-full rounded-md object-contain"
              />
            ) : (
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${mediaAmpliada.media.url}?autoplay=1&rel=0`}
                title={`Video de ejemplo: ${mediaAmpliada.nombreEjercicio}`}
                allow="autoplay; encrypted-media; picture-in-picture"
                allowFullScreen
                className="aspect-video max-h-[85vh] w-[90vw] rounded-md"
              />
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
    </PortalCuerpo>
    </>
  );
}

function bloqueHecho(
  bloque: BloquePlanificado,
  valores: Record<string, ValorSerie>,
  resultados: Record<string, ResultadoBloque>,
): boolean {
  if (esCronometrada(bloque.modalidad)) return Boolean(resultados[bloque.id]);
  return bloque.ejercicios.every((ej) => ejercicioHecho(ej, valores));
}

/** El instante (ms) dentro de `segundos`. Se llama desde el manejador del toque, nunca durante el render. */
function instanteDentroDe(segundos: number): number {
  return Date.now() + segundos * 1000;
}
