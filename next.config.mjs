import { entetesSecurite } from "./lib/entetes-securite.mjs"

/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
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
