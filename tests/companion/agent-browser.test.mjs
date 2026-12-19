// COMPANION_BROWSER=1 node --test tests/companion/agent-browser.test.mjs
// A browser with the real settings dialog, property inspector and command dispatcher.
// Only the character state, provider and approved local connection are synthetic.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,rm,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {createServer as vite} from 'vite'
import {chromium} from 'playwright-core'
import {agentRoutes} from '../../deploy/agent.mjs'

if(process.env.COMPANION_BROWSER==='1')test('built-in Agent discovers relay models, chats and reviews edits without an MCP session',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'agent-browser-'))
  const file=join(dir,'agent.json'),requests=[]
  const provider=createServer(async(req,res)=>{
    const chunks=[]
    for await(const chunk of req)chunks.push(chunk)
    if(req.headers.authorization!=='Bearer fixture')return res.writeHead(401).end()
    if(req.url==='/v1/models')return res.end(JSON.stringify({data:[{id:'alpha'},{id:'beta/vision'}]}))
    const body=JSON.parse(Buffer.concat(chunks)),last=body.messages.at(-1)
    requests.push(body)
    const tint=(id,color)=>({type:'function',id,function:{name:'humanoit_set_hair_color',arguments:JSON.stringify({color})}})
    const message=last.content==='edit'?{tool_calls:[tint('c1','#123456')]}:
      last.content==='two edits'?{tool_calls:[tint('c1','#654321'),tint('c2','#abcdef')]}:
      {content:last.role==='tool'?'result '+last.content:'<b>plain</b> '+body.model}
    res.end(JSON.stringify({choices:[{message}]}))
  })
  provider.listen(0,'127.0.0.1')
  await once(provider,'listening')
  t.after(async()=>{provider.close();provider.closeAllConnections();await rm(dir,{recursive:true,force:true})})
  const baseURL='http://127.0.0.1:'+provider.address().port+'/v1'
  await writeFile(file,JSON.stringify({baseURL,apiKey:'fixture',defaultModel:'alpha'}))
  const app=await vite({mode:'web',server:{port:0,strictPort:false,host:'127.0.0.1',open:false},logLevel:'error',
    plugins:[{name:'agent-test',enforce:'pre',configureServer(server){
      server.middlewares.use(agentRoutes(file))
      server.middlewares.use('/fixture',(_,res)=>res.setHeader('Content-Type','text/html').end('<main id="app"></main>'))
    }}]})
  t.after(()=>app.close())
  await app.listen()
  const browser=await chromium.launch({channel:'chrome',headless:true})
  t.after(()=>browser.close())
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  const errors=[],calls=[]
  page.on('request',request=>{
    if(request.method()==='POST')calls.push([request.url(),request.postData()])
  })
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(8000)
  await page.goto(app.resolvedUrls.local[0]+'fixture')
  await page.evaluate(async()=>{
    await Promise.all(['/src/app/nixie/widgets.css','/src/app/loading.css','/src/app/editor.css'].map(path=>import(path)))
    const {installCompanion}=await import('/src/platform/companion.js')
    installCompanion({services:{},enabled:()=>false,connected:false,remember:true})
    const {mountProjects}=await import('/src/app/project-catalog.js')
    mountProjects({connected:false})
    const {propertyInspector}=await import('/src/app/inspector.js')
    const {settingsDialog}=await import('/src/app/settings/dialog.js')
    const {startLocalization}=await import('/src/i18n/dom.js')
    startLocalization()
    const inspector=propertyInspector()
    const root=document.querySelector('main')
    root.style.display='flex'
    root.append(inspector.root)
    const ctx=window.ctx={inspector,dom:{gallery:root,editor:root,root,update(){}},body:{},motion:{},units:'cm',tab:'Body',
      stage:{camera:{aspect:1},figure:{geometry:{boundingBox:{max:{y:1.7}}}}},
      s:{engine:'epic',look:{hair:'crop',hairColor:'#000000',skin:'#ffffff'},ranges:{multiplier:1}},
      edit(fn){fn(ctx.s)},assistant:{enabled:false,changes:new EventTarget(),status:'Off'},
      preferences:id=>settingsDialog(ctx,id),
      modal(title,options){
        const dialog=document.createElement('dialog')
        dialog.className='window '+options.cls
        dialog.innerHTML='<div class="modal-top"><h2></h2><button>X</button></div><div class="modal-main"></div>'
        const close=()=>{options.onDismiss();dialog.close()}
        dialog.querySelector('button').onclick=close
        dialog.onclose=()=>dialog.remove()
        document.body.append(dialog)
        dialog.showModal()
        return {dialog,main:dialog.lastElementChild,close}
      }}
    inspector.bind(ctx)
  })
  const el=s=>page.locator(s)
  const shot=async name=>{if(process.env.AGENT_SCREENSHOTS)await el(name==='settings'?'dialog':'.inspector').screenshot({path:join(process.env.AGENT_SCREENSHOTS,name+'.png')})}
  const chat=el('.agent-composer textarea')
  const tools=el('.agent-tools select'),policy=el('.agent-approval-mode select')
  const fresh=page.getByRole('button',{name:'新建对话'})
  const send=async text=>{await chat.fill(text);await chat.press('Enter')}
  await el('#agent-tab').click()
  await el('.agent-model').filter({hasText:'alpha'}).waitFor()
  const checkDefaults=async()=>{
    assert.equal(await tools.inputValue(),'all')
    assert.equal(await policy.inputValue(),'auto')
    assert.ok(await policy.isEnabled())
    assert.ok(await fresh.isEnabled())
  }
  await checkDefaults()
  assert.equal(await fresh.locator('svg').evaluate(svg=>getComputedStyle(svg).color),'rgb(255, 255, 255)')
  assert.equal(await el('.agent-toolbar').count(),0)
  await shot('defaults')
  assert.equal(await el('.agent-panel input[type=password]').count(),0)
  await page.evaluate(()=>{ctx.preferences('editor')})
  assert.equal(await el('.agent-settings,#humanoit-agent-url,#humanoit-agent-key').count(),0)
  assert.equal((await el('.settings-tree').textContent()).includes('Agent'),false)
  await el('.settings-footer .secondary').click()
  await el('dialog').waitFor({state:'hidden'})
  await el('.agent-model').click()
  await shot('models')
  const popup=await el('.agent-picker').boundingBox()
  assert.ok(popup.y+popup.height<(await el('.agent-model-trigger').boundingBox()).y)
  await el('.agent-picker input').press('Escape')
  assert.ok(await el('.agent-picker').isHidden())
  await el('.agent-model').click()
  await el('.agent-picker input').fill('vision')
  await el('.agent-options button').first().click()
  for(const width of [252,296,420]){
    await el('.inspector').evaluate((el,width)=>el.style.width=width+'px',width)
    const controls=await el('.agent-controls').evaluate(row=>{
      const rect=s=>row.querySelector(s).getBoundingClientRect()
      const buttons=['.agent-tools','.agent-approval-mode','.agent-model-trigger','.primary'].map(rect)
      return {fits:row.scrollWidth<=row.clientWidth,model:buttons[2].width,
        ordered:buttons.every((r,i)=>!i||r.left>buttons[i-1].right&&Math.abs(r.y-buttons[0].y)<2)}
    })
    assert.ok(controls.fits&&controls.ordered&&controls.model>48)
    await shot('bottom-'+width)
  }
  await el('.inspector').evaluate(el=>el.style.removeProperty('width'))
  await tools.selectOption('chat')
  assert.ok(await policy.isDisabled())
  await send('Hello')
  await page.getByText('<b>plain</b> beta/vision',{exact:true}).waitFor()
  assert.equal(requests[0].tools,undefined)
  await el('#properties-tab').click()
  await el('.property-content').waitFor()
  assert.ok(await fresh.isHidden())
  await el('#agent-tab').click()
  await tools.selectOption('all')
  await checkDefaults()
  await policy.selectOption('manual')
  await send('edit')
  await el('.agent-approval').waitFor()
  assert.equal(requests.at(-1).tools.length,50)
  assert.equal(await page.evaluate(()=>ctx.s.look.hairColor),'#000000')
  await shot('approval')
  await el('.agent-approval .secondary').click()
  await el('.agent-message.assistant').nth(1).waitFor()
  assert.equal(await page.evaluate(()=>ctx.s.look.hairColor),'#000000')
  await send('edit')
  await el('.agent-approval .primary').click()
  await el('.agent-message.assistant').nth(2).waitFor()
  assert.equal(await page.evaluate(()=>ctx.s.look.hairColor),'#123456')
  await send('edit')
  await el('.agent-approval').waitFor()
  await el('.agent-composer .secondary').click()
  assert.equal(await el('.agent-approval').count(),0)
  await fresh.click()
  assert.equal(await el('.agent-log > *').count(),0)
  assert.ok(await el('.agent-intro').isVisible())
  assert.equal(await page.evaluate(()=>ctx.s.look.hairColor),'#123456')
  await checkDefaults()
  assert.equal(await el('.agent-model').textContent(),'beta/vision')
  await policy.selectOption('manual')
  await send('two edits')
  await el('.agent-approval').waitFor()
  assert.deepEqual(requests.at(-1).messages.map(m=>m.role),['system','user'])
  await policy.selectOption('auto')
  await el('.agent-message.assistant').waitFor()
  assert.equal(await el('.agent-approval').count(),0)
  assert.equal(await el('.agent-action').count(),2)
  assert.equal(await page.evaluate(()=>ctx.s.look.hairColor),'#abcdef')
  assert.deepEqual(requests.at(-1).messages.slice(-2).map(m=>JSON.parse(m.content).hairColor),['#654321','#abcdef'])
  await shot('automatic')
  assert.equal(await policy.inputValue(),'auto')
  await send('edit')
  await el('.agent-message.assistant').nth(1).waitFor()
  assert.equal(await page.evaluate(()=>ctx.s.look.hairColor),'#123456')
  assert.equal(requests.at(-2).messages.length,4)
  await policy.selectOption('manual')
  await send('two edits')
  await el('.agent-approval').waitFor()
  assert.ok(await fresh.isDisabled())
  await el('.agent-composer .secondary').click()
  await tools.selectOption('basic')
  assert.equal(await policy.inputValue(),'manual')
  await policy.selectOption('auto')
  await send('two edits')
  await el('.agent-message.assistant').nth(2).waitFor()
  assert.equal(requests.at(-1).tools.length,10)
  assert.equal(JSON.parse(requests.at(-1).messages.at(-1).content).files,'off')
  await chat.fill('draft')
  await fresh.click()
  assert.equal(await chat.inputValue(),'')
  await checkDefaults()
  await send('edit')
  await el('.agent-message.assistant').waitFor()
  assert.equal(requests.at(-1).tools.length,50)
  assert.equal(await page.evaluate(()=>ctx.s.look.hairColor),'#123456')
  assert.equal(await el('.agent-approval').count(),0)
  // A stopped request must not add its response to the next conversation.
  const stalled=Promise.withResolvers()
  await page.route('**/agent/chat',route=>stalled.resolve(route),{times:1})
  await send('pending reply')
  const route=await stalled.promise
  await el('.agent-composer .secondary').click()
  await fresh.click()
  await route.fulfill({json:{message:{role:'assistant',content:'stale reply'}}})
  await send('fresh question')
  await el('.agent-message.assistant').waitFor()
  assert.equal(await el('.agent-message').count(),2)
  assert.equal((await el('.agent-log').textContent()).includes('stale reply'),false)
  assert.equal(requests.at(-1).messages.length,2)
  const wizardId=await page.evaluate(()=>{
    const id=crypto.randomUUID()
    ctx.inspector.openAgent(id)
    return id
  })
  await checkDefaults()
  await chat.press('Enter')
  await el('.agent-message.assistant').waitFor()
  assert.ok(requests.at(-1).messages[0].content.includes(wizardId))
  assert.equal(requests.at(-1).messages.length,2)
  await fresh.click()
  await send('after reset')
  await el('.agent-message.assistant').waitFor()
  assert.equal(requests.at(-1).messages.length,2)
  assert.ok(!requests.at(-1).messages[0].content.includes(wizardId))
  assert.equal(await page.evaluate(()=>JSON.stringify([localStorage,sessionStorage,ctx.s]).includes('fixture')),false)
  assert.ok(calls.length>1&&calls.every(([url])=>url.startsWith(app.resolvedUrls.local[0]+'agent/')))
  for(const secret of [baseURL,'fixture']){
    assert.equal((await el('.inspector').innerHTML()).includes(secret),false)
    assert.equal(JSON.stringify(calls).includes(secret),false)
    assert.equal(JSON.stringify(requests).includes(secret),false)
  }
  assert.deepEqual(errors,[])
})
