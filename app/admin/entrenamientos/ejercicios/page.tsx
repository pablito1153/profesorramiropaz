"use client";

import { useState } from "react";
import { Lock } from "lucide-react";
import { GestionEjercicios } from "./GestionEjercicios";

const PIN = process.env.NEXT_PUBLIC_ADMIN_PIN ?? "1234";

export default function AdminEjerciciosPage() {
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
          Base de ejercicios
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
          Base de ejercicios
        </h1>
        <p className="text-body">
          Creá ejercicios y cargales fotos, videos o gifs de referencia — el alumno los va a ver
          desde su panel de entrenamientos.
        </p>
      </header>

      <GestionEjercicios />
    </div>
  );
}
