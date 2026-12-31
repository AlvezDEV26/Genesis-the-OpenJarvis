const path=require('node:path')
const fs=require('node:fs/promises')
const {execFileSync}=require('node:child_process')
const {hash,ensure,directory}=require('../src/core')
require('./icon')
async function stage() {
  if (!require('node:fs').existsSync('node_modules/electron/dist/electron.exe')) {
    execFileSync(process.execPath,['node_modules/electron/install.js'],{stdio:'inherit'})
  }
  const out=path.resolve('payload')
  const source=path.resolve('..')
  const pins={
    'OpenCode-Infinite.exe':'fab470b14892c62a99e5379b4fd12f73a7c9c18a1fc2009af597d096b74d90ab',
    'Genesis-Voice/bin/GenesisVoice.exe':'890ea74e3eea7c6e30d01f93b7e57e381794a4fa5966e3d95aef58334913f747',
    'Genesis-Voice/bin/engine/hex.exe':'846e22792cda7a24328d1e1812030f818f871e695b0f9fac3b6c66f8ed85d1e7'
  }
  const allow=[
    ...Object.keys(pins),'config/Genesis-Mode.ps1','THIRD_PARTY_NOTICES.md','docs/MODELOS-E-LICENCAS.md',
    'skill/genesis/SKILL.md',
    'Genesis-Voice/bin/LICENSE','Genesis-Voice/bin/THIRD_PARTY_NOTICES.md',
    'Genesis-MCP/run.py','Genesis-MCP/requirements.lock',
    ...['__init__','runtime','schemas','server','tools/clipboard','tools/desktop','tools/system','tools/web','windows']
      .map(file=>'Genesis-MCP/genesis_mcp/'+file+'.py')
  ]
  const licenses='Genesis-Voice/licenses/nemo-speech'
  for(const item of await fs.readdir(path.join(source,licenses),{recursive:true})) {
    if (/^(LICENSE|NOTICE|THIRD_PARTY_NOTICES\.md|EULA\.txt)$/.test(path.basename(item))) allow.push(licenses+'/'+item)
  }
  // Recreate only the private, generated staging directory. No broad repository globs.
  await fs.rm(out,{recursive:true,force:true})
  for (const rel of allow) {
    const src=path.join(source,rel)
    const dest=path.join(out,rel)
    ensure((await fs.lstat(src)).isFile(),'Arquivo ausente: '+rel)
    if (pins[rel]) ensure(await hash(src)===pins[rel],'Confira o arquivo Git LFS: '+rel)
    await directory(path.dirname(dest))
    await fs.copyFile(src,dest)
  }
  const bin=path.join(out,'Genesis-Voice','bin')
  const data=JSON.parse((await fs.readFile(path.join(source,'Genesis-Voice/bin/settings.json'),'utf8')).replace(/^\uFEFF/,''))
  const {SilenceMs,Threshold,BargeIn,Speaker,TimeoutSeconds}=data
  ensure([SilenceMs,Threshold,Speaker,TimeoutSeconds].every(Number.isInteger) && typeof BargeIn==='boolean','Template de voz invÃ¡lido.')
  await fs.writeFile(path.join(bin,'settings.json'),JSON.stringify({SilenceMs,Threshold,BargeIn,Speaker,TimeoutSeconds}))
  execFileSync(path.join(process.env.SystemRoot,'Microsoft.NET/Framework64/v4.0.30319/csc.exe'),
    ['/nologo','/target:exe','/platform:x64','/out:'+path.join(bin,'VoiceProbe.exe'),path.resolve('scripts/VoiceProbe.cs')],{stdio:'inherit'})
  console.log('Componentes de distribuiÃ§Ã£o conferidos.')
}
stage().catch(err=>{ console.error(err.message);process.exitCode=1 })

