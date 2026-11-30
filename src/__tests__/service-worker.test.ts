// @vitest-environment node
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { describe, expect, it, vi } from 'vitest'

function worker() {
  const listeners: Record<string, (event: unknown) => void> = {}
  const caches = { keys: vi.fn(async()=>['presupuesto-v1','presupuesto-v2','presupuesto-public-v3','presupuesto-public-v4','presupuesto-public-v5','otra-app']), delete:vi.fn(async(name:string)=>Boolean(name)), open:vi.fn() }
  const self = { location: {origin:'https://app.example'}, clients:{claim:vi.fn()}, addEventListener:(name:string,fn:(event:unknown)=>void)=>{listeners[name]=fn} }
  runInNewContext(readFileSync('public/sw.js','utf8'),{self,caches,URL})
  return {listeners,caches}
}

describe('Privacidad del service worker',()=>{
  it.each(['/dashboard','/dashboard?_rsc=abc','/auth/callback','/login','/api/data','https://otro.example/icon.svg'])('no intercepta ni cachea %s',path=>{
    const {listeners,caches}=worker()
    const respondWith=vi.fn()
    listeners.fetch({request:{url:new URL(path,'https://app.example').href,method:'GET'},respondWith})
    expect(respondWith).not.toHaveBeenCalled()
    expect(caches.open).not.toHaveBeenCalled()
  })
  it('elimina cachés privadas antiguas, sin borrar cachés ajenas',async()=>{
    const {listeners,caches}=worker()
    let pending:Promise<unknown>=Promise.resolve()
    listeners.activate({waitUntil:(p:Promise<unknown>)=>{pending=p}})
    await pending
    expect(caches.delete.mock.calls.map(([name])=>name)).toEqual(['presupuesto-v1','presupuesto-v2','presupuesto-public-v3','presupuesto-public-v4'])
  })
})
