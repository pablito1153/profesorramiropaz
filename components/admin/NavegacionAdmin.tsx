"use client";

import type { CSSProperties } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  CalendarDays,
  Dumbbell,
  LayoutTemplate,
  LogOut,
  Salad,
  ShieldCheck,
  Users,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { logout } from "@/app/admin/login/actions";
import { ManijaRedimensionar } from "./ManijaRedimensionar";
import { useAnchoRedimensionable } from "./useAnchoRedimensionable";

type Item = { href: string; etiqueta: string; icono: LucideIcon; exacto?: boolean };

const SECCION: Item[] = [
  { href: "/admin/entrenamientos", etiqueta: "Inicio", icono: BarChart3, exacto: true },
  { href: "/admin/entrenamientos/alumnos", etiqueta: "Alumnos", icono: Users },
  { href: "/admin/entrenamientos/ejercicios", etiqueta: "Ejercicios", icono: Dumbbell },
  { href: "/admin/entrenamientos/plantillas", etiqueta: "Plantillas", icono: LayoutTemplate },
  { href: "/admin/entrenamientos/admins", etiqueta: "Administradores", icono: ShieldCheck },
];

const OTRAS: Item[] = [
  { href: "/admin/nutricion", etiqueta: "Nutrición", icono: Salad },
  { href: "/admin/turnos", etiqueta: "Turnos", icono: CalendarDays },
  { href: "/admin/estadisticas", etiqueta: "Estadísticas", icono: BarChart3 },
];

const ANCHO_DEFECTO = 240;
const ANCHO_MINIMO = 64;
const ANCHO_MAXIMO = 320;
// Debajo de este ancho ya no entra el texto sin cortarse feo: se pasa a
// modo "solo ícono" en vez de mostrar etiquetas truncadas.
const UMBRAL_COMPACTO = 148;

function estaActivo(pathname: string, item: Item): boolean {
  return item.exacto ? pathname === item.href : pathname.startsWith(item.href);
}

export function NavegacionAdmin({ admin }: { admin: { nombre: string; email: string } }) {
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
      style={{ "--ancho-nav": `${ancho}px` } as CSSProperties}
      className="relative flex shrink-0 flex-row gap-1 overflow-x-auto border-b border-surface-high bg-surface/60 p-3 lg:sticky lg:top-0 lg:h-screen lg:w-[var(--ancho-nav)] lg:flex-col lg:overflow-y-auto lg:border-b-0 lg:border-r"
    >
      <div className={`items-center gap-2 px-2 pb-4 pt-2 ${compacto ? "hidden" : "hidden lg:flex"}`}>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-blue text-ink">
          <Dumbbell className="h-4 w-4" />
        </span>
        <span className="font-display text-2xl uppercase leading-none tracking-tight text-ink">Panel</span>
      </div>
      {/* En modo compacto el logo se mantiene solo (sin el título "Panel" al lado): es lo único que queda visible al achicar el todo lo posible. */}
      {compacto && (
        <div className="hidden justify-center pb-4 pt-2 lg:flex">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-blue text-ink">
            <Dumbbell className="h-4 w-4" />
          </span>
        </div>
      )}

      <div className="flex flex-row gap-1 lg:flex-col">
        {SECCION.map((item) => (
          <EnlaceNav key={item.href} item={item} activo={estaActivo(pathname, item)} compacto={compacto} />
        ))}
      </div>

      <div className={`pt-4 ${compacto ? "hidden" : "hidden lg:block"}`}>
        <span className="px-3 text-[0.65rem] font-bold uppercase tracking-[0.08em] text-muted">
          Otras secciones
        </span>
      </div>
      <div className="flex flex-row gap-1 lg:mt-1 lg:flex-col">
        {OTRAS.map((item) => (
          <EnlaceNav key={item.href} item={item} activo={estaActivo(pathname, item)} compacto={compacto} />
        ))}
      </div>

      <div className="ml-auto flex items-center gap-2 lg:ml-0 lg:mt-auto lg:flex-col lg:items-stretch lg:gap-2 lg:border-t lg:border-surface-high lg:pt-3">
        <div className={`min-w-0 flex-col px-2 ${compacto ? "hidden" : "hidden lg:flex"}`}>
          <span className="truncate text-sm font-bold text-ink">{admin.nombre}</span>
          <span className="truncate text-xs text-muted">{admin.email}</span>
        </div>
        <form action={logout}>
          <button
            type="submit"
            title="Salir"
            className={`flex w-full shrink-0 items-center gap-2 rounded-md px-3 py-2 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:bg-surface-high hover:text-danger ${
              compacto ? "lg:justify-center lg:px-0" : ""
            }`}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            <span className={compacto ? "hidden" : "hidden lg:inline"}>Salir</span>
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
        className="absolute inset-y-0 right-0 z-10 hidden lg:block"
      />
    </nav>
  );
}

function EnlaceNav({ item, activo, compacto }: { item: Item; activo: boolean; compacto: boolean }) {
  return (
    <Link
      href={item.href}
      aria-current={activo ? "page" : undefined}
      aria-label={item.etiqueta}
      title={compacto ? item.etiqueta : undefined}
      className={`flex shrink-0 items-center gap-2.5 rounded-md px-3 py-2 text-sm font-bold transition-colors ${
        activo ? "bg-blue/15 text-blue-light" : "text-muted hover:bg-surface-high hover:text-ink"
      } ${compacto ? "lg:justify-center lg:px-0" : ""}`}
    >
      <item.icono className="h-4 w-4 shrink-0" />
      {/* Ícono-solo por default: en mobile no hay ancho de sobra para 7 chips
          de ícono+texto, y en desktop angosto ("compacto") tampoco. El label
          completo solo aparece en desktop cuando el nav tiene ancho de sobra. */}
      <span className={`whitespace-nowrap ${compacto ? "hidden" : "hidden lg:inline"}`}>{item.etiqueta}</span>
    </Link>
  );
}
