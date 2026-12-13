import {sample,materials} from './materials.js'
import {at,inside,clamp,renderer} from './scene.js'
const $=s=>document.querySelector(s)
function cottage(){
  const home=new Uint8Array(4096)
  const put=(x,y,z,i)=>{home[at(x,y,z)]=i}
  for(let x=4;x<11;x++)for(let y=5;y<11;y++){
    const side=x===4||x===10,end=y===5||y===10
    if(!side&&!end){put(x,y,0,3);continue}
    for(let z=0;z<4;z++){
      let material=side&&end?2:z===0?5:1
      if((z===1||z===2)&&((end&&(x===5||x===9))||(side&&(y===7||y===8))))material=9
      if(y===10&&x===7&&z<3)material=z===0?1:z===1?10:11
      put(x,y,z,material)
    }
  }
  for(let x=3;x<=11;x++)for(let y=4;y<=11;y++){
    const roof=3+Math.min(x-3,11-x)
    if(y===5||y===10)for(let z=4;z<roof;z++)put(x,y,z,z===5&&x===7?11:3)
    put(x,y,roof,7)
  }
  for(let z=4;z<=7;z++)put(9,6,z,4)
  for(let x=6;x<=8;x++)put(x,11,0,1)
  for(let x of [4,5,9,10])put(x,11,0,14)
  return home
}
export function build(b,layout,{sound,tip,info,change,available}){
  const canvas=$('#scene'),palette=$('#blocks')
  const blocks=new Uint8Array(4096)
  if(layout)for(let i=0;i<layout.length;i++)blocks[i]=parseInt(layout[i],16)
  const scene=renderer(canvas,b,blocks)
  const undo=[],redo=[],pointers=new Map()
  const controller=new AbortController(),signal=controller.signal
  const on=(target,name,fn,options)=>target.addEventListener(name,fn,{signal,...options})
  const camera=scene.camera
  let selected=1,dragged=false,origin
  function refresh(){
    $('#undo').disabled=!undo.length
    $('#redo').disabled=!redo.length
    scene.render()
  }
  function apply(data){
    if(!available())return
    undo.push(blocks.slice());if(undo.length>120)undo.shift()
    redo.length=0
    if(typeof data==='function')data()
    else blocks.set(data)
    refresh();change()
  }
  function history(from,to){
    if(!from.length||!available())return
    to.push(blocks.slice());blocks.set(from.pop())
    refresh();change();sound(340)
  }
  function edit(x,y,right){
    if(!available())return
    const hit=scene.pick(x,y)
    if(!hit)return tip('Строй внутри белой линии')
    let {x:a,y:d,z,dx,dy,dz}=hit
    const remove=right||selected===0
    if(remove&&z===-1)return tip('Выбери кубик, который нужно убрать')
    if(!remove){a+=dx;d+=dy;z+=dz}
    if(!inside(a,d,z))return tip(z>15?'Выше 16 кубиков строить нельзя':'Строй внутри белой линии')
    const index=at(a,d,z)
    if(!remove&&blocks[index])return
    $('#tip').hidden=true
    apply(()=>{blocks[index]=remove?0:selected})
    sound(remove?187:300+z*24,.13)
  }
  function select(i,notify=true){
    selected=i
    for(const btn of palette.children)btn.setAttribute('aria-pressed',Number(btn.dataset.id)===selected)
    $('#erase').setAttribute('aria-pressed',i===0)
    scene.point(null,!i)
    if(notify){sound(460);tip(i?materials[i][0]:'Ластик',1200)}
  }
  palette.replaceChildren()
  materials.slice(1).forEach(([name],i)=>{
    const btn=document.createElement('button')
    btn.dataset.id=i+1
    btn.title=name;btn.setAttribute('aria-label',name)
    btn.innerHTML=sample(i+1)
    btn.onclick=()=>select(i+1)
    palette.append(btn)
  })
  select(1,false)
  $('#erase').onclick=()=>select(0)
  $('#undo').onclick=()=>history(undo,redo)
  $('#redo').onclick=()=>history(redo,undo)
  $('#house').onclick=()=>{
    if(blocks.some(Boolean))return info('Пример дома','<p>Для примера нужен пустой участок. Твоя постройка останется на месте. Можно создать ещё один мир для тренировки.</p>')
    info('Построить домик?','<p>На участке появится деревянный дом с окнами, трубой и красной крышей. Его можно перестроить или убрать кнопкой отмены.</p>','Построить',()=>{
      apply(cottage());scene.reset();sound(670)
    })
  }
  $('#zoomIn').onclick=()=>scene.zoom(1.22)
  $('#zoomOut').onclick=()=>scene.zoom(1/1.22)
  $('#center').onclick=scene.reset
  on(window,'resize',scene.resize)
  on(canvas,'contextmenu',e=>e.preventDefault())
  on(canvas,'wheel',e=>{
    e.preventDefault();scene.zoom(Math.exp(-clamp(e.deltaY,-200,200)*.0016),e.clientX,e.clientY)
  },{passive:false})
  on(canvas,'pointerdown',e=>{
    canvas.setPointerCapture(e.pointerId)
    const pos=[e.clientX,e.clientY]
    pointers.set(e.pointerId,pos)
    if(pointers.size===1){dragged=false;origin=pos}
    else dragged=true
    scene.point(null,!selected)
  })
  const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
  on(canvas,'pointermove',e=>{
    const pos=[e.clientX,e.clientY],prev=pointers.get(e.pointerId)
    if(!prev){
      if(e.pointerType==='mouse')scene.point(pos,!selected)
      return
    }
    if(!dragged&&distance(pos,origin)<5)return
    dragged=true
    const dx=pos[0]-prev[0],dy=pos[1]-prev[1]
    if(pointers.size===2){
      const other=[...pointers.values()].find(p=>p!==prev)
      const oldD=distance(prev,other)
      if(oldD>10)scene.zoom(distance(pos,other)/oldD,(prev[0]+other[0])/2,(prev[1]+other[1])/2)
      camera.x+=dx/2;camera.y+=dy/2
    }else if(e.shiftKey||e.buttons===4||e.buttons===2){
      camera.x+=dx;camera.y+=dy
    }else{
      camera.angle-=dx*.009;camera.tilt=clamp(camera.tilt+dy*.006,.21,1.47)
    }
    pointers.set(e.pointerId,pos)
    scene.render()
  })
  on(canvas,'pointerup',e=>{
    if(!pointers.has(e.pointerId))return
    pointers.delete(e.pointerId)
    if(!dragged&&distance(origin,[e.clientX,e.clientY])<6)edit(e.clientX,e.clientY,e.button===2)
  })
  on(canvas,'pointerleave',()=>scene.point(null,!selected))
  on(canvas,'pointercancel',e=>{pointers.delete(e.pointerId);dragged=true})
  on(window,'keydown',e=>{
    if($('dialog[open]'))return
    if(e.ctrlKey||e.metaKey){
      if(e.code==='KeyZ'||e.code==='KeyY'){
        e.preventDefault()
        if(e.shiftKey||e.code==='KeyY')history(redo,undo)
        else history(undo,redo)
      }
      return
    }
    if(/^[0-9]$/.test(e.key))select(Number(e.key))
    if(e.code==='KeyE')select(0)
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){camera.angle+=e.key==='ArrowLeft'?-.14:.14;scene.render()}
    if(e.key==='ArrowUp'||e.key==='ArrowDown'){camera.tilt=clamp(camera.tilt+(e.key==='ArrowUp'?.1:-.1),.21,1.47);scene.render()}
  })
  refresh()
  return {
    serialize:()=>Array.from(blocks,v=>v.toString(16)).join('').toUpperCase(),
    destroy(){
      controller.abort();scene.destroy();palette.replaceChildren()
      for(const selector of ['#erase','#undo','#redo','#house','#zoomIn','#zoomOut','#center'])$(selector).onclick=null
    }
  }
}

