export interface ShoppingItem {
  id: string;
  name: string;
  quantity?: string;
  category: string;
  checked: boolean;
  /** 'menu' = came from the weekly menu ingredients; 'manual' = added by hand. */
  source: 'menu' | 'manual';
  /** Meals that need this item (only for source = 'menu'). */
  for_meals?: string[];
  /** Who added it (shared lists). */
  added_by?: string;
}

export interface ShoppingList {
  items: ShoppingItem[];
  /** Things bought often (milk, bread…), added with one tap. */
  staples: string[];
}

export interface ListPerson {
  id: string;
  name: string;
  username?: string;
}

export interface ShoppingCategory {
  key: string;
  label: string;
  emoji: string;
  keywords: string[];
}

/** Order here = order in the list (roughly the supermarket route). */
export const SHOPPING_CATEGORIES: ShoppingCategory[] = [
  {
    key: 'fruta_verdura', label: 'Fruta y verdura', emoji: '🥦',
    keywords: ['tomate', 'lechuga', 'cebolla', 'ajo', 'patata', 'zanahoria', 'pimiento', 'calabac', 'berenjena',
      'pepino', 'espinaca', 'brocoli', 'brócoli', 'coliflor', 'champiñ', 'seta', 'puerro', 'apio', 'judia verde',
      'judía verde', 'manzana', 'platano', 'plátano', 'naranja', 'limon', 'limón', 'fresa', 'uva', 'pera', 'melon',
      'melón', 'sandia', 'sandía', 'kiwi', 'aguacate', 'mango', 'piña', 'fruta', 'verdura', 'perejil', 'cilantro',
      'albahaca', 'rucula', 'rúcula', 'calabaza', 'boniato', 'alcachofa', 'esparrago', 'espárrago', 'col ']
  },
  {
    key: 'carne_pescado', label: 'Carne y pescado', emoji: '🥩',
    keywords: ['pollo', 'ternera', 'cerdo', 'carne', 'filete', 'pechuga', 'muslo', 'hamburguesa', 'salchicha',
      'chorizo', 'jamon', 'jamón', 'pavo', 'cordero', 'lomo', 'costilla', 'bacon', 'beicon', 'pescado', 'salmon',
      'salmón', 'merluza', 'atun fresco', 'bacalao', 'gamba', 'langostino', 'calamar', 'sepia', 'mejillon',
      'mejillón', 'dorada', 'lubina', 'sardina', 'boqueron', 'boquerón', 'pulpo', 'fiambre', 'embutido', 'picada']
  },
  {
    key: 'lacteos_huevos', label: 'Lácteos y huevos', emoji: '🥛',
    keywords: ['leche', 'yogur', 'queso', 'mantequilla', 'nata', 'huevo', 'kefir', 'kéfir', 'requeson', 'requesón',
      'mozzarella', 'parmesano', 'bebida de avena', 'bebida vegetal']
  },
  {
    key: 'panaderia', label: 'Pan y panadería', emoji: '🥖',
    keywords: ['pan', 'baguette', 'tortilla de trigo', 'wrap', 'bolleria', 'bollería', 'croissant', 'magdalena', 'bizcocho']
  },
  {
    key: 'despensa', label: 'Despensa', emoji: '🥫',
    keywords: ['arroz', 'pasta', 'macarron', 'macarrón', 'espagueti', 'fideo', 'lenteja', 'garbanzo', 'alubia',
      'judia', 'judía', 'harina', 'azucar', 'azúcar', 'aceite', 'vinagre', 'tomate frito', 'tomate triturado',
      'conserva', 'atun', 'atún', 'lata', 'legumbre', 'quinoa', 'cuscus', 'cuscús', 'cereal', 'avena', 'galleta',
      'mermelada', 'miel', 'cacao', 'cafe', 'café', 'te ', 'té', 'infusion', 'infusión', 'caldo', 'mayonesa',
      'ketchup', 'mostaza', 'salsa', 'frutos secos', 'nuez', 'almendra', 'chocolate']
  },
  {
    key: 'especias', label: 'Especias y condimentos', emoji: '🧂',
    keywords: ['sal', 'pimienta', 'oregano', 'orégano', 'comino', 'pimenton', 'pimentón', 'canela', 'curry',
      'especia', 'tomillo', 'romero', 'laurel', 'nuez moscada', 'cúrcuma', 'curcuma', 'azafran', 'azafrán',
      'jengibre', 'guindilla', 'ajo en polvo', 'cayena']
  },
  {
    key: 'congelados', label: 'Congelados', emoji: '🧊',
    keywords: ['congelad', 'helado', 'pizza', 'hielo', 'croqueta', 'empanadilla', 'nugget', 'varitas']
  },
  {
    key: 'snacks', label: 'Snacks y dulces', emoji: '🍿',
    keywords: ['patatas de bolsa', 'patatas fritas', 'chips', 'snack', 'palomitas', 'gominola', 'chuche',
      'aceituna', 'nachos', 'cracker', 'pipas', 'barrita']
  },
  {
    key: 'bebidas', label: 'Bebidas', emoji: '🥤',
    keywords: ['agua', 'zumo', 'refresco', 'cerveza', 'vino', 'coca', 'fanta', 'tonica', 'tónica', 'gaseosa',
      'bebida', 'cava', 'sidra']
  },
  {
    key: 'limpieza', label: 'Limpieza y hogar', emoji: '🧽',
    keywords: ['detergente', 'suavizante', 'lejia', 'lejía', 'friegasuelos', 'lavavajillas', 'fregona', 'estropajo',
      'bolsas de basura', 'bolsa de basura', 'papel de cocina', 'papel higienico', 'papel higiénico', 'servilleta',
      'film', 'papel de aluminio', 'papel aluminio', 'limpiador', 'bayeta', 'pila', 'bombilla']
  },
  {
    key: 'higiene', label: 'Higiene personal', emoji: '🧴',
    keywords: ['champu', 'champú', 'gel', 'jabon', 'jabón', 'pasta de dientes', 'dentifrico', 'cepillo',
      'desodorante', 'compresa', 'tampon', 'tampón', 'pañal', 'toallita', 'crema', 'colonia', 'cuchilla',
      'algodon', 'algodón', 'tirita']
  },
  { key: 'otros', label: 'Otros', emoji: '🛒', keywords: [] },
];

