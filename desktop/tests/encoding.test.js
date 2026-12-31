const {test} = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const path = require('node:path')

const root = path.resolve(__dirname, '..')

async function walk(dir) {
  const out = []
  for (const entry of await fs.readdir(dir, {withFileTypes: true})) {
    if (entry.name === 'node_modules' || entry.name === 'release' || entry.name === 'payload' || entry.name === 'work' || entry.name === '.git') continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...await walk(full))
    else out.push(full)
  }
  return out
}

function isTextFile(name) {
  return /.(js|json|html|css|md|txt|ps1|cs|cmd|yml|yaml)$/i.test(name)
}

test('arquivos de código/UI não têm BOM nem mojibake', async () => {
  const files = (await walk(root))
    .filter(isTextFile)
    .filter(f => path.basename(f) !== 'encoding.test.js')
  assert.ok(files.length > 10, 'varredura encontrou poucos arquivos: ' + files.length)

  const bad = []
  for (const file of files) {
    const buf = await fs.readFile(file)
    const rel = path.relative(root, file).replace(/\\/g, '/')
    if (buf.length >= 3 && buf[0] === 0xEF && buf[1] === 0xBB && buf[2] === 0xBF) bad.push(rel + ': UTF-8 BOM')
    if (buf.length >= 2 && buf[0] === 0xFF && buf[1] === 0xFE) bad.push(rel + ': UTF-16LE BOM')
    if (buf.length >= 2 && buf[0] === 0xFE && buf[1] === 0xFF) bad.push(rel + ': UTF-16BE BOM')

    const text = buf.toString('utf8')
    if (text.includes('�')) bad.push(rel + ': contém caractere de substituição (U+FFFD)')

    // Mojibake clássico: UTF-8 interpretado como Latin-1/CP1252 e salvo de novo.
    // Ã seguido de C1/Latin supplement (ex.: Ã§ Ã£ Ã¡) ou de ƒ (double-encode).
    const classic = text.match(/Ã[-¿ƒ]/g)
    if (classic) bad.push(rel + ': mojibake Ã... (' + [...new Set(classic)].join(' ') + ')')

    // Â perdido antes de C1/Latin supplement (ex.: Âº Â  ).
    const strayA = text.match(/Â[ -¿-]/g)
    if (strayA) bad.push(rel + ': mojibake Â... (' + [...new Set(strayA)].join(' ') + ')')

    // Resíduos de decodificação errada observados no bug (UTF-16/CP1252 misturado).
    const broken = text.match(/[ǦǜǟƑ┬]|��/g)
    if (broken) bad.push(rel + ': sequência corrompida (' + [...new Set(broken)].join(' ') + ')')
  }

  assert.deepEqual(bad, [])
})

test('mensagens-chave da UI permanecem legíveis em português', async () => {
  const app = await fs.readFile(path.join(root, 'ui', 'app.js'), 'utf8')
  const html = await fs.readFile(path.join(root, 'ui', 'index.html'), 'utf8')
  const main = await fs.readFile(path.join(root, 'src', 'main.js'), 'utf8')

  for (const needle of [
    'Caminho global:',
    'Não instalada',
    'Não disponível',
    'Injetar persona Gênesis',
    'Remover persona Gênesis',
    'OpenCode não foi detectado',
    'Persona Gênesis'
  ]) assert.ok(app.includes(needle), 'ui/app.js faltando: ' + needle)

  for (const needle of ['AI Gênesis', 'Navegação principal']) {
    assert.ok(html.includes(needle), 'ui/index.html faltando: ' + needle)
  }

  for (const needle of [
    'Solicitação de abertura enviada ao Windows.',
    'Ação de skill inválida.',
    'Operação inválida.',
    'Operação indisponível.',
    'Aguarde a operação terminar antes de fechar.',
    'Não foi possível abrir o painel.'
  ]) assert.ok(main.includes(needle), 'src/main.js faltando: ' + needle)
})
