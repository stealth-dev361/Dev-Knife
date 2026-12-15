/**
 * A small, dependency-free cron engine for standard 5-field expressions:
 *
 *   ┌───────────── minute (0–59)
 *   │ ┌─────────── hour (0–23)
 *   │ │ ┌───────── day of month (1–31)
 *   │ │ │ ┌─────── month (1–12 or JAN–DEC)
 *   │ │ │ │ ┌───── day of week (0–7 or SUN–SAT, 0 and 7 are Sunday)
 *   * * * * *
 */

export type FieldName = "minute" | "hour" | "dayOfMonth" | "month" | "dayOfWeek";

interface FieldSpec {
  name: FieldName;
  label: string;
  unit: string;
  min: number;
  max: number;
  aliases?: Record<string, number>;
}

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const DAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
export const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export const FIELD_SPECS: FieldSpec[] = [
  { name: "minute", label: "Minute", unit: "minute", min: 0, max: 59 },
  { name: "hour", label: "Hour", unit: "hour", min: 0, max: 23 },
  { name: "dayOfMonth", label: "Day of month", unit: "day", min: 1, max: 31 },
  { name: "month", label: "Month", unit: "month", min: 1, max: 12, aliases: Object.fromEntries(MONTHS.map((m, i) => [m, i + 1])) },
  { name: "dayOfWeek", label: "Day of week", unit: "weekday", min: 0, max: 7, aliases: Object.fromEntries(DAYS.map((d, i) => [d, i])) },
];

export const MACROS: Record<string, string> = {
  "@yearly": "0 0 1 1 *",
  "@annually": "0 0 1 1 *",
  "@monthly": "0 0 1 * *",
  "@weekly": "0 0 * * 0",
  "@daily": "0 0 * * *",
  "@midnight": "0 0 * * *",
  "@hourly": "0 * * * *",
};

export interface ParsedField {
  spec: FieldSpec;
  raw: string;
  values: Set<number>;
  /** True when the field starts with `*` or `?` — matters for day-of-month/day-of-week OR semantics. */
  wildcard: boolean;
}

export interface ParsedCron {
  expression: string;
  fields: Record<FieldName, ParsedField>;
}

export class CronError extends Error {
  constructor(message: string, public field?: FieldName) {
    super(message);
    this.name = "CronError";
  }
}

function parseValue(token: string, spec: FieldSpec): number {
  const upper = token.toUpperCase();
  if (spec.aliases && upper in spec.aliases) return spec.aliases[upper];
  if (!/^\d+$/.test(token)) throw new CronError(`"${token}" is not a valid ${spec.label.toLowerCase()} value`, spec.name);
  const value = Number(token);
  if (value < spec.min || value > spec.max) {
    throw new CronError(`${spec.label} must be between ${spec.min} and ${spec.max} (got ${value})`, spec.name);
  }
  return value;
}

function parseField(raw: string, spec: FieldSpec): ParsedField {
  const values = new Set<number>();
  const wildcard = raw.startsWith("*") || raw.startsWith("?");
  if ((raw.includes("?")) && spec.name !== "dayOfMonth" && spec.name !== "dayOfWeek") {
    throw new CronError(`"?" is only allowed in day-of-month and day-of-week`, spec.name);
  }

  for (const part of raw.split(",")) {
    if (part === "") throw new CronError(`Empty list item in ${spec.label.toLowerCase()}`, spec.name);
    const [rangePart, stepPart, ...rest] = part.split("/");
    if (rest.length > 0) throw new CronError(`Too many "/" in "${part}"`, spec.name);

    let step = 1;
    if (stepPart !== undefined) {
      if (!/^\d+$/.test(stepPart) || Number(stepPart) === 0) {
        throw new CronError(`Step "${stepPart}" must be a positive integer`, spec.name);
      }
      step = Number(stepPart);
    }

    let start: number;
    let end: number;
    if (rangePart === "*" || rangePart === "?") {
      start = spec.min;
      end = spec.name === "dayOfWeek" ? 6 : spec.max;
    } else if (rangePart.includes("-")) {
      const [a, b, ...more] = rangePart.split("-");
      if (more.length > 0 || a === "" || b === "") throw new CronError(`Invalid range "${rangePart}"`, spec.name);
      start = parseValue(a, spec);
      end = parseValue(b, spec);
      if (start > end) throw new CronError(`Range "${rangePart}" starts after it ends`, spec.name);
    } else {
      start = parseValue(rangePart, spec);
      // "5/15" means "starting at 5, every 15"
      end = stepPart !== undefined ? (spec.name === "dayOfWeek" ? 6 : spec.max) : start;
    }

    for (let v = start; v <= end; v += step) values.add(spec.name === "dayOfWeek" && v === 7 ? 0 : v);
  }

  return { spec, raw, values, wildcard };
}

