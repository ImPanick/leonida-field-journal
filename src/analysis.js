/** Descriptive summaries of manual observations. No inference of causality/significance. */
export function durationStats(trials) {
  const values = trials
      .filter((t) => t.duration !== null)
      .map((t) => t.duration)
      .sort((a, b) => a - b),
    n = values.length;
  if (!n)
    return {
      count: 0,
      mean: null,
      median: null,
      min: null,
      max: null,
      p90: null,
      sampleDeviation: null,
    };
  const mean = values.reduce((sum, x) => sum + x, 0) / n;
  const quantile = (q) => {
    const position = (n - 1) * q,
      lo = Math.floor(position),
      hi = Math.ceil(position);
    return values[lo] + (values[hi] - values[lo]) * (position - lo);
  };
  return {
    count: n,
    mean,
    median: quantile(0.5),
    min: values[0],
    max: values.at(-1),
    p90: quantile(0.9),
    sampleDeviation:
      n > 1
        ? Math.sqrt(
            values.reduce((sum, x) => sum + (x - mean) ** 2, 0) / (n - 1),
          )
        : null,
  };
}
export function trialStats(trials) {
  const stats = {
    pass: 0,
    fail: 0,
    inconclusive: 0,
    total: trials.length,
    conclusive: 0,
    passRate: null,
    incompleteChecks: 0,
  };
  for (const t of trials) {
    stats[t.outcome]++;
    if (t.checks?.some((c) => !c.checked)) stats.incompleteChecks++;
  }
  stats.conclusive = stats.pass + stats.fail;
  stats.passRate = stats.conclusive ? stats.pass / stats.conclusive : null;
  return { ...stats, durations: durationStats(trials) };
}
/** Quote every cell and neutralize formula-leading text, including whitespace prefixes. */
export function csvCell(value) {
  let s = String(value ?? "");
  if (/^[\s\u0000-\u001f]*[=+\-@]/.test(s) || /^[\t\r\n]/.test(s)) s = "'" + s;
  return '"' + s.replaceAll('"', '""') + '"';
}
export function observationsCSV(rows) {
  const headers = [
    "Scene",
    "Run",
    "Role",
    "Build",
    "Platform",
    "Trial date (UTC)",
    "Outcome",
    "Severity",
    "Event",
    "Duration (seconds)",
    "Checklist complete",
    "Tags",
    "Observation",
    "Follow-up notes",
  ];
  const data = rows.map(({ scene, session, trial: t }) => [
    scene.title,
    session.label,
    session.role,
    session.build,
    session.platform,
    t.createdAt,
    t.outcome,
    t.severity,
    t.event,
    t.duration,
    t.checks.every((c) => c.checked) ? "yes" : "no",
    t.tags.join("; "),
    t.observations,
    t.annotations.map((a) => `${a.createdAt}: ${a.text}`).join("\n"),
  ]);
  return (
    "\uFEFF" +
    [headers, ...data].map((row) => row.map(csvCell).join(",")).join("\r\n") +
    "\r\n"
  );
}
export function gridTrackLength(points) {
  return points
    .slice(1)
    .reduce(
      (sum, p, i) => sum + Math.hypot(p.x - points[i].x, p.y - points[i].y),
      0,
    );
}
