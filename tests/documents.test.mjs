// Tests des badges et diplômes (lot 6) : niveaux, variables d'édition, préparation des données, mise en page et
// génération des PDF avec jsPDF. Données FICTIVES uniquement.
import "./helpers/resolution-ts.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const { NIVEAUX_SEMINAIRE, niveauSeminaire, correspondNiveauFiltre } = await import("../lib/niveaux.ts");
const { EDITION, champsDocumentsManquants } = await import("../lib/edition.ts");
const D = await import("../lib/documents/donnees.ts");
const M = await import("../lib/documents/mise-en-page.ts");
const { planchesBadges, fondsNecessaires } = await import("../lib/documents/badges.ts");
const { diplomesPDF, dessinerDiplome, LIGNES_MAX } = await import("../lib/documents/diplomes.ts");
const { enregistrerPolices } = await import("../lib/documents/polices.ts");
const { jsPDF } = await import("jspdf");
const { POLICES } = await import("../lib/documents/polices.ts");
const { urlPhotoOptimisee, urlLogoOptimisee } = await import("../lib/documents/images.ts");
const { toutesLesPages } = await import("../lib/documents/sources.ts");

const ED = { nomOfficiel: "Séminaire fictif de formation", version: "8.0", dates: "23 au 29 décembre 2026", ville: "Bingerville" };

// ---------- Niveaux ----------

test("niveaux : les 6 valeurs enregistrées par l'API et leurs libellés courts", () => {
  assert.equal(NIVEAUX_SEMINAIRE.length, 6);
  for (const n of NIVEAUX_SEMINAIRE) {
    assert.equal(niveauSeminaire(n.valeur), n);
    assert.equal(niveauSeminaire(n.libelle), n);
  }
  assert.equal(niveauSeminaire("Secondaire B - Rabioul Thani").libelle, "Secondaire B");
  assert.equal(niveauSeminaire("  Supérieur - Djoumada Oula "), NIVEAUX_SEMINAIRE[1]);
});

test("filtre Niveau : « Non classé » = niveau null, absent ou vide (l'API renvoie null)", () => {
  for (const v of [null, undefined, "", "  "]) assert.equal(correspondNiveauFiltre(v, "none"), true, String(v));
  assert.equal(correspondNiveauFiltre(NIVEAUX_SEMINAIRE[0].valeur, "none"), false);
  assert.equal(correspondNiveauFiltre(NIVEAUX_SEMINAIRE[0].valeur, NIVEAUX_SEMINAIRE[0].valeur), true);
  assert.equal(correspondNiveauFiltre(null, NIVEAUX_SEMINAIRE[0].valeur), false);
  for (const v of [null, "", NIVEAUX_SEMINAIRE[2].valeur]) assert.equal(correspondNiveauFiltre(v, "all"), true);
});

test("niveaux : valeur absente ou inconnue → undefined (pas de pastille)", () => {
  for (const v of [null, undefined, "", "Secondaire", "Niveau 2", "none"]) assert.equal(niveauSeminaire(v), undefined);
});

const luminance = (hex) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};

test("niveaux : texte blanc lisible sur chaque pastille (contraste ≥ 4,5)", () => {
  for (const n of NIVEAUX_SEMINAIRE) assert.ok(1.05 / (luminance(n.couleur) + 0.05) >= 4.5, n.libelle);
  assert.equal(new Set(NIVEAUX_SEMINAIRE.map((n) => n.couleur)).size, 6);
});

// ---------- Données de l'édition (lib/edition.ts) ----------

test("données d'édition : génération refusée tant qu'un champ obligatoire est vide", () => {
  const complet = { telAccueil: "+225 00", theme: "T", organisation: "O", signataireNom: "N", signataireTitre: "Ti" };
  assert.deepEqual(champsDocumentsManquants("badges", complet), []);
  assert.deepEqual(champsDocumentsManquants("diplomes", complet), []);
  assert.deepEqual(champsDocumentsManquants("badges", { ...complet, telAccueil: "  " }), ["Téléphones"]);
  assert.deepEqual(champsDocumentsManquants("diplomes", { telAccueil: "x" }), [
    "Thème", "Organisation", "Nom du signataire", "Titre du signataire",
  ]);
});

test("données d'édition : toutes renseignées dans lib/edition.ts, plus aucune variable NEXT_PUBLIC_EDITION_*", () => {
  for (const [cle, valeur] of Object.entries(EDITION)) assert.equal(typeof valeur, "string", cle);
  for (const cle of ["nomOfficiel", "libelle", "version", "annee", "dates", "dateCloture", "lieu", "ville", "anneeScolaire"]) {
    assert.ok(EDITION[cle].trim(), cle);
  }
  assert.match(EDITION.annee, /^\d{4}$/);
  const lire = (dossier) => fs.readdirSync(new URL(`../${dossier}/`, import.meta.url), { recursive: true })
    .filter((f) => /\.(ts|tsx|mjs)$/.test(f))
    .map((f) => [`${dossier}/${f}`, fs.readFileSync(new URL(`../${dossier}/${f}`, import.meta.url), "utf8")]);
  const sources = ["lib", "app", "components", "hooks"].flatMap(lire);
  const restants = sources.filter(([, code]) => code.includes("NEXT_PUBLIC_" + "EDITION_")).map(([f]) => f);
  assert.deepEqual(restants, []);
});

// ---------- Données des badges ----------

const SEM = { matricule: "ANNOUR26-HILM-001", nom: "Kouassi", prenom: "Aminata", niveau: "Secondaire A - Rabioul Awal",
  dortoir: "Hilm – Maîtrise de soi", dortoir_code: "HILM", photo_url: "https://res.cloudinary.com/x/image/upload/v1/p.jpg" };
const PEP = { matricule: "ANNOUR26-PEPINIERE-G-003", nom: "Coulibaly", prenom: "Ismaël", niveau: null,
  dortoir: "Pépinière – Garçons", dortoir_code: "PEPINIERE-G" };

