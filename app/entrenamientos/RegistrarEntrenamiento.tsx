"use client";

import type { DetalleEjercicio } from "@/lib/borrador-sesion";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useActionState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AlertCircle, Dumbbell, Loader2, MessageCircleHeart, X } from "lucide-react";
import type { BloquePlanificado, MediaEjercicio, UltimoRegistroEjercicio } from "@/lib/rutinas";
import { vibrar } from "@/lib/haptics";
import { borrarBorradorSesion, guardarBorradorSesion, leerBorradorSesion } from "@/lib/borrador-sesion";
import { aSegundos, partirTiempo, repeticionesDeLaSerie } from "@/lib/repeticiones";
import { SERIE_VACIA, type ValorSerie } from "./CampoCargaSerie";
import { parsearBajadas, sufijoBajada } from "@/lib/drop-set";
import { TablaSeriesEjercicio } from "./TablaSeriesEjercicio";
import { agruparEnCorridas, esGrupoSeguido } from "@/lib/agrupamiento";
import { estiloGradienteTarjeta } from "@/lib/gradiente-tarjeta";
import { EASE_OUT, MOTION_DURATION } from "@/lib/motion";
import { AcordeonBloques, BloqueDesplegable } from "@/components/AcordeonBloques";
import { SuccessToast } from "@/components/SuccessToast";
import { PortalCuerpo } from "@/components/PortalCuerpo";
import { BarraTeclado, manejarEnterEnFormulario } from "@/components/BarraTeclado";
import { CarruselDemo } from "@/components/CarruselDemo";
import { AvisoDelProfe } from "@/components/conversacion/AvisoDelProfe";
import { BloqueRpe } from "@/components/BloqueRpe";
import { GrupoAlternado } from "./GrupoAlternado";
import { SerieCombinada } from "./SerieCombinada";
import { BloqueCronometrado } from "./BloqueCronometrado";
import { TemporizadorDescanso } from "./TemporizadorDescanso";
import { CronometroSesion } from "./CronometroSesion";
import { HojaDuracionManual } from "./HojaDuracionManual";
import { descansoEfectivo } from "@/lib/descanso";
import { prepararSonido } from "@/lib/sonido";
import {
  esCronometrada,
  etiquetaBloque,
  firmaBloque,
  type BloqueRegistrado,
  type EjecucionEnCurso,
  type ResultadoBloque,
} from "@/lib/bloques-cronometrados";
import { EncabezadoEjercicio } from "./EncabezadoEjercicio";
import { guardarSesionAction, type GuardarSesionState } from "./actions";

