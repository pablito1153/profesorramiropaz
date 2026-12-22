"use client";

import { useState, type CSSProperties } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  CalendarDays,
  Dumbbell,
  House,
  Inbox,
  LayoutTemplate,
  LogOut,
  Menu,
  MessageCircle,
  MessagesSquare,
  Salad,
  ShieldCheck,
  Users,
  Wallet,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { logout } from "@/app/admin/login/actions";
import { quitarFotoPerfilAdminAction, subirFotoPerfilAdminAction } from "@/app/foto-perfil/actions";
import { EditorFotoPerfil } from "@/components/FotoPerfil";
import { HojaInferior } from "@/components/HojaInferior";
import { ManijaRedimensionar } from "./ManijaRedimensionar";
import { useAnchoRedimensionable } from "./useAnchoRedimensionable";

type Item = { href: string; etiqueta: string; icono: LucideIcon; exacto?: boolean };

/**
 * Lo del día a día, en el orden en que se usa: son también las cuatro de la
 * barra de abajo en mobile.
 */
const PRINCIPALES: Item[] = [
  { href: "/admin", etiqueta: "Inicio", icono: House, exacto: true },
  { href: "/admin/entrenamientos/alumnos", etiqueta: "Alumnos", icono: Users },
  { href: "/admin/turnos", etiqueta: "Turnos", icono: CalendarDays },
  { href: "/admin/finanzas", etiqueta: "Finanzas", icono: Wallet },
];

/** El resto, agrupado. En mobile van dentro de "Más". */
const GRUPOS: { titulo: string; items: Item[] }[] = [
  {
    titulo: "Contenido",
    items: [
      { href: "/admin/entrenamientos/ejercicios", etiqueta: "Ejercicios", icono: Dumbbell },
      { href: "/admin/entrenamientos/plantillas", etiqueta: "Plantillas", icono: LayoutTemplate },
      { href: "/admin/nutricion", etiqueta: "Nutrición", icono: Salad },
    ],
  },
  {
    titulo: "Mensajes de alumnos",
    items: [
      { href: "/admin/conversaciones", etiqueta: "Conversaciones", icono: MessagesSquare },
      { href: "/admin/comentarios", etiqueta: "Comentarios", icono: MessageCircle },
      { href: "/admin/mensajes", etiqueta: "Mensajes", icono: Inbox },
    ],
  },
  {
    titulo: "Gestión",
    items: [
      { href: "/admin/estadisticas", etiqueta: "Estadísticas", icono: BarChart3 },
      { href: "/admin/entrenamientos/admins", etiqueta: "Administradores", icono: ShieldCheck },
    ],
  },
];

const ANCHO_DEFECTO = 240;
const ANCHO_MINIMO = 64;
const ANCHO_MAXIMO = 320;
// Debajo de este ancho ya no entra el texto sin cortarse feo: se pasa a
// modo "solo ícono" en vez de mostrar etiquetas truncadas.
const UMBRAL_COMPACTO = 148;

