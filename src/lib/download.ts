/**
 * Saves a Blob as a file. The API's file endpoints sit behind the bearer token, so a plain link
 * to them would 401; callers fetch the blob through the authenticated client and hand it here.
 */
export function saveBlob(blob: Blob, fileName: string): void {
  if (typeof document === "undefined") return;

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Give the browser a moment to start the download before the URL is released.
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** The legacy name for the carrier file: TOLL_ddMMyyHHmmss.csv. */
export function carrierFileName(now: Date = new Date()): string {
  const two = (n: number) => String(n).padStart(2, "0");
  const stamp =
    two(now.getDate()) +
    two(now.getMonth() + 1) +
    two(now.getFullYear() % 100) +
    two(now.getHours()) +
    two(now.getMinutes()) +
    two(now.getSeconds());
  return `TOLL_${stamp}.csv`;
}
