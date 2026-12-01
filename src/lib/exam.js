// Official facts for the next board exam.
// Source: PRC 2027 Schedule of Examination (Resolution No. 2270 s. 2026) and the
// PRC Program of the Mechanical Engineers Licensure Examination.
export const EXAM = {
  name: 'Mechanical Engineers Licensure Examination',
  startsAt: new Date('2027-02-17T08:00:00+08:00'),
  label: 'Feb 17–19, 2027',
  filingDeadline: new Date('2027-01-18T23:59:59+08:00'),
  filingDeadlineLabel: 'Jan 18, 2027',
  resultsLabel: 'Feb 24, 2027',
  passingAverage: 70,
  subjectMinimum: 50,
};

// Each subject is a 6-hour block (8:00 AM – 2:00 PM).
export const EXAM_SUBJECTS = {
  PIPE: { name: 'Power Plant Engineering', weight: 35 },
  MESL: { name: 'Mathematics', weight: 35 },
  MDSP: { name: 'Machine Design, Materials & Shop Practice', weight: 30 },
};

export const MOCK_LENGTHS = [
  { id: 'full', label: 'Full', items: 100, minutes: 360 },
  { id: 'half', label: 'Half', items: 50, minutes: 180 },
  { id: 'quick', label: 'Quick', items: 25, minutes: 90 },
];

const DAY_MS = 24 * 60 * 60 * 1000;

// Philippine time is UTC+8 all year (no daylight saving).
const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000;

// Whole calendar days (Philippine time) from `now` to `date`, so the count
// drops by one at 12:00 AM Manila time, not at the exam's 8:00 AM start time.
export function daysUntil(date, now = new Date()) {
  const manilaDay = (d) => Math.floor((d.getTime() + MANILA_OFFSET_MS) / DAY_MS);
  return Math.max(0, manilaDay(date) - manilaDay(now));
}

// Milliseconds until the next 12:00 AM in Philippine time.
export function msUntilManilaMidnight(now = new Date()) {
  return DAY_MS - ((now.getTime() + MANILA_OFFSET_MS) % DAY_MS);
}

// Today's date in Philippine time, as stored in stats.history (YYYY-MM-DD).
export function manilaToday(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(now);
}

export function formatDuration(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}
