# Presupuesto Inteligente 💰

Una aplicación web *mobile-first* diseñada para la gestión inteligente de finanzas personales y familiares. Permite llevar un control detallado de presupuestos, ingresos, gastos, ahorros y metas financieras mediante una arquitectura *Zero-Config* y almacenamiento en la nube en tiempo real.

## 🚀 Tech Stack

Este proyecto está construido con tecnologías modernas para asegurar rendimiento, escalabilidad y una gran experiencia de usuario:

- **Framework:** [Next.js 16](https://nextjs.org/) (App Router)
- **UI & Componentes:** [React 19](https://react.dev/), [Tailwind CSS](https://tailwindcss.com/), [Shadcn UI](https://ui.shadcn.com/)
- **Base de Datos & Autenticación:** [Supabase](https://supabase.com/) (PostgreSQL, Row Level Security, RPCs)
- **Gráficos:** [Recharts](https://recharts.org/)
- **Iconografía:** [Lucide React](https://lucide.dev/)
- **Lenguaje:** [TypeScript](https://www.typescriptlang.org/)

---

## 🛠 Instalación y Configuración para Desarrollo

Sigue estos pasos para correr el proyecto localmente.

### 1. Clonar el repositorio e instalar dependencias

Abre tu terminal y ejecuta:
```bash
git clone <URL_DEL_REPOSITORIO>
cd presupuesto-inteligente
npm install
```

### 2. Configurar Base de Datos en Supabase

1. Crea un nuevo proyecto en [Supabase](https://supabase.com/).
2. Ve al panel de **SQL Editor** en tu proyecto de Supabase.
3. Ejecuta los siguientes scripts en orden para crear las tablas, relaciones, funciones RPC y políticas de seguridad (RLS):
   - `supabase_schema.sql` (Esquema base)
   - `supabase_schema_fix.sql` (Políticas de seguridad e idempotencia)
   - `supabase_schema_updates.sql` (Actualizaciones para divisas y categorías)

### 3. Variables de Entorno

Crea un archivo llamado `.env.local` en la raíz del proyecto. Deberás añadir las credenciales de tu proyecto de Supabase (las puedes encontrar en Supabase > Settings > API):

```env
NEXT_PUBLIC_SUPABASE_URL=https://tu-id-de-proyecto.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=tu-anon-key-publica
```

### 4. Correr el servidor de desarrollo

```bash
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000) en tu navegador para ver la aplicación.

---

## 📂 Arquitectura Destacada

- **Zero-Config Multi-Tenancy:** Al iniciar sesión por primera vez, un *Postgres RPC* crea de forma transparente un "Grupo Familiar" privado (`Presupuesto Personal`) para el usuario, permitiendo el uso inmediato sin requerir configuración manual.
- **Server Actions:** Las mutaciones a la base de datos (crear categorías, guardar transacciones, actualizar preferencias) se realizan mediante Server Actions nativas de Next.js.
- **Mobile-First:** La navegación está adaptada a dispositivos móviles usando una Bottom Bar dinámica.

## 🤝 Contribución
Para contribuir, por favor crea una rama desde `main` detallando tus cambios y envía un Pull Request. Asegúrate de verificar que el servidor de TypeScript compile correctamente con `npm run build` o `npx tsc --noEmit`.
