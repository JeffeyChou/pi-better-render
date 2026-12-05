/**
 * PI_BETTER_RENDER_TEX_PACKAGES end to end in pi's math backend. A file of its
 * own: MathJax reads the setting once, when it loads, and node --test runs
 * each test file in a separate process.
 */
import assert from "node:assert/strict";
import { test } from "node:test";

process.env.PI_BETTER_RENDER_TEX_PACKAGES = "ams, mathtools, nosuchpackage";
await import("../src/pi/math-backend.ts");
const { formulaSvg, loadMathJaxSync, MathError, mathjaxPackages, texPackagesStatus } = await import("../src/core/math/mathjax.ts");
loadMathJaxSync();

test("PI_BETTER_RENDER_TEX_PACKAGES chooses the packages MathJax loads", () => {
	assert.deepEqual(mathjaxPackages(), { packages: ["base", "configmacros", "ams", "mathtools"], unknown: ["nosuchpackage"] });
	assert.equal(texPackagesStatus(), "base, configmacros, ams, mathtools (unknown, ignored: nosuchpackage)");
});

test("chosen packages typeset; packages left out are errors; built-in macros stay", () => {
	assert.doesNotThrow(() => formulaSvg("\\begin{pmatrix}1&0\\\\0&1\\end{pmatrix} \\coloneqq A", true));
	assert.throws(() => formulaSvg("\\ce{H2O}", false), MathError);
	assert.throws(() => formulaSvg("\\qty{3}{m}", false), MathError);
	assert.match(formulaSvg("a \\div b", false), /data-c="F7"/);
	assert.doesNotThrow(() => formulaSvg("\\llbracket A \\rrbracket", false));
	// \bm is \boldsymbol, which needs the boldsymbol package.
	assert.throws(() => formulaSvg("\\bm{x}", false), MathError);
});
