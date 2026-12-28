"use client";

import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from "react";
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
  Utensils,
  X,
} from "lucide-react";
import { logout } from "@/app/login/actions";
import { BarraInferior } from "@/components/ritmo/BarraInferior";
import { HojaConversacionDemo } from "@/components/ritmo/SobreProfe";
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
    hoverTexto: "hover:text-blue-light",
    anillo: "focus-visible:ring-blue-light",
    avatar: "bg-blue-light/15 text-blue-light",
    boton: "bg-blue",
  },
  verde: {
    texto: "text-verde-light",
    hoverTexto: "hover:text-verde-light",
    anillo: "focus-visible:ring-verde-light",
    avatar: "bg-verde-light/15 text-verde-light",
    boton: "bg-verde",
  },
  celeste: {
    texto: "text-celeste-light",
    hoverTexto: "hover:text-celeste-light",
    anillo: "focus-visible:ring-celeste-light",
    avatar: "bg-celeste-light/15 text-celeste-light",
    boton: "bg-celeste",
  },
};

type ClaveTema = keyof typeof TEMAS;

/** Los lugares de la barra lateral, de arriba a abajo. El Perfil es el bloque con el nombre, al pie. */
const LUGARES = [
  { clave: "inicio", etiqueta: "Inicio", icono: House },
  { clave: "entrenar", etiqueta: "Entrenar", icono: Dumbbell },
  { clave: "comidas", etiqueta: "Nutrición", icono: Utensils },
  { clave: "historial", etiqueta: "Historial", icono: CalendarDays },
] as const;
type Lugar = (typeof LUGARES)[number]["clave"] | "perfil" | "sobre";

const temaDe = (lugar: Lugar | null): ClaveTema => (lugar === "comidas" ? "verde" : lugar === "historial" ? "celeste" : "rojo");

