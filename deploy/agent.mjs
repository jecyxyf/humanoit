// This file runs on the web host only. Never expose the provider configuration
// through the browser settings API or package it in a Companion download.
import {readFile} from 'node:fs/promises'
import {homedir} from 'node:os'
import {join} from 'node:path'

const validModel=id=>typeof id==='string'&&id.length<=256&&!!id.trim()&&!/[\x00-\x1f\x7f]/.test(id)
const validKey=key=>typeof key==='string'&&/^[!-~]{0,1024}$/.test(key)

export function agentBase(value){
  if(typeof value!=='string'||value.length>1024||/[\s?#\\]/.test(value)||!/^https?:\/\//i.test(value))return ''
  let url
  try{url=new URL(value)}catch{return ''}
  if(url.username||url.password)return ''
  const host=url.hostname
  const privateHost=host==='localhost'||host==='[::1]'||/^(?:127|10|192\.168|172\.(?:1[6-9]|2\d|3[01]))\.[\d.]+$/.test(host)
  if(url.protocol!=='https:'&&!privateHost)return ''
  const path=url.pathname.replace(/\/+$/,'').replace(/\/(?:models|chat\/completions)$/,'')
  return url.origin+(path||'/v1')
}

function permitted(req,origins){
  const {origin,host}=req.headers
  if(!origin||!host||req.headers['x-humanoit']!=='agent')return false
  if(req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin')return false
  const local=/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host)
  if(origin!=='https://'+host&&!(local&&origin==='http://'+host))return false
  if(local&&!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress))return false
  return origins===undefined?local:Array.isArray(origins)&&origins.includes(origin)
}

class Failure extends Error{
  constructor(code,status=502){super(code);this.status=status}
}
async function readJSON(stream,limit,client=false){
  let size=0
  const chunks=[]
  for await(const chunk of stream){
    if((size+=chunk.length)>limit)throw new Failure('size',client?413:502)
    chunks.push(chunk)
  }
  try{return JSON.parse(Buffer.concat(chunks))}catch{throw new Failure('format',client?400:502)}
}

async function provider(config,path,payload,signal){
  const headers={Accept:'application/json'}
  if(config.apiKey)headers.Authorization='Bearer '+config.apiKey
  const options={headers,redirect:'error',signal}
  if(payload){
    headers['Content-Type']='application/json'
    options.method='POST'
    options.body=JSON.stringify(payload)
  }
  const response=await fetch(config.baseURL+path,options)
  if(!response.ok){
    await response.body?.cancel()
    if(response.status===429)throw new Failure('quota',429)
    if([400,422].includes(response.status)&&payload?.tools?.length)throw new Failure('tools')
    throw new Failure('provider')
  }
  return readJSON(response.body,4*1024*1024)
}

async function discover(config,signal){
  const models=new Set(),seen=new Set()
  let path='/models'
  for(;;){
    const page=await provider(config,path,null,signal)
    if(!Array.isArray(page?.data))throw new Failure('format')
    for(const row of page.data)if(validModel(row?.id))models.add(row.id)
    if(!page.has_more)break
    const cursor=page.last_id??page.data.at(-1)?.id
    if(!validModel(cursor)||seen.has(cursor)||seen.size>=100)throw new Failure('format')
    seen.add(cursor)
    path='/models?after='+encodeURIComponent(cursor)
  }
  if(!models.size)throw new Failure('empty')
  return [...models].sort()
}

function messageFrom(data){
  const choice=data?.choices?.[0],message=choice?.message
  if(!message||choice.finish_reason==='length')return null
  const content=typeof message.content==='string'?message.content:null
  const calls=message.tool_calls
  if(content?.length>64000||(!content?.trim()&&!calls?.length))return null
  const result={role:'assistant',content}
  if(calls?.length){
    if(!Array.isArray(calls)||calls.length>8)return null
    result.tool_calls=[]
    for(const call of calls){
      const fn=call?.function
      if(call?.type!=='function'||typeof call.id!=='string'||!call.id||call.id.length>256||
        typeof fn?.name!=='string'||fn.name.length>128||typeof fn.arguments!=='string'||fn.arguments.length>65536)return null
      result.tool_calls.push({id:call.id,type:'function',function:{name:fn.name,arguments:fn.arguments}})
    }
  }
  return result
}

// Limit replies to model IDs or the chat message, never raw headers, upstream
// errors, routing metadata, stack traces or local paths.
function send(res,status,data){
  res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'})
  res.end(JSON.stringify(data))
}
function publicResult(config,result){
  const text=JSON.stringify(result)
  if(text.toLowerCase().includes(new URL(config.baseURL).hostname.toLowerCase())||
    config.apiKey&&text.includes(config.apiKey))throw new Failure('provider')
  return result
}

export function agentRoutes(file=process.env.HUMANOIT_AGENT_CONFIG||join(homedir(),'Humanoit','agent.json')){
  let cache,active=0,windowStart=0
  const requests=new Map()
  return async(req,res,next)=>{
    if(!req.url.startsWith('/agent/'))return next()
    const fail=(code,status)=>send(res,status,{error:code})
    const list=req.url==='/agent/models'
    if(!list&&req.url!=='/agent/chat')return fail('missing',404)
    if(req.method!=='POST')return fail('method',405)
    if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']))return fail('format',400)
    let config
    try{
      config=JSON.parse(await readFile(file,'utf8'))
      config.baseURL=agentBase(config.baseURL)
      if(!config.baseURL||!validKey(config.apiKey??''))throw Error()
    }catch{return fail('unavailable',503)}
    if(!permitted(req,config.allowedOrigins))return fail('unavailable',403)
    const now=Date.now(),peer=req.socket.remoteAddress
    if(now-windowStart>=60000){requests.clear();windowStart=now}
    const count=(requests.get(peer)||0)+1
    if(active>=8||count>60)return fail('quota',429)
    requests.set(peer,count)
    active++
    const stop=new AbortController()
    res.once('close',()=>stop.abort())
    const signal=AbortSignal.any([stop.signal,AbortSignal.timeout(list?20000:120000)])
    try{
      const draft=await readJSON(req,list?128:24*1024*1024,true)
      const fields=list?['refresh']:['model','messages','tools']
      if(!draft||typeof draft!=='object'||Array.isArray(draft)||Object.keys(draft).some(k=>!fields.includes(k)))
        return fail('format',400)
      if(!cache||cache.baseURL!==config.baseURL||cache.apiKey!==config.apiKey||cache.until<=now||draft.refresh===true){
        const models=await discover(config,signal)
        cache={baseURL:config.baseURL,apiKey:config.apiKey,models,until:Date.now()+120000}
      }
      const {models}=cache
      if(list){
        const defaultModel=models.includes(config.defaultModel)?config.defaultModel:null
        return send(res,200,publicResult(config,{models,defaultModel}))
      }
      const {model,messages,tools}=draft
      if(!validModel(model)||!models.includes(model))return fail('model',400)
      if(!Array.isArray(messages)||!messages.length||messages.length>128||tools!==undefined&&!Array.isArray(tools))
        return fail('format',400)
      const payload={model,messages,...(tools?.length&&{tools}),stream:false}
      const message=messageFrom(await provider(config,'/chat/completions',payload,signal))
      if(!message)throw new Failure('format')
      send(res,200,publicResult(config,{message}))
    }catch(error){
      if(stop.signal.aborted)return
      if(error instanceof Failure)return fail(error.message,error.status)
      fail(signal.aborted?'timeout':'provider',502)
    }finally{active--}
  }
}
