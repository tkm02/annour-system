// Reçu d'inscription v2 (lot 7, maquette docs/taf/maquettes/07_recu_et_pwa.html du dossier parent) : A4 portrait,
// charte du lot 6 (bleu #004576, sarcelle #2A665C, vert anis #AACD06, police Plus Jakarta Sans), QR code généré
// localement (aucun service extérieur) et contenant seulement le matricule. Aucune donnée de santé (document qui
// circule). Logo aux proportions réelles, photo recadrée, textes longs réduits ou sur deux lignes, jamais coupés
// sans « … ». Règles pures : lib/recu.ts.
import jsPDF, { GState } from 'jspdf';
import QRCode from 'qrcode';
import { EDITION, sansAccents } from './edition';
import { parametresPrets } from './parametres-edition';
import { photoCouverture } from './documents/dessin';
import { lignesAjustees } from './documents/fiches-co';
import { logoEnPng, photoEnJpeg } from './documents/images';
import { chargerPolices, enregistrerPolices } from './documents/polices';
import {
  A_APPORTER, ETAPES_RECU, champsParticipant, emissionRecu, nomFichierRecu, paiementRecu, type TonPaiement,
} from './recu';

export interface SeminaristData {
  matricule?: string;
  /** Statut du paiement renvoyé par le serveur (verifie, en_attente, rejete, erreur, completed) */
  paymentStatus?: string;
  personalInfo: {
    nom: string;
    prenom: string;
    sexe: string;
    age: number | string;
    communeHabitation: string;
    niveauAcademique: string;
    dateNaissance?: string | null;
    contactParent?: string | null;
  };
  dormitoryInfo: {
    dortoir: string;
    matricule?: string;
  };
  /** Photo d'identité (URL) : imprimée si elle peut être chargée */
  photoUrl?: string | null;
}

type RGB = readonly [number, number, number];
const BLEU: RGB = [0, 69, 118];
const SARCELLE: RGB = [42, 102, 92];
const ANIS: RGB = [170, 205, 6];
const ENCRE: RGB = [17, 24, 39];
const GRIS: RGB = [75, 85, 99];
const FOND: RGB = [244, 246, 248];
const TONS: Record<TonPaiement, { fond: RGB; texte: RGB }> = {
  ok: { fond: [232, 245, 233], texte: [22, 101, 52] },
  attente: { fond: [255, 243, 224], texte: [146, 64, 14] },
  refus: { fond: [253, 236, 234], texte: [142, 27, 27] },
};

