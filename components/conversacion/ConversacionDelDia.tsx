"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, MessageCircleHeart, Send, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { enviarMensaje, subirVideoConversacion } from "@/lib/conversaciones-datos";
import { ErrorVideo } from "@/lib/comprimir-video";
import {
  DIAS_DE_VIGENCIA,
  LARGO_MAXIMO_MENSAJE,
  coincideConAncla,
  mensajeDeError,
  type LadoConversacion,
  type MensajeConversacion,
} from "@/lib/conversaciones";
import { formatearPeso } from "@/lib/progreso";
import { momentoRelativo } from "@/lib/fecha";
import { AdjuntarVideo } from "./AdjuntarVideo";
import { VideoMensaje } from "./VideoMensaje";
import { ID_HILO_DEL_DIA, ProveedorMensajesDia, useMensajesDelDia } from "./MensajesDelDia";

/**
 * "Conversación con el profe" de un día de entrenamiento, para los dos lados:
 * el alumno (en su pantalla del día) y el profe responsable (en el detalle del
 * alumno). El comentario que el alumno dejó al terminar el día va arriba como
 * punto de partida; no es parte de la conversación y no vence. Lo de abajo sí
 * vence 15 días después del último mensaje.
 *
 * Carga y escucha con el cliente del navegador (sesión + RLS): lo ve solo
 * quien corresponde. Mientras está a la vista, lo que llega del otro lado se
 * marca como leído.
 */
export function ConversacionDelDia(props: {
  diaId: string;
  alumnoId: string;
  lado: LadoConversacion;
  nombreAlumno: string;
  comentarioInicial: string | null;
  /** Falso si el alumno ya no puede escribir en este día (período archivado). */
  puedeEscribir?: boolean;
}) {
  // Si el padre ya cargó los mensajes de este día (para los renglones por
  // ejercicio) se usan esos; si no, esta conversación los carga sola.
  const compartidos = useMensajesDelDia();
  if (compartidos && compartidos.diaId === props.diaId) return <HiloDelDia {...props} />;
  return (
    <ProveedorMensajesDia diaId={props.diaId} alumnoId={props.alumnoId} lado={props.lado}>
      <HiloDelDia {...props} />
    </ProveedorMensajesDia>
  );
}