function estaActivo(pathname: string, item: Item): boolean {
  if (item.exacto) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

type AdminNav = { nombre: string; email: string; fotoUrl?: string | null };

/**
 * Navegación de todo el panel admin (la dibuja `app/admin/layout.tsx`, así
 * que está igual en todas las secciones). En desktop es la barra lateral
 * redimensionable; en mobile, una barra fija abajo con las cuatro secciones
 * del día a día y "Más" para el resto, siempre con texto debajo del ícono.
 */
export function NavegacionAdmin({ admin }: { admin: AdminNav }) {
  return (
    <>
      <NavLateral admin={admin} />
      <NavMovil admin={admin} />
    </>
  );
}

function NavLateral({ admin }: { admin: AdminNav }) {
  const pathname = usePathname();
  const { ancho, alPresionarManija, restaurar } = useAnchoRedimensionable({
    clave: "panel-ancho-nav",
    porDefecto: ANCHO_DEFECTO,
    minimo: ANCHO_MINIMO,
    maximo: ANCHO_MAXIMO,
    crecePararDerecha: true,
  });
  const compacto = ancho <= UMBRAL_COMPACTO;

  return (
    <nav
      aria-label="Panel"
      style={{ "--ancho-nav": `${ancho}px` } as CSSProperties}
      className="relative hidden shrink-0 flex-col gap-1 overflow-y-auto border-r border-surface-high bg-surface/60 p-3 lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-[var(--ancho-nav)]"
    >
      <Link
        href="/admin"
        className={`flex items-center gap-2 px-2 pb-4 pt-2 ${compacto ? "justify-center" : ""}`}
        title="Inicio del panel"
      >
        {/* El logo real como máscara, igual que en el menú del alumno. */}
        <span
          aria-hidden="true"
          className="h-8 w-[2.35rem] shrink-0 bg-blue-light"
          style={{
            maskImage: "url(/logorptransparente.webp)",
            maskSize: "contain",
            maskRepeat: "no-repeat",
            maskPosition: "center",
          }}
        />
        {/* En modo compacto queda sólo el logo: es lo único que entra al achicarlo lo más posible. */}
        {!compacto && (
          <span className="font-display text-2xl uppercase leading-none tracking-tight text-ink">Panel</span>
        )}
      </Link>

      <div className="flex flex-col gap-0.5">
        {PRINCIPALES.map((item) => (
          <EnlaceLateral key={item.href} item={item} activo={estaActivo(pathname, item)} compacto={compacto} />
        ))}
      </div>

      {GRUPOS.map((grupo) => (
        <div key={grupo.titulo} className="flex flex-col gap-0.5 pt-3">
          {compacto ? (
            <span className="mx-3 mb-1 border-t border-surface-high" aria-hidden="true" />
          ) : (
            <span className="px-3 pb-1 text-[0.65rem] font-bold uppercase tracking-[0.08em] text-muted">
              {grupo.titulo}
            </span>
          )}
          {grupo.items.map((item) => (
            <EnlaceLateral key={item.href} item={item} activo={estaActivo(pathname, item)} compacto={compacto} />
          ))}
        </div>
      ))}

      <div className="mt-auto flex flex-col gap-2 border-t border-surface-high pt-3">
        {!compacto && (
          <div className="flex min-w-0 items-center gap-3 px-2">
            <FotoAdmin admin={admin} />
            <div className="flex min-w-0 flex-col">
              <span className="truncate text-sm font-bold text-ink">{admin.nombre}</span>
              <span className="truncate text-xs text-muted">{admin.email}</span>
            </div>
          </div>
        )}
        <form action={logout}>
          <button
            type="submit"
            title="Salir"
            className={`flex w-full shrink-0 items-center gap-2 rounded-md px-3 py-2 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:bg-surface-high hover:text-danger ${
              compacto ? "justify-center px-0" : ""
            }`}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!compacto && <span>Salir</span>}
          </button>
        </form>
      </div>

      <ManijaRedimensionar
        etiqueta="Redimensionar navegación"
        onPointerDown={alPresionarManija}
        onDoubleClick={restaurar}
        // right-0 (no -right-1): el nav tiene overflow-y-auto para el scroll
        // interno, y cualquier cosa que sobresalga de su caja queda
        // recortada por ese overflow — incluida la manija, que entonces deja
        // de recibir eventos de puntero aunque su geometría (getBoundingClientRect)
        // siga midiendo bien.
        className="absolute inset-y-0 right-0 z-10"
      />
    </nav>
  );
}

function EnlaceLateral({ item, activo, compacto }: { item: Item; activo: boolean; compacto: boolean }) {
  return (
    <Link
      href={item.href}
      aria-current={activo ? "page" : undefined}
      aria-label={compacto ? item.etiqueta : undefined}
      title={compacto ? item.etiqueta : undefined}
      className={`flex shrink-0 items-center gap-2.5 rounded-md px-3 py-2 text-sm font-bold transition-colors ${
        activo ? "glow-blue bg-blue text-ink" : "text-body hover:bg-surface-high hover:text-ink"
      } ${compacto ? "justify-center px-0" : ""}`}
    >
      <item.icono className="h-4 w-4 shrink-0" />
      {!compacto && <span className="whitespace-nowrap">{item.etiqueta}</span>}
    </Link>
  );
}

