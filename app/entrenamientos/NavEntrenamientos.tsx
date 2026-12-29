"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Dumbbell,
  History,
  House,
  LogOut,
  Mail,
  Menu,
  MessageSquare,
  Salad,
  Sparkles,
  User,
  UserRound,
  X,
  type LucideIcon,
} from "lucide-react";
import { logout } from "@/app/login/actions";
import { glassButtonVariants } from "@/components/ui/glass-button";
import { PresentacionNovedades, type FinNovedades } from "@/components/novedades/PresentacionNovedades";
import { Avatar } from "@/components/FotoPerfil";
import { abrirNovedadesSola, registrarNovedadesVistas } from "@/components/novedades/vistas-en-pestana";
import { useConversacionAlumno } from "@/components/conversacion/ProveedorConversacionAlumno";
import { etiquetaSinLeer } from "@/lib/conversaciones";
import { EASE_DRAWER, EASE_OUT, MOTION_DURATION } from "@/lib/motion";
import { marcarMensajeVistoAction, marcarNovedadesVistasAction } from "./actions";

type ModalAbierto = "mensaje" | "novedades" | null;

/** La ruta del dashboard: el único lugar donde el mensaje del profe se abre solo. */
const RUTA_DASHBOARD = "/entrenamientos";

/**
 * Paleta del nav, según la página: rojo por defecto, verde en Nutrición
 * (montaje con `verde`, ver `app/nutricion/layout.tsx`) y celeste en
 * Historial, que ya tiene ese color propio en su página y en el dock mobile
 * (ver `.mobile-nav-glass-wrap-celeste` en globals.css). El item de Historial
 * usa el celeste siempre, aunque el resto del nav esté en otro tema. Clases
 * completas y literales para que Tailwind las genere.
 */
const TEMAS = {
  rojo: {
    texto: "text-blue-light",
    hoverTexto: "group-hover:text-blue-light",
    hoverTextoPropio: "hover:text-blue-light",
    fondoActivo: "bg-gradient-to-r from-blue-light/15 via-blue-light/5 to-transparent",
    barra: "bg-blue-light",
    mosaicoActivo: "glow-blue bg-blue text-ink",
    anillo: "focus-visible:ring-blue-light",
    logo: "bg-blue-light",
    avatar: "bg-blue-light/15 text-blue-light",
    tarjetaMensaje: "border-blue-light/25 bg-gradient-to-br from-blue/25 via-blue/5 to-transparent hover:border-blue-light/50",
    tarjetaModal: "border-blue-light/30 shadow-[0_0_40px_-14px_rgb(237_100_110_/_0.5)]",
    boton: "glow-blue bg-blue",
  },
  verde: {
    texto: "text-verde-light",
    hoverTexto: "group-hover:text-verde-light",
    hoverTextoPropio: "hover:text-verde-light",
    fondoActivo: "bg-gradient-to-r from-verde-light/15 via-verde-light/5 to-transparent",
    barra: "bg-verde-light",
    mosaicoActivo: "glow-verde bg-verde text-ink",
    anillo: "focus-visible:ring-verde-light",
    logo: "bg-verde-light",
    avatar: "bg-verde-light/15 text-verde-light",
    tarjetaMensaje: "border-verde-light/25 bg-gradient-to-br from-verde/35 via-verde/5 to-transparent hover:border-verde-light/50",
    tarjetaModal: "border-verde-light/30 shadow-[0_0_40px_-14px_rgb(157_220_173_/_0.5)]",
    boton: "glow-verde bg-verde",
  },
  // No hay `glow-celeste` en globals.css: mismo resplandor que `glow-blue`, con el celeste (#3a7ca5).
  celeste: {
    texto: "text-celeste-light",
    hoverTexto: "group-hover:text-celeste-light",
    hoverTextoPropio: "hover:text-celeste-light",
    fondoActivo: "bg-gradient-to-r from-celeste-light/15 via-celeste-light/5 to-transparent",
    barra: "bg-celeste-light",
    mosaicoActivo: "bg-celeste text-ink shadow-[0_8px_24px_-8px_rgb(58_124_165_/_45%)]",
    anillo: "focus-visible:ring-celeste-light",
    logo: "bg-celeste-light",
    avatar: "bg-celeste-light/15 text-celeste-light",
    tarjetaMensaje: "border-celeste-light/25 bg-gradient-to-br from-celeste/35 via-celeste/5 to-transparent hover:border-celeste-light/50",
    tarjetaModal: "border-celeste-light/30 shadow-[0_0_40px_-14px_rgb(142_202_230_/_0.5)]",
    boton: "bg-celeste shadow-[0_8px_24px_-8px_rgb(58_124_165_/_45%)]",
  },
};

