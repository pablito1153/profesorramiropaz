"use client";

import { useState, type MouseEvent, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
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

/** Los cinco lugares de la barra; Entrenar va al medio, en el botón redondo. */
const LUGARES = [
  { clave: "sobre", etiqueta: "Mensajes", icono: Mail },
  { clave: "comidas", etiqueta: "Nutrición", icono: Utensils },
  { clave: "entrenar", etiqueta: "Entrenar", icono: Dumbbell },
  { clave: "historial", etiqueta: "Historial", icono: CalendarDays },
  { clave: "menu", etiqueta: "Menú", icono: Menu },
] as const;
type Lugar = (typeof LUGARES)[number]["clave"];

/** El borde de arriba del tramo del medio, con la muesca donde calza el botón. */
const CANTO = "M0 0H10.19A8 8 0 0 1 18.15 7.24A34 34 0 0 0 85.85 7.24A8 8 0 0 1 93.81 0H104";

/**
 * La navegación del celular: una barra fija con el nombre debajo de cada ícono
 * y Entrenar en un botón redondo que sobresale, calzado en una muesca. Una luz
 * corre hasta el lugar en el que estás; en Entrenar se enciende el botón. Inicio y Perfil viven en el menú, así que ahí
 * el activo es Menú. En compu está la barra lateral.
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
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [demoAbierta, setDemoAbierta] = useState(false);
  // Se marca apenas se toca, sin esperar a que cargue la pantalla.
  const [elegido, setElegido] = useState<Lugar | null>(null);
  const [pathnamePrevio, setPathnamePrevio] = useState(pathname);
  if (pathname !== pathnamePrevio) {
    setPathnamePrevio(pathname);
    setElegido(null);
    setMenuAbierto(false);
  }

  const lugarDeLaPagina = activa === "inicio" || activa === "perfil" ? "menu" : activa;
  const lugar: Lugar | null = menuAbierto ? "menu" : conversacion.abierta || demoAbierta ? "sobre" : (elegido ?? lugarDeLaPagina);

  const indiceLugar = LUGARES.findIndex((l) => l.clave === (lugar ?? "entrenar"));

  const sinLeer = esDemo ? 2 : conversacion.cantidadSinLeer;

  function alTocarSeccion(e: MouseEvent, clave: Lugar) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    vibrar(10);
    setElegido(clave);
  }

  return (
    <>
      <nav aria-label="Secciones principales del alumno" data-barra-alumno className="barra-alumno lg:hidden">
        <div aria-hidden="true" className="barra-fondo">
          <i />
          <svg viewBox="0 0 104 68">
            <defs>
              <linearGradient id="barra-chapa" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="var(--chapa-arriba)" />
                <stop offset="1" stopColor="var(--chapa-abajo)" />
              </linearGradient>
              {/* El rojo del botón que rebota en la chapa. */}
              <radialGradient id="barra-reflejo" gradientUnits="userSpaceOnUse" cx="52" cy="4" r="52">
                <stop offset="0.6" stopColor="var(--color-blue)" stopOpacity="0.32" />
                <stop offset="1" stopColor="var(--color-blue)" stopOpacity="0" />
              </radialGradient>
              <linearGradient id="barra-canto" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="104" y2="0">
                <stop offset="0" stopColor="#fff" stopOpacity="0.2" />
                <stop offset="0.2" stopColor="#ff8d97" stopOpacity="0.75" />
                <stop offset="0.8" stopColor="#ff8d97" stopOpacity="0.75" />
                <stop offset="1" stopColor="#fff" stopOpacity="0.2" />
              </linearGradient>
            </defs>
            <path d={`${CANTO}V68H0Z`} fill="url(#barra-chapa)" />
            <path d={`${CANTO}V68H0Z`} fill="url(#barra-reflejo)" />
            <path d={CANTO} fill="none" stroke="url(#barra-canto)" strokeWidth="2" />
          </svg>
          <i />
        </div>
        <div aria-hidden="true" className="barra-riel">
          <span
            className={`barra-luz ${lugar === null || lugar === "entrenar" ? "barra-luz-apagada" : ""} ${lugar === "comidas" ? "text-verde-light" : lugar === "historial" ? "text-celeste-light" : "text-blue-light"}`}
            style={{ transform: `translateX(${indiceLugar * 100}%)` }}
          />
        </div>
        <ul className="relative mx-auto grid h-17 max-w-md grid-cols-5">
          {LUGARES.map(({ clave, etiqueta, icono: Icono }) => {
            const clase = `barra-lugar ${clave === lugar ? "barra-lugar-activo" : ""}`;
            const contenido = (
              <>
                <span className={clave === "entrenar" ? "barra-boton" : "barra-icono"}>
                  <Icono strokeWidth={clave === "entrenar" ? 2.4 : clave === lugar ? 2.2 : 1.9} />
                  {clave === "sobre" && sinLeer > 0 && (
                    <span className="aviso-titila absolute -right-2.5 -top-2 flex h-[1.125rem] min-w-[1.125rem] items-center justify-center rounded-full bg-blue px-1 text-[0.6875rem] font-extrabold leading-none tabular-nums text-ink">
                      {etiquetaSinLeer(sinLeer)}
                    </span>
                  )}
                </span>
                <span>{etiqueta}</span>
              </>
            );
            return (
              <li key={clave} className="min-w-0">
                {clave === "sobre" ? (
                  <button
                    type="button"
                    onClick={() => {
                      vibrar(10);
                      if (esDemo) setDemoAbierta(true);
                      else conversacion.abrir();
                    }}
                    aria-haspopup="dialog"
                    aria-label={`Mensajes con el profe${sinLeer > 0 ? `: ${etiquetaSinLeer(sinLeer)} sin leer` : ""}`}
                    className={clase}
                  >
                    {contenido}
                  </button>
                ) : clave === "menu" ? (
                  <button
                    type="button"
                    onClick={() => {
                      vibrar(10);
                      setMenuAbierto(true);
                    }}
                    aria-haspopup="dialog"
                    aria-expanded={menuAbierto}
                    className={clase}
                  >
                    {contenido}
                  </button>
                ) : (
                  <Link
                    href={rutas[clave]}
                    onClick={(e) => alTocarSeccion(e, clave)}
                    aria-current={clave === activa ? "page" : undefined}
                    className={clase}
                  >
                    {contenido}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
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
