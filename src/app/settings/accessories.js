import {includedAccessories} from '../../clothing/definitions.js'
import {maxAccessoryBytes,parseAccessories} from '../../content/accessories.js'
import {browserAccessories} from '../../content/accessory-library.js'
import {attr,button,div,download,info,readFile,span} from '../ui.js'
import {t} from '../../i18n/index.js'

export function accessorySettings(signal){
  const library=browserAccessories()
  const list=div(''),status=attr(info(''),{role:'status'})
  const note=info('Local packages stay in this browser. Changes apply immediately. Worn pieces and saved projects keep their own copies.')
  function change(action){
    try{
      status.replaceChildren(action())
      refresh()
      window.dispatchEvent(new Event('humanoit-accessories-changed'))
    }catch(error){status.textContent=error.message}
  }
  const install=button('Import package',async()=>{
    const file=await readFile('.json')
    if(!file||signal.aborted)return
    try{
      if(file.size>maxAccessoryBytes)throw Error('Choose an accessory package up to 128 KB.')
      const pack=parseAccessories(await file.text())
      if(signal.aborted)return
      const old=library.list().find(row=>row.id===pack.id)?.pack
      if(old&&old.version<pack.version&&!confirm(t('Update {old} v{oldVersion} to {next} v{nextVersion}?',
        {old:old.title,oldVersion:old.version,next:pack.title,nextVersion:pack.version})))return
      change(()=>{
        library.install(pack)
        return span('',attr(span('',pack.title+' v'+pack.version),{translate:'no'}),' installed. Open Clothing → Library.')
      })
    }catch(error){status.textContent=error.message}
  },'Upload','secondary small')
  function row({id,pack,error},bundled=false){
    const enabled=!bundled||library.included()
    const label=bundled?(enabled?'Included':'Hidden'):'Local'
    const toggle=button(bundled?(enabled?'Hide':'Show'):'Remove',()=>{
      if(!bundled&&!confirm(t('Remove {name} from this browser? Saved projects keep their copies.',{name:pack?.title||id})))return
      change(()=>{
        if(bundled)library.showIncluded(!enabled)
        else library.remove(id)
        return bundled?'Clothing library updated.':'Package removed.'
      })
    },'','secondary small')
    const save=pack&&button('Export',()=>download(JSON.stringify(pack),pack.id+'.accessories.json','application/json'),'FileDown','secondary small')
    const title=span('',pack?pack.title+' · v'+pack.version:id||'Local library')
    const names=info(pack?pack.designs.map(d=>d.name).join(', '):error)
    if(!bundled&&id)title.translate=false
    if(pack&&!bundled)names.translate=false
    if(bundled)names.replaceChildren(...pack.designs.flatMap(({name},i)=>i?[', ',name]:[name]))
    return div('content-package',
      div('library-heading',title,span(enabled?'package-ready':'hint',label)),names,
      div('library-action',attr(span('hint',id||''),{translate:'no'}),div('split',save,id&&toggle)))
  }
  function refresh(){
    list.replaceChildren(row({id:includedAccessories.id,pack:includedAccessories},true),...library.list().map(entry=>row(entry)))
  }
  refresh()
  return div('accessory-packages',div('library-heading',span('','Accessory packages'),install),note,status,list)
}
