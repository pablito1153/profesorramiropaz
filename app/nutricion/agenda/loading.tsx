export default function LoadingAgenda() {
  return (
    <main
      className="mx-auto flex w-full max-w-lg flex-1 animate-pulse flex-col gap-6 px-4 py-8 sm:py-12 lg:max-w-2xl"
      aria-label="Cargando Mis comidas"
    >
      <div className="space-y-3">
        <div className="h-3 w-32 rounded-full bg-surface-high" />
        <div className="h-11 w-40 rounded-md bg-surface-high" />
        <div className="h-5 w-full rounded-md bg-surface-high" />
      </div>
      <div className="h-12 rounded-lg bg-surface" />
      <div className="h-80 rounded-lg bg-surface" />
    </main>
  );
}
