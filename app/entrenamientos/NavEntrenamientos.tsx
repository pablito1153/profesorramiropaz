"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { CircleCheck, ClipboardList, Dumbbell, History, KeyRound, LogOut, Menu, Salad, X } from "lucide-react";
import { logout } from "@/app/login/actions";
import { CambiarPassword } from "./CambiarPassword";

type ModalAbierto = "recomendaciones" | "password" | null;

const ITEM_CLASE = (activo: boolean) =>
  `flex items-center gap-3 rounded-md px-3 py-2.5 text-left text-sm font-bold transition-colors ${
    activo ? "bg-blue-light/20 text-blue-light" : "text-body hover:bg-surface-high hover:text-blue-light"
  }`;

/**
 * Nav del área del alumno: sidebar fija en desktop (`lg:flex`, siempre
 * visible, pegada al borde izquierdo — mismo tratamiento visual que
 * `NavegacionAdmin`, aunque sin el redimensionado/modo compacto de esa: acá
 * el ancho es fijo), drawer deslizante en mobile (oculto por defecto, se
 * abre con el botón hamburguesa). Vive en `layout.tsx` para estar presente
 * en todas las páginas del alumno (dashboard, historial, mis datos) sin
 * repetirse. Los items que son páginas (Historial, Mis datos) navegan con
 * `Link`; los que son contenido puntual (Recomendaciones, Cambiar
 * contraseña) abren un modal acá mismo en vez de una ruta nueva.
 */
export function NavEntrenamientos({ alumno }: { alumno: { nombre: string; email: string } }) {
  const pathname = usePathname();
  const [mobileAbierto, setMobileAbierto] = useState(false);
  const [modal, setModal] = useState<ModalAbierto>(null);

  function abrirModal(cual: ModalAbierto) {
    setMobileAbierto(false);
    setModal(cual);
  }

  // El nav vive en el layout compartido, así que sobrevive a la navegación
  // entre /entrenamientos, /historial y /cuestionario (no se remonta). Sin
  // esto, un drawer o modal abierto quedaría abierto encima de la página de
  // destino si se navega por atrás/adelante del navegador en vez de por los
  // propios botones de cerrar. Ajustado durante el render (no en un efecto,
  // mismo patrón que `RegistrarEntrenamiento`) para no disparar un
  // set-state-en-efecto solo para reflejar algo que ya sabemos acá.
  const [pathnamePrevio, setPathnamePrevio] = useState(pathname);
  if (pathname !== pathnamePrevio) {
    setPathnamePrevio(pathname);
    setMobileAbierto(false);
    setModal(null);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setMobileAbierto(true)}
        aria-label="Abrir menú"
        className="fixed right-4 top-4 z-40 flex h-10 w-10 items-center justify-center rounded-full bg-surface-high text-ink transition-colors hover:text-blue-light lg:hidden"
      >
        <Menu className="h-5 w-5" />
      </button>

      <nav className="hidden shrink-0 flex-col border-r border-surface-high bg-surface/60 lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-60 lg:overflow-y-auto">
        <ContenidoNav pathname={pathname} alumno={alumno} onAbrirModal={abrirModal} onNavegar={() => {}} />
      </nav>

      <DrawerMobile abierto={mobileAbierto} onCerrar={() => setMobileAbierto(false)}>
        <ContenidoNav
          pathname={pathname}
          alumno={alumno}
          onAbrirModal={abrirModal}
          onNavegar={() => setMobileAbierto(false)}
        />
      </DrawerMobile>

      <ModalRecomendaciones abierto={modal === "recomendaciones"} onCerrar={() => setModal(null)} />
      <ModalCambiarPassword abierto={modal === "password"} onCerrar={() => setModal(null)} />
    </>
  );
}

/**
 * Cuerpo del nav — marca arriba, items, nombre/email + "Cerrar sesión"
 * abajo — compartido tal cual entre la sidebar de desktop y el drawer de
 * mobile (a pedido: "usa exactamente la misma navbar"), para que ambas
 * queden visualmente idénticas y no haya dos versiones para mantener.
 */
function ContenidoNav({
  pathname,
  alumno,
  onAbrirModal,
  onNavegar,
}: {
  pathname: string;
  alumno: { nombre: string; email: string };
  onAbrirModal: (cual: ModalAbierto) => void;
  onNavegar: () => void;
}) {
  return (
    <>
      <div className="flex items-center gap-2 px-5 pb-4 pt-6">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-blue text-ink">
          <Dumbbell className="h-4 w-4" />
        </span>
        <span className="font-display text-2xl uppercase leading-none tracking-tight text-ink">
          Entrenamientos
        </span>
      </div>

      <div className="flex flex-col gap-1 px-3">
        <ItemsNav pathname={pathname} onAbrirModal={onAbrirModal} onNavegar={onNavegar} />
      </div>

      <div className="mt-auto flex flex-col gap-2 border-t border-surface-high px-3 pb-4 pt-3">
        <div className="flex min-w-0 flex-col px-3">
          <span className="truncate text-sm font-bold text-ink">{alumno.nombre}</span>
          <span className="truncate text-xs text-muted">{alumno.email}</span>
        </div>
        <BotonSalir />
      </div>
    </>
  );
}

