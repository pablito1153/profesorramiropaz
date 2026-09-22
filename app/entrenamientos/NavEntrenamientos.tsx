"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ClipboardList,
  Dumbbell,
  History,
  KeyRound,
  LogOut,
  Menu,
  MessageSquare,
  Salad,
  User,
  X,
} from "lucide-react";
import { logout } from "@/app/login/actions";
import { glassButtonVariants } from "@/components/ui/glass-button";
import { EASE_DRAWER, EASE_OUT, MOTION_DURATION } from "@/lib/motion";
import { marcarMensajeVistoAction } from "./actions";
import { CambiarPassword } from "./CambiarPassword";

type ModalAbierto = "mensaje" | "password" | null;

/** La ruta del dashboard: el único lugar donde el mensaje del profe se abre solo. */
const RUTA_DASHBOARD = "/entrenamientos";

/** `verde` es exclusivo del montaje en Nutrición (ver `verde` en `NavEntrenamientos`): mismo trato visual, paleta verde en vez de roja. */
const ITEM_CLASE = (activo: boolean, verde: boolean) =>
  verde
    ? `flex items-center gap-3 rounded-md px-3 py-2.5 text-left text-sm font-bold transition-colors ${
        activo ? "bg-verde-light/20 text-verde-light" : "text-body hover:bg-surface-high hover:text-verde-light"
      }`
    : `flex items-center gap-3 rounded-md px-3 py-2.5 text-left text-sm font-bold transition-colors ${
        activo ? "bg-blue-light/20 text-blue-light" : "text-body hover:bg-surface-high hover:text-blue-light"
      }`;

/** Tarjeta interna de los modales que traen su propio contenido (no `CambiarPassword`, que ya trae la suya). */
const TARJETA_MODAL = (verde: boolean) =>
  verde
    ? "flex flex-col gap-4 rounded-lg border border-verde-light/30 bg-surface-high p-6 shadow-[0_0_40px_-14px_rgb(157_220_173_/_0.5)]"
    : "flex flex-col gap-4 rounded-lg border border-blue-light/30 bg-surface-high p-6 shadow-[0_0_40px_-14px_rgb(237_100_110_/_0.5)]";

/**
 * Nav del área del alumno: sidebar fija en desktop (`lg:flex`, siempre
 * visible, pegada al borde izquierdo — mismo tratamiento visual que
 * `NavegacionAdmin`, aunque sin el redimensionado/modo compacto de esa: acá
 * el ancho es fijo), drawer deslizante en mobile (oculto por defecto, se
 * abre con el botón hamburguesa). Vive en `layout.tsx` para estar presente
 * en todas las páginas del alumno (dashboard, historial, mis datos) sin
 * repetirse. Las tres áreas principales también aparecen como barra inferior
 * en mobile; el drawer conserva las acciones secundarias de la cuenta.
 *
 * El mensaje del profe además se abre solo la primera vez que el alumno lo
 * recibe (ver abajo). Vive acá y no en el dashboard justamente para que el
 * item del menú y la apertura automática sean el mismo modal, con un solo
 * estado, en vez de dos copias en dos lugares.
 */
