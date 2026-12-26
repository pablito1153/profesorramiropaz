import { networkInterfaces } from "node:os";
import type { NextConfig } from "next";

const esDesarrollo = process.env.NODE_ENV === "development";
const supabaseConfigurado = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseUrl = new URL(supabaseConfigurado ?? "https://jaeicjmzcuqnrpggxncd.supabase.co");
const supabaseWsOrigin = `${supabaseUrl.protocol === "http:" ? "ws" : "wss"}://${supabaseUrl.host}`;

/**
 * Content Security Policy aplicada a todas las rutas. Framer Motion y los
 * estilos inline de Next todavía requieren 'unsafe-inline'; aun así, hacerla
 * cumplir bloquea orígenes inesperados, iframes, objetos y formularios.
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
  `img-src 'self' data: blob: ${supabaseUrl.origin} https://img.youtube.com`,
  // Videos y audios de la conversación: links firmados de Storage, y blob: para
  // escucharlos o verlos antes de mandar. Sin esto caían en default-src y no sonaban.
  `media-src 'self' blob: ${supabaseUrl.origin}`,
  "font-src 'self'",
  `connect-src 'self' ${supabaseUrl.origin} ${supabaseWsOrigin} https://va.vercel-scripts.com`,
  "frame-src https://www.youtube-nocookie.com",
  // Clickjacking: nadie puede meter el panel de admin en un iframe.
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const nextConfig: NextConfig = {
  // Para probar desde el celular con la IP de la compu: sin esto Next le bloquea el
  // código y la página se ve pero no responde. Se toma sola porque la IP cambia.
  allowedDevOrigins: esDesarrollo
    ? Object.values(networkInterfaces()).flatMap((red) => (red ?? []).filter((d) => d.family === "IPv4" && !d.internal).map((d) => d.address))
    : [],
  // Exportar rutinas a PDF: se cargan en el servidor sin bundlear...
  serverExternalPackages: ["@react-pdf/renderer", "sharp"],
  // ...y las fuentes y el logo se leen del disco, así que tienen que viajar con la función.
  outputFileTracingIncludes: {
    "/api/admin/exportar-rutina": ["./lib/exportar-rutina/fuentes/**/*", "./lib/exportar-rutina/assets/**/*"],
  },
  images: {
    // Las imágenes de recetas y suplementos tienen links firmados estables por
    // 20 días (lib/firma-imagenes.ts): Vercel guarda la versión procesada ese
    // tiempo en vez de la hora que indica Supabase, y no la vuelve a procesar.
    minimumCacheTTL: 60 * 60 * 24 * 20,
    remotePatterns: [
      // Fotos de ejercicios y resultados de antropometría (Supabase Storage).
      {
        protocol: supabaseUrl.protocol === "http:" ? "http" : "https",
        hostname: supabaseUrl.hostname,
        port: supabaseUrl.port,
        pathname: "/storage/v1/object/**",
      },
      // Thumbnails de video de ejemplo.
      { protocol: "https", hostname: "img.youtube.com" },
    ],
  },
  async redirects() {
    return [
      // El objetivo "Bajar de peso" pasó a "Descenso de peso" (slug incluido,
      // ver supabase/migrations/20260924130000_slug_objetivo_descenso_de_peso.sql).
      // Los links viejos que ya circulan siguen llegando.
      {
        source: "/nutricion/objetivos/bajar-de-peso",
        destination: "/nutricion/objetivos/descenso-de-peso",
        permanent: true,
      },
      // El turnero público de antropometrías se dio de baja (2026-12-04): los
      // turnos los carga Rami. Los links viejos que circulan llevan al inicio.
      { source: "/antropometria", destination: "/", permanent: false },
      { source: "/turnos", destination: "/", permanent: false },
      { source: "/turnos/:path*", destination: "/", permanent: false },
    ];
  },
  async headers() {
    return [
      {
        // Los modelos 3D de las portadas: pesan y no cambian nunca bajo el mismo `?v=` (components/ritmo/*-escena.ts).
        source: "/:modelo(personaje|bowl)/:archivo(modelo.glb|color.webp|normal.webp|rugosidad.webp)",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // El micrófono, sólo para la propia app: los audios de la conversación.
          { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=(), interest-cohort=()" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
        ],
      },
    ];
  },
  experimental: {
    // El caché entre compilaciones reutilizaba un globals.css viejo: el sitio
    // salía publicado sin los estilos nuevos (2026-12-21). Compila de cero.
    turbopackFileSystemCacheForBuild: false,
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
