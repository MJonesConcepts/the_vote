export type SharePayload = {
  url: string;
  title?: string;
  text?: string;
};

export async function shareLink(payload: SharePayload): Promise<"shared" | "copied"> {
  if (typeof window === "undefined") return "copied";

  const { url, title, text } = payload;

  if (navigator.share) {
    await navigator.share({ title, text, url });
    return "shared";
  }

  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(url);
    return "copied";
  }

  // Fallback for insecure contexts
  window.prompt("Copy link:", url);
  return "copied";
}
