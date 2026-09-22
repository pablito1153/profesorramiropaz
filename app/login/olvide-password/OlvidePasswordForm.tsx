"use client";

import { useActionState } from "react";
import { AlertCircle, CheckCircle2, Loader2, Send } from "lucide-react";
import { pedirRecuperacion, type OlvidePasswordState } from "./actions";

export function OlvidePasswordForm() {
  const [state, action, pending] = useActionState<OlvidePasswordState, FormData>(
    pedirRecuperacion,
    undefined,
  );

  if (state?.ok === true) {
    return (
      <div className="flex items-center gap-3 rounded-lg bg-surface p-4 text-sm text-ink">
        <CheckCircle2 className="h-5 w-5 shrink-0 text-blue-light" />
        Si ese mail tiene una cuenta, te mandamos un link para elegir una contraseña nueva.
        Revisá tu casilla (y spam).
      </div>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-4">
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

      {state?.ok === false && (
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
        {pending ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}
        Mandarme el link
      </button>
    </form>
  );
}
