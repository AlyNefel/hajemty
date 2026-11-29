/**
 * next/image loader. Cloudinary images are resized and converted by Cloudinary's own CDN
 * (f_auto = WebP/AVIF when the browser supports it, q_auto = compression, w_ = exact width),
 * which also keeps the Vercel image-optimisation quota untouched. Other hosts are served as-is.
 */
export default function imageLoader({ src, width, quality }: { src: string; width: number; quality?: number }): string {
  const m = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(.+)$/.exec(src);
  if (m) return `${m[1]}f_auto,q_${quality ?? "auto"},c_limit,w_${width}/${m[2]}`;
  if (src.startsWith("https://images.unsplash.com/")) return `${src}${src.includes("?") ? "&" : "?"}w=${width}&auto=format&q=${quality ?? 75}`;
  return src;
}
