# XP a levely

Zkušenosti jsou hodnotná měna, takže se musí dát vydělat jen hraním.
Pravidla jsou v `packages/rules/src/xp` (čistá, testovaná logika),
připisování v `apps/api/src/routes/xp.ts`, tabulky v `migrations/0002_xp.sql`.
Rozhodnutí a zdůvodnění: D-021 v `DECISIONS.md`.

## Levely

Každý hráč začíná na **levelu 0**. První level stojí **100 XP** a každý další
je **o 10 % dražší** než ten předchozí: cena levelu L je `round(100 · 1,1^(L−1))`.
Strop levelů není, denní limit XP také ne. Čím výš, tím je každý krok dražší.

| Level | Cena levelu | XP celkem |
| --- | --- | --- |
| 1 | 100 | 100 |
| 2 | 110 | 210 |
| 3 | 121 | 331 |
| 5 | 146 | 610 |
| 10 | 236 | 1 593 |
| 20 | 612 | 5 726 |
| 30 | 1 586 | 16 447 |
| 50 | 10 672 | 116 387 |
| 75 | 115 627 | 1 270 891 |
| 100 | 1 252 783 | 13 779 607 |

(Ceny se zaokrouhlují po jednotlivých levelech; přesné číslo dává `xpForLevel`
v `curve.ts`.)

## Jak se XP počítají

Klient XP nikdy neposílá, jen dostane odpověď serveru. XP se počítá až
po uznaném odeslání hodnoceného běhu přihlášeného hráče:

```
odehraný čas  = min(čas z klienta, čas změřený serverem + 3 s, strop běhu hry)
                − překryv s už započítaným časem
XP za čas     = váha hry × 10 XP × minuty
+ bonus první hry (100 XP, jednou na hru)
+ bonus denní výzvy (50 XP, jednou za hru a den)
```

Čas měří server (od `runs/start` po `runs/submit`), takže hráč nemůže tvrdit
delší partii, než kolik uplynulo.

## Proti farmení

Denní strop neexistuje. Brání mu tyhle vrstvy:

| Vrstva | Co brání |
| --- | --- |
| Každý level o 10 % dražší | nonstop hraní se s levelem vyplácí čím dál míň |
| Čas měří server | falešné `durationMs` od klienta |
| `credited_until` na hráči | víc karet / her naráz sčítá čas jednou |
| Minimální doba a minimální skóre | okamžité restarty, prázdné partie |
| Strop délky běhu (`maxRunMinutes`) | nechaná běžící partie |
| Pravidlo nečinnosti (20 min) | otevřená karta bez ovládání |
| Bonusy jednou (`xp_claims`) | opakování první hry / denní výzvy |
| Běh se připíše jednou (`run_id` unikátní) | opakované odeslání téhož výsledku |
| Zámek na hráči při výpočtu | souběžná odeslání čtoucí starý stav |
| Režimy bez XP (`editor`, `trenink`) | vlastní úrovně, trénink |
| Označený / zamítnutý běh | podvržené skóre (viz sanity limity v `runs.ts`) |

Bez denního stropu je rychlost omezená jen časem: víc než 1 440 minut za den
nikdo neodehraje a nejvyšší váha hry je 1,3, takže nonstop hráč dostane za den
nejvýš zhruba 19 000 XP. Zbývá riziko automatizace (skript, který posílá
vstup a ping). Proti němu pomáhá server, který měří čas a vyžaduje skóre,
ale ne dokonale. Dál to omezuje jen rostoucí cena levelů.

Nezvládá to **víc účtů jednoho člověka**. Zatím se neřeší.

## Propojení s webem vevit.cz

Databáze je sdílená. Hráč přihlášený přes vevit.cz má ve hrách id `vevit:<id na webu>`
a každé XP, které mu hry připíšou, jde ve **stejné transakci** i na web:
`public.award_xp(<id>, 'games.xp', <run_id>, <XP>)` zapíše do `public.xp_ledger`
a zvedne `public.users.xp` a `level`. Funkce je idempotentní podle
(uživatel, zdroj, `run_id`), takže opakování nic nezdvojí. Selže-li web,
nezapíše se ani herní XP (žádný rozjezd obou součtů).

