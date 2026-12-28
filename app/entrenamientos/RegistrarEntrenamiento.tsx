"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal, flushSync } from "react-dom";
import { useActionState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AlertCircle, ArrowRight, Check, Flag, PencilLine, Play, X } from "lucide-react";
import type { BloquePlanificado, EjercicioPlanificado, MediaEjercicio, UltimoRegistroEjercicio } from "@/lib/rutinas";
import { guardarBorradorSesion, leerBorradorSesion, type DetalleEjercicio } from "@/lib/borrador-sesion";
import { aSegundos, partirTiempo, repeticionesDeLaSerie } from "@/lib/repeticiones";
import { parsearBajadas, sufijoBajada } from "@/lib/drop-set";
import {
  SERIE_VACIA,
  claveDeSerie,
  faltaCargar,
  kilosSugeridosDeTodas,
  textoDeCarga,
  tramosDe,
  type ValorSerie,
  type ValoresCargados,
} from "@/lib/registro-serie";
import {
  descansoAlMarcar,
  ejercicioHecho,
  ejercicioQueSigue,
  serieQueSigue,
  seriesHechas,
  unidadQueSigue,
  unidadesDe,
  type Unidad,
} from "@/lib/recorrido-sesion";
import { vibrar } from "@/lib/haptics";
import { EASE_OUT, MOTION_DURATION } from "@/lib/motion";
import { prepararSonido } from "@/lib/sonido";
import {
  firmaBloque,
  type BloqueRegistrado,
  type EjecucionEnCurso,
  type ResultadoBloque,
} from "@/lib/bloques-cronometrados";
import { useEsCompu } from "@/hooks/useEsCompu";
import { PortalCuerpo } from "@/components/PortalCuerpo";
import { Toque } from "@/components/Toque";
import { BarraTeclado, manejarEnterEnFormulario } from "@/components/BarraTeclado";
import { AvisoDelProfe } from "@/components/conversacion/AvisoDelProfe";
import { useMensajesDelDia } from "@/components/conversacion/MensajesDelDia";
import { detalleBloque } from "@/components/ritmo/Sesion";
import { BarraAccion, type Accion } from "./BarraAccion";
import { BloqueCronometrado } from "./BloqueCronometrado";
import { CabeceraSesion } from "./CabeceraSesion";
import { FilaUnidad } from "./FilaUnidad";
import { HojaDuracionManual } from "./HojaDuracionManual";
import type { Descanso } from "./PanelDescanso";
import { PanelSeries } from "./PanelSeries";
import { guardarSesionAction, type GuardarSesionState } from "./actions";

type UnidadDia = Unidad<EjercicioPlanificado>;

/** Lo que ocupa la cabecera fija: al ir a un ejercicio tiene que quedar justo abajo. */
const MARGEN_CABECERA = "scroll-mt-[calc(6.375rem+env(safe-area-inset-top))] lg:scroll-mt-32";

/** A dónde ir al abrir una unidad: si es la primera de su bloque, al título del bloque. */
function anclaDe(unidades: UnidadDia[], id: string): string {
  const unidad = unidades.find((u) => u.id === id);
  const primera = unidades.find((u) => u.bloqueId === unidad?.bloqueId);
  return unidad && primera?.id === id ? `bloque-${unidad.bloqueId}` : `unidad-${id}`;
}

/**
 * El día del alumno, en dos momentos. Antes de empezar es la lista de lo que
 * viene, debajo de la portada. Entrenando (`entrenando`) es una herramienta: la
 * lista sigue ahí, pero el ejercicio en curso está abierto y un solo botón,
 * siempre en el mismo lugar, va llevando de serie en serie hasta terminar.
 */
