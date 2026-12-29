/* The one display name of the learner's reward currency. Set VITE_CURRENCY_NAME together
   with the backend's CURRENCY_NAME to rename it everywhere. */
export const CURRENCY = import.meta.env?.VITE_CURRENCY_NAME?.trim() || "Coin";