export function NavEntrenamientos({
  alumno,
  mensajePeriodo,
  mensajeSinVer,
  verde = false,
}: {
  alumno: { nombre: string; email: string };
  mensajePeriodo: string | null;
  mensajeSinVer: boolean;
  /** Tema verde exclusivo del montaje en `/nutricion` — ver `app/nutricion/layout.tsx`. */
  verde?: boolean;
}) {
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

  // Apertura automática del mensaje del profe, sólo en el dashboard (en
  // Historial y Mis datos la nota es irrelevante y no tiene por qué
  // interrumpir). No alcanza con inicializar `modal` en el useState: como el
  // nav no se remonta al navegar, alguien que entra directo a Historial y
  // después va al dashboard no vería nada hasta la próxima carga real. Por eso
  // se evalúa en cada render, con el mismo patrón que el bloque de arriba —
  // y va DESPUÉS a propósito: al navegar hacia el dashboard los dos corren en
  // el mismo render, y este tiene que pisar el `null` del otro.
  const [yaSeAutoAbrio, setYaSeAutoAbrio] = useState(false);
  if (mensajeSinVer && pathname === RUTA_DASHBOARD && !yaSeAutoAbrio) {
    setYaSeAutoAbrio(true);
    setModal("mensaje");
  }

  // `mensajeSinVer` viene del server y no se recalcula mientras el alumno
  // sigue en la página, así que sin este flag cerrar el modal mandaría otra
  // escritura idéntica cada vez que lo reabre desde el menú.
  const [yaSeMarco, setYaSeMarco] = useState(false);

  function cerrarMensaje() {
    setModal(null);
    if (!mensajeSinVer || yaSeMarco || !mensajePeriodo) return;
    setYaSeMarco(true);
    // Sin await: el modal ya se cerró y nadie espera la respuesta. Si la
    // escritura falla, el alumno vuelve a ver la nota la próxima vez.
    void marcarMensajeVistoAction(mensajePeriodo);
  }

  return (
    <>
      <nav className="hidden shrink-0 flex-col border-r border-surface-high bg-surface/60 lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-60 lg:overflow-y-auto">
        <ContenidoNav
          pathname={pathname}
          alumno={alumno}
          hayMensaje={Boolean(mensajePeriodo)}
          mostrarNavPrincipal
          onAbrirModal={abrirModal}
          onNavegar={() => {}}
          verde={verde}
        />
      </nav>

      {/* Sin Entrenamiento/Historial/Nutrición: en mobile ya están en el dock inferior (NavegacionInferior), este drawer es solo para lo que no vive ahí. */}
      <DrawerMobile abierto={mobileAbierto} onCerrar={() => setMobileAbierto(false)} verde={verde}>
        <ContenidoNav
          pathname={pathname}
          alumno={alumno}
          hayMensaje={Boolean(mensajePeriodo)}
          mostrarNavPrincipal={false}
          onAbrirModal={abrirModal}
          onNavegar={() => setMobileAbierto(false)}
          verde={verde}
        />
      </DrawerMobile>

      <NavegacionInferior
        pathname={pathname}
        verde={verde}
        menuAbierto={mobileAbierto}
        onAbrirMenu={() => setMobileAbierto(true)}
      />

      <ModalMensajeDelProfe
        verde={verde}
        abierto={modal === "mensaje"}
        mensaje={mensajePeriodo ?? ""}
        onCerrar={cerrarMensaje}
      />
      <ModalCambiarPassword abierto={modal === "password"} onCerrar={() => setModal(null)} />
    </>
  );
}

/**
 * Cuerpo del nav — marca arriba, items, nombre/email + "Cerrar sesión"
 * abajo — compartido entre la sidebar de desktop y el drawer de mobile para
 * que las dos queden visualmente idénticas y no haya dos versiones para
 * mantener. Solo difieren en `mostrarNavPrincipal`: en mobile las tres
 * secciones principales (Entrenamiento/Historial/Nutrición) ya están en el
 * dock inferior, así que el drawer del hamburguesa se achica a lo que no
 * está ahí (Mensaje del profe, Mis datos, Cambiar contraseña) en vez de
 * duplicarlas; en desktop, sin dock, la sidebar las sigue mostrando todas.
 */
function ContenidoNav({
  pathname,
  alumno,
  hayMensaje,
  mostrarNavPrincipal,
  onAbrirModal,
  onNavegar,
  verde,
}: {
  pathname: string;
  alumno: { nombre: string; email: string };
  hayMensaje: boolean;
  mostrarNavPrincipal: boolean;
  onAbrirModal: (cual: ModalAbierto) => void;
  onNavegar: () => void;
  verde: boolean;
}) {
  return (
    <>
      <div className="px-5 pb-5 pt-6 text-center">
        <span className="font-display text-2xl uppercase leading-none tracking-tight text-ink">
          Profesor Ramiro Paz
        </span>
      </div>

      {/* Misma intensidad que el gradiente de los bloques de entrenamiento — ver lib/gradiente-tarjeta.ts (rgb(201 23 37 / 30%)). En Nutrición, verde en vez de rojo. */}
      <div
        aria-hidden="true"
        className={`mx-6 h-0.5 bg-gradient-to-r from-transparent to-transparent ${verde ? "via-verde/30" : "via-blue/30"}`}
      />

      <div className="mt-4 flex flex-col gap-1 px-3">
        <ItemsNav
          pathname={pathname}
          hayMensaje={hayMensaje}
          mostrarNavPrincipal={mostrarNavPrincipal}
          onAbrirModal={onAbrirModal}
          onNavegar={onNavegar}
          verde={verde}
        />
      </div>

      <div className="mt-auto flex flex-col gap-2 border-t border-surface-high px-3 pb-4 pt-3">
        <div className="flex min-w-0 flex-col px-3">
          <span className="truncate text-sm font-bold text-ink">{alumno.nombre}</span>
          <span className="truncate text-xs text-muted">{alumno.email}</span>
        </div>
        <BotonSalir verde={verde} />
      </div>
    </>
  );
}

