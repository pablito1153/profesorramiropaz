/** El avance en diagonales, como las del logo: una franja por cada cosa a completar, llena si ya está hecha. */
export function Franjas({ total, hechas, className = "" }: { total: number; hechas: number; className?: string }) {
  return (
    <span aria-hidden="true" className={`flex h-3 gap-1 pl-1 ${className}`}>
      {Array.from({ length: total }, (_, i) => (
        <i
          key={i}
          className={`min-w-0 flex-1 -skew-x-[20deg] rounded-[2px] transition-colors duration-300 ${i < hechas ? "bg-blue" : "bg-ink/15"}`}
        />
      ))}
    </span>
  );
}
