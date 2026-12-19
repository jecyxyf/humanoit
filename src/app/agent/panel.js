import {attr,button,div,h,icon,info,span,select,tool} from '../ui.js'
import {t} from '../../i18n/index.js'
import {modelPicker} from './models.js'
import {reply} from './conversation.js'
import './agent.css'

export function agentPanel(ctx,root){
  const model=modelPicker(message=>{
    introText.textContent=message||(model.selected?'Ask about your character or describe what you want to change.':'Choose a model below to start chatting.')
    refresh()
  })
  const fresh=tool('Plus','New chat',()=>reset(),'agent-new-chat')
  const introText=info('')
  const intro=div('agent-intro',icon('Sparkles'),h('h3','','Humanoit Agent'),introText)
  const log=attr(div('agent-log'),{role:'log','aria-label':'Agent conversation'})
  const status=attr(info(''),{role:'status'})
  const thread=div('agent-thread',intro,log,status)
  const input=attr(h('textarea'),{rows:3,maxlength:8000,'aria-label':'Message Agent',placeholder:'Ask about your character…'})
  const send=tool('ArrowUpRight','Send message',submit,'primary')
  const stop=tool('Square','Stop response',cancel,'secondary')
  const notice=info('')
  const tools=select('Tool access',[['all','All tools'],['basic','Editor tools'],['chat','Chat only']],'all',access,'agent-tools')
  const mode=tools.querySelector('select')
  const approval=select('Approval mode',[['auto','Auto'],['manual','Manual']],'auto',updateApproval,'agent-approval-mode')
  const policy=approval.querySelector('select')
  const isAutomatic=()=>mode.value!=='chat'&&policy.value==='auto'
  const wizard=button('Return to wizard',()=>ctx.newHuman(),'Waypoints','link')
  wizard.hidden=true
  const controls=div('agent-controls',tools,approval,model.trigger,send,stop)
  const composer=div('agent-composer',input,controls,model.panel)
  root.append(thread,div('agent-footer',wizard,notice,composer,info('Enter to send · Shift+Enter for a new line')))
  let job,history=[],wizardId,pendingApproval,session=new AbortController()
  function access(value){
    mode.value=value
    updateApproval()
    refresh()
  }
  function updateApproval(){
    const auto=isAutomatic(),all=mode.value==='all'
    policy.disabled=notice.hidden=mode.value==='chat'
    approval.classList.toggle('automatic',auto)
    if(auto){
      notice.textContent=all?'Automatically edits, reads and writes project files, shares images and can start authorized paid jobs.':
        'The model reads parameters and applies edits without asking.'
      pendingApproval?.(true)
    }else{
      notice.textContent=all?'Shares parameters. Edits, files and images require approval.':
        'Shares character parameters with the model. You approve each edit.'
    }
  }
  const scroll=()=>{thread.scrollTop=thread.scrollHeight}
  const busy=()=>!!job
  function refresh(){
    send.hidden=busy()
    stop.hidden=!busy()
    send.disabled=!model.selected||!input.value.trim()
    input.disabled=!model.selected
    mode.disabled=!model.selected||busy()
    model.trigger.disabled=busy()
    fresh.disabled=busy()
    root.setAttribute('aria-busy',String(busy()))
  }
  function add(el){
    intro.hidden=true
    log.append(el)
    scroll()
  }
  function bubble(role,text){
    add(div('agent-message '+role,h('strong','',role==='user'?'You':'Agent'),attr(div('',text),{translate:'no'})))
  }
  function report(label,result){
    add(div('agent-action',icon(result==='Done'?'Check':'Info'),span('',label),span('',result)))
  }
  function approve(label,args,signal,{files,capture,paid}){
    status.textContent=''
    return new Promise((resolve,reject)=>{
      const card=div('agent-approval',h('h3','',label),
        files&&info('Uses the authorized Projects folder and may share file details with the model.'),
        capture&&info('May send images or wizard content to the model.'),
        paid&&h('p','hint agent-warning','This request may incur additional generation charges.'),
        actionDetails(args),
        info('Switching to Auto-apply also runs this action.'),
        div('split',button('Decline',()=>finish(false),'','secondary'),button('Apply',()=>finish(true),'Check','primary')))
      function finish(ok){
        pendingApproval=null
        card.remove()
        signal.removeEventListener('abort',abort)
        if(signal.aborted)return reject(signal.reason)
        status.textContent='Waiting for model…'
        resolve(ok)
      }
      const abort=()=>finish(false)
      signal.addEventListener('abort',abort,{once:true})
      pendingApproval=finish
      add(card)
    })
  }
  function cancel(){
    job?.abort()
    job=null
    status.textContent='Stopped. Completed edits are kept.'
    refresh()
  }
  function reset(openingSignal){
    if(openingSignal&&openingSignal===job?.signal)return
    if(job)cancel()
    model.close()
    history=[]
    log.replaceChildren()
    status.textContent=''
    intro.hidden=false
    session.abort()
    session=new AbortController()
    wizardId=null
    wizard.hidden=true
    input.value=''
    policy.value='auto'
    access('all')
  }
  async function submit(){
    const question=input.value.trim()
    if(job||!question||!model.selected)return
    const {signal}=job=new AbortController()
    model.close()
    bubble('user',question)
    input.value=''
    status.textContent='Waiting for model…'
    refresh()
    scroll()
    try{
      const answer=await reply(ctx,{model:model.selected,history,question,mode:mode.value,
        signal,transfer:session.signal,wizardId,isAutomatic,approve,report})
      signal.throwIfAborted()
      history.push({role:'user',content:question},{role:'assistant',content:answer})
      history=history.slice(-16)
      status.textContent=''
      bubble('assistant',answer)
    }catch(error){
      if(signal.aborted)return
      status.textContent=error.message
      if(!input.value)input.value=question
    }finally{
      if(!signal.aborted){
        job=null
        refresh()
        scroll()
      }
    }
  }
  input.oninput=refresh
  input.onkeydown=e=>{
    e.stopPropagation()
    if(e.isComposing||e.keyCode===229)return
    if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();if(!e.repeat)submit()}
    if(e.key==='Escape'&&job)cancel()
  }
  access('all')
  function linkWizard(id){
    if(wizardId!==id)reset()
    wizardId=id
    wizard.hidden=false
    if(mode.value!=='all')access('all')
    if(!job&&!input.value)input.value=t('Check the current New Human wizard and help me continue.')
    refresh()
    input.focus()
  }
  return {load:model.load,reset,linkWizard,fresh,closePicker:model.close}
}

function actionDetails(args){
  if(!Object.keys(args).length)return
  if(typeof args.color==='string'&&Object.keys(args).length===1){
    const swatch=span('agent-swatch')
    swatch.style.backgroundColor=args.color
    return div('agent-color',swatch,h('code','',args.color))
  }
  if(Object.keys(args).length===1&&Array.isArray(args.changes)&&args.changes.every(c=>c.id&&typeof c.value==='number')){
    return h('pre','',args.changes.map(({id,value,expected})=>id+'  '+(expected==null?'':expected+' → ')+value).join('\n'))
  }
  return h('pre','',JSON.stringify(args,null,2))
}
