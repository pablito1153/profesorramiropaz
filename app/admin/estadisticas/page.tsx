"use client";

import { useEffect, useState } from "react";
import {
  BarChart3,
  CalendarCheck,
  Dumbbell,
  Flame,
  Loader2,
  Lock,
  Trophy,
  UserPlus,
  Users,
} from "lucide-react";
import type { Estadisticas, PuntoMensual } from "@/lib/estadisticas";
import { obtenerEstadisticasAction } from "./actions";

const PIN = process.env.NEXT_PUBLIC_ADMIN_PIN ?? "1234";

export default function AdminEstadisticasPage() {
  const [autorizado, setAutorizado] = useState(false);

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-8 sm:py-12 lg:max-w-3xl">
      {autorizado ? <Panel /> : <PuertaPin onOk={() => setAutorizado(true)} />}
    </main>
  );
}

/**
 * Candado visual del MVP: NO es seguridad real (el PIN viaja al navegador).
 * Reemplazar por Supabase Auth antes de lanzar (ver SUPABASE_SETUP.md).
 */
function PuertaPin({ onOk }: { onOk: () => void }) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState(false);

  function verificar() {
    if (pin === PIN) onOk();
    else setError(true);
  }

  return (
    <div className="mx-auto flex max-w-sm flex-col items-center gap-5 pt-16 text-center">
      <div className="glow-blue flex h-14 w-14 items-center justify-center rounded-lg bg-blue text-ink">
        <Lock className="h-6 w-6" />
      </div>
      <div>
        <h1 className="font-display text-3xl uppercase leading-none tracking-tight text-ink">
          Panel de estadísticas
        </h1>
        <p className="mt-2 text-body">Ingresá el PIN de administrador.</p>
      </div>
      <input
        type="password"
        inputMode="numeric"
        value={pin}
        onChange={(e) => {
          setPin(e.target.value);
          setError(false);
        }}
        onKeyDown={(e) => e.key === "Enter" && verificar()}
        placeholder="••••"
        className={`w-full rounded-md bg-surface px-4 py-3.5 text-center text-2xl tracking-[0.5em] text-ink outline-none transition-shadow focus:ring-2 ${
          error ? "ring-2 ring-danger" : "hover-field focus:ring-blue-light"
        }`}
      />
      {error && <p className="text-sm text-danger">PIN incorrecto.</p>}
      <button
        onClick={verificar}
        className="glow-blue w-full rounded-full bg-blue py-3.5 font-extrabold text-ink transition-transform hover:-translate-y-0.5"
      >
        Entrar
      </button>
    </div>
  );
}

