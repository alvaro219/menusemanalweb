import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ToastService } from './toast.service';

@Component({
  selector: 'app-toast',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="fixed z-[110] left-0 right-0 bottom-20 sm:bottom-6 flex flex-col items-center gap-2 px-4 pointer-events-none">
      <div *ngFor="let t of service.toasts"
           (click)="service.dismiss(t.id)"
           class="pointer-events-auto animate-slide-up max-w-sm w-full sm:w-auto px-4 py-3 rounded-xl shadow-lg backdrop-blur-md flex items-center gap-2 text-sm cursor-pointer"
           [ngClass]="{
             'bg-emerald-600/90 text-white': t.kind === 'success',
             'bg-red-600/90 text-white': t.kind === 'error',
             'bg-slate-700/95 text-slate-100': t.kind === 'info'
           }"
           role="status">
        <span class="material-icons-round text-lg">{{ t.kind === 'success' ? 'check_circle' : t.kind === 'error' ? 'error' : 'info' }}</span>
        <span>{{ t.message }}</span>
      </div>
    </div>
  `
})
export class ToastComponent {
  constructor(public service: ToastService) {}
}
