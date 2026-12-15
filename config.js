// ─────────────────────────────────────────────────────────────
//  À PERSONNALISER — tout le texte « métier » du site est ici.
//  Chaque valeur peut aussi être définie par variable d'environnement.
// ─────────────────────────────────────────────────────────────
const env = process.env;

module.exports = {
  // Nom du studio et compte Instagram (sans @)
  studioName: env.STUDIO_NAME || '[NOM DU STUDIO]',
  instagram: (env.INSTAGRAM || 'ton_insta').replace(/^@/, ''),

  // Villes proposées
  villes: (env.VILLES || 'Paris').split(',').map(s => s.trim()).filter(Boolean),
  // Proposer « Autre » (champ libre) ? Mettre VILLE_AUTRE=oui pour l'activer
  villeAutre: env.VILLE_AUTRE === 'oui',

  // Prestations proposées à l'écran 1  [AJUSTER LA LISTE]
  prestations: [
    { id: 'extension-cils', titre: 'Extension de cils' },
    { id: 'lash-lift', titre: 'Lash lift' },
    { id: 'brow-lift', titre: 'Brow lift' },
    { id: 'taches-rousseur', titre: 'Taches de rousseur' },
  ],

  // Disponibilités (écran 3)
  dispos: [
    { id: 'semaine', titre: 'En semaine' },
    { id: 'week-end', titre: 'Le week-end' },
    { id: 'flexible', titre: 'Flexible' },
  ],
};
