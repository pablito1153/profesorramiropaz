"use client";

import type { DetalleEjercicio } from "@/lib/borrador-sesion";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useActionState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AlertCircle, Check, ChevronLeft, ChevronRight, Loader2, MessageCircleHeart, Play, X } from "lucide-react";
import type { BloquePlanificado, EjercicioPlanificado, MediaEjercicio, UltimoRegistroEjercicio } from "@/lib/rutinas";
import { vibrar } from "@/lib/haptics";
import { borrarBorradorSesion, guardarBorradorSesion, leerBorradorSesion } from "@/lib/borrador-sesion";
import { aSegundos, partirTiempo, repeticionesDeLaSerie } from "@/lib/repeticiones";
import { SERIE_VACIA, type ValorSerie } from "./CampoCargaSerie";
import { parsearBajadas, sufijoBajada } from "@/lib/drop-set";
import { DescansoManual, SeriesEjercicio } from "./MarcadorSeries";
import { agruparEnCorridas } from "@/lib/agrupamiento";
import { EASE_OUT, MOTION_DURATION } from "@/lib/motion";
import { ListaBloques } from "@/components/ritmo/Sesion";
import { SuccessToast } from "@/components/SuccessToast";
import { PortalCuerpo } from "@/components/PortalCuerpo";
import { BarraTeclado, manejarEnterEnFormulario } from "@/components/BarraTeclado";
import { CarruselDemo } from "@/components/CarruselDemo";
import { AvisoDelProfe } from "@/components/conversacion/AvisoDelProfe";
import { BloqueRpe } from "@/components/BloqueRpe";
import { GrupoAlternado } from "./GrupoAlternado";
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
import { EncabezadoEjercicio } from "./EncabezadoEjercicio";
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

  // Un paso por pantalla: cada ejercicio suelto, cada grupo alternado y cada
  // bloque con reloj. `paso` null = el resumen del día; el último es el cierre.
  const [paso, setPaso] = useState<number | null>(null);
  const pasos = armarPasos(plan);
  const totalEjercicios = pasos.reduce((suma, p) => suma + p.ejercicios.length, 0);
  const entrenando = paso !== null && !vistaPrevia;

  // Entrenando, el resto de la pantalla (portada, días, barra de abajo) se esconde: ver globals.css.
  useEffect(() => {
    if (!entrenando) return;
    document.documentElement.dataset.entrenando = "";
    return () => {
      delete document.documentElement.dataset.entrenando;
    };
  }, [entrenando]);
  useEffect(() => {
    if (paso !== null) window.scrollTo({ top: 0, behavior: "instant" });
  }, [paso]);

  function alEnviar(e: React.FormEvent<HTMLFormElement>) {
    if (demo) {
      e.preventDefault();
      setPaso(null);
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
    // Desde el Inicio: ?empezar=1 arranca el cronómetro y ?bloque=<id> abre ese bloque. Se leen una sola vez.
    const url = new URL(window.location.href);
    const empezar = url.searchParams.get("empezar") === "1" && url.searchParams.get("dia") === diaId;
    const bloquePedido = url.searchParams.get("bloque");
    if (empezar || bloquePedido) {
      url.searchParams.delete("empezar");
      url.searchParams.delete("bloque");
      window.history.replaceState(window.history.state, "", url.toString());
      const delBloque = armarPasos(plan).findIndex((p) => p.bloque.id === bloquePedido);
      const pendiente = armarPasos(plan).findIndex((p) => !pasoHecho(p, borrador?.valores ?? {}, borrador?.resultadosBloque ?? {}));
      // eslint-disable-next-line react-hooks/set-state-in-effect -- se lee la URL una sola vez, al montar
      if (delBloque >= 0) setPaso(delBloque);
      else if (empezar) setPaso(pendiente === -1 ? armarPasos(plan).length : pendiente);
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
  const hecho = (p: Paso) => pasoHecho(p, valores, resultadosBloque);
  const pasosHechos = pasos.filter(hecho).length;
  const indicePendiente = pasos.findIndex((p) => !hecho(p));
  const primerPendiente = indicePendiente === -1 ? pasos.length : indicePendiente;

  const contenido = (
    <>
      <input type="hidden" name="diaId" value={diaId} />
      {inicioMs === null && typeof duracionManual === "number" && (
        <input type="hidden" name="duracionSegundos" value={duracionManual} />
      )}

      {/* El cronómetro se dibuja una sola vez, arriba mientras entrena o en el resumen: su input oculto manda la duración. */}
      {entrenando && (
        <div className="flex flex-col gap-4 pt-[calc(1rem+env(safe-area-inset-top))]">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setPaso(null)}
              aria-label="Volver al resumen del día"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface-high text-ink outline-none transition-transform active:scale-95 focus-visible:ring-2 focus-visible:ring-blue-light"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <div className="min-w-0 flex-1 text-sm">
              <p className="truncate text-muted">{pasos[paso]?.bloque.nombre ?? "Último paso"}</p>
              <p className="font-bold text-ink">
                {pasos[paso] ? rotuloPaso(pasos[paso], totalEjercicios) : "Cerrá tu entrenamiento"}
              </p>
            </div>
            <CronometroSesion enCabecera cronometro={cronometro} onCambiar={cambiarCronometro} />
          </div>
          <div aria-hidden="true" className="flex -skew-x-[16deg] gap-1.5 px-1">
            {pasos.map((p, i) => (
              <i
                key={p.clave}
                className={`h-1.5 flex-1 ${hecho(p) ? "bg-emerald-300" : i === paso ? "bg-blue-light" : "bg-surface-high"}`}
              />
            ))}
          </div>
        </div>
      )}

      {!entrenando && !vistaPrevia && (
        <>
          <ListaBloques
            bloques={plan}
            hechos={new Set(plan.filter((b) => pasos.filter((p) => p.bloque.id === b.id).every(hecho)).map((b) => b.id))}
            fila={(bloque, contenidoFila, clase) => (
              <button type="button" onClick={() => setPaso(pasos.findIndex((p) => p.bloque.id === bloque.id))} className={clase}>
                {contenidoFila}
              </button>
            )}
          />
          {cronometro !== null && (
            <button
              type="button"
              onClick={() => setPaso(primerPendiente)}
              className="corte mx-2 flex min-h-16 items-center justify-center gap-3 font-display text-3xl uppercase leading-none text-ink"
            >
              <Play className="h-6 w-6" />
              Seguir entrenando
            </button>
          )}
          <CronometroSesion
            cronometro={cronometro}
            onCambiar={(nuevo) => {
              if (cronometro === null && nuevo !== null) setPaso(primerPendiente);
              cambiarCronometro(nuevo);
            }}
          />
        </>
      )}

      {/* Los pasos que no se ven se OCULTAN, no se desmontan: el día se envía
          leyendo el DOM (FormData), y desmontarlos perdería en silencio lo
          cargado en los demás ejercicios. */}
      <DescansoManual value={vistaPrevia ? null : iniciarDescanso}>
        {pasos.map(({ clave, bloque, ejercicios }, i) => {
          const visible = vistaPrevia || i === paso;
          const ej = ejercicios[0];
          const ultimoRegistro = ultimosRegistros[ej.ejercicioId];
          const detalle = detalleEjercicio[ej.id] ?? { rpe: null, comentario: "" };
          return (
            <section key={clave} className={visible ? "flex min-w-0 flex-col gap-4" : "hidden"}>
              {vistaPrevia && (
                <p className="mt-4 border-t border-surface-high pt-4 text-xs font-bold uppercase tracking-wide text-muted">
                  {bloque.nombre} · {rotuloPaso(pasos[i], totalEjercicios)}
                </p>
              )}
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
              ) : ejercicios.length > 1 ? (
                <GrupoAlternado
                  grupo={ejercicios}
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
              ) : (
                <fieldset
                  className="flex min-w-0 flex-col gap-4"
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
                  <EncabezadoEjercicio
                    ejercicio={ej}
                    ultimoRegistro={ultimoRegistro}
                    onAmpliar={(media, disparador) => {
                      focoPrevioRef.current = disparador;
                      setMediaAmpliada({ media, nombreEjercicio: ej.nombre });
                    }}
                  />

                  {/* 2. La primera demo se abre desde la tarjeta de Rami; el resto, en miniaturas. */}
                  <CarruselDemo
                    media={ej.media.slice(1)}
                    nombreEjercicio={ej.nombre}
                    onAmpliar={(media, disparador) => {
                      focoPrevioRef.current = disparador;
                      setMediaAmpliada({ media, nombreEjercicio: ej.nombre });
                    }}
                  />

                  {/* 3. Series: de a una, en grande */}
                  <SeriesEjercicio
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
              )}
            </section>
          );
        })}
      </DescansoManual>

      <div className={vistaPrevia || paso === pasos.length ? "flex flex-col gap-5" : "hidden"}>
        {!vistaPrevia && (
          <div className="flex flex-col gap-1.5">
            <h2 className="font-display text-[2.75rem] uppercase leading-[0.95] tracking-tight text-ink">Último paso</h2>
            <p className="text-sm text-body">
              {pasosHechos === pasos.length
                ? "Completaste todo. ¡Muy bien!"
                : `Marcaste ${pasosHechos} de ${pasos.length} como hechos. Podés terminar igual o volver a los que faltan.`}
            </p>
          </div>
        )}
        <div className="flex flex-col gap-2.5">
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
          className="corte corte-blanco mx-2 flex min-h-16 items-center justify-center gap-3 font-display text-3xl uppercase leading-none text-blue disabled:cursor-not-allowed disabled:opacity-70"
        >
          {pending ? <Loader2 className="h-6 w-6 animate-spin" /> : <Check className="h-6 w-6" strokeWidth={2.5} />}
          Terminar entrenamiento
        </button>
      </div>

      {entrenando && (
        <div className="flex items-center justify-between gap-6 px-2 pb-24 pt-2">
          <button type="button" onClick={() => setPaso(paso - 1)} disabled={paso === 0} className={`${BOTON_PASO} disabled:invisible`}>
            <ChevronLeft className="h-5 w-5" />
            Anterior
          </button>
          {paso < pasos.length && (
            <button type="button" onClick={() => setPaso(paso + 1)} className={BOTON_PASO}>
              {paso === pasos.length - 1 ? "Terminar" : "Siguiente"}
              <ChevronRight className="h-5 w-5" />
            </button>
          )}
        </div>
      )}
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

const BOTON_PASO = "corte corte-tenue flex h-12 items-center gap-2 px-5 font-display text-2xl uppercase leading-none text-ink";

type Paso = {
  clave: string;
  bloque: BloquePlanificado;
  ejercicios: EjercicioPlanificado[];
  /** Posición del primero entre todos los ejercicios del día, desde 1. */
  desde: number;
};

/** El día en pantallas: un bloque con reloj entero, o cada ejercicio (o grupo alternado) de un bloque normal. */
function armarPasos(plan: BloquePlanificado[]): Paso[] {
  let desde = 1;
  const pasos: Paso[] = [];
  for (const bloque of plan) {
    if (bloque.ejercicios.length === 0) continue;
    for (const ejercicios of esCronometrada(bloque.modalidad) ? [bloque.ejercicios] : agruparEnCorridas(bloque.ejercicios)) {
      pasos.push({ clave: ejercicios[0].id, bloque, ejercicios, desde });
      desde += ejercicios.length;
    }
  }
  return pasos;
}

function rotuloPaso({ desde, ejercicios }: Paso, total: number): string {
  return ejercicios.length === 1
    ? `Ejercicio ${desde} de ${total}`
    : `Ejercicios ${desde} a ${desde + ejercicios.length - 1} de ${total}`;
}

function pasoHecho(
  { bloque, ejercicios }: Paso,
  valores: Record<string, ValorSerie>,
  resultados: Record<string, ResultadoBloque>,
): boolean {
  if (esCronometrada(bloque.modalidad)) return Boolean(resultados[bloque.id]);
  return ejercicios.every((ej) =>
    Array.from({ length: ej.series }, (_, i) => valores[`${ej.id}-${i + 1}`]).every((v) => v?.completa),
  );
}

/** El instante (ms) dentro de `segundos`. Se llama desde el manejador del toque, nunca durante el render. */
function instanteDentroDe(segundos: number): number {
  return Date.now() + segundos * 1000;
}
