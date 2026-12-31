const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs/promises')
const path=require('node:path')
const {createHash}=require('node:crypto')
const c=require('../src/config')
const {registerMcp,detach,inventory,folder,operate}=require('../src/manager')
const {download,obtain}=require('../src/assets')
const {gpus,loopback,service}=require('../src/diagnosis')
const {describe}=require('../src/core')
const cp=require('../src/mcp')
const fixture='\uFEFF{\r\n// manter\r\n"link":"https://example.org",\r\n"mcp":{"servers":{"outro":{"enabled":true},"genesis":{"type":"local", "command":["old", /* preservar */ "app"], "timeout":{"startup":123}, "custom":7,},},},\r\n"permissions":[{"action":"foo","resource":"*","effect":"ask"},],\r\n}'
const command=['C:\\Gênesis\\python.exe','-E','-s','-B','C:\\Gênesis\\run.py']
async function setup(t) {
  await fs.mkdir('work',{recursive:true})
  const root=await fs.mkdtemp(path.resolve('work/test-'))
  t.after(()=>fs.rm(root,{recursive:true,force:true}))
  return {suite:path.resolve('..'),root,temp:root}
}
test('JSONC conserva comentários, BOM, CRLF, servidores, permissões e campos locais',()=>{
  const next=c.register(fixture,command)
  const obj=c.parse(next).value([])
  assert.equal(obj.mcp.servers.genesis.protocol,'2026-07-28')
  assert.equal(obj.mcp.servers.genesis.timeout.startup,123)
  assert.equal(obj.mcp.servers.outro.enabled,true)
  assert.equal(obj.mcp.servers.genesis.custom,7)
  assert.deepEqual(obj.mcp.servers.genesis.command,command)
  assert.equal(obj.permissions[0].action,'foo')
  assert.equal(obj.permissions[1].effect,'ask')
  assert.ok(next.startsWith('\uFEFF{\r\n// manter') && next.includes('/* preservar */'))
  assert.equal(c.register(next,command),next)
})
test('JSON estrito permanece JSON e a reinstalação não duplica regras',()=>{
  for(const base of ['{}','{"mcp":{}}','{"permissions":[]}','{"mcp":{"servers":{}}}']) {
    const result=JSON.parse(c.register(c.register(base,command),command))
    assert.equal(result.permissions.length,1)
    assert.equal(result.mcp.servers.genesis.protocol,c.protocol)
  }
})
test('Estruturas incompatíveis ou ambíguas falham sem substituir dados',()=>{
  for(const bad of ['{','[]','{"mcp":false}','{"permissions":{}}','{"mcp":{},"mcp":{}}',
    '{"mcp":{"servers":{"genesis":{"type":"remote"}}}}']) assert.throws(()=>c.register(bad,command))
})
test('Genesis-Mode original confirma STATUS, JARVIS, SAFE em JSON e guarda backups locais',async t=>{
  const ctx=await setup(t)
  const cfg=path.join(ctx.root,'opencode.json')
  const original=c.register('{}',command)
  await fs.writeFile(cfg,original)
  assert.equal((await c.mode(ctx,original)).state,'SAFE')
  assert.equal(await c.setMode(ctx,cfg,'JARVIS'),'JARVIS')
  assert.equal(await c.setMode(ctx,cfg,'SAFE'),'SAFE')
  assert.equal(await fs.readFile(cfg,'utf8'),original)
  assert.equal((await fs.readdir(ctx.root)).filter(x=>x.includes('.bak-genesis-')).length,2)
})
test('A troca de modo preserva cada vírgula final e comentário do JSONC',async t=>{
  const ctx=await setup(t)
  const original=c.register(fixture,command)
  const enabled=await c.mode(ctx,original,'JARVIS')
  assert.equal(enabled.state,'JARVIS')
  assert.equal((await c.mode(ctx,enabled.updated,'SAFE')).updated,original)
})
test('A atualização reconhece a versão instalada sem alterar o servidor',async t=>{
  const ctx=await setup(t)
  const id='aaaaaaaaaaaa'
  const dir=folder(ctx,'mcp',id)
  const py=cp.command(dir)[0]
  await fs.mkdir(path.dirname(py),{recursive:true})
  for(const f of [py,...['run.py','uv.exe','requirements.lock'].map(n=>path.join(dir,n))]) await fs.writeFile(f,'')
  const version=require('../package.json').version
  await fs.writeFile(path.join(ctx.root,'inventory.json'),JSON.stringify({mcp:{version,id}}))
  const events=[]
  await operate({...ctx,report:(kind,message)=>events.push(message)},'mcp','update')
  assert.match(events[0],/já está/)
  assert.equal((await inventory(ctx)).mcp.id,id)
})
test('O script decide a precedência e recusa conflitos posteriores',async t=>{
  const ctx=await setup(t)
  const data=JSON.parse(c.register('{}',command))
  data.permissions.push({action:'*',resource:'*',effect:'ask'})
  await assert.rejects(c.mode(ctx,JSON.stringify(data),'JARVIS'),/Genesis-Mode/)
})
test('Registro e remoção transacionais preservam mudanças externas e cópia original',async t=>{
  const ctx=await setup(t)
  const config=path.join(ctx.root,'opencode.jsonc')
  await fs.writeFile(config,fixture)
  await registerMcp(ctx,{}, {id:'123456abcdef'},command,{config})
  const state=await inventory(ctx)
  assert.equal(await fs.readFile(state.mcp.backup,'utf8'),fixture)
  const text=await c.readConfig(config)
  await fs.writeFile(config,text.replace('example.org','example.net'))
  await detach(ctx,state)
  const restored=await c.readConfig(config)
  assert.equal(c.parse(restored).raw(c.serverPath),c.parse(fixture).raw(c.serverPath))
  assert.equal(c.parse(restored).value(['permissions']).length,1)
  assert.ok(restored.includes('example.net'))
})
test('Backup precede troca e conflito de escrita não é perdido',async t=>{
  const ctx=await setup(t)
  const file=path.join(ctx.root,'opencode.json')
  await fs.writeFile(file,'{"n":2}')
  await assert.rejects(c.commit(file,'{}','{"n":3}'),/mudou/)
  assert.equal(await fs.readFile(file,'utf8'),'{"n":2}')
})
test('Remover não apaga servidor alterado nem permissões personalizadas',()=>{
  const initial='{"mcp":{"servers":{"a":{}}},"permissions":[{"action":"x"}]}'
  const next=c.register(initial,command)
  const stamp=c.digest(c.parse(next).raw(c.serverPath))
  assert.throws(()=>c.unregister(next.replace('2026-07-28','outro'),initial,stamp))
  const obj=JSON.parse(c.unregister(next,initial,stamp))
  assert.deepEqual(obj,JSON.parse(initial))
})
test('Retoma do byte exato, confere SHA-256 e reutiliza cópia íntegra',async t=>{
  const ctx=await setup(t)
  const name=path.join(ctx.root,'a')
  const spec={size:6,sha256:c.digest('abcdef')}
  await fs.writeFile(name+'.part','ab')
  await download(spec,name,()=>{},async(_,headers)=>{
    assert.equal(headers.Range,'bytes=2-5')
    return new Response('cdef',{status:206,headers:{'Content-Range':'bytes 2-5/6'}})
  })
  await obtain(spec,name+'2',[name])
  assert.equal(await fs.readFile(name+'2','utf8'),'abcdef')
})
test('Um servidor sem Range reinicia a partir de zero, sem concatenar dados',async t=>{
  const ctx=await setup(t)
  const name=path.join(ctx.root,'a')
  await fs.writeFile(name+'.part','abc')
  await download({size:6,sha256:c.digest('abcdef')},name,()=>{},async()=>new Response('abcdef'))
  assert.equal(await fs.readFile(name,'utf8'),'abcdef')
})
test('Falha de hash ou intervalo inválido não promove arquivo parcial',async t=>{
  const ctx=await setup(t)
  const name=path.join(ctx.root,'a')
  const spec={size:6,sha256:createHash('sha256').update('abcdef').digest('hex')}
  await assert.rejects(download(spec,name,()=>{},async()=>new Response('abcdeg')),/SHA-256/)
  await assert.rejects(fs.access(name))
  await assert.rejects(download(spec,name,()=>{},async()=>new Response('bcdef',{status:206,headers:{'Content-Range':'bytes 1-5/6'}})),/intervalo/)
})
test('Detecção CUDA não aprova ausência, driver antigo ou capacidade insuficiente',()=>{
  assert.deepEqual(gpus(''),[])
  assert.deepEqual(gpus('A, 579.1, 8.6, 8192\nB, 610.1, 6.0, 1024\nC, 621.47, 8.6, 8192').map(x=>x.supported),[false,false,true])
})
test('Serviço só usa loopback e exige identidade correspondente',async t=>{
  const ctx=await setup(t)
  for(const u of ['https://127.0.0.1:80','http://127.0.0.1:3/stuff','http://other:3','http://127.0.0.1:1?'])assert.throws(()=>loopback(u))
  const srv=require('node:http').createServer((req,res)=>res.end(JSON.stringify(req.url==='/api/info'?{pid:123,version:'2.66.1'}:{data:[{name:'genesis',status:{status:'connected'}}]})))
  await new Promise(r=>srv.listen(0,'127.0.0.1',r))
  t.after(()=>srv.close())
  const url='http://127.0.0.1:'+srv.address().port
  const name=path.join(ctx.root,'service.json')
  await fs.writeFile(name,JSON.stringify({url,pid:345}))
  assert.equal(await service(ctx.root,ctx.root),'unknown')
  await fs.writeFile(name,JSON.stringify({url,pid:123}))
  assert.equal(await service(ctx.root,ctx.root),'connected')
})
test('Inventário recusa saída da raiz e mensagens não expõem saída de processos',()=>{
  assert.throws(()=>folder({root:'.'},'mcp','../x'))
  assert.throws(()=>folder({root:'.'},'../x','abcdefabcdef'))
  assert.doesNotMatch(describe(new Error('private-output')),/private-output/)
  assert.match(cp.command('m')[0],/\.venv/)
})
