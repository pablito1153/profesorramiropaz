"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { consultarSugerenciasDePeso, listarMensajes, suscribirConversacion } from "@/lib/conversaciones-datos";
import { anclasSinLeer as calcularAnclasSinLeer } from "@/lib/avisos-profe";
import { unirMensajes } from "@/lib/conversacion-vista";
import {
  pesoSugeridoVigente,
  type AnclaMensaje,
  type EventoMensaje,
  type LadoConversacion,
  type MensajeConversacion,
  type SugerenciaPeso,
} from "@/lib/conversaciones";
import { useConversacionAlumno } from "./ProveedorConversacionAlumno";
import type { Escuchar } from "./useConversacion";

/** El ejercicio o bloque al que se refiere un mensaje. */
export type AnclaFiltro = Pick<AnclaMensaje, "rutinaEjercicioId" | "rutinaBloqueId">;

type Contexto = {
  diaId: string;
  alumnoId: string;
  lado: LadoConversacion;
  cargando: boolean;
  errorCarga: boolean;
  /** Los mensajes de la conversación que son de este día (mensajes anclados y comentarios). */
  mensajes: MensajeConversacion[];
  agregar: (mensaje: MensajeConversacion) => void;
  /** Alumno: abre la conversación con ese ejercicio elegido. Profe: no hace nada (responde en el renglón). */
  abrirHilo: (ancla: AnclaFiltro) => void;
  /** El peso que el profe sugirió para ese ejercicio del catálogo y todavía vale (en cualquier día), o null. */
  pesoSugeridoPara: (ejercicioId: string) => number | null;
  /** Ejercicios y bloques con una respuesta del profe que el alumno todavía no vio (se apagan al leer la conversación). */
  anclasSinLeer: ReadonlySet<string>;
  /** Nombre del ejercicio o bloque, o null si no tiene ancla (o el ejercicio ya no está). */
  nombreDeAncla: (ancla: { rutinaEjercicioId?: string | null; rutinaBloqueId?: string | null }) => string | null;
};

const ContextoMensajes = createContext<Contexto | null>(null);
const VACIO = new Set<string>();

/**
 * Los mensajes de UN día de la conversación, para el renglón "Rami: …" de cada
 * ejercicio (alumno) y la respuesta por ejercicio (profe). La conversación
 * completa vive en el modal / la bandeja; acá solo lo de este día. Del lado
 * del alumno usa el canal único del proveedor; del lado del profe, uno propio.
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
  /** id de rutina_ejercicio o rutina_bloque → nombre. */
  nombresAncla?: Record<string, string>;
  children: React.ReactNode;
}) {
  const delAlumno = useConversacionAlumno();
  const usarCanalDelAlumno = lado === "alumno" && delAlumno.disponible;
  const escucharDelAlumno = delAlumno.escuchar;
  const abrirConversacion = delAlumno.abrir;
  const leidaAlumnoAt = delAlumno.conversacion?.leidaAlumnoAt ?? null;
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState(false);
  const [mensajes, setMensajes] = useState<MensajeConversacion[]>([]);
  const [sugerencias, setSugerencias] = useState<SugerenciaPeso[]>([]);
  const [sesionesPorEjercicio, setSesionesPorEjercicio] = useState<Record<string, string[]>>({});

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

    listarMensajes(supabase, { alumnoId, como: lado, diaId })
      .then((m) => vigente && setMensajes(m))
      .catch(() => vigente && setErrorCarga(true))
      .finally(() => vigente && setCargando(false));

    // Al reconectarse, lo del día que se haya perdido mientras el canal estuvo cortado.
    function recargarDia() {
      if (!supabase || !alumnoId) return;
      listarMensajes(supabase, { alumnoId, como: lado, diaId })
        .then((m) => vigente && setMensajes((actual) => unirMensajes(actual, m)))
        .catch(() => {});
    }

    function traerDelDia(evento: EventoMensaje) {
      if (evento.diaId !== diaId || !supabase || !alumnoId) return;
      listarMensajes(supabase, { alumnoId, como: lado, ids: [evento.id] })
        .then((nuevos) => vigente && setMensajes((actual) => unirMensajes(actual, nuevos)))
        .catch(() => {});
    }

    function cargarSugerencias() {
      if (!supabase || !alumnoId || lado !== "alumno") return;
      consultarSugerenciasDePeso(supabase, alumnoId)
        .then(({ sugerencias: s, sesionesPorEjercicio: p }) => {
          if (!vigente) return;
          setSugerencias(s);
          setSesionesPorEjercicio(p);
        })
        .catch(() => {});
    }
    cargarSugerencias();

    const fuente: Escuchar = usarCanalDelAlumno
      ? escucharDelAlumno
      : (m) => suscribirConversacion(supabase, alumnoId, m);
    const soltar = fuente({
      alConectar: recargarDia,
      alInsertar: (evento) => {
        if (evento.conPeso) cargarSugerencias();
        traerDelDia(evento);
      },
      // Un mensaje editado (o un comentario archivado): se vuelve a pedir.
      alCambiarMensaje: traerDelDia,
    });

    return () => {
      vigente = false;
      soltar();
    };
  }, [diaId, alumnoId, lado, usarCanalDelAlumno, escucharDelAlumno]);

  const agregar = useCallback((mensaje: MensajeConversacion) => {
    setMensajes((actual) => unirMensajes(actual, [mensaje]));
  }, []);

  // `nombresAncla` se arma de nuevo en cada render del padre: se compara por contenido.
  const claveNombres = JSON.stringify(nombresAncla);
  const nombreDeAncla = useCallback(
    (a: { rutinaEjercicioId?: string | null; rutinaBloqueId?: string | null }) =>
      (a.rutinaEjercicioId && nombresAncla[a.rutinaEjercicioId]) ||
      (a.rutinaBloqueId && nombresAncla[a.rutinaBloqueId]) ||
      null,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- los nombres entran por `claveNombres`
    [claveNombres],
  );

  const abrirHilo = useCallback(
    (ancla: AnclaFiltro) => {
      if (lado !== "alumno") return;
      abrirConversacion({ diaId, ...ancla, nombre: nombreDeAncla(ancla) });
    },
    [lado, abrirConversacion, diaId, nombreDeAncla],
  );

  const pesoSugeridoPara = useCallback(
    (ejercicioId: string) => pesoSugeridoVigente(sugerencias, ejercicioId, sesionesPorEjercicio[ejercicioId] ?? []),
    [sugerencias, sesionesPorEjercicio],
  );

  const anclasSinLeer = useMemo(
    () => (lado === "alumno" ? calcularAnclasSinLeer(mensajes, leidaAlumnoAt) : VACIO),
    [lado, mensajes, leidaAlumnoAt],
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
            abrirHilo,
            pesoSugeridoPara,
            anclasSinLeer,
            nombreDeAncla,
          }
        : null,
    [diaId, alumnoId, lado, cargando, errorCarga, mensajes, agregar, abrirHilo, pesoSugeridoPara, anclasSinLeer, nombreDeAncla],
  );

  return <ContextoMensajes value={valor}>{children}</ContextoMensajes>;
}

/** Los mensajes del día, o null si no hay proveedor (vista previa del profe, otras pantallas). */
export function useMensajesDelDia(): Contexto | null {
  return useContext(ContextoMensajes);
}