test("badge séminariste : niveau en pastille, dortoir, QR = matricule, aucune donnée manquante", () => {
  const b = D.badgeSeminariste(SEM);
  assert.equal(b.profil, "sem");
  assert.equal(b.identifiant, SEM.matricule);
  assert.deepEqual(b.tuiles, [
    { libelle: "Niveau", valeur: "Secondaire A", couleur: "#2A665C" },
    { libelle: "Dortoir", valeur: "Hilm – Maîtrise de soi" },
  ]);
  assert.deepEqual(b.manques, []);
  assert.equal(b.groupe, "Secondaire A");
});

test("badge séminariste : photo envoyée par la famille signalée « à vérifier » (B-43)", () => {
  const photo = "https://res.cloudinary.com/demo/participants_photos/inscriptions/fictive.jpg";
  assert.deepEqual(D.badgeSeminariste({ ...SEM, photo_url: photo, photo_a_verifier: true }).manques, ["photo"]);
  assert.deepEqual(D.badgeSeminariste({ ...SEM, photo_url: photo, photo_a_verifier: false }).manques, []);
  assert.deepEqual(D.badgeSeminariste({ ...SEM, photo_url: null, photo_a_verifier: true }).manques, []);
});

test("badge Pépinière : repérée par le code ou le nom du dortoir, dortoir seul, QR = matricule", () => {
  const b = D.badgeSeminariste(PEP);
  assert.equal(b.profil, "pep");
  assert.equal(b.identifiant, PEP.matricule);
  assert.deepEqual(b.tuiles, [{ libelle: "Dortoir", valeur: "Pépinière – Garçons" }]);
  assert.ok(D.estPepiniere({ dortoir: "Pépinière Filles", dortoir_code: null }));
  assert.ok(!D.estPepiniere({ dortoir: "Salam", dortoir_code: "SALAM" }));
});

test("badge : données absentes → aucune valeur inventée, manques signalés, pas d'erreur", () => {
  const b = D.badgeSeminariste({ matricule: "ANNOUR26-X-002", nom: null, prenom: undefined, niveau: null, dortoir: null });
  assert.equal(b.nom, "");
  assert.equal(b.prenoms, "");
  assert.deepEqual(b.tuiles, []);
  assert.deepEqual(b.manques, ["niveau", "dortoir"], "photo absente : silhouette, pas une donnée à compléter");
  for (const valeur of ["0555990076", "Salwa", "Universitaire", "Bingerville"]) {
    assert.ok(!JSON.stringify(b).includes(valeur), valeur);
  }
});

test("badge membre du CO : identifiant identique à la référence de l'API, qualité en clair", () => {
  const b = D.badgeMembreCO({ id: "65a1b2c3d4e5f60718293a4b", nom: "Diabaté", prenoms: "Ibrahim", commission: "Logistique",
    qualite: "responsable_adjoint", photo_url: null }, "ANNOUR26");
  assert.equal(b.identifiant, "CO-ANNOUR26-293A4B");
  assert.deepEqual(b.tuiles, [{ libelle: "Commission", valeur: "Logistique" }, { libelle: "Qualité", valeur: "Responsable adjoint" }]);
  assert.deepEqual(b.manques, [], "photo absente : silhouette, pas une donnée à compléter");
  const sansQualite = D.badgeMembreCO({ id: "a", nom: "X", prenoms: "Y", commission: "Superviseur", qualite: null }, "ANNOUR26");
  assert.deepEqual(sansQualite.tuiles, [{ libelle: "Commission", valeur: "Superviseur" }]);
});

test("badges visiteurs : nominatif (n°, nom, prénoms seulement) et vierges numérotés bornés à 500", () => {
  const v = D.badgeVisiteur({ id: "v1", nom: "Bamba", prenom: "Fatou" }, 7, "ANNOUR26");
  assert.equal(v.numero, "007");
  assert.equal(v.identifiant, "VIS-ANNOUR26-007");
  assert.deepEqual(v.tuiles, []);
  const vierges = D.badgesVisiteursVierges(98, 101, "ANNOUR26");
  assert.deepEqual(vierges.map((b) => b.numero), ["098", "099", "100", "101"]);
  assert.ok(vierges.every((b) => b.vierge && b.nom === ""));
  assert.equal(D.badgesVisiteursVierges(1, 10_000, "ANNOUR26").length, 500);
  assert.equal(D.badgesVisiteursVierges(5, 4, "ANNOUR26").length, 0);
});

test("badge formateur : titre devant les prénoms, module en tuile, photo facultative", () => {
  const b = D.badgeFormateur({ id: "65a1b2c3d4e5f60718293a99", nom: "Sanogo", prenoms: "Moussa", titre: "Dr",
    module: "Leadership", photo_url: "https://res.cloudinary.com/x/image/upload/p.jpg" }, "ANNOUR26");
  assert.equal(b.prenoms, "Dr Moussa");
  assert.deepEqual(b.tuiles, [{ libelle: "Module", valeur: "Leadership" }]);
  assert.equal(b.identifiant, "FORM-ANNOUR26-293A99");
  assert.ok(b.photoUrl);
  const sansModule = D.badgeFormateur({ id: "f1", nom: "X", prenoms: "Y" }, "ANNOUR26");
  assert.deepEqual([sansModule.tuiles, sansModule.manques, sansModule.prenoms], [[], ["module"], "Y"]);
});

const STAND = { id: "r1", reference: "STAND-ANNOUR26-ABC234", nom_prenoms: "Kone Awa", entreprise: "Délices Fictifs",
  logo_url: "https://res.cloudinary.com/x/image/upload/stands/logos/l.jpg", stands_attribues: ["A1", "A2"],
  sexe: "F", exposant2_nom_prenoms: "Kone  Mariam", exposant2_sexe: "F", badges_supplementaires: 2 };

