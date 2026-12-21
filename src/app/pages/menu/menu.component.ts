import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { SupabaseService } from '../../services/supabase.service';
import { PantryService } from '../../services/pantry.service';
import { ShoppingService } from '../../services/shopping.service';
import { PantryItem, matchPantry, isExpiringSoon } from '../../models/pantry.model';
import { ToastService } from '../../components/toast/toast.service';
import { ConfirmModalService } from '../../components/confirm-modal/confirm-modal.service';
import { ShareSheetComponent } from '../../components/share-sheet/share-sheet.component';
import {
  Meal, MealTime, DayMenu, DayMealEntry, WeeklyMenu, MenuConfig, CustomMealType,
  WEEKDAYS, WEEKEND, ALL_DAYS, ANY_MEAL_TIME, DEFAULT_MEAL_TIMES, getTypeInfo, allTypeKeys, TypeInfo, getPreferredDays
} from '../../models/meal.model';

const EMPTY_LABEL = 'Sin asignar';

@Component({
  selector: 'app-menu',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, ShareSheetComponent],
  template: `
    <div class="space-y-4 sm:space-y-6 animate-fade-in pb-4">
      <!-- Header -->
      <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <h1 class="page-title">
            <span class="material-icons-round text-sky-400">calendar_month</span>
            Menú de la semana
          </h1>
          <p class="text-slate-400 text-sm mt-1">Toca una comida para cambiarla</p>
        </div>
        <div class="grid grid-cols-3 sm:flex gap-2 w-full sm:w-auto">
          <button (click)="generateMenu()" [disabled]="meals.length === 0" class="btn-primary flex items-center justify-center gap-1.5 text-sm">
            <span class="material-icons-round text-lg">auto_awesome</span>
            Generar
          </button>
          <a routerLink="/shopping" [queryParams]="{ fromMenu: 1 }" class="btn-secondary flex items-center justify-center gap-1.5 text-sm">
            <span class="material-icons-round text-lg">shopping_cart</span>
            Compra
          </a>
          <button (click)="showShare = true" [disabled]="!weeklyMenu" class="btn-secondary flex items-center justify-center gap-1.5 text-sm">
            <span class="material-icons-round text-lg">share</span>
            Compartir
          </button>
        </div>
      </div>

      <!-- Toolbar -->
      <div *ngIf="weeklyMenu" class="flex items-center justify-between gap-2">
        <div class="flex flex-wrap gap-1.5">
          <button (click)="toggleWeekend()" class="chip" [ngClass]="{ 'chip-active': hasWeekend }">
            <span class="material-icons-round text-sm">{{ hasWeekend ? 'check' : 'add' }}</span>
            Fin de semana
          </button>
          <button *ngIf="pantry.items.length" (click)="toggleUsePantry()" class="chip"
                  [ngClass]="usePantry ? '!bg-emerald-500/15 !text-emerald-300 !border-emerald-500/30' : ''"
                  title="Al generar, dar prioridad a comidas con ingredientes que ya tienes en casa">
            <span class="material-icons-round text-sm">kitchen</span>
            Aprovechar lo de casa
          </button>
        </div>
        <div class="flex gap-1 p-1 rounded-xl bg-slate-800/40">
          <button (click)="view = 'cards'" class="px-2.5 py-1 rounded-lg text-xs flex items-center gap-1"
                  [ngClass]="view === 'cards' ? 'bg-sky-500/20 text-sky-300' : 'text-slate-400'">
            <span class="material-icons-round text-base">view_agenda</span><span class="hidden sm:inline">Tarjetas</span>
          </button>
          <button (click)="view = 'table'" class="px-2.5 py-1 rounded-lg text-xs flex items-center gap-1"
                  [ngClass]="view === 'table' ? 'bg-sky-500/20 text-sky-300' : 'text-slate-400'">
            <span class="material-icons-round text-base">table_chart</span><span class="hidden sm:inline">Resumen</span>
          </button>
        </div>
      </div>

      <!-- Expiring at home and not used by the menu -->
      <div *ngIf="usePantry && unusedExpiring.length" class="rounded-xl px-3 py-2.5 bg-amber-500/10 border border-amber-500/25 flex items-start gap-2 text-sm">
        <span class="material-icons-round text-amber-300 text-lg">schedule</span>
        <span class="flex-1 text-amber-100">
          Caduca pronto y no está en el menú: <b>{{ unusedExpiringNames }}</b>.
          <span class="text-amber-200/80">Pulsa <b>Generar</b> para aprovecharlo<span *ngIf="!anyMealUses(unusedExpiring)"> (ninguna comida lo lleva en sus ingredientes)</span>.</span>
        </span>
      </div>

      <!-- No meals yet -->
      <div *ngIf="!loading && meals.length === 0" class="glass-card !rounded-xl p-6 text-center hover:!translate-y-0">
        <span class="material-icons-round text-5xl text-slate-600">menu_book</span>
        <p class="text-slate-200 font-medium mt-2">Primero añade algunas comidas</p>
        <p class="text-slate-500 text-sm mt-1 mb-4">El menú se genera a partir de tu biblioteca de comidas.</p>
        <a routerLink="/meals" class="btn-primary inline-flex items-center gap-2">
          <span class="material-icons-round text-lg">add</span> Añadir comidas
        </a>
      </div>

      <!-- Swap banner -->
      <div *ngIf="swapSource" class="sticky top-[3.75rem] sm:top-[4.5rem] z-30 flex items-center gap-2 px-3 py-2.5 rounded-xl bg-violet-600/90 text-white text-sm shadow-lg animate-slide-up">
        <span class="material-icons-round">swap_vert</span>
        <span class="flex-1">Toca otra comida de <b>{{ getMealTimeLabel(swapSourceEntry?.meal_time) }}</b> para intercambiarlas</span>
        <button (click)="swapSource = null" class="px-2 py-1 rounded-lg bg-white/15 text-xs font-medium">Cancelar</button>
      </div>

      <!-- Summary (table) view -->
      <div *ngIf="view === 'table' && weeklyMenu" class="glass-card p-3 sm:p-4 animate-slide-up hover:!translate-y-0">
        <div class="hidden sm:block overflow-x-auto">
          <table class="w-full">
            <thead>
              <tr class="border-b border-sky-500/10">
                <th class="text-left py-3 px-2 text-sm font-semibold text-slate-300">Día</th>
                <th *ngFor="let mt of mealTimes" class="text-left py-3 px-2 text-sm font-semibold text-slate-300">{{ mt.emoji }} {{ mt.display_name }}</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let day of weeklyMenu.days" class="border-b border-sky-500/5" [ngClass]="{ 'bg-sky-500/5': day.day === today }">
                <td class="py-3 px-2 font-medium text-sky-300 text-sm">{{ day.day }}</td>
                <td *ngFor="let mt of mealTimes" class="py-3 px-2">
                  <ng-container *ngIf="getMealForTime(day, mt.name) as entry">
                    <span class="inline-flex items-center gap-1.5 text-sm" [ngClass]="isEmpty(entry) ? 'text-slate-600 italic' : 'text-slate-300'">
                      <span *ngIf="!isEmpty(entry)" class="w-2 h-2 rounded-full flex-shrink-0" [style.background]="type(entry.meal_type).color"></span>
                      {{ entry.meal_name }}
                    </span>
                  </ng-container>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="sm:hidden divide-y divide-white/5">
          <div *ngFor="let day of weeklyMenu.days" class="py-2.5">
            <p class="text-sm font-semibold mb-1" [ngClass]="day.day === today ? 'text-sky-300' : 'text-slate-300'">{{ day.day }}</p>
            <p *ngFor="let entry of day.meals" class="text-sm flex gap-2" [ngClass]="isEmpty(entry) ? 'text-slate-600 italic' : 'text-slate-400'">
              <span class="w-5 text-center">{{ getMealTimeEmoji(entry.meal_time) }}</span>{{ entry.meal_name }}
            </p>
          </div>
        </div>
      </div>

      <!-- Card view -->
      <div *ngIf="view === 'cards' && weeklyMenu" class="grid grid-cols-1 gap-3 sm:gap-4 md:grid-cols-2 xl:grid-cols-3">
        <div *ngFor="let day of weeklyMenu.days; let di = index"
             class="glass-card p-3 sm:p-4 animate-slide-up overflow-hidden hover:!translate-y-0"
             [ngClass]="{ '!border-sky-400/40': day.day === today }"
             [style.animation-delay]="di * 40 + 'ms'">
          <div class="flex items-center gap-2.5 mb-2">
            <div class="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-500/20 to-violet-500/20 flex items-center justify-center flex-shrink-0">
              <span class="text-sm font-bold text-sky-300">{{ day.day.charAt(0) }}</span>
            </div>
            <h3 class="text-base font-semibold text-white">{{ day.day }}</h3>
            <span *ngIf="day.day === today" class="text-[10px] uppercase tracking-wider font-semibold text-sky-300 bg-sky-500/15 px-1.5 py-0.5 rounded">Hoy</span>
          </div>

          <div class="flex flex-col gap-1.5 min-w-0">
            <div *ngFor="let entry of day.meals; let mi = index"
                 class="group flex items-center gap-1 sm:gap-2 pl-2 pr-1 py-1 rounded-xl bg-slate-800/40 transition-all min-w-0"
                 [ngClass]="{
                   'bg-emerald-500/5': entry.done && !swapSource,
                   'ring-2 ring-violet-400': isSwapSource(di, mi),
                   'ring-1 ring-violet-400/50 bg-violet-500/10': swapSource && !isSwapSource(di, mi) && entry.meal_time === swapSourceEntry?.meal_time,
                   'opacity-40': swapSource && entry.meal_time !== swapSourceEntry?.meal_time,
                   'ring-1 ring-sky-400/40': dragOver?.day === di && dragOver?.meal === mi
                 }"
                 draggable="true"
                 (dragstart)="onDragStart($event, di, mi)"
                 (dragover)="onDragOver($event, di, mi)"
                 (dragleave)="dragOver = null"
                 (drop)="onDrop($event, di, mi)"
                 (dragend)="dragOver = null">

              <!-- Main tap area: open selector (or complete a swap) -->
              <button (click)="onEntryTap(di, mi)" class="flex-1 flex items-center gap-2.5 py-1.5 text-left min-w-0">
                <div class="flex-shrink-0 w-8 h-8 rounded-lg flex items-center justify-center"
                     [style.background]="isEmpty(entry) ? 'rgba(100,116,139,0.15)' : entry.done ? 'rgba(16,185,129,0.15)' : type(entry.meal_type).color + '22'">
                  <span class="material-icons-round text-sm" [style.color]="isEmpty(entry) ? '#64748b' : entry.done ? '#34d399' : type(entry.meal_type).color">
                    {{ isEmpty(entry) ? 'add' : entry.done ? 'check' : entry.meal_id ? type(entry.meal_type).icon : 'edit_note' }}
                  </span>
                </div>
                <div class="flex-1 min-w-0">
                  <span class="block text-sm truncate" [title]="entry.meal_name" [ngClass]="isEmpty(entry) ? 'text-slate-500 italic' : entry.done ? 'text-slate-400 line-through decoration-slate-600' : 'text-slate-100'">{{ entry.meal_name }}</span>
                  <span class="text-[11px] text-slate-500">{{ getMealTimeEmoji(entry.meal_time) }} {{ getMealTimeLabel(entry.meal_time) }}</span>
                  <span *ngIf="entry.done" class="text-[11px] text-emerald-400/90 ml-1.5">· Hecha</span>
                  <span *ngIf="!entry.done && entry.meal_id && homeUse[entry.meal_id]" class="text-[11px] text-emerald-400/90 ml-1.5" [title]="homeTitle(entry.meal_id)">
                    🏠 {{ homeUse[entry.meal_id] }}
                  </span>
                </div>
              </button>

              <!-- Actions -->
              <div *ngIf="!swapSource" class="flex items-center flex-shrink-0">
                <button *ngIf="!isEmpty(entry)" (click)="openDone(di, mi)" class="icon-btn !w-9 !h-9"
                        [ngClass]="entry.done ? '!text-emerald-400' : 'hover:!text-emerald-400'"
                        [title]="entry.done ? 'Hecha (pulsa para desmarcar)' : 'Marcar como hecha'" aria-label="Hecha">
                  <span class="material-icons-round text-[20px]">{{ entry.done ? 'check_circle' : 'check_circle_outline' }}</span>
                </button>
                <button (click)="randomizeMeal(di, mi)" class="icon-btn !w-9 !h-9 hover:!text-sky-400" title="Otra al azar" aria-label="Otra al azar">
                  <span class="material-icons-round text-[20px]">shuffle</span>
                </button>
                <button (click)="startSwap(di, mi)" class="icon-btn !w-9 !h-9 hover:!text-violet-400" title="Intercambiar con otro día" aria-label="Intercambiar">
                  <span class="material-icons-round text-[20px]">swap_vert</span>
                </button>
                <button *ngIf="entry.meal_id" (click)="toggleFavorite(di, mi)" class="icon-btn !w-9 !h-9"
                        [ngClass]="entry.is_favorite ? '!text-pink-400' : 'hover:!text-pink-400'" title="Favorito" aria-label="Favorito">
                  <span class="material-icons-round text-[20px]">{{ entry.is_favorite ? 'favorite' : 'favorite_border' }}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- "Hecha": take the ingredients used out of the inventory -->
      <div *ngIf="doneSheet" class="fixed inset-0 z-[60] flex items-end sm:items-center justify-center sm:p-4 bg-black/60 backdrop-blur-sm" (click)="doneSheet = null">
        <div class="sheet w-full sm:max-w-md max-h-[85vh] flex flex-col animate-slide-up" (click)="$event.stopPropagation()">
          <div class="flex items-center justify-between mb-1 flex-shrink-0">
            <h3 class="text-lg font-semibold text-white truncate">✅ {{ doneSheet.name }}</h3>
            <button (click)="doneSheet = null" class="icon-btn" aria-label="Cerrar"><span class="material-icons-round">close</span></button>
          </div>

          <ng-container *ngIf="doneSheet.items.length; else nothingHome">
            <p class="text-sm text-slate-400 mb-3 flex-shrink-0">¿Qué se ha gastado? Desmarca lo que todavía queda en casa.</p>
            <div class="flex-1 overflow-y-auto space-y-1 -mx-1 px-1">
              <label *ngFor="let row of doneSheet.items" class="flex items-center gap-3 p-3 rounded-xl hover:bg-white/5 cursor-pointer">
                <input type="checkbox" [(ngModel)]="row.use" class="w-5 h-5 accent-emerald-500 flex-shrink-0">
                <span class="flex-1 text-sm" [ngClass]="row.use ? 'text-slate-100' : 'text-slate-500'">{{ row.item.name }}</span>
                <span *ngIf="row.item.quantity" class="text-xs text-slate-500">{{ row.item.quantity }}</span>
              </label>
            </div>
            <label class="flex items-center gap-3 p-3 mt-2 rounded-xl bg-slate-800/50 cursor-pointer flex-shrink-0">
              <input type="checkbox" [(ngModel)]="doneSheet.addToList" class="w-5 h-5 accent-sky-500 flex-shrink-0">
              <span class="text-sm text-slate-300">Añadir lo gastado a la lista de la compra</span>
            </label>
          </ng-container>
          <ng-template #nothingHome>
            <p class="text-sm text-slate-400 my-3">No hay nada de esta comida en el inventario, así que no se descontará nada.</p>
          </ng-template>

          <button (click)="confirmDone()" [disabled]="doneSaving" class="btn-primary mt-3 flex items-center justify-center gap-2 flex-shrink-0">
            <span class="material-icons-round text-lg">check</span>
            {{ usedCount() ? 'Hecha · quitar ' + usedCount() + ' de casa' : 'Marcar como hecha' }}
          </button>
        </div>
      </div>

      <!-- Meal selector -->
      <div *ngIf="selector" class="fixed inset-0 z-[60] flex items-end sm:items-center justify-center sm:p-4 bg-black/60 backdrop-blur-sm" (click)="selector = null">
        <div class="sheet w-full sm:max-w-lg h-[85vh] sm:h-auto sm:max-h-[80vh] flex flex-col animate-slide-up" (click)="$event.stopPropagation()">
          <div class="flex items-center justify-between mb-3 flex-shrink-0">
            <div>
              <h3 class="text-lg font-semibold text-white">{{ selectorEntry?.meal_time ? getMealTimeEmoji(selectorEntry!.meal_time) + ' ' + getMealTimeLabel(selectorEntry!.meal_time) : '' }}</h3>
              <p class="text-xs text-slate-400">{{ weeklyMenu?.days?.[selector.day]?.day }}</p>
            </div>
            <button (click)="selector = null" class="icon-btn" aria-label="Cerrar"><span class="material-icons-round">close</span></button>
          </div>

          <input [(ngModel)]="selectorSearch" placeholder="Buscar o escribir (ej: Sobras, Cena fuera)…" class="input-field mb-3 flex-shrink-0" autocomplete="off">

          <div class="flex gap-1.5 mb-3 overflow-x-auto no-scrollbar flex-shrink-0">
            <button (click)="selectorType = null" class="chip" [ngClass]="{ 'chip-active': !selectorType }">Todos</button>
            <button *ngFor="let t of typeKeys" (click)="selectorType = t" class="chip" [ngClass]="{ 'chip-active': selectorType === t }">
              <span class="w-2 h-2 rounded-full" [style.background]="type(t).color"></span>{{ type(t).label }}
            </button>
          </div>

          <div class="flex-1 overflow-y-auto space-y-0.5 -mx-1 px-1">
            <button *ngIf="selectorSearch.trim() && !exactMatch()" (click)="selectFreeText()"
                    class="w-full flex items-center gap-3 p-3 rounded-xl bg-sky-500/10 hover:bg-sky-500/15 text-left">
              <span class="material-icons-round text-sky-300">edit_note</span>
              <span class="flex-1 text-sm text-slate-200">Usar «{{ selectorSearch.trim() }}»</span>
              <span class="text-[11px] text-slate-500">sin guardar en la biblioteca</span>
            </button>
            <button *ngFor="let meal of filteredSelectorMeals()" (click)="selectMeal(meal)"
                    class="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-white/5 transition-all text-left"
                    [ngClass]="{ 'bg-white/5': meal.id === selectorEntry?.meal_id }">
              <span class="material-icons-round text-base" [style.color]="type(meal.type).color">{{ type(meal.type).icon }}</span>
              <span class="flex-1 text-sm text-slate-200">{{ meal.name }}</span>
              <span *ngIf="homeUse[meal.id!]" class="text-[10px] text-emerald-400" [title]="homeTitle(meal.id!)">🏠 {{ homeUse[meal.id!] }} en casa</span>
              <span *ngIf="usedIds.has(meal.id!)" class="text-[10px] text-slate-500">ya en el menú</span>
              <span *ngIf="meal.is_favorite" class="material-icons-round text-sm text-pink-400">favorite</span>
            </button>
            <p *ngIf="filteredSelectorMeals().length === 0 && !selectorSearch.trim()" class="text-center text-slate-500 py-8 text-sm">
              No hay comidas para este momento del día.
            </p>
          </div>

          <button *ngIf="selectorEntry && !isEmpty(selectorEntry)" (click)="clearEntry()" class="btn-secondary mt-3 flex items-center justify-center gap-2 flex-shrink-0">
            <span class="material-icons-round text-lg">backspace</span> Dejar vacío
          </button>
        </div>
      </div>

      <app-share-sheet *ngIf="showShare && weeklyMenu"
                       title="Compartir menú"
                       [text]="getMenuText()"
                       [payload]="{ type: 'menu', days: weeklyMenu.days }"
                       successMessage="¡Menú enviado!"
                       (closed)="showShare = false">
      </app-share-sheet>

      <div *ngIf="loading" class="flex items-center justify-center py-20">
        <span class="material-icons-round text-4xl text-sky-400 animate-spin">refresh</span>
      </div>
    </div>
  `
})
export class MenuComponent implements OnInit {
  weeklyMenu: WeeklyMenu | null = null;
  meals: Meal[] = [];
  mealTimes: MealTime[] = [];
  customTypes: CustomMealType[] = [];
  typeKeys: string[] = [];
  menuConfig: MenuConfig | null = null;
  loading = true;
  view: 'cards' | 'table' = 'cards';
  showShare = false;
  today = ALL_DAYS[(new Date().getDay() + 6) % 7];

