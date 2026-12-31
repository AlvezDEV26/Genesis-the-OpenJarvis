const assert=require('node:assert/strict')
const path=require('node:path')
const fs=require('node:fs/promises')
const manager=require('../src/manager')
const config=require('../src/config')
const {hardware,locate}=require('../src/diagnosis')
const {parakeet}=require('../src/assets')
const {directory}=require('../src/core')
const {command,probe}=require('../src/mcp')
const {bin,voiceProbe}=require('../src/voice')

async function test() {
  const work=await directory(path.resolve('work'))
  const root=await fs.mkdtemp(path.join(work,'it-'))
  const configFile=path.join(root,'opencode.jsonc')
  const original='\uFEFF{\r\n // preserved\r\n "permissions":[], "mcp":{"servers":{"other":{"enabled":true}}},\r\n}'
  await fs.writeFile(configFile,original,{flag:'wx'})
  const home=process.env.USERPROFILE
  const local=path.join(home,'AppData','Local')
  const events=[]
  const ctx={root,local,home:root,suite:path.resolve('payload'),temp:root,cache:work,
    services:path.join(root,'empty'),appData:root,
    parakeetSource:path.resolve('../Genesis-Voice/bin/engine/models',parakeet.filename),
    step:console.log,report:(kind,message)=>{events.push(kind);console.log(kind,message)},
    checkClosed:async()=>{},trash:async dir=>{
      assert.equal(path.dirname(dir),root)
      assert.match(path.basename(dir),/^(mcp|voice)-[a-f0-9]{12}$/)
      await fs.rm(dir,{recursive:true})
    }}
  await manager.pick(ctx,'config',configFile)
  const open=await locate(ctx,await manager.inventory(ctx))
  assert.equal(open.config,configFile)
  assert.ok(open.exe,'OpenCode Infinite necessário para ensaio de integração')
  const machine=await hardware(root)
  assert.ok(machine.supported)
  const scope=process.argv[2]||'all'
  if(scope!=='voice') {
    await manager.operate(ctx,'mcp','install')
    const state=await manager.inventory(ctx)
    const dir=manager.folder(ctx,'mcp',state.mcp.id)
    const doc=config.parse(await config.readConfig(configFile))
    assert.deepEqual(doc.value(config.serverPath).command,command(dir))
    assert.equal(doc.value(config.serverPath).protocol,config.protocol)
    assert.equal((await manager.inspect(ctx)).mode,'SAFE')
    assert.ok(events.includes('warn'),'O serviço ausente não deve ser confirmado')
    await manager.operate(ctx,'mcp','test')
    await manager.operate(ctx,'mcp','update')
    await manager.operate(ctx,'mcp','remove')
    assert.equal(config.parse(await config.readConfig(configFile)).value(config.serverPath),undefined)
    assert.equal(await fs.readFile(state.mcp.backup,'utf8'),original)
    assert.equal((await manager.inventory(ctx)).mcp,undefined)
  }
  if(scope!=='mcp') {
    assert.ok(machine.gpu?.supported,'GPU local necessária')
    await manager.operate(ctx,'voice','install')
    let state=await manager.inventory(ctx)
    const active=manager.folder(ctx,'voice',state.voice.id)
    const settings=path.join(bin(active),'settings.json')
    const custom=JSON.parse(await fs.readFile(settings,'utf8'))
    custom.Threshold=490
    await fs.writeFile(settings,JSON.stringify(custom))
    await manager.operate(ctx,'voice','repair')
    state=await manager.inventory(ctx)
    const repaired=manager.folder(ctx,'voice',state.voice.id)
    assert.notEqual(active,repaired)
    assert.equal(JSON.parse(await fs.readFile(path.join(bin(repaired),'settings.json'),'utf8')).Threshold,490)
    assert.ok(await manager.checkFiles(repaired,'voice'))
    await manager.operate(ctx,'voice','test')
    await manager.operate(ctx,'voice','update')
    await manager.operate(ctx,'voice','remove')
    assert.equal((await manager.inventory(ctx)).voice,undefined)
  }
  assert.equal(path.dirname(root),work)
  await fs.rm(root,{recursive:true,force:true})
  console.log('Integração isolada aprovada.')
}
test().catch(e=>{console.error(e.name,e.message);process.exitCode=1})
