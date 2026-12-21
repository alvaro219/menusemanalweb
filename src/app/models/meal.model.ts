export enum MealType {
  protein = 'protein',
  fish = 'fish',
  carbohydrates = 'carbohydrates',
  vegetables = 'vegetables',
}

/** Special meal_time value: the meal fits any meal time (lunch, dinner…). */
export const ANY_MEAL_TIME = 'any';

export interface Meal {
  id?: string;
  name: string;
  meal_time: string;
  /** A MealType value or the `name` of a custom meal type. */
  type: string;
  is_favorite: boolean;
  is_hidden: boolean;
  ingredients?: string[];
  /** Days this meal usually goes on, comma-separated (e.g. "Martes,Jueves"); null = any day. Use getPreferredDays(). */
  preferred_day?: string | null;
  custom_type_id?: string | null;
  user_id?: string;
}

export interface DayMenu {
  id?: string;
  day: string;
  meals: DayMealEntry[];
  user_id?: string;
  week_id?: string;
}

export interface DayMealEntry {
  meal_time: string;
  meal_id?: string;
  meal_name: string;
  meal_type: string;
  is_favorite: boolean;
  /** Already cooked this week (its ingredients were taken out of the inventory). */
  done?: boolean;
}

export interface CustomMealType {
  id?: string;
  name: string;
  display_name: string;
  color: string;
  icon: string;
  is_active: boolean;
  user_id?: string;
}

export interface MealTime {
  id?: string;
  name: string;
  display_name: string;
  emoji: string;
  order_index: number;
  user_id?: string;
}

export interface WeeklyMenu {
  id?: string;
  user_id?: string;
  created_at?: string;
  days: DayMenu[];
}

export interface MenuConfig {
  id?: string;
  user_id?: string;
  type_distribution: TypeDistribution[];
  per_meal_time_distribution?: MealTimeDistribution[];
}

export interface TypeDistribution {
  meal_type: string;
  percentage: number;
}

export interface MealTimeDistribution {
  meal_time: string;
  types: TypeDistribution[];
}

export interface FriendRequest {
  id?: string;
  sender_id: string;
  receiver_id: string;
  status: 'pending' | 'accepted' | 'rejected';
  created_at?: string;
  sender_email?: string;
  receiver_email?: string;
  sender_name?: string;
  receiver_name?: string;
}

export type SharedKind = 'menu' | 'meals_library' | 'shopping_list';

export interface SharedMenu {
  id?: string;
  owner_id: string;
  shared_with_id: string;
  menu_data: any;
  shared_at?: string;
  owner_name?: string;
  owner_email?: string;
}

export interface UserProfile {
  id: string;
  email: string;
  display_name?: string;
  avatar_url?: string;
}

export const WEEKDAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes'];
export const WEEKEND = ['Sábado', 'Domingo'];
export const ALL_DAYS = [...WEEKDAYS, ...WEEKEND];

export const DEFAULT_MEAL_TIMES: MealTime[] = [
  { name: 'comida', display_name: 'Comida', emoji: '🍽️', order_index: 0 },
  { name: 'cena', display_name: 'Cena', emoji: '🌙', order_index: 1 },
];

export const MEAL_TYPE_COLORS: Record<MealType, string> = {
  [MealType.protein]: '#ef4444',
  [MealType.fish]: '#3b82f6',
  [MealType.carbohydrates]: '#f59e0b',
  [MealType.vegetables]: '#22c55e',
};

export const MEAL_TYPE_ICONS: Record<MealType, string> = {
  [MealType.protein]: 'restaurant',
  [MealType.fish]: 'set_meal',
  [MealType.carbohydrates]: 'bakery_dining',
  [MealType.vegetables]: 'eco',
};

export const MEAL_TYPE_LABELS: Record<MealType, string> = {
  [MealType.protein]: 'Proteína',
  [MealType.fish]: 'Pescado',
  [MealType.carbohydrates]: 'Carbohidratos',
  [MealType.vegetables]: 'Verduras',
};

export interface TypeInfo {
  key: string;
  label: string;
  color: string;
  icon: string;
}

/** Resolves color/icon/label for a default or custom meal type. */
export function getTypeInfo(type: string | null | undefined, customTypes: CustomMealType[] = []): TypeInfo {
  const key = type || '';
  if (key in MEAL_TYPE_LABELS) {
    const t = key as MealType;
    return { key, label: MEAL_TYPE_LABELS[t], color: MEAL_TYPE_COLORS[t], icon: MEAL_TYPE_ICONS[t] };
  }
  const ct = customTypes.find(c => c.name === key);
  return {
    key,
    label: ct?.display_name || key || 'Sin tipo',
    color: ct?.color || '#94a3b8',
    icon: ct?.icon || 'restaurant',
  };
}

/** Default types + active custom types, as keys. */
export function allTypeKeys(customTypes: CustomMealType[]): string[] {
  return [...Object.values(MealType), ...customTypes.filter(c => c.is_active).map(c => c.name)];
}

/** Preferred days of a meal, in week order. */
export function getPreferredDays(meal: Pick<Meal, 'preferred_day'>): string[] {
  const set = new Set((meal.preferred_day || '').split(',').map(d => d.trim()).filter(Boolean));
  return ALL_DAYS.filter(d => set.has(d));
}

/** Stores preferred days in the single text column ("Martes,Jueves"), or null for none. */
export function serializePreferredDays(days: string[]): string | null {
  const ordered = ALL_DAYS.filter(d => days.includes(d));
  return ordered.length ? ordered.join(',') : null;
}

export function slugify(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}
