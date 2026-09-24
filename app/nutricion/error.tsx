"use client";

import { AlertTriangle, RefreshCw } from "lucide-react";

export default function ErrorNutricion({ unstable_retry }: { unstable_retry: () => void }) {
  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center gap-4 px-4 py-12 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-lg bg-surface text-danger">
        <AlertTriangle className="h-6 w-6" />
      </span>
      <h1 className="font-display text-3xl uppercase leading-none text-ink">No pudimos cargar Nutrición</h1>
      <p className="text-sm text-muted">Revisá tu conexión y volvé a intentar.</p>
      <button
        type="button"
        onClick={unstable_retry}
        className="glow-verde flex items-center gap-2 rounded-full bg-verde px-5 py-3 font-bold text-ink transition-transform hover:-translate-y-0.5"
      >
        <RefreshCw className="h-4 w-4" />
        Reintentar
      </button>
    </main>
  );
}