/** Globito rojo con cuántos mensajes del profe hay sin leer ("9+" desde 10), titilando. */
function GlobitoSinLeer({ cantidad, className = "" }: { cantidad: number; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`aviso-titila flex h-5 min-w-5 items-center justify-center rounded-full bg-blue px-1 text-xs font-extrabold leading-none tabular-nums text-ink ${className}`}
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
  const tema: ClaveTema = verde || activa === "comidas" ? "verde" : temaDe(activa);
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
      <nav aria-label="Navegación del alumno" className="hidden shrink-0 bg-surface lg:sticky lg:top-0 lg:block lg:h-screen lg:w-60 lg:overflow-y-auto">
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

/**
 * La barra lateral de compu. Un bloque del color de la sección se corre hasta el
 * lugar en el que estás. Arriba las secciones; al pie, las novedades y la cuenta.
 */
function ContenidoNav({
  alumno,
  hayMensaje,
  mensajeNuevo,
  onAbrirModal,
  tema,
}: {
  alumno: { nombre: string; email: string; fotoUrl?: string | null };
  hayMensaje: boolean;
  /** La nota todavía no se leyó: lleva la etiqueta "Nuevo". */
  mensajeNuevo: boolean;
  onAbrirModal: (cual: ModalAbierto) => void;
  tema: ClaveTema;
}) {
  const t = TEMAS[tema];
  const pathname = usePathname();
  const { rutas, activa, esDemo } = useRutasAlumno();
  const conversacion = useConversacionAlumno();
  const [demoAbierta, setDemoAbierta] = useState(false);
  // Se marca apenas se toca, sin esperar a que cargue la pantalla.
  const [elegido, setElegido] = useState<Lugar | null>(null);
  const [pathnamePrevio, setPathnamePrevio] = useState(pathname);
  if (pathname !== pathnamePrevio) {
    setPathnamePrevio(pathname);
    setElegido(null);
  }
  const lugar: Lugar | null = conversacion.abierta || demoAbierta ? "sobre" : (elegido ?? activa);
  const sinLeer = esDemo ? 2 : conversacion.cantidadSinLeer;

  // El bloque de color va detrás del renglón activo. Se mide porque el pie se corre
  // con el alto de la ventana y la nota del profe puede estar o no.
  const caja = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const nodo = caja.current;
    if (!nodo) return;
    function medir() {
      const renglon = nodo!.querySelector<HTMLElement>("[data-activo]");
      if (!renglon) return;
      nodo!.style.setProperty("--altura", `${renglon.getBoundingClientRect().top - nodo!.getBoundingClientRect().top}px`);
      nodo!.style.setProperty("--alto", `${renglon.offsetHeight}px`);
    }
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(nodo);
    // La primera vez aparece en su lugar; recién después se anima.
    const cuadro = requestAnimationFrame(() => requestAnimationFrame(() => nodo.setAttribute("data-medida", "")));
    return () => {
      observador.disconnect();
      cancelAnimationFrame(cuadro);
    };
  }, [lugar, hayMensaje]);

  function alElegir(e: MouseEvent, clave: Lugar) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    setElegido(clave);
  }

  return (
    <div ref={caja} className="lateral">
      {lugar && <span aria-hidden="true" className={`lateral-marca ${TEMAS[temaDe(lugar)].boton}`} />}

      {/* El logo real (public/logorptransparente.webp) usado como máscara, así
          toma el color del tema. Todo el bloque lleva al inicio. */}
      <Link
        href={rutas.inicio}
        aria-label="Ir al inicio"
        onClick={(e) => alElegir(e, "inicio")}
        className={`mb-7 flex items-center gap-3 rounded-[10px] px-3 py-2 outline-none focus-visible:ring-2 ${t.anillo}`}
      >
        <span
          aria-hidden="true"
          className={`h-10 w-[2.9rem] shrink-0 bg-current transition-colors duration-300 ${t.texto}`}
          style={{
            maskImage: "url(/logorptransparente.webp)",
            maskSize: "contain",
            maskRepeat: "no-repeat",
            maskPosition: "center",
          }}
        />
        <span className="font-display text-lg leading-[1.1] text-ink">
          Profesor
          <br />
          Ramiro Paz
        </span>
      </Link>

      {/* Primero de todo: es lo más "de ahora" que hay acá. Si el profe no dejó
          ninguna nota, no existe. A diferencia de la apertura automática, está
          en todas las páginas: es la forma de volver a leerla. */}
      {hayMensaje && (
        <button
          type="button"
          onClick={() => onAbrirModal("mensaje")}
          className={`mb-3 flex min-h-13 items-center gap-3 rounded-[10px] border border-ink/10 bg-surface-high px-3 text-left text-[0.9375rem] font-bold text-ink outline-none transition-colors hover:border-ink/25 focus-visible:ring-2 ${t.anillo}`}
        >
          <MessageSquare className={`h-5 w-5 shrink-0 ${t.texto}`} />
          Mensaje del profe
          {mensajeNuevo && <span className="ml-auto rounded-md bg-blue px-1.5 py-0.5 text-xs text-ink">Nuevo</span>}
        </button>
      )}

      <ul className="flex flex-col gap-1">
        {LUGARES.map(({ clave, etiqueta, icono: Icono }) => (
          <li key={clave}>
            <Link
              href={rutas[clave]}
              onClick={(e) => alElegir(e, clave)}
              aria-current={activa === clave ? "page" : undefined}
              data-activo={lugar === clave || undefined}
              className={`lateral-lugar ${TEMAS[temaDe(clave)].texto} ${TEMAS[temaDe(clave)].anillo}`}
            >
              <Icono aria-hidden="true" />
              <span>{etiqueta}</span>
            </Link>
          </li>
        ))}
        {/* Una acción, no una ruta: abre la conversación desde cualquier página. */}
        {(esDemo || conversacion.disponible) && (
          <li>
            <button
              type="button"
              onClick={() => (esDemo ? setDemoAbierta(true) : conversacion.abrir())}
              aria-haspopup="dialog"
              aria-label={`Mensajes con el profe${sinLeer > 0 ? `: ${textoSinLeer(sinLeer)}` : ""}`}
              data-activo={lugar === "sobre" || undefined}
              className={`lateral-lugar ${TEMAS.rojo.texto} ${TEMAS.rojo.anillo}`}
            >
              <Mail aria-hidden="true" />
              <span>Mensajes</span>
              {sinLeer > 0 && <GlobitoSinLeer cantidad={sinLeer} className={`ml-auto shrink-0 ${lugar === "sobre" ? "ring-2 ring-white" : ""}`} />}
            </button>
          </li>
        )}
      </ul>

      <div className="mt-auto flex flex-col gap-1 pt-6">
        {/* Vuelve a abrir la presentación de novedades vigente aunque ya se haya visto. */}
        <button type="button" onClick={() => onAbrirModal("novedades")} className={`lateral-lugar ${TEMAS.rojo.texto} ${TEMAS.rojo.anillo}`}>
          <Sparkles aria-hidden="true" />
          <span>Novedades</span>
        </button>
        <div className="mt-2 flex items-center gap-1 border-t border-ink/10 pt-3">
          <Link
            href={rutas.perfil}
            onClick={(e) => alElegir(e, "perfil")}
            aria-current={activa === "perfil" ? "page" : undefined}
            data-activo={lugar === "perfil" || undefined}
            className={`lateral-lugar lateral-cuenta min-w-0 flex-1 ${TEMAS.rojo.texto} ${TEMAS.rojo.anillo}`}
          >
            <Avatar url={alumno.fotoUrl ?? null} nombre={alumno.nombre} claseIniciales={lugar === "perfil" ? "bg-white/20 text-white" : t.avatar} />
            <span className="flex min-w-0 flex-col leading-tight">
              <span className="truncate text-[0.9375rem] text-ink">{alumno.nombre}</span>
              <span className={`text-sm font-medium ${lugar === "perfil" ? "text-white" : "text-muted"}`}>Ver mi perfil</span>
            </span>
          </Link>
          {!esDemo && <BotonSalir tema={tema} />}
        </div>
      </div>

      {esDemo && <HojaConversacionDemo abierta={demoAbierta} onCerrar={() => setDemoAbierta(false)} />}
    </div>
  );
}

/** "Cerrar sesión": pegado al bloque del
 * nombre, no mezclado en la lista de secciones (mismo criterio que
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
        className={`flex h-11 w-11 items-center justify-center rounded-[10px] text-muted outline-none transition-colors hover:bg-ink/5 focus-visible:ring-2 ${t.anillo} ${t.hoverTexto}`}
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
            className={`absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-surface-high text-ink transition-colors ${TEMAS[tema].hoverTexto}`}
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
      <div className="flex flex-col gap-4 rounded-[14px] border border-ink/10 bg-surface-high p-6">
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
