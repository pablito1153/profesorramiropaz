"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  consultarConversacion,
  enviarMensaje,
  listarMensajes,
  marcarLeida,
  subirVideoConversacion,
  suscribirConversacion,
} from "@/lib/conversaciones-datos";
import {
  MENSAJES_POR_PAGINA,
  esErrorDeRegla,
  mensajeDeError,
  tieneSinLeer,
  type AnclaMensaje,
  type Conversacion,
  type EventoMensaje,
  type LadoConversacion,
  type MensajeConversacion,
} from "@/lib/conversaciones";
import { quitarMensaje, unirMensajes } from "@/lib/conversacion-vista";
import { ErrorVideo } from "@/lib/comprimir-video";

export type ManejadoresConversacion = {
  alInsertar?: (evento: EventoMensaje) => void;
  alActualizar?: (conversacion: Conversacion) => void;
  alConectar?: () => void;
};

/** Cómo escuchar Realtime: el canal único del proveedor del alumno, o uno propio (el profe). Devuelve cómo soltarlo. */
export type Escuchar = (manejadores: ManejadoresConversacion) => () => void;

/** Lo que se manda desde el compositor. */
export type NuevoMensaje = Omit<AnclaMensaje, "videoPath"> & {
  texto: string;
  video?: Blob | null;
  /** Para pintar el optimista con su rótulo y su cita mientras viaja. */
  nombreAncla?: string | null;
  respondeA?: MensajeConversacion | null;
};

/** `quitado`: la base lo rechazó por una regla y el texto vuelve al compositor. */
export type ResultadoEnvio = { error: string | null; quitado: boolean };

type Pendiente = { nuevo: NuevoMensaje; videoPath: string | null };

/** Varios INSERT seguidos (los comentarios de una sesión) se piden en una sola llamada. */
const MS_AGRUPAR_EVENTOS = 150;

/**
 * Estado de UNA conversación abierta (los dos lados): la última página, las
 * anteriores a pedido, lo que llega por Realtime, el envío optimista con
 * reintento y la lectura. Mientras está abierta y la pestaña a la vista, lo
 * que llega del otro lado se marca como leído.
 */
