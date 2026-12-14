# Kikstart II · The Construction Set

[English](README.md) · **Čeština**

**[▶ Hrát přímo v prohlížeči](https://majklvi.github.io/Kikstart/)**

[Stáhnout pro hraní offline](https://github.com/majklvi/Kikstart/raw/refs/heads/gh-pages/index.html) · Stažený soubor `index.html` otevřete v prohlížeči.

**[Rychlý start](docs/rychly-start.cs.md)** · **[Herní strategie a přehled překážek](docs/strategie.cs.md)**

Motocyklové závody na 24 tratích A–X pro jednoho nebo dva hráče. Webová verze 20 nabízí přepínání mezi obrazem C64 a vektorovou grafikou. DOSová verze 21 se sestavuje pro 286/EGA i 386/VGA.

## Web

Použijte Node.js 22 LTS s npm. Z kořene repozitáře spusťte

```sh
cd web
npm ci
npm run build
```

Otevřete `web/dist/Kikstart.html` přímo z disku. Enter otevře nabídku a další Enter spustí výchozí sérii A–E. [Ovládání, zvuk a editor](web/README.md).

Při vývoji použijte `npm run dev`. Testy spouštějte ze složky web po sestavení.

```sh
npm test
npx playwright install chromium
npm run test:e2e
```

## DOS

Nainstalujte Python 3.12 a NASM 2.16.03. Z kořene repozitáře spusťte v PowerShellu

```powershell
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r dos/requirements.txt
.venv\Scripts\python.exe dos/build.py
```

Pokud NASM není v PATH, připojte k poslednímu příkazu `--nasm C:\cesta\nasm.exe`. Na Linuxu použijte `python3` a následně `.venv/bin/python`.

Rozbalte `dos/KIKDOS.ZIP` do jednoho adresáře na DOSovém počítači nebo v DOSBoxu. Ponechte oba programy a pět datových souborů pohromadě. Ve Windows s dosbox.exe v PATH lze rovnou použít uvedené spouštěče.

| Program | Procesor a grafika | Volná konvenční paměť | Spouštěč |
| --- | --- | --- | --- |
| KIK286.COM | 286+, EGA | 512 KiB | dos/play286.cmd |
| KIKSTART.COM | 386+, VGA | 448 KiB | dos/play.cmd |

Zvuk zvolte při startu. [Ovládání a nastavení Sound Blasteru](dos/README.TXT).

## Zdrojová data

Obě sestavení jsou nezávislá na původní disketě, PRG i úplném výpisu paměti. [Mapa dat](assets/sections.json) určuje, kam se při sestavení načtou jednotlivé bloky do prázdné paměti. Obsahují části původních rutin 6502 pro přípravu tratí a fyziku, grafiku a hudební tabulky. [Překladač pro DOS](dos/translate.py) převádí závodní logiku do assembleru x86. Na webu ji zpracovává [simulace](web/src/routines.ts).

Složka art obsahuje výtvarné podklady obou portů. V analysis/vice jsou referenční průběhy závodů pro testy. WAV v assets/audio jsou zkrácené referenční nahrávky pro kontrolu zvuku. Původní hra a převzatá data náležejí jejich autorům a držitelům práv.
