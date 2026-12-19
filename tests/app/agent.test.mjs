import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {mkdtemp,rm,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {agentBase} from '../../deploy/agent.mjs'
import {webServer} from '../../deploy/web.mjs'
import {invoke,toolSet} from '../../src/app/agent/tools.js'
import {commands} from '../../src/automation/protocol.js'
import {reply} from '../../src/app/agent/conversation.js'

const listen=async(t,handler)=>{
  const server=createServer(handler)
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>{server.close();server.closeAllConnections()})
  return 'http://127.0.0.1:'+server.address().port
}
const call=(name,args={})=>({id:'call-1',type:'function',function:{name:'humanoit_'+name,arguments:JSON.stringify(args)}})

test('Agent normalizes relay prefixes, rejects URL credentials, non-local HTTP and ambiguous query URLs',()=>{
  assert.equal(agentBase('https://relay.test'),'https://relay.test/v1')
  assert.equal(agentBase('https://relay.test/api/v1/chat/completions/'),'https://relay.test/api/v1')
  assert.equal(agentBase('http://192.168.3.6:8080/v1/models'),'http://192.168.3.6:8080/v1')
  for(const url of ['https://user:pass@relay.test','http://relay.test','https://relay.test?key=secret','file:///tmp','https://relay.test#foo','http://192.168.evil.test'])
    assert.equal(agentBase(url),'')
})

test('the host discovers all models, never returns provider details and accepts only listed models',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'agent-host-'))
  t.after(()=>rm(dir,{recursive:true,force:true}))
  const file=join(dir,'agent.json'),requests=[]
  const apiKey='synthetic-key'
  const relay=await listen(t,async(req,res)=>{
    const chunks=[]
    for await(const chunk of req)chunks.push(chunk)
    requests.push({url:req.url,auth:req.headers.authorization,body:Buffer.concat(chunks).toString()})
    const json=data=>res.end(JSON.stringify(data))
    if(req.url==='/v1/models')return json({data:[{id:'a',owned_by:'private-host'},{id:'b'}],has_more:true})
    if(req.url==='/v1/models?after=b')return json({data:[{id:'b'},{id:'z/model'},{id:''}]})
    if(req.url==='/alt/models')return json({data:[]})
    if(req.url==='/fail/models')return res.writeHead(401).end('private upstream details '+apiKey)
    if(req.url==='/redirect/models')return res.writeHead(307,{Location:'/v1/models'}).end()
    if(req.url==='/echo/models')return json({data:[{id:apiKey}]})
    json({choices:[{message:{role:'assistant',content:null,tool_calls:[call('inspect')],private:apiKey}}]})
  })
  const server=webServer(undefined,undefined,undefined,file)
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>{server.close();server.closeAllConnections()})
  const origin='http://127.0.0.1:'+server.address().port
  const config=async(path,allowedOrigins=[origin])=>writeFile(file,JSON.stringify({apiKey,baseURL:relay+path,defaultModel:'b',allowedOrigins}))
  const post=async(route,payload={},headers={})=>{
    const res=await fetch(origin+route,{method:'POST',headers:{Origin:origin,'X-Humanoit':'agent','Content-Type':'application/json',...headers},body:JSON.stringify(payload)})
    assert.equal(res.headers.get('cache-control'),'no-store')
    const data=await res.json()
    assert.ok(!JSON.stringify(data).includes(apiKey)&&!JSON.stringify(data).includes(relay))
    return [res.status,data]
  }
  assert.equal((await post('/agent/models'))[0],503)
  await config('/v1',[])
  assert.equal((await post('/agent/models'))[0],403)
  await config('/v1')
  assert.equal((await post('/agent/models',{},{Origin:'https://other.test'}))[0],403)
  assert.equal((await post('/agent/models',{baseURL:'https://other.test/v1'}))[0],400)
  assert.equal((await fetch(origin+'/agent.json')).status,404)
  assert.equal((await fetch(origin+'/agent/config')).status,404)
  assert.equal(requests.length,0)
  assert.deepEqual(await post('/agent/models'),[200,{models:['a','b','z/model'],defaultModel:'b'}])
  assert.equal(requests.at(-1).auth,'Bearer '+apiKey)
  const messages=[{role:'user',content:'hello'}]
  assert.equal((await post('/agent/chat',{model:'invalid',messages}))[0],400)
  assert.equal((await post('/agent/chat',{model:'a',messages,key:'override'}))[0],400)
  assert.equal(requests.length,2)
  const [status,{message}]=await post('/agent/chat',{model:'z/model',messages})
  assert.equal(status,200)
  assert.deepEqual(message,{role:'assistant',content:null,tool_calls:[call('inspect')]})
  assert.deepEqual(requests.at(-1),{url:'/v1/chat/completions',auth:'Bearer '+apiKey,body:JSON.stringify({model:'z/model',messages,stream:false})})
  for(const [path,error] of [['/alt','empty'],['/fail','provider'],['/echo','provider'],['/redirect','provider']]){
    await config(path)
    assert.deepEqual(await post('/agent/models'),[502,{error}])
    assert.equal(requests.at(-1).url,path+'/models')
  }
})

