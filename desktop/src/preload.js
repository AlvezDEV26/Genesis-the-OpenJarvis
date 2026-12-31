const {contextBridge,ipcRenderer}=require('electron')
contextBridge.exposeInMainWorld('genesis',{
  run:(task,component)=>ipcRenderer.invoke('operation',task,component),
  onActivity:fn=>ipcRenderer.on('activity',(_event,record)=>fn(record))
})
