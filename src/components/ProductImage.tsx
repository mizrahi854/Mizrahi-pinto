import React, { useState } from 'react';
import { View, Text, StyleSheet, Platform, StyleProp, ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Icon } from './Icon';
import { CATEGORY_ICON } from '@/data/foods';
import { FOOD_PHOTO } from '@/data/media';
import type { Food, FoodCategory } from '@/data/types';
import { useApp } from '@/store/useApp';
import { light, fonts } from '@/theme/tokens';

type Size = 'thumb' | 'card' | 'hero';

/** OFF serves each photo at several widths (…front_he.12.200.jpg / .400.jpg) – pick the right one for the slot. */
export function offImageAt(url: string, px: 200 | 400) {
  return url.replace(/\.(100|200|400)\.jpg$/, `.${px}.jpg`);
}

const TINT: Partial<Record<FoodCategory, [string, string]>> = {
  dairy: ['#EEF4FB', '#DCE8F5'], snacks: ['#FFF3E6', '#FFE2C4'], drinks: ['#EAF6F8', '#D3ECF0'], meat: ['#FBEDEA', '#F5D9D2'],
  carbs: ['#F8F2E6', '#EFE3C8'], bread: ['#F8F2E6', '#EFE3C8'], produce: ['#EDF7EC', '#D8EED5'], fats: ['#FBF6E3', '#F3E9BE'],
  protein: ['#EEF2F8', '#DCE3EF'], meals: ['#F7EFE9', '#EEDDD0'], eggs: ['#FBF6E3', '#F3E9BE'],
};

/**
 * Real product photo (Open Food Facts, CC BY-SA) presented like a studio packshot: white card, centred, even
 * padding, soft shadow. Falls back to a calm category tile when there is no photo or it fails to load.
 */
export function ProductImage({ food, size = 'card', style }: { food: Pick<Food, 'id' | 'name' | 'imageUrl' | 'thumbUrl' | 'category' | 'brand'>; size?: Size; style?: StyleProp<ViewStyle> }) {
  const [failed, setFailed] = useState(false);
  const override = useApp((s) => s.imageOverrides[food.id]);
  const own = override ? { uri: override } : FOOD_PHOTO[food.id];
  const pad = size === 'hero' ? 18 : size === 'card' ? 12 : 6;
  const box = [st.box, size === 'hero' ? st.hero : size === 'card' ? st.card : st.thumb, style];

  if (own) {
    return (
      <View style={[box, st.white]}>
        <Image source={own} style={{ position: 'absolute', top: pad, bottom: pad, left: pad, right: pad }} contentFit="contain" accessibilityLabel={food.name} transition={150} />
      </View>
    );
  }
  if ((food.imageUrl || food.thumbUrl) && !failed) {
    // lists use the optimised local WebP thumbnail; the product page uses the full-size original
    const remote = food.imageUrl ? (food.imageUrl.includes('openfoodfacts') ? offImageAt(food.imageUrl, size === 'hero' ? 400 : 200) : food.imageUrl) : undefined;
    const uri = (size === 'hero' ? remote ?? food.thumbUrl : food.thumbUrl ?? remote)!;
    return (
      <View style={[box, st.white]}>
        <Image
          source={{ uri }}
          style={{ position: 'absolute', top: pad, bottom: pad, left: pad, right: pad }}
          contentFit="contain"
          transition={180}
          cachePolicy="disk"
          recyclingKey={food.id}
          placeholder={size === 'hero' && food.thumbUrl ? { uri: food.thumbUrl } : undefined}
          priority={size === 'hero' ? 'high' : 'low'}
          onError={() => setFailed(true)}
          accessibilityLabel={`תמונת האריזה: ${food.name}`}
        />
      </View>
    );
  }
  const [a, b] = TINT[food.category] ?? ['#F2F2F3', '#E6E6E9'];
  return (
    <View style={box} accessible accessibilityLabel={`${food.name}, ללא תמונה`}>
      <LinearGradient colors={[a, b]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <View style={st.phInner}>
        <Icon name={CATEGORY_ICON[food.category]} size={size === 'hero' ? 54 : size === 'card' ? 36 : 22} color={light.accentText} strokeWidth={1.6} />
        {size !== 'thumb' && food.brand ? <Text style={st.brand} numberOfLines={1}>{food.brand}</Text> : null}
      </View>
    </View>
  );
}

const shadow = Platform.OS === 'web' ? ({ boxShadow: '0 8px 22px rgba(19,20,22,0.10), inset 0 0 0 1px rgba(19,20,22,0.05)' } as any) : { shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 3 };

const st = StyleSheet.create({
  box: { overflow: 'hidden', backgroundColor: light.cardSoft },
  white: { backgroundColor: '#FFFFFF', ...shadow },
  thumb: { width: 64, height: 64, borderRadius: 16 },
  card: { width: '100%', height: 128, borderRadius: 20 },
  hero: { width: 220, height: 200, borderRadius: 30 },
  phInner: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 8 },
  brand: { fontFamily: fonts.semibold, fontSize: 13, color: light.text2 },
});
