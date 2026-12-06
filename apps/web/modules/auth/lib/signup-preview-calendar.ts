export type PreviewDay = {
  day: number;
  available: boolean;
  selected: boolean;
};

export type PreviewMonth = {
  year: number;
  month: number;
  // Blank cells before day 1 so the grid starts on Sunday.
  leadingBlanks: number;
  days: PreviewDay[];
};

const PREVIEW_AVAILABLE_DAYS = 6;

function isWeekday(date: Date): boolean {
  const weekday = date.getDay();
  return weekday !== 0 && weekday !== 6;
}

export function buildPreviewMonth(today: Date): PreviewMonth {
  const year = today.getFullYear();
  const month = today.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const leadingBlanks = new Date(year, month, 1).getDay();

  // Late in the month there may be few weekdays left, so we count from the next weekday
  // and stop at the month's end rather than spilling into the next month.
  const available = new Set<number>();
  let selectedDay: number | null = null;
  for (let day = today.getDate() + 1; day <= daysInMonth && available.size < PREVIEW_AVAILABLE_DAYS; day++) {
    if (!isWeekday(new Date(year, month, day))) continue;
    available.add(day);
    selectedDay ??= day;
  }

  const days: PreviewDay[] = [];
  for (let day = 1; day <= daysInMonth; day++) {
    days.push({ day, available: available.has(day), selected: day === selectedDay });
  }

  return { year, month, leadingBlanks, days };
}
