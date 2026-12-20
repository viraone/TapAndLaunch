export function displayFileName(name: string, type?: string): string {
  const base = name.split(/[/\\]/).pop() ?? "";
  const trimmed = base.trim();

  let stem = trimmed;
  let ext = "";
  const dotIndex = trimmed.lastIndexOf(".");
  if (dotIndex > 0) {
    const candidateExt = trimmed.slice(dotIndex + 1);
    if (/^[a-zA-Z0-9]{1,6}$/.test(candidateExt)) {
      stem = trimmed.slice(0, dotIndex);
      ext = trimmed.slice(dotIndex);
    }
  }

  stem = stem.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, "");
  stem = stem.replace(/\b[0-9a-f]{24,}\b/gi, "");
  if (/^[0-9a-f]+$/i.test(stem)) {
    stem = stem.replace(/[0-9a-f]{24,}/gi, "");
  }

  stem = stem.replace(/\s+/g, " ");
  stem = stem.replace(/^[\s._-]+/, "");
  stem = stem.replace(/[\s._-]+$/, "");

  const extLower = ext.toLowerCase();
  const isImage =
    (type?.startsWith("image/") ?? false) ||
    [".png", ".jpg", ".jpeg", ".webp", ".gif", ".heic", ".heif"].includes(extLower);
  const isVideo =
    (type?.startsWith("video/") ?? false) ||
    [".mp4", ".mov", ".webm", ".m4v"].includes(extLower);

  const hexOnly = /^[0-9a-f\s._-]+$/i.test(stem) && (stem.match(/[0-9a-f]/gi)?.length ?? 0) >= 12;
  const digitsOnly = /^\d+$/.test(stem);
  if (stem === "" || hexOnly || digitsOnly) {
    if (isImage) return "Photo";
    if (isVideo) return "Video";
    return "File";
  }

  if (stem.length > 32) {
    return stem.slice(0, 28) + "…" + ext;
  }

  return stem + ext;
}
