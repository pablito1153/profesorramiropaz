"use client";

import Image from "next/image";
import { CalendarDays, Dumbbell, Flame, Pill, Salad, Scale, Timer, User, Volleyball } from "lucide-react";
import { CalendarioActividad } from "@/app/entrenamientos/historial/CalendarioActividad";
import { glassButtonVariants } from "@/components/ui/glass-button";
import { fechaISO } from "@/lib/fecha";
import { marcasPorDia, resumenMes } from "@/lib/historial-actividad";
import type { VisualNovedad } from "@/lib/novedades";

/**
 * Los dibujos de cada slide de Novedades: piezas reales de la app (las fotos
 * de los objetivos de Nutrición, el calendario de Historial, el dock de
 * vidrio) con datos de ejemplo, no ilustraciones aparte. Son decorativos
 * (`inert` + `aria-hidden`): la explicación está en el texto de la slide.
 *
 * Cada uno se diseña a un tamaño fijo (`ANCHO` × `ALTO`) y la presentación lo
 * escala para que entre en el espacio que le quede en cada pantalla.
 */
export const ANCHO_VISUAL = 340;
export const ALTO_VISUAL = 380;

export function VisualNovedades({ visual }: { visual: VisualNovedad }) {
  return (
    <div
      aria-hidden="true"
      inert
      className="pointer-events-none relative select-none"
      style={{ width: ANCHO_VISUAL, height: ALTO_VISUAL }}
    >
      {visual === "nutricion" && <VisualNutricion />}
      {visual === "historial" && <VisualHistorial />}
      {visual === "app" && <VisualApp />}
    </div>
  );
}

// ─────────────────────────────── Nutrición ───────────────────────────────

const OBJETIVOS = [
  { nombre: "Descenso de peso", imagen: "/objetivos/descenso-de-peso.webp" },
  { nombre: "Masa muscular", imagen: "/objetivos/ganar-masa-muscular.webp" },
  { nombre: "Mantenimiento", imagen: "/objetivos/mantenimiento.webp" },
  { nombre: "Suplementación", imagen: "/objetivos/suplementacion.webp" },
];

function VisualNutricion() {
  return (
    <div className="absolute inset-0">
      {/* Las tarjetas de objetivo, como en la portada de Nutrición. */}
      <div className="absolute inset-x-2 top-2 grid grid-cols-2 gap-2.5">
        {OBJETIVOS.map((o, i) => (
          <div
            key={o.nombre}
            className="novedad-aparecer relative flex h-[6.9rem] items-end overflow-hidden rounded-lg border border-surface-high bg-surface p-3 shadow-[0_18px_40px_-20px_rgb(0_0_0_/_0.8)]"
            style={{ animationDelay: `${120 + i * 70}ms` }}
          >
            <Image src={o.imagen} alt="" fill sizes="170px" loading="eager" className="object-cover" />
            <span className="absolute inset-0 bg-black/35" />
            <span className="absolute inset-0 bg-[radial-gradient(circle_at_10%_90%,rgb(63_107_76_/_45%),transparent_62%)]" />
            <span className="relative text-sm font-extrabold leading-tight text-ink">{o.nombre}</span>
          </div>
        ))}
      </div>

      {/* El plato por objetivo, flotando abajo. */}
      <div
        className="novedad-aparecer absolute bottom-3 left-2 flex w-[12.25rem] items-center gap-3 rounded-2xl border border-verde-light/25 bg-surface-high/95 p-3 shadow-[0_24px_50px_-18px_rgb(0_0_0_/_0.9)] backdrop-blur"
        style={{ animationDelay: "420ms" }}
      >
        <PlatoMini />
        <span className="flex flex-col">
          <span className="text-[0.625rem] font-bold uppercase tracking-[0.08em] text-verde-light">Cómo armar el plato</span>
          <span className="text-sm font-bold text-ink">Por objetivo</span>
        </span>
      </div>

      {/* Lo demás que trae la sección, en chips. */}
      <div
        className="novedad-aparecer absolute bottom-3 right-2 flex flex-col items-end gap-1.5"
        style={{ animationDelay: "520ms" }}
      >
        <Chip icono={CalendarDays}>Mis comidas</Chip>
        <Chip icono={Scale}>IMC</Chip>
        <Chip icono={Pill}>Suplementos</Chip>
      </div>
    </div>
  );
}

