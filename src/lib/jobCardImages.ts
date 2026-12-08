import { ApiError, api } from "@/lib/api";
import { jobCards } from "@/lib/endpoints";

/** How many images are fetched at once, so a big run does not open hundreds of requests. */
const CONCURRENCY = 6;

function toDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/**
 * The stamp artwork for each job number, as data URLs keyed by job number, ready to be inlined in
 * the printed job card (the card is a self-contained document in a hidden iframe, which cannot
 * send the sign-in token with a plain image request). A job with no image (404) is simply left
 * out, as it was on the old card; any other failure is also skipped, because a missing picture
 * must not stop the cards from printing.
 */
export async function loadStampImages(jobNos: string[]): Promise<Record<string, string>> {
  const unique = [...new Set(jobNos)];
  const images: Record<string, string> = {};
  let next = 0;

  async function worker() {
    while (next < unique.length) {
      const jobNo = unique[next++];
      try {
        images[jobNo] = await toDataUrl(await api.getBlob(jobCards.imageUrl(jobNo)));
      } catch (error) {
        if (!(error instanceof ApiError)) console.warn("Could not load the stamp image for", jobNo, error);
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, unique.length) }, worker));
  return images;
}
