/**
 * A dish photo sized for the box it fills. The backend stores the original
 * upload; Cloudinary crops and re-encodes on its CDN from transformation
 * steps in the URL, so a 112×96 row tile downloads a few KB, not the
 * original. `f_auto` serves the best format the phone accepts (WebP on
 * Android), and `q_auto` picks the quality.
 *
 * Any URL that isn't a Cloudinary upload is returned unchanged.
 */
export const resizedImage = (
  url: string,
  widthPx: number,
  heightPx: number,
): string => {
  const marker = '/image/upload/';
  const at = url.indexOf(marker);
  if (!url.includes('res.cloudinary.com/') || at === -1) return url;

  const steps = `c_fill,g_auto,w_${Math.round(widthPx)},h_${Math.round(
    heightPx,
  )},f_auto,q_auto`;
  const cut = at + marker.length;
  return `${url.slice(0, cut)}${steps}/${url.slice(cut)}`;
};
