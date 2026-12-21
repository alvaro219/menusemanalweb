import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { PantryService } from '../../services/pantry.service';
import { ShoppingService } from '../../services/shopping.service';
import { ToastService } from '../../components/toast/toast.service';
import { ConfirmModalService } from '../../components/confirm-modal/confirm-modal.service';
import { ShoppingTabsComponent } from '../../components/shopping-tabs/shopping-tabs.component';
import { PantryItem, expiryLabel, daysUntil, isExpiringSoon } from '../../models/pantry.model';
import { SHOPPING_CATEGORIES, ShoppingCategory, getCategory, parseItemText, capitalize } from '../../models/shopping.model';

interface Group {
  category: ShoppingCategory;
  items: PantryItem[];
}

@Component({
  selector: 'app-pantry',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, ShoppingTabsComponent],
  template: `
    <div class="space-y-4 animate-fade-in pb-4 max-w-2xl mx-auto">
      <app-shopping-tabs></app-shopping-tabs>

      <div class="flex items-start justify-between gap-3">
        <div class="min-w-0">
          <h1 class="page-title">
            <span class="material-icons-round text-sky-400">kitchen</span>
            En casa
          </h1>
          <p class="text-slate-400 text-sm mt-1">
            {{ pantry.items.length ? pantry.items.length + ' cosas en tu despensa y nevera' : 'Lo que te queda en casa' }}
          </p>
        </div>
      </div>

      <div *ngIf="pantry.mode === 'local'" class="text-xs text-amber-300/90 bg-amber-500/10 border border-amber-500/20 rounded-xl px-3 py-2 flex gap-2">
        <span class="material-icons-round text-base">cloud_off</span>
        <span>El inventario se guarda solo en este dispositivo. Para sincronizarlo y compartirlo, aplica <code>supabase/migrations/20261221_pantry.sql</code>.</span>
      </div>

      <!-- Add -->
      <form (ngSubmit)="addFromInput()" class="flex gap-2 sticky top-[3.75rem] sm:top-[4.5rem] z-20">
        <input [(ngModel)]="newText" name="newText" class="input-field flex-1 shadow-lg"
               placeholder="Añadir: 6 huevos, arroz, 1 kg pollo…" autocomplete="off" enterkeyhint="done">
        <button type="submit" [disabled]="!newText.trim()" class="btn-primary !px-4 flex items-center" aria-label="Añadir">
          <span class="material-icons-round">add</span>
        </button>
      </form>

      <!-- Expiring soon -->
      <div *ngIf="expiring.length" class="rounded-xl p-3 bg-amber-500/10 border border-amber-500/25">
        <p class="text-sm font-medium text-amber-200 flex items-center gap-1.5 mb-2">
          <span class="material-icons-round text-base">schedule</span> Caduca pronto
        </p>
        <div class="flex flex-wrap gap-1.5">
          <button *ngFor="let it of expiring" (click)="openEdit(it)" class="chip !border-amber-500/30 !text-amber-100">
            {{ it.name }} · <span [ngClass]="(days(it) ?? 1) < 0 ? 'text-red-300' : 'text-amber-300'">{{ expiry(it) }}</span>
          </button>
        </div>
        <a routerLink="/menu" class="text-xs text-amber-300 hover:text-amber-200 inline-flex items-center gap-1 mt-2">
          <span class="material-icons-round text-sm">auto_awesome</span> El menú los tendrá en cuenta al generar
        </a>
      </div>

      <!-- Search -->
      <div *ngIf="pantry.items.length > 8" class="relative">
        <span class="material-icons-round absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 text-xl">search</span>
        <input [(ngModel)]="search" (ngModelChange)="refresh()" placeholder="Buscar en casa…" class="input-field !pl-10">
      </div>

      <!-- Groups -->
      <div *ngFor="let g of groups; trackBy: trackGroup" class="glass-card !rounded-xl overflow-hidden hover:!translate-y-0">
        <p class="section-title px-4 pt-3 pb-1 flex items-center gap-2">
          <span class="text-base normal-case">{{ g.category.emoji }}</span>{{ g.category.label }}
          <span class="text-slate-600 normal-case font-normal">({{ g.items.length }})</span>
        </p>
        <ul>
          <li *ngFor="let it of g.items; trackBy: trackItem" class="flex items-center gap-1 pl-4 pr-1 border-t border-white/[0.03] first:border-t-0">
            <button (click)="openEdit(it)" class="flex-1 py-2.5 text-left min-w-0">
              <span class="text-[15px] text-slate-100 break-words">{{ it.name }}</span>
              <span *ngIf="it.quantity" class="ml-1.5 text-xs text-sky-300/80 bg-sky-500/10 px-1.5 py-0.5 rounded">{{ it.quantity }}</span>
              <span *ngIf="it.expires_on" class="block text-[11px]" [ngClass]="soon(it) ? ((days(it) ?? 1) < 0 ? 'text-red-300' : 'text-amber-300') : 'text-slate-500'">
                {{ expiry(it) }}
              </span>
            </button>
            <button (click)="finished(it)" class="icon-btn !w-auto px-2 gap-1 text-xs hover:!text-sky-300" title="Se ha acabado: pasar a la lista de la compra">
              <span class="material-icons-round text-lg">remove_shopping_cart</span>
              <span class="hidden sm:inline">Se acabó</span>
            </button>
          </li>
        </ul>
      </div>

      <!-- Empty -->
      <div *ngIf="pantry.loaded && pantry.items.length === 0" class="text-center py-10 px-4">
        <span class="material-icons-round text-5xl text-slate-600">kitchen</span>
        <p class="text-slate-300 mt-2 font-medium">Aún no has apuntado nada</p>
        <p class="text-slate-500 text-sm mt-1">
          Apunta lo que te queda en casa, o pasa aquí lo comprado desde la lista (botón «Guardar en casa» del carrito).
          El menú dará prioridad a las comidas que lo aprovechan.
        </p>
      </div>
      <p *ngIf="pantry.items.length && !groups.length" class="text-center text-slate-500 py-6 text-sm">Nada coincide con «{{ search }}»</p>

      <div *ngIf="!pantry.loaded" class="flex items-center justify-center py-20">
        <span class="material-icons-round text-4xl text-sky-400 animate-spin">refresh</span>
      </div>

      <!-- Edit sheet -->
      <div *ngIf="editing" class="fixed inset-0 z-[60] flex items-end sm:items-center justify-center sm:p-4 bg-black/60 backdrop-blur-sm" (click)="editing = null">
        <div class="sheet w-full sm:max-w-md animate-slide-up max-h-[90vh] overflow-y-auto" (click)="$event.stopPropagation()">
          <h3 class="text-lg font-semibold text-white mb-4">{{ editing.name }}</h3>
          <div class="space-y-4">
            <div class="grid grid-cols-3 gap-2">
              <div class="col-span-2">
                <label class="block text-sm font-medium text-slate-300 mb-1.5">Nombre</label>
                <input [(ngModel)]="editName" class="input-field">
              </div>
              <div>
                <label class="block text-sm font-medium text-slate-300 mb-1.5">Cantidad</label>
                <input [(ngModel)]="editQty" class="input-field" placeholder="½ bote">
              </div>
            </div>
            <div>
              <label class="block text-sm font-medium text-slate-300 mb-1.5">Caduca <span class="text-slate-500 font-normal">(opcional)</span></label>
              <div class="flex gap-2">
                <input type="date" [(ngModel)]="editExpires" class="input-field flex-1">
                <button *ngIf="editExpires" (click)="editExpires = ''" class="btn-secondary !px-3" aria-label="Quitar fecha">
                  <span class="material-icons-round">close</span>
                </button>
              </div>
              <div class="flex flex-wrap gap-1.5 mt-2">
                <button *ngFor="let q of quickDates" (click)="editExpires = inDays(q.days)" class="chip">{{ q.label }}</button>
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
          </div>
          <div class="grid grid-cols-2 gap-2 mt-6">
            <button (click)="finished(editing)" class="btn-secondary flex items-center justify-center gap-1.5 text-sm">
              <span class="material-icons-round text-lg">remove_shopping_cart</span> Se acabó
            </button>
            <button (click)="remove(editing)" class="btn-danger flex items-center justify-center gap-1.5 text-sm">
              <span class="material-icons-round text-lg">delete_outline</span> Quitar
            </button>
            <button (click)="editing = null" class="btn-secondary">Cancelar</button>
            <button (click)="saveEdit()" [disabled]="!editName.trim()" class="btn-primary">Guardar</button>
          </div>
        </div>
      </div>
    </div>
  `
})
export class PantryComponent implements OnInit, OnDestroy {
  newText = '';
  search = '';
  groups: Group[] = [];
  expiring: PantryItem[] = [];
  categories = SHOPPING_CATEGORIES;

