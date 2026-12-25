import assert from "node:assert/strict";
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { setTimeout as pause } from "node:timers/promises";
import { BACKGROUND_CONTEXT as ctx, isChordError, until } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	owner,
	person,
	TEST_MODEL_PROVIDER,
	testHarness,
	testServer,
	thingsStore,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import { completions, notificationArgs } from "../completion.ts";
import { SessionBell } from "../contract.ts";

it("requires a new answer, waits for idle, ignores failures, stops and duplicates", () => {
	const idle = { run: "idle", busy: 0, answeredAt: 41 };
	const done = completions(idle);
	assert.equal(done(idle), false);
	assert.equal(done({ ...idle, busy: 1, answeredAt: 42 }), false);
	assert.equal(done({ ...idle, answeredAt: 42 }), true);
	assert.equal(done({ ...idle, answeredAt: 42 }), false);
	assert.equal(done({ ...idle, answeredAt: 43, run: "failed" }), false);
	assert.equal(done({ ...idle, answeredAt: 44, run: "stopped" }), false);
	assert.equal(done({ ...idle, answeredAt: 44 }), false);
	assert.equal(done({ ...idle, answeredAt: 45 }), true);
	assert.equal(notificationArgs("--foo\n<b>&").at(-1), "--foo &lt;b&gt;&amp;");
});

it("sends once after enabling, even after releasing the switch, and stops when disabled", async (t) => {
	const dir = await mkdtemp(join(tmpdir(), "bell-"));
	const path = process.env.PATH;
	const log = join(dir, "notify-send.log");
	await writeFile(log, "");
	await writeFile(join(dir, "notify-send"), `#!/bin/sh\nprintf '%s\\n' "$4" >> "$0.log"\n`, { mode: 0o700 });
	process.env.PATH = `${dir}:${path}`;
	t.after(async () => {
		process.env.PATH = path;
		await rm(dir, { recursive: true, force: true });
	});
	// Avoid nesting the test server's built-in plugins inside the plugin under test.
	const plugin = join(dir, "pi-roam-notif-bell");
	await mkdir(plugin);
	for (const name of [
		"package.json",
		"plugin.json",
		"README.md",
		"completion.ts",
		"server.ts",
		"contract.ts",
		"plugin.ts",
		"web.tsx",
	])
		await copyFile(name, join(plugin, name));
	const server = await testServer({ plugins: [plugin, TEST_MODEL_PROVIDER] }, ctx);
	try {
		const h = await testHarness(server, { plugins: [] }, ctx);
		try {
			const client = await server.client(await owner(server, ctx), ctx);
			const store = await thingsStore(server.host, ctx);
			const session = h.session;
			const guest = await server.client(await person(server, { name: "Guest", in: [session] }, ctx), ctx);
			await assert.rejects(
				guest.root(async (c) => {
					await c.get(SessionBell, { session });
				}, ctx),
				(error: unknown) => isChordError(error, "forbidden"),
			);
			const facts = async (answeredAt: number, busy = 0) =>
				store.setFacts(
					{
						row: session,
						kind: SessionWorkspace.name,
						attention: busy ? "working" : "none",
						summary: { main: "1", run: busy ? "busy" : "idle", busy, answeredAt },
					},
					ctx,
				);
			const toggle = async (enabled: boolean) =>
				client.root(async (c) => {
					const sw = await c.get(SessionBell, { session });
					assert.equal(sw.enabled.value, !enabled);
					await sw.setEnabled({ enabled }, c);
					await until(sw.enabled, (x) => x === enabled, within("toggle", c));
				}, ctx);
			await facts(23);
			await toggle(true);
			await pause(150);
			await facts(23, 1);
			await facts(24);
			await pause(300);
			const lines = () => readFile(log, "utf8");
			assert.equal((await lines()).split("\n").length, 2);
			await toggle(false);
			await facts(25);
			await pause(150);
			assert.equal((await lines()).split("\n").length, 2);
		} finally {
			await h.close(ctx);
		}
	} finally {
		await server.close(ctx);
	}
});
