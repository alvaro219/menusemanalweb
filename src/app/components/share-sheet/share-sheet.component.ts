import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { SupabaseService } from '../../services/supabase.service';
import { ToastService } from '../toast/toast.service';
import { UserProfile } from '../../models/meal.model';

/**
 * Bottom sheet (mobile) / dialog (desktop) to share something:
 *  - as text (native share sheet, WhatsApp or clipboard) when `text` is given
 *  - with friends inside the app when `payload` is given
 */
@Component({
  selector: 'app-share-sheet',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <div class="fixed inset-0 z-[60] flex items-end sm:items-center justify-center sm:p-4 bg-black/60 backdrop-blur-sm" (click)="closed.emit()">
      <div class="sheet w-full sm:max-w-md max-h-[85vh] flex flex-col animate-slide-up" (click)="$event.stopPropagation()">
        <div class="flex items-center justify-between mb-4 flex-shrink-0">
          <div>
            <h3 class="text-lg font-semibold text-white">{{ title }}</h3>
            <p *ngIf="subtitle" class="text-xs text-slate-400 mt-0.5">{{ subtitle }}</p>
          </div>
          <button (click)="closed.emit()" class="icon-btn" aria-label="Cerrar">
            <span class="material-icons-round">close</span>
          </button>
        </div>

        <!-- Share as text -->
        <div *ngIf="text" class="grid grid-cols-3 gap-2 mb-4 flex-shrink-0">
          <button *ngIf="canNativeShare" (click)="nativeShare()" class="share-opt">
            <span class="material-icons-round">ios_share</span>
            <span>Compartir</span>
          </button>
          <a [href]="whatsappUrl" target="_blank" rel="noopener" class="share-opt">
            <span class="material-icons-round text-emerald-400">chat</span>
            <span>WhatsApp</span>
          </a>
          <button (click)="copy()" class="share-opt">
            <span class="material-icons-round">{{ copied ? 'check' : 'content_copy' }}</span>
            <span>{{ copied ? '¡Copiado!' : 'Copiar' }}</span>
          </button>
        </div>

        <!-- Share with friends in the app -->
        <ng-container *ngIf="payload">
          <p class="text-sm text-slate-400 mb-2 flex-shrink-0">Enviar a amigos de la app:</p>
          <div *ngIf="loading" class="py-6 text-center text-slate-500 text-sm">Cargando amigos…</div>
          <div *ngIf="!loading && friends.length > 0" class="flex flex-col flex-1 min-h-0">
            <div class="space-y-1.5 overflow-y-auto flex-1 pr-1">
              <button *ngFor="let f of friends" (click)="selected[f.id] = !selected[f.id]"
                      class="w-full flex items-center gap-3 p-2.5 rounded-xl transition-all text-left border"
                      [ngClass]="selected[f.id] ? 'bg-sky-500/15 border-sky-500/30' : 'hover:bg-white/5 border-transparent'">
                <div class="avatar w-9 h-9 text-sm">{{ (f.display_name || f.email || '?').charAt(0).toUpperCase() }}</div>
                <div class="flex-1 min-w-0">
                  <p class="text-sm text-slate-200 truncate">{{ f.display_name || f.email }}</p>
                  <p *ngIf="f.email && f.email !== f.display_name" class="text-xs text-slate-500 truncate">&#64;{{ f.email }}</p>
                </div>
                <span class="material-icons-round text-lg flex-shrink-0" [ngClass]="selected[f.id] ? 'text-sky-400' : 'text-slate-600'">
                  {{ selected[f.id] ? 'check_circle' : 'radio_button_unchecked' }}
                </span>
              </button>
            </div>
            <button (click)="send()" [disabled]="selectedIds.length === 0 || sending"
                    class="btn-primary w-full flex items-center justify-center gap-2 mt-3 flex-shrink-0">
              <span class="material-icons-round text-lg" [class.animate-spin]="sending">{{ sending ? 'refresh' : 'send' }}</span>
              {{ sending ? 'Enviando…' : selectedIds.length === 0 ? 'Elige a quién enviarlo' : 'Enviar a ' + selectedIds.length + (selectedIds.length === 1 ? ' amigo' : ' amigos') }}
            </button>
          </div>
          <div *ngIf="!loading && friends.length === 0" class="text-sm text-slate-500 text-center py-4">
            Aún no tienes amigos en la app.
            <a routerLink="/friends" (click)="closed.emit()" class="text-sky-400 font-medium">Añadir amigos</a>
          </div>
        </ng-container>
      </div>
    </div>
  `
})
export class ShareSheetComponent implements OnInit {
  @Input() title = 'Compartir';
  @Input() subtitle = '';
  /** Plain text version (for WhatsApp / clipboard). */
  @Input() text = '';
  /** Data stored in `shared_menus.menu_data` when sending to friends. */
  @Input() payload: any = null;
  /** Message shown after a successful send. */
  @Input() successMessage = '¡Enviado!';
  @Output() closed = new EventEmitter<void>();

  friends: UserProfile[] = [];
  selected: Record<string, boolean> = {};
  loading = false;
  sending = false;
  copied = false;
  canNativeShare = typeof navigator !== 'undefined' && !!(navigator as any).share;

  constructor(private supabase: SupabaseService, private toast: ToastService) {}

  async ngOnInit() {
    if (!this.payload) return;
    this.loading = true;
    try {
      this.friends = await this.supabase.getFriends();
    } catch (err) {
      this.toast.error('No se pudieron cargar tus amigos', err);
    } finally {
      this.loading = false;
    }
  }

  get selectedIds(): string[] {
    return Object.keys(this.selected).filter(id => this.selected[id]);
  }

  get whatsappUrl(): string {
    return 'https://wa.me/?text=' + encodeURIComponent(this.text);
  }

  async nativeShare() {
    try {
      await (navigator as any).share({ title: this.title, text: this.text });
    } catch { /* user cancelled */ }
  }

  async copy() {
    try {
      await navigator.clipboard.writeText(this.text);
      this.copied = true;
      setTimeout(() => this.copied = false, 2000);
    } catch (err) {
      this.toast.error('No se pudo copiar al portapapeles', err);
    }
  }

  async send() {
    const ids = this.selectedIds;
    if (ids.length === 0) return;
    this.sending = true;
    try {
      await this.supabase.shareWithFriends(ids, this.payload);
      this.toast.success(this.successMessage);
      this.closed.emit();
    } catch (err) {
      this.toast.error('No se pudo enviar', err);
    } finally {
      this.sending = false;
    }
  }
}
