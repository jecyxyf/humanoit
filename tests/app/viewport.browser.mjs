// node tests/app/viewport.browser.mjs — exercise real pointer capture without character assets.
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {chromium} from 'playwright-core'

const {outputFiles}=await build({bundle:true,write:false,format:'esm',loader:{'.css':'empty'},
  stdin:{resolveDir:process.cwd(),contents:`
    import {PerspectiveCamera} from 'three'
    import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
    import {editorMouseControls} from './src/studio/view.js'
    import {viewportCursor} from './src/app/viewport-cursor.js'
    import {startLocalization} from './src/i18n/dom.js'
    const canvas=document.querySelector('canvas'),camera=new PerspectiveCamera()
    camera.position.z=3
    const orbit=new OrbitControls(camera,canvas)
    editorMouseControls(orbit)
    viewportCursor(orbit,{dom:{finder:{}},s:{},tab:'Body'})
    startLocalization()
    window.view=()=>({target:orbit.target.toArray(),direction:camera.quaternion.toArray(),distance:orbit.getDistance()})
  `}})
const browser=await chromium.launch({channel:'chrome'})
try{
  const page=await browser.newPage()
  await page.setContent('<main><canvas width="600" height="400"></canvas></main>')
  await page.addScriptTag({type:'module',content:outputFiles[0].text})
  const view=()=>page.evaluate(()=>window.view())
  async function drag(button,mode,modifier){
    await page.mouse.move(200,200)
    if(modifier)await page.keyboard.down(modifier)
    const before=await view()
    await page.mouse.down({button})
    await page.mouse.move(260,220,{steps:4})
    if(mode!=='zoom')assert.equal(await page.locator('canvas').getAttribute('data-navigation'),mode)
    const after=await view()
    await page.mouse.up({button})
    if(modifier)await page.keyboard.up(modifier)
    const moved=key=>after[key].some((v,i)=>Math.abs(v-before[key][i])>1e-6)
    assert.equal(moved('target'),mode==='pan')
    assert.equal(moved('direction'),mode==='rotate')
    assert.equal(Math.abs(after.distance-before.distance)>1e-6,mode==='zoom')
  }
  await drag('left','pan')
  const hint=await page.locator('.viewport-keys').textContent()
  assert.match(hint,/左键拖动平移.*右键拖动旋转/)
  await drag('right','rotate')
  await drag('left','rotate','Alt')
  await drag('left','pan','Shift')
  await drag('right','rotate','Shift')
  await drag('right','rotate')
  await drag('left','pan')
  await drag('middle','zoom')
  console.log('Viewport mouse controls and navigation hints passed')
}finally{await browser.close()}
