const $ = s => document.querySelector(s);
const labels = {todo:'К выполнению',in_progress:'В процессе',done:'Выполнено',high:'Высокий',medium:'Средний',low:'Низкий'};
const views = {all:'Все задачи',today:'На сегодня',overdue:'Просроченные',done:'Выполненные'};
const today = () => {const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
const overdue = t => t.status !== 'done' && t.due_date && t.due_date < today();
const el = (tag, text='', cls='') => {const n=document.createElement(tag);n.textContent=text;n.className=cls;return n};
const button = (text, fn, cls='tiny') => {const b=el('button',text,cls);b.type='button';b.addEventListener('click',fn);return b};
const API = '/api';
let subjects=[], tasks=[], view='all', subjectFilter=null, demo=localStorage.getItem('studytrack.mode')==='demo', loading=false, ready=false;
const seed = {subjects:[{id:1,name:'Математика',color:'#7667dd'},{id:2,name:'Программирование',color:'#319c87'}],tasks:[{id:1,subject_id:1,title:'Решить задачи по интегралам',description:'Повторить замену переменной.',due_date:today(),priority:'high',status:'in_progress'},{id:2,subject_id:2,title:'Повторить SQL',description:'',due_date:null,priority:'medium',status:'todo'},{id:3,subject_id:1,title:'Прочитать конспект',description:'',due_date:null,priority:'low',status:'done'}]};
function demoRequest(method,path,body){
 const db=JSON.parse(localStorage.getItem('studytrack.demo')||JSON.stringify(seed));
 const [,collection,id]=path.split('/');const list=db[collection];const index=list.findIndex(x=>x.id===Number(id));
 let result;
 if(method==='GET') return list;
 if(method==='POST'){result={...body,id:Math.max(0,...list.map(x=>x.id))+1};list.push(result)}
 else if(index<0) throw Error('Запись не найдена');
 else if(method==='PATCH'){result=Object.assign(list[index],body)}
 else if(method==='DELETE'){if(collection==='subjects'&&db.tasks.some(t=>t.subject_id===Number(id)))throw Error('Сначала удалите или перенесите задачи предмета');list.splice(index,1)}
 localStorage.setItem('studytrack.demo',JSON.stringify(db));return result;
}
async function request(method,path,body){
 if(demo)return demoRequest(method,path,body);
 const r=await fetch(API+path,{method,headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});
 if(!r.ok){const error=await r.json().catch(()=>null);throw Error(typeof error?.detail==='string'?error.detail:JSON.stringify(error?.detail||'HTTP '+r.status))}
 return r.status===204?null:r.json();
}
function notice(message=''){const n=$('#notice');n.textContent=message;n.hidden=!message}
async function refresh(){
 loading=true;ready=false;toggle();notice();
 try{[subjects,tasks]=await Promise.all([request('GET','/subjects'),request('GET','/tasks')]);ready=true;$('#connection').textContent=demo?'Локальные демоданные':'API подключён'}
 catch(e){subjects=[];tasks=[];$('#connection').textContent='API недоступен';notice('Не удалось загрузить данные. Запусти бэкенд или включи демо-режим. '+e.message)}
 finally{loading=false;render();toggle()}
}
function toggle(){for(const id of ['new-task','new-subject','reload','demo'])$('#'+id).disabled=loading||(!ready&&['new-task','new-subject'].includes(id))}
function render(){
 if(subjectFilter!==null&&!subjects.some(s=>s.id===subjectFilter))subjectFilter=null;
 document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',subjectFilter===null&&b.dataset.view===view));
 const side=$('#subjects');side.replaceChildren();
 for(const s of subjects){const row=el('div','','subject-row');const b=button(s.name,()=>{subjectFilter=s.id;view='all';render()},subjectFilter===s.id?'active':'');const dot=el('span','','dot');dot.style.backgroundColor=s.color;b.prepend(dot);row.append(b,button('✎',()=>openSubject(s)),button('×',()=>remove('subjects',s)));side.append(row)}
 const stats=$('#stats');stats.replaceChildren();for(const [label,num] of [['Всего задач',tasks.length],['В процессе',tasks.filter(t=>t.status==='in_progress').length],['Выполнено',tasks.filter(t=>t.status==='done').length],['Просрочено',tasks.filter(overdue).length]]){const card=el('div','','stat');card.append(el('span',label,'muted'),el('strong',String(num)));stats.append(card)}
 $('#view-title').textContent=subjects.find(s=>s.id===subjectFilter)?.name||views[view];
 const q=$('#search').value.trim().toLowerCase(),status=$('#status').value,priority=$('#priority').value;
 const rank={high:0,medium:1,low:2};
 const filtered=tasks.filter(t=>(subjectFilter===null||t.subject_id===subjectFilter)&&(view==='all'||view==='today'&&t.due_date===today()&&t.status!=='done'||view==='overdue'&&overdue(t)||view==='done'&&t.status==='done')&&(!status||t.status===status)&&(!priority||t.priority===priority)&&(!q||(t.title+' '+t.description).toLowerCase().includes(q)));
 filtered.sort((a,b)=>$('#sort').value==='new'?b.id-a.id:$('#sort').value==='priority'?rank[a.priority]-rank[b.priority]:(a.due_date||'9999').localeCompare(b.due_date||'9999'));
 $('#count').textContent=filtered.length+' из '+tasks.length;const list=$('#tasks');list.replaceChildren();
 if(!filtered.length)list.append(el('div',ready?'Здесь пока нет задач.':'Подключи API или включи демо-режим.','empty'));
 for(const t of filtered){const row=el('article','','task '+t.status);const check=document.createElement('input');check.type='checkbox';check.checked=t.status==='done';check.setAttribute('aria-label','Отметить: '+t.title);check.onchange=()=>mutate('PATCH','/tasks/'+t.id,{status:check.checked?'done':'todo'});const info=el('div');info.append(el('h3',t.title));const meta=el('div','','meta');meta.append(el('span',subjects.find(s=>s.id===t.subject_id)?.name||'Без предмета','badge'),el('span',labels[t.priority], 'badge '+t.priority),el('span',labels[t.status],'badge'));if(t.due_date)meta.append(el('span',t.due_date,'badge '+(overdue(t)?'late':'')));info.append(meta);if(t.description)info.append(el('p',t.description));const actions=el('div','','task-actions');actions.append(button('Изменить',()=>openTask(t)),button('Удалить',()=>remove('tasks',t)));row.append(check,info,actions);list.append(row)}
 const progress=$('#progress');progress.replaceChildren();for(const s of subjects){const own=tasks.filter(t=>t.subject_id===s.id),done=own.filter(t=>t.status==='done').length;const row=el('div','','progress-row'),label=el('div','','progress-label'),bar=document.createElement('progress');label.append(el('span',s.name),el('span',done+' / '+own.length,'muted'));bar.max=own.length||1;bar.value=done;bar.setAttribute('aria-label',s.name);row.append(label,bar);progress.append(row)}if(!subjects.length)progress.append(el('p','Добавь первый предмет.','muted'));
}
async function mutate(method,path,body,dialog){
 if(loading)return;loading=true;toggle();notice();const submit=dialog?.querySelector('button.primary');if(submit)submit.disabled=true;
 try{await request(method,path,body);if(dialog)dialog.close();await refresh()}
 catch(e){if(dialog)dialog.querySelector('.form-error').textContent=e.message;else{render();notice(e.message)}}
 finally{loading=false;toggle();if(submit)submit.disabled=false}
}
function remove(collection,item){if(confirm('Удалить «'+(item.title||item.name)+'»?'))mutate('DELETE','/'+collection+'/'+item.id)}
function openTask(t){if(loading)return;if(!subjects.length){openSubject();return}const f=$('#task-form');f.reset();f.dataset.id=t?.id||'';f.querySelector('.form-error').textContent='';$('#task-heading').textContent=t?'Изменить задачу':'Новая задача';const select=f.elements.subject_id;select.replaceChildren(...subjects.map(s=>{const o=el('option',s.name);o.value=s.id;return o}));if(t)for(const key of ['title','description','subject_id','due_date','priority','status'])f.elements[key].value=t[key]??'';else if(subjectFilter!==null)select.value=subjectFilter;$('#task-dialog').showModal()}
function openSubject(s){if(loading)return;const f=$('#subject-form');f.reset();f.dataset.id=s?.id||'';f.querySelector('.form-error').textContent='';$('#subject-heading').textContent=s?'Изменить предмет':'Новый предмет';if(s){f.elements.name.value=s.name;f.elements.color.value=s.color}$('#subject-dialog').showModal()}
for(const [collection,dialogId,formId] of [['tasks','task-dialog','task-form'],['subjects','subject-dialog','subject-form']]){const dialog=$('#'+dialogId),form=$('#'+formId);form.onsubmit=e=>{e.preventDefault();const body=Object.fromEntries(new FormData(form));if(collection==='tasks'){body.title=body.title.trim();body.subject_id=Number(body.subject_id);body.due_date=body.due_date||null}else body.name=body.name.trim();if(!(body.title||body.name)){form.querySelector('.form-error').textContent='Введите название';return}const id=form.dataset.id;mutate(id?'PATCH':'POST','/'+collection+(id?'/'+id:''),body,dialog)};dialog.querySelector('[data-close]').onclick=()=>dialog.close()}
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{view=b.dataset.view;subjectFilter=null;$('#status').value='';render()});
for(const id of ['search','status','priority','sort'])$('#'+id).addEventListener('input',render);
$('#new-task').onclick=()=>openTask();$('#new-subject').onclick=()=>openSubject();$('#reload').onclick=refresh;$('#demo').checked=demo;$('#demo').onchange=e=>{demo=e.target.checked;localStorage.setItem('studytrack.mode',demo?'demo':'api');subjectFilter=null;view='all';refresh()};refresh();
