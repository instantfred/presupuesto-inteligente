# Presupuesto Inteligente

Aplicación web *mobile-first* para la gestión de finanzas personales y familiares. Permite llevar control de presupuestos con metodología de sobres (*YNAB-style*), ingresos, gastos, metas de ahorro y grupos familiares compartidos.

## Tech Stack

- **Framework:** [Next.js 16](https://nextjs.org/) (App Router, Server Actions, Turbopack)
- **Frontend:** [React 19](https://react.dev/), [Tailwind CSS 4](https://tailwindcss.com/), [Shadcn UI](https://ui.shadcn.com/)
- **Base de datos y Auth:** [Supabase](https://supabase.com/) (PostgreSQL, Row Level Security, RPCs)
- **Gráficos:** [Recharts](https://recharts.org/)
- **Iconos:** [Lucide React](https://lucide.dev/)
- **Testing:** [Vitest](https://vitest.dev/), [Testing Library](https://testing-library.com/), [PGlite](https://pglite.dev/) (PostgreSQL embebido)
- **Lenguaje:** [TypeScript](https://www.typescriptlang.org/)
- **PWA:** Service Worker + Web App Manifest

## Funcionalidades

- **Resumen financiero y marcador de ritmo:** compara el avance del período con el del gasto, calcula el límite diario seguro, proyecta el cierre y marca en cada sobre dónde debería ir el gasto.
- **Presupuestos por período y sobres (*envelope budgeting*):** sección dedicada de sobres con selector de período, alertas por límite o sobregiro, notas de desglose, cierre de sobres con veredicto de meta y reporte de fin de período.
- **Acordeones por categoría principal:** agrupa sobres manteniendo saldo y alertas visibles al contraer, con controles para expandir/contraer todo y memoria de apertura en el navegador.
- **Bonsáis en los sobres:** crecen con el período, reflejan el ritmo de gasto, sobregiro, recuperación al cubrirlo y flores al cerrar dentro de lo asignado. En Configuración se pueden ocultar o pausar; respeta `prefers-reduced-motion` y pausa animaciones fuera de pantalla o con la pestaña oculta.
- **Duplicación atómica de presupuestos:** clona períodos anteriores junto con sus sobres asignados en una sola transacción SQL.
- **Movimientos y captura rápida:** registro de ingresos y gastos con categorías jerárquicas (padre/subcategoría), selector visual de emojis y botón flotante de captura rápida (gasto o ingreso) con presupuesto y fecha inferidos.
- **Auto-categorización:** sugiere automáticamente la categoría según el detalle escrito, aprendiendo del historial sin reglas manuales.
- **Filtros avanzados y exportación:** búsqueda y filtrado por tipo, categoría y rango de fechas ejecutados en Postgres con paginación, totales exactos del conjunto filtrado y exportación segura a CSV.
- **Metas de ahorro:** seguimiento de aportes, hitos de progreso, proyección de cumplimiento y archivo de metas finalizadas.
- **Grupos compartidos y permisos por rol:** cambio entre múltiples grupos activos (`GroupSwitcher`), invitación de miembros y permisos aplicados en RLS:
  - *Lector:* solo consulta.
  - *Editor:* registra movimientos, presupuestos, sobres y metas.
  - *Administrador:* gestiona además ajustes del grupo y miembros.
- **Experiencia y resiliencia:** modo oscuro con persistencia, notificaciones *toast*, *optimistic updates* con rollback ante errores, detección de sesión expirada e instalación como PWA en Android e iOS.

## Requisitos previos

- Node.js 20.19+ (Node.js 22 recomendado, usado en CI)
- npm 10+
- Cuenta en [Supabase](https://supabase.com/) (el plan gratuito es suficiente)

## Instalación

### 1. Clonar e instalar dependencias

```bash
git clone https://github.com/instantfred/presupuesto-inteligente.git
cd presupuesto-inteligente
npm install
```

### 2. Variables de entorno

Copia la plantilla `.env.example` a `.env.local` y completa tus credenciales:

```bash
cp .env.example .env.local
```

```env
NEXT_PUBLIC_SUPABASE_URL=https://tu-proyecto.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=tu-anon-key
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

Las credenciales están en **Supabase Dashboard > Settings > API**. En producción (por ejemplo, Vercel), cambia `NEXT_PUBLIC_SITE_URL` por tu dominio real.

### 3. Configurar base de datos

Crea un nuevo proyecto en [Supabase](https://supabase.com/), abre el **SQL Editor** y ejecuta los scripts de `supabase/migrations/` **en orden numérico exacto** (`001` a `019`). Cada archivo depende de los anteriores:

| Archivo | Descripción |
|---------|-------------|
| `001_schema_base.sql` | Esquema base: tablas principales (`family_groups`, `family_members`, `budgets`, `categories`, `transactions`, `savings_goals`), RLS, funciones helper y trigger de auto-asignación como admin |
| `002_rls_fix.sql` | Ajuste de políticas RLS de escritura y función `ensure_user_group()` para auto-crear el grupo personal |
| `003_currency_decimals.sql` | Columnas `currency` y `decimals` en `family_groups` y política de `UPDATE` para grupos |
| `004_envelopes.sql` | Tabla `budget_envelopes` para asignación de sobres por categoría (metodología YNAB) |
| `005_savings_v2.sql` | Columna `status` en `savings_goals` (`active`/`completed`/`archived`) y tabla `savings_contributions` |
| `006_profiles_members.sql` | Tabla `profiles` sincronizada con `auth.users` vía trigger y RPCs de miembros (`get_group_members`, `update_member_role`, `remove_group_member`) |
| `007_budget_archive.sql` | Columna `archived` en `budgets` para archivar presupuestos antiguos |
| `008_envelope_notes.sql` | Columna `notes` en `budget_envelopes` para documentar el desglose del monto asignado |
| `009_envelope_closed.sql` | Columnas `closed` y `closed_at` en `budget_envelopes` para cerrar sobres y fijar el veredicto de la meta |
| `010_role_permissions.sql` | Permisos reales por rol (`user_can_edit()`, `user_is_admin()`), escrituras restringidas a admin/editor, ajustes y miembros solo para admin, RPC `ensure_user_membership()` |
| `011_transactions_search.sql` | Índices en `transactions` y RPC `search_transactions()` con filtrado, paginación, conteo y totales en Postgres |
| `012_frequent_categories.sql` | RPC `frequent_expense_categories()` para los accesos directos de captura rápida |
| `013_monthly_totals.sql` | RPC `monthly_totals()` para calcular tendencias mensuales en servidor |
| `014_category_suggestion.sql` | Extensión `unaccent` y RPC `suggest_category_for_detail()` para sugerencia automática de categoría |
| `015_hardening.sql` | Exige sesión autenticada en la política de `INSERT` de `family_groups` |
| `016_active_group.sql` | Selector de grupo activo y restricciones contra promoción no autorizada a administrador |
| `017_security_integrity.sql` | Claves foráneas compuestas por grupo, invariantes financieras, invitaciones autorizadas, permisos estrictos en RPCs y clonación atómica (`clone_budget`) |
| `018_budget_totals.sql` | Agregados financieros en SQL (`budget_category_totals`) y orden estable de movimientos |
| `019_audit_log.sql` | Tabla `audit_log` protegida por triggers e inmutabilidad de `group_id` entre registros |

> Las invitaciones a usuarios ya registrados están versionadas en la migración `017`. Solo un administrador puede agregar miembros como `editor` o `viewer`.

### 4. Configurar autenticación en Supabase

1. Ve a **Authentication > URL Configuration** en el dashboard de Supabase.
2. En **Site URL**, define tu dominio (ej: `https://tu-app.vercel.app` o `http://localhost:3000`).
3. En **Redirect URLs**, agrega:
   - `http://localhost:3000/auth/callback` (desarrollo local)
   - `https://tu-app.vercel.app/auth/callback` (producción)

Esto es indispensable para la confirmación de correo y la recuperación de contraseña.

### 5. Iniciar el servidor de desarrollo

```bash
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000) en tu navegador.

## Scripts disponibles

| Comando | Descripción |
|---------|-------------|
| `npm run dev` | Servidor de desarrollo con Turbopack |
| `npm run build` | Compilación de producción |
| `npm start` | Servidor de producción |
| `npm run lint` | Análisis estático con ESLint |
| `npm run typecheck` | Verificación de tipos con TypeScript (`tsc --noEmit`) |
| `npm test` | Tests en modo *watch* |
| `npm run test:run` | Ejecución completa de la suite de tests |
| `npm run test:security` | Suite focalizada en seguridad (RLS, entradas, CSV, Service Worker y Auth) |
| `npm run db:types` | Regenera `src/types/database.ts` desde las migraciones SQL usando PGlite |
| `npm run check` | Verificación integral: `lint` + `typecheck` + `test:run` + `build` |

## Testing y verificación de calidad

El proyecto cuenta con una suite amplia en [Vitest](https://vitest.dev/), [Testing Library](https://testing-library.com/) y [PGlite](https://pglite.dev/) ubicada en `src/__tests__/`:

- **Seguridad e integridad de base de datos (`database-security.test.ts`):** ejecuta todas las migraciones reales sobre PostgreSQL embebido con roles `anon` y `authenticated`, verificando aislamiento entre grupos, RLS por rol, restricciones financieras, RPCs y protección de `audit_log`.
- **Defensas de aplicación:** validación de entradas maliciosas, neutralización de fórmulas en exportación CSV, redirecciones seguras post-login, manejo de sesión expirada y privacidad de caché en el Service Worker.
- **Lógica de dominio y UI:** cálculo de ritmo de gasto (*pace*), estados y bonsáis de sobres, acordeones persistentes, sugerencia y frecuencia de categorías, proyecciones de ahorro, reportes de período y flujos de captura rápida.

Para validar todo el proyecto de forma reproducible (igual que en GitHub Actions):

```bash
npm ci
npm run db:types
npm run check
npm audit --audit-level=low
```

> `npm run db:types` levanta las migraciones en PGlite sin conectarse a ningún proyecto externo ni leer `.env.local`. CI verifica automáticamente que `src/types/database.ts` esté sincronizado con `supabase/migrations/`.

## Estructura del proyecto

```text
src/
  __tests__/            # Suite unitaria, de componentes y de seguridad SQL (PGlite)
  app/
    actions/            # Server Actions (auth, budgets, categories, envelopes,
                        #   envelope-balance, family, savings, settings, transactions)
    auth/               # Callback OAuth/email y restablecimiento de contraseña
    dashboard/          # Vistas autenticadas principales
      budgets/          #   Períodos presupuestarios y reporte de cierre
      categories/       #    Árbol de categorías con selector de emojis
      envelopes/        #   Sobres del período, bonsáis y acordeones
      savings/          #   Metas de ahorro, proyecciones y aportes
      settings/         #   Moneda, selector de grupo, miembros y preferencias
      transactions/     #   Movimientos, filtros en servidor y exportación CSV
    forgot-password/    # Solicitud de recuperación de contraseña
    login/              # Inicio de sesión
    register/           # Registro de cuenta
  components/           # Componentes de dominio y sistema de diseño (Shadcn UI)
  hooks/                # Hooks de estado, rol activo y preferencias locales
  types/
    database.ts         # Tipos generados automáticamente desde las migraciones SQL
  utils/                # Validación, moneda, ritmo, CSV, errores y clientes Supabase
  proxy.ts              # Refresco de sesión y protección de rutas en Next.js 16
public/
  icon-sprout-*.png     # Íconos de la aplicación y PWA
  manifest.json         # Web App Manifest
  register-sw.js        # Registro del Service Worker
  sw.js                 # Service Worker (cachea únicamente íconos públicos)
scripts/
  generate-database-types.mjs # Generador offline de tipos TypeScript desde SQL
  test-database.mjs           # Instancia aislada de PGlite para tests y tipos
supabase/
  checks/               # Consultas de preflight para actualizaciones en caliente
  migrations/           # Migraciones SQL numeradas (001 a 019)
```

## Arquitectura y postura de seguridad

- **Zero-Config Multi-Tenancy:** al registrarse, se aprovisiona automáticamente el grupo personal del usuario mediante RPC en Postgres.
- **Defensa en profundidad (Next.js + Postgres):** todas las mutaciones pasan por Server Actions con validación estricta de esquemas y tipos, respaldadas en base de datos por políticas RLS, claves foráneas compuestas por `group_id` y restricciones `CHECK`.
- **Agregados en servidor:** totales de dashboard, saldos de sobres, búsqueda paginada y tendencias mensuales se calculan en PostgreSQL para evitar transferir historiales completos al cliente.
- **Cabeceras y privacidad local:** cabeceras HTTP contra *clickjacking* (`CSP frame-ancestors 'none'`, `X-Frame-Options: DENY`), `nosniff`, `HSTS` y `Permissions-Policy` restrictiva. El Service Worker (`presupuesto-public-v5`) limpia cachés antiguas y almacena exclusivamente íconos estáticos; las vistas financieras nunca se guardan en caché offline.
- **Bitácora de auditoría:** desde la migración `019`, los cambios sobre tablas financieras y de miembros quedan registrados en `audit_log` mediante triggers; solo los administradores del grupo pueden leerlos y ningún rol cliente puede alterarlos ni truncarlos.

### Recomendaciones de despliegue en producción (Supabase + Vercel)

1. Conecta el repositorio en [Vercel](https://vercel.com/) y configura `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` y `NEXT_PUBLIC_SITE_URL`.
2. En el panel de **Supabase**, verifica fuera del código:
   - Confirmación de correo activada y longitud mínima de contraseña de **12 caracteres**.
   - Protección contra contraseñas filtradas (*Leaked Password Protection*), *rate limits* de Auth/correo y CAPTCHA en registro y recuperación públicos.
   - Dominios de redirección exactos y revisión periódica del *Security Advisor*.
3. **Si actualizas una base de datos creada antes de la migración `017`:**
   - Realiza un respaldo recuperable y pruébalo primero en *staging*.
   - Ejecuta `supabase/checks/preflight_017.sql` y verifica que todos los conteos sean `0` antes de aplicar `017`, `018` y `019` (cada migración es transaccional y abortará sin borrar datos si encuentra registros históricos inválidos).
   - Despliega la aplicación **después** de aplicar las migraciones, ya que depende de `clone_budget` y `budget_category_totals`.

## PWA (Progressive Web App)

La aplicación puede instalarse en dispositivos móviles como app independiente:

- **Android (Chrome):** menú (tres puntos) > *"Instalar aplicación"*.
- **iOS (Safari):** botón Compartir > *"Agregar a pantalla de inicio"*.