  selector: { day: number; meal: number } | null = null;
  selectorSearch = '';
  selectorType: string | null = null;
  usedIds = new Set<string>();

  swapSource: { day: number; meal: number } | null = null;
  private dragData: { day: number; meal: number } | null = null;
  dragOver: { day: number; meal: number } | null = null;

  constructor(
    private supabase: SupabaseService,
    private toast: ToastService,
    private confirm: ConfirmModalService,
    public pantry: PantryService,
    private shop: ShoppingService,
  ) {}

  // ───────── "Hecha": cooked → discount the inventory ─────────
  doneSheet: {
    day: number; meal: number; name: string;
    items: { item: PantryItem; use: boolean }[];
    addToList: boolean;
  } | null = null;
  doneSaving = false;

  usedCount(): number {
    return this.doneSheet?.items.filter(r => r.use).length ?? 0;
  }

  async openDone(di: number, mi: number) {
    const entry = this.weeklyMenu?.days[di]?.meals[mi];
    if (!entry || this.isEmpty(entry)) return;
    if (entry.done) {
      entry.done = false;
      await this.saveMenu();
      this.toast.info('Desmarcada. Lo que se quitó de casa no se ha devuelto.');
      return;
    }
    if (!this.pantry.loaded) {
      try { await this.pantry.load(); } catch { /* without inventory just mark it */ }
    }
    const meal = entry.meal_id ? this.meals.find(m => m.id === entry.meal_id) : undefined;
    // Free-text entries ("Sobras de lentejas") have no ingredient list: try the name itself.
    const ingredients = meal ? meal.ingredients : [entry.meal_name];
    const items = matchPantry(ingredients, this.pantry.items).map(item => ({ item, use: true }));
    this.doneSheet = { day: di, meal: mi, name: entry.meal_name, items, addToList: false };
  }

