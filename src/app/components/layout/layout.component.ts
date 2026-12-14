import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterOutlet, RouterLink, RouterLinkActive, Router, NavigationEnd } from '@angular/router';
import { Subscription, filter } from 'rxjs';
import { SupabaseService } from '../../services/supabase.service';
import { ThemeService } from '../../services/theme.service';
import { ShoppingService } from '../../services/shopping.service';
import { ConfirmModalService } from '../confirm-modal/confirm-modal.service';

interface NavItem {
  path: string;
  icon: string;
  label: string;
}

@Component({
  selector: 'app-layout',
  standalone: true,
  imports: [CommonModule, RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <div class="min-h-screen flex flex-col">
      <!-- Top bar -->
      <header class="glass sticky top-0 z-50 border-b border-sky-500/10" style="padding-top: env(safe-area-inset-top, 0px)">
        <div class="max-w-6xl mx-auto px-4 h-14 sm:h-16 flex items-center justify-between gap-4">
          <a routerLink="/menu" class="flex items-center gap-2.5 group flex-shrink-0">
            <div class="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-br from-sky-500 to-violet-500 flex items-center justify-center group-hover:scale-110 transition-transform">
              <span class="material-icons-round text-white text-xl">restaurant_menu</span>
            </div>
            <span class="text-base sm:text-lg font-bold text-white">Menú Semanal</span>
          </a>

          <!-- Desktop nav -->
          <nav class="hidden sm:flex items-center gap-1">
            <a *ngFor="let item of nav" [routerLink]="item.path" routerLinkActive="!text-sky-300 bg-sky-500/10"
               class="relative flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-medium text-slate-400 hover:text-slate-200 hover:bg-white/5 transition-all">
              <span class="material-icons-round text-lg">{{ item.icon }}</span>
              <span class="hidden md:inline">{{ item.label }}</span>
              <span *ngIf="badges[item.path]" class="nav-badge">{{ badges[item.path] }}</span>
            </a>
          </nav>

          <button (click)="logout()" class="icon-btn hover:!text-red-400" title="Cerrar sesión" aria-label="Cerrar sesión">
            <span class="material-icons-round">logout</span>
          </button>
        </div>
      </header>

      <!-- Content -->
      <main class="flex-1 max-w-6xl mx-auto w-full px-3 sm:px-4 py-4 sm:py-6 pb-28 sm:pb-8 overflow-x-hidden">
        <router-outlet></router-outlet>
      </main>

      <!-- Mobile bottom nav -->
      <nav class="sm:hidden glass fixed bottom-0 left-0 right-0 z-50 border-t border-sky-500/10 safe-area-bottom">
        <div class="grid grid-cols-5">
          <a *ngFor="let item of nav" [routerLink]="item.path" routerLinkActive="!text-sky-400"
             class="relative flex flex-col items-center gap-0.5 pt-2 pb-2.5 text-slate-500 transition-colors active:bg-white/5">
            <span class="material-icons-round text-[22px]">{{ item.icon }}</span>
            <span class="text-[10px] font-medium">{{ item.label }}</span>
            <span *ngIf="badges[item.path]" class="nav-badge !top-1 !right-[calc(50%-20px)]">{{ badges[item.path] }}</span>
          </a>
        </div>
      </nav>
    </div>
  `,
  styles: [`
    .nav-badge {
      position: absolute; top: 2px; right: 2px;
      min-width: 18px; height: 18px; padding: 0 4px;
      border-radius: 9999px; background: #ef4444; color: white;
      font-size: 10px; font-weight: 700; line-height: 18px; text-align: center;
    }
  `]
})
export class LayoutComponent implements OnInit, OnDestroy {
  nav: NavItem[] = [
    { path: '/menu', icon: 'calendar_month', label: 'Menú' },
    { path: '/meals', icon: 'lunch_dining', label: 'Comidas' },
    { path: '/shopping', icon: 'shopping_cart', label: 'Compra' },
    { path: '/friends', icon: 'people', label: 'Amigos' },
    { path: '/config', icon: 'settings', label: 'Ajustes' },
  ];
  /** Counters shown on the nav: friend requests and shopping-list invitations. */
  badges: Record<string, number> = {};
  private sub?: Subscription;

  constructor(
    private supabase: SupabaseService,
    private router: Router,
    private themeService: ThemeService,
    private confirm: ConfirmModalService,
    private shopping: ShoppingService,
  ) {}

  ngOnInit() {
    this.themeService.loadTheme();
    this.refreshBadge();
    // Refresh the friend-request badge whenever the user navigates.
    this.sub = this.router.events
      .pipe(filter(e => e instanceof NavigationEnd))
      .subscribe(() => this.refreshBadge());
  }

  ngOnDestroy() {
    this.sub?.unsubscribe();
  }

  private async refreshBadge() {
    const [requests, invites] = await Promise.all([
      this.supabase.getPendingRequestsCount(),
      this.shopping.countInvitations(),
    ]);
    this.badges = { '/friends': requests, '/shopping': invites };
  }

  async logout() {
    const ok = await this.confirm.confirm({
      title: 'Cerrar sesión',
      message: '¿Seguro que quieres salir?',
      confirmText: 'Salir',
    });
    if (!ok) return;
    await this.supabase.signOut();
    this.router.navigate(['/login']);
  }
}
