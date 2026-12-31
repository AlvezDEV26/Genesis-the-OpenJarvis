const fs = require('node:fs/promises')
const path = require('node:path')
const {ensure,valid,run,directory,file,atomic,ps,psArgs} = require('./core')
const {nemo,parakeet,models,obtain,download,extract,tokenizer} = require('./assets')
const runtime = require('./runtime.json')
const bin = dir=>path.join(dir,'bin')
const modelRoot = dir=>path.join(dir,'models','nvidia')
const engine = dir=>path.join(bin(dir),'engine','models')
const rt = dir=>path.join(dir,'nemo','bin')

async function complete(folder,specs) {
  if (!folder) return false
  for (const spec of specs) if (!await valid(path.join(folder,spec.name),spec)) return false
  return true
}
async function voiceProbe(dir) {
  const exe=path.join(bin(dir),'VoiceProbe.exe')
  await run(exe,[],{cwd:bin(dir),timeout:180000, env:{...process.env,CUDA_CACHE_DISABLE:'1'}},
    'O teste local de síntese CUDA e reconhecimento falhou. Confira o driver NVIDIA, a memória da GPU e os ajustes de voz. Feche o Voice e tente reparar.')
}
async function modelPath(dir,local) {
  const root=modelRoot(dir)
  if (/^[\x00-\x7F]+$/.test(root)) return root
  const short=await run(ps,[...psArgs,'-Command','(New-Object -ComObject Scripting.FileSystemObject).GetFolder($env:GENESIS_MODEL_DIR).ShortPath'],
    {env:{...process.env,GENESIS_MODEL_DIR:root}}).catch(()=>'')
  if (short && /^[\x00-\x7F]+$/.test(short) && await fs.realpath(short).catch(()=>null)===await fs.realpath(root)) return short
  // Some NeMo 0.4.0 builds use narrow paths when opening tensors.
  const installed=path.join(local,'NeMoSpeech','models','nvidia')
  const advice='O NeMo requer um caminho local sem acentos. Verifique a pasta de usuário do Windows antes de reparar.'
  ensure(/^[\x00-\x7F]+$/.test(installed),advice)
  for (const asset of models) {
    const folder=path.join(installed,asset.folder,asset.revision)
    ensure(asset.members ? await complete(path.join(folder,asset.directory),asset.members)
      : await valid(path.join(folder,asset.filename),asset),advice)
  }
  return installed
}
async function installVoice(ctx,dir,previous,gpu) {
  const {step,local,cache,progress}=ctx
  ensure(gpu?.supported, 'Voice exige uma GPU NVIDIA compatível com CUDA 13. Verifique o driver e o nvidia-smi. Os outros componentes continuam disponíveis.')
  step('Preparando Voice e Hex')
  const source=path.join(ctx.suite,'Genesis-Voice','bin')
  await directory(engine(dir))
  for (const name of ['GenesisVoice.exe','VoiceProbe.exe','LICENSE','THIRD_PARTY_NOTICES.md','engine/hex.exe']) {
    await fs.copyFile(path.join(source,name),path.join(bin(dir),name))
  }
  step('Conferindo Parakeet v3')
  const model=path.join(engine(dir),parakeet.filename)
  await obtain(parakeet,model,[
    ctx.parakeetSource, previous && path.join(engine(previous),parakeet.filename),
    path.join(source,'engine','models',parakeet.filename),
    path.join(local,'GenesisSuite','Genesis-Voice','bin','engine','models',parakeet.filename)
  ],progress,cache)
  const mtime = (await fs.stat(model,{bigint:true})).mtimeNs
  await fs.writeFile(model+'.verified.json','{"bytes":'+parakeet.size+',"sha256":"'+parakeet.sha256+'","modified_ns":'+mtime+'}')
  step('Preparando NeMo-Speech 0.4.0 e CUDA')
  const sources=[previous && rt(previous),path.join(local,'Programs','NeMoSpeech','bin')]
  let reuse
  for (const candidate of sources) if (await complete(candidate,runtime)) { reuse=candidate; break }
  if (reuse) {
    await directory(rt(dir))
    for (const item of runtime) await fs.copyFile(path.join(reuse,item.name),path.join(rt(dir),item.name))
  } else {
    const archive=await download(nemo,path.join(cache,'nemo-0.4.0.zip'),progress)
    await extract(archive,rt(dir),runtime.map(i=>i.name))
  }
  ensure(await complete(rt(dir),runtime),'O runtime CUDA difere da versão verificada. Confira o pacote 0.4.0 para Windows x64.')
  for (const asset of models) {
    const name=asset.directory||asset.filename
    const dest=path.join(modelRoot(dir),asset.folder,name)
    const sources=[previous && modelRoot(previous),path.join(local,'NeMoSpeech','models','nvidia')]
      .filter(Boolean).flatMap(root=>[path.join(root,asset.folder,asset.revision,name),path.join(root,asset.folder,name)])
    step({tts:'Verificando MagpieTTS v2607',codec:'Verificando NanoCodec',tokenizer:'Verificando os dez arquivos do tokenizer'}[asset.role])
    if (asset.members) {
      let reuse
      for (const source of sources) if (await complete(source,asset.members)) {reuse=source; break}
      if (reuse) {
        await directory(dest)
        for (const item of asset.members) await fs.copyFile(path.join(reuse,item.name),path.join(dest,item.name))
      } else {
        const archive=await download(asset,path.join(cache,'tokenizer-v2607.tar'),progress)
        await tokenizer(archive,dest,asset)
      }
      ensure(await complete(dest,asset.members),'Dicionário ou tokenizer incorreto. Repare o Voice.')
    } else {
      const cached=path.join(cache,asset.filename)
      let localCopy
      for (const source of sources) if (await valid(source,asset)) { localCopy=source; break }
      if (!localCopy) localCopy=await download(asset,cached,progress)
      await directory(path.dirname(dest))
      await fs.copyFile(localCopy,dest)
      ensure(await valid(dest,asset),'Modelo inválido após a cópia. Tente reparar.')
    }
  }
  step('Configurando o aplicativo de voz')
  const old=previous && path.join(bin(previous),'settings.json')
  let settings
  try {
    settings=JSON.parse((await fs.readFile(await file(old)?old:path.join(source,'settings.json'),'utf8')).replace(/^\uFEFF/,''))
    ensure(settings && typeof settings==='object' && !Array.isArray(settings),'Ajustes inválidos.')
  } catch { ensure(false,'Confira o settings.json do Voice. Os ajustes anteriores foram mantidos.') }
  settings.NemoBin=rt(dir)
  settings.Models=await modelPath(dir,local)
  await atomic(path.join(bin(dir),'settings.json'),JSON.stringify(settings,null,2))
  step('Testando síntese CUDA e reconhecimento em português')
  await voiceProbe(dir)
  if (previous && await file(path.join(bin(previous),'session.json'))) {
    await fs.copyFile(path.join(bin(previous),'session.json'),path.join(bin(dir),'session.json'))
  }
}
module.exports={installVoice,voiceProbe,bin,rt,engine,modelRoot,complete}