  async confirmDone() {
    const sheet = this.doneSheet;
    const entry = sheet && this.weeklyMenu?.days[sheet.day]?.meals[sheet.meal];
    if (!sheet || !entry || this.doneSaving) return;
    this.doneSaving = true;
    const used = sheet.items.filter(r => r.use).map(r => r.item);
    try {
      if (used.length) await this.pantry.remove(used.map(i => i.id));
      if (used.length && sheet.addToList) {
        if (!this.shop.loaded) await this.shop.load();
        await this.shop.add(used.map(i => ({ name: i.name, category: i.category })));
      }
      entry.done = true;
      this.doneSheet = null;
      await this.saveMenu();
      this.toast.success(used.length
        ? `¡Hecha! ${used.length} quitado${used.length === 1 ? '' : 's'} de casa${sheet.addToList ? ' y a la lista' : ''}`
        : '¡Marcada como hecha!');
    } catch (err) {
      this.toast.error('No se pudo actualizar el inventario', err);
    } finally {
      this.doneSaving = false;
    }
  }

  // ───────── Home inventory ─────────
  /** Prefer meals that use what's at home when generating. Remembered per device. */
  usePantry = localStorage.getItem('menu_use_pantry') !== '0';
  /** meal id → how many of its ingredients are at home */
  homeUse: Record<string, number> = {};
  /** Expiring items no meal in the current menu uses. */
  unusedExpiring: PantryItem[] = [];
  /** During a generation: inventory not yet "claimed" by a placed meal. */
  private pantryLeft: PantryItem[] = [];

