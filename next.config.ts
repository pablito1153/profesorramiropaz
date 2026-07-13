import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Hay un package-lock.json suelto en el home del usuario; sin esto
  // Turbopack infiere mal el workspace root y el dev server se cae.
  turbopack: {
    root: __dirname,
  },
};

export default nextConfig;
