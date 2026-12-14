import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { SupabaseService } from '../../services/supabase.service';
import { ConfirmModalService } from '../../components/confirm-modal/confirm-modal.service';
import { ToastService } from '../../components/toast/toast.service';
import { MealTime, DEFAULT_MEAL_TIMES, slugify } from '../../models/meal.model';

@Component({
  selector: 'app-meal-times',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <div class="space-y-4 animate-fade-in pb-4 max-w-2xl mx-auto">
      <div class="flex items-center gap-2">
        <a routerLink="/config" class="icon-btn -ml-2" aria-label="Volver"><span class="material-icons-round">arrow_back</span></a>
        <div class="flex-1">
          <h1 class="page-title">Momentos del día</h1>
          <p class="text-slate-400 text-sm">Qué comidas planificas cada día</p>
        </div>
        <button (click)="openAddModal()" class="btn-primary flex items-center gap-1.5 text-sm">
          <span class="material-icons-round text-lg">add</span> Añadir
        </button>
      </div>

      <div class="grid gap-2">
        <div *ngFor="let mt of mealTimes; let i = index; let first = first; let last = last"
             class="glass-card p-2 pl-3 flex items-center gap-3 !rounded-xl hover:!translate-y-0"
             draggable="true" (dragstart)="dragIndex = i" (dragover)="$event.preventDefault()" (drop)="onDrop(i)">
          <div class="w-11 h-11 rounded-xl bg-sky-500/10 flex items-center justify-center text-2xl flex-shrink-0">{{ mt.emoji }}</div>
          <button (click)="openEditModal(mt)" class="flex-1 min-w-0 text-left">
            <p class="text-sm font-medium text-slate-100">{{ mt.display_name }}</p>
            <p class="text-xs text-slate-500">Toca para editar</p>
          </button>
          <button (click)="move(i, -1)" [disabled]="first" class="icon-btn !w-9" aria-label="Subir"><span class="material-icons-round">arrow_upward</span></button>
          <button (click)="move(i, 1)" [disabled]="last" class="icon-btn !w-9" aria-label="Bajar"><span class="material-icons-round">arrow_downward</span></button>
          <button (click)="deleteMealTime(mt)" class="icon-btn !w-9 hover:!text-red-400" aria-label="Eliminar"><span class="material-icons-round">delete_outline</span></button>
        </div>

        <div *ngIf="mealTimes.length === 0 && !loading" class="glass-card !rounded-xl p-5 text-center hover:!translate-y-0">
          <p class="text-slate-300">Ahora mismo se usan los predeterminados: 🍽️ Comida y 🌙 Cena.</p>
          <button (click)="createDefaults()" class="btn-secondary mt-3 text-sm">Personalizarlos</button>
        </div>
      </div>

      <!-- Sheet -->
      <div *ngIf="showModal" class="fixed inset-0 z-[60] flex items-end sm:items-center justify-center sm:p-4 bg-black/60 backdrop-blur-sm" (click)="showModal = false">
        <div class="sheet w-full sm:max-w-md animate-slide-up" (click)="$event.stopPropagation()">
          <h3 class="text-lg font-semibold text-white mb-4">{{ editing ? 'Editar' : 'Nuevo' }} momento del día</h3>
          <div class="space-y-4">
            <div>
              <label class="block text-sm font-medium text-slate-300 mb-1.5">Nombre</label>
              <input [(ngModel)]="formDisplayName" class="input-field" placeholder="Ej: Desayuno">
            </div>
            <div>
              <label class="block text-sm font-medium text-slate-300 mb-1.5">Emoji</label>
              <div class="flex flex-wrap gap-2">
                <button *ngFor="let e of emojiOptions" (click)="formEmoji = e"
                        [ngClass]="formEmoji === e ? 'ring-2 ring-sky-400 bg-sky-500/20' : 'bg-slate-800/40 hover:bg-slate-700/40'"
                        class="w-10 h-10 rounded-xl flex items-center justify-center text-xl transition-all">{{ e }}</button>
              </div>
            </div>
          </div>
          <div class="flex gap-2 mt-6">
            <button (click)="showModal = false" class="btn-secondary flex-1">Cancelar</button>
            <button (click)="saveMealTime()" class="btn-primary flex-1" [disabled]="!formDisplayName.trim()">{{ editing ? 'Guardar' : 'Añadir' }}</button>
          </div>
        </div>
      </div>

      <div *ngIf="loading" class="flex items-center justify-center py-20">
        <span class="material-icons-round text-4xl text-sky-400 animate-spin">refresh</span>
      </div>
    </div>
  `
})
export class MealTimesComponent implements OnInit {
  mealTimes: MealTime[] = [];
  loading = true;
  showModal = false;
  editing: MealTime | null = null;
  formDisplayName = '';
  formEmoji = '🍽️';
  dragIndex: number | null = null;

  emojiOptions = ['🍽️', '🌙', '☀️', '🌅', '🍳', '🥗', '🍕', '☕', '🥐', '🍰', '🫖', '🥤', '🍎', '🥪'];

  constructor(
    private supabase: SupabaseService,
    private confirmService: ConfirmModalService,
    private toast: ToastService,
  ) {}

  async ngOnInit() {
    try {
      this.mealTimes = await this.supabase.getMealTimes();
    } catch (err) {
      this.toast.error('No se pudieron cargar', err);
    } finally {
      this.loading = false;
    }
  }

  openAddModal() {
    this.editing = null;
    this.formDisplayName = '';
    this.formEmoji = '🍽️';
    this.showModal = true;
  }

  openEditModal(mt: MealTime) {
    this.editing = mt;
    this.formDisplayName = mt.display_name;
    this.formEmoji = mt.emoji;
    this.showModal = true;
  }

  async createDefaults() {
    try {
      for (const mt of DEFAULT_MEAL_TIMES) this.mealTimes.push(await this.supabase.addMealTime(mt));
    } catch (err) {
      this.toast.error('No se pudieron crear', err);
    }
  }

  async saveMealTime() {
    const displayName = this.formDisplayName.trim();
    if (!displayName) return;
    try {
      if (this.editing?.id) {
        const updated = await this.supabase.updateMealTime(this.editing.id, { display_name: displayName, emoji: this.formEmoji });
        const idx = this.mealTimes.findIndex(t => t.id === this.editing!.id);
        if (idx >= 0) this.mealTimes[idx] = updated;
      } else {
        // The internal name is what meals reference; generate a unique one from the display name.
        let name = slugify(displayName) || 'momento';
        let n = 2;
        const base = name;
        while (this.mealTimes.some(t => t.name === name)) name = `${base}_${n++}`;
        const created = await this.supabase.addMealTime({
          name, display_name: displayName, emoji: this.formEmoji, order_index: this.mealTimes.length,
        });
        this.mealTimes.push(created);
      }
      this.showModal = false;
    } catch (err) {
      this.toast.error('No se pudo guardar', err);
    }
  }

  async deleteMealTime(mt: MealTime) {
    const ok = await this.confirmService.confirm({
      title: 'Eliminar momento del día',
      message: `¿Eliminar "${mt.display_name}"? Las comidas asociadas no se borran, pero dejarán de salir en el menú.`,
      confirmText: 'Eliminar',
      danger: true
    });
    if (!ok) return;
    try {
      await this.supabase.deleteMealTime(mt.id!);
      this.mealTimes = this.mealTimes.filter(t => t.id !== mt.id);
    } catch (err) {
      this.toast.error('No se pudo eliminar', err);
    }
  }

  async move(index: number, delta: number) {
    await this.reorder(index, index + delta);
  }

  async onDrop(target: number) {
    if (this.dragIndex !== null) await this.reorder(this.dragIndex, target);
    this.dragIndex = null;
  }

  private async reorder(from: number, to: number) {
    if (from === to || to < 0 || to >= this.mealTimes.length) return;
    const [item] = this.mealTimes.splice(from, 1);
    this.mealTimes.splice(to, 0, item);
    try {
      await Promise.all(this.mealTimes.map((mt, i) => {
        if (mt.order_index === i) return null;
        mt.order_index = i;
        return this.supabase.updateMealTime(mt.id!, { order_index: i });
      }));
    } catch (err) {
      this.toast.error('No se pudo guardar el orden', err);
    }
  }
}
