"use client";

import { useState, useTransition } from "react";
import { AlertCircle, CheckCircle2, Loader2, Send } from "lucide-react";
import {
  ETIQUETA_TIPO,
  LARGO_MAXIMO_MENSAJE,
  atrapar,
  errorAlEscribir,
  validarMensaje,
  type TipoMensaje,
} from "@/lib/mensajes-alumnos";
import { enviarMensajeAction } from "./actions";

const OPCIONES: { valor: TipoMensaje; ayuda: string; placeholder: string }[] = [
  { valor: "sugerencia", ayuda: "Una idea para mejorar la app", placeholder: "Contanos qué te gustaría que tenga o cambie…" },
  { valor: "bug", ayuda: "Un error o algo que anda mal", placeholder: "Contanos qué pasó y en qué pantalla estabas…" },
];

type Aviso = { ok: true } | { ok: false; error: string };

/**
 * Formulario para mandarle al profe una sugerencia o un problema. La pantalla
 * de origen, la versión y el dispositivo no se piden: llegan solos. Si el
 * servidor rechaza el envío (por ejemplo, otro mensaje hace menos de 15
 * segundos) el texto se conserva, para no perder lo que se escribió.
 */
export function FormularioMensaje({ pantalla }: { pantalla: string }) {
  const [tipo, setTipo] = useState<TipoMensaje>("sugerencia");
  const [texto, setTexto] = useState("");
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [enviando, empezarTransicion] = useTransition();

  const validado = validarMensaje(tipo, texto);
  const errorDeLargo = errorAlEscribir(tipo, texto);
  const opcion = OPCIONES.find((o) => o.valor === tipo)!;

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!validado.ok || enviando) return;
    setAviso(null);
    empezarTransicion(async () => {
      // Si la llamada lanza (sin señal, deploy en curso) el texto se conserva y se avisa, en vez de romper la pantalla.
      const resultado = await atrapar(() => enviarMensajeAction(tipo, texto, pantalla), "No se pudo enviar. Probá de nuevo.");
      if (resultado.ok) setTexto("");
      setAviso(resultado);
    });
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Tipo de mensaje">
        {OPCIONES.map(({ valor, ayuda }) => (
          <button
            key={valor}
            type="button"
            aria-pressed={tipo === valor}
            onClick={() => setTipo(valor)}
            className={`flex flex-col gap-0.5 rounded-lg border px-3 py-2.5 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-blue-light ${
              tipo === valor ? "border-blue bg-blue/15" : "border-surface-high bg-surface hover:border-blue-light"
            }`}
          >
            <span className={`text-sm font-bold ${tipo === valor ? "text-ink" : "text-body"}`}>{ETIQUETA_TIPO[valor]}</span>
            <span className="text-xs text-muted">{ayuda}</span>
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="mensaje-profe" className="sr-only">
          Tu mensaje
        </label>
        <textarea
          id="mensaje-profe"
          value={texto}
          onChange={(e) => {
            setTexto(e.target.value);
            setAviso(null);
          }}
          rows={4}
          placeholder={opcion.placeholder}
          aria-invalid={errorDeLargo !== null}
          className="hover-field w-full resize-y rounded-lg bg-surface-high px-3.5 py-3 text-sm text-ink outline-none placeholder:text-muted focus:ring-2 focus:ring-blue-light"
        />
        {/* Sin `maxLength`: cuenta unidades UTF-16 y cortaría los emojis a la mitad del límite. El tope se avisa acá y lo impone la validación. */}
        <div className="flex items-start justify-between gap-3 text-[0.6875rem]">
          <p className="text-danger" role={errorDeLargo ? "alert" : undefined}>
            {errorDeLargo}
          </p>
          <p className={`shrink-0 ${errorDeLargo ? "text-danger" : "text-muted"}`}>
            {Array.from(texto).length}/{LARGO_MAXIMO_MENSAJE}
          </p>
        </div>
      </div>

      {aviso && (
        <p
          role={aviso.ok ? "status" : "alert"}
          className={`flex items-center gap-2.5 rounded-lg p-3 text-sm ${
            aviso.ok ? "border border-blue-light/25 bg-blue/10 text-ink" : "bg-surface-high text-danger"
          }`}
        >
          {aviso.ok ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-blue-light" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          {aviso.ok ? "Gracias, ya le llegó al profe." : aviso.error}
        </p>
      )}

      <button
        type="submit"
        disabled={!validado.ok || enviando}
        className="glow-blue flex min-h-11 items-center justify-center gap-2 rounded-full bg-blue px-5 text-sm font-bold text-ink outline-none transition-transform hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-blue-light disabled:pointer-events-none disabled:opacity-50"
      >
        {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        Enviar
      </button>
    </form>
  );
}
