# Je reviens en France ? · Liste d'attente

Mini-site mobile de pré-inscription (pas de réservation) + page admin `/admin`.

## Personnaliser
Variables d'environnement (ou directement `config.js`) :

| Variable | Exemple |
|---|---|
| `STUDIO_NAME` | `Lash Studio` |
| `INSTAGRAM` | `lash.studio` (sans @) |
| `VILLES` | `Paris` (plusieurs : `Paris,Lyon`) |
| `VILLE_AUTRE` | `oui` pour proposer « Autre » avec un champ libre |
| `ADMIN_PASSWORD` | mot de passe de `/admin` (obligatoire, sinon l'admin est désactivé) |
| `DATABASE_URL` | URL PostgreSQL (en ligne). Sans elle : fichier SQLite local `data/inscriptions.db` |
| `PGSSL` | `true` si la base est chez un autre hébergeur (URL externe) |

La liste des prestations et des dispos se modifie dans `config.js`.

## Lancer en local (Node 22.13+)
```
npm install
ADMIN_PASSWORD=monmotdepasse STUDIO_NAME="Lash Studio" INSTAGRAM=lash.studio VILLES="Paris,Lyon" npm start
```
Puis http://localhost:3000 et http://localhost:3000/admin

## Mettre en ligne (Render)
`render.yaml` crée le site + une base PostgreSQL. Renseigne `ADMIN_PASSWORD` au déploiement.
Important : en ligne, utilise PostgreSQL (le disque des hébergeurs gratuits est effacé à chaque redémarrage).

## Ce qui est fait côté données
- Chaque inscription est enregistrée avec sa date.
- Doublons bloqués par numéro (06…, +33 6…, 0033 6… = même numéro).
- Admin : total, répartition par prestation / ville / dispo, liste avec recherche, suppression, export CSV (compatible Excel FR).
- RGPD : consentement obligatoire, page `/confidentialite`, lien « Supprimer mes infos » (lien personnel, efficace immédiatement), anti-robots, admin non indexé.
