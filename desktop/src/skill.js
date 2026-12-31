const fs = require('node:fs/promises')
const path = require('node:path')
const {ensure, directory, hash, file} = require('./core')

const source = ctx => path.join(ctx.suite, 'skill', 'genesis', 'SKILL.md')
const configHome = ctx => process.env.XDG_CONFIG_HOME || path.join(ctx.home, '.config')
const paths = ctx => {
  const dir = path.join(configHome(ctx), 'opencode', 'skills', 'genesis')
  return {configHome: configHome(ctx), dir, file: path.join(dir, 'SKILL.md')}
}

async function same(a, b) {
  return await file(a) && await file(b) && (await fs.stat(a)).size === (await fs.stat(b)).size && await hash(a) === await hash(b)
}

async function status(ctx) {
  const p = paths(ctx)
  const src = source(ctx)
  let installed = false
  let sameAsSource = false
  try { installed = await file(p.file) } catch { installed = false }
  try { sameAsSource = installed && await file(src) ? await same(p.file, src) : false } catch { sameAsSource = false }
  return {
    installed,
    path: p.file,
    dir: p.dir,
    configHome: p.configHome,
    sameAsSource
  }
}

async function install(ctx) {
  const src = source(ctx)
  ensure(await file(src), 'Skill do Gênesis não encontrada no pacote. Reinstale o aplicativo.')
  const p = paths(ctx)
  await directory(p.dir)
  await fs.copyFile(src, p.file)
  ensure(await same(src, p.file), 'A skill foi copiada, mas a verificação falhou. Tente novamente.')
  return {path: p.file, dir: p.dir}
}

async function remove(ctx) {
  const p = paths(ctx)
  if (await file(p.file)) await fs.rm(p.file, {force: true})
  try {
    const items = await fs.readdir(p.dir)
    if (items.length === 0) await fs.rmdir(p.dir)
  } catch (err) {
    if (err && err.code !== 'ENOENT') throw err
  }
  return {path: p.file, dir: p.dir}
}

module.exports = {paths, status, install, remove, source, configHome}
