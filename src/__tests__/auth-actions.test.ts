import { beforeEach, describe, expect, it, vi } from 'vitest'
const mocks = vi.hoisted(()=>({signUp:vi.fn(),updateUser:vi.fn(),from:vi.fn(),redirect:vi.fn()}))
vi.mock('@/utils/supabase/server',()=>({createClient:async()=>({auth:{signUp:mocks.signUp,updateUser:mocks.updateUser},from:mocks.from})}))
vi.mock('next/navigation',()=>({redirect:mocks.redirect}))
import { signup, updatePassword } from '@/app/actions/auth'
function form(password:string) {
  const data=new FormData()
  data.set('email','user@example.com');data.set('name','Usuario');data.set('password',password);data.set('confirmPassword',password)
  return data
}
beforeEach(()=>vi.clearAllMocks())
describe('Registro y contraseña',()=>{
  it('rechaza contraseñas cortas también en el servidor',async()=>{
    expect(await signup(form('corta'))).toHaveProperty('error')
    expect(await updatePassword(form('corta'))).toHaveProperty('error')
    expect(mocks.signUp).not.toHaveBeenCalled()
    expect(mocks.updateUser).not.toHaveBeenCalled()
  })
  it('sin sesión confirmada pide revisar el correo y no crea grupos',async()=>{
    mocks.signUp.mockResolvedValue({data:{user:{id:'user'},session:null},error:null})
    expect(await signup(form('una frase larga'))).toEqual({success:expect.stringContaining('Revisa tu correo')})
    expect(mocks.from).not.toHaveBeenCalled()
    expect(mocks.redirect).not.toHaveBeenCalled()
  })
  it('no devuelve errores internos del proveedor',async()=>{
    mocks.signUp.mockResolvedValue({data:{},error:{message:'sensitive internals'}})
    const result=await signup(form('una frase larga'))
    expect(result?.error).not.toContain('sensitive')
  })
})
