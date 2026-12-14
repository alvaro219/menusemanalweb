import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SupabaseService } from '../../services/supabase.service';
import { ConfirmModalService } from '../../components/confirm-modal/confirm-modal.service';
import { ToastService } from '../../components/toast/toast.service';
import { FriendRequest, UserProfile, SharedMenu, Meal, SharedKind } from '../../models/meal.model';
import { ShoppingItem, guessCategory, newItemId, sameItem } from '../../models/shopping.model';

@Component({
  selector: 'app-friends',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="space-y-4 animate-fade-in pb-4 max-w-2xl mx-auto">
      <div>
        <h1 class="page-title">
          <span class="material-icons-round text-sky-400">people</span>
          Amigos
        </h1>
        <p class="text-slate-400 text-sm mt-1">Comparte menús y listas con tu pareja, familia o amigos</p>
      </div>

      <!-- Search -->
      <div class="glass-card p-3 !rounded-xl hover:!translate-y-0">
        <form (ngSubmit)="search()" class="flex gap-2">
          <div class="relative flex-1">
            <span class="material-icons-round absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 text-xl">person_search</span>
            <input [(ngModel)]="query" name="q" placeholder="Busca por nombre de usuario…" class="input-field !pl-10" autocomplete="off">
          </div>
          <button type="submit" [disabled]="query.trim().length < 2 || searching" class="btn-primary !px-4 flex items-center" aria-label="Buscar">
            <span class="material-icons-round" [class.animate-spin]="searching">{{ searching ? 'refresh' : 'search' }}</span>
          </button>
        </form>
        <div *ngIf="results" class="mt-2 space-y-1">
          <div *ngFor="let u of results" class="flex items-center gap-3 p-2 rounded-xl hover:bg-white/5">
            <div class="avatar w-9 h-9 text-sm">{{ initial(u.display_name || u.email) }}</div>
            <div class="flex-1 min-w-0">
              <p class="text-sm text-slate-200 truncate">{{ u.display_name }}</p>
              <p class="text-xs text-slate-500 truncate">&#64;{{ u.email }}</p>
            </div>
            <span *ngIf="isFriend(u.id)" class="text-xs text-emerald-400">Ya es tu amigo</span>
            <span *ngIf="!isFriend(u.id) && hasSentTo(u.id)" class="text-xs text-amber-400">Pendiente</span>
            <button *ngIf="!isFriend(u.id) && !hasSentTo(u.id)" (click)="sendRequest(u)" class="btn-secondary !py-1.5 text-sm flex items-center gap-1">
              <span class="material-icons-round text-base">person_add</span> Añadir
            </button>
          </div>
          <p *ngIf="results.length === 0" class="text-sm text-slate-500 text-center py-3">No se encontró a nadie con ese nombre</p>
        </div>
      </div>

      <!-- Tabs -->
      <div class="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-800/40">
        <button *ngFor="let t of tabs" (click)="activeTab = t.key"
                [ngClass]="activeTab === t.key ? 'bg-sky-500/20 text-sky-300' : 'text-slate-400 hover:text-slate-300'"
                class="relative py-2 px-1 rounded-lg text-xs sm:text-sm font-medium transition-all flex items-center justify-center gap-1.5 min-w-0">
          <span class="material-icons-round text-base">{{ t.icon }}</span>
          <span class="truncate">{{ t.label }}</span>
          <span *ngIf="badge(t.key) > 0" class="min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">{{ badge(t.key) }}</span>
        </button>
      </div>

      <!-- Friends -->
      <div *ngIf="activeTab === 'friends'" class="grid gap-2">
        <div *ngFor="let friend of friends" class="glass-card p-3 flex items-center gap-3 !rounded-xl hover:!translate-y-0">
          <div class="avatar w-11 h-11 text-base">{{ initial(friend.display_name || friend.email) }}</div>
          <div class="flex-1 min-w-0">
            <p class="text-sm font-medium text-slate-100 truncate">{{ friend.display_name || 'Sin nombre' }}</p>
            <p class="text-xs text-slate-500 truncate">&#64;{{ friend.email }}</p>
          </div>
          <button (click)="removeFriend(friend)" class="icon-btn hover:!text-red-400" title="Eliminar amigo" aria-label="Eliminar amigo">
            <span class="material-icons-round text-xl">person_remove</span>
          </button>
        </div>
        <div *ngIf="friends.length === 0 && !loading" class="text-center py-10">
          <span class="material-icons-round text-5xl text-slate-600">group_add</span>
          <p class="text-slate-400 mt-2">Aún no tienes amigos</p>
          <p class="text-slate-500 text-sm">Búscalos arriba por su nombre de usuario</p>
        </div>
      </div>

      <!-- Requests -->
      <div *ngIf="activeTab === 'requests'" class="space-y-4">
        <div *ngIf="pendingRequests.length > 0" class="space-y-2">
          <h3 class="section-title">Recibidas</h3>
          <div *ngFor="let req of pendingRequests" class="glass-card p-3 flex items-center gap-3 !rounded-xl hover:!translate-y-0">
            <div class="avatar w-10 h-10 text-sm">{{ initial(req.sender_name || req.sender_email) }}</div>
            <div class="flex-1 min-w-0">
              <p class="text-sm font-medium text-slate-100 truncate">{{ req.sender_name || 'Sin nombre' }}</p>
              <p class="text-xs text-slate-500 truncate">&#64;{{ req.sender_email }}</p>
            </div>
            <button (click)="respondRequest(req, 'accepted')" class="icon-btn !bg-emerald-500/15 !text-emerald-400" aria-label="Aceptar">
              <span class="material-icons-round">check</span>
            </button>
            <button (click)="respondRequest(req, 'rejected')" class="icon-btn !bg-red-500/10 !text-red-400" aria-label="Rechazar">
              <span class="material-icons-round">close</span>
            </button>
          </div>
        </div>

        <div *ngIf="sentRequests.length > 0" class="space-y-2">
          <h3 class="section-title">Enviadas</h3>
          <div *ngFor="let req of sentRequests" class="glass-card p-3 flex items-center gap-3 !rounded-xl hover:!translate-y-0">
            <div class="avatar w-10 h-10 text-sm opacity-70">{{ initial(req.receiver_name || req.receiver_email) }}</div>
            <div class="flex-1 min-w-0">
              <p class="text-sm font-medium text-slate-100 truncate">{{ req.receiver_name || 'Sin nombre' }}</p>
              <p class="text-xs" [ngClass]="req.status === 'pending' ? 'text-amber-400' : 'text-red-400'">
                {{ req.status === 'pending' ? 'Esperando respuesta' : 'Rechazada' }}
              </p>
            </div>
            <button (click)="cancelRequest(req)" class="icon-btn hover:!text-red-400" title="Cancelar solicitud" aria-label="Cancelar solicitud">
              <span class="material-icons-round">close</span>
            </button>
          </div>
        </div>

        <p *ngIf="pendingRequests.length === 0 && sentRequests.length === 0 && !loading" class="text-center text-slate-500 py-10">
          No hay solicitudes
        </p>
      </div>

      <!-- Received content -->
      <div *ngIf="activeTab === 'shared'" class="grid gap-3">
        <div *ngFor="let sm of sharedMenus" class="glass-card p-3 sm:p-4 !rounded-xl hover:!translate-y-0">
          <div class="flex items-center gap-3 mb-3">
            <div class="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0" [ngClass]="kindStyle(sm).bg">
              <span class="material-icons-round" [ngClass]="kindStyle(sm).text">{{ kindStyle(sm).icon }}</span>
            </div>
            <div class="flex-1 min-w-0">
              <p class="text-sm font-medium text-slate-100 truncate">{{ kindStyle(sm).label }} de {{ sm.owner_name || 'un amigo' }}</p>
              <p class="text-xs text-slate-500">{{ sm.shared_at | date:'d MMM, HH:mm' }}</p>
            </div>
            <button (click)="deleteShared(sm)" class="icon-btn hover:!text-red-400" title="Borrar" aria-label="Borrar">
              <span class="material-icons-round text-xl">delete_outline</span>
            </button>
          </div>

          <!-- Menu preview -->
          <div *ngIf="kind(sm) === 'menu'" class="grid grid-cols-1 sm:grid-cols-2 gap-1.5 mb-3">
            <div *ngFor="let day of sm.menu_data.days" class="p-2 rounded-lg bg-slate-800/30">
              <p class="text-xs font-medium text-sky-300 mb-0.5">{{ day.day }}</p>
              <p *ngFor="let entry of day.meals" class="text-xs text-slate-400 truncate">· {{ entry.meal_name }}</p>
            </div>
          </div>

          <!-- Meals library preview -->
          <div *ngIf="kind(sm) === 'meals_library'" class="flex flex-wrap gap-1 mb-3">
            <span *ngFor="let meal of (sm.menu_data.meals || []).slice(0, 10)" class="text-[11px] bg-slate-800/50 text-slate-300 px-2 py-0.5 rounded-full">{{ meal.name }}</span>
            <span *ngIf="(sm.menu_data.meals?.length || 0) > 10" class="text-[11px] text-slate-500 px-1">+{{ sm.menu_data.meals.length - 10 }} más</span>
          </div>

          <!-- Shopping list preview -->
          <div *ngIf="kind(sm) === 'shopping_list'" class="flex flex-wrap gap-1 mb-3">
            <span *ngFor="let it of (sm.menu_data.items || []).slice(0, 12)" class="text-[11px] bg-slate-800/50 text-slate-300 px-2 py-0.5 rounded-full">
              {{ it.name }}<span *ngIf="it.quantity" class="text-slate-500"> · {{ it.quantity }}</span>
            </span>
            <span *ngIf="(sm.menu_data.items?.length || 0) > 12" class="text-[11px] text-slate-500 px-1">+{{ sm.menu_data.items.length - 12 }} más</span>
          </div>

          <button (click)="importShared(sm)" [disabled]="importing === sm.id" class="btn-secondary w-full flex items-center justify-center gap-2 text-sm">
            <span class="material-icons-round text-lg" [class.animate-spin]="importing === sm.id">{{ importing === sm.id ? 'refresh' : 'download' }}</span>
            {{ kindStyle(sm).action }}
          </button>
        </div>

        <div *ngIf="sharedMenus.length === 0 && !loading" class="text-center py-10">
          <span class="material-icons-round text-5xl text-slate-600">inbox</span>
          <p class="text-slate-400 mt-2">No has recibido nada todavía</p>
          <p class="text-slate-500 text-sm">Aquí aparecerán los menús, comidas y listas que te envíen</p>
        </div>
      </div>

      <div *ngIf="loading" class="flex items-center justify-center py-20">
        <span class="material-icons-round text-4xl text-sky-400 animate-spin">refresh</span>
      </div>
    </div>
  `
})
export class FriendsComponent implements OnInit {
  friends: UserProfile[] = [];
  allRequests: FriendRequest[] = [];
  sharedMenus: SharedMenu[] = [];
  loading = true;
  activeTab: 'friends' | 'requests' | 'shared' = 'friends';
  tabs = [
    { key: 'friends' as const, icon: 'group', label: 'Amigos' },
    { key: 'requests' as const, icon: 'mail', label: 'Solicitudes' },
    { key: 'shared' as const, icon: 'inbox', label: 'Recibido' },
  ];

  query = '';
  searching = false;
  results: UserProfile[] | null = null;
  importing: string | null = null;

  constructor(
    private supabase: SupabaseService,
    private confirmService: ConfirmModalService,
    private toast: ToastService,
  ) {}

  get myId() { return this.supabase.currentUser?.id; }

  get pendingRequests(): FriendRequest[] {
    return this.allRequests.filter(r => r.status === 'pending' && r.receiver_id === this.myId);
  }

  get sentRequests(): FriendRequest[] {
    return this.allRequests.filter(r => r.sender_id === this.myId && r.status !== 'accepted');
  }

  badge(tab: string): number {
    if (tab === 'requests') return this.pendingRequests.length;
    if (tab === 'shared') return this.sharedMenus.length;
    return 0;
  }

  initial(name?: string): string {
    return (name || '?').charAt(0).toUpperCase();
  }

  async ngOnInit() {
    await this.loadData();
    if (this.pendingRequests.length > 0) this.activeTab = 'requests';
    else if (this.sharedMenus.length > 0 && this.friends.length > 0) this.activeTab = 'shared';
  }

  async loadData() {
    this.loading = true;
    const [friends, requests, shared] = await Promise.allSettled([
      this.supabase.getFriends(),
      this.supabase.getFriendRequests(),
      this.supabase.getSharedMenus()
    ]);
    this.friends = friends.status === 'fulfilled' ? friends.value : [];
    this.allRequests = requests.status === 'fulfilled' ? requests.value : [];
    this.sharedMenus = shared.status === 'fulfilled' ? shared.value : [];
    if ([friends, requests, shared].some(r => r.status === 'rejected')) {
      this.toast.error('No se pudo cargar todo. Revisa tu conexión.',
        [friends, requests, shared].filter(r => r.status === 'rejected'));
    }
    this.loading = false;
  }

  // ───────── Requests ─────────
  isFriend(id: string) { return this.friends.some(f => f.id === id); }
  hasSentTo(id: string) { return this.allRequests.some(r => r.sender_id === this.myId && r.receiver_id === id && r.status === 'pending'); }

  async search() {
    const q = this.query.trim();
    if (q.length < 2) return;
    this.searching = true;
    try {
      this.results = await this.supabase.searchUsers(q);
    } catch (err) {
      this.toast.error('Error al buscar', err);
    } finally {
      this.searching = false;
    }
  }

  async sendRequest(user: UserProfile) {
    try {
      const result = await this.supabase.sendFriendRequest(user.id);
      this.toast.success(result === 'accepted' ? `¡Ahora eres amigo de ${user.display_name}!` : 'Solicitud enviada');
      await this.loadData();
    } catch (err: any) {
      this.toast.error(err?.message || 'No se pudo enviar la solicitud', err);
    }
  }

  async respondRequest(req: FriendRequest, status: 'accepted' | 'rejected') {
    try {
      await this.supabase.respondToFriendRequest(req.id!, status);
      if (status === 'accepted') this.toast.success(`¡Ahora eres amigo de ${req.sender_name || 'tu amigo'}!`);
      await this.loadData();
    } catch (err) {
      this.toast.error('No se pudo responder a la solicitud', err);
    }
  }

  async cancelRequest(req: FriendRequest) {
    try {
      await this.supabase.cancelFriendRequest(req.id!);
      this.allRequests = this.allRequests.filter(r => r.id !== req.id);
    } catch (err) {
      this.toast.error('No se pudo cancelar la solicitud', err);
    }
  }

  async removeFriend(friend: UserProfile) {
    const ok = await this.confirmService.confirm({
      title: 'Eliminar amigo',
      message: `¿Eliminar a "${friend.display_name || friend.email}" de tus amigos?`,
      confirmText: 'Eliminar',
      danger: true
    });
    if (!ok) return;
    try {
      await this.supabase.removeFriend(friend.id);
      await this.loadData();
    } catch (err) {
      this.toast.error('No se pudo eliminar', err);
    }
  }

  // ───────── Received content ─────────
  kind(sm: SharedMenu): SharedKind {
    const t = sm.menu_data?.type;
    if (t === 'meals_library' || t === 'shopping_list') return t;
    return 'menu'; // old shares had no type
  }

  kindStyle(sm: SharedMenu) {
    switch (this.kind(sm)) {
      case 'meals_library':
        return { label: 'Comidas', icon: 'lunch_dining', bg: 'bg-amber-500/15', text: 'text-amber-300', action: 'Añadir a mis comidas' };
      case 'shopping_list':
        return { label: 'Lista de la compra', icon: 'shopping_cart', bg: 'bg-emerald-500/15', text: 'text-emerald-300', action: 'Añadir a mi lista' };
      default:
        return { label: 'Menú', icon: 'calendar_month', bg: 'bg-violet-500/15', text: 'text-violet-300', action: 'Usar como mi menú' };
    }
  }

  async importShared(sm: SharedMenu) {
    const k = this.kind(sm);
    const from = sm.owner_name || 'tu amigo';
    if (k === 'menu') {
      const ok = await this.confirmService.confirm({
        title: 'Usar este menú',
        message: `Se sustituirá tu menú actual por el de ${from}.`,
        confirmText: 'Usar menú'
      });
      if (!ok) return;
    }

    this.importing = sm.id!;
    try {
      if (k === 'menu') {
        await this.supabase.saveWeeklyMenu({ days: sm.menu_data.days });
        this.toast.success('¡Menú importado! Míralo en la pestaña Menú');
      } else if (k === 'meals_library') {
        await this.importMeals(sm.menu_data.meals || []);
      } else {
        await this.importShoppingItems(sm.menu_data.items || []);
      }
    } catch (err) {
      this.toast.error('No se pudo importar', err);
    } finally {
      this.importing = null;
    }
  }

  private async importMeals(meals: Meal[]) {
    const existing = await this.supabase.getMeals();
    const names = new Set(existing.map(m => m.name.trim().toLowerCase()));
    const toAdd = meals
      .filter(m => m?.name && !names.has(m.name.trim().toLowerCase()))
      .map(m => ({
        name: m.name.trim(),
        type: m.type,
        meal_time: m.meal_time,
        ingredients: m.ingredients || [],
        is_favorite: false,
        is_hidden: false,
      }));
    const added = await this.supabase.addMeals(toAdd);
    const skipped = meals.length - added;
    this.toast.success(`${added} comida${added === 1 ? '' : 's'} añadida${added === 1 ? '' : 's'}` +
      (skipped > 0 ? ` (${skipped} ya las tenías)` : ''));
  }

  private async importShoppingItems(items: { name: string; quantity?: string; category?: string }[]) {
    const list = await this.supabase.getShoppingList();
    let added = 0;
    for (const it of items) {
      if (!it?.name) continue;
      const existing = list.items.find(i => sameItem(i.name, it.name));
      if (existing) {
        if (existing.checked) { existing.checked = false; added++; }
        continue;
      }
      const item: ShoppingItem = {
        id: newItemId(),
        name: it.name,
        quantity: it.quantity,
        category: it.category || guessCategory(it.name),
        checked: false,
        source: 'manual',
      };
      list.items.push(item);
      added++;
    }
    await this.supabase.saveShoppingList(list);
    this.toast.success(added > 0 ? `${added} artículo${added === 1 ? '' : 's'} añadido${added === 1 ? '' : 's'} a tu lista` : 'Ya tenías todo en tu lista');
  }

  async deleteShared(sm: SharedMenu) {
    try {
      await this.supabase.deleteSharedMenu(sm.id!);
      this.sharedMenus = this.sharedMenus.filter(s => s.id !== sm.id);
    } catch (err) {
      this.toast.error('No se pudo borrar', err);
    }
  }
}
