# Nasazení na Vercel

Na Vercel jde **portál** (statický web s hrami) i **API** (funkce `api/index.js`,
viz níž). Realtime a worker tam neběží; co to znamená pro hráče, je v „Co na
Vercelu chybí".

## Nastavení projektu

Naimportuj repozitář ve Vercelu a nech všechno na výchozích hodnotách.
Zbytek si řekne `vercel.json` v kořeni:

> **Root Directory musí zůstat kořen repa.** Vercel čte `vercel.json` právě
> z něj. Když se při importu vybere podadresář (třeba `apps/api`, který
> Vercel v monorepu rád nabídne sám), kořenový `vercel.json` se přeskočí
> a nasazení spadne — viz „Když build spadne" níž.

| Volba | Hodnota | Proč |
|---|---|---|
| Root Directory | `.` (kořen repa) | `vercel.json` počítá cesty od kořene; podadresář by build rozbil |
| Framework Preset | Other | monorepo s vlastním buildem, ne detekovaný Vite v kořeni |
| Install Command | `pnpm install --frozen-lockfile` | z `vercel.json` |
| Build Command | `pnpm --filter @vevit-games/portal build` | z `vercel.json` |
| Output Directory | `apps/portal/dist` | z `vercel.json` |

Verzi pnpm si Vercel vezme z `packageManager` v kořenovém `package.json`,
verzi Node z `engines.node` (>= 22). Portál si adresu API drží natvrdo jako
`/api`; proměnné prostředí potřebuje jen API (viz „API jako funkce").

## API jako funkce

API (Fastify) běží na Vercelu jako jediná funkce `api/index.js`. `vercel.json`
mu přepisuje všechno pod `/api/*`, takže je na stejné adrese jako portál
a cookie `__Host-vvfsession` funguje bez dalšího nastavení.

**Soubor `api/index.js` je generovaný** a patří do repa. Vercel zpracovává
funkce odděleně od build příkazu portálu, takže ho nemá z čeho vyrobit. Po
změně čehokoli v `apps/api/src` (nebo v `packages/rules`, `packages/engine`)
spusť:

```
pnpm build:api      # přegeneruje api/index.js (esbuild, vše zabalené dovnitř)
```

`pnpm check` selže, když je soubor zastaralý.

Proměnné prostředí v projektu na Vercelu (Production):

| Proměnná | Hodnota |
| --- | --- |
| `DATABASE_URL` | Supabase → Connect → **Transaction pooler** (port 6543), na konec přidej `?sslmode=no-verify`. Povinná, bez ní funkce nenastartuje. |
| `DATABASE_SCHEMA` | `games` (výchozí, lze vynechat) |
| `SESSION_SECRET` | `openssl rand -hex 64` (povinná) |
| `RT_TICKET_SECRET` | `openssl rand -hex 32` (povinná) |
| `GAMES_SSO_SECRET` | stejný jako ve vevit.cz, aspoň 32 znaků |
| `PORTAL_URL` | `https://www.vevit.fun/` |
| `GAMES_SSO_ISSUER_URL` | jen když se liší od `https://www.vevit.cz/account/api/games-sso` |

Po změně proměnných je potřeba nové nasazení.

Na co si dát pozor:

- **Jedna adresa pro přihlášení.** Cookie se stavem přihlášení je vázaná na
  adresu, kde se přihlášení začalo. `GAMES_URL` ve vevit.cz musí být ta
  samá, ze které hráč přihlášení začíná (`https://www.vevit.fun`). Z jiné
  domény (třeba `games.vevit.cz`) přihlášení skončí chybou 401.
- **Omezovače a ticket ledger jsou v paměti jedné instance.** Vercel jich
  může spustit víc, takže limity na IP platí na instanci, ne celkem. Přihlášení
  tím nijak neslábne (hlídá ho podepsaný ticket a cookie), jen omezovač je
  hrubší.
- **Databáze přes pooler.** Funkce drží nejvýš 2 spojení na instanci
  (`DATABASE_POOL_MAX`).
- **Realtime (multiplayer) a worker** na Vercelu nejsou.

## Co dělá `vercel.json`

**Přepis na `index.html`.** Portál si cesty řeší sám (`/cs/had`,
`/cs/kategorie/arkady`, `/cs/nastaveni`), server o nich nic neví. Bez přepisu
by přímé otevření odkazu nebo obnovení stránky skončilo na 404. Statické
soubory se hledají dřív než přepisy, takže `/assets/*`, `/fonts/*`, `sw.js`
ani `offline.html` tím neproteče.

**`/api` je z přepisu vynechané schválně.** Má vrátit 404, ne stránku portálu.
Klient v `apps/portal/src/lib/api.ts` si s tím poradí: každý požadavek má
časový limit 6 s a při jakékoliv chybě spadne do lokálního režimu.

**Hlavičky.** Assety mají v názvu obsahový hash, takže se cachují napořád.
`sw.js` a `offline.html` se naopak nesmí cachovat — service worker by po
nasazení dál řídil starou verzi portálu.

## Co na Vercelu chybí

- **Multiplayer nefunguje** — potřebuje `apps/realtime`.
- **Worker** (denní výzvy a úklid) tu neběží. Denní výzva funguje, protože
  její seed se odvozuje z data, ne ze serveru.
- Bez nastavené `DATABASE_URL` funkce nenastartuje (nechtěně by jinak
  ukládala hráče jen do paměti).

Kompletní provoz na vlastním serveru popisuje [ops/RUNBOOK.md](../ops/RUNBOOK.md).

## Když build spadne

### `No Output Directory named "dist" found after the Build completed`

Build proběhl, ale Vercel hledá výstup jinde, než kam vede `vercel.json` —
skoro vždycky proto, že **Root Directory ukazuje do podadresáře**, takže se
kořenový `vercel.json` vůbec nenačetl a `outputDirectory` spadlo na výchozí
`dist`.

Poznat to jde z instalační části logu. Vypsané závislosti patří tomu projektu,
ve kterém Vercel stojí:

```
+ @vevit-games/engine 0.1.0 <- ../../packages/engine
+ @vevit-games/rules 0.1.0 <- ../../packages/rules
+ fastify 5.12.4
```

`fastify` má z celého repa jenom `apps/api` — tohle je tedy `apps/api`, ne
kořen. Portál by na jeho místě vypsal `react`, `react-dom` a `@vevit-games/ui`.
Napovídá i prefix `../..` u průběhu instalace: pnpm běží dva adresáře hluboko.

Náprava v Project Settings → Build & Deployment:

1. **Root Directory** vyprázdnit (kořen repa).
2. Zrušit ruční přepisy u **Build Command**, **Install Command** i **Output
   Directory** — všechno tři si řekne `vercel.json`. Dokud v dashboardu něco
   přebývá, není jasné, co vlastně platí.

Root Directory na `apps/portal` **nestačí**: build by prošel, ale bez
`vercel.json` by chyběly přepisy cest a přímé otevření `/cs/had` by skončilo
na 404. Kdyby to někdy bylo potřeba, musí se `vercel.json` přesunout tam.

## Ověření po nasazení

```bash
BASE_URL=https://<tvoje-adresa> pnpm smoke
```

Projede v prohlížeči domovskou stránku, offline stránku i každou hru a selže
na jakékoliv chybě v konzoli.
