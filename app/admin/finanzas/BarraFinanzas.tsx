"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  DollarSign,
  FileText,
  LayoutDashboard,
  PiggyBank,
  PlusCircle,
  ReceiptText,
  TrendingDown,
} from "lucide-react";
import { claveMes, hoyArgentina, MESES, parsearMes } from "@/lib/fecha";

const RAIZ = "/admin/finanzas";

const PESTANAS = [
  { id: "resumen", ruta: RAIZ, etiqueta: "Resumen", icono: LayoutDashboard },
  { id: "informe", ruta: `${RAIZ}/informe`, etiqueta: "Informe", icono: FileText },
  { id: "pagos", ruta: `${RAIZ}/pagos`, etiqueta: "Estado de pagos", icono: ClipboardList },
  { id: "ingresos", ruta: `${RAIZ}/ingresos`, etiqueta: "Ingresos extra", icono: ReceiptText },
  { id: "gastos", ruta: `${RAIZ}/gastos`, etiqueta: "Gastos", icono: TrendingDown },
  { id: "ahorro", ruta: `${RAIZ}/ahorro`, etiqueta: "Ahorro", icono: PiggyBank },
  { id: "dolares", ruta: `${RAIZ}/dolares`, etiqueta: "Dólares", icono: DollarSign },
] as const;

function mesAdyacente(anio: number, mes: number, delta: 1 | -1): string {
  const fecha = new Date(anio, mes - 1 + delta, 1);
  return claveMes(fecha.getFullYear(), fecha.getMonth() + 1);
}

/**
 * Lo que no cambia entre las pantallas de Finanzas: las pestañas y el mes que
 * se está mirando. Vive en el layout de la sección, así que no se vuelve a
 * dibujar ni se mueve al cambiar de pestaña. Lee la pestaña activa y `?mes=`
 * de la URL, y arrastra el mes de una pestaña a otra.
 *
 * En celular las pestañas van en una sola fila que se desliza (cinco no
 * entran sin partirse en renglones, y cada renglón empuja el contenido).
 */
export function BarraFinanzas() {
  const pathname = usePathname();
  const mesParam = useSearchParams().get("mes");
  const activaRef = useRef<HTMLAnchorElement>(null);

  // Sin mes que elegir: Registrar, Dólares (es un acumulado) e Informe (están todos los meses).
  const sinMes = ["registrar", "dolares", "informe"].some((p) => pathname.startsWith(`${RAIZ}/${p}`));
  const activa = PESTANAS.find((p) => (p.ruta === RAIZ ? pathname === RAIZ : pathname.startsWith(p.ruta)));
  const { anio, mes } = parsearMes(mesParam ?? undefined);
  const hoy = hoyArgentina();
  const esMesActual = anio === hoy.getFullYear() && mes === hoy.getMonth() + 1;
  const conMes = (ruta: string) => (mesParam ? `${ruta}?mes=${claveMes(anio, mes)}` : ruta);
  // Explícito a propósito: sin `?mes=`, Ahorro abre en el mes anterior los primeros días del mes.
  const rutaMesActual = `${activa?.ruta ?? RAIZ}?mes=${claveMes(hoy.getFullYear(), hoy.getMonth() + 1)}`;

  // Que la pestaña activa se vea completa aunque la fila esté deslizada.
  useEffect(() => {
    activaRef.current?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [activa?.id]);

  const rutaMes = activa?.ruta ?? RAIZ;
  const claseFlecha =
    "rounded-full border border-surface-high p-2.5 text-muted transition-colors hover:border-blue-light hover:text-blue-light focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-light";

  return (
    <div className="flex flex-col gap-4">
      <nav
        aria-label="Secciones de Finanzas"
        // Sangrado hasta el borde de la pantalla y con un fundido a la derecha: avisa que la fila se desliza.
        className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [mask-image:linear-gradient(to_right,black_calc(100%-2rem),transparent)] [scrollbar-width:none] sm:mx-0 sm:px-0 sm:[mask-image:none] [&::-webkit-scrollbar]:hidden"
      >
        {PESTANAS.map(({ id, ruta, etiqueta, icono: Icono }) => {
          const esActiva = activa?.id === id;
          return (
            <Link
              key={id}
              ref={esActiva ? activaRef : undefined}
              href={conMes(ruta)}
              aria-current={esActiva ? "page" : undefined}
              className={`flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-light ${
                esActiva
                  ? "border-blue-light bg-blue/15 text-blue-light"
                  : "border-surface-high text-muted hover:border-blue-light hover:text-blue-light"
              }`}
            >
              <Icono className="h-4 w-4" />
              {etiqueta}
            </Link>
          );
        })}
      </nav>

      {!sinMes && (
        <div className="flex items-center justify-between gap-4 lg:justify-start">
          <Link href={`${rutaMes}?mes=${mesAdyacente(anio, mes, -1)}`} aria-label="Mes anterior" className={claseFlecha}>
            <ChevronLeft className="h-4 w-4" />
          </Link>
          <h2 className="min-w-36 text-center font-display text-xl uppercase leading-none text-ink">
            {MESES[mes - 1]} {anio}
          </h2>
          <Link href={`${rutaMes}?mes=${mesAdyacente(anio, mes, 1)}`} aria-label="Mes siguiente" className={claseFlecha}>
            <ChevronRight className="h-4 w-4" />
          </Link>
          {!esMesActual && (
            <Link
              href={rutaMesActual}
              className="hidden rounded-full px-3 py-2 text-xs font-bold uppercase tracking-wide text-blue-light transition-colors hover:bg-blue/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-light lg:block"
            >
              Ir a este mes
            </Link>
          )}
        </div>
      )}
      {!sinMes && !esMesActual && (
        <Link
          href={rutaMesActual}
          className="-mt-2 self-center text-xs font-bold uppercase tracking-wide text-blue-light underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-light lg:hidden"
        >
          Ir a este mes
        </Link>
      )}
    </div>
  );
}

/** El alta, siempre en el mismo lugar del encabezado: registra lo que se está mirando (en Gastos, un gasto). */
export function BotonRegistrar() {
  const pathname = usePathname();
  // Dólares tiene su propia fila de alta dentro de la planilla.
  if (pathname.startsWith(`${RAIZ}/registrar`) || pathname.startsWith(`${RAIZ}/dolares`)) return null;
  const gasto = pathname.startsWith(`${RAIZ}/gastos`);

  return (
    <Link
      href={gasto ? `${RAIZ}/registrar?tipo=gasto` : `${RAIZ}/registrar`}
      className="glow-blue flex items-center gap-2 rounded-full bg-blue px-5 py-2.5 text-sm font-extrabold text-ink transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
    >
      <PlusCircle className="h-4 w-4" />
      {gasto ? "Registrar gasto" : "Registrar ingreso"}
    </Link>
  );
}
