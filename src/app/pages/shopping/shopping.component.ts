import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { SupabaseService } from '../../services/supabase.service';
import { ToastService } from '../../components/toast/toast.service';
import { ConfirmModalService } from '../../components/confirm-modal/confirm-modal.service';
import { ShareSheetComponent } from '../../components/share-sheet/share-sheet.component';
import {
  ShoppingItem, ShoppingList, SHOPPING_CATEGORIES, ShoppingCategory,
  guessCategory, getCategory, parseItemText, sameItem, newItemId, capitalize
} from '../../models/shopping.model';

interface CategoryGroup {
  category: ShoppingCategory;
  items: ShoppingItem[];
}

@Component({
  selector: 'app-shopping',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, ShareSheetComponent],
  template: `
    <div class="space-y-4 animate-fade-in pb-4 max-w-2xl mx-auto">
      <!-- Header -->
      <div class="flex items-start justify-between gap-3">
        <div class="min-w-0">
          <h1 class="page-title">
            <span class="material-icons-round text-sky-400">shopping_cart</span>
            Lista de la compra
          </h1>
          <p class="text-slate-400 text-sm mt-1">
            <ng-container *ngIf="list.items.length; else emptyHint">
              {{ pendingCount }} pendiente{{ pendingCount === 1 ? '' : 's' }}<span *ngIf="checkedCount"> · {{ checkedCount }} en el carrito</span>
            </ng-container>
            <ng-template #emptyHint>Apunta lo que necesitas comprar</ng-template>
          </p>
        </div>
        <div class="flex gap-1 flex-shrink-0">
          <button (click)="showShare = true" [disabled]="pendingCount === 0" class="icon-btn" title="Compartir lista" aria-label="Compartir lista">
            <span class="material-icons-round">share</span>
          </button>
          <button (click)="clearAll()" [disabled]="list.items.length === 0" class="icon-btn hover:!text-red-400" title="Vaciar lista" aria-label="Vaciar lista">
            <span class="material-icons-round">delete_sweep</span>
          </button>
        </div>
      </div>

      <div *ngIf="!supabase.shoppingTableSupported" class="text-xs text-amber-300/90 bg-amber-500/10 border border-amber-500/20 rounded-xl px-3 py-2 flex gap-2">
        <span class="material-icons-round text-base">cloud_off</span>
        <span>La lista se está guardando solo en este dispositivo. Para sincronizarla entre dispositivos, aplica la migración de <code>supabase/migrations</code>.</span>
      </div>

      <!-- Add item -->
      <form (ngSubmit)="addFromInput()" class="flex gap-2 sticky top-[3.75rem] sm:top-[4.5rem] z-20">
        <input [(ngModel)]="newItemText" name="newItem" class="input-field flex-1 shadow-lg"
               placeholder="Añadir: leche, 2 kg patatas, detergente…" autocomplete="off" enterkeyhint="done">
        <button type="submit" [disabled]="!newItemText.trim()" class="btn-primary !px-4 flex items-center" aria-label="Añadir">
          <span class="material-icons-round">add</span>
        </button>
      </form>

      <!-- Quick actions -->
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <button (click)="syncFromMenu()" [disabled]="syncing" class="glass-card !rounded-xl p-3 flex items-center gap-3 text-left hover:!translate-y-0">
          <div class="w-10 h-10 rounded-xl bg-violet-500/15 flex items-center justify-center flex-shrink-0">
            <span class="material-icons-round text-violet-300" [class.animate-spin]="syncing">{{ syncing ? 'refresh' : 'playlist_add' }}</span>
          </div>
          <div class="min-w-0">
            <p class="text-sm font-medium text-slate-200">Ingredientes del menú</p>
            <p class="text-xs text-slate-500">Añade lo que necesitan las comidas de esta semana</p>
          </div>
        </button>
        <div class="glass-card !rounded-xl p-3 hover:!translate-y-0 min-w-0">
          <div class="flex items-center justify-between mb-2">
            <p class="text-sm font-medium text-slate-200 flex items-center gap-1.5">
              <span class="material-icons-round text-base text-amber-300">star</span> Básicos
            </p>
            <button (click)="openStaples()" class="text-xs text-sky-400 hover:text-sky-300">Editar</button>
          </div>
          <div class="flex gap-1.5 overflow-x-auto no-scrollbar -mx-1 px-1">
            <button *ngFor="let s of list.staples" (click)="toggleStaple(s)"
                    class="chip" [ngClass]="{ 'chip-active': hasPending(s) }">
              <span class="material-icons-round text-sm">{{ hasPending(s) ? 'check' : 'add' }}</span>{{ s }}
            </button>
            <span *ngIf="list.staples.length === 0" class="text-xs text-slate-500 py-1.5">Añade cosas que compras siempre</span>
          </div>
        </div>
      </div>

      <!-- Pending items grouped by category -->
      <div *ngIf="pendingGroups.length > 0" class="space-y-3">
        <div *ngFor="let g of pendingGroups; trackBy: trackGroup" class="glass-card !rounded-xl overflow-hidden hover:!translate-y-0">
          <p class="section-title px-4 pt-3 pb-1 flex items-center gap-2">
            <span class="text-base normal-case">{{ g.category.emoji }}</span>{{ g.category.label }}
            <span class="text-slate-600 normal-case font-normal">({{ g.items.length }})</span>
          </p>
          <ul>
            <li *ngFor="let item of g.items; trackBy: trackItem" class="flex items-center gap-1 pl-2 pr-1 border-t border-white/[0.03] first:border-t-0">
              <button (click)="toggle(item)" class="flex-1 flex items-center gap-3 py-2.5 px-2 text-left min-w-0" [attr.aria-label]="'Marcar ' + item.name">
                <span class="material-icons-round text-slate-500 text-[22px]">check_box_outline_blank</span>
                <span class="flex-1 min-w-0">
                  <span class="text-[15px] text-slate-100 break-words">{{ item.name }}</span>
                  <span *ngIf="item.quantity" class="ml-1.5 text-xs text-sky-300/80 bg-sky-500/10 px-1.5 py-0.5 rounded">{{ item.quantity }}</span>
                  <span *ngIf="item.for_meals?.length" class="block text-[11px] text-slate-500 truncate">Para: {{ item.for_meals!.join(', ') }}</span>
                </span>
              </button>
              <button (click)="openEdit(item)" class="icon-btn !w-9 !h-9" aria-label="Editar">
                <span class="material-icons-round text-lg">more_vert</span>
              </button>
            </li>
          </ul>
        </div>
      </div>

      <!-- Empty state -->
      <div *ngIf="!loading && list.items.length === 0" class="text-center py-10 px-4">
        <span class="material-icons-round text-5xl text-slate-600">shopping_basket</span>
        <p class="text-slate-300 mt-2 font-medium">Tu lista está vacía</p>
        <p class="text-slate-500 text-sm mt-1">Escribe arriba lo que necesitas, toca un básico o trae los ingredientes del menú.</p>
      </div>

      <div *ngIf="!loading && list.items.length > 0 && pendingCount === 0" class="text-center py-6">
        <span class="material-icons-round text-4xl text-emerald-400">task_alt</span>
        <p class="text-slate-300 mt-1">¡Lo tienes todo!</p>
      </div>

      <!-- Checked items -->
      <div *ngIf="checkedItems.length > 0" class="glass-card !rounded-xl overflow-hidden hover:!translate-y-0 opacity-80">
        <div class="flex items-center justify-between px-4 pt-3 pb-1">
          <p class="section-title flex items-center gap-1.5">
            <span class="material-icons-round text-sm">shopping_cart_checkout</span>
            En el carrito ({{ checkedItems.length }})
          </p>
          <button (click)="clearChecked()" class="text-xs text-red-300/80 hover:text-red-300">Quitar de la lista</button>
        </div>
        <ul>
          <li *ngFor="let item of checkedItems; trackBy: trackItem">
            <button (click)="toggle(item)" class="w-full flex items-center gap-3 py-2 px-4 text-left">
              <span class="material-icons-round text-emerald-400 text-[22px]">check_box</span>
              <span class="text-sm text-slate-500 line-through">{{ item.name }}</span>
              <span *ngIf="item.quantity" class="text-xs text-slate-600">{{ item.quantity }}</span>
            </button>
          </li>
        </ul>
      </div>

      <div *ngIf="loading" class="flex items-center justify-center py-20">
        <span class="material-icons-round text-4xl text-sky-400 animate-spin">refresh</span>
      </div>

      <!-- Edit item sheet -->
      <div *ngIf="editing" class="fixed inset-0 z-[60] flex items-end sm:items-center justify-center sm:p-4 bg-black/60 backdrop-blur-sm" (click)="editing = null">
        <div class="sheet w-full sm:max-w-md animate-slide-up max-h-[90vh] overflow-y-auto" (click)="$event.stopPropagation()">
          <h3 class="text-lg font-semibold text-white mb-4">Editar artículo</h3>
          <div class="space-y-4">
            <div class="grid grid-cols-3 gap-2">
              <div class="col-span-2">
                <label class="block text-sm font-medium text-slate-300 mb-1.5">Nombre</label>
                <input [(ngModel)]="editName" class="input-field">
              </div>
              <div>
                <label class="block text-sm font-medium text-slate-300 mb-1.5">Cantidad</label>
                <input [(ngModel)]="editQty" class="input-field" placeholder="2 kg">
              </div>
            </div>
            <div>
              <label class="block text-sm font-medium text-slate-300 mb-1.5">Sección</label>
              <div class="flex flex-wrap gap-1.5">
                <button *ngFor="let c of categories" (click)="editCategory = c.key" class="chip" [ngClass]="{ 'chip-active': editCategory === c.key }">
                  {{ c.emoji }} {{ c.label }}
                </button>
              </div>
            </div>
            <button (click)="toggleStaple(editName, true)" class="chip">
              <span class="material-icons-round text-sm text-amber-300">{{ isStaple(editName) ? 'star' : 'star_border' }}</span>
              {{ isStaple(editName) ? 'Está en tus básicos' : 'Guardar como básico' }}
            </button>
          </div>
          <div class="flex gap-2 mt-6">
            <button (click)="removeItem(editing)" class="btn-danger flex items-center gap-1">
              <span class="material-icons-round text-lg">delete_outline</span>
            </button>
            <button (click)="editing = null" class="btn-secondary flex-1">Cancelar</button>
            <button (click)="saveEdit()" [disabled]="!editName.trim()" class="btn-primary flex-1">Guardar</button>
          </div>
        </div>
      </div>

      <!-- Staples editor -->
      <div *ngIf="showStaples" class="fixed inset-0 z-[60] flex items-end sm:items-center justify-center sm:p-4 bg-black/60 backdrop-blur-sm" (click)="showStaples = false">
        <div class="sheet w-full sm:max-w-md animate-slide-up max-h-[85vh] flex flex-col" (click)="$event.stopPropagation()">
          <div class="flex items-center justify-between mb-1">
            <h3 class="text-lg font-semibold text-white">Tus básicos</h3>
            <button (click)="showStaples = false" class="icon-btn" aria-label="Cerrar"><span class="material-icons-round">close</span></button>
          </div>
          <p class="text-xs text-slate-400 mb-4">Cosas que compras a menudo. Aparecen como atajos para añadirlas con un toque.</p>
          <form (ngSubmit)="addStaple()" class="flex gap-2 mb-3">
            <input [(ngModel)]="newStaple" name="newStaple" class="input-field flex-1" placeholder="Ej: Patatas de bolsa">
            <button type="submit" [disabled]="!newStaple.trim()" class="btn-primary !px-4" aria-label="Añadir básico"><span class="material-icons-round">add</span></button>
          </form>
          <ul class="overflow-y-auto flex-1 space-y-1">
            <li *ngFor="let s of list.staples; let i = index" class="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-800/40">
              <span class="text-base">{{ getCategory(guessCategory(s)).emoji }}</span>
              <span class="flex-1 text-sm text-slate-200">{{ s }}</span>
              <button (click)="removeStaple(i)" class="icon-btn !w-8 !h-8 hover:!text-red-400" aria-label="Quitar"><span class="material-icons-round text-lg">close</span></button>
            </li>
          </ul>
        </div>
      </div>

      <app-share-sheet *ngIf="showShare"
                       title="Compartir lista de la compra"
                       [subtitle]="pendingCount + ' artículos pendientes'"
                       [text]="shareText"
                       [payload]="sharePayload"
                       successMessage="¡Lista enviada!"
                       (closed)="showShare = false">
      </app-share-sheet>
    </div>
  `
})
export class ShoppingComponent implements OnInit, OnDestroy {
  list: ShoppingList = { items: [], staples: [] };
  loading = true;
  syncing = false;
  newItemText = '';
  showShare = false;
  showStaples = false;
  newStaple = '';

