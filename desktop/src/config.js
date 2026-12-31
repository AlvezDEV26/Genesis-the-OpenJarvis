const path = require('node:path')
const fs = require('node:fs/promises')
const {randomUUID,createHash} = require('node:crypto')
const jsonc = require('jsonc-parser')
const {ensure, Problem, file, directory, atomic, run, ps, psArgs} = require('./core')
const protocol = '2026-07-28'
const serverPath = ['mcp','servers','genesis']
const rule = {action:'genesis_*', resource:'*', effect:'ask'}
const digest = value => createHash('sha256').update(value).digest('hex')
const end = node => node.offset+node.length

function parse(text) {
  const errors = []
  const tree = jsonc.parseTree(text.replace(/^\uFEFF/,' '), errors, {allowTrailingComma:true})
  ensure(tree?.type==='object' && !errors.length,'Configuração inválida. Corrija o JSONC antes de continuar.')
  function check(node) {
    if (node.type==='object') {
      const keys = node.children.map(p=>p.children[0].value)
      ensure(new Set(keys).size===keys.length,'Chave duplicada na configuração. Resolva a ambiguidade antes de instalar.')
    }
    node.children?.forEach(check)
  }
  check(tree)
  const at = keys=>jsonc.findNodeAtLocation(tree,keys)
  const raw = keys=>{const node=at(keys);return node && text.slice(node.offset,end(node))}
  const value = keys=>{const node=at(keys);return node && jsonc.getNodeValue(node)}
  return {at,raw,value}
}
function splice(text, start, to, next) { return text.slice(0,start)+next+text.slice(to) }
// Remove JSON tokens only. Keep line endings and comments even inside a command array.
function clear(text) {
  const scanner = jsonc.createScanner(text,false)
  let out=''
  for (let t=scanner.scan(); t!==jsonc.SyntaxKind.EOF; t=scanner.scan()) {
    if (t>=jsonc.SyntaxKind.LineCommentTrivia && t<=jsonc.SyntaxKind.Trivia)
      out+=text.slice(scanner.getTokenOffset(),scanner.getPosition())
  }
  return out
}
function put(text,keys,value) {
  const {at,raw} = parse(text)
  const node = at(keys)
  const val = JSON.stringify(value)
  if (node) {
    const prev = raw(keys)
    if (prev===val) return text
    if (Array.isArray(value) && node.type==='array') {
      if (JSON.stringify(jsonc.getNodeValue(node))===val) return text
      return splice(text,node.offset,end(node),clear(prev)+val)
    }
    return splice(text,node.offset,end(node),val)
  }
  const parent = at(keys.slice(0,-1))
  ensure(parent?.type==='object','Estrutura MCP inesperada. Confira mcp.servers e tente de novo.')
  const nl = text.includes('\r\n') ? '\r\n':'\n'
  const indent = '  '.repeat(keys.length)
  const src = nl+indent+JSON.stringify(keys.at(-1))+': '+val+(parent.children.length?',':nl+'  '.repeat(keys.length-1))
  return splice(text,parent.offset+1,parent.offset+1,src)
}
function appendRule(text) {
  const {at,value} = parse(text)
  const rules = value(['permissions'])
  if (rules===undefined) return put(text,['permissions'],[rule])
  ensure(Array.isArray(rules),'O OpenCode precisa de uma lista permissions compatível com o Infinite.')
  if (rules.some(item=>item?.action===rule.action && item.resource==='*')) return text
  const arr = at(['permissions'])
  const last = arr.children.at(-1)
  const pos = last ? end(last) : arr.offset+1
  return splice(text,pos,pos,(last?', ':'')+JSON.stringify(rule))
}
function register(text,command) {
  for (let i=1;i<=serverPath.length;i++) {
    const keys = serverPath.slice(0,i)
    const current = parse(text).at(keys)
    if (!current) text=put(text,keys,{})
    else ensure(current.type==='object','Configuração MCP incompatível. Verifique mcp.servers.genesis.')
  }
  const prev = parse(text).value(serverPath)
  ensure(!prev.url && (!prev.type || prev.type==='local') && prev.enabled!==false,
    'O servidor genesis é remoto ou está desativado. Revise o registro antes de continuar.')
  for (const [k,v] of Object.entries({type:'local',command,protocol,codemode:prev.codemode??false,
    timeout:prev.timeout??{startup:30000,catalog:15000,execution:30000}})) {
    if (['timeout','codemode'].includes(k) && Object.hasOwn(prev,k)) continue
    text=put(text,[...serverPath,k],v)
  }
  return appendRule(text)
}

