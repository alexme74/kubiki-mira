// [sky, horizon, far, near, water/valley, turf, soil, canopy]
export const biomes=[
 ['#4cbafa','#ddf8ff','#84c9c4','#3fac88','#62cee5','#9ed451','#b57943','#53b432'],
 ['#568ad8','#f3faff','#b5d9f7','#7fb7d9','#91dcf0','#eaf8ff','#81aed6','#368da1'],
 ['#868adc','#ffcf94','#bc96ac','#777897','#989bb8','#aab4c8','#70788c','#347863'],
 ['#27b3f6','#c4fcff','#7ac6b7','#409689','#25b3e4','#91d353','#bb834e','#4db143'],
 ['#ffac45','#fff3b7','#f3ae66','#da7748','#ffbf65','#ffd97c','#de8c43','#52b75b'],
 ['#0ba9da','#efffb9','#60c5a0','#158775','#36bcaf','#76c637','#a96438','#199b53'],
 ['#57e5fb','#1286d7','#1767ac','#145594','#175895','#f1ca8d','#bc8e79','#ef6767']
]
export const noise=(x,y)=>{const v=Math.sin(x*731.2+y*462.7+1.524)*19567.5;return v-Math.floor(v)}

// Render the distant landscape once per resize. Foreground is fully rotatable.
export function background(w,h,b){
  const [sky,horizon,far,near,water,, ,foliage]=biomes[b]
  const canvas=document.createElement('canvas')
  canvas.width=w;canvas.height=h
  const c=canvas.getContext('2d')
  const box=(x,y,sx,sy,col)=>{c.fillStyle=col;c.fillRect(Math.floor(x),Math.floor(y),Math.ceil(sx)+1,Math.ceil(sy)+1)}
  const grad=c.createLinearGradient(0,0,0,h*.63)
  grad.addColorStop(0,sky);grad.addColorStop(.81,horizon);grad.addColorStop(1,far)
  box(0,0,w,h,grad)
  const unit=Math.max(6,Math.floor(h/78))
  if(b!==6){
    for(let i=0;i<9;i++){
      const x=(i+noise(i,2)*.6)*w/9-3*unit,y=h*(.08+.21*noise(i,11)),k=unit*(.74+noise(i,8))
      box(x,y,k*8,1.6*k,'#ffffffab')
      box(x+k*2,y-k*1.7,k*3,1.8*k,'#ffffffc4')
      box(x+k*5,y-k*.7,k*1.6,k*.8,'#ffffffbf')
      box(x,y+k,k*8,k*.7,'#bcd8f65e')
    }
  }else{
    for(let i=0;i<8;i++){
      c.fillStyle='#aaffff24';c.beginPath()
      c.moveTo(w*.19*i,0);c.lineTo(w*(.19*i+.08),0)
      c.lineTo(w*(.19*i-.2),h*.55);c.closePath();c.fill()
    }
  }
  for(let layer=0;layer<2;layer++){
    const color=layer?near:far
    for(let j=0;j<w/unit+1;j++){
      const m=j+layer*37,high=(b===2?1.5:1)
      const peak=high*(.49+.22*Math.sin(m*.14)+.24*Math.cos(m*.085)+noise(m,3)*.17)
      let y=Math.round(h*(.47+.041*layer-.2*peak)/unit)*unit
      box(j*unit,y,unit,h*.63-y,color)
      if((b===1||b===2)&&peak>.7)box(j*unit,y,unit,unit*(1+Math.floor((peak-.7)*8)),'#fff8')
      if(layer&&b!==4&&b!==6&&noise(j,8)>.49)box(j*unit,y-2*unit,unit,2*unit,color)
    }
  }
  let mist=c.createLinearGradient(0,h*.34,0,h*.55)
  mist.addColorStop(0,'#ffffff00');mist.addColorStop(1,b===6?'#32afff42':'#ffffff61')
  box(0,h*.34,w,h*.23,mist)
  const sea=c.createLinearGradient(0,h*.53,0,h)
  sea.addColorStop(0,b===6?near:horizon);sea.addColorStop(.3,water);sea.addColorStop(1,water)
  box(0,h*.53,w,h*.5,sea)
  for(let i=0;i<130;i++){
    const y=noise(i,9)
    box(w*noise(i,4),h*(.54+.46*y),unit*(1+noise(i,12)*6),unit*.4,'#ffffff4d')
  }
  for(let i=0;i<20;i++){
    const k=unit*(1+noise(i,73)*2),x=(i%2?w:0)+(i%2?-1:1)*w*noise(i,13)*.116,y=h*(.67+.38*noise(i,25))
    if(b===6){
      c.strokeStyle='#b3f4ff99';c.lineWidth=2;c.beginPath();c.arc(x,y*.89,k*.65,0,Math.PI*2);c.stroke()
    }else if(b!==3){
      box(x-3*k,y+2*k,7*k,h,near)
      box(x-3*k,y+2*k,7*k,k,far)
      if(b!==2&&b!==4){
        box(x,y,.9*k,2*k,'#715e47')
        box(x-k,y-1.3*k,3*k,2*k,foliage)
        box(x-.5*k,y-2.2*k,2*k,k,b===1?'#f0feff':foliage)
      }
    }
  }
  if(b===6){
    for(let i=0;i<6;i++){
      const k=Math.max(2,unit*(.38+.27*noise(i,3))), x=w*(i%2?.82:.11), y=h*(.18+.19*(i>>1))
      c.save();c.translate(x,y);c.scale(i%2?-1:1,1)
      const orange=i<4?'#ff9347':'#ffc84c'
      box(-k*4,-k,7*k,3*k,orange);box(-k*3,-k*2,5*k,5*k,orange)
      box(-k*6,-k,k*2,3*k,orange);box(-k*2,-k*2,k,5*k,'white')
      box(k,-k*2,k,5*k,'#fffbe7');box(k*2,-k,k,k,'#21395d')
      c.restore()
    }
  }
  return canvas
}

