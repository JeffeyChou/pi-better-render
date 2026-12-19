# Contributing to pi-better-render

We welcome bug reports, feature requests, documentation improvements and code changes.

## Open an issue

[Search existing issues](https://github.com/JeffeyChou/pi-better-render/issues) first. If you can
reproduce a reported bug on another terminal, add your setup and results to that thread.

For a [bug report](https://github.com/JeffeyChou/pi-better-render/issues/new?template=bug_report.md),
show what happened and what you expected. Include the shortest Markdown or LaTeX example that
triggers the problem. For display bugs, a screenshot helps. For copying bugs, paste the actual
clipboard text in a code block. Remove private content from examples and logs.

Include your host and version, renderer version, OS, terminal, and any relevant settings or
extensions. For example, [#16](https://github.com/JeffeyChou/pi-better-render/issues/16) explains
how selecting a message border changes the copied text and identifies the two extensions involved.

For a [feature request](https://github.com/JeffeyChou/pi-better-render/issues/new?template=feature_request.md),
describe the task, where the current behavior falls short and the result you want.

## Development

Use Node.js 20 or later and npm. CI runs Node.js 22. From a checkout of your fork, run

```sh
npm ci
npm run typecheck
npm test
```

To work on one case, run its test file directly. You can also preview a Markdown fixture outside pi.

```sh
node --import tsx --test test/copy-formula.test.ts
npm run preview -- test/fixtures/perceptron.md --live
```

### Where to make changes

| Path | Responsibility |
|---|---|
| `src/core` | Shared Markdown lexer, layout, CJK tables, MathJax rendering and caches |
| `src/pi` | pi integration, Kitty graphics, copying, fonts, TeX fallback and Mermaid |
| `src/claude`, `plugins/claude` | Claude Code render hook, image elements and plugin files |
| `packages/better-render` | The standalone installer and `doctor` command |

Both hosts install directly from Git. Edit the sources, run `npm run build` and include any changes
it generates in `vendor/` and `plugins/claude/lib/`. The first contains the MathJax modules we use.
The second contains the plugin bundle, resvg-wasm and glyph data. `npm test` runs the build first.
CI checks that the committed files match the build.

### Additional checks

Run the checks relevant to your change. The Claude Code checks require the `claude` CLI.

| Command | What it checks |
|---|---|
| `npm run test:claude` | Marketplace validation and plugin tests in Claude Code's sandbox |
| `node tools/verify-claude-install.mjs` | Plugin installation into an empty Claude Code configuration |
| `npm run test:installer` | Installer and host detection |
| `npm run check:pack` | Contents of both npm packages |
| `node tools/verify-pi-tarball.mjs` | Rendering from a clean installation of the pi tarball |
| `npm run bench` | Streaming cost per delta |

## Submit a pull request

Start a branch from `main` and keep the change focused. For a bug fix, add a test that fails before
the fix and passes afterward. Rendering changes should preserve the original reply, transcript and
model context.

Follow the [PR template](.github/pull_request_template.md). [#17](https://github.com/JeffeyChou/pi-better-render/pull/17)
is an example of a compatibility fix that explains the cause and how to reproduce it.

- Link the issue with `Fixes #123` if merging the PR should close it.
- Under **What changed**, describe the behavior before and after the change and why it works.
- Under **Scope**, name the affected hosts and any limitations.
- Under **Testing**, list the commands, results and relevant terminal or host versions. Mention
  anything you could not test.
