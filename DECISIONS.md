# Architektonická rozhodnutí

Formát: ID, kontext, rozhodnutí, důsledky.

---

## D-001 — Samostatné repo místo monorepa

**Kontext.** Zadání popisuje `ve-vit-web-monorepo` s `proxy.ts`, sdílenou auth vrstvou
a Supabase migracemi. Repozitář `VEDRY32/VeVit-fun` byl při zahájení prázdný
(0 commitů, 0 souborů).

**Rozhodnutí.** Stavíme samostatný pnpm workspace v kořeni tohoto repa. Struktura
z promptu (sekce 11) je zachována, jen bez obalového adresáře `games/` — ten by
byl v dedikovaném repu nadbytečný.

**Důsledky.** Integrace s vevit.cz se řeší až při existenci monorepa, přes
adaptér v `apps/api/src/auth/`. Nic v kódu nepředpokládá konkrétní monorepo cesty.

---

## D-002 — Doména vevit.fun, ne vevit.cz/cs/games

**Kontext.** Zadání mluví o `vevit.cz/cs/games` a Vercel rewrite. Uživatel zadal
doménu **www.vevit.fun**.

**Rozhodnutí.** Portál běží na vlastní doméně `vevit.fun`. Vercel rewrite
z hlavního webu tím odpadá; zůstává jako volitelná budoucí varianta.

**Důsledky.** Cookie `__Host-vvsession` se mezi doménami nepřenese. SSO proto
funguje přes **cross-site session bridge**: vevit.cz vydá krátkodobý podepsaný
ticket, vevit.fun ho vymění za vlastní cookie `__Host-vvfsession` (SameSite=Lax,
Secure, HttpOnly). Do doby, než monorepo existuje, běží lokální účty přes stejné
rozhraní — kód auth vrstvy je na zdroji identity nezávislý.
Riziko rewrite → externí origin (přeposílání cookies) tím zaniká.

---

## D-003 — Node 22 místo Node 24

**Kontext.** Zadání předpokládá Node 24; v prostředí je Node 22.22.2.

**Rozhodnutí.** `engines.node: ">=22"`. Nepoužíváme nic, co je jen v Node 24.

**Důsledky.** Docker image `node:22-alpine`; přechod na 24 je jednořádková změna.

---

## D-004 — Auth jako adaptér, ne přímá závislost

**Rozhodnutí.** `apps/api/src/auth/` definuje rozhraní `SessionStore` a
`IdentityProvider`. Implementace: `LocalIdentityProvider` (vlastní účty, Argon2id)
a `VevitSsoProvider` (výměna ticketu z vevit.cz). Volba přes `AUTH_PROVIDER` v `.env`.

**Důsledky.** Vývoj nečeká na SSO. Přepnutí na produkční SSO nemění nic ve hrách
ani v portálu.

---

## D-005 — Realtime: čisté `ws`, ne Colyseus

**Kontext.** Zadání nechává volbu na nás.

**Rozhodnutí.** Vlastní room vrstva nad `ws`.

**Zdůvodnění.**
1. Potřebujeme **binární delta protokol** s viditelností podle zorného pole
   (Buňky.io, Hadi.io). Colyseus má vlastní schema/patch systém, který bychom
   u těchto her stejně obcházeli.
2. **Rollback netcode** u Rvačky vyžaduje kontrolu nad frontou vstupů a
   re-simulací; Colyseus je stavěný na state-sync, ne na lockstep/rollback.
3. Autorizace ticketem a `Origin` kontrola je v `ws` triviální.
4. O ~180 kB menší server a nulová závislost na cizím release cyklu.

**Cena.** Musíme si sami napsat matchmaking, reconnect a room lifecycle —
to je `packages/net` + `apps/realtime/src/rooms/`.

---

## D-006 — Vlastní binární kodér místo msgpack

**Rozhodnutí.** `packages/net/src/codec.ts` — schema-driven kodér nad `DataView`
(u8/u16/i16/f32/varint/string/array/delta-of-previous-state).

**Zdůvodnění.** Herní zprávy mají pevné schéma. Vlastní kodér je pro tento tvar dat
2–4× menší než msgpack a nepotřebuje slovník klíčů v každém rámci. msgpack by dával
smysl u proměnlivých struktur, které tu nemáme.

