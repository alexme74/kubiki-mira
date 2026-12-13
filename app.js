const $=s=>document.querySelector(s)
const all=s=>document.querySelectorAll(s)
const apiURL = location.hostname === 'alexme74.github.io' ? 'https://bbaph3sn1ho81am2jdl1.containers.yandexcloud.net/api/worlds' : '/api/worlds'
const icons={
  globe:'<circle cx="12" cy="12" r="9.5"/><ellipse cx="12" cy="12" rx="4" ry="9.5"/><path d="M3 12h18"/>',
  sound:'<path d="M3 9v6h4l5 4V5L7 9z" fill="currentColor"/><path d="M16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  mute:'<path d="M3 9v6h4l5 4V5L7 9z" fill="currentColor"/><path d="m16 10 5 5m0-5-5 5"/>',
  help:'<path d="M7 8a5.1 4.6 0 1 1 8 3.7C13 13 12 13 12 15m0 4.6v.3"/>',
  lock:'<rect x="4" y="10" width="16" height="12" rx="3"/><path d="M7.5 10V7a4.5 4.5 0 0 1 9 0v3M12 15v2"/>',
  pencil:'<path d="m3 21 1-6L16 3a3.54 3.54 0 1 1 5 5L9 20zM13.5 5.5l5 5"/>',
  dice:'<g transform="rotate(12 12 12)"><rect x="3" y="3" width="18" height="18" rx="4"/><path d="M8 8h.1m8 0h.1M12 12h.1M8 16h.1m8 0h.1" stroke-width="3.3"/></g>',
  eye:'<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  hide:'<path d="M3 3l18 18M10 5c7-1 12 7 12 7l-3 4M5 8l-3 4s4 7 10 7l3-.5"/>',
  plus:'<path d="M12 4v16M4 12h16"/>',minus:'<path d="M4 12h16"/>',
  close:'<path d="m5 5 14 14M5 19 19 5"/>',check:'<path d="m4.5 12 5 5 10-11"/>',
  search:'<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>',
  exit:'<path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M9 7l-5 5 5 5M4 12h11"/>',
  undo:'<path d="M4 10h10a6 6 0 0 1 0 12h-3M9 4l-6 6 6 6" transform="translate(0 -1)"/>',
  redo:'<path d="M20 10H10a6 6 0 0 0 0 12h3M15 4l6 6-6 6" transform="translate(0 -1)"/>',
  house:'<path d="m2 11 10-8 10 8M5 9v11h5v-6h4v6h5V9"/>',
  play:'<path d="m6 3 14 9-14 9Z" fill="currentColor"/>',
  center:'<path d="M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5"/><circle cx="12" cy="12" r="3"/>',
  erase:'<path d="M4 17a2 2 0 0 1 0-3L14 4a2 2 0 0 1 3 0l4 4a2 2 0 0 1 0 3L11 21H8ZM8 10l7 7m-4 4h10"/>'
}
function icon(name){return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">'+icons[name]+'</svg>'}
all('[data-icon]').forEach(el=>el.insertAdjacentHTML('afterbegin',icon(el.dataset.icon)))

const names=['Лесной','Зимний','Горный','Озёрный','Пустыня','Джунгли','Подводный']
let biome=0, audio, muted=false, active=null, choice, joining=false, actionOK, searchTimer, searchSeq=0
try{muted=localStorage.getItem('kubiki-mute')==='yes'}catch{}
function sound(hz=480,length=.1){
  if(muted)return
  try{
    audio??=new AudioContext()
    if(audio.state==='suspended')audio.resume()
    const osc=audio.createOscillator(), g=audio.createGain(), t=audio.currentTime
    osc.type='sine'
    osc.frequency.setValueAtTime(hz,t)
    osc.frequency.exponentialRampToValueAtTime(hz*1.38,t+length)
    g.gain.setValueAtTime(.085,t)
    g.gain.exponentialRampToValueAtTime(.001,t+length)
    osc.connect(g).connect(audio.destination)
    osc.start();osc.stop(t+length)
  }catch{}
}
function syncSound(){
  all('.sound').forEach(button=>{
    button.innerHTML=icon(muted?'mute':'sound')
    button.setAttribute('aria-label',muted?'Включить звук':'Выключить звук')
  })
}
syncSound()
all('.sound').forEach(b=>b.onclick=()=>{
  muted=!muted
  try{localStorage.setItem('kubiki-mute',muted?'yes':'no')}catch{}
  syncSound();sound()
})
function art(i){return '<span class="art" style="--x:'+(-(i%4+.5)*25)+'%;--y:'+(i>3?-75:-25)+'%"></span>'}
names.forEach((name,i)=>{
  const button=document.createElement('button')
  button.className='biome'
  button.innerHTML=art(i)+'<span class="name">'+name+'</span><span class="check">'+icon('check')+'</span>'
  button.setAttribute('aria-pressed',i===0)
  button.onclick=()=>{
    biome=i
    all('.biome').forEach((el,j)=>el.setAttribute('aria-pressed',i===j))
    sound(330*2**(i/12))
  }
  $('#biomes').append(button)
})
$('#random').onclick=()=>{
  const options=['Зелёная поляна','Снежный край','Вершина облаков','Тихая бухта','Золотые дюны','Остров лиан','Коралловый риф']
  $('#name').value=options[biome]+' '+Math.floor(100+Math.random()*900)
  sound(610)
}
function resetMask(button){
  button.previousElementSibling.type='password'
  button.innerHTML=icon('eye')
  button.setAttribute('aria-label','Показать пароль')
}
all('.reveal').forEach(button=>button.onclick=()=>{
  const input=button.previousElementSibling
  if(input.type==='text')return resetMask(button)
  input.type='text'
  button.innerHTML=icon('hide')
  button.setAttribute('aria-label','Скрыть пароль')
})
all('.close').forEach(b=>b.onclick=()=>b.closest('dialog').close())
function info(title,content,label='Понятно',onOK){
  actionOK=onOK
  $('#info h2').textContent=title
  $('#message').innerHTML=content
  $('#ok').textContent=label
  $('#info').showModal()
}
$('#ok').onclick=()=>{$('#info').close();actionOK?.()}
all('.help').forEach(b=>b.onclick=()=>info('Как играть',active?
  '<p><b>Строительство.</b> Выбери материал внизу. Нажми на участок или грань куба, чтобы поставить следующий куб. Ластик или правая кнопка мыши убирает блок.</p><p><b>Камера.</b> Веди пальцем или мышью, чтобы поворачивать и наклонять мир. Два пальца меняют масштаб и сдвигают вид. Мышью используй колёсико и Shift с перетаскиванием.</p><p><b>Домик слева</b> добавит пример на пустой участок. Стрелки отменяют и повторяют действия. Верхняя кнопка выхода сохранит постройку и освободит мир.</p>':
  '<p><b>Выбери пейзаж,</b> придумай название и отдельный игровой пароль от 6 символов. Запомни его, чтобы вернуться к постройке.</p><p><b>Все миры</b> видны в общем списке. Не указывай в названии личные данные. Тот, кому ты сообщишь пароль, сможет войти и менять постройку.</p><p><b>В мире одно место.</b> Выход освобождает его сразу. При потере связи мир станет свободным через минуту.</p>'))

async function api(data=null,params=''){
  const controller=new AbortController()
  const timer=setTimeout(()=>controller.abort(),24000)
  try{
    const r=await fetch(apiURL+params,{method:data?'POST':'GET',body:data?JSON.stringify(data):undefined,
      signal:controller.signal,credentials:'omit',cache:'no-store',keepalive:data?.action==='leave'})
    const value=await r.json()
    if(!r.ok)throw Object.assign(new Error(value.error||'Сервер недоступен'),{status:r.status})
    return value
  }catch(e){
    if(e.status)throw e
    throw Error('Нет связи с сервером. Проверь интернет и попробуй ещё раз.')
  }finally{clearTimeout(timer)}
}
function row(el,world,availability=true){
  el.className='row'
  el.innerHTML=art(world.biome)+'<span class="desc"><strong></strong><small>'+names[world.biome]+'</small></span>'
  el.querySelector('strong').textContent=world.name
  if(availability)el.insertAdjacentHTML('beforeend',world.busy?'<em class="busy">Занято</em>':'<em>Свободно</em>')
}
function showJoin(w){
  choice=w
  row($('#chosen'),w,false)
  $('#join .error').textContent=''
  $('#join').showModal()
  $('#join input').focus()
}
const list=$('#list')
async function refresh(offset=0,quiet=false){
  const seq=++searchSeq
  const q=$('#search').value.trim()
  if(!offset&&!quiet)list.innerHTML='<p>Ищем миры…</p>'
  try{
    const data=await api(null,'?q='+encodeURIComponent(q)+'&offset='+offset)
    if(seq!==searchSeq)return
    if(!offset)list.replaceChildren()
    list.querySelector('.more')?.remove()
    if(!data.worlds.length&&!offset)list.innerHTML=q?'<p>Мир с таким названием не найден</p>':'<p>Здесь появятся миры игроков.<br>Создай первый!</p>'
    for(const w of data.worlds){
      const b=document.createElement('button')
      row(b,w)
      b.disabled=!!w.busy
      b.onclick=()=>showJoin(w)
      list.append(b)
    }
    if(data.more)addMore('Показать ещё',()=>refresh(offset+30))
  }catch(e){
    if(seq!==searchSeq)return
    list.innerHTML='<p>Не удалось загрузить миры</p>'
    addMore('Повторить',()=>refresh())
  }
}
function addMore(label,fn){
  const button=document.createElement('button')
  button.textContent=label;button.className='more';button.onclick=fn;list.append(button)
}
$('#catalog').onclick=()=>{
  sound();$('#search').value=''
  $('#worlds').showModal()
  refresh()
}
$('#newWorld').onclick=()=>{$('#worlds').close();$('#name').focus()}
$('#search').oninput=()=>{clearTimeout(searchTimer);searchTimer=setTimeout(()=>refresh(),250)}
setInterval(()=>{if($('#worlds').open&&!$('#join').open&&list.childElementCount<=31&&!document.hidden)refresh(0,true)},12000)
$('#join').onclose=()=>{$('#join form').reset();resetMask($('#join .reveal'));if($('#worlds').open)refresh(0,true)}
let tipTimer
function tip(text,ms=2300){
  clearTimeout(tipTimer)
  $('#tip').textContent=text
  $('#tip').hidden=false
  tipTimer=setTimeout(()=>$('#tip').hidden=true,ms)
}
function status(text,warn=false){
  $('#status').classList.toggle('warn',warn)
  $('#status').textContent=text
}
function expired(s){
  if(active!==s)return
  finish(s)
  info('Сеанс завершён','<p>Войди в мир заново через «Все миры». Если прервалась связь, последние изменения могли не сохраниться.</p>','Все миры',()=>$('#catalog').click())
}
function available(s){
  return s===active&&!s.leaving&&Date.now()<s.deadline
}
function changed(s){
  if(!available(s))return
  s.rev++
  status('Сохраняем…')
  clearTimeout(s.timer)
  s.timer=setTimeout(()=>sync(s),460)
}
function packet(s,action){
  return {id:s.id,token:s.token,action,...(action==='tick'?{}:{rev:s.rev,layout:s.view.serialize()})}
}
async function sync(s){
  if(s!==active||s.sending||s.leaving)return
  s.sending=true
  const start=Date.now(), saving=s.saved!==s.rev
  s.last=start
  try{
    const r=await api(packet(s,saving?'save':'tick'))
    if(s!==active||s.leaving)return
    s.deadline=start+(r.ttl-2)*1000
    s.saved=r.rev
    status(s.saved===s.rev?'Сохранено':'Сохраняем…')
    s.retry=false
    if(s.saved!==s.rev)s.timer=setTimeout(()=>sync(s),180)
  }catch(e){
    if(s!==active||s.leaving)return
    if(e.status===410)return expired(s)
    status('Нет связи',true);s.retry=true
  }finally{s.sending=false}
}
function finish(s){
  clearInterval(s.pulse);clearTimeout(s.timer)
  s.view.destroy()
  active=null
  $('#game').hidden=true;$('#lobby').hidden=false
  $('#info').close()
  $('#tip').hidden=true
}
async function leave(){
  const s=active
  if(!s||s.leaving)return
  s.leaving=true;status('Выходим…')
  try{await api(packet(s,'leave'));finish(s);sound(320)}
  catch(e){
    if(e.status===410)return expired(s)
    s.leaving=false
    status('Ошибка связи',true)
    info('Не удалось выйти','<p>Изменения ещё не подтверждены сервером. Проверь интернет и повтори попытку.</p>','Попробовать ещё',leave)
  }
}
$('#exit').onclick=leave
function enter(data,build,start){
  all('dialog[open]').forEach(d=>d.close())
  $('#create').reset()
  all('.reveal').forEach(resetMask)
  $('#worldName').textContent=data.name
  $('#game').hidden=false;$('#lobby').hidden=true
  status('Сохранено')
  const s=active={id:data.id,token:data.token,rev:0,saved:0,last:start,deadline:start+(data.ttl-2)*1000}
  s.view=build(data.biome,data.layout,{sound,tip,info,available:()=>available(s),change:()=>changed(s)})
  s.pulse=setInterval(()=>{
    if(s.leaving)return
    if(Date.now()>=s.deadline) return expired(s)
    if(Date.now()-s.last>(s.retry?4000:18000))sync(s)
  },1000)
  tip('Нажми на площадку, чтобы поставить кубик. Веди в сторону, чтобы повернуть мир.',5300)
}
window.addEventListener('pagehide',()=>{
  if(!active)return
  const s=active
  navigator.sendBeacon(apiURL,JSON.stringify(packet(s,'leave')))
  finish(s)
})
document.addEventListener('visibilitychange',()=>{
  if(!active)return
  if(Date.now()>=active.deadline)return expired(active)
  sync(active)
})
for(const form of [$('#create'),$('#join form')]){
  const submit=form.querySelector('[type=submit]')
  form.onsubmit=async e=>{
    e.preventDefault()
    if(joining||active)return
    const create=form.id==='create'
    const error=form.querySelector('.error')
    const password=form.elements.password.value
    const body=create?{action:'create',name:$('#name').value,biome,password}:{action:'join',id:choice.id,password}
    error.textContent=''
    const original=submit.innerHTML
    submit.textContent=create?'Создаём…':'Входим…'
    sound(460)
    joining=submit.disabled=true
    try{
      const {build}=await import('./build.js')
      const start=Date.now()
      const world=await api(body)
      enter(world,build,start)
    }catch(e){error.textContent=e.message}
    finally{joining=submit.disabled=false;submit.innerHTML=original}
  }
}

