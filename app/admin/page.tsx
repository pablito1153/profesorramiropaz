import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { ArrowRight, CalendarDays, Inbox, Lightbulb, Salad, UserPlus, Users, Wallet } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { getAdminActual } from "@/lib/admin-auth";
import { listarAlumnos } from "@/lib/rutina-admin";
import { getTurnosAdmin, fechaLegible } from "@/lib/turnos";
import { obtenerResumenFinanciero } from "@/lib/finanzas";
import { contarSugerenciasPendientes } from "@/lib/nutricion-sugerencias";
import { contarMensajesNuevos } from "@/lib/mensajes-alumnos-datos";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { fechaCorta, fechaISO, hoyArgentina } from "@/lib/fecha";
import { formatearPesos } from "@/lib/formato";
import { EncabezadoAdmin } from "@/components/admin/EncabezadoAdmin";

/** Cuántos días hacia adelante se miran los turnos reservados. */
const DIAS_TURNOS = 7;
/** Tope de filas por tarjeta: el resto se ve en la sección. */
const MAX_FILAS = 6;

/**
 * Inicio del panel: lo que hay para hacer hoy, en vez de un menú de
 * secciones (el menú ya está en la navegación). Cada tarjeta lleva directo a
 * la pantalla donde se resuelve, ya filtrada cuando se puede.
 */
export default async function AdminInicio() {
  const admin = await getAdminActual();
  if (!admin) redirect("/admin/login");

  const hoy = hoyArgentina();
  const hoyISO = fechaISO(hoy);
  const limite = new Date(hoy);
  limite.setDate(limite.getDate() + DIAS_TURNOS);
  const limiteISO = fechaISO(limite);

  // Cada consulta falla por su cuenta: si una se cae, esa tarjeta avisa y las demás se ven igual.
  const [alumnos, turnos, finanzas, sugerencias, mensajes] = await Promise.all([
    listarAlumnos().catch(() => null),
    (supabaseAdmin ? getTurnosAdmin(supabaseAdmin) : Promise.resolve([])).catch(() => null),
    obtenerResumenFinanciero(admin.id, hoy.getFullYear(), hoy.getMonth() + 1).catch(() => null),
    contarSugerenciasPendientes().catch(() => null),
    contarMensajesNuevos().catch(() => null),
  ]);

  // Mismo criterio que los filtros de Alumnos: cuentas dadas de alta y sin las de prueba.
  const reales = (alumnos ?? []).filter((a) => a.activo && !a.esPrueba);
  const porVencimiento = (a: { periodoFin: string | null }, b: { periodoFin: string | null }) =>
    (a.periodoFin ?? "").localeCompare(b.periodoFin ?? "");
  const vencenPronto = reales.filter((a) => a.estadoPeriodo === "proximo").sort(porVencimiento);
  const vencidos = reales.filter((a) => a.estadoPeriodo === "vencido").sort(porVencimiento).reverse();
  const sinPeriodo = reales.filter((a) => a.estadoPeriodo === "sin-periodo");

  const proximosTurnos = (turnos ?? []).filter(
    (t) => t.estado === "reservado" && t.fecha >= hoyISO && t.fecha <= limiteISO,
  );

  const resumen = finanzas?.ok ? finanzas.data : null;

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-8 sm:py-12 lg:max-w-6xl">
      <div className="flex flex-col gap-8">
        <EncabezadoAdmin
          titulo="Inicio"
          descripcion={`Hola, ${admin.nombre.split(" ")[0]}. Esto es lo que hay para mirar hoy.`}
        />

        <section aria-label="Accesos rápidos" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Atajo href="/admin/entrenamientos/alumnos#nuevo-alumno" icono={UserPlus} etiqueta="Nuevo alumno" />
          <Atajo href="/admin/finanzas/registrar" icono={Wallet} etiqueta="Registrar ingreso" />
          <Atajo href="/admin/turnos" icono={CalendarDays} etiqueta="Cargar turnos" />
          <Atajo href="/admin/nutricion/nueva" icono={Salad} etiqueta="Nueva receta" />
        </section>

        <div className="grid gap-4 lg:grid-cols-2">
          <Tarjeta
            icono={Users}
            titulo="Vencen pronto"
            cantidad={alumnos ? vencenPronto.length : null}
            verTodo={{ href: "/admin/entrenamientos/alumnos?filtro=proximo", etiqueta: "Ver todos" }}
          >
            {alumnos === null ? (
              <Vacio>No se pudieron cargar los alumnos.</Vacio>
            ) : vencenPronto.length === 0 ? (
              <Vacio>Nadie vence en los próximos 7 días.</Vacio>
            ) : (
              <ListaAlumnos alumnos={vencenPronto} detalle={(a) => `Vence ${fechaCorta(a.periodoFin!)}`} />
            )}
          </Tarjeta>

          <Tarjeta
            icono={Users}
            titulo="Vencidos"
            cantidad={alumnos ? vencidos.length : null}
            verTodo={{ href: "/admin/entrenamientos/alumnos?filtro=vencido", etiqueta: "Ver todos" }}
          >
            {alumnos === null ? (
              <Vacio>No se pudieron cargar los alumnos.</Vacio>
            ) : vencidos.length === 0 ? (
              <Vacio>No hay alumnos con el período vencido.</Vacio>
            ) : (
              <ListaAlumnos alumnos={vencidos} detalle={(a) => `Venció ${fechaCorta(a.periodoFin!)}`} />
            )}
            {sinPeriodo.length > 0 && (
              <Link
                href="/admin/entrenamientos/alumnos?filtro=sin-periodo"
                className="text-sm font-bold text-blue-light hover:underline"
              >
                {sinPeriodo.length === 1 ? "1 alumno sin período cargado" : `${sinPeriodo.length} alumnos sin período cargado`}
              </Link>
            )}
          </Tarjeta>

          <Tarjeta
            icono={CalendarDays}
            titulo="Próximos turnos"
            cantidad={turnos ? proximosTurnos.length : null}
            verTodo={{ href: "/admin/turnos", etiqueta: "Ver turnos" }}
          >
            {turnos === null ? (
              <Vacio>No se pudieron cargar los turnos.</Vacio>
            ) : proximosTurnos.length === 0 ? (
              <Vacio>No hay turnos reservados en los próximos {DIAS_TURNOS} días.</Vacio>
            ) : (
              <ul className="flex flex-col divide-y divide-surface-high">
                {proximosTurnos.slice(0, MAX_FILAS).map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <span className="truncate font-bold text-ink">{t.cliente?.nombre ?? "Sin datos"}</span>
                    <span className="shrink-0 text-muted">
                      {t.fecha === hoyISO ? "Hoy" : fechaLegible(t.fecha)} · {t.hora}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {proximosTurnos.length > MAX_FILAS && <Mas cantidad={proximosTurnos.length - MAX_FILAS} />}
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
      className="flex items-center gap-2.5 rounded-lg border border-surface-high bg-surface px-3 py-3 text-sm font-bold text-ink transition-colors hover:border-blue-light"
    >
      <Icono className="h-4 w-4 shrink-0 text-blue-light" />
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
    <section className="flex flex-col gap-3 rounded-lg bg-surface p-5">
      <div className="flex items-center gap-2">
        <Icono className="h-4 w-4 text-blue-light" />
        <h2 className="font-extrabold text-ink">{titulo}</h2>
        {cantidad !== null && cantidad > 0 && (
          <span className="rounded-full bg-blue/15 px-2 py-0.5 text-xs font-bold text-blue-light">{cantidad}</span>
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