function ItemsNav({
  pathname,
  onAbrirModal,
  onNavegar,
}: {
  pathname: string;
  onAbrirModal: (cual: ModalAbierto) => void;
  onNavegar: () => void;
}) {
  return (
    <>
      <Link
        href="/entrenamientos/historial"
        onClick={onNavegar}
        className={ITEM_CLASE(pathname === "/entrenamientos/historial")}
      >
        <History className="h-4 w-4 shrink-0" />
        Historial
      </Link>
      <button type="button" onClick={() => onAbrirModal("recomendaciones")} className={ITEM_CLASE(false)}>
        <Salad className="h-4 w-4 shrink-0" />
        Recomendaciones alimenticias
      </button>
      <Link
        href="/entrenamientos/cuestionario"
        onClick={onNavegar}
        className={ITEM_CLASE(pathname === "/entrenamientos/cuestionario")}
      >
        <ClipboardList className="h-4 w-4 shrink-0" />
        Mis datos
      </Link>
      <button type="button" onClick={() => onAbrirModal("password")} className={ITEM_CLASE(false)}>
        <KeyRound className="h-4 w-4 shrink-0" />
        Cambiar contraseña
      </button>
    </>
  );
}

/** "Cerrar sesión": aparte de `ItemsNav` porque en el sidebar de desktop va
 * pegado al bloque de nombre/email, no mezclado en la lista de secciones
 * (mismo criterio que `NavegacionAdmin`). */
function BotonSalir() {
  return (
    <form action={logout}>
      <button type="submit" className={`w-full ${ITEM_CLASE(false)}`}>
        <LogOut className="h-4 w-4 shrink-0" />
        Cerrar sesión
      </button>
    </form>
  );
}

function DrawerMobile({
  abierto,
  onCerrar,
  children,
}: {
  abierto: boolean;
  onCerrar: () => void;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!abierto) return;
    function alTeclear(e: KeyboardEvent) {
      if (e.key === "Escape") onCerrar();
    }
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [abierto, onCerrar]);

  return (
    <AnimatePresence>
      {abierto && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          role="dialog"
          aria-modal="true"
          aria-label="Menú"
          onClick={onCerrar}
          className="fixed inset-0 z-[70] bg-night/90 lg:hidden"
        >
          <motion.nav
            initial={{ x: "-100%" }}
            animate={{ x: 0 }}
            exit={{ x: "-100%" }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            onClick={(e) => e.stopPropagation()}
            className="relative flex h-full w-64 flex-col bg-surface-high"
          >
            <button
              type="button"
              onClick={onCerrar}
              aria-label="Cerrar menú"
              className="absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full text-muted transition-colors hover:text-blue-light"
            >
              <X className="h-4 w-4" />
            </button>
            {children}
          </motion.nav>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

const RECOMENDACIONES_ALIMENTICIAS = [
  "Tomá agua durante todo el día, no solo en el entreno.",
  "Sumá una fuente de proteína en cada comida principal.",
  "Comé algo liviano 1-2h antes de entrenar, y proteína + carbos después.",
  "Priorizá comida real por sobre suplementos.",
  "Dormí bien: es parte de la recuperación.",
];

function ModalRecomendaciones({ abierto, onCerrar }: { abierto: boolean; onCerrar: () => void }) {
  useEffect(() => {
    if (!abierto) return;
    function alTeclear(e: KeyboardEvent) {
      if (e.key === "Escape") onCerrar();
    }
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [abierto, onCerrar]);

  return (
    <AnimatePresence>
      {abierto && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          role="dialog"
          aria-modal="true"
          aria-label="Recomendaciones alimenticias"
          onClick={onCerrar}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-night/90 p-4"
        >
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar"
            className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-surface-high text-ink transition-colors hover:text-blue-light"
          >
            <X className="h-5 w-5" />
          </button>

          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            onClick={(e) => e.stopPropagation()}
            className="flex w-[min(90vw,26rem)] flex-col gap-4 rounded-lg border border-blue-light/30 bg-surface-high p-6 shadow-[0_0_40px_-14px_rgb(237_100_110_/_0.5)]"
          >
            <p className="flex items-center gap-2 font-bold text-ink">
              <Salad className="h-5 w-5 text-blue-light" />
              Recomendaciones alimenticias
            </p>

            <ul className="flex flex-col gap-3 text-sm text-body">
              {RECOMENDACIONES_ALIMENTICIAS.map((texto) => (
                <li key={texto} className="flex items-start gap-2.5">
                  <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-blue-light" />
                  <span>{texto}</span>
                </li>
              ))}
            </ul>

            <p className="text-xs italic text-muted">
              Pronto vas a poder descargar acá la guía completa en PDF.
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function ModalCambiarPassword({ abierto, onCerrar }: { abierto: boolean; onCerrar: () => void }) {
  useEffect(() => {
    if (!abierto) return;
    function alTeclear(e: KeyboardEvent) {
      if (e.key === "Escape") onCerrar();
    }
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [abierto, onCerrar]);

  return (
    <AnimatePresence>
      {abierto && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          role="dialog"
          aria-modal="true"
          aria-label="Cambiar contraseña"
          onClick={onCerrar}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-night/90 p-4"
        >
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar"
            className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-surface-high text-ink transition-colors hover:text-blue-light"
          >
            <X className="h-5 w-5" />
          </button>

          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            onClick={(e) => e.stopPropagation()}
            className="w-[min(90vw,26rem)]"
          >
            <CambiarPassword abiertoPorDefecto />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
