import "server-only";
import { after } from "next/server";
import { cloudinaryConfig, isOwnUpload as isOwn, publicIdFromUrl, removedUrls, signParams } from "./media-core";

/**
 * Cloudinary signed uploads. The browser sends the file straight to Cloudinary with a short-lived
 * signature, so images never transit through our servers and the API secret never leaves them.
 * Without the three CLOUDINARY_* env vars, uploads are simply unavailable.
 */
export { cloudinaryConfig, removedUrls };

export type UploadTicket = { cloudName: string; apiKey: string; timestamp: number; folder: string; signature: string };

export function uploadTicket(folder: string, now = Date.now()): UploadTicket | null {
  const cfg = cloudinaryConfig();
  if (!cfg) return null;
  const timestamp = Math.floor(now / 1000);
  return { cloudName: cfg.cloudName, apiKey: cfg.apiKey, timestamp, folder, signature: signParams({ folder, timestamp }, cfg.apiSecret) };
}

export const isOwnUpload = (url: string, folder: string) => isOwn(url, folder, cloudinaryConfig());

/**
 * Deletes images that are no longer used (replaced cover, removed gallery photo, deleted post…) so
 * the Cloudinary account does not fill up with orphans. Only images of the given folder are touched,
 * the CDN cache is invalidated, and it runs after the response: a failure never blocks the owner.
 */
export function destroyImages(urls: string[], folder: string) {
  const cfg = cloudinaryConfig();
  const ids = urls.filter((u) => isOwn(u, folder, cfg)).map(publicIdFromUrl).filter((x): x is string => !!x);
  if (!cfg || !ids.length) return;
  after(async () => {
    for (const public_id of ids) {
      const timestamp = Math.floor(Date.now() / 1000);
      const params = { invalidate: "true", public_id, timestamp };
      const body = new URLSearchParams({ ...params, timestamp: String(timestamp), api_key: cfg.apiKey, signature: signParams(params, cfg.apiSecret) });
      try {
        const res = await fetch(`https://api.cloudinary.com/v1_1/${cfg.cloudName}/image/destroy`, { method: "POST", body });
        const j = (await res.json().catch(() => ({}))) as { result?: string };
        if (j.result !== "ok" && j.result !== "not found") console.warn("cloudinary destroy", public_id, res.status, j);
        else if (process.env.NODE_ENV !== "production") console.info("cloudinary destroy", public_id, j.result);
      } catch (e) {
        console.warn("cloudinary destroy failed", public_id, e);
      }
    }
  });
}
