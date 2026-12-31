const fs = require('node:fs/promises')
const {createWriteStream} = require('node:fs')
const path = require('node:path')
const {pipeline} = require('node:stream/promises')
const {Transform} = require('node:stream')
const yauzl = require('yauzl')
const {Problem, ensure, file, directory, valid} = require('./core')

const uv = {
  url:'https://github.com/astral-sh/uv/releases/download/0.14.0/uv-x86_64-pc-windows-msvc.zip',
  size:15809813, sha256:'4599e5fcab7f4eb1c1524c2ead0a95f825971b5d32015cdc22477193b4b7e27f'
}
const nemo = {
  url:'https://github.com/NVIDIA/NeMo-Speech.cpp/releases/download/v0.4.0/nemo-speech-0.4.0-windows-x86_64-cuda.zip',
  size:544367460, sha256:'9f0bea4b64151d06b6205794abd1b57892a1ec1e2faefabc65e712c109bbcf8a'
}
const parakeet = {
  filename:'parakeet-tdt-0.6b-v3-Q8_0.gguf',
  url:'https://huggingface.co/handy-computer/parakeet-tdt-0.6b-v3-gguf/resolve/85ac09ea12fc4b1112fa76810059364bc6adc9de/parakeet-tdt-0.6b-v3-Q8_0.gguf',
  size:739508576, sha256:'5859f77944efcd8eafa23a6350731960b2b55b2203df51f319665c807d802cc7'
}
const models = require('./models.json').flatMap(model => model.artifacts.map(a => ({
  ...a, folder:model.repo.split('/')[1], revision:model.revision,
  url:'https://huggingface.co/'+model.repo+'/resolve/'+model.revision+'/'+a.filename
})))

async function request(url, headers, signal) {
  for (let n=0; n<8; n++) {
    const u = new URL(url)
    ensure(u.protocol==='https:' && !u.username && !u.password, 'URL de download não segura.')
    const r = await fetch(u, {redirect:'manual', headers, signal})
    if (![301,302,303,307,308].includes(r.status)) return r
    await r.body?.cancel()
    url = new URL(r.headers.get('location'),u).href
  }
  throw new Problem('Excesso de redirecionamentos no download.')
}

// Offsets in the partial file are logical offsets. The tokenizer is two
// non-contiguous slices of a .nemo archive, in the order in NVIDIA's index.
async function download(spec, dest, progress=()=>{}, get=request) {
  if (await valid(dest,spec)) return dest
  const part = dest+'.part'
  await directory(path.dirname(dest))
  let done = 0
  try {
    const st = await fs.lstat(part)
    ensure(st.isFile(), 'Destino parcial inválido.')
    done = st.size
    if (done>spec.size) { await fs.truncate(part,0); done=0 }
  } catch (err) { if (err.code!=='ENOENT') throw err }
  let base = 0
  for (const {start,end} of spec.ranges || [{start:0,end:spec.size-1}]) {
    const finish = base+end-start+1
    while (done<finish) {
      const from = start+done-base
      const headers = {'Accept-Encoding':'identity'}
      if (from || spec.ranges) headers.Range = 'bytes='+from+'-'+end
      const controller = new AbortController()
      const timer = setTimeout(()=>controller.abort(),60000)
      try {
        const r = await get(spec.url, headers, controller.signal)
        if (r.status===200 && !spec.ranges) {
          if (done) { await fs.truncate(part,0); done=0 }
        } else {
          const range = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(r.headers.get('content-range'))
          ensure(r.status===206 && range && +range[1]===from && +range[2]<=end &&
            +range[2]>=from && +range[3]===(spec.ranges ? 1470208000 : spec.size),
            'Servidor sem suporte ao intervalo solicitado. Tente novamente em outra rede.')
        }
        const expected = r.status===206 ? +r.headers.get('content-range').split(/[-/]/)[1]-from+1 : spec.size
        const initial = done
        const monitor = new Transform({transform(chunk,enc,cb) {
          timer.refresh()
          if (done+chunk.length>finish) return cb(new Problem('Download maior que o previsto.'))
          done+=chunk.length
          progress(done,spec.size)
          cb(null,chunk)
        }})
        await pipeline(r.body,monitor,createWriteStream(part,{flags:'a'}))
        ensure(done-initial===expected,'Transferência incompleta. Tente novamente para retomar.')
      } catch (error) {
        controller.abort()
        if (error instanceof Problem || error.code==='ENOSPC') throw error
        throw new Problem('Download interrompido. Verifique a conexão e tente novamente para retomar.')
      } finally { clearTimeout(timer) }
    }
    base = finish
  }
  if (!(await valid(part,spec))) {
    await fs.rm(part,{force:true})
    throw new Problem('SHA-256 divergente. Arquivo descartado. Repita o download.')
  }
  await fs.rename(part,dest)
  return dest
}

async function obtain(spec, dest, candidates, progress, cache) {
  for (const name of candidates.filter(Boolean)) {
    if (await valid(name,spec)) {
      await directory(path.dirname(dest))
      await fs.copyFile(name,dest)
      ensure(await valid(dest,spec),'Falha ao conferir a cópia local.')
      return dest
    }
  }
  if (!cache) return download(spec,dest,progress)
  const archive=await download(spec,path.join(cache,spec.filename),progress)
  await fs.copyFile(archive,dest)
  ensure(await valid(dest,spec),'Falha ao copiar o arquivo verificado.')
  return dest
}

// Only known flat names are written. No path from the ZIP is used as destination.
async function extract(zipPath, dest, names) {
  await directory(dest)
  return new Promise((resolve,reject)=>{
    yauzl.open(zipPath,{lazyEntries:true},(error,zip)=>{
      if (error) return reject(error)
      const wanted = new Set(names)
      zip.on('error',reject)
      zip.on('end',()=>wanted.size ? reject(new Problem('O pacote oficial está incompleto.')) : resolve())
      zip.on('entry', entry=>{
        const name = path.posix.basename(entry.fileName)
        if (!wanted.has(name)) return zip.readEntry()
        wanted.delete(name)
        zip.openReadStream(entry,(err,stream)=>{
          if (err) { zip.close(); reject(err); return }
          pipeline(stream,createWriteStream(path.join(dest,name),{flags:'wx'}))
            .then(()=>zip.readEntry(), e=>{ zip.close(); reject(e) })
        })
      })
      zip.readEntry()
    })
  })
}

async function tokenizer(archive, dest, spec) {
  // Read only the checked 31 MB slices. Header names vary (./ prefix, PAX),
  // so locate file bodies by the size field and always verify their SHA-256.
  const data = await fs.readFile(archive)
  const remaining = new Set(spec.members)
  const {createHash} = require('node:crypto')
  await directory(dest)
  for (let i=0;i+512<=data.length && remaining.size;i+=512) {
    const size = parseInt(data.toString('ascii',i+124,i+136),8)
    for (const member of remaining) {
      if (size!==member.size) continue
      const body = data.subarray(i+512,i+512+size)
      if (createHash('sha256').update(body).digest('hex')!==member.sha256) continue
      await fs.writeFile(path.join(dest,member.name), body)
      remaining.delete(member)
    }
  }
  ensure(!remaining.size, 'Tokenizer incompleto. Confira a versão do NeMo e tente reparar.')
}
module.exports = {uv,nemo,parakeet,models,download,obtain,extract,tokenizer}
