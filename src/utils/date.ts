export function formatDateISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getTodayISO(): string {
  return formatDateISO(new Date());
}

export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDaysISO(iso: string, delta: number): string {
  const d = parseISODate(iso);
  d.setDate(d.getDate() + delta);
  return formatDateISO(d);
}

const WEEKDAYS = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

export function getWeekdayLabel(iso: string): string {
  return WEEKDAYS[parseISODate(iso).getDay()];
}

export function getFriendlyDateTitle(iso: string): {
  main: string;
  weekday: string;
  badge: string | null;
} {
  const d = parseISODate(iso);
  const today = getTodayISO();
  const yesterday = addDaysISO(today, -1);
  const tomorrow = addDaysISO(today, 1);
  let badge: string | null = null;
  if (iso === today) badge = "今天";
  else if (iso === yesterday) badge = "昨天";
  else if (iso === tomorrow) badge = "明天";

  return {
    main: `${d.getMonth() + 1}月${d.getDate()}日`,
    weekday: WEEKDAYS[d.getDay()],
    badge,
  };
}

export function shiftYearMonth(
  year: number,
  monthIndex0: number,
  deltaMonths: number
): { year: number; month: number } {
  const total = year * 12 + monthIndex0 + deltaMonths;
  const nextYear = Math.floor(total / 12);
  const nextMonth = ((total % 12) + 12) % 12;
  return { year: nextYear, month: nextMonth };
}

export function getMonthDaysGrid(year: number, monthIndex0: number): {
  date: string;
  day: number;
  inCurrentMonth: boolean;
}[] {
  const firstDay = new Date(year, monthIndex0, 1);
  // Monday = 0 ... Sunday = 6
  const startOffset = (firstDay.getDay() + 6) % 7;
  const gridStart = new Date(year, monthIndex0, 1 - startOffset);

  const cells: { date: string; day: number; inCurrentMonth: boolean }[] = [];
  for (let i = 0; i < 42; i++) {
    const cur = new Date(
      gridStart.getFullYear(),
      gridStart.getMonth(),
      gridStart.getDate() + i
    );
    cells.push({
      date: formatDateISO(cur),
      day: cur.getDate(),
      inCurrentMonth: cur.getMonth() === monthIndex0,
    });
  }
  return cells;
}

export function getWeekRangeISO(anchorISO: string): { start: string; end: string } {
  const d = parseISODate(anchorISO);
  const offset = (d.getDay() + 6) % 7;
  const start = addDaysISO(anchorISO, -offset);
  const end = addDaysISO(start, 6);
  return { start, end };
}

export function getWeekDays(anchorISO: string): {
  date: string;
  day: number;
  month: number;
  weekday: string;
}[] {
  const { start } = getWeekRangeISO(anchorISO);
  const labels = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];
  return labels.map((weekday, idx) => {
    const iso = addDaysISO(start, idx);
    const d = parseISODate(iso);
    return {
      date: iso,
      day: d.getDate(),
      month: d.getMonth() + 1,
      weekday,
    };
  });
}

export function getMonthRangeISO(year: number, monthIndex0: number): {
  start: string;
  end: string;
} {
  const start = formatDateISO(new Date(year, monthIndex0, 1));
  const end = formatDateISO(new Date(year, monthIndex0 + 1, 0));
  return { start, end };
}

export function padTime(hour: number, minute: number): string {
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

export function timeToMinutes(hhmm: string | null | undefined): number | null {
  if (!hhmm) return null;
  const m = hhmm.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

export function addMinutesToTime(hhmm: string, delta: number): string {
  const base = timeToMinutes(hhmm);
  if (base === null) return "10:00";
  const clamped = Math.min(23 * 60 + 55, Math.max(0, base + delta));
  return padTime(Math.floor(clamped / 60), clamped % 60);
}

export function formatTimeRange(
  startTime: string | null,
  endTime: string | null
): string | null {
  if (!startTime) return null;
  if (endTime) return `${startTime} – ${endTime}`;
  return startTime;
}

export function isTaskOngoingNow(
  date: string,
  startTime: string | null,
  endTime: string | null
): boolean {
  if (date !== getTodayISO() || !startTime) return false;
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const s = timeToMinutes(startTime);
  if (s === null) return false;
  const e = timeToMinutes(endTime) ?? s + 30;
  return nowMin >= s && nowMin < e;
}

/**
 * Natural time-range parser for quick entry, e.g.:
 * - "14:00-16:00 评审需求"
 * - "14点至16点 写方案"
 * - "9点半到11点 晨会"
 * - "写周报 16:30-17:30"
 */
export function parseNaturalTimeFromInput(raw: string): {
  title: string;
  startTime: string | null;
  endTime: string | null;
} {
  const trimmed = raw.trim();
  if (!trimmed) return { title: "", startTime: null, endTime: null };

  // Pattern 1: HH:mm - HH:mm (or ~ / 至 / 到)
  const colonRangeRe =
    /(?:^|\s)(\d{1,2}):(\d{2})\s*(?:-|–|~|至|到)\s*(\d{1,2}):(\d{2})(?:\s|$)/;
  const m1 = trimmed.match(colonRangeRe);
  if (m1) {
    const sh = Number(m1[1]);
    const sm = Number(m1[2]);
    const eh = Number(m1[3]);
    const em = Number(m1[4]);
    if (sh <= 23 && sm <= 59 && eh <= 23 && em <= 59) {
      const cleaned = trimmed.replace(m1[0], " ").replace(/\s+/g, " ").trim();
      if (cleaned) {
        return {
          title: cleaned,
          startTime: padTime(sh, sm),
          endTime: padTime(eh, em),
        };
      }
    }
  }

  // Pattern 2: Chinese "14点(半|30分)? 至/到/-/~ 16点(半|30分)?" (space optional around Chinese text)
  const cnRangeRe =
    /(\d{1,2})点(?:(半)|(\d{1,2})分?)?\s*(?:-|–|~|至|到)\s*(\d{1,2})点(?:(半)|(\d{1,2})分?)?/;
  const m2 = trimmed.match(cnRangeRe);
  if (m2) {
    const sh = Number(m2[1]);
    const sm = m2[2] ? 30 : m2[3] ? Number(m2[3]) : 0;
    const eh = Number(m2[4]);
    const em = m2[5] ? 30 : m2[6] ? Number(m2[6]) : 0;
    if (sh <= 23 && sm <= 59 && eh <= 23 && em <= 59) {
      const cleaned = trimmed.replace(m2[0], " ").replace(/\s+/g, " ").trim();
      if (cleaned) {
        return {
          title: cleaned,
          startTime: padTime(sh, sm),
          endTime: padTime(eh, em),
        };
      }
    }
  }

  return { title: trimmed, startTime: null, endTime: null };
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatTimeShort(isoTs: string): string {
  const d = new Date(isoTs);
  if (Number.isNaN(d.getTime())) return "";
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}
