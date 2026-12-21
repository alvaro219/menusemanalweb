import { parseItemText, sameItem } from './shopping.model';

export interface PantryItem {
  id: string;
  name: string;
  quantity?: string;
  category: string;
  /** ISO date (yyyy-mm-dd) or null. */
  expires_on?: string | null;
  added_by?: string;
  updated_at?: string;
}

/** Items expiring within this many days are "caduca pronto". */
export const EXPIRING_SOON_DAYS = 3;

function normalize(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
}

/** Whole days from today until `date` (negative = already expired). */
export function daysUntil(date: string | null | undefined): number | null {
  if (!date) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const d = new Date(date + 'T00:00:00');
  return Math.round((d.getTime() - today.getTime()) / 86400000);
}

export function isExpiringSoon(item: PantryItem): boolean {
  const d = daysUntil(item.expires_on);
  return d !== null && d <= EXPIRING_SOON_DAYS;
}

/** "Caducado", "Caduca hoy", "Caduca mañana", "Caduca en 5 días". */
export function expiryLabel(item: PantryItem): string {
  const d = daysUntil(item.expires_on);
  if (d === null) return '';
  if (d < 0) return 'Caducado';
  if (d === 0) return 'Caduca hoy';
  if (d === 1) return 'Caduca mañana';
  return `Caduca en ${d} días`;
}

/**
 * Does a recipe ingredient ("1 cebolla", "Tomate frito") refer to a pantry item ("Cebollas")?
 * Same item, or one name contains the other as whole words ("pollo" ↔ "pechuga de pollo").
 */
export function ingredientMatches(ingredient: string, pantryName: string): boolean {
  const a = parseItemText(ingredient).name;
  if (sameItem(a, pantryName)) return true;
  const na = ' ' + normalize(a) + ' ';
  const nb = ' ' + normalize(pantryName) + ' ';
  const shorter = na.length < nb.length ? na : nb;
  const longer = na.length < nb.length ? nb : na;
  // Require at least 4 letters so "sal" doesn't match "salsa"-like words by accident.
  return shorter.trim().length >= 4 && longer.includes(shorter);
}

/** Pantry items a meal's ingredients would use. */
export function matchPantry(ingredients: string[] | undefined, pantry: PantryItem[]): PantryItem[] {
  if (!ingredients?.length || !pantry.length) return [];
  return pantry.filter(p => ingredients.some(i => ingredientMatches(i, p.name)));
}
