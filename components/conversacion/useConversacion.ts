"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  consultarConversacion,
  editarMensaje,
  enviarMensaje,
  listarMensajes,
  marcarLeida,
  subirAudioConversacion,
  subirVideoConversacion,
  suscribirConversacion,
} from "@/lib/conversaciones-datos";
import {
  MENSAJES_POR_PAGINA,
  esErrorDeRegla,
  esPerdidaDeAcceso,
  mensajeDeError,
  tieneSinLeer,
  type AnclaMensaje,
  type Conversacion,
  type EventoMensaje,
  type LadoConversacion,
  type MensajeConversacion,
} from "@/lib/conversaciones";
import { aplicarCambios, quitarMensaje, unirMensajes, unirPagina, unirSueltos, yaConfirmado } from "@/lib/conversacion-vista";
import { ErrorVideo } from "@/lib/comprimir-video";
import { ErrorAudio, type AudioGrabado } from "@/lib/grabar-audio";

export type ManejadoresConversacion = {
  alInsertar?: (evento: EventoMensaje) => void;
  /** Un mensaje que cambió: una edición o un comentario que se archivó. */
  alCambiarMensaje?: (evento: EventoMensaje) => void;
  alActualizar?: (conversacion: Conversacion) => void;
  alConectar?: () => void;
};

/** Cómo escuchar Realtime: el canal único del proveedor del alumno, o uno propio (el profe). Devuelve cómo soltarlo. */
export type Escuchar = (manejadores: ManejadoresConversacion) => () => void;

/** Lo que se manda desde el compositor. */
export type NuevoMensaje = Omit<AnclaMensaje, "videoPath" | "audioPath" | "audioSegundos"> & {
  texto: string;
  video?: Blob | null;
  audio?: AudioGrabado | null;
  /** Para pintar el optimista con su rótulo y su cita mientras viaja. */
  nombreAncla?: string | null;
  respondeA?: MensajeConversacion | null;
};

/** `quitado`: la base lo rechazó por una regla y el texto vuelve al compositor. */
export type ResultadoEnvio = { error: string | null; quitado: boolean };

