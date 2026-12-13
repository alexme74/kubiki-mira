// The numeric IDs are part of the save format. 0 is empty.
export const materials=[
  null,
  ['Дуб','#efa85d','plank'],['Бревно','#9d592e','log'],['Берёза','#ffe5aa','plank'],
  ['Кирпич','#e76842','brick'],['Камень','#98a9bd','brick'],['Штукатурка','#fff9e8'],
  ['Черепица','#de3e42','tile'],['Синяя крыша','#4273db','tile'],['Окно','#84e5f5','window'],
  ['Дверь','#b2773e','door'],['Фонарь','#ffce56','lamp'],['Розовый блок','#fc91bc'],
  ['Сиреневый блок','#a180ef'],['Листва','#74c941','leaf'],['Трава','#99cf44','grass']
]
const colors=new Map()
export function shade(color,f){
  const key=color+f
  if(colors.has(key))return colors.get(key)
  const n=parseInt(color.slice(1),16)
  const rgb=[n>>16,(n>>8)&255,n&255].map(c=>Math.round(Math.min(255,c*f)))
  const result='rgb('+rgb.join(',')+')'
  colors.set(key,result)
  return result
}
export function sample(id){
  const [_,base,type]=materials[id]
  const top=type==='grass'?base:shade(base,1.16)
  const side=type==='grass'?'#ac6c33':base
  let pattern=''
  if(type==='plank'||type==='brick'||type==='tile'){
    pattern='<path d="M4 19l20 10 20-10M4 26l20 10 20-10" stroke="#0003" stroke-width="1.5"/>'
    if(type==='brick')pattern+='<path d="M12 17v6m6 3v7m-6-3v7m24-20v6m-6 3v7m6-3v7" stroke="#0003" stroke-width="2"/>'
  }
  if(type==='log')pattern='<path d="M15 12l9-4 9 4-9 4z" fill="none" stroke="#66320f" stroke-width="2"/><path d="M10 16v19m8-14v18m12-18v18m8-23v18" stroke="#532810" stroke-width="2"/>'
  if(type==='leaf')pattern='<path fill="#46852d" d="M7 18l7 3v6l-7-3zm7 12 6 3v5l-6-3zm16-6 6-3v5l-6 3z"/>'
  if(type==='grass')pattern='<path d="M4 12l20 10 20-10v7L24 29 4 19Z" fill="#77b731"/>'
  if(['door','lamp','window'].includes(type)){
    const lines=type==='window'?'<path d="M14 18v19M5 23l18 9" stroke="#fbffff" stroke-width="2"/>':
      type==='door'?'<circle cx="18" cy="31" r="2.2" fill="#ffe565"/>':'<path d="M10 23l8 4v7l-8-4Z" fill="#fff6b7"/>'
    pattern='<path d="M5 14l18 9v17L5 31Z" stroke="'+(type==='window'?'white':'#794929')+'" stroke-width="3" fill="none"/>'+lines
  }
  return '<svg fill="none" viewBox="0 0 48 48" aria-hidden="true"><path d="M4 12 24 2 44 12 24 22Z" fill="'+top+'"/><path d="M4 12 24 22V43L4 33Z" fill="'+side+'"/><path d="M24 22 44 12V33L24 43Z" fill="'+shade(side,.74)+'"/>'+pattern+'<path d="M4 12 24 22 44 12" fill="none" stroke="#ffffff70" stroke-width="1.6"/></svg>'
}
export function texture(id,top){
  const tile=document.createElement('canvas')
  tile.width=tile.height=64
  const ctx=tile.getContext('2d')
  const [_,base,pattern]=materials[id]
  function rect(color,x=0,y=0,w=64,h=64){
    ctx.fillStyle=color;ctx.fillRect(x,y,w,h)
  }
  rect(base)
  const dark='#59311e50',light='#ffffff40'
  if(pattern==='plank'||pattern==='tile'||pattern==='brick'){
    for(let i=0;i<4;i++){
      const z=(i%2===0?16:48)
      rect(i%2===0?'#ffffff0e':'#4315000b',0,16*i,64,16)
      rect(dark,0,16*i,64,2)
      rect(light,0,16*i+2,64,1.5)
      if(pattern!=='plank')rect(dark,z,16*i,2,16)
      if(pattern==='plank'){
        rect('#54260024',z-6,16*i+11,20,2)
        rect('#fffbd92b',54-z,16*i+6,11,2)
      }
    }
  }else if(pattern==='log'){
    if(top){
      for(let i=0;i<5;i++)rect(i%2?'#ffcb7e':'#b1703b',i*6,i*6,64-i*12,64-i*12)
    }else for(let i=0;i<6;i++){
      rect(dark,i*11,0,3,64);rect(light,3+i*11,0,1,64)
      rect(dark,6+i*11,i*9,3,14)
    }
  }else if(pattern==='window'){
    rect('#a2f5ff',4,5,56,56)
    rect('#68c7eb',6,6,52,48)
    for(let i=-3;i<10;i++)rect('#d4f8ff',9+i*4,41-i*4,13,5)
    rect('#fff8db',0,0,64,6);rect('#fff8db',0,58,64,6)
    rect('#fff8db',0,0,6,64);rect('#fff8db',58,0,6,64)
    rect('#fff8db',29,4,6,56);rect('#fff8db',4,29,56,6)
  }else if(pattern==='door'){
    rect('#7b4229');rect('#ca8241',6,5,52,59)
    rect('#99492b',12,10,40,22);rect('#9ae8e6',15,13,34,16)
    rect('#804425',12,40,40,20);rect('#ae602c',15,43,34,14)
    rect('#ffdf35',44,32,9,9)
  }else if(pattern==='lamp'){
    rect('#8e4d2a');rect('#ffab32',6,6,52,52);rect('#ffe669',11,11,42,42);rect('#fff9bc',20,20,24,24)
    for(let x of [5,52])for(let y of [5,52])rect('#583a22',x,y,7,7)
  }else if(pattern==='leaf'||pattern==='grass'){
    if(pattern==='grass'&&!top)rect('#b37642',0,15,64,50)
    for(let i=0;i<21;i++)rect(i%2?'#fff5af44':'#123b202f',(i*43)%63,(i*19)%61,11,8)
  }
  rect('#20183822',0,61,64,3);rect('#20183822',61,0,3,64)
  rect('#ffffff4d',0,0,64,2);rect('#ffffff33',0,0,2,64)
  return tile
}

