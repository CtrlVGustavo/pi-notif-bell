import { execFile } from "node:child_process";
import { promisify } from "node:util";
import {
	bool,
	type Context,
	type Ctx,
	contribute,
	defineFacet,
	eq,
	isChordError,
	method,
	obj,
	type PiRoamPrincipal,
	queries,
	query,
	reportError,
	SessionId,
	sleep,
	Workspace,
	withCancel,
} from "@earendil-works/pi-roam/v1";
import { admitOwner } from "@earendil-works/pi-roam/v1/server";
import { SessionRemoved } from "@earendil-works/pi-roam/v1/server/sessions";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { completions, notificationArgs } from "./completion.ts";
import { SessionBell } from "./contract.ts";
import { bell } from "./plugin.ts";

const send = promisify(execFile);
const key = { session: SessionId };
const Enabled = bell.table("enabled", { version: 1, columns: key, key: ["session"] });
const Store = bell.local("store", {
	version: 1,
	params: {},
	members: {
		rows: queries(obj(key), { all: obj({}), one: obj(key) }),
		change: method(obj({ ...key, enabled: bool() })),
	},
});

export default defineFacet((host, self) => {
	host.serve(Store, (_params, own) => {
		const rows = own.table(Enabled);
		return {
			rows: own.queries(
				rows,
				{ map: ({ session }) => ({ session }) },
				{
					all: (_args: Record<never, never>) => query(Enabled),
					one: ({ session }: { session: SessionId }) => query(Enabled).where((c) => eq(c.session, session)),
				},
			),
			change: ({ session, enabled }, ctx) =>
				own.tx(async (tx) => {
					if (enabled) tx.put(rows, { session });
					else tx.deleteWhere(rows, (c) => eq(c.session, session));
					return null;
				}, ctx),
		};
	});
	host.serve(
		SessionBell,
		({ session }, _principal, _admitted, own) => {
			const store = own.get(Store, {});
			const row = own.liveQuery(store.rows.one, { session }, { first: 1 });
			return {
				enabled: own.derive([row], ([value]) => value.rows.length > 0),
				setEnabled: ({ enabled }, ctx) => store.change({ session, enabled }, ctx),
			};
		},
		{ admit: admitOwner },
	);
	self.contribute(SessionRemoved, async (session, ctx) => {
		await (await ctx.get(Store, {})).change({ session, enabled: false }, ctx);
	});

	// One watcher per opted-in session on the Pi server, independent of open tabs.
	contribute(host, bell.id("monitor"), (own) => {
		const store = own.get(Store, {});
		const enabled = own.list("enabled", [[store.rows.all, {}]]).value;
		own.onLive(async (ctx) => {
			const list = await enabled.watch(ctx);
			const active = new Map<SessionId, () => void>();
			const sync = () => {
				const wanted = new Set(list.value.rows.map((r) => r.session));
				for (const [session, stop] of active)
					if (!wanted.has(session)) {
						stop();
						active.delete(session);
					}
				for (const session of wanted)
					if (!active.has(session)) {
						const scope = withCancel(ctx);
						active.set(session, () => scope.cancel());
						void monitor(session, ctx, scope.context);
					}
			};
			try {
				sync();
				list.start(async () => sync());
				const end = await list.closed;
				if (end.kind === "failed" || end.kind === "listener_error") throw end.error;
			} finally {
				for (const stop of active.values()) stop();
				await list.stop();
			}
		});
	});
});

async function monitor(session: SessionId, root: Ctx<PiRoamPrincipal>, ctx: Context) {
	while (!ctx.abortSignal?.aborted) {
		try {
			const place = await root.get(Workspace, { workspace: session });
			try {
				if (place.activity === undefined || place.info.value.kind !== SessionWorkspace.name) return;
				const activity = await place.activity.watch(ctx);
				const finished = completions(activity.value.summary);
				activity.start(async (call) => {
					if (call.kind !== "value" || !finished(call.value.summary) || ctx.abortSignal?.aborted) return;
					try {
						await send("notify-send", notificationArgs(place.info.value.name), {
							timeout: 5000,
							signal: ctx.abortSignal,
						});
					} catch {
						// execFile errors may include the session title in the command line.
						if (!ctx.abortSignal?.aborted)
							reportError(
								"Pi Roam Notif Bell: desktop notification failed",
								new Error("Check notify-send and desktop session access"),
								ctx,
							);
					}
				});
				const end = await activity.closed;
				if (end.kind === "failed" || end.kind === "listener_error") throw end.error;
			} finally {
				place.release();
			}
		} catch (error) {
			if (ctx.abortSignal?.aborted) return;
			if (!isChordError(error, "forbidden")) reportError("Pi Roam Notif Bell: activity watch failed", error, ctx);
		}
		// An archived workspace is unavailable until restored.
		try {
			await sleep(30000, ctx);
		} catch {
			return;
		}
	}
}
