import Link from "next/link";
import { BarChart3, CalendarDays, DollarSign, Dumbbell, Salad, Shield } from "lucide-react";

export default function AdminHome() {
  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center gap-10 px-4 py-8 sm:py-12 lg:max-w-4xl lg:flex-row lg:items-center lg:gap-20">
      <header className="flex flex-col gap-3 text-center lg:flex-1 lg:text-left">
        <p className="text-xs font-bold uppercase tracking-[0.08em] text-blue-light">Admin</p>
        <h1 className="font-display text-4xl uppercase leading-[0.95] tracking-tight text-ink sm:text-5xl lg:text-6xl">
          Panel del profesor
        </h1>
        <p className="text-body lg:max-w-sm lg:text-lg">
          Gestioná los turnos de antropometría y las cuentas de tus alumnos, todo desde acá.
        </p>
      </header>

      <div className="flex flex-col gap-4 lg:flex-1 lg:max-w-md">
        <p className="text-center text-body lg:text-left">¿Qué panel querés abrir?</p>
        <Link
          href="/admin/entrenamientos"
          className="glow-blue flex items-center gap-4 rounded-lg bg-blue p-5 transition-transform hover:-translate-y-0.5"
        >
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-ink/10 text-ink">
            <Dumbbell className="h-6 w-6" />
          </span>
          <span className="flex flex-col text-left">
            <span className="text-lg font-extrabold text-ink">Entrenamientos</span>
            <span className="text-sm text-ink/70">
              Cargá rutinas y seguí la progresión de tus alumnos.
            </span>
          </span>
        </Link>

        <Link
          href="/admin/turnos"
          className="glow-blue flex items-center gap-4 rounded-lg bg-blue p-5 transition-transform hover:-translate-y-0.5"
        >
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-ink/10 text-ink">
            <CalendarDays className="h-6 w-6" />
          </span>
          <span className="flex flex-col text-left">
            <span className="text-lg font-extrabold text-ink">Antropometrías</span>
            <span className="text-sm text-ink/70">
              Días de atención, turnos reservados e historial.
            </span>
          </span>
        </Link>

        <Link
          href="/admin/nutricion"
          className="flex items-center gap-4 rounded-lg border border-surface-high bg-transparent p-5 transition-colors hover:border-blue-light"
        >
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-surface-high text-blue-light">
            <Salad className="h-6 w-6" />
          </span>
          <span className="flex flex-col text-left">
            <span className="text-lg font-extrabold text-ink">Nutrición</span>
            <span className="text-sm text-muted">Recetas e ideas de comidas para tus alumnos.</span>
          </span>
        </Link>

        <Link
          href="/admin/estadisticas"
          className="flex items-center gap-4 rounded-lg border border-surface-high bg-transparent p-5 transition-colors hover:border-blue-light"
        >
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-surface-high text-blue-light">
            <BarChart3 className="h-6 w-6" />
          </span>
          <span className="flex flex-col text-left">
            <span className="text-lg font-extrabold text-ink">Estadísticas</span>
            <span className="text-sm text-muted">
              Alumnos activos, antropometrías y entrenamientos por mes.
            </span>
          </span>
        </Link>

        <Link
          href="/admin/finanzas"
          className="flex items-center gap-4 rounded-lg border border-surface-high bg-transparent p-5 transition-colors hover:border-blue-light"
        >
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-surface-high text-blue-light">
            <DollarSign className="h-6 w-6" />
          </span>
          <span className="flex flex-col text-left">
            <span className="text-lg font-extrabold text-ink">Finanzas</span>
            <span className="text-sm text-muted">Ingresos, mensualidades y antropometrías del mes.</span>
          </span>
        </Link>

        <Link
          href="/admin/entrenamientos/admins"
          className="flex items-center gap-4 rounded-lg border border-surface-high bg-transparent p-5 transition-colors hover:border-blue-light"
        >
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-surface-high text-blue-light">
            <Shield className="h-6 w-6" />
          </span>
          <span className="flex flex-col text-left">
            <span className="text-lg font-extrabold text-ink">Administradores</span>
            <span className="text-sm text-muted">Quién puede entrar al panel.</span>
          </span>
        </Link>
      </div>
    </main>
  );
}