type ClaveTema = keyof typeof TEMAS;

/**
 * Fila del nav: ícono en un mosaico + texto. La activa lleva una barrita al
 * borde izquierdo de la sidebar (el `-left-3` compensa el `px-3` de la
 * lista), un velo del color del tema y el mosaico relleno.
 */
const ITEM_CLASE = (activo: boolean, tema: ClaveTema) =>
  `group relative flex items-center gap-3 rounded-md py-1.5 pl-1.5 pr-3 text-left text-sm font-bold outline-none transition-colors focus-visible:ring-2 ${
    TEMAS[tema].anillo
  } ${activo ? `${TEMAS[tema].fondoActivo} text-ink` : "text-body hover:bg-ink/5 hover:text-ink"}`;

function ContenidoItem({
  icono: Icono,
  activo,
  tema,
  children,
}: {
  icono: LucideIcon;
  activo: boolean;
  tema: ClaveTema;
  children: React.ReactNode;
}) {
  const t = TEMAS[tema];
  return (
    <>
      {activo && (
        <span aria-hidden="true" className={`absolute -left-3 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r-full ${t.barra}`} />
      )}
      <span
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors ${
          activo ? t.mosaicoActivo : `bg-ink/5 text-muted ${t.hoverTexto}`
        }`}
      >
        <Icono className="h-4 w-4" />
      </span>
      {children}
    </>
  );
}

/** Rótulo de grupo ("Secciones", "Cuenta"): mismo estilo que los eyebrows del resto de la app, en gris. */
function RotuloGrupo({ children }: { children: React.ReactNode }) {
  return (
    <p className="px-3 pb-1 pt-4 text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-muted">{children}</p>
  );
}

/** Globito rojo con cuántos mensajes del profe hay sin leer ("9+" desde 10), titilando. */
function GlobitoSinLeer({ cantidad, className = "" }: { cantidad: number; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`aviso-titila flex h-4 min-w-4 items-center justify-center rounded-full bg-blue px-1 text-[0.625rem] font-extrabold leading-none tabular-nums text-ink ring-2 ring-night ${className}`}
    >
      {etiquetaSinLeer(cantidad)}
    </span>
  );
}

/** Para el lector de pantalla: "1 mensaje sin leer", "3 mensajes sin leer". */
function textoSinLeer(cantidad: number): string {
  return cantidad === 1 ? "1 mensaje sin leer" : `${etiquetaSinLeer(cantidad)} mensajes sin leer`;
}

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
  novedadesSinVer,
  verde = false,
  sinEntrenamiento = false,
}: {
  alumno: { nombre: string; email: string; fotoUrl?: string | null };
  mensajePeriodo: string | null;
  mensajeSinVer: boolean;
  /** Todavía no vio (ni omitió) la presentación de novedades vigente (lib/novedades.ts). Lo calcula el layout en el server. */
  novedadesSinVer: boolean;
  /** Tema verde exclusivo del montaje en `/nutricion` — ver `app/nutricion/layout.tsx`. */
  verde?: boolean;
  /** Paciente de antropometría: no tiene rutina, así que "Entrenamiento" no aparece. */
  sinEntrenamiento?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const tema: ClaveTema = verde ? "verde" : pathname === "/entrenamientos/historial" ? "celeste" : "rojo";
  const [mobileAbierto, setMobileAbierto] = useState(false);
  const [modal, setModal] = useState<ModalAbierto>(null);

  function abrirModal(cual: ModalAbierto) {
    setMobileAbierto(false);
    setModal(cual);
  }

  // El nav vive en el layout compartido, así que sobrevive a la navegación
  // entre /entrenamientos, /historial y /perfil (no se remonta). Sin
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
  // Historial y el Perfil la nota es irrelevante y no tiene por qué
  // interrumpir). No alcanza con inicializar `modal` en el useState: como el
  // nav no se remonta al navegar, alguien que entra directo a Historial y
  // después va al dashboard no vería nada hasta la próxima carga real. Por eso
  // se evalúa en cada render, con el mismo patrón que el bloque de arriba —
  // y va DESPUÉS a propósito: al navegar hacia el dashboard los dos corren en
  // el mismo render, y este tiene que pisar el `null` del otro.
  const [yaSeAutoAbrio, setYaSeAutoAbrio] = useState(false);
  // Novedades: `novedadesSinVer` viene del server y no se recalcula mientras
  // el alumno sigue en la página, así que este flag evita volver a escribir
  // (y a reabrirla sola) después de haberla cerrado.
  const [novedadesMarcadas, setNovedadesMarcadas] = useState(false);
  // También lo visto en el otro menú de esta pestaña: el layout puede venir de la caché con el valor viejo.
  const novedadesPendientes = abrirNovedadesSola(novedadesSinVer) && !novedadesMarcadas;
  // La nota del profe espera a que se cierren las novedades: nunca se abren las dos solas a la vez.
  if (mensajeSinVer && pathname === RUTA_DASHBOARD && !yaSeAutoAbrio && !novedadesPendientes) {
    setYaSeAutoAbrio(true);
    setModal("mensaje");
  }

  // Apertura automática de las novedades: en cualquier página del alumno (la
  // primera que abra después de la actualización), una sola vez. Mismo patrón
  // que la nota, y después de ella para ganarle si coinciden.
  const [novedadesAutoAbiertas, setNovedadesAutoAbiertas] = useState(false);
  if (novedadesPendientes && !novedadesAutoAbiertas) {
    setNovedadesAutoAbiertas(true);
    setModal("novedades");
  }

  // Ver u omitir registran la versión (si todavía no estaba). Se espera la
  // escritura antes de cerrar para que, al navegar, la pantalla siguiente ya
  // la tenga guardada; si falla, igual se cierra y a lo sumo la ve otra vez.
  // "Explorar la nueva app" lleva al inicio, donde están todas las secciones.
  async function terminarNovedades(fin: FinNovedades) {
    if (novedadesPendientes) {
      setNovedadesMarcadas(true);
      registrarNovedadesVistas();
      await marcarNovedadesVistasAction().catch(() => ({ ok: false }));
    }
    setModal(null);
    if (fin === "explorar") router.push("/");
  }

  // `mensajeSinVer` viene del server y no se recalcula mientras el alumno
  // sigue en la página, así que sin este flag cerrar el modal mandaría otra
  // escritura idéntica cada vez que lo reabre desde el menú.
  const [yaSeMarco, setYaSeMarco] = useState(false);
  const mensajeNuevo = mensajeSinVer && !yaSeMarco;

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
          mensajeNuevo={mensajeNuevo}
          mostrarNavPrincipal
          sinEntrenamiento={sinEntrenamiento}
          onAbrirModal={abrirModal}
          onNavegar={() => {}}
          tema={tema}
        />
      </nav>

      {/* Sin Entrenamiento/Historial/Nutrición: en mobile ya están en el dock inferior (NavegacionInferior), este drawer es solo para lo que no vive ahí. */}
      <DrawerMobile abierto={mobileAbierto} onCerrar={() => setMobileAbierto(false)} tema={tema}>
        <ContenidoNav
          pathname={pathname}
          alumno={alumno}
          hayMensaje={Boolean(mensajePeriodo)}
          mensajeNuevo={mensajeNuevo}
          mostrarNavPrincipal={false}
          sinEntrenamiento={sinEntrenamiento}
          onAbrirModal={abrirModal}
          onNavegar={() => setMobileAbierto(false)}
          tema={tema}
        />
      </DrawerMobile>

      <NavegacionInferior
        pathname={pathname}
        verde={verde}
        sinEntrenamiento={sinEntrenamiento}
        menuAbierto={mobileAbierto}
        onAbrirMenu={() => setMobileAbierto(true)}
      />

      <ModalMensajeDelProfe
        tema={tema}
        abierto={modal === "mensaje"}
        mensaje={mensajePeriodo ?? ""}
        onCerrar={cerrarMensaje}
      />

      <PresentacionNovedades abierto={modal === "novedades"} onTerminar={terminarNovedades} />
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
 * está ahí (Mensaje del profe y Perfil) en vez de
 * duplicarlas; en desktop, sin dock, la sidebar las sigue mostrando todas.
 */
function ContenidoNav({
  pathname,
  alumno,
  hayMensaje,
  mensajeNuevo,
  mostrarNavPrincipal,
  sinEntrenamiento,
  onAbrirModal,
  onNavegar,
  tema,
}: {
  pathname: string;
  alumno: { nombre: string; email: string; fotoUrl?: string | null };
  hayMensaje: boolean;
  mensajeNuevo: boolean;
  mostrarNavPrincipal: boolean;
  sinEntrenamiento: boolean;
  onAbrirModal: (cual: ModalAbierto) => void;
  onNavegar: () => void;
  tema: ClaveTema;
}) {
  const t = TEMAS[tema];
  return (
    <>
      {/* El logo real (public/logorptransparente.webp) usado como máscara, así
          toma el color del tema (ver `TEMAS`). Todo el bloque lleva al inicio. */}
      <Link
        href="/"
        onClick={onNavegar}
        aria-label="Ir al inicio"
        className={`mx-2 mt-4 flex items-center gap-3 rounded-md pb-2 pl-3 pr-10 pt-2 outline-none focus-visible:ring-2 lg:pr-3 ${t.anillo}`}
      >
        <span
          aria-hidden="true"
          className={`h-9 w-[2.625rem] shrink-0 ${t.logo}`}
          style={{
            maskImage: "url(/logorptransparente.webp)",
            maskSize: "contain",
            maskRepeat: "no-repeat",
            maskPosition: "center",
          }}
        />
        <span className="flex min-w-0 flex-col">
          <span className="whitespace-nowrap font-display text-lg uppercase leading-[0.9] tracking-tight text-ink">
            Profesor Ramiro Paz
          </span>
          <span className={`mt-0.5 text-[0.6875rem] font-bold uppercase tracking-[0.08em] ${t.texto}`}>
            Área del alumno
          </span>
        </span>
      </Link>

      <div className="flex flex-col gap-1 px-3">
        <ItemsNav
          pathname={pathname}
          hayMensaje={hayMensaje}
          mensajeNuevo={mensajeNuevo}
          mostrarNavPrincipal={mostrarNavPrincipal}
          sinEntrenamiento={sinEntrenamiento}
          onAbrirModal={onAbrirModal}
          onNavegar={onNavegar}
          tema={tema}
        />
      </div>

      <div className="mt-auto p-3">
        <div className="flex items-center gap-3 rounded-lg bg-ink/5 p-2">
          <Avatar url={alumno.fotoUrl ?? null} nombre={alumno.nombre} claseIniciales={t.avatar} />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-sm font-bold text-ink">{alumno.nombre}</span>
            <span className="truncate text-xs text-muted">{alumno.email}</span>
          </span>
          <BotonSalir tema={tema} />
        </div>
      </div>
    </>
  );
}

function ItemsNav({
  pathname,
  hayMensaje,
  mensajeNuevo,
  mostrarNavPrincipal,
  sinEntrenamiento,
  onAbrirModal,
  onNavegar,
  tema,
}: {
  pathname: string;
  hayMensaje: boolean;
  /** La nota todavía no se leyó: suma un puntito y cambia el subtítulo. */
  mensajeNuevo: boolean;
  /** Entrenamiento/Historial/Nutrición: en mobile ya están en el dock inferior, no se repiten acá. */
  mostrarNavPrincipal: boolean;
  sinEntrenamiento: boolean;
  onAbrirModal: (cual: ModalAbierto) => void;
  onNavegar: () => void;
  tema: ClaveTema;
}) {
  const t = TEMAS[tema];
  const conversacion = useConversacionAlumno();
  return (
    <>
      {/* Primero de todo y como tarjeta, no como un item más: es lo más "de
          ahora" que hay acá. Si el profe no dejó ninguna nota, directamente no
          existe. A diferencia de la apertura automática, está disponible en
          todas las páginas del alumno: es la forma de releer la nota después
          de haber cerrado el modal. */}
      {hayMensaje && (
        <button
          type="button"
          onClick={() => onAbrirModal("mensaje")}
          className={`group relative mt-3 flex items-center gap-3 rounded-lg border p-2.5 text-left outline-none transition-colors focus-visible:ring-2 ${t.anillo} ${t.tarjetaMensaje}`}
        >
          <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${t.mosaicoActivo}`}>
            <MessageSquare className="h-4 w-4" />
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="text-sm font-bold text-ink">Mensaje del profe</span>
            <span className="text-xs text-muted">{mensajeNuevo ? "Tenés una nota nueva" : "Volvé a leer la nota"}</span>
          </span>
          {mensajeNuevo && (
            <span aria-hidden="true" className={`absolute right-2.5 top-2.5 h-2 w-2 rounded-full ${t.barra}`} />
          )}
        </button>
      )}
      {/* Vuelta a la portada (`/`). Va también en el drawer de mobile: el dock
          de abajo sólo tiene las tres secciones, así que sin esto el inicio
          quedaría escondido detrás del logo. Nunca está activo: el inicio no
          se dibuja con este nav. */}
      <Link href="/" onClick={onNavegar} className={`${ITEM_CLASE(false, tema)} mt-3`}>
        <ContenidoItem icono={House} activo={false} tema={tema}>
          Inicio
        </ContenidoItem>
      </Link>
      {mostrarNavPrincipal && (
        <>
          <RotuloGrupo>Secciones</RotuloGrupo>
          {/* Una acción, no una ruta: abre la conversación en un modal desde cualquier página. */}
          {conversacion.disponible && (
            <button
              type="button"
              onClick={() => {
                onNavegar();
                conversacion.abrir();
              }}
              aria-haspopup="dialog"
              className={ITEM_CLASE(conversacion.abierta, tema)}
            >
              <ContenidoItem icono={Mail} activo={conversacion.abierta} tema={tema}>
                Conversación con el profe
                {conversacion.cantidadSinLeer > 0 && (
                  <>
                    <GlobitoSinLeer cantidad={conversacion.cantidadSinLeer} className="ml-auto shrink-0" />
                    <span className="sr-only">: {textoSinLeer(conversacion.cantidadSinLeer)}</span>
                  </>
                )}
              </ContenidoItem>
            </button>
          )}
          {!sinEntrenamiento && (
            <Link
              href="/entrenamientos"
              onClick={onNavegar}
              aria-current={pathname === "/entrenamientos" ? "page" : undefined}
              className={ITEM_CLASE(pathname === "/entrenamientos", tema)}
            >
              <ContenidoItem icono={Dumbbell} activo={pathname === "/entrenamientos"} tema={tema}>
                Entrenamiento
              </ContenidoItem>
            </Link>
          )}
          <Link
            href="/entrenamientos/historial"
            onClick={onNavegar}
            aria-current={pathname === "/entrenamientos/historial" ? "page" : undefined}
            className={ITEM_CLASE(pathname === "/entrenamientos/historial", "celeste")}
          >
            <ContenidoItem icono={History} activo={pathname === "/entrenamientos/historial"} tema="celeste">
              Historial
            </ContenidoItem>
          </Link>
          <Link
            href="/nutricion"
            onClick={onNavegar}
            aria-current={pathname.startsWith("/nutricion") ? "page" : undefined}
            className={ITEM_CLASE(pathname.startsWith("/nutricion"), tema)}
          >
            <ContenidoItem icono={Salad} activo={pathname.startsWith("/nutricion")} tema={tema}>
              Nutrición
            </ContenidoItem>
          </Link>
        </>
      )}
      <RotuloGrupo>Cuenta</RotuloGrupo>
      <Link
        href="/entrenamientos/perfil"
        onClick={onNavegar}
        aria-current={pathname === "/entrenamientos/perfil" ? "page" : undefined}
        className={ITEM_CLASE(pathname === "/entrenamientos/perfil", tema)}
      >
        <ContenidoItem icono={UserRound} activo={pathname === "/entrenamientos/perfil"} tema={tema}>
          Perfil
        </ContenidoItem>
      </Link>
      {/* Vuelve a abrir la presentación de novedades vigente aunque ya se haya visto. */}
      <button type="button" onClick={() => onAbrirModal("novedades")} className={ITEM_CLASE(false, tema)}>
        <ContenidoItem icono={Sparkles} activo={false} tema={tema}>
          Novedades
        </ContenidoItem>
      </button>
    </>
  );
}

