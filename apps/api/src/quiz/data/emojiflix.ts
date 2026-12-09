/**
 * Hádanky pro Emojiflix. Jen na serveru.
 *
 * Název díla je fakt, emoji jsou naše vlastní; žádný plakát, citát ani
 * obrázek se nepoužívá.
 *
 * STAV: koncept sepsaný s pomocí AI (2026-12-09). Rok, tvůrce a země
 * potřebují před spuštěním kontrolu člověkem.
 */

export type Druh = 'film' | 'seriál' | 'kniha';

export interface Hadanka {
  id: string;
  emoji: string;
  druh: Druh;
  /** Český název, jak ho hráč uvidí v nabídce a ve vyhodnocení. */
  nazev: string;
  /** Další názvy, které se taky uznají (originál, zkrácený název). */
  jinak: string[];
  rok: number;
  zanr: string;
  zeme: string;
  tvurce: string;
}

const h = (
  id: string, emoji: string, druh: Druh, nazev: string, jinak: string[],
  rok: number, zanr: string, zeme: string, tvurce: string,
): Hadanka => ({ id, emoji, druh, nazev, jinak, rok, zanr, zeme, tvurce });

export const HADANKY: readonly Hadanka[] = [
  // --- Česká a československá díla ---
  h('c01', '🎄🥂💥🏢', 'film', 'Pelíšky', [], 1999, 'komedie', 'Česko', 'Jan Hřebejk'),
  h('c02', '🚚🏘️🌾🍻', 'film', 'Vesničko má středisková', ['Vesničko'], 1985, 'komedie', 'Československo', 'Jiří Menzel'),
  h('c03', '🎻👦💍🇷🇺', 'film', 'Kolja', [], 1996, 'drama', 'Česko', 'Jan Svěrák'),
  h('c04', '🏫👨‍🏫🧒🪖', 'film', 'Obecná škola', [], 1991, 'komedie', 'Československo', 'Jan Svěrák'),
  h('c05', '🌰🌰🌰👠🐴', 'film', 'Tři oříšky pro Popelku', [], 1973, 'pohádka', 'Československo', 'Václav Vorlíček'),
  h('c06', '👨👨👨👶🏔️', 'film', 'S tebou mě baví svět', [], 1982, 'komedie', 'Československo', 'Marie Poledňáková'),
  h('c07', '🖊️🏫👨‍🎓🧔', 'film', 'Marečku, podejte mi pero!', ['Marečku podejte mi pero'], 1976, 'komedie', 'Československo', 'Oldřich Lipský'),
  h('c08', '🍋🥤🤠🔫', 'film', 'Limonádový Joe', ['Limonádový Joe aneb Koňská opera'], 1964, 'parodie na western', 'Československo', 'Oldřich Lipský'),
  h('c09', '🚂👀🎩💣', 'film', 'Ostře sledované vlaky', [], 1966, 'drama', 'Československo', 'Jiří Menzel'),
  h('c10', '✂️👩‍🦰🍺🏭', 'film', 'Postřižiny', [], 1980, 'komedie', 'Československo', 'Jiří Menzel'),
  h('c11', '💐👻🌊🕯️', 'kniha', 'Kytice', ['Kytice z pověstí národních'], 1853, 'balady', 'Čechy', 'Karel Jaromír Erben'),
  h('c12', '👵🏡🌸👧', 'kniha', 'Babička', [], 1855, 'próza', 'Čechy', 'Božena Němcová'),
  h('c13', '🪖😀🍺🐕', 'kniha', 'Osudy dobrého vojáka Švejka', ['Švejk', 'Dobrý voják Švejk'], 1921, 'humoristický román', 'Československo', 'Jaroslav Hašek'),
  h('c14', '🤖🏭⚙️✊', 'kniha', 'R.U.R.', ['RUR', 'Rossumovi univerzální roboti'], 1920, 'drama, sci-fi', 'Československo', 'Karel Čapek'),
  h('c15', '🦎🌊⚔️🌍', 'kniha', 'Válka s mloky', [], 1936, 'sci-fi román', 'Československo', 'Karel Čapek'),
  h('c16', '👸🌸🎶👑', 'film', 'Pyšná princezna', [], 1952, 'pohádka', 'Československo', 'Bořivoj Zeman'),
  h('c17', '🧂👑👸❤️', 'film', 'Byl jednou jeden král', ['Byl jednou jeden král…'], 1954, 'pohádka', 'Československo', 'Bořivoj Zeman'),
  h('c18', '🎸🕺🏘️🕶️', 'film', 'Šakalí léta', [], 1993, 'muzikál', 'Česko', 'Jan Hřebejk'),
  h('c19', '🏢🔄📦🚚', 'film', 'Kulový blesk', [], 1978, 'komedie', 'Československo', 'Ladislav Smoljak a Zdeněk Podskalský'),
  h('c20', '🐋🦷🏕️👦', 'film', 'Jak vytrhnout velrybě stoličku', [], 1977, 'rodinná komedie', 'Československo', 'Marie Poledňáková'),
  h('c21', '💍🧚‍♀️👑📺', 'seriál', 'Arabela', [], 1979, 'pohádkový seriál', 'Československo', 'Václav Vorlíček'),
  h('c22', '🚀👨‍🔬🌍⏳', 'seriál', 'Návštěvníci', [], 1983, 'sci-fi seriál', 'Československo', 'Jindřich Polák'),
  h('c23', '🏥🩺👨‍⚕️📺', 'seriál', 'Nemocnice na kraji města', [], 1977, 'dramatický seriál', 'Československo', 'Jaroslav Dudek'),
  h('c24', '🔨🔧🏠🤦', 'seriál', 'Pat a Mat', ['A je to', '...a je to!'], 1976, 'animovaný seriál', 'Československo', 'Lubomír Beneš'),
  h('c25', '🎩🤵🏠⛈️', 'kniha', 'Saturnin', [], 1942, 'humoristický román', 'Protektorát Čechy a Morava', 'Zdeněk Jirotka'),
  h('c26', '👻🏰🧒🐈', 'film', 'Ať žijí duchové!', ['Ať žijí duchové'], 1977, 'rodinná komedie', 'Československo', 'Oldřich Lipský'),
  h('c27', '✈️💙🇬🇧👨‍✈️', 'film', 'Tmavomodrý svět', [], 2001, 'válečné drama', 'Česko', 'Jan Svěrák'),
  h('c28', '🖐️👦🏘️🍬', 'kniha', 'Bylo nás pět', [], 1946, 'humoristický román', 'Československo', 'Karel Poláček'),
  h('c29', '🏔️🧔🌲⛈️', 'seriál', 'Krkonošské pohádky', [], 1974, 'pohádkový seriál', 'Československo', 'Vladimír Svitáček'),
  h('c30', '🐶🐾📷✍️', 'kniha', 'Dášeňka čili život štěněte', ['Dášeňka'], 1933, 'pro děti', 'Československo', 'Karel Čapek'),

  // --- Světová díla ---
  h('s01', '🚢🧊💔🎻', 'film', 'Titanic', [], 1997, 'romantické drama', 'USA', 'James Cameron'),
  h('s02', '🦖🏝️🧬🚙', 'film', 'Jurský park', ['Jurassic Park'], 1993, 'dobrodružný', 'USA', 'Steven Spielberg'),
  h('s03', '🦁👑🌅🐗', 'film', 'Lví král', ['The Lion King'], 1994, 'animovaný', 'USA', 'Roger Allers a Rob Minkoff'),
  h('s04', '🧙‍♂️⚡🪄🦉', 'kniha', 'Harry Potter a kámen mudrců', ['Harry Potter', "Harry Potter and the Philosopher's Stone"], 1997, 'fantasy', 'Velká Británie', 'J. K. Rowlingová'),
  h('s05', '🐉💰🏔️🦶', 'kniha', 'Hobit', ['Hobit aneb Cesta tam a zase zpátky', 'The Hobbit'], 1937, 'fantasy', 'Velká Británie', 'J. R. R. Tolkien'),
  h('s06', '👦🌹🪐🦊', 'kniha', 'Malý princ', ['Le Petit Prince'], 1943, 'pohádkový příběh', 'Francie', 'Antoine de Saint-Exupéry'),
  h('s07', '🏝️🧔⛵👣', 'kniha', 'Robinson Crusoe', ['Robinson'], 1719, 'dobrodružný román', 'Anglie', 'Daniel Defoe'),
  h('s08', '🐋⚓🦵🔱', 'kniha', 'Moby Dick', ['Bílá velryba', 'Moby-Dick'], 1851, 'dobrodružný román', 'USA', 'Herman Melville'),
  h('s09', '🌍🎈⏱️🎩', 'kniha', 'Cesta kolem světa za osmdesát dní', ['Cesta kolem světa za 80 dní'], 1872, 'dobrodružný román', 'Francie', 'Jules Verne'),
  h('s10', '👧🐇🎩🫖', 'kniha', 'Alenka v říši divů', ["Alice's Adventures in Wonderland", 'Alenčina dobrodružství v říši divů'], 1865, 'pohádkový příběh', 'Velká Británie', 'Lewis Carroll'),
  h('s11', '🪵👦👃🐋', 'kniha', 'Pinocchio', ['Pinokio', 'Pinocchiova dobrodružství'], 1883, 'pohádkový příběh', 'Itálie', 'Carlo Collodi'),
  h('s12', '👹🫏👸🧅', 'film', 'Shrek', [], 2001, 'animovaný', 'USA', 'Andrew Adamson a Vicky Jenson'),
  h('s13', '🐠🔍🌊🐢', 'film', 'Hledá se Nemo', ['Finding Nemo'], 2003, 'animovaný', 'USA', 'Andrew Stanton'),
  h('s14', '❄️👸⛄🏰', 'film', 'Ledové království', ['Frozen'], 2013, 'animovaný', 'USA', 'Chris Buck a Jennifer Lee'),
  h('s15', '🤠🚀🧸📦', 'film', 'Toy Story: Příběh hraček', ['Toy Story', 'Příběh hraček'], 1995, 'animovaný', 'USA', 'John Lasseter'),
  h('s16', '🏠🎈👴🐕', 'film', 'Vzhůru do oblak', ['Up'], 2009, 'animovaný', 'USA', 'Pete Docter'),
  h('s17', '💊🕶️💻🐇', 'film', 'Matrix', ['The Matrix'], 1999, 'sci-fi', 'USA', 'Lana a Lilly Wachowski'),
  h('s18', '⭐⚔️🌌🤖', 'film', 'Hvězdné války', ['Star Wars'], 1977, 'sci-fi', 'USA', 'George Lucas'),
  h('s19', '🚗⚡⏰👴', 'film', 'Návrat do budoucnosti', ['Back to the Future'], 1985, 'sci-fi komedie', 'USA', 'Robert Zemeckis'),
  h('s20', '🏃‍♂️🍫🪶🏓', 'film', 'Forrest Gump', [], 1994, 'drama', 'USA', 'Robert Zemeckis'),
  h('s21', '👽🚲🌕☎️', 'film', 'E.T. – Mimozemšťan', ['E.T.', 'ET', 'Mimozemšťan'], 1982, 'rodinný sci-fi', 'USA', 'Steven Spielberg'),
  h('s22', '🦈🏖️🚤😱', 'film', 'Čelisti', ['Jaws'], 1975, 'thriller', 'USA', 'Steven Spielberg'),
  h('s23', '🪰🏝️🐚👦', 'kniha', 'Pán much', ['Lord of the Flies'], 1954, 'román', 'Velká Británie', 'William Golding'),
  h('s24', '💑🌹☠️🏰', 'kniha', 'Romeo a Julie', ['Romeo and Juliet'], 1597, 'tragédie', 'Anglie', 'William Shakespeare'),
  h('s25', '☕🛋️👫👫', 'seriál', 'Přátelé', ['Friends'], 1994, 'sitcom', 'USA', 'David Crane a Marta Kauffmanová'),
  h('s26', '🍩🟡👨‍👩‍👧‍👦📺', 'seriál', 'Simpsonovi', ['The Simpsons'], 1989, 'animovaný sitcom', 'USA', 'Matt Groening'),
  h('s27', '🐴🛡️🌬️🧔', 'kniha', 'Don Quijote', ['Důmyslný rytíř Don Quijote de la Mancha', 'Don Quijote de la Mancha'], 1605, 'román', 'Španělsko', 'Miguel de Cervantes'),
  h('s28', '🧛🦇🏰🧄', 'kniha', 'Drákula', ['Dracula'], 1897, 'horor', 'Velká Británie', 'Bram Stoker'),
  h('s29', '⚡🧟🔬❄️', 'kniha', 'Frankenstein', ['Frankenstein aneb Moderní Prométheus'], 1818, 'gotický román', 'Velká Británie', 'Mary Shelleyová'),
  h('s30', '👁️📺🐀🕵️', 'kniha', '1984', ['Devatenáct set osmdesát čtyři'], 1949, 'antiutopie', 'Velká Británie', 'George Orwell'),
];