test("badges exposant : un nominatif par exposant de l'offre + supplémentaires, logo entier, numérotés", () => {
  const badges = D.badgesExposant(STAND, "ANNOUR26");
  assert.equal(badges.length, 2 + 2);
  assert.deepEqual(badges.map((b) => b.identifiant), [
    "EXP-ANNOUR26-ABC234", "EXP-ANNOUR26-ABC234-E2", "EXP-ANNOUR26-ABC234-01", "EXP-ANNOUR26-ABC234-02"]);
  assert.deepEqual(badges.map((b) => b.nom), ["Kone Awa", "Kone Mariam", "Délices Fictifs", "Délices Fictifs"]);
  assert.deepEqual(badges.map((b) => b.prenoms), ["Titulaire du stand", "Exposant", "Exposant · badge 1 / 2", "Exposant · badge 2 / 2"]);
  assert.ok(badges.every((b) => b.profil === "exp" && b.photoMode === "contain" && b.photoUrl === STAND.logo_url));
  assert.deepEqual(badges[0].tuiles, [{ libelle: "Stands", valeur: "A1, A2" }, { libelle: "Enseigne", valeur: "Délices Fictifs" }]);
  assert.equal(new Set(badges.map((b) => b.cle)).size, badges.length);
  const seul = D.badgesExposant({ ...STAND, exposant2_nom_prenoms: null, badges_supplementaires: 0, logo_url: null, stands_attribues: ["B3"] }, "ANNOUR26");
  assert.equal(seul.length, 1);
  assert.deepEqual(seul[0].manques, ["logo"]);
  assert.equal(seul[0].tuiles[0].libelle, "Stand");
});

test("certificats formateur (module) et exposant (enseigne)", () => {
  const f = D.diplomeFormateur({ id: "f", nom: "Sanogo", prenoms: "Moussa", titre: "Dr", module: "Leadership" }, ED);
  assert.equal(f.nom, "Dr Moussa SANOGO");
  assert.match(f.texte, /formateur du module « Leadership »/);
  const diplomes = D.diplomesExposant(STAND, ED);
  assert.deepEqual(diplomes.map((d) => d.nom), ["Kone Awa", "Kone Mariam"]);
  assert.equal(new Set(diplomes.map((d) => d.cle)).size, 2);
  assert.equal(D.diplomesExposant({ ...STAND, exposant2_nom_prenoms: "" }, ED).length, 1);
  const e = diplomes[0];
  assert.equal(e.profil, "exp");
  assert.match(e.texte, /au stand <b>« Délices Fictifs »<\/b>/);
  assert.equal(e.groupe, "A1, A2");
});

test("texte propre : chevrons retirés (le texte des diplômes n'accepte que <b>)", () => {
  assert.equal(D.propre("  <b>Ali</b>  Ben "), "bAli/b Ben");
  assert.equal(D.propre(null), "");
});

// ---------- Données des diplômes ----------

test("diplôme séminariste : valeur complète du niveau en sous-titre, libellé court dans le texte", () => {
  const d = D.diplomeSeminariste(SEM, ED);
  assert.equal(d.profil, "sem");
  assert.equal(d.sousTitre, "de fin de séminaire — Secondaire A - Rabioul Awal");
  assert.equal(d.nom, "Aminata KOUASSI");
  assert.match(d.texte, /Séminaire An-Nour 8\.0/);
  assert.match(d.texte, /au niveau <b>Secondaire A<\/b>/);
  const nonClasse = D.diplomeSeminariste({ ...SEM, niveau: null }, ED);
  assert.equal(nonClasse.sousTitre, "de fin de séminaire");
  assert.deepEqual(nonClasse.manques, ["niveau"]);
});

test("diplômes : « tenue » et établissement d'accueil (« au … »), sinon « à {ville} »", () => {
  const ETAB = { ...ED, etablissement: "Lycée Fictif de Ville Fictive" };
  assert.equal(D.aLieu(ETAB), "au Lycée Fictif de Ville Fictive");
  assert.equal(D.aLieu({ ...ED, etablissement: "  " }), "à Bingerville");
  assert.equal(D.aLieu(ED), "à Bingerville");
  const sem = D.diplomeSeminariste(SEM, ETAB);
  assert.match(sem.texte, /, tenue du <b>23 au 29 décembre 2026<\/b> au Lycée Fictif de Ville Fictive, au niveau/);
  assert.doesNotMatch(sem.texte, /\btenu\b/);
  assert.match(D.diplomeSeminariste(PEP, ETAB).texte, /décembre 2026 au Lycée Fictif de Ville Fictive\./);
  assert.match(D.diplomeFormateur({ id: "f", nom: "N", prenoms: "P", module: "M" }, ETAB).texte, /décembre 2026 au Lycée Fictif de Ville Fictive\./);
  assert.ok(D.diplomesExposant(STAND, ETAB).every((d) => /décembre 2026 au Lycée Fictif de Ville Fictive\./.test(d.texte)));
  assert.equal(EDITION.etablissement, "Lycée Mamie Houphouët Faitai de Bingerville");
});

test("diplôme Pépinière : sans niveau ni mention", () => {
  const d = D.diplomeSeminariste(PEP, ED);
  assert.equal(d.profil, "pep");
  assert.equal(d.sousTitre, "de la Pépinière");
  assert.ok(!d.mention);
  assert.ok(!/niveau/i.test(d.texte));
});

test("certificat membre du CO : qualité et commission, ou commission seule", () => {
  const avec = D.diplomeMembreCO({ id: "1", nom: "Diabaté", prenoms: "Ibrahim", commission: "Logistique", qualite: "responsable" }, ED);
  assert.match(avec.texte, /en qualité de <b>Responsable<\/b> au sein de la commission <b>Logistique<\/b>/);
  const sans = D.diplomeMembreCO({ id: "2", nom: "X", prenoms: "Y", commission: "Superviseur", qualite: null }, ED);
  assert.match(sans.texte, /en qualité de <b>Superviseur<\/b>/);
});

