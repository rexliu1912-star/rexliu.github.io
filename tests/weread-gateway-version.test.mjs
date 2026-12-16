import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { callWeRead, installedSkillVersion, SKILL_VERSION } from "../scripts/sync-weread-library.mjs";
import { compareVersions, readSkillVersion } from "../scripts/update-weread-skill.mjs";

test("gateway version matches the installed official skill", () => {
	const file = path.join(os.homedir(), ".hermes/skills/weread-skills/SKILL.md");
	assert.equal(SKILL_VERSION, installedSkillVersion());
	if (existsSync(file))
		assert.equal(SKILL_VERSION, readFileSync(file, "utf8").match(/^\s*version:\s*([0-9][0-9A-Za-z._-]*)/m)[1]);
	assert.match(SKILL_VERSION, /^\d+\.\d+\.\d+$/);
});

test("update helper parses both frontmatter shapes and orders versions", () => {
	assert.equal(compareVersions("1.0.7", "1.0.6") > 0, true);
	assert.equal(compareVersions("1.0.6", "1.0.7") > 0, false);
	assert.equal(compareVersions("1.0.7", "1.0.7"), 0);
	assert.equal(compareVersions("1.0.10", "1.0.9") > 0, true);
	const dir = mkdtempSync(path.join(os.tmpdir(), "weread-skill-parse-"));
	try {
		writeFileSync(path.join(dir, "SKILL.md"), "---\nname: weread-skills\nmetadata:\n  version: 1.0.7\n---\n");
		assert.equal(readSkillVersion(dir), "1.0.7");
		writeFileSync(path.join(dir, "SKILL.md"), "---\nname: weread-skills\nversion: 1.0.6\n---\n");
		assert.equal(readSkillVersion(dir), "1.0.6");
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("requests stay flat and report the installed skill version", async () => {
	const previous = globalThis.fetch;
	const oldKey = process.env.WEREAD_API_KEY;
	process.env.WEREAD_API_KEY = "unit-test-not-a-real-credential";
	try {
		globalThis.fetch = async (_url, request) => {
			assert.deepEqual(JSON.parse(request.body), {
				api_name: "/shelf/sync",
				skill_version: SKILL_VERSION,
				count: 10,
			});
			return { ok: true, json: async () => ({ books: [] }) };
		};
		assert.deepEqual(await callWeRead("/shelf/sync", { count: 10 }), { books: [] });
	} finally {
		globalThis.fetch = previous;
		if (oldKey === undefined) delete process.env.WEREAD_API_KEY;
		else process.env.WEREAD_API_KEY = oldKey;
	}
});

test("upgrade response is explicit, non-retried, includes reviewed URL/version", async () => {
	const previous = globalThis.fetch;
	const oldKey = process.env.WEREAD_API_KEY;
	process.env.WEREAD_API_KEY = "unit-test-not-a-real-credential";
	let calls = 0;
	try {
		globalThis.fetch = async () => {
			calls++;
			return {
				ok: true,
				json: async () => ({
					upgrade_info: {
						latest_version: "fixture-only",
						message: "update required",
						upgrade_url: "https://cdn.weread.qq.com/skills/weread-skills.zip",
					},
				}),
			};
		};
		await assert.rejects(
			callWeRead("/shelf/sync"),
			/upgrade required.*fixture-only.*https:\/\/cdn\.weread\.qq\.com/,
		);
		assert.equal(calls, 1);
	} finally {
		globalThis.fetch = previous;
		if (oldKey === undefined) delete process.env.WEREAD_API_KEY;
		else process.env.WEREAD_API_KEY = oldKey;
	}
});
