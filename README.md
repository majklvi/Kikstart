# Kikstart II · The Construction Set

**[▶ Play in your browser](https://majklvi.github.io/Kikstart/)** · [Čeština](README.cs.md)

[Download for offline play](https://github.com/majklvi/Kikstart/raw/refs/heads/gh-pages/index.html) · Open the downloaded `index.html` in your browser.

**[Quick start](docs/rychly-start.md)** · **[Riding techniques and obstacle guide](docs/strategie.md)**

Race against the computer or a friend on 24 motorcycle trials courses (A–X). The web edition (build 20) lets you switch between C64 and vector graphics during a race. The [DOS edition (build 21)](https://github.com/majklvi/Kikstart/releases/tag/dos-21) includes versions for 286/EGA and 386/VGA.

## Web

Use Node.js 22 LTS with npm. From the repository root, run

```sh
cd web
npm ci
npm run build
```

Open `web/dist/Kikstart.html` directly in your browser. Press Enter to open the menu, then Enter again to start the default A–E series. See [Controls, audio and the course editor](web/README.md) (in Czech).

For development, run `npm run dev`. To test the build, run these commands from the `web` directory.

```sh
npm test
npx playwright install chromium
npm run test:e2e
```

## DOS

Install Python 3.12 and NASM 2.16.03. Open PowerShell in the repository root and run

```powershell
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r dos/requirements.txt
.venv\Scripts\python.exe dos/build.py
```

If NASM is missing from your PATH, append `--nasm C:\path\to\nasm.exe` to the last command. On Linux, use `python3` to create the virtual environment and `.venv/bin/python` for the remaining commands.

Extract `dos/KIKDOS.ZIP` into a single directory on your DOS machine or in DOSBox. Keep both programs and all five data files together. On Windows, you can use the launchers below after building if `dosbox.exe` is on your PATH.

| Program | CPU and graphics | Free conventional memory | Launcher |
| --- | --- | --- | --- |
| KIK286.COM | 286+, EGA | 512 KiB | dos/play286.cmd |
| KIKSTART.COM | 386+, VGA | 448 KiB | dos/play.cmd |

Choose your sound device at startup. See [Controls and Sound Blaster setup](dos/README.TXT).

## Source data

You can build both ports without the original disk image, PRG or full memory dump. The [memory map](assets/sections.json) specifies where each build loads data into an empty address space. These blocks contain parts of the original 6502 routines for course setup and physics, along with graphics and music tables. The [DOS translator](dos/translate.py) converts the racing logic to x86 assembly. The web edition runs it in a [TypeScript simulation](web/src/routines.ts).

The `art` directory contains artwork for both ports. Tests use reference race traces in `analysis/vice` and short WAV excerpts in `assets/audio` to check the simulation and sound. The original game and its assets belong to their respective creators and rights holders.