test("regroupement, tri et noms de fichiers", () => {
  const liste = [{ nom: "B", groupe: "Secondaire A" }, { nom: "A", groupe: "Primaire B" }, { nom: "C", groupe: "Primaire B" }];
  const tries = D.trierParGroupe(liste);
  assert.deepEqual(tries.map((x) => x.nom), ["A", "C", "B"]);
  assert.deepEqual(D.groupes(tries).map(([g, l]) => [g, l.length]), [["Primaire B", 2], ["Secondaire A", 1]]);
  const jour = new Date("2026-12-04T10:00:00Z");
  assert.equal(D.nomFichier("badges", "seminaristes", "Secondaire A", jour), "badges-seminaristes-secondaire-a-2026-12-04.pdf");
  assert.equal(D.nomFichier("diplomes", "comite", null, jour), "diplomes-comite-2026-12-04.pdf");
});

test("photos Cloudinary demandées en JPEG recadré ; autres adresses inchangées", () => {
  assert.equal(urlPhotoOptimisee("https://res.cloudinary.com/demo/image/upload/v1/a.webp"),
    "https://res.cloudinary.com/demo/image/upload/f_jpg,q_85,c_fill,g_face,w_400,h_530/v1/a.webp");
  assert.equal(urlPhotoOptimisee("https://exemple.test/a.png"), "https://exemple.test/a.png");
});

test("listes {total, data} : toutes les pages chargées (fiches CO, visiteurs)", async () => {
  const lignes = Array.from({ length: 5 }, (_, i) => ({ id: i }));
  const appels = [];
  const tout = await toutesLesPages(async (skip, limit) => {
    appels.push([skip, limit]);
    return { total: lignes.length, data: lignes.slice(skip, skip + limit) };
  }, 2);
  assert.deepEqual(tout.map((l) => l.id), [0, 1, 2, 3, 4]);
  assert.deepEqual(appels, [[0, 2], [2, 2], [4, 2]]);
  // total incohérent (supérieur aux données) : arrêt sur la première page vide
  assert.deepEqual(await toutesLesPages(async () => ({ total: 99, data: [] })), []);
});

test("logos Cloudinary : JPEG sans recadrage", () => {
  assert.equal(urlLogoOptimisee("https://res.cloudinary.com/demo/image/upload/v1/l.png"),
    "https://res.cloudinary.com/demo/image/upload/f_jpg,q_90,c_limit,w_800,h_1060/v1/l.png");
});

// ---------- Mise en page ----------

test("planche : 4 badges de 96 × 139,2 mm, espace de 4 mm, marges ≥ 7 mm", () => {
  const c = M.cadresPlanche();
  const l = 100 * 0.96;
  const h = 145 * 0.96;
  assert.equal(c.length, 4);
  assert.ok(Math.abs(c[1].x - c[0].x - l - 4) < 1e-9);
  assert.ok(Math.abs(c[2].y - c[0].y - h - 4) < 1e-9);
  assert.ok(c[0].x >= 7 - 1e-9 && 210 - (c[1].x + l) >= 7 - 1e-9);
  assert.ok(c[0].y >= 7 && 297 - (c[2].y + h) >= 7);
});

test("verso en miroir : colonnes inversées et symétriques par rapport au centre de la feuille", () => {
  const c = M.cadresPlanche();
  const l = 100 * 0.96;
  for (let i = 0; i < 4; i++) {
    const v = M.cadreVerso(i);
    assert.equal(v.y, c[i].y);
    assert.ok(Math.abs(v.x - (210 - c[i].x - l)) < 1e-9, `badge ${i}`);
  }
});

test("rien n'est imprimé à moins de 5 mm du bord (fonds perdus, repères de coupe, diplômes)", () => {
  for (const c of M.cadresPlanche()) {
    const r = M.rectFondBadge(c);
    assert.ok(r.x >= M.MARGE_IMPRIMABLE && r.y >= M.MARGE_IMPRIMABLE, "fond");
    assert.ok(210 - (r.x + r.largeur) >= M.MARGE_IMPRIMABLE && 297 - (r.y + r.hauteur) >= M.MARGE_IMPRIMABLE, "fond");
  }
  for (const [x1, y1, x2, y2] of M.reperesDeCoupe()) {
    for (const [x, y] of [[x1, y1], [x2, y2]]) {
      assert.ok(x >= M.MARGE_IMPRIMABLE - 0.5 && x <= 210 - M.MARGE_IMPRIMABLE + 0.5, `repère x=${x}`);
      assert.ok(y >= M.MARGE_IMPRIMABLE - 0.5 && y <= 297 - M.MARGE_IMPRIMABLE + 0.5, `repère y=${y}`);
    }
  }
  const d = M.cadreDiplome();
  assert.ok(d.x >= 8.9 - 1e-9 && d.y >= 6.3 - 1e-9);
});

test("côte à côte : 2 paires par page, recto | verso jointifs, pli au milieu de la feuille, marges 9 mm et 7,3 mm", () => {
  const p = M.cadresCoteACote();
  const l = 100 * 0.96;
  const h = 145 * 0.96;
  assert.equal(p.length, 2);
  assert.equal(M.BADGES_PAR_PAGE["cote-a-cote"], 2);
  assert.equal(M.BADGES_PAR_PAGE["recto-verso"], 4);
  for (const { recto, verso } of p) {
    assert.equal(verso.y, recto.y);
    assert.ok(Math.abs(verso.x - recto.x - l) < 1e-9, "verso collé au recto");
    assert.ok(Math.abs(verso.x - M.X_PLI) < 1e-9 && Math.abs(M.X_PLI - 105) < 1e-9, "pli au milieu");
    // feuille pliée en deux : le verso tombe exactement derrière le recto
    assert.ok(Math.abs((210 - (verso.x + l)) - recto.x) < 1e-9, "symétrie par rapport au pli");
    assert.equal(recto.k, 0.96);
  }
  assert.ok(Math.abs(p[0].recto.x - 9) < 1e-9);
  assert.ok(Math.abs(p[1].recto.y - p[0].recto.y - h - 4) < 1e-9);
  assert.ok(p[0].recto.y >= 7 && 297 - (p[1].recto.y + h) >= 7);
  // mêmes rangées que la planche recto-verso
  assert.equal(p[0].recto.y, M.cadresPlanche()[0].y);
  assert.equal(p[1].recto.y, M.cadresPlanche()[2].y);
});

