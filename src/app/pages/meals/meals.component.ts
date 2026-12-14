import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SupabaseService } from '../../services/supabase.service';
import { ConfirmModalService } from '../../components/confirm-modal/confirm-modal.service';
import { ToastService } from '../../components/toast/toast.service';
import { ShareSheetComponent } from '../../components/share-sheet/share-sheet.component';
import {
  Meal, MealType, MealTime, CustomMealType, DEFAULT_MEAL_TIMES, ANY_MEAL_TIME,
  getTypeInfo, allTypeKeys, TypeInfo, ALL_DAYS, getPreferredDays, serializePreferredDays
} from '../../models/meal.model';
import { capitalize } from '../../models/shopping.model';

@Component({
  selector: 'app-meals',
  standalone: true,
  imports: [CommonModule, FormsModule, ShareSheetComponent],
  template: `
    <div class="space-y-4 animate-fade-in pb-4">
      <div class="flex items-start justify-between gap-3">
        <div>
          <h1 class="page-title">
            <span class="material-icons-round text-sky-400">lunch_dining</span>
            Comidas
          </h1>
          <p class="text-slate-400 text-sm mt-1">{{ meals.length }} en tu biblioteca</p>
        </div>
        <div class="flex gap-2">
          <button (click)="showShare = true" [disabled]="meals.length === 0" class="icon-btn" title="Compartir biblioteca" aria-label="Compartir biblioteca">
            <span class="material-icons-round">share</span>
          </button>
          <button (click)="openAddModal()" class="btn-primary flex items-center gap-1.5 text-sm">
            <span class="material-icons-round text-lg">add</span>
            Añadir
          </button>
        </div>
      </div>

      <div *ngIf="!supabase.ingredientsSupported" class="text-xs text-amber-300/90 bg-amber-500/10 border border-amber-500/20 rounded-xl px-3 py-2 flex gap-2">
        <span class="material-icons-round text-base">info</span>
        <span>Para guardar ingredientes (y pasarlos a la lista de la compra) aplica la migración de <code>supabase/migrations</code> en Supabase.</span>
      </div>

      <!-- Search + filters -->
      <div class="space-y-2">
        <div class="relative">
          <span class="material-icons-round absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 text-xl">search</span>
          <input [(ngModel)]="searchQuery" placeholder="Buscar comidas o ingredientes…" class="input-field !pl-10">
        </div>
        <div class="flex gap-1 p-1 rounded-xl bg-slate-800/40 overflow-x-auto no-scrollbar">
          <button (click)="filterTime = null" class="flex-1 py-1.5 px-3 rounded-lg text-sm font-medium transition-all whitespace-nowrap"
                  [ngClass]="!filterTime ? 'bg-sky-500/20 text-sky-300' : 'text-slate-400 hover:text-slate-300'">
            Todas <span class="text-xs opacity-70">({{ countForTime(null) }})</span>
          </button>
          <button *ngFor="let mt of mealTimes" (click)="filterTime = mt.name"
                  class="flex-1 py-1.5 px-3 rounded-lg text-sm font-medium transition-all whitespace-nowrap"
                  [ngClass]="filterTime === mt.name ? 'bg-sky-500/20 text-sky-300' : 'text-slate-400 hover:text-slate-300'">
            {{ mt.emoji }} {{ mt.display_name }} <span class="text-xs opacity-70">({{ countForTime(mt.name) }})</span>
          </button>
        </div>
        <div class="flex gap-1.5 overflow-x-auto no-scrollbar -mx-3 px-3 sm:mx-0 sm:px-0 sm:flex-wrap">
          <button (click)="filterType = null" class="chip" [ngClass]="{ 'chip-active': !filterType }">Todos los tipos</button>
          <button (click)="showFavoritesOnly = !showFavoritesOnly" class="chip" [ngClass]="{ '!bg-pink-500/20 !text-pink-300 !border-pink-500/30': showFavoritesOnly }">
            <span class="material-icons-round text-xs">favorite</span> Favoritas
          </button>
          <button *ngFor="let t of typeKeys" (click)="filterType = filterType === t ? null : t" class="chip" [ngClass]="{ 'chip-active': filterType === t }">
            <span class="material-icons-round text-xs" [style.color]="type(t).color">{{ type(t).icon }}</span>
            {{ type(t).label }}
          </button>
        </div>
      </div>

      <!-- List -->
      <div class="grid gap-2 md:grid-cols-2">
        <div *ngFor="let meal of filteredMeals(); trackBy: trackMeal"
             class="glass-card !rounded-xl p-2 pl-3 flex items-center gap-2 overflow-hidden hover:!translate-y-0"
             [class.opacity-50]="meal.is_hidden">
          <button (click)="openEditModal(meal)" class="flex-1 flex items-center gap-3 min-w-0 text-left py-1">
            <div class="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0" [style.background]="type(meal.type).color + '20'">
              <span class="material-icons-round text-lg" [style.color]="type(meal.type).color">{{ type(meal.type).icon }}</span>
            </div>
            <div class="flex-1 min-w-0">
              <div class="flex items-center gap-1.5">
                <span class="text-sm font-medium text-slate-100 truncate">{{ meal.name }}</span>
                <span *ngIf="meal.is_hidden" class="text-[10px] text-slate-400 bg-slate-700/50 px-1 py-0.5 rounded flex-shrink-0">oculta</span>
              </div>
              <p class="text-xs text-slate-500 truncate">
                {{ getMealTimeDisplay(meal.meal_time) }} · {{ type(meal.type).label }}
                <span *ngIf="meal.ingredients?.length"> · {{ meal.ingredients!.length }} ingr.</span>
                <span *ngIf="meal.preferred_day" class="text-sky-300/80"> · 📌 {{ preferredLabel(meal) }}</span>
              </p>
            </div>
          </button>
          <button (click)="toggleFavorite(meal)" class="icon-btn" [ngClass]="meal.is_favorite ? '!text-pink-400' : 'hover:!text-pink-400'" aria-label="Favorita">
            <span class="material-icons-round text-xl">{{ meal.is_favorite ? 'favorite' : 'favorite_border' }}</span>
          </button>
        </div>
      </div>

      <div *ngIf="!loading && filteredMeals().length === 0" class="text-center py-12">
        <span class="material-icons-round text-5xl text-slate-600">{{ meals.length ? 'search_off' : 'menu_book' }}</span>
        <p class="text-slate-400 mt-2">{{ meals.length ? 'No hay comidas con esos filtros' : 'Tu biblioteca está vacía' }}</p>
        <button *ngIf="!meals.length" (click)="openAddModal()" class="btn-primary mt-4 inline-flex items-center gap-2">
          <span class="material-icons-round text-lg">add</span> Añadir la primera
        </button>
      </div>

      <!-- Add/Edit sheet -->
      <div *ngIf="showModal" class="fixed inset-0 z-[60] flex items-end sm:items-center justify-center sm:p-4 bg-black/60 backdrop-blur-sm" (click)="showModal = false">
        <div class="sheet w-full sm:max-w-md animate-slide-up max-h-[92vh] overflow-y-auto" (click)="$event.stopPropagation()">
          <div class="flex items-center justify-between mb-4">
            <h3 class="text-lg font-semibold text-white">{{ editingMeal ? 'Editar comida' : 'Nueva comida' }}</h3>
            <button (click)="showModal = false" class="icon-btn" aria-label="Cerrar"><span class="material-icons-round">close</span></button>
          </div>

          <div class="space-y-4">
            <div>
              <label class="block text-sm font-medium text-slate-300 mb-1.5">Nombre</label>
              <input [(ngModel)]="formName" class="input-field" placeholder="Ej: Lentejas con chorizo">
            </div>

            <div>
              <label class="block text-sm font-medium text-slate-300 mb-1.5">¿Cuándo?</label>
              <div class="flex flex-wrap gap-1.5">
                <button (click)="formMealTime = ANY" class="chip" [ngClass]="{ 'chip-active': formMealTime === ANY }">🔁 Cualquiera</button>
                <button *ngFor="let mt of mealTimes" (click)="formMealTime = mt.name" class="chip" [ngClass]="{ 'chip-active': formMealTime === mt.name }">
                  {{ mt.emoji }} {{ mt.display_name }}
                </button>
              </div>
            </div>

            <div>
              <label class="block text-sm font-medium text-slate-300 mb-1.5">Tipo</label>
              <div class="grid grid-cols-2 gap-2">
                <button *ngFor="let t of typeKeys" (click)="formType = t"
                        [ngClass]="formType === t ? 'border-sky-500/50 bg-sky-500/10' : 'border-slate-700/50 bg-slate-800/40'"
                        class="flex items-center gap-2 p-2.5 rounded-xl border transition-all text-left">
                  <span class="material-icons-round text-base" [style.color]="type(t).color">{{ type(t).icon }}</span>
                  <span class="text-sm text-slate-300 truncate">{{ type(t).label }}</span>
                </button>
              </div>
            </div>

            <div *ngIf="supabase.ingredientsSupported">
              <label class="block text-sm font-medium text-slate-300 mb-1.5">
                Ingredientes <span class="text-slate-500 font-normal">(para la lista de la compra)</span>
              </label>
              <div class="flex flex-wrap gap-1.5 mb-2" *ngIf="formIngredients.length">
                <span *ngFor="let ing of formIngredients; let i = index" class="chip !pr-1 !text-slate-200">
                  {{ ing }}
                  <button (click)="formIngredients.splice(i, 1)" class="w-5 h-5 rounded-full hover:bg-white/10 flex items-center justify-center" aria-label="Quitar">
                    <span class="material-icons-round text-sm">close</span>
                  </button>
                </span>
              </div>
              <div class="flex gap-2">
                <input [(ngModel)]="ingredientInput" (keydown.enter)="$event.preventDefault(); addIngredient()"
                       class="input-field flex-1" placeholder="Ej: lentejas, chorizo, 1 cebolla" enterkeyhint="enter">
                <button (click)="addIngredient()" [disabled]="!ingredientInput.trim()" class="btn-secondary !px-3" aria-label="Añadir ingrediente">
                  <span class="material-icons-round">add</span>
                </button>
              </div>
              <p class="text-[11px] text-slate-500 mt-1">Puedes escribir varios separados por comas.</p>
            </div>

            <div *ngIf="supabase.preferredDaySupported">
              <label class="block text-sm font-medium text-slate-300 mb-1.5">
                Días preferidos <span class="text-slate-500 font-normal">(opcional, puedes elegir varios)</span>
              </label>
              <div class="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
                <button (click)="formPreferredDays = []" class="chip justify-center" [ngClass]="{ 'chip-active': !formPreferredDays.length }">Ninguno</button>
                <button *ngFor="let d of days" (click)="togglePreferredDay(d)" class="chip justify-center" [ngClass]="{ 'chip-active': formPreferredDays.includes(d) }">
                  {{ d.slice(0, 3) }}
                </button>
              </div>
              <p class="text-[11px] text-slate-500 mt-1">Al generar el menú saldrá uno de esos días, elegido al azar entre los que estén libres. Si están todos ocupados, irá a otro día.</p>
            </div>

            <label *ngIf="editingMeal" class="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-800/40 cursor-pointer">
              <span>
                <span class="block text-sm text-slate-200">Ocultar del generador</span>
                <span class="block text-xs text-slate-500">No saldrá al generar menús, pero la conservas</span>
              </span>
              <input type="checkbox" [(ngModel)]="formHidden" class="w-5 h-5 accent-sky-500">
            </label>
          </div>

          <div class="flex gap-2 mt-6">
            <button *ngIf="editingMeal" (click)="deleteMeal(editingMeal)" class="btn-danger !px-3" aria-label="Eliminar">
              <span class="material-icons-round text-lg">delete_outline</span>
            </button>
            <button (click)="showModal = false" class="btn-secondary flex-1">Cancelar</button>
            <button (click)="saveMeal()" class="btn-primary flex-1" [disabled]="!formName.trim() || saving">
              {{ editingMeal ? 'Guardar' : 'Añadir' }}
            </button>
          </div>
        </div>
      </div>

      <app-share-sheet *ngIf="showShare"
                       title="Compartir biblioteca"
                       [subtitle]="'Se enviarán tus ' + meals.length + ' comidas'"
                       [payload]="sharePayload"
                       successMessage="¡Comidas enviadas!"
                       (closed)="showShare = false">
      </app-share-sheet>

      <div *ngIf="loading" class="flex items-center justify-center py-20">
        <span class="material-icons-round text-4xl text-sky-400 animate-spin">refresh</span>
      </div>
    </div>
  `
})
export class MealsComponent implements OnInit {
  readonly ANY = ANY_MEAL_TIME;
  meals: Meal[] = [];
  mealTimes: MealTime[] = [];
  customTypes: CustomMealType[] = [];
  typeKeys: string[] = [];
  loading = true;
  saving = false;
  searchQuery = '';
  filterType: string | null = null;
  /** Meal time filter (comida, cena…); meals for "any" time match every option. */
  filterTime: string | null = null;
  showFavoritesOnly = false;
  showModal = false;
  showShare = false;
  editingMeal: Meal | null = null;