/**
 * Návnady do nabídky názvů: díla, která nejsou mezi hádankami. Bez nich by
 * nabídka byla seznamem správných odpovědí.
 */
export const NAVNADY: readonly string[] = [
  'Pán prstenů', 'Hamlet', 'Hra o trůny', 'Avatar', 'Sněhurka a sedm trpaslíků',
  'Dvacet tisíc mil pod mořem', 'Kráska a zvíře', 'Popelka', 'Aladin', 'Mulan',
  'Auta', 'Indiana Jones', 'Gladiátor', 'Kmotr', 'Psycho', 'Vetřelec', 'Terminátor',
  'Batman', 'Spider-Man', 'Piráti z Karibiku', 'Letopisy Narnie', 'Malá mořská víla',
  'Bambi', 'Kniha džunglí', 'Petr Pan', 'Ostrov pokladů', 'Tři mušketýři', 'Bídníci',
  'Válka a mír', 'Anna Karenina', 'Zločin a trest', 'Proměna', 'Proces', 'Stařec a moře',
  'Hrabě Monte Christo', 'Mary Poppins', 'Pipi Dlouhá punčocha', 'Děti z Bullerbynu',
  'Mach a Šebestová', 'Lucie, postrach ulice', 'Pan Tau', 'Dívka na koštěti',
  'Princ Bajaja', 'Císařův pekař – Pekařův císař', 'Cesta do pravěku',
  'Hříšní lidé města pražského', 'Tři veteráni', 'Anděl Páně', 'Pupendo',
  'Musíme si pomáhat', 'Samotáři', 'Vratné lahve', 'Občanský průkaz', 'Účastníci zájezdu',
  'Zdivočelá země', 'Divoké včely', 'Vinnetou', 'Rumcajs', 'Bob a Bobek',
  'Křemílek a Vochomůrka', 'Spejbl a Hurvínek', 'Ferda Mravenec', 'Krakonoš a lyžníci',
  'Kameňák', 'Na samotě u lesa', 'Jára Cimrman ležící, spící', 'Slavnosti sněženek',
  'Rozmarné léto', 'Spalovač mrtvol', 'Lotrando a Zubejda', 'Princezna se zlatou hvězdou',
  'Krysař', 'Bílá nemoc', 'Mistr a Markétka', 'Malý Bobeš',
  'Jak dostat tatínka do polepšovny', 'Honzíkova cesta', 'Hledá se Dory', 'Madagaskar',
  'Doba ledová', 'Úžasňákovi', 'V hlavě', 'Coco', 'Pan Bean', 'Teorie velkého třesku',
  'Červený trpaslík', 'Sherlock Holmes', 'Vražda v Orient expresu', 'Velký Gatsby',
  'Na západní frontě klid', 'Vlasy',
];
