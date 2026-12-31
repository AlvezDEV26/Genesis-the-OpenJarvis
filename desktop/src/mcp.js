const fs = require('node:fs/promises')
const path = require('node:path')
const {ensure,directory,run,hash} = require('./core')
const {uv,download,extract} = require('./assets')
const {protocol} = require('./config')

function command(dir) {
  return [path.join(dir,'.venv','Scripts','python.exe'),'-E','-s','-B',path.join(dir,'run.py')]
}
function environment(dir) {
  const env={...process.env}
  for (const k of Object.keys(env)) if (/^(UV_|PYTHON|VIRTUAL_ENV|PIP_)/i.test(k)) delete env[k]
  return {...env, TEMP:path.join(dir,'temp'), TMP:path.join(dir,'temp'),
    UV_PYTHON_INSTALL_DIR:path.join(dir,'python'), UV_PYTHON_BIN_DIR:path.join(dir,'bin'),
    UV_CACHE_DIR:path.join(dir,'uv-cache'), UV_NO_CONFIG:'1', UV_NO_PROGRESS:'1',
    UV_LINK_MODE:'copy', PYTHONDONTWRITEBYTECODE:'1', PYTHONPYCACHEPREFIX:path.join(dir,'pycache')}
}
async function probe(dir) {
  const [python,...args] = command(dir)
  // Use exactly the SDK and Python from requirements.lock, never a command from user JSON.
  const code = [
    'import os, asyncio, sys, struct',
    'from mcp import Client, StdioServerParameters',
    'assert sys.version_info[:2] == (3,15) and struct.calcsize("P")==8',
    'async def test():',
    '    env={k:os.environ[k] for k in ("TEMP","TMP","PYTHONDONTWRITEBYTECODE","PYTHONPYCACHEPREFIX")}',
    '    p=StdioServerParameters(command=sys.executable,args=sys.argv[1:],env=env)',
    '    async with asyncio.timeout(35), Client(p,mode="'+protocol+'",read_timeout_seconds=25) as client:',
    '        names={t.name for t in (await client.list_tools()).tools}',
    '        assert names==set("mouse_move mouse_click type_text press_key scroll clipboard_read clipboard_write web_open system_info list_processes".split())',
    'asyncio.run(test())',
    'print("genesis-ok")'
  ].join('\n')
  const out=await run(python,['-I','-B','-c',code,...args],{cwd:dir,env:environment(dir),timeout:50000},
    'O MCP não confirmou o catálogo pelo protocolo '+protocol+'. Use Reparar e confira as dependências.')
  ensure(out==='genesis-ok','O servidor não confirmou o catálogo esperado.')
}

async function installMcp(ctx,dir) {
  const {step,progress}=ctx
  await directory(path.join(dir,'temp'))
  await fs.cp(path.join(ctx.suite,'Genesis-MCP'),dir,{recursive:true,filter:name=>{
    const base=path.basename(name)
    return ['Genesis-MCP','genesis_mcp','tools','requirements.lock'].includes(base) || /^[a-z_]+\.py$/.test(base)
  }})
  step('Verificando uv 0.14.0')
  const zip=await download(uv,path.join(ctx.cache,'uv-0.14.0.zip'),progress)
  await extract(zip,dir,['uv.exe'])
  const exe=path.join(dir,'uv.exe')
  ensure(await hash(exe)==='6f6a56ca3972fb9cee588969bb47ae8578c8a19e484eb3cb6bea3aeaca8f4646','Executável uv inesperado.')
  // Keep build paths short for setuptools sdists on Windows. Reuse wheels on repair.
  const opts={cwd:dir,env:{...environment(dir),UV_CACHE_DIR:path.join(ctx.cache,'uv-build')},timeout:900000}
  const exec=(args,msg)=>run(exe,args,opts,msg)
  step('Instalando Python 3.15 x64')
  await exec(['python','install','3.15','--no-bin','--no-registry'],
    'Falha ao instalar o Python 3.15. Confira o acesso ao GitHub e o espaço livre.')
  step('Criando ambiente privado')
  await exec(['venv','--managed-python','--python','3.15','--no-python-downloads','.venv'],
    'Falha ao criar o ambiente Python local. Confira as permissões da pasta.')
  const py=command(dir)[0]
  step('Instalando dependências do requirements.lock')
  await exec(['pip','install','--python',py,'-r','requirements.lock'],
    'Não foi possível instalar o lock. Verifique o acesso ao PyPI, o espaço e a versão do pacote.')
  await exec(['pip','check','--python',py],'Conflito nas dependências do MCP. Repare a instalação.')
  step('Validando protocolo e catálogo STDIO')
  await probe(dir)
  return command(dir)
}
module.exports={installMcp,command,probe}
