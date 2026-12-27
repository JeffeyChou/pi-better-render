# pi-better-render

Render Markdown, code, tables and LaTeX as replies stream in [pi](https://pi.dev). In Claude Code,
the plugin renders formulas and tables when each text block is complete. Formulas appear as images
in supported terminals and as Unicode text elsewhere.

[Install](#install) · [Supported terminals](#supported-terminals) · [Configuration](#commands-and-environment-variables) · [Release notes](https://github.com/JeffeyChou/pi-better-render/releases)

![Streaming Markdown, tables, code and formulas in Ghostty](assets/demo.gif)

Only the display changes. The session, transcript and model context keep the original Markdown and
LaTeX. MathJax 4 runs in process at about 1 ms per formula, with no browser, Pandoc or daemon.

## Install

### pi

```sh
pi install npm:pi-better-render
```

To try it for one session, run `pi -e npm:pi-better-render`. To install from the repository,
run `pi install git:github.com/JeffeyChou/pi-better-render`.

### Claude Code

Run this at the Claude Code prompt, then start a new session or run `/reload-plugins`.

```
/plugin install better-render --marketplace JeffeyChou/pi-better-render
```

### Installer for either host

The [`better-render`](packages/better-render) CLI checks your setup and runs the host's installer.

```sh
npx better-render install --target pi   # or --target claude
npx better-render doctor                # hosts, versions and what is installed
```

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
- **Markdown images (pi):** in a Kitty graphics terminal, `![plot](plots/result.png)` in a
  top-level paragraph previews a PNG or JPEG inside the session working directory once the reply
  finishes. HTTPS images stay links until you select a URL with `/better-render images`. No
  redirects, SVGs or other URL schemes. Limits per session: 32 images, 4 MiB and 16 megapixels
  each. Use `clear-cache` to refresh files and forget approvals. Previews are display-only.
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
| `images` | Select one HTTPS image to fetch and preview in this session |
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

## Contributing

We welcome [pull requests](https://github.com/JeffeyChou/pi-better-render/pulls) and
[issues](https://github.com/JeffeyChou/pi-better-render/issues/new/choose).
See the [contributing guide](CONTRIBUTING.md) for development setup, tests and examples of useful reports.

## Credits

[MathJax](https://www.mathjax.org) (Apache-2.0) is bundled in `vendor/`; see `vendor/LICENSE`. The
Claude Code plugin also bundles [resvg-wasm](https://github.com/thx/resvg-js) (MPL-2.0); see
`plugins/claude/lib/LICENSES.md`. The Kitty diacritic table and the formula-scaling approach are
adapted from [Fadouse/pi-math](https://github.com/Fadouse/pi-math) (MIT).

## License

MIT
