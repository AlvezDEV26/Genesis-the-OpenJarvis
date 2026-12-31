const {PNG}=require('pngjs')
const fs=require('node:fs')
const width=256
const png=new PNG({width,height:width})
for(let y=0;y<width;y++) for(let x=0;x<width;x++) {
  const i=4*(y*width+x)
  const a=x-127.5,b=y-127.5
  const t=(x+y)/512
  const d=Math.hypot(a,b)
  const arc=(d>57 && d<86 && (b>=0 || b<-a*0.62))
  const mark=arc || (a>=-3 && a<85 && b>-8 && b<18)
  const border=Math.hypot(Math.max(0,Math.abs(a)-68),Math.max(0,Math.abs(b)-68))
  png.data.set(mark?[122+105*t,238-90*t,255,255]:[22+20*t,36+10*t,68+24*t,Math.min(255,Math.max(0,(58-border)*255))],i)
}
const data=PNG.sync.write(png)
const header=Buffer.from('00000100010000000000010020000000000016000000','hex')
header.writeUInt32LE(data.length,14)
fs.writeFileSync('ui/genesis.ico',Buffer.concat([header,data]))
fs.writeFileSync('ui/genesis.png',data)
