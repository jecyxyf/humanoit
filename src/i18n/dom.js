import {language,languages,setLanguage,zh} from './index.js'

// Keep source strings on the rendered nodes, never on the character or its
// controls. Replacing only Text.data preserves focus, listeners and React nodes.
const sources=new WeakMap()
const labels=['aria-label','aria-description','aria-valuetext','placeholder','title','alt']
const skip='script,style,code,pre,kbd,[translate="no"],[contenteditable]:not([contenteditable="false"])'

function scopeOf(node){
  const element=node.nodeType===Node.TEXT_NODE?node.parentElement:node
  return element?.closest('[data-i18n]')?.dataset.i18n
}

function paint(node,field,original){
  if(!original)return
  const fields=sources.get(node)
  const saved=fields?.[field]
  if(saved?.shown===original){
    if(language()!=='en')return
    original=saved.source
  }else if(!saved&&language()==='en')return
  const current=field==='text'?node.data:node.getAttribute(field)
  const shown=language()==='en'?original:zh(original,scopeOf(node))
  if(shown===original){
    if(saved)delete fields[field]
  }else{
    const entries=fields??{}
    entries[field]={source:original,shown}
    if(!fields)sources.set(node,entries)
  }
  if(current===shown)return
  if(field==='text')node.data=shown
  else node.setAttribute(field,shown)
}

function visit(node){
  if(node.nodeType===Node.TEXT_NODE){
    if(node.parentElement?.matches('textarea,option:not([value])'))return
    paint(node,'text',node.data)
    return
  }
  if(node.nodeType!==Node.ELEMENT_NODE||node.matches(skip))return
  for(const key of labels)if(node.hasAttribute(key))paint(node,key,node.getAttribute(key))
  if(node.matches('svg:not(.pg-nav-gizmo-sphere),canvas,textarea,input'))return
  for(const child of node.childNodes)visit(child)
}

// Search both labels even when the panel has not yet been inserted into the page.
export function searchLabels(root){
  const words=[]
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT)
  for(let node=root;node;node=walker.nextNode()){
    const field=node.nodeType===Node.TEXT_NODE?'text':'aria-label'
    const value=field==='text'?node.data:node.getAttribute(field)
    if(!value)continue
    const saved=sources.get(node)?.[field]
    const original=saved?.shown===value?saved.source:value
    words.push(original,zh(original,scopeOf(node)))
  }
  return words.join(' ').toLowerCase()
}

export function languageSelect(){
  const select=document.createElement('select')
  select.className='interface-language'
  select.setAttribute('aria-label','Interface language')
  for(const [id,name] of Object.entries(languages))select.add(new Option(name,id))
  select.value=language()
  select.onchange=()=>setLanguage(select.value)
  return select
}

export function startLocalization(){
  document.documentElement.lang=language()
  const title=document.querySelector('title')
  const observer=new MutationObserver(records=>{
    const added=new Set()
    for(const record of records){
      if(record.type==='childList'){
        for(const child of record.addedNodes)added.add(child)
      }else if(record.type==='characterData')added.add(record.target)
      else{
        const {target,attributeName:key}=record
        if(target.isConnected&&!target.closest(skip))paint(target,key,target.getAttribute(key))
      }
    }
    for(const node of added){
      if(!node.isConnected||added.has(node.parentNode)||node.parentElement?.closest(skip+',svg,canvas,textarea'))continue
      visit(node)
    }
  })
  function refresh(){
    observer.disconnect()
    visit(document.body)
    if(title)visit(title)
    for(const el of document.querySelectorAll('.interface-language'))el.value=language()
    const options={subtree:true,childList:true,characterData:true,attributeFilter:labels}
    observer.observe(document.body,options)
    if(title)observer.observe(title,options)
  }
  document.addEventListener('humanoit-language',refresh)
  refresh()
}
