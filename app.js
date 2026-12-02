const $=id=>document.getElementById(id);
const KEY='barshek-markers-v1', SAVED='barshek-pages-v1';
let markers=JSON.parse(localStorage.getItem(KEY)||'[]');
let saved=JSON.parse(localStorage.getItem(SAVED)||'[]');
let currentPhoto='';
document.querySelectorAll('.tab').forEach(btn=>btn.addEventListener('click',()=>{
  document.querySelectorAll('.tab').forEach(b=>b.classList.toggle('active',b===btn));
  ['match','collection','saved'].forEach(id=>$(id).hidden=id!==btn.dataset.tab);
}));
$('photo').addEventListener('change',e=>{
  const file=e.target.files[0]; if(!file)return;
  if(!file.type.startsWith('image/')){alert('Выбери файл изображения.');return;}
  const reader=new FileReader(); reader.onload=()=>{
    currentPhoto=reader.result; $('preview').src=currentPhoto; $('preview-wrap').hidden=false;
  }; reader.readAsDataURL(file);
});
$('remove-photo').addEventListener('click',()=>{currentPhoto='';$('photo').value='';$('preview').src='';$('preview-wrap').hidden=true;});
$('add-marker').addEventListener('click',()=>{
  const brand=$('brand').value.trim(), name=$('marker-name').value.trim(), color=$('marker-color').value;
  if(!brand||!name){alert('Укажи бренд и код маркера.');return;}
  markers.push({id:Date.now(),brand,name,color});persist();renderMarkers();
  $('brand').value='';$('marker-name').value='';
});
function hexRgb(hex){return [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));}
function distance(a,b){const x=hexRgb(a),y=hexRgb(b);return Math.sqrt(x.reduce((s,v,i)=>s+(v-y[i])**2,0));}
$('find-color').addEventListener('click',()=>{
  const code=$('color-code').value.trim().toLowerCase();
  if(!code){$('match-result').textContent='Сначала введи код цвета.';return;}
  const found=markers.filter(m=>m.name.toLowerCase()===code);
  if(found.length){$('match-result').innerHTML='<strong>Точное совпадение:</strong><br>'+found.map(m=>`<span class="swatch" style="background:${m.color}"></span>${esc(m.brand)} — ${esc(m.name)}`).join('<br>');return;}
  if(!markers.length){$('match-result').textContent='В коллекции пока нет маркеров. Добавь их во вкладке «Мои маркеры».';return;}
  $('match-result').textContent='Точного совпадения по коду нет. Если знаешь нужный оттенок, добавь маркер с его цветом в коллекцию. Поиск по визуальному оттенку появится в следующей версии.';
});
function esc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function persist(){localStorage.setItem(KEY,JSON.stringify(markers));localStorage.setItem(SAVED,JSON.stringify(saved));}
function renderMarkers(){
  $('marker-list').innerHTML=markers.length?markers.map(m=>`<div class="marker"><span class="dot" style="background:${m.color}"></span><div class="marker-info"><strong>${esc(m.name)}</strong><small>${esc(m.brand)}</small></div><button class="remove" data-remove="${m.id}">Удалить</button></div>`).join(''):'<p class="muted">Коллекция пока пуста.</p>';
  document.querySelectorAll('[data-remove]').forEach(b=>b.addEventListener('click',()=>{markers=markers.filter(m=>m.id!==Number(b.dataset.remove));persist();renderMarkers();}));
}
function renderSaved(){
  $('saved-list').innerHTML=saved.length?saved.map((p,i)=>`<div class="marker"><img src="${p.image}" alt="" style="width:54px;height:54px;object-fit:cover;border-radius:8px"><div class="marker-info"><strong>${esc(p.name)}</strong><small>${new Date(p.date).toLocaleDateString('ru-RU')}</small></div><button class="remove" data-page="${i}">Удалить</button></div>`).join(''):'<p class="muted">Пока ничего не сохранено.</p>';
  document.querySelectorAll('[data-page]').forEach(b=>b.addEventListener('click',()=>{saved.splice(Number(b.dataset.page),1);persist();renderSaved();}));
}
$('photo').addEventListener('change',()=>{});
$('preview-wrap').insertAdjacentHTML('beforeend','<button id="save-page" class="small" type="button">Сохранить страницу</button>');
$('save-page').addEventListener('click',()=>{
  if(!currentPhoto)return;
  saved.unshift({image:currentPhoto,name:'Страница раскраски',date:Date.now()});
  persist();renderSaved();alert('Страница сохранена на этом устройстве.');
});
renderMarkers();renderSaved();
if('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('./sw.js').catch(()=>{});
