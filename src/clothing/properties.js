import {propertyReadout} from '../app/inspector.js'
import {div,toggle} from '../app/ui.js'
import {surfaceFamily,templates} from './definitions.js'
import {garmentPresets} from './atelier.js'
import {fabrics} from './wardrobe.js'

// Only translate labels that match built-in names for this garment.
export const customGarmentName=item=>item.name!==templates[item.type]?.name&&
  !garmentPresets.some(p=>p.type===item.type&&p.name===item.name)
export const customPanelName=name=>!/^(?:Front|Back|Panel \d+)(?: mirror| \d+)?$/.test(name)
export function regionLabel(item,key){
  const {name}=item.regions[key]
  if(item.type==='glasses'&&name==='Frame')return 'Eyeglass frame'
  if(item.type==='beanie'&&name==='Crown')return 'Hat crown'
  if(item.type==='ribbon'&&name==='Band')return 'Ribbon band'
  return name
}

export function garmentProperties(ctx,id,region){
  const garment=()=>ctx.s.wardrobe?.items.find(item=>item.id===id)
  const patch=()=>garment().regions[region]
  return {
    key:'garment:'+id+':'+region,title:'Garment',icon:'Shirt',
    valid:()=>!!garment()?.regions[region],
    render(watch){
      const visible=toggle('Visible',false,on=>ctx.edit(s=>{
        const item=s.wardrobe.items.find(item=>item.id===id)
        item.visible=on
        if(on){s.look.clothing=true;s.look.shade='studio'}
      },'commit',{panel:ctx.tab==='Clothing'}))
      const input=visible.querySelector('input')
      watch(()=>input.checked=garment().visible!==false)
      const readout=(label,read,custom)=>{
        const row=propertyReadout(watch,label,read)
        const output=row.lastElementChild
        watch(()=>{
          const translate=!custom()
          if(output.translate!==translate)output.translate=translate
        })
        return row
      }
      return div('pad stack',readout('Name',()=>garment().name,()=>customGarmentName(garment())),
        readout('Region',()=>regionLabel(garment(),region),()=>garment().pattern&&region!=='whole'&&customPanelName(patch().name)),
        surfaceFamily(garment())!=='jewelry'&&readout('Fabric',()=>patch().zfab?.name||fabrics[patch().fabric]?.name||patch().fabric,()=>!!patch().zfab),
        propertyReadout(watch,'Color',()=>patch().material.color),visible)
    }
  }
}