test("côte à côte : fond perdu rogné au pli, conservé ailleurs, à 5 mm au moins du bord", () => {
  const perdu = M.FOND_PERDU_BADGE * 0.96;
  for (const { recto, verso } of M.cadresCoteACote()) {
    const r = M.zoneFaceCoteACote(recto, "recto");
    const v = M.zoneFaceCoteACote(verso, "verso");
    assert.ok(Math.abs(r.x + r.largeur - M.X_PLI) < 1e-9, "recto arrêté au pli");
    assert.ok(Math.abs(v.x - M.X_PLI) < 1e-9, "verso commence au pli");
    assert.ok(Math.abs(recto.x - r.x - perdu) < 1e-9 && Math.abs(v.x + v.largeur - (verso.x + 96) - perdu) < 1e-9, "fond perdu extérieur");
    assert.ok(Math.abs(recto.y - r.y - perdu) < 1e-9 && Math.abs(r.hauteur - 145 * 0.96 - 2 * perdu) < 1e-9, "fond perdu haut et bas");
    for (const z of [r, v]) {
      assert.ok(z.x >= M.MARGE_IMPRIMABLE && z.y >= M.MARGE_IMPRIMABLE, "zone");
      assert.ok(210 - (z.x + z.largeur) >= M.MARGE_IMPRIMABLE && 297 - (z.y + z.hauteur) >= M.MARGE_IMPRIMABLE, "zone");
    }
  }
});

test("côte à côte : repères de coupe sur le contour des paires, repère de pli au milieu, tous dans les marges", () => {
  const { coupe, pli } = M.reperesCoteACote();
  const [{ recto }] = M.cadresCoteACote();
  const xs = new Set(coupe.filter(([x1, , x2]) => x1 === x2).map(([x]) => x.toFixed(6)));
  assert.deepEqual([...xs], [recto.x.toFixed(6), (recto.x + 2 * 96).toFixed(6)]);
  assert.equal(pli.length, 2);
  for (const [x1, , x2] of pli) assert.ok(x1 === M.X_PLI && x2 === M.X_PLI);
  for (const [x1, y1, x2, y2] of [...coupe, ...pli]) {
    for (const [x, y] of [[x1, y1], [x2, y2]]) {
      assert.ok(x >= M.MARGE_IMPRIMABLE - 0.5 && x <= 210 - M.MARGE_IMPRIMABLE + 0.5, `repère x=${x}`);
      assert.ok(y >= M.MARGE_IMPRIMABLE - 0.5 && y <= 297 - M.MARGE_IMPRIMABLE + 0.5, `repère y=${y}`);
    }
  }
  // aucun repère ne traverse un badge
  const y0 = recto.y, y1 = M.cadresCoteACote()[1].recto.y + 145 * 0.96;
  for (const [x1, ya, x2, yb] of [...coupe, ...pli]) {
    if (x1 === x2) assert.ok(Math.max(ya, yb) <= y0 || Math.min(ya, yb) >= y1, "trait vertical hors des badges");
    else assert.ok(Math.max(x1, x2) <= recto.x || Math.min(x1, x2) >= recto.x + 2 * 96, "trait horizontal hors des badges");
  }
});

test("fonds perdus des badges voisins sans chevauchement (espace de 4 mm)", () => {
  const [a, b] = M.cadresPlanche().map(M.rectFondBadge);
  assert.ok(a.x + a.largeur <= b.x + 1e-9);
});

// ---------- Génération PDF (jsPDF) ----------

const R = new URL("../public/documents/", import.meta.url);
const polices = Object.fromEntries(Object.keys(POLICES).map((f) => [f, fs.readFileSync(new URL(`fonts/${f}`, R)).toString("base64")]));
const fond = "data:image/jpeg;base64," + fs.readFileSync(new URL("fonds/badge_sem_verso.jpg", R)).toString("base64");
const TEXTES_BADGE = { nomOfficiel: ED.nomOfficiel, version: "8.0", annee: "2026", dates: ED.dates, ville: ED.ville, telAccueil: "+225 00 00 00 00 00", site: "annour.ci" };
const fondsBadges = (liste) => {
  const f = { recto: {}, verso: {} };
  for (const [face, cle] of fondsNecessaires(liste)) f[face][cle] = fond;
  return f;
};

test("badges : sexe transmis pour la silhouette (séminariste, CO, exposants), formateur masculin, neutre sinon", () => {
  assert.equal(D.badgeSeminariste({ ...SEM, sexe: "F" }).sexe, "F");
  assert.equal(D.badgeSeminariste(PEP).sexe, null);
  assert.equal(D.badgeMembreCO({ id: "c1", nom: "Traoré", prenoms: "Issa", sexe: "M", commission: "Accueil" }, "ANNOUR26").sexe, "M");
  assert.equal(D.badgeMembreCO({ id: "c2", nom: "Koné", prenoms: "Awa", commission: "Accueil" }, "ANNOUR26").sexe, null);
  assert.equal(D.badgeFormateur({ id: "f1", nom: "Sanogo", prenoms: "Moussa" }, "ANNOUR26").sexe, "M");
  const exposants = D.badgesExposant({ ...STAND, sexe: "M", exposant2_sexe: "F", badges_supplementaires: 1 }, "ANNOUR26");
  assert.deepEqual(exposants.map((b) => b.sexe ?? null), ["M", "F", null]);
});

test("planches : badges sans photo d'un homme, d'une femme, d'un formateur et sans sexe se dessinent", () => {
  const liste = [
    D.badgeSeminariste({ ...SEM, matricule: "M-H", sexe: "M", photo_url: null }),
    D.badgeSeminariste({ ...SEM, matricule: "M-F", sexe: "F", photo_url: null }),
    D.badgeFormateur({ id: "f2", nom: "Fictif", prenoms: "Formateur", module: "Gestion" }, "ANNOUR26"),
    ...D.badgesExposant({ ...STAND, logo_url: null, exposant2_nom_prenoms: null, badges_supplementaires: 1 }, "ANNOUR26"),
  ];
  const doc = planchesBadges(liste, fondsBadges(liste), polices, TEXTES_BADGE);
  assert.equal(doc.getNumberOfPages(), 4);
});

