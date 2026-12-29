import Link from "next/link";
import { claveMes, MESES } from "@/lib/fecha";
import type { InformeMes, RenglonInforme } from "@/lib/finanzas-informe";
import { formatearPesos } from "@/lib/formato";

/** Mes a mes, en palabras: cuánto entró y de dónde, en qué se fue y cuánto quedó. */
export function InformeMensual({ informes }: { informes: InformeMes[] }) {
  if (informes.length === 0) {
    return (
      <p className="rounded-lg bg-surface p-8 text-center text-muted">
        Cuando cobres una cuota o cargues un gasto, acá vas a tener el informe de ese mes.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      {informes.map((informe) => (
        <Mes key={claveMes(informe.anio, informe.mes)} informe={informe} />
      ))}
    </div>
  );
}

function Mes({ informe }: { informe: InformeMes }) {
  const nombre = MESES[informe.mes - 1];
  const clave = claveMes(informe.anio, informe.mes);
  const link = "font-bold text-blue-light underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-light";

  return (
    <article aria-label={`Informe de ${nombre} ${informe.anio}`} className="flex flex-col gap-5 rounded-lg bg-surface p-5 sm:p-6">
      <header className="flex flex-col gap-2">
        <h2 className="font-display text-2xl uppercase leading-none text-ink">
          {nombre} {informe.anio}
        </h2>
        <p className="max-w-prose text-base leading-relaxed text-body">
          {informe.enCurso ? "En lo que va del mes entraron " : "Entraron "}
          <Monto valor={informe.entro} /> y se fueron <Monto valor={informe.salio} />.{" "}
          {informe.quedo >= 0 ? (
            <>
              {informe.enCurso ? "Por ahora te quedan " : "Te quedaron "}
              <Monto valor={informe.quedo} destacado />
              {informe.variacion !== null && <>, {textoVariacion(informe.variacion, MESES[(informe.mes + 10) % 12].toLowerCase())}</>}.
            </>
          ) : (
            <>
              Se fueron <Monto valor={-informe.quedo} /> más de los que entraron.
            </>
          )}
        </p>
      </header>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 md:gap-8">
        <Reparto titulo="De dónde entró" renglones={informe.ingresos} vacio="No entró plata este mes.">
          {informe.sinModalidad > 0 && (
            <>
              Hay cuotas sin marcar como online o presencial.{" "}
              <Link href={`/admin/finanzas/pagos?mes=${clave}`} className={link}>
                Marcarlas
              </Link>
            </>
          )}
        </Reparto>
        <Reparto titulo="En qué se fue" renglones={informe.gastos} vacio="No cargaste gastos este mes.">
          {informe.enOtros > 0 && (
            <>
              “Otros” no dice en qué se fue.{" "}
              <Link href={`/admin/finanzas/gastos?mes=${clave}`} className={link}>
                Pasarlos a una categoría
              </Link>
            </>
          )}
        </Reparto>
      </div>
    </article>
  );
}

function textoVariacion(variacion: number, mesAnterior: string): string {
  if (variacion === 0) return `lo mismo que en ${mesAnterior}`;
  return `un ${Math.abs(variacion)}% ${variacion > 0 ? "más" : "menos"} que en ${mesAnterior}`;
}

function Monto({ valor, destacado = false }: { valor: number; destacado?: boolean }) {
  return <strong className={`tabular-nums ${destacado ? "text-blue-light" : "text-ink"}`}>{formatearPesos(valor)}</strong>;
}

function Reparto({
  titulo,
  renglones,
  vacio,
  children,
}: {
  titulo: string;
  renglones: RenglonInforme[];
  vacio: string;
  children?: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-base font-bold text-ink">{titulo}</h3>
      {renglones.length === 0 ? (
        <p className="text-sm text-muted">{vacio}</p>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {renglones.map((r) => (
            <li key={r.clave} className="flex flex-col gap-1">
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 truncate text-body">{r.etiqueta}</span>
                <span className="shrink-0 tabular-nums text-ink">
                  <strong>{formatearPesos(r.monto)}</strong> <span className="text-xs text-muted">· {r.porcentaje}%</span>
                </span>
              </div>
              <div aria-hidden="true" className="h-1.5 w-full overflow-hidden rounded-full bg-surface-high">
                <div className="h-full rounded-full bg-blue" style={{ width: `${r.porcentaje}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
      {children && <p className="text-sm text-muted">{children}</p>}
    </section>
  );
}
