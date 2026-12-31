const fs = require('node:fs/promises')
const path = require('node:path')
const {randomUUID} = require('node:crypto')
const {ensure,describe,directory,file,atomic} = require('./core')
const cfg = require('./config')
const diag = require('./diagnosis')
const skill = require('./skill')
const mcp = require('./mcp')
const voice = require('./voice')
const {parakeet,models}=require('./assets')
const version=require('../package.json').version

const names={mcp:'Genesis MCP',voice:'Genesis Voice'}
const samePath=(a,b)=>a && b && path.resolve(a).toLowerCase()===path.resolve(b).toLowerCase()
function folder(ctx,kind,id) {
  ensure(Object.hasOwn(names,kind) && /^[a-f0-9]{12}$/.test(id),'Inventário inválido. Confira a pasta de instalação.')
  return path.join(ctx.root,kind+'-'+id)
}
async function inventory(ctx) {
  const name=path.join(ctx.root,'inventory.json')
  if (!await file(name)) return {}
  const state=JSON.parse(await fs.readFile(name,'utf8'))
  for (const k of Object.keys(names)) if (state[k]) folder(ctx,k,state[k].id)
  return state
}
async function save(ctx,state) { await atomic(path.join(ctx.root,'inventory.json'),JSON.stringify(state,null,2)) }

