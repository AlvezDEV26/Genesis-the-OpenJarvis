const {test} = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const path = require('node:path')
const os = require('node:os')
const manager = require('../src/manager')
const skill = require('../src/skill')
const {Problem} = require('../src/core')

async function mk(t, name) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), name))
  t.after(() => fs.rm(root, {recursive: true, force: true}))
  const suite = path.join(root, 'suite')
  const sourceDir = path.join(suite, 'skill', 'genesis')
  await fs.mkdir(sourceDir, {recursive: true})
  const content = '---\nname: genesis\n---\n\n# Genesis persona\n'
  await fs.writeFile(path.join(sourceDir, 'SKILL.md'), content, 'utf8')
  const ctx = {
    suite,
    home: path.join(root, 'Users', 'Conta Teste Com Espaço'),
    root: path.join(root, 'state'),
    appData: path.join(root, 'AppData', 'Roaming'),
    local: path.join(root, 'AppData', 'Local'),
    temp: path.join(root, 'temp'),
    cache: path.join(root, 'cache'),
    services: path.join(root, 'services')
  }
  await fs.mkdir(ctx.root, {recursive: true})
  await fs.mkdir(ctx.temp, {recursive: true})
  await fs.mkdir(ctx.cache, {recursive: true})
  return {root, suite, content, ctx}
}

test('injectSkill instala a skill e reporta openCodeDetected=false quando OpenCode não existe', async t => {
  const {ctx, content} = await mk(t, 'genesis-inject-')
  const old = process.env.XDG_CONFIG_HOME
  const oldPath = process.env.PATH
  const oldPf = process.env.ProgramFiles
  const oldPf86 = process.env['ProgramFiles(x86)']
  process.env.XDG_CONFIG_HOME = path.join(ctx.home, '.config')
  process.env.PATH = ''
  process.env.ProgramFiles = path.join(ctx.root, 'PF')
  process.env['ProgramFiles(x86)'] = path.join(ctx.root, 'PF86')
  t.after(() => {
    if (old === undefined) delete process.env.XDG_CONFIG_HOME; else process.env.XDG_CONFIG_HOME = old
    if (oldPath === undefined) delete process.env.PATH; else process.env.PATH = oldPath
    if (oldPf === undefined) delete process.env.ProgramFiles; else process.env.ProgramFiles = oldPf
    if (oldPf86 === undefined) delete process.env['ProgramFiles(x86)']; else process.env['ProgramFiles(x86)'] = oldPf86
  })

  const result = await manager.injectSkill(ctx)
  assert.equal(result.openCodeDetected, false)
  assert.equal(result.path, path.join(ctx.home, '.config', 'opencode', 'skills', 'genesis', 'SKILL.md'))
  assert.equal(await fs.readFile(result.path, 'utf8'), content)
})

test('inspect inclui status da skill mesmo sem OpenCode instalado', async t => {
  const {ctx} = await mk(t, 'genesis-inspect-')
  const old = process.env.XDG_CONFIG_HOME
  const oldPath = process.env.PATH
  const oldPf = process.env.ProgramFiles
  const oldPf86 = process.env['ProgramFiles(x86)']
  process.env.XDG_CONFIG_HOME = path.join(ctx.home, '.config')
  process.env.PATH = ''
  process.env.ProgramFiles = path.join(ctx.root, 'PF')
  process.env['ProgramFiles(x86)'] = path.join(ctx.root, 'PF86')
  t.after(() => {
    if (old === undefined) delete process.env.XDG_CONFIG_HOME; else process.env.XDG_CONFIG_HOME = old
    if (oldPath === undefined) delete process.env.PATH; else process.env.PATH = oldPath
    if (oldPf === undefined) delete process.env.ProgramFiles; else process.env.ProgramFiles = oldPf
    if (oldPf86 === undefined) delete process.env['ProgramFiles(x86)']; else process.env['ProgramFiles(x86)'] = oldPf86
  })

  const info = await manager.inspect(ctx)
  assert.equal(info.skill.installed, false)
  assert.equal(info.skill.path, path.join(ctx.home, '.config', 'opencode', 'skills', 'genesis', 'SKILL.md'))

  await manager.injectSkill(ctx)
  const info2 = await manager.inspect(ctx)
  assert.equal(info2.skill.installed, true)
  assert.equal(info2.skill.sameAsSource, true)
})

test('removeSkill remove apenas a persona Genesis', async t => {
  const {ctx} = await mk(t, 'genesis-remove-')
  const old = process.env.XDG_CONFIG_HOME
  process.env.XDG_CONFIG_HOME = path.join(ctx.home, '.config')
  t.after(() => { if (old === undefined) delete process.env.XDG_CONFIG_HOME; else process.env.XDG_CONFIG_HOME = old })

  await manager.injectSkill(ctx)
  const other = path.join(ctx.home, '.config', 'opencode', 'skills', 'outra', 'SKILL.md')
  await fs.mkdir(path.dirname(other), {recursive: true})
  await fs.writeFile(other, 'outra', 'utf8')

  const result = await manager.removeSkill(ctx)
  await assert.rejects(fs.access(result.path))
  assert.equal(await fs.readFile(other, 'utf8'), 'outra')
})

test('injectSkill falha como Problem (não como ReferenceError) quando skill fonte está ausente', async t => {
  const {ctx} = await mk(t, 'genesis-missing-')
  const old = process.env.XDG_CONFIG_HOME
  process.env.XDG_CONFIG_HOME = path.join(ctx.home, '.config')
  t.after(() => { if (old === undefined) delete process.env.XDG_CONFIG_HOME; else process.env.XDG_CONFIG_HOME = old })

  await fs.rm(path.join(ctx.suite, 'skill', 'genesis', 'SKILL.md'))
  await assert.rejects(() => manager.injectSkill(ctx), err => {
    assert.ok(err instanceof Problem)
    assert.match(err.message, /Skill do Gênesis não encontrada no pacote/)
    return true
  })
})

test('paths usa home do contexto sem depender de nome de usuário fixo', async t => {
  const {ctx} = await mk(t, 'genesis-path-')
  const old = process.env.XDG_CONFIG_HOME
  delete process.env.XDG_CONFIG_HOME
  t.after(() => { if (old === undefined) delete process.env.XDG_CONFIG_HOME; else process.env.XDG_CONFIG_HOME = old })

  const p = skill.paths(ctx)
  assert.equal(p.file, path.join(ctx.home, '.config', 'opencode', 'skills', 'genesis', 'SKILL.md'))
})