  toggleUsePantry() {
    this.usePantry = !this.usePantry;
    localStorage.setItem('menu_use_pantry', this.usePantry ? '1' : '0');
    this.toast.info(this.usePantry
      ? 'Al generar se priorizarán las comidas con ingredientes de casa'
      : 'El inventario no se tendrá en cuenta al generar');
  }

  get unusedExpiringNames(): string {
    return this.unusedExpiring.map(i => i.name).join(', ');
  }

  homeTitle(mealId: string): string {
    const meal = this.meals.find(m => m.id === mealId);
    return 'En casa: ' + matchPantry(meal?.ingredients, this.pantry.items).map(i => i.name).join(', ');
  }

  anyMealUses(items: PantryItem[]): boolean {
    return this.meals.some(m => matchPantry(m.ingredients, items).length > 0);
  }

  /** Recompute the 🏠 badges and the "expiring, not in the menu" notice. */
  private refreshHome() {
    const items = this.pantry.items;
    this.homeUse = {};
    for (const m of this.meals) {
      const n = matchPantry(m.ingredients, items).length;
      if (n) this.homeUse[m.id!] = n;
    }
    const menuMeals = (this.weeklyMenu?.days || []).flatMap(d => d.meals)
      .map(e => this.meals.find(m => m.id === e.meal_id)).filter(Boolean) as Meal[];
    const covered = new Set(menuMeals.flatMap(m => matchPantry(m.ingredients, items)).map(i => i.id));
    this.unusedExpiring = items.filter(i => isExpiringSoon(i) && !covered.has(i.id));
  }

