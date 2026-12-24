import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {isEditableTarget,isSpaceKey,isEditableSpaceEvent,installEditableSpaceGuard} from '../public/owner/input-behavior.mjs';

const html=readFileSync('public/owner/index.html','utf8');
const dashboard=readFileSync('public/owner/dashboard.js','utf8');
const photos=readFileSync('public/owner/photos.js','utf8');

test('owner editable-target detection covers input, textarea, select and contenteditable',()=>{
 assert.equal(isEditableTarget({tagName:'input'}),true);
 assert.equal(isEditableTarget({tagName:'TEXTAREA'}),true);
 assert.equal(isEditableTarget({tagName:'select'}),true);
 assert.equal(isEditableTarget({tagName:'div',isContentEditable:true}),true);
 assert.equal(isEditableTarget({tagName:'button'}),false);
 assert.equal(isEditableTarget(null),false);
});

test('space key and beforeinput events are protected inside editable controls',()=>{
 const input={tagName:'INPUT'},textarea={tagName:'TEXTAREA'},button={tagName:'BUTTON'};
 for(const event of [{key:' ',target:input},{code:'Space',target:textarea},{keyCode:32,target:input},{which:32,target:input}]){
  assert.equal(isSpaceKey(event),true);
  assert.equal(isEditableSpaceEvent(event),true);
 }
 assert.equal(isEditableSpaceEvent({key:' ',target:button}),false);
 assert.equal(isSpaceKey({key:'Enter'}),false);
});

test('space guard stops shortcut propagation without cancelling browser text insertion',()=>{
 const listeners=new Map();
 const root={addEventListener(type,fn,capture){listeners.set(type,{fn,capture});},removeEventListener(type,fn,capture){assert.equal(listeners.get(type)?.fn,fn);assert.equal(capture,true);listeners.delete(type);}};
 const cleanup=installEditableSpaceGuard(root);
 let stopped=0;
 const event={target:{tagName:'INPUT'},key:' ',stopImmediatePropagation(){stopped++;}};
 listeners.get('keydown').fn(event);
 assert.equal(stopped,1);
 listeners.get('beforeinput').fn({target:{tagName:'TEXTAREA'},inputType:'insertText',data:' ',stopImmediatePropagation(){stopped++;}});
 assert.equal(stopped,2);
 listeners.get('beforeinput').fn({target:{tagName:'TEXTAREA'},inputType:'insertText',data:'x',stopImmediatePropagation(){stopped++;}});
 assert.equal(stopped,2);
 cleanup();
 assert.equal(listeners.size,0);
});

test('Photos text fields preserve spaces and portal wiring does not trim on live input',()=>{
 for(const id of ['photo-search','work-post-title','work-post-caption','work-post-make','work-post-model'])assert.match(html,new RegExp(`id="${id}"`),`missing ${id}`);
 for(const id of ['search-jobs','customer-name','customer-notes','edit-name','job-notes','parts-notes','quote-notes','communication-text'])assert.match(html,new RegExp(`id="${id}"`),`missing owner portal field ${id}`);
 assert.match(dashboard,/installEditableSpaceGuard\(document\)/);
 assert.match(dashboard,/isEditableTarget\(event\?\.target\)/);
 assert.doesNotMatch(photos,/photo-search'\)\.value\.trim\(\)/);
 assert.doesNotMatch(dashboard,/search-jobs'\)\.value\.trim\(\)/);
 // The Photos form still prevents submit's default navigation; it must not
 // prevent the space key while a user is typing in an editable control.
 assert.doesNotMatch(photos,/keydown[\s\S]{0,240}preventDefault|beforeinput[\s\S]{0,240}preventDefault|keypress[\s\S]{0,240}preventDefault/);
 assert.doesNotMatch(dashboard,/keydown[\s\S]{0,240}preventDefault|beforeinput[\s\S]{0,240}preventDefault|keypress[\s\S]{0,240}preventDefault/);
});
