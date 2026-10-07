"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  consultarConversacionDelDia,
  consultarSugerenciasDePeso,
  marcarConversacionLeida,
  suscribirMensajesDelAlumno,
} from "@/lib/conversaciones-datos";
import { anclasSinLeer } from "@/lib/avisos-profe";
import {
  agregarMensaje,
  pesoSugeridoVigente,
  tieneSinLeer,
  type AnclaMensaje,
  type LadoConversacion,
  type MensajeConversacion,
} from "@/lib/conversaciones";
import { useConversacionesAlumno } from "./ProveedorConversacionesAlumno";

/** El ejercicio o bloque al que se filtra el hilo del día. */
export type AnclaFiltro = Pick<AnclaMensaje, "rutinaEjercicioId" | "rutinaBloqueId">;

type Contexto = {
  diaId: string;
  alumnoId: string;
  lado: LadoConversacion;
  cargando: boolean;
  errorCarga: boolean;
  mensajes: MensajeConversacion[];
  agregar: (mensaje: MensajeConversacion) => void;
  /** Si no es null, el hilo muestra solo lo de ese ejercicio o bloque. */
  filtro: AnclaFiltro | null;
  abrirHilo: (ancla: AnclaFiltro) => void;
  limpiarFiltro: () => void;
  /** El peso que el profe sugirió para ese ejercicio del catálogo y todavía vale (en cualquier día), o null. */
  pesoSugeridoPara: (ejercicioId: string) => number | null;
  /**
   * Ejercicios y bloques (ids de rutina) con una respuesta del profe que el alumno
   * todavía no vio. No hay lectura por ejercicio: se limpia todo junto cuando el
   * hilo del día se abre o queda a la vista, igual que el puntito del día.
   */
  anclasSinLeer: ReadonlySet<string>;
  /** El hilo del día está a la vista (o se abrió): se dan por vistas las respuestas. */
  marcarHiloVisto: () => void;
  /** Nombre del ejercicio o bloque (de un mensaje o del filtro), o null si no tiene ancla (o el ejercicio ya no está). */
  nombreDeAncla: (ancla: { rutinaEjercicioId?: string | null; rutinaBloqueId?: string | null }) => string | null;
};

const ContextoMensajes = createContext<Contexto | null>(null);

/** Id del hilo en la página: "Responder" baja hasta él. */
export const ID_HILO_DEL_DIA = "conversacion-del-dia";

/**
 * Los mensajes de UN día, cargados una sola vez y compartidos entre el hilo
 * general (`ConversacionDelDia`), el renglón "Rami: …" de cada ejercicio y el
 * panel del profe. Carga y escucha con el cliente del navegador (sesión + RLS):
 * lo ve solo quien corresponde. Mientras está a la vista, lo que llega del otro
 * lado se marca como leído (se lee todo el día junto; no hay lectura por ejercicio).
 *
 * Sin `alumnoId` (vista previa del profe) no hace nada: los componentes que lo
 * leen devuelven null.
 */
