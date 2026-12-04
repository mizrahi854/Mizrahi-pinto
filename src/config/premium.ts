/**
 * Central Premium settings – edit here, nowhere else.
 * There is no payment system: Premium is requested over WhatsApp and activated by an admin / one-time code.
 */
export const PREMIUM_CONFIG = {
  /** International format, no "+" or leading zero (0505120820 → 972505120820) */
  whatsappNumber: '972505120820',
  /** Pre-filled WhatsApp text. {name} is replaced with the user's name when known. */
  requestMessage: 'היי, אני רוצה להפעיל Premium באפליקציית MIZRAHI PINTO.\nהשם שלי: {name}',
  /** Length of a one-time activation code's Premium period when the admin does not choose one (null = no expiry) */
  defaultCodeDays: null as number | null,
} as const;