- **Jeden účet, jedno číslo.** Hráči z vevit.cz ukazují hry **XP a level z webu**
  (`public.users.xp`, `public.level_thresholds`), stejně jako vevit.cz: profil,
  obrazovka výsledku i oznámení o novém levelu. Herní křivka (level 0, každý level
  o 10 % dražší) se pro ně nepoužije; na nejvyšším levelu webu (100) se ukáže
  „Nejvyšší level“ (`maxed`). Herní součet `games.user_xp` se vede dál, ale slouží
  jen k výpočtu odměn (překryv času, bonusy). Hráči bez účtu na webu (vývoj)
  zůstávají na herní křivce.
- **Bez tarifního bonusu.** Pravidlo `games.xp` má `bonus_applies = false`, aby
  web přičetl přesně to, co hráč viděl ve hře. Chceš-li bonus tarifu i za hry,
  přepni v `public.xp_rules` na `true`.
- **Staré XP.** Připisuje se jen nové XP; dosavadní herní XP se zpětně nepřenášelo.
- **Pravidlo.** Řádek `games.xp` v `public.xp_rules` vytváří migrace
  `0004_web_xp_link.sql`; bez něj funkce vrací `unknown_source` a hry to zalogují.
- Hráči bez účtu na webu (`dev:`) se na web nezapisují.

## Nečinnost: 20 minut = prohra

Klient posílá `POST /api/runs/ping` jednou za minutu, ale jen když hráč
v mezidobí něco udělal (klik, klávesa, dotek). Otevřená karta bez ovládání
se nepočítá. Když od poslední aktivity uplyne víc než 20 minut:

- odeslání výsledku se vezme jako prohra: běh se uzavře bez skóre, bez zápisu
  do žebříčku a **bez XP**,
- pozdní ping prohraný běh neoživí,
- další start hry slot uvolní (běh se uzavře jako „Prohra: nečinnost“).

Migrace `0003_run_activity.sql` přidá `score_runs.last_seen_at`. Bez ní
(`last_seen_at` chybí) API selže při pingu — nasadit migraci dřív než API.

## Přihlášení přes vevit.cz

Cookie `__Host-vvsession` se mezi doménami nepřenese, proto:

1. portál odkáže na `/api/auth/sso/start`; API uloží náhodný `state` do cookie
   `__Host-vvfstate` (10 min) a přesměruje na `…/account/api/games-sso?state=…`,
2. vevit.cz (přihlášenému) vydá ticket `base64url(JSON{uid,nick,exp,n,s}).HMAC`,
   kde `s` je ten `state`, a přesměruje na `GAMES_URL/api/auth/sso?ticket=…`
   (nepřihlášeného pošle na `/account/login`),
3. API her ticket ověří (podpis, platnost 60 s, jednorázový) a hlavně že `s`
   odpovídá cookie z prohlížeče, který přihlášení začal. Pak založí hráče
   `vevit:<uid>`, nastaví `__Host-vvfsession` a state cookie smaže.

Vazba na prohlížeč brání podstrčení cizího ticketu (login CSRF) a znehodnotí
ukradený ticket i v jiném procesu API. Adresa s ticketem se do logů neukládá.

Obě strany sdílejí `GAMES_SSO_SECRET` (aspoň 32 znaků). Bez něj je SSO
vypnuté a v produkci nejde přihlásit nikdo. Přezdívku z webu proženeme
filtrem her; když neprojde, hráč dostane `Hráč xxxx`.

## Tempo

Simulace v `apps/portal/src/__tests__/xp.test.ts` (běží v `pnpm test`) hlídá tvar
křivky, ne konkrétní cíl:

| Hráč | Zhruba po roce |
| --- | --- |
| Průměrný (5 dní v týdnu, 40 min denně, všechny hry) | level ~50 (≈ 120 000 XP) |
| Náruživý (2 h denně, každý den) | výš, ale ne ani dvojnásobně |
| Nonstop 24 h denně | pod levelem 100 |

Postup se zpomaluje: druhý rok přidá míň levelů než první. Level 100 stojí
13,8 milionu XP, což je pro průměrného hráče řádově sto let.

Chceš-li změnit tempo, stačí posunout `FIRST_LEVEL_COST` nebo `LEVEL_GROWTH`
v `curve.ts`.

## Hry

`weight` násobí XP za minutu (1,0 = 10 XP/min). Těžší a soustředěné hry
mají víc, nenáročné a snadno automatizovatelné méně. Změna je jediný řádek
v `packages/rules/src/xp/games.ts`.

