"use client";

import { useEffect, useState, type MouseEvent, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { animate, motion, motionValue, useReducedMotion, useTransform, type MotionValue } from "framer-motion";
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
import { vibrar } from "@/lib/haptics";
import { HojaConversacionDemo } from "./SobreProfe";
import { useRutasAlumno } from "./rutas";

/** Los cinco lugares de la barra. La tinta es la del ícono y el nombre sobre el color. */
const LUGARES = [
  { clave: "sobre", etiqueta: "Mensajes", icono: Mail, color: "var(--color-ambar-light)", tinta: "var(--color-night)" },
  { clave: "comidas", etiqueta: "Nutrición", icono: Utensils, color: "var(--color-verde)", tinta: "#fff" },
  { clave: "entrenar", etiqueta: "Entrenar", icono: Dumbbell, color: "var(--color-blue)", tinta: "#fff" },
  { clave: "historial", etiqueta: "Historial", icono: CalendarDays, color: "var(--color-celeste)", tinta: "#fff" },
  { clave: "menu", etiqueta: "Menú", icono: Menu, color: "var(--color-ink)", tinta: "var(--color-night)" },
] as const;
const SOBRE = 0;
const MENU = 4;

/**
 * Dónde está el color. Afuera del componente porque el Inicio, Entrenamientos
 * y Nutrición montan cada uno su barra: sin esto, al cambiar de sección el
 * color saltaría al lugar nuevo en vez de correr hasta ahí. Sólo se escribe en
 * el navegador.
 */
const recuerdo: { posicion: number | null } = { posicion: null };

/**
 * La navegación del celular: cinco piezas flotantes con la diagonal del logo.
 * La de la sección en la que estás se estira, toma su color, dice su nombre y
 * la cruza una luz al llegar. La primera vez suben de a una desde abajo.
 * Inicio y Perfil viven en el menú, así que ahí la activa es la última. En
 * compu está la barra lateral.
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
  // El color sale apenas se toca, sin esperar a que cargue la pantalla.
  const [elegido, setElegido] = useState<number | null>(null);
  const [primeraVez] = useState(() => recuerdo.posicion === null);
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
  useEffect(() => {
    recuerdo.posicion = posicion.get();
    const soltar = posicion.on("change", (p) => {
      recuerdo.posicion = p;
    });
    const corrida =
      lugar === null
        ? null
        : animate(
            posicion,
            lugar,
            reducirMovimiento ? { duration: 0 } : { type: "spring", stiffness: 260, damping: 28 },
          );
    return () => {
      corrida?.stop();
      soltar();
    };
  }, [posicion, lugar, reducirMovimiento]);

  const sinLeer = esDemo ? 2 : conversacion.cantidadSinLeer;

  function alTocarSeccion(e: MouseEvent, indice: number) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    vibrar(10);
    setElegido(indice);
  }

  return (
    <>
      <nav aria-label="Secciones principales del alumno" data-barra-alumno className={`barra-alumno lg:hidden ${primeraVez ? "barra-entra" : ""}`}>
        <ul className="pointer-events-auto mx-auto flex h-14 max-w-md gap-1.5">
          {LUGARES.map((datos, indice) => {
            const activo = indice === lugar;
            const pieza = <Pieza {...datos} indice={indice} posicion={posicion} activo={activo} sinLeer={indice === SOBRE ? sinLeer : 0} />;
            return (
              <Espacio key={datos.clave} indice={indice} posicion={posicion} visible={lugar !== null}>
                {datos.clave === "sobre" ? (
                  <button
                    type="button"
                    onClick={() => {
                      vibrar(10);
                      if (esDemo) setDemoAbierta(true);
                      else conversacion.abrir();
                    }}
                    aria-haspopup="dialog"
                    aria-label={`Mensajes con el profe${sinLeer > 0 ? `: ${etiquetaSinLeer(sinLeer)} sin leer` : ""}`}
                    className={CLASE_LUGAR}
                  >
                    {pieza}
                  </button>
                ) : datos.clave === "menu" ? (
                  <button
                    type="button"
                    onClick={() => {
                      vibrar(10);
                      setMenuAbierto(true);
                    }}
                    aria-haspopup="dialog"
                    aria-expanded={menuAbierto}
                    aria-label="Menú"
                    className={CLASE_LUGAR}
                  >
                    {pieza}
                  </button>
                ) : (
                  <Link
                    href={rutas[datos.clave]}
                    onClick={(e) => alTocarSeccion(e, indice)}
                    aria-current={datos.clave === activa ? "page" : undefined}
                    aria-label={datos.etiqueta}
                    className={CLASE_LUGAR}
                  >
                    {pieza}
                  </Link>
                )}
              </Espacio>
            );
          })}
        </ul>
      </nav>

      <HojaInferior abierto={menuAbierto} etiqueta="Menú" onCerrar={() => setMenuAbierto(false)}>
        <div className="flex items-center gap-3 pb-4 pr-12">
          <Avatar url={alumno.fotoUrl ?? null} nombre={alumno.nombre} claseIniciales="bg-blue-light/15 text-blue-light" />
          <span className="flex min-w-0 flex-col">
            <span className="truncate font-display text-2xl leading-none text-ink">{alumno.nombre}</span>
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

const CLASE_LUGAR = "group relative block h-full w-full outline-none";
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

/** Cuánto le toca a una pieza (0 a 1) según dónde esté el color: entre dos vecinas se lo reparten y el ancho total no cambia. */
function useParte(posicion: MotionValue<number>, indice: number) {
  return useTransform(posicion, (p) => Math.max(0, 1 - Math.abs(p - indice)));
}

function Espacio({
  indice,
  posicion,
  visible,
  children,
}: {
  indice: number;
  posicion: MotionValue<number>;
  /** Falso en una pantalla que no es de ninguna sección: todas iguales. */
  visible: boolean;
  children: ReactNode;
}) {
  const parte = useParte(posicion, indice);
  const flexGrow = useTransform(parte, (a) => 1 + a * 2);
  return (
    <motion.li style={{ flexGrow: visible ? flexGrow : 1 }} className="min-w-0 basis-0">
      {children}
    </motion.li>
  );
}

/** Una pieza: la forma inclinada, el color que la llena y, derechos, el ícono y el nombre. */
function Pieza({
  icono: Icono,
  etiqueta,
  color,
  tinta,
  indice,
  posicion,
  activo,
  sinLeer,
}: {
  icono: LucideIcon;
  etiqueta: string;
  color: string;
  tinta: string;
  indice: number;
  posicion: MotionValue<number>;
  activo: boolean;
  sinLeer: number;
}) {
  const parte = useParte(posicion, indice);
  // El nombre aparece recién cuando la pieza ya tiene lugar.
  const nombre = useTransform(parte, [0.55, 1], [0, 1]);
  const anchoNombre = useTransform(parte, (a) => `${a * 5.75}rem`);
  return (
    <>
      <motion.span aria-hidden="true" style={{ backgroundColor: color, opacity: parte }} className="barra-resplandor" />
      <span aria-hidden="true" className="barra-pieza">
        <motion.span style={{ backgroundColor: color, opacity: parte }} className="absolute inset-0" />
        {activo && <i className="barra-luz" />}
      </span>
      <span
        aria-hidden="true"
        style={activo ? { color: tinta } : undefined}
        className="relative flex h-full items-center justify-center text-ink transition-[color,scale] duration-150 group-active:scale-[0.88]"
      >
        <span className="relative shrink-0">
          <Icono className="h-[1.375rem] w-[1.375rem]" strokeWidth={activo ? 2.4 : 2} />
          {sinLeer > 0 && (
            <span className="aviso-titila absolute -right-2.5 -top-2 flex h-[1.125rem] min-w-[1.125rem] items-center justify-center rounded-full bg-blue px-1 text-[0.6875rem] font-extrabold leading-none tabular-nums text-ink">
              {etiquetaSinLeer(sinLeer)}
            </span>
          )}
        </span>
        <motion.span
          style={{ maxWidth: anchoNombre, opacity: nombre }}
          className="overflow-hidden whitespace-nowrap font-display text-[1.375rem] italic leading-none"
        >
          <span className="block pl-2 pr-1.5">{etiqueta}</span>
        </motion.span>
      </span>
    </>
  );
}
