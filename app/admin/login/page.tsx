import { Lock } from "lucide-react";
import { LoginForm } from "./LoginForm";

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-8 px-4 py-8 sm:py-12 lg:max-w-3xl lg:flex-row lg:items-center lg:gap-16">
      <header className="flex flex-col items-center gap-3 text-center lg:flex-1 lg:items-start lg:text-left">
        <span className="glow-blue flex h-14 w-14 items-center justify-center rounded-lg bg-blue text-ink">
          <Lock className="h-6 w-6" />
        </span>
        <p className="text-xs font-bold uppercase tracking-[0.08em] text-blue-light">Admin</p>
        <h1 className="font-display text-4xl uppercase leading-[0.95] tracking-tight text-ink sm:text-5xl lg:text-6xl">
          Ingresá
        </h1>
        <p className="text-body lg:max-w-sm lg:text-lg">Panel del profesor. Entrá con tu cuenta de administrador.</p>
      </header>

      <div className="flex w-full flex-col gap-4 lg:flex-1 lg:max-w-sm">
        <LoginForm next={next} />
      </div>
    </main>
  );
}
