/** Foydalanuvchiga shu matnning o'zi ko'rsatiladi. */
export class UserError extends Error {}

export const errorText = (error: unknown): string =>
  error instanceof UserError ? error.message : 'Kutilmagan xato yuz berdi. Qayta urinib koʻring.';