  formName = '';
  formMealTime = 'comida';
  formType: string = MealType.vegetables;
  formIngredients: string[] = [];
  formHidden = false;
  formPreferredDays: string[] = [];
  readonly days = ALL_DAYS;
  ingredientInput = '';

  constructor(
    public supabase: SupabaseService,
    private confirmService: ConfirmModalService,
    private toast: ToastService,
  ) {}

  async ngOnInit() {
    this.loading = true;
    try {
      const [meals, mealTimes, customTypes] = await Promise.all([
        this.supabase.getMeals(),
        this.supabase.getMealTimes(),
        this.supabase.getCustomMealTypes()
      ]);
      this.meals = meals;
      this.mealTimes = mealTimes.length > 0 ? mealTimes : DEFAULT_MEAL_TIMES;
      this.customTypes = customTypes;
      this.typeKeys = allTypeKeys(customTypes);
    } catch (err) {
      this.toast.error('No se pudieron cargar las comidas', err);
    } finally {
      this.loading = false;
    }
  }

  type(key: string): TypeInfo {
    return getTypeInfo(key, this.customTypes);
  }

  trackMeal = (_: number, m: Meal) => m.id;

  get sharePayload() {
    return {
      type: 'meals_library',
      meals: this.meals.map(({ name, type, meal_time, ingredients, preferred_day }) => ({ name, type, meal_time, ingredients, preferred_day })),
    };
  }

