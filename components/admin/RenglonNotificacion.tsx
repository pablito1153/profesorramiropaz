"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, MessageSquareReply, TriangleAlert } from "lucide-react";
import { momentoRelativo } from "@/lib/fecha";
import { RespuestaInline } from "./RespuestaInline";
import { avisoDolor, detalleNotificacion, hrefNotificacion, type Notificacion } from "@/lib/notificaciones";

/**
 * Una notificación en una lista (el modal del botón verde o la página de
 * Comentarios). Todo el renglón lleva al recurso ("Ir al día"); si no está
 * leída, tocarlo la marca. Debajo: "Responder" abre un cuadro ahí mismo (con
 * las respuestas frecuentes) y "Ya lo vi" la marca leída sin responder.
 */
export function RenglonNotificacion({
  notificacion: n,
  onAbrir,
  onMarcarLeida,
  onRespondido,
  sinResponder = false,
  puedeResponder = true,
  comoTarjeta = false,
}: {
  notificacion: Notificacion;
  onAbrir: () => void;
  onMarcarLeida: () => void;
  /** Se mandó una respuesta desde el cuadro del renglón (el padre la marca leída y actualiza "sin responder"). */
  onRespondido: () => void;
  /** Muestra la marca "Sin responder" (solo la página de Comentarios lo calcula). */
  sinResponder?: boolean;
  /** Falso si el alumno ya no es de este admin: la base no le dejaría escribir. */
  puedeResponder?: boolean;
  /** En la página (sobre el fondo de la app) las leídas van en tarjeta; en el modal, sin fondo. */
  comoTarjeta?: boolean;
}) {
  const [respondiendo, setRespondiendo] = useState(false);
  const molestia = avisoDolor(n);
  const contexto = [detalleNotificacion(n), momentoRelativo(n.creadaEn)].filter(Boolean).join(" · ");

  return (
    <li
      className={`relative flex flex-col gap-1 rounded-xl p-3 transition-colors ${
        n.leida
          ? comoTarjeta
            ? "bg-surface hover:bg-surface-high"
            : "hover:bg-surface"
          : "bg-blue/10 hover:bg-blue/15"
      }`}
    >
      <div className="flex items-start gap-2.5">
      <span
        aria-hidden="true"
        className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.leida ? "bg-transparent" : "bg-blue-light"}`}
      />
      {/* El link se estira sobre todo el renglón (after:inset-0); el botón de marcar queda encima. */}
      <Link
        href={hrefNotificacion(n)}
        prefetch={false}
        onClick={onAbrir}
        className="flex min-w-0 flex-1 flex-col gap-1 rounded-xl outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-blue-light"
      >
        <span className={`text-sm leading-snug ${n.leida ? "text-muted" : "font-bold text-ink"}`}>
          {!n.leida && <span className="sr-only">Sin leer: </span>}
          {n.titulo}
        </span>
        {molestia && (
          <span className="flex items-start gap-1.5 text-sm font-bold leading-snug text-amber-300">
            <TriangleAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
            {molestia}
          </span>
        )}
        {n.cuerpo && <span className="line-clamp-3 text-sm italic leading-snug text-body">“{n.cuerpo}”</span>}
        {/* La hora relativa depende de cuándo se pinta: puede diferir por segundos entre servidor y navegador. */}
        <span className="text-xs text-muted" suppressHydrationWarning>
          {contexto}
        </span>
        {sinResponder && <span className="text-xs font-bold text-amber-300">Sin responder</span>}
      </Link>
      </div>
      {/* Las acciones quedan encima del link estirado (z-10). */}
      {!respondiendo && (
        <div className="relative z-10 flex flex-wrap items-center gap-x-4 gap-y-1 pl-[1.125rem]">
          {n.alumnoId && puedeResponder && (
            <button
              type="button"
              onClick={() => setRespondiendo(true)}
              className="flex items-center gap-1 py-1 text-xs font-bold text-blue-light hover:underline"
            >
              <MessageSquareReply className="h-3.5 w-3.5" />
              Responder
            </button>
          )}
          {!n.leida && (
            <button
              type="button"
              onClick={onMarcarLeida}
              className="flex items-center gap-1 py-1 text-xs font-bold text-muted transition-colors hover:text-ink"
            >
              <Check className="h-3.5 w-3.5" />
              Ya lo vi
            </button>
          )}
        </div>
      )}
      {respondiendo && n.alumnoId && (
        <div className="pl-[1.125rem]">
          <RespuestaInline
            alumnoId={n.alumnoId}
            diaId={n.datos.diaId}
            nombreAlumno="tu alumno"
            onCancelar={() => setRespondiendo(false)}
            onEnviado={() => {
              setRespondiendo(false);
              onRespondido();
            }}
          />
        </div>
      )}
    </li>
  );
}
