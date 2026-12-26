# NUAHo — Movement Animset Studio

Browserové 3D studio pro prototypování humanoidní lokomoce a animací. Aplikace kombinuje interaktivní scénu v Three.js, vlastní locomotion state machine a generátor samostatného Unity balíčku.

## Funkce

- 3D sandbox s humanoidní postavou, interakcemi a testovací překážkovou dráhou.
- Pohybové stavy, blendování animací, skok, pád, podřep, úder a kryt.
- Nastavení kamery, izometrická projekce, přechody kamery a motion blur.
- Animator, katalog animací, nastavení a checklist.
- Režim stavby scény s procedurálními objekty.
- Export Unity balíčku ZIP včetně C# runtime skriptů, editor nástrojů, Animator konfigurace, dokumentace a testů.
- Ukládání nastavení a checklistu lokálně v prohlížeči.

Aplikace je statická klientská SPA. Pro běžný provoz nepotřebuje server, databázi ani API klíč.

## Technologie

- React 19 + TypeScript
- Vite 8
- Three.js
- Tailwind CSS 4
- JSZip
- Lucide

## Lokální spuštění

Požadavky: Node.js 22+ a Bun 1.3.14.

    bun install --frozen-lockfile
    bun run dev

Vite spustí vývojový server na http://localhost:3000.

## Kontrola a produkční build

    bun run lint
    bun run test
    bun run build
    bun run preview

Build se vytvoří do adresáře dist/.

## Ovládání

| Akce | Ovládání |
| --- | --- |
| Pohyb | WASD nebo šipky |
| Běh | Shift |
| Skok | Space |
| Podřep | C |
| Interakce | E |
| Úder | F |
| Kryt | Q |
| Otočení kamery | Z / X |
| Zoom | kolečko myši |
| Reset postavy | Home nebo R podle režimu |
| Pauza / menu | P nebo Escape |
| Zvuk | M |

V hlavním menu lze klávesami 1–5 otevřít jednotlivé nástroje; Enter nebo Space spustí scénu.

## Automatický deploy

Workflow .github/workflows/deploy.yml reaguje na každý push do větve main a také umožňuje ruční spuštění.

Pipeline provede:

1. instalaci závislostí podle bun.lock,
2. TypeScript kontrolu,
3. automatické testy,
4. Vite produkční build,
5. publikaci artefaktu přes GitHub Pages.

Vite používá při GitHub Actions základní cestu /nuaho/; lokální vývoj zůstává na kořenové cestě.

Veřejná adresa: https://akcizur.github.io/nuaho/

## Poznámky

- Uživatelská nastavení se ukládají do localStorage aktuálního prohlížeče.
- Export Unity balíčku se generuje na straně klienta.
- Složka .aistudio/ obsahuje pouze pracovní artefakty a screenshoty vývojového prostředí; do repozitáře se nepřidává.
