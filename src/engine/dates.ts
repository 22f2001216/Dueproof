// ISO date strings only, UTC arithmetic only: local-time methods shift a day in IST.
const utc = (s: string) => new Date(`${s}T00:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);

export const addDays = (s: string, n: number): string => {
  const d = utc(s);
  d.setUTCDate(d.getUTCDate() + n);
  return iso(d);
};

/** s + k months, day clamped to month end, always counted from s itself. */
export const addMonths = (s: string, k: number): string => {
  const [y, m, d] = s.split("-").map(Number);
  const t = m - 1 + k;
  const Y = y + Math.floor(t / 12), M = ((t % 12) + 12) % 12;
  const last = new Date(Date.UTC(Y, M + 1, 0)).getUTCDate();
  return iso(new Date(Date.UTC(Y, M, Math.min(d, last))));
};

export const daysBetween = (a: string, b: string): number => Math.round((utc(b).getTime() - utc(a).getTime()) / 864e5);

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** 2026-03-12 -> "12 Mar 2026" */
export const fmtDate = (s: string): string => {
  const [y, m, d] = s.split("-").map(Number);
  return `${d} ${MON[m - 1]} ${y}`;
};
