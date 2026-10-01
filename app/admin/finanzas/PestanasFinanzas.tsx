import Link from "next/link";
import { ClipboardList, LayoutDashboard, PlusCircle, ReceiptText, TrendingDown } from "lucide-react";

type Pestana = "resumen" | "pagos" | "ingresos" | "gastos" | "registrar";

/**
 * Pestañas de Finanzas, arriba en todas sus páginas. Antes los accesos a
 * "Estado de pagos" e "Ingresos extra" estaban sólo al fondo del resumen.
 * `mes` ("YYYY-MM") se arrastra entre pestañas para no perder el mes que se
 * estaba mirando.
 */
export function PestanasFinanzas({ activa, mes }: { activa: Pestana; mes?: string }) {
  const conMes = (ruta: string) => (mes ? `${ruta}?mes=${mes}` : ruta);
  const pestanas = [
    { id: "resumen", href: conMes("/admin/finanzas"), etiqueta: "Resumen", icono: LayoutDashboard },
    { id: "pagos", href: conMes("/admin/finanzas/pagos"), etiqueta: "Estado de pagos", icono: ClipboardList },
    { id: "ingresos", href: conMes("/admin/finanzas/ingresos"), etiqueta: "Ingresos extra", icono: ReceiptText },
    { id: "gastos", href: conMes("/admin/finanzas/gastos"), etiqueta: "Gastos", icono: TrendingDown },
  ] as const;

  return (
    <nav aria-label="Secciones de Finanzas" className="flex flex-wrap items-center justify-center gap-2 lg:justify-start">
      {pestanas.map(({ id, href, etiqueta, icono: Icono }) => (
        <Link
          key={id}
          href={href}
          aria-current={activa === id ? "page" : undefined}
          className={`flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-bold transition-colors ${
            activa === id
              ? "border-blue-light bg-blue/15 text-blue-light"
              : "border-surface-high text-muted hover:border-blue-light hover:text-blue-light"
          }`}
        >
          <Icono className="h-4 w-4" />
          {etiqueta}
        </Link>
      ))}
      <Link
        href={activa === "gastos" ? "/admin/finanzas/registrar?tipo=gasto" : "/admin/finanzas/registrar"}
        aria-current={activa === "registrar" ? "page" : undefined}
        className="flex items-center gap-2 rounded-full bg-blue px-4 py-2 text-sm font-extrabold text-ink lg:ml-auto"
      >
        <PlusCircle className="h-4 w-4" />
        {activa === "gastos" ? "Registrar gasto" : "Registrar ingreso"}
      </Link>
    </nav>
  );
}