export function RegistrarEntrenamiento({
  diaId,
  plan,
  ultimosRegistros,
  ultimosBloques = {},
  vistaPrevia = false,
  titulo = "",
  entrenando = false,
  onEntrenar,
  ranuraEmpezar = null,
  alTerminarDemo,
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
  /** Qué día es ("Día 2"), para la cabecera fija. */
  titulo?: string;
  /** Con el modo entrenamiento abierto quien lo contiene esconde la portada y la semana. */
  entrenando?: boolean;
  onEntrenar?: (entrenando: boolean) => void;
  /** Dónde va el botón de empezar (adentro de la portada). */
  ranuraEmpezar?: HTMLElement | null;
  /** En /demo se puede probar todo, pero terminar no manda nada al servidor: avisa acá. */
  alTerminarDemo?: () => void;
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

  // Inputs controlados (no defaultValue/uncontrolled): React resetea los
  // <input> de un <form action={...}> a su defaultValue después de CADA
  // submit, incluso si el server action devuelve un error. Como ahora
  // "terminar entrenamiento" exige que todo esté cargado, un intento
  // fallido con inputs sin controlar le borraba al alumno todo lo que ya
  // había tipeado. Con estado propio, el valor sobrevive al re-render que
  // dispara el error.
  const [valores, setValores] = useState<ValoresCargados>(() => {
    const iniciales: ValoresCargados = {};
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
            segundos: duracion && porTiempo ? String(duracion.segundos).padStart(2, "0") : "",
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

  const bloques = plan.filter((b) => b.ejercicios.length > 0);
  const unidades = unidadesDe(bloques);
  // Lo que está abierto en la lista; null = nada, sólo queda cerrar el entrenamiento.
  const [unidadAbierta, setUnidadAbierta] = useState<string | null>(unidades[0]?.id ?? null);
  // Lo que el alumno eligió a mano; sin elegir, manda lo que sigue según lo marcado.
  const [ejercicioElegido, setEjercicioElegido] = useState<Record<string, string | null>>({});
  // El AMRAP/EMOM con la pantalla del reloj abierta.
  const [relojAbierto, setRelojAbierto] = useState<string | null>(null);

  // Al abrir otra cosa se cierra la de arriba y todo se corre: se acomoda antes
  // de pintar, así lo nuevo aparece en su lugar en vez de saltar.
  const [destino, setDestino] = useState<{ ancla: string } | null>(null);
  useLayoutEffect(() => {
    if (!destino) return;
    const ancla = document.getElementById(destino.ancla);
    ancla?.scrollIntoView({ block: "start", behavior: "instant" });
    // Si el tablero de carga no llegó a entrar (una biserie, un nombre largo), se baja lo justo: es lo que se usa.
    const tablero = Array.from(ancla?.querySelectorAll<HTMLElement>("[data-serie-abierta]") ?? []).find((el) => el.offsetParent !== null);
    tablero?.scrollIntoView({ block: "nearest", behavior: "instant" });
  }, [destino]);

  /** Abre una unidad (o el cierre, con null) en modo entrenamiento. */
  function abrir(id: string | null) {
    if (!vistaPrevia) setDestino({ ancla: id === null ? "cierre-sesion" : anclaDe(unidades, id) });
    setUnidadAbierta(id);
    onEntrenar?.(true);
  }

  function volverAlDia() {
    onEntrenar?.(false);
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function alEnviar(e: React.FormEvent<HTMLFormElement>) {
    if (alTerminarDemo) {
      e.preventDefault();
      alTerminarDemo();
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
    const delDia = unidadesDe(plan);
    const pendiente = unidadQueSigue(delDia, null, (u) => unidadHecha(u, borrador?.valores ?? {}, borrador?.resultadosBloque ?? {}));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- se lee lo guardado una sola vez, al montar
    if (borrador) setUnidadAbierta(pendiente?.id ?? null);
    // Con el cronómetro andando se vuelve derecho al entrenamiento, no a la portada.
    if (typeof borrador?.inicioMs === "number") onEntrenar?.(true);
    // Desde el Inicio: ?empezar=1 arranca el cronómetro y ?bloque=<id> abre ese bloque. Se leen una sola vez.
    const url = new URL(window.location.href);
    const empezar = url.searchParams.get("empezar") === "1" && url.searchParams.get("dia") === diaId;
    const pedida = delDia.find((u) => u.bloqueId === url.searchParams.get("bloque")) ?? (empezar ? pendiente : null);
    if (empezar || url.searchParams.has("bloque")) {
      url.searchParams.delete("empezar");
      url.searchParams.delete("bloque");
      window.history.replaceState(window.history.state, "", url.toString());
      if (pedida) {
        setDestino({ ancla: anclaDe(delDia, pedida.id) });
        setUnidadAbierta(pedida.id);
        onEntrenar?.(true);
      }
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
  }, [diaId, vistaPrevia, plan, onEntrenar]);

  // Cada tecleo queda guardado: si el alumno cierra el navegador o cambia de
  // pestaña a mitad de carga, al volver sigue todo tal cual lo dejó.
  useEffect(() => {
    if (vistaPrevia) return;
    guardarBorradorSesion(diaId, { valores, detalleEjercicio, comentarioSesion, ejecuciones, resultadosBloque, inicioMs, pausadoMs });
  }, [diaId, vistaPrevia, valores, detalleEjercicio, comentarioSesion, ejecuciones, resultadosBloque, inicioMs, pausadoMs]);

  function actualizarValor(clave: string, campo: keyof ValorSerie, valor: string) {
    setValores((prev) => ({ ...prev, [clave]: { ...(prev[clave] ?? SERIE_VACIA), [campo]: valor } }));
  }

  // Descanso entre series en curso, o null. Los − / + ajustan sólo este: el de cada ejercicio lo define el profe.
  const [descanso, setDescanso] = useState<Descanso | null>(null);
  const cerrarDescanso = useCallback(() => setDescanso(null), []);

  const mensajes = useMensajesDelDia();
  const delProfeDe = (ej: EjercicioPlanificado) => mensajes?.pesoSugeridoPara(ej.ejercicioId) ?? null;
  const sugeridoDe = (ej: EjercicioPlanificado, numeroSerie: number, bajada: number | null) =>
    kilosSugeridosDeTodas({
      ejercicio: ej,
      valores,
      anteriores: ultimosRegistros[ej.ejercicioId]?.series ?? [],
      delProfe: delProfeDe(ej),
    })[claveDeSerie(ej.id, numeroSerie, bajada)] ?? null;

  /**
   * Marca (o desmarca) una serie. Al marcarla se cargan los kilos sugeridos que
   * no tocó —los mismos que dice el botón—, arranca el descanso si corresponde y
   * se pasa a la serie que sigue. Las bajadas de un drop set no se marcan por
   * separado: entre ellas no se descansa.
   */
  function marcarSerie(unidad: UnidadDia, ej: EjercicioPlanificado, numeroSerie: number, hecha: boolean) {
    const nuevos = { ...valores };
    if (hecha) {
      for (const bajada of tramosDe(ej)) {
        const clave = claveDeSerie(ej.id, numeroSerie, bajada);
        const sugerido = nuevos[clave]?.peso ? null : sugeridoDe(ej, numeroSerie, bajada);
        if (sugerido !== null) nuevos[clave] = { ...(nuevos[clave] ?? SERIE_VACIA), peso: String(sugerido) };
      }
    }
    const claveSerie = claveDeSerie(ej.id, numeroSerie);
    nuevos[claveSerie] = { ...(nuevos[claveSerie] ?? SERIE_VACIA), completa: hecha ? "1" : "" };
    setValores(nuevos);
    const termino = unidad.ejercicios.every((e) => ejercicioHecho(e, nuevos));
    setEjercicioElegido((prev) => ({ ...prev, [unidad.id]: hecha && !termino ? null : ej.id }));

    const quedaAlgo = unidades.some((u) => !unidadHecha(u, nuevos, resultadosBloque));
    const segundos = hecha && quedaAlgo ? descansoAlMarcar(unidad.ejercicios, numeroSerie, nuevos) : null;
    if (hecha) vibrar();
    if (segundos !== null) prepararSonido(); // el toque habilita el audio en Safari
    setDescanso(segundos === null ? null : { fin: instanteDentroDe(segundos), duracion: segundos });
  }

  // La serie abierta tiene que quedar a la vista entre la cabecera y el botón de abajo.
  const formularioRef = useRef<HTMLDivElement>(null);
  const lugar = Object.values(valores).filter((v) => v.completa).length;
  const lugarAntes = useRef(lugar);
  useEffect(() => {
    if (lugarAntes.current === lugar) return;
    lugarAntes.current = lugar;
    if (!entrenando) return;
    const abiertas = formularioRef.current?.querySelectorAll<HTMLElement>("[data-serie-abierta]") ?? [];
    Array.from(abiertas)
      .find((el) => el.offsetParent !== null)
      ?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [lugar, entrenando]);

  function actualizarDetalle(ejercicioId: string, campo: "rpe" | "comentario" | "ficha", valor: number | string | null) {
    setDetalleEjercicio((prev) => ({
      ...prev,
      [ejercicioId]: { ...prev[ejercicioId], [campo]: valor },
    }));
  }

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
  const hecha = (u: UnidadDia) => unidadHecha(u, valores, resultadosBloque);
  const avanceDe = (u: UnidadDia, ej: EjercicioPlanificado) =>
    u.tipo === "reloj" ? (hecha(u) ? 1 : 0) : seriesHechas(ej, valores) / Math.max(1, ej.series);
  const totalHechos = unidades.reduce((suma, u) => suma + u.ejercicios.filter((e) => avanceDe(u, e) === 1).length, 0);
  const todoHecho = unidades.every(hecha);
  const conAlgoAbierto = entrenando || vistaPrevia;

  /** El ejercicio a la vista de una unidad: el que eligió o, en una biserie, el que toca alternando. */
  function activoDe(u: UnidadDia): EjercicioPlanificado {
    return (
      u.ejercicios.find((e) => e.id === ejercicioElegido[u.id]) ??
      ejercicioQueSigue(u.ejercicios, valores) ??
      u.ejercicios[u.ejercicios.length - 1]
    );
  }

  function ampliarMedia(media: MediaEjercicio, nombreEjercicio: string, disparador: HTMLElement) {
    focoPrevioRef.current = disparador;
    setMediaAmpliada({ media, nombreEjercicio });
  }

  /** Lo que hace el botón principal ahora mismo. */
  function accionActual(): Accion {
    const abierta = unidades.find((u) => u.id === unidadAbierta);

    if (abierta?.tipo === "reloj" && !hecha(abierta)) {
      const tipo = bloques.find((b) => b.id === abierta.id)?.modalidad === "emom" ? "EMOM" : "AMRAP";
      return {
        etiqueta: ejecuciones[abierta.id] ? "Volver al reloj" : `Empezar ${tipo}`,
        tono: "rojo",
        icono: <Play className="h-6 w-6 fill-current" />,
        alTocar: () => setRelojAbierto(abierta.id),
      };
    }

    if (abierta?.tipo === "series") {
      const ej = activoDe(abierta);
      const serie = serieQueSigue(ej, valores);
      if (serie !== null && faltaCargar(ej, valores, serie)) {
        return {
          etiqueta: ej.tipoMedida === "tiempo" ? "Anotá el tiempo" : "Anotá las reps",
          contexto: `Serie ${serie}, ${ej.nombre}`,
          tono: "tenue",
          icono: <PencilLine className="h-6 w-6" />,
          alTocar: () => enfocarPrimerVacio(),
        };
      }
      if (serie !== null) {
        return {
          etiqueta: `Serie ${serie} lista`,
          contexto: ej.nombre,
          // En un drop set la cuenta entera no entra en el botón: está recién arriba, en la serie abierta.
          detalle:
            tramosDe(ej).length > 1
              ? `${tramosDe(ej).length} bajadas`
              : textoDeCarga(ej, valores, serie, (bajada) => sugeridoDe(ej, serie, bajada)),
          tono: "verde",
          icono: <Check className="h-7 w-7" strokeWidth={3} />,
          alTocar: () => marcarSerie(abierta, ej, serie, true),
        };
      }
      // Terminó éste, pero al compañero de biserie todavía le faltan series.
      const companero = ejercicioQueSigue(abierta.ejercicios, valores);
      if (companero) {
        return {
          etiqueta: "Seguir",
          contexto: companero.nombre,
          tono: "blanco",
          icono: <ArrowRight className="h-7 w-7" strokeWidth={2.5} />,
          alTocar: () => setEjercicioElegido((prev) => ({ ...prev, [abierta.id]: null })),
        };
      }
    }

    const sigue = unidadQueSigue(unidades, unidadAbierta, hecha);
    if (sigue) {
      return {
        etiqueta: "Siguiente",
        contexto: sigue.tipo === "reloj" ? bloques.find((b) => b.id === sigue.id)?.nombre : sigue.ejercicios.map((e) => e.nombre).join(" + "),
        tono: "blanco",
        icono: <ArrowRight className="h-7 w-7" strokeWidth={2.5} />,
        alTocar: () => abrir(sigue.id),
      };
    }
    if (unidadAbierta !== null) {
      return {
        etiqueta: "Todo hecho",
        contexto: "Contale al profe cómo te fue y terminá",
        tono: "verde",
        icono: <Flag className="h-6 w-6 fill-current" />,
        alTocar: () => abrir(null),
      };
    }
    return {
      etiqueta: "Terminar entrenamiento",
      tono: "verde",
      icono: <Check className="h-7 w-7" strokeWidth={3} />,
      ocupada: pending,
      alTocar: () => document.querySelector<HTMLFormElement>("form[data-entrenando]")?.requestSubmit(),
    };
  }

  const enCompu = useEsCompu();
  const barra = (
    <BarraAccion accion={accionActual()} descanso={descanso} onCambiarDescanso={setDescanso} onCerrarDescanso={cerrarDescanso} />
  );
  // En compu (y en la vista previa del profe) el botón va adentro del ejercicio; en el celular, fijo abajo.
  const accionAdentro = vistaPrevia ? barra : enCompu && entrenando ? <div className="sticky bottom-4 z-10">{barra}</div> : undefined;

  function contenidoDe(unidad: UnidadDia, bloque: BloquePlanificado): ReactNode {
    const accion = unidad.id === unidadAbierta ? accionAdentro : undefined;
    if (unidad.tipo === "reloj") {
      return (
        <div className="flex flex-col gap-4">
          <BloqueCronometrado
            bloque={bloque}
            ejecucion={ejecuciones[bloque.id] ?? null}
            resultado={resultadosBloque[bloque.id] ?? null}
            anterior={ultimosBloques[firmaBloque(bloque, bloque.ejercicios)] ?? null}
            modoAbierto={relojAbierto === bloque.id}
            accion={
              vistaPrevia ? (
                // Probar el reloj no es cargar nada: acá sí responde aunque el formulario esté deshabilitado.
                <Toque
                  onTocar={() => setRelojAbierto(bloque.id)}
                  className="corte flex min-h-16 cursor-pointer items-center justify-center gap-3 font-display text-2xl uppercase leading-none text-ink"
                >
                  <Play className="h-6 w-6 fill-current" />
                  Probar el reloj
                </Toque>
              ) : (
                accion
              )
            }
            onAbrirModo={() => setRelojAbierto(bloque.id)}
            onCerrarModo={() => setRelojAbierto(null)}
            onCambiarEjecucion={(ejecucion) => {
              // Arrancar el reloj termina el descanso: dos cuentas a la vez confunden.
              if (ejecucion) cerrarDescanso();
              cambiarEjecucion(bloque.id, ejecucion);
            }}
            onGuardarResultado={(resultado) => cambiarResultado(bloque.id, resultado)}
            onCambiarDetalle={(cambios) => cambiarResultado(bloque.id, cambios)}
            onBorrarResultado={() => {
              cambiarResultado(bloque.id, null);
              cambiarEjecucion(bloque.id, null);
            }}
            onAmpliarMedia={ampliarMedia}
          />
          <AvisoDelProfe rutinaBloqueId={bloque.id} conSugerencia={false} />
        </div>
      );
    }
    return (
      <PanelSeries
        ejercicios={unidad.ejercicios}
        activoId={activoDe(unidad).id}
        ultimosRegistros={ultimosRegistros}
        valores={valores}
        detalleEjercicio={detalleEjercicio}
        delProfeDe={delProfeDe}
        accion={accion}
        onElegirEjercicio={(id) => setEjercicioElegido((prev) => ({ ...prev, [unidad.id]: id }))}
        onMarcarSerie={(ej, n, si) => marcarSerie(unidad, ej, n, si)}
        onCambiarValor={actualizarValor}
        onCambiarDetalle={actualizarDetalle}
        onAmpliarMedia={ampliarMedia}
      />
    );
  }

  const contenido = (
    <div ref={formularioRef} className="flex min-w-0 flex-col gap-6">
      <input type="hidden" name="diaId" value={diaId} />
      {inicioMs === null && typeof duracionManual === "number" && (
        <input type="hidden" name="duracionSegundos" value={duracionManual} />
      )}

      {entrenando && (
        <CabeceraSesion
          titulo={titulo}
          hechos={totalHechos}
          total={ejercicios.length}
          bloques={bloques.map((b) => ({
            id: b.id,
            ejercicios: unidades
              .filter((u) => u.bloqueId === b.id)
              .flatMap((u) => u.ejercicios.map((e) => ({ id: e.id, avance: avanceDe(u, e), activo: u.id === unidadAbierta }))),
          }))}
          cronometro={cronometro}
          onCambiarCronometro={cambiarCronometro}
          onSalir={volverAlDia}
        />
      )}

      {/* Antes de empezar, en compu, los bloques van de a dos: se ve el día entero sin bajar. */}
      <div className={conAlgoAbierto ? "flex flex-col gap-7" : "lg:columns-2 lg:gap-12"}>
        {bloques.map((bloque) => (
          <section
            key={bloque.id}
            id={`bloque-${bloque.id}`}
            className={`flex min-w-0 flex-col gap-2 ${MARGEN_CABECERA} ${conAlgoAbierto ? "" : "break-inside-avoid pb-8"}`}
          >
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="min-w-0 truncate font-display text-[1.75rem] leading-none text-ink">{bloque.nombre}</h2>
              <span className="shrink-0 text-sm text-muted">{detalleBloque(bloque)}</span>
            </div>
            <div className="flex flex-col gap-1">
              {unidades
                .filter((u) => u.bloqueId === bloque.id)
                .map((unidad) => {
                  const abierta = conAlgoAbierto && unidad.id === unidadAbierta;
                  return (
                    <div key={unidad.id} id={`unidad-${unidad.id}`} className={MARGEN_CABECERA}>
                      {!abierta && (
                        <FilaUnidad
                          unidad={unidad}
                          bloque={bloque}
                          hecha={hecha(unidad)}
                          valores={valores}
                          ultimosRegistros={ultimosRegistros}
                          onAbrir={() => abrir(unidad.id)}
                        />
                      )}
                      {/* Cerrado se OCULTA, no se desmonta: el día se envía leyendo el DOM
                          (FormData) y desmontar lo cerrado perdía en silencio lo cargado. */}
                      <div hidden={!abierta} className="ejercicio-activo panel-entra">
                        {contenidoDe(unidad, bloque)}
                      </div>
                    </div>
                  );
                })}
            </div>
          </section>
        ))}
      </div>

      <section id="cierre-sesion" hidden={!conAlgoAbierto} className={MARGEN_CABECERA}>
        <div className="flex flex-col gap-4 border-t border-ink/10 pt-7">
          <label htmlFor="comentarioSesion" className="font-display text-4xl uppercase leading-none text-ink">
            ¿Cómo te sentiste hoy?
          </label>
          <textarea
            id="comentarioSesion"
            name="comentarioSesion"
            value={comentarioSesion}
            onChange={(e) => setComentarioSesion(e.target.value)}
            placeholder="Contale al profe si tuviste algún dolor, malestar o algo para destacar del entrenamiento de hoy."
            rows={3}
            className="w-full rounded-2xl bg-surface px-4 py-3 text-base text-ink outline-none transition-shadow placeholder:text-muted focus:ring-2 focus:ring-ink"
          />

          {state?.ok === false && (
            <p role="alert" className="flex items-center gap-3 rounded-xl bg-surface p-4 text-base text-danger">
              <AlertCircle className="h-5 w-5 shrink-0" />
              {state.error}
            </p>
          )}

          {/* En el celular, con todo hecho y esto a la vista, terminar ya está en el botón de abajo. */}
          <button
            type="submit"
            disabled={pending}
            className={`corte min-h-16 items-center justify-center gap-2.5 px-4 font-display text-[1.6rem] leading-none disabled:opacity-70 lg:max-w-md ${
              todoHecho ? "corte-hecho" : "corte-tenue text-ink"
            } ${todoHecho && unidadAbierta === null ? "hidden lg:flex" : "flex"}`}
          >
            <Check className="h-6 w-6" strokeWidth={2.5} />
            Terminar entrenamiento
          </button>
          {!todoHecho && !vistaPrevia && (
            <p className="text-sm text-muted">
              {ejercicios.length - totalHechos === 1 ? "Falta 1 ejercicio por marcar." : `Faltan ${ejercicios.length - totalHechos} ejercicios por marcar.`}
            </p>
          )}
        </div>
      </section>
    </div>
  );

  return (
    <>
    {vistaPrevia ? (
      <fieldset disabled className="m-0 flex min-w-0 flex-col gap-4 border-0 p-0">
        {contenido}
      </fieldset>
    ) : (
      <form
        ref={formRef}
        action={action}
        onSubmit={alEnviar}
        onKeyDown={manejarEnterEnFormulario}
        data-entrenando={entrenando || undefined}
        className={entrenando ? "pb-52 lg:mx-auto lg:w-full lg:max-w-5xl lg:pb-12" : undefined}
      >
        {contenido}
      </form>
    )}
    {ranuraEmpezar &&
      !entrenando &&
      createPortal(
        <button
          type="button"
          onClick={() => {
            // Date.now() en el manejador del toque, nunca durante el render.
            if (inicioMs === null) cambiarCronometro({ inicioMs: Date.now(), pausadoMs: null });
            abrir(todoHecho ? null : unidadAbierta);
          }}
          className="corte corte-hecho flex min-h-16 w-full items-center justify-center gap-3 px-5 font-display text-[1.6rem] leading-none lg:w-auto lg:min-w-80"
        >
          <Play className="h-6 w-6 fill-current" />
          {inicioMs === null && totalHechos === 0 ? "Empezar entrenamiento" : "Seguir entrenando"}
        </button>,
        ranuraEmpezar,
      )}
    {entrenando && !enCompu && (
      <PortalCuerpo>
        <div className="barra-entrenamiento">{barra}</div>
      </PortalCuerpo>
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

function unidadHecha(unidad: UnidadDia, valores: ValoresCargados, resultados: Record<string, ResultadoBloque>): boolean {
  if (unidad.tipo === "reloj") return Boolean(resultados[unidad.id]);
  return unidad.ejercicios.every((ej) => ejercicioHecho(ej, valores));
}

/** El instante (ms) dentro de `segundos`. Se llama desde el manejador del toque, nunca durante el render. */
function instanteDentroDe(segundos: number): number {
  return Date.now() + segundos * 1000;
}

/** Lleva el cursor (y el teclado numérico) al primer casillero vacío de la serie abierta. */
function enfocarPrimerVacio() {
  const campos = document.querySelectorAll<HTMLInputElement>('[data-entrenando] [data-serie-abierta] input[inputmode="numeric"]');
  const visibles = Array.from(campos).filter((campo) => campo.offsetParent !== null);
  (visibles.find((campo) => campo.value === "") ?? visibles[0])?.focus();
}
