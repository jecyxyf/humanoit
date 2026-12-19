import {attr,button,div,h,icon,info,tool} from './ui.js'
import {agentPanel} from './agent/panel.js'

// A selectable object supplies {key, title, icon, render(watch)}. Bindings
// live for this selection, independently of the tool panel's ctx.watch list.
// Optional valid() invalidates deleted objects. release() clears scene selection.
export function propertyInspector(){
  let ctx,agent
  const clear=tool('X','Clear selection',()=>select(null))
  const tabs=attr(div('inspector-tabs'),{role:'tablist','aria-label':'Inspector tabs'})
  const header=div('rail-title pg-panel-chrome',tabs,clear)
  const content=div('property-content'),chat=div('agent-panel')
  const root=attr(h('aside','inspector pg-particle-panel',header,content,chat),{'aria-label':'Properties'})
  for(const [id,label,ico,panel] of [['properties','Properties','SlidersHorizontal',content],['agent','Agent','Sparkles',chat]]){
    const tab=attr(button(label,()=>show(panel),ico),{id:id+'-tab',role:'tab','aria-controls':id+'-panel'})
    if(panel===chat){tab.translate=false;tab.disabled=true}
    attr(panel,{id:id+'-panel',role:'tabpanel','aria-labelledby':tab.id})
    tabs.append(tab)
  }
  tabs.onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return
    e.preventDefault()
    const index=e.key==='Home'?0:e.key==='End'?1:Number(chat.hidden)
    tabs.children[index].click()
    tabs.children[index].focus()
  }
  function show(panel){
    for(const tab of tabs.children){
      const active=tab.getAttribute('aria-controls')===panel.id
      tab.setAttribute('aria-selected',String(active))
      tab.tabIndex=active?0:-1
    }
    chat.hidden=panel!==chat
    content.hidden=panel!==content
    clear.hidden=!selection||!chat.hidden
    if(panel===chat&&!agent){
      agent=agentPanel(ctx,chat)
      header.append(agent.fresh)
    }
    if(agent){
      agent.fresh.hidden=chat.hidden
      if(chat.hidden)agent.closePicker()
      else agent.load()
    }
  }
  let selection=null,bindings=[]
  function watch(fn){bindings.push(fn);fn()}
  function revealInspector(){
    if(ctx.dom.root.classList.contains('maximized'))ctx.maximize()
    ctx.dom.root.classList.remove('no-inspector','open-gallery')
    if(innerWidth<1024)ctx.dom.root.classList.add('open-inspector')
  }
  function refresh(){
    if(selection?.valid&&!selection.valid())return select(null)
    for(const fn of bindings)fn()
  }
  function render(){
    bindings=[]
    clear.hidden=!selection||!chat.hidden
    if(!selection){
      content.replaceChildren(div('empty',icon('MousePointer2'),info('No selection')))
      return
    }
    const {title,icon:ico}=selection
    content.replaceChildren(h('h3','property-title',icon(ico||'Component'),title),selection.render(watch))
  }
  // A drawer must not cover a gesture in progress on smaller displays.
  function select(next,{reveal=innerWidth>=1024}={}){
    if(next&&reveal){
      if(!chat.hidden)show(content)
      revealInspector()
    }else if(!next&&chat.hidden)ctx.dom.root.classList.remove('open-inspector')
    if(next&&next.key===selection?.key){
      refresh()
      ctx.dom.update()
      return
    }
    const previous=selection
    selection=next
    previous?.release?.()
    for(const row of ctx.dom.editor.querySelectorAll('[data-selection]')){
      row.classList.toggle('inspected',row.dataset.selection===next?.key)
    }
    render()
    content.scrollTop=0
    ctx.dom.update()
  }
  show(content)
  render()
  return {root,select,refresh,bind(context){ctx=context;tabs.lastElementChild.disabled=false},
    resetAgent(signal){agent?.reset(signal)},
    openAgent(id){revealInspector();show(chat);agent.linkWizard(id);ctx.dom.update()},
    get selection(){return selection}}
}

// Property editors resolve values from the live model on every refresh,
// including after undo replaces the project state.
export function propertyReadout(watch,label,read){
  const value=h('output','number')
  watch(()=>{const text=String(read());if(text!==value.value)value.value=text})
  return div('read-row',h('span','metric-name',label),value)
}

export function propertyNumber(watch,label,read,write,bounds,places=2){
  const input=attr(h('input','property-value'),{type:'number',step:'any','aria-label':label})
  const refresh=()=>{
    const {min,max,disabled}=bounds()
    input.min=min;input.max=max
    input.disabled=!!disabled||min===max
    if(document.activeElement!==input)input.value=read().toFixed(places)
  }
  let cancelled=false
  input.onfocus=()=>{cancelled=false}
  input.onkeydown=e=>{
    if(e.key==='Escape'){e.stopPropagation();cancelled=true;input.blur();refresh()}
    if(e.key==='Enter')input.blur()
  }
  input.onchange=()=>{
    const {min,max}=bounds()
    if(!cancelled&&Number.isFinite(input.valueAsNumber))write(Math.min(max,Math.max(min,input.valueAsNumber)))
    input.value=read().toFixed(places)
  }
  watch(refresh)
  return h('label','split',label,input)
}
