import type { NextConfig } from "next";

const esDesarrollo = process.env.NODE_ENV === "development";

/**
 * Content Security Policy. Va en modo Report-Only por ahora: framer-motion y
 * los estilos inline de Next necesitan 'unsafe-inline', y hasta no ver la
 * consola limpia en producción no conviene pasarla a enforcing (cambiar la
 * clave del header a "Content-Security-Policy" a secas cuando se confirme).
 *
 * Los orígenes externos son los que la app realmente usa: Supabase (base,
 * storage y realtime), los thumbnails de YouTube, los embeds de video y el
 * script de Vercel Analytics.
 */
const csp = [
  "default-src 'self'",
  // 'unsafe-eval' sólo en dev: Turbopack lo necesita para el hot reload.
  `script-src 'self' 'unsafe-inline' https://va.vercel-scripts.com${esDesarrollo ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  // blob: y data: son para las previews de imagen que arma el canvas antes de subir (ver lib/media-client.ts).
  "img-src 'self' data: blob: https://*.supabase.co https://img.youtube.com",
  "font-src 'self'",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://va.vercel-scripts.com",
  "frame-src https://www.youtube-nocookie.com",
  // Clickjacking: nadie puede meter el panel de admin en un iframe.
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const nextConfig: NextConfig = {
  allowedDevOrigins: ["192.168.1.71"],
  images: {
    remotePatterns: [
      // Fotos de ejercicios y resultados de antropometría (Supabase Storage).
      { protocol: "https", hostname: "*.supabase.co", pathname: "/storage/v1/object/**" },
      // Thumbnails de video de ejemplo.
      { protocol: "https", hostname: "img.youtube.com" },
    ],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy-Report-Only", value: csp },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), interest-cohort=()" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
        ],
      },
    ];
  },
  experimental: {
    serverActions: {
      // El límite es global (no se puede acotar por action), así que también
      // aplica a las actions públicas del turnero: cuanto más bajo, menos
      // cuesta un pedido basura. 3mb alcanza de sobra — las fotos de
      // ejercicios se comprimen a WebP en el navegador antes de subir
      // (~100-300 KB, ver lib/media-client.ts) y no hay upload de video: los
      // videos son links de YouTube. El otro upload son los PDF de
      // antropometría, muy por debajo de esa marca.
      bodySizeLimit: "3mb",
    },
  },
};

export default nextConfig;