function removeNode(text,node) {
  const items = node.parent.children
  const index = items.indexOf(node)
  const from = index>0 ? end(items[index-1]) : node.offset
  const to = index>0 ? end(node) : items[1]?.offset ?? end(node.parent)-1
  return splice(text,from,to,clear(text.slice(from,to)))
}
function ruleIndex(data) {
  return data.value(['permissions'])?.findIndex(item=>item?.action===rule.action && item.resource==='*') ?? -1
}
function unregister(text,original,stamp) {
  const current = parse(text)
  const old = parse(original)
  ensure(digest(current.raw(serverPath)||'')===stamp,'O registro genesis mudou fora do aplicativo. Confira o backup e repare antes de remover.')
  const index = ruleIndex(current)
  if (index>=0 && ruleIndex(old)<0) {
    const keys=['permissions',index]
    const actual=current.value(keys)
    ensure(Object.keys(actual).length===3 && ['allow','ask'].includes(actual.effect),'Regra personalizada. Revise antes de remover.')
    text=removeNode(text,current.at(keys))
  }
  const server = parse(text).at(serverPath)
  text = old.at(serverPath) ? splice(text,server.offset,end(server),old.raw(serverPath)) : removeNode(text,server.parent)
  parse(text)
  return text
}
async function readConfig(name) {
  ensure(/^opencode\.jsonc?$/i.test(path.basename(name)) && await file(name) && (await fs.stat(name)).size<8*1024*1024,
    'Selecione um arquivo local opencode.jsonc ou opencode.json válido.')
  const buf=await fs.readFile(name)
  const text=buf.toString('utf8')
  ensure(buf.equals(Buffer.from(text)), 'Salve a configuração em UTF-8 antes de instalar.')
  parse(text)
  return text
}
async function commit(name,original,next) {
  parse(next)
  if (original===next) return null
  const backup = name+'.bak-genesis-'+randomUUID()
  await fs.writeFile(backup,original,{flag:'wx',mode:0o600,flush:true})
  ensure((await fs.readFile(backup,'utf8'))===original,'Não foi possível conferir o backup.')
  await atomic(name,next,original)
  ensure(await readConfig(name)===next,'Falha ao confirmar a gravação. Confira o backup ao lado da configuração.')
  return backup
}
// ConvertFrom-Json in Windows PowerShell 5.1 rejects trailing commas.
// Mask only those tokens with one space, without shifting source offsets.
function compatible(text) {
  const scan=jsonc.createScanner(text,true)
  let comma=-1
  const offsets=[]
  for(let t=scan.scan();t!==jsonc.SyntaxKind.EOF;t=scan.scan()) {
    if(comma>=0 && [jsonc.SyntaxKind.CloseBraceToken,jsonc.SyntaxKind.CloseBracketToken].includes(t)) offsets.push(comma)
    comma=t===jsonc.SyntaxKind.CommaToken?scan.getTokenOffset():-1
  }
  if(!offsets.length) return text
  const chars=text.split('')
  for(const index of offsets) chars[index]=' '
  return chars.join('')
}
function applyScriptEdit(original,staged,result) {
  if(staged===result) return original
  let start=0,tail=0
  const limit=Math.min(staged.length,result.length)
  while(start<limit && staged[start]===result[start]) start++
  while(tail<limit-start && staged.at(-tail-1)===result.at(-tail-1)) tail++
  const updated=original.slice(0,start)+result.slice(start,result.length-tail)+original.slice(original.length-tail)
  ensure(compatible(updated)===result,'Não foi possível preservar a formatação JSONC.')
  parse(updated)
  return updated
}
// Genesis-Mode.ps1 looks for opencode.jsonc beside itself. Run the unmodified
// resource on a private copy, then compare-and-replace the selected source.
async function mode(ctx,text,wanted='STATUS') {
  ensure(['STATUS','SAFE','JARVIS'].includes(wanted),'Modo desconhecido.')
  const folder=await fs.mkdtemp(path.join(await directory(ctx.temp),'mode-'))
  const script=path.join(folder,'Genesis-Mode.ps1')
  const cfg=path.join(folder,'opencode.jsonc')
  try {
    await fs.copyFile(path.join(ctx.suite,'config','Genesis-Mode.ps1'),script)
    const staged=compatible(text)
    await fs.writeFile(cfg,staged,{mode:0o600})
    const output = await run(ps,[...psArgs,'-File',script,'-Mode',wanted],{cwd:folder},
      'Genesis-Mode recusou a configuração. Confira a regra global genesis_*, a ordem das permissões e a política do PowerShell.')
    const state = /^(SAFE|JARVIS) MODE\s+\|/m.exec(output)?.[1]
    ensure(state && (wanted==='STATUS' || wanted===state),'O script não confirmou o modo solicitado.')
    const updated = applyScriptEdit(text,staged,await readConfig(cfg))
    return {state,updated}
  } finally { await fs.rm(folder,{recursive:true,force:true}) }
}
async function setMode(ctx,config,wanted) {
  const text = await readConfig(config)
  const {updated} = await mode(ctx,text,wanted)
  await commit(config,text,updated)
  const confirmed = await mode(ctx,await readConfig(config))
  ensure(confirmed.state===wanted,'O estado mudou. Atualize o diagnóstico e tente novamente.')
  return confirmed.state
}
module.exports={protocol,parse,serverPath,register,unregister,readConfig,commit,mode,setMode,digest}