function NavegacionInferior({
  pathname,
  verde,
  sinEntrenamiento,
  menuAbierto,
  onAbrirMenu,
}: {
  pathname: string;
  verde: boolean;
  sinEntrenamiento: boolean;
  menuAbierto: boolean;
  onAbrirMenu: () => void;
}) {
  const conversacion = useConversacionAlumno();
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
  ].filter((item) => !sinEntrenamiento || item.href !== "/entrenamientos");

  const variante = glassButtonVariants({ size: "sm" });

  // En Historial el dock y el botón del menú toman su celeste, igual que en
  // Nutrición toman el verde (el ítem de Historial ya era celeste siempre).
  const celeste = !verde && pathname === "/entrenamientos/historial";
  const dockTema = verde ? "mobile-glass-dock-verde" : celeste ? "mobile-glass-dock-celeste" : "";
  const wrapMenu = verde ? "mobile-nav-glass-wrap-verde" : celeste ? "mobile-nav-glass-wrap-celeste" : "";
  const anillo = verde
    ? "focus-visible:ring-verde-light"
    : celeste
      ? "focus-visible:ring-celeste-light"
      : "focus-visible:ring-blue-light";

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
      {/* El sobre: a la izquierda del dock, gemelo del botón del menú. Abre la conversación con el profe. */}
      {conversacion.disponible && (
        <div className={`mobile-glass-dock mobile-glass-dock-circulo flex items-center p-1 ${dockTema}`}>
          <div
            data-active={conversacion.abierta ? "true" : "false"}
            className={`glass-button-wrap mobile-nav-glass-wrap rounded-full ${wrapMenu}`}
          >
            <button
              type="button"
              onClick={() => conversacion.abrir()}
              aria-haspopup="dialog"
              aria-label={
                conversacion.cantidadSinLeer > 0
                  ? `Conversación con el profe: ${textoSinLeer(conversacion.cantidadSinLeer)}`
                  : "Conversación con el profe"
              }
              className={`glass-button mobile-nav-glass-button group ${variante} flex h-[48px] w-[48px] items-center justify-center focus-visible:outline-none focus-visible:ring-2 ${anillo} ${
                conversacion.abierta ? "text-ink" : "text-muted"
              }`}
            >
              <span className="glass-button-text flex items-center justify-center">
                <span className="relative inline-flex">
                  <Mail className="h-5 w-5 transition-transform duration-150 group-active:scale-95" />
                  {conversacion.cantidadSinLeer > 0 && (
                    <GlobitoSinLeer cantidad={conversacion.cantidadSinLeer} className="absolute -right-2.5 -top-2" />
                  )}
                </span>
              </span>
            </button>
            <span aria-hidden="true" className="glass-button-shadow rounded-full" />
          </div>
        </div>
      )}
      <nav
        aria-label="Secciones principales del alumno"
        className={`mobile-glass-dock flex items-center gap-1 p-1 ${dockTema}`}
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
                <span className="relative inline-flex">
                  <item.icono className="h-5 w-5 transition-transform duration-150 group-active:scale-95" />
                </span>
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
        className={`mobile-glass-dock mobile-glass-dock-circulo flex items-center p-1 ${dockTema}`}
      >
        <div
          data-active={menuAbierto ? "true" : "false"}
          className={`glass-button-wrap mobile-nav-glass-wrap rounded-full ${wrapMenu}`}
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