---

## D-007 — Canvas 2D jako výchozí, PixiJS a Planck.js jen kde je potřeba

**Rozhodnutí.** Jádro enginu je rendererově agnostické (`RenderTarget`), výchozí
implementace Canvas 2D. PixiJS se lazy-loaduje jen u Buňky.io, Hadi.io, Rytmoskok,
Válka panáčků. Planck.js jen u Ježčích dělostřelců, Panáčků: aréna, Magnetky.

**Důsledky.** Většina her má chunk hluboko pod limitem 250 kB gz; těžké závislosti
platí jen ty hry, které je opravdu potřebují.

---

## D-008 — Validace skóre přehráním replaye

**Rozhodnutí.** Deterministické hry posílají `ReplayLog` (seed + komprimované
delta vstupů). Server přehraje headless přes stejný `@vevit-games/rules` modul
a uzná skóre jen při shodě. Nedeterministické hry: sanity limity + statistika.

**Důsledky.** Herní logika **nesmí** sahat na DOM, `Math.random`, `Date.now`.
Vynucuje ESLint pravidlo `no-restricted-globals` + `no-restricted-properties`
v `packages/rules` a `titles/*/logic`.

---

## D-009 — Databáze: Postgres schéma `games`, přístup jen přes API

**Rozhodnutí.** Migrace v `apps/api/migrations/*.sql`, kompatibilní se Supabase
(schéma `games`, `user_id text`, RLS zapnuté a **deny-all** pro `anon`
a `authenticated`; zapisuje jen service role). Odpovědi slovních her jsou
v samostatné tabulce `games.daily_answers` bez jakékoliv grant pro anon role.

**Důsledky.** Klient nikdy nemluví se Supabase přímo. Lokální vývoj používá
tentýž Postgres z Docker Compose.

---

## D-010 — Fixed-point matematika v hodnocených a online hrách

**Rozhodnutí.** `packages/engine/src/math/fixed.ts` — Q16.16 s celočíselnými
operacemi. Povinné v logice her s replay validací nebo online režimem
(Kostkopád, Rvačka, Válka panáčků, Odpal, Běžec, Mávník, Rytmoskok, Cihlobijec).
Ostatní singleplayer hry (Sudoku, Pexeso, Osmisměrka…) jsou diskrétní a float
v nich nehrozí.

---

## D-011 — Písma self-hostovaná, žádné Google Fonts CDN

**Rozhodnutí.** Bricolage Grotesque (OFL), Atkinson Hyperlegible Next (OFL),
Pixelify Sans (OFL) se stahují build skriptem do `apps/portal/public/fonts`
a servírují z vlastní domény.

**Zdůvodnění.** CSP bez cizích originů, GDPR, žádný render-blocking third party.
Fallback stack je definován v tokenech, takže portál je čitelný i bez písem.

---

## D-012 — Názvosloví a IP

**Rozhodnutí.** V celém repu (kód, slugy, URL, testy, commity) se používají
**výhradně** názvy z katalogu zadání. Chráněné názvy originálů se neobjevují
ani v komentářích. Slugy jsou bezdiakritické ASCII varianty českých názvů
(`kostkopad`, `petipismenka`, `hledac-min`).

**Vynuceno.** `scripts/check-ip.mjs` v CI prochází repo na seznam zakázaných
řetězců a selže při nálezu.

---

## D-013 — Pravidla her mají vlastní vstupní body, ne společný barrel

**Kontext.** `@vevit-games/rules` původně re-exportoval všechny hry z jednoho
`index.ts`. Při třetí a páté přidané hře se srazily názvy: `COLS`/`ROWS`/`Cell`
mezi Kostkopádem a Čtyřmi v řadě, pak `FIELD_W`/`FIELD_H` mezi Cihlobijcem
a Invazí. Katalog má mít 57 her, takže další kolize byly jistota.

**Rozhodnutí.** Každá hra má `packages/rules/src/<slug>/index.ts` a importuje
se jako `@vevit-games/rules/<slug>`. Hlavní barrel drží jen to, co je opravdu
společné — `input-bits` a `validate`.

