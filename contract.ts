import { bool, method, obj, Server, SessionId } from "@earendil-works/pi-roam/v1";
import { bell } from "./plugin.ts";

export const SessionBell = bell.remote("switch", {
	version: 1,
	params: { session: SessionId },
	hostAddress: () => Server(),
	admission: obj({}),
	state: { enabled: bool() },
	methods: { setEnabled: method(obj({ enabled: bool() })) },
});
