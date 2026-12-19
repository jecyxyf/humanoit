// Run after npm run build:web. Uses an isolated Chrome profile and no character files.
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {webServer} from '../../deploy/web.mjs'

const server=webServer().listen(0,'127.0.0.1')
await once(server,'listening')
let browser
try{
  browser=await chromium.launch({channel:'chrome'})
  const page=await browser.newPage({viewport:{width:1366,height:768}})
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  page.setDefaultTimeout(9000)
  await page.goto('http://127.0.0.1:'+server.address().port+'/')
  const picker=page.locator('select.interface-language')
  const button=name=>page.getByRole('button',{name,exact:true})
  await button('新建项目').waitFor()
  assert.equal(await page.title(),'Humanoit 编辑器')
  await button('浏览模板').click()
  const search=page.getByRole('textbox',{name:'搜索项目'})
  await search.fill('动漫')
  const name=page.locator('.pg-welcome-project-name')
  assert.equal(await name.innerText(),'动漫')
  await picker.selectOption('en')
  assert.equal(await name.innerText(),'Anime')
  assert.equal(await page.getByRole('textbox',{name:'Search projects'}).inputValue(),'动漫')
  await page.reload()
  await button('New Project').waitFor()
  assert.equal(await page.title(),'Humanoit Editor')
  assert.equal(await page.locator('html').getAttribute('lang'),'en')
  // A project named like a command and a copied command must not be translated.
  await page.evaluate(()=>{
    const block=document.createElement('div')
    block.id='fixture'
    block.innerHTML='<span translate="no">Body</span><code>Save</code><input value="Face"><button data-id="Body" title="Body">Body</button><select><option value="Face">Face</option></select>'
    const tools=document.createElement('div')
    tools.innerHTML='<div data-i18n="character"><button title="New pattern" aria-label="New pattern">New pattern</button></div><button title="New pattern">New pattern</button>'
    block.append(tools)
    document.querySelector('.pg-welcome-main').append(block)
  })
  const sample=page.locator('#fixture')
  await picker.selectOption('zh-CN')
  assert.equal(await sample.locator('span').innerText(),'Body')
  assert.equal(await sample.locator('code').innerText(),'Save')
  assert.equal(await sample.locator('input').inputValue(),'Face')
  assert.equal(await sample.locator('select').inputValue(),'Face')
  assert.equal(await sample.locator('option').textContent(),'面部')
  assert.equal(await sample.getByRole('button',{name:'新纹理'}).getAttribute('title'),'新纹理')
  assert.equal(await sample.getByRole('button',{name:'新建纸样'}).getAttribute('title'),'新建纸样')
  const control=sample.locator('button[data-id=Body]')
  assert.equal(await control.innerText(),'身体')
  assert.equal(await control.getAttribute('title'),'身体')
  await control.evaluate(el=>{el.textContent='Pose';el.title='Hair'})
  assert.equal(await control.innerText(),'姿势')
  assert.equal(await control.getAttribute('title'),'头发')
  await picker.selectOption('en')
  assert.equal(await sample.getByRole('button',{name:'New pattern'}).count(),2)
  assert.equal(await control.innerText(),'Pose')
  assert.equal(await control.getAttribute('title'),'Hair')
  await picker.selectOption('zh-CN')
  for(const [width,height] of [[1366,768],[768,820],[390,840]]){
    await page.setViewportSize({width,height})
    await button('新建项目').waitFor()
    assert(await picker.isVisible())
    assert(await picker.evaluate(el=>el.getBoundingClientRect().right<=innerWidth))
  }
  assert.deepEqual(errors,[])
  console.log('Launcher language, search, persistence, live text, values and layout passed.')
}finally{
  await browser?.close()
  server.close()
}
