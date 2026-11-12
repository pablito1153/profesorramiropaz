"use client";

import { useState } from "react";
import { Check, Copy, MessageCircle } from "lucide-react";
import { linkWhatsApp, textoAccesoWhatsApp } from "@/lib/texto-acceso";

/**
 * Email y clave temporal de un alumno, con lo necesario para pasárselos por
 * WhatsApp: copiar el mensaje armado (para pegarlo en el chat que ya existe)
 * o abrir WhatsApp con el mensaje escrito y elegir a quién.
 */
export function CompartirAcceso({ nombre, email, password }: { nombre: string; email: string; password: string }) {
  const [copiado, setCopiado] = useState(false);
  const texto = textoAccesoWhatsApp({ nombre, email, password });

  async function copiar() {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 1500);
    } catch {
      // Sin permiso de portapapeles: email y clave siguen a la vista.
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2 rounded-md bg-surface p-3 text-sm">
        <span className="break-all text-ink">
          <span className="text-muted">Email:</span> {email}
        </span>
        <span className="text-ink">
          <span className="text-muted">Clave temporal:</span>{" "}
          <span className="font-bold tracking-wide">{password}</span>
        </span>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={copiar}
          className="flex flex-1 basis-40 items-center justify-center gap-2 rounded-full border border-blue-light bg-transparent px-4 py-2.5 text-sm font-bold text-ink transition-colors hover:bg-blue"
        >
          {copiado ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          {copiado ? "Copiado" : "Copiar mensaje"}
        </button>
        <a
          href={linkWhatsApp(texto)}
          target="_blank"
          rel="noopener noreferrer"
          className="flex flex-1 basis-40 items-center justify-center gap-2 rounded-full border border-blue-light bg-transparent px-4 py-2.5 text-sm font-bold text-ink transition-colors hover:bg-blue"
        >
          <MessageCircle className="h-4 w-4" />
          Abrir WhatsApp
        </a>
      </div>
    </div>
  );
}
