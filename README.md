# Cimaps

*[Leia em português](README.pt-BR.md)*

A mod for **Cities: Skylines** (the first game) that shows your city as a modern, searchable map in your browser.

![Cimaps](docs/workshop/capa-16x9.png)

- Search streets, districts, services, transit lines and named buildings
- Directions by car, on foot and by public transport
- Load, queues and headway for each transit line
- Layers for traffic, traffic lights, districts, and trip origins and destinations
- Export to PNG, SVG or GeoJSON
- Metric or imperial units, light or dark theme
- English, Portuguese and Spanish

The map runs on your computer. Your city is not uploaded anywhere.

## Install

Subscribe on the [Steam Workshop](https://steamcommunity.com/sharedfiles/filedetails/?id=3864874473), enable **Cimaps** in
Content Manager → Mods, open a city and click the round map button.

## How it works

The repository has two parts:

1. **The mod** (`src/`, C#) reads the open city and writes a `.moderncsl.json.gz` file. It also runs a small web server that
   only accepts connections from your own computer (`http://127.0.0.1:8746`, or the next free port up to 8755).
2. **The viewer** (`viewer/`, plain JavaScript) is the map itself. The mod serves it, and it imports the exported cities and
   saves them in the browser.

The viewer has no build step and no runtime dependencies to install. It can also open `.cslmap` files from CSL Map View.

| Folder | Contents |
|---|---|
| `src/` | The mod |
| `viewer/` | The map app |
| `lib/` | UnifiedUI library, used for the optional button integration |
| `icones/` | Logo and button images, and the script that generates them |
| `docs/` | [File format](docs/format.md) and Steam Workshop material |
| `tests/` | Tests for the viewer |

## Build

You need Windows, the game installed, and .NET Framework 3.5 (a Windows optional feature).

```powershell
.\build.ps1              # builds and installs into the game's local mods folder
.\build.ps1 -NoInstall   # only builds, into .\bin
.\build.ps1 -GameDir "D:\Steam\steamapps\common\Cities_Skylines"
```

If you are also subscribed on the Workshop, disable that copy in the game. The two conflict when both are active.

To work on the viewer alone, you don't need the game. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Roadmap

See what is planned, and how to suggest ideas, in [ROADMAP.md](ROADMAP.md).

## About the "ModernCSL" name

The mod used to be called Modern CSL Map View. The old name remains in the namespace, the DLL, the folders, the file extension
and the settings keys. Changing them would lose players' settings and break existing files. The browser storage keys that start
with `spmaps` are also kept for this reason.

## License

[GPL-3.0-or-later](LICENSE), with an [exception](LICENSE-EXCEPTION.md) that allows linking with the game. You can use, change and
share Cimaps. If you distribute a modified version, you must release its source code under the same license.

Included components are listed in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

Cimaps is an independent project. It is not affiliated with Colossal Order, Paradox Interactive, Google or CSL Map View.
