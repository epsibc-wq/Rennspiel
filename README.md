# 🏁 RENNSPIEL — made by epsimc

Ein komplettes 3D-Browser-Rennspiel in **einer statischen Web-App** (kein Build-Schritt, keine externen CDN-Abhängigkeiten — Three.js r149 und PeerJS 1.5.4 liegen lokal unter `js/vendor/`).

## Spielen

Einfach `index.html` über einen Static-Host öffnen (z. B. **Cloudflare Pages**): Repo mit Cloudflare verbinden (Direct Upload oder Git-Integration), Output-Root `/` — fertig.

## Modi

| Modus | Beschreibung |
|---|---|
| **Singleplayer** | 3 Strecken, 3 Runden, 1–15 Bots wählbar, Bot-Stärke: Anfaänger / Fahrer / Profi / Legende |
| **Multiplayer** | Raum-Code (4 Zeichen) erstellen oder beitreten; zweiter Spieler tritt bei → Start automatisch; optionale Bots (0–15) per Slider. Host-authoritativ, PeerJS-Cloud als Signaling. |
| **Garage** | 5 Fahrzeuge (Freischaltung über Credits), Lackierung (Farbe + Finish), Felgen, Scheiben, Heckflügel, Unterboden-Glow — alles live im 3D-Preview |
| **Optionen** | Qualität, Spiegelung, Nebel (+Dichte), Bloom, Motion Blur, Color-Grading, Sound |

## Fortschritt

Zeiten und Podest-Plätze geben **Credits** → bessere Autos kaufen. Profil + Einstellungen werden lokal gespeichert (`localStorage`).

## Strecken

- **SONNEN-RING** — Tag, Oval mit Schikane
- **NEON-SCHLEIFE** — Nacht, City mit Haarnadel
- **ALPENJÄGER** — Dämmerung, Bergpass

## Technik

Prozedurale Geometrie & Instancing · PBR-Materials (`MeshStandardMaterial`/`MeshPhysicalMaterial` mit Clearcoat) · **prozedurale Textur-Bibliothek** (`js/textures.js`, alles Canvas-generiert ohne externe Assets): Asphalt mit Korn/Flicken/Rissen/Reifenspuren, Baum-Rinde, Blatt-Speckle, Fassaden mit emissiven Fenstern, Fels, Carbon-Woven, Reifenlauffläche, Startnummern-Decals + „made by epsimc“-Schriftzug, Sponsor-Banner, Wolken · planare Spiegelung (Render-Target-Mirror) · Emissive-Lighting + Bloom · Volumetric-Fog-Anmutung (FogExp2 + additive Lichtkegel + Bodennebel) · Motion Blur + Color-Grading als Composite-Pass · adaptive Qualität.

## Steuerung

WASD / Pfeiltasten · Leertaste Handbremse · R zurück · Esc Menü · M Motor (an/aus) · F Kamera · Enter Gas (Demo/Test)

## Credit

Made by **epsimc** — alle Daten in diesem Repo.