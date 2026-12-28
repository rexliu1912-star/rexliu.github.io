import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import sharp from "sharp";

const execFileAsync = promisify(execFile);

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;
export const OG_MAX_BYTES = 500 * 1024;
export const OG_AUTO_COVER_MIN_ASPECT = 1.5;

export type OgImageFit = "auto" | "cover" | "contain";

export interface PostOgImageInput {
	ogImage?: string | undefined;
	ogImageFit?: OgImageFit | undefined;
	coverImage?: { src: string; alt?: string } | undefined;
}

/**
 * Resolve the raw image source for a blog post's OG image.
 * Priority: explicit frontmatter `ogImage` -> `coverImage.src` -> undefined (default site card).
 */
export function resolvePostOgImageSource(data: PostOgImageInput): string | undefined {
	const explicit = data.ogImage?.trim();
	if (explicit) return explicit;
	const cover = data.coverImage?.src?.trim();
	if (cover) return cover;
	return undefined;
}

/**
 * Resolve a local `/...` image path safely inside `public/`.
 * Returns null if the source is remote or escapes `public/`.
 */
export function resolvePublicFilePath(
	source: string,
	publicDir = path.resolve(process.cwd(), "public"),
): string | null {
	if (!source.startsWith("/") || source.startsWith("//")) return null;
	const cleanPath = source.split(/[?#]/)[0] || "";
	const resolvedPublic = path.resolve(publicDir);
	const candidate = path.resolve(resolvedPublic, cleanPath.slice(1));
	if (candidate !== resolvedPublic && !candidate.startsWith(`${resolvedPublic}${path.sep}`)) {
		return null;
	}
	return candidate;
}

/**
 * Compute a deterministic cache-busting hash for a post's OG image source.
 * Uses local file bytes when available so replacing an image in place busts social caches.
 */
export function computeOgVersionHash(
	source: string,
	fit: OgImageFit = "auto",
	publicDir = path.resolve(process.cwd(), "public"),
): string {
	const hash = createHash("md5");
	hash.update(`v1|${source}|${fit}`);
	const localPath = resolvePublicFilePath(source, publicDir);
	if (localPath && existsSync(localPath)) {
		hash.update(new Uint8Array(readFileSync(localPath)));
	}
	return hash.digest("hex").slice(0, 8);
}

/**
 * Detect whether a string contains CJK characters that Roboto Mono cannot render.
 */
export function hasCjkCharacters(text: string): boolean {
	return /[\u3000-\u303f\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uff00-\uffef]/.test(
		text,
	);
}

/**
 * Return the site-relative optimized OG image URL for a post, or `undefined` to fall back
 * to the default site social card (`/social-card-v2.png`).
 */
export function getPostOgImageUrl(
	slug: string,
	data: PostOgImageInput,
	publicDir = path.resolve(process.cwd(), "public"),
): string | undefined {
	const source = resolvePostOgImageSource(data);
	if (!source) return undefined;
	const fit = data.ogImageFit ?? "auto";
	const v = computeOgVersionHash(source, fit, publicDir);
	return `/og-image/posts/${slug}.jpg?v=${v}`;
}

async function sampleCornerBackground(
	input: Buffer,
): Promise<{ r: number; g: number; b: number; alpha: number }> {
	try {
		const { data } = await sharp(input)
			.rotate()
			.extract({ left: 0, top: 0, width: 1, height: 1 })
			.removeAlpha()
			.raw()
			.toBuffer({ resolveWithObject: true });
		if (data.length >= 3) {
			return { r: data[0] ?? 21, g: data[1] ?? 21, b: data[2] ?? 21, alpha: 1 };
		}
	} catch {
		// fall back to brand dark neutral
	}
	return { r: 21, g: 21, b: 21, alpha: 1 };
}

/**
 * Convert any source image buffer into a social-ready 1200x630 JPEG under 500 KB.
 * - Wide images (aspect >= 1.5, e.g. 16:9 / 5:2 editorial covers) use center cover crop.
 * - Taller images (e.g. 4:3 data charts or vertical photos) use seamless contain padding
 *   sampled from the corner pixel so chart labels and titles are never clipped.
 */
export async function renderOgJpeg(
	input: Buffer,
	options: { fit?: OgImageFit; maxBytes?: number } = {},
): Promise<Buffer> {
	const fitMode = options.fit ?? "auto";
	const maxBytes = options.maxBytes ?? OG_MAX_BYTES;

	const rotated = sharp(input).rotate();
	const meta = await rotated.metadata();
	const width = meta.width ?? OG_WIDTH;
	const height = meta.height ?? OG_HEIGHT;
	const aspect = width / Math.max(1, height);

	const useContain =
		fitMode === "contain" || (fitMode === "auto" && aspect < OG_AUTO_COVER_MIN_ASPECT);
	const background = useContain
		? await sampleCornerBackground(input)
		: { r: 21, g: 21, b: 21, alpha: 1 };

	const qualities = [84, 78, 72, 64, 56, 48];
	let lastBuffer: Buffer = Buffer.alloc(0);

	for (const quality of qualities) {
		const pipeline = sharp(input)
			.rotate()
			.resize(OG_WIDTH, OG_HEIGHT, {
				fit: useContain ? "contain" : "cover",
				position: "centre",
				background,
			})
			.flatten({ background })
			.jpeg({ quality, mozjpeg: true, progressive: true });

		lastBuffer = await pipeline.toBuffer();
		if (lastBuffer.length <= maxBytes) {
			return lastBuffer;
		}
	}

	return lastBuffer;
}

/**
 * Load image bytes from a local `/...` path in `public/` or an `http(s)://` URL.
 */
export async function loadOgSourceBuffer(
	source: string,
	publicDir = path.resolve(process.cwd(), "public"),
): Promise<Buffer> {
	const localPath = resolvePublicFilePath(source, publicDir);
	if (localPath) {
		if (!existsSync(localPath)) {
			throw new Error(`Local OG image not found: ${localPath}`);
		}
		return readFileSync(localPath);
	}

	if (!/^https?:\/\//i.test(source)) {
		throw new Error(`Unsupported OG image source: ${source}`);
	}

	const cacheDir = path.resolve(process.cwd(), ".cache/og-remote");
	const cacheFile = path.join(
		cacheDir,
		`${createHash("sha256").update(source).digest("hex")}.bin`,
	);
	if (existsSync(cacheFile)) {
		try {
			const cached = readFileSync(cacheFile);
			if (cached.length > 0) return cached;
		} catch {
			// ignore corrupt cache read and re-fetch
		}
	}

	const writeCache = (buf: Buffer) => {
		try {
			mkdirSync(cacheDir, { recursive: true });
			writeFileSync(cacheFile, buf);
		} catch {
			// best-effort disk cache
		}
	};

	let lastError: unknown;
	try {
		const res = await fetch(source, {
			signal: AbortSignal.timeout(20_000),
			headers: { "user-agent": "rexliu-website-og-builder/1.0" },
		});
		if (!res.ok) {
			throw new Error(`HTTP ${res.status} fetching ${source}`);
		}
		const buf = Buffer.from(await res.arrayBuffer());
		if (buf.length > 0) writeCache(buf);
		return buf;
	} catch (err) {
		lastError = err;
	}

	// Fallback to curl when Node/undici fetch stalls (e.g. macOS TUN/IPv6 happy-eyeballs).
	try {
		const { stdout } = await execFileAsync(
			"curl",
			["-fsSL", "--retry", "1", "--max-time", "60", "-A", "rexliu-website-og-builder/1.0", source],
			{ encoding: "buffer", maxBuffer: 25 * 1024 * 1024 },
		);
		if (stdout.length > 0) {
			writeCache(stdout);
			return stdout;
		}
	} catch (curlErr) {
		lastError = curlErr;
	}

	throw lastError;
}