async function checkFiles(dir,kind) {
  const files=kind==='mcp' ? [mcp.command(dir)[0],path.join(dir,'run.py'),path.join(dir,'uv.exe'),path.join(dir,'requirements.lock')]
    : ['settings.json','GenesisVoice.exe','engine/hex.exe','engine/models/'+parakeet.filename].map(f=>path.join(voice.bin(dir),f))
  if(kind==='voice') {
    for (const item of require('./runtime.json')) files.push(path.join(voice.rt(dir),item.name))
    for (const a of models) {
      if (a.members) for(const member of a.members) files.push(path.join(voice.modelRoot(dir),a.folder,a.directory,member.name))
      else files.push(path.join(voice.modelRoot(dir),a.folder,a.filename))
    }
  }
  for (const f of files) if (!await file(f)) return false
  return true
}
async function inspect(ctx) {
  const state=await inventory(ctx)
  const [machine,open,live]=await Promise.all([diag.hardware(ctx.root),diag.locate(ctx,state),diag.service(ctx.services,ctx.home)])
  let mode,registered=false,configError
  if (open.config) try {
    const text=await cfg.readConfig(open.config)
    const target=cfg.parse(text).value(cfg.serverPath)
    registered=target?.protocol===cfg.protocol
    if (state.mcp) registered=registered && samePath(open.config,state.mcp.config) &&
      JSON.stringify(target.command)===JSON.stringify(mcp.command(folder(ctx,'mcp',state.mcp.id)))
    if (target) mode=(await cfg.mode(ctx,text)).state
  } catch(e) {configError=describe(e)}
  let skillState
  try { skillState=await skill.status(ctx) } catch { skillState={installed:false,path:skill.paths(ctx).file,dir:skill.paths(ctx).dir,configHome:skill.configHome(ctx),sameAsSource:false} }
  const result={version,machine,open,live,mode,registered,configError,skill:skillState}
  for (const kind of Object.keys(names)) {
    const current=state[kind]
    result[kind]={managed:!!current,version:current?.version,checked:current?.checked,
      intact:!!current && await checkFiles(folder(ctx,kind,current.id),kind)}
  }
  return result
}
async function pick(ctx,key,name) {
  const state=await inventory(ctx)
  if (key==='exe') ensure(await diag.product(name),'Escolha o executável instalado do OpenCode Infinite.')
  else {
    ensure(key==='config','Seleção desconhecida.')
    await cfg.readConfig(name)
    ensure(!state.mcp || samePath(state.mcp.config,name),'Remova primeiro o MCP gerenciado da configuração anterior.')
  }
  state[key]=name
  await save(ctx,state)
}
async function setMode(ctx,mode) {
  const state=await inventory(ctx)
  const {config}=await diag.locate(ctx,state)
  ensure(config,'Localize a configuração do OpenCode.')
  return cfg.setMode(ctx,config,mode)
}
async function injectSkill(ctx) {
  const result=await skill.install(ctx)
  let openCodeDetected=false
  try { openCodeDetected=!!(await diag.locate(ctx,await inventory(ctx))).exe } catch {}
  return {...result,openCodeDetected}
}
async function removeSkill(ctx) {
  return skill.remove(ctx)
}
async function configChange(ctx,state,name,original,next) {
  const backup=await cfg.commit(name,original,next)
  try {
    if (state.mcp && !state.mcp.backup) {
      ensure(backup,'O registro não foi modificado.')
      state.mcp.backup=backup
      state.mcp.baseline=cfg.digest(original)
    }
    await save(ctx,state)
  } catch(e) {
    if (backup) await cfg.commit(name,next,original)
    throw e
  }
  return backup
}
async function registerMcp(ctx,state,entry,command,open) {
  const prev=state.mcp
  const name=open.config || open.defaultConfig
  ensure(!prev || samePath(prev.config,name),'Localize a configuração usada na instalação anterior.')
  if (!open.config) {
    await directory(path.dirname(name))
    await fs.writeFile(name,'{}\n',{flag:'wx',mode:0o600})
  }
  const original=await cfg.readConfig(name)
  const updated=cfg.register(original,command)
  const safe=await cfg.mode(ctx,updated,'SAFE')
  const raw=cfg.parse(safe.updated).raw(cfg.serverPath)
  state.config=name
  state.mcp={...entry,config:name,stamp:cfg.digest(raw),backup:prev?.backup,baseline:prev?.baseline}
  await configChange(ctx,state,name,original,safe.updated)
  const verified=await cfg.readConfig(name)
  ensure(cfg.parse(verified).value(cfg.serverPath)?.protocol===cfg.protocol &&
    (await cfg.mode(ctx,verified)).state==='SAFE','Confira o registro e o modo no OpenCode.')
}
async function detach(ctx,state) {
  const {config,backup,stamp,baseline}=state.mcp
  ensure(backup.startsWith(config+'.bak-genesis-') && path.dirname(backup)===path.dirname(config) && await file(backup),
    'Restaure o backup original ao lado do arquivo de configuração antes de remover.')
  const original=await fs.readFile(backup,'utf8')
  ensure(cfg.digest(original)===baseline,'O backup original foi alterado. Remoção interrompida.')
  const current=await cfg.readConfig(config)
  const updated=cfg.unregister(current,original,stamp)
  delete state.mcp
  await configChange(ctx,state,config,current,updated)
}