test("badge sans photo : avatar gris selon le sexe (intégré une fois), silhouette grise si sexe inconnu ou avatar absent", async () => {
  const { jsPDF } = await import("jspdf");
  const { enregistrerPolices } = await import("../lib/documents/polices.ts");
  const { dessinerRecto } = await import("../lib/documents/badges.ts");
  const { PALETTE_IMPRESSION } = await import("../lib/silhouettes.ts");
  // images fictives : n'importe quel JPEG fait l'affaire, seul l'alias compte
  const avatars = { homme: fond, femme: fond };
  const recto = (sexe, options) => {
    const doc = new jsPDF({ unit: "mm", format: "a4" });
    enregistrerPolices(doc, polices);
    const couleurs = new Set();
    const alias = [];
    const fill = doc.setFillColor.bind(doc);
    doc.setFillColor = (c, ...rest) => { couleurs.add(String(c).toUpperCase()); return fill(c, ...rest); };
    const add = doc.addImage.bind(doc);
    doc.addImage = (...args) => { alias.push(args[6]); return add(...args); };
    const b = D.badgeSeminariste({ ...SEM, sexe, photo_url: null });
    dessinerRecto(doc, b, M.cadresPlanche()[0], fond, null, TEXTES_BADGE, options);
    return { couleurs, alias };
  };
  const gris = (couleurs) => couleurs.has(PALETTE_IMPRESSION.fond)
    && (couleurs.has(PALETTE_IMPRESSION.figure) || couleurs.has(PALETTE_IMPRESSION.attenue));
  for (const [sexe, kind] of [["M", "homme"], ["F", "femme"]]) {
    const { couleurs, alias } = recto(sexe, avatars);
    assert.ok(alias.includes(`avatar-${kind}`), `${sexe} : avatar ${kind} absent`);
    assert.ok(!gris(couleurs), `${sexe} : silhouette dessinée en plus de l'avatar`);
    // avatar non chargé : secours dessiné en gris
    const secours = recto(sexe, {});
    assert.ok(!secours.alias.some((a) => String(a).startsWith("avatar-")), `${sexe} : avatar sans image`);
    assert.ok(gris(secours.couleurs), `${sexe} : silhouette grise de secours absente`);
  }
  const neutre = recto(null, avatars);
  assert.ok(!neutre.alias.some((a) => String(a).startsWith("avatar-")), "sexe inconnu : pas d'avatar");
  assert.ok(gris(neutre.couleurs), "sexe inconnu : silhouette neutre grise");
  for (const c of ["#004576", "#DCE8F2"]) assert.ok(!neutre.couleurs.has(c), `bleu ${c} encore utilisé`);
});

test("planches : un avatar par sexe intégré une seule fois, la photo réelle reste prioritaire", () => {
  const liste = [
    D.badgeSeminariste({ ...SEM, matricule: "A-1", sexe: "F", photo_url: null }),
    D.badgeSeminariste({ ...SEM, matricule: "A-2", sexe: "F", photo_url: null }),
    D.badgeSeminariste({ ...SEM, matricule: "A-3", sexe: "M", photo_url: "https://exemple.invalid/p.jpg" }),
  ];
  const photos = new Map([[liste[2].cle, fond]]);
  const pdf = planchesBadges(liste, fondsBadges(liste), polices, TEXTES_BADGE, { photos, avatars: { homme: fond, femme: fond } });
  const sortie = pdf.output();
  const images = sortie.match(/\/Subtype \/Image/g) ?? [];
  // fond recto + fond verso + photo réelle + avatar femme (une fois), pas d'avatar homme (photo réelle)
  assert.equal(images.length, 4, `${images.length} images intégrées`);
});

test("les fonds neutres et les polices servis par le back-office sont présents", () => {
  for (const p of ["sem", "pep", "co", "for", "exp", "vis"]) {
    for (const face of ["recto", "verso"]) assert.ok(fs.existsSync(new URL(`fonds/badge_${p}_${face}.jpg`, R)), `${p} ${face}`);
  }
  assert.ok(fs.existsSync(new URL("fonds/badge_vis_vierge_recto.jpg", R)));
  for (const p of ["sem", "pep", "co", "for", "exp"]) assert.ok(fs.existsSync(new URL(`fonds/diplome_${p}.jpg`, R)), p);
  assert.ok(fs.existsSync(new URL("fonts/OFL.txt", R)));
});

test("planches : recto puis verso par lot de 4, page de séparation + page blanche par groupe", () => {
  const liste = Array.from({ length: 5 }, (_, i) => D.badgeSeminariste({ ...SEM, matricule: `ANNOUR26-HILM-00${i}` }));
  const doc = planchesBadges(liste, fondsBadges(liste), polices, TEXTES_BADGE);
  assert.equal(doc.getNumberOfPages(), 4);
  const groupes = [...liste.slice(0, 2).map((b) => ({ ...b, groupe: "A" })), ...liste.slice(2).map((b) => ({ ...b, groupe: "B" }))];
  const avec = planchesBadges(groupes, fondsBadges(groupes), polices, TEXTES_BADGE, { intercalaires: true });
  assert.equal(avec.getNumberOfPages(), 2 + 2 + 2 + 2);
});

/** Nombre d'opérateurs de rognage (W n) dans les flux de contenu décompressés d'un PDF jsPDF. */
const rognagesPdf = async (doc) => {
  const { inflateSync } = await import("node:zlib");
  const brut = Buffer.from(doc.output("arraybuffer")).toString("latin1");
  let n = 0;
  // contenu des pages : dictionnaire réduit à /Length et /Filter (les polices ont /Length1, les images /Subtype)
  for (const [, flux] of brut.matchAll(/<<\s*\/Length \d+\s*\/Filter \/FlateDecode\s*>>\s*stream\r?\n([\s\S]*?)\r?\nendstream/g)) {
    n += (inflateSync(Buffer.from(flux, "latin1")).toString("latin1").match(/\bW\s+n\b/g) ?? []).length;
  }
  return n;
};

