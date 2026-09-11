import Image from "next/image";
import { Utensils } from "lucide-react";

export function ImagenReceta({
  src,
  alt,
  sizes,
  priority = false,
  className = "",
}: {
  src: string | null;
  alt: string;
  sizes: string;
  priority?: boolean;
  className?: string;
}) {
  return (
    <div className={`relative overflow-hidden bg-surface-high ${className}`}>
      {src ? (
        <Image
          src={src}
          alt={alt}
          fill
          sizes={sizes}
          priority={priority}
          className="object-cover"
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center" aria-label="Receta sin imagen">
          <Utensils className="h-8 w-8 text-muted/60" />
        </div>
      )}
    </div>
  );
}