function ItemsNav({
  pathname,
  hayMensaje,
  mostrarNavPrincipal,
  onAbrirModal,
  onNavegar,
  verde,
}: {
  pathname: string;
  hayMensaje: boolean;
  /** Entrenamiento/Historial/Nutrición: en mobile ya están en el dock inferior, no se repiten acá. */
  mostrarNavPrincipal: boolean;
  onAbrirModal: (cual: ModalAbierto) => void;
  onNavegar: () => void;
  verde: boolean;
}) {
  return (
    <>
      {/* Primero de la lista: es lo más "de ahora" que hay acá. Si el profe no
          dejó ninguna nota, el item directamente no existe. A diferencia de la
          apertura automática, está disponible en todas las páginas del alumno:
          es la forma de releer la nota después de haber cerrado el modal. */}
      {hayMensaje && (
        <button type="button" onClick={() => onAbrirModal("mensaje")} className={ITEM_CLASE(false, verde)}>
          <MessageSquare className="h-4 w-4 shrink-0" />
          Mensaje del profe
        </button>
      )}
      {mostrarNavPrincipal && (
        <>
          <Link
            href="/entrenamientos"
            onClick={onNavegar}
            className={ITEM_CLASE(pathname === "/entrenamientos", verde)}
          >
            <Dumbbell className="h-4 w-4 shrink-0" />
            Entrenamiento
          </Link>
          <Link
            href="/entrenamientos/historial"
            onClick={onNavegar}
            className={ITEM_CLASE(pathname === "/entrenamientos/historial", verde)}
          >
            <History className="h-4 w-4 shrink-0" />
            Historial
          </Link>
          <Link
            href="/nutricion"
            onClick={onNavegar}
            className={ITEM_CLASE(pathname.startsWith("/nutricion"), verde)}
          >
            <Salad className="h-4 w-4 shrink-0" />
            Nutrición
          </Link>
        </>
      )}
      <Link
        href="/entrenamientos/cuestionario"
        onClick={onNavegar}
        className={ITEM_CLASE(pathname === "/entrenamientos/cuestionario", verde)}
      >
        <ClipboardList className="h-4 w-4 shrink-0" />
        Mis datos
      </Link>
      <button type="button" onClick={() => onAbrirModal("password")} className={ITEM_CLASE(false, verde)}>
        <KeyRound className="h-4 w-4 shrink-0" />
        Cambiar contraseña
      </button>
    </>
  );
}

