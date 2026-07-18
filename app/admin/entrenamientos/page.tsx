"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { AlertCircle, CheckCircle2, Copy, Dumbbell, Loader2, Lock, UserPlus } from "lucide-react";
import { crearAlumnoAction, type CrearAlumnoState } from "./actions";
import { CargarRutina } from "./CargarRutina";

const PIN = process.env.NEXT_PUBLIC_ADMIN_PIN ?? "1234";

export default function AdminEntrenamientosPage() {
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
          Panel de entrenamientos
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
  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-2">
        <p className="text-xs font-bold uppercase tracking-[0.08em] text-blue-light">Admin</p>
        <h1 className="font-display text-4xl uppercase leading-none tracking-tight text-ink">
          Entrenamientos
        </h1>
        <p className="text-body">Dale de alta a un alumno para que pueda entrar a la web.</p>
      </header>

      <Link
        href="/admin/entrenamientos/ejercicios"
        className="flex items-center gap-4 rounded-lg border border-surface-high bg-transparent p-5 transition-colors hover:border-blue-light"
      >
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-surface-high text-blue-light">
          <Dumbbell className="h-6 w-6" />
        </span>
        <span className="flex flex-col text-left">
          <span className="text-lg font-extrabold text-ink">Base de ejercicios</span>
          <span className="text-sm text-muted">
            Creá ejercicios y cargales fotos o videos de referencia.
          </span>
        </span>
      </Link>

      <NuevoAlumno />

      <CargarRutina />
    </div>
  );
}

function NuevoAlumno() {
  const [state, action, pending] = useActionState<CrearAlumnoState, FormData>(
    crearAlumnoAction,
    undefined,
  );
  const [copiado, setCopiado] = useState(false);

  async function copiar(texto: string) {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 1500);
    } catch {
      // Sin permiso de portapapeles: no pasa nada, la contraseña sigue visible.
    }
  }

  return (
    <section className="flex flex-col gap-4 rounded-lg bg-surface p-5">
      <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
        <UserPlus className="h-5 w-5 text-blue-light" />
        Nuevo alumno
      </h2>

      <form action={action} className="flex flex-col gap-3">
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-bold uppercase tracking-wide text-muted">Nombre</span>
          <input
            type="text"
            name="nombre"
            placeholder="Nombre y apellido"
            required
            className="hover-field rounded-md bg-surface-high px-4 py-3 text-base text-ink outline-none transition-shadow placeholder:text-muted focus:ring-2 focus:ring-blue-light"
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-bold uppercase tracking-wide text-muted">Email</span>
          <input
            type="email"
            name="email"
            placeholder="alumno@email.com"
            required
            className="hover-field rounded-md bg-surface-high px-4 py-3 text-base text-ink outline-none transition-shadow placeholder:text-muted focus:ring-2 focus:ring-blue-light"
          />
        </label>

        {state?.ok === false && (
          <div className="flex items-center gap-3 rounded-lg bg-surface-high p-4 text-sm text-danger">
            <AlertCircle className="h-5 w-5 shrink-0" />
            {state.error}
          </div>
        )}

        <button
          type="submit"
          disabled={pending}
          className="flex items-center justify-center gap-2 rounded-full bg-blue py-3.5 font-extrabold text-ink transition-all disabled:cursor-not-allowed disabled:opacity-70 enabled:glow-blue enabled:hover:-translate-y-0.5"
        >
          {pending ? <Loader2 className="h-5 w-5 animate-spin" /> : <UserPlus className="h-5 w-5" />}
          Crear acceso
        </button>
      </form>

      {state?.ok === true && (
        <div className="flex flex-col gap-3 rounded-lg bg-surface-high p-4">
          <div className="flex items-center gap-2 text-ink">
            <CheckCircle2 className="h-5 w-5 text-blue-light" />
            <span className="font-bold">Cuenta creada para {state.nombre}</span>
          </div>
          <p className="text-sm text-muted">
            Le mandamos las credenciales por mail. Si no le llega, pasáselas vos:
          </p>
          <div className="flex flex-col gap-2 rounded-md bg-surface p-3 text-sm">
            <span className="text-ink">
              <span className="text-muted">Email:</span> {state.email}
            </span>
            <span className="text-ink">
              <span className="text-muted">Contraseña:</span>{" "}
              <span className="font-bold tracking-wide">{state.password}</span>
            </span>
          </div>
          <button
            type="button"
            onClick={() => copiar(`Email: ${state.email}\nContraseña: ${state.password}`)}
            className="flex items-center justify-center gap-2 rounded-full border border-blue-light bg-transparent py-2.5 text-sm font-bold text-ink transition-colors hover:bg-blue"
          >
            <Copy className="h-4 w-4" />
            {copiado ? "Copiado" : "Copiar credenciales"}
          </button>
        </div>
      )}
    </section>
  );
}
