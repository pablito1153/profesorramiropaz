"use client";

import { useState } from "react";
import { Loader2, MessageSquareReply, Send } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { enviarMensaje } from "@/lib/conversaciones-datos";
import { LARGO_MAXIMO_MENSAJE, coincideConAncla, mensajeDeError, mensajeTieneContenido } from "@/lib/conversaciones";
import { leerDecimal, normalizarDecimal } from "@/lib/numero";
import { formatearPeso } from "@/lib/progreso";
import { momentoRelativo } from "@/lib/fecha";
import { useMensajesDelDia } from "./MensajesDelDia";
import { VideoMensaje } from "./VideoMensaje";

/**
 * Lado del profe, en `ControlDia`: los mensajes anclados a UN ejercicio (o
 * bloque AMRAP/EMOM) del día y un cuadro para responderle sobre ese ejercicio,
 * con el peso sugerido opcional (solo en ejercicios; es una referencia, el
 * alumno carga lo que quiera). Comparte los mensajes con el hilo general del día.
 */
export function RespuestaPorEjercicio({
  rutinaEjercicioId,
  rutinaBloqueId,
  nombreAlumno,
}: {
  rutinaEjercicioId?: string;
  rutinaBloqueId?: string;
  nombreAlumno: string;
}) {
  const estado = useMensajesDelDia();
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState("");
  const [peso, setPeso] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!estado || estado.lado !== "profe" || estado.cargando) return null;

  const ancla = { rutinaEjercicioId, rutinaBloqueId };
  const anclados = estado.mensajes.filter((m) => coincideConAncla(m, ancla));
  const puedeSugerirPeso = Boolean(rutinaEjercicioId);

  async function enviar(evento: React.FormEvent) {
    evento.preventDefault();
    const supabase = createClient();
    if (!supabase || enviando || !estado) return;
    const limpio = texto.trim();
    const pesoLeido = peso.trim() ? leerDecimal(peso) : null;
    if (pesoLeido !== null && (!Number.isFinite(pesoLeido) || pesoLeido <= 0 || pesoLeido >= 10000)) {
      setError("El peso sugerido tiene que ser un número mayor que 0.");
      return;
    }
    if (!mensajeTieneContenido({ texto: limpio, pesoSugerido: pesoLeido })) return;
    setEnviando(true);
    setError(null);
    try {
      const nuevo = await enviarMensaje(supabase, {
        id: crypto.randomUUID(),
        alumnoId: estado.alumnoId,
        como: "profe",
        texto: limpio,
        diaId: estado.diaId,
        ...ancla,
        ...(pesoLeido !== null ? { pesoSugerido: pesoLeido } : {}),
      });
      estado.agregar(nuevo);
      setTexto("");
      setPeso("");
      setAbierto(false);
    } catch (e) {
      setError(mensajeDeError(e instanceof Error ? e.message : ""));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="flex flex-col gap-1.5 rounded-md border border-surface-high bg-surface px-3 py-2">
      {anclados.map((m) => (
        <div key={m.id}>
        <p className="text-xs text-body">
          <span className="font-bold text-ink">{m.autor === "profe" ? "Vos" : nombreAlumno}:</span>{" "}
          {m.origen !== "mensaje" && (
            <span className="text-muted">{m.archivado ? "(de un entrenamiento reabierto) " : "(comentario) "}</span>
          )}
          {m.texto ?? (m.origen !== "mensaje" ? "Comentario no disponible" : "")}
          {m.pesoSugerido !== null && (
            <span className="ml-1 font-bold text-emerald-500">· sugerido {formatearPeso(m.pesoSugerido)}</span>
          )}{" "}
          <span className="text-muted" suppressHydrationWarning>
            · {momentoRelativo(m.creadoEn)}
          </span>
        </p>
        {m.videoPath && <VideoMensaje ruta={m.videoPath} />}
        </div>
      ))}

      {abierto ? (
        <form onSubmit={enviar} className="flex flex-col gap-2">
          <textarea
            value={texto}
            onChange={(e) => setTexto(e.target.value.slice(0, LARGO_MAXIMO_MENSAJE))}
            rows={2}
            aria-label="Respuesta sobre este ejercicio"
            placeholder={`Escribile a ${nombreAlumno} sobre este ejercicio…`}
            className="hover-field w-full resize-none rounded-md bg-surface-high px-3 py-2 text-sm text-ink outline-none placeholder:text-muted focus:ring-2 focus:ring-blue-light"
          />
          <div className="flex flex-wrap items-center gap-2">
            {puedeSugerirPeso && (
              <label className="flex items-center gap-1.5 text-xs text-muted">
                Peso sugerido
                <input
                  value={peso}
                  onChange={(e) => setPeso(normalizarDecimal(e.target.value))}
                  inputMode="decimal"
                  placeholder="kg"
                  aria-label="Peso sugerido en kilos"
                  className="hover-field w-20 rounded-md bg-surface-high px-2 py-1.5 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
                />
              </label>
            )}
            <div className="ml-auto flex items-center gap-2">
              <button
                type="button"
                onClick={() => setAbierto(false)}
                className="px-2 py-1.5 text-xs font-bold text-muted hover:text-ink"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={enviando || !mensajeTieneContenido({ texto, pesoSugerido: peso.trim() ? 1 : null })}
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
      ) : (
        <button
          type="button"
          onClick={() => setAbierto(true)}
          className="flex w-fit items-center gap-1 text-xs font-bold text-blue-light hover:underline"
        >
          <MessageSquareReply className="h-3.5 w-3.5" />
          {anclados.length > 0 ? "Responder" : puedeSugerirPeso ? "Escribir o sugerir peso" : "Escribir"}
        </button>
      )}
    </div>
  );
}