export const DEFAULT_STAPLES = ['Leche', 'Huevos', 'Pan', 'Aceite de oliva', 'Fruta', 'Papel higiénico'];

function normalize(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
}

/** Guess a category from the item name. Longest keyword match wins ("patatas de bolsa" > "patata"). */
export function guessCategory(name: string): string {
  const n = ' ' + normalize(name) + ' ';
  let best: { key: string; len: number } | null = null;
  for (const cat of SHOPPING_CATEGORIES) {
    for (const kw of cat.keywords) {
      const k = normalize(kw);
      if (!k) continue;
      // Short keywords (sal, pan, te…) must match a whole word to avoid false positives ("salmón", "pantalla").
      const hit = k.length <= 4 ? new RegExp(`[^a-z]${k}(s|es)?[^a-z]`).test(n) : n.includes(k);
      if (hit && (!best || k.length > best.len)) best = { key: cat.key, len: k.length };
    }
  }
  return best?.key || 'otros';
}

export function getCategory(key: string): ShoppingCategory {
  return SHOPPING_CATEGORIES.find(c => c.key === key) || SHOPPING_CATEGORIES[SHOPPING_CATEGORIES.length - 1];
}

/** Parses free text such as "2 kg patatas" or "Leche x6" into name + quantity. */
export function parseItemText(text: string): { name: string; quantity?: string } {
  const t = text.trim().replace(/\s+/g, ' ');
  let m = t.match(/^(\d+[.,]?\d*\s*(?:kg|g|gr|l|ml|cl|uds?|unidades|paquetes?|latas?|botes?|bolsas?|docenas?|x)?)\s+(?:de\s+)?(.+)$/i);
  if (m) return { quantity: m[1].trim(), name: capitalize(m[2]) };
  m = t.match(/^(.+?)\s+x\s?(\d+)$/i);
  if (m) return { name: capitalize(m[1]), quantity: 'x' + m[2] };
  return { name: capitalize(t) };
}

export function capitalize(s: string): string {
  const t = s.trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export function sameItem(a: string, b: string): boolean {
  const strip = (s: string) => normalize(s).replace(/(es|s)$/, '');
  return strip(a) === strip(b);
}

export function newItemId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}