**Důsledky.**
- Hry můžou pojmenovat konstanty přirozeně (`FIELD_W`, `COLS`) bez předpon.
- Import napoví, odkud pravidla pocházejí: `from '@vevit-games/rules/invaze'`.
- Bundler nemusí z barrelu nic ořezávat — titul si stáhne jen svou hru.
- Cena: přibyl jeden soubor na hru a wildcard v `exports`, `paths` i aliasech
  Vite a Vitest.

**Poznámka.** `CTYRI_COLS`/`CTYRI_ROWS` z Čtyř v řadě zůstávají s předponou;
přejmenování zpátky by teď měnilo API bez užitku.

---

## D-014 — Determinismus hlídá skript, ne ESLint pravidlo

**Kontext.** Zadání (sekce 4) žádá ESLint pravidlo, které v herní logice
zakáže `Math.random` a `Date.now`.

**Rozhodnutí.** Stejnou práci dělá `scripts/check-determinism.mjs`, který běží
v `pnpm check` před každým buildem.

**Zdůvodnění.**
1. Vlastní ESLint pravidlo by znamenalo plugin, jeho build a konfiguraci
   flat configu — víc pohyblivých částí než samotná kontrola.
2. Skript rozlišuje **logiku od vykreslování**: `performance.now` je
   v rendereru v pořádku (animace nejsou logika), ale `Math.random` není
   nikde, protože by rozbil i reprodukovatelnost attract ukázek a screenshotů.
   Tohle rozlišení se v ESLintu vyjadřuje hůř než deseti řádky kódu.
3. Výjimky jsou v jednom seznamu **s důvodem**; `eslint-disable` komentáře
   po repu se hůř kontrolují.

**Důsledky.** Editor porušení nezvýrazní za běhu — projeví se až při
`pnpm check`. Kdyby to začalo vadit, pravidlo jde doplnit později; skript
zůstane jako záchranná síť v CI.

**Co skript odhalil hned při zavedení:** Pasiánsy si při stisku ukládaly
`performance.now()` do pole, které se nikdy nečetlo.

## D-015 — Design tokeny: téměř černá, smaragd, oranžová, Inter

**Stav:** přijato

**Kontext:** zadání portálu uvádělo tmavomodrou paletu výslovně jako fallback
(„pokud monorepo obsahuje brand tokeny VeVit, použij je"). Zadavatel dodal
brand tokeny VeVit Games: pozadí `#08090C`, povrch `#111318`, primární
`#10B981`, sekundární `#F97316`, písmo Inter, škála odsazení po 4 px,
rádiusy 6/8/12/16 a specifikace tlačítka, pole a karty.

**Rozhodnutí:** tokeny se přebírají jako závazné. Tmavomodrá paleta
(`#0F1C3F` a spol.) z repa mizí úplně, včetně hardcodovaných hexů ve hrách.

**Důsledky:**
- Zdrojem pravdy pro barvy je `packages/engine/src/render/palette.ts`.
  Leží v enginu, protože hry v `titles/` na `@vevit-games/ui` nezávisí —
  kdyby si paleta žila v UI, hry by si dál psaly vlastní hexy a rozjely by se
  při každé změně tokenů. `@vevit-games/ui` paletu jen přebaluje do tokenů.
- `packages/ui/src/styles/tokens.css` je CSS zrcadlo palety. Shodu obou míst
  a kontrast podle WCAG AA hlídá `packages/ui/src/__tests__/tokeny.test.ts`,
  aby se rozjetí poznalo v CI, ne na produkci.
- Barvy kategorií jsou přeladěné pro téměř černé pozadí a všechny drží
  kontrast ≥ 4,5:1. `textMuted` (`#71717A`) na to nedosahuje (4,1:1), používá
  se proto jen pro velký nebo nepodstatný text — test to drží na AA large.
- Písma Bricolage Grotesque, Atkinson Hyperlegible Next a Pixelify Sans
  nahradilo jediné Inter. Stažená písma klesla z ~300 kB na 133 kB.
- Dvě výjimky z palety jsou v kódu okomentované: Piškvorky kreslí na papír
  a Pasiáns na líc karty, tedy na světlý podklad, na kterém jsou herní
  odstíny (laděné na tmu) nečitelné.

## D-016 — Hry si nechávají vlastní názvy

**Stav:** přijato

**Kontext:** zadání oprav žádá přejmenovat Zdvojku na „2048" a označuje
k přejmenování i Mávníka a Pasiáns (bez uvedení nového názvu).

**Rozhodnutí:** názvy zůstávají. Původní zadání portálu to v sekci
o duševním vlastnictví říká přímo: „V UI, URL, metadatech, SEO ani
viditelném kódu nepoužívej chráněné názvy… **Používej názvy z tohoto
dokumentu**." A ten dokument hru jmenuje Zdvojka; „2048" v něm stojí
jen v závorce jako žánrové vysvětlení pro vývojáře, ne jako název pro UI.
Pravidlo je v zadání označené za nepřekročitelné a hlídá ho
`scripts/check-ip.mjs`, takže mu dávám přednost před pozdějším požadavkem.

**Důsledky:**
- Zdvojka, Mávník i Pasiánsy si drží názvy. U Mávníka a Pasiáns navíc
  zadání nový název neuvádí, takže by nebylo ani na co přejmenovat.
- Číslo 2048 zůstává v kódu tam, kam patří věcně: jako hodnota dlaždice
  a podmínka výhry. Na seznam zakázaných slov proto nepatří.
- Pokud zadavatel na přejmenování trvá, je to jeho rozhodnutí o riziku:
  stačí doplnit nové názvy a upravit `check-ip.mjs`. Do té doby platí
  přísnější varianta.

## D-017 — Názvy nových her

**Stav:** přijato

**Kontext:** zadání na jedenáct nových her vyjmenovalo pracovní názvy.
Tři z nich se opírají o cizí značky: „Portály" (Portal je zapsaná známka
Valve), „Vetřelec" (český název filmové série Alien) a „Stick Armies"
(anglický základ sdílí s panáčkovou strategií, která je přímo na seznamu
zakázaných názvů v zadání).

