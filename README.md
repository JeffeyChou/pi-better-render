# pi-better-render

Rich rendering of Markdown, code, tables and LaTeX formulas for terminal coding agents: in
[pi](https://pi.dev) while the reply streams, and in Claude Code as a plugin. Formulas are images in
terminals with the Kitty graphics protocol and a Unicode approximation elsewhere.

![Streaming Markdown, tables, code and formulas in Ghostty](assets/demo.gif)

It is display only: it changes how a reply is drawn, never the reply, so the session, the transcript
and the model's context keep the original Markdown and LaTeX. MathJax 4 runs in process, with no
browser, Pandoc or daemon, at about 1 ms per formula.

## Supported hosts

| Host | Status | What it renders | When |
|---|---|---|---|
| pi | ✅ Supported | The whole reply: Markdown, code, tables, formulas, Mermaid | While the reply streams |
| Claude Code 2.1.330+ | ✅ Supported (plugin) | Text blocks with formulas or tables; the rest stays Claude Code's Markdown | Once each text block is complete |
| Codex (`codex`) | ❌ Not yet | – | – |
| Antigravity CLI (`agy`) | ❌ Not yet | – | – |

In Claude Code, formulas with CJK in `\text{…}` stay text (the plugin sandbox has no fonts), and
there is no TeX fallback, Mermaid, code copy button or formula copying.

Codex (checked with 0.171.0) and the Antigravity CLI (checked with 1.5.15) have no extension point
that changes how a reply is drawn in the terminal: their plugins add skills, MCP servers and hooks,
and the Antigravity CLI's UI sidecars show in the browser or IDE. `better-render doctor` lists them
with this reason, and `better-render install --target codex|agy` refuses.

## Supported terminals

| Terminal | pi | Claude Code |
|---|---|---|
| Ghostty | Images (Unicode placeholders), tested 1.3.1 | Images |
| kitty | Images (Unicode placeholders), tested 0.49.2 | Images |
| WezTerm | Images (direct placements), tested 20240203 and nightly 20261026 | Text |
| Warp | Images (direct placements), not tested | Text |
| Other terminals with Kitty graphics | Images, with the override below | Text; `images: on` to try |
| tmux, screen, terminals without Kitty graphics | Text | Text |

"Text" means formulas as a Unicode approximation; everything else still renders. pi was tested with
pi 1.4.0 on macOS, in light and dark themes, fullscreen and regular mode. For a terminal pi does not
detect, start it with `PI_IMAGE_PROTOCOL=kitty`, plus `PI_BETTER_RENDER_IMAGES=placeholder` if the
terminal supports Unicode placeholders.

## Install

pi:

```sh
pi install npm:pi-better-render
pi install git:github.com/JeffeyChou/pi-better-render
pi -e npm:pi-better-render              # one run without installing
```

Claude Code, at its prompt (then start a new session or run `/reload-plugins`):

```
/plugin install better-render --marketplace JeffeyChou/pi-better-render
```

Or let the [`better-render`](packages/better-render) installer run the host's own installer:

```sh
npx better-render install --target pi   # or --target claude
npx better-render doctor                # hosts, versions and what is installed
```

## TeX packages

MathJax loads 33 TeX packages by default, among them AMS, mathtools, physics, mhchem, braket, cancel
and bbm (the full list is in [`src/core/math/mathjax-lib.cjs`](src/core/math/mathjax-lib.cjs)).
`PI_BETTER_RENDER_TEX_PACKAGES` changes the list; in Claude Code the plugin's `texPackages` option
does, falling back to the variable. Separate names with commas or spaces:

```sh
PI_BETTER_RENDER_TEX_PACKAGES=-physics                        # the default without physics
PI_BETTER_RENDER_TEX_PACKAGES=ams,mathtools,boldsymbol,mhchem # only these
```

- `base` and `configmacros` always load; `configmacros` defines the built-in `\bm`, `\llbracket`,
  `\rrbracket` and `\div`. `\bm` also needs `boldsymbol`.
- Unknown names are ignored and listed by `/better-render status`.
- The setting is read when MathJax loads: restart pi or Claude Code after changing it.

`\div` is always the division sign, although `physics` redefines it as ∇·; write `\divergence` for
that ([#12](https://github.com/JeffeyChou/pi-better-render/issues/12)). `physics` also prints `\Re`
and `\Im` as Re and Im; `-physics` gives LaTeX's ℜ and ℑ.

## What it renders

- **Markdown:** headings, emphasis, clickable links (OSC 8), lists and task lists, quotes, GitHub
  callouts (`> [!NOTE]`, `[!TIP]`, `[!WARNING]` …) and rules.
- **Code:** a background block with the language label and syntax highlighting. In pi's fullscreen
  mode a **Copy** button copies the source without fences or line numbers.
- **Tables:** rounded borders, column alignment and correct CJK widths. Narrow terminals shrink the
  columns, then show cards.
- **Math:** `$…$`, `\(…\)`, `$$…$$`, `\[…\]` and the AMS environments, inline formulas inside the line,
  in the theme's text color on light and dark backgrounds. `\text{中文}` uses a system CJK font or
  downloads Noto Sans SC/KR once (SHA-256 pinned). In pi, formulas MathJax rejects go to a local
  `latex`+`dvipng` or `tectonic` when installed, and formulas stay in the scrollback after pi exits.
- **Copying (pi, fullscreen mode):** selected text copies formulas as their LaTeX source (`$…$`,
  `$$ … $$`), so pasted answers are working Markdown. In regular mode the terminal copies the image
  placeholder characters.
- **Mermaid (pi):** flowchart, sequence, state, class and ER diagrams as box drawings. The renderer
  (about 11 MB) is downloaded to `~/.pi/agent/better-render/deps` on the first diagram; until then,
  and for other diagram types, the block stays code.

## Commands and environment variables

pi: `/better-render <argument>`

| Argument | Effect |
|---|---|
| `status` | Renderer state, math engine, TeX packages, cache hit rates and formula timings |
| `on` / `off` | Rich rendering, or pi's built-in Markdown |
| `math:streaming` / `math:final` / `math:off` | Formula images while streaming, after the message ends, or never |
| `lines` | Toggle line numbers in code blocks |
| `mermaid` | Toggle Mermaid diagrams (off shows their source) |
| `clear-cache` | Drop cached renders and free terminal images (formulas in the scrollback go blank) |

Claude Code: `/better-render` shows whether formulas are images and why, the math engine, the TeX
packages, the formula color and the last error. Options are in `/plugin` → better-render → configure:

| Option | Effect |
|---|---|
| `images` | `auto` (images in Ghostty and kitty), `on` or `off` |
| `cellAspect` | Font cell height / width, 2.1 by default; raise it if formulas look squashed |
| `formulaColor` | A `#rrggbb` color; empty: white or black by Claude's theme |
| `texPackages` | The [TeX packages](#tex-packages) setting |

Environment variables (pi; Claude Code reads only `PI_BETTER_RENDER_TEX_PACKAGES`):

| Variable | Effect |
|---|---|
| `PI_BETTER_RENDER_TEX_PACKAGES=…` | Which MathJax TeX packages to load ([TeX packages](#tex-packages)) |
| `PI_BETTER_RENDER_IMAGES=placeholder\|direct\|off` | Override terminal detection |
| `PI_BETTER_RENDER_TEX=off\|latex\|tectonic` | Pick the TeX fallback |
| `PI_BETTER_RENDER_MERMAID_INSTALL=0` | Never download the Mermaid renderer |
| `PI_BETTER_RENDER_FONT_DOWNLOAD=0` | Never download a CJK font |
| `PI_BETTER_RENDER_DEPS_DIR`, `PI_BETTER_RENDER_FONTS_DIR` | Where downloads go |
| `PI_BETTER_RENDER_DEBUG=1` | Log context-sanitizer checks to `~/.pi/agent/better-render-debug.log` |

## Development

```sh
npm test                                                  # unit tests (rebuilds vendor/ and plugins/claude/lib first)
npm run typecheck
npm run test:claude                                       # the plugin in Claude Code's sandbox (needs `claude`)
npm run test:installer
npm run check:pack                                        # what each npm package would publish
node tools/verify-pi-tarball.mjs                          # the pi tarball, installed clean, renders
node tools/verify-claude-install.mjs                      # the plugin, installed from the marketplace into an empty config
npm run bench                                             # streaming cost per delta
npm run preview -- test/fixtures/perceptron.md [--live]   # render a file in this terminal
```

| Path | What it is |
|---|---|
| `src/core` | Host-neutral renderer: Markdown lexer, block, inline and CJK table layout, MathJax (TeX → SVG → PNG), caches |
| `src/pi` | pi extension: the Markdown component patch, Kitty graphics, copying, fonts, TeX fallback, Mermaid, resvg-js |
| `src/claude`, `plugins/claude` | Claude Code plugin: the render hook and `Image` elements, with MathJax and resvg-wasm bundled into `plugins/claude/lib` |
| `packages/better-render` | The `better-render` installer and `doctor` (its own npm package) |

`npm run build` writes `vendor/` (the MathJax parts in use, so an install is about 15 MB instead of
118 MB) and `plugins/claude/lib/` (ES module chunks within Claude Code's 1 MiB-per-file and 8 MiB
limits, `resvg.wasm`, glyph data as JSON). Both are committed, because pi installs git packages and
Claude Code installs plugins without a build step; CI checks that they match their sources.
`npm publish` runs the typecheck and tests first.

## Changelog

### 0.6.0 (2026-12-04)

- Claude Code plugin (`plugins/claude`), installed from this repository's marketplace: formula
  images in Ghostty and kitty and aligned CJK tables in Claude Code replies, display only
  ([#10](https://github.com/JeffeyChou/pi-better-render/pull/10)).
- `\div` is the division sign again; the bundled `physics` package had turned it into ∇·
  ([#12](https://github.com/JeffeyChou/pi-better-render/issues/12)).
- `PI_BETTER_RENDER_TEX_PACKAGES` and the plugin's `texPackages` option choose the MathJax TeX
  packages ([#13](https://github.com/JeffeyChou/pi-better-render/pull/13)).
- The [`better-render`](packages/better-render) installer: `install --target pi|claude` and
  `doctor`, which lists Codex and the Antigravity CLI as not supported yet
  ([#11](https://github.com/JeffeyChou/pi-better-render/pull/11)).
- The renderer is split into a host-neutral core (`src/core`) and the pi adapter (`src/pi`). pi's
  rendering is unchanged; the extension entry moved to `src/pi/index.ts`.

### 0.5.0 (2026-10-31)

All in [#6](https://github.com/JeffeyChou/pi-better-render/pull/6).

- Formulas were nearly invisible in light terminals with pi's default `system` theme
  ([#5](https://github.com/JeffeyChou/pi-better-render/issues/5)). They now take the theme's text
  color, and messages already on screen follow theme switches.
- Selecting text in fullscreen mode copies formulas as their Markdown source instead of placeholder
  characters.
- Tested in Ghostty, kitty and WezTerm, with a terminal support table in this README.
- WezTerm showed only the last row of a display formula, and only the last copy of a formula used
  twice. Every row and every copy now shows.
- A terminal started from a Ghostty or kitty shell (`open -a WezTerm`) was taken for Ghostty or kitty
  and got garbled formulas.

### 0.4.0 (2026-10-18)

- Copy buttons on code blocks in fullscreen mode
  ([#2](https://github.com/JeffeyChou/pi-better-render/pull/2), by @xiaotianxt).
- Font download tests wait for the download instead of a fixed delay (#3, #4).

### 0.3.0 (2026-10-12)

- Formulas stay in the scrollback after pi exits, and after `/new`, `/resume` or `/reload`
  ([#1](https://github.com/JeffeyChou/pi-better-render/pull/1)).
- Formulas survive pi's fullscreen redraws, which delete image placements.
- Formula images in WezTerm and Warp, through direct placements. `PI_BETTER_RENDER_IMAGES` overrides
  the detection.

### 0.2.0 (2026-09-24)

- Mermaid diagrams as box drawings, with the renderer downloaded on first use, and
  `/better-render mermaid`.
- CJK text in formulas, with Noto Sans SC/KR downloaded when no system font covers it.
- MathJax is bundled into `vendor/`, so an install shrinks from 118 MB to about 15 MB.

### 0.1.0 (2026-09-24)

- First release: streaming Markdown, code, tables and MathJax 4 formula images in pi's TUI, display
  only, with incremental lexing.

## Credits

[MathJax](https://www.mathjax.org) (Apache-2.0) is bundled in `vendor/`; see `vendor/LICENSE`. The
Claude Code plugin also bundles [resvg-wasm](https://github.com/thx/resvg-js) (MPL-2.0); see
`plugins/claude/lib/LICENSES.md`. The Kitty diacritic table and the formula-scaling approach are
adapted from [Fadouse/pi-math](https://github.com/Fadouse/pi-math) (MIT).

## License

MIT
