"use client";

import { useState } from "react";
import { AlertCircle, X } from "lucide-react";

export function ErrorBanner({ mensaje }: { mensaje: string }) {
  const [visible, setVisible] = useState(true);
  if (!visible) return null;

  return (
    <div className="flex items-center gap-3 rounded-lg bg-surface p-4 text-sm text-danger">
      <AlertCircle className="h-5 w-5 shrink-0" />
      <p className="flex-1">{mensaje}</p>
      <button
        type="button"
        onClick={() => setVisible(false)}
        aria-label="Cerrar"
        className="shrink-0 text-muted transition-colors hover:text-ink"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
