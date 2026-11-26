// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTestDatabase } from '../../scripts/test-database.mjs'

let db: Awaited<ReturnType<typeof createTestDatabase>>
const ids = {
  admin: '00000000-0000-0000-0000-000000000001',
  editor: '00000000-0000-0000-0000-000000000002',
  viewer: '00000000-0000-0000-0000-000000000003',
  outsider: '00000000-0000-0000-0000-000000000004',
  invited: '00000000-0000-0000-0000-000000000005',
  a: '10000000-0000-0000-0000-000000000001',
  b: '10000000-0000-0000-0000-000000000002',
  budgetA: '20000000-0000-0000-0000-000000000001',
  budgetB: '20000000-0000-0000-0000-000000000002',
  catA: '30000000-0000-0000-0000-000000000001',
  catB: '30000000-0000-0000-0000-000000000002',
  goalB: '40000000-0000-0000-0000-000000000002',
}

async function asUser<T>(user: string | null, run: () => Promise<T>) {
  await db.exec(`SET ROLE ${user ? 'authenticated' : 'anon'}`)
  await db.query("SELECT set_config('request.jwt.claim.sub', $1, false)", [user ?? ''])
  try { return await run() } finally { await db.exec('RESET ROLE') }
}

beforeAll(async () => {
  db = await createTestDatabase()
  for (const key of ['admin', 'editor', 'viewer', 'outsider', 'invited'] as const) {
    await db.query('INSERT INTO auth.users(id, email) VALUES ($1, $2)', [ids[key], `${key}@example.com`])
  }
  await db.query("SELECT set_config('request.jwt.claim.sub', $1, false)", [ids.admin])
  await db.query("INSERT INTO family_groups(id,name) VALUES ($1,'A')", [ids.a])
  await db.query("SELECT set_config('request.jwt.claim.sub', $1, false)", [ids.outsider])
  await db.query("INSERT INTO family_groups(id,name) VALUES ($1,'B')", [ids.b])
  await db.query("INSERT INTO family_members(group_id,user_id,role) VALUES ($1,$2,'editor'),($1,$3,'viewer')", [ids.a, ids.editor, ids.viewer])
  await db.query("INSERT INTO budgets(id,group_id,name,frequency,start_date,end_date) VALUES ($1,$2,'A','monthly','2026-01-01','2026-01-31'),($3,$4,'B','monthly','2026-01-01','2026-01-31')", [ids.budgetA,ids.a,ids.budgetB,ids.b])
  await db.query("INSERT INTO categories(id,group_id,name,type) VALUES ($1,$2,'A','expense'),($3,$4,'B','expense')", [ids.catA,ids.a,ids.catB,ids.b])
  await db.query("INSERT INTO savings_goals(id,group_id,name,target_amount,mode,deadline,frequency) VALUES ($1,$2,'B',100,1,'2026-12-31','monthly')", [ids.goalB, ids.b])
}, 30000)

afterAll(async () => { await db.close() })

function insertTransaction(budget = ids.budgetA, category = ids.catA, amount = '10') {
  return db.query("INSERT INTO transactions(group_id,budget_id,category_id,amount,date,type) VALUES ($1,$2,$3,$4,'2026-01-02','expense')", [ids.a,budget,category,amount])
}