async function operate(ctx,kind,action) {
  ensure(Object.hasOwn(names,kind) && ['install','repair','update','remove','test'].includes(action),'Operação desconhecida.')
  const state=await inventory(ctx)
  const prev=state[kind]
  const previous=prev && folder(ctx,kind,prev.id)
  const {step,report}=ctx
  if (action==='update' && prev?.version===version) {
    ensure(await checkFiles(previous,kind),'Versão atual com arquivos ausentes. Use Reparar.')
    report('info',names[kind]+' já está na versão desta distribuição ('+version+').')
    return
  }
  if (kind==='voice' && previous) await ctx.checkClosed(previous)
  if (action==='test') {
    ensure(previous && await checkFiles(previous,kind),'Use Reparar para recuperar os arquivos ausentes.')
    if (kind==='voice') {
      step('Testando síntese CUDA e reconhecimento')
      await voice.voiceProbe(previous)
      report('ok','Síntese e reconhecimento confirmados em português.')
    } else {
      step('Verificando o servidor e o catálogo STDIO')
      await mcp.probe(previous)
      const doc=cfg.parse(await cfg.readConfig(prev.config)).value(cfg.serverPath)
      ensure(doc?.protocol===cfg.protocol && JSON.stringify(doc.command)===JSON.stringify(mcp.command(previous)),
        'O catálogo local respondeu, mas o registro mudou. Repare o MCP.')
      const live=await diag.service(ctx.services,ctx.home)
      if(live==='connected') report('ok','Catálogo local e conexão com o OpenCode confirmados.')
      else report('warn','O MCP respondeu localmente. Abra ou reinicie o OpenCode e verifique novamente.')
    }
    prev.checked=Date.now()
    await save(ctx,state)
    return
  }
  if (action==='remove') {
    ensure(previous,'Componente externo ou ausente. Nada foi removido.')
    step('Preservando configurações e backup')
    if (kind==='mcp') await detach(ctx,state)
    else {
      const settings=path.join(voice.bin(previous),'settings.json')
      if (await file(settings)) await fs.copyFile(settings,path.join(ctx.root,'voice-settings-'+prev.id+'.bak'))
      delete state.voice
      await save(ctx,state)
    }
    step('Enviando os arquivos gerenciados à Lixeira')
    await ctx.trash(previous)
    report('ok',names[kind]+' removido. Os backups foram preservados.')
    return
  }
  const hw=await diag.hardware(ctx.root)
  ensure(hw.supported,'Esta distribuição requer Windows 11 x64.')
  const open=await diag.locate(ctx,state)
  if (kind==='mcp') {
    ensure(open.exe,'Instale ou localize o OpenCode Infinite e tente de novo.')
    ensure(!prev || samePath(prev.config,open.config),'Selecione a configuração da instalação anterior.')
    if (open.config) await cfg.readConfig(open.config)
  } else ensure(hw.gpu?.supported,'Voice indisponível. Confira a GPU NVIDIA e o driver para CUDA 13. O MCP pode ser usado separadamente.')
  ensure(hw.free>(kind==='voice'?4.5:1.2)*1024**3,'Espaço livre insuficiente. Libere espaço no volume do aplicativo.')
  const entry={id:randomUUID().replaceAll('-','').slice(0,12),version}
  const dir=folder(ctx,kind,entry.id)
  await fs.mkdir(dir)
  let registering=false
  try {
    if (kind==='mcp') {
      const command=await mcp.installMcp(ctx,dir)
      step('Registrando o servidor com backup e SAFE MODE')
      entry.checked=Date.now()
      registering=true
      await registerMcp(ctx,state,entry,command,open)
      step('Consultando o OpenCode')
      const live=await diag.service(ctx.services,ctx.home)
      if(live!=='connected') report('warn','Catálogo STDIO validado. Reinicie o OpenCode e atualize o diagnóstico para confirmar a conexão.')
      else report('ok','O OpenCode informou que o Genesis MCP está conectado.')
    } else {
      await voice.installVoice(ctx,dir,previous,hw.gpu)
      entry.checked=Date.now()
      state.voice=entry
      await save(ctx,state)
      report('ok','O Voice sintetizou e reconheceu fala em português.')
    }
    if (previous) await ctx.trash(previous).catch(()=>report('warn','Feche o componente anterior. A pasta da versão antiga foi mantida.'))
  } catch(error) {
    // Never remove a directory that a committed entry or a config may reference.
    const active=await inventory(ctx)
    let keep=active[kind]?.id===entry.id
    if (!keep && registering) {
      try {
        const text=await cfg.readConfig(open.config || open.defaultConfig)
        keep=JSON.stringify(cfg.parse(text).value(cfg.serverPath)?.command)===JSON.stringify(mcp.command(dir))
      } catch { keep=true }
    }
    if (!keep) await fs.rm(dir,{recursive:true,force:true}).catch(()=>{})
    throw error
  }
}
module.exports={inspect,operate,inventory,pick,folder,setMode,registerMcp,detach,checkFiles,injectSkill,removeSkill}



