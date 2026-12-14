import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { SupabaseService } from '../../services/supabase.service';
import { ThemeService, ThemeColors, DEFAULT_THEME } from '../../services/theme.service';
import { ToastService } from '../../components/toast/toast.service';
import {
  MealTime, MealTimeDistribution, TypeDistribution, CustomMealType, DEFAULT_MEAL_TIMES,
  getTypeInfo, allTypeKeys, TypeInfo
} from '../../models/meal.model';

@Component({
  selector: 'app-config',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <div class="space-y-4 animate-fade-in pb-4 max-w-2xl mx-auto">
      <div>
        <h1 class="page-title">
          <span class="material-icons-round text-sky-400">settings</span>
          Ajustes
        </h1>
      </div>

      <!-- Profile -->
      <section class="glass-card p-4 sm:p-5 !rounded-xl hover:!translate-y-0">
        <h2 class="text-base font-semibold text-white mb-3 flex items-center gap-2">
          <span class="material-icons-round text-lg text-sky-400">person</span> Perfil
        </h2>
        <p *ngIf="username" class="text-xs text-slate-400 mb-3">
          Tu usuario es <b class="text-slate-200">&#64;{{ username }}</b> — compártelo para que te encuentren.
        </p>
        <label class="block text-sm font-medium text-slate-300 mb-1.5">Nombre visible</label>
        <form (ngSubmit)="updateProfile()" class="flex gap-2">
          <input [(ngModel)]="displayName" name="displayName" class="input-field flex-1" placeholder="Tu nombre">
          <button type="submit" [disabled]="!displayName.trim()" class="btn-primary text-sm">Guardar</button>
        </form>
      </section>

      <!-- Menu settings -->
      <section class="glass-card !rounded-xl overflow-hidden hover:!translate-y-0">
        <h2 class="text-base font-semibold text-white px-4 sm:px-5 pt-4 pb-2 flex items-center gap-2">
          <span class="material-icons-round text-lg text-sky-400">tune</span> Mi menú
        </h2>
        <a routerLink="/meal-times" class="flex items-center gap-3 px-4 sm:px-5 py-3 hover:bg-white/5 transition-colors">
          <span class="material-icons-round text-slate-400">schedule</span>
          <span class="flex-1">
            <span class="block text-sm text-slate-200">Momentos del día</span>
            <span class="block text-xs text-slate-500">{{ mealTimesSummary }}</span>
          </span>
          <span class="material-icons-round text-slate-500">chevron_right</span>
        </a>
        <a routerLink="/meal-types" class="flex items-center gap-3 px-4 sm:px-5 py-3 hover:bg-white/5 transition-colors border-t border-white/5">
          <span class="material-icons-round text-slate-400">category</span>
          <span class="flex-1">
            <span class="block text-sm text-slate-200">Tipos de comida</span>
            <span class="block text-xs text-slate-500">Proteína, pescado, verduras… y los tuyos</span>
          </span>
          <span class="material-icons-round text-slate-500">chevron_right</span>
        </a>
      </section>

      <!-- Distribution -->
      <section class="glass-card p-4 sm:p-5 !rounded-xl hover:!translate-y-0">
        <h2 class="text-base font-semibold text-white mb-1 flex items-center gap-2">
          <span class="material-icons-round text-lg text-sky-400">pie_chart</span> Variedad al generar
        </h2>
        <p class="text-xs text-slate-400 mb-4">Cuánto debe salir cada tipo. Pon 0 para que no salga nunca.</p>

        <div class="flex gap-1 p-1 rounded-xl bg-slate-800/40 mb-4 overflow-x-auto no-scrollbar">
          <button *ngFor="let mt of mealTimes" (click)="selectedMealTime = mt.name"
                  [ngClass]="selectedMealTime === mt.name ? 'bg-sky-500/20 text-sky-300' : 'text-slate-400 hover:text-slate-300'"
                  class="flex-1 py-2 px-3 rounded-lg text-sm font-medium transition-all whitespace-nowrap">
            {{ mt.emoji }} {{ mt.display_name }}
          </button>
        </div>

        <ng-container *ngIf="currentDist as dist">
          <div class="space-y-4">
            <div *ngFor="let d of dist.types">
              <div class="flex items-center justify-between mb-1.5">
                <span class="flex items-center gap-2 text-sm text-slate-200">
                  <span class="material-icons-round text-base" [style.color]="type(d.meal_type).color">{{ type(d.meal_type).icon }}</span>
                  {{ type(d.meal_type).label }}
                </span>
                <span class="text-sm font-semibold" [ngClass]="d.percentage ? 'text-sky-300' : 'text-slate-600'">{{ share(dist, d) }}%</span>
              </div>
              <input type="range" [(ngModel)]="d.percentage" min="0" max="100" step="5" (ngModelChange)="dirty = true"
                     class="w-full h-2 rounded-full appearance-none cursor-pointer"
                     [style.background]="'linear-gradient(to right, ' + type(d.meal_type).color + ' ' + d.percentage + '%, rgba(30,41,59,0.6) ' + d.percentage + '%)'">
            </div>
          </div>
          <p *ngIf="total(dist) === 0" class="text-xs text-amber-400 mt-3">Todo a 0: se elegirá cualquier tipo al azar.</p>
        </ng-container>

        <div class="flex gap-2 mt-5">
          <button (click)="equalize()" class="btn-secondary flex-1 text-sm">Repartir igual</button>
          <button (click)="saveConfig()" [disabled]="saving || !dirty" class="btn-primary flex-1 text-sm">
            {{ saving ? 'Guardando…' : 'Guardar' }}
          </button>
        </div>
      </section>

      <!-- Theme -->
      <section class="glass-card p-4 sm:p-5 !rounded-xl hover:!translate-y-0">
        <h2 class="text-base font-semibold text-white mb-4 flex items-center gap-2">
          <span class="material-icons-round text-lg text-sky-400">palette</span> Colores
        </h2>

        <div class="space-y-4">
          <div *ngFor="let row of colorRows">
            <p class="text-sm text-slate-300 mb-2">{{ row.label }}</p>
            <div class="flex flex-wrap gap-2">
              <button *ngFor="let c of row.options" (click)="setColor(row.key, c)"
                      [ngClass]="{ 'ring-2 ring-white scale-110': themeColors[row.key] === c }"
                      class="w-8 h-8 rounded-full transition-all" [style.background]="c" [attr.aria-label]="c"></button>
              <label class="w-8 h-8 rounded-full border-2 border-dashed border-slate-600 flex items-center justify-center cursor-pointer overflow-hidden relative" title="Color personalizado">
                <span class="material-icons-round text-slate-500 text-sm">colorize</span>
                <input type="color" [ngModel]="themeColors[row.key]" (ngModelChange)="setColor(row.key, $event)" class="absolute inset-0 opacity-0 cursor-pointer">
              </label>
            </div>
          </div>

          <div>
            <p class="text-sm text-slate-300 mb-2">Fondo</p>
            <div class="flex flex-wrap gap-2">
              <button *ngFor="let bg of bgPresets" (click)="applyBgPreset(bg)"
                      [ngClass]="{ 'ring-2 ring-white': isBgPresetActive(bg) }"
                      class="w-14 h-8 rounded-lg transition-all"
                      [style.background]="'linear-gradient(135deg, ' + bg.bgStart + ', ' + bg.bgMid + ', ' + bg.bgEnd + ')'"></button>
            </div>
          </div>
        </div>

        <div class="flex gap-2 mt-5">
          <button (click)="resetTheme()" class="btn-secondary flex-1 text-sm">Restablecer</button>
          <button (click)="saveTheme()" [disabled]="savingTheme || !themeDirty" class="btn-primary flex-1 text-sm">
            {{ savingTheme ? 'Guardando…' : 'Guardar colores' }}
          </button>
        </div>
      </section>

      <p class="text-center text-xs text-slate-600 pt-2">{{ email }}</p>
    </div>
  `,
  styles: [`
    input[type="range"]::-webkit-slider-thumb {
      -webkit-appearance: none; width: 20px; height: 20px; border-radius: 50%;
      background: white; box-shadow: 0 2px 6px rgba(0,0,0,0.3); cursor: pointer;
    }
    input[type="range"]::-moz-range-thumb {
      width: 20px; height: 20px; border: none; border-radius: 50%;
      background: white; box-shadow: 0 2px 6px rgba(0,0,0,0.3); cursor: pointer;
    }
  `]
})
export class ConfigComponent implements OnInit, OnDestroy {
  mealTimes: MealTime[] = [];
  customTypes: CustomMealType[] = [];
  typeKeys: string[] = [];
  perMealTimeDist: MealTimeDistribution[] = [];
  selectedMealTime = '';
  saving = false;
  dirty = false;

  displayName = '';
  username = '';
  email = '';

  themeColors: ThemeColors = { ...DEFAULT_THEME };
  private savedTheme: ThemeColors = { ...DEFAULT_THEME };
  savingTheme = false;

  colorRows: { key: 'primary' | 'accent'; label: string; options: string[] }[] = [
    { key: 'primary', label: 'Principal', options: ['#0ea5e9', '#3b82f6', '#6366f1', '#8b5cf6', '#ec4899', '#f43f5e', '#f97316', '#22c55e', '#14b8a6'] },
    { key: 'accent', label: 'Acento', options: ['#8b5cf6', '#a855f7', '#d946ef', '#ec4899', '#f97316', '#eab308', '#22c55e', '#06b6d4', '#0ea5e9'] },
  ];

  bgPresets: Pick<ThemeColors, 'bgStart' | 'bgMid' | 'bgEnd'>[] = [
    { bgStart: '#0f172a', bgMid: '#1e293b', bgEnd: '#0f172a' },
    { bgStart: '#0c0a09', bgMid: '#1c1917', bgEnd: '#0c0a09' },
    { bgStart: '#0f172a', bgMid: '#172554', bgEnd: '#0f172a' },
    { bgStart: '#0a0a0a', bgMid: '#171717', bgEnd: '#0a0a0a' },
    { bgStart: '#0f0f23', bgMid: '#1a1a3e', bgEnd: '#0f0f23' },
    { bgStart: '#052e16', bgMid: '#14532d', bgEnd: '#052e16' },
    { bgStart: '#1c0a0a', bgMid: '#4c0519', bgEnd: '#1c0a0a' },
  ];

  constructor(
    private supabase: SupabaseService,
    private themeService: ThemeService,
    private toast: ToastService,
  ) {}

  async ngOnInit() {
    this.themeColors = this.themeService.getTheme();
    this.savedTheme = { ...this.themeColors };
    this.email = this.supabase.currentUser?.email || '';
    try {
      const [config, mealTimes, customTypes, profile] = await Promise.all([
        this.supabase.getMenuConfig(),
        this.supabase.getMealTimes(),
        this.supabase.getCustomMealTypes(),
        this.supabase.getProfile()
      ]);
      this.mealTimes = mealTimes.length > 0 ? mealTimes : DEFAULT_MEAL_TIMES;
      this.customTypes = customTypes;
      this.typeKeys = allTypeKeys(customTypes);
      this.displayName = profile?.display_name || '';
      this.username = profile?.username || '';
      this.selectedMealTime = this.mealTimes[0]?.name || '';

      const saved = config?.per_meal_time_distribution || [];
      this.perMealTimeDist = this.mealTimes.map(mt => {
        const existing = saved.find(d => d.meal_time === mt.name);
        return {
          meal_time: mt.name,
          types: this.typeKeys.map(key => ({
            meal_type: key,
            percentage: existing ? (existing.types.find(t => t.meal_type === key)?.percentage ?? 0) : 25,
          })),
        };
      });
    } catch (err) {
      this.toast.error('No se pudieron cargar los ajustes', err);
    }
  }

  ngOnDestroy() {
    // Leaving without saving: go back to the saved colors.
    if (this.themeDirty) this.themeService.preview(this.savedTheme);
  }

  type(key: string): TypeInfo {
    return getTypeInfo(key, this.customTypes);
  }

  get mealTimesSummary(): string {
    return this.mealTimes.map(m => `${m.emoji} ${m.display_name}`).join(' · ');
  }

  get currentDist(): MealTimeDistribution | undefined {
    return this.perMealTimeDist.find(d => d.meal_time === this.selectedMealTime);
  }

  total(dist: MealTimeDistribution): number {
    return dist.types.reduce((s, t) => s + (+t.percentage || 0), 0);
  }

  /** Values act as weights; show them as a share of the total. */
  share(dist: MealTimeDistribution, d: TypeDistribution): number {
    const t = this.total(dist);
    return t ? Math.round((+d.percentage / t) * 100) : 0;
  }

  equalize() {
    const dist = this.currentDist;
    if (!dist) return;
    dist.types.forEach(t => t.percentage = 50);
    this.dirty = true;
  }

  async saveConfig() {
    this.saving = true;
    try {
      const normalized = this.perMealTimeDist.map(d => ({
        meal_time: d.meal_time,
        types: d.types.map(t => ({ meal_type: t.meal_type, percentage: +t.percentage || 0 })),
      }));
      await this.supabase.saveMenuConfig({
        type_distribution: normalized[0]?.types || [],
        per_meal_time_distribution: normalized,
      });
      this.dirty = false;
      this.toast.success('Variedad guardada');
    } catch (err) {
      this.toast.error('No se pudo guardar', err);
    } finally {
      this.saving = false;
    }
  }

  async updateProfile() {
    try {
      await this.supabase.updateProfile({ display_name: this.displayName.trim() });
      this.toast.success('Perfil actualizado');
    } catch (err) {
      this.toast.error('No se pudo actualizar el perfil', err);
    }
  }

  // ───────── Theme ─────────
  get themeDirty(): boolean {
    return JSON.stringify(this.themeColors) !== JSON.stringify(this.savedTheme);
  }

  setColor(key: 'primary' | 'accent', color: string) {
    this.themeColors = { ...this.themeColors, [key]: color };
    this.themeService.preview(this.themeColors);
  }

  applyBgPreset(bg: Pick<ThemeColors, 'bgStart' | 'bgMid' | 'bgEnd'>) {
    this.themeColors = { ...this.themeColors, ...bg };
    this.themeService.preview(this.themeColors);
  }

  isBgPresetActive(bg: Pick<ThemeColors, 'bgStart' | 'bgMid' | 'bgEnd'>): boolean {
    return this.themeColors.bgStart === bg.bgStart && this.themeColors.bgMid === bg.bgMid && this.themeColors.bgEnd === bg.bgEnd;
  }

  resetTheme() {
    this.themeColors = { ...DEFAULT_THEME };
    this.themeService.preview(this.themeColors);
  }

  async saveTheme() {
    this.savingTheme = true;
    try {
      await this.themeService.saveTheme(this.themeColors);
      this.savedTheme = { ...this.themeColors };
      this.toast.success('Colores guardados');
    } catch (err) {
      this.toast.error('No se pudieron guardar los colores', err);
    } finally {
      this.savingTheme = false;
    }
  }
}
