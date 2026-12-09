/**
 * Sady pro Spojky. Jen na serveru — do klienta se nesmí dostat.
 *
 * Každá sada má 4 skupiny po 4 slovech, seřazené od nejlehčí (1) po
 * nejtěžší (4). `past` je slovo, které se tématem hodí i do jiné skupiny;
 * řešení musí být přesto jediné (testy to hlídají aspoň tak, že žádné slovo
 * není v sadě dvakrát).
 *
 * STAV: koncept sepsaný s pomocí AI (2026-12-09), před spuštěním ho musí
 * projít člověk. Vlastní tvorba, žádný cizí obsah.
 */

export interface SpojkySet {
  id: string;
  /** Skupiny od nejlehčí po nejtěžší: [název, 4 slova]. */
  groups: readonly [string, readonly [string, string, string, string]][];
  past?: string;
}

const s = (
  id: string,
  groups: SpojkySet['groups'],
  past?: string,
): SpojkySet => ({ id, groups, ...(past ? { past } : {}) });

export const SADY: readonly SpojkySet[] = [
  s('s01', [
    ['Květiny', ['růže', 'tulipán', 'kopretina', 'pivoňka']],
    ['Sladkovodní ryby', ['kapr', 'štika', 'candát', 'okoun']],
    ['Části auta', ['volant', 'kapota', 'blatník', 'výfuk']],
    ['Schované zvíře', ['levandule', 'raketa', 'kosmonaut', 'pesimista']],
  ], 'levandule'),
  s('s02', [
    ['Dny v týdnu', ['pondělí', 'úterý', 'čtvrtek', 'neděle']],
    ['Měsíce', ['leden', 'březen', 'květen', 'září']],
    ['Luční rostliny', ['heřmánek', 'pampeliška', 'jitrocel', 'kopřiva']],
    ['Schované číslo', ['stodola', 'sedmikráska', 'devětsil', 'osmahnout']],
  ], 'sedmikráska'),
  s('s03', [
    ['Zelenina', ['mrkev', 'celer', 'petržel', 'pórek']],
    ['Koření', ['pepř', 'skořice', 'kmín', 'hřebíček']],
    ['Rodina', ['otec', 'babička', 'teta', 'strýc']],
    ['Spojovací materiál', ['šroub', 'nýt', 'hmoždinka', 'matka']],
  ], 'matka'),
  s('s04', [
    ['Zvířata na statku', ['kráva', 'ovce', 'koza', 'prase']],
    ['Hudební nástroje', ['kytara', 'housle', 'buben', 'flétna']],
    ['Šachové figurky', ['věž', 'střelec', 'jezdec', 'pěšec']],
    ['Mariášové karty', ['eso', 'svršek', 'spodek', 'král']],
  ], 'král'),
  s('s05', [
    ['Hlavní města', ['Paříž', 'Řím', 'Madrid', 'Lisabon']],
    ['Řeky v Česku', ['Vltava', 'Labe', 'Odra', 'Ohře']],
    ['Pohoří', ['Krkonoše', 'Šumava', 'Beskydy', 'Jeseníky']],
    ['Země Koruny české', ['Čechy', 'Slezsko', 'Lužice', 'Morava']],
  ], 'Morava'),
  s('s06', [
    ['Nápoje', ['čaj', 'káva', 'mléko', 'džus']],
    ['Pečivo', ['rohlík', 'houska', 'bageta', 'veka']],
    ['Vodní sporty', ['veslování', 'plavání', 'jachting', 'rafting']],
    ['Čte se stejně pozpátku', ['kajak', 'radar', 'oko', 'krk']],
  ], 'kajak'),
  s('s07', [
    ['Barvy', ['červená', 'modrá', 'zelená', 'hnědá']],
    ['Kovy', ['železo', 'měď', 'zinek', 'cín']],
    ['Psací potřeby', ['tužka', 'fix', 'křída', 'propiska']],
    ['Má je pták', ['zobák', 'křídlo', 'pařát', 'pero']],
  ], 'pero'),
  s('s08', [
    ['Části těla', ['ruka', 'noha', 'hlava', 'koleno']],
    ['Nábytek', ['stůl', 'židle', 'skříň', 'postel']],
    ['Šití', ['jehla', 'nit', 'náprstek', 'nůžky']],
    ['Jednotky', ['kilogram', 'litr', 'sekunda', 'metr']],
  ], 'metr'),
  s('s09', [
    ['Mláďata', ['tele', 'hříbě', 'kůzle', 'sele']],
    ['Psí plemena', ['jezevčík', 'pudl', 'dalmatin', 'bígl']],
    ['Hromadná doprava', ['tramvaj', 'autobus', 'vlak', 'metro']],
    ['Sportovci', ['plavec', 'běžec', 'šermíř', 'boxer']],
  ], 'boxer'),
  s('s10', [
    ['Tropické ovoce', ['banán', 'ananas', 'mango', 'kokos']],
    ['Ořechy', ['pistácie', 'kešu', 'arašíd', 'lískáč']],
    ['Obilí', ['pšenice', 'žito', 'ječmen', 'oves']],
    ['V krku', ['hrtan', 'hlasivky', 'čípek', 'mandle']],
  ], 'mandle'),
  s('s11', [
    ['Kuchyňské nádobí', ['hrnec', 'cedník', 'naběračka', 'vařečka']],
    ['Hudební styly', ['rock', 'jazz', 'blues', 'rap']],
    ['Drahokamy', ['rubín', 'safír', 'smaragd', 'diamant']],
    ['Kosti', ['lebka', 'žebro', 'obratel', 'pánev']],
  ], 'pánev'),
  s('s12', [
    ['Hmyz', ['včela', 'moucha', 'mravenec', 'komár']],
    ['Počasí', ['déšť', 'sníh', 'mlha', 'kroupy']],
    ['Části kola', ['řetěz', 'pedál', 'ráfek', 'blatník']],
    ['Jezdectví', ['uzda', 'třmen', 'ostruhy', 'sedlo']],
  ], 'sedlo'),
  s('s13', [
    ['Zimní sporty', ['lyžování', 'bruslení', 'sáňkování', 'biatlon']],
    ['Pohádkové postavy', ['Popelka', 'Sněhurka', 'Karkulka', 'Budulínek']],
    ['Houby', ['hřib', 'bedla', 'muchomůrka', 'ryzec']],
    ['Lesní zvířata', ['jelen', 'srnec', 'jezevec', 'liška']],
  ], 'liška'),
  s('s14', [
    ['Geometrické tvary', ['kruh', 'čtverec', 'trojúhelník', 'ovál']],
    ['Karetní hry', ['kanasta', 'žolíky', 'poker', 'prší']],
    ['Co dělá počasí', ['sněží', 'mrholí', 'fouká', 'hřmí']],
    ['Školní předměty', ['dějepis', 'zeměpis', 'přírodopis', 'tělocvik']],
  ], 'prší'),
  s('s15', [
    ['Ptáci', ['kos', 'drozd', 'sýkora', 'strakapoud']],
    ['Dechové nástroje', ['pozoun', 'klarinet', 'fagot', 'hoboj']],
    ['Zahradní nářadí', ['hrábě', 'motyka', 'rýč', 'konev']],
    ['Instalatér', ['sifon', 'těsnění', 'trubka', 'kohoutek']],
  ], 'kohoutek'),
  s('s16', [
    ['Planety', ['Merkur', 'Venuše', 'Mars', 'Jupiter']],
    ['Čeští spisovatelé', ['Čapek', 'Hašek', 'Němcová', 'Neruda']],
    ['Čeští skladatelé', ['Dvořák', 'Janáček', 'Martinů', 'Suk']],
    ['Mléčné výrobky', ['tvaroh', 'jogurt', 'máslo', 'smetana']],
  ], 'smetana'),
  s('s17', [
    ['Mořští savci', ['velryba', 'delfín', 'tuleň', 'mrož']],
    ['Plavecké styly', ['kraul', 'prsa', 'znak', 'motýlek']],
    ['Pánské doplňky', ['kravata', 'šle', 'opasek', 'kapesník']],
    ['Zvířata severu', ['sob', 'los', 'lumík', 'rosomák']],
  ], 'motýlek'),
  s('s18', [
    ['Hračky', ['panenka', 'míč', 'autíčko', 'plyšák']],
    ['Na nebi', ['slunce', 'hvězda', 'mrak', 'duha']],
    ['Vánoce', ['stromeček', 'kapr', 'cukroví', 'betlém']],
    ['Jednotky času', ['týden', 'rok', 'den', 'měsíc']],
  ], 'měsíc'),
  s('s19', [
    ['Sladké pečivo', ['koláč', 'buchta', 'štrůdl', 'bábovka']],
    ['Na hřišti', ['houpačka', 'skluzavka', 'pískoviště', 'prolézačka']],
    ['Tance', ['valčík', 'polka', 'tango', 'čardáš']],
    ['Omáčky', ['kečup', 'majonéza', 'tatarka', 'salsa']],
  ], 'salsa'),
  s('s20', [
    ['Lékaři', ['zubař', 'chirurg', 'pediatr', 'ortoped']],
    ['Řemeslníci', ['truhlář', 'zedník', 'kovář', 'malíř']],
    ['Malování', ['štětec', 'paleta', 'stojan', 'tempery']],
    ['Látky', ['len', 'bavlna', 'hedvábí', 'plátno']],
  ], 'plátno'),
  s('s21', [
    ['Domácí mazlíčci', ['křeček', 'morče', 'andulka', 'králík']],
    ['Listová zelenina', ['špenát', 'rukola', 'kapusta', 'polníček']],
    ['Části domu', ['střecha', 'komín', 'sklep', 'půda']],
    ['Zemina', ['jíl', 'písek', 'hlína', 'rašelina']],
  ], 'půda'),
  s('s22', [
    ['Polévky', ['česnečka', 'bramboračka', 'kulajda', 'dršťková']],
    ['Přílohy', ['knedlík', 'rýže', 'hranolky', 'kaše']],
    ['Hlavní jídla', ['svíčková', 'guláš', 'smažák', 'sekaná']],
    ['Tím se rostliny množí', ['sazenice', 'semínko', 'cibulka', 'řízek']],
  ], 'řízek'),
  s('s23', [
    ['V nemocnici', ['lékař', 'sanitář', 'primář', 'sestra']],
    ['Příbuzní', ['bratr', 'bratranec', 'sestřenice', 'švagr']],
    ['Znamení zvěrokruhu', ['beran', 'býk', 'lev', 'panna']],
    ['Žije ve vodě', ['rak', 'škeble', 'pulec', 'vydra']],
  ], 'rak'),
  s('s24', [
    ['Elektronika', ['mobil', 'tablet', 'notebook', 'televize']],
    ['Kancelář', ['sešívačka', 'děrovačka', 'pořadač', 'lepidlo']],
    ['Hlodavci', ['potkan', 'veverka', 'bobr', 'myš']],
    ['K počítači', ['klávesnice', 'monitor', 'tiskárna', 'reproduktor']],
  ], 'myš'),
  s('s25', [
    ['Divadlo', ['herec', 'opona', 'jeviště', 'kulisy']],
    ['Film', ['režisér', 'kamera', 'scénář', 'klapka']],
    ['Kadeřnictví', ['fén', 'hřeben', 'lak', 'střih']],
    ['Okno', ['parapet', 'rám', 'žaluzie', 'záclona']],
  ], 'střih'),
  s('s26', [
    ['Jídla dne', ['snídaně', 'svačina', 'oběd', 'večeře']],
    ['Hodiny', ['ručička', 'ciferník', 'kyvadlo', 'strojek']],
    ['Ptáci', ['kukačka', 'datel', 'havran', 'špaček']],
    ['Interpunkce', ['tečka', 'čárka', 'otazník', 'vykřičník']],
  ], 'kukačka'),
  s('s27', [
    ['Bobule', ['jahoda', 'malina', 'borůvka', 'rybíz']],
    ['Jehličnany', ['smrk', 'borovice', 'jedle', 'modřín']],
    ['Vánoční ozdoby', ['řetěz', 'hvězda', 'andílek', 'špička']],
    ['Laboratoř', ['zkumavka', 'kádinka', 'pipeta', 'baňka']],
  ], 'baňka'),
  s('s28', [
    ['Sladkosti', ['bonbon', 'lízátko', 'čokoláda', 'žvýkačka']],
    ['U zubaře', ['plomba', 'vrtačka', 'kartáček', 'nit']],
    ['Na sezení', ['křeslo', 'gauč', 'lavice', 'stolička']],
    ['Nádraží', ['nástupiště', 'kolej', 'výpravčí', 'pokladna']],
  ], 'stolička'),
  s('s29', [
    ['Části stromu', ['kmen', 'větev', 'kořen', 'list']],
    ['Části knihy', ['kapitola', 'obálka', 'stránka', 'rejstřík']],
    ['Měny', ['euro', 'dolar', 'libra', 'koruna']],
    ['Domácí práce', ['luxování', 'žehlení', 'mytí', 'vaření']],
  ], 'koruna'),
  s('s30', [
    ['Pražské památky', ['Hradčany', 'Orloj', 'Rudolfinum', 'Petřín']],
    ['Citrusy', ['pomeranč', 'citron', 'mandarinka', 'grep']],
    ['České hory a kopce', ['Říp', 'Sněžka', 'Ještěd', 'Radhošť']],
    ['Večerníčkové postavy', ['Krtek', 'Rumcajs', 'Křemílek', 'Vochomůrka']],
  ], 'Petřín'),
  s('s31', [
    ['Kočkovité šelmy', ['tygr', 'lev', 'gepard', 'rys']],
    ['Plazi', ['had', 'ještěrka', 'želva', 'krokodýl']],
    ['Obojživelníci', ['žába', 'mlok', 'čolek', 'ropucha']],
    ['Části boty', ['tkanička', 'podrážka', 'jazyk', 'podpatek']],
  ], 'mlok'),
  s('s32', [
    ['Kuchyňské spotřebiče', ['lednička', 'mikrovlnka', 'myčka', 'sporák']],
    ['Žesťové nástroje', ['tuba', 'pozoun', 'trubka', 'křídlovka']],
    ['Mírné nadávky', ['hlupák', 'osel', 'ťulpas', 'trouba']],
    ['Na hlavu', ['čepice', 'klobouk', 'kšiltovka', 'šátek']],
  ], 'trouba'),
  s('s33', [
    ['Z brambor', ['hranolky', 'bramborák', 'šťouchané', 'krokety']],
    ['Fotbalisté', ['brankář', 'obránce', 'záložník', 'útočník']],
    ['Hokej', ['puk', 'hokejka', 'mantinel', 'buly']],
    ['Snídaně', ['müsli', 'vajíčko', 'toast', 'lupínky']],
  ], 'lupínky'),
  s('s34', [
    ['Kontinenty', ['Evropa', 'Asie', 'Afrika', 'Austrálie']],
    ['Jižní Amerika', ['Brazílie', 'Chile', 'Peru', 'Argentina']],
    ['Pouště', ['Sahara', 'Gobi', 'Atacama', 'Kalahari']],
    ['Ostrovy', ['Island', 'Madagaskar', 'Kuba', 'Grónsko']],
  ], 'Kuba'),
  s('s35', [
    ['Cesty', ['silnice', 'dálnice', 'chodník', 'cyklostezka']],
    ['Na vodě', ['loď', 'člun', 'trajekt', 'vor']],
    ['Armáda', ['tank', 'stíhačka', 'dělo', 'ponorka']],
    ['Oblečení', ['kalhoty', 'sukně', 'šaty', 'svetr']],
  ], 'ponorka'),
  s('s36', [
    ['Školní pomůcky', ['penál', 'aktovka', 'pravítko', 'kružítko']],
    ['Materiály', ['dřevo', 'sklo', 'plast', 'guma']],
    ['Mořské plody', ['krevety', 'mušle', 'chobotnice', 'kalamáry']],
    ['Psaní za starých časů', ['kalamář', 'brk', 'inkoust', 'pečeť']],
  ], 'guma'),
  s('s37', [
    ['Dravci', ['orel', 'sokol', 'jestřáb', 'káně']],
    ['Letadlo', ['kokpit', 'podvozek', 'motor', 'trup']],
    ['Pes', ['čenich', 'packa', 'srst', 'ocas']],
    ['Klávesové nástroje', ['piano', 'varhany', 'cembalo', 'křídlo']],
  ], 'křídlo'),
  s('s38', [
    ['Mořské ryby', ['treska', 'makrela', 'sardinka', 'tuňák']],
    ['Na pečení', ['mouka', 'droždí', 'cukr', 'máslo']],
    ['Halloween', ['dýně', 'netopýr', 'kostlivec', 'čarodějnice']],
    ['Velikonoce', ['pomlázka', 'kraslice', 'beránek', 'vajíčko']],
  ]),
  s('s39', [
    ['Bylinky', ['bazalka', 'petrželka', 'pažitka', 'kopr']],
    ['Oko', ['zornice', 'duhovka', 'víčko', 'sítnice']],
    ['V moři', ['korál', 'medúza', 'sasanka', 'řasa']],
    ['Podzim', ['listí', 'drak', 'kaštany', 'mlha']],
  ], 'řasa'),
  s('s40', [
    ['Bydlení', ['chata', 'chalupa', 'vila', 'panelák']],
    ['Hrady', ['Karlštejn', 'Křivoklát', 'Bouzov', 'Kokořín']],
    ['Lázně', ['Luhačovice', 'Teplice', 'Poděbrady', 'Třeboň']],
    ['Na dveřích', ['klika', 'zámek', 'kukátko', 'pant']],
  ], 'zámek'),
  s('s41', [
    ['Cirkus', ['klaun', 'akrobat', 'žonglér', 'krotitel']],
    ['Pohádkové bytosti', ['vodník', 'víla', 'skřítek', 'čert']],
    ['Létá', ['letadlo', 'vrtulník', 'balon', 'drak']],
    ['Kouzelník', ['hůlka', 'cylindr', 'králík', 'plášť']],
  ], 'drak'),
  s('s42', [
    ['Sporty s raketou', ['tenis', 'badminton', 'squash', 'pingpong']],
    ['Létající hmyz', ['vážka', 'motýl', 'čmelák', 'vosa']],
    ['Jarní květiny', ['fialka', 'konvalinka', 'sněženka', 'bledule']],
    ['Ve třídě', ['tabule', 'lavice', 'katedra', 'nástěnka']],
  ]),
  s('s43', [
    ['Koupelna', ['mýdlo', 'šampon', 'kartáček', 'houba']],
    ['Úklid', ['smeták', 'kbelík', 'hadr', 'mop']],
    ['Čarodějnice', ['kotel', 'kocour', 'lektvar', 'koště']],
    ['Na pláži', ['písek', 'slunečník', 'plavky', 'ručník']],
  ], 'koště'),
  s('s44', [
    ['Zlomky', ['polovina', 'třetina', 'čtvrtina', 'pětina']],
    ['Známky ve škole', ['jednička', 'dvojka', 'trojka', 'pětka']],
    ['Peníze', ['mince', 'bankovka', 'šek', 'karta']],
    ['Zelené', ['tráva', 'okurka', 'žába', 'smaragd']],
  ]),
  s('s45', [
    ['Stavební stroje', ['bagr', 'buldozer', 'míchačka', 'jeřáb']],
    ['Velcí ptáci', ['čáp', 'volavka', 'labuť', 'kormorán']],
    ['Řeky světa', ['Nil', 'Dunaj', 'Mississippi', 'Volha']],
    ['Bájné bytosti', ['kentaur', 'kyklop', 'medúza', 'amazonka']],
  ], 'jeřáb'),
  s('s46', [
    ['Pocity', ['radost', 'smutek', 'strach', 'vztek']],
    ['Na jevišti', ['komedie', 'tragédie', 'opera', 'balet']],
    ['Pohyb', ['chůze', 'běh', 'skok', 'plazení']],
    ['Fotbal', ['gól', 'faul', 'ofsajd', 'penalta']],
  ]),
  s('s47', [
    ['Co říkají zvířata', ['haf', 'mňau', 'bú', 'kvák']],
    ['Tóny', ['re', 'mi', 'fa', 'sol']],
    ['Předložky', ['na', 'pod', 'nad', 'do']],
    ['Spojky (ty v gramatice)', ['a', 'i', 'ale', 'nebo']],
  ], 'do'),
  s('s48', [
    ['Sýry', ['eidam', 'hermelín', 'tvarůžky', 'gouda']],
    ['Hora', ['vrchol', 'úbočí', 'údolí', 'svah']],
    ['Do vlasů', ['hřeben', 'sponka', 'gumička', 'čelenka']],
    ['Krajina u řeky', ['niva', 'meandr', 'břeh', 'tůň']],
  ], 'hřeben'),
  s('s49', [
    ['Na stavbě', ['cihla', 'malta', 'beton', 'lešení']],
    ['Tělocvična', ['žíněnka', 'trampolína', 'šplhadlo', 'bradla']],
    ['Na statku', ['kráva', 'ovce', 'prase', 'koza']],
    ['Vesmír', ['raketa', 'družice', 'kometa', 'planeta']],
  ], 'koza'),
  s('s50', [
    ['Rychlé občerstvení', ['hamburger', 'kebab', 'hotdog', 'hranolky']],
    ['Italská jídla', ['lasagne', 'rizoto', 'špagety', 'pizza']],
    ['Jazyky', ['angličtina', 'němčina', 'francouzština', 'italština']],
    ['Povely pro psa', ['sedni', 'lehni', 'zůstaň', 'aport']],
  ], 'pizza'),
  s('s51', [
    ['Sporty s pálkou', ['baseball', 'kriket', 'softbal', 'pálkovaná']],
    ['Na sněhu', ['koulovačka', 'sněhulák', 'bobování', 'iglú']],
    ['Zmrzlina', ['kornout', 'nanuk', 'točená', 'poleva']],
    ['Krajina zdrobněle', ['kopeček', 'potůček', 'lesík', 'palouček']],
  ], 'kopeček'),
  s('s52', [
    ['Části dne', ['ráno', 'poledne', 'večer', 'noc']],
    ['Kompas', ['sever', 'jih', 'západ', 'střelka']],
    ['V budově', ['vchod', 'výtah', 'schodiště', 'východ']],
    ['Svátky', ['Vánoce', 'Velikonoce', 'Silvestr', 'Dušičky']],
  ], 'východ'),
  s('s53', [
    ['Peckové ovoce', ['třešeň', 'višeň', 'švestka', 'broskev']],
    ['Moravská města', ['Brno', 'Olomouc', 'Zlín', 'Přerov']],
    ['Vodní ptáci', ['kachna', 'husa', 'potápka', 'lyska']],
    ['Nemoci', ['chřipka', 'angína', 'spalničky', 'zápal']],
  ]),
  s('s54', [
    ['Ve škole', ['učitel', 'žák', 'ředitel', 'školník']],
    ['Kapela', ['zpěvák', 'kytarista', 'bubeník', 'basista']],
    ['V lese', ['hajný', 'myslivec', 'dřevorubec', 'houbař']],
    ['Pirát', ['šavle', 'papoušek', 'truhla', 'mapa']],
  ]),
  s('s55', [
    ['Elektřina', ['zásuvka', 'vypínač', 'žárovka', 'kabel']],
    ['Těstoviny', ['penne', 'kolínka', 'nudle', 'vřetena']],
    ['Hasiči', ['hadice', 'žebřík', 'helma', 'siréna']],
    ['V autě', ['navigace', 'benzín', 'pásy', 'klakson']],
  ]),
  s('s56', [
    ['Barvy koní', ['vraník', 'bělouš', 'ryzák', 'hnědák']],
    ['Vodní hmyz', ['potápník', 'znakoplavka', 'splešťule', 'vodoměrka']],
    ['Zimní sportovci', ['lyžař', 'bruslařka', 'hokejista', 'sáňkař']],
    ['Sváteční pečivo', ['vánočka', 'mazanec', 'perník', 'linecké']],
  ], 'bruslařka'),
  s('s57', [
    ['Na klávesnici', ['mezerník', 'enter', 'šipka', 'tabulátor']],
    ['Vesmírná tělesa', ['planeta', 'kometa', 'meteor', 'galaxie']],
    ['Lukostřelba', ['luk', 'terč', 'tětiva', 'toulec']],
    ['V kuchyni se', ['krájí', 'strouhá', 'míchá', 'loupe']],
  ]),
  s('s58', [
    ['Zvířata Afriky', ['žirafa', 'slon', 'nosorožec', 'hroch']],
    ['Silnice', ['semafor', 'obrubník', 'svodidla', 'zebra']],
    ['Hry venku', ['schovávaná', 'honička', 'škatulata', 'panák']],
    ['Listnaté stromy', ['dub', 'buk', 'lípa', 'bříza']],
  ], 'zebra'),
  s('s59', [
    ['Květiny na balkoně', ['muškát', 'petúnie', 'surfinie', 'begonie']],
    ['Podlahy', ['parkety', 'dlažba', 'koberec', 'lino']],
    ['Loutkové divadlo', ['marioneta', 'maňásek', 'javajka', 'loutkář']],
    ['Zahrada', ['plot', 'branka', 'záhon', 'kompost']],
  ]),
  s('s60', [
    ['Volno', ['sobota', 'neděle', 'svátek', 'prázdniny']],
    ['Kam na prázdniny', ['chata', 'moře', 'hory', 'lázně']],
    ['Na táboře', ['stan', 'spacák', 'ešus', 'baterka']],
    ['Jihočeská města', ['Tábor', 'Písek', 'Strakonice', 'Prachatice']],
  ], 'Tábor'),
];
