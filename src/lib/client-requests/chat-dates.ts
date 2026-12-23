export function chatDayLabel(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) {
    return "";
  }
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
  }).format(d);
}

export function chatTimeLabel(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) {
    return "";
  }
  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
  }).format(d);
}

export function startsNewDay(
  iso: string,
  previousIso: string | null
): boolean {
  const d = new Date(iso);
  if (isNaN(d.getTime())) {
    return false;
  }
  if (previousIso === null) {
    return true;
  }
  const prev = new Date(previousIso);
  if (isNaN(prev.getTime())) {
    return true;
  }
  return (
    d.getFullYear() !== prev.getFullYear() ||
    d.getMonth() !== prev.getMonth() ||
    d.getDate() !== prev.getDate()
  );
}