function HiloDelDia({
  diaId,
  alumnoId,
  lado,
  nombreAlumno,
  comentarioInicial,
  puedeEscribir = true,
}: {
  diaId: string;
  alumnoId: string;
  lado: LadoConversacion;
  nombreAlumno: string;
  comentarioInicial: string | null;
  puedeEscribir?: boolean;
}) {
  const estado = useMensajesDelDia();
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null);
  // Video de técnica (solo el alumno, y solo sobre un ejercicio o bloque). Si la subida
  // salió bien pero el envío falló, la ruta se guarda para no volver a subirlo.
  const [video, setVideo] = useState<Blob | null>(null);
  const [rutaSubida, setRutaSubida] = useState<string | null>(null);
  const finRef = useRef<HTMLDivElement>(null);

  const cargando = estado?.cargando ?? true;
  const errorCarga = estado?.errorCarga ?? false;
  const filtro = estado?.filtro ?? null;
  // Con un ejercicio elegido ("Responder" desde su renglón) se ve y se escribe solo sobre ese ejercicio.
  const mensajes = filtro ? (estado?.mensajes ?? []).filter((m) => coincideConAncla(m, filtro)) : (estado?.mensajes ?? []);
  const nombreFiltro = filtro ? (estado?.nombreDeAncla(filtro) ?? "ese ejercicio") : null;

  // Cada día es una conversación distinta: al cambiar de día se empieza con el cuadro vacío.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reinicia el borrador al cambiar de día
    setTexto("");
    setErrorEnvio(null);
    setVideo(null);
    setRutaSubida(null);
  }, [diaId]);

  // El alumno vio el hilo del día (se lee todo junto): los puntitos por ejercicio se apagan.
  const marcarHiloVisto = estado?.marcarHiloVisto;
  useEffect(() => {
    if (lado !== "alumno" || !marcarHiloVisto || typeof IntersectionObserver === "undefined") return;
    const hilo = document.getElementById(ID_HILO_DEL_DIA);
    if (!hilo) return;
    const observador = new IntersectionObserver(
      (entradas) => {
        if (entradas.some((e) => e.isIntersecting)) marcarHiloVisto();
      },
      { threshold: 0.4 },
    );
    observador.observe(hilo);
    return () => observador.disconnect();
  }, [lado, marcarHiloVisto, diaId]);

  // Al llegar o mandar un mensaje, la lista baja al último.
  useEffect(() => {
    finRef.current?.scrollIntoView({ block: "nearest" });
  }, [mensajes.length]);

  async function enviar(evento?: React.FormEvent) {
    evento?.preventDefault();
    const supabase = createClient();
    const limpio = texto.trim();
    const conVideo = lado === "alumno" && Boolean(filtro) && video !== null;
    if (!supabase || (!limpio && !conVideo) || enviando) return;
    setEnviando(true);
    setErrorEnvio(null);
    try {
      let videoPath = rutaSubida;
      if (conVideo && !videoPath) {
        videoPath = await subirVideoConversacion(supabase, alumnoId, video);
        setRutaSubida(videoPath);
      }
      const nuevo = await enviarMensaje(supabase, diaId, limpio, lado, {
        ...(filtro ?? {}),
        ...(conVideo && videoPath ? { videoPath } : {}),
      });
      estado?.agregar(nuevo);
      setTexto("");
      setVideo(null);
      setRutaSubida(null);
    } catch (error) {
      if (error instanceof ErrorVideo) setErrorEnvio(error.message);
      else setErrorEnvio(mensajeDeError(error instanceof Error ? error.message : ""));
    } finally {
      setEnviando(false);
    }
  }

  const titulo = lado === "alumno" ? "Conversación con el profe" : `Conversación con ${nombreAlumno}`;
  const hayAlgo = mensajes.length > 0 || (!filtro && Boolean(comentarioInicial));

  return (
    <section
      id={ID_HILO_DEL_DIA}
      aria-label={titulo}
      className="flex flex-col gap-3 rounded-lg border border-surface-high bg-surface p-4"
    >
      <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
        <MessageCircleHeart className="h-4 w-4 text-blue-light" />
        {titulo}
      </h3>

      {nombreFiltro && (
        <p className="flex items-center justify-between gap-2 rounded-md bg-blue/15 px-3 py-1.5 text-xs text-ink">
          <span className="min-w-0 truncate">
            Sobre: <strong>{nombreFiltro}</strong>
          </span>
          <button
            type="button"
            onClick={() => estado?.limpiarFiltro()}
            className="flex shrink-0 items-center gap-1 font-bold text-blue-light hover:underline"
          >
            Ver todo el día <X className="h-3 w-3" />
          </button>
        </p>
      )}

      {cargando ? (
        <p className="flex items-center gap-2 text-sm text-muted">
          <Loader2 className="h-4 w-4 animate-spin" /> Cargando…
        </p>
      ) : errorCarga ? (
        <p className="text-sm text-danger">No se pudo cargar la conversación. Probá recargar la página.</p>
      ) : (
        <>
          {hayAlgo ? (
            <ul className="scroll-blue flex max-h-80 flex-col gap-2 overflow-y-auto pr-1">
              {!filtro && comentarioInicial && (
                <li className="flex flex-col gap-1 rounded-lg border border-dashed border-surface-high p-3">
                  <span className="text-[0.65rem] font-bold uppercase tracking-wide text-muted">
                    {lado === "alumno" ? "Tu comentario al terminar" : `Comentario de ${nombreAlumno} al terminar`}
                  </span>
                  <p className="whitespace-pre-wrap break-words text-sm italic text-body">{comentarioInicial}</p>
                </li>
              )}
              {mensajes.map((m) => (
                <Burbuja
                  key={m.id}
                  mensaje={m}
                  propio={m.autor === lado}
                  lado={lado}
                  nombreAlumno={nombreAlumno}
                  sobre={filtro ? null : (estado?.nombreDeAncla(m) ?? null)}
                />
              ))}
              <div ref={finRef} />
            </ul>
          ) : (
            <p className="text-sm text-muted">
              {lado === "alumno"
                ? filtro
                  ? "Todavía no hay mensajes sobre este ejercicio. Escribíselos al profe acá."
                  : "¿Tenés una duda sobre este día? Escribísela al profe acá."
                : `Todavía no hay mensajes. Podés escribirle a ${nombreAlumno} sobre este día.`}
            </p>
          )}

          {puedeEscribir ? (
            <form onSubmit={enviar} className="flex flex-col gap-2">
              <textarea
                value={texto}
                onChange={(e) => setTexto(e.target.value.slice(0, LARGO_MAXIMO_MENSAJE))}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void enviar();
                }}
                rows={2}
                maxLength={LARGO_MAXIMO_MENSAJE}
                placeholder={lado === "alumno" ? "Escribile al profe…" : `Escribile a ${nombreAlumno}…`}
                aria-label="Mensaje"
                className="hover-field w-full resize-none rounded-lg bg-surface-high px-3 py-2.5 text-sm text-ink outline-none transition-shadow placeholder:text-muted focus:ring-2 focus:ring-blue-light"
              />
              {lado === "alumno" && filtro && (
                <AdjuntarVideo
                  video={video}
                  alCambiar={(v) => {
                    setVideo(v);
                    setRutaSubida(null);
                  }}
                  deshabilitado={enviando}
                />
              )}
              {errorEnvio && (
                <p role="alert" className="text-xs text-danger">
                  {errorEnvio}
                </p>
              )}
              {/* En el panel del profe el botón verde de notificaciones flota abajo a la derecha: "Enviar" va a la izquierda para que no se pisen. */}
              <div className={`flex items-center justify-between gap-3 ${lado === "profe" ? "flex-row-reverse" : ""}`}>
                <span className="text-[0.7rem] text-muted">
                  {texto.length > LARGO_MAXIMO_MENSAJE * 0.8
                    ? `${texto.length}/${LARGO_MAXIMO_MENSAJE}`
                    : `Se borra sola ${DIAS_DE_VIGENCIA} días después del último mensaje.`}
                </span>
                <button
                  type="submit"
                  disabled={enviando || (texto.trim().length === 0 && !(lado === "alumno" && filtro && video))}
                  className="flex shrink-0 items-center gap-1.5 rounded-full bg-blue px-4 py-2 text-xs font-bold text-ink transition-opacity disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {enviando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                  {enviando && video ? "Subiendo…" : "Enviar"}
                </button>
              </div>
            </form>
          ) : (
            <p className="text-xs text-muted">Este día es de un período anterior: ya no se puede escribir.</p>
          )}
        </>
      )}
    </section>
  );
}

