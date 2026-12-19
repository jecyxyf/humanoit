import {z} from 'zod'
import {commands,permission,maxInput} from '../../automation/protocol.js'
import {CommandError,runEditorCommand} from '../../automation/editor.js'

// Keep small-context models useful without sending the full catalog on every turn.
// Each label is also an explicit allowlist entry. New commands require review.
const basic={
  inspect:'Inspect character',list_controls:'Read controls',measurements:'Read measurements',
  measure_extremity:'Measure hand or foot',get_preview:'Read preview settings',
  open_panel:'Open editor panel',set_controls:'Adjust character controls',
  set_preview:'Change preview style',set_hair_color:'Change hair color',set_garment_color:'Change garment color'
}
const advanced={
  smooth_face:'Smooth face',check_garment_motion:'Check garment motion',capture:'Capture viewport',
  list_projects:'List project files',open_project:'Open project',save_project:'Save project',export:'Export GLB',
  fit_mesh:'Fit mesh',apply_fit:'Apply mesh fit',head_overview:'Preview head scan',fit_head:'Fit head',apply_head_fit:'Apply head fit',
  inspect_garment_material:'Inspect garment material',set_garment_map:'Set garment map',create_garment_maps:'Create garment maps',
  garment_fit_map:'Capture garment fit',capture_garment_detail:'Capture garment detail',inspect_sewing:'Inspect sewing',
  import_garment:'Import garment',bake_garment:'Bake garment',garment_bake_status:'Check bake status',cancel_garment_bake:'Cancel garment bake',
  wizard_poll:'Read wizard chats and progress',wizard_image:'Share wizard image',wizard_update:'Update wizard',wizard_publish:'Publish wizard preview',
  read_pattern:'Read pattern',set_pattern:'Edit pattern',list_outfit:'List outfit',wear_garment:'Wear garment',
  adjust_garment:'Adjust garment',remove_garment:'Remove garment',list_hairstyles:'List hairstyles',apply_hairstyle:'Apply hairstyle',
  curl_hair:'Curl hair',groom_hair:'Groom hair',measure_hair_guides:'Measure hair guides',design_hair:'Design hair',
  apply_hair_design:'Apply hair design',fit_hair_groups:'Fit hair groups'
}
const sets={basic,all:{...basic,...advanced}}
// Browser chat gets the wizard ID directly and cannot read MCP resources.
const descriptions={
  wizard_poll:'Read the linked New Human workflow, feedback and image IDs using the wizardId supplied by the editor. Read the latest state before edits. At a review step, stop and let the user review in New Human. After approval check head.nextStep.',
  wizard_update:'Update New Human using the latest revision. Poll on conflict. Respect user review and paid generation opt-ins. Show drafts before approval. Only real independent reviewers can provide verdicts.'
}
const cache=new Map()
export function toolSet(mode){
  if(!Object.hasOwn(sets,mode))throw Error('Editor tools are off. No action was taken.')
  if(cache.has(mode))return cache.get(mode)
  const tools=Object.keys(sets[mode]).map(id=>{
    const name='humanoit_'+id
    const {inputSchema,description:original}=commands[name]
    const description=descriptions[id]??original.replace(/ Read humanoit:\/\/[\w-]+(?: first)?\./g,'')
    const parameters=z.toJSONSchema(inputSchema,{io:'input',target:'draft-7'})
    delete parameters.$schema
    return {type:'function',function:{name,description,parameters}}
  })
  cache.set(mode,tools)
  return tools
}

export async function invoke(ctx,call,{mode,signal,transfer,isAutomatic,approve,report,wizardId}){
  const {name,arguments:json}=call.function
  const id=name.slice('humanoit_'.length)
  if(!Object.hasOwn(commands,name)||!Object.hasOwn(sets,mode)||!Object.hasOwn(sets[mode],id))return {error:'Tool unavailable.'}
  const command=commands[name],label=sets[mode][id]
  let args
  if(json.length>maxInput)return {error:'Tool input too large.'}
  try{args=command.inputSchema.parse(JSON.parse(json))}catch{return {error:'Invalid tool arguments.'}}
  const wizard=args.wizardId??args.wizard?.wizardId
  if(wizard&&wizard!==wizardId)return {error:'Open the built-in Agent from the selected New Human wizard first.'}
  const grant=permission(name,args)
  const scan=id==='wizard_update'&&args.event.type==='scan'
  const paid=scan||id==='wizard_update'&&args.event.type==='generate'
  const files=grant==='files'||scan||id==='wizard_poll'
  const capture=grant==='capture'||id==='head_overview'
  signal.throwIfAborted()
  // Only the local UI can opt in. Recheck between calls so switching back to
  // manual takes effect even during a multi-action response.
  const needsApproval=!command.readOnly||files||capture
  if(needsApproval&&!isAutomatic?.()){
    const accepted=await approve(label,args,signal,{files,capture,paid})
    signal.throwIfAborted()
    if(!accepted){
      report(label,'Declined')
      return {error:'User declined this action. Do not retry.'}
    }
  }
  try{
    const result=await runEditorCommand(ctx,'control',name,args,{signal,transfer,files,capture})
    signal.throwIfAborted()
    report(label,'Done')
    // Describe the current chat's access, independent of MCP's persistent grants.
    if(result.access==='control'){
      const {files,capture,...state}=result
      const access=mode!=='all'?'off':isAutomatic?.()?'on':'ask'
      return {...state,files:access,capture:access}
    }
    if(id==='measurements')return {measurements:result.measurements.map(({id,label,unit,value})=>({id,label,unit,value}))}
    return result
  }catch(error){
    signal.throwIfAborted()
    report(label,'Failed')
    return {error:error instanceof CommandError?error.message:'Editor command failed.'}
  }
}