function NavegacionInferior({
  pathname,
  verde,
  menuAbierto,
  onAbrirMenu,
}: {
  pathname: string;
  verde: boolean;
  menuAbierto: boolean;
  onAbrirMenu: () => void;
}) {
  const items = [
    {
      href: "/nutricion",
      etiqueta: "Nutrición",
      icono: Salad,
      activo: pathname.startsWith("/nutricion"),
      // Sólo Historial se identifica con su propio color en cualquier
      // contexto (ver `.mobile-nav-glass-wrap-celeste` en globals.css); acá
      // no hay tercer prop de tema, es un ítem puntual.
      celeste: false,
    },
    {
      href: "/entrenamientos",
      etiqueta: "Entrenamiento",
      icono: Dumbbell,
      activo: pathname === "/entrenamientos",
      celeste: false,
    },
    {
      href: "/entrenamientos/historial",
      etiqueta: "Historial",
      icono: User,
      activo: pathname === "/entrenamientos/historial",
      celeste: true,
    },
  ];

  const variante = glassButtonVariants({ size: "sm" });

  const anillo = verde ? "focus-visible:ring-verde-light" : "focus-visible:ring-blue-light";

  return (
    // `sticky` (no `fixed`) + `order-last`: como flex item del mismo
    // contenedor que la columna de contenido (ver `EntrenamientosLayout`),
    // su posición "de flujo" queda última, justo antes del footer del root
    // layout (que es un hermano posterior a ese contenedor, fuera de acá).
    // Eso hace que el dock se pegue abajo mientras hay scroll pendiente —
    // igual que antes con `fixed` — pero no pueda cruzar ese límite: al
    // llegar al final queda anclado ahí mismo, sin superponerse al footer, y
    // en páginas cortas (donde el contenido ya entra en el viewport) nace
    // directamente en esa posición en vez de desaparecer.
    //
    // El sticky vive acá, en el contenedor, y no en el `<nav>`: desde que el
    // menú es una píldora aparte, los dos tienen que moverse como una sola
    // pieza.
    <div className="sticky order-last inset-x-0 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-50 mx-auto flex w-fit items-center gap-2 lg:hidden">
      <nav
        aria-label="Secciones principales del alumno"
        className={`mobile-glass-dock flex items-center gap-1 p-1 ${verde ? "mobile-glass-dock-verde" : ""}`}
      >
        {items.map((item) => (
          <div
            key={item.href}
            data-active={item.activo ? "true" : "false"}
            className={`glass-button-wrap mobile-nav-glass-wrap rounded-[1rem] ${
              item.celeste ? "mobile-nav-glass-wrap-celeste" : verde ? "mobile-nav-glass-wrap-verde" : ""
            }`}
          >
            {/* 63×48px: base h-11/w-11 (44px) +10% de alto, y +20% de ancho sobre el +20% ya pedido antes (44 × 1.2 × 1.2 ≈ 63). */}
            <Link
              href={item.href}
              aria-current={item.activo ? "page" : undefined}
              aria-label={item.etiqueta}
              className={`glass-button mobile-nav-glass-button group ${variante} flex h-[48px] w-[63px] items-center justify-center rounded-[1rem] focus-visible:outline-none focus-visible:ring-2 ${anillo} ${
                item.activo ? "text-ink" : "text-muted"
              }`}
            >
              <span className="glass-button-text flex items-center justify-center">
                <item.icono className="h-5 w-5 transition-transform duration-150 group-active:scale-95" />
              </span>
            </Link>
            <span aria-hidden="true" className="glass-button-shadow rounded-[1rem]" />
          </div>
        ))}
      </nav>

      {/* El menú, aparte: no es un destino más (no tiene ruta propia ni
          `aria-current`, y "activo" se calca del drawer abierto en vez de la
          URL), así que queda fuera del `<nav>` y en su propia píldora
          redonda — mismo vidrio y misma altura que el dock. */}
      <div
        className={`mobile-glass-dock mobile-glass-dock-circulo flex items-center p-1 ${
          verde ? "mobile-glass-dock-verde" : ""
        }`}
      >
        <div
          data-active={menuAbierto ? "true" : "false"}
          className={`glass-button-wrap mobile-nav-glass-wrap rounded-full ${
            verde ? "mobile-nav-glass-wrap-verde" : ""
          }`}
        >
          {/* Cuadrado y sin `rounded-[1rem]`: el `rounded-full` que ya trae `glassButtonVariants` lo deja redondo. */}
          <button
            type="button"
            onClick={onAbrirMenu}
            aria-label="Abrir menú"
            aria-expanded={menuAbierto}
            className={`glass-button mobile-nav-glass-button group ${variante} flex h-[48px] w-[48px] items-center justify-center focus-visible:outline-none focus-visible:ring-2 ${anillo} ${
              menuAbierto ? "text-ink" : "text-muted"
            }`}
          >
            <span className="glass-button-text flex items-center justify-center">
              <Menu className="h-5 w-5 transition-transform duration-150 group-active:scale-95" />
            </span>
          </button>
          <span aria-hidden="true" className="glass-button-shadow rounded-full" />
        </div>
      </div>
    </div>
  );
}

/** "Cerrar sesión": aparte de `ItemsNav` porque en el sidebar de desktop va
 * pegado al bloque de nombre/email, no mezclado en la lista de secciones
 * (mismo criterio que `NavegacionAdmin`). */
function BotonSalir({ verde }: { verde: boolean }) {
  return (
    <form action={logout}>
      <button type="submit" className={`w-full ${ITEM_CLASE(false, verde)}`}>
        <LogOut className="h-4 w-4 shrink-0" />
        Cerrar sesión
      </button>
    </form>
  );
}

