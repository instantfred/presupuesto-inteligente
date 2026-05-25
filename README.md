# Presupuesto Inteligente

Aplicacion web mobile-first para gestion de finanzas personales y familiares. Permite llevar control de presupuestos con metodologia de sobres (YNAB-style), ingresos, gastos, metas de ahorro y grupos familiares compartidos.

## Tech Stack

- **Framework:** [Next.js 16](https://nextjs.org/) (App Router, Server Actions, Turbopack)
- **Frontend:** [React 19](https://react.dev/), [Tailwind CSS 4](https://tailwindcss.com/), [Shadcn UI](https://ui.shadcn.com/)
- **Base de datos:** [Supabase](https://supabase.com/) (PostgreSQL, RLS, RPCs)
- **Graficos:** [Recharts](https://recharts.org/)
- **Iconos:** [Lucide React](https://lucide.dev/)
- **Lenguaje:** [TypeScript](https://www.typescriptlang.org/)
- **PWA:** Service Worker + Web App Manifest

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

## Estructura del proyecto

```
src/
  app/
    actions/          # Server Actions (auth, budgets, categories, envelopes,
                      #   family, savings, settings, transactions)
    auth/             # Callback de confirmacion y reset de contrasena
    dashboard/        # Paginas principales
      budgets/        #   Presupuestos y detalle con sobres
      categories/     #   Gestion de categorias
      savings/        #   Metas de ahorro y contribuciones
      settings/       #   Preferencias y miembros del grupo
      transactions/   #   Movimientos (crear, editar, listar)
    forgot-password/  # Recuperacion de contrasena
    login/            # Inicio de sesion
    register/         # Registro de usuario
  components/         # Componentes reutilizables (nav, confirm-dialog, shadcn ui)
  utils/              # Clientes Supabase (server, client, middleware),
                      #   formateo de moneda
public/
  icon-192.png        # Icono PWA 192x192
  icon-512.png        # Icono PWA 512x512
  manifest.json       # Web App Manifest
  sw.js               # Service Worker (network-first, cache fallback)
supabase/
  migrations/           # Scripts SQL numerados (001 a 007), ejecutar en orden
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
- **Server Actions:** Todas las mutaciones usan Server Actions de Next.js con validacion server-side.
- **Row Level Security:** Cada tabla tiene politicas RLS que garantizan que los usuarios solo acceden a datos de sus grupos familiares.
- **Envelope Budgeting:** Sistema de sobres estilo YNAB para asignar limites de gasto por categoria dentro de cada periodo presupuestario.
- **Mobile-First:** Navegacion adaptativa con bottom bar + header en mobile y sidebar en desktop.

## Contribucion

Crea una rama desde `main`, realiza tus cambios y envia un Pull Request. Verifica que compile correctamente con `npm run build` antes de enviar.
