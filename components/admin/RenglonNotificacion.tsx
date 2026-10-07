"use client";

import Link from "next/link";
import { Check, TriangleAlert } from "lucide-react";
import { momentoRelativo } from "@/lib/fecha";
import { avisoDolor, detalleNotificacion, hrefNotificacion, type Notificacion } from "@/lib/notificaciones";

/**
 * Una notificación en una lista (el modal del botón verde o la página de
 * Comentarios). Todo el renglón lleva al recurso; si no está leída, tocarlo la
 * marca, y el botón de la derecha la marca sin navegar.
 */
export function RenglonNotificacion({
  notificacion: n,
  onAbrir,
  onMarcarLeida,
  comoTarjeta = false,
}: {
  notificacion: Notificacion;
  onAbrir: () => void;
  onMarcarLeida: () => void;
  /** En la página (sobre el fondo de la app) las leídas van en tarjeta; en el modal, sin fondo. */
  comoTarjeta?: boolean;
}) {
  const molestia = avisoDolor(n);
  const contexto = [detalleNotificacion(n), momentoRelativo(n.creadaEn)].filter(Boolean).join(" · ");

  return (
    <li
      className={`relative flex items-start gap-2.5 rounded-xl p-3 transition-colors ${
        n.leida
          ? comoTarjeta
            ? "bg-surface hover:bg-surface-high"
            : "hover:bg-surface"
          : "bg-blue/10 hover:bg-blue/15"
      }`}
    >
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
        {/* Un comentario al terminar el entrenamiento se contesta desde el día: el link ya va ahí. */}
        {n.tipo === "entrenamiento_completado" && n.cuerpo && (
          <span className="text-xs font-bold text-blue-light">Responder</span>
        )}
      </Link>
      {!n.leida && (
        <button
          type="button"
          onClick={onMarcarLeida}
          aria-label="Marcar como leída"
          title="Marcar como leída"
          className="relative z-10 -mr-1 -mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface hover:text-ink"
        >
          <Check className="h-4 w-4" />
        </button>
      )}
    </li>
  );
}
