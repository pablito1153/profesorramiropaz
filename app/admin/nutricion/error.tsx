"use client";

import { AlertTriangle, RefreshCw } from "lucide-react";

export default function ErrorAdminNutricion({ unstable_retry }: { unstable_retry: () => void }) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 px-4 py-12 text-center">
      <AlertTriangle className="h-8 w-8 text-danger" />
      <h1 className="font-display text-3xl uppercase leading-none text-ink">No pudimos cargar las recetas</h1>
      <p className="text-sm text-muted">La biblioteca no sufrió cambios. Volvé a intentar.</p>
      <button type="button" onClick={unstable_retry} className="glow-blue flex min-h-11 items-center gap-2 rounded-full bg-blue px-5 font-bold text-ink"><RefreshCw className="h-4 w-4" />Reintentar</button>
    </main>
  );
}