test("côte à côte : 2 badges par page sans page verso, séparation sans page blanche, faces rognées", async () => {
  const liste = Array.from({ length: 5 }, (_, i) => D.badgeSeminariste({ ...SEM, matricule: `ANNOUR26-HILM-00${i}` }));
  const doc = planchesBadges(liste, fondsBadges(liste), polices, TEXTES_BADGE, { disposition: "cote-a-cote" });
  assert.equal(doc.getNumberOfPages(), 3);
  const groupes = [...liste.slice(0, 2).map((b) => ({ ...b, groupe: "A" })), ...liste.slice(2).map((b) => ({ ...b, groupe: "B" }))];
  const avec = planchesBadges(groupes, fondsBadges(groupes), polices, TEXTES_BADGE, { intercalaires: true, disposition: "cote-a-cote" });
  assert.equal(avec.getNumberOfPages(), (1 + 1) + (1 + 2));
  // la disposition par défaut reste le recto-verso ; le côte à côte ajoute un rognage par face (2 × 5), en plus de
  // ceux des cadres photo communs aux deux dispositions
  const defaut = planchesBadges(liste, fondsBadges(liste), polices, TEXTES_BADGE);
  assert.equal(defaut.getNumberOfPages(), 4);
  assert.equal(await rognagesPdf(doc) - await rognagesPdf(defaut), 10);
});

test("badges visiteurs vierges seuls : côte à côte (2 par page) comme les autres profils, recto-verso au choix", () => {
  const vierges = D.badgesVisiteursVierges(41, 43, "ANNOUR26");
  const cote = planchesBadges(vierges, fondsBadges(vierges), polices, TEXTES_BADGE, { disposition: "cote-a-cote" });
  assert.equal(cote.getNumberOfPages(), 2);
  const rv = planchesBadges(vierges, fondsBadges(vierges), polices, TEXTES_BADGE, { disposition: "recto-verso" });
  assert.equal(rv.getNumberOfPages(), 2); // 1 page de rectos + 1 page de versos
});

test("côte à côte : tous les profils se dessinent, fond manquant → erreur explicite", () => {
  const liste = [
    D.badgeSeminariste(PEP),
    D.badgeMembreCO({ id: "65a1b2c3d4e5f60718293a4b", nom: "Diabaté", prenoms: "Ibrahim", commission: "Accueil", qualite: "membre" }, "ANNOUR26"),
    D.badgeFormateur({ id: "f1", nom: "Sanogo", prenoms: "Moussa" }, "ANNOUR26"),
    D.badgeVisiteur({ id: "v1", nom: "Bamba", prenom: "Fatou" }, 1, "ANNOUR26"),
    ...D.badgesVisiteursVierges(2, 2, "ANNOUR26"),
  ];
  const doc = planchesBadges(liste, fondsBadges(liste), polices, TEXTES_BADGE, { disposition: "cote-a-cote" });
  assert.equal(doc.getNumberOfPages(), 3);
  const fonds = fondsBadges(liste);
  delete fonds.verso.co;
  assert.throws(() => planchesBadges(liste, fonds, polices, TEXTES_BADGE, { disposition: "cote-a-cote" }), /Fond verso manquant : co/);
});

test("tuiles : valeur sur deux lignes sous le libellé et au-dessus du bas de la tuile, une ligne inchangée", async () => {
  const { lignesValeurTuile, ZONE_VALEUR_TUILE: Z } = await import("../lib/documents/badges.ts");
  for (let t = 2.4; t <= 4 + 1e-9; t += 0.1) {
    assert.deepEqual(lignesValeurTuile(1, t), [9.4]);
    const [b0, b1] = lignesValeurTuile(2, t);
    assert.ok(b0 - Z.ascendant * t >= Z.haut - 1e-9, `taille ${t.toFixed(1)} : première ligne sur le libellé`);
    assert.ok(b1 + Z.jambage * t <= Z.bas + 1e-9, `taille ${t.toFixed(1)} : seconde ligne hors de la tuile`);
    assert.ok(Math.abs(b1 - b0 - 1.12 * t) < 1e-9);
  }
});

test("badge : un nom de dortoir long sur deux lignes ne chevauche plus le libellé « DORTOIR »", async () => {
  const { jsPDF } = await import("jspdf");
  const { enregistrerPolices } = await import("../lib/documents/polices.ts");
  const { dessinerRecto, ZONE_VALEUR_TUILE: Z } = await import("../lib/documents/badges.ts");
  const PT_MM = 0.352778;
  for (const dortoir of ["Hilm – Maîtrise de soi", "Îlot Éclairé – Persévérance et Endurance"]) {
    const doc = new jsPDF({ unit: "mm", format: "a4" });
    enregistrerPolices(doc, polices);
    const textes = [];
    const text = doc.text.bind(doc);
    doc.text = (t, x, y, ...rest) => { textes.push({ t, y, taille: doc.getFontSize() * PT_MM }); return text(t, x, y, ...rest); };
    const c = M.cadresPlanche()[0];
    dessinerRecto(doc, D.badgeSeminariste({ ...SEM, dortoir, photo_url: null }), c, fond, null, TEXTES_BADGE);
    const i = textes.findIndex((x) => x.t === "DORTOIR");
    assert.ok(i >= 0, "libellé DORTOIR absent");
    const valeur = textes.slice(i + 1, i + 3);
    assert.equal(valeur.map((x) => x.t).join(" ").replace(/\s+/g, " "), dortoir.replace(/\s+/g, " "), "valeur sur deux lignes");
    const haut = valeur[0].y - Z.ascendant * valeur[0].taille;
    assert.ok(haut >= textes[i].y + 0.5 * c.k, `${dortoir} : ${(haut - textes[i].y).toFixed(2)} mm sous le libellé`);
  }
});