export function parseCron(expression: string): ParsedCron {
  const trimmed = expression.trim().replace(/\s+/g, " ");
  if (trimmed === "") throw new CronError("Enter a cron expression");
  const lowered = trimmed.toLowerCase();
  if (lowered === "@reboot") throw new CronError("@reboot runs once at startup — it has no schedule to preview");
  const expanded = MACROS[lowered] ?? trimmed;
  const parts = expanded.split(" ");
  if (parts.length === 6) {
    throw new CronError("6 fields detected — this tool supports standard 5-field cron (no seconds or year field)");
  }
  if (parts.length !== 5) throw new CronError(`Expected 5 fields, got ${parts.length}`);

  const fields = {} as Record<FieldName, ParsedField>;
  FIELD_SPECS.forEach((spec, i) => {
    fields[spec.name] = parseField(parts[i], spec);
  });
  return { expression: expanded, fields };
}

interface DateOps {
  get(d: Date): { minute: number; hour: number; date: number; month: number; day: number; year: number };
  startOfNextMonth(d: Date): void;
  startOfNextDay(d: Date): void;
  startOfNextHour(d: Date): void;
}

const localOps: DateOps = {
  get: (d) => ({ minute: d.getMinutes(), hour: d.getHours(), date: d.getDate(), month: d.getMonth() + 1, day: d.getDay(), year: d.getFullYear() }),
  startOfNextMonth: (d) => {
    d.setDate(1);
    d.setMonth(d.getMonth() + 1);
    d.setHours(0, 0, 0, 0);
  },
  startOfNextDay: (d) => {
    d.setDate(d.getDate() + 1);
    d.setHours(0, 0, 0, 0);
  },
  startOfNextHour: (d) => {
    d.setHours(d.getHours() + 1, 0, 0, 0);
  },
};

const utcOps: DateOps = {
  get: (d) => ({ minute: d.getUTCMinutes(), hour: d.getUTCHours(), date: d.getUTCDate(), month: d.getUTCMonth() + 1, day: d.getUTCDay(), year: d.getUTCFullYear() }),
  startOfNextMonth: (d) => {
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() + 1);
    d.setUTCHours(0, 0, 0, 0);
  },
  startOfNextDay: (d) => {
    d.setUTCDate(d.getUTCDate() + 1);
    d.setUTCHours(0, 0, 0, 0);
  },
  startOfNextHour: (d) => {
    d.setUTCHours(d.getUTCHours() + 1, 0, 0, 0);
  },
};

/**
 * Compute the next `count` run times after `from`.
 *
 * Instead of testing every minute, the search skips whole months, days and
 * hours that cannot match, so even sparse schedules resolve in a few hundred
 * iterations.
 */
export function nextRuns(cron: ParsedCron, from: Date, count: number, utc = false): Date[] {
  const ops = utc ? utcOps : localOps;
  const { minute, hour, dayOfMonth, month, dayOfWeek } = cron.fields;
  const results: Date[] = [];
  const cursor = new Date(from.getTime());
  cursor.setSeconds(0, 0);
  cursor.setTime(cursor.getTime() + 60_000);
  const maxYear = ops.get(cursor).year + 8;

  const dayMatches = (date: number, day: number) => {
    const domOk = dayOfMonth.values.has(date);
    const dowOk = dayOfWeek.values.has(day);
    // Vixie cron: if both fields are restricted, a day matches when EITHER matches.
    if (!dayOfMonth.wildcard && !dayOfWeek.wildcard) return domOk || dowOk;
    return domOk && dowOk;
  };

  for (let guard = 0; guard < 100_000 && results.length < count; guard++) {
    const t = ops.get(cursor);
    if (t.year > maxYear) break;
    if (!month.values.has(t.month)) {
      ops.startOfNextMonth(cursor);
      continue;
    }
    if (!dayMatches(t.date, t.day)) {
      ops.startOfNextDay(cursor);
      continue;
    }
    if (!hour.values.has(t.hour)) {
      ops.startOfNextHour(cursor);
      continue;
    }
    if (!minute.values.has(t.minute)) {
      cursor.setTime(cursor.getTime() + 60_000);
      continue;
    }
    results.push(new Date(cursor.getTime()));
    cursor.setTime(cursor.getTime() + 60_000);
  }
  return results;
}

function formatList(values: number[], fmt: (n: number) => string): string {
  if (values.length <= 1) return values.map(fmt).join("");
  return `${values.slice(0, -1).map(fmt).join(", ")} and ${fmt(values[values.length - 1])}`;
}

/** Short, human description of a single field, e.g. "every 15 minutes", "Mon–Fri". */
export function describeField(field: ParsedField): string {
  const { spec, raw } = field;
  const values = Array.from(field.values).sort((a, b) => a - b);
  const fullSize = (spec.name === "dayOfWeek" ? 7 : spec.max - spec.min + 1);
  const fmt = (n: number) =>
    spec.name === "month" ? MONTH_NAMES[n - 1].slice(0, 3) : spec.name === "dayOfWeek" ? DAY_NAMES[n].slice(0, 3) : String(n).padStart(spec.name === "minute" ? 2 : 1, "0");

  if (values.length === fullSize) return `every ${spec.unit}`;
  const step = /^\*\/(\d+)$/.exec(raw);
  if (step) return `every ${step[1]} ${spec.unit}s`;
  const range = /^([^,/]+)-([^,/]+)$/.exec(raw);
  if (range && values.length > 1) return `${fmt(values[0])}–${fmt(values[values.length - 1])}`;
  if (values.length > 8) return `${values.length} values`;
  return formatList(values, fmt);
}
