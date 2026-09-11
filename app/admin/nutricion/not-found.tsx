import Link from "next/link";

export default function RecetaAdminNoEncontrada() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 px-4 py-12 text-center">
      <h1 className="font-display text-3xl uppercase leading-none text-ink">La receta no existe</h1>
      <p className="text-sm text-muted">Puede que otro administrador la haya eliminado.</p>
      <Link href="/admin/nutricion" className="rounded-full border border-surface-high px-5 py-3 font-bold text-body transition-colors hover:border-blue-light hover:text-blue-light">Volver a Nutrición</Link>
    </main>
  );
}
