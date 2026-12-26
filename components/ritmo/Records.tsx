import { Trophy } from "lucide-react";

/** Los récords del día, uno por renglón. */
export function Records({ nombres }: { nombres: string[] }) {
  if (nombres.length === 0) return null;
  return (
    <ul className="flex flex-col gap-1.5">
      {nombres.map((nombre) => (
        <li key={nombre} className="flex items-start gap-2 text-base font-semibold text-ink">
          <Trophy className="mt-0.5 h-5 w-5 shrink-0 text-ambar-light" />
          Récord en {nombre}
        </li>
      ))}
    </ul>
  );
}