  editing: PantryItem | null = null;
  editName = '';
  editQty = '';
  editExpires = '';
  editCategory = 'otros';
  quickDates = [
    { label: 'Hoy', days: 0 },
    { label: 'Mañana', days: 1 },
    { label: '3 días', days: 3 },
    { label: '1 semana', days: 7 },
    { label: '1 mes', days: 30 },
  ];

  expiry = expiryLabel;
  days = (i: PantryItem) => daysUntil(i.expires_on);
  soon = isExpiringSoon;

  private sub?: Subscription;

  constructor(
    public pantry: PantryService,
    private shop: ShoppingService,
    private toast: ToastService,
    private confirm: ConfirmModalService,
  ) {}

  async ngOnInit() {
    this.sub = this.pantry.changes$.subscribe(() => this.refresh());
    this.refresh();
    try {
      await this.pantry.start();
    } catch (err) {
      this.toast.error('No se pudo cargar el inventario', err);
    }
  }

  ngOnDestroy() {
    this.sub?.unsubscribe();
    this.pantry.stop();
  }

  private async run(task: () => Promise<unknown>, errorMsg = 'No se pudo guardar el cambio') {
    try {
      await task();
    } catch (err) {
      this.toast.error(errorMsg, err);
      this.pantry.load().catch(() => {});
    }
  }

