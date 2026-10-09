"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, MessageCircle } from "lucide-react";
import { HojaInferior } from "@/components/HojaInferior";
import { ordenarDolorPrimero } from "@/lib/notificaciones";
import { RenglonNotificacion } from "./RenglonNotificacion";
import { useNotificaciones } from "./ProveedorNotificaciones";

/**
 * El botón verde fijo abajo a la derecha, como el de WhatsApp: está siempre en
 * todo el panel, con el número de no leídas encima, y abre un modal con lo que
 * está sin leer (hoja inferior en mobile). Lo ya leído está en la página de
 * Comentarios. En mobile va arriba de la barra de navegación de abajo.
 */
export function BotonNotificaciones() {
  const { notificaciones, noLeidas, marcarLeida, marcarTodas } = useNotificaciones();
  const [abierto, setAbierto] = useState(false);
  const pathname = usePathname();
  // En la bandeja taparía el botón de enviar, y lo que avisa ya está a la vista.
  if (pathname.startsWith("/admin/conversaciones")) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        aria-haspopup="dialog"
        aria-label={noLeidas > 0 ? `Notificaciones, ${noLeidas} sin leer` : "Notificaciones"}
        title="Notificaciones"
        className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-[#25d366] text-night shadow-[0_8px_24px_-8px_rgb(37_211_102/0.6)] transition-transform duration-200 hover:-translate-y-0.5 active:scale-95 lg:bottom-6 lg:right-6"
      >
        <MessageCircle className="h-7 w-7" strokeWidth={2.25} />
        {noLeidas > 0 && (
          <span
            aria-hidden="true"
            className="absolute -right-1 -top-1 flex h-6 min-w-6 items-center justify-center rounded-full bg-blue px-1.5 text-xs font-bold tabular-nums text-ink ring-2 ring-night"
          >
            {noLeidas > 99 ? "99+" : noLeidas}
          </span>
        )}
      </button>

      <HojaInferior abierto={abierto} etiqueta="Notificaciones sin leer" onCerrar={() => setAbierto(false)}>
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 pr-10">
            <h2 className="text-base font-bold text-ink">
              Sin leer{noLeidas > 0 && <span className="text-muted"> · {noLeidas}</span>}
            </h2>
            {noLeidas > 0 && (
              <button
                type="button"
                onClick={marcarTodas}
                className="text-xs font-bold text-blue-light transition-colors hover:text-ink"
              >
                Marcar todas como leídas
              </button>
            )}
          </div>

          {notificaciones.length === 0 ? (
            <p className="py-2 text-sm text-muted">
              No tenés nada sin leer. Cuando un alumno termine un entrenamiento, te aparece acá.
            </p>
          ) : (
            <ul className="flex flex-col gap-1">
              {ordenarDolorPrimero(notificaciones).map((n) => (
                <RenglonNotificacion
                  key={n.id}
                  notificacion={n}
                  onAbrir={() => {
                    marcarLeida(n.id);
                    setAbierto(false);
                  }}
                  onMarcarLeida={() => marcarLeida(n.id)}
                  onRespondido={() => marcarLeida(n.id)}
                />
              ))}
            </ul>
          )}

          <Link
            href="/admin/comentarios"
            prefetch={false}
            onClick={() => setAbierto(false)}
            className="flex items-center justify-center gap-1.5 rounded-full border border-surface px-4 py-2.5 text-sm font-bold text-body transition-colors hover:border-blue-light hover:text-ink"
          >
            Ver todos los comentarios
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </HojaInferior>
    </>
  );
}
