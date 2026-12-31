const {test} = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const path = require('node:path')
const os = require('node:os')
const skill = require('../src/skill')

async function mk(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'genesis-skill-'))
  t.after(() => fs.rm(root, {recursive: true, force: true}))
  const suite = path.join(root, 'suite')
  const sourceDir = path.join(suite, 'skill', 'genesis')
  await fs.mkdir(sourceDir, {recursive: true})
  const content = '---\nname: genesis\n---\n\n# Gênesis\n'
  await fs.writeFile(path.join(sourceDir, 'SKILL.md'), content, 'utf8')
  return {root, suite, content}
}

test('paths usa XDG_CONFIG_HOME quando definido', async t => {
  const {root, suite} = await mk(t)
  const old = process.env.XDG_CONFIG_HOME
  process.env.XDG_CONFIG_HOME = path.join(root, 'xdg')
  t.after(() => { if (old === undefined) delete process.env.XDG_CONFIG_HOME; else process.env.XDG_CONFIG_HOME = old })
  const ctx = {home: path.join(root, 'home'), suite}
  const p = skill.paths(ctx)
  assert.equal(p.file, path.join(root, 'xdg', 'opencode', 'skills', 'genesis', 'SKILL.md'))
})

test('paths usa home/.config quando XDG_CONFIG_HOME não existe', async t => {
  const {root, suite} = await mk(t)
  const old = process.env.XDG_CONFIG_HOME
  delete process.env.XDG_CONFIG_HOME
  t.after(() => { if (old === undefined) delete process.env.XDG_CONFIG_HOME; else process.env.XDG_CONFIG_HOME = old })
  const ctx = {home: path.join(root, 'home'), suite}
  const p = skill.paths(ctx)
  assert.equal(p.file, path.join(root, 'home', '.config', 'opencode', 'skills', 'genesis', 'SKILL.md'))
})

test('status reporta não instalada quando arquivo não existe', async t => {
  const {root, suite} = await mk(t)
  const old = process.env.XDG_CONFIG_HOME
  process.env.XDG_CONFIG_HOME = path.join(root, 'xdg')
  t.after(() => { if (old === undefined) delete process.env.XDG_CONFIG_HOME; else process.env.XDG_CONFIG_HOME = old })
  const ctx = {home: path.join(root, 'home'), suite}
  const s = await skill.status(ctx)
  assert.equal(s.installed, false)
  assert.equal(s.sameAsSource, false)
  assert.match(s.path, /genesis[\\\/]SKILL\.md$/)
})

test('install cria pastas faltantes e copia a skill', async t => {
  const {root, suite, content} = await mk(t)
  const old = process.env.XDG_CONFIG_HOME
  process.env.XDG_CONFIG_HOME = path.join(root, 'xdg')
  t.after(() => { if (old === undefined) delete process.env.XDG_CONFIG_HOME; else process.env.XDG_CONFIG_HOME = old })
  const ctx = {home: path.join(root, 'home'), suite}
  const result = await skill.install(ctx)
  assert.equal(result.path, path.join(root, 'xdg', 'opencode', 'skills', 'genesis', 'SKILL.md'))
  const got = await fs.readFile(result.path, 'utf8')
  assert.equal(got, content)
  const s = await skill.status(ctx)
  assert.equal(s.installed, true)
  assert.equal(s.sameAsSource, true)
})

test('install sobrescreve skill existente', async t => {
  const {root, suite, content} = await mk(t)
  const old = process.env.XDG_CONFIG_HOME
  process.env.XDG_CONFIG_HOME = path.join(root, 'xdg')
  t.after(() => { if (old === undefined) delete process.env.XDG_CONFIG_HOME; else process.env.XDG_CONFIG_HOME = old })
  const ctx = {home: path.join(root, 'home'), suite}
  const target = path.join(root, 'xdg', 'opencode', 'skills', 'genesis', 'SKILL.md')
  await fs.mkdir(path.dirname(target), {recursive: true})
  await fs.writeFile(target, 'versao antiga', 'utf8')
  await skill.install(ctx)
  const got = await fs.readFile(target, 'utf8')
  assert.equal(got, content)
})