// Groups of small cuboids on the outer rim. All coordinates use the same units as player blocks.
export function scenery(b){
  const groups=[]
  const [, , , , , , ,leaf]=biomes[b]
  function plant(x,y,kind,seed){
    const pieces=[]
    const piece=(dx,dy,z,w,d,h,c)=>pieces.push([x+dx-w/2,y+dy-d/2,z,w,d,h,c])
    const trunk='#99562f',white='#fffaff',dark='#292443'
    const bloom=['#ff6195','#ffcd37','#fffafe','#ff7252'][seed%4]
    if(kind==='flower'){
      piece(0,0,0,.09,.09,.45,'#388e35')
      piece(.1,0,.17,.3,.12,.08,'#6ab42f')
      piece(0,0,.4,.36,.36,.18,bloom)
      piece(0,0,.58,.15,.15,.07,'#ffba31')
    }else if(kind==='rock'){
      piece(0,0,0,.9,.85,.62,'#96a1ad')
      piece(.27,.36,0,.6,.55,.4,'#7d8f97')
    }else if(kind==='mushroom'){
      piece(0,0,0,.36,.36,.54,'#fff2cf')
      piece(0,0,.52,.98,.98,.3,'#f64928');piece(0,0,.81,.68,.68,.21,'#fd5b2c')
      piece(.08,-.04,1,.18,.18,.04,white);piece(-.36,.13,.8,.16,.18,.05,white)
    }else if(kind==='snowman'){
      piece(0,0,0,1.15,1.15,1.16,white)
      piece(0,0,1.16,1,1,.2,'#e63345');piece(0,0,1.36,.94,.94,.91,white)
      piece(0,.55,1.69,.15,.53,.15,'#fa8532')
      for(let s of [-1,1])piece(s*.23,.48,1.96,.105,.06,.11,dark)
      piece(0,0,2.27,1.22,1.22,.12,dark);piece(0,0,2.39,.75,.75,.55,dark)
    }else if(kind==='cactus'){
      piece(0,0,0,.7,.73,2.86,leaf)
      for(let s of [-1,1]){
        const h=s>0?.86:1.42
        piece(s*.5,0,h,.9,.4,.4,leaf)
        piece(s*.78,0,h+.37,.38,.4,.67,leaf)
      }
      piece(0,0,2.86,.48,.48,.25,bloom)
    }else if(kind==='coral'){
      const shade=['#ff647e','#ffc14a','#a77aff','#40d7a6'][seed%4]
      for(let i=-1;i<=1;i++){
        piece(i*.38,0,0,.27,.32,1+noise(i,seed)*1.1,shade)
        piece(i*.38,.25,.56,.27,.52,.27,shade)
        piece(i*.38,.45,.76,.25,.23,.51,shade)
      }
    }else if(kind==='pine'){
      piece(0,0,0,.5,.5,1.7,trunk)
      for(let i=0;i<4;i++){
        const width=2.6-i*.54
        piece(0,0,1+i*.79,width,width,.8,leaf)
        if(b===1||b===2)piece(0,0,1.58+i*.79,width+.04,width+.04,.3,white)
      }
    }else{
      const t=1.52+noise(x,y)
      piece(0,0,0,.56,.54,t+.3,trunk)
      piece(0,0,t,2.76,2.6,1.41,leaf)
      piece(-.12,-.04,t+1.4,1.84,1.93,.84,b===5?'#54c447':'#8cda35')
      piece(.82,.31,t+.54,1.56,1.51,1.03,b===5?'#20b86b':'#71c329')
      if(b===5)for(let i=-1;i<=1;i++)piece(i*.76,1.29,.56,.17,.14,t+.1,'#278543')
      else for(let i=-1;i<=1;i++)piece(i*.72,1.28,t+.3+noise(x,i)*.8,.29,.24,.32,'#ff5932')
    }
    groups.push({x,y,pieces,tall:!['flower','rock','mushroom'].includes(kind)})
  }
  const major=['tree','pine','pine','tree','cactus','tree','coral'][b]
  const small=['mushroom','rock','rock','flower','rock','flower','rock'][b]
  for(let i=0;i<4;i++)for(let j=0;j<16;j++){
    const a=j+.5,edge=i<2?-1:17,x=i%2?a:edge,y=i%2?edge:a,seed=i*16+j
    const r=noise(i,j)
    if(j===2||j===12||(j===8&&b===5))plant(x,y,b===1&&j===2?'snowman':major,seed)
    else if(j===6||j===15)plant(x,y,b===6?'coral':small,seed)
    else if(r>.49&&![1,3,11,13].includes(j)&&b!==4&&b!==6&&b!==1)plant(x,y,'flower',seed)
    else if(j===4&&b===4)plant(x,y,'cactus',seed)
  }
  return groups
}