| Hra | váha | min. sekund | min. skóre | max. minut běhu | násobek stropu |
| --- | --- | --- | --- | --- | --- |
| najezdnik | 1.3 | 30 | 1 | 25 | 1 |
| ozvena | 1.3 | 30 | 0 | 25 | 1 |
| panacci | 1.3 | 45 | 1 | 25 | 1 |
| tocenka | 1.3 | 30 | 0 | 25 | 1 |
| cara | 1.2 | 20 | 0 | 25 | 1 |
| mosty | 1.2 | 45 | 0 | 40 | 1 |
| obrana-veze | 1.2 | 60 | 1 | 25 | 1 |
| paprsek | 1.2 | 30 | 0 | 25 | 1 |
| podzemi | 1.2 | 45 | 1 | 25 | 1 |
| posledni-obrana | 1.2 | 45 | 1 | 25 | 1 |
| poulicni-bitka | 1.2 | 30 | 1 | 25 | 1 |
| pruchody | 1.2 | 20 | 1 | 25 | 1 |
| skladnik | 1.2 | 30 | 0 | 25 | 1 |
| sudoku | 1.2 | 60 | 0 | 40 | 1 |
| super-skokan | 1.2 | 30 | 1 | 25 | 1 |
| tri-pohledy | 1.2 | 30 | 1 | 25 | 1 |
| cihlobijec | 1.1 | 30 | 1 | 25 | 1 |
| dama | 1.1 | 90 | 1 | 40 | 1 |
| hladovec | 1.1 | 30 | 1 | 25 | 1 |
| invaze | 1.1 | 30 | 1 | 25 | 1 |
| jezci-delostrelci | 1.1 | 60 | 1 | 40 | 1 |
| kostka | 1.1 | 20 | 0 | 25 | 1 |
| lovec-uzemi | 1.1 | 30 | 1 | 25 | 1 |
| malovane-krizovky | 1.1 | 60 | 0 | 40 | 1 |
| ohen-a-voda | 1.1 | 30 | 1 | 25 | 1 |
| reversi | 1.1 | 60 | 1 | 40 | 1 |
| sopka | 1.1 | 45 | 1 | 25 | 1 |
| bezec | 1 | 8 | 10 | 25 | 1 |
| bublinar | 1 | 30 | 1 | 25 | 1 |
| ctyri-v-rade | 1 | 45 | 1 | 25 | 1 |
| had | 1 | 10 | 1 | 25 | 1 |
| hledac-min | 1 | 15 | 0 | 25 | 1 |
| kostkopad | 1 | 20 | 0 | 25 | 1 |
| kulickodraha | 1 | 15 | 1 | 25 | 1 |
| mahjong-paskovani | 1 | 60 | 0 | 40 | 1 |
| mavnik | 1 | 8 | 1 | 25 | 1 |
| minigolf | 1 | 60 | 0 | 25 | 1 |
| mlyn | 1 | 90 | 1 | 40 | 1 |
| naklon | 1 | 20 | 1 | 25 | 1 |
| obrana-mesta | 1 | 30 | 1 | 25 | 1 |
| odpal | 1 | 20 | 1 | 25 | 1 |
| okruh | 1 | 30 | 0 | 25 | 1 |
| ovcak | 1 | 30 | 0 | 25 | 1 |
| pasiansy | 1 | 60 | 0 | 40 | 1 |
| petipismenka | 1 | 20 | 0 | 25 | 1 |
| piskvorky | 1 | 45 | 1 | 25 | 1 |
| planetky | 1 | 20 | 1 | 25 | 1 |
| pres-silnici | 1 | 10 | 1 | 25 | 1 |
| rytmoskok | 1 | 20 | 1 | 25 | 1 |
| semafor | 1 | 45 | 1 | 25 | 1 |
| stastna-opice | 1 | 30 | 1 | 25 | 1 |
| utek | 1 | 10 | 1 | 25 | 1 |
| vlastovka | 1 | 15 | 1 | 25 | 1 |
| vodovod | 1 | 30 | 1 | 25 | 1 |
| zdvojka | 1 | 20 | 1 | 25 | 1 |
| zoliky | 1 | 90 | 1 | 40 | 1 |
| lode | 0.9 | 60 | 0 | 40 | 1 |
| osmismerka | 0.9 | 45 | 0 | 25 | 1 |
| spojovacka | 0.9 | 30 | 0 | 25 | 1 |
| clovece | 0.8 | 90 | 1 | 40 | 1 |
| pexeso | 0.8 | 30 | 0 | 25 | 1 |
| prsi | 0.8 | 60 | 1 | 25 | 1 |
| oko-bere | 0.7 | 45 | 1 | 25 | 1 |
| buchtarna | 0.5 | 60 | 1 | 10 | 0.5 |
