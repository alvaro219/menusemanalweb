# 🍽️ Menú Semanal Web

Aplicación web para generar y gestionar menús semanales de comida. Permite aleatorizar comidas, seleccionarlas manualmente, marcarlas como favoritas, personalizar tipos y tiempos de comida, y compartir menús con amigos.

## Stack Tecnológico

- **Frontend**: Angular 17 + TailwindCSS + TypeScript
- **Backend**: PHP REST API
- **Base de Datos**: Supabase (PostgreSQL)
- **Auth**: Supabase Auth
- **Deploy**: GitHub Pages

## Configuración

### 1. Supabase

1. Crea un proyecto en [supabase.com](https://supabase.com)
2. Ejecuta el script `supabase-schema.sql` en el SQL Editor de Supabase
3. Copia tu **URL** y **anon key** del proyecto

### 2. Configurar credenciales

Edita `src/environments/environment.ts` y `environment.prod.ts`:

```typescript
export const environment = {
  production: false,
  supabaseUrl: 'https://TU-PROYECTO.supabase.co',
  supabaseKey: 'TU-ANON-KEY',
};
```

### 3. Instalar y ejecutar

```bash
npm install
ng serve
```

La app estará en `http://localhost:4200`

### 4. Build para producción

```bash
ng build --configuration=production --base-href /menusemanalweb/
```

### 5. Deploy a GitHub Pages

El proyecto incluye un workflow de GitHub Actions (`.github/workflows/deploy.yml`) que despliega automáticamente al hacer push a `main`/`master`.

**URL**: https://alvaro219.github.io/menusemanalweb/

## Funcionalidades

- **Menú de la semana**: genera un menú al azar (lunes a viernes, con fin de semana opcional) respetando la variedad de tipos configurada. Los favoritos salen más a menudo.
  - Toca una comida para elegir otra, buscarla o escribir algo libre (`Sobras`, `Cena fuera`…).
  - 🔀 otra al azar · ⇅ intercambiar con otro día (dos toques, funciona en móvil; en PC también se puede arrastrar) · ❤️ favorito.
  - Vista resumen en tabla, y el día de hoy resaltado.
- **Lista de la compra**:
  - Añade cualquier cosa, sea comida o no (patatas de bolsa, leche, especias, detergente…). Acepta varias a la vez separadas por comas y cantidades (`2 kg patatas`, `cerveza x6`).
  - Se ordena sola por secciones del súper (fruta y verdura, lácteos, despensa, especias, limpieza…). La sección se puede cambiar a mano.
  - **Básicos**: lo que compras siempre, a un toque.
  - **Cada semana** (recurrentes): marca básicos como agua o leche y se añaden solos a la lista al empezar cada semana. Cada usuario tiene los suyos.
  - **Compartida en tiempo real**: invita a tu pareja o familia (deben ser amigos en la app). Todos editáis la misma lista y veis al instante lo que añade o marca cada uno.
  - **Guardar en casa**: lo tachado en el carrito pasa al inventario con un toque.
  - Al traer los ingredientes del menú, no se añade lo que ya tienes en casa.
- **En casa (inventario)**: pestaña dentro de Compra. Lo que queda en casa, con cantidad y fecha de caducidad opcionales, agrupado por secciones y con aviso de lo que caduca pronto. «Se acabó» lo quita y lo pasa a la lista de la compra. Se comparte con el mismo hogar que la lista.
- **Menú que aprovecha lo de casa** (🏠, activable): al generar se priorizan las comidas cuyos ingredientes tienes, primero lo que caduca pronto, y se reparte para no gastar el mismo ingrediente en varias comidas. Cada comida muestra cuántos de sus ingredientes hay en casa.
- **Hecha** (✓ en cada comida del menú): al cocinarla, quita del inventario los ingredientes gastados (puedes desmarcar lo que aún queda) y, si quieres, los añade a la lista de la compra.
  - **Ingredientes del menú**: añade lo que necesitan las comidas de la semana (se puede pulsar de nuevo sin duplicar).
  - Marca lo que ya está en el carrito y compártela por WhatsApp, copiándola o enviándola a un amigo de la app.
- **Comidas**: biblioteca con ingredientes, momento del día (o *Cualquiera*), tipo, favoritas y opción de ocultarlas del generador.
  - **Días preferidos** (📌, uno o varios): al generar, la comida sale en uno de ellos. Si coinciden varias, el reparto es al azar (primero las que tienen menos opciones) y, si todos sus días están ocupados, va a otro día libre.
- **Amigos**: búsqueda por usuario, solicitudes y bandeja de lo recibido (menús, comidas y listas de la compra, que se pueden importar).
- **Ajustes**: perfil, momentos del día, tipos de comida, variedad al generar y colores.

## Migraciones de base de datos

Ejecuta en **Supabase → SQL Editor** (son idempotentes). Basta con el segundo, que ya incluye lo del primero:

1. `supabase/migrations/20261214_shopping_list.sql`: columna `meals.ingredients` y tabla `shopping_lists`.
2. `supabase/migrations/20261215_shared_shopping_list.sql`: tabla `shopping_items` (un artículo por fila), miembros e invitaciones, recurrentes, funciones RPC y publicación Realtime.
3. `supabase/migrations/20261216_meal_preferred_day.sql`: columna `meals.preferred_day`.
4. `supabase/migrations/20261221_pantry.sql`: tabla `pantry_items` (inventario de casa), compartida con el hogar y en tiempo real.

Hasta que se ejecuten, la app sigue funcionando: la lista se guarda solo en el navegador (con recurrentes, pero sin compartir) y los ingredientes no se guardan. Se muestra un aviso.

## PHP API (Opcional)

La carpeta `php-api/` contiene un backend PHP que actúa como intermediario con Supabase. **El frontend no la usa**: habla directamente con Supabase. No cubre la lista de la compra.

## Estructura del Proyecto

```
src/app/
├── models/
│   ├── meal.model.ts              # Modelos, tipos de comida y helpers
│   └── shopping.model.ts          # Lista de la compra: secciones, categoría automática, parseo
├── services/
│   ├── supabase.service.ts        # Acceso a datos (Supabase)
│   ├── shopping.service.ts        # Lista de la compra: tiempo real, invitaciones, recurrentes
│   ├── pantry.service.ts          # Inventario de casa (mismo hogar que la lista)
│   ├── theme.service.ts           # Colores del tema
│   └── auth-errors.ts             # Mensajes de error de login en español
├── guards/auth.guard.ts
├── components/
│   ├── layout/                    # Cabecera + navegación (abajo en móvil, arriba en PC)
│   ├── share-sheet/               # Compartir (WhatsApp, copiar, amigos)
│   ├── confirm-modal/             # Diálogo de confirmación
│   └── toast/                     # Avisos breves
└── pages/
    ├── menu/  meals/  shopping/  friends/  config/
    ├── meal-times/  meal-types/   # Se abren desde Ajustes
    └── login/  register/
supabase/migrations/               # Cambios de esquema SQL
php-api/                           # Backend PHP (opcional, no usado)
```

This project was generated with [Angular CLI](https://github.com/angular/angular-cli) version 17.3.17.

## Development server

Run `ng serve` for a dev server. Navigate to `http://localhost:4200/`. The application will automatically reload if you change any of the source files.

## Code scaffolding

Run `ng generate component component-name` to generate a new component. You can also use `ng generate directive|pipe|service|class|guard|interface|enum|module`.

## Build

Run `ng build` to build the project. The build artifacts will be stored in the `dist/` directory.

## Running unit tests

Run `ng test` to execute the unit tests via [Karma](https://karma-runner.github.io).

## Running end-to-end tests

Run `ng e2e` to execute the end-to-end tests via a platform of your choice. To use this command, you need to first add a package that implements end-to-end testing capabilities.

## Further help

To get more help on the Angular CLI use `ng help` or go check out the [Angular CLI Overview and Command Reference](https://angular.io/cli) page.
