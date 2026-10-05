"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Bell, Check } from "lucide-react";
import { HojaInferior } from "@/components/HojaInferior";
import { PortalCuerpo } from "@/components/PortalCuerpo";
import { EASE_OUT, MOTION_DURATION } from "@/lib/motion";
import { momentoRelativo } from "@/lib/fecha";
import { detalleNotificacion, hrefNotificacion, type Notificacion } from "@/lib/notificaciones";
import type { Notificaciones } from "./useNotificaciones";

/** El nombre accesible empieza con el texto visible ("Avisos" en mobile), para quien navega por voz. */
function etiquetaCampana(noLeidas: number, nombre = "Notificaciones"): string {
  return noLeidas > 0 ? `${nombre}, ${noLeidas} sin leer` : nombre;
}

/** La campana con el número de no leídas encima (crimson con texto claro, como todo relleno de marca). */
function IconoCampana({ noLeidas }: { noLeidas: number }) {
  return (
    <span className="relative inline-flex">
      <Bell className="h-5 w-5" />
      {noLeidas > 0 && (
        <span
          aria-hidden="true"
          className="absolute -right-2 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-blue px-1 text-[0.6rem] font-bold leading-none tabular-nums text-ink"
        >
          {noLeidas > 9 ? "9+" : noLeidas}
        </span>
      )}
    </span>
  );
}

/**
 * Escritorio: la campana arriba de la barra lateral, junto a "Panel". Abre un
 * panel flotante al costado de la barra. Va por portal porque la barra tiene
 * `overflow-y-auto` y recortaría cualquier cosa que se salga de ella.
 */
