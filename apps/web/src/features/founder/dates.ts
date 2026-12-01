/** Dates and times as members and the founder read them: UK time, in words. */
const zone = "Europe/London";
/** "Thursday 1 October, 9:00" */
export function openingTime(iso: string): string {
  const d = new Date(iso);
  const day = new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: zone,
  }).format(d);
  const time = new Intl.DateTimeFormat("en-GB", {
    hour: "numeric",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: zone,
  }).format(d);
  return day.replace(",", "") + ", " + time;
}
/** "2 October 2026" */
export function longDate(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: zone,
  }).format(new Date(iso));
}
/** "31 October 2026, 18:30": when access ends, to the minute. */
export function dateAndTime(iso: string): string {
  const time = new Intl.DateTimeFormat("en-GB", {
    hour: "numeric",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: zone,
  }).format(new Date(iso));
  return longDate(iso) + ", " + time;
}