/** "Cerrar sesión": aparte de `ItemsNav` porque va pegado al bloque de
 * nombre/email, no mezclado en la lista de secciones (mismo criterio que
 * `NavegacionAdmin`). Sólo ícono para que entre en la tarjeta del alumno; el
 * nombre queda en `aria-label` y en el tooltip nativo. */
function BotonSalir({ tema }: { tema: ClaveTema }) {
  const t = TEMAS[tema];
  return (
    <form action={logout} className="shrink-0">
      <button
        type="submit"
        aria-label="Cerrar sesión"
        title="Cerrar sesión"
        className={`flex h-9 w-9 items-center justify-center rounded-full text-muted outline-none transition-colors hover:bg-ink/5 focus-visible:ring-2 ${t.anillo} ${t.hoverTextoPropio}`}
      >
        <LogOut className="h-4 w-4" />
      </button>
    </form>
  );
}

function DrawerMobile({
  abierto,
  onCerrar,
  tema,
  children,
}: {
  abierto: boolean;
  onCerrar: () => void;
  tema: ClaveTema;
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
              className={`absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full text-muted transition-colors ${TEMAS[tema].hoverTextoPropio}`}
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
 * El envoltorio de los modales del nav (hoy, el mensaje del profe; la
 * contraseña se mudó a la página de Perfil): backdrop, X arriba a la derecha,
 * cierre con Escape / click afuera, y la caja animada del ancho estándar. Lo
 * que va adentro queda en `children`.
 */
function ModalNav({
  abierto,
  etiqueta,
  onCerrar,
  tema = "rojo",
  children,
}: {
  abierto: boolean;
  /** `aria-label` del diálogo, para quien lo escuche con lector de pantalla. */
  etiqueta: string;
  onCerrar: () => void;
  tema?: ClaveTema;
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
            className={`absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-surface-high text-ink transition-colors ${TEMAS[tema].hoverTextoPropio}`}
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
  tema,
}: {
  abierto: boolean;
  mensaje: string;
  onCerrar: () => void;
  tema: ClaveTema;
}) {
  return (
    <ModalNav abierto={abierto} etiqueta="Mensaje del profe" onCerrar={onCerrar} tema={tema}>
      <div className={`flex flex-col gap-4 rounded-lg border bg-surface-high p-6 ${TEMAS[tema].tarjetaModal}`}>
        <p className="flex items-center gap-2 font-bold text-ink">
          <MessageSquare className={`h-5 w-5 ${TEMAS[tema].texto}`} />
          Mensaje del profe
        </p>

        <p className="whitespace-pre-line text-sm text-body">{mensaje}</p>

        <button
          type="button"
          onClick={onCerrar}
          className={`rounded-full py-3 font-bold text-ink transition-transform hover:-translate-y-0.5 ${TEMAS[tema].boton}`}
        >
          Entendido
        </button>
      </div>
    </ModalNav>
  );
}
