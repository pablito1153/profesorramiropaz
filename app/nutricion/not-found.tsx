import Link from "next/link";
import { ArrowLeft, Utensils } from "lucide-react";

export default function NutricionNoEncontrada() {
  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center gap-4 px-4 py-12 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-lg bg-surface text-verde-light">
        <Utensils className="h-6 w-6" />
      </span>
      <h1 className="font-display text-3xl uppercase leading-none text-ink">No encontramos esa receta</h1>
      <p className="text-sm text-muted">Puede que todavía sea un borrador o que haya sido eliminada.</p>
      <Link
        prefetch={false}
        href="/nutricion"
        className="flex items-center gap-2 rounded-full border border-surface-high px-5 py-3 font-bold text-body transition-colors hover:border-verde-light hover:text-verde-light"
      >
        <ArrowLeft className="h-4 w-4" />
        Volver a Nutrición
      </Link>
    </main>
  );
}