export function useConversacion({
  alumnoId,
  lado,
  escuchar,
  alLeer,
}: {
  alumnoId: string;
  lado: LadoConversacion;
  escuchar?: Escuchar;
  /** Avisa que se marcó como leída (el proveedor apaga el puntito sin esperar a Realtime). */
  alLeer?: () => void;
}) {
  const [mensajes, setMensajes] = useState<MensajeConversacion[]>([]);
  const [conversacion, setConversacion] = useState<Conversacion | null>(null);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState(false);
  const [hayAnteriores, setHayAnteriores] = useState(false);
  const [cargandoAnteriores, setCargandoAnteriores] = useState(false);
  const [leidaAlAbrir, setLeidaAlAbrir] = useState<string | null>(null);
  const pendientes = useRef(new Map<string, Pendiente>());
  const pidiendoAnteriores = useRef(false);
  const alLeerRef = useRef(alLeer);
  useEffect(() => {
    alLeerRef.current = alLeer;
  }, [alLeer]);

  const leer = useCallback(
    (c: Conversacion | null) => {
      const supabase = createClient();
      if (!supabase || !c || !tieneSinLeer(c, lado) || document.visibilityState !== "visible") return;
      marcarLeida(supabase, alumnoId, lado)
        .then(() => alLeerRef.current?.())
        .catch(() => {});
    },
    [alumnoId, lado],
  );

  /** Cabecera y última página, unidas a lo que ya hay (no pisa páginas anteriores ni optimistas). */
  const ponerseAlDia = useCallback(async () => {
    const supabase = createClient();
    if (!supabase) return null;
    const [c, ultimos] = await Promise.all([
      consultarConversacion(supabase, alumnoId),
      listarMensajes(supabase, { alumnoId, como: lado }),
    ]);
    setConversacion(c);
    setMensajes((actual) => unirMensajes(actual, ultimos));
    return { c, ultimos };
  }, [alumnoId, lado]);

  // Carga inicial.
  useEffect(() => {
    let vigente = true;
    // Los setState de ponerseAlDia ocurren después del await (la regla no lo ve).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    ponerseAlDia()
      .then((r) => {
        if (!vigente || !r) return;
        setLeidaAlAbrir(lado === "alumno" ? (r.c?.leidaAlumnoAt ?? null) : (r.c?.leidaProfeAt ?? null));
        setHayAnteriores(r.ultimos.length >= MENSAJES_POR_PAGINA);
        leer(r.c);
      })
      .catch(() => vigente && setErrorCarga(true))
      .finally(() => vigente && setCargando(false));
    return () => {
      vigente = false;
    };
  }, [ponerseAlDia, leer, lado]);

  // En vivo, y al volver a la pestaña o reconectarse, ponerse al día.
  useEffect(() => {
    const supabase = createClient();
    if (!supabase) return;
    let vigente = true;
    let primeraConexion = true;
    let porPedir = new Set<string>();
    let temporizador: ReturnType<typeof setTimeout> | null = null;

    function pedir() {
      temporizador = null;
      const ids = [...porPedir];
      porPedir = new Set();
      if (!supabase || ids.length === 0) return;
      listarMensajes(supabase, { alumnoId, como: lado, ids })
        .then((nuevos) => vigente && setMensajes((actual) => unirMensajes(actual, nuevos)))
        .catch(() => {});
    }
    function alDia() {
      ponerseAlDia()
        .then((r) => vigente && r && leer(r.c))
        .catch(() => {});
    }

    const fuente: Escuchar = escuchar ?? ((m) => suscribirConversacion(supabase, alumnoId, m));
    const soltar = fuente({
      alInsertar: (evento) => {
        if (evento.alumnoId !== alumnoId) return;
        porPedir.add(evento.id);
        temporizador ??= setTimeout(pedir, MS_AGRUPAR_EVENTOS);
      },
      alActualizar: (c) => {
        if (c.alumnoId !== alumnoId || !vigente) return;
        setConversacion(c);
        leer(c);
      },
      alConectar: () => {
        // La primera conexión coincide con la carga inicial: no hace falta pedir dos veces.
        if (primeraConexion) {
          primeraConexion = false;
          return;
        }
        alDia();
      },
    });
    function alVolver() {
      if (document.visibilityState === "visible") alDia();
    }
    document.addEventListener("visibilitychange", alVolver);

    return () => {
      vigente = false;
      if (temporizador) clearTimeout(temporizador);
      soltar();
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [alumnoId, lado, escuchar, leer, ponerseAlDia]);

  const cargarAnteriores = useCallback(async () => {
    const supabase = createClient();
    const primero = mensajes.find((m) => !m.estadoEnvio);
    if (!supabase || !primero || !hayAnteriores || pidiendoAnteriores.current) return;
    pidiendoAnteriores.current = true;
    setCargandoAnteriores(true);
    try {
      const anteriores = await listarMensajes(supabase, {
        alumnoId,
        como: lado,
        antes: { creadoEn: primero.creadoEn, id: primero.id },
      });
      setMensajes((actual) => unirMensajes(actual, anteriores));
      setHayAnteriores(anteriores.length >= MENSAJES_POR_PAGINA);
    } catch {
      // Se vuelve a intentar al subir de nuevo.
    } finally {
      pidiendoAnteriores.current = false;
      setCargandoAnteriores(false);
    }
  }, [alumnoId, lado, mensajes, hayAnteriores]);

  const mandar = useCallback(
    async (id: string): Promise<ResultadoEnvio> => {
      const supabase = createClient();
      const pendiente = pendientes.current.get(id);
      if (!supabase || !pendiente) return { error: null, quitado: false };
      setMensajes((actual) => actual.map((m) => (m.id === id ? { ...m, estadoEnvio: "enviando" } : m)));
      try {
        const { nuevo } = pendiente;
        if (nuevo.video && !pendiente.videoPath) {
          pendiente.videoPath = await subirVideoConversacion(supabase, alumnoId, nuevo.video);
        }
        const real = await enviarMensaje(supabase, {
          id,
          alumnoId,
          como: lado,
          texto: nuevo.texto,
          diaId: nuevo.diaId,
          rutinaEjercicioId: nuevo.rutinaEjercicioId,
          rutinaBloqueId: nuevo.rutinaBloqueId,
          pesoSugerido: nuevo.pesoSugerido,
          respondeAId: nuevo.respondeAId,
          videoPath: pendiente.videoPath ?? undefined,
        });
        pendientes.current.delete(id);
        setMensajes((actual) => unirMensajes(actual, [real]));
        return { error: null, quitado: false };
      } catch (error) {
        if (error instanceof ErrorVideo) {
          setMensajes((actual) => actual.map((m) => (m.id === id ? { ...m, estadoEnvio: "error" } : m)));
          return { error: error.message, quitado: false };
        }
        const codigo = error instanceof Error ? error.message : "";
        if (esErrorDeRegla(codigo)) {
          pendientes.current.delete(id);
          setMensajes((actual) => quitarMensaje(actual, id));
          return { error: mensajeDeError(codigo), quitado: true };
        }
        setMensajes((actual) => actual.map((m) => (m.id === id ? { ...m, estadoEnvio: "error" } : m)));
        return { error: mensajeDeError(codigo), quitado: false };
      }
    },
    [alumnoId, lado],
  );

  const enviar = useCallback(
    async (nuevo: NuevoMensaje): Promise<ResultadoEnvio> => {
      const id = crypto.randomUUID();
      pendientes.current.set(id, { nuevo, videoPath: null });
      const optimista: MensajeConversacion = {
        id,
        alumnoId,
        autor: lado,
        origen: "mensaje",
        texto: nuevo.texto.trim() || null,
        archivado: false,
        importado: false,
        creadoEn: new Date().toISOString(),
        diaId: nuevo.diaId ?? null,
        dia: null,
        rutinaEjercicioId: nuevo.rutinaEjercicioId ?? null,
        rutinaBloqueId: nuevo.rutinaBloqueId ?? null,
        ejercicioIdAncla: null,
        nombreAncla: nuevo.nombreAncla ?? null,
        pesoSugerido: nuevo.pesoSugerido ?? null,
        videoPath: null,
        videoVencido: false,
        respondeA: nuevo.respondeA
          ? { id: nuevo.respondeA.id, autor: nuevo.respondeA.autor, texto: nuevo.respondeA.texto }
          : null,
        estadoEnvio: "enviando",
      };
      setMensajes((actual) => unirMensajes(actual, [optimista]));
      return mandar(id);
    },
    [alumnoId, lado, mandar],
  );

  const reintentar = useCallback(
    async (id: string) => {
      await mandar(id);
    },
    [mandar],
  );

  const descartar = useCallback((id: string) => {
    pendientes.current.delete(id);
    setMensajes((actual) => quitarMensaje(actual, id));
  }, []);

  return {
    mensajes,
    conversacion,
    cargando,
    errorCarga,
    hayAnteriores,
    cargandoAnteriores,
    leidaAlAbrir,
    cargarAnteriores,
    enviar,
    reintentar,
    descartar,
  };
}