function Chip({ icono: Icono, children }: { icono: typeof Salad; children: React.ReactNode }) {
  return (
    <span className="flex items-center gap-1.5 rounded-full border border-verde-light/30 bg-night/80 px-2.5 py-1 text-xs font-bold text-ink shadow-[0_10px_24px_-12px_rgb(0_0_0_/_0.9)] backdrop-blur">
      <Icono className="h-3.5 w-3.5 text-verde-light" />
      {children}
    </span>
  );
}

/** Mismo reparto que el plato de Descenso de peso (lib/plato-objetivo.ts): mitad verduras, un cuarto de cada otro. */
function PlatoMini() {
  return (
    <svg viewBox="0 0 64 64" className="h-14 w-14 shrink-0">
      <circle cx="32" cy="32" r="31" fill="#1b2433" />
      <circle cx="32" cy="32" r="26" fill="#141d2b" />
      <path d="M32 32 L32 8 A24 24 0 0 0 32 56 Z" fill="var(--color-verde-light)" fillOpacity="0.55" />
      <path d="M32 32 L32 8 A24 24 0 0 1 56 32 Z" fill="var(--color-blue-light)" fillOpacity="0.55" />
      <path d="M32 32 L56 32 A24 24 0 0 1 32 56 Z" fill="var(--color-ambar-light)" fillOpacity="0.55" />
    </svg>
  );
}

// ─────────────────────────────── Historial ───────────────────────────────

/** Un mes de ejemplo, el de hoy, con días entrenados y alguna actividad extra: el mismo dibujo que ve en Historial. */
function mesDeEjemplo() {
  const hoy = new Date();
  const anio = hoy.getFullYear();
  const mes = hoy.getMonth() + 1;
  const hoyISO = fechaISO(hoy);
  const dia = (d: number) => fechaISO(new Date(anio, mes - 1, d));
  const sesiones = [2, 4, 7, 9, 11, 14, 16, 18, 21, 23, 25, 28].map((d) => ({ fecha: dia(d) }));
  const actividades = [5, 12, 18, 26].map((d) => ({ fecha: dia(d), duracionMinutos: 90 }));
  return { mes: { anio, mes }, hoyISO, sesiones, actividades };
}

function VisualHistorial() {
  const { mes, hoyISO, sesiones, actividades } = mesDeEjemplo();
  const rango = { desde: mes, hasta: mes };
  return (
    <div className="absolute inset-0">
      {/* El calendario real mide ~470 px de alto a este ancho: al 80% entra en el alto del dibujo. */}
      <div className="novedad-aparecer absolute inset-x-0 top-0 origin-top scale-[0.8]" style={{ animationDelay: "120ms" }}>
        <CalendarioActividad
          mes={mes}
          rango={rango}
          onCambiarMes={() => {}}
          resumen={resumenMes(sesiones, actividades, mes)}
          marcas={marcasPorDia(sesiones, actividades)}
          hoyISO={hoyISO}
          onElegirDia={() => {}}
        />
      </div>

      {/* El detalle de un día, como la hoja que se abre al tocarlo. */}
      <div
        className="novedad-aparecer absolute bottom-0 right-0 flex w-56 items-center gap-3 rounded-xl border border-celeste-light/30 border-l-[3px] border-l-celeste-light bg-surface-high/95 p-3 shadow-[0_24px_50px_-18px_rgb(0_0_0_/_0.9)] backdrop-blur"
        style={{ animationDelay: "480ms" }}
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-celeste-light/15 text-celeste-light">
          <Volleyball className="h-5 w-5" />
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="text-xs font-bold text-ink">Actividad extra</span>
          <span className="text-xs text-body">Pádel · 1 h 30 min</span>
        </span>
      </div>
    </div>
  );
}

// ─────────────────────────────── La app ───────────────────────────────