**Rozhodnutí:** hry dostaly vlastní české názvy. Zbylých osm zůstalo, jak
je zadání pojmenovalo — obecná česká slova žádnou známku neporušují.

| Zadání | Název v portálu |
|---|---|
| Portály | **Průchody** |
| Vetřelec | **Nájezdník** |
| Stick Armies | **Panáčci** |

**Důsledky:** mechanika i pocit ze hry zůstávají, mění se jen jméno.
Kontrola `scripts/check-ip.mjs` prochází. Ostatní názvy (Oheň a Voda,
Kostka, Šťastná opice, Lovec území, Super skokan, Útěk, Poslední obrana,
Pouliční bitka) jsou beze změny.

## D-018 — Sdílená plošinovková fyzika a druhý hráč v kontraktu

**Stav:** přijato

**Kontext:** čtyři z nových her jsou z boku s gravitací a dlaždicovou
mapou a jedna je pro dva hráče na jedné klávesnici.

**Rozhodnutí:**
- Fyzika žije v `packages/rules/src/platform`. Kdyby si ji každá hra psala
  sama, rozejde se v detailech, které hráč cítí — výška skoku, klouzání po
  stěně, průchod rohem.
- Druhý vstup je v kontraktu hry jako `GameContext.input2`. Vytváří ho
  portál, a to jen u her, které v manifestu hlásí lokální hru dvou hráčů.

**Důsledky:** hra si nevyrábí vstup ani fyziku sama. U vstupu je to
podmínka toho, aby fungovalo přemapování kláves, dotykový overlay
i nulování stavu při pauze — všechno drží portál.


## D-019 — Kuličkodráha přejímá mechaniku z neověřeně licencovaného dema

**Stav:** nahrazeno rozhodnutím D-020

**Kontext:** zadavatel poskytl kompletní zdrojový kód dema „Skydreams"
(Frank Force, JS1024 2026, copyright autora) a požádal o novou hru
postavenou na jeho mechanice — proceduální generování dráhy s mezerami
a pseudo-3D projekce. Projekt má v `THIRD_PARTY.md` pravidlo „žádný cizí
kód/asset bez ověřené licence, každá položka ověřená před použitím".
Licence tohoto konkrétního dema nebyla ověřena.

