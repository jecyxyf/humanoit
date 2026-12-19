import {test} from 'node:test'
import assert from 'node:assert/strict'
import {language,languages,setLanguage,t,zh} from '../../src/i18n/index.js'

test('Chinese is the default, English uses original labels and unknown strings are preserved',()=>{
  assert.equal(language(),'zh-CN')
  assert.equal(t('Settings'),'设置')
  assert.equal(t('  Save '),'  保存 ')
  assert.equal(t('OpenBody.humanoit'),'OpenBody.humanoit')
  assert.equal(t('constructor'),'constructor')
  assert.equal(t('Body tools'),'身体工具')
  assert.equal(t('Reset face'),'重置面部')
  assert.equal(t('Save changes to “Body” before continuing?'),'继续前要保存对“Body”的更改吗？')
  assert.equal(t('Body · Humanoit Editor'),'Body · Humanoit 编辑器')
  assert.equal(t('Save project (⌘S)'),'保存项目 (⌘S)')
  assert.equal(t('Open {name}',{name:'Body'}),'Open Body')
  setLanguage('en')
  assert.equal(t('Settings'),'Settings')
  assert.equal(zh('Body'),'身体')
  setLanguage('invalid')
  assert.equal(language(),'zh-CN')
  assert.deepEqual(Object.keys(languages),['zh-CN','en'])
})

test('blocked local storage does not prevent a session switch',()=>{
  const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  try{
    Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw Error('blocked')}})
    setLanguage('en')
    assert.equal(t('Save'),'Save')
    setLanguage('zh-CN')
    assert.equal(t('Save'),'保存')
  }finally{
    if(previous)Object.defineProperty(globalThis,'localStorage',previous)
    else delete globalThis.localStorage
  }
})

test('iris and clothing tools keep distinct meanings for the same English label',()=>{
  assert.equal(zh('New pattern','character'),'新纹理')
  assert.equal(zh('New pattern'),'新建纸样')
  assert.equal(zh('Weight','character'),'权重')
  assert.equal(zh('Body weight'),'体重')
})