function Panel() {
  const [datos, setDatos] = useState<Estadisticas | null | undefined>(undefined);

  useEffect(() => {
    obtenerEstadisticasAction().then(setDatos);
  }, []);

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-2">
        <p className="text-xs font-bold uppercase tracking-[0.08em] text-blue-light">Admin</p>
        <h1 className="font-display text-4xl uppercase leading-none tracking-tight text-ink">
          Estadísticas
        </h1>
        <p className="text-body">Un vistazo general a alumnos, antropometrías y entrenamientos.</p>
      </header>

      {datos === undefined && (
        <div className="flex items-center justify-center gap-3 rounded-lg bg-surface p-12 text-muted">
          <Loader2 className="h-5 w-5 animate-spin" />
          Cargando estadísticas…
        </div>
      )}

      {datos === null && (
        <div className="rounded-lg bg-surface p-8 text-center text-sm text-muted">
          Falta configurar Supabase para ver estadísticas reales.
        </div>
      )}

      {datos && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <StatCard
              icono={Users}
              etiqueta="Alumnos activos"
              valor={datos.alumnosActivos}
              detalle={`de ${datos.alumnosTotal} en total`}
            />
            <StatCard icono={UserPlus} etiqueta="Nuevos este mes" valor={datos.alumnosNuevosEsteMes} />
            <StatCard icono={CalendarCheck} etiqueta="Antropometrías este mes" valor={datos.antropometriasEsteMes} />
            <StatCard icono={Dumbbell} etiqueta="Entrenamientos este mes" valor={datos.entrenamientosEsteMes} />
          </div>

          {datos.turnosDisponiblesProximos > 0 && (
            <p className="text-center text-sm text-muted">
              Quedan <span className="font-bold text-blue-light">{datos.turnosDisponiblesProximos}</span>{" "}
              turnos de antropometría disponibles para reservar.
            </p>
          )}

          <BarraMensual
            titulo="Antropometrías por mes"
            icono={CalendarCheck}
            puntos={datos.antropometriasPorMes}
          />

          <BarraMensual
            titulo="Entrenamientos registrados por mes"
            icono={Dumbbell}
            puntos={datos.entrenamientosPorMes}
          />

          <section className="flex flex-col gap-3 rounded-lg bg-surface p-5">
            <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
              <Flame className="h-5 w-5 text-blue-light" />
              Constancia (últimos 30 días)
            </h2>
            {datos.rankingConstancia.length === 0 ? (
              <p className="text-sm text-muted">Todavía no hay entrenamientos registrados.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {datos.rankingConstancia.map((a, i) => (
                  <li
                    key={`${a.nombre}-${i}`}
                    className="flex items-center justify-between gap-3 rounded-md bg-surface-high px-4 py-2.5 text-sm"
                  >
                    <span className="text-ink">
                      <span className="mr-2 text-muted">#{i + 1}</span>
                      {a.nombre}
                    </span>
                    <span className="font-bold text-blue-light">
                      {a.cantidad} {a.cantidad === 1 ? "sesión" : "sesiones"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="flex flex-col gap-3 rounded-lg bg-surface p-5">
            <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
              <Trophy className="h-5 w-5 text-blue-light" />
              Ejercicios más entrenados
            </h2>
            {datos.ejerciciosTop.length === 0 ? (
              <p className="text-sm text-muted">Todavía no hay ejercicios registrados en sesiones.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {datos.ejerciciosTop.map((e, i) => (
                  <li
                    key={e.nombre}
                    className="flex items-center justify-between gap-3 rounded-md bg-surface-high px-4 py-2.5 text-sm"
                  >
                    <span className="text-ink">
                      <span className="mr-2 text-muted">#{i + 1}</span>
                      {e.nombre}
                    </span>
                    <span className="font-bold text-blue-light">{e.cantidad}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function StatCard({
  icono: Icono,
  etiqueta,
  valor,
  detalle,
}: {
  icono: typeof Users;
  etiqueta: string;
  valor: number;
  detalle?: string;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-lg bg-surface p-5">
      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-surface-high text-blue-light">
        <Icono className="h-4 w-4" />
      </span>
      <div>
        <p className="font-display text-3xl text-ink">{valor}</p>
        <p className="text-xs font-bold uppercase tracking-wide text-muted">{etiqueta}</p>
        {detalle && <p className="text-xs text-muted">{detalle}</p>}
      </div>
    </div>
  );
}

function BarraMensual({
  titulo,
  icono: Icono,
  puntos,
}: {
  titulo: string;
  icono: typeof BarChart3;
  puntos: PuntoMensual[];
}) {
  const max = Math.max(1, ...puntos.map((p) => p.cantidad));

  return (
    <section className="flex flex-col gap-4 rounded-lg bg-surface p-5">
      <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
        <Icono className="h-5 w-5 text-blue-light" />
        {titulo}
      </h2>
      <div className="flex items-end justify-between gap-2 sm:gap-3">
        {puntos.map((p) => (
          <div key={p.mes} className="flex flex-1 flex-col items-center gap-1.5">
            <span className="text-xs font-bold text-body">{p.cantidad}</span>
            <div className="flex h-24 w-full items-end">
              <div
                className="w-full rounded-t-md bg-blue transition-all"
                style={{ height: `${Math.max((p.cantidad / max) * 100, p.cantidad > 0 ? 6 : 2)}%` }}
              />
            </div>
            <span className="text-[0.65rem] font-bold uppercase tracking-wide text-muted">{p.mes}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
