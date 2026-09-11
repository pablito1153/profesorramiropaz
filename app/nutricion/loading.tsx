export default function LoadingNutricion() {
  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 animate-pulse flex-col gap-8 px-4 py-8 sm:py-12 lg:max-w-2xl" aria-label="Cargando Nutrición">
      <div className="space-y-3">
        <div className="h-3 w-28 rounded-full bg-surface-high" />
        <div className="h-11 w-52 rounded-md bg-surface-high" />
        <div className="h-5 w-full rounded-md bg-surface-high" />
      </div>
      <div className="h-14 rounded-lg bg-surface" />
      <div className="grid grid-cols-2 gap-3">
        {[0, 1, 2, 3].map((item) => <div key={item} className="h-40 rounded-lg bg-surface" />)}
      </div>
    </main>
  );
}