test("planches : tous les profils et une fiche vide se dessinent sans erreur", () => {
  const liste = [
    D.badgeSeminariste({ matricule: "M-1", nom: null, prenom: null, niveau: null, dortoir: null }),
    D.badgeSeminariste(PEP),
    D.badgeMembreCO({ id: "65a1b2c3d4e5f60718293a4b", nom: "Diabaté", prenoms: "Ibrahim Yacouba Abdoulaye Mamadou", commission: "Communication et relations extérieures", qualite: "responsable" }, "ANNOUR26"),
    D.badgeFormateur({ id: "f1", nom: "Sanogo", prenoms: "Moussa" }, "ANNOUR26"),
    D.badgeVisiteur({ id: "v1", nom: "Bamba", prenom: "Fatou" }, 1, "ANNOUR26"),
    ...D.badgesVisiteursVierges(2, 2, "ANNOUR26"),
  ];
  const doc = planchesBadges(liste, fondsBadges(liste), polices, TEXTES_BADGE);
  assert.equal(doc.getNumberOfPages(), 4);
  assert.ok(doc.output("arraybuffer").byteLength > 10_000);
});

test("verso des badges : le téléphone de l'accueil de lib/edition.ts tient sur sa ligne sans réduction", async () => {
  const { jsPDF } = await import("jspdf");
  const { enregistrerPolices } = await import("../lib/documents/polices.ts");
  const { police, largeur } = await import("../lib/documents/dessin.ts");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  enregistrerPolices(doc, polices);
  police(doc, "Jakarta", "bold", 2.7);
  const mm = largeur(doc, EDITION.telAccueil);
  assert.ok(mm <= 84, `${mm.toFixed(1)} mm > 84 mm (ligne du verso, échelle du badge)`);
});

test("planches : fond manquant → erreur explicite", () => {
  const liste = [D.badgeSeminariste(SEM)];
  assert.throws(() => planchesBadges(liste, { recto: {}, verso: {} }, polices, TEXTES_BADGE), /Fond recto manquant : sem/);
});

const TEXTES_DIPLOME = { nomOfficiel: "Séminaire Fictif de Formation", version: "8.0", organisation: "AEEMCI · Sous-comités", theme: "Thème fictif", themeSousTitre: "Sous-titre fictif",
  ville: "Bingerville", dateCloture: "29 décembre 2026", signataireNom: "Nom Fictif", signataireTitre: "Titre fictif" };

test("diplômes : un par page ; texte de plus de 4 lignes refusé et signalé", () => {
  const courts = [D.diplomeSeminariste(SEM, ED), D.diplomeSeminariste(PEP, ED)];
  const long = { ...courts[0], cle: "long", texte: "pour un texte beaucoup trop long ".repeat(30) };
  const fonds = { sem: fond, pep: fond };
  const { doc, refuses } = diplomesPDF([...courts, long], fonds, polices, TEXTES_DIPLOME);
  assert.equal(LIGNES_MAX, 4);
  assert.equal(doc.getNumberOfPages(), 2);
  assert.deepEqual(refuses.map((d) => d.cle), ["long"]);
});

test("diplômes : tout le thème dans une seule paire de guillemets (avec ou sans seconde ligne)", () => {
  // textes posés par jsPDF (le PDF encode les glyphes : lecture des appels plutôt que du fichier)
  const textes = (ed) => {
    const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "landscape" });
    enregistrerPolices(doc, polices);
    const poses = [];
    const texte = doc.text.bind(doc);
    doc.text = (t, ...reste) => { poses.push(String(t)); return texte(t, ...reste); };
    dessinerDiplome(doc, D.diplomeSeminariste(SEM, ED), fond, ed);
    return poses;
  };
  const deux = textes(TEXTES_DIPLOME);
  assert.ok(deux.includes("« Thème fictif"), "guillemet ouvrant sur la première ligne, sans fermant");
  assert.ok(deux.includes("Sous-titre fictif »"), "guillemet fermant après la seconde ligne");
  assert.equal(deux.join("|").split("«").length - 1, 1);
  assert.equal(deux.join("|").split("»").length - 1, 1);
  const une = textes({ ...TEXTES_DIPLOME, themeSousTitre: "" });
  assert.ok(une.includes("« Thème fictif »"));
});

// ---------- Couleurs des profils (charte du logo, décision D3) ----------

const { PROFILS } = await import("../lib/documents/profils.ts");

function contraste(a, b) {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

test("charte : séminariste au vert du logo, CO au bleu du logo", () => {
  assert.equal(PROFILS.sem.acc, "#AACD06");
  assert.equal(PROFILS.co.c2, "#004576");
  const sources = fs.readdirSync(new URL("../lib/documents/", import.meta.url))
    .map((f) => fs.readFileSync(new URL(`../lib/documents/${f}`, import.meta.url), "utf8")).join("\n");
  assert.doesNotMatch(sources, /#A6C33C|#143264/i, "anciennes couleurs encore présentes");
});

test("charte : textes des profils lisibles sur blanc (≥ 4,5:1)", () => {
  for (const [code, p] of Object.entries(PROFILS)) {
    assert.ok(contraste(p.c1, "#FFFFFF") >= 4.5, `${code}.c1`);
    assert.ok(contraste(p.c2, "#FFFFFF") >= 4.5, `${code}.c2`);
  }
});

test("charte : mot du pied de badge lisible sur son bandeau (grand texte gras, ≥ 3:1)", () => {
  // Encres du mot de pied : copie de `ink` dans le générateur des fonds (moteur-fonds.js, hors dépôt).
  const ENCRE = { sem: "#1F3A0E", co: "#FFFFFF", for: "#2B0A12", vis: "#3B1702", pep: "#2E1065", exp: "#083344" };
  for (const [code, p] of Object.entries(PROFILS)) {
    assert.ok(contraste(ENCRE[code], p.acc) >= 3, `${code} : ${contraste(ENCRE[code], p.acc).toFixed(2)}`);
  }
});
