# Kikstart II pro web

[Sestavení a kontrola](../README.md)

## Hratelná sestava 20 · Doznění hudby v cíli

Na výsledkové obrazovce i mezi tratěmi série dozní poslední tóny SID nebo metalové úpravy včetně ozvěny. Po přehrání posledního kroku už nepřibývají nové noty. AudioWorklet nechá obálky přirozeně klesnout a po pěti sekundách přestane počítat zvuk. Další závod i nabídku lze spustit hned. Ruční pauza zvuk nadále zastaví okamžitě.

Po sestavení otevřete přímo z disku **`web/dist/Kikstart.html`**. Stiskněte Enter nebo klikněte na titulní obrázek. Výchozí volbou je série A–E pro jednoho hráče proti počítači.

- **Single race** otevře náhled. V horní liště vyberte A–X a stiskněte Start.
- Sérii pěti jízd spustíte tlačítkem **Start series**. Klikněte na písmeno pro přímou změnu, nebo v nabídce stiskněte A–X pro posun pětice a přidání trati na konec. Opakování je povolené. Z vylosuje skrytou pětici. Enter spustí závod. Mezi jízdami potvrďte pokračování. **Rematch** zopakuje stejnou sestavu.
- Tlačítko **Players** přepíná mezi počítačem a druhým člověkem. Jména mají nejvýše devět znaků. První jezdec je nahoře. Rozhoduje nižší součet časů.
- **Controls** umožňuje změnit klávesy a vyzkoušet jejich souběh. Stiskněte tlačítko na každém gamepadu, pak ho přiřaďte jezdci. Směry odpovídají joysticku, první tlačítko skáče. Plyn a brzda reagují také na pravou a levou spoušť. Při odpojení se závod pozastaví. V pauze lze ovladač vyměnit nebo pokračovat z klávesnice.
- **Records** zobrazí nejlepší čas na každé trati. Jména, počet hráčů, klávesy a rekordy se ukládají do místního úložiště prohlížeče pod klíčem `kikstart:players:1`. Závod se po obnovení stránky spouští znovu. Přiřazení gamepadů platí jen do obnovení stránky. U souboru otevřeného z disku může dostupnost ukládání záviset na prohlížeči a cestě. Pro stálou adresu lze po sestavení použít `npm run preview`.
- **Hudba a efekty** se ozvou po vstupu do nabídky. Ikona posuvníků vedle reproduktoru otevře nastavení. Volba **Match graphics** mění zvuk spolu s obrazem. Volby **C64 · SID** a **Enhanced · Metal** nechají zvuk při změně obrazu stejný. Hlasitost hudby a efektů je nezávislá. Otevření nastavení během závodu jízdu pozastaví. Volby se ukládají do `kikstart:audio:1`.
- **Editor** otevře [vlastní sadu tratí](#editor-tratí). V nabídce jsou písmena A–X vyhrazená tratím. Vzhled tam změníte tlačítky v horní liště.

| Klávesa | Akce |
|---|---|
| Enter | Start, pauza, pokračování nebo odveta |
| → / ← nebo D / A | Plyn / brzda pro prvního nebo druhého hráče |
| ↑ / mezerník nebo W / S | Zvednout přední kolo / skočit pro prvního nebo druhého hráče |
| V | Přepnout vektorovou kresbu a obraz C64 |
| F | Celá obrazovka a návrat do okna |
| B | Jednoduché pozadí při jízdě a v editoru, pokud jste B nepřiřadili jezdci |
| M | Ztlumit nebo obnovit celý zvuk |
| Q | Pozastavit nebo obnovit jen hudbu při závodě. Motory a startovní signál hrají dál. |
| P | Pozastavit nebo pokračovat |

Pro změnu trati během jízdy stiskněte P, zvolte **Quit race** a vyberte jinou trať. Po ztrátě zaměření okna nebo skrytí karty se jízda zastaví a klávesy se uvolní. Při změně vzhledu držte plyn dál. Při prvním skoku zkuste krátce stisknout mezerník ještě na nájezdu.

### Úvodní nabídka

Na titulní obrazovce a v hlavní nabídce má vektorové logo podobu **kikstart II** podle předlohy z C64. Světelný odlesk přejede přes písmena každých 6,4 sekundy. Při omezení pohybu je odlesk tlumenější a cyklus trvá 9 sekund. Každá ze tří hvězdiček se krátce rozzáří, když přes ni přejde nejjasnější část odlesku. Při omezení pohybu se mění jen jas hvězdiček, bez zvětšení a otočení. Pixelové logo C64 zůstává původní. V obou nabídkách se pod logem každých 5,5 sekundy střídá šest zpráv o hře, její historii, kódu pro 6502, TypeScriptu, zvuku a grafice. Vlevo jsou uvedeni tvůrci originálu, vpravo technologie webové verze.

Na vektorové titulní obrazovce jezdec třikrát za 17 sekund mrkne v nestejných rozestupech. Při nádechu se mu zvolna zvedá hrudník a hlava. Větve se kývají kolem kmene a mraky se pomalu posouvají. Při omezení pohybu se cyklus dýchání prodlouží ze 4,6 na 6 sekund a zpomalí i vítr. Titulní obrazovka C64 zůstává statická.

V sestavě 20 prošlo 83 jednotkových testů a 46 scénářů v Chromiu včetně měření dozvuku obou hudebních režimů. Testy animace jezdce, pozadí a třpytu loga prošly také ve Firefoxu a WebKitu. V Edge ve Windows se zapnutým omezením pohybu jsme bez emulace systémové předvolby ověřili mrkání, dýchání i pohyb větví a mraků v reálném čase.

### Obraz a přístupnost

Ikona hor přepne vektorovou krajinu mezi plným a jednoduchým pozadím. Volba zůstává v prohlížeči. Pokud je v systému zapnuté omezení pohybu, hra při prvním spuštění použije jednodušší pozadí. Kamera se při pádu neotřásá a vzdálená krajina stojí v obou režimech. Pohybují se trať, jezdci a aktivní překážky. Přepínač zachová skoky i posun obou drah.

V nabídce procházejte ikony šipkami, další prvky klávesami Tab a Shift+Tab. Enter aktivuje vybrané tlačítko. Esc zavře dialog nebo uvolní výběrové pole. Po návratu ze skryté karty potvrďte pokračování a znovu stiskněte plyn. Na širokém displeji 21∶9 přidává vektorový pohled po stranách ukazatele obou hráčů. Číselná rychlost je v jednotkách původní hry. Postranní pásy neodhalí další překážky.

### Rozdíly proti C64

- Web spouští vlastní rozhraní a závodní rutiny z dodané hry. Vynechává nahrávání z diskety i intro Hotline. Herní rozhraní včetně editoru a nápovědy je v angličtině.
- Přepnutí obrazu zachovává společnou simulaci PAL. Vektorová motorka používá stylizované pózy a terén vychází z profilu. Režim C64 zvětšuje obraz 304 × 200 bodů. Místy se liší časomíra při neúplném překreslení ve VICE. Níže jsou uvedeny výsledky porovnání.
- Zvuk C64 syntetizuje původní sekvence. Analogový filtr a barva čipu jsou přibližné. Vylepšené stereo přidává prostorové rozložení a zvuky povrchů.
- Ukládání patří danému prohlížeči a adrese hry. Sady lze přenášet souborem, rozehraný závod po zavření stránky zanikne. Hra dvou lidí je místní.

### Editor tratí

1. V nabídce otevřete **Editor**. Poprvé dostanete kopii tratí A–X, později svůj poslední návrh. Vyberte trať, změňte název a prostředí. **New course** vyprázdní jen vybranou trať a zachová start.
2. Klikněte do náhledu nebo táhněte po profilu celé trati. Bílý rámeček ukazuje viditelných 38 sloupců, žlutý označuje kurzor. Šipky posouvají kurzor po sloupci, Home a End skáčou na kraj. Po psaní nebo výběru v poli ho opusťte klávesou Esc.
3. Zvolte jednu z [64 šablon](../assets/tracks/editor.csv). Číslo v závorce udává šířku, žlutý pruh ukazuje rozsah přepisu. **Mezerník** otiskne prvek, **Insert** vloží mezeru a posune zbytek doprava, pokud je poslední sloupec prázdný. **Delete** odstraní sloupec a posune zbytek doleva. **Ctrl+Z** vrátí i přepsání celé sady. Historie má 64 kroků a končí zavřením stránky.
4. **Test ride** spustí jízdu s nastaveným počtem hráčů bez zápisu rekordů. V pauze nebo po dojezdu zvolte **Back to editor**. Zůstane stejný sloupec, prvek i historie. V přepíná oba vzhledy i v editoru.
5. **Play set** zpřístupní vlastní tratě pro samostatné závody, série i losování. Rekordy patří do vlastní sady. Úprava povrchu nebo prostředí vynuluje rekord dané trati na výchozích 50,00 s. Tlačítko **Custom set · Use original**, návrat z editoru tlačítkem Menu i nové otevření stránky aktivují původní tratě.

#### Uložení a přenos

Návrh včetně kurzoru, nástroje a rekordů se ukládá do `localStorage` pod klíčem `kikstart:editor:1`. Tři ruční zálohy jsou oddělené v IndexedDB (`kikstart-sets`, úložiště `sets`). **Save** zachytí celou sadu v daný okamžik. Další změny zálohu automaticky nepřepisují. Pokud místní zápis selže, před zavřením stránky použijte **Export JSON**.

- **JSON** zachová diakritiku i rekordy. [Formát](src/sets.ts) používá značku `Kikstart-II`, verzi 1 a CRC32 serializovaného objektu `set` v UTF-8. Import přijímá soubory do 128 KiB.
- **C64** přenáší [blok 7 168 bajtů](../assets/tracks/courses.bin) bez adresy PRG. Prvních 6 144 bajtů obsahuje 24 × 256 ID, dalších 960 údaje o tratích a rekordech, posledních 64 je nulových. Export převádí text na velká písmena bez diakritiky. Při nepodporovaném znaku použijte JSON. Formát C64 nemá kontrolní součet, takže změnu platného ID na jiné platné ID nelze rozpoznat.

[Datové zkoušky](test/editor.test.ts) porovnávají originál po převodu C64 → JSON → C64 po bajtech, všech 64 otisků a přerušenou rampu. [Testy v Chromiu](e2e/editor.pw.ts) zahrnují návrat z jízdy, obě grafiky, uzavření karty, simulované vyčerpání kapacity, místní zálohu, poškozený import a oddělené rekordy. Samostatný HTML soubor prošel importem a exportem na disku. Přenos na fyzickém C64 nebyl testován. Upravené tratě používají základní kresbu sloupců bez dekorací závislých na původním rozložení. Editor dovolí i nesjízdné kombinace.