test('remove apaga só a skill genesis e mantém outras skills', async t => {
  const {root, suite} = await mk(t)
  const old = process.env.XDG_CONFIG_HOME
  process.env.XDG_CONFIG_HOME = path.join(root, 'xdg')
  t.after(() => { if (old === undefined) delete process.env.XDG_CONFIG_HOME; else process.env.XDG_CONFIG_HOME = old })
  const ctx = {home: path.join(root, 'home'), suite}
  await skill.install(ctx)
  const otherDir = path.join(root, 'xdg', 'opencode', 'skills', 'outra')
  await fs.mkdir(otherDir, {recursive: true})
  await fs.writeFile(path.join(otherDir, 'SKILL.md'), 'outra skill', 'utf8')

  const result = await skill.remove(ctx)
  assert.equal(result.path, path.join(root, 'xdg', 'opencode', 'skills', 'genesis', 'SKILL.md'))
  await assert.rejects(fs.access(result.path))
  await assert.rejects(fs.access(path.dirname(result.path)))
  assert.equal(await fs.readFile(path.join(otherDir, 'SKILL.md'), 'utf8'), 'outra skill')

  const s = await skill.status(ctx)
  assert.equal(s.installed, false)
})

test('remove é seguro quando a skill não existe', async t => {
  const {root, suite} = await mk(t)
  const old = process.env.XDG_CONFIG_HOME
  process.env.XDG_CONFIG_HOME = path.join(root, 'xdg')
  t.after(() => { if (old === undefined) delete process.env.XDG_CONFIG_HOME; else process.env.XDG_CONFIG_HOME = old })
  const ctx = {home: path.join(root, 'home'), suite}
  await skill.remove(ctx)
  const s = await skill.status(ctx)
  assert.equal(s.installed, false)
})


test('status não quebra quando o diretório de origem está ausente', async t => {
  const {root} = await mk(t)
  const old = process.env.XDG_CONFIG_HOME
  process.env.XDG_CONFIG_HOME = path.join(root, 'xdg')
  t.after(() => { if (old === undefined) delete process.env.XDG_CONFIG_HOME; else process.env.XDG_CONFIG_HOME = old })
  const ctx = {home: path.join(root, 'home'), suite: path.join(root, 'suite-ausente')}
  const s = await skill.status(ctx)
  assert.equal(s.installed, false)
  assert.equal(s.sameAsSource, false)
  assert.match(s.path, /genesis[\\/]SKILL\.md$/)
})

test('install funciona mesmo sem OpenCode detectado (apenas cria dirs e copia)', async t => {
  const {root, suite, content} = await mk(t)
  const old = process.env.XDG_CONFIG_HOME
  process.env.XDG_CONFIG_HOME = path.join(root, 'xdg')
  t.after(() => { if (old === undefined) delete process.env.XDG_CONFIG_HOME; else process.env.XDG_CONFIG_HOME = old })
  // home sem .config/opencode pré-existente
  const ctx = {home: path.join(root, 'home-vazio'), suite}
  const result = await skill.install(ctx)
  assert.equal(await fs.readFile(result.path, 'utf8'), content)
})

test('install falha com mensagem clara quando o pacote não tem a skill', async t => {
  const {root} = await mk(t)
  const old = process.env.XDG_CONFIG_HOME
  process.env.XDG_CONFIG_HOME = path.join(root, 'xdg')
  t.after(() => { if (old === undefined) delete process.env.XDG_CONFIG_HOME; else process.env.XDG_CONFIG_HOME = old })
  const ctx = {home: path.join(root, 'home'), suite: path.join(root, 'suite-vazio')}
  await assert.rejects(() => skill.install(ctx), /Skill do Gênesis não encontrada no pacote/)
})
