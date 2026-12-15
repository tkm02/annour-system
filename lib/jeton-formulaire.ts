// Jeton anti-robot du formulaire public d'inscription (POST /registrations) : délai minimal de 3 s, 2 h de validité,
// 5 envois au plus. En mémoire uniquement. Si l'API ne le fournit pas, l'envoi se fait sans jeton : c'est elle qui
// décide de l'exiger (INSCRIPTION_JETON_OBLIGATOIRE). Un administrateur connecté en est dispensé.

// L'API refuse un envoi moins de 3 s après l'émission du jeton : marge de sécurité
export const DELAI_MINIMAL_MS = 3500
const DUREE_MAX_MS = 100 * 60 * 1000 // renouvelé avant les 2 h de validité

interface Jeton {
  valeur: string | null
  recuA: number
}

export interface JetonFormulaire {
  /** Demande le jeton (à l'affichage du formulaire) ; jamais rejetée. */
  precharger: () => Promise<unknown>
  /** Jeton prêt à être envoyé (délai minimal écoulé), ou null s'il est indisponible. */
  obtenir: (options?: { renouveler?: boolean }) => Promise<string | null>
}

export function creerJetonFormulaire(
  charger: () => Promise<{ jeton_formulaire?: string | null }>,
  delaiMinimalMs: number = DELAI_MINIMAL_MS,
): JetonFormulaire {
  let demande: Promise<Jeton> | null = null

  const precharger = () => {
    demande = charger().then(
      (reponse) => ({ valeur: reponse.jeton_formulaire || null, recuA: Date.now() }),
      () => ({ valeur: null, recuA: Date.now() }),
    )
    return demande
  }

  return {
    precharger,
    obtenir: async ({ renouveler = false } = {}) => {
      let jeton = await (renouveler || !demande ? precharger() : demande)
      if (!renouveler && (!jeton.valeur || Date.now() - jeton.recuA > DUREE_MAX_MS)) jeton = await precharger()
      if (!jeton.valeur) return null
      const attente = delaiMinimalMs - (Date.now() - jeton.recuA)
      if (attente > 0) await new Promise((resolve) => setTimeout(resolve, attente))
      return jeton.valeur
    },
  }
}

/** Refus du jeton par l'API (400 « Formulaire expiré… ») : un seul nouvel essai avec un jeton neuf. */
export const formulaireExpire = (erreur: unknown) => {
  const { status, message } = (erreur ?? {}) as { status?: number; message?: string }
  return status === 400 && /formulaire expir/i.test(message ?? "")
}
