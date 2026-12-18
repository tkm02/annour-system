import { entetesSecurite } from "./lib/entetes-securite.mjs"

/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  // Pastille « N » de développement masquée : elle recouvrait le contenu des écrans (guide des écrans métier, § 14).
  // Les erreurs restent affichées par l'overlay de Next.js ; rien ne change en production.
  devIndicators: false,
  images: {
    unoptimized: true,
  },
  headers: async () => [
    {
      source: "/:path*",
      headers: entetesSecurite({
        apiUrl: process.env.NEXT_PUBLIC_API_URL,
        production: process.env.NODE_ENV === "production",
      }),
    },
  ],
}

export default nextConfig
