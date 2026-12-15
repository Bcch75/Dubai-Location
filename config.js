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
    { id: 'cil-a-cil', titre: 'Extensions cil à cil', desc: 'Naturel, effet mascara' },
    { id: 'volume-russe', titre: 'Volume russe', desc: 'Regard intense' },
    { id: 'mixte', titre: 'Mixte', desc: 'Entre naturel et volume' },
    { id: 'remplissage', titre: 'Remplissage', desc: 'Entretien de vos extensions' },
    { id: 'brow-lift', titre: 'Brow lift', desc: 'Sourcils disciplinés' },
    { id: 'rehaussement', titre: 'Rehaussement de cils', desc: 'Sublime vos cils naturels' },
  ],

  // Disponibilités (écran 3)
  dispos: [
    { id: 'semaine', titre: 'En semaine', desc: 'Du lundi au vendredi' },
    { id: 'week-end', titre: 'Le week-end', desc: 'Samedi ou dimanche' },
  ],
};
