"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, MessageCircleHeart, Send } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  consultarConversacionDelDia,
  enviarMensaje,
  marcarConversacionLeida,
  suscribirMensajesDelAlumno,
} from "@/lib/conversaciones-datos";
import {
  DIAS_DE_VIGENCIA,
  LARGO_MAXIMO_MENSAJE,
  agregarMensaje,
  mensajeDeError,
  tieneSinLeer,
  type LadoConversacion,
  type MensajeConversacion,
} from "@/lib/conversaciones";
import { momentoRelativo } from "@/lib/fecha";
import { useConversacionesAlumno } from "./ProveedorConversacionesAlumno";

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
export function ConversacionDelDia({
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
  /** Falso si el alumno ya no puede escribir en este día (período archivado). */
  puedeEscribir?: boolean;
}) {
  const { alAbrirDia, alLeerDia } = useConversacionesAlumno();
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState(false);
  const [mensajes, setMensajes] = useState<MensajeConversacion[]>([]);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null);
  const finRef = useRef<HTMLDivElement>(null);

  // Cada día es una conversación distinta: al cambiar de día se empieza de cero.
  useEffect(() => {
    const supabase = createClient();
    if (!supabase) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- sin Supabase configurado no hay nada que cargar
      setCargando(false);
      return;
    }
    let vigente = true;
    setCargando(true);
    setErrorCarga(false);
    setMensajes([]);
    setTexto("");
    setErrorEnvio(null);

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
        if (c && tieneSinLeer(c, lado)) marcarLeida();
      })
      .catch(() => vigente && setErrorCarga(true))
      .finally(() => vigente && setCargando(false));

    const dejarDeEscuchar = suscribirMensajesDelAlumno(supabase, alumnoId, (mensaje) => {
      if (!vigente || mensaje.diaId !== diaId) return;
      setMensajes((actual) => agregarMensaje(actual, mensaje));
      // Está a la vista: lo del otro lado se lee al llegar.
      if (mensaje.autor !== lado) marcarLeida();
    });

    return () => {
      vigente = false;
      soltarDia();
      dejarDeEscuchar();
    };
  }, [diaId, alumnoId, lado, alAbrirDia, alLeerDia]);

  // Al llegar o mandar un mensaje, la lista baja al último.
  useEffect(() => {
    finRef.current?.scrollIntoView({ block: "nearest" });
  }, [mensajes.length]);

  async function enviar(evento?: React.FormEvent) {
    evento?.preventDefault();
    const supabase = createClient();
    const limpio = texto.trim();
    if (!supabase || !limpio || enviando) return;
    setEnviando(true);
    setErrorEnvio(null);
    try {
      const nuevo = await enviarMensaje(supabase, diaId, limpio, lado);
      setMensajes((actual) => agregarMensaje(actual, nuevo));
      setTexto("");
    } catch (error) {
      setErrorEnvio(mensajeDeError(error instanceof Error ? error.message : ""));
    } finally {
      setEnviando(false);
    }
  }

  const titulo = lado === "alumno" ? "Conversación con el profe" : `Conversación con ${nombreAlumno}`;
  const hayAlgo = mensajes.length > 0 || Boolean(comentarioInicial);

  return (
    <section
      aria-label={titulo}
      className="flex flex-col gap-3 rounded-lg border border-surface-high bg-surface p-4"
    >
      <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
        <MessageCircleHeart className="h-4 w-4 text-blue-light" />
        {titulo}
      </h3>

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
              {comentarioInicial && (
                <li className="flex flex-col gap-1 rounded-lg border border-dashed border-surface-high p-3">
                  <span className="text-[0.65rem] font-bold uppercase tracking-wide text-muted">
                    {lado === "alumno" ? "Tu comentario al terminar" : `Comentario de ${nombreAlumno} al terminar`}
                  </span>
                  <p className="whitespace-pre-wrap break-words text-sm italic text-body">{comentarioInicial}</p>
                </li>
              )}
              {mensajes.map((m) => (
                <Burbuja key={m.id} mensaje={m} propio={m.autor === lado} lado={lado} nombreAlumno={nombreAlumno} />
              ))}
              <div ref={finRef} />
            </ul>
          ) : (
            <p className="text-sm text-muted">
              {lado === "alumno"
                ? "¿Tenés una duda sobre este día? Escribísela al profe acá."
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
                  disabled={enviando || texto.trim().length === 0}
                  className="flex shrink-0 items-center gap-1.5 rounded-full bg-blue px-4 py-2 text-xs font-bold text-ink transition-opacity disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {enviando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                  Enviar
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
}: {
  mensaje: MensajeConversacion;
  propio: boolean;
  lado: LadoConversacion;
  nombreAlumno: string;
}) {
  const autor = propio ? "Vos" : lado === "alumno" ? "El profe" : nombreAlumno;
  return (
    <li className={`flex flex-col gap-1 ${propio ? "items-end" : "items-start"}`}>
      <div
        className={`max-w-[88%] rounded-2xl px-3.5 py-2 ${
          propio ? "rounded-br-md bg-blue/20 text-ink" : "rounded-bl-md bg-surface-high text-body"
        }`}
      >
        <p className="whitespace-pre-wrap break-words text-sm leading-snug">{mensaje.texto}</p>
      </div>
      {/* La hora relativa depende de cuándo se pinta: puede diferir por segundos entre servidor y navegador. */}
      <span className="px-1 text-[0.65rem] text-muted" suppressHydrationWarning>
        {autor} · {momentoRelativo(mensaje.creadoEn)}
      </span>
    </li>
  );
}