  /** Inventory available to a generation: everything, minus what meals already in the menu use. */
  private resetPantryLeft(keepMenu: boolean, except?: DayMealEntry) {
    if (!this.usePantry) { this.pantryLeft = []; return; }
    let left = [...this.pantry.items];
    if (keepMenu) {
      for (const d of this.weeklyMenu?.days || []) for (const e of d.meals) {
        if (e === except || !e.meal_id) continue;
        const used = matchPantry(this.meals.find(m => m.id === e.meal_id)?.ingredients, left);
        left = left.filter(i => !used.includes(i));
      }
    }
    this.pantryLeft = left;
  }

  /** A meal was placed: what it uses is no longer "left" for the next picks. */
  private claim(meal: Meal | null) {
    if (!meal || !this.pantryLeft.length) return;
    const used = matchPantry(meal.ingredients, this.pantryLeft);
    if (used.length) this.pantryLeft = this.pantryLeft.filter(i => !used.includes(i));
  }

  /** Extra weight for meals using leftover inventory; expiring items count much more. */
  private pantryWeight(meal: Meal): number {
    if (!this.pantryLeft.length) return 1;
    const used = matchPantry(meal.ingredients, this.pantryLeft);
    return 1 + 2 * used.length + 4 * used.filter(isExpiringSoon).length;
  }

  /** Meals that would use something about to expire. */
  private usesExpiring(meal: Meal): boolean {
    return this.pantryLeft.length > 0 && matchPantry(meal.ingredients, this.pantryLeft).some(isExpiringSoon);
  }

