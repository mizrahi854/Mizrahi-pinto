import type { Food } from '../data/types';

/**
 * Catalogue curation for browsing/search (the full set stays available for barcode scans and saved entries):
 *  1. merge duplicates – same product name (sizes/brand words removed) from the same brand family → one record
 *  2. per product type (first two words, e.g. "טונה במים", "קוטג׳") keep at most 3 brand families:
 *     leading Israeli manufacturers first, then brands that have a clean packshot, then by how many products they have.
 *  Generic items (Tzameret / starter list) are not touched – they are the "plain" version of every type.
 */
const FAMILY: [RegExp, string][] = [
  [/תנובה|tnuva|יטבתה|yotvata|טירת צבי|אדום אדום|מחלבות גד/i, 'תנובה'],
  [/שטראוס|strauss|דנונה|danone|יופלה|yoplait|עלית|elite|אחלה|achla|סברה|sabra|פרילי|מילקי/i, 'שטראוס'],
  [/^טרה|tara|מחלבות טרה/i, 'טרה'],
  [/אסם|osem|נסטלה|nestl|תלמה|telma|טבעול|tivall|במבה|ביסלי|פריגת|נס ?קפה|nescaf/i, 'אסם-נסטלה'],
  [/סטארקיסט|סטרקיסט|starkist/i, 'סטארקיסט'],
  [/ויליפוד|willi/i, 'ויליפוד'],
  [/פיראוס|piraeus/i, 'פיראוס'],
  [/זוגלובק|zoglo/i, 'זוגלובק'],
  [/מאמא עוף|עוף טוב|of tov/i, 'עוף טוב'],
  [/יכין|yachin/i, 'יכין'],
  [/ברמן|berman|אנג'ל|אנגל|angel/i, 'מאפים'],
  [/תפוזינה|פרימור|primor|ספרינג|spring|יפאורה|jafora/i, 'משקאות'],
  [/מעדנות|מאיר|זוגלובק/i, 'מעדנות'],
  [/פרי הגליל|pri hagalil/i, 'פרי הגליל'],
  [/סוגת|sugat/i, 'סוגת'],
  [/הר ברכה|הנסיך|הצבר|צבר/i, 'סלטים'],
  [/גד|gad/i, 'גד'],
];
const LEADING = ['תנובה', 'שטראוס', 'טרה', 'אסם-נסטלה', 'סטארקיסט', 'ויליפוד', 'פיראוס', 'זוגלובק', 'עוף טוב', 'יכין', 'פרי הגליל', 'סוגת', 'מאפים', 'משקאות', 'גד', 'סלטים', 'מעדנות'];
/** store brands and placeholders – never one of the 3 shown brands when a real manufacturer exists */
const WEAK = /שופרסל|shufersal|יוחננוף|רמי לוי|ויקטורי|victory|יינות ביתן|מגה|אושר עד|טיב טעם|קרפור|carrefour|כלשהי|כלשהיא|generic|unknown|^-$/i;

const SIZE = /\d+([.,]\d+)?\s*(גרם|גר'?|ג'|ג׳|g|gr|מ"ל|מל|מ״ל|ml|ליטר|ל'|ק"ג|ק״ג|kg|יח'?|יחידות|pack|x)\b/gi;
const FINALS: Record<string, string> = { 'ך': 'כ', 'ם': 'מ', 'ן': 'נ', 'ף': 'פ', 'ץ': 'צ' };

export const brandFamily = (brand?: string) => {
  const b = (brand ?? '').trim();
  for (const [re, fam] of FAMILY) if (re.test(b)) return fam;
  return b.split(/[,/]/)[0]!.trim().toLowerCase() || '-';
};

function nameKey(f: Food) {
  let s = f.name.toLowerCase();
  for (const b of (f.brand ?? '').split(/[,/]/)) { const t = b.trim().toLowerCase(); if (t.length > 1) s = s.split(t).join(' '); }
  s = s.replace(/\bby\b/g, ' ').replace(SIZE, ' ').replace(/אחוז/g, '%').replace(/[ךםןףץ]/g, (c) => FINALS[c] ?? c);
  s = s.replace(/[^\p{L}\p{N}% ]/gu, ' ').replace(/(\d)\s*%/g, '$1%').replace(/\s+/g, ' ').trim();
  return s;
}
/** words that only describe the cut/shape – "נתחי טונה" is still tuna */
const LEAD_FILLER = new Set(['נתחי', 'פתיתי', 'פילה', 'מיני', 'סופר', 'חדש', 'new']);
/** heads too broad to stand alone – use two words ("גבינה לבנה", "חטיף חלבון") */
const BROAD = new Set(['חטיף', 'חטיפי', 'משקה', 'גבינה', 'גבינת', 'יוגורט', 'לחם', 'רוטב', 'שוקולד', 'מעדן', 'עוגיות', 'עוגה', 'חלב', 'ממרח', 'סלט', 'מיץ', 'שמן', 'קמח', 'דגני', 'פסטה', 'אבקת', 'קרקר', 'קרקרים', 'פריכיות', 'תערובת', 'מיקס', 'ביסקוויט', 'ופל', 'וופל', 'גלידה', 'שלגון', 'קפה', 'תה', 'דג', 'נקניק', 'נקניקיות', 'אורז', 'עוף', 'בשר']);
const typeKey = (k: string) => {
  const w = k.split(' ').filter((x) => !/\d/.test(x) && !LEAD_FILLER.has(x));
  return (BROAD.has(w[0] ?? '') ? w.slice(0, 2) : w.slice(0, 1)).join(' ');
};

const quality = (f: Food) =>
  (f.thumbUrl ? 4 : f.imageUrl ? 2 : 0) + (f.per100?.kcal != null ? 3 : 0) + (f.per100?.protein != null ? 1 : 0) + (f.portions.length ? 1 : 0) - f.name.length / 100;

export function curate(off: Food[]): Food[] {
  // 1. duplicates
  const best = new Map<string, Food>();
  for (const f of off) {
    const k = nameKey(f);
    if (!k) continue;
    const key = `${k}|${brandFamily(f.brand)}`;
    const cur = best.get(key);
    if (!cur || quality(f) > quality(cur)) best.set(key, f);
  }
  // 2. ≤ 3 brand families per product type
  const byType = new Map<string, Food[]>();
  for (const f of best.values()) {
    const t = typeKey(nameKey(f)) || f.id;
    (byType.get(t) ?? byType.set(t, []).get(t)!).push(f);
  }
  const keep: Food[] = [];
  for (const list of byType.values()) {
    const fams = new Map<string, Food[]>();
    for (const f of list) { const fam = brandFamily(f.brand); (fams.get(fam) ?? fams.set(fam, []).get(fam)!).push(f); }
    const rank = ([fam, xs]: [string, Food[]]) => {
      const lead = LEADING.indexOf(fam);
      return (lead >= 0 ? 1000 - lead * 10 : 0) + (WEAK.test(fam) ? -500 : 0) + (xs.some((x) => x.thumbUrl) ? 50 : 0) + xs.length;
    };
    const chosen = [...fams.entries()].sort((a, b) => rank(b) - rank(a)).slice(0, 3);
    for (const [, xs] of chosen) keep.push(...xs.sort((a, b) => quality(b) - quality(a)).slice(0, 5));
  }
  const keepIds = new Set(keep.map((f) => f.id));
  return off.filter((f) => keepIds.has(f.id)); // keep original (popularity) order
}
