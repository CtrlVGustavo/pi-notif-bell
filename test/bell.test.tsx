import assert from "node:assert/strict";
import { it } from "node:test";
import { allow, constant, BACKGROUND_CONTEXT as ctx } from "@earendil-works/pi-roam/v1";
import { ids } from "@earendil-works/pi-roam/v1/testing";
import { pageStandIns, standInValue } from "@earendil-works/pi-roam/v1/testing/page";
import { SessionBell } from "../contract.ts";
import web, { Bell } from "../web.tsx";

it("independent switches for two sessions, no switch before a session exists", async () => {
	const a = ids.session("a"),
		b = ids.session("b");
	const page = await pageStandIns(
		{
			as: { person: ids.person("owner"), name: "Owner", owner: true },
			serve: [
				{
					serve: (host) =>
						host.serve(
							SessionBell,
							(_p, _who, _admit, self) => {
								const enabled = standInValue<boolean>(false);
								return {
									enabled: enabled.watch(self),
									setEnabled: async (args) => {
										enabled.set(args.enabled);
										return null;
									},
								};
							},
							{ admit: () => constant(allow({})) },
						),
				},
			],
			builtIns: ["things", "transcript", "mentions", "preferences"],
			facets: [{ name: "gdcv.session-bell", facet: web }],
		},
		ctx,
	);
	try {
		page.render(
			<>
				<Bell where={{ workspace: a, session: a }} />
				<Bell where={{ workspace: b, session: b }} />
				<Bell where={{ workspace: a }} />
			</>,
		);
		const buttons = await page.screen.findAllByRole("button", { pressed: false });
		assert.equal(buttons.length, 2);
		await page.user.click(buttons[0]);
		const active = await page.screen.findByRole("button", { pressed: true });
		assert.equal(active, buttons[0]);
		assert.equal(buttons[1].getAttribute("aria-pressed"), "false");
		await page.user.click(active);
		assert.equal(buttons[0].getAttribute("aria-pressed"), "false");
		assert.deepEqual(page.errors, []);
	} finally {
		await page.close(ctx);
	}
});