function VisualApp() {
  const variante = glassButtonVariants({ size: "sm" });
  const items = [
    { icono: Salad, activo: false, celeste: false },
    { icono: Dumbbell, activo: true, celeste: false },
    { icono: User, activo: false, celeste: true },
  ];
  return (
    <div className="absolute inset-0">
      {/* Una tarjeta de la semana, como la de Historial. */}
      <div
        className="novedad-aparecer absolute inset-x-3 top-3 flex flex-col gap-3 rounded-lg bg-surface p-4 shadow-[0_24px_50px_-24px_rgb(0_0_0_/_0.9)]"
        style={{ animationDelay: "120ms" }}
      >
        <span className="flex items-center gap-2 text-sm font-bold text-ink">
          <CalendarDays className="h-4 w-4 text-celeste-light" />
          Esta semana
        </span>
        <span className="grid grid-cols-3 gap-2">
          {[
            { valor: "4", etiqueta: "Días entrenados", clase: "text-emerald-400" },
            { valor: "2", etiqueta: "Actividad extra", clase: "text-ambar-light" },
            { valor: "3 h", etiqueta: "Tiempo extra", clase: "text-ambar-light" },
          ].map((c) => (
            <span key={c.etiqueta} className="flex flex-col gap-1 rounded-lg bg-surface-high/60 px-2.5 py-2">
              <span className={`font-display text-2xl leading-none ${c.clase}`}>{c.valor}</span>
              <span className="text-[0.625rem] font-bold leading-tight text-muted">{c.etiqueta}</span>
            </span>
          ))}
        </span>
      </div>

      {/* El reloj de los bloques cronometrados. */}
      <div
        className="novedad-aparecer absolute left-3 top-[9.6rem] flex items-center gap-3 rounded-2xl border border-blue-light/25 bg-surface-high/95 p-3 pr-4 shadow-[0_24px_50px_-18px_rgb(0_0_0_/_0.9)]"
        style={{ animationDelay: "300ms" }}
      >
        <span className="relative flex h-14 w-14 items-center justify-center">
          <svg viewBox="0 0 56 56" className="absolute inset-0 -rotate-90">
            <circle cx="28" cy="28" r="24" fill="none" stroke="var(--color-surface)" strokeWidth="5" />
            <circle cx="28" cy="28" r="24" fill="none" stroke="var(--color-blue-light)" strokeWidth="5" strokeLinecap="round" strokeDasharray="150.8" strokeDashoffset="45" />
          </svg>
          <Timer className="h-5 w-5 text-blue-light" />
        </span>
        <span className="flex flex-col">
          <span className="text-[0.625rem] font-bold uppercase tracking-[0.08em] text-blue-light">AMRAP · 12 min</span>
          <span className="font-display text-2xl leading-none text-ink">08:24</span>
        </span>
      </div>

      <div
        className="novedad-aparecer absolute right-3 top-[10.4rem] flex items-center gap-1.5 rounded-full border border-ambar-light/30 bg-night/80 px-3 py-1.5 text-xs font-bold text-ink shadow-[0_10px_24px_-12px_rgb(0_0_0_/_0.9)]"
        style={{ animationDelay: "380ms" }}
      >
        <Flame className="h-3.5 w-3.5 text-ambar-light" />
        Récord nuevo
      </div>

      {/* El dock de vidrio de abajo, el mismo de la app. */}
      <div className="novedad-aparecer absolute bottom-5 left-1/2 flex -translate-x-1/2 items-center gap-2" style={{ animationDelay: "520ms" }}>
        <div className="mobile-glass-dock flex items-center gap-1 p-1">
          {items.map((item, i) => (
            <div
              key={i}
              data-active={item.activo ? "true" : "false"}
              className={`glass-button-wrap mobile-nav-glass-wrap rounded-[1rem] ${item.celeste ? "mobile-nav-glass-wrap-celeste" : ""}`}
            >
              <span
                className={`glass-button mobile-nav-glass-button ${variante} flex h-[48px] w-[63px] items-center justify-center rounded-[1rem] ${
                  item.activo ? "text-ink" : "text-muted"
                }`}
              >
                <span className="glass-button-text flex items-center justify-center">
                  <item.icono className="h-5 w-5" />
                </span>
              </span>
              <span className="glass-button-shadow rounded-[1rem]" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