type Pendiente = { nuevo: NuevoMensaje; videoPath: string | null; audioPath: string | null };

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
  // Quien mira dejó de tener acceso (le reasignaron el alumno a otro profe).
  const [sinAcceso, setSinAcceso] = useState(false);
  const pendientes = useRef(new Map<string, Pendiente>());
  const pidiendoAnteriores = useRef(false);
  const alLeerRef = useRef(alLeer);
  useEffect(() => {
    alLeerRef.current = alLeer;
  }, [alLeer]);
  // Lo último que se pintó, para decidir fuera de los setState (reintentos, huecos).
  const mensajesRef = useRef<MensajeConversacion[]>([]);
  const hayAnterioresRef = useRef(false);
  useEffect(() => {
    mensajesRef.current = mensajes;
    hayAnterioresRef.current = hayAnteriores;
  }, [mensajes, hayAnteriores]);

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

  /**
   * Cabecera y última página, unidas a lo que ya hay. Si entre lo cargado y la
   * página nueva quedó un hueco (volver después de muchos mensajes), se
   * reemplaza y lo del medio se carga al subir: nunca una lista que parece
   * completa y no lo está.
   */
  const ponerseAlDia = useCallback(async () => {
    const supabase = createClient();
    if (!supabase) return null;
    const [c, ultimos] = await Promise.all([
      consultarConversacion(supabase, alumnoId),
      listarMensajes(supabase, { alumnoId, como: lado }),
    ]);
    setConversacion(c);
    if (unirPagina(mensajesRef.current, ultimos, MENSAJES_POR_PAGINA).recortada) setHayAnteriores(true);
    setMensajes((actual) => unirPagina(actual, ultimos, MENSAJES_POR_PAGINA).lista);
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
      .catch((error) => {
        if (!vigente) return;
        if (esPerdidaDeAcceso(error instanceof Error ? error.message : "")) setSinAcceso(true);
        else setErrorCarga(true);
      })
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
    let porPedir = new Set<string>();
    let cambiados = new Set<string>();
    let temporizador: ReturnType<typeof setTimeout> | null = null;

    function pedir() {
      temporizador = null;
      const ids = [...porPedir];
      const idsCambiados = [...cambiados];
      porPedir = new Set();
      cambiados = new Set();
      if (!supabase) return;
      if (ids.length > 0) {
        listarMensajes(supabase, { alumnoId, como: lado, ids })
          .then((nuevos) => vigente && setMensajes((actual) => unirSueltos(actual, nuevos, hayAnterioresRef.current)))
          .catch(() => {});
      }
      if (idsCambiados.length > 0) {
        listarMensajes(supabase, { alumnoId, como: lado, ids: idsCambiados })
          .then((cambios) => vigente && setMensajes((actual) => aplicarCambios(actual, cambios)))
          .catch(() => {});
      }
    }
    function alDia() {
      ponerseAlDia()
        .then((r) => vigente && r && leer(r.c))
        .catch((error) => {
          if (vigente && esPerdidaDeAcceso(error instanceof Error ? error.message : "")) setSinAcceso(true);
        });
    }

    const fuente: Escuchar = escuchar ?? ((m) => suscribirConversacion(supabase, alumnoId, m));
    const soltar = fuente({
      alInsertar: (evento) => {
        if (evento.alumnoId !== alumnoId) return;
        porPedir.add(evento.id);
        temporizador ??= setTimeout(pedir, MS_AGRUPAR_EVENTOS);
      },
      // Solo lo que ya está a la vista: lo demás llega bien al cargarlo.
      alCambiarMensaje: (evento) => {
        if (evento.alumnoId !== alumnoId || !mensajesRef.current.some((m) => m.id === evento.id)) return;
        cambiados.add(evento.id);
        temporizador ??= setTimeout(pedir, MS_AGRUPAR_EVENTOS);
      },
      alActualizar: (c) => {
        if (c.alumnoId !== alumnoId || !vigente) return;
        setConversacion(c);
        leer(c);
      },
      // Cada vez que el canal queda activo (también al reconectarse) se pide lo
      // que se haya perdido mientras estuvo cortado. La primera vez cuesta un
      // pedido de más, y cubre lo que llegó entre la carga inicial y la suscripción.
      alConectar: alDia,
    });
    function alVolver() {
      if (document.visibilityState === "visible") alDia();
    }
    document.addEventListener("visibilitychange", alVolver);
    window.addEventListener("online", alDia);

    return () => {
      vigente = false;
      if (temporizador) clearTimeout(temporizador);
      soltar();
      document.removeEventListener("visibilitychange", alVolver);
      window.removeEventListener("online", alDia);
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
    } catch (error) {
      // Se vuelve a intentar al subir de nuevo, salvo que ya no haya acceso.
      if (esPerdidaDeAcceso(error instanceof Error ? error.message : "")) setSinAcceso(true);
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
        if (nuevo.audio && !pendiente.audioPath) {
          pendiente.audioPath = await subirAudioConversacion(supabase, alumnoId, nuevo.audio);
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
          audioPath: pendiente.audioPath ?? undefined,
          audioSegundos: nuevo.audio?.segundos,
        });
        pendientes.current.delete(id);
        setMensajes((actual) => unirMensajes(actual, [real]));
        return { error: null, quitado: false };
      } catch (error) {
        // Si Realtime ya trajo el mensaje confirmado (el envío llegó y falló la
        // respuesta, o un reintento chocó con el original), no hay nada que hacer.
        if (yaConfirmado(mensajesRef.current, id)) {
          pendientes.current.delete(id);
          return { error: null, quitado: false };
        }
        const marcarError = (actual: MensajeConversacion[]) =>
          actual.map((m) => (m.id === id && m.estadoEnvio ? { ...m, estadoEnvio: "error" as const } : m));
        if (error instanceof ErrorVideo || error instanceof ErrorAudio) {
          setMensajes(marcarError);
          return { error: error.message, quitado: false };
        }
        const codigo = error instanceof Error ? error.message : "";
        if (esPerdidaDeAcceso(codigo)) setSinAcceso(true);
        if (esErrorDeRegla(codigo)) {
          pendientes.current.delete(id);
          setMensajes((actual) => (yaConfirmado(actual, id) ? actual : quitarMensaje(actual, id)));
          return { error: mensajeDeError(codigo), quitado: true };
        }
        setMensajes(marcarError);
        return { error: mensajeDeError(codigo), quitado: false };
      }
    },
    [alumnoId, lado],
  );

  const enviar = useCallback(
    async (nuevo: NuevoMensaje): Promise<ResultadoEnvio> => {
      const id = crypto.randomUUID();
      pendientes.current.set(id, { nuevo, videoPath: null, audioPath: null });
      const optimista: MensajeConversacion = {
        id,
        alumnoId,
        autor: lado,
        // El propio no muestra foto: no hace falta saber qué admin es.
        autorAdminId: null,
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
        audioPath: null,
        audioSegundos: nuevo.audio?.segundos ?? null,
        audioVencido: false,
        respondeA: nuevo.respondeA
          ? { id: nuevo.respondeA.id, autor: nuevo.respondeA.autor, texto: nuevo.respondeA.texto }
          : null,
        editadoEn: null,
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

  /**
   * Corrige un mensaje propio. Se ve corregido al toque; si la base lo rechaza
   * (pasaron los 15 minutos, o la red) vuelve a como estaba y avisa.
   */
  const editar = useCallback(
    async (id: string, texto: string): Promise<string | null> => {
      const supabase = createClient();
      const antes = mensajesRef.current.find((m) => m.id === id);
      if (!supabase || !antes) return null;
      const limpio = texto.trim();
      if (limpio === (antes.texto ?? "")) return null;
      setMensajes((actual) =>
        aplicarCambios(actual, [{ ...antes, texto: limpio || null, editadoEn: new Date().toISOString() }]),
      );
      try {
        const real = await editarMensaje(supabase, { id, alumnoId, como: lado, texto: limpio });
        setMensajes((actual) => aplicarCambios(actual, [real]));
        return null;
      } catch (error) {
        setMensajes((actual) => aplicarCambios(actual, [antes]));
        const codigo = error instanceof Error ? error.message : "";
        if (esPerdidaDeAcceso(codigo)) setSinAcceso(true);
        return esErrorDeRegla(codigo) ? mensajeDeError(codigo) : "No se pudo editar el mensaje. Probá de nuevo.";
      }
    },
    [alumnoId, lado],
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
    sinAcceso,
    cargarAnteriores,
    enviar,
    reintentar,
    descartar,
    editar,
  };
}
