"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, Send } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { enviarMensaje } from "@/lib/conversaciones-datos";
import { LARGO_MAXIMO_MENSAJE, mensajeDeError } from "@/lib/conversaciones";
import { listarRespuestas } from "@/lib/respuestas-frecuentes-datos";
import { insertarFrase, type RespuestaFrecuente } from "@/lib/respuestas-frecuentes";

/**
 * Cuadro para contestar desde un renglón de notificación o de Comentarios, sin
 * salir de la lista. Va a la conversación del alumno (el profe responsable; la
 * base lo verifica), con el día de contexto si la notificación lo tiene. No se
 * ancla a un ejercicio: la notificación no sabe a cuál se refería cada
 * comentario, y anclar a ojo podría contestar sobre el ejercicio equivocado.
 *
 * El selector inserta una respuesta frecuente en el texto, sin enviarla.
 */
export function RespuestaInline({
  alumnoId,
  diaId,
  nombreAlumno,
  onEnviado,
  onCancelar,
}: {
  alumnoId: string;
  diaId: string | null;
  nombreAlumno: string;
  onEnviado: () => void;
  onCancelar: () => void;
}) {
  const [texto, setTexto] = useState("");
  const [frases, setFrases] = useState<RespuestaFrecuente[] | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Se cargan al abrir el cuadro (no con cada renglón de la lista).
  useEffect(() => {
    const supabase = createClient();
    if (!supabase) return;
    let vigente = true;
    listarRespuestas(supabase)
      .then((lista) => vigente && setFrases(lista))
      .catch(() => vigente && setFrases([]));
    return () => {
      vigente = false;
    };
  }, []);

  async function enviar(evento: React.FormEvent) {
    evento.preventDefault();
    const limpio = texto.trim();
    const supabase = createClient();
    if (!supabase || enviando || !limpio) return;
    setEnviando(true);
    setError(null);
    try {
      await enviarMensaje(supabase, {
        id: crypto.randomUUID(),
        alumnoId,
        como: "profe",
        texto: limpio,
        ...(diaId ? { diaId } : {}),
      });
      setTexto("");
      onEnviado();
    } catch (e) {
      setError(mensajeDeError(e instanceof Error ? e.message : ""));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={enviar} className="relative z-10 flex flex-col gap-2 pt-1">
      <textarea
        value={texto}
        onChange={(e) => setTexto(e.target.value.slice(0, LARGO_MAXIMO_MENSAJE))}
        rows={3}
        autoFocus
        aria-label={`Respuesta para ${nombreAlumno}`}
        placeholder={`Escribile a ${nombreAlumno}…`}
        className="hover-field w-full resize-none rounded-md bg-surface-high px-3 py-2 text-sm text-ink outline-none placeholder:text-muted focus:ring-2 focus:ring-blue-light"
      />
      <div className="flex flex-wrap items-center gap-2">
        {frases === null ? null : frases.length > 0 ? (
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
        )}
        <div className="ml-auto flex items-center gap-2">
          <button type="button" onClick={onCancelar} className="px-2 py-1.5 text-xs font-bold text-muted hover:text-ink">
            Cancelar
          </button>
          <button
            type="submit"
            disabled={enviando || !texto.trim()}
            className="flex items-center gap-1.5 rounded-full bg-blue px-3.5 py-1.5 text-xs font-bold text-ink disabled:cursor-not-allowed disabled:opacity-50"
          >
            {enviando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            Enviar
          </button>
        </div>
      </div>
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </form>
  );
}
