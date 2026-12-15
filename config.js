// ─────────────────────────────────────────────────────────────
//  À PERSONNALISER — tout le texte « métier » du site est ici.
//  Chaque valeur peut aussi être définie par variable d'environnement.
// ─────────────────────────────────────────────────────────────
const env = process.env;

module.exports = {
  // Nom du studio et compte Instagram (sans @)
  studioName: env.STUDIO_NAME || '[NOM DU STUDIO]',
  instagram: (env.INSTAGRAM || 'ton_insta').replace(/^@/, ''),

  // Villes proposées (« Autre » est ajouté automatiquement)
  villes: (env.VILLES || '[VILLE 1],[VILLE 2]').split(',').map(s => s.trim()).filter(Boolean),

  // Prestations proposées à l'écran 1  [AJUSTER LA LISTE]
  prestations: [
    { id: 'cil-a-cil', titre: 'Extensions cil à cil', desc: 'Naturel, effet mascara' },
    { id: 'volume-russe', titre: 'Volume russe', desc: 'Regard intense' },
    { id: 'mixte', titre: 'Mixte', desc: 'Le meilleur des deux' },
    { id: 'remplissage', titre: 'Remplissage', desc: 'On remet tout à niveau' },
    { id: 'brow-lift', titre: 'Brow lift', desc: 'Sourcils disciplinés' },
    { id: 'rehaussement', titre: 'Rehaussement de cils', desc: 'Tes cils, en mieux' },
  ],

  // Disponibilités (écran 3)
  dispos: [
    { id: 'semaine', titre: 'En semaine', desc: 'Du lundi au vendredi, en journée' },
    { id: 'week-end', titre: 'Week-end', desc: 'Samedi ou dimanche' },
    { id: 'soiree', titre: 'En soirée', desc: 'Après le boulot' },
  ],
};
