import Link from "next/link";
import { TrendingUp } from "lucide-react";
import type { ComplementoMes, PuntoFinanciero, ResumenFinanciero } from "@/lib/finanzas";
import { claveMes, MESES } from "@/lib/fecha";
import { formatearUsd } from "@/lib/finanzas-dolares";
import { etiquetaCategoriaGasto, type CategoriaPropia } from "@/lib/finanzas-gastos";
import { porcentajeGastado } from "@/lib/finanzas-montos";
import { formatearPesos, formatearPesosCorto } from "@/lib/formato";

function Tarjeta({ etiqueta, valor, detalle }: { etiqueta: string; valor: string; detalle?: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-lg bg-surface p-4">
      <span className="text-xs font-bold uppercase tracking-wide text-muted">{etiqueta}</span>
      <span className="font-display text-2xl tabular-nums text-ink">{valor}</span>
      {detalle && <span className="text-xs text-muted">{detalle}</span>}
    </div>
  );
}

function Seccion({ titulo, descripcion, children }: { titulo: string; descripcion?: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-0.5">
        <h2 className="text-lg font-bold text-ink">{titulo}</h2>
        {descripcion && <p className="text-xs text-muted">{descripcion}</p>}
      </div>
      {children}
    </section>
  );
}

/**
 * La cuenta del mes, lo primero que se lee: cobrado − gastado = lo que queda.
 * "Queda" es la cifra grande; si el mes va en rojo, también el color lo dice.
 * Debajo, qué parte de lo cobrado se fue en gastos.
 */
function Balance({ resumen, nombreMes }: { resumen: ResumenFinanciero; nombreMes: string }) {
  const negativo = resumen.gananciaNeta < 0;
  const porcentaje = porcentajeGastado(resumen.cobradoTotal, resumen.gastadoTotal);
  const sinMovimientos = resumen.cobradoTotal === 0 && resumen.gastadoTotal === 0;

  const frase = sinMovimientos
    ? "Todavía no hay movimientos este mes."
    : porcentaje === null
      ? "Se gastó sin haber cobrado nada este mes."
      : porcentaje > 100
        ? `Se gastó el ${porcentaje}% de lo cobrado: el mes va en rojo.`
        : `Se gastó el ${porcentaje}% de lo cobrado.`;

  return (
    <section
      aria-labelledby="titulo-balance"
      // Brillo de marca desde la esquina, el mismo recurso que las tarjetas del lado del alumno.
      className="flex flex-col gap-5 rounded-lg border border-surface-high bg-surface bg-[radial-gradient(circle_at_0%_0%,rgb(201_23_37_/_20%),transparent_55%)] p-5 sm:p-6"
    >
      <h2 id="titulo-balance" className="text-lg font-bold text-ink">
        Cuánto queda en {nombreMes}
      </h2>

      <dl className="flex flex-col gap-3 sm:flex-row sm:items-end sm:gap-6">
        <Cifra etiqueta="Cobrado" valor={formatearPesos(resumen.cobradoTotal)} />
        <span aria-hidden="true" className="hidden pb-1 font-display text-4xl leading-none text-muted sm:block">
          −
        </span>
        <Cifra etiqueta="Gastado" valor={formatearPesos(resumen.gastadoTotal)} />
        <span aria-hidden="true" className="hidden pb-1 font-display text-4xl leading-none text-muted sm:block">
          =
        </span>
        <Cifra etiqueta="Queda" valor={formatearPesos(resumen.gananciaNeta)} total negativo={negativo} />
      </dl>

      <div className="flex flex-col gap-2">
        {porcentaje !== null && (
          <div role="img" aria-label={frase} className="h-2 w-full overflow-hidden rounded-full bg-surface-high">
            <div
              className={`chart-progress-enter h-full rounded-full ${porcentaje > 100 ? "bg-danger" : "bg-blue"}`}
              style={{ width: `${Math.min(porcentaje, 100)}%` }}
            />
          </div>
        )}
        <p className="text-xs text-muted">{frase}</p>
      </div>
    </section>
  );
}

