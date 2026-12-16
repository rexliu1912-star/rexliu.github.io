#!/usr/bin/env node
/**
 * Keep the installed WeRead agent skill in step with Tencent's published zip.
 *
 * The WeRead agent gateway rejects requests whose `skill_version` is older than
 * the published skill and answers with upgrade_info (latest_version + zip URL).
 * This script is meant to run BEFORE every sync: it downloads the official zip,
 * reads metadata.version from SKILL.md, and only when that is newer than what is
 * installed under ~/.hermes/skills/weread-skills does it back up the old folder
 * and replace it. A failed download never blocks the sync (caller continues
 * with the installed version).
 *
 * Usage: node scripts/update-weread-skill.mjs [--dry-run]
 */
import { execFileSync } from "node:child_process";
import {
	cpSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const SKILL_ZIP_URL = "https://cdn.weread.qq.com/skills/weread-skills.zip";
export const INSTALL_DIR = path.join(os.homedir(), ".hermes/skills/weread-skills");
export const BACKUP_ROOT = path.join(os.homedir(), ".hermes/skills/.backups");

export function readSkillVersion(dir) {
	const file = path.join(dir, "SKILL.md");
	if (!existsSync(file)) return null;
	const match = readFileSync(file, "utf8").match(/^(?:\s+)?version:\s*([0-9][0-9A-Za-z._-]*)/m);
	return match ? match[1] : null;
}

export function compareVersions(a, b) {
	const pa = String(a || "0")
		.split(".")
		.map((n) => Number.parseInt(n, 10) || 0);
	const pb = String(b || "0")
		.split(".")
		.map((n) => Number.parseInt(n, 10) || 0);
	for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
		const diff = (pa[i] || 0) - (pb[i] || 0);
		if (diff !== 0) return diff;
	}
	return 0;
}

export async function updateWereadSkill({ dryRun = false, fetchImpl = fetch, log = console } = {}) {
	const installed = readSkillVersion(INSTALL_DIR);
	const work = mkdtempSync(path.join(os.tmpdir(), "weread-skill-"));
	try {
		const res = await fetchImpl(SKILL_ZIP_URL, { signal: AbortSignal.timeout(60_000) });
		if (!res.ok) throw new Error(`skill zip HTTP ${res.status}`);
		const zipPath = path.join(work, "weread-skills.zip");
		writeFileSync(zipPath, Buffer.from(await res.arrayBuffer()));
		execFileSync("unzip", ["-q", "-o", zipPath, "-d", work]);
		const extracted = path.join(work, "weread-skills");
		const latest = readSkillVersion(extracted);
		if (!latest) throw new Error("downloaded skill has no version in SKILL.md");
		if (installed && compareVersions(latest, installed) <= 0) {
			log.log(`WeRead skill up-to-date (installed ${installed}, published ${latest})`);
			return { updated: false, installed, latest };
		}
		if (dryRun) {
			log.log(`WeRead skill update available: ${installed || "none"} → ${latest} (dry-run)`);
			return { updated: false, wouldUpdate: true, installed, latest };
		}
		if (installed && existsSync(INSTALL_DIR)) {
			mkdirSync(BACKUP_ROOT, { recursive: true });
			cpSync(INSTALL_DIR, path.join(BACKUP_ROOT, `weread-skills-${installed}`), { recursive: true });
		}
		rmSync(INSTALL_DIR, { recursive: true, force: true });
		mkdirSync(path.dirname(INSTALL_DIR), { recursive: true });
		cpSync(extracted, INSTALL_DIR, { recursive: true });
		log.log(`WeRead skill updated: ${installed || "none"} → ${latest}`);
		return { updated: true, installed, latest };
	} finally {
		rmSync(work, { recursive: true, force: true });
	}
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
	const dryRun = process.argv.includes("--dry-run");
	updateWereadSkill({ dryRun }).catch((error) => {
		console.error(`WeRead skill update check failed: ${error.message}`);
		process.exitCode = 1;
	});
}