export function ProveedorMensajesDia({
  diaId,
  alumnoId,
  lado,
  nombresAncla = {},
  children,
}: {
  diaId: string;
  alumnoId: string | null;
  lado: LadoConversacion;
  /** id de rutina_ejercicio o rutina_bloque → nombre, para rotular los mensajes. */
  nombresAncla?: Record<string, string>;
  children: React.ReactNode;
}) {
  const { alAbrirDia, alLeerDia } = useConversacionesAlumno();
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState(false);
  const [mensajes, setMensajes] = useState<MensajeConversacion[]>([]);
  const [filtro, setFiltro] = useState<AnclaFiltro | null>(null);
  // Puntitos por ejercicio: se calculan con la lectura anterior, antes de marcar el día como leído.
  const [sinLeerPorAncla, setSinLeerPorAncla] = useState<ReadonlySet<string>>(() => new Set());
  const hiloVisto = useRef(false);
  // Sugerencias de peso de TODAS las conversaciones vigentes: la próxima vez que
  // haga el ejercicio, en cualquier día o semana, el alumno las ve.
  const [sugerencias, setSugerencias] = useState<MensajeConversacion[]>([]);
  const [sesionesPorEjercicio, setSesionesPorEjercicio] = useState<Record<string, string[]>>({});

  // Cada día es una conversación distinta: al cambiar de día se empieza de cero.
  useEffect(() => {
    const supabase = createClient();
    if (!alumnoId || !supabase) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- sin Supabase o sin alumno no hay nada que cargar
      setCargando(false);
      return;
    }
    let vigente = true;
    setCargando(true);
    setErrorCarga(false);
    setMensajes([]);
    setFiltro(null);
    setSinLeerPorAncla(new Set());
    hiloVisto.current = false;

    const soltarDia = lado === "alumno" ? alAbrirDia(diaId) : () => {};

    function marcarLeida() {
      if (!supabase) return;
      marcarConversacionLeida(supabase, diaId, lado).catch(() => {});
      if (lado === "alumno") alLeerDia(diaId);
    }

    consultarConversacionDelDia(supabase, diaId)
      .then(({ conversacion: c, mensajes: m }) => {
        if (!vigente) return;
        setMensajes(m);
        if (c && tieneSinLeer(c, lado)) {
          if (lado === "alumno" && !hiloVisto.current) setSinLeerPorAncla(anclasSinLeer(m, c.leidaAlumnoAt));
          marcarLeida();
        }
      })
      .catch(() => vigente && setErrorCarga(true))
      .finally(() => vigente && setCargando(false));

    if (lado === "alumno") {
      consultarSugerenciasDePeso(supabase, alumnoId)
        .then(({ mensajes: m, sesionesPorEjercicio: s }) => {
          if (!vigente) return;
          setSugerencias(m);
          setSesionesPorEjercicio(s);
        })
        .catch(() => {});
    }

    const dejarDeEscuchar = suscribirMensajesDelAlumno(supabase, alumnoId, (mensaje) => {
      if (!vigente) return;
      // Una sugerencia de peso vale en cualquier día, no solo en el que está abierto.
      if (lado === "alumno" && mensaje.autor === "profe" && mensaje.pesoSugerido !== null && mensaje.ejercicioIdAncla) {
        setSugerencias((actual) => agregarMensaje(actual, mensaje));
      }
      if (mensaje.diaId !== diaId) return;
      setMensajes((actual) => agregarMensaje(actual, mensaje));
      if (lado === "alumno" && mensaje.autor === "profe" && !hiloVisto.current) {
        const ancla = mensaje.rutinaEjercicioId ?? mensaje.rutinaBloqueId;
        if (ancla) setSinLeerPorAncla((actual) => new Set(actual).add(ancla));
      }
      // Está a la vista: lo del otro lado se lee al llegar.
      if (mensaje.autor !== lado) marcarLeida();
    });

    return () => {
      vigente = false;
      soltarDia();
      dejarDeEscuchar();
    };
  }, [diaId, alumnoId, lado, alAbrirDia, alLeerDia]);

  const agregar = useCallback((mensaje: MensajeConversacion) => {
    setMensajes((actual) => agregarMensaje(actual, mensaje));
  }, []);

  const marcarHiloVisto = useCallback(() => {
    hiloVisto.current = true;
    setSinLeerPorAncla((actual) => (actual.size === 0 ? actual : new Set()));
  }, []);

  const abrirHilo = useCallback((ancla: AnclaFiltro) => {
    setFiltro(ancla);
    marcarHiloVisto();
    // Después de que el hilo se vuelva a pintar con el filtro.
    requestAnimationFrame(() => {
      const hilo = document.getElementById(ID_HILO_DEL_DIA);
      hilo?.scrollIntoView({ block: "center", behavior: "smooth" });
      hilo?.querySelector("textarea")?.focus({ preventScroll: true });
    });
  }, [marcarHiloVisto]);

  const limpiarFiltro = useCallback(() => setFiltro(null), []);

  // `nombresAncla` se arma de nuevo en cada render del padre: se compara por contenido.
  const claveNombres = JSON.stringify(nombresAncla);

  const pesoSugeridoPara = useCallback(
    (ejercicioId: string) => pesoSugeridoVigente(sugerencias, ejercicioId, sesionesPorEjercicio[ejercicioId] ?? []),
    [sugerencias, sesionesPorEjercicio],
  );

  const valor = useMemo<Contexto | null>(
    () =>
      alumnoId
        ? {
            diaId,
            alumnoId,
            lado,
            cargando,
            errorCarga,
            mensajes,
            agregar,
            filtro,
            abrirHilo,
            limpiarFiltro,
            pesoSugeridoPara,
            anclasSinLeer: sinLeerPorAncla,
            marcarHiloVisto,
            nombreDeAncla: (a) =>
              (a.rutinaEjercicioId && nombresAncla[a.rutinaEjercicioId]) ||
              (a.rutinaBloqueId && nombresAncla[a.rutinaBloqueId]) ||
              null,
          }
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- los nombres entran por `claveNombres`
    [diaId, alumnoId, lado, cargando, errorCarga, mensajes, agregar, filtro, abrirHilo, limpiarFiltro, pesoSugeridoPara, sinLeerPorAncla, marcarHiloVisto, claveNombres],
  );

  return <ContextoMensajes value={valor}>{children}</ContextoMensajes>;
}

/** Los mensajes del día, o null si no hay proveedor (vista previa del profe, otras pantallas). */
export function useMensajesDelDia(): Contexto | null {
  return useContext(ContextoMensajes);
}
