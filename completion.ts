// Seed with the current answer, not zero: opening an old session is not a completion.
// A final answer may arrive before the worker (or the last subagent) becomes idle.
export type Summary = { answeredAt?: unknown; busy?: unknown; run?: unknown } | null;
export function completions(initial: Summary) {
	let seen = typeof initial?.answeredAt === "number" ? initial.answeredAt : undefined;
	return (summary: Summary) => {
		if (typeof summary?.answeredAt !== "number") return false;
		const { answeredAt, busy, run } = summary;
		seen ??= answeredAt;
		if (run === "failed" || run === "stopped") seen = Math.max(seen, answeredAt);
		if (busy !== 0 || run !== "idle" || answeredAt <= seen) return false;
		seen = answeredAt;
		return true;
	};
}

// notify-send accepts markup in the body. Do not pass any transcript content.
export function notificationArgs(name: string) {
	const title =
		Array.from(name.replace(/[\p{Cc}\p{Cf}]/gu, " ").trim())
			.slice(0, 120)
			.join("") || "Session";
	return [
		"--app-name=Pi Roam",
		"--",
		"Pi Roam · Finished",
		title.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;"),
	];
}
