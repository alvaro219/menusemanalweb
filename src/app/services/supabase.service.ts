import { Injectable } from '@angular/core';
import { createClient, SupabaseClient, User, Session } from '@supabase/supabase-js';
import { environment } from '../../environments/environment';
import { BehaviorSubject } from 'rxjs';
import {
  Meal, CustomMealType, MealTime, WeeklyMenu,
  FriendRequest, SharedMenu, UserProfile, MenuConfig
} from '../models/meal.model';
import { ShoppingList, DEFAULT_STAPLES } from '../models/shopping.model';

/** Postgres / PostgREST error codes meaning "this table/column doesn't exist yet". */
const MISSING_SCHEMA_CODES = new Set(['42P01', '42703', 'PGRST204', 'PGRST205', 'PGRST200']);

function isMissingSchema(err: any): boolean {
  return !!err && (MISSING_SCHEMA_CODES.has(err.code) || /does not exist|could not find/i.test(err.message || ''));
}

/** Removes characters with special meaning inside PostgREST `or()` filters. */
function sanitizeSearch(q: string): string {
  return q.replace(/[,()*%\\:."']/g, ' ').trim();
}

@Injectable({
  providedIn: 'root'
})
export class SupabaseService {
  private supabase: SupabaseClient;
  private _user = new BehaviorSubject<User | null>(null);
  private _session = new BehaviorSubject<Session | null>(null);
  private _sessionReady = new BehaviorSubject<boolean>(false);

  /** False once we detect the `meals.ingredients` column is missing (migration not applied). */
  ingredientsSupported = true;
  /** False once we detect the `shopping_lists` table is missing; the list is then kept in localStorage. */
  shoppingTableSupported = true;

  user$ = this._user.asObservable();
  session$ = this._session.asObservable();
  sessionReady$ = this._sessionReady.asObservable();

  constructor() {
    this.supabase = createClient(environment.supabaseUrl, environment.supabaseKey);
    this.supabase.auth.getSession().then(({ data: { session } }) => {
      this._session.next(session);
      this._user.next(session?.user ?? null);
      this._sessionReady.next(true);
    }).catch(() => {
      this._sessionReady.next(true);
    });
    this.supabase.auth.onAuthStateChange((_event, session) => {
      this._session.next(session);
      this._user.next(session?.user ?? null);
      if (!this._sessionReady.value) this._sessionReady.next(true);
    });
  }

  get currentUser(): User | null {
    return this._user.value;
  }

  private get uid(): string {
    return this.currentUser?.id ?? '';
  }

  // ───────────────────────── Auth ─────────────────────────
  async signUp(email: string, password: string, displayName: string) {
    const { data, error } = await this.supabase.auth.signUp({
      email,
      password,
      options: { data: { display_name: displayName } }
    });
    if (error) throw error;
    return data;
  }

  async signIn(email: string, password: string) {
    const { data, error } = await this.supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return data;
  }

  async signOut() {
    const { error } = await this.supabase.auth.signOut();
    if (error) throw error;
  }

  // ───────────────────────── Meals ─────────────────────────
  async getMeals(): Promise<Meal[]> {
    const { data, error } = await this.supabase
      .from('meals')
      .select('*')
      .eq('user_id', this.uid)
      .order('name');
    if (error) throw error;
    const meals = (data || []) as Meal[];
    if (meals.length > 0 && !('ingredients' in meals[0])) this.ingredientsSupported = false;
    return meals.map(m => ({ ...m, ingredients: m.ingredients || [] }));
  }

  /** Runs a meals write; if the `ingredients` column doesn't exist yet, retries without it. */
  private async writeMeal(payload: Partial<Meal>, run: (p: Partial<Meal>) => PromiseLike<{ data: any; error: any }>): Promise<Meal> {
    const p = { ...payload };
    if (!this.ingredientsSupported) delete p.ingredients;
    let { data, error } = await run(p);
    if (error && 'ingredients' in p && isMissingSchema(error)) {
      this.ingredientsSupported = false;
      delete p.ingredients;
      ({ data, error } = await run(p));
    }
    if (error) throw error;
    return { ...data, ingredients: data?.ingredients || payload.ingredients || [] };
  }

  async addMeal(meal: Partial<Meal>): Promise<Meal> {
    return this.writeMeal({ ...meal, user_id: this.uid }, p =>
      this.supabase.from('meals').insert(p).select().single());
  }

  async addMeals(meals: Partial<Meal>[]): Promise<number> {
    if (meals.length === 0) return 0;
    let rows = meals.map(m => ({ ...m, user_id: this.uid }));
    if (!this.ingredientsSupported) rows = rows.map(({ ingredients, ...r }) => r);
    let { error } = await this.supabase.from('meals').insert(rows);
    if (error && isMissingSchema(error)) {
      this.ingredientsSupported = false;
      ({ error } = await this.supabase.from('meals').insert(rows.map(({ ingredients, ...r }) => r)));
    }
    if (error) throw error;
    return rows.length;
  }

  async updateMeal(id: string, meal: Partial<Meal>): Promise<Meal> {
    return this.writeMeal(meal, p =>
      this.supabase.from('meals').update(p).eq('id', id).select().single());
  }

  async deleteMeal(id: string): Promise<void> {
    const { error } = await this.supabase.from('meals').delete().eq('id', id);
    if (error) throw error;
  }

  // ───────────────────────── Weekly menu ─────────────────────────
  async getWeeklyMenu(): Promise<WeeklyMenu | null> {
    const { data, error } = await this.supabase
      .from('weekly_menus')
      .select('*')
      .eq('user_id', this.uid)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    return data;
  }

  async saveWeeklyMenu(menu: WeeklyMenu): Promise<WeeklyMenu> {
    const query = menu.id
      ? this.supabase.from('weekly_menus').update({ days: menu.days }).eq('id', menu.id)
      : this.supabase.from('weekly_menus').insert({ user_id: this.uid, days: menu.days });
    const { data, error } = await query.select().single();
    if (error) throw error;
    return data;
  }

  // ───────────────────────── Custom meal types ─────────────────────────
  async getCustomMealTypes(): Promise<CustomMealType[]> {
    const { data, error } = await this.supabase
      .from('custom_meal_types')
      .select('*')
      .eq('user_id', this.uid)
      .order('name');
    if (error) throw error;
    return data || [];
  }

  async addCustomMealType(type: Partial<CustomMealType>): Promise<CustomMealType> {
    const { data, error } = await this.supabase
      .from('custom_meal_types')
      .insert({ ...type, user_id: this.uid })
      .select()
      .single();
    if (error) throw error;
    return data;
  }

  async updateCustomMealType(id: string, type: Partial<CustomMealType>): Promise<CustomMealType> {
    const { data, error } = await this.supabase
      .from('custom_meal_types')
      .update(type)
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;
    return data;
  }

  async deleteCustomMealType(id: string): Promise<void> {
    const { error } = await this.supabase.from('custom_meal_types').delete().eq('id', id);
    if (error) throw error;
  }

  // ───────────────────────── Meal times ─────────────────────────
  async getMealTimes(): Promise<MealTime[]> {
    const { data, error } = await this.supabase
      .from('meal_times')
      .select('*')
      .eq('user_id', this.uid)
      .order('order_index');
    if (error) throw error;
    return data || [];
  }

  async addMealTime(time: Partial<MealTime>): Promise<MealTime> {
    const { data, error } = await this.supabase
      .from('meal_times')
      .insert({ ...time, user_id: this.uid })
      .select()
      .single();
    if (error) throw error;
    return data;
  }

  async updateMealTime(id: string, time: Partial<MealTime>): Promise<MealTime> {
    const { data, error } = await this.supabase
      .from('meal_times')
      .update(time)
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;
    return data;
  }

  async deleteMealTime(id: string): Promise<void> {
    const { error } = await this.supabase.from('meal_times').delete().eq('id', id);
    if (error) throw error;
  }

  // ───────────────────────── Menu config ─────────────────────────
  async getMenuConfig(): Promise<MenuConfig | null> {
    const { data, error } = await this.supabase
      .from('menu_config')
      .select('*')
      .eq('user_id', this.uid)
      .maybeSingle();
    if (error) throw error;
    return data;
  }

  async saveMenuConfig(config: MenuConfig): Promise<MenuConfig> {
    const payload = {
      type_distribution: config.type_distribution,
      per_meal_time_distribution: config.per_meal_time_distribution || null
    };
    const existing = await this.getMenuConfig();
    const query = existing?.id
      ? this.supabase.from('menu_config').update(payload).eq('id', existing.id)
      : this.supabase.from('menu_config').insert({ user_id: this.uid, ...payload });
    const { data, error } = await query.select().single();
    if (error) throw error;
    return data;
  }

  // ───────────────────────── Friends ─────────────────────────
  /** Search users by username or display name (excluding yourself). */
  async searchUsers(query: string): Promise<UserProfile[]> {
    const q = sanitizeSearch(query);
    if (q.length < 2) return [];
    const { data, error } = await this.supabase
      .from('user_profiles')
      .select('id, username, display_name, avatar_url')
      .or(`username.ilike.%${q}%,display_name.ilike.%${q}%`)
      .neq('id', this.uid)
      .limit(10);
    if (error) throw error;
    return (data || []).map((u: any) => ({
      id: u.id,
      email: u.username,
      display_name: u.display_name || u.username,
      avatar_url: u.avatar_url,
    }));
  }

  /** Sends a friend request to a specific user id. Auto-accepts if they already sent us one. */
  async sendFriendRequest(targetId: string): Promise<'sent' | 'accepted'> {
    const myId = this.uid;
    const { data: existing, error: exError } = await this.supabase
      .from('friendships')
      .select('id, status, sender_id, receiver_id')
      .or(`and(sender_id.eq.${myId},receiver_id.eq.${targetId}),and(sender_id.eq.${targetId},receiver_id.eq.${myId})`);
    if (exError) throw exError;

    for (const r of existing || []) {
      if (r.status === 'accepted') throw new Error('Ya sois amigos');
      if (r.status === 'pending' && r.sender_id === targetId) {
        await this.respondToFriendRequest(r.id, 'accepted');
        return 'accepted';
      }
      if (r.status === 'pending' && r.sender_id === myId) throw new Error('Ya le has enviado una solicitud');
    }

    // A previously rejected request: reuse the row instead of creating duplicates.
    const rejected = (existing || []).find((r: any) => r.status === 'rejected' && r.sender_id === myId);
    if (rejected) {
      const { error } = await this.supabase.from('friendships')
        .update({ status: 'pending', updated_at: new Date().toISOString() })
        .eq('id', rejected.id);
      if (error) throw error;
      return 'sent';
    }

    const { error } = await this.supabase
      .from('friendships')
      .insert({ sender_id: myId, receiver_id: targetId, status: 'pending' });
    if (error) throw error;
    return 'sent';
  }

  async getFriendRequests(): Promise<FriendRequest[]> {
    const { data, error } = await this.supabase
      .from('friendships')
      .select(`
        *,
        sender:user_profiles!sender_id(id, username, display_name, avatar_url),
        receiver:user_profiles!receiver_id(id, username, display_name, avatar_url)
      `)
      .or(`sender_id.eq.${this.uid},receiver_id.eq.${this.uid}`)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data || []).map((r: any) => ({
      ...r,
      sender_email: r.sender?.username,
      sender_name: r.sender?.display_name || r.sender?.username,
      receiver_email: r.receiver?.username,
      receiver_name: r.receiver?.display_name || r.receiver?.username,
    }));
  }

  async getPendingRequestsCount(): Promise<number> {
    const { count, error } = await this.supabase
      .from('friendships')
      .select('id', { count: 'exact', head: true })
      .eq('receiver_id', this.uid)
      .eq('status', 'pending');
    if (error) return 0;
    return count || 0;
  }

  async respondToFriendRequest(requestId: string, status: 'accepted' | 'rejected'): Promise<void> {
    const { error } = await this.supabase
      .from('friendships')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', requestId);
    if (error) throw error;
  }

  async cancelFriendRequest(requestId: string): Promise<void> {
    const { error } = await this.supabase.from('friendships').delete().eq('id', requestId);
    if (error) throw error;
  }

  async getFriends(): Promise<UserProfile[]> {
    const { data, error } = await this.supabase
      .from('friendships')
      .select(`
        *,
        sender:user_profiles!sender_id(id, username, display_name, avatar_url),
        receiver:user_profiles!receiver_id(id, username, display_name, avatar_url)
      `)
      .eq('status', 'accepted')
      .or(`sender_id.eq.${this.uid},receiver_id.eq.${this.uid}`);
    if (error) throw error;

    const seen = new Set<string>();
    const friends: UserProfile[] = [];
    for (const r of data || []) {
      const other = r.sender_id === this.uid ? r.receiver : r.sender;
      if (!other || seen.has(other.id)) continue;
      seen.add(other.id);
      friends.push({
        id: other.id,
        email: other.username,
        display_name: other.display_name || other.username,
        avatar_url: other.avatar_url,
      });
    }
    return friends.sort((a, b) => (a.display_name || '').localeCompare(b.display_name || ''));
  }

  async removeFriend(friendId: string): Promise<void> {
    const { error } = await this.supabase
      .from('friendships')
      .delete()
      .eq('status', 'accepted')
      .or(`and(sender_id.eq.${this.uid},receiver_id.eq.${friendId}),and(sender_id.eq.${friendId},receiver_id.eq.${this.uid})`);
    if (error) throw error;
  }

  // ───────────────────────── Sharing ─────────────────────────
  /** Sends the same content to several friends in a single request. */
  async shareWithFriends(friendIds: string[], menuData: any): Promise<void> {
    if (friendIds.length === 0) return;
    const rows = friendIds.map(id => ({ owner_id: this.uid, shared_with_id: id, menu_data: menuData }));
    const { error } = await this.supabase.from('shared_menus').insert(rows);
    if (error) throw error;
  }

  async getSharedMenus(): Promise<SharedMenu[]> {
    const { data, error } = await this.supabase
      .from('shared_menus')
      .select('*')
      .eq('shared_with_id', this.uid)
      .order('shared_at', { ascending: false });
    if (error) throw error;
    const menus = (data || []) as SharedMenu[];

    const ownerIds = [...new Set(menus.map(m => m.owner_id))];
    if (ownerIds.length > 0) {
      const { data: profiles } = await this.supabase
        .from('user_profiles')
        .select('id, username, display_name')
        .in('id', ownerIds);
      const byId = new Map((profiles || []).map((p: any) => [p.id, p]));
      for (const m of menus) {
        const p: any = byId.get(m.owner_id);
        m.owner_name = p?.display_name || p?.username || '';
        m.owner_email = p?.username || '';
      }
    }
    return menus;
  }

  async deleteSharedMenu(id: string): Promise<void> {
    const { error } = await this.supabase.from('shared_menus').delete().eq('id', id);
    if (error) throw error;
  }

  // ───────────────────────── Shopping list ─────────────────────────
  private get shoppingStorageKey() {
    return `shopping_list_${this.uid}`;
  }

  private readLocalShopping(): ShoppingList | null {
    try {
      const raw = localStorage.getItem(this.shoppingStorageKey);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  async getShoppingList(): Promise<ShoppingList> {
    const fallback = this.readLocalShopping() || { items: [], staples: [...DEFAULT_STAPLES] };
    if (!this.shoppingTableSupported) return fallback;
    const { data, error } = await this.supabase
      .from('shopping_lists')
      .select('items, staples')
      .eq('user_id', this.uid)
      .maybeSingle();
    if (error) {
      if (isMissingSchema(error)) {
        this.shoppingTableSupported = false;
        return fallback;
      }
      throw error;
    }
    if (!data) return fallback;
    return { items: data.items || [], staples: data.staples || [] };
  }

  async saveShoppingList(list: ShoppingList): Promise<void> {
    // Always keep a local copy so the list works offline in the supermarket.
    try { localStorage.setItem(this.shoppingStorageKey, JSON.stringify(list)); } catch { /* quota */ }
    if (!this.shoppingTableSupported) return;
    const { error } = await this.supabase
      .from('shopping_lists')
      .upsert({ user_id: this.uid, items: list.items, staples: list.staples, updated_at: new Date().toISOString() },
        { onConflict: 'user_id' });
    if (error) {
      if (isMissingSchema(error)) {
        this.shoppingTableSupported = false;
        return;
      }
      throw error;
    }
  }

  // ───────────────────────── Profile ─────────────────────────
  async getProfile(): Promise<(UserProfile & { username?: string; theme_colors?: any }) | null> {
    const { data, error } = await this.supabase
      .from('user_profiles')
      .select('*')
      .eq('id', this.uid)
      .maybeSingle();
    if (error) throw error;
    if (data) {
      data.email = data.username || data.email;
    }
    return data;
  }

  async updateProfile(profile: Record<string, any>): Promise<void> {
    const { error } = await this.supabase
      .from('user_profiles')
      .update({ ...profile, updated_at: new Date().toISOString() })
      .eq('id', this.uid);
    if (error) throw error;
  }
}
