import type { NextConfig } from "next";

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
  experimental: {
    serverActions: {
      // Fotos/videos de ejercicios ya llegan comprimidos del cliente (WebP /
      // MP4), pero necesitan más que el 1MB por default para no cortarse.
      bodySizeLimit: "25mb",
    },
  },
};

export default nextConfig;