function DrawerMobile({
  abierto,
  onCerrar,
  verde,
  children,
}: {
  abierto: boolean;
  onCerrar: () => void;
  verde: boolean;
  children: React.ReactNode;
}) {
  const prefiereMenosMovimiento = useReducedMotion();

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
          transition={{ duration: MOTION_DURATION.overlay }}
          role="dialog"
          aria-modal="true"
          aria-label="Menú"
          onClick={onCerrar}
          className="fixed inset-0 z-[70] bg-night/90 lg:hidden"
        >
          <motion.nav
            initial={{
              opacity: 0,
              transform: prefiereMenosMovimiento ? "translate3d(0, 0, 0)" : "translate3d(-100%, 0, 0)",
            }}
            animate={{ opacity: 1, transform: "translate3d(0, 0, 0)" }}
            exit={{
              opacity: 0,
              transform: prefiereMenosMovimiento ? "translate3d(0, 0, 0)" : "translate3d(-100%, 0, 0)",
            }}
            transition={{ duration: MOTION_DURATION.base, ease: EASE_DRAWER }}
            onClick={(e) => e.stopPropagation()}
            className="relative flex h-full w-64 flex-col bg-surface-high"
          >
            <button
              type="button"
              onClick={onCerrar}
              aria-label="Cerrar menú"
              className={`absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full text-muted transition-colors ${
                verde ? "hover:text-verde-light" : "hover:text-blue-light"
              }`}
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

/**
 * El envoltorio común de los modales del nav: backdrop, X arriba a la derecha,
 * cierre con Escape / click afuera, y la caja animada del ancho estándar. Los
 * los modales (mensaje y contraseña) comparten el mismo bloque visual; lo
 * único que cambia entre ellos es qué va adentro, así que eso queda en
 * `children` y el resto vive una sola vez acá.
 */
function ModalNav({
  abierto,
  etiqueta,
  onCerrar,
  verde = false,
  children,
}: {
  abierto: boolean;
  /** `aria-label` del diálogo, para quien lo escuche con lector de pantalla. */
  etiqueta: string;
  onCerrar: () => void;
  verde?: boolean;
  children: React.ReactNode;
}) {
  const prefiereMenosMovimiento = useReducedMotion();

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
          transition={{ duration: MOTION_DURATION.overlay }}
          role="dialog"
          aria-modal="true"
          aria-label={etiqueta}
          onClick={onCerrar}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-night/90 p-4"
        >
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar"
            className={`absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-surface-high text-ink transition-colors ${
              verde ? "hover:text-verde-light" : "hover:text-blue-light"
            }`}
          >
            <X className="h-5 w-5" />
          </button>

          <motion.div
            initial={{ opacity: 0, transform: prefiereMenosMovimiento ? "scale(1)" : "scale(0.97)" }}
            animate={{ opacity: 1, transform: "scale(1)" }}
            exit={{ opacity: 0, transform: prefiereMenosMovimiento ? "scale(1)" : "scale(0.97)" }}
            transition={{ duration: MOTION_DURATION.base, ease: EASE_OUT }}
            onClick={(e) => e.stopPropagation()}
            className="w-[min(90vw,26rem)]"
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/**
 * La nota que el profe dejó para este período. Se abre solo la primera vez que
 * el alumno entra al dashboard con una nota que todavía no vio (ver
 * `NavEntrenamientos`), y después queda a mano en el item del menú.
 */
function ModalMensajeDelProfe({
  abierto,
  mensaje,
  onCerrar,
  verde,
}: {
  abierto: boolean;
  mensaje: string;
  onCerrar: () => void;
  verde: boolean;
}) {
  return (
    <ModalNav abierto={abierto} etiqueta="Mensaje del profe" onCerrar={onCerrar} verde={verde}>
      <div className={TARJETA_MODAL(verde)}>
        <p className="flex items-center gap-2 font-bold text-ink">
          <MessageSquare className={`h-5 w-5 ${verde ? "text-verde-light" : "text-blue-light"}`} />
          Mensaje del profe
        </p>

        <p className="whitespace-pre-line text-sm text-body">{mensaje}</p>

        <button
          type="button"
          onClick={onCerrar}
          className={`rounded-full py-3 font-bold text-ink transition-transform hover:-translate-y-0.5 ${
            verde ? "glow-verde bg-verde" : "glow-blue bg-blue"
          }`}
        >
          Entendido
        </button>
      </div>
    </ModalNav>
  );
}

function ModalCambiarPassword({ abierto, onCerrar }: { abierto: boolean; onCerrar: () => void }) {
  return (
    <ModalNav abierto={abierto} etiqueta="Cambiar contraseña" onCerrar={onCerrar}>
      {/* Sin `TARJETA_MODAL`: `CambiarPassword` ya trae su propia caja. */}
      <CambiarPassword abiertoPorDefecto />
    </ModalNav>
  );
}
