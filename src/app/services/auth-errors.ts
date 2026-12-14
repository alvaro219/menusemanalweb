/** Translates the most common Supabase Auth errors to Spanish. */
export function authErrorMessage(err: any, fallback: string): string {
  const msg: string = err?.message || '';
  const map: [RegExp, string][] = [
    [/invalid login credentials/i, 'Email o contraseña incorrectos'],
    [/email not confirmed/i, 'Aún no has confirmado tu email. Revisa tu bandeja de entrada.'],
    [/user already registered/i, 'Ya existe una cuenta con ese email'],
    [/password should be at least/i, 'La contraseña debe tener al menos 6 caracteres'],
    [/unable to validate email|invalid email/i, 'El email no es válido'],
    [/rate limit|too many requests/i, 'Demasiados intentos. Espera un momento y vuelve a probar.'],
    [/failed to fetch|network/i, 'Sin conexión. Revisa tu internet.'],
  ];
  for (const [re, text] of map) if (re.test(msg)) return text;
  return msg || fallback;
}