  async ngOnInit() {
    this.loading = true;
    try {
      const [meals, mealTimes, menu, config, customTypes] = await Promise.all([
        this.supabase.getMeals(),
        this.supabase.getMealTimes(),
        this.supabase.getWeeklyMenu(),
        this.supabase.getMenuConfig(),
        this.supabase.getCustomMealTypes(),
      ]);
      this.meals = meals.filter(m => !m.is_hidden);
      this.mealTimes = mealTimes.length > 0 ? mealTimes : DEFAULT_MEAL_TIMES;
      this.menuConfig = config;
      this.customTypes = customTypes;
      this.typeKeys = allTypeKeys(customTypes);
      this.weeklyMenu = menu;
      try { await this.pantry.load(); } catch { /* inventory is optional */ }
      if (this.weeklyMenu?.days?.length) {
        this.alignWithMealTimes();
      } else if (this.meals.length > 0) {
        await this.buildMenu(WEEKDAYS);
      }
    } catch (err) {
      this.toast.error('No se pudo cargar el menú', err);
    } finally {
      this.loading = false;
      this.refreshHome();
    }
  }

  // ───────── Helpers ─────────
  type(key: string): TypeInfo {
    return getTypeInfo(key, this.customTypes);
  }

  isEmpty(entry: DayMealEntry): boolean {
    return !entry.meal_id && (!entry.meal_name || entry.meal_name === EMPTY_LABEL);
  }

  get hasWeekend(): boolean {
    return !!this.weeklyMenu?.days.some(d => WEEKEND.includes(d.day));
  }

  get selectorEntry(): DayMealEntry | null {
    if (!this.selector || !this.weeklyMenu) return null;
    return this.weeklyMenu.days[this.selector.day]?.meals[this.selector.meal] ?? null;
  }

  get swapSourceEntry(): DayMealEntry | null {
    if (!this.swapSource || !this.weeklyMenu) return null;
    return this.weeklyMenu.days[this.swapSource.day]?.meals[this.swapSource.meal] ?? null;
  }

  private fitsTime(meal: Meal, mealTime: string): boolean {
    return meal.meal_time === mealTime || meal.meal_time === ANY_MEAL_TIME;
  }

  private collectUsedIds(except?: DayMealEntry): Set<string> {
    const ids = new Set<string>();
    for (const d of this.weeklyMenu?.days || []) {
      for (const e of d.meals) if (e !== except && e.meal_id) ids.add(e.meal_id);
    }
    return ids;
  }

  /** Make sure every day has one entry per current meal time (meal times may have changed since the menu was made). */
  private alignWithMealTimes() {
    if (!this.weeklyMenu) return;
    for (const day of this.weeklyMenu.days) {
      day.meals = this.mealTimes.map(mt =>
        day.meals.find(e => e.meal_time === mt.name) || this.emptyEntry(mt.name));
    }
  }

  private emptyEntry(mealTime: string): DayMealEntry {
    return { meal_time: mealTime, meal_name: EMPTY_LABEL, meal_type: '', is_favorite: false, done: false };
  }

  private entryFromMeal(mealTime: string, meal: Meal | null): DayMealEntry {
    if (!meal) return this.emptyEntry(mealTime);
    return { meal_time: mealTime, meal_id: meal.id, meal_name: meal.name, meal_type: meal.type, is_favorite: meal.is_favorite, done: false };
  }

  // ───────── Generation ─────────
  private pickTypeByDistribution(mealTimeName: string): string | null {
    const dist = this.menuConfig?.per_meal_time_distribution?.find(d => d.meal_time === mealTimeName);
    const types = dist?.types.filter(t => t.percentage > 0) || [];
    const total = types.reduce((s, t) => s + t.percentage, 0);
    if (total <= 0) return null;
    let r = Math.random() * total;
    for (const t of types) {
      r -= t.percentage;
      if (r <= 0) return t.meal_type;
    }
    return types[types.length - 1].meal_type;
  }

  /** Weighted random choice: favorites are 3× more likely, and meals using leftovers at home too. */
  private weightedPick(list: Meal[]): Meal {
    const weights = list.map(m => (m.is_favorite ? 3 : 1) * this.pantryWeight(m));
    let r = Math.random() * weights.reduce((a, b) => a + b, 0);
    for (let i = 0; i < list.length; i++) {
      r -= weights[i];
      if (r <= 0) return list[i];
    }
    return list[list.length - 1];
  }

  /**
   * Random meal for a slot. With `day`, meals that prefer a different day of the menu are avoided
   * (unless nothing else is left).
   */
  private pickMeal(mealTimeName: string, usedIds: Set<string>, avoidId?: string, day?: string, menuDays: string[] = []): Meal | null {
    let available = this.meals.filter(m => this.fitsTime(m, mealTimeName) && !usedIds.has(m.id || ''));
    // When the library is small, allow repeats rather than leaving slots empty.
    if (available.length === 0) available = this.meals.filter(m => this.fitsTime(m, mealTimeName));
    if (available.length > 1 && avoidId) available = available.filter(m => m.id !== avoidId);
    if (day) {
      const free = available.filter(m => {
        const pref = getPreferredDays(m).filter(d => menuDays.includes(d));
        return pref.length === 0 || pref.includes(day);
      });
      if (free.length > 0) available = free;
    }
    if (available.length === 0) return null;

    // Something at home is about to expire: use it before following the type mix.
    const urgent = available.filter(m => this.usesExpiring(m));
    if (urgent.length > 0) return this.weightedPick(urgent);

    const desiredType = this.pickTypeByDistribution(mealTimeName);
    if (desiredType) {
      const typed = available.filter(m => m.type === desiredType);
      if (typed.length > 0) return this.weightedPick(typed);
    }
    return this.weightedPick(available);
  }

