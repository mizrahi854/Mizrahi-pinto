import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';

/**
 * Pick a replacement product photo. On web the picked file is a temporary blob URL, so it is downscaled
 * to a small JPEG data URI (max 480px) that can be persisted. Native keeps the picker's file URI.
 */
export async function pickProductImage(): Promise<string | null> {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7, allowsEditing: Platform.OS !== 'web', aspect: [1, 1] });
  const uri = !r.canceled ? r.assets[0]?.uri : undefined;
  if (!uri) return null;
  if (Platform.OS !== 'web') return uri;
  return await new Promise<string | null>((resolve) => {
    const img = new (globalThis as any).Image();
    img.onload = () => {
      const k = Math.min(1, 480 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL('image/jpeg', 0.78));
    };
    img.onerror = () => resolve(null);
    img.src = uri;
  });
}
