import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import test from 'node:test'
import {runInNewContext} from 'node:vm'
import {connectPage,readyPage} from '../../companion/pairing.mjs'
import {language,setLanguage,t} from '../../src/i18n/index.js'
import messages,{patterns} from '../../src/i18n/integration.js'

const origin='https://editor.example'
function page(query,challenge='one-use'){
  const headers={}
  const response={statusCode:200,setHeader(name,value){headers[name]=value},end(html){this.html=html}}
  if(query)connectPage(response,query,new Set([origin]),{supportsRemember:true,begin:()=>challenge})
  else readyPage(response)
  const {html,statusCode}=response
  const nonce=headers['Content-Security-Policy'].match(/script-src 'nonce-([\w-]+)'/)[1]
  assert.ok(html.includes('<style nonce="'+nonce+'">'))
  assert.match(html,/<html lang="zh-CN">/)
  const [,scriptNonce,script]=html.match(/<script nonce="([^"]+)">([\s\S]*?)<\/script>/)
  assert.equal(nonce,scriptNonce)
  return {statusCode,html,script}
}

// Exercise the inline page without opening a port or granting a connection.
function execute({script},hash,opener,fetch){
  const elements={select:{},'#allow':{},'#cancel':{},
    '#retry':{content:{cloneNode:()=> 'retry'}},
    '[role=status]':{replaceChildren(value){this.shown=value}}}
  const document={documentElement:{},querySelector:key=>elements[key]}
  runInNewContext(script,{document,location:{hash},window:{opener,close(){}},fetch})
  return {root:document.documentElement,select:elements.select,allow:elements['#allow'],status:elements['[role=status]']}
}

test('ready page defaults to Chinese and supports English via fragment or selector',()=>{
  const ready=page()
  assert.match(ready.html,/可以连接了/)
  assert.match(ready.html,/Ready to connect/)
  for(const hash of ['', '#lang=other', '#lang=en&extra=1']){
    const {root,select}=execute(ready,hash)
    assert.equal(root.lang,'zh-CN')
    select.value='en'
    select.onchange()
    assert.equal(root.lang,'en')
  }
  assert.equal(execute(ready,'#lang=en').root.lang,'en')
})

test('approval text follows the grant duration and retry stays bilingual',()=>{
  for(const remember of [true,false]){
    const nonce=randomUUID(),query=new URLSearchParams({origin,nonce})
    if(remember)query.set('remember','1')
    const view=page(query)
    assert.equal(view.statusCode,200)
    assert.ok(view.html.includes('<code>'+origin+'</code>'))
    assert.ok(view.html.includes(nonce))
    assert.ok(view.html.includes("'X-Humanoit-Approval':'one-use'"))
    assert.equal(view.html.includes('重启后'),remember)
    assert.equal(view.html.includes('until you choose Disconnect'),remember)
    assert.equal(view.html.includes('临时会话到期'),!remember)
    assert.equal(view.html.includes('temporary session expires'),!remember)
    assert.match(view.html,/允许连接/)
    assert.match(view.html,/Allow connection/)
    assert.match(view.html,/请返回编辑器/)
    assert.match(view.html,/Return to the editor/)
    const {allow,status,root}=execute(view,'#lang=en')
    assert.equal(root.lang,'en')
    assert.equal(allow.disabled,true)
    assert.equal(status.shown,'retry')
  }
})

test('changing languages never approves or changes the message sent to the editor',async()=>{
  const nonce=randomUUID()
  const view=page(new URLSearchParams({origin,nonce}))
  const calls=[],messages=[]
  const opener={closed:false,postMessage(message,target){messages.push([message,target])}}
  const {select,allow}=execute(view,'#lang=en',opener,async(url,options)=>{
    calls.push([url,options.method,options.headers['X-Humanoit-Approval']])
    return {ok:true,json:async()=>({token:'synthetic'})}
  })
  select.value='zh-CN'
  select.onchange()
  await allow.onclick({isTrusted:false})
  assert.equal(calls.length,0)
  await allow.onclick({isTrusted:true})
  assert.deepEqual(calls,[['/v1/approve','POST','one-use']])
  assert.deepEqual(structuredClone(messages),[[{type:'humanoit-connected',nonce,token:'synthetic'},origin]])
})

test('extra query parameters and exhausted challenges only show localized errors',()=>{
  const query=new URLSearchParams({origin,nonce:randomUUID()})
  const busy=page(query,null)
  assert.equal(busy.statusCode,429)
  assert.match(busy.html,/请求过多/)
  assert.match(busy.html,/Too many connection requests/)
  query.set('lang','en')
  const invalid=page(query)
  assert.equal(invalid.statusCode,400)
  assert.match(invalid.html,/连接请求无效/)
  assert.match(invalid.html,/Invalid connection request/)
  for(const view of [busy,invalid]){
    assert.doesNotMatch(view.html,/X-Humanoit-Approval|v1\/approve|editor\.example/)
    assert.equal(execute(view,'#lang=en').root.lang,'en')
  }
})

test('the editor keeps project and package names intact when switching languages',()=>{
  const previous=language()
  const remove='Remove {name} from this browser? Saved projects keep their copies.'
  const examples=[
    ['Looking for Humanoit Companion on this computer…','正在本机查找 Humanoit Companion…'],
    ['Review 3 fits','检查 3 项拟合结果'],
    ['Tripo head scan · 42%','Tripo 头部扫描 · 42%'],
    ['Up to 210.5 MB of editor files','编辑器文件最多 210.5 MB'],
    ['Export Body · Hair','导出 Body · Hair'],
    ['Reading Body.glb…','正在读取 Body.glb…'],
    ['Downloading SKM_Face.dna','正在下载 SKM_Face.dna'],
    ['I agree and download','同意并下载'],
    ['node scripts/packages.mjs import-footsie2 "/tmp/Body"','node scripts/packages.mjs import-footsie2 "/tmp/Body"']
  ]
  try{
    setLanguage('zh-CN')
    for(const [source,expected] of examples)assert.equal(t(source),expected)
    assert.equal(t(remove,{name:'Hair'}),'从此浏览器移除 Hair 吗？已保存的项目会保留各自的副本。')
    setLanguage('en')
    for(const [source] of examples)assert.equal(t(source),source)
    assert.equal(t(remove,{name:'Hair'}),'Remove Hair from this browser? Saved projects keep their copies.')
  }finally{setLanguage(previous)}
})

test('integration labels preserve placeholders and patterns use whole strings without state',()=>{
  const placeholders=text=>text.match(/\{\w+\}/g)?.sort()
  for(const [key,label] of Object.entries(messages)){
    assert.deepEqual(placeholders(label),placeholders(key),key)
    assert.equal(key.trim(),key)
  }
  for(const [pattern] of patterns){
    assert.ok(pattern.source.startsWith('^')&&pattern.source.endsWith('$'),String(pattern))
    assert.ok(!pattern.global&&!pattern.sticky)
  }
})
