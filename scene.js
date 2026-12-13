import {shade,texture,materials} from './materials.js'
import {biomes,background,noise,scenery} from './land.js'

export const at=(x,y,z)=>x+y*16+z*256
export const inside=(x,y,z)=>x>=0&&x<16&&y>=0&&y<16&&z>=0&&z<16
export const clamp=(x,a,b)=>Math.min(Math.max(x,a),b)

// Orthographic projection. Every pickable quad is recorded in paint order,
// so clicking the last face at the cursor always targets the visible surface.
export function renderer(canvas,b,blocks){
  const c=canvas.getContext('2d',{alpha:false})
  const [, , , , ,turf,soil]=biomes[b],decor=scenery(b)
  const textures=materials.map((m,id)=>m&&[texture(id,false),texture(id,true)])
  const camera={angle:.57,tilt:.55,zoom:1,x:0,y:0}
  const cache=document.createElement('canvas'),p=cache.getContext('2d')
  let w,h,dpr,sky,scale,co,si,up,fall,cx,cy,faces=[],dirty=true,frame,hover,erasing=false
  const project=(x,y,z)=>[cx+((x-8)*co-(y-8)*si)*scale,cy+(((x-8)*si+(y-8)*co)*fall-z*up)*scale]
  function top(x,y,z,w=1,d=1){
    return [project(x,y,z),project(x+w,y,z),project(x+w,y+d,z),project(x,y+d,z)]
  }
  function path(ctx,q){
    ctx.beginPath();ctx.moveTo(...q[0])
    for(let i=1;i<q.length;i++)ctx.lineTo(...q[i])
    ctx.closePath()
  }
  function paint(q,col,line=col,stroke=1){
    path(p,q);p.fillStyle=col;p.fill()
    if(stroke){p.strokeStyle=line;p.lineWidth=stroke;p.stroke()}
  }
  function paintTexture(q,img,depth){
    const [[a,b],[d,e],,[f,g]]=q
    p.save()
    p.transform((d-a)/64,(e-b)/64,(f-a)/64,(g-b)/64,a,b)
    p.drawImage(img,-.48,-.48,64.96,64.96)
    if(depth){p.fillStyle='rgba(22,23,48,'+depth+')';p.fillRect(-.3,-.3,64.6,64.6)}
    p.restore()
  }
  function face(q,x,y,z,dx,dy,dz){faces.push({q,x,y,z,dx,dy,dz})}
  function block(x,y,z,w,d,h,col,id=0){
    const z1=z+h,dirX=si>0?1:-1,dirY=co>0?1:-1
    const sideX=x+(dirX>0?w:0),sideY=y+(dirY>0?d:0)
    const air=(x,y,z)=>!inside(x,y,z)||!blocks[at(x,y,z)]
    if(Math.abs(si)>.001&&(!id||air(x+dirX,y,z))){
      const q=[project(sideX,y,z1),project(sideX,y+d,z1),project(sideX,y+d,z),project(sideX,y,z)]
      if(id){paintTexture(q,textures[id][0],dirX>0?.27:.13);face(q,x,y,z,dirX,0,0)}
      else paint(q,shade(col,dirX>0?.73:.88))
    }
    if(Math.abs(co)>.001&&(!id||air(x,y+dirY,z))){
      const q=[project(x,sideY,z1),project(x+w,sideY,z1),project(x+w,sideY,z),project(x,sideY,z)]
      if(id){paintTexture(q,textures[id][0],dirY>0?.09:.24);face(q,x,y,z,0,dirY,0)}
      else paint(q,shade(col,dirY>0?.91:.76))
    }
    if(!id||air(x,y,z+1)){
      const q=top(x,y,z1,w,d)
      if(id){
        paintTexture(q,textures[id][1],0)
        paint(q,'#ffffff16','#ffffff50',.8);face(q,x,y,z,0,0,1)
      }else paint(q,shade(col,1.1))
    }
  }
  function environment(){
    // Stepped underside of a floating island, with layers of soil and grass.
    for(let l=0;l<3;l++){
      const inset=l===0?1:0
      for(let k=-2+inset;k<18-inset;k++){
        const left=-2+inset,right=17-inset
        const a=si>0?right:left,d=co>0?right:left
        const color=l===2?turf:soil, height=l===2?.33:l===1?1.55:1.2
        const z=[-3.08,-1.88,-.33][l]
        block(a,k,z,1,1,height,shadeHex(color,.88+noise(a,k)*.22))
        if(k!==a)block(k,d,z,1,1,height,shadeHex(color,.87+noise(k,d)*.25))
      }
    }
    paint(top(-2,-2,0,20,20),turf)
    for(let y=-2;y<18;y++)for(let x=-2;x<18;x++){
      const insideTile=inside(x,y,0),q=top(x,y,0)
      const lake=b===3&&!insideTile&&(y>15||x<0)
      const color=lake?'#47cce3':turf
      const value=.96+Math.floor(noise(x,y)*6)*.017
      paint(q,shade(color,value))
      if(noise(y,x)>.36)paint(top(x+.16,y+.56,0,lake?.65:.22,.12),noise(y,x)>.72?'#ffffff3d':'#28422417',null,0)
      if(!insideTile)continue
      const shadow=(x,y)=>inside(x,y,0)&&blocks[at(x,y,0)]
      if(shadow(x-1,y)||shadow(x,y-1))paint(q,'#15284533',null,0)
      if(shadow(x-1,y))paint(top(x,y,0,.22,1),'#1528452b',null,0)
      if(shadow(x,y-1))paint(top(x,y,0,1,.22),'#1528452b',null,0)
      paint(q,'#ffffff08',b===1?'#5987b557':'#24492335',.82)
      face(q,x,y,-1,0,0,1)
    }
    p.setLineDash([scale*.42,scale*.17])
    paint(top(0,0,0,16,16),'#ffffff00','#ffffffe0',1.9)
    p.setLineDash([])
  }
  function shadeHex(color,f){
    const n=parseInt(color.slice(1),16)
    return '#'+[n>>16,n>>8&255,n&255].map(k=>Math.min(255,Math.round(k*f)).toString(16).padStart(2,'0')).join('')
  }
  function draw(){
    dirty=false
    co=Math.cos(camera.angle);si=Math.sin(camera.angle)
    fall=Math.sin(camera.tilt);up=Math.cos(camera.tilt)
    const mobile=w<670
    const maxH=h-(mobile?202:166)
    scale=Math.min(w/(mobile?26:30),Math.max(8,maxH/17))*camera.zoom
    cx=w/2+camera.x;cy=h/2+(mobile?-18:0)+camera.y
    p.setTransform(dpr,0,0,dpr,0,0)
    p.drawImage(sky,0,0,w,h)
    p.lineJoin='round'
    faces=[]
    environment()
    const stacks=[]
    for(const group of decor){
      const depth=(group.x-8)*si+(group.y-8)*co
      const far=(group.x<0&&si>0)||(group.x>16&&si<0)||(group.y<0&&co>0)||(group.y>16&&co<0)
      stacks.push({...group,depth,far})
      const r=group.tall&&far?1.05:.48
      paint(top(group.x-r*.85,group.y-r*.85,0,r*1.8,r*1.8),'#21364d21',null,0); if(group.tall&&far)paint(top(group.x-.6,group.y-.35,0,1.85,1.65),'#20363322',null,0)
    }
    for(let y=0;y<16;y++)for(let x=0;x<16;x++){
      const pieces=[]
      for(let z=0;z<16;z++){
        const id=blocks[at(x,y,z)]
        if(id)pieces.push([x,y,z,1,1,1,null,id])
      }
      if(pieces.length)stacks.push({pieces,depth:(x-7.5)*si+(y-7.5)*co})
    }
    stacks.sort((a,b)=>a.depth-b.depth)
    for(const group of stacks){
      if(group.tall&&!group.far){
        const {x,y}=group
        const low=b===6?group.pieces[0][6]:b===4?'#64b751':b===1?'#e7f8ff':b===2?'#9dabb8':'#5aba31'
        block(x-.6,y-.6,0,1.2,1.2,.58,low)
        block(x-.4,y-.4,.58,.8,.8,.34,low)
      }else for(const args of group.pieces)block(...args)
    }
  }
  function pick(x,y){
    if(dirty)draw()
    for(let i=faces.length-1;i>=0;i--){
      const f=faces[i],q=f.q
      const u=q[1][0]-q[0][0],v=q[1][1]-q[0][1],a=q[3][0]-q[0][0],d=q[3][1]-q[0][1]
      const det=u*d-v*a,tx=x-q[0][0],ty=y-q[0][1]
      const l=(tx*d-ty*a)/det,r=(ty*u-tx*v)/det
      if(l>=0&&l<=1&&r>=0&&r<=1)return f
    }
  }
  function repaint(){
    frame=null
    if(dirty)draw()
    c.setTransform(1,0,0,1,0,0)
    c.drawImage(cache,0,0)
    if(!hover)return
    const f=pick(...hover)
    if(!f||erasing&&f.z<0)return
    c.setTransform(dpr,0,0,dpr,0,0)
    path(c,f.q);c.fillStyle=erasing?'#ff395599':'#fffdb15e';c.fill()
    c.lineWidth=2.5;c.strokeStyle=erasing?'#ff1740':'white';c.stroke()
  }
  function render(refresh=true){
    dirty=dirty||refresh
    if(!frame)frame=requestAnimationFrame(repaint)
  }
  function resize(){
    w=canvas.clientWidth;h=canvas.clientHeight
    dpr=Math.min(devicePixelRatio||1,2)
    canvas.width=cache.width=Math.round(w*dpr);canvas.height=cache.height=Math.round(h*dpr)
    sky=background(w,h,b)
    render()
  }
  function point(pos,erase){
    hover=pos;erasing=erase;render(false)
  }
  function reset(){
    Object.assign(camera,{angle:.57,tilt:.55,zoom:1,x:0,y:0})
    render()
  }
  function zoom(f,x=w/2,y=h/2){
    const val=clamp(camera.zoom*f,.45,3.8),ratio=val/camera.zoom
    camera.x=(camera.x+w/2-x)*ratio+x-w/2
    camera.y=(camera.y+h/2-y)*ratio+y-h/2
    camera.zoom=val
    render()
  }
  resize()
  return {render,resize,pick,point,reset,camera,zoom,destroy(){cancelAnimationFrame(frame)}}
}

