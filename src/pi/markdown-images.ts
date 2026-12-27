import { constants } from "node:fs";
import { open, realpath } from "node:fs/promises";
import { createRequire } from "node:module";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { getCellDimensions, getImageDimensions } from "@earendil-works/pi-tui";
import { bumpVersion, requestRender } from "../core/state.ts";
import { hyperlink } from "../core/text.ts";
import { rememberFormulaSource } from "./copy.ts";
import { allocateId, imageMode, MAX_PLACEHOLDER_CELLS, placeholderRows, registerImage } from "./kitty.ts";

const require = createRequire(import.meta.url);
const MAX_BYTES = 4 * 1024 * 1024;
const MAX_IMAGES = 32;
const MAX_ROWS = 24;

interface Preview {
	png: string;
	width: number;
	height: number;
	ids: Map<string, number>;
}

function inside(root: string, path: string): boolean {
	const rel = relative(root, path);
	return rel !== ".." && !rel.startsWith(".." + sep) && !isAbsolute(rel);
}

function target(href: string, cwd: string): URL | undefined {
	if (!href || href.length > 2048 || /[\x00-\x1f\x7f-\x9f\\]/.test(href) || href.startsWith("//")) return;
	try {
		if (/^https:\/\//i.test(href)) {
			const url = new URL(href);
			if (!url.username && !url.password) return url;
			return;
		}
		if (/^[a-z][\w+.-]*:/i.test(href) && !href.startsWith("file:///")) return;
		const path = href.startsWith("file:///") ? fileURLToPath(href) : resolve(cwd, decodeURIComponent(href));
		if (inside(cwd, path) && /\.jpe?g$|\.png$/i.test(path)) return pathToFileURL(path);
	} catch {
		return;
	}
}

async function localBytes(url: URL, cwd: string): Promise<Buffer> {
	const path = await realpath(url);
	if (!inside(await realpath(cwd), path)) throw new Error("Outside workspace");
	const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
	try {
		const stat = await file.stat();
		if (!stat.isFile() || stat.size > MAX_BYTES) throw new Error("Not a small file");
		const bytes = Buffer.alloc(stat.size);
		const { bytesRead } = await file.read(bytes, 0, bytes.length, 0);
		return bytes.subarray(0, bytesRead);
	} finally {
		await file.close();
	}
}

async function remoteBytes(url: URL, signal: AbortSignal): Promise<Buffer> {
	const response = await fetch(url, { redirect: "error", credentials: "omit", signal });
	if (!response.ok || !response.body || Number(response.headers.get("content-length")) > MAX_BYTES) {
		await response.body?.cancel();
		throw new Error("Image unavailable");
	}
	const reader = response.body.getReader();
	const chunks: Uint8Array[] = [];
	let size = 0;
	try {
		while (true) {
			const { value, done } = await reader.read();
			if (done) return Buffer.concat(chunks, size);
			size += value.length;
			if (size > MAX_BYTES) throw new Error("Image too large");
			chunks.push(value);
		}
	} finally {
		await reader.cancel();
	}
}

async function decode(bytes: Buffer): Promise<Preview> {
	const mime = bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a" ? "image/png" : "image/jpeg";
	const data = bytes.toString("base64");
	const size = getImageDimensions(data, mime);
	if (!size?.widthPx || !size.heightPx || size.widthPx * size.heightPx > 16_000_000) throw new Error("Invalid image size");
	const scale = Math.min(1, 1280 / size.widthPx, 960 / size.heightPx);
	const width = Math.max(1, Math.round(size.widthPx * scale));
	const height = Math.max(1, Math.round(size.heightPx * scale));
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><image width="${width}" height="${height}" href="data:${mime};base64,${data}"/></svg>`;
	const { renderAsync } = require("@resvg/resvg-js") as typeof import("@resvg/resvg-js");
	const image = await renderAsync(svg, { font: { loadSystemFonts: false }, logLevel: "off" });
	if (!image.pixels.some((byte) => byte !== 0)) throw new Error("Empty image");
	return { png: image.asPng().toString("base64"), width, height, ids: new Map() };
}

export class MarkdownImages {
	private readonly previews = new Map<string, Preview | "pending" | "failed">();
	private readonly waiting = new Set<string>();
	private queue = Promise.resolve();
	private controller = new AbortController();

	constructor(private readonly cwd: string) {}

	clear(): void {
		this.controller.abort();
		this.controller = new AbortController();
		this.previews.clear();
		this.waiting.clear();
	}

	async choose(select: (title: string, urls: string[]) => Promise<string | undefined>): Promise<void> {
		const href = await select("Load one HTTPS image for this session?", [...this.waiting]);
		if (href && this.waiting.delete(href)) this.load(new URL(href));
	}

	get pendingUrls(): number {
		return this.waiting.size;
	}

	private load(url: URL): void {
		const { signal } = this.controller;
		this.previews.set(url.href, "pending");
		this.queue = this.queue.then(async () => {
			if (signal.aborted) return;
			const timeout = new AbortController();
			const timer = setTimeout(() => timeout.abort(), 10_000);
			const abort = () => timeout.abort();
			signal.addEventListener("abort", abort);
			try {
				const bytes = url.protocol === "file:" ? await localBytes(url, this.cwd) : await remoteBytes(url, timeout.signal);
				if (signal.aborted) return;
				const preview = await decode(bytes);
				if (!signal.aborted) this.previews.set(url.href, preview);
			} catch {
				if (!signal.aborted) this.previews.set(url.href, "failed");
			} finally {
				clearTimeout(timer);
				signal.removeEventListener("abort", abort);
			}
			if (signal.aborted) return;
			bumpVersion();
			requestRender();
		});
	}

	render(href: string, source: string, label: string, width: number): string {
		const url = target(href, this.cwd);
		if (!url) return label;
		const link = hyperlink(label, url.href);
		if (imageMode() === "off") return link;
		const preview = this.previews.get(url.href);
		if (!preview && this.previews.size + this.waiting.size < MAX_IMAGES) {
			if (url.protocol === "https:") this.waiting.add(url.href);
			else this.load(url);
		}
		if (this.waiting.has(url.href)) return link + " (/better-render images)";
		if (typeof preview !== "object") return link;
		const cell = getCellDimensions();
		const scale = Math.min(1, Math.min(width, MAX_PLACEHOLDER_CELLS) * cell.widthPx / preview.width, MAX_ROWS * cell.heightPx / preview.height);
		const cols = Math.max(1, Math.round(preview.width * scale / cell.widthPx));
		const rows = Math.max(1, Math.round(preview.height * scale / cell.heightPx));
		const key = `${cols}x${rows}\0${source}`;
		let id = preview.ids.get(key);
		if (!id) {
			id = allocateId();
			preview.ids.set(key, id);
		}
		registerImage(id, preview.png, cols, rows);
		rememberFormulaSource(id, source, true);
		return "\n" + placeholderRows(id, cols, rows).join("\n") + "\n";
	}
}
