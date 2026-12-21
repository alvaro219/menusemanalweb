import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

/** "Lista | En casa" switch shown at the top of the shopping list and the pantry. */
@Component({
  selector: 'app-shopping-tabs',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  template: `
    <div class="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-800/40">
      <a routerLink="/shopping" routerLinkActive="!bg-sky-500/20 !text-sky-300" [routerLinkActiveOptions]="{ exact: true }"
         class="py-2 rounded-lg text-sm font-medium text-slate-400 hover:text-slate-300 flex items-center justify-center gap-1.5 transition-all">
        <span class="material-icons-round text-lg">shopping_cart</span> Lista
      </a>
      <a routerLink="/shopping/pantry" routerLinkActive="!bg-sky-500/20 !text-sky-300"
         class="py-2 rounded-lg text-sm font-medium text-slate-400 hover:text-slate-300 flex items-center justify-center gap-1.5 transition-all">
        <span class="material-icons-round text-lg">kitchen</span> En casa
      </a>
    </div>
  `
})
export class ShoppingTabsComponent {}
