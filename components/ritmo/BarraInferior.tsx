"use client";

import { useEffect, useState, type MouseEvent, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { animate, motion, motionValue, useReducedMotion, useTransform } from "framer-motion";
import {
  CalendarDays,
  Dumbbell,
  House,
  LogOut,
  Mail,
  Menu,
  MessageSquare,
  Sparkles,
  UserRound,
  Utensils,
  type LucideIcon,
} from "lucide-react";
import { logout } from "@/app/login/actions";
import { useConversacionAlumno } from "@/components/conversacion/ProveedorConversacionAlumno";
import { Avatar } from "@/components/FotoPerfil";
import { HojaInferior } from "@/components/HojaInferior";
import { etiquetaSinLeer } from "@/lib/conversaciones";
import { HojaConversacionDemo } from "./SobreProfe";
import { useRutasAlumno } from "./rutas";

/** Los cinco lugares de la barra, cada uno con el color y el peso de un disco olímpico. */
const LUGARES = [
  { clave: "sobre", etiqueta: "Mensajes", icono: Mail, color: "#f5b942", tinta: "#060d19", kilos: 15 },
  { clave: "comidas", etiqueta: "Nutrición", icono: Utensils, color: "#38804f", tinta: "#f2f5fb", kilos: 10 },
  { clave: "entrenar", etiqueta: "Entrenar", icono: Dumbbell, color: "#c91725", tinta: "#f2f5fb", kilos: 25 },
  { clave: "historial", etiqueta: "Historial", icono: CalendarDays, color: "#2f6fa3", tinta: "#f2f5fb", kilos: 20 },
  { clave: "menu", etiqueta: "Menú", icono: Menu, color: "#f2f5fb", tinta: "#060d19", kilos: 5 },
] as const;
const SOBRE = 0;
const MENU = 4;

/** Lo que gira el disco al pasar de un lugar al siguiente: el ancho del lugar sobre el radio, como si rodara de verdad. */
const GIRO_POR_LUGAR = 140;

/**
 * Dónde quedó el disco. Afuera del componente porque el Inicio, Entrenamientos
 * y Nutrición montan cada uno su barra: sin esto, al cambiar de sección el
 * disco aparecería en el lugar nuevo en vez de rodar hasta ahí. Sólo se escribe
 * en el navegador.
 */
const recuerdo: { posicion: number | null } = { posicion: null };

/**
 * La navegación del celular: una barra olímpica y un disco que rueda hasta la
 * sección en la que estás. Inicio y Perfil viven en el menú, así que ahí el
 * disco descansa en el último lugar. En compu está la barra lateral.
 */
export function BarraInferior({
  alumno,
  hayMensaje,
  mensajeNuevo,
  onAbrirModal,
}: {
  alumno: { nombre: string; email: string; fotoUrl?: string | null };
  hayMensaje: boolean;
  mensajeNuevo: boolean;
  onAbrirModal: (cual: "mensaje" | "novedades") => void;
}) {
  const pathname = usePathname();
  const { rutas, activa, esDemo } = useRutasAlumno();
  const conversacion = useConversacionAlumno();
  const reducirMovimiento = useReducedMotion();
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [demoAbierta, setDemoAbierta] = useState(false);
  // El disco sale apenas se toca, sin esperar a que cargue la pantalla.
  const [elegido, setElegido] = useState<number | null>(null);
  const [pathnamePrevio, setPathnamePrevio] = useState(pathname);
  if (pathname !== pathnamePrevio) {
    setPathnamePrevio(pathname);
    setElegido(null);
    setMenuAbierto(false);
  }

  const lugarDeLaPagina =
    activa === null ? null : activa === "inicio" || activa === "perfil" ? MENU : LUGARES.findIndex((l) => l.clave === activa);
  const lugar = menuAbierto ? MENU : conversacion.abierta || demoAbierta ? SOBRE : (elegido ?? lugarDeLaPagina);

  const [posicion] = useState(() => motionValue(recuerdo.posicion ?? lugar ?? MENU));
  const x = useTransform(posicion, (p) => `${p * 100}%`);
  const giro = useTransform(posicion, (p) => p * GIRO_POR_LUGAR - MENU * GIRO_POR_LUGAR);
  useEffect(() => {
    recuerdo.posicion = posicion.get();
    const soltar = posicion.on("change", (p) => {
      recuerdo.posicion = p;
    });
    const rodada =
      lugar === null
        ? null
        : animate(
            posicion,
            lugar,
            reducirMovimiento ? { duration: 0 } : { type: "spring", stiffness: 210, damping: 24, mass: 0.9 },
          );
    return () => {
      rodada?.stop();
      soltar();
    };
  }, [posicion, lugar, reducirMovimiento]);

  const sinLeer = esDemo ? 2 : conversacion.cantidadSinLeer;
  const disco = LUGARES[lugar ?? MENU];

  function alTocarSeccion(e: MouseEvent, indice: number) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    setElegido(indice);
  }

  return (
    <>
      <nav aria-label="Secciones principales del alumno" data-barra-alumno className="barra-olimpica fixed inset-x-0 bottom-0 z-50 lg:hidden">
        <div className="relative mx-auto max-w-lg">
          <motion.div
            aria-hidden="true"
            style={{ x }}
            className={`pointer-events-none absolute left-0 top-0 z-[1] flex w-1/5 justify-center transition-opacity duration-200 ${lugar === null ? "opacity-0" : ""}`}
          >
            <motion.span style={{ rotate: giro, color: disco.color }} className="barra-disco">
              <Disco tinta={disco.tinta} kilos={disco.kilos} />
            </motion.span>
          </motion.div>
          <ul className="grid grid-cols-5">
            {LUGARES.map(({ clave, etiqueta, icono, tinta }, indice) => {
              const activo = indice === lugar;
              const contenido = (
                <Lugar icono={icono} etiqueta={etiqueta} activo={activo} tinta={tinta} sinLeer={clave === "sobre" ? sinLeer : 0} />
              );
              return (
                <li key={clave}>
                  {clave === "sobre" ? (
                    <button
                      type="button"
                      onClick={() => (esDemo ? setDemoAbierta(true) : conversacion.abrir())}
                      aria-haspopup="dialog"
                      aria-label={`Mensajes con el profe${sinLeer > 0 ? `: ${etiquetaSinLeer(sinLeer)} sin leer` : ""}`}
                      className={CLASE_LUGAR}
                    >
                      {contenido}
                    </button>
                  ) : clave === "menu" ? (
                    <button
                      type="button"
                      onClick={() => setMenuAbierto(true)}
                      aria-haspopup="dialog"
                      aria-expanded={menuAbierto}
                      className={CLASE_LUGAR}
                    >
                      {contenido}
                    </button>
                  ) : (
                    <Link
                      href={rutas[clave]}
                      onClick={(e) => alTocarSeccion(e, indice)}
                      aria-current={clave === activa ? "page" : undefined}
                      className={CLASE_LUGAR}
                    >
                      {contenido}
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </nav>

      <HojaInferior abierto={menuAbierto} etiqueta="Menú" onCerrar={() => setMenuAbierto(false)}>
        <div className="flex items-center gap-3 pb-4 pr-12">
          <Avatar url={alumno.fotoUrl ?? null} nombre={alumno.nombre} claseIniciales="bg-blue-light/15 text-blue-light" />
          <span className="flex min-w-0 flex-col">
            <span className="truncate font-display text-2xl uppercase leading-none text-ink">{alumno.nombre}</span>
            <span className="truncate text-sm text-muted">{alumno.email}</span>
          </span>
        </div>
        <div className="flex flex-col gap-1 pb-[env(safe-area-inset-bottom)]">
          {hayMensaje && (
            <button
              type="button"
              onClick={() => {
                setMenuAbierto(false);
                onAbrirModal("mensaje");
              }}
              className={FILA_MENU}
            >
              <MessageSquare className="h-5 w-5 text-muted" />
              Mensaje del profe
              {mensajeNuevo && <span className="ml-auto rounded-md bg-blue px-2 py-0.5 text-xs text-ink">Nuevo</span>}
            </button>
          )}
          <EnlaceMenu href={rutas.inicio} icono={House} activo={activa === "inicio"} onIr={() => setMenuAbierto(false)}>
            Inicio
          </EnlaceMenu>
          <EnlaceMenu href={rutas.perfil} icono={UserRound} activo={activa === "perfil"} onIr={() => setMenuAbierto(false)}>
            Perfil
          </EnlaceMenu>
          <button
            type="button"
            onClick={() => {
              setMenuAbierto(false);
              onAbrirModal("novedades");
            }}
            className={FILA_MENU}
          >
            <Sparkles className="h-5 w-5 text-muted" />
            Novedades
          </button>
          {!esDemo && (
            <form action={logout} className="mt-2 border-t border-ink/10 pt-2">
              <button type="submit" className={FILA_MENU}>
                <LogOut className="h-5 w-5 text-muted" />
                Cerrar sesión
              </button>
            </form>
          )}
        </div>
      </HojaInferior>

      {esDemo && <HojaConversacionDemo abierta={demoAbierta} onCerrar={() => setDemoAbierta(false)} />}
    </>
  );
}

// El `before` suma al toque la mitad del disco que asoma arriba de la barra.
const CLASE_LUGAR =
  "group relative flex h-[3.75rem] w-full flex-col items-center justify-end pb-1.5 outline-none before:absolute before:inset-x-1 before:-top-6 before:h-6";
const FILA_MENU =
  "flex min-h-14 w-full items-center gap-3.5 rounded-xl px-3 text-left text-lg font-bold text-ink outline-none transition-colors hover:bg-ink/5 focus-visible:ring-2 focus-visible:ring-blue-light aria-[current=page]:bg-surface";

function EnlaceMenu({
  href,
  icono: Icono,
  activo,
  onIr,
  children,
}: {
  href: string;
  icono: LucideIcon;
  activo: boolean;
  onIr: () => void;
  children: ReactNode;
}) {
  return (
    <Link href={href} onClick={onIr} aria-current={activo ? "page" : undefined} className={FILA_MENU}>
      <Icono className={`h-5 w-5 ${activo ? "text-blue-light" : "text-muted"}`} />
      {children}
    </Link>
  );
}

/** El ícono (que sube al centro del disco cuando está activo) y su nombre. */
function Lugar({
  icono: Icono,
  etiqueta,
  activo,
  tinta,
  sinLeer,
}: {
  icono: LucideIcon;
  etiqueta: string;
  activo: boolean;
  tinta: string;
  sinLeer: number;
}) {
  return (
    <>
      <span
        style={activo ? { color: tinta } : undefined}
        className={`barra-icono absolute top-[0.95rem] rounded-full group-focus-visible:outline-2 group-focus-visible:outline-offset-4 group-focus-visible:outline-ink ${
          activo ? "z-[2] -translate-y-[1.64rem]" : "text-body group-active:scale-90"
        }`}
      >
        <Icono className="h-[1.375rem] w-[1.375rem]" strokeWidth={activo ? 2.5 : 1.9} />
        {sinLeer > 0 && (
          <span
            aria-hidden="true"
            className="aviso-titila absolute -right-3 -top-1.5 flex h-[1.125rem] min-w-[1.125rem] items-center justify-center rounded-full bg-blue px-1 text-[0.6875rem] font-extrabold leading-none tabular-nums text-ink ring-2 ring-night"
          >
            {etiquetaSinLeer(sinLeer)}
          </span>
        )}
      </span>
      <span className={`text-xs font-semibold leading-none transition-colors ${activo ? "text-ink" : "text-muted"}`}>{etiqueta}</span>
    </>
  );
}

/** Un disco olímpico visto de frente: caucho del color de la sección, letras en el borde y el centro liso para el ícono. */
function Disco({ tinta, kilos }: { tinta: string; kilos: number }) {
  return (
    <svg viewBox="0 0 64 64" className="h-full w-full">
      <defs>
        <path id="disco-arco" d="M32 32 m-22.6 0 a22.6 22.6 0 1 1 45.2 0 a22.6 22.6 0 1 1 -45.2 0" />
      </defs>
      <circle cx="32" cy="32" r="32" fill="currentColor" />
      <circle cx="32" cy="32" r="30.4" fill="none" stroke="#fff" strokeOpacity="0.28" strokeWidth="1" />
      <circle cx="32" cy="32" r="18.6" fill="#000" fillOpacity="0.14" />
      <circle cx="32" cy="32" r="18.6" fill="none" stroke="#000" strokeOpacity="0.22" strokeWidth="1.2" />
      <g fill={tinta} fontSize="7.4" fontWeight="800" letterSpacing="0.5" textAnchor="middle">
        <text>
          <textPath href="#disco-arco" startOffset="25%">
            RAMIRO PAZ
          </textPath>
        </text>
        <text>
          <textPath href="#disco-arco" startOffset="75%">
            {kilos} KG
          </textPath>
        </text>
      </g>
    </svg>
  );
}
