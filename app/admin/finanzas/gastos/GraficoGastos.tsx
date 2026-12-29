import { PieChart } from "lucide-react";
import { etiquetaCategoriaGasto, type CategoriaGasto, type CategoriaPropia } from "@/lib/finanzas-gastos";
import { formatearPesos } from "@/lib/formato";

/**
 * Lo gastado en el mes, una barra por categoría (de la que más pesó a la que
 * menos), con su monto y el porcentaje del total. Barras CSS puras, el mismo
 * recurso que los gráficos del Resumen: no hay librería de gráficos.
 */
export function GraficoGastos({
  gastos,
  propias,
}: {
  gastos: { categoria: CategoriaGasto; monto: number }[];
  propias: CategoriaPropia[];
}) {
  const porCategoria = new Map<CategoriaGasto, number>();
  for (const g of gastos) porCategoria.set(g.categoria, (porCategoria.get(g.categoria) ?? 0) + g.monto);
  const filas = [...porCategoria].map(([categoria, monto]) => ({ categoria, monto })).sort((a, b) => b.monto - a.monto);
  const total = filas.reduce((acc, f) => acc + f.monto, 0);
  if (total === 0) return null;
  const max = filas[0].monto;

  return (
    <section aria-labelledby="titulo-grafico-gastos" className="flex flex-col gap-4 rounded-lg bg-surface p-5">
      <h2 id="titulo-grafico-gastos" className="flex items-center gap-2 text-base font-bold text-ink">
        <PieChart className="h-5 w-5 text-blue-light" />
        En qué se fue la plata
      </h2>
      <ul className="flex flex-col gap-3">
        {filas.map((f, indice) => {
          const porcentaje = Math.round((f.monto / total) * 100);
          return (
            <li key={f.categoria} className="flex flex-col gap-1">
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="truncate text-body">{etiquetaCategoriaGasto(f.categoria, propias)}</span>
                <span className="shrink-0 tabular-nums text-ink">
                  <strong>{formatearPesos(f.monto)}</strong> <span className="text-xs text-muted">· {porcentaje}%</span>
                </span>
              </div>
              <div
                role="img"
                aria-label={`${etiquetaCategoriaGasto(f.categoria, propias)}: ${porcentaje}% del total gastado`}
                className="h-2.5 w-full overflow-hidden rounded-full bg-surface-high"
              >
                <div
                  className="chart-progress-enter h-full rounded-full bg-blue"
                  style={{ width: `${(f.monto / max) * 100}%`, animationDelay: `${indice * 55}ms` }}
                />
              </div>
            </li>
          );
        })}
      </ul>
      <p className="border-t border-surface-high pt-3 text-xs text-muted">
        Total gastado: <strong className="text-body">{formatearPesos(total)}</strong>. Las barras se comparan con la categoría
        más grande.
      </p>
    </section>
  );
}
