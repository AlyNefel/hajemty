import { createHash } from "node:crypto";

/** Pure Cloudinary helpers (no server-only import, so they are unit-testable). See src/lib/media.ts. */
type Env = Record<string, string | undefined>;
export type CloudinaryConfig = { cloudName: string; apiKey: string; apiSecret: string };

export function cloudinaryConfig(env: Env = process.env): CloudinaryConfig | null {
  const cloudName = env.CLOUDINARY_CLOUD_NAME || env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
  const apiKey = env.CLOUDINARY_API_KEY;
  const apiSecret = env.CLOUDINARY_API_SECRET;
  return cloudName && apiKey && apiSecret ? { cloudName, apiKey, apiSecret } : null;
}

/** Cloudinary signature: SHA-1 of the alphabetically sorted params joined with &, then the secret. */
export function signParams(params: Record<string, string | number>, apiSecret: string) {
  const base = Object.keys(params).sort().map((k) => `${k}=${params[k]}`).join("&");
  return createHash("sha1").update(base + apiSecret).digest("hex");
}

/** Only https images from our own Cloudinary account, inside the given folder. */
export function isOwnUpload(url: string, folder: string, cfg: CloudinaryConfig | null) {
  if (!cfg) return false;
  try {
    const u = new URL(url);
    return u.protocol === "https:" && u.hostname === "res.cloudinary.com"
      && u.pathname.startsWith(`/${cfg.cloudName}/image/upload/`) && u.pathname.includes(`/${folder}/`);
  } catch {
    return false;
  }
}

/**
 * Cloudinary public_id from a delivery URL: the path after /image/upload/, without transformations,
 * the version segment (v123…) and the file extension. Null for anything that is not a Cloudinary upload.
 *   https://res.cloudinary.com/demo/image/upload/v17/hajemti/centers/c1/abc.jpg → hajemti/centers/c1/abc
 */
export function publicIdFromUrl(url: string): string | null {
  let path: string;
  try {
    const u = new URL(url);
    if (u.hostname !== "res.cloudinary.com") return null;
    path = decodeURIComponent(u.pathname);
  } catch {
    return null;
  }
  const i = path.indexOf("/image/upload/");
  if (i < 0) return null;
  const parts = path.slice(i + "/image/upload/".length).split("/").filter(Boolean);
  // Drop leading transformation segments (they contain "_" groups separated by commas, e.g. "f_auto,q_auto").
  while (parts.length > 1 && /^[a-z]{1,3}_[^/]*$/.test(parts[0]) && !/^v\d+$/.test(parts[0])) parts.shift();
  if (parts.length > 1 && /^v\d+$/.test(parts[0])) parts.shift();
  if (!parts.length) return null;
  parts[parts.length - 1] = parts[parts.length - 1].replace(/\.[a-z0-9]{2,5}$/i, "");
  return parts.join("/") || null;
}

/** URLs present before but no longer referenced (the images to delete from Cloudinary). */
export const removedUrls = (before: (string | undefined)[], after: (string | undefined)[]) => {
  const keep = new Set(after.filter(Boolean));
  return [...new Set(before.filter((u): u is string => !!u && !keep.has(u)))];
};
