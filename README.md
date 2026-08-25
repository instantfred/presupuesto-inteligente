# Presupuesto Inteligente

Aplicacion web mobile-first para gestion de finanzas personales y familiares. Permite llevar control de presupuestos con metodologia de sobres (YNAB-style), ingresos, gastos, metas de ahorro y grupos familiares compartidos.

## Tech Stack

- **Framework:** [Next.js 16](https://nextjs.org/) (App Router, Server Actions, Turbopack)
- **Frontend:** [React 19](https://react.dev/), [Tailwind CSS 4](https://tailwindcss.com/), [Shadcn UI](https://ui.shadcn.com/)
- **Base de datos:** [Supabase](https://supabase.com/) (PostgreSQL, RLS, RPCs)
- **Graficos:** [Recharts](https://recharts.org/)
- **Iconos:** [Lucide React](https://lucide.dev/)
- **Testing:** [Vitest](https://vitest.dev/), [Testing Library](https://testing-library.com/)
- **Lenguaje:** [TypeScript](https://www.typescriptlang.org/)
- **PWA:** Service Worker + Web App Manifest

## Funcionalidades

- Dashboard con resumen financiero, limite diario seguro, graficos y top gastos
- Marcador de ritmo: compara el avance del periodo con el del gasto, proyecta el cierre y marca en cada sobre donde deberia ir el gasto
- Presupuestos por periodo con sobres de gasto (envelope budgeting) en su propia seccion, con selector de periodo
- Duplicar presupuestos anteriores con sus sobres asignados
- Registro de ingresos y gastos con categorias jerarquicas (padre/subcategoria)
- Captura rapida de gastos desde el boton flotante: monto + categoria frecuente, con presupuesto y fecha inferidos
- Auto-categorizacion: el detalle elige la categoria aprendiendo de los gastos anteriores (sin reglas que mantener)
- Selector visual de emojis para categorias
- Filtros avanzados en movimientos (tipo, categoria, rango de fechas, busqueda), aplicados en el servidor con paginacion y totales exactos del set filtrado
- Exportar movimientos a CSV
- Metas de ahorro con proyeccion y tracking de aportes
- Gestion de miembros del grupo familiar con roles
- Permisos por rol aplicados en RLS: lector (solo lectura), editor (escribe movimientos, presupuestos, sobres y metas) y administrador (ademas ajustes y miembros)
- Modo oscuro con persistencia
- Notificaciones toast para feedback de acciones
- Optimistic updates con rollback en caso de error
- Deteccion de sesion expirada con redirect al login
- PWA instalable en Android e iOS

## Requisitos previos

- Node.js 20+
- npm 10+
- Cuenta en [Supabase](https://supabase.com/) (plan gratuito funciona)

## Instalacion

### 1. Clonar e instalar dependencias

```bash
git clone <URL_DEL_REPOSITORIO>
cd presupuesto-inteligente
npm install
```

### 2. Variables de entorno

Crea un archivo `.env.local` en la raiz del proyecto:

```env
NEXT_PUBLIC_SUPABASE_URL=https://tu-proyecto.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=tu-anon-key
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

Las credenciales de Supabase estan en: **Supabase Dashboard > Settings > API**.

En produccion (Vercel), cambia `NEXT_PUBLIC_SITE_URL` a tu dominio real.

### 3. Configurar base de datos

Crea un nuevo proyecto en [Supabase](https://supabase.com/), ve al **SQL Editor** y ejecuta los siguientes scripts **en este orden exacto**. Cada archivo depende de los anteriores:

Los scripts estan en `supabase/migrations/`, numerados en orden de ejecucion:

| Archivo | Descripcion |
|---------|-------------|
| `001_schema_base.sql` | Esquema base: tablas principales (family_groups, family_members, budgets, categories, transactions, savings_goals), RLS, funciones helper, trigger de auto-asignacion como admin |
| `002_rls_fix.sql` | Correccion de politicas RLS que bloquean escrituras, funcion `ensure_user_group()` para auto-crear grupo personal |
| `003_currency_decimals.sql` | Agrega columnas `currency` y `decimals` a family_groups, politica de UPDATE para grupos |
| `004_envelopes.sql` | Tabla `budget_envelopes` para asignacion de sobres por categoria (metodologia YNAB) |
| `005_savings_v2.sql` | Columna `status` en savings_goals (active/completed/archived), tabla `savings_contributions` para tracking de aportes |
| `006_profiles_members.sql` | Tabla `profiles` sincronizada con auth.users via trigger, RPCs de gestion de miembros (`get_group_members`, `update_member_role`, `remove_group_member`) |
| `007_budget_archive.sql` | Columna `archived` en budgets para ocultar presupuestos antiguos |
| `008_envelope_notes.sql` | Columna `notes` en budget_envelopes para documentar el desglose del monto asignado |
| `009_envelope_closed.sql` | Columnas `closed` y `closed_at` en budget_envelopes para cerrar sobres y fijar el veredicto de la meta |
| `010_role_permissions.sql` | Permisos reales por rol: helpers `user_can_edit()` / `user_is_admin()`, politicas de escritura solo para admin/editor, ajustes y miembros solo para admin, RPC `ensure_user_membership()` |
| `011_transactions_search.sql` | Indices en transactions y RPC `search_transactions()`: filtra y pagina en Postgres y devuelve el conteo y los totales del set filtrado completo |
| `012_frequent_categories.sql` | RPC `frequent_expense_categories()`: categorias de gasto mas usadas, para los chips de la captura rapida |
| `013_monthly_totals.sql` | RPC `monthly_totals()`: totales por mes para el grafico de tendencia, en vez de bajar todas las transacciones al cliente |
| `014_category_suggestion.sql` | Extension `unaccent` y RPC `suggest_category_for_detail()`: sugiere la categoria segun el detalle, aprendiendo del historial |
| `015_hardening.sql` | La policy de INSERT en family_groups exige sesion (antes era WITH CHECK (true)) |

> **Nota:** Si necesitas la funcionalidad de invitar miembros por correo, debes crear manualmente el RPC `invite_user_by_email` en Supabase. Este busca un usuario registrado en `auth.users` por email y lo agrega al grupo familiar indicado.

### 4. Configurar autenticacion en Supabase

1. Ve a **Authentication > URL Configuration** en el dashboard de Supabase
2. En **Site URL**, pon tu dominio (ej: `https://tu-app.vercel.app` o `http://localhost:3000`)
3. En **Redirect URLs**, agrega:
   - `http://localhost:3000/auth/callback` (desarrollo local)
   - `https://tu-app.vercel.app/auth/callback` (produccion)

Esto es necesario para que la confirmacion de correo y la recuperacion de contrasena funcionen correctamente.

### 5. Correr el servidor de desarrollo

```bash
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000) en tu navegador.

## Scripts disponibles

| Comando | Descripcion |
|---------|-------------|
| `npm run dev` | Servidor de desarrollo con Turbopack |
| `npm run build` | Build de produccion |
| `npm start` | Servidor de produccion |
| `npm run lint` | Linting con ESLint |
| `npm test` | Tests en modo watch (re-ejecuta al guardar) |
| `npm run test:run` | Tests en una sola ejecucion (para CI) |

## Testing

El proyecto usa [Vitest](https://vitest.dev/) con [Testing Library](https://testing-library.com/) para tests unitarios y de componentes.

```bash
npm test          # modo watch
npm run test:run  # ejecucion unica
```

Los tests estan en `src/__tests__/` y cubren:

- **Utilidades:** `parseAmount`, `formatCurrency`, `withAuthGuard`
- **Componentes:** `EmojiPicker`, sistema de `Toast`

Para agregar un nuevo test, crea un archivo `*.test.ts` o `*.test.tsx` en `src/__tests__/`.

## Estructura del proyecto

```
src/
  __tests__/            # Tests unitarios y de componentes
  app/
    actions/            # Server Actions (auth, budgets, categories, envelopes,
                        #   family, savings, settings, transactions)
    auth/               # Callback de confirmacion y reset de contrasena
    dashboard/          # Paginas principales
      budgets/          #   Lista de periodos (crear, duplicar, archivar) y reporte
      envelopes/        #   Sobres del periodo, con selector de periodo
      categories/       #   Gestion de categorias con selector de emojis
      savings/          #   Metas de ahorro y contribuciones
        components/     #   Sub-componentes extraidos (form, cards, projection)
      settings/         #   Preferencias y miembros del grupo
      transactions/     #   Movimientos (crear, editar, listar, filtrar, exportar)
    forgot-password/    # Recuperacion de contrasena
    login/              # Inicio de sesion
    register/           # Registro de usuario
  components/           # Componentes reutilizables
    confirm-dialog.tsx  #   Dialogo de confirmacion
    dashboard-nav.tsx   #   Navegacion (sidebar desktop, bottom bar mobile)
    emoji-picker.tsx    #   Selector visual de emojis por categoria
    skeletons.tsx       #   Skeleton loaders para cada pagina
    theme-toggle.tsx    #   Toggle de modo oscuro/claro
    toast.tsx           #   Sistema de notificaciones toast
    ui/                 #   Componentes Shadcn UI
  utils/
    auth-guard.ts       # Deteccion de sesion expirada con redirect
    currency.ts         # parseAmount y formatCurrency
    supabase/           # Clientes Supabase (server, client, middleware)
public/
  icon-192.png          # Icono PWA 192x192
  icon-512.png          # Icono PWA 512x512
  manifest.json         # Web App Manifest
  register-sw.js        # Registro del Service Worker
  sw.js                 # Service Worker (network-first, cache fallback)
supabase/
  migrations/           # Scripts SQL numerados (001 a 015), ejecutar en orden
vitest.config.ts        # Configuracion de Vitest
```

## Despliegue en Vercel

1. Conecta tu repositorio en [Vercel](https://vercel.com/)
2. Agrega las variables de entorno:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `NEXT_PUBLIC_SITE_URL` (tu dominio de Vercel)
3. Deploy automatico en cada push a main

## PWA (Progressive Web App)

La app se puede instalar como aplicacion nativa en dispositivos moviles:

- **Android:** Chrome > menu (tres puntos) > "Instalar app"
- **iOS:** Safari > Compartir > "Agregar a pantalla de inicio"

## Arquitectura

- **Zero-Config Multi-Tenancy:** Al registrarse, se crea automaticamente un grupo familiar personal via RPC de Postgres. Sin configuracion manual requerida.
- **Server Actions:** Todas las mutaciones usan Server Actions de Next.js con validacion server-side y client-side.
- **Optimistic Updates:** Las acciones destructivas actualizan la UI inmediatamente con rollback automatico si el servidor falla.
- **Row Level Security:** Cada tabla tiene politicas RLS que garantizan que los usuarios solo acceden a datos de sus grupos familiares.
- **Envelope Budgeting:** Sistema de sobres estilo YNAB para asignar limites de gasto por categoria dentro de cada periodo presupuestario.
- **Mobile-First:** Navegacion adaptativa con bottom bar + header en mobile y sidebar en desktop.
- **Dark Mode:** Tema oscuro con persistencia en localStorage y deteccion de preferencia del sistema.

## Contribucion

Crea una rama desde `main`, realiza tus cambios y verifica antes de enviar:

```bash
npm run test:run  # tests pasan
npm run build     # compila sin errores
```
