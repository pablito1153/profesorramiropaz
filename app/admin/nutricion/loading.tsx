export default function LoadingAdminNutricion() {
  return (
    <main className="w-full flex-1 animate-pulse px-4 py-8 sm:py-12 lg:px-6" aria-label="Cargando administración de Nutrición">
      <div className="space-y-3"><div className="h-3 w-20 rounded-full bg-surface-high" /><div className="h-12 w-52 rounded-md bg-surface-high" /><div className="h-5 w-96 max-w-full rounded-md bg-surface-high" /></div>
      <div className="mt-8 h-12 rounded-md bg-surface-high" />
      <div className="mt-5 space-y-2">{[0, 1, 2, 3].map((item) => <div key={item} className="h-20 rounded-lg bg-surface" />)}</div>
    </main>
  );
}