/**
 * Barra fija abajo (sólo mobile). `data-nav-admin-movil` le avisa a
 * globals.css que el body necesita aire abajo para que la barra no tape el
 * final de la página ni el footer.
 */
function NavMovil({ admin }: { admin: AdminNav }) {
  const pathname = usePathname();
  const [masAbierto, setMasAbierto] = useState(false);
  const secundarios = GRUPOS.flatMap((g) => g.items);
  const enSecundario = secundarios.some((item) => estaActivo(pathname, item));

  return (
    <>
      <nav
        aria-label="Panel"
        data-nav-admin-movil
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-surface-high bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        {PRINCIPALES.map((item) => {
          const activo = estaActivo(pathname, item);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={activo ? "page" : undefined}
              className={`flex flex-col items-center gap-1 py-2.5 text-[0.7rem] font-bold ${
                activo ? "text-blue-light" : "text-muted"
              }`}
            >
              <item.icono className="h-5 w-5" />
              {item.etiqueta}
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMasAbierto(true)}
          aria-haspopup="dialog"
          className={`flex flex-col items-center gap-1 py-2.5 text-[0.7rem] font-bold ${
            enSecundario ? "text-blue-light" : "text-muted"
          }`}
        >
          <Menu className="h-5 w-5" />
          Más
        </button>
      </nav>

      <HojaInferior abierto={masAbierto} etiqueta="Más secciones" onCerrar={() => setMasAbierto(false)}>
        <div className="flex flex-col gap-4">
          {GRUPOS.map((grupo) => (
            <div key={grupo.titulo} className="grid grid-cols-2 gap-1.5">
              <span className="col-span-2 px-1 pb-1 text-[0.65rem] font-bold uppercase tracking-[0.08em] text-muted">
                {grupo.titulo}
              </span>
              {grupo.items.map((item) => {
                const activo = estaActivo(pathname, item);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMasAbierto(false)}
                    aria-current={activo ? "page" : undefined}
                    className={`flex min-w-0 items-center gap-2.5 rounded-lg px-3 py-3 text-sm font-bold ${
                      activo ? "bg-blue text-ink" : "bg-surface text-ink"
                    }`}
                  >
                    <item.icono className="h-5 w-5 shrink-0" />
                    {item.etiqueta}
                  </Link>
                );
              })}
            </div>
          ))}

          <div className="flex items-center justify-between gap-3 border-t border-surface pt-4">
            <div className="flex min-w-0 items-center gap-3">
              <FotoAdmin admin={admin} />
              <div className="flex min-w-0 flex-col">
                <span className="truncate text-sm font-bold text-ink">{admin.nombre}</span>
                <span className="truncate text-xs text-muted">{admin.email}</span>
              </div>
            </div>
            <form action={logout}>
              <button
                type="submit"
                className="flex shrink-0 items-center gap-2 rounded-lg border border-surface px-3 py-2 text-xs font-bold uppercase tracking-wide text-muted hover:text-danger"
              >
                <LogOut className="h-4 w-4" />
                Salir
              </button>
            </form>
          </div>
        </div>
      </HojaInferior>
    </>
  );
}

/** La cara del admin en el menú: tocarla la cambia. Es la que ven sus alumnos en la conversación. */
function FotoAdmin({ admin }: { admin: AdminNav }) {
  return (
    <EditorFotoPerfil
      urlInicial={admin.fotoUrl ?? null}
      nombre={admin.nombre}
      subir={subirFotoPerfilAdminAction}
      quitar={quitarFotoPerfilAdminAction}
      className="h-10 w-10 text-xs"
      compacto
    />
  );
}