export function RegistrarEntrenamiento({
  diaId,
  plan,
  ultimosRegistros,
  ultimosBloques = {},
  vistaPrevia = false,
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

  function alEnviar(e: React.FormEvent<HTMLFormElement>) {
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
    if (!borrador) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sincroniza con un sistema externo (localStorage) tras la hidratación
    setValores((prev) => ({ ...prev, ...borrador.valores }));
    setDetalleEjercicio((prev) => ({ ...prev, ...borrador.detalleEjercicio }));
    if (borrador.comentarioSesion) setComentarioSesion(borrador.comentarioSesion);
    if (borrador.ejecuciones) setEjecuciones(borrador.ejecuciones);
    if (borrador.resultadosBloque) setResultadosBloque(borrador.resultadosBloque);
    if (typeof borrador.inicioMs === "number") setInicioMs(borrador.inicioMs);
    if (typeof borrador.pausadoMs === "number") setPausadoMs(borrador.pausadoMs);
  }, [diaId, vistaPrevia]);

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
      prepararSonido(); // el toque habilita el audio en Safari
      const segundos = descansoEfectivo(descansoPorEjercicio.get(clave.slice(0, clave.lastIndexOf("-"))));
      setDescanso({ fin: instanteDentroDe(segundos), duracion: segundos });
    }
  }

  // El descanso de cada ejercicio del día; sólo lo usa el temporizador.
  const descansoPorEjercicio = new Map(plan.flatMap((b) => b.ejercicios.map((e) => [e.id, e.descansoSegundos] as const)));

  // Descanso entre series en curso, o null. Los − / + de la píldora ajustan
  // sólo este descanso: el de cada ejercicio lo define el profe.
  const [descanso, setDescanso] = useState<{ fin: number; duracion: number } | null>(null);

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

  const contenido = (
    <>
      <input type="hidden" name="diaId" value={diaId} />
      {inicioMs === null && typeof duracionManual === "number" && (
        <input type="hidden" name="duracionSegundos" value={duracionManual} />
      )}

      {!vistaPrevia && (
        <CronometroSesion
          cronometro={inicioMs === null ? null : { inicioMs, pausadoMs }}
          onCambiar={(nuevo) => {
            setInicioMs(nuevo?.inicioMs ?? null);
            setPausadoMs(nuevo?.pausadoMs ?? null);
          }}
        />
      )}

      <AcordeonBloques>
        {plan
          .filter((bloque) => bloque.ejercicios.length > 0)
          .map((bloque, indice, bloques) => (
            <BloqueDesplegable
              key={bloque.id}
              id={bloque.id}
              nombre={bloque.nombre}
              detalle={
                esCronometrada(bloque.modalidad)
                  ? etiquetaBloque(bloque, bloque.ejercicios)
                  : `${bloque.ejercicios.length} ${bloque.ejercicios.length === 1 ? "ejercicio" : "ejercicios"}`
              }
              style={estiloGradienteTarjeta(indice, bloques.length)}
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
                  onGuardarResultado={(valores) => cambiarResultado(bloque.id, valores)}
                  onCambiarDetalle={(cambios) => cambiarResultado(bloque.id, cambios)}
                  onBorrarResultado={() => {
                    cambiarResultado(bloque.id, null);
                    cambiarEjecucion(bloque.id, null);
                  }}
                  onToggleComentario={() => toggleComentario(bloque.id)}
                  onAmpliarMedia={(media, nombreEjercicio, disparador) => {
                    focoPrevioRef.current = disparador;
                    setMediaAmpliada({ media, nombreEjercicio });
                  }}
                />
                </>
              ) : agruparEnCorridas(bloque.ejercicios).map((corrida) => {
                if (corrida.length > 1) {
                  // Seguidos en la misma serie: una sola tarjeta que se marca una vez.
                  const Grupo = esGrupoSeguido(corrida) ? SerieCombinada : GrupoAlternado;
                  return (
                    <Grupo
                      key={corrida[0].id}
                      grupo={corrida}
                      ultimosRegistros={ultimosRegistros}
                      valores={valores}
                      detalleEjercicio={detalleEjercicio}
                      comentariosAbiertos={comentariosAbiertos}
                      onCambiarValor={actualizarValor}
                      onCambiarDetalle={actualizarDetalle}
                      onToggleComentario={toggleComentario}
                      onAmpliarMedia={(media, nombreEjercicio, disparador) => {
                        focoPrevioRef.current = disparador;
                        setMediaAmpliada({ media, nombreEjercicio });
                      }}
                    />
                  );
                }

                const ej = corrida[0];
                const ultimoRegistro = ultimosRegistros[ej.ejercicioId];
                const detalle = detalleEjercicio[ej.id] ?? { rpe: null, comentario: "" };

                return (
                  <fieldset
                    key={ej.id}
                    className="flex flex-col gap-4 rounded-lg border border-ink/5 bg-surface-high p-4 shadow-[inset_0_1px_0_rgb(255_255_255_/_4%)]"
                  >
                    <input type="hidden" name={`ejercicio-${ej.id}`} value={ej.ejercicioId} />
                    <input type="hidden" name={`porLado-${ej.id}`} value={ej.porLado ? "1" : "0"} />
                    <input type="hidden" name={`tipoMedida-${ej.id}`} value={ej.tipoMedida} />
                    {/* Siempre "segundos", nunca la unidad del plan: los campos
                        de duración mandan el total en segundos aunque el
                        ejercicio se haya planificado en minutos hace tiempo. */}
                    <input type="hidden" name={`unidadTiempo-${ej.id}`} value="segundos" />
                    <input type="hidden" name={`alFallo-${ej.id}`} value={ej.alFallo ? "1" : "0"} />
                    <input type="hidden" name={`sinPeso-${ej.id}`} value={ej.sinPeso ? "1" : "0"} />

                    {/* 1. Nombre, objetivo, última vez y observaciones del profe. Div
                        normal, no <legend>: un <legend> se posiciona por fuera del flujo
                        normal del fieldset (se "monta" sobre su borde), así que ignora el
                        fondo redondeado y el texto que envuelve a dos líneas termina mitad
                        adentro/mitad afuera. Un <legend> chico y oculto alcanza para la
                        accesibilidad del fieldset (nombre del grupo). */}
                    <legend className="sr-only">{ej.nombre}</legend>
                    <EncabezadoEjercicio ejercicio={ej} ultimoRegistro={ultimoRegistro} />

                    {/* 2. Vista previa del video/foto de demostración */}
                    <CarruselDemo
                      media={ej.media}
                      nombreEjercicio={ej.nombre}
                      onAmpliar={(media, disparador) => {
                        focoPrevioRef.current = disparador;
                        setMediaAmpliada({ media, nombreEjercicio: ej.nombre });
                      }}
                    />

                    {/* 3. Series: una fila por serie, con lo hecho, los kg de la última vez (referencia) y los de hoy */}
                    <TablaSeriesEjercicio
                      ejercicio={ej}
                      valores={valores}
                      ultimoRegistro={ultimoRegistro}
                      onCambiarValor={actualizarValor}
                    />

                    {/* 4. RPE y 5. Comentarios del alumno para este ejercicio */}
                    <BloqueRpe
                      ejercicioId={ej.id}
                      rpe={detalle.rpe}
                      comentario={detalle.comentario}
                      comentarioAbierto={comentariosAbiertos.has(ej.id)}
                      onCambiarRpe={(valor) => actualizarDetalle(ej.id, "rpe", valor)}
                      onCambiarComentario={(valor) => actualizarDetalle(ej.id, "comentario", valor)}
                      onToggleComentario={() => toggleComentario(ej.id)}
                      ficha={detalle.ficha ?? null}
                      onCambiarFicha={(valor) => actualizarDetalle(ej.id, "ficha", valor)}
                    />
                  </fieldset>
                );
              })}
            </BloqueDesplegable>
          ))}
      </AcordeonBloques>

      <div className="flex flex-col gap-2.5 rounded-lg border border-surface-high bg-surface bg-[radial-gradient(circle_at_0%_0%,rgb(201_23_37_/_18%),transparent_55%)] p-4">
        <label
          htmlFor="comentarioSesion"
          className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-muted"
        >
          <MessageCircleHeart className="h-4 w-4 text-blue-light" />
          ¿Cómo te sentiste hoy?
        </label>
        <textarea
          id="comentarioSesion"
          name="comentarioSesion"
          value={comentarioSesion}
          onChange={(e) => setComentarioSesion(e.target.value)}
          placeholder="Contale al profe si tuviste algún dolor, malestar o algo para destacar del entrenamiento de hoy."
          rows={3}
          className="hover-field w-full rounded-md bg-surface-high px-3 py-2 text-sm text-ink outline-none transition-shadow focus:ring-2 focus:ring-blue-light"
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
        className="flex items-center justify-center gap-2 rounded-full bg-emerald-600 py-3 font-extrabold text-ink transition-[transform,box-shadow,opacity] duration-200 disabled:cursor-not-allowed disabled:opacity-70 enabled:glow-emerald enabled:hover:-translate-y-0.5 enabled:active:translate-y-0 enabled:active:scale-[0.98]"
      >
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Dumbbell className="h-4 w-4" />}
        Terminar entrenamiento
      </button>
    </>
  );

  return (
    <>
    {vistaPrevia ? (
      <fieldset disabled className="m-0 flex min-w-0 flex-col gap-4 border-0 p-0">
        {contenido}
      </fieldset>
    ) : (
      <form ref={formRef} action={action} onSubmit={alEnviar} onKeyDown={manejarEnterEnFormulario} className="flex flex-col gap-4">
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

/** El instante (ms) dentro de `segundos`. Se llama desde el manejador del toque, nunca durante el render. */
function instanteDentroDe(segundos: number): number {
  return Date.now() + segundos * 1000;
}
