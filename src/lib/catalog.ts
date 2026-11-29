import { create } from 'zustand';
import type { Food, FoodCategory } from '../data/types';
import { loadOffRaw } from './offDataset';
import { assetUrl } from './assetUrl';
import { curate } from './curate';
import BRAND from '../data/brandImages.json';

/** manufacturer packshots (with the company's permission, demo) – take priority over community photos */
const BRAND_IMG = BRAND as Record<string, { brand: string; page: string }>;

/**
 * Food catalogue loader. Sources are kept separate (different licences):
 *  - Tzameret (Ministry of Health, open licence) – bundled, always available
 *  - Open Food Facts Israel (ODbL / images CC BY-SA) – lazy dataset, cached for offline use
 */
type Row = [string, string, string | null, string | null, FoodCategory, 'g' | 'ml', (number | null)[], (number | string | null)[], string, string[], number?];
type Raw = { v: number; source: string; img: string; items: Row[] };

export const OFF_SOURCE = 'Open Food Facts – נתוני תווית שהוזנו על ידי הקהילה (ODbL, תמונות CC BY-SA)';

export function offRowsToFoods(raw: Raw): Food[] {
  return raw.items.map(([code, name, en, brand, category, basis, n, s, img, allergens, thumb]) => {
    const [sq, sl, pq] = s as [number | null, string | null, number | null];
    return {
      id: `off_${code}`,
      name,
      nameEn: en ?? undefined,
      brand: brand ?? undefined,
      category,
      basis,
      per100: { kcal: n[0] ?? null, protein: n[1] ?? null, carbs: n[2] ?? null, fat: n[3] ?? null, fiber: n[4] ?? null },
      portions: sq ? [{ label: sl ? `מנה (${sl})` : 'מנה', grams: sq }] : [],
      packageSize: pq ?? undefined,
      barcode: code,
      ...(BRAND_IMG[code] && assetUrl("img/b") // native has no local asset host – keep the remote photo there
        ? {
            imageUrl: assetUrl(`img/b/${code}@2.webp`),
            thumbUrl: assetUrl(`img/b/${code}.webp`),
            imageCredit: { author: BRAND_IMG[code]!.brand, license: 'באישור החברה', page: BRAND_IMG[code]!.page },
          }
        : {
            // only the cleaned packshot (cut out, on white) is shown; raw community photos (hands, tables, open packs) are not
            imageUrl: thumb ? assetUrl(`img/p/${code}@2.webp`) : undefined,
            thumbUrl: thumb ? assetUrl(`img/p/${code}.webp`) : undefined,
            imageCredit: thumb && img ? { author: 'Open Food Facts contributors (רקע הוסר)', license: 'CC BY-SA 3.0', page: `https://world.openfoodfacts.org/product/${code}` } : undefined,
          }),
      allergens,
      source: OFF_SOURCE,
      verified: false,
    } satisfies Food;
  });
}

type CatalogState = { off: Food[]; /** curated subset for browsing and search */ shown: Food[]; status: 'idle' | 'loading' | 'ready' | 'error'; version: number };
export const useCatalog = create<CatalogState>(() => ({ off: [], shown: [], status: 'idle', version: 0 }));

/** Load the lazy datasets once (idempotent). */
export async function loadCatalog() {
  const st = useCatalog.getState();
  if (st.status === 'loading' || st.status === 'ready') return;
  useCatalog.setState({ status: 'loading' });
  try {
    const raw = (await loadOffRaw()) as Raw;
    const off = offRowsToFoods(raw);
    useCatalog.setState({ off, shown: curate(off), status: 'ready', version: st.version + 1 });
  } catch {
    useCatalog.setState({ status: 'error' });
  }
}

/** Barcode lookup over the full catalogue (including products hidden from browsing). */
export const findOffByBarcode = (code: string) => useCatalog.getState().off.find((f) => f.barcode === code);