/** Una cifra de la cuenta: en celular una fila (rótulo a la izquierda, monto a la derecha); desde `sm`, una columna. */
function Cifra({
  etiqueta,
  valor,
  total = false,
  negativo = false,
}: {
  etiqueta: string;
  valor: string;
  total?: boolean;
  negativo?: boolean;
}) {
  return (
    <div
      className={`flex items-baseline justify-between gap-3 sm:flex-col sm:items-start sm:justify-start sm:gap-1.5 ${
        total ? "border-t border-surface-high pt-3 sm:border-0 sm:pt-0" : ""
      }`}
    >
      <dt
        className={`text-xs font-bold uppercase tracking-wide ${
          total ? (negativo ? "text-danger" : "text-blue-light") : "text-muted"
        }`}
      >
        {etiqueta}
      </dt>
      <dd
        className={`font-display leading-none tabular-nums ${
          total ? "text-5xl" : "text-3xl"
        } sm:text-5xl ${total ? (negativo ? "text-danger" : "text-blue-light") : "text-ink"}`}
      >
        {valor}
      </dd>
    </div>
  );
}

/**
 * Barra de tendencia mensual, mismo patrón visual que `BarraMensual` de
 * Estadísticas (barras CSS puras, sin librería de gráficos): cada columna es
 * un `div` con altura en porcentaje relativo al máximo de la serie.
 */