const PDFGenerator = {
  /** `qrCodeUrl` facultatif : par défaut, QR du matricule généré ici (marge réduite, correction M). */
  generateRegistrationPDF: async (data: SeminaristData, qrCodeUrl?: string) => {
    await parametresPrets();
    const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
    const W = doc.internal.pageSize.getWidth();
    const H = doc.internal.pageSize.getHeight();
    const M = 16;
    const [logo, photo] = await Promise.all([
      logoEnPng('/ANNOUR.png'),
      data.photoUrl ? photoEnJpeg(data.photoUrl) : null,
    ]);

    // Police de la charte ; repli sur Helvetica (sans accents, encodage limité) si elle ne se charge pas
    let jakarta = false;
    try {
      enregistrerPolices(doc, await chargerPolices());
      jakarta = true;
    } catch {
      jakarta = false;
    }
    const police = (style: 'normal' | 'semibold' | 'bold' | 'extrabold' = 'normal') => {
      if (jakarta) doc.setFont('Jakarta', style);
      else doc.setFont('helvetica', style === 'normal' ? 'normal' : 'bold');
    };
    const mono = () => (jakarta ? doc.setFont('Mono', 'normal') : doc.setFont('courier', 'bold'));
    const t = (texte: string) => (jakarta ? texte : sansAccents(texte));
    const couleur = (c: RGB) => doc.setTextColor(c[0], c[1], c[2]);
    const remplir = (c: RGB) => doc.setFillColor(c[0], c[1], c[2]);
    /** Texte sur `max` lignes : police réduite jusqu'à `mini` pt tant qu'il ne tient pas, puis « … » en dernier recours. */
    const ajuste = (texte: string, largeur: number, max: number, taille: number, mini: number) => {
      let corps = taille;
      doc.setFontSize(corps);
      while (corps > mini && lignesAjustees(doc, t(texte), largeur, 99).length > max) doc.setFontSize(corps -= 0.5);
      return { lignes: lignesAjustees(doc, t(texte), largeur, max), corps };
    };

    const matricule = data.matricule || data.dormitoryInfo.matricule || '';
    const qr = qrCodeUrl || (matricule
      ? await QRCode.toDataURL(matricule, { errorCorrectionLevel: 'M', margin: 1, width: 600 })
      : '');

    // ===== EN-TÊTE : dégradé bleu → sarcelle, filet vert anis =====
    const hauteurEntete = 42;
    const bandes = 40;
    for (let i = 0; i < bandes; i++) {
      const r = i / (bandes - 1);
      doc.setFillColor(
        Math.round(BLEU[0] + (SARCELLE[0] - BLEU[0]) * r),
        Math.round(BLEU[1] + (SARCELLE[1] - BLEU[1]) * r),
        Math.round(BLEU[2] + (SARCELLE[2] - BLEU[2]) * r),
      );
      doc.rect((W / bandes) * i, 0, W / bandes + 0.3, hauteurEntete, 'F');
    }
    remplir(ANIS);
    doc.rect(0, hauteurEntete, W, 1.8, 'F');

    if (logo) {
      doc.setFillColor(255, 255, 255);
      doc.circle(M + 13, 21, 13, 'F');
      doc.addImage(logo.data, 'PNG', M + 2, 21 - 11 / logo.ratio, 22, 22 / logo.ratio, 'logo-annour', 'FAST');
    }

    const xTitre = logo ? M + 32 : M;
    doc.setTextColor(255, 255, 255);
    police('semibold');
    doc.setFontSize(6);
    doc.setCharSpace(0.2);
    // Nom officiel sur deux lignes au plus, au-dessus de « AN-NOUR 8.0 »
    const nomOfficiel = (doc.splitTextToSize(t(EDITION.nomOfficiel.toUpperCase()), 98) as string[]).slice(0, 2);
    doc.text(nomOfficiel, xTitre, nomOfficiel.length > 1 ? 11.5 : 15, { lineHeightFactor: 1.35 });
    doc.setCharSpace(0);
    police('extrabold');
    doc.setFontSize(22);
    doc.text('AN-NOUR', xTitre, 25);
    couleur(ANIS);
    doc.text(EDITION.version, xTitre + doc.getTextWidth('AN-NOUR ') , 25);
    doc.setTextColor(255, 255, 255);
    police('normal');
    doc.setFontSize(8);
    doc.text(ajuste(`« ${EDITION.theme} »`, 92, 2, 8, 6.5).lignes, xTitre, 31, { lineHeightFactor: 1.3 });

    police('bold');
    doc.setFontSize(11);
    doc.text(t("REÇU D'INSCRIPTION"), W - M, 18, { align: 'right' });
    police('normal');
    doc.setFontSize(7.5);
    doc.text(t(emissionRecu()), W - M, 23.5, { align: 'right' });

    // ===== IDENTIFICATION : QR, matricule, nom, paiement, photo =====
    let y = 54;
    const qrTaille = 46;
    doc.setDrawColor(BLEU[0], BLEU[1], BLEU[2]);
    doc.setLineWidth(0.6);
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(M, y, qrTaille + 6, qrTaille + 6, 3, 3, 'FD');
    if (qr) doc.addImage(qr, 'PNG', M + 3, y + 3, qrTaille, qrTaille);
    // Légende en pastille sous le QR
    police('bold');
    doc.setFontSize(6.5);
    const legende = t("SCANNEZ-MOI À L'ACCUEIL");
    const lLegende = doc.getTextWidth(legende) + 6;
    remplir(BLEU);
    doc.roundedRect(M + (qrTaille + 6 - lLegende) / 2, y + qrTaille + 3.5, lLegende, 5, 2.5, 2.5, 'F');
    doc.setTextColor(255, 255, 255);
    doc.text(legende, M + (qrTaille + 6) / 2, y + qrTaille + 6.9, { align: 'center' });

    const xId = M + qrTaille + 14;
    police('semibold');
    doc.setFontSize(7.5);
    couleur(GRIS);
    doc.setCharSpace(0.4);
    doc.text('MATRICULE', xId, y + 8);
    doc.setCharSpace(0);
    mono();
    doc.setFontSize(17);
    couleur(BLEU);
    doc.text(matricule || '—', xId, y + 16);

    const prenom = (data.personalInfo.prenom || '').trim();
    const nom = (data.personalInfo.nom || '').trim().toUpperCase();
    police('normal');
    couleur(ENCRE);
    const largeurId = W - M - 34 - xId;
    // Prénom puis nom : 13,5 mm de haut au total, deux lignes au plus chacun
    let yNom = y + 23;
    for (const [texte, style] of [[prenom, 'normal'], [nom, 'bold']] as const) {
      police(style);
      const { lignes, corps } = ajuste(texte, largeurId, 1, 14, 11);
      const bloc = lignes[0]?.endsWith('…') ? ajuste(texte, largeurId, 2, 9.5, 7.5) : { lignes, corps };
      doc.text(bloc.lignes, xId, yNom, { lineHeightFactor: 1.15 });
      yNom += bloc.lignes.length > 1 ? bloc.corps * 0.353 * 2.4 : 6.5;
    }

    const paiement = paiementRecu(data.paymentStatus);
    const ton = TONS[paiement.ton];
    police('bold');
    doc.setFontSize(8);
    const libellePaiement = t(`●  ${paiement.libelle}`);
    const lPaiement = Math.min(doc.getTextWidth(libellePaiement) + 8, largeurId);
    remplir(ton.fond);
    doc.roundedRect(xId, y + 38, lPaiement, 7, 3.5, 3.5, 'F');
    couleur(ton.texte);
    doc.text(libellePaiement, xId + 4, y + 42.6);

    // Photo (si disponible) ou cadre neutre
    const xPhoto = W - M - 30;
    doc.setDrawColor(209, 213, 219);
    doc.setLineWidth(0.4);
    remplir(FOND);
    doc.roundedRect(xPhoto, y, 30, 38, 2.5, 2.5, 'FD');
    if (photo) {
      photoCouverture(doc, photo, 'photo', xPhoto + 0.8, y + 0.8, 28.4, 36.4, 2);
    } else {
      police('normal');
      doc.setFontSize(7);
      couleur(GRIS);
      doc.text('Photo', xPhoto + 15, y + 18, { align: 'center' });
      doc.text(t("d'identité"), xPhoto + 15, y + 22, { align: 'center' });
    }

    // ===== SECTIONS =====
    const titreSection = (texte: string, yTitre: number) => {
      police('extrabold');
      doc.setFontSize(9.5);
      couleur(BLEU);
      doc.setCharSpace(0.5);
      doc.text(t(texte.toUpperCase()), M, yTitre);
      doc.setCharSpace(0);
      remplir(ANIS);
      doc.rect(M, yTitre + 1.8, 14, 0.9, 'F');
    };

    y = 122;
    titreSection('Participant', y);
    const champs = champsParticipant({
      sexe: data.personalInfo.sexe,
      dateNaissance: data.personalInfo.dateNaissance,
      age: data.personalInfo.age,
      niveauAcademique: data.personalInfo.niveauAcademique,
      communeHabitation: data.personalInfo.communeHabitation,
      dortoir: data.dormitoryInfo.dortoir,
      contactParent: data.personalInfo.contactParent,
    });
    const colonne = (W - 2 * M - 8) / 2;
    champs.forEach((c, i) => {
      const x = M + (i % 2) * (colonne + 8);
      const yc = y + 9 + Math.floor(i / 2) * 11;
      police('normal');
      doc.setFontSize(7);
      couleur(GRIS);
      doc.text(t(c.libelle), x, yc);
      police('semibold');
      couleur(ENCRE);
      const { lignes } = ajuste(c.valeur, colonne - 2, 1, 10, 7.5);
      const serre = lignes[0]?.endsWith('…') ? ajuste(c.valeur, colonne - 2, 2, 7.5, 6.5).lignes : lignes;
      doc.text(serre, x, serre.length > 1 ? yc + 3.4 : yc + 5, { lineHeightFactor: 1.15 });
      doc.setDrawColor(229, 231, 235);
      doc.setLineWidth(0.2);
      doc.line(x, yc + 7.5, x + colonne, yc + 7.5);
    });

    y = 122 + 9 + Math.ceil(champs.length / 2) * 11 + 8;
    titreSection('Votre séjour', y);
    const cartes = [
      { titre: 'Dates', texte: `Du ${EDITION.dates}` },
      { titre: 'Lieu', texte: EDITION.lieu },
      { titre: 'Arrivée', texte: EDITION.arrivee },
    ];
    const lCarte = (W - 2 * M - 8) / 3;
    cartes.forEach((c, i) => {
      const x = M + i * (lCarte + 4);
      remplir(FOND);
      doc.roundedRect(x, y + 5, lCarte, 19, 2, 2, 'F');
      remplir(ANIS);
      doc.rect(x, y + 5, 1.4, 19, 'F');
      police('semibold');
      doc.setFontSize(6.5);
      couleur(GRIS);
      doc.text(t(c.titre.toUpperCase()), x + 4.5, y + 10.5);
      police('bold');
      couleur(ENCRE);
      doc.text(ajuste(c.texte, lCarte - 7, 2, 8.5, 6.5).lignes, x + 4.5, y + 15.5);
    });
    police('normal');
    doc.setFontSize(8.5);
    couleur(ENCRE);
    police('bold');
    doc.text(t('À apporter :'), M, y + 31);
    police('normal');
    doc.text(ajuste(A_APPORTER, W - 2 * M - 22, 1, 8.5, 7).lignes, M + 21, y + 31);

    y += 42;
    titreSection('Comment utiliser ce reçu', y);
    const lEtape = (W - 2 * M - 8) / 3;
    ETAPES_RECU.forEach((e, i) => {
      const x = M + i * (lEtape + 4);
      remplir(BLEU);
      doc.circle(x + 3.5, y + 10, 3.5, 'F');
      police('bold');
      doc.setFontSize(8.5);
      doc.setTextColor(255, 255, 255);
      doc.text(String(i + 1), x + 3.5, y + 11.2, { align: 'center' });
      couleur(ENCRE);
      doc.text(t(e.titre), x + 9, y + 10.5);
      police('normal');
      doc.setFontSize(7.5);
      couleur(GRIS);
      doc.text(doc.splitTextToSize(t(e.texte), lEtape - 10).slice(0, 3), x + 9, y + 15);
    });

    // Filigrane du logo
    if (logo) {
      doc.setGState(new GState({ opacity: 0.05 }));
      doc.addImage(logo.data, 'PNG', W - M - 70, H - 65, 70, 70 / logo.ratio, 'logo-annour', 'FAST');
      doc.setGState(new GState({ opacity: 1 }));
    }

    // ===== PIED DE PAGE =====
    const yPied = H - 20;
    doc.setDrawColor(BLEU[0], BLEU[1], BLEU[2]);
    doc.setLineWidth(0.4);
    doc.line(M, yPied, W - M, yPied);
    police('bold');
    doc.setFontSize(7.5);
    couleur(ENCRE);
    doc.text(t(`Séminaire An-Nour ${EDITION.version}`), M, yPied + 5);
    police('normal');
    couleur(GRIS);
    doc.text(t(` · AEEMCI · ${EDITION.site}`), M + doc.getTextWidth(t(`Séminaire An-Nour ${EDITION.version}`)) + 0.5, yPied + 5);
    doc.setFontSize(7);
    doc.text(t('Ce reçu ne contient aucune donnée de santé. QR code : matricule du séminariste.'), M, yPied + 9.5);
    doc.text('Contacts', W - M, yPied + 5, { align: 'right' });
    police('bold');
    couleur(ENCRE);
    doc.text(EDITION.telAccueil, W - M, yPied + 9.5, { align: 'right' });

    doc.save(nomFichierRecu(matricule));
  },
};

export default PDFGenerator;
