const fs = require('node:fs/promises')
const {createReadStream} = require('node:fs')
const {createHash, randomUUID} = require('node:crypto')
const path = require('node:path')
const {execFile} = require('node:child_process')

class Problem extends Error {}
function ensure(test, message) { if (!test) throw new Problem(message) }
function describe(error) {
  if (error instanceof Problem) return error.message
  if (error.code === 'ENOSPC') return 'Disco cheio. Libere espaço e tente de novo.'
  if (['EPERM','EACCES','EBUSY'].includes(error.code)) return 'Acesso negado. Feche os programas em uso e verifique as permissões da pasta.'
  if (error.code === 'ENOENT') return 'Arquivo ausente. Confira os caminhos e use Reparar.'
  return 'Operação interrompida. Verifique a instalação e tente reparar o componente.'
}
async function file(name) {
  if (!name) return false
  try { return (await fs.lstat(name)).isFile() } catch { return false }
}
async function directory(name) {
  await fs.mkdir(name, {recursive:true})
  ensure((await fs.lstat(name)).isDirectory(), 'Pasta redirecionada. Escolha uma pasta local.')
  return name
}
async function hash(name) {
  const h = createHash('sha256')
  for await (const part of createReadStream(name)) h.update(part)
  return h.digest('hex')
}
async function valid(name, spec) {
  return await file(name) && (await fs.stat(name)).size === spec.size && await hash(name) === spec.sha256
}
async function atomic(name, data, expected) {
  const temp = name + '.' + randomUUID() + '.tmp'
  try {
    await fs.writeFile(temp, data, {flag:'wx',mode:0o600,flush:true})
    if (expected !== undefined) {
      ensure((await fs.readFile(name)).equals(Buffer.from(expected)), 'O arquivo mudou durante a operação. Atualize o diagnóstico.')
    }
    await fs.rename(temp, name)
  } finally { await fs.rm(temp, {force:true}) }
}
async function run(exe, args, opts = {}, message = 'O processo não respondeu. Confira a instalação.') {
  return new Promise((resolve,reject) => {
    execFile(exe, args, {windowsHide:true, timeout:45000, maxBuffer:1048576, ...opts},
      (err,stdout) => err ? reject(new Problem(message)) : resolve(stdout.trim()))
  })
}
const system = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32')
const ps = path.join(system,'WindowsPowerShell','v1.0','powershell.exe')
const psArgs = ['-NoLogo','-NoProfile','-NonInteractive','-ExecutionPolicy','RemoteSigned']
module.exports = {Problem, ensure, describe, file, directory, hash, valid, atomic, run, system, ps, psArgs}
