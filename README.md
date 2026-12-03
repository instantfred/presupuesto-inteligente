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
- Categorías principales de sobres en acordeones independientes, con saldo y alertas visibles al contraer, controles para expandir/contraer todo y memoria de apertura en este navegador. Las categorías nuevas empiezan abiertas.
- Bonsáis en los sobres: crecen con el período, muestran atención por ritmo de gasto, sobregiro, recuperación al cubrirlo durante la visita y flores al cerrar dentro de lo asignado. Configuración permite ocultar las ilustraciones o detener su movimiento; las preferencias se guardan en este navegador para todos los roles. Respeta movimiento reducido y pausa fuera de pantalla o con la pestaña oculta.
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

- Node.js 20.19+ (Node.js 22 recomendado para CI)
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
| `016_active_group.sql` | Selector de grupo activo y restricciones de promoción a administrador |
| `017_security_integrity.sql` | Relaciones dentro del mismo grupo, reglas financieras, invitaciones autorizadas, permisos RPC y clonación atómica |
| `018_budget_totals.sql` | Agregados financieros SQL y orden estable de movimientos |
| `019_audit_log.sql` | Historial de cambios protegido y prohibición de mover registros entre grupos |


> Las invitaciones a usuarios ya registrados están versionadas en la migración 017. Solo el administrador puede agregar miembros como editor o lector.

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
  icon-sprout-192.png   # Icono PWA 192x192
  icon-sprout-512.png   # Icono PWA 512x512
  manifest.json         # Web App Manifest
  register-sw.js        # Registro del Service Worker
  sw.js                 # Service Worker (solo recursos públicos permitidos)
supabase/
  migrations/           # Scripts SQL numerados (001 a 019), ejecutar en orden
vitest.config.mts        # Configuracion de Vitest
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

## Seguridad y despliegue de las migraciones 017–019

1. Crear un respaldo recuperable de la base existente y probar su restauración en un proyecto de staging separado.
2. Ejecutar `supabase/checks/preflight_017.sql`: todos los conteos deben ser cero. Si hay datos inválidos, revisarlos con el propietario antes de corregirlos. No ejecutar borrados automáticos.
3. Aplicar 017, 018 y 019 en ese orden, primero en staging y después en producción. Cada archivo es transaccional. Si falla, revisar el error; no omitir restricciones ni continuar con la siguiente migración.
4. Desplegar esta versión de la aplicación **después** de las migraciones: requiere `clone_budget` y `budget_category_totals`.
5. Verificar con cuentas distintas: administrador invita; editor registra; lector no modifica; ningún usuario puede acceder a otro grupo. Probar confirmar registro, recuperar contraseña, cambiar grupo y exportar CSV.

No se ejecutan migraciones automáticamente durante el build. La 017 reemplaza la firma conocida `invite_user_by_email(text, uuid, text)`; revisar y eliminar manualmente cualquier sobrecarga histórica insegura en el proyecto real. Las funciones de aplicación solo se conceden a `authenticated`; los helpers de trigger no se exponen a clientes. Los valores históricos inválidos hacen fallar la migración completa sin alterarlos.

El service worker v3 elimina las cachés antiguas de la app y solo guarda iconos públicos. Las pantallas financieras requieren conexión. `audit_log` conserva autor, operación y valores anteriores/nuevos desde que se instala la 019; solo los administradores del grupo pueden consultarlo, y ningún cliente puede insertar, editar, borrar o truncar ese historial. Incluye información financiera: aplicar la política de retención y acceso correspondiente también a respaldos y exportaciones administrativas.

En Supabase, verificar fuera del código: confirmación de correo, mínimo de contraseña de 12 caracteres, protección contra contraseñas filtradas cuando esté disponible, límites de autenticación/envío de correo, CAPTCHA para registro y recuperación públicos, dominios de redirección exactos y Security Advisor. Los límites del proveedor no son reemplazados por la validación de la interfaz. El RPC de invitación agrega usuarios existentes; no envía correos ni implementa aceptación de invitaciones.

### Verificaciones reproducibles

```bash
npm ci
npm run db:types
npm run check
npm audit --audit-level=low
```

`db:types` genera `src/types/database.ts` desde todas las migraciones usando PostgreSQL embebido (PGlite), sin conectarse a tu proyecto. Volver a generarlo al agregar migraciones. Los clientes de Supabase usan esos tipos. CI detecta tipos desactualizados y ejecuta todas las comprobaciones.

`npm run test:security` verifica restricciones, RLS y RPC en PostgreSQL embebido con roles `anon` y `authenticated`, dos grupos y las migraciones reales. La identidad `auth.uid()` y los grants iniciales de Supabase se simulan en una base aislada; no prueba GoTrue, PostgREST, cookies del navegador ni la configuración desplegada. También cubre entradas maliciosas, fórmulas CSV y privacidad del service worker. Las pruebas no leen `.env.local` ni modifican datos reales.

Los agregados de dashboard, sobres y reportes se calculan en PostgreSQL. La exportación pagina explícitamente para respetar el límite de PostgREST. Conviene evitar exportar mientras otros miembros están editando el mismo período: varias peticiones HTTP no comparten un snapshot transaccional.
