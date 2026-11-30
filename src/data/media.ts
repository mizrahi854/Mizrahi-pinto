type ImageSourcePropType = number;

/**
 * Freely-licensed media (see assets/credits.json + Help → קרדיט תמונות).
 * Muscle-group line art: Everkinetic via Wikimedia Commons (CC BY-SA 3.0).
 * Food photos: Wikimedia Commons (CC0 / Public domain / CC BY / CC BY-SA).
 * No branded packshots are used: GO / PRO / protein-drink products show a category icon instead.
 */
/** Muscle group → representative line drawing (light lines, for dark cards). */
export const MUSCLE_ART: Partial<Record<import('./types').MuscleGroup, ImageSourcePropType>> = {
  chest: require('../../assets/exercises/bench-press-light.png'),
  back: require('../../assets/exercises/reverse-grip-bent-over-rows-light.png'),
  shoulders: require('../../assets/exercises/dumbbell-shoulder-press-light.png'),
  legs: require('../../assets/exercises/squats-light.png'),
  biceps: require('../../assets/exercises/biceps-curl-light.png'),
  triceps: require('../../assets/exercises/cable-crossover-light.png'),
  glutes: require('../../assets/exercises/romanian-deadlift-light.png'),
  full: require('../../assets/exercises/squats-light.png'),
  cardio: require('../../assets/exercises/walking-lunges-light.png'),
};

/** Food id → photo (starter list ids from foods.ts). */
export const FOOD_PHOTO: Record<string, ImageSourcePropType> = {
  // cut out on white (same studio look as the packshots); rice/salmon/avocado use the generic photo set
  f001: require('../../assets/photos/white/cottage.jpg'),
  f002: require('../../assets/photos/white/cottage.jpg'),
  f003: require('../../assets/photos/white/cottage.jpg'),
  f012: require('../../assets/photos/white/yogurt_berries.jpg'),
  f022: require('../../assets/photos/white/protein_shake.jpg'),
};

/** Default meal images (from the approved MIZRAHI FITNESS mockups) – shown until the user adds a photo. */
export const MEAL_PHOTO: Record<string, ImageSourcePropType> = {
  breakfast: require('../../assets/brand/meal-breakfast.png'),
  lunch: require('../../assets/brand/meal-lunch.png'),
  dinner: require('../../assets/brand/meal-dinner.png'),
  snack: require('../../assets/brand/meal-snack.png'),
};

/** 3D anatomy art (approved mockups): torso for cards, chest/arm close-up for the workout hero. */
export const ANATOMY = { torso: require('../../assets/brand/torso.png'), detail: require('../../assets/brand/anatomy.png') };

/** Muscle-group tiles for the questionnaire and the workout screens. */
export const MUSCLE_TILE: Record<string, ImageSourcePropType> = {
  chest: require('../../assets/brand/muscle-chest.png'),
  back: require('../../assets/brand/muscle-back.png'),
  shoulders: require('../../assets/brand/muscle-shoulders.png'),
  arms: require('../../assets/brand/muscle-arms.png'),
  legs: require('../../assets/brand/muscle-legs.png'),
  abs: require('../../assets/brand/muscle-abs.png'),
};
