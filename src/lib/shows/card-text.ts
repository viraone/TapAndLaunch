export function countdownLabel(startsAtIso: string, now: Date): string | null {
  const showDate = new Date(startsAtIso);
  if (isNaN(showDate.getTime())) {
    return null;
  }

  const showDay = Date.UTC(
    showDate.getFullYear(),
    showDate.getMonth(),
    showDate.getDate()
  );
  const nowDay = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());

  const diffDays = Math.round((showDay - nowDay) / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    return null;
  }
  if (diffDays === 0) {
    return "Today";
  }
  if (diffDays === 1) {
    return "Tomorrow";
  }
  return `In ${diffDays} days`;
}

export function venueName(location: string | null): string | null {
  if (location === null) {
    return null;
  }

  const trimmed = location.trim();
  if (trimmed.length === 0) {
    return null;
  }

  const commaIndex = trimmed.indexOf(",");
  if (commaIndex === -1) {
    return trimmed;
  }

  const beforeComma = trimmed.substring(0, commaIndex).trim();
  if (beforeComma.length === 0) {
    return trimmed;
  }

  return beforeComma;
}