**Rozhodnutí:** zadavatel byl na rozpor s pravidlem výslovně upozorněn
před implementací a riziko vědomě přijal. Algoritmus generování dráhy
a technika perspektivní projekce jsou adaptované ze zdroje (viz
`THIRD_PARTY.md`); skoková fyzika je vlastní reinterpretace, ne přepis
originálu — mění hru z automatického odrazu na běžeckou hru s manuálním
skokem, o což si zadavatel řekl zvlášť.

**Důsledky:** `scripts/check-ip.mjs` toto neošetří (hlídá jen chráněné
názvy her, ne provenienci kódu) — kontrola projde bez ohledu na tohle
rozhodnutí. Pokud se do budoucna zjistí, že licence dema use zakazuje,
je třeba `packages/rules/src/kulickodraha` a
`titles/kulickodraha/src/render.ts` přepsat na jinak odvozený algoritmus
nebo hru z katalogu odebrat.

## D-020 — Vlastní 3D renderer a Kuličkodráha bez převzatého kódu

**Stav:** přijato

3D hry kreslí vlastní WebGL2 renderer v `packages/engine/src/render3d`
(low-poly, ploché stínování, instancing, mlha, 2D HUD nad scénou). Žádná
3D knihovna — balík hry má zůstat v jednotkách kB a vzhled jednotný.
Náhledy v katalogu sdílí jeden skrytý WebGL kontext (`withAttractRenderer`),
protože prohlížeč jich dovolí jen kolem šestnácti.

Kuličkodráha dostala vlastní generátor dráhy z úseků (rovinka, slalom,
kameny, rozdvojení, skok, šachovnice, zúžení) s testem projízdnosti a
vykreslení přes tento renderer. Nic z dema podle D-019 v kódu nezůstalo,
riziko z D-019 je tím uzavřené. `rulesVersion` hry se zvedl na 2, staré
replaye se proto už nepřehrávají.


## D-021 — XP a levely

**Stav:** přijato

XP je hodnotná měna, takže ji server počítá sám a dá se vydělat jen
reálným časem u her.

**Křivka (přepsáno 8. 12. 2026):** hráč začíná na levelu 0, první level
stojí 100 XP a každý další je o 10 % dražší (cena levelu L =
`round(100 · 1,1^(L−1))`). Strop levelů není. Denní limity XP jsou zrušené;
proti farmení zbývá exponenciální cena levelů, čas měřený serverem, odečet
překrývajícího se času, minimální doba a skóre, strop délky běhu, pravidlo
nečinnosti a zámek na hráči. Orientačně level 10 ≈ 1 600 XP, level 50 ≈
116 000 XP, level 100 ≈ 13,8 milionu XP. Původní mocninná křivka s limity
(level 100 = 820 000 XP, 700 XP/den) je nahrazená.

XP je úměrné **času změřenému serverem**, ne skóre — skóre by šlo
vylepšovat podvodem a hry by si navzájem nebyly rovné. Doplňují ho
jednorázové bonusy (první hra, denní výzva). Podrobně v `docs/XP.md`.

Ledger je tabulka `games.xp_events` (jeden řádek na běh, `run_id`
unikátní), `games.user_xp.total_xp` je z ní odvozený součet. Klient XP
nikdy neposílá a nemůže je ovlivnit jinak než odehráním běhu.

Neřešeno: **víc účtů jednoho člověka** (zatím vědomě odložené).
Produkční přihlášení: ticket z vevit.cz (`/account/api/games-sso`) vyměněný
na `GET /api/auth/sso`, viz `docs/XP.md`. Vývojové přihlášení
(`POST /api/auth/dev`) je v produkci vypnuté.
Nečinnost: 20 minut bez aktivity hráče = prohra bez skóre a bez XP.


## D-022 — API na Vercelu jako funkce

**Stav:** přijato

Produkční hosting je Vercel + Supabase (sdílená databáze s vevit.cz, schéma
`games`), ne VPS z `ops/`. API proto běží jako jediná Vercel funkce
`api/index.js`, kterou generuje `scripts/build-api-function.mjs` (esbuild,
vše zabalené včetně fastify, pg a pravidel). Soubor je v repu, protože Vercel
sestavuje funkce nezávisle na build příkazu portálu; `pnpm check` hlídá, že je
aktuální. Důsledky: omezovače a ledger tiketů jsou v paměti instance
(přihlášení je chráněné podepsaným ticketem a cookie, takže tím neslábne),
spojení do databáze jdou přes Supabase pooler s malým poolem. Realtime
a worker na Vercelu nejsou. `ops/` zůstává jako popis vlastního provozu.

