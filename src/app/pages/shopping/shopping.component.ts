import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { SupabaseService } from '../../services/supabase.service';
import { ShoppingService, NewItem } from '../../services/shopping.service';
import { ToastService } from '../../components/toast/toast.service';
import { ConfirmModalService } from '../../components/confirm-modal/confirm-modal.service';
import { ShareSheetComponent } from '../../components/share-sheet/share-sheet.component';
import { ShoppingTabsComponent } from '../../components/shopping-tabs/shopping-tabs.component';
import { PantryService } from '../../services/pantry.service';
import { UserProfile } from '../../models/meal.model';
import {
  ShoppingItem, SHOPPING_CATEGORIES, ShoppingCategory, ListPerson,
  guessCategory, getCategory, parseItemText, sameItem, capitalize
} from '../../models/shopping.model';

interface CategoryGroup {
  category: ShoppingCategory;
  items: ShoppingItem[];
}

@Component({
  selector: 'app-shopping',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, ShareSheetComponent, ShoppingTabsComponent],
  template: `
    <div class="space-y-4 animate-fade-in pb-4 max-w-2xl mx-auto">
      <app-shopping-tabs></app-shopping-tabs>

      <!-- Header -->
      <div class="flex items-start justify-between gap-3">
        <div class="min-w-0">
          <h1 class="page-title">
            <span class="material-icons-round text-sky-400">shopping_cart</span>
            Lista de la compra
          </h1>
          <p class="text-slate-400 text-sm mt-1">
            <ng-container *ngIf="shop.items.length; else emptyHint">
              {{ pendingCount }} pendiente{{ pendingCount === 1 ? '' : 's' }}<span *ngIf="checkedItems.length"> · {{ checkedItems.length }} en el carrito</span>
            </ng-container>
            <ng-template #emptyHint>Apunta lo que necesitas comprar</ng-template>
          </p>
        </div>
        <div class="flex gap-1 flex-shrink-0">
          <button *ngIf="shop.mode === 'remote'" (click)="openPeople()" class="icon-btn relative" title="Compartir en tiempo real" aria-label="Compartir en tiempo real"
                  [ngClass]="{ '!text-emerald-400': shop.isShared }">
            <span class="material-icons-round">{{ shop.isShared ? 'group' : 'group_add' }}</span>
          </button>
          <button (click)="showShare = true" [disabled]="pendingCount === 0" class="icon-btn" title="Enviar copia" aria-label="Enviar copia">
            <span class="material-icons-round">share</span>
          </button>
          <button (click)="clearAll()" [disabled]="shop.items.length === 0" class="icon-btn hover:!text-red-400" title="Vaciar lista" aria-label="Vaciar lista">
            <span class="material-icons-round">delete_sweep</span>
          </button>
        </div>
      </div>

      <!-- Invitations -->
      <div *ngFor="let inv of shop.invitations" class="rounded-xl p-3 bg-emerald-500/10 border border-emerald-500/25 flex flex-col sm:flex-row sm:items-center gap-3 animate-slide-up">
        <div class="flex items-center gap-3 flex-1 min-w-0">
          <div class="avatar w-10 h-10 text-sm">{{ inv.name.charAt(0).toUpperCase() }}</div>
          <p class="text-sm text-slate-200"><b>{{ inv.name }}</b> te invita a compartir su lista de la compra. Veréis los cambios al instante.</p>
        </div>
        <div class="flex gap-2 flex-shrink-0">
          <button (click)="respond(inv, false)" [disabled]="busy" class="btn-secondary flex-1 text-sm">Ahora no</button>
          <button (click)="respond(inv, true)" [disabled]="busy" class="btn-primary flex-1 text-sm">Unirme</button>
        </div>
      </div>

      <!-- Shared status -->
      <button *ngIf="shop.isShared" (click)="openPeople()" class="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-800/40 text-left">
        <span class="relative flex w-2.5 h-2.5 flex-shrink-0">
          <span *ngIf="shop.live" class="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60"></span>
          <span class="relative inline-flex rounded-full w-2.5 h-2.5" [ngClass]="shop.live ? 'bg-emerald-400' : 'bg-slate-500'"></span>
        </span>
        <span class="text-xs text-slate-300 flex-1 min-w-0 truncate">
          {{ shop.isMine ? 'Compartida con ' + memberNames : 'Lista de ' + (shop.owner?.name || '…') + (otherMembers ? ' · también ' + otherMembers : '') }}
        </span>
        <span class="text-[11px] text-slate-500">{{ shop.live ? 'en directo' : 'conectando…' }}</span>
      </button>

      <div *ngIf="shop.mode === 'local'" class="text-xs text-amber-300/90 bg-amber-500/10 border border-amber-500/20 rounded-xl px-3 py-2 flex gap-2">
        <span class="material-icons-round text-base">cloud_off</span>
        <span>La lista se guarda solo en este dispositivo. Para sincronizarla y compartirla en tiempo real, aplica las migraciones de <code>supabase/migrations</code>.</span>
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
            <button *ngFor="let s of shop.staples" (click)="toggleStapleItem(s)"
                    class="chip" [ngClass]="{ 'chip-active': hasPending(s) }">
              <span class="material-icons-round text-sm">{{ hasPending(s) ? 'check' : 'add' }}</span>{{ s }}
              <span *ngIf="shop.isRecurring(s)" class="material-icons-round text-xs text-emerald-400" title="Cada semana">autorenew</span>
            </button>
            <span *ngIf="shop.staples.length === 0" class="text-xs text-slate-500 py-1.5">Añade cosas que compras siempre</span>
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
                  <span *ngIf="shop.isRecurring(item.name)" class="material-icons-round text-xs text-emerald-400/80 ml-1 align-middle" title="Cada semana">autorenew</span>
                  <span *ngIf="item.quantity" class="ml-1.5 text-xs text-sky-300/80 bg-sky-500/10 px-1.5 py-0.5 rounded">{{ item.quantity }}</span>
                  <span *ngIf="itemNote(item) as note" class="block text-[11px] text-slate-500 truncate">{{ note }}</span>
                </span>
              </button>
              <button (click)="openEdit(item)" class="icon-btn !w-9 !h-9" aria-label="Editar">
                <span class="material-icons-round text-lg">more_vert</span>
              </button>
            </li>
          </ul>
        </div>
      </div>

      <!-- Empty states -->
      <div *ngIf="shop.loaded && shop.items.length === 0" class="text-center py-10 px-4">
        <span class="material-icons-round text-5xl text-slate-600">shopping_basket</span>
        <p class="text-slate-300 mt-2 font-medium">La lista está vacía</p>
        <p class="text-slate-500 text-sm mt-1">Escribe arriba lo que necesitas, toca un básico o trae los ingredientes del menú.</p>
      </div>
      <div *ngIf="shop.loaded && shop.items.length > 0 && pendingCount === 0" class="text-center py-6">
        <span class="material-icons-round text-4xl text-emerald-400">task_alt</span>
        <p class="text-slate-300 mt-1">¡Lo tenéis todo!</p>
      </div>

      <!-- Checked items -->
      <div *ngIf="checkedItems.length > 0" class="glass-card !rounded-xl overflow-hidden hover:!translate-y-0 opacity-80">
        <div class="flex items-center justify-between px-4 pt-3 pb-1">
          <p class="section-title flex items-center gap-1.5">
            <span class="material-icons-round text-sm">shopping_cart_checkout</span>
            En el carrito ({{ checkedItems.length }})
          </p>
          <div class="flex items-center gap-3">
            <button (click)="clearChecked()" class="text-xs text-red-300/80 hover:text-red-300">Quitar</button>
            <button (click)="storeChecked()" class="text-xs font-medium text-emerald-300 hover:text-emerald-200 flex items-center gap-1"
                    title="Pasar lo comprado al inventario de casa">
              <span class="material-icons-round text-sm">kitchen</span> Guardar en casa
            </button>
          </div>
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

      <div *ngIf="!shop.loaded" class="flex items-center justify-center py-20">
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
            <div class="flex flex-wrap gap-2">
              <button (click)="toggleStaple(editName)" class="chip">
                <span class="material-icons-round text-sm text-amber-300">{{ isStaple(editName) ? 'star' : 'star_border' }}</span>
                {{ isStaple(editName) ? 'Está en tus básicos' : 'Guardar como básico' }}
              </button>
              <button (click)="setRecurring(editName, !shop.isRecurring(editName))" class="chip"
                      [ngClass]="shop.isRecurring(editName) ? '!bg-emerald-500/15 !text-emerald-300 !border-emerald-500/30' : ''">
                <span class="material-icons-round text-sm">autorenew</span>
                {{ shop.isRecurring(editName) ? 'Se añade cada semana' : 'Añadir cada semana' }}
              </button>
            </div>
          </div>
          <div class="flex gap-2 mt-6">
            <button (click)="removeItem(editing)" class="btn-danger flex items-center gap-1" aria-label="Eliminar">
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
          <p class="text-xs text-slate-400 mb-4">Cosas que compras a menudo, para añadirlas con un toque.
            Las marcadas con <span class="material-icons-round text-xs align-middle text-emerald-400">autorenew</span> <b class="text-slate-300">Cada semana</b> se añaden solas a la lista al empezar cada semana.</p>
          <form (ngSubmit)="addStaple()" class="flex gap-2 mb-3">
            <input [(ngModel)]="newStaple" name="newStaple" class="input-field flex-1" placeholder="Ej: Patatas de bolsa">
            <button type="submit" [disabled]="!newStaple.trim()" class="btn-primary !px-4" aria-label="Añadir básico"><span class="material-icons-round">add</span></button>
          </form>
          <ul class="overflow-y-auto flex-1 space-y-1">
            <li *ngFor="let s of shop.staples; let i = index" class="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-800/40">
              <span class="text-base">{{ getCategory(guessCategory(s)).emoji }}</span>
              <span class="flex-1 text-sm text-slate-200 min-w-0 truncate">{{ s }}</span>
              <button (click)="setRecurring(s, !shop.isRecurring(s))" class="chip !py-1"
                      [ngClass]="shop.isRecurring(s) ? '!bg-emerald-500/15 !text-emerald-300 !border-emerald-500/30' : ''">
                <span class="material-icons-round text-sm">autorenew</span>Cada semana
              </button>
              <button (click)="removeStaple(i)" class="icon-btn !w-8 !h-8 hover:!text-red-400" aria-label="Quitar"><span class="material-icons-round text-lg">close</span></button>
            </li>
          </ul>
        </div>
      </div>

      <!-- People / real-time sharing sheet -->
      <div *ngIf="showPeople" class="fixed inset-0 z-[60] flex items-end sm:items-center justify-center sm:p-4 bg-black/60 backdrop-blur-sm" (click)="showPeople = false">
        <div class="sheet w-full sm:max-w-md animate-slide-up max-h-[85vh] flex flex-col" (click)="$event.stopPropagation()">
          <div class="flex items-center justify-between mb-1 flex-shrink-0">
            <h3 class="text-lg font-semibold text-white">Lista compartida</h3>
            <button (click)="showPeople = false" class="icon-btn" aria-label="Cerrar"><span class="material-icons-round">close</span></button>
          </div>
          <p class="text-xs text-slate-400 mb-4 flex-shrink-0">Todos editáis la misma lista y veis al instante lo que añade o marca cada uno. Ideal para la pareja o la familia.</p>

          <div class="overflow-y-auto flex-1 space-y-4">
            <!-- I'm a guest in someone else's list -->
            <ng-container *ngIf="!shop.isMine">
              <div>
                <p class="section-title mb-2">En esta lista</p>
                <div class="space-y-1">
                  <div *ngIf="shop.owner" class="flex items-center gap-3 p-2 rounded-xl bg-slate-800/40">
                    <div class="avatar w-9 h-9 text-sm">{{ shop.owner.name.charAt(0).toUpperCase() }}</div>
                    <span class="flex-1 text-sm text-slate-200">{{ shop.owner.name }}</span>
                    <span class="text-[11px] text-slate-500">creó la lista</span>
                  </div>
                  <div *ngFor="let m of shop.members" class="flex items-center gap-3 p-2 rounded-xl bg-slate-800/40">
                    <div class="avatar w-9 h-9 text-sm">{{ m.name.charAt(0).toUpperCase() }}</div>
                    <span class="flex-1 text-sm text-slate-200">{{ m.name }}</span>
                  </div>
                  <div class="flex items-center gap-3 p-2 rounded-xl bg-slate-800/40">
                    <div class="avatar w-9 h-9 text-sm">T</div>
                    <span class="flex-1 text-sm text-slate-200">Tú</span>
                  </div>
                </div>
              </div>
              <button (click)="leave()" [disabled]="busy" class="btn-danger w-full flex items-center justify-center gap-2">
                <span class="material-icons-round text-lg">logout</span> Salir y volver a mi lista
              </button>
            </ng-container>

            <!-- My own list -->
            <ng-container *ngIf="shop.isMine">
              <div *ngIf="shop.members.length || shop.invited.length">
                <p class="section-title mb-2">Compartida con</p>
                <div class="space-y-1">
                  <div *ngFor="let m of shop.members" class="flex items-center gap-3 p-2 rounded-xl bg-slate-800/40">
                    <div class="avatar w-9 h-9 text-sm">{{ m.name.charAt(0).toUpperCase() }}</div>
                    <span class="flex-1 text-sm text-slate-200">{{ m.name }}</span>
                    <button (click)="removePerson(m, false)" [disabled]="busy" class="icon-btn !w-8 !h-8 hover:!text-red-400" aria-label="Quitar"><span class="material-icons-round text-lg">close</span></button>
                  </div>
                  <div *ngFor="let m of shop.invited" class="flex items-center gap-3 p-2 rounded-xl bg-slate-800/40">
                    <div class="avatar w-9 h-9 text-sm opacity-60">{{ m.name.charAt(0).toUpperCase() }}</div>
                    <span class="flex-1 min-w-0">
                      <span class="block text-sm text-slate-300 truncate">{{ m.name }}</span>
                      <span class="block text-[11px] text-amber-400">Invitación pendiente</span>
                    </span>
                    <button (click)="removePerson(m, true)" [disabled]="busy" class="icon-btn !w-8 !h-8 hover:!text-red-400" aria-label="Cancelar invitación"><span class="material-icons-round text-lg">close</span></button>
                  </div>
                </div>
              </div>

              <div>
                <p class="section-title mb-2">Invitar a un amigo</p>
                <div *ngIf="friendsLoading" class="text-sm text-slate-500 py-3 text-center">Cargando amigos…</div>
                <div *ngIf="!friendsLoading" class="space-y-1">
                  <div *ngFor="let f of invitableFriends" class="flex items-center gap-3 p-2 rounded-xl hover:bg-white/5">
                    <div class="avatar w-9 h-9 text-sm">{{ (f.display_name || f.email || '?').charAt(0).toUpperCase() }}</div>
                    <span class="flex-1 text-sm text-slate-200 truncate">{{ f.display_name || f.email }}</span>
                    <button (click)="invite(f)" [disabled]="busy" class="btn-secondary !py-1.5 text-sm flex items-center gap-1">
                      <span class="material-icons-round text-base">person_add</span> Invitar
                    </button>
                  </div>
                  <p *ngIf="invitableFriends.length === 0" class="text-sm text-slate-500 text-center py-3">
                    <ng-container *ngIf="friends.length === 0; else allInvited">
                      Primero añade a tu pareja o familia como amigos.
                      <a routerLink="/friends" class="text-sky-400 font-medium">Ir a Amigos</a>
                    </ng-container>
                    <ng-template #allInvited>Ya has invitado a todos tus amigos.</ng-template>
                  </p>
                </div>
              </div>
            </ng-container>
          </div>
        </div>
      </div>

      <app-share-sheet *ngIf="showShare"
                       title="Enviar una copia"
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
  syncing = false;
  busy = false;
  newItemText = '';
  showShare = false;
  showStaples = false;
  showPeople = false;
  newStaple = '';

  editing: ShoppingItem | null = null;
  editName = '';
  editQty = '';
  editCategory = 'otros';

  friends: UserProfile[] = [];
  friendsLoading = false;

  categories = SHOPPING_CATEGORIES;
  getCategory = getCategory;
  guessCategory = guessCategory;

  pendingGroups: CategoryGroup[] = [];
  checkedItems: ShoppingItem[] = [];
  pendingCount = 0;

  private sub?: Subscription;

  constructor(
    public shop: ShoppingService,
    private pantry: PantryService,
    private supabase: SupabaseService,
    private toast: ToastService,
    private confirm: ConfirmModalService,
    private route: ActivatedRoute,
    private router: Router,
  ) {}

  async ngOnInit() {
    this.sub = this.shop.changes$.subscribe(() => this.refreshView());
    this.refreshView();
    try {
      await this.shop.start();
      if (this.shop.autoAdded > 0) {
        this.toast.success(`Nueva semana: añadido${this.shop.autoAdded === 1 ? '' : 's'} ${this.shop.autoAdded} artículo${this.shop.autoAdded === 1 ? '' : 's'} de cada semana`);
      }
    } catch (err) {
      this.toast.error('No se pudo cargar la lista', err);
    }
    if (this.route.snapshot.queryParamMap.get('fromMenu')) {
      this.router.navigate([], { queryParams: {}, replaceUrl: true });
      await this.syncFromMenu();
    }
  }

  ngOnDestroy() {
    this.sub?.unsubscribe();
    this.shop.stop();
  }

  // ───────── Items ─────────
  private async run(task: () => Promise<unknown>, errorMsg = 'No se pudo guardar el cambio') {
    try {
      await task();
    } catch (err) {
      this.toast.error(errorMsg, err);
      // Resync with the server so the screen doesn't show something that wasn't saved.
      this.shop.load().catch(() => {});
    }
  }

  async addFromInput() {
    // Several at once: "leche, pan, huevos"
    const parts = this.newItemText.split(/[,;\n]+/).map(p => p.trim()).filter(Boolean);
    this.newItemText = '';
    await this.run(async () => {
      const added = await this.shop.add(parts.map(p => parseItemText(p)));
      if (added === 0 && parts.length > 0) this.toast.info('Ya estaba en la lista');
    });
  }

  toggle(item: ShoppingItem) {
    this.run(() => this.shop.update(item, { checked: !item.checked }));
  }

  hasPending(name: string): boolean {
    return this.shop.items.some(i => !i.checked && sameItem(i.name, name));
  }

  itemNote(item: ShoppingItem): string {
    const parts: string[] = [];
    if (item.for_meals?.length) parts.push('Para: ' + item.for_meals.join(', '));
    if (this.shop.isShared && item.added_by && item.added_by !== this.shop.me) {
      const who = this.shop.personName(item.added_by);
      if (who) parts.push('añadido por ' + who);
    }
    return parts.join(' · ');
  }

  openEdit(item: ShoppingItem) {
    this.editing = item;
    this.editName = item.name;
    this.editQty = item.quantity || '';
    this.editCategory = item.category;
  }

  saveEdit() {
    const item = this.editing;
    if (!item || !this.editName.trim()) return;
    this.editing = null;
    this.run(() => this.shop.update(item, {
      name: capitalize(this.editName),
      quantity: this.editQty.trim() || undefined,
      category: this.editCategory,
    }));
  }

  removeItem(item: ShoppingItem) {
    this.editing = null;
    this.run(() => this.shop.remove([item.id]));
  }

  /** Bought: move the ticked items to the home inventory and off the list. */
  storeChecked() {
    const items = [...this.checkedItems];
    if (!items.length) return;
    this.run(async () => {
      if (!this.pantry.loaded) await this.pantry.load();
      await this.pantry.add(items.map(i => ({ name: i.name, quantity: i.quantity, category: i.category })));
      await this.shop.remove(items.map(i => i.id));
      this.toast.success(`${items.length} artículo${items.length === 1 ? '' : 's'} guardado${items.length === 1 ? '' : 's'} en casa`);
    }, 'No se pudo guardar en casa');
  }

  clearChecked() {
    this.run(() => this.shop.remove(this.checkedItems.map(i => i.id)));
  }

  async clearAll() {
    const ok = await this.confirm.confirm({
      title: 'Vaciar lista',
      message: this.shop.isShared
        ? 'Se borrarán todos los artículos para todas las personas de la lista.'
        : '¿Borrar todos los artículos? Tus básicos se mantienen.',
      confirmText: 'Vaciar',
      danger: true,
    });
    if (!ok) return;
    this.run(() => this.shop.remove(this.shop.items.map(i => i.id)));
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
      // Replace pending items that came from MY menu earlier, so pressing again doesn't duplicate.
      const stale = this.shop.items.filter(i => i.source === 'menu' && !i.checked && (!i.added_by || i.added_by === this.shop.me));
      await this.shop.remove(stale.map(i => i.id));

      // What's already at home isn't bought again
      try { await this.pantry.load(); } catch { /* inventory unavailable: add everything */ }
      const atHome = new Set<string>();

      const toAdd: NewItem[] = [];
      let mealsWithoutIngredients = 0;
      for (const day of menu.days) {
        for (const entry of day.meals) {
          const meal = entry.meal_id ? byId.get(entry.meal_id) : undefined;
          if (!meal) continue;
          if (!meal.ingredients?.length) { mealsWithoutIngredients++; continue; }
          for (const ing of meal.ingredients) {
            const parsed = parseItemText(ing);
            if (this.pantry.has(ing)) { atHome.add(parsed.name); continue; }
            toAdd.push({ ...parsed, source: 'menu', forMeal: meal.name });
          }
        }
      }
      const added = await this.shop.add(toAdd);
      const homeNote = atHome.size ? ` (${atHome.size} ya los tienes en casa)` : '';
      if (added > 0) {
        this.toast.success(`Añadidos ${added} ingrediente${added === 1 ? '' : 's'} del menú${homeNote}`);
      } else if (atHome.size > 0) {
        this.toast.info(`Nada que comprar: ${atHome.size} ingrediente${atHome.size === 1 ? '' : 's'} ya los tienes en casa`);
      } else if (mealsWithoutIngredients > 0) {
        this.toast.info('Tus comidas aún no tienen ingredientes. Añádelos desde Comidas → editar.');
      } else {
        this.toast.info('Ya tienes en la lista todo lo del menú');
      }
    } catch (err) {
      this.toast.error('No se pudieron añadir los ingredientes', err);
    } finally {
      this.syncing = false;
    }
  }

  // ───────── Staples ─────────
  isStaple(name: string): boolean {
    return this.shop.staples.some(s => sameItem(s, name));
  }

  /** Staple chip tap: add the item, or take it off the list if it's already pending. */
  toggleStapleItem(name: string) {
    if (this.hasPending(name)) {
      const ids = this.shop.items.filter(i => !i.checked && sameItem(i.name, name)).map(i => i.id);
      this.run(() => this.shop.remove(ids));
    } else {
      this.run(() => this.shop.add([{ name }]));
    }
  }

  /** Star in the edit sheet: add/remove the name from my staples. */
  toggleStaple(name: string) {
    if (!name.trim()) return;
    if (this.isStaple(name)) {
      this.run(() => this.shop.savePrefs({
        staples: this.shop.staples.filter(s => !sameItem(s, name)),
        recurring: this.shop.recurring.filter(r => !sameItem(r, name)),
      }));
    } else {
      this.run(() => this.shop.savePrefs({ staples: [...this.shop.staples, capitalize(name)] }));
    }
  }

  openStaples() {
    this.newStaple = '';
    this.showStaples = true;
  }

  addStaple() {
    const name = capitalize(this.newStaple);
    this.newStaple = '';
    if (!name || this.isStaple(name)) return;
    this.run(() => this.shop.savePrefs({ staples: [...this.shop.staples, name] }));
  }

  removeStaple(index: number) {
    const name = this.shop.staples[index];
    this.run(() => this.shop.savePrefs({
      staples: this.shop.staples.filter((_, i) => i !== index),
      recurring: this.shop.recurring.filter(r => !sameItem(r, name)),
    }));
  }

  setRecurring(name: string, on: boolean) {
    if (!name.trim()) return;
    this.run(async () => {
      await this.shop.setRecurring(name, on);
      if (on) this.toast.success(`${capitalize(name)} se añadirá cada semana`);
    });
  }

  // ───────── Real-time sharing ─────────
  get memberNames(): string {
    return this.shop.members.map(m => m.name).join(', ') || '…';
  }

  get otherMembers(): string {
    return this.shop.members.map(m => m.name).join(', ');
  }

  get invitableFriends(): UserProfile[] {
    const taken = new Set([...this.shop.members, ...this.shop.invited].map(p => p.id));
    return this.friends.filter(f => !taken.has(f.id));
  }

  async openPeople() {
    this.showPeople = true;
    if (!this.shop.isMine || this.friends.length) return;
    this.friendsLoading = true;
    try {
      this.friends = await this.supabase.getFriends();
    } catch (err) {
      this.toast.error('No se pudieron cargar tus amigos', err);
    } finally {
      this.friendsLoading = false;
    }
  }

  private async busyRun(task: () => Promise<unknown>, okMsg: string, errMsg: string) {
    this.busy = true;
    try {
      await task();
      if (okMsg) this.toast.success(okMsg);
    } catch (err: any) {
      this.toast.error(err?.message && !/fetch/i.test(err.message) ? err.message : errMsg, err);
    } finally {
      this.busy = false;
    }
  }

  invite(friend: UserProfile) {
    this.busyRun(() => this.shop.invite(friend.id),
      `Invitación enviada a ${friend.display_name || friend.email}`, 'No se pudo invitar');
  }

  async removePerson(person: ListPerson, pending: boolean) {
    if (!pending) {
      const ok = await this.confirm.confirm({
        title: 'Dejar de compartir',
        message: `${person.name} dejará de ver tu lista.`,
        confirmText: 'Quitar',
        danger: true,
      });
      if (!ok) return;
    }
    this.busyRun(() => this.shop.removePerson(person.id), '', 'No se pudo quitar');
  }

  respond(inv: ListPerson, accept: boolean) {
    this.busyRun(() => this.shop.respond(inv.id, accept),
      accept ? `Ahora compartes la lista de ${inv.name}` : '', 'No se pudo responder a la invitación');
  }

  async leave() {
    const ok = await this.confirm.confirm({
      title: 'Salir de la lista compartida',
      message: `Dejarás de ver la lista de ${this.shop.owner?.name || 'tu amigo'} y volverás a la tuya.`,
      confirmText: 'Salir',
      danger: true,
    });
    if (!ok) return;
    this.showPeople = false;
    this.busyRun(() => this.shop.leave(), 'Has vuelto a tu lista', 'No se pudo salir de la lista');
  }

  // ───────── Copy-sharing (WhatsApp / send to friend) ─────────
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
      items: this.shop.items.filter(i => !i.checked).map(({ name, quantity, category }) => ({ name, quantity, category })),
    };
  }

  // ───────── View ─────────
  trackGroup = (_: number, g: CategoryGroup) => g.category.key;
  trackItem = (_: number, i: ShoppingItem) => i.id;

  private refreshView() {
    const pending = this.shop.items.filter(i => !i.checked);
    this.pendingCount = pending.length;
    this.pendingGroups = SHOPPING_CATEGORIES
      .map(category => ({
        category,
        items: pending.filter(i => getCategory(i.category).key === category.key)
          .sort((a, b) => a.name.localeCompare(b.name)),
      }))
      .filter(g => g.items.length > 0);
    this.checkedItems = this.shop.items.filter(i => i.checked);
  }
}
