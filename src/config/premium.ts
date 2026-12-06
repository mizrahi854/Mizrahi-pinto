/**
 * Central Premium settings – edit here, nowhere else.
 * There is no payment system: Premium is requested over WhatsApp and activated by an admin / one-time code.
 */
export const PREMIUM_CONFIG = {
  /** International format, no "+" or leading zero (0505120820 → 972505120820) */
  whatsappNumber: '972505120820',
  /** Pre-filled WhatsApp text. {name} is replaced with the user's name when known. */
  requestMessage:
    'היי, אני רוצה להפעיל Premium באפליקציית MIZRAHI FITNESS.\n' +
    'השם שלי: {name}\n' +
    'אני מאשר לך לעלות את הסורון לסבתא ולנסוע עליו שם כשאני בתאילנד\n' +
    'אוכל לקחת לך את הסורון במקרים חריגים: שמורה מתקשרת (רק אם היא צודקת) או כל מקרה ממש חריג אחר',
  /**
   * Shared activation code (works on any device, any number of times). Only its hash is stored here.
   * To change the code: hash the new code with codeHash() from src/lib/premium.ts and paste the result here.
   */
  sharedCodeHashes: ['9d3c88440df8d51d'] as readonly string[],
  /** Length of a one-time activation code's Premium period when the admin does not choose one (null = no expiry) */
  defaultCodeDays: null as number | null,
} as const;
