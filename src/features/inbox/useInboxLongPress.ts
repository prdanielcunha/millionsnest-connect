import {useEffect,useRef} from 'react';
import {INBOX_LONG_PRESS_MS,movedBeyondInboxPress} from './inboxGesturePolicy';
type PressEvent={pointerId:number;clientX:number;clientY:number;button:number;isPrimary:boolean;target:EventTarget|null};
type ClickEvent={preventDefault():void;stopPropagation():void};
function interactive(target:EventTarget|null){return target instanceof Element&&Boolean(target.closest('button,a,input,textarea,select,audio,video,[role="button"],[contenteditable="true"]'));}
export function useInboxLongPress(){
  const pending=useRef<{id:number;x:number;y:number;timer:ReturnType<typeof setTimeout>}|null>(null);
  const suppress=useRef<{key:string;until:number}|null>(null);
  const clear=()=>{if(pending.current){clearTimeout(pending.current.timer);pending.current=null;}};
  useEffect(()=>{const cancel=()=>clear();window.addEventListener('scroll',cancel,true);window.addEventListener('blur',cancel);return()=>{clear();window.removeEventListener('scroll',cancel,true);window.removeEventListener('blur',cancel);};},[]);
  return (key:string,open:()=>void,allowButton=false)=>({
    onPointerDown:(e:PressEvent)=>{
      clear();suppress.current=null;
      if(!e.isPrimary||e.button!==0||(!allowButton&&interactive(e.target)))return;
      const {pointerId,clientX,clientY}=e;
      pending.current={id:pointerId,x:clientX,y:clientY,timer:setTimeout(()=>{pending.current=null;suppress.current={key,until:Date.now()+1200};open();},INBOX_LONG_PRESS_MS)};
    },
    onPointerMove:(e:PressEvent)=>{const p=pending.current;if(p&&p.id===e.pointerId&&movedBeyondInboxPress(e.clientX,e.clientY,p.x,p.y))clear();},
    onPointerUp:clear,onPointerCancel:clear,onPointerLeave:clear,
    onContextMenu:(e:{target:EventTarget|null;preventDefault():void;stopPropagation():void})=>{
      if(!allowButton&&interactive(e.target))return;
      e.preventDefault();e.stopPropagation();clear();suppress.current={key,until:Date.now()+1200};open();
    },
    onClickCapture:(e:ClickEvent)=>{if(suppress.current?.key===key&&Date.now()<suppress.current.until){e.preventDefault();e.stopPropagation();suppress.current=null;}},
  });
}
