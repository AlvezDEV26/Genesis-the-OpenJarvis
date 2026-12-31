const os = require('node:os')
const path = require('node:path')
const fs = require('node:fs/promises')
const http = require('node:http')
const {run,ps,psArgs,system,file,ensure,hash} = require('./core')

function gpus(output) {
  return output.split(/\r?\n/).map(line=>{
    const [name,driver,cap,vram]=line.split(/,\s*/)
    return {name,driver,cap,vram:Number(vram)||0,supported:parseFloat(driver)>=580 && Number(cap)>=7.5}
  }).filter(x=>x.name && x.driver)
}
async function hardware(root) {
  const free=await fs.statfs(root)
  const bins=[path.join(system,'nvidia-smi.exe'),path.join(process.env.ProgramFiles||'C:\\Program Files','NVIDIA Corporation','NVSMI','nvidia-smi.exe')]
  let cards=[]
  for (const name of bins) if (await file(name)) {
    const out=await run(name,['--query-gpu=name,driver_version,compute_cap,memory.total','--format=csv,noheader,nounits'],{timeout:8000}).catch(()=>'')
    cards=gpus(out)
    if(cards.length) break
  }
  const arch=os.machine()
  const build=Number(os.release().split('.')[2])
  return {os:process.platform==='win32'?'Windows '+(build>=22000?'11':'10')+' ('+build+')':os.type(),
    arch, supported:process.platform==='win32' && arch==='x86_64' && build>=22000,
    ram:os.totalmem(),free:free.bavail*free.bsize,gpu:cards.find(c=>c.supported)||cards[0]||null}
}
async function product(name) {
  if (!await file(name) || !/\.exe$/i.test(name) || /uninstall|setup/i.test(path.basename(name))) return
  if ((await fs.stat(name)).size===312425800 && await hash(name)==='fab470b14892c62a99e5379b4fd12f73a7c9c18a1fc2009af597d096b74d90ab') return
  const script='$i=[Diagnostics.FileVersionInfo]::GetVersionInfo($env:GENESIS_CANDIDATE); if ($i.ProductName -eq "OpenCode Infinite") { $i.FileVersion }'
  return run(ps,[...psArgs,'-Command',script],{env:{...process.env,GENESIS_CANDIDATE:name},timeout:8000}).catch(()=>'')
}
async function locate(ctx,prefs) {
  const configRoot=path.join(process.env.XDG_CONFIG_HOME || path.join(ctx.home,'.config'),'opencode')
  const configs=[prefs.config,process.env.OPENCODE_CONFIG,
    ...[configRoot,process.env.OPENCODE_CONFIG_DIR,path.join(ctx.appData,'opencode')].filter(Boolean)
      .flatMap(folder=>['opencode.jsonc','opencode.json'].map(x=>path.join(folder,x)))]
  let config
  for (const name of configs) if (name && /^opencode\.jsonc?$/i.test(path.basename(name)) && await file(name)) {config=name;break}
  const bases=[path.join(ctx.local,'Programs'),process.env.ProgramFiles,process.env['ProgramFiles(x86)']].filter(Boolean)
  const candidates=[prefs.exe,...bases.flatMap(root=>['ai.opencode.desktop/OpenCode.exe','OpenCode Infinite/OpenCode Infinite.exe',
    'OpenCode Infinite/OpenCode.exe','OpenCode/OpenCode.exe','OpenCode-Infinite/OpenCode-Infinite.exe'].map(name=>path.join(root,name)))]
  let exe,version
  for (const name of candidates) {
    if (!name) continue
    version=await product(name)
    if (version) {exe=name;break}
  }
  if (!exe) {
    const lookup = [
      '[Console]::OutputEncoding=[Text.Encoding]::UTF8',
      String.raw`$keys="HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*","HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*"`,
      'Get-ItemProperty -Path $keys -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -like "OpenCode*" } | ForEach-Object { $_.InstallLocation }'
    ].join(';')
    const paths=await run(ps,[...psArgs,'-Command',lookup],{timeout:6000}).catch(()=>'')
    for(const root of paths.split(/\r?\n/).filter(s=>/^[a-z]:\\/i.test(s)).slice(0,6)) {
      for(const base of ['OpenCode.exe','OpenCode Infinite.exe','OpenCode-Infinite.exe']) {
        const name=path.join(root,base)
        version=await product(name)
        if(version){exe=name;break}
      }
      if(exe) break
    }
  }
  return {exe,version,config,defaultConfig:path.join(configRoot,'opencode.jsonc')}
}
function loopback(value) {
  ensure(/^http:\/\/(127\.0\.0\.1|\[::1\]|localhost):[1-9]\d{0,4}\/?$/i.test(value),'Serviço não local.')
  const u=new URL(value)
  return {hostname:u.hostname==='[::1]'?'::1':'127.0.0.1',port:u.port||80}
}
function query(address,route,headers) {
  return new Promise((resolve,reject)=>{
    const req=http.get({...address,path:route,agent:false,headers},res=>{
      let data=''
      res.setEncoding('utf8')
      res.on('error',reject)
      res.on('data',chunk=>{data+=chunk;if (data.length>1048576) req.destroy(new Error())})
      res.on('end',()=>{
        clearTimeout(timer)
        try { if(res.statusCode===200) resolve(JSON.parse(data));else reject(new Error()) }
        catch(e) {reject(e)}
      })
    })
    const timer=setTimeout(()=>req.destroy(new Error()),4000)
    req.on('error',e=>{clearTimeout(timer);reject(e)})
  })
}
async function service(stateDir,home) {
  const records=(await fs.readdir(stateDir).catch(()=>[])).filter(n=>/^service(-[\w.-]+)?\.json$/.test(n)).slice(0,16)
  for (const name of records) {
    try {
      const full=path.join(stateDir,name)
      if (!await file(full) || (await fs.stat(full)).size>65536) continue
      const reg=JSON.parse(await fs.readFile(full,'utf8'))
      if(!Number.isInteger(+reg.pid) || +reg.pid<1) continue
      const address=loopback(reg.url)
      if(reg.password) {
        const check='if (Get-NetTCPConnection -State Listen -LocalPort '+address.port+
          ' -OwningProcess '+Number(reg.pid)+' -ErrorAction SilentlyContinue) { "owned" }'
        if(await run(ps,[...psArgs,'-Command',check],{timeout:5000})!=='owned') continue
      }
      const headers={}
      if(reg.password) headers.Authorization='Basic '+Buffer.from('opencode:'+reg.password).toString('base64')
      const info=await query(address,'/api/info',headers)
      if(+info.pid!==+reg.pid || !info.version || (reg.version && info.version!==reg.version)) continue
      headers['x-opencode-directory']=encodeURIComponent(home)
      const list=await query(address,'/api/mcp',headers)
      const state=list.data.find(x=>x.name==='genesis')?.status?.status
      return state==='connected'?'connected':state==='failed'?'failed':'pending'
    } catch { /* A stale registration is not a live service. */ }
  }
  return 'unknown'
}
module.exports={gpus,hardware,locate,service,product,loopback}
