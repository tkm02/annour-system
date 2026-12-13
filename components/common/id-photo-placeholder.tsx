import type { SVGAttributes } from "react"

import { AVATARS, CADRE, PALETTE_IMPRESSION, SILHOUETTE_LABELS, SILHOUETTES, silhouetteFor, type Forme, type Silhouette } from "@/lib/silhouettes"
import { cn } from "@/lib/utils"

/**
 * Photo d'identité par défaut (format 4:5) affichée quand aucune photo n'est fournie : avatar gris d'homme (M) ou
 * de femme voilée en jilbab (F), images de `public/avatars` communes avec les PDF ; silhouette neutre dessinée si le
 * sexe est inconnu (`lib/silhouettes.ts`). L'avatar garde toujours son fond clair, comme une photo, en clair comme en
 * sombre. Silhouette neutre, ton « theme » : couleurs du thème, contraste ≥ 3:1 en clair comme en sombre ; ton
 * « print » : couleurs d'impression fixes, pour les aperçus « papier » qui restent clairs en mode sombre.
 */
export default function IdPhotoPlaceholder({ sexe, variant, label, decorative, tone = "theme", className }: {
  sexe?: string | null
  /** Force une silhouette (sinon déduite de `sexe`) */
  variant?: Silhouette
  /** Libellé accessible (par défaut : type d'avatar ou de silhouette + « photo non fournie ») */
  label?: string
  /** Masquée aux lecteurs d'écran (ex. pendant le chargement de la vraie photo) */
  decorative?: boolean
  tone?: "theme" | "print"
  className?: string
}) {
  const kind = variant ?? silhouetteFor(sexe)
  const nom = label ?? SILHOUETTE_LABELS[kind]
  const avatar = AVATARS[kind]
  if (avatar) {
    return (
      <span {...(decorative ? { "aria-hidden": true } : { role: "img", "aria-label": nom })}
        style={{ backgroundColor: PALETTE_IMPRESSION.fond }} className={cn("block h-full w-full overflow-hidden", className)}>
        {/* image locale de 600 px, déjà optimisée : next/image n'apporterait rien ici */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={avatar} alt="" draggable={false} className="h-full w-full object-cover" />
      </span>
    )
  }
  const a11y = decorative
    ? { "aria-hidden": true as const, focusable: "false" as const }
    : { role: "img", "aria-label": nom }
  const print = tone === "print"
  return (
    <svg viewBox={`0 0 ${CADRE.largeur} ${CADRE.hauteur}`} {...a11y} preserveAspectRatio="xMidYMid slice"
      style={print ? { color: PALETTE_IMPRESSION.figure } : undefined}
      className={cn("h-full w-full", !print && "text-muted-foreground", className)}>
      <rect width={CADRE.largeur} height={CADRE.hauteur} {...fond(print)} />
      <g fill="currentColor">
        {SILHOUETTES[kind].map((forme, i) => <FormeSvg key={i} forme={forme} print={print} />)}
      </g>
    </svg>
  )
}

/** Remplissage ou contour de la couleur du fond. */
const fond = (print: boolean, attr: "fill" | "stroke" = "fill"): SVGAttributes<SVGElement> =>
  print ? { [attr]: PALETTE_IMPRESSION.fond } : { className: attr === "fill" ? "fill-muted" : "stroke-muted" }

function FormeSvg({ forme, print }: { forme: Forme; print: boolean }) {
  const { geometrie: g, ton, lisere, arrondi } = forme
  const trait: SVGAttributes<SVGElement> = lisere
    ? { strokeWidth: lisere, ...(arrondi ? { strokeLinecap: "round" as const } : {}), ...fond(print, "stroke") }
    : {}
  const trace = (props: SVGAttributes<SVGElement>) => {
    if (g.type === "cercle") return <circle cx={g.cx} cy={g.cy} r={g.r} {...props} />
    if (g.type === "ellipse") return <ellipse cx={g.cx} cy={g.cy} rx={g.rx} ry={g.ry} {...props} />
    return <path d={g.d} {...props} />
  }
  if (ton === "visage") {
    // fond de la carte voilé à 20 % par la figure (contraste ≥ 3:1 avec le voile)
    return <>{trace(fond(print))}{trace({ className: "opacity-20" })}</>
  }
  if (ton === "aucun") return trace({ fill: "none", ...trait })
  const attenue = ton === "attenue" ? "opacity-80" : undefined
  // le liseré a la couleur du fond : sa classe s'ajoute à l'éventuelle opacité
  const classes = cn(attenue, trait.className) || undefined
  return trace({ ...trait, className: classes })
}
