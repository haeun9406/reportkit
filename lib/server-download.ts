export function buildDownloadContentDisposition(filename: string) {
  const fallback = toAsciiFilename(filename);
  const encoded = encodeURIComponent(filename)
    .replace(/['()]/g, (character) =>
      `%${character.charCodeAt(0).toString(16).toUpperCase()}`
    )
    .replace(/\*/g, "%2A");

  return `attachment; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}

function toAsciiFilename(filename: string) {
  const sanitized = filename
    .normalize("NFKD")
    .replace(/[^\x20-\x7E]/g, "")
    .replace(/["\\]/g, "")
    .replace(/\s+/g, "-");

  return sanitized || "download.bin";
}
