// The holiday artwork schedule of the Dnamo FC site, for the admin home. The site itself picks the
// holiday by date in public/holiday.js; keep these dates the same as there (dates are MMDD).
const HOLIDAYS = [
  { id: 'new-year', name: 'New Year', start: 1227, end: 107 },          // runs over the new year
  { id: 'valentines', name: "Valentine's Day", start: 207, end: 215 },
  { id: 'st-patricks', name: "St. Patrick's Day", start: 310, end: 318 },
  { id: '4th-of-july', name: '4th of July', start: 628, end: 705 },
  { id: 'halloween', name: 'Halloween', start: 1015, end: 1031 },
  { id: 'thanksgiving', name: 'Thanksgiving', start: 1101, end: 1130 },
  { id: 'christmas', name: 'Christmas', start: 1201, end: 1226 },
];

const DAY = 86400000;
const parts = (t) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t * 1000));
const utc = (y, mmdd) => Date.UTC(y, Math.floor(mmdd / 100) - 1, mmdd % 100);
const label = (ms) => new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

// Every holiday with its current or next window, nearest first. today is a unix time in seconds.
export function holidaySchedule(t) {
  const [y, m, d] = parts(t).split('-').map(Number);
  const today = Date.UTC(y, m - 1, d);
  const all = HOLIDAYS.map((h) => {
    let best = null;
    for (const yr of [y - 1, y, y + 1]) {
      const start = utc(yr, h.start);
      const end = utc(h.end < h.start ? yr + 1 : yr, h.end);
      if (end >= today && (!best || start < best.start)) best = { start, end };
    }
    const active = best.start <= today;
    return { id: h.id, name: h.name, from: label(best.start), to: label(best.end), active,
      inDays: active ? 0 : Math.round((best.start - today) / DAY), endsInDays: Math.round((best.end - today) / DAY), startMs: best.start };
  }).sort((a, b) => a.startMs - b.startMs);
  return { today: label(today), current: all.find((h) => h.active) || null, all: all.map(({ startMs, ...rest }) => rest) };
}
