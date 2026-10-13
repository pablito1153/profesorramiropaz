"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, Loader2, Send, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { LARGO_MAXIMO_MENSAJE, type LadoConversacion, type MensajeConversacion } from "@/lib/conversaciones";
import { resumenUltimo } from "@/lib/conversacion-vista";
import { listarRespuestas } from "@/lib/respuestas-frecuentes-datos";
import { insertarFrase, type RespuestaFrecuente } from "@/lib/respuestas-frecuentes";
import { AdjuntarVideo } from "./AdjuntarVideo";
import type { AnclaChat } from "./Chat";
import type { ResultadoEnvio } from "./useConversacion";

/**
 * Caja para escribir: crece hasta 5 renglones, muestra a qué se responde y
 * sobre qué ejercicio, adjunta video (solo el alumno, sobre un ejercicio) e
 * inserta respuestas frecuentes (solo el profe). Al mandar se vacía al toque;
 * si la base lo rechaza por una regla, el texto vuelve con el aviso. Al
 * editar un mensaje propio, la caja se carga con su texto (lo que se estaba
 * escribiendo vuelve al terminar) y el botón guarda en vez de mandar.
 */
export function Compositor({
  lado,
  nombreOtro,
  respondiendoA,
  alCancelarRespuesta,
  editando,
  alCancelarEdicion,
  alGuardarEdicion,
  ancla,
  alQuitarAncla,
  permitirVideo,
  conFrases,
  alEnviar,
}: {
  lado: LadoConversacion;
  nombreOtro: string;
  respondiendoA: MensajeConversacion | null;
  alCancelarRespuesta: () => void;
  editando: MensajeConversacion | null;
  alCancelarEdicion: () => void;
  /** Devuelve el aviso si no se pudo guardar. */
  alGuardarEdicion: (texto: string) => Promise<string | null>;
  ancla: AnclaChat | null;
  alQuitarAncla?: () => void;
  permitirVideo: boolean;
  conFrases: boolean;
  alEnviar: (texto: string, video: Blob | null) => Promise<ResultadoEnvio>;
}) {
  const [texto, setTexto] = useState("");
  const [video, setVideo] = useState<Blob | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [frases, setFrases] = useState<RespuestaFrecuente[] | null>(null);
  const caja = useRef<HTMLTextAreaElement>(null);

  // Al entrar a editar se guarda lo que se estaba escribiendo; al salir, vuelve.
  // Ajustado durante el render, mismo patrón que el proveedor de la conversación.
  const [editandoPrevio, setEditandoPrevio] = useState(editando);
  const [borrador, setBorrador] = useState("");
  if (editando !== editandoPrevio) {
    setEditandoPrevio(editando);
    if (editando && !editandoPrevio) setBorrador(texto);
    setTexto(editando ? (editando.texto ?? "") : borrador);
    if (!editando) setBorrador("");
    setError(null);
  }

  // Al elegir "Responder" o "Editar", o abrir desde un ejercicio, el cursor ya queda en la caja.
  useEffect(() => {
    const el = caja.current;
    if (!el || !(respondiendoA || ancla || editando)) return;
    el.focus({ preventScroll: true });
    if (editando) el.setSelectionRange(el.value.length, el.value.length);
  }, [respondiendoA, ancla, editando]);

  // Las respuestas frecuentes se cargan una vez, al abrir la conversación.
  useEffect(() => {
    if (!conFrases) return;
    const supabase = createClient();
    if (!supabase) return;
    let vigente = true;
    listarRespuestas(supabase)
      .then((lista) => vigente && setFrases(lista))
      .catch(() => vigente && setFrases([]));
    return () => {
      vigente = false;
    };
  }, [conFrases]);

  // Alto automático hasta ~5 renglones.
  useEffect(() => {
    const el = caja.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 136)}px`;
  }, [texto]);

  const conVideo = !editando && permitirVideo && video !== null;
  // Un mensaje con video o peso puede quedar sin texto (misma regla que la base).
  const editandoConAdjunto =
    editando !== null && (Boolean(editando.videoPath || editando.videoVencido) || editando.pesoSugerido !== null);
  const puedeEnviar = !enviando && (texto.trim().length > 0 || conVideo || editandoConAdjunto);

  async function guardarEdicion() {
    setEnviando(true);
    setError(null);
    const aviso = await alGuardarEdicion(texto.trim());
    if (aviso) setError(aviso);
    setEnviando(false);
  }

  async function enviar(evento?: React.FormEvent) {
    evento?.preventDefault();
    if (!puedeEnviar) return;
    if (editando) return guardarEdicion();
    const guardado = texto;
    const videoGuardado = conVideo ? video : null;
    setEnviando(true);
    setError(null);
    setTexto("");
    setVideo(null);
    const resultado = await alEnviar(guardado.trim(), videoGuardado);
    if (resultado.quitado) {
      setTexto(guardado);
      setVideo(videoGuardado);
      setError(resultado.error);
    }
    setEnviando(false);
  }

  return (
    <form
      onSubmit={enviar}
      className="flex shrink-0 flex-col gap-2 border-t border-surface-high bg-surface px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2"
    >
      {editando && (
        <div className="flex items-start gap-2 rounded-md border-l-2 border-blue-light bg-surface-high px-3 py-1.5 text-xs">
          <span className="min-w-0 flex-1">
            <span className="block font-bold text-blue-light">Editando mensaje</span>
            <span className="line-clamp-2 text-body">{resumenUltimo(editando)}</span>
          </span>
          <button type="button" onClick={alCancelarEdicion} aria-label="No editar" className="shrink-0 text-muted hover:text-ink">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      {!editando && respondiendoA && (
        <div className="flex items-start gap-2 rounded-md border-l-2 border-blue-light bg-surface-high px-3 py-1.5 text-xs">
          <span className="min-w-0 flex-1">
            <span className="block font-bold text-blue-light">
              Respondiendo a {respondiendoA.autor === lado ? "tu mensaje" : nombreOtro}
            </span>
            <span className="line-clamp-2 text-body">{resumenUltimo(respondiendoA)}</span>
          </span>
          <button
            type="button"
            onClick={alCancelarRespuesta}
            aria-label="No responder a ese mensaje"
            className="shrink-0 text-muted hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      {!editando && ancla && (
        <p className="flex items-center justify-between gap-2 rounded-md bg-blue/15 px-3 py-1.5 text-xs text-ink">
          <span className="min-w-0 truncate">
            Sobre: <strong>{ancla.nombre ?? "este ejercicio"}</strong>
          </span>
          {alQuitarAncla && (
            <button
              type="button"
              onClick={alQuitarAncla}
              aria-label="Escribir sin elegir un ejercicio"
              className="shrink-0 text-blue-light hover:text-ink"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </p>
      )}
      <div className="flex items-end gap-2">
        <textarea
          ref={caja}
          value={texto}
          onChange={(e) => setTexto(e.target.value.slice(0, LARGO_MAXIMO_MENSAJE))}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void enviar();
            if (e.key === "Escape" && editando) alCancelarEdicion();
          }}
          rows={1}
          maxLength={LARGO_MAXIMO_MENSAJE}
          placeholder={lado === "alumno" ? "Escribile al profe…" : `Escribile a ${nombreOtro}…`}
          aria-label="Mensaje"
          // 16px en mobile: con menos, iOS hace zoom al enfocar.
          className="hover-field max-h-[8.5rem] min-h-11 w-full resize-none rounded-2xl bg-surface-high px-3.5 py-2.5 text-base text-ink outline-none transition-shadow placeholder:text-muted focus:ring-2 focus:ring-blue-light sm:text-sm"
        />
        <button
          type="submit"
          disabled={!puedeEnviar}
          aria-label={editando ? "Guardar cambios" : "Enviar"}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-blue text-ink transition-opacity disabled:cursor-not-allowed disabled:opacity-50"
        >
          {enviando ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : editando ? (
            <Check className="h-4 w-4" />
          ) : (
            <Send className="h-4 w-4" />
          )}
        </button>
      </div>
      {((permitirVideo && !editando) || conFrases || texto.length > LARGO_MAXIMO_MENSAJE * 0.8) && (
        <div className="flex flex-wrap items-center gap-2">
          {permitirVideo && !editando && <AdjuntarVideo video={video} alCambiar={setVideo} deshabilitado={enviando} />}
          {conFrases &&
            frases !== null &&
            (frases.length > 0 ? (
              <select
                value=""
                onChange={(e) => {
                  const frase = frases.find((f) => f.id === e.target.value);
                  if (frase) setTexto((actual) => insertarFrase(actual, frase.texto, LARGO_MAXIMO_MENSAJE));
                }}
                aria-label="Insertar una respuesta frecuente"
                className="hover-field max-w-full rounded-md bg-surface-high px-2 py-1.5 text-xs text-body outline-none focus:ring-2 focus:ring-blue-light"
              >
                <option value="">Respuesta frecuente…</option>
                {frases.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.texto.length > 60 ? `${f.texto.slice(0, 59)}…` : f.texto}
                  </option>
                ))}
              </select>
            ) : (
              <Link href="/admin/respuestas" prefetch={false} className="text-xs font-bold text-blue-light hover:underline">
                Armá tus respuestas frecuentes
              </Link>
            ))}
          {texto.length > LARGO_MAXIMO_MENSAJE * 0.8 && (
            <span className="ml-auto text-[0.7rem] text-muted">
              {texto.length}/{LARGO_MAXIMO_MENSAJE}
            </span>
          )}
        </div>
      )}
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </form>
  );
}
