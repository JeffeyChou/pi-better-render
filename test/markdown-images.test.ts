import assert from "node:assert/strict";
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, test } from "node:test";
import { setCellDimensions, visibleWidth } from "@earendil-works/pi-tui";
import { Resvg } from "@resvg/resvg-js";
import { noMath } from "../src/core/render/context.ts";
import { setRenderRequester } from "../src/core/state.ts";
import { plainStyle } from "../src/core/style.ts";
import { selectionWithFormulas } from "../src/pi/copy.ts";
import { forgetImages, installFrameHook, PLACEHOLDER, setKittyWriter } from "../src/pi/kitty.ts";
import { MarkdownImages } from "../src/pi/markdown-images.ts";
import { RichMarkdown, renderMarkdown } from "../src/pi/rich-markdown.ts";

setKittyWriter(undefined);
setCellDimensions({ widthPx: 10, heightPx: 20 });
const png = new Resvg('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200"><rect width="400" height="200" fill="red"/></svg>').render().asPng();
const original = process.env.PI_BETTER_RENDER_IMAGES;
const style = plainStyle();
const remote = "https://example.org/chart.png";

afterEach(() => {
	if (original === undefined) delete process.env.PI_BETTER_RENDER_IMAGES;
	else process.env.PI_BETTER_RENDER_IMAGES = original;
	setRenderRequester(undefined);
	forgetImages();
});

function redraw(): Promise<void> {
	return new Promise((resolve) => setRenderRequester(resolve));
}

function render(images: MarkdownImages, source: string, streaming = false) {
	return renderMarkdown(source, 60, { style, math: noMath, streaming, images });
}

test("local preview keeps the source, fits padding and follows a resize", { timeout: 5000 }, async (t) => {
	process.env.PI_BETTER_RENDER_IMAGES = "placeholder";
	const dir = mkdtempSync(join(tmpdir(), "pi-preview-"));
	t.after(() => rmSync(dir, { recursive: true, force: true }));
	writeFileSync(join(dir, "a b.png"), png);
	const images = new MarkdownImages(dir);
	const source = "![chart](a%20b.png)";
	const message = new RichMarkdown(source, { style, math: noMath, images, paddingX: 1, streaming: false });
	let frame = "";
	const terminal = { write(data: string) { frame += data; } };
	t.after(installFrameHook(terminal, "placeholder"));
	const loaded = redraw();
	assert.match(message.render(22).join(""), /\[image: chart\]/);
	await loaded;
	const lines = message.render(22);
	assert.equal(lines.length, 5);
	assert.ok(lines.every((line) => line.includes(PLACEHOLDER) && visibleWidth(line) === 21));
	assert.equal(selectionWithFormulas(lines), source);
	assert.equal(message.render(42).length, 10);
	assert.equal(frame, "");
	terminal.write(lines.join("\n"));
	assert.ok(frame.includes("a=T,f=100") && frame.includes("iVBORw0KGgo"));
	frame = "";
	terminal.write(lines.join("\n"));
	assert.ok(!frame.includes("a=T,f=100"));
});

test("remote URLs require a selection; cached previews survive redraws, not clear-cache", { timeout: 5000 }, async (t) => {
	process.env.PI_BETTER_RENDER_IMAGES = "direct";
	const images = new MarkdownImages(process.cwd());
	const request = t.mock.method(globalThis, "fetch", async (target: URL, init: RequestInit) => {
		assert.equal(target.href, remote);
		assert.equal(init.redirect, "error");
		assert.equal(init.credentials, "omit");
		return new Response(new Uint8Array(png));
	});
	const source = "![chart](" + remote + ")";
	render(images, source, true);
	render(images, "~~~\n" + source + "\n~~~");
	assert.equal(images.pendingUrls, 0);
	assert.ok(render(images, source).join("").includes("/better-render images"));
	await images.choose(async () => undefined);
	assert.equal(request.mock.callCount(), 0);
	const loaded = redraw();
	await images.choose(async (_, urls) => {
		assert.deepEqual(urls, [remote]);
		return urls[0];
	});
	await loaded;
	const lines = render(images, "Before " + source + " after");
	assert.ok(lines[0]?.includes("Before") && lines.at(-1)?.includes("after"));
	assert.ok(lines[1]?.includes(PLACEHOLDER));
	assert.deepEqual(render(images, source), lines.slice(1, -1));
	images.clear();
	assert.ok(!render(images, source).join("").includes(PLACEHOLDER));
	assert.equal(request.mock.callCount(), 1);
});

test("out-of-root paths, symlinks, unsafe schemes and unsupported terminals do not preview", { timeout: 5000 }, async (t) => {
	process.env.PI_BETTER_RENDER_IMAGES = "placeholder";
	const dir = mkdtempSync(join(tmpdir(), "pi-preview-"));
	const outside = mkdtempSync(join(tmpdir(), "pi-outside-"));
	t.after(() => {
		rmSync(dir, { recursive: true, force: true });
		rmSync(outside, { recursive: true, force: true });
	});
	writeFileSync(join(outside, "photo.png"), png);
	symlinkSync(outside, join(dir, "linked"), "dir");
	const images = new MarkdownImages(dir);
	for (const href of ["../outside.png", join(outside, "photo.png"), "file:///etc/x.png", "data:text/plain,abc", "https://user@example.org/x", "http://example.org/a.png"]) {
		assert.equal(render(images, "![a](" + href + ")").join(""), "[image: a]");
	}
	const loaded = redraw();
	const source = "![a](linked/photo.png)";
	render(images, source);
	await loaded;
	assert.ok(!render(images, source).join("").includes(PLACEHOLDER));
	process.env.PI_BETTER_RENDER_IMAGES = "off";
	assert.ok(render(images, "![chart](" + remote + ")").join("").includes(remote));
	assert.equal(images.pendingUrls, 0);
});

test("clearing the cache aborts an in-flight request and forgets its approval", { timeout: 5000 }, async (t) => {
	process.env.PI_BETTER_RENDER_IMAGES = "placeholder";
	const images = new MarkdownImages(process.cwd());
	let signal: AbortSignal | null | undefined;
	t.mock.method(globalThis, "fetch", async (_: URL, init: RequestInit) => {
		signal = init.signal;
		return new Promise<Response>((_, reject) => signal?.addEventListener("abort", () => reject(new Error("cancelled"))));
	});
	const source = "![chart](" + remote + ")";
	render(images, source);
	await images.choose(async (_, urls) => urls[0]);
	assert.ok(signal && !signal.aborted);
	images.clear();
	assert.ok(signal.aborted);
	assert.ok(render(images, source).join("").includes("/better-render images"));
});

test("oversized downloads fall back to links and are not retried", { timeout: 5000 }, async (t) => {
	process.env.PI_BETTER_RENDER_IMAGES = "placeholder";
	const images = new MarkdownImages(process.cwd());
	const request = t.mock.method(globalThis, "fetch", async () => new Response(new Uint8Array(4 * 1024 * 1024 + 1)));
	const source = "![a](" + remote + ")";
	render(images, source);
	const loaded = redraw();
	await images.choose(async (_, urls) => urls[0]);
	await loaded;
	const fallback = render(images, source).join("");
	assert.ok(fallback.includes(remote) && !fallback.includes(PLACEHOLDER));
	assert.equal(images.pendingUrls, 0);
	assert.equal(request.mock.callCount(), 1);
});
