import { writeFileSync } from 'node:fs'
import { createTestDatabase } from './test-database.mjs'
const db = await createTestDatabase()
function typeOf(type) {
  if (type.endsWith('[]')) return `(${typeOf(type.slice(0, -2))})[]`
  if (['integer','int4','int2','int8','smallint','bigint','numeric','double precision','real'].includes(type)) return 'number'
  if (['bool','boolean'].includes(type)) return 'boolean'
  if (['json','jsonb'].includes(type)) return 'Json'
  if (type === 'void') return 'undefined'
  return 'string'
}
try {
  const { rows: columns } = await db.query(`SELECT table_name, column_name, is_nullable, column_default, data_type FROM information_schema.columns WHERE table_schema='public' ORDER BY table_name,ordinal_position`)
  const { rows: relations } = await db.query(`
    SELECT t.relname AS source, c.conname AS name, target.relname AS target,
      ARRAY(SELECT a.attname FROM unnest(c.conkey) WITH ORDINALITY k(num,pos) JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=k.num ORDER BY k.pos) AS columns,
      ARRAY(SELECT a.attname FROM unnest(c.confkey) WITH ORDINALITY k(num,pos) JOIN pg_attribute a ON a.attrelid=c.confrelid AND a.attnum=k.num ORDER BY k.pos) AS referenced
    FROM pg_constraint c JOIN pg_class t ON t.oid=c.conrelid JOIN pg_namespace n ON n.oid=t.relnamespace
    JOIN pg_class target ON target.oid=c.confrelid JOIN pg_namespace tn ON tn.oid=target.relnamespace
    WHERE c.contype='f' AND n.nspname='public' AND tn.nspname='public' ORDER BY c.conname`)
  const { rows: functions } = await db.query(`SELECT p.oid,p.proname,p.proargnames,p.proargmodes,p.proallargtypes,p.pronargdefaults,p.proretset,
    ARRAY(SELECT format_type(t,NULL) FROM unnest(coalesce(p.proallargtypes,p.proargtypes::oid[])) t) AS types,
    format_type(p.prorettype,NULL) AS result
    FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.prorettype <> 'trigger'::regtype ORDER BY p.proname`)
  const tables = [...new Set(columns.map(c=>c.table_name))].map(table => {
    const cols=columns.filter(c=>c.table_name===table)
    const shape=(mode)=>'{\n'+cols.map(c=>`        ${c.column_name}${mode==='update'||(mode==='insert'&&(c.is_nullable==='YES'||c.column_default!==null))?'?':''}: ${typeOf(c.data_type)}${c.is_nullable==='YES'?' | null':''}`).join('\n')+'\n      }'
    const rel=relations.filter(r=>r.source===table).map(r=>`{ foreignKeyName: ${JSON.stringify(r.name)}; columns: ${JSON.stringify(r.columns)}; isOneToOne: false; referencedRelation: ${JSON.stringify(r.target)}; referencedColumns: ${JSON.stringify(r.referenced)} }`)
    return `    ${table}: {\n      Row: ${shape('row')}\n      Insert: ${shape('insert')}\n      Update: ${shape('update')}\n      Relationships: [${rel.join(',\n        ')}]\n    }`
  }).join('\n')
  const funcs=functions.map(f=>{
    const input=[];const output=[]
    f.types.forEach((type,i)=>{
      const field={name:f.proargnames?.[i]??`arg${i}`,type:typeOf(type)}
      if (!f.proargmodes || ['i','b','v'].includes(f.proargmodes[i])) input.push(field)
      if (f.proargmodes && ['o','b','t'].includes(f.proargmodes[i])) output.push(field)
    })
    const args=input.length?'{ '+input.map((a,i)=>`${a.name}${i>=input.length-f.pronargdefaults?'?':''}: ${a.type} | null`).join('; ')+' }':'Record<PropertyKey, never>'
    const result=output.length?'{ '+output.map(a=>`${a.name}: ${a.type} | null`).join('; ')+' }':typeOf(f.result)
    return `    ${f.proname}: { Args: ${args}; Returns: ${result}${f.proretset?'[]':''} }`
  }).join('\n')
  writeFileSync('src/types/database.ts',`// Generado por npm run db:types desde las migraciones. No editar manualmente.\nexport type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]\nexport type Database = { public: {\n  Tables: {\n${tables}\n  }\n  Views: Record<never, never>\n  Functions: {\n${funcs}\n  }\n  Enums: Record<never, never>\n  CompositeTypes: Record<never, never>\n} }\nexport type Row<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Row']\n`)
} finally { await db.close() }