function Burbuja({
  mensaje,
  propio,
  lado,
  nombreAlumno,
  sobre,
}: {
  mensaje: MensajeConversacion;
  propio: boolean;
  lado: LadoConversacion;
  nombreAlumno: string;
  /** Nombre del ejercicio o bloque al que se ancla, si corresponde mostrarlo. */
  sobre: string | null;
}) {
  const autor = propio ? "Vos" : lado === "alumno" ? "El profe" : nombreAlumno;
  return (
    <li className={`flex flex-col gap-1 ${propio ? "items-end" : "items-start"}`}>
      <div
        className={`max-w-[88%] rounded-2xl px-3.5 py-2 ${
          propio ? "rounded-br-md bg-blue/20 text-ink" : "rounded-bl-md bg-surface-high text-body"
        }`}
      >
        {sobre && <p className="mb-0.5 text-[0.65rem] font-bold uppercase tracking-wide text-blue-light">{sobre}</p>}
        {mensaje.texto && <p className="whitespace-pre-wrap break-words text-sm leading-snug">{mensaje.texto}</p>}
        {mensaje.videoPath && <VideoMensaje ruta={mensaje.videoPath} />}
        {mensaje.pesoSugerido !== null && (
          <p className="mt-0.5 text-xs font-bold text-emerald-500">Peso sugerido: {formatearPeso(mensaje.pesoSugerido)}</p>
        )}
      </div>
      {/* La hora relativa depende de cuándo se pinta: puede diferir por segundos entre servidor y navegador. */}
      <span className="px-1 text-[0.65rem] text-muted" suppressHydrationWarning>
        {autor} · {momentoRelativo(mensaje.creadoEn)}
      </span>
    </li>
  );
}
