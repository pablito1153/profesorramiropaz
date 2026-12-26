"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  CalendarDays,
  Dumbbell,
  House,
  LogOut,
  Mail,
  MessageSquare,
  Sparkles,
  UserRound,
  Utensils,
  X,
  type LucideIcon,
} from "lucide-react";
import { logout } from "@/app/login/actions";
import { BarraInferior } from "@/components/ritmo/BarraInferior";
import { useRutasAlumno } from "@/components/ritmo/rutas";
import { PresentacionNovedades, type FinNovedades } from "@/components/novedades/PresentacionNovedades";
import { Avatar } from "@/components/FotoPerfil";
import { abrirNovedadesSola, registrarNovedadesVistas } from "@/components/novedades/vistas-en-pestana";
import { useConversacionAlumno } from "@/components/conversacion/ProveedorConversacionAlumno";
import { etiquetaSinLeer } from "@/lib/conversaciones";
import { EASE_OUT, MOTION_DURATION } from "@/lib/motion";
import { marcarMensajeVistoAction, marcarNovedadesVistasAction } from "./actions";

type ModalAbierto = "mensaje" | "novedades" | null;

/** La ruta del dashboard: el único lugar donde el mensaje del profe se abre solo. */
const RUTA_DASHBOARD = "/entrenamientos";

/** Paleta del nav: rojo, verde en Nutrición y celeste en Historial. Clases completas y literales para que Tailwind las genere. */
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
  // No hay `glow-celeste` en globals.css: es el mismo resplandor que `glow-blue`, con el celeste.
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
 * Nav del área del alumno: barra lateral fija en compu y la barra de abajo en
 * el celular (`BarraInferior`), con su menú. En compu la conversación se abre
 * además desde el globo de cada portada (`SobreProfe`).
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
}: {
  alumno: { nombre: string; email: string; fotoUrl?: string | null };
  mensajePeriodo: string | null;
  mensajeSinVer: boolean;
  /** Todavía no vio (ni omitió) la presentación de novedades vigente (lib/novedades.ts). Lo calcula el layout en el server. */
  novedadesSinVer: boolean;
  /** Tema verde exclusivo del montaje en `/nutricion` — ver `app/nutricion/layout.tsx`. */
  verde?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { activa } = useRutasAlumno();
  const tema: ClaveTema = verde || activa === "comidas" ? "verde" : activa === "historial" ? "celeste" : "rojo";
  const [modal, setModal] = useState<ModalAbierto>(null);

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
          alumno={alumno}
          hayMensaje={Boolean(mensajePeriodo)}
          mensajeNuevo={mensajeNuevo}
          onAbrirModal={setModal}
          tema={tema}
        />
      </nav>

      <BarraInferior
        alumno={alumno}
        hayMensaje={Boolean(mensajePeriodo)}
        mensajeNuevo={mensajeNuevo}
        onAbrirModal={setModal}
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

/** La barra lateral: marca arriba, secciones y, abajo, la cuenta con "Cerrar sesión". */
function ContenidoNav({
  alumno,
  hayMensaje,
  mensajeNuevo,
  onAbrirModal,
  tema,
}: {
  alumno: { nombre: string; email: string; fotoUrl?: string | null };
  hayMensaje: boolean;
  mensajeNuevo: boolean;
  onAbrirModal: (cual: ModalAbierto) => void;
  tema: ClaveTema;
}) {
  const t = TEMAS[tema];
  const { rutas, esDemo } = useRutasAlumno();
  return (
    <>
      {/* El logo real (public/logorptransparente.webp) usado como máscara, así
          toma el color del tema (ver `TEMAS`). Todo el bloque lleva al inicio. */}
      <Link
        href={rutas.inicio}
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
          hayMensaje={hayMensaje}
          mensajeNuevo={mensajeNuevo}
          onAbrirModal={onAbrirModal}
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
          {!esDemo && <BotonSalir tema={tema} />}
        </div>
      </div>
    </>
  );
}

function ItemsNav({
  hayMensaje,
  mensajeNuevo,
  onAbrirModal,
  tema,
}: {
  hayMensaje: boolean;
  /** La nota todavía no se leyó: suma un puntito y cambia el subtítulo. */
  mensajeNuevo: boolean;
  onAbrirModal: (cual: ModalAbierto) => void;
  tema: ClaveTema;
}) {
  const t = TEMAS[tema];
  const conversacion = useConversacionAlumno();
  const { rutas, activa } = useRutasAlumno();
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
      <Link
        href={rutas.inicio}
        aria-current={activa === "inicio" ? "page" : undefined}
        className={`${ITEM_CLASE(activa === "inicio", tema)} mt-3`}
      >
        <ContenidoItem icono={House} activo={activa === "inicio"} tema={tema}>
          Inicio
        </ContenidoItem>
      </Link>
      <RotuloGrupo>Secciones</RotuloGrupo>
      {/* Una acción, no una ruta: abre la conversación en un modal desde cualquier página. */}
      {conversacion.disponible && (
        <button
          type="button"
          onClick={() => {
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
      <Link
        href={rutas.entrenar}
        aria-current={activa === "entrenar" ? "page" : undefined}
        className={ITEM_CLASE(activa === "entrenar", tema)}
      >
        <ContenidoItem icono={Dumbbell} activo={activa === "entrenar"} tema={tema}>
          Entrenar
        </ContenidoItem>
      </Link>
      <Link
        href={rutas.comidas}
        aria-current={activa === "comidas" ? "page" : undefined}
        className={ITEM_CLASE(activa === "comidas", tema)}
      >
        <ContenidoItem icono={Utensils} activo={activa === "comidas"} tema={tema}>
          Nutrición
        </ContenidoItem>
      </Link>
      <Link
        href={rutas.historial}
        aria-current={activa === "historial" ? "page" : undefined}
        className={ITEM_CLASE(activa === "historial", "celeste")}
      >
        <ContenidoItem icono={CalendarDays} activo={activa === "historial"} tema="celeste">
          Historial
        </ContenidoItem>
      </Link>
      <RotuloGrupo>Cuenta</RotuloGrupo>
      <Link
        href={rutas.perfil}
        aria-current={activa === "perfil" ? "page" : undefined}
        className={ITEM_CLASE(activa === "perfil", tema)}
      >
        <ContenidoItem icono={UserRound} activo={activa === "perfil"} tema={tema}>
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
