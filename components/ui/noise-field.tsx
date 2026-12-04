/**
 * Fondo de manchas de color desenfocadas que se mueven despacio, con una
 * textura de grano encima. Los estilos viven en app/globals.css
 * (`.fb-noise-field…`). El zoom va por la propiedad `scale` y no por
 * `transform`: la animación ya usa `transform` y lo pisaría.
 */
export interface NoiseFieldProps {
  color?: string;
  background?: string;
  opacity?: number;
  scale?: number;
  speed?: number;
  animated?: boolean;
  className?: string;
}

export function NoiseField({
  color = "#8f73ff",
  background = "#0b0b0f",
  opacity = 0.3,
  scale = 1,
  speed = 6,
  animated = true,
  className = "",
}: NoiseFieldProps) {
  const animada = animated ? "fb-noise-field--animated" : "";

  return (
    <div className={`fb-noise-field ${animada} ${className}`} style={{ background }} aria-hidden="true">
      <div
        className="fb-noise-field__blob fb-noise-field__blob--one"
        style={{ background: color, opacity, scale: String(scale), animationDuration: `${speed}s` }}
      />
      <div
        className="fb-noise-field__blob fb-noise-field__blob--two"
        style={{
          background: color,
          opacity: opacity * 0.7,
          scale: String(scale * 0.8),
          animationDuration: `${speed * 1.2}s`,
        }}
      />
      <div
        className="fb-noise-field__texture"
        style={{ opacity: opacity * 0.5, animationDuration: `${speed * 0.85}s` }}
      />
    </div>
  );
}

export default NoiseField;