test('the browser restricts tool calls to the selected mode and asks before edits, captures and files',async t=>{
  const all=toolSet('all').map(tool=>tool.function.name)
  assert.deepEqual(all.sort(),Object.keys(commands).sort())
  for(const tool of toolSet('all'))assert.doesNotMatch(tool.function.description,/humanoit:\/\/|Copy LLM instructions/)
  assert.equal(toolSet('basic').length,10)
  const ctx={tab:'Body',s:{engine:'epic',look:{hair:'crop',hairColor:'#111111'}},edit(change){change(ctx.s)}}
  const approvals=[],events=[]
  let accept=false
  const options={model:'fake',mode:'basic',signal:new AbortController().signal,
    approve:(label,args,signal,grant)=>{approvals.push(grant);return accept},report:(...args)=>events.push(args),history:[],question:'test'}
  const edit=call('set_hair_color',{color:'#aaaaaa'})
  assert.ok((await invoke(ctx,call('export'),options)).error)
  assert.ok((await invoke(ctx,call('set_hair_color',{color:'bad'}),options)).error)
  assert.equal(approvals.length,0)
  await assert.rejects(reply(ctx,{...options,mode:'chat'},async()=>({message:{tool_calls:[edit]}})),/tools are off/)
  const full={...options,mode:'all'}
  const wizard=call('wizard_poll',{wizardId:crypto.randomUUID()})
  assert.match((await invoke(ctx,wizard,full)).error,/selected New Human wizard/)
  assert.match((await invoke(ctx,wizard,{...full,wizardId:crypto.randomUUID(),isAutomatic:()=>true})).error,/selected New Human wizard/)
  assert.equal(approvals.length,0)
  await invoke(ctx,call('list_projects'),full)
  assert.equal(approvals.at(-1).files,true)
  await invoke(ctx,call('capture'),full)
  assert.equal(approvals.at(-1).capture,true)
  await invoke(ctx,edit,options)
  assert.equal(ctx.s.look.hairColor,'#111111')
  assert.equal(events.at(-1)[1],'Declined')
  globalThis.document={querySelector:()=>null}
  t.after(()=>{delete globalThis.document})
  accept=true
  let count=0
  const answer=await reply(ctx,options,async(action,{messages})=>{
    assert.equal(action,'chat')
    if(!count++)return {message:{role:'assistant',content:null,tool_calls:[edit]}}
    assert.equal(messages.at(-1).tool_call_id,edit.id)
    assert.equal(JSON.parse(messages.at(-1).content).hairColor,'#aaaaaa')
    return {message:{role:'assistant',content:'done'}}
  })
  assert.equal(answer,'done')
  assert.equal(ctx.s.look.hairColor,'#aaaaaa')
})

test('automatic execution respects tool scope, validation, cancellation and switching back to manual',async t=>{
  globalThis.document={querySelector:()=>null}
  t.after(()=>{delete globalThis.document})
  const ctx={tab:'Body',s:{engine:'epic',look:{hair:'crop',hairColor:'#111111'}},edit(change){change(ctx.s)}}
  const job=new AbortController(),events=[]
  let auto=true,asked=0
  const options={mode:'basic',signal:job.signal,isAutomatic:()=>auto,
    approve(){asked++;return false},report(label,result){events.push(result)}}
  const tint=color=>call('set_hair_color',{color})
  assert.ok((await invoke(ctx,call('list_projects'),options)).error)
  assert.ok((await invoke(ctx,tint('bad'),options)).error)
  assert.equal((await invoke(ctx,tint('#222222'),options)).files,'off')
  const full={...options,mode:'all'}
  const state=await invoke(ctx,call('inspect'),full)
  assert.equal(state.files,'on')
  assert.equal(state.capture,'on')
  assert.equal(asked,0)
  auto=false
  await invoke(ctx,tint('#333333'),full)
  assert.equal(asked,1)
  auto=true
  job.abort()
  await assert.rejects(invoke(ctx,tint('#444444'),options),{name:'AbortError'})
  assert.equal(ctx.s.look.hairColor,'#222222')
  assert.deepEqual(events,['Done','Done','Declined'])
})
