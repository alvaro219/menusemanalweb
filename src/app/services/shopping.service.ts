import { Injectable } from '@angular/core';
import { RealtimeChannel } from '@supabase/supabase-js';
import { Subject } from 'rxjs';
import { SupabaseService, isMissingSchema } from './supabase.service';
import {
  ShoppingItem, ListPerson, DEFAULT_STAPLES, guessCategory, newItemId, sameItem, capitalize
} from '../models/shopping.model';
import { slugify } from '../models/meal.model';

/** ISO week key, e.g. "2026-W51" (weeks start on Monday). */
export function weekKey(date = new Date()): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

interface ListRow {
  user_id: string;
  staples: string[] | null;
  members: string[] | null;
  invited: string[] | null;
  recurring: string[] | null;
  recurring_week: string | null;
}

interface LocalData {
  items: ShoppingItem[];
  staples: string[];
  recurring?: string[];
  recurring_week?: string | null;
}

export interface NewItem {
  name: string;
  quantity?: string;
  category?: string;
  source?: 'menu' | 'manual';
  forMeal?: string;
  /** Fixed id (used for weekly items so two devices don't add them twice). */
  id?: string;
}

/**
 * Shopping list state, shared in real time between the list owner and its members.
 *
 * - remote mode: one row per item in `shopping_items`, live updates via Supabase Realtime.
 * - local mode: fallback when the migrations haven't been applied (localStorage only).
 */
@Injectable({ providedIn: 'root' })
export class ShoppingService {
  items: ShoppingItem[] = [];
  /** Personal shortcuts, always stored in the user's own row. */
  staples: string[] = [...DEFAULT_STAPLES];
  /** Personal items added automatically once a week (water, milk…). */
  recurring: string[] = [];
  private recurringWeek: string | null = null;
  /** How many weekly items were added automatically in the last load (for a notice). */
  autoAdded = 0;
  mode: 'remote' | 'local' = 'remote';
  loaded = false;

  /** Owner of the list being shown (me, or the person whose list I joined). */
  ownerId = '';
  owner: ListPerson | null = null;
  members: ListPerson[] = [];
  invited: ListPerson[] = [];
  /** Lists other people have invited me to. */
  invitations: ListPerson[] = [];
  /** True while the realtime connection is up. */
  live = false;

  /** Emits whenever items or membership change (locally or from another device). */
  readonly changes$ = new Subject<void>();

  private channel: RealtimeChannel | null = null;
  /** Only listen for live changes while the shopping page is open. */
  private active = false;
  private reloadTimer: any = null;
  private onVisible = () => {
    if (document.visibilityState === 'visible' && this.channel) this.load();
  };

  constructor(private supabase: SupabaseService) {}

  private get db() { return this.supabase.client; }
  get me(): string { return this.supabase.currentUser?.id ?? ''; }
  get isMine(): boolean { return this.ownerId === this.me; }
  /** The list is shared with at least one other person. */
  get isShared(): boolean { return !this.isMine || this.members.length > 0; }
  private get localKey() { return `shopping_list_${this.me}`; }

  // ───────────────────────── Lifecycle ─────────────────────────

  /** Load the list and start listening for live changes. Call stop() when leaving the page. */
  async start() {
    this.active = true;
    await this.load();
    document.addEventListener('visibilitychange', this.onVisible);
  }

  stop() {
    this.active = false;
    document.removeEventListener('visibilitychange', this.onVisible);
    this.unsubscribe();
  }

