import { Injectable } from '@angular/core';
import { RealtimeChannel } from '@supabase/supabase-js';
import { Subject } from 'rxjs';
import { SupabaseService, isMissingSchema } from './supabase.service';
import { ShoppingService } from './shopping.service';
import { PantryItem, matchPantry, isExpiringSoon } from '../models/pantry.model';
import { guessCategory, newItemId, sameItem, capitalize } from '../models/shopping.model';

export interface NewPantryItem {
  name: string;
  quantity?: string;
  category?: string;
  expires_on?: string | null;
}

/**
 * What's at home. Belongs to the same household as the shopping list
 * (owner = the list owner), so a couple sharing the list shares this too.
 */
@Injectable({ providedIn: 'root' })
export class PantryService {
  items: PantryItem[] = [];
  mode: 'remote' | 'local' = 'remote';
  loaded = false;
  ownerId = '';
  readonly changes$ = new Subject<void>();

  private channel: RealtimeChannel | null = null;
  private reloadTimer: any = null;
  private onVisible = () => {
    if (document.visibilityState === 'visible' && this.channel) this.load().catch(() => {});
  };

  constructor(private supabase: SupabaseService, private shop: ShoppingService) {}

  private get db() { return this.supabase.client; }
  private get me() { return this.supabase.currentUser?.id ?? ''; }
  private get localKey() { return `pantry_${this.me}`; }

  // ───────── Lifecycle ─────────
  async start() {
    await this.load();
    if (this.mode === 'remote') this.subscribe();
    document.addEventListener('visibilitychange', this.onVisible);
  }

  stop() {
    document.removeEventListener('visibilitychange', this.onVisible);
    if (this.channel) {
      this.db.removeChannel(this.channel);
      this.channel = null;
    }
  }

  async load() {
    if (!this.me) return;
    // The household is decided by the shopping list (mine, or the one I joined).
    if (!this.shop.loaded) {
      try { await this.shop.load(); } catch { /* fall back to my own */ }
    }
    this.ownerId = this.shop.mode === 'remote' && this.shop.ownerId ? this.shop.ownerId : this.me;

    const { data, error } = await this.db
      .from('menus_pantry_items')
      .select('*')
      .eq('list_owner', this.ownerId)
      .order('name');
    if (error) {
      if (isMissingSchema(error) || error.code === '42501') return this.loadLocal();
      throw error;
    }
    this.mode = 'remote';
    this.items = (data || []).map(r => this.fromRow(r));
    await this.importLocalOnce();
    this.loaded = true;
    this.emit();
  }

  private loadLocal() {
    this.mode = 'local';
    try {
      this.items = JSON.parse(localStorage.getItem(this.localKey) || '[]');
    } catch {
      this.items = [];
    }
    this.loaded = true;
    this.emit();
  }

  /** Bring over an inventory that was kept only in this browser before the migration. */
  private async importLocalOnce() {
    const raw = localStorage.getItem(this.localKey);
    if (!raw) return;
    try {
      const local: PantryItem[] = JSON.parse(raw);
      const missing = local.filter(l => !this.items.some(i => sameItem(i.name, l.name)));
      if (missing.length) {
        const { error } = await this.db.from('menus_pantry_items').insert(missing.map(i => this.toRow(i)));
        if (error) return;
        this.items.push(...missing);
      }
      localStorage.removeItem(this.localKey);
    } catch { /* ignore */ }
  }

  private subscribe() {
    if (this.channel) return;
    this.channel = this.db
      .channel(`pantry-${this.ownerId}`)
      .on('postgres_changes',
        {
          event: '*', schema: 'public', table: 'menus_pantry_items',
          filter: `list_owner=eq.${this.ownerId}`,
        },
        () => this.scheduleReload())
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'menus_pantry_items' },
        payload => {
          const id = (payload.old as any)?.id;
          if (this.items.some(i => i.id === id)) {
            this.items = this.items.filter(i => i.id !== id);
            this.emit();
          }
        })
      .subscribe();
  }

  private scheduleReload() {
    clearTimeout(this.reloadTimer);
    this.reloadTimer = setTimeout(() => this.load().catch(() => {}), 300);
  }

  // ───────── Items ─────────
  /** Adds items; an item already at home gets the new quantity / expiry instead of a duplicate. */
  async add(newItems: NewPantryItem[]): Promise<number> {
    const inserts: PantryItem[] = [];
    const updates: PantryItem[] = [];
    for (const n of newItems) {
      const name = capitalize(n.name);
      if (!name) continue;
      const existing = [...this.items, ...inserts].find(i => sameItem(i.name, name));
      if (existing) {
        if (n.quantity) existing.quantity = n.quantity;
        if (n.expires_on) existing.expires_on = n.expires_on;
        if (!inserts.includes(existing) && !updates.includes(existing)) updates.push(existing);
        continue;
      }
      inserts.push({
        id: newItemId(),
        name,
        quantity: n.quantity || undefined,
        category: n.category || guessCategory(name),
        expires_on: n.expires_on || null,
        added_by: this.me,
      });
    }
    this.items.push(...inserts);
    this.emit();
    if (this.mode === 'local') { this.saveLocal(); return inserts.length + updates.length; }
    const rows = [...inserts, ...updates].map(i => this.toRow(i));
    if (rows.length) {
      const { error } = await this.db.from('menus_pantry_items').upsert(rows, { onConflict: 'id' });
      if (error) throw error;
    }
    return inserts.length + updates.length;
  }

  async update(item: PantryItem, patch: Partial<PantryItem>) {
    Object.assign(item, patch);
    this.emit();
    if (this.mode === 'local') return this.saveLocal();
    const row = this.toRow(item);
    const { error } = await this.db.from('menus_pantry_items')
      .update({ name: row.name, quantity: row.quantity, category: row.category, expires_on: row.expires_on, updated_at: new Date().toISOString() })
      .eq('id', item.id);
    if (error) throw error;
  }

  async remove(ids: string[]) {
    if (!ids.length) return;
    const set = new Set(ids);
    this.items = this.items.filter(i => !set.has(i.id));
    this.emit();
    if (this.mode === 'local') return this.saveLocal();
    const { error } = await this.db.from('menus_pantry_items').delete().in('id', ids);
    if (error) throw error;
  }

  // ───────── Queries used by the menu and the shopping list ─────────
  /** Is there something at home for this ingredient? */
  has(ingredient: string): boolean {
    return matchPantry([ingredient], this.items).length > 0;
  }

  matchesFor(ingredients: string[] | undefined): PantryItem[] {
    return matchPantry(ingredients, this.items);
  }

  get expiringSoon(): PantryItem[] {
    return this.items
      .filter(isExpiringSoon)
      .sort((a, b) => (a.expires_on || '').localeCompare(b.expires_on || ''));
  }

  // ───────── Helpers ─────────
  private toRow(i: PantryItem) {
    return {
      id: i.id,
      list_owner: this.ownerId || this.me,
      name: i.name,
      quantity: i.quantity ?? null,
      category: i.category,
      expires_on: i.expires_on || null,
      added_by: i.added_by ?? this.me,
    };
  }

  private fromRow(r: any): PantryItem {
    return {
      id: r.id,
      name: r.name,
      quantity: r.quantity ?? undefined,
      category: r.category || 'otros',
      expires_on: r.expires_on ?? null,
      added_by: r.added_by ?? undefined,
      updated_at: r.updated_at,
    };
  }

  private saveLocal() {
    try { localStorage.setItem(this.localKey, JSON.stringify(this.items)); } catch { /* quota */ }
  }

  private emit() {
    this.changes$.next();
  }
}