  addFromInput() {
    const parts = this.newText.split(/[,;\n]+/).map(p => p.trim()).filter(Boolean);
    this.newText = '';
    this.run(() => this.pantry.add(parts.map(p => parseItemText(p))));
  }

  openEdit(item: PantryItem) {
    this.editing = item;
    this.editName = item.name;
    this.editQty = item.quantity || '';
    this.editExpires = item.expires_on || '';
    this.editCategory = item.category;
  }

  saveEdit() {
    const item = this.editing;
    if (!item) return;
    this.editing = null;
    this.run(() => this.pantry.update(item, {
      name: capitalize(this.editName),
      quantity: this.editQty.trim() || undefined,
      expires_on: this.editExpires || null,
      category: this.editCategory,
    }));
  }

  remove(item: PantryItem) {
    this.editing = null;
    this.run(() => this.pantry.remove([item.id]));
  }

  /** Ran out: take it off the inventory and put it on the shopping list. */
  finished(item: PantryItem) {
    this.editing = null;
    this.run(async () => {
      await this.pantry.remove([item.id]);
      if (!this.shop.loaded) await this.shop.load();
      await this.shop.add([{ name: item.name, category: item.category }]);
      this.toast.success(`${item.name} añadido a la lista de la compra`);
    });
  }

  inDays(n: number): string {
    const d = new Date();
    d.setDate(d.getDate() + n);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  trackGroup = (_: number, g: Group) => g.category.key;
  trackItem = (_: number, i: PantryItem) => i.id;

  refresh() {
    const q = this.search.trim().toLowerCase();
    const items = q ? this.pantry.items.filter(i => i.name.toLowerCase().includes(q)) : this.pantry.items;
    this.groups = SHOPPING_CATEGORIES
      .map(category => ({
        category,
        items: items.filter(i => getCategory(i.category).key === category.key)
          .sort((a, b) => (a.expires_on || '9999').localeCompare(b.expires_on || '9999') || a.name.localeCompare(b.name)),
      }))
      .filter(g => g.items.length > 0);
    this.expiring = this.pantry.expiringSoon;
  }
}
