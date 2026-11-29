import type { Food } from '@/data/types';
import { assetUrl } from './assetUrl';
import GEN from '@/data/genericImages.json';

type Entry = { title: string; author: string; license: string; page: string; foods: string[]; names: string[] };
const MAP = GEN as Record<string, Entry>;

/**
 * Generic-food photos (Wikimedia Commons, free licences) matched conservatively:
 *  - starter foods by explicit id;
 *  - Tzameret items only when the base name (text before the first comma) equals a listed name exactly
 *    AND the rest of the name has no processing qualifier that would change what the food looks like.
 * Packaged products (Open Food Facts) never get a generic photo – they keep their own packshot or the clean default.
 */
const BLOCK = /(אבקה|אבקת|אינסטנט|מיובש|מיובשת|מיובשים|מיץ|רסק|תרכיז|קפוא|קפואה|משומר|משומרת|שימורים|ממותק|מסוכר|עם סוכר|מטוגן|מטוגנת|טוגנים|צ'יפס|קמח|שמן|רוטב|ממרח|מרק|חטיף|תינוק|תינוקות|פירה|ריבה|קלוי|קלויים|קלויה|אפוי|אפויה|מבושל|מבושלת|בציפוי|מלבין|קפוצ'ינו|תחליף|מקלות|טבעות|אצבעות|שטוחים|ללא גלוטן|דגנים|מתירס|פוקצ'ינה|קלות)/;
const byId = new Map<string, string>();
const byName = new Map<string, string>();
for (const [slug, e] of Object.entries(MAP)) {
  e.foods.forEach((id) => byId.set(id, slug));
  e.names.forEach((n) => byName.set(n, slug));
}

function slugFor(f: Food): string | undefined {
  const s = byId.get(f.id);
  if (s) return s;
  if (!f.id.startsWith('tz_')) return undefined;
  const [base, ...rest] = f.name.split(',');
  const hit = byName.get(base!.trim());
  if (!hit) return undefined;
  return BLOCK.test(rest.join(',')) ? undefined : hit;
}

export function withGenericImage(f: Food): Food {
  if (f.imageUrl || f.thumbUrl) return f;
  const slug = slugFor(f);
  if (!slug) return f;
  const e = MAP[slug]!;
  return { ...f, thumbUrl: assetUrl(`img/g/${slug}.webp`), imageUrl: assetUrl(`img/g/${slug}@2.webp`), imageCredit: { author: e.author, license: e.license, page: e.page } };
}

export const GENERIC_IMAGE_COUNT = Object.keys(MAP).length;
