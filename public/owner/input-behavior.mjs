const EDITABLE_TAGS=new Set(['INPUT','TEXTAREA','SELECT']);

export function isEditableTarget(target){
 if(!target)return false;
 const tag=String(target.tagName||'').toUpperCase();
 return EDITABLE_TAGS.has(tag)||target.isContentEditable===true||Boolean(target.closest?.('[contenteditable="true"]'));
}

export function isSpaceKey(event){
 return event?.key===' '||event?.code==='Space'||event?.keyCode===32||event?.which===32;
}

export function isEditableSpaceEvent(event){
 return isEditableTarget(event?.target)&&isSpaceKey(event);
}

// Owner-wide keyboard shortcuts must never consume a space intended for an
// editable control. Capture-phase propagation stops a later document shortcut
// from calling preventDefault; the browser's default text insertion remains.
export function installEditableSpaceGuard(root=document){
 const keydown=event=>{if(isEditableSpaceEvent(event))event.stopImmediatePropagation();};
 const beforeinput=event=>{
  if(isEditableTarget(event?.target)&&event?.inputType==='insertText'&&event?.data===' ')event.stopImmediatePropagation();
 };
 root.addEventListener('keydown',keydown,true);
 root.addEventListener('beforeinput',beforeinput,true);
 return ()=>{
  root.removeEventListener('keydown',keydown,true);
  root.removeEventListener('beforeinput',beforeinput,true);
 };
}
