import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { SupabaseService } from '../../services/supabase.service';
import { authErrorMessage } from '../../services/auth-errors';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <div class="min-h-screen flex items-center justify-center p-4">
      <div class="glass-card p-6 sm:p-8 w-full max-w-md animate-fade-in">
        <div class="text-center mb-8">
          <div class="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-sky-500 to-violet-500 mb-4">
            <span class="material-icons-round text-3xl text-white">person_add</span>
          </div>
          <h1 class="text-2xl font-bold text-white glow-text">Crear Cuenta</h1>
          <p class="text-slate-400 mt-2">Únete para planificar tus menús</p>
        </div>

        <div *ngIf="errorMsg" class="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
          {{ errorMsg }}
        </div>
        <div *ngIf="successMsg" class="mb-4 p-3 rounded-xl bg-green-500/10 border border-green-500/20 text-green-400 text-sm">
          {{ successMsg }}
        </div>

        <form (ngSubmit)="onRegister()" class="space-y-4">
          <div>
            <label class="block text-sm font-medium text-slate-300 mb-1.5">Nombre</label>
            <input type="text" [(ngModel)]="displayName" name="displayName" class="input-field" placeholder="Tu nombre" required>
          </div>
          <div>
            <label class="block text-sm font-medium text-slate-300 mb-1.5">Email</label>
            <input type="email" [(ngModel)]="email" name="email" class="input-field" placeholder="tu@email.com" autocomplete="email" inputmode="email" required>
          </div>
          <div>
            <label class="block text-sm font-medium text-slate-300 mb-1.5">Contraseña</label>
            <input type="password" [(ngModel)]="password" name="password" class="input-field" placeholder="Mínimo 6 caracteres" autocomplete="new-password" required minlength="6">
          </div>
          <button type="submit" [disabled]="loading" class="btn-primary w-full py-3 text-center flex items-center justify-center gap-2">
            <span *ngIf="loading" class="material-icons-round animate-spin text-lg">refresh</span>
            {{ loading ? 'Creando...' : 'Crear Cuenta' }}
          </button>
        </form>

        <p class="text-center text-slate-400 mt-6 text-sm">
          ¿Ya tienes cuenta?
          <a routerLink="/login" class="text-sky-400 hover:text-sky-300 font-medium">Inicia sesión</a>
        </p>
      </div>
    </div>
  `
})
export class RegisterComponent {
  displayName = '';
  email = '';
  password = '';
  loading = false;
  errorMsg = '';
  successMsg = '';

  constructor(private supabase: SupabaseService, private router: Router) {}

  async onRegister() {
    this.loading = true;
    this.errorMsg = '';
    this.successMsg = '';
    try {
      if (this.password.length < 6) throw new Error('La contraseña debe tener al menos 6 caracteres');
      const { session } = await this.supabase.signUp(this.email.trim(), this.password, this.displayName.trim());
      if (session) {
        // Email confirmation disabled: the user is already logged in.
        this.router.navigate(['/menu']);
        return;
      }
      this.successMsg = 'Cuenta creada. Revisa tu email para confirmarla y después inicia sesión.';
    } catch (err: any) {
      this.errorMsg = authErrorMessage(err, 'Error al crear la cuenta');
    } finally {
      this.loading = false;
    }
  }
}
