const {app,BrowserWindow,ipcMain,dialog,shell,Menu} = require('electron')
const path = require('node:path')
const {pathToFileURL}=require('node:url')
const {spawn}=require('node:child_process')
const {Problem,ensure,describe,directory,hash,ps,psArgs,run} = require('./core')
const manager=require('./manager')
const diag=require('./diagnosis')
const ui=path.join(__dirname,'../ui/index.html')
const smoke=!app.isPackaged && process.argv.includes('--check-window')
let win,busy=false

if (smoke) {
  const work=path.resolve('work/window')
  require('node:fs').mkdirSync(work,{recursive:true})
  for(const key of ['userData','sessionData','logs','crashDumps']) app.setPath(key,work)
  app.disableHardwareAcceleration()
}
if(!app.requestSingleInstanceLock()) app.quit()
app.on('second-instance',()=>{if(win){win.restore();win.focus()}})

function show(kind,text) {
  if(!win.isDestroyed()) win.webContents.send('activity',{kind,text})
}
async function approve(title,message,detail,label) {
  const r=await dialog.showMessageBox(win,{type:'warning',title,message,detail,buttons:['Cancelar',label],cancelId:0,defaultId:0,noLink:true})
  return r.response===1
}
async function launch(exe) {
  const env={...process.env}
  for (const key of Object.keys(env)) if (/^(ELECTRON_|NODE_OPTIONS|NODE_PATH)/i.test(key)) delete env[key]
  return new Promise((resolve,reject)=>{
    const child=spawn(exe,[],{cwd:path.dirname(exe),detached:true,stdio:'ignore',env})
    child.once('error',()=>reject(new Problem('NÃ£o foi possÃ­vel abrir o aplicativo. Confira o executÃ¡vel selecionado.')))
    child.once('spawn',()=>{child.unref();resolve()})
  })
}
async function checkClosed(dir) {
  const answer=await run(ps,[...psArgs,'-Command',
    'if(Get-Process -Name GenesisVoice -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $env:GENESIS_VOICE_EXE }) { "running" }'],
    {env:{...process.env,GENESIS_VOICE_EXE:path.join(dir,'bin','GenesisVoice.exe')}})
  ensure(answer!=='running','Encerre o Genesis Voice pelo menu da bandeja e tente novamente.')
}
async function action(ctx,task,key) {
  if(task==='diagnose') return
  if(task==='skill') {
    ensure(['inject','remove'].includes(key),'Ação de skill inválida.')
    if(key==='inject') {
      show('step','Instalando a persona Gênesis no OpenCode...')
      const result=await manager.injectSkill(ctx)
      if(!result.openCodeDetected) show('warn','OpenCode não foi detectado. A skill foi instalada mesmo assim e ficará pronta quando o OpenCode for instalado.')
      show('ok','Persona Gênesis instalada em: '+result.path)
    } else {
      show('step','Removendo a persona Gênesis...')
      const result=await manager.removeSkill(ctx)
      show('ok','Persona Gênesis removida de: '+result.path)
    }
    return
  }
  if(task==='select') {
    ensure(['exe','config'].includes(key),'SeleÃ§Ã£o invÃ¡lida.')
    const exe=key==='exe'
    const selected=await dialog.showOpenDialog(win,{properties:['openFile'],title:exe?'ExecutÃ¡vel do OpenCode Infinite':'ConfiguraÃ§Ã£o do OpenCode',
      filters:[{name:exe?'Aplicativo':'ConfiguraÃ§Ã£o',extensions:exe?['exe']:['jsonc','json']}]})
    if(!selected.canceled) {await manager.pick(ctx,key,selected.filePaths[0]);show('ok','SeleÃ§Ã£o verificada e salva.')}
    return
  }
  if (task==='mode') {
    ensure(key==='JARVIS'||key==='SAFE','Modo desconhecido.')
    if (key==='JARVIS' && !await approve('AI GÃªnesis','Ativar JARVIS MODE?',
      'O OpenCode poderÃ¡ usar ferramentas genesis_* sem confirmaÃ§Ã£o individual, incluindo mouse, teclado e Ã¡rea de transferÃªncia. A mudanÃ§a Ã© global.','Ativar JARVIS MODE')) return
    const mode=await manager.setMode(ctx,key)
    show('ok',mode+' MODE confirmado pelo Genesis-Mode. Reinicie o OpenCode se a sessÃ£o nÃ£o atualizar.')
    return
  }
  if (task==='open') {
    const state=await manager.inventory(ctx)
    let exe
    if (key==='opencode') exe=(await diag.locate(ctx,state)).exe
    else if(key==='voice' && state.voice) exe=path.join(manager.folder(ctx,key,state.voice.id),'bin','GenesisVoice.exe')
    else if(key==='setup') {
      exe=path.join(ctx.suite,'OpenCode-Infinite.exe')
      ensure(await hash(exe)==='fab470b14892c62a99e5379b4fd12f73a7c9c18a1fc2009af597d096b74d90ab','O instalador do OpenCode nÃ£o pÃ´de ser verificado.')
    }
    ensure(exe,'Localize ou instale o aplicativo antes de abrir.')
    await launch(exe)
    show('info',key==='setup'?'Conclua o instalador original e atualize o diagnÃ³stico.':'SolicitaÃ§Ã£o de abertura enviada ao Windows.')
    return
  }
  ensure(['install','repair','update','remove','test'].includes(task) && ['mcp','voice','all'].includes(key),'OperaÃ§Ã£o invÃ¡lida.')
  const selected=key==='all'?['mcp','voice']:[key]
  if(task==='remove' && !await approve('Remover componente','Remover '+(key==='voice'?'Genesis Voice':'Genesis MCP')+'?',
    'Os arquivos gerenciados irÃ£o para a Lixeira. O registro do MCP serÃ¡ restaurado ao removÃª-lo. Os backups ficam disponÃ­veis.','Remover')) return
  const upToDate=task==='update' && (await manager.inventory(ctx)).mcp?.version===app.getVersion()
  if (selected.includes('mcp') && !['remove','test'].includes(task) && !upToDate) {
    const open=await diag.locate(ctx,await manager.inventory(ctx))
    if(open.exe && !await approve('InstalaÃ§Ã£o','Registrar o Genesis MCP em SAFE MODE?',
      (open.config?'SerÃ¡ criado um backup antes de atualizar ':'SerÃ¡ criada a configuraÃ§Ã£o ')+(open.config||open.defaultConfig)+'.\nO aplicativo usarÃ¡ Python e uv privados.','Continuar')) return
  }
  for (const kind of selected) {
    show('start',kind==='mcp'?'Genesis MCP':'Genesis Voice')
    try { await manager.operate(ctx,kind,task) }
    catch(e) { show('error',describe(e)) }
  }
}

