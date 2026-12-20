# FanSight

App web (PWA) de scores en direct et d'actualités sportives, multisport, en français : football (Premier League, Liga, Ligue 1, Ligue des champions, Serie A, Bundesliga), NBA, NFL, MLB et NHL. L'utilisateur choisit ses clubs et ses ligues ; tout reste sur l'appareil, sans compte.

- **En ligne :** https://yancey15793-sys.github.io/fansight-pwa-/ (à installer sur l'écran d'accueil depuis Safari : Partager, puis « Sur l'écran d'accueil »).
- **Technique :** un seul `index.html` en JavaScript sans framework, un service worker (`sw.js`) et un proxy Cloudflare (`worker.js`). Données : API publique d'ESPN et flux RSS des médias.
- **Tests :** `cd tests && npm ci && npm test` (vérifications de base, proxy, et app dans Chromium sur données figées).
- **Documentation :** `CLAUDE.md` (passation et architecture), `DESIGN.md` (design system), `FANSIGHT_AUDIT.md` et `FANSIGHT_ARCHITECTURE_PROPOSAL.md` (audit technique et plan).
