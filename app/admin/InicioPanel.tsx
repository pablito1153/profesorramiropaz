import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, CalendarDays, Inbox, Lightbulb, Salad, UserPlus, Users, Wallet } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { fechaLegible } from "@/lib/turnos";
import { fechaCorta } from "@/lib/fecha";
import { formatearPesos } from "@/lib/formato";
import { EncabezadoAdmin } from "@/components/admin/EncabezadoAdmin";

/** Tope de filas por tarjeta: el resto se ve en la sección. */
const MAX_FILAS = 6;

export type TurnoInicio = { id: string; fecha: string; hora: string; cliente: { nombre: string } | null };

export type ResumenInicio = {
  cuotasPendientes: number;
  pendientesAnteriores: number;
  montoPendienteDelMes: number;
  montoPendientesAnteriores: number;
};

/**
 * Lo que se ve en el Inicio del panel. Sólo dibuja: los datos los junta
 * `page.tsx`. En cada grupo, `null` significa que esa consulta falló.
 */
export function InicioPanel({
  nombre,
  hoyISO,
  diasTurnos,
  alumnos,
  turnos,
  resumen,
  sugerencias,
  mensajes,
}: {
  nombre: string;
  hoyISO: string;
  /** Cuántos días hacia adelante se miraron los turnos. */
  diasTurnos: number;
  alumnos: { vencenPronto: AlumnoFila[]; vencidos: AlumnoFila[]; sinPeriodo: number } | null;
  turnos: TurnoInicio[] | null;
  resumen: ResumenInicio | null;
  sugerencias: number | null;
  mensajes: number | null;
}) {
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-5 sm:py-7 lg:max-w-7xl">
      <div className="flex flex-col gap-5">
        <EncabezadoAdmin
          titulo="Inicio"
          descripcion={`Hola, ${nombre.split(" ")[0]}. Esto es lo que hay para mirar hoy.`}
        />

        <section aria-label="Accesos rápidos" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Atajo href="/admin/entrenamientos/alumnos#nuevo-alumno" icono={UserPlus} etiqueta="Nuevo alumno" />
          <Atajo href="/admin/finanzas/registrar" icono={Wallet} etiqueta="Registrar ingreso" />
          <Atajo href="/admin/turnos" icono={CalendarDays} etiqueta="Agenda de turnos" />
          <Atajo href="/admin/nutricion/nueva" icono={Salad} etiqueta="Nueva receta" />
        </section>

        <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
          <Tarjeta
            icono={Users}
            titulo="Vencen pronto"
            cantidad={alumnos ? alumnos.vencenPronto.length : null}
            verTodo={{ href: "/admin/entrenamientos/alumnos?filtro=proximo", etiqueta: "Ver todos" }}
          >
            {alumnos === null ? (
              <Vacio>No se pudieron cargar los alumnos.</Vacio>
            ) : alumnos.vencenPronto.length === 0 ? (
              <Vacio>Nadie vence en los próximos 7 días.</Vacio>
            ) : (
              <ListaAlumnos alumnos={alumnos.vencenPronto} detalle={(a) => `Vence ${fechaCorta(a.periodoFin!)}`} />
            )}
          </Tarjeta>

          <Tarjeta
            icono={Users}
            titulo="Vencidos"
            cantidad={alumnos ? alumnos.vencidos.length : null}
            verTodo={{ href: "/admin/entrenamientos/alumnos?filtro=vencido", etiqueta: "Ver todos" }}
          >
            {alumnos === null ? (
              <Vacio>No se pudieron cargar los alumnos.</Vacio>
            ) : alumnos.vencidos.length === 0 ? (
              <Vacio>No hay alumnos con el período vencido.</Vacio>
            ) : (
              <ListaAlumnos alumnos={alumnos.vencidos} detalle={(a) => `Venció ${fechaCorta(a.periodoFin!)}`} />
            )}
            {alumnos !== null && alumnos.sinPeriodo > 0 && (
              <Link
                href="/admin/entrenamientos/alumnos?filtro=sin-periodo"
                className="text-sm font-bold text-blue-light hover:underline"
              >
                {alumnos.sinPeriodo === 1 ? "1 alumno sin período cargado" : `${alumnos.sinPeriodo} alumnos sin período cargado`}
              </Link>
            )}
          </Tarjeta>

          <Tarjeta
            icono={CalendarDays}
            titulo="Próximos turnos"
            cantidad={turnos ? turnos.length : null}
            verTodo={{ href: "/admin/turnos", etiqueta: "Ver turnos" }}
          >
            {turnos === null ? (
              <Vacio>No se pudieron cargar los turnos.</Vacio>
            ) : turnos.length === 0 ? (
              <Vacio>No hay pacientes anotados en los próximos {diasTurnos} días.</Vacio>
            ) : (
              <ul className="flex flex-col divide-y divide-surface-high">
                {turnos.slice(0, MAX_FILAS).map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <span className="truncate font-bold text-ink">{t.cliente?.nombre ?? "Sin datos"}</span>
                    <span className="shrink-0 text-muted">
                      {t.fecha === hoyISO ? "Hoy" : fechaLegible(t.fecha)} · {t.hora}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {turnos !== null && turnos.length > MAX_FILAS && <Mas cantidad={turnos.length - MAX_FILAS} />}
          </Tarjeta>

          <Tarjeta
            icono={Wallet}
            titulo="Cobros pendientes"
            cantidad={resumen ? resumen.cuotasPendientes + resumen.pendientesAnteriores : null}
            verTodo={{ href: "/admin/finanzas/pagos", etiqueta: "Ver pagos" }}
          >
            {resumen === null ? (
              <Vacio>No se pudieron cargar las finanzas.</Vacio>
            ) : resumen.cuotasPendientes + resumen.pendientesAnteriores === 0 ? (
              <Vacio>No hay cuotas pendientes de tus alumnos.</Vacio>
            ) : (
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <Dato
                  etiqueta="Cuotas de este mes"
                  valor={`${resumen.cuotasPendientes}`}
                  detalle={resumen.montoPendienteDelMes > 0 ? formatearPesos(resumen.montoPendienteDelMes) : undefined}
                />
                <Dato
                  etiqueta="De meses anteriores"
                  valor={`${resumen.pendientesAnteriores}`}
                  detalle={
                    resumen.montoPendientesAnteriores > 0 ? formatearPesos(resumen.montoPendientesAnteriores) : undefined
                  }
                />
              </dl>
            )}
            <p className="text-xs text-muted">Sólo las cuotas de los alumnos a tu cargo.</p>
          </Tarjeta>

          <Tarjeta
            icono={Lightbulb}
            titulo="Sugerencias de recetas"
            cantidad={sugerencias}
            verTodo={{ href: "/admin/nutricion/sugerencias", etiqueta: "Revisar" }}
          >
            {sugerencias === null ? (
              <Vacio>No se pudieron cargar las sugerencias.</Vacio>
            ) : sugerencias === 0 ? (
              <Vacio>No hay sugerencias de alumnos para revisar.</Vacio>
            ) : (
              <p className="text-sm text-body">
                {sugerencias === 1
                  ? "Un alumno sugirió una receta que todavía no revisaste."
                  : `Hay ${sugerencias} recetas sugeridas por alumnos sin revisar.`}
              </p>
            )}
          </Tarjeta>

          <Tarjeta
            icono={Inbox}
            titulo="Mensajes de alumnos"
            cantidad={mensajes}
            verTodo={{ href: "/admin/mensajes", etiqueta: "Revisar" }}
          >
            {mensajes === null ? (
              <Vacio>No se pudieron cargar los mensajes.</Vacio>
            ) : mensajes === 0 ? (
              <Vacio>No hay mensajes nuevos de alumnos.</Vacio>
            ) : (
              <p className="text-sm text-body">
                {mensajes === 1
                  ? "Un alumno te escribió y todavía no lo viste."
                  : `Hay ${mensajes} mensajes de alumnos sin ver.`}
              </p>
            )}
          </Tarjeta>
        </div>
      </div>
    </main>
  );
}

function Atajo({ href, icono: Icono, etiqueta }: { href: string; icono: LucideIcon; etiqueta: string }) {
  return (
    <Link
      href={href}
      className="group flex items-center gap-2.5 rounded-lg bg-surface p-2.5 text-sm font-bold leading-tight text-ink transition-colors hover:bg-surface-high"
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-blue/15 text-blue-light transition-colors group-hover:bg-blue group-hover:text-ink">
        <Icono className="h-4 w-4" />
      </span>
      {etiqueta}
    </Link>
  );
}

function Tarjeta({
  icono: Icono,
  titulo,
  cantidad,
  verTodo,
  children,
}: {
  icono: LucideIcon;
  titulo: string;
  cantidad: number | null;
  verTodo: { href: string; etiqueta: string };
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3 rounded-lg bg-surface p-4">
      <div className="flex items-center gap-2">
        <Icono className="h-4 w-4 text-blue-light" />
        <h2 className="font-extrabold text-ink">{titulo}</h2>
        {cantidad !== null && cantidad > 0 && (
          <span className="rounded-full bg-blue px-2 py-0.5 text-xs font-bold tabular-nums text-ink">{cantidad}</span>
        )}
        <Link
          href={verTodo.href}
          className="ml-auto flex shrink-0 items-center gap-1 text-xs font-bold text-muted transition-colors hover:text-blue-light"
        >
          {verTodo.etiqueta}
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
      {children}
    </section>
  );
}

type AlumnoFila = { id: string; nombre: string; periodoFin: string | null };

function ListaAlumnos({ alumnos, detalle }: { alumnos: AlumnoFila[]; detalle: (a: AlumnoFila) => string }) {
  return (
    <>
      <ul className="flex flex-col divide-y divide-surface-high">
        {alumnos.slice(0, MAX_FILAS).map((a) => (
          <li key={a.id}>
            <Link
              href={`/admin/entrenamientos/alumnos/${a.id}`}
              className="flex items-center justify-between gap-3 py-2 text-sm hover:text-blue-light"
            >
              <span className="truncate font-bold text-ink">{a.nombre}</span>
              <span className="shrink-0 text-muted">{detalle(a)}</span>
            </Link>
          </li>
        ))}
      </ul>
      {alumnos.length > MAX_FILAS && <Mas cantidad={alumnos.length - MAX_FILAS} />}
    </>
  );
}

function Dato({ etiqueta, valor, detalle }: { etiqueta: string; valor: string; detalle?: string }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-md bg-surface-high/50 p-3">
      <dt className="text-xs text-muted">{etiqueta}</dt>
      <dd className="font-display text-2xl leading-none text-ink">{valor}</dd>
      {detalle && <dd className="text-xs text-body">{detalle}</dd>}
    </div>
  );
}

function Vacio({ children }: { children: ReactNode }) {
  return <p className="text-sm text-muted">{children}</p>;
}

function Mas({ cantidad }: { cantidad: number }) {
  return <p className="text-xs text-muted">y {cantidad} más</p>;
}
