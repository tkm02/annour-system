// Résolution, pour `node --test`, des imports relatifs sans extension entre modules TypeScript de lib/ (Next.js les
// résout, Node non). À importer en tête d'un test, AVANT tout import dynamique (`await import(...)`) des modules
// concernés : les imports statiques sont résolus avant l'exécution de ce fichier.
import { register } from "node:module";

const crochet = `
export async function resolve(specifier, context, next) {
  try {
    return await next(specifier, context);
  } catch (erreur) {
    const relatif = specifier.startsWith("./") || specifier.startsWith("../");
    if (relatif && !/\\.[cm]?[jt]s$/.test(specifier)) return next(specifier + ".ts", context);
    throw erreur;
  }
}`;

register(`data:text/javascript,${encodeURIComponent(crochet)}`, import.meta.url);