  filteredMeals(): Meal[] {
    let list = this.meals;
    if (this.filterTime) list = list.filter(m => this.matchesTime(m, this.filterTime!));
    if (this.filterType) list = list.filter(m => m.type === this.filterType);
    if (this.showFavoritesOnly) list = list.filter(m => m.is_favorite);
    const q = this.searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(m =>
        m.name.toLowerCase().includes(q) || m.ingredients?.some(i => i.toLowerCase().includes(q)));
    }
    return list;
  }

  openAddModal() {
    this.editingMeal = null;
    this.formName = '';
    this.formMealTime = this.filterTime || this.mealTimes[0]?.name || 'comida';
    this.formType = this.filterType || MealType.vegetables;
    this.formIngredients = [];
    this.formHidden = false;
    this.formPreferredDays = [];
    this.ingredientInput = '';
    this.showModal = true;
  }

  togglePreferredDay(day: string) {
    this.formPreferredDays = this.formPreferredDays.includes(day)
      ? this.formPreferredDays.filter(d => d !== day)
      : [...this.formPreferredDays, day];
  }

  /** "Viernes" for one day, "Mar, Jue" for several. */
  preferredLabel(meal: Meal): string {
    const days = getPreferredDays(meal);
    return days.length === 1 ? days[0] : days.map(d => d.slice(0, 3)).join(', ');
  }

  private matchesTime(meal: Meal, time: string): boolean {
    return meal.meal_time === time || meal.meal_time === ANY_MEAL_TIME;
  }

  countForTime(time: string | null): number {
    return time ? this.meals.filter(m => this.matchesTime(m, time)).length : this.meals.length;
  }

  openEditModal(meal: Meal) {
    this.editingMeal = meal;
    this.formName = meal.name;
    this.formMealTime = meal.meal_time;
    this.formType = meal.type;
    this.formIngredients = [...(meal.ingredients || [])];
    this.formHidden = meal.is_hidden;
    this.formPreferredDays = getPreferredDays(meal);
    this.ingredientInput = '';
    this.showModal = true;
  }

  addIngredient() {
    const parts = this.ingredientInput.split(/[,;\n]+/).map(p => capitalize(p)).filter(Boolean);
    for (const p of parts) {
      if (!this.formIngredients.some(i => i.toLowerCase() === p.toLowerCase())) this.formIngredients.push(p);
    }
    this.ingredientInput = '';
  }

  async saveMeal() {
    const name = this.formName.trim();
    if (!name) return;
    if (this.ingredientInput.trim()) this.addIngredient();

    const duplicate = this.meals.find(m => m.name.trim().toLowerCase() === name.toLowerCase() && m.id !== this.editingMeal?.id);
    if (duplicate) {
      this.toast.info(`Ya tienes una comida llamada "${duplicate.name}"`);
      return;
    }

    const data: Partial<Meal> = {
      name,
      meal_time: this.formMealTime,
      type: this.formType,
      ingredients: this.formIngredients,
      preferred_day: serializePreferredDays(this.formPreferredDays),
    };
    this.saving = true;
    try {
      if (this.editingMeal?.id) {
        const updated = await this.supabase.updateMeal(this.editingMeal.id, { ...data, is_hidden: this.formHidden });
        const idx = this.meals.findIndex(m => m.id === this.editingMeal!.id);
        if (idx >= 0) this.meals[idx] = updated;
      } else {
        const created = await this.supabase.addMeal({ ...data, is_favorite: false, is_hidden: false });
        this.meals = [...this.meals, created].sort((a, b) => a.name.localeCompare(b.name));
      }
      this.showModal = false;
      this.toast.success(this.editingMeal ? 'Comida guardada' : 'Comida añadida');
    } catch (err) {
      this.toast.error('No se pudo guardar la comida', err);
    } finally {
      this.saving = false;
    }
  }

  async toggleFavorite(meal: Meal) {
    meal.is_favorite = !meal.is_favorite;
    try {
      await this.supabase.updateMeal(meal.id!, { is_favorite: meal.is_favorite });
    } catch (err) {
      meal.is_favorite = !meal.is_favorite;
      this.toast.error('No se pudo guardar el favorito', err);
    }
  }

  async deleteMeal(meal: Meal) {
    const ok = await this.confirmService.confirm({
      title: 'Eliminar comida',
      message: `¿Eliminar "${meal.name}" de tu biblioteca?`,
      confirmText: 'Eliminar',
      danger: true
    });
    if (!ok) return;
    try {
      await this.supabase.deleteMeal(meal.id!);
      this.meals = this.meals.filter(m => m.id !== meal.id);
      this.showModal = false;
      this.toast.success('Comida eliminada');
    } catch (err) {
      this.toast.error('No se pudo eliminar', err);
    }
  }

  getMealTimeDisplay(timeName: string): string {
    if (timeName === ANY_MEAL_TIME) return '🔁 Cualquiera';
    const mt = this.mealTimes.find(t => t.name === timeName);
    return mt ? `${mt.emoji} ${mt.display_name}` : timeName;
  }
}
