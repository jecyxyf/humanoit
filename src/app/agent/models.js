import {attr,button,div,h,icon,info,span,tool} from '../ui.js'
import {agentAPI} from './api.js'

// Model selection belongs to this tab. It never changes the host's default.
export function modelPicker(changed){
  const name=span('agent-model','Select a model')
  const trigger=attr(button('',toggle,'','agent-model-trigger'),{'aria-label':'Switch model','aria-expanded':false})
  trigger.append(name,icon('ChevronDown'))
  const search=attr(h('input'),{type:'search',placeholder:'Search models','aria-label':'Search models',autocomplete:'off'})
  const refresh=tool('RefreshCw','Refresh models',()=>fetchList(true))
  const message=attr(info(''),{role:'status'})
  const list=attr(div('agent-options'),{translate:'no'})
  const panel=div('agent-picker',div('split',search,refresh),message,list)
  let models=[],selected,loading=false,events
  function close(){
    events?.abort()
    panel.hidden=true
    trigger.setAttribute('aria-expanded','false')
  }
  function toggle(){
    if(!panel.hidden)return close()
    trigger.setAttribute('aria-expanded','true')
    panel.hidden=false
    events=new AbortController()
    const outside=e=>{
      if(!panel.contains(e.target)&&!trigger.contains(e.target))close()
    }
    for(const type of ['pointerdown','focusin'])document.addEventListener(type,outside,{capture:true,signal:events.signal})
    search.value=''
    search.focus()
    if(models.length)render()
    else fetchList()
  }
  function choose(id){
    selected=id
    name.translate=!id
    name.textContent=id||'Select a model'
    if(id)name.title=id
    else name.removeAttribute('title')
    changed()
  }
  function render(){
    const filter=search.value.toLowerCase()
    const matches=models.filter(id=>id.toLowerCase().includes(filter))
    list.replaceChildren(...matches.map(id=>{
      const item=button(id,()=>{choose(id);close();trigger.focus()})
      if(id===selected)item.setAttribute('aria-current','true')
      return item
    }))
    message.textContent=matches.length?'':'No matching models'
  }
  async function fetchList(force=false){
    if(loading)return
    loading=refresh.disabled=true
    message.textContent='Fetching…'
    changed('Fetching…')
    try{
      const data=await agentAPI('models',{refresh:force},new AbortController().signal)
      models=data.models
      choose(models.includes(selected)?selected:data.defaultModel)
      render()
    }catch(error){
      message.textContent=error.message
      changed(error.message)
    }finally{loading=refresh.disabled=false}
  }
  search.oninput=()=>{if(models.length)render()}
  panel.onkeydown=e=>{
    e.stopPropagation()
    if(e.isComposing)return
    if(e.key==='Escape'){e.preventDefault();close();trigger.focus()}
    if(e.key==='Enter'&&e.target===search)list.firstElementChild?.click()
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      e.preventDefault()
      if(e.target===search)list.firstElementChild?.focus()
      else if(e.target.parentElement===list)(e.key==='ArrowDown'?e.target.nextElementSibling:e.target.previousElementSibling||search)?.focus()
    }
  }
  close()
  return {trigger,panel,close,load(){if(!models.length)return fetchList()},get selected(){return selected}}
}