function BarraTendencia({
  titulo,
  puntos,
  formatearValor,
}: {
  titulo: string;
  puntos: { mes: string; valor: number }[];
  formatearValor: (n: number) => string;
}) {
  const max = Math.max(1, ...puntos.map((p) => p.valor));
  const ultimo = puntos.length - 1;

  return (
    <section className="flex flex-col gap-4 rounded-lg bg-surface p-5">
      <h3 className="flex items-center gap-2 text-base font-bold text-ink">
        <TrendingUp className="h-5 w-5 text-blue-light" />
        {titulo}
      </h3>
      <div className="flex items-end justify-between gap-1.5 sm:gap-2">
        {puntos.map((p, i) => (
          <div
            key={`${p.mes}-${i}`}
            title={`${p.mes}: ${formatearValor(p.valor)}`}
            className="flex min-w-0 flex-1 flex-col items-center gap-1.5"
          >
            <span
              className={`h-4 whitespace-nowrap text-[0.65rem] font-bold tabular-nums text-body ${
                i === ultimo || (p.valor === max && p.valor > 0) ? "" : "lg:invisible"
              }`}
            >
              {p.valor > 0 ? formatearValor(p.valor) : ""}
            </span>
            <div className="flex h-24 w-full items-end">
              <div
                className="chart-bar-enter w-full rounded-t-md bg-blue"
                style={{
                  height: `${Math.max((p.valor / max) * 100, p.valor > 0 ? 6 : 2)}%`,
                  animationDelay: `${i * 45}ms`,
                }}
              />
            </div>
            <span className="text-[0.65rem] font-bold uppercase tracking-wide text-muted">{p.mes}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

type FilaDesglose = { clave: string; etiqueta: string; detalle?: string; valor: number; clase: string };

/**
 * Reparto de un total en partes: una barra apilada y el listado con montos. Se
 * usa para lo cobrado (por concepto) y lo gastado (por categoría). Los tonos
 * son variantes de opacidad del mismo rojo, sin colores nuevos; el listado es
 * lo que las distingue.
 */
function Desglose({
  titulo,
  filas,
  vacio,
  pie,
}: {
  titulo: string;
  filas: FilaDesglose[];
  vacio: string;
  pie?: React.ReactNode;
}) {
  const total = filas.reduce((acc, f) => acc + f.valor, 0);

  return (
    <section className="flex flex-col gap-4 rounded-lg bg-surface p-5">
      <h2 className="text-lg font-bold text-ink">{titulo}</h2>
      {total === 0 ? (
        <p className="text-sm text-muted">{vacio}</p>
      ) : (
        <>
          <div className="flex h-3 w-full overflow-hidden rounded-full bg-surface-high" aria-hidden="true">
            {filas.map((f, indice) => (
              <div
                key={f.clave}
                className={`chart-progress-enter h-full ${f.clase}`}
                style={{ width: `${(f.valor / total) * 100}%`, animationDelay: `${indice * 55}ms` }}
              />
            ))}
          </div>
          <ul className="flex flex-col gap-2">
            {filas.map((f) => (
              <li key={f.clave} className="flex items-center justify-between gap-3 text-sm">
                <span className="flex min-w-0 items-center gap-2 text-body">
                  <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${f.clase}`} />
                  <span className="truncate">{f.etiqueta}</span>
                  {f.detalle && <span className="shrink-0 text-xs text-muted">{f.detalle}</span>}
                </span>
                <span className="font-bold tabular-nums text-ink">{formatearPesos(f.valor)}</span>
              </li>
            ))}
          </ul>
          {pie && <p className="border-t border-surface-high pt-3 text-xs text-muted">{pie}</p>}
        </>
      )}
    </section>
  );
}

const TONOS = [
  "bg-blue",
  "bg-blue/80",
  "bg-blue/65",
  "bg-blue/50",
  "bg-blue/40",
  "bg-blue/30",
  "bg-blue/25",
  "bg-blue/20",
  "bg-blue/15",
];

/**
 * Lo que pasa con la plata que queda: cuánto se anotó como ahorro en la
 * pestaña Ahorro y cuánto se puso en dólares. Así el cierre del mes cierra en
 * un solo lugar en vez de en un documento aparte.
 */
function CierreDelMes({
  resumen,
  complemento,
  nombreMes,
}: {
  resumen: ResumenFinanciero;
  complemento: ComplementoMes;
  nombreMes: string;
}) {
  const clave = claveMes(resumen.anio, resumen.mes);
  const quedaDespues = resumen.gananciaNeta - complemento.invertidoPesos;

  return (
    <Seccion
      titulo={`Qué se hizo con la plata de ${nombreMes}`}
      descripcion="Lo que queda del mes, lo que anotaste como ahorro y lo que pusiste en dólares."
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Tarjeta
          etiqueta="Invertido en dólares"
          valor={formatearPesos(complemento.invertidoPesos)}
          detalle={complemento.invertidoUsd > 0 ? `${formatearUsd(complemento.invertidoUsd)} comprados este mes` : "No compraste dólares este mes"}
        />
        <Tarjeta
          etiqueta="Queda después de invertir"
          valor={formatearPesos(quedaDespues)}
          detalle="Lo que queda del mes menos lo invertido en dólares"
        />
        <div className="flex flex-col gap-1 rounded-lg bg-surface p-4">
          <span className="text-xs font-bold uppercase tracking-wide text-muted">Ahorro anotado</span>
          <span className="font-display text-2xl tabular-nums text-ink">
            {complemento.ahorroAnotado === null ? "Sin anotar" : formatearPesos(complemento.ahorroAnotado)}
          </span>
          <Link
            href={`/admin/finanzas/ahorro?mes=${clave}`}
            className="text-xs font-bold text-blue-light underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-light"
          >
            {complemento.ahorroAnotado === null ? "Anotar lo que sobró" : "Ver o corregir"}
          </Link>
        </div>
      </div>
    </Seccion>
  );
}

/** Cuántas de las cuotas de los períodos que arrancan este mes ya se cobraron. */
function ProgresoCuotas({ resumen }: { resumen: ResumenFinanciero }) {
  const porcentaje = resumen.cuotasDelMes === 0 ? 0 : (resumen.cuotasPagadas / resumen.cuotasDelMes) * 100;

  return (
    <div className="flex flex-col gap-3 rounded-lg bg-surface p-5">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-base font-bold text-ink">Cuotas del mes cobradas</h3>
        <span className="font-display text-xl tabular-nums text-ink">
          {resumen.cuotasPagadas} / {resumen.cuotasDelMes}
        </span>
      </div>
      <div className="h-3 w-full overflow-hidden rounded-full bg-surface-high">
        <div className="chart-progress-enter h-full rounded-full bg-blue" style={{ width: `${porcentaje}%` }} />
      </div>
      <p className="text-xs text-muted">
        {resumen.cuotasDelMes === 0
          ? "No arrancó ningún período con cuota este mes."
          : resumen.cuotasPendientes === 0
            ? "Todas las cuotas del mes están cobradas."
            : `${resumen.cuotasPendientes} ${resumen.cuotasPendientes === 1 ? "cuota pendiente" : "cuotas pendientes"}${
                resumen.cuotasSinMonto > 0 ? ` (${resumen.cuotasSinMonto} sin monto cargado)` : ""
              }.`}{" "}
        Hoy tenés <strong className="text-body">{resumen.alumnosActivos}</strong>{" "}
        {resumen.alumnosActivos === 1 ? "alumno activo" : "alumnos activos"} a tu cargo.
      </p>
    </div>
  );
}

export function ResumenMensual({
  resumen,
  historial,
  complemento,
  propias,
}: {
  resumen: ResumenFinanciero;
  historial: PuntoFinanciero[];
  /** null si no se pudo cargar: el resto del Resumen se muestra igual. */
  complemento: ComplementoMes | null;
  propias: CategoriaPropia[];
}) {
  const nombreMes = MESES[resumen.mes - 1].toLowerCase();

  const cobrado: FilaDesglose[] = [
    { clave: "presencial", etiqueta: "Presencial", valor: resumen.cobradoPresencial, clase: "bg-blue" },
    { clave: "online", etiqueta: "Online", valor: resumen.cobradoOnline, clase: "bg-blue/80" },
    // Las cuotas que todavía no se marcaron presencial u online: sólo se listan si las hay.
    ...(resumen.cobradoSinModalidad > 0
      ? [{ clave: "cuotas-sin-marcar", etiqueta: "Cuotas sin marcar", detalle: "presencial u online", valor: resumen.cobradoSinModalidad, clase: "bg-blue/60" }]
      : []),
    {
      clave: "antropometrias",
      etiqueta: "Antropometrías",
      detalle: resumen.antropometriasRealizadas > 0 ? `${resumen.antropometriasRealizadas} realizadas` : undefined,
      valor: resumen.cobradoAntropometrias,
      clase: "bg-blue/45",
    },
    { clave: "otros", etiqueta: "Otros ingresos", valor: resumen.cobradoOtros, clase: "bg-blue/25" },
  ];
  const gastado: FilaDesglose[] = resumen.gastosPorCategoria.map((c, indice) => ({
    clave: c.categoria,
    etiqueta: etiquetaCategoriaGasto(c.categoria, propias),
    valor: c.monto,
    clase: TONOS[indice % TONOS.length],
  }));

  return (
    <div className="flex flex-col gap-8">
      <Balance resumen={resumen} nombreMes={nombreMes} />

      {complemento && <CierreDelMes resumen={resumen} complemento={complemento} nombreMes={nombreMes} />}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Desglose
          titulo="De dónde entró la plata"
          filas={cobrado}
          vacio="Todavía no se cobró nada este mes."
          pie="Las cuotas cuentan por la fecha en que se pagaron (marcalas presencial u online en Estado de pagos), más antropometrías y otros ingresos."
        />
        <Desglose
          titulo="En qué se fue"
          filas={gastado}
          vacio="Todavía no registraste gastos este mes."
          pie={
            resumen.mayorGasto && (
              <>
                Mayor gasto: <strong className="text-body">{formatearPesos(resumen.mayorGasto.monto)}</strong> ·{" "}
                {etiquetaCategoriaGasto(resumen.mayorGasto.categoria, propias)}
              </>
            )
          }
        />
      </div>

      <Seccion
        titulo={`Cuotas de períodos que arrancan en ${nombreMes}`}
        descripcion="Una cuota por período, dure lo que dure. Se cuentan por el inicio del período, se hayan cobrado cuando se hayan cobrado."
      >
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Tarjeta etiqueta="Cuotas del mes" valor={String(resumen.cuotasDelMes)} />
          <Tarjeta etiqueta="Pagadas" valor={String(resumen.cuotasPagadas)} />
          <Tarjeta
            etiqueta="Pendientes"
            valor={String(resumen.cuotasPendientes)}
            detalle={resumen.montoPendienteDelMes > 0 ? `${formatearPesos(resumen.montoPendienteDelMes)} por cobrar` : undefined}
          />
          <Tarjeta
            etiqueta="De meses anteriores"
            valor={String(resumen.pendientesAnteriores)}
            detalle={
              resumen.pendientesAnteriores > 0
                ? `${formatearPesos(resumen.montoPendientesAnteriores)} sin cobrar`
                : "Sin deudas anteriores"
            }
          />
        </div>
        <ProgresoCuotas resumen={resumen} />
      </Seccion>

      <Seccion titulo="Los últimos seis meses">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <BarraTendencia
            titulo="Cobrado"
            puntos={historial.map((p) => ({ mes: p.mes, valor: p.cobradoTotal }))}
            formatearValor={formatearPesosCorto}
          />
          <BarraTendencia
            titulo="Gastado"
            puntos={historial.map((p) => ({ mes: p.mes, valor: p.gastadoTotal }))}
            formatearValor={formatearPesosCorto}
          />
          <BarraTendencia
            titulo="Antropometrías"
            puntos={historial.map((p) => ({ mes: p.mes, valor: p.antropometriasRealizadas }))}
            formatearValor={(n) => String(n)}
          />
        </div>
      </Seccion>
    </div>
  );
}