async function start() {
  const home=app.getPath('home')
  const local=process.env.LOCALAPPDATA||path.join(home,'AppData','Local')
  const root=await directory(smoke ? path.resolve('work/window/root') : path.join(local,'AI-Genesis'))
  let last=0
  const ctx={root,local,home,appData:app.getPath('appData'),
    temp:await directory(path.join(root,'temp')),cache:await directory(path.join(root,'downloads')),
    suite:app.isPackaged?path.join(process.resourcesPath,'suite'):path.resolve(__dirname,'../payload'),
    services:path.join(process.env.XDG_STATE_HOME||path.join(home,'.local','state'),'opencode'),
    report:show,step:text=>show('step',text),checkClosed,trash:name=>shell.trashItem(name),
    progress:(done,total)=>{
      if(Date.now()-last<150 && done!==total) return
      last=Date.now()
      if(!win.isDestroyed()) win.webContents.send('activity',{kind:'bytes',done,total})
    }}
  Menu.setApplicationMenu(null)
  win=new BrowserWindow({title:'AI GÃªnesis',width:1180,height:815,minWidth:900,minHeight:685,
    show:false,backgroundColor:'#101622',icon:path.join(__dirname,'../ui/genesis.png'),
    webPreferences:{preload:path.join(__dirname,'preload.js'),contextIsolation:true,nodeIntegration:false,sandbox:true,webSecurity:true,devTools:!app.isPackaged}})
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  win.webContents.on('will-navigate',event=>event.preventDefault())
  win.webContents.session.setPermissionRequestHandler((_wc,_p,cb)=>cb(false))
  win.on('close',event=>{if(busy){event.preventDefault();show('warn','Aguarde a operaÃ§Ã£o terminar antes de fechar.')}})
  ipcMain.handle('operation',async(event,task,key)=>{
    if(event.senderFrame!==win.webContents.mainFrame || event.senderFrame.url!==pathToFileURL(ui).href || busy) return {error:'OperaÃ§Ã£o indisponÃ­vel.'}
    if(smoke && task!=='diagnose') return {error:'Janela de verificaÃ§Ã£o.'}
    busy=true
    let error
    try {await action(ctx,task,key)} catch(e) {error=describe(e)}
    try {return {data:await manager.inspect(ctx),error}}
    catch(e) {return {error:describe(e)}} finally {busy=false}
  })
  if(!smoke) win.once('ready-to-show',()=>win.show())
  await win.loadFile(ui)
  if(smoke) {
    for(let n=0;n<120;n++) {
      if(await win.webContents.executeJavaScript('document.body.dataset.ready==="true"')) break
      await new Promise(r=>setTimeout(r,250))
    }
    const fs=require('node:fs/promises')
    for(const page of ['overview','components','mode','history']) {
      const good=await win.webContents.executeJavaScript('window.preview("'+page+'")')
      if(!good) throw new Error()
      await new Promise(r=>setTimeout(r,300))
      await fs.writeFile(path.resolve('work',page+'.png'),(await win.webContents.capturePage()).toPNG())
    }
    app.exit(0)
  }
}
app.whenReady().then(start).catch(()=>{ if(!smoke) dialog.showErrorBox('AI GÃªnesis','NÃ£o foi possÃ­vel abrir o painel. Confira o acesso Ã  pasta local.');app.exit(1) })
app.on('window-all-closed',()=>app.quit())

