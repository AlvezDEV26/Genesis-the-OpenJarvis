const $=id=>document.getElementById(id)
const text=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]))
const icons={
 overview:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 components:'M12 2 2 7v10l10 5 10-5V7zM2 7l10 5 10-5M12 12v10M7 4.5l10 5',
 mode:'M12 2 3.5 6v5c0 5 4 9 8.5 11 4.5-2 8.5-6 8.5-11V6zM8 12l3 3 5-6',
 history:'M4 6a10 10 0 1 1-1 10M3 2v6h6M12 7v6l4 2',
 refresh:'M21 3v6h-6M3 21v-6h6M4 9a8.5 8.5 0 0 1 15-3l2 3M3 15l2 3a8.5 8.5 0 0 0 15-3',
 mcp:'M9 7h6M9 17h6M12 7v10M3 4h6v6H3zM15 14h6v6h-6zM15 4h6v6h-6zM3 14h6v6H3z',
 opencode:'M4 3h16v18H4zM9 8h6v8H9z',
 voice:'M2 10v4M6 6v12M10 3v18M14 8v8M18 5v14M22 10v4',
 ram:'M2 6h20v11H2zM5 17v2M9 17v2M13 17v2M17 17v2M6 10v3M10 10v3M14 10v3M18 10v3',
 disk:'M3 14l3-10h12l3 10M3 14h18v6H3zM6 17h.2M10 17h.2',
 windows:'M3 5l8-1v7H3zM14 3.5l7-1v8.5h-7zM3 14h8v7l-8-1zM14 14h7v8.5l-7-1z',
 arrow:'M9 5l7 7-7 7',launch:'M14 3h7v7m0-7L10 14M11 5H4v15h15v-7',
 download:'M12 2v13m-5-5 5 5 5-5M4 15v6h16v-6',
 ok:'M4 12l5 5L20 6',warn:'M12 3 2 21h20zM12 9v4M12 17h.1',
 error:'M5 5l14 14M19 5 5 19',info:'M12 11v6M12 7h.1M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0',
 step:'M4 12h16M14 6l6 6-6 6',start:'M4 5l15 7-15 7z'
}
function icon(name) {return '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+icons[name]+'"/></svg>'}
const pages={
  overview:['Diagnóstico','Confira o ambiente e o estado dos componentes.'],
  components:['Componentes','Gerencie as instalações locais e os caminhos do OpenCode.'],
  mode:['Permissões','Selecione como o OpenCode autoriza as ferramentas do Gênesis.'],
  history:['Atividade','Etapas e resultados desta execução. Os registros ficam apenas em memória.']
}
let page='overview',data,busy=false,history=[],latest=null,transfer=null,problem=null
const gb=bytes=>(bytes/2**30).toLocaleString('pt-BR',{maximumFractionDigits:1})+' GB'
const chip=(label,style='')=>'<span class="chip '+style+'">'+text(label)+'</span>'
const button=(task,key,label,style='',symbol='',disabled=false)=>'<button class="'+style+'" data-op="'+task+'" data-key="'+key+'" '+(disabled?'disabled':'')+'>'+(symbol?icon(symbol):'')+text(label)+'</button>'
const go=(where,label)=>'<button class="link" data-page="'+where+'">'+label+icon('arrow')+'</button>'
const panel=body=>'<section class="panel">'+body+'</section>'
function draw() {
  const canvas=$('orbit')
  if (!canvas) return
  const w=canvas.clientWidth,h=canvas.clientHeight
  const scale=window.devicePixelRatio
  canvas.width=w*scale;canvas.height=h*scale
  const c=canvas.getContext('2d')
  c.scale(scale,scale)
  c.translate(w*.53,h*.5)
  const size=Math.min(w*.32,h*.405)
  for(let i=-14;i<15;i++) for(let j=-9;j<10;j++){
    c.fillStyle='rgba(155,186,255,.19)';c.fillRect(i*17,j*17,1.25,1.25)
  }
  const glow=c.createRadialGradient(0,0,0,0,0,size*1.65)
  glow.addColorStop(0,'rgba(53,110,209,.33)');glow.addColorStop(1,'rgba(53,110,209,0)')
  c.fillStyle=glow;c.fillRect(-w,-h,2*w,2*h)
  c.rotate(-.36)
  const g=c.createLinearGradient(-size,0,size,0)
  g.addColorStop(0,'#64e8eb');g.addColorStop(.55,'#7cb4ff');g.addColorStop(1,'#bb91ff')
  for(let j=0;j<49;j++) {
    const a=j/48
    c.beginPath()
    for(let i=0;i<=250;i++){
      const t=i*Math.PI/125
      const radius=size*(.76+.13*Math.sin(3*t+4*a)+.11*Math.cos(2*t-3*a)+.05*Math.cos(6*t+a))
      const x=radius*Math.cos(t)*1.19
      const y=radius*Math.sin(t)*(1.02-.65*a)+size*.28*Math.cos(2*t+5*a)
      if(i)c.lineTo(x,y);else c.moveTo(x,y)
    }
    c.strokeStyle=g;c.globalAlpha=.33+.41*Math.cos(j/8)**2;c.lineWidth=.9;c.stroke()
  }
  c.globalAlpha=.65
  c.beginPath();c.ellipse(0,0,size*1.72,size*.74,0,0,Math.PI*2);c.strokeStyle='#83a6ea';c.lineWidth=.6;c.stroke()
  for(const angle of [.32,3.6,5.3]) {
    c.beginPath();c.arc(Math.cos(angle)*size*1.72,Math.sin(angle)*size*.74,3,0,Math.PI*2);c.fillStyle='#c6e8ff';c.fill()
  }
}
function components() {
  const {open,mcp,voice,live,registered,machine}=data
  const gpu=machine.gpu?.supported
  const mcpStatus=live==='connected' ? ['Conectado','ok'] : live==='failed'?['Falha de conexão','error']:
    registered?['A confirmar','warn']:mcp.managed?['Revisar','warn']:['Não gerenciado','']
  let mcpInfo='Servidor local de ferramentas do OpenCode'
  if (mcp.managed && !mcp.intact) mcpInfo='Arquivos ausentes. Use Reparar.'
  else if(live==='connected') mcpInfo='Conexão confirmada pelo OpenCode'
  else if(live==='failed') mcpInfo='Reinicie o OpenCode ou repare o servidor.'
  else if(registered) mcpInfo=(mcp.managed?'STDIO validado na instalação. ':'')+'Confira a conexão após abrir o OpenCode.'
  const voiceStatus=!gpu?['Sem CUDA','warn']:voice.managed?(voice.intact?['Instalado','ok']:['Revisar','warn']):['Disponível','']
  return [
    {id:'opencode',name:'OpenCode Infinite',info:open.exe?'Versão '+open.version+(open.config?' • Configuração localizada':' • Configuração ausente'):'Instalador original incluído',status:open.exe?['Detectado','ok']:['Não localizado','warn']},
    {id:'mcp',name:'Genesis MCP',info:mcpInfo,status:mcpStatus},
    {id:'voice',name:'Genesis Voice',info:!gpu?'Requer GPU NVIDIA e driver para CUDA 13.':voice.managed?(voice.intact?'Síntese e reconhecimento testados na instalação':'Repare os arquivos ausentes.'):'Parakeet v3 e MagpieTTS em português',status:voiceStatus}
  ]
}
function openButton() {
  return data.open.exe?button('open','opencode','Abrir','','launch'):button('open','setup','Instalar','primary')
}
function controls(c,compact) {
  if(c.id==='opencode') return openButton()
  const installed=data[c.id].managed
  const voice=c.id==='voice'
  const allowed=voice?data.machine.gpu?.supported:data.open.exe
  if(compact) {
    if(voice && data.voice.intact && allowed) return button('open','voice','Abrir','','launch')
    if(installed || !allowed) return go('components','Gerenciar')
    return button('install',c.id,'Instalar')
  }
  let out=voice && data.voice.intact ? button('open','voice','Abrir','','launch',!allowed):''
  if(!installed) return button('install',c.id,'Instalar','primary','download',!allowed || !data.machine.supported)
  return out+button('test',c.id,'Testar','','',!allowed)+button('repair',c.id,'Reparar','','',!allowed)+button('update',c.id,'Atualizar','','',!allowed)+button('remove',c.id,'Remover','danger')
}
const symbol=id=>'<span class="symbol '+id+'">'+icon(id)+'</span>'
const caption=c=>'<div><h3>'+c.name+'</h3><p>'+text(c.info)+'</p></div>'
function overview() {
  const {machine:m,open}=data
  const g=m.gpu
  const title=m.supported?(g?.name||'GPU NVIDIA não detectada'):'Windows 11 x64 necessário'
  const detail=g?'Driver '+g.driver+' • '+gb(g.vram*2**20)+' de vídeo • Compute '+g.cap:'Verifique o driver NVIDIA para habilitar a voz.'
  const list=components().map(c=>'<div class="item">'+symbol(c.id)+caption(c)+chip(...c.status)+controls(c,true)+'</div>').join('')
  const stat=(name,info)=>'<span class="stat">'+icon(name)+text(info)+'</span>'
  const action=!open.exe ? button('open','setup','Instalar OpenCode','primary','download'):
    data.mcp.managed && (data.voice.managed||!g?.supported) ?go('components','Gerenciar instalação'):
    button('install',data.mcp.managed?'voice':g?.supported&&!data.voice.managed?'all':'mcp',
      data.mcp.managed?'Instalar Voice':g?.supported&&!data.voice.managed?'Instalar conjunto':'Instalar MCP','primary','download',!m.supported)
  return '<section class="hero"><canvas id="orbit" aria-hidden="true"></canvas><div><h2>'+text(title)+'</h2><p>'+text(detail)+'</p>'+
    '<div class="meta">'+stat('windows',m.os.split(' (')[0]+' '+(m.arch==='x86_64'?'x64':m.arch))+stat('ram',gb(m.ram)+' RAM')+stat('disk',gb(m.free)+' livres')+'</div>'+
    '<div class="actions">'+action+(g?.supported?chip('CUDA detectada','ok'):chip('Voice indisponível','warn'))+'</div></div></section>'+
    '<div class="bar"><h2>Componentes</h2>'+go('components','Gerenciar')+'</div>'+panel(list)+
    (data.configError?'<p class="hint warn">'+text(data.configError)+'</p>':'')
}
function skillCard() {
  const s=data.skill||{}
  const installed=!!s.installed
  const status=installed?chip('Instalada','ok'):chip('Não instalada','')
  const action=button('skill',installed?'remove':'inject',installed?'Remover persona Gênesis':'Injetar persona Gênesis',installed?'danger':'primary')
  const warning=data.open.exe?'':'<p class="hint warn">OpenCode não foi detectado. A skill ainda pode ser instalada e ficará pronta quando o OpenCode for instalado.</p>'
  return '<div class="bar"><h2>Persona Gênesis</h2></div><article class="panel card"><div class="cardhead"><div class="pair">'+symbol('skill')+'<div><h3>Skill global do OpenCode</h3><p>Coloca a persona Gênesis na pasta global de skills do OpenCode. Não depende de instalar o MCP ou o Voice.</p></div></div>'+status+'</div>'+
    '<p class="hint">Caminho global: '+text(s.path||'Não disponível')+'</p>'+warning+
    '<div class="actions">'+action+'</div></article>'
}
function manage() {
  const field=(key,label,value)=>'<div class="field"><div><h3>'+label+'</h3><p>'+text(value||'Não localizado')+'</p></div>'+button('select',key,'Selecionar')+'</div>'
  return panel(field('exe','Executável do OpenCode',data.open.exe)+field('config','Configuração do OpenCode',data.open.config))+
    (data.configError?'<p class="hint warn">'+text(data.configError)+'</p>':'')+
    skillCard()+
    '<div class="bar"><h2>Instalações</h2></div>'+components().map(c=>'<article class="panel card"><div class="cardhead"><div class="pair">'+symbol(c.id)+caption(c)+'</div>'+chip(...c.status)+'</div>'+
    '<div class="actions">'+controls(c,false)+(c.id==='mcp'&&data.mode?go('mode','Permissões'):'')+'</div>'+
    (data[c.id]?.managed?'<p>Distribuição '+text(data[c.id].version)+' - Último teste aprovado em '+text(new Date(data[c.id].checked).toLocaleString('pt-BR'))+'</p>':'')+'</article>').join('')+
    '<p class="hint">Atualizar aplica a versão incluída neste instalador. Instalar, reparar ou atualizar o MCP restaura SAFE MODE. O Voice baixa arquivos verificados da NVIDIA e do Hugging Face quando necessário. A skill Gênesis é controlada só pelo botão acima.</p>'
}function modes() {
  const card=(mode,desc)=>'<article class="panel card '+(data.mode===mode?'selected ':'')+(mode==='JARVIS'?'risk':'')+'"><div class="line"><span class="'+(mode==='SAFE'?'ok':'warn')+'">'+icon(mode==='SAFE'?'mode':'warn')+'</span>'+
    (data.mode===mode?chip('Ativo',mode==='SAFE'?'ok':'warn'):'')+'</div><h2>'+mode+' MODE</h2><p>'+desc+'</p>'+
    button('mode',mode,'Ativar '+mode,mode==='SAFE'?'primary':'danger','',!data.mode||data.mode===mode)+'</article>'
  return (data.mode?'':'<div class="note">'+text(data.configError||'Instale o MCP ou localize uma configuração compatível para consultar o estado atual.')+' '+go('components','Componentes')+'</div>')+
    '<div class="modes">'+card('SAFE','Padrão da instalação. O OpenCode solicita sua confirmação para cada chamada das ferramentas do Gênesis.')+
    card('JARVIS','Permite controle automático do mouse, teclado e área de transferência sem confirmação individual. Use somente em um ambiente de confiança.')+'</div>'+
    '<div class="note">O Genesis-Mode altera a regra global genesis_*. Regras de projeto, agentes e aprovações salvas podem mudar o resultado. Reinicie o OpenCode se a sessão não atualizar.</div>'
}
function records() {
  return panel(history.length?history.map(e=>'<div class="record '+e.kind+'"><time>'+e.time+'</time>'+icon(e.kind)+'<span>'+text(e.text)+'</span></div>').join(''):
    '<div class="empty">'+icon('history')+'<h3>Nenhuma operação nesta execução</h3><p>Os resultados das instalações e verificações aparecerão aqui.</p></div>')
}
function notice() {
  const item=problem||latest
  $('notice').hidden=!item && !busy
  const pct=transfer ? Math.floor(100*transfer.done/transfer.total):0
  const info=transfer?' • '+pct+'% ('+Math.floor(transfer.done/1048576)+' de '+Math.ceil(transfer.total/1048576)+' MB)':''
  $('notice').innerHTML='<div class="line"><span class="'+(item?.kind||'')+'">'+text(item?.text||'Verificando ambiente…')+info+'</span>'+(page!=='history'?go('history','Atividade'):'')+'</div>'+
    (busy?'<progress aria-label="Progresso" '+(transfer?'value="'+pct+'" max="100"':'')+'></progress>':'')
}
function render() {
  $('nav').innerHTML=Object.entries(pages).map(([key,[label]])=>'<button data-page="'+key+'" '+(key===page?'aria-current="page"':'')+'>'+icon(key)+label+'</button>').join('')
  $('title').textContent=pages[page][0]
  $('intro').textContent=pages[page][1]
  $('refresh').innerHTML=icon('refresh')+'Verificar novamente'
  if(data) {
    $('access').innerHTML=icon('mode')+'<span><small>Modo global</small><span class="'+(data.mode==='SAFE'?'ok':data.mode?'warn':'')+'">'+(data.mode?data.mode+' MODE':'Não verificado')+'</span></span>'+icon('arrow')
    $('foot').textContent='AI Gênesis  '+data.version
    $('view').innerHTML=({overview,components:manage,mode:modes,history:records})[page]()
    draw()
  } else if (!busy) $('view').innerHTML=''
  notice()
  if(busy) document.querySelectorAll('button[data-op]').forEach(b=>b.disabled=true)
  else $('refresh').disabled=false
}
function record(e) {
  if(e.kind==='bytes') transfer=e
  else {
    transfer=null
    latest=e
    if(e.kind==='error'||(e.kind==='warn'&&!problem)) problem=e
    history.unshift({...e,time:new Date().toLocaleTimeString('pt-BR')})
    history.length=Math.min(history.length,200)
    if(page==='history') $('view').innerHTML=records()
  }
  notice()
}
async function run(task,key,first=false) {
  if(busy)return
  busy=true
  transfer=problem=latest=null
  render()
  try {
    const result=await window.genesis.run(task,key)
    if(result.data) data=result.data
    if(result.error) record({kind:'error',text:result.error})
    else if(!first && task==='diagnose') record({kind:'info',text:'Diagnóstico atualizado.'})
  } catch { record({kind:'error',text:'Falha ao consultar o aplicativo. Reabra o painel.'}) }
  finally {
    busy=false;transfer=null;render()
    if(data) document.body.dataset.ready='true'
  }
}
function navigate(where) {
  if (!pages[where]) return false
  page=where;render();document.querySelector('main').scrollTop=0
  return !!data && !!$('view').firstElementChild
}
window.preview=navigate
document.addEventListener('click',e=>{
  const el=e.target.closest('button')
  if(!el || el.disabled)return
  if(el.dataset.page) navigate(el.dataset.page)
  else if(el.dataset.op) run(el.dataset.op,el.dataset.key)
})
window.addEventListener('resize',draw)
window.genesis.onActivity(record)
run('diagnose','',true)