  /**
   * Fills the given days:
   *  1. meals with preferred days go on one of them. Meals are placed in random order (those with fewer
   *     options first) and each tries its days in random order, so clashes are settled at random;
   *  2. a meal whose preferred days are all taken goes to a random free slot on another day;
   *  3. everything else is picked at random.
   * `used` = meals already in the menu (they won't be repeated) and is updated.
   */
  private fillDays(dayNames: string[], used: Set<string>, menuDays: string[] = dayNames): DayMenu[] {
    const grid: (Meal | null)[][] = dayNames.map(() => this.mealTimes.map(() => null));
    const shuffle = <T>(list: T[]): T[] => {
      const a = [...list];
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    };
    const freeSlots = (m: Meal, di: number) =>
      this.mealTimes.map((_, mi) => mi).filter(mi => !grid[di][mi] && this.fitsTime(m, this.mealTimes[mi].name));
    const randomOf = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)];

    // 1) Preferred days. Shuffle first, then stable-sort by number of options: ties stay random.
    const wanting = shuffle(this.meals.filter(m => !used.has(m.id!)))
      .map(m => ({ meal: m, days: shuffle(getPreferredDays(m).filter(d => dayNames.includes(d))) }))
      .filter(w => w.days.length > 0)
      .sort((a, b) => a.days.length - b.days.length);

    const displaced: Meal[] = [];
    for (const { meal, days } of wanting) {
      used.add(meal.id!);
      const target = days
        .map(day => ({ di: dayNames.indexOf(day), slots: freeSlots(meal, dayNames.indexOf(day)) }))
        .find(t => t.slots.length > 0);
      if (!target) { displaced.push(meal); continue; }
      // A meal for this exact time goes in its own slot; an "any time" one in any free slot of that day.
      const specific = target.slots.filter(mi => this.mealTimes[mi].name === meal.meal_time);
      grid[target.di][randomOf(specific.length ? specific : target.slots)] = meal;
      this.claim(meal);
    }

    // 2) All its days were taken: a random free slot on another day
    for (const meal of displaced) {
      const free: [number, number][] = [];
      dayNames.forEach((_, di) => freeSlots(meal, di).forEach(mi => free.push([di, mi])));
      if (free.length === 0) continue;
      const [di, mi] = randomOf(free);
      grid[di][mi] = meal;
      this.claim(meal);
    }

    // 3) The rest, at random
    return dayNames.map((day, di) => ({
      day,
      meals: this.mealTimes.map((mt, mi) => {
        let meal = grid[di][mi];
        if (!meal) {
          meal = this.pickMeal(mt.name, used, undefined, day, menuDays);
          if (meal?.id) used.add(meal.id);
          this.claim(meal);
        }
        return this.entryFromMeal(mt.name, meal);
      }),
    }));
  }

  private async buildMenu(dayNames: string[]) {
    this.resetPantryLeft(false);
    const days = this.fillDays(dayNames, new Set<string>());
    this.weeklyMenu = { days, ...(this.weeklyMenu?.id ? { id: this.weeklyMenu.id } : {}) };
    await this.saveMenu();
  }

  async generateMenu() {
    if (this.weeklyMenu?.days?.length) {
      const ok = await this.confirm.confirm({
        title: 'Generar menú nuevo',
        message: 'Se sustituirán todas las comidas de la semana por otras al azar.',
        confirmText: 'Generar',
      });
      if (!ok) return;
    }
    this.swapSource = null;
    await this.buildMenu(this.weeklyMenu?.days?.map(d => d.day) || WEEKDAYS);
    this.toast.success('¡Menú generado!');
  }

  async toggleWeekend() {
    if (!this.weeklyMenu) return;
    if (this.hasWeekend) {
      this.weeklyMenu.days = this.weeklyMenu.days.filter(d => !WEEKEND.includes(d.day));
    } else {
      const menuDays = [...this.weeklyMenu.days.map(d => d.day), ...WEEKEND];
      this.resetPantryLeft(true);
      this.weeklyMenu.days.push(...this.fillDays(WEEKEND, this.collectUsedIds(), menuDays));
    }
    await this.saveMenu();
  }

  async randomizeMeal(di: number, mi: number) {
    if (!this.weeklyMenu) return;
    const entry = this.weeklyMenu.days[di].meals[mi];
    this.resetPantryLeft(true, entry);
    const day = this.weeklyMenu.days[di].day;
    const meal = this.pickMeal(entry.meal_time, this.collectUsedIds(entry), entry.meal_id, day,
      this.weeklyMenu.days.map(d => d.day));
    if (!meal) {
      this.toast.info('No hay más comidas para este momento del día');
      return;
    }
    Object.assign(entry, this.entryFromMeal(entry.meal_time, meal));
    await this.saveMenu();
  }

  // ───────── Selector ─────────
  onEntryTap(di: number, mi: number) {
    if (this.swapSource) {
      this.completeSwap(di, mi);
      return;
    }
    this.selector = { day: di, meal: mi };
    this.selectorSearch = '';
    this.selectorType = null;
    this.usedIds = this.collectUsedIds(this.selectorEntry || undefined);
  }

  filteredSelectorMeals(): Meal[] {
    const entry = this.selectorEntry;
    if (!entry) return [];
    let list = this.meals.filter(m => this.fitsTime(m, entry.meal_time));
    if (this.selectorType) list = list.filter(m => m.type === this.selectorType);
    const q = this.selectorSearch.trim().toLowerCase();
    if (q) list = list.filter(m => m.name.toLowerCase().includes(q));
    // Favorites first, then not-yet-used, then alphabetical
    return [...list].sort((a, b) =>
      Number(b.is_favorite) - Number(a.is_favorite) ||
      (this.homeUse[b.id!] || 0) - (this.homeUse[a.id!] || 0) ||
      Number(this.usedIds.has(a.id!)) - Number(this.usedIds.has(b.id!)) ||
      a.name.localeCompare(b.name));
  }

  exactMatch(): boolean {
    const q = this.selectorSearch.trim().toLowerCase();
    return this.meals.some(m => m.name.toLowerCase() === q);
  }

  async selectMeal(meal: Meal) {
    const entry = this.selectorEntry;
    if (!entry) return;
    Object.assign(entry, this.entryFromMeal(entry.meal_time, meal));
    this.selector = null;
    await this.saveMenu();
  }

  async selectFreeText() {
    const entry = this.selectorEntry;
    const text = this.selectorSearch.trim();
    if (!entry || !text) return;
    Object.assign(entry, { meal_id: undefined, meal_name: text, meal_type: '', is_favorite: false, done: false });
    this.selector = null;
    await this.saveMenu();
  }

  async clearEntry() {
    const entry = this.selectorEntry;
    if (!entry) return;
    Object.assign(entry, this.emptyEntry(entry.meal_time));
    this.selector = null;
    await this.saveMenu();
  }

  async toggleFavorite(di: number, mi: number) {
    if (!this.weeklyMenu) return;
    const entry = this.weeklyMenu.days[di].meals[mi];
    if (!entry.meal_id) return;
    const fav = !entry.is_favorite;
    // Keep every occurrence of this meal in sync (menu + library)
    for (const d of this.weeklyMenu.days) for (const e of d.meals) if (e.meal_id === entry.meal_id) e.is_favorite = fav;
    const meal = this.meals.find(m => m.id === entry.meal_id);
    if (meal) meal.is_favorite = fav;
    try {
      await this.supabase.updateMeal(entry.meal_id, { is_favorite: fav });
    } catch (err) {
      this.toast.error('No se pudo guardar el favorito', err);
    }
    await this.saveMenu();
  }

  // ───────── Swapping (tap-tap on mobile, drag & drop on desktop) ─────────
  isSwapSource(di: number, mi: number) {
    return this.swapSource?.day === di && this.swapSource?.meal === mi;
  }

  startSwap(di: number, mi: number) {
    this.swapSource = { day: di, meal: mi };
  }

  private async completeSwap(di: number, mi: number) {
    const src = this.swapSource;
    this.swapSource = null;
    if (!src || (src.day === di && src.meal === mi)) return;
    if (await this.swap(src, { day: di, meal: mi })) this.toast.success('Intercambiadas');
  }

  private async swap(a: { day: number; meal: number }, b: { day: number; meal: number }): Promise<boolean> {
    if (!this.weeklyMenu) return false;
    const ea = this.weeklyMenu.days[a.day].meals[a.meal];
    const eb = this.weeklyMenu.days[b.day].meals[b.meal];
    if (ea.meal_time !== eb.meal_time) {
      this.toast.info('Solo se pueden intercambiar comidas del mismo momento del día');
      return false;
    }
    const tmp = { ...ea };
    Object.assign(ea, { ...eb, meal_time: ea.meal_time });
    Object.assign(eb, { ...tmp, meal_time: eb.meal_time });
    await this.saveMenu();
    return true;
  }

  onDragStart(event: DragEvent, day: number, meal: number) {
    this.dragData = { day, meal };
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
  }

  onDragOver(event: DragEvent, day: number, meal: number) {
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    this.dragOver = { day, meal };
  }

  async onDrop(event: DragEvent, day: number, meal: number) {
    event.preventDefault();
    const src = this.dragData;
    this.dragData = null;
    this.dragOver = null;
    if (src && (src.day !== day || src.meal !== meal)) await this.swap(src, { day, meal });
  }

  // ───────── Sharing / persistence ─────────
  getMenuText(): string {
    if (!this.weeklyMenu) return '';
    let text = '🍽️ Menú de la semana\n';
    for (const day of this.weeklyMenu.days) {
      text += `\n📅 ${day.day}\n`;
      for (const entry of day.meals) {
        if (this.isEmpty(entry)) continue;
        text += `  ${this.getMealTimeEmoji(entry.meal_time)} ${this.getMealTimeLabel(entry.meal_time)}: ${entry.meal_name}\n`;
      }
    }
    return text;
  }

  async saveMenu() {
    if (!this.weeklyMenu) return;
    this.refreshHome();
    try {
      const saved = await this.supabase.saveWeeklyMenu(this.weeklyMenu);
      this.weeklyMenu.id = saved.id;
    } catch (err) {
      this.toast.error('No se pudo guardar el menú', err);
    }
  }

  getMealForTime(day: DayMenu, timeName: string): DayMealEntry | null {
    return day.meals.find(m => m.meal_time === timeName) || null;
  }

  getMealTimeEmoji(timeName?: string): string {
    return this.mealTimes.find(t => t.name === timeName)?.emoji || '🍽️';
  }

  getMealTimeLabel(timeName?: string): string {
    return this.mealTimes.find(t => t.name === timeName)?.display_name || timeName || '';
  }
}