## D-023 — XP ze her jde i na web (2026-12-08)

Databáze je sdílená s vevit.cz, kde už existuje `public.award_xp` (kniha `xp_ledger`,
`users.xp`, tarifní bonus, vlastní levely). Hry volají tu funkci se zdrojem `games.xp`
a `run_id` jako klíčem, ve stejné transakci jako zápis herního XP.
Důsledek: web ukazuje celkové XP včetně her. Hráč z vevit.cz má jeden sdílený účet: profil
a výsledek ve hrách ukazují XP a level z webu (`users.xp`, `level_thresholds`), herní křivka
se pro něj nepoužije. Změna křivky webu na „level 0, +10 %“ zamítnuta pro tuhle chvíli:
přepočítala by levely stávajícím uživatelům na produkci.
Tarifní bonus pro `games.xp` je vypnutý (XP na webu = XP ve hře); lze přepnout v `xp_rules`.
Zamítnuto: nezávislé součty bez propojení (hráč by měl dvě nesouvisející čísla) a
dodatečné volání po commitu (při chybě by se součty rozešly a opakování by nešlo).

## D-024 — Odhadovací hry vyhodnocuje server kolo po kole (2026-12-09)

**Stav:** přijato

Hry z plánu „10 originálních odhadovacích her“ (Víc nebo míň, Kolik jich je,
Spojky, Emojiflix, dál Hádej rok…) mají odpověď, kterou klient nesmí znát dřív
než po tipu. Replay tu nepomůže a sanity limity by šly obejít vymyšleným skóre.
Proto: obsah je jen v `apps/api/src/quiz/data`, server drží rozehranou hru
v `games.quiz_sessions` (migrace 0005), klient dostane zadání kola bez odpovědi
a po tipu vyhodnocení (`/api/kviz/<hra>/start|answer|session`). Body počítá
jen server; `runs/start` i `runs/submit` tyto hry odmítnou.

- Denní výzva: pořadí položek ze seedu HMAC(tajemství serveru, hra + den),
  takže je stejné pro všechny, ale nedá se spočítat dopředu.
- Žebříček: jen první denní pokus přihlášeného hráče (unikátní index
  `(user_id, game_slug, day) where ranked`). Další pokusy se hrají, ale nepočítají.
- XP: za čas hraní jako u ostatních her; běh založí a uzavře server.
- Odchylka od plánu her: ve Víc nebo míň po odhalení přejde doleva **pravá**
  karta, ne vítězná. Vítěz jen roste, takže po největší obci by byla každá
  další dvojice zadarmo.
- Odchylka od plánu her: hry běží ve VeVit-fun (vevit.fun), ne v `apps/games`
  monorepa vevit.cz — tady už je engine, účty přes vevit.cz, XP a žebříčky.
- Spojky a Emojiflix berou denní sadu z pevně zamíchaného pořadí (kolečko přes
  všech 60 položek), ne z HMAC seedu dne — jinak by se sady opakovaly náhodně.
  Kdo má zdrojáky, pořadí spočítá; obsah je ale ve stejném repu, takže se tím
  nic navíc neprozradí. Zamíchání mřížky Spojek je pořád ze seedu dne.
- Odchylka od plánu her: Emojiflix má adresu `/cs/emojiflix`, ne `/emoji`
  (slug = název hry, jako u ostatních).
- Obsah Spojek (60 sad) a Emojiflixu (60 hádanek + návnady) je koncept od AI;
  před spuštěním ho musí projít člověk (fakta i jednoznačnost skupin).
- Známé limity: denní zadání vidí i host a druhý pokus, takže si ho jde
  „nanečisto“ zahrát a pak hrát hodnoceně (stejně jako u každé sdílené denní
  hádanky; jinak by nešlo „stejné pro všechny“). Hodnocený pokus dohraný po
  půlnoci se do žebříčku nezapíše. Kolik jich je: tip do 20 s od stažení
  obrázku; skript počítající pixely tím nezastavíme.
