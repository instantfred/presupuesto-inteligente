import type { NextConfig } from "next";
import { resolve } from "path";

// Cabeceras de seguridad. No hay CSP completa a propósito: el App Router
// inyecta scripts inline para hidratar, así que exigiría nonces por request.
// Lo que sí se puede cerrar sin riesgo es el encuadre en iframes, que es el
// vector que importa en una app de plata (clickjacking sobre "Eliminar" o
// "Guardar"), y va por CSP y por X-Frame-Options para navegadores viejos.
const securityHeaders = [
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Si algún día se agrega foto del recibo, hay que habilitar camera aquí
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  turbopack: {
    root: resolve(__dirname),
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
