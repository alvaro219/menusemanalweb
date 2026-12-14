import { Injectable } from '@angular/core';

export interface Toast {
  id: number;
  message: string;
  kind: 'success' | 'error' | 'info';
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  toasts: Toast[] = [];
  private nextId = 1;

  success(message: string) { this.show(message, 'success'); }
  info(message: string) { this.show(message, 'info'); }

  /** Shows an error to the user and logs the technical detail to the console. */
  error(message: string, err?: unknown) {
    if (err) console.error(message, err);
    this.show(message, 'error', 5000);
  }

  dismiss(id: number) {
    this.toasts = this.toasts.filter(t => t.id !== id);
  }

  private show(message: string, kind: Toast['kind'], duration = 2500) {
    const id = this.nextId++;
    this.toasts = [...this.toasts.slice(-2), { id, message, kind }];
    setTimeout(() => this.dismiss(id), duration);
  }
}