export function CampanaLateral({ notificaciones }: { notificaciones: Notificaciones }) {
  const [posicion, setPosicion] = useState<{ top: number; left: number } | null>(null);
  const abierto = posicion !== null;
  const botonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const prefiereMenosMovimiento = useReducedMotion();

  function alternar() {
    if (abierto) {
      setPosicion(null);
      return;
    }
    const boton = botonRef.current;
    if (!boton) return;
    const borde = (boton.closest("nav") ?? boton).getBoundingClientRect();
    setPosicion({ top: boton.getBoundingClientRect().top, left: borde.right + 8 });
  }

  useEffect(() => {
    if (!abierto) return;
    panelRef.current?.focus();

    function alTeclear(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      setPosicion(null);
      botonRef.current?.focus();
    }
    function alTocarAfuera(e: PointerEvent) {
      const objetivo = e.target as Node;
      if (panelRef.current?.contains(objetivo) || botonRef.current?.contains(objetivo)) return;
      setPosicion(null);
    }
    // La posición se calculó al abrir: si cambia el tamaño de la ventana (o el
    // de la barra, que se redimensiona arrastrando), se cierra en vez de quedar flotando mal.
    function alRedimensionar() {
      setPosicion(null);
    }

    window.addEventListener("keydown", alTeclear);
    document.addEventListener("pointerdown", alTocarAfuera);
    window.addEventListener("resize", alRedimensionar);
    return () => {
      window.removeEventListener("keydown", alTeclear);
      document.removeEventListener("pointerdown", alTocarAfuera);
      window.removeEventListener("resize", alRedimensionar);
    };
  }, [abierto]);

  return (
    <>
      <button
        ref={botonRef}
        type="button"
        onClick={alternar}
        aria-label={etiquetaCampana(notificaciones.noLeidas)}
        title="Notificaciones"
        aria-haspopup="dialog"
        aria-expanded={abierto}
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-surface-high hover:text-ink ${
          abierto ? "bg-surface-high text-ink" : "text-muted"
        }`}
      >
        <IconoCampana noLeidas={notificaciones.noLeidas} />
      </button>

      <PortalCuerpo>
        <AnimatePresence>
          {posicion && (
            <motion.div
              ref={panelRef}
              role="dialog"
              aria-label="Notificaciones"
              tabIndex={-1}
              initial={{
                opacity: 0,
                transform: prefiereMenosMovimiento ? "translate3d(0, 0, 0)" : "translate3d(-6px, 0, 0)",
              }}
              animate={{ opacity: 1, transform: "translate3d(0, 0, 0)" }}
              exit={{ opacity: 0 }}
              transition={{ duration: MOTION_DURATION.base, ease: EASE_OUT }}
              style={{ top: posicion.top, left: posicion.left }}
              className="fixed z-[60] flex max-h-[min(75vh,40rem)] w-[23rem] flex-col overflow-hidden rounded-2xl border border-muted/15 bg-surface-high outline-none"
            >
              <ListaNotificaciones notificaciones={notificaciones} onNavegar={() => setPosicion(null)} />
            </motion.div>
          )}
        </AnimatePresence>
      </PortalCuerpo>
    </>
  );
}

/**
 * Mobile: una pestaña más en la barra de abajo ("Avisos"), con el mismo
 * número encima. Abre la hoja inferior compartida en vez de un desplegable.
 */
export function CampanaMovil({ notificaciones }: { notificaciones: Notificaciones }) {
  const [abierto, setAbierto] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        aria-haspopup="dialog"
        aria-label={etiquetaCampana(notificaciones.noLeidas, "Avisos")}
        className={`flex flex-col items-center gap-1 py-2.5 text-[0.7rem] font-bold ${
          abierto ? "text-blue-light" : "text-muted"
        }`}
      >
        <IconoCampana noLeidas={notificaciones.noLeidas} />
        Avisos
      </button>

      <HojaInferior abierto={abierto} etiqueta="Notificaciones" onCerrar={() => setAbierto(false)}>
        <ListaNotificaciones notificaciones={notificaciones} onNavegar={() => setAbierto(false)} enHoja />
      </HojaInferior>
    </>
  );
}

function ListaNotificaciones({
  notificaciones,
  onNavegar,
  enHoja = false,
}: {
  notificaciones: Notificaciones;
  onNavegar: () => void;
  /** En la hoja inferior: el contenedor ya tiene padding y la X de cerrar ocupa la esquina derecha. */
  enHoja?: boolean;
}) {
  const { notificaciones: lista, noLeidas, marcarLeida, marcarTodas } = notificaciones;

  return (
    <div className={`flex min-h-0 flex-1 flex-col ${enHoja ? "gap-3" : ""}`}>
      <div className={`flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 ${enHoja ? "pr-10" : "px-4 pb-2 pt-4"}`}>
        <h2 className="text-sm font-bold text-ink">Notificaciones</h2>
        <button
          type="button"
          onClick={marcarTodas}
          disabled={noLeidas === 0}
          className="text-xs font-bold text-blue-light transition-colors hover:text-ink disabled:cursor-default disabled:text-muted/60"
        >
          Marcar todas como leídas
        </button>
      </div>

      {lista.length === 0 ? (
        <p className={`text-sm text-muted ${enHoja ? "py-4" : "px-4 pb-6 pt-2"}`}>
          Todavía no hay notificaciones. Cuando un alumno termine un entrenamiento, te aparece acá.
        </p>
      ) : (
        <ul className={`flex min-h-0 flex-col gap-1 ${enHoja ? "" : "scroll-blue overflow-y-auto px-2 pb-2"}`}>
          {lista.map((n) => (
            <RenglonNotificacion
              key={n.id}
              notificacion={n}
              onAbrir={() => {
                if (!n.leida) marcarLeida(n.id);
                onNavegar();
              }}
              onMarcarLeida={() => marcarLeida(n.id)}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function RenglonNotificacion({
  notificacion: n,
  onAbrir,
  onMarcarLeida,
}: {
  notificacion: Notificacion;
  onAbrir: () => void;
  onMarcarLeida: () => void;
}) {
  const contexto = [detalleNotificacion(n), momentoRelativo(n.creadaEn)].filter(Boolean).join(" · ");

  return (
    <li
      className={`relative flex items-start gap-2.5 rounded-xl p-3 transition-colors ${
        n.leida ? "hover:bg-surface" : "bg-blue/10 hover:bg-blue/15"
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
        {n.cuerpo && <span className="line-clamp-2 text-sm italic leading-snug text-body">“{n.cuerpo}”</span>}
        <span className="text-xs text-muted">{contexto}</span>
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
