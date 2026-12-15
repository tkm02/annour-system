// En-têtes de sécurité du back-office (next.config.mjs), appliqués à toutes les pages.
// L'origine de l'API vient de NEXT_PUBLIC_API_URL au moment du build : aucune adresse n'est écrite ici.

/** Origine (https://hôte) de l'URL de l'API, ou null si elle est absente ou invalide. */
export function origineApi(url) {
  try {
    const { origin } = new URL(url ?? "")
    return origin === "null" ? null : origin
  } catch {
    return null
  }
}

export function politiqueContenu(apiUrl) {
  const api = origineApi(apiUrl)
  return [
    "default-src 'self'",
    // Next insère ses scripts d'hydratation dans la page et next-themes le sien : 'unsafe-inline' reste nécessaire
    // sans nonce (un nonce rendrait toutes les pages dynamiques). Aucun script d'un autre domaine n'est accepté.
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    // Photos (Cloudinary), aperçus locaux (blob:) et QR codes (data:)
    "img-src 'self' data: blob: https:",
    `connect-src 'self' data: blob: https://res.cloudinary.com${api ? ` ${api}` : ""}`,
    // Aperçu PDF des documents (iframe blob:)
    "frame-src 'self' blob:",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'",
  ].join("; ")
}

/** CSP en production seulement : le serveur de développement a besoin d'eval et d'un WebSocket. */
export function entetesSecurite({ apiUrl, production }) {
  return [
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "SAMEORIGIN" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
    ...(production ? [{ key: "Content-Security-Policy", value: politiqueContenu(apiUrl) }] : []),
  ]
}
