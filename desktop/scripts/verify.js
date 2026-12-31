const path=require('node:path')
const assert=require('node:assert/strict')
const fs=require('node:fs/promises')
const {execFileSync}=require('node:child_process')
const asar=require('@electron/asar')
const {hash,file,directory}=require('../src/core')
const {version}=require('../package.json')
const output='AI-Genesis-Setup.exe'

async function verify() {
  const installer=path.resolve('release',output)
  const cache=process.env.ELECTRON_BUILDER_CACHE || path.join(process.env.LOCALAPPDATA,'electron-builder','Cache')
  const files=await fs.readdir(cache,{recursive:true})
  const tool=files.find(f=>path.basename(f)==='7za.exe' && f.includes('7zip'))
  assert.ok(tool,'7-Zip do electron-builder não localizado.')
  const seven=(...args)=>execFileSync(path.join(cache,tool),args,{encoding:'utf8',windowsHide:true})
  const result=seven('t',installer,'-bsp0')
  assert.ok(result.includes('Everything is Ok'))
  const forbidden=/(^|[\\/])(\.venv|venv|__pycache__|\.env(?:\..*)?|session\.json|inventory\.json|[^\\/]+\.log|.*\.bak-genesis-.*|.*\.gguf)([\\/]|$)/i
  const entries=seven('l','-slt',installer).split(/\r?\n/).filter(l=>l.startsWith('Path = ')).map(l=>l.slice(7))
  assert.ok(!entries.some(name=>forbidden.test(name)))
  const root=await fs.mkdtemp(path.join(await directory(path.resolve('work')),'check-'))
  try {
    seven('x',installer,'-o'+root,'-y','AI-Genesis.exe','resources\\app.asar','resources\\suite\\*','-r')
    const handle=await fs.open(path.join(root,'AI-Genesis.exe'),'r')
    const header=Buffer.alloc(4096)
    try {await handle.read(header)} finally {await handle.close()}
    assert.equal(header.toString('ascii',0,2),'MZ')
    const pe=header.readUInt32LE(60)
    assert.equal(header.readUInt32LE(pe),0x4550)
    assert.equal(header.readUInt16LE(pe+4),0x8664)
    const app=path.join(root,'resources/app.asar')
    assert.ok(!asar.listPackage(app).some(name=>forbidden.test(name)))
    assert.equal(JSON.parse(asar.extractFile(app,'package.json')).version,version)
    for (const name of ['src','ui']) for(const item of await fs.readdir(name)) {
      const rel=path.join(name,item)
      assert.ok(asar.extractFile(app,rel).equals(await fs.readFile(rel)),'Refaça o build. Diferença em '+rel)
    }
    for (const name of ['OpenCode-Infinite.exe','config/Genesis-Mode.ps1','Genesis-MCP/requirements.lock',
      'Genesis-MCP/run.py','Genesis-Voice/bin/GenesisVoice.exe','Genesis-Voice/bin/engine/hex.exe']) {
      assert.equal(await hash(path.join(root,'resources/suite',name)),await hash(path.join('..',name)),name)
    }
    const allow=(await fs.readdir('payload',{recursive:true})).map(rel=>path.join('resources','suite',rel))
    for(const entry of entries.filter(e=>e.startsWith('resources\\suite\\'))) assert.ok(allow.includes(entry))
    assert.ok(await file(path.join(root,'resources/suite/Genesis-Voice/bin/VoiceProbe.exe')))
  } finally { await fs.rm(root,{recursive:true,force:true}) }
  const sha=await hash(installer)
  const dest=path.resolve('..','..',output)
  if (await file(dest)) {
    const last=(await fs.readFile(dest+'.sha256','utf8')).split(' ')[0]
    assert.equal(await hash(dest),last,'O instalador anterior foi modificado. Preserve-o antes de gerar outra versão.')
  }
  await fs.copyFile(installer,dest)
  assert.equal(await hash(dest),sha)
  await fs.writeFile(dest+'.sha256',sha+'  '+output+'\n')
  console.log('Pacote x64 verificado. '+output+'  SHA-256 '+sha)
}
verify().catch(e=>{console.error(e.message);process.exitCode=1})
