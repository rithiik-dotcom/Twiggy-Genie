export const PROBLEMS = ["missing", "wrong"] as const;

/** After this, nobody can check what was in the bag. */
export const REPORT_WITHIN_HOURS = 48;

export const canReport = ({ status, timeline }: { status: string; timeline: { at: string }[] }, now = Date.now()) =>
  status === "DELIVERED" &&
  now - Date.parse(timeline[timeline.length - 1].at) <= REPORT_WITHIN_HOURS * 60 * 60_000;