describe('PostgreSQL real: RLS, restricciones y funciones públicas', () => {
  it('editor escribe en su grupo y no lee el ajeno', async () => {
    await asUser(ids.editor, async () => {
      await insertTransaction()
      const { rows } = await db.query('SELECT id FROM budgets')
      expect(rows).toEqual([{ id: ids.budgetA }])
    })
  })
  it('viewer no puede escribir directamente', async () => {
    await asUser(ids.viewer, () => expect(insertTransaction()).rejects.toThrow(/row-level security/i))
  })
  it('no permite referenciar presupuestos ni categorías ajenos aunque el UUID exista', async () => {
    await asUser(ids.editor, async () => {
      await expect(insertTransaction(ids.budgetB)).rejects.toThrow(/foreign key/i)
      await expect(insertTransaction(ids.budgetA, ids.catB)).rejects.toThrow(/foreign key/i)
    })
  })
  it('tampoco permite sobres, padres ni aportes de otro grupo', async () => {
    await asUser(ids.editor, async () => {
      await expect(db.query('INSERT INTO budget_envelopes(group_id,budget_id,category_id) VALUES ($1,$2,$3)',[ids.a,ids.budgetB,ids.catA])).rejects.toThrow(/foreign key/i)
      await expect(db.query("INSERT INTO categories(group_id,name,type,parent_id) VALUES ($1,'hija','expense',$2)",[ids.a,ids.catB])).rejects.toThrow(/foreign key/i)
      await expect(db.query('INSERT INTO savings_contributions(group_id,goal_id,amount) VALUES ($1,$2,1)',[ids.a,ids.goalB])).rejects.toThrow(/foreign key/i)
    })
  })
  it.each(['0', '-1', 'NaN'])('rechaza monto %s aun omitiendo las acciones', async (amount) => {
    await asUser(ids.editor, () => expect(insertTransaction(ids.budgetA,ids.catA,amount)).rejects.toThrow(/check constraint/i))
  })
  it('editor y viewer no administran ajustes ni llaman el RPC de invitación', async () => {
    for (const user of [ids.editor,ids.viewer]) await asUser(user, async () => {
      const result = await db.query("UPDATE family_groups SET currency='CRC' WHERE id=$1 RETURNING id",[ids.a])
      expect(result.rows).toHaveLength(0)
      await expect(db.query("SELECT invite_user_by_email('invited@example.com',$1,'editor')",[ids.a])).rejects.toThrow(/Acceso denegado/)
    })
  })
  it('admin invita, pero no concede admin ni invita al grupo ajeno', async () => {
    await asUser(ids.admin, async () => {
      await expect(db.query("SELECT invite_user_by_email('invited@example.com',$1,'admin')",[ids.a])).rejects.toThrow(/Rol inválido/)
      await expect(db.query("SELECT invite_user_by_email('invited@example.com',$1,'viewer')",[ids.b])).rejects.toThrow(/Acceso denegado/)
      await db.query("SELECT invite_user_by_email('invited@example.com',$1,'viewer')",[ids.a])
    })
  })
  it('anon no ejecuta RPC sensibles', async () => {
    await asUser(null, async () => {
      for (const sql of ['SELECT ensure_user_group()', 'SELECT list_my_groups()', `SELECT invite_user_by_email('x@example.com','${ids.a}','editor')`]) {
        await expect(db.exec(sql)).rejects.toThrow(/permission denied/i)
      }
    })
  })
  it('ningún cliente puede truncar tablas, incluso siendo administrador', async () => {
    await asUser(ids.admin, async () => {
      for (const table of ['transactions', 'budgets', 'categories', 'family_members', 'savings_contributions']) {
        await expect(db.exec(`TRUNCATE ${table} CASCADE`)).rejects.toThrow(/permission denied/i)
      }
    })
  })
  it('no permite promoción directa ni por RPC', async () => {
    await asUser(ids.admin, () => expect(db.query('SELECT update_member_role($1,$2,$3)',[ids.a,ids.editor,'admin'])).rejects.toThrow(/invitado/i))
    await expect(db.query("UPDATE family_members SET role='admin' WHERE user_id=$1",[ids.editor])).rejects.toThrow(/Administrador/)
  })
  it('clona sobres de forma atómica y respeta roles/grupos', async () => {
    await db.query('INSERT INTO budget_envelopes(group_id,budget_id,category_id,assigned_amount) VALUES ($1,$2,$3,20)',[ids.a,ids.budgetA,ids.catA])
    await asUser(ids.viewer, () => expect(db.query("SELECT clone_budget($1,$2,'Copia','2026-02-01','2026-02-28')",[ids.a,ids.budgetA])).rejects.toThrow(/Acceso denegado/))
    await asUser(ids.editor, async () => {
      await expect(db.query("SELECT clone_budget($1,$2,'Copia','2026-02-01','2026-02-28')",[ids.a,ids.budgetB])).rejects.toThrow(/no disponible/)
      const result = await db.query("SELECT clone_budget($1,$2,'Copia','2026-02-01','2026-02-28') AS count",[ids.a,ids.budgetA])
      expect(result.rows).toEqual([{count:1}])
    })
  })
  it('el agregado incluye más de 1000 movimientos y no revela el otro grupo', async () => {
    await db.query("INSERT INTO transactions(group_id,budget_id,category_id,amount,date,type) SELECT $1,$2,$3,2,'2026-01-02','expense' FROM generate_series(1,1200)",[ids.a,ids.budgetA,ids.catA])
    await asUser(ids.editor, async () => {
      const result = await db.query<{ totals: { amount: number; count: number }[] }>('SELECT budget_category_totals($1,$2) AS totals',[ids.a,ids.budgetA])
      expect(result.rows[0].totals[0].count).toBe(1201)
      expect(result.rows[0].totals[0].amount).toBe(2410)
      const other = await db.query('SELECT budget_category_totals($1,$2) AS totals',[ids.b,ids.budgetB])
      expect(other.rows).toEqual([{ totals: [] }])
    })
  })
  it('registra actor y valores; un miembro no puede alterar el historial', async () => {
    await asUser(ids.admin, async () => {
      const { rows } = await db.query('SELECT actor_id, new_data FROM audit_log WHERE group_id=$1 AND table_name=$2 AND actor_id=$3',[ids.a,'transactions',ids.editor])
      expect(rows.length).toBeGreaterThan(0)
      await expect(db.exec('DELETE FROM audit_log')).rejects.toThrow(/permission denied/i)
      await expect(db.exec('TRUNCATE audit_log')).rejects.toThrow(/permission denied/i)
    })
    await asUser(ids.viewer, async () => {
      expect((await db.exec('SELECT * FROM audit_log'))[0].rows).toHaveLength(0)
    })
  })
  it('revierte el presupuesto si falla la copia de sobres', async () => {
    await db.exec(`CREATE FUNCTION public.fail_clone_test() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'simulated'; END $$;
      CREATE TRIGGER fail_clone BEFORE INSERT ON budget_envelopes FOR EACH ROW EXECUTE FUNCTION public.fail_clone_test();`)
    try {
      await asUser(ids.editor, () => expect(db.query("SELECT clone_budget($1,$2,'No debe existir','2026-03-01','2026-03-31')",[ids.a,ids.budgetA])).rejects.toThrow('simulated'))
      expect((await db.query("SELECT id FROM budgets WHERE name='No debe existir'")).rows).toHaveLength(0)
    } finally {
      await db.exec('DROP TRIGGER fail_clone ON budget_envelopes; DROP FUNCTION public.fail_clone_test()')
    }
  })

  it('un lector no actualiza ni borra ninguna tabla financiera directamente', async () => {
    await asUser(ids.viewer, async () => {
      for (const [table, assignment] of [
        ['transactions','amount=amount'], ['budgets','name=name'], ['categories','name=name'],
        ['budget_envelopes','assigned_amount=assigned_amount'], ['savings_goals','name=name'],
        ['savings_contributions','amount=amount'],
      ]) {
        expect((await db.exec(`UPDATE ${table} SET ${assignment} RETURNING id`))[0].rows).toHaveLength(0)
        expect((await db.exec(`DELETE FROM ${table} RETURNING id`))[0].rows).toHaveLength(0)
      }
    })
  })
  it('un registro no cambia de grupo aunque el actor tenga acceso a ambos', async () => {
    await expect(db.query('UPDATE transactions SET group_id=$1,budget_id=$2,category_id=$3 WHERE group_id=$4',[ids.b,ids.budgetB,ids.catB,ids.a])).rejects.toThrow(/mover un registro/)
  })

})
