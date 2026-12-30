# Contributing to Cimaps

Bug reports, translations and code are all welcome, in English or Portuguese.

For a large change, open an issue first so we can agree on the approach before you spend time on it.

## Reporting a bug

Use the bug report form. The most useful things to include are:

- the steps that lead to the problem;
- a screenshot, if it is visible on the map;
- the game log, if the problem is in the game: `Cities_Data\output_log.txt`, in the game folder. Look for lines with `[Cimaps]`;
- the exported `.moderncsl.json.gz`, if only one city has the problem. It contains the whole city, including the names you gave.

Report security problems privately, as described in [SECURITY.md](SECURITY.md).

## Working on the viewer

You don't need the game or a build. Serve the folder and open it in a browser:

```
python -m http.server 8000 --directory viewer
```

Open http://localhost:8000 and drag in a `.moderncsl.json.gz` or `.cslmap` file.

When you change a script or the stylesheet, raise the `?v=` number in `viewer/index.html`, so that players don't keep running the
old cached file.

Run the tests with Node.js 22 or newer. There is nothing to install:

```
node --test "tests/*.test.js"
```

| File | Role |
|---|---|
| `app.js` | Library, map drawing, search, panels and export |
| `parser.js` | Turns a `.cslmap` or `.moderncsl.json` into map data |
| `rotas.js` | Directions (*rotas*) |
| `linhas.js` | Transit line figures (*linhas*) |
| `config.js` | Player settings: units and theme. Everything is stored in metres and converted only when shown |
| `store.js` | Saved maps, in IndexedDB |
| `pasta.js` | Reads the export folder (*pasta*) when the game is closed |
| `i18n.js`, `lang/` | Translations |

## Working on the mod

See [Build](README.md#build) in the README. The game runs on an old Mono version, so the code must compile with the .NET 3.5
compiler, which supports C# 3 only: no string interpolation, `?.`, `async` or optional parameters.

Automated checks cannot build the mod, because that needs the game's own DLLs. Please test your change in the game and say in the
pull request what you tested. Don't commit the game's DLLs.

If you change the exported file, update [docs/format.md](docs/format.md). Prefer adding fields to changing existing ones, so that
older files still open.

## Translating

### Fixing a text

Found a wrong or strange translation? Use the [translation form](../../issues/new?template=translation.yml), or the translations
discussion on the mod's Steam Workshop page. Copy the text exactly as it appears, so that we can find it in the code.

To fix it yourself, search for that text in `viewer/js/lang/` (map) and `src/Txt.cs` (game), change it and open a pull request.
Small fixes are welcome, even a single word.

### Adding a language

There are two sets of texts, and a complete translation covers both:

1. **Viewer:** copy `viewer/js/lang/en.js` to `viewer/js/lang/<code>.js`. Translate the values, and keep the keys and the
   `{placeholders}`. Then add the script to `viewer/index.html`, the language to `LOCALES` and `NOMES` in `viewer/js/i18n.js`,
   and a simplified flag to `BANDEIRAS` in `viewer/js/app.js`.
   In the `labels` block, the keys are in Portuguese because that is how building types are saved in the maps.
2. **Mod:** add a catalog to `src/Txt.cs`.

`<code>` is the game's language code, such as `de` or `fr`. The tests check for missing keys and placeholders.

## Code style

- Follow the style of the file you are in.
- Comments and many names are in Portuguese. English is fine in new code.
- Don't add dependencies to the viewer without discussing it first. It has to work offline, with no build.
- Never write text for the player directly in the code. Add it to all the catalogs.

## Pull requests

Keep each one to a single subject, and explain what changed for the player. By contributing, you agree that your work is
released under the project's license: [GPL-3.0-or-later](LICENSE) with the [game exception](LICENSE-EXCEPTION.md).