  editing: ShoppingItem | null = null;
  editName = '';
  editQty = '';
  editCategory = 'otros';

  categories = SHOPPING_CATEGORIES;
  getCategory = getCategory;
  guessCategory = guessCategory;

  pendingGroups: CategoryGroup[] = [];
  checkedItems: ShoppingItem[] = [];

  private saveTimer: any = null;

  constructor(
    public supabase: SupabaseService,
    private toast: ToastService,
    private confirm: ConfirmModalService,
    private route: ActivatedRoute,
    private router: Router,
  ) {}

  async ngOnInit() {
    try {
      this.list = await this.supabase.getShoppingList();
    } catch (err) {
      this.toast.error('No se pudo cargar la lista', err);
    } finally {
      this.loading = false;
      this.refreshView();
    }
    if (this.route.snapshot.queryParamMap.get('fromMenu')) {
      this.router.navigate([], { queryParams: {}, replaceUrl: true });
      await this.syncFromMenu();
    }
  }

  ngOnDestroy() {
    // Flush pending changes when leaving the page.
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.persist();
    }
  }

  get pendingCount() { return this.list.items.filter(i => !i.checked).length; }
  get checkedCount() { return this.list.items.filter(i => i.checked).length; }

  // ───────── Items ─────────
  addFromInput() {
    // Allow several items at once: "leche, pan, huevos"
    const parts = this.newItemText.split(/[,;\n]+/).map(p => p.trim()).filter(Boolean);
    let added = 0;
    for (const p of parts) {
      const { name, quantity } = parseItemText(p);
      if (this.addItem(name, quantity)) added++;
    }
    this.newItemText = '';
    if (added === 0 && parts.length > 0) this.toast.info('Ya estaba en la lista');
    this.changed();
  }

  /** Adds an item, or un-checks it if it was already in the cart. Returns false if it was already pending. */
  private addItem(name: string, quantity?: string, source: 'menu' | 'manual' = 'manual', forMeal?: string): boolean {
    const existing = this.list.items.find(i => sameItem(i.name, name));
    if (existing) {
      if (forMeal && !existing.for_meals?.includes(forMeal)) existing.for_meals = [...(existing.for_meals || []), forMeal];
      if (quantity && !existing.quantity) existing.quantity = quantity;
      if (existing.checked) {
        existing.checked = false;
        return true;
      }
      return false;
    }
    this.list.items.push({
      id: newItemId(),
      name: capitalize(name),
      quantity: quantity || undefined,
      category: guessCategory(name),
      checked: false,
      source,
      for_meals: forMeal ? [forMeal] : undefined,
    });
    return true;
  }

  toggle(item: ShoppingItem) {
    item.checked = !item.checked;
    this.changed();
  }

  hasPending(name: string): boolean {
    return this.list.items.some(i => !i.checked && sameItem(i.name, name));
  }

  openEdit(item: ShoppingItem) {
    this.editing = item;
    this.editName = item.name;
    this.editQty = item.quantity || '';
    this.editCategory = item.category;
  }

  saveEdit() {
    if (!this.editing || !this.editName.trim()) return;
    this.editing.name = capitalize(this.editName);
    this.editing.quantity = this.editQty.trim() || undefined;
    this.editing.category = this.editCategory;
    this.editing = null;
    this.changed();
  }

  removeItem(item: ShoppingItem) {
    this.list.items = this.list.items.filter(i => i.id !== item.id);
    this.editing = null;
    this.changed();
  }

  clearChecked() {
    this.list.items = this.list.items.filter(i => !i.checked);
    this.changed();
  }

  async clearAll() {
    const ok = await this.confirm.confirm({
      title: 'Vaciar lista',
      message: '¿Borrar todos los artículos de la lista? Tus básicos se mantienen.',
      confirmText: 'Vaciar',
      danger: true,
    });
    if (!ok) return;
    this.list.items = [];
    this.changed();
  }

  // ───────── From the weekly menu ─────────
  async syncFromMenu() {
    this.syncing = true;
    try {
      const [menu, meals] = await Promise.all([this.supabase.getWeeklyMenu(), this.supabase.getMeals()]);
      if (!this.supabase.ingredientsSupported) {
        this.toast.info('Para usar ingredientes hay que aplicar la migración de la base de datos (ver README).');
        return;
      }
      if (!menu?.days?.length) {
        this.toast.info('Aún no tienes un menú. Genera uno en la pestaña Menú.');
        return;
      }
      const byId = new Map(meals.map(m => [m.id, m]));
      // Replace the previous menu-derived items that are still pending, so the button is safe to press again.
      this.list.items = this.list.items.filter(i => i.source !== 'menu' || i.checked);

      let added = 0;
      let mealsWithoutIngredients = 0;
      for (const day of menu.days) {
        for (const entry of day.meals) {
          const meal = entry.meal_id ? byId.get(entry.meal_id) : undefined;
          if (!meal) continue;
          if (!meal.ingredients?.length) { mealsWithoutIngredients++; continue; }
          for (const ing of meal.ingredients) {
            const { name, quantity } = parseItemText(ing);
            if (this.addItem(name, quantity, 'menu', meal.name)) added++;
          }
        }
      }
      this.changed();
      if (added > 0) {
        this.toast.success(`Añadidos ${added} ingrediente${added === 1 ? '' : 's'} del menú`);
      } else if (mealsWithoutIngredients > 0) {
        this.toast.info('Tus comidas aún no tienen ingredientes. Añádelos desde Comidas → editar.');
      } else {
        this.toast.info('Ya tienes en la lista todo lo del menú');
      }
    } catch (err) {
      this.toast.error('No se pudo leer el menú', err);
    } finally {
      this.syncing = false;
    }
  }

  // ───────── Staples ─────────
  isStaple(name: string): boolean {
    return this.list.staples.some(s => sameItem(s, name));
  }

  /** Chip tap adds/removes the item. From the edit sheet (`asStaple`) it toggles the staple itself. */
  toggleStaple(name: string, asStaple = false) {
    if (!name.trim()) return;
    if (asStaple) {
      if (this.isStaple(name)) this.list.staples = this.list.staples.filter(s => !sameItem(s, name));
      else this.list.staples.push(capitalize(name));
    } else if (this.hasPending(name)) {
      this.list.items = this.list.items.filter(i => i.checked || !sameItem(i.name, name));
    } else {
      this.addItem(name);
    }
    this.changed();
  }

  openStaples() {
    this.newStaple = '';
    this.showStaples = true;
  }

  addStaple() {
    const name = capitalize(this.newStaple);
    if (!name || this.isStaple(name)) { this.newStaple = ''; return; }
    this.list.staples.push(name);
    this.newStaple = '';
    this.changed();
  }

  removeStaple(index: number) {
    this.list.staples.splice(index, 1);
    this.changed();
  }

  // ───────── Sharing ─────────
  get shareText(): string {
    let text = '🛒 Lista de la compra\n';
    for (const g of this.pendingGroups) {
      text += `\n${g.category.emoji} ${g.category.label}\n`;
      for (const i of g.items) text += `☐ ${i.name}${i.quantity ? ' (' + i.quantity + ')' : ''}\n`;
    }
    return text;
  }

  get sharePayload() {
    return {
      type: 'shopping_list',
      items: this.list.items.filter(i => !i.checked).map(({ name, quantity, category }) => ({ name, quantity, category })),
    };
  }

  // ───────── Internals ─────────
  trackGroup = (_: number, g: CategoryGroup) => g.category.key;
  trackItem = (_: number, i: ShoppingItem) => i.id;

  private refreshView() {
    const pending = this.list.items.filter(i => !i.checked);
    this.pendingGroups = SHOPPING_CATEGORIES
      .map(category => ({
        category,
        items: pending.filter(i => getCategory(i.category).key === category.key)
          .sort((a, b) => a.name.localeCompare(b.name)),
      }))
      .filter(g => g.items.length > 0);
    this.checkedItems = this.list.items.filter(i => i.checked);
  }

  /** Update the view now and save shortly after (debounced, so ticking several items is a single write). */
  private changed() {
    this.refreshView();
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.persist(), 700);
  }

  private async persist() {
    this.saveTimer = null;
    try {
      await this.supabase.saveShoppingList(this.list);
    } catch (err) {
      this.toast.error('No se pudo guardar la lista', err);
    }
  }
}
