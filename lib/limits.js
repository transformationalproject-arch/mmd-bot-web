// Counts are kept in the server's memory. They reset when Vercel restarts the
// server and aren't shared between servers, so this stops casual overuse. The
// spend limit in the Anthropic Console is the hard ceiling on cost.
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export const CLIENT_LIMITS = {
  perVisitorHour: 40,
  perVisitorDay: 150,
  everyoneDay: 500,
  messageLength: 8000,
  historyMessages: 40,
  historyLength: 60000,
};

const counters = new Map();

function current(name, windowMs, now) {
  const entry = counters.get(name);
  return entry && entry.resetsAt > now ? entry : { count: 0, resetsAt: now + windowMs };
}

// Counts one use against every rule, or none if any rule is already full.
function take(rules) {
  const now = Date.now();
  if (counters.size > 5000) {
    for (const [name, entry] of counters) if (entry.resetsAt <= now) counters.delete(name);
  }
  const entries = rules.map(([name, max, windowMs]) => [name, max, current(name, windowMs, now)]);
  if (entries.some(([, max, entry]) => entry.count >= max)) return false;
  for (const [name, , entry] of entries) counters.set(name, { ...entry, count: entry.count + 1 });
  return true;
}

function visitor(req) {
  return (
    req.headers["x-real-ip"] ||
    (req.headers["x-forwarded-for"] || "").split(",")[0].trim() ||
    req.socket?.remoteAddress ||
    "unknown"
  );
}

export function allowClientMessage(req) {
  const who = visitor(req);
  return take([
    [`hour:${who}`, CLIENT_LIMITS.perVisitorHour, HOUR],
    [`day:${who}`, CLIENT_LIMITS.perVisitorDay, DAY],
    ["day:everyone", CLIENT_LIMITS.everyoneDay, DAY],
  ]);
}

export function allowPasscodeAttempt(req) {
  return take([[`passcode:${visitor(req)}`, 10, 15 * MINUTE]]);
}