  async load() {
    const me = this.me;
    if (!me) return;

    const { data: rows, error } = await this.db
      .from('menus_shopping_lists')
      .select('user_id, staples, members, invited, recurring, recurring_week');
    if (error) {
      if (isMissingSchema(error)) return this.loadLocal();
      throw error;
    }

    const lists = (rows || []) as ListRow[];
    const mine = lists.find(l => l.user_id === me);
    const joined = lists.find(l => l.user_id !== me && (l.members || []).includes(me));
    const inviting = lists.filter(l => l.user_id !== me && (l.invited || []).includes(me));

    const ownerRow = joined || mine;
    this.ownerId = joined ? joined.user_id : me;

    const { data: itemRows, error: itemsError } = await this.db
      .from('menus_shopping_items')
      .select('*')
      .eq('list_owner', this.ownerId)
      .order('created_at');
    if (itemsError) {
      if (isMissingSchema(itemsError)) return this.loadLocal();
      throw itemsError;
    }

    this.mode = 'remote';
    this.items = (itemRows || []).map(r => this.fromRow(r));

    if (mine) {
      this.staples = Array.isArray(mine.staples) ? mine.staples : [...DEFAULT_STAPLES];
      this.recurring = Array.isArray(mine.recurring) ? mine.recurring : [];
      this.recurringWeek = mine.recurring_week;
    } else {
      await this.bootstrapRemote();
    }

    // Names for everybody involved, in one query
    const memberIds = (ownerRow?.members || []).filter(id => id !== me);
    const invitedIds = this.isMine ? (ownerRow?.invited || []) : [];
    const ids = [...new Set([this.ownerId, ...memberIds, ...invitedIds, ...inviting.map(l => l.user_id)])];
    const people = await this.fetchPeople(ids);
    this.owner = people.get(this.ownerId) || null;
    this.members = memberIds.map(id => people.get(id)!).filter(Boolean);
    this.invited = invitedIds.map(id => people.get(id)!).filter(Boolean);
    this.invitations = inviting.map(l => people.get(l.user_id)!).filter(Boolean);

    this.loaded = true;
    if (this.active) this.subscribe();
    this.emit();
    await this.applyRecurring();
  }

  /** First time on the remote tables: create my row and bring over a list kept only in this browser. */
  private async bootstrapRemote() {
    const local = this.readLocal();
    this.staples = local?.staples?.length ? local.staples : [...DEFAULT_STAPLES];
    this.recurring = local?.recurring || [];
    this.recurringWeek = local?.recurring_week || null;
    await this.db.from('menus_shopping_lists').upsert(
      { user_id: this.me, staples: this.staples, recurring: this.recurring, recurring_week: this.recurringWeek },
      { onConflict: 'user_id' });
    if (this.isMine && local?.items?.length && this.items.length === 0) {
      this.items = local.items.map(i => ({ ...i, added_by: this.me }));
      const { error } = await this.db.from('menus_shopping_items').insert(this.items.map(i => this.toRow(i)));
      if (!error) localStorage.removeItem(this.localKey);
    }
  }

  private async loadLocal() {
    this.mode = 'local';
    this.ownerId = this.me;
    this.owner = null;
    this.members = [];
    this.invited = [];
    this.invitations = [];
    const local = this.readLocal();
    this.items = local?.items || [];
    this.staples = local?.staples || [...DEFAULT_STAPLES];
    this.recurring = local?.recurring || [];
    this.recurringWeek = local?.recurring_week || null;
    this.loaded = true;
    this.emit();
    await this.applyRecurring();
  }

  /** Once per week, put the weekly items on the list (or back out of the cart). */
  private async applyRecurring() {
    this.autoAdded = 0;
    const week = weekKey();
    if (this.recurringWeek === week) return;
    this.recurringWeek = week;
    if (this.recurring.length) {
      this.autoAdded = await this.add(this.recurring.map(name => ({
        name,
        id: `rec_${this.ownerId.slice(0, 8)}_${week}_${slugify(name)}`,
      })));
    }
    await this.savePrefs({});
  }

  // ───────────────────────── Realtime ─────────────────────────

