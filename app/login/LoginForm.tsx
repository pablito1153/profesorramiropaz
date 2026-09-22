"use client";

import Link from "next/link";
import { useActionState, useLayoutEffect, useState } from "react";
import { AlertCircle, LogIn, Loader2 } from "lucide-react";
import { PasswordInput } from "@/components/PasswordInput";
import { login, type LoginState } from "./actions";

export function LoginForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(login, undefined);
  const [envioIniciado, setEnvioIniciado] = useState(false);

  useLayoutEffect(() => {
    return () => setEnvioIniciado(false);
  }, []);

  return (
    <form
      action={action}
      className="flex flex-col gap-4"
      onSubmit={() => setEnvioIniciado(true)}
      onChange={() => setEnvioIniciado(false)}
    >
      <input type="hidden" name="next" value={next ?? ""} />

      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-bold uppercase tracking-wide text-muted">Email</span>
        <input
          type="email"
          name="email"
          placeholder="tu@email.com"
          autoComplete="email"
          required
          className="hover-field rounded-md bg-surface-high px-4 py-3.5 text-base text-ink outline-none transition-shadow placeholder:text-muted focus:ring-2 focus:ring-blue-light"
        />
      </label>

      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-bold uppercase tracking-wide text-muted">Contraseña</span>
        <PasswordInput
          name="password"
          placeholder="••••••••"
          autoComplete="current-password"
          className="hover-field rounded-md bg-surface-high px-4 py-3.5 text-base text-ink outline-none transition-shadow placeholder:text-muted focus:ring-2 focus:ring-blue-light"
        />
      </label>

      <Link
        href="/login/olvide-password"
        className="self-end text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:text-blue-light"
      >
        ¿Olvidaste tu contraseña?
      </Link>

      {envioIniciado && state?.error && (
        <div className="flex items-center gap-3 rounded-lg bg-surface p-4 text-sm text-danger">
          <AlertCircle className="h-5 w-5 shrink-0" />
          {state.error}
        </div>
      )}

      <button
        type="submit"
        disabled={pending}
        className="flex items-center justify-center gap-2 rounded-full bg-blue py-4 text-lg font-extrabold text-ink transition-[transform,box-shadow,opacity] duration-200 disabled:cursor-not-allowed disabled:opacity-70 enabled:glow-blue enabled:hover:-translate-y-0.5 enabled:active:translate-y-0 enabled:active:scale-[0.98]"
      >
        {pending ? <Loader2 className="h-5 w-5 animate-spin" /> : <LogIn className="h-5 w-5" />}
        Entrar
      </button>
    </form>
  );
}
