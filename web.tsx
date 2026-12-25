import { IconButton } from "@earendil-works/elanor-react";
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { ErrorLine, type Held, useAction, useHeld, useMe, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ComposerButtonProps, composerPart } from "@earendil-works/pi-roam/v1/web/transcript";
import { SessionBell } from "./contract.ts";
import { bell } from "./plugin.ts";

const words = bell.messages({
	en: { on: "Disable desktop notifications for this session", off: "Notify me when this session finishes" },
	de: {
		on: "Desktop-Benachrichtigungen für diese Sitzung ausschalten",
		off: "Benachrichtigen, wenn diese Sitzung fertig ist",
	},
});
export default defineFacet((_host, self) => {
	self.contribute(Translations, words.translations);
	composerPart(self, { slot: "controls", part: bell.id("toggle"), component: Bell });
});
const READ = ["enabled"] as const;
export function Bell({ where }: Pick<ComposerButtonProps, "where">) {
	const me = useMe();
	const session = where.session;
	const hold = useHeld(
		SessionBell,
		me?.kind === "person" && me.owner && session !== undefined ? { session } : undefined,
		READ,
	);
	if (hold.kind === "failed") return <ErrorLine text={hold.error} />;
	return hold.kind === "ready" ? <Toggle held={hold.held} /> : null;
}
function Toggle({ held }: { held: Held<typeof SessionBell, typeof READ> }) {
	const { t } = useMessages(words);
	const action = useAction(held);
	const enabled = held.data.enabled;
	const label = enabled ? t("on") : t("off");
	return (
		<>
			<IconButton
				type="button"
				hierarchy="tertiary"
				aria-label={label}
				aria-pressed={enabled}
				title={label}
				disabled={action.pending}
				onClick={() => void action.run((ctx) => held.plain.setEnabled({ enabled: !enabled }, ctx))}
			>
				<svg
					aria-hidden="true"
					width="18"
					height="18"
					viewBox="0 0 24 24"
					stroke="currentColor"
					strokeWidth="1.8"
					strokeLinecap="round"
					strokeLinejoin="round"
					fill="none"
				>
					<path
						fill={enabled ? "currentColor" : "none"}
						d="M5.5 10a6.5 6.5 0 0 1 13 0c0 4 1 5.1 2 6.5.4.6 0 1.5-.8 1.5H4.3c-.8 0-1.2-.9-.8-1.5 1-1.4 2-2.5 2-6.5Z"
					/>
					<path d="M10 21q2 1.6 4 0M12 2v1.5" />
					{enabled ? <path d="M2 9q0-3 2-5M22 9q0-3-2-5" /> : null}
				</svg>
			</IconButton>
			<ErrorLine text={action.error} />
		</>
	);
}