  private subscribe() {
    if (this.channel && this.channel.topic.endsWith(this.ownerId)) return;
    this.unsubscribe();
    this.channel = this.db
      .channel(`shopping-${this.ownerId}`)
      .on('postgres_changes',
        {
          event: '*', schema: 'public', table: 'menus_shopping_items',
          filter: `list_owner=eq.${this.ownerId}`,
        },
        payload => this.onItemChange(payload))
      // DELETE events can't be filtered server-side; we ignore ids we don't have.
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'menus_shopping_items' },
        payload => this.onItemChange(payload))
      // Someone joined/left/invited: reload membership.
      .on('postgres_changes', { event: '*', schema: 'public', table: 'menus_shopping_lists' },
        () => this.scheduleReload())
      .subscribe(status => {
        this.live = status === 'SUBSCRIBED';
        this.emit();
      });
  }

  private unsubscribe() {
    if (this.channel) {
      this.db.removeChannel(this.channel);
      this.channel = null;
      this.live = false;
    }
  }

  private onItemChange(payload: any) {
    if (payload.eventType === 'DELETE') {
      const id = payload.old?.id;
      const before = this.items.length;
      this.items = this.items.filter(i => i.id !== id);
      if (this.items.length !== before) this.emit();
      return;
    }
    const row = payload.new;
    if (!row || row.list_owner !== this.ownerId) return;
    const item = this.fromRow(row);
    const idx = this.items.findIndex(i => i.id === item.id);
    if (idx >= 0) this.items[idx] = item;
    else this.items.push(item);
    this.emit();
  }

  private scheduleReload() {
    clearTimeout(this.reloadTimer);
    this.reloadTimer = setTimeout(() => this.load(), 400);
  }

  // ───────────────────────── Items ─────────────────────────

  /**
   * Adds items; ones already on the list are merged (and moved back out of the cart).
   * Returns how many were really added or reactivated.
   */
  async add(newItems: NewItem[]): Promise<number> {
    const inserts: ShoppingItem[] = [];
    const updates: ShoppingItem[] = [];
    let reactivated = 0;
    for (const n of newItems) {
      const name = capitalize(n.name);
      if (!name) continue;
      const existing = [...this.items, ...inserts].find(i => sameItem(i.name, name));
      if (existing) {
        let changed = false;
        if (n.forMeal && !existing.for_meals?.includes(n.forMeal)) {
          existing.for_meals = [...(existing.for_meals || []), n.forMeal];
          changed = true;
        }
        if (n.quantity && !existing.quantity) { existing.quantity = n.quantity; changed = true; }
        if (existing.checked) { existing.checked = false; changed = true; reactivated++; }
        if (changed && !inserts.includes(existing) && !updates.includes(existing)) updates.push(existing);
        continue;
      }
      inserts.push({
        id: n.id || newItemId(),
        name,
        quantity: n.quantity || undefined,
        category: n.category || guessCategory(name),
        checked: false,
        source: n.source || 'manual',
        for_meals: n.forMeal ? [n.forMeal] : undefined,
        added_by: this.me,
      });
    }
    this.items.push(...inserts);
    this.emit();

    if (this.mode === 'local') {
      this.saveLocal();
    } else {
      if (inserts.length) {
        // ignoreDuplicates: a weekly item added at the same moment from another device is skipped
        const { error } = await this.db.from('menus_shopping_items')
          .upsert(inserts.map(i => this.toRow(i)), { onConflict: 'id', ignoreDuplicates: true });
        if (error) throw error;
      }
      if (updates.length) {
        const { error } = await this.db.from('menus_shopping_items').upsert(updates.map(i => this.toRow(i)));
        if (error) throw error;
      }
    }
    return inserts.length + reactivated;
  }

  async update(item: ShoppingItem, patch: Partial<ShoppingItem>) {
    Object.assign(item, patch);
    this.emit();
    if (this.mode === 'local') return this.saveLocal();
    const row = this.toRow(item);
    const { error } = await this.db.from('menus_shopping_items')
      .update({
        name: row.name, quantity: row.quantity, category: row.category, checked: row.checked,
        for_meals: row.for_meals, updated_at: new Date().toISOString(),
      })
      .eq('id', item.id);
    if (error) throw error;
  }

  async remove(ids: string[]) {
    if (ids.length === 0) return;
    const set = new Set(ids);
    this.items = this.items.filter(i => !set.has(i.id));
    this.emit();
    if (this.mode === 'local') return this.saveLocal();
    const { error } = await this.db.from('menus_shopping_items').delete().in('id', ids);
    if (error) throw error;
  }

  isRecurring(name: string): boolean {
    return this.recurring.some(r => sameItem(r, name));
  }

  /** Saves my personal shortcuts (staples and weekly items). */
  async savePrefs(prefs: { staples?: string[]; recurring?: string[] }) {
    if (prefs.staples) this.staples = prefs.staples;
    if (prefs.recurring) this.recurring = prefs.recurring;
    this.emit();
    if (this.mode === 'local') return this.saveLocal();
    const { error } = await this.db.from('menus_shopping_lists').upsert({
      user_id: this.me,
      staples: this.staples,
      recurring: this.recurring,
      recurring_week: this.recurringWeek,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id' });
    if (error) throw error;
  }

  /** Marks/unmarks an item as weekly. Weekly items are also kept as staples. */
  async setRecurring(name: string, on: boolean) {
    const clean = capitalize(name);
    const recurring = on
      ? (this.isRecurring(clean) ? this.recurring : [...this.recurring, clean])
      : this.recurring.filter(r => !sameItem(r, clean));
    const staples = on && !this.staples.some(s => sameItem(s, clean)) ? [...this.staples, clean] : this.staples;
    await this.savePrefs({ staples, recurring });
    if (on) await this.add([{ name: clean }]);
  }

  // ───────────────────────── Sharing ─────────────────────────

  async invite(friendId: string) {
    const { error } = await this.db.rpc('menus_invite_to_shopping_list', { friend: friendId });
    if (error) throw error;
    await this.load();
  }

  /** Cancel an invitation or remove a member from my list. */
  async removePerson(personId: string) {
    const { error } = await this.db.rpc('menus_remove_from_shopping_list', { friend: personId });
    if (error) throw error;
    await this.load();
  }

  /** Accept/decline an invitation. On accept, my pending items are copied into the shared list. */
  async respond(ownerId: string, accept: boolean) {
    const myPending = this.isMine ? this.items.filter(i => !i.checked) : [];
    const { error } = await this.db.rpc('menus_respond_shopping_invite', { owner: ownerId, accept });
    if (error) throw error;
    await this.load();
    if (accept && myPending.length) {
      await this.add(myPending.map(i => ({ name: i.name, quantity: i.quantity, category: i.category })));
    }
  }

  /** Leave the list I joined and go back to my own. */
  async leave() {
    if (this.isMine) return;
    const { error } = await this.db.rpc('menus_leave_shopping_list', { owner: this.ownerId });
    if (error) throw error;
    this.unsubscribe();
    await this.load();
  }

  /** How many lists I've been invited to (for the nav badge). Cheap; 0 if unsupported. */
  async countInvitations(): Promise<number> {
    if (!this.me) return 0;
    const { count, error } = await this.db
      .from('menus_shopping_lists')
      .select('user_id', { count: 'exact', head: true })
      .contains('invited', [this.me]);
    return error ? 0 : count || 0;
  }

  // ───────────────────────── Helpers ─────────────────────────

  personName(id?: string): string {
    if (!id) return '';
    if (id === this.me) return 'Tú';
    const p = [this.owner, ...this.members].find(x => x?.id === id);
    return p?.name || '';
  }

  private async fetchPeople(ids: string[]): Promise<Map<string, ListPerson>> {
    const map = new Map<string, ListPerson>();
    if (ids.length === 0) return map;
    // Only the public columns: usernames are private (see SupabaseService.searchUsers).
    const { data } = await this.db.from('menus_profiles').select('id, display_name').in('id', ids);
    for (const p of data || []) {
      map.set(p.id, { id: p.id, name: p.display_name || 'Sin nombre' });
    }
    for (const id of ids) if (!map.has(id)) map.set(id, { id, name: 'Sin nombre' });
    return map;
  }

  private toRow(i: ShoppingItem) {
    return {
      id: i.id,
      list_owner: this.ownerId,
      name: i.name,
      quantity: i.quantity ?? null,
      category: i.category,
      checked: i.checked,
      source: i.source,
      for_meals: i.for_meals?.length ? i.for_meals : null,
      added_by: i.added_by ?? this.me,
    };
  }

  private fromRow(r: any): ShoppingItem {
    return {
      id: r.id,
      name: r.name,
      quantity: r.quantity ?? undefined,
      category: r.category || 'otros',
      checked: !!r.checked,
      source: r.source === 'menu' ? 'menu' : 'manual',
      for_meals: r.for_meals ?? undefined,
      added_by: r.added_by ?? undefined,
    };
  }

  private readLocal(): LocalData | null {
    try {
      const raw = localStorage.getItem(this.localKey);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  private saveLocal() {
    try {
      const data: LocalData = {
        items: this.items, staples: this.staples, recurring: this.recurring, recurring_week: this.recurringWeek,
      };
      localStorage.setItem(this.localKey, JSON.stringify(data));
    } catch { /* quota */ }
  }

  private emit() {
    this.changes$.next();
  }
}
