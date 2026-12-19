import {pref,setPref} from '../app/preferences.js'
import common from './common.js'
import * as startup from './startup.js'
import * as workspace from './workspace.js'
import * as character from './character.js'
import * as studio from './studio.js'
import * as integration from './integration.js'

export const languages={'zh-CN':'简体中文',en:'English'}
const catalogs=[workspace,character,studio,integration,startup]
const messages=new Map([...catalogs.map(c=>c.default),common].flatMap(Object.entries))
// A label can mean different things in different tools. For instance, the
// iris tool generates a texture, while the garment tool creates a paper pattern.
const characterOverrides=new Map(Object.entries(character.default).filter(([key,value])=>messages.get(key)!==value))
const patterns=catalogs.flatMap(c=>c.patterns??[])
const labelPrefixes=Object.entries({'Reset ':'重置','Pin ':'锁定','Release ':'解除锁定','Show ':'显示','Hide ':'隐藏','Focus ':'聚焦'})
const labelSuffixes=Object.entries({' tools':'工具',' value':'数值',' color':'颜色',' controls':'控件',' settings':'设置',' options':'选项'})
const normalize=value=>value==='en'?'en':'zh-CN'
let current=normalize(pref('language'))
export const language=()=>current

function lookup(key,scope){
  const labelFor=scope==='character'?name=>characterOverrides.get(name)??messages.get(name):name=>messages.get(name)
  const exact=labelFor(key)
  if(exact)return exact
  const count=key.match(/^(\d+) pinned$/)
  if(count)return '已锁定 '+count[1]+' 项'
  if(key.endsWith(' · Humanoit Editor'))return key.slice(0,-'Humanoit Editor'.length)+messages.get('Humanoit Editor')
  // Compose only from recognized control names. File names, IDs and values
  // never get split into words or fed into a generic word replacement.
  for(const [prefix,label] of labelPrefixes){
    if(key.startsWith(prefix)){
      const suffix=key.slice(prefix.length)
      const value=labelFor(suffix)??labelFor(suffix[0]?.toUpperCase()+suffix.slice(1))
      if(value)return label+value
    }
  }
  for(const [suffix,label] of labelSuffixes){
    if(key.endsWith(suffix)){
      const value=labelFor(key.slice(0,-suffix.length))
      if(value)return value+label
    }
  }
  const shortcut=key.match(/^(.+) (\([^()]+\))$/)
  if(shortcut&&labelFor(shortcut[1]))return labelFor(shortcut[1])+' '+shortcut[2]
  for(const [pattern,format] of patterns){
    const match=pattern.exec(key)
    if(match)return format(...match.slice(1))
  }
  if(key.includes(' · '))return key.split(' · ').map(part=>labelFor(part)??part).join(' · ')
  return key
}

export function zh(text,scope){
  if(typeof text!=='string'||!/[a-zA-Z]/.test(text))return text
  const key=text.trim()
  const value=lookup(key,scope)
  return value===key?text:text.replace(key,()=>value)
}

export function interpolate(label,values){
  return values?label.replace(/\{(\w+)\}/g,(token,key)=>Object.hasOwn(values,key)?String(values[key]):token):label
}

export function t(text,values){
  return interpolate(current==='en'?text:zh(text),values)
}

export function setLanguage(value){
  current=normalize(value)
  setPref('language',current)
  if(typeof document!=='undefined'){
    document.documentElement.lang=current
    document.dispatchEvent(new Event('humanoit-language'))
  }
}
