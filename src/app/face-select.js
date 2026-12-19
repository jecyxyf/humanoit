import {allPresets} from '../head/catalog.js'
import {select} from './ui.js'

// Show a saved identity without offering it as a new preset or blend source.
export function faceSelect(label,choices,id,change){
  const field=select(label,choices,id,change)
  for(const option of field.querySelector('select').options){
    if(option.value.startsWith('dna:')&&choices[option.value]?.label!=='Imported identity')option.setAttribute('translate','no')
  }
  if(!Object.hasOwn(choices,id)&&Object.hasOwn(allPresets,id)){
    const saved=new Option(allPresets[id].label+' (saved)',id,false,true)
    saved.hidden=saved.disabled=true
    field.querySelector('select').add(saved)
  }
  return field
}
