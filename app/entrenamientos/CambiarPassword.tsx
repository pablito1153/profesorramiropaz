"use client";

import { useActionState, useState } from "react";
import { AlertCircle, CheckCircle2, KeyRound, Loader2 } from "lucide-react";
import { PasswordInput } from "@/components/PasswordInput";
import { cambiarPassword, type CambiarPasswordState } from "./actions";

export function CambiarPassword({ abiertoPorDefecto = false }: { abiertoPorDefecto?: boolean }) {
  const [abierto, setAbierto] = useState(abiertoPorDefecto);
  const [state, action, pending] = useActionState<CambiarPasswordState, FormData>(
    cambiarPassword,
    undefined,
  );

  if (state?.ok === true) {
    return (
      <div className="flex items-center gap-3 rounded-lg bg-surface p-4 text-sm text-ink">
        <CheckCircle2 className="h-5 w-5 shrink-0 text-blue-light" />
        Listo, ya podés usar tu contraseña nueva la próxima vez que entres.
      </div>
    );
  }

  if (!abierto) {
    return (
      <button
        onClick={() => setAbierto(true)}
        className="flex items-center justify-center gap-1.5 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:text-blue-light"
      >
        <KeyRound className="h-3.5 w-3.5" />
        Cambiar contraseña
      </button>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-3 rounded-lg bg-surface p-5">
      <h2 className="flex items-center gap-2 font-bold text-ink">
        <KeyRound className="h-4 w-4 text-blue-light" />
        Elegí tu contraseña
      </h2>

      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-bold uppercase tracking-wide text-muted">
          Contraseña nueva
        </span>
        <PasswordInput
          name="password"
          minLength={8}
          autoComplete="new-password"
          className="hover-field rounded-md bg-surface-high px-4 py-3 text-base text-ink outline-none transition-shadow focus:ring-2 focus:ring-blue-light"
        />
        <span className="text-xs text-muted">Mínimo 8 caracteres, con al menos una letra y un número.</span>
      </label>

      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-bold uppercase tracking-wide text-muted">Repetila</span>
        <PasswordInput
          name="confirmar"
          minLength={8}
          autoComplete="new-password"
          className="hover-field rounded-md bg-surface-high px-4 py-3 text-base text-ink outline-none transition-shadow focus:ring-2 focus:ring-blue-light"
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
        className="flex items-center justify-center gap-2 rounded-full bg-blue py-3 font-extrabold text-ink transition-[transform,box-shadow,opacity] duration-200 disabled:cursor-not-allowed disabled:opacity-70 enabled:glow-blue enabled:hover:-translate-y-0.5 enabled:active:translate-y-0 enabled:active:scale-[0.98]"
      >
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
        Guardar contraseña
      </button>
    </form>
  );
}
