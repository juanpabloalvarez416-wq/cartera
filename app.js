'use strict';
const KEY='micartera.pwa.data.v1'; // datos locales de ESTE dispositivo; no hay cuentas ni sincronizacion
const emptyData=()=>({version:2,clients:[],loans:[],payments:[],movements:[],closes:[],cashBase:0});
let data=loadData(), currentTab='dashboard', toastTimer, collectionFilter='all', collectionSearch='';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
function loadData(){try{const raw=JSON.parse(localStorage.getItem(KEY)||'null');if(raw===null)return emptyData();if(!raw||!['clients','loans','payments','movements','closes'].every(k=>Array.isArray(raw[k])&&raw[k].every(x=>x&&typeof x==='object')))return emptyData();return {...emptyData(),...raw}}catch{return emptyData()}}
function save(){try{localStorage.setItem(KEY,JSON.stringify(data));return true}catch(e){notify('ALERTA: no se guardaron los cambios. Exporta una copia y reduce comprobantes; no cierres la app sin resolverlo.');return false}}
function id(){return (typeof crypto!=='undefined'&&crypto.randomUUID)?crypto.randomUUID():Date.now().toString(36)+Math.random().toString(36).slice(2)}
function esc(s=''){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function safeReceipt(url){return typeof url==='string' && /^data:(?:image\/(?:png|jpeg|webp|gif)|application\/pdf);base64,[a-zA-Z0-9+/=]+$/.test(url)?url:''}
function money(n){return new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(Number(n)||0)}
function dateInput(d=new Date()){const x=new Date(d);return `${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,'0')}-${String(x.getDate()).padStart(2,'0')}`}
function parseDate(s){if(!s)return new Date();const [y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d,12)}
function fmtDate(s){const d=typeof s==='string'?parseDate(s):new Date(s);return isNaN(d)?'—':new Intl.DateTimeFormat('es',{day:'2-digit',month:'short',year:'numeric'}).format(d)}
function today(){return dateInput(new Date())}
// Un cierre por FECHA local del iPhone: desde su realización hasta las 00:00
// del día siguiente. No se trata de 24 horas a partir de la hora del cierre.
// El historial conserva la fecha original; los días sin cerrar acumulan movimientos.
function closeBusinessDate(c){
 if(/^\d{4}-\d{2}-\d{2}$/.test(c?.date||''))return c.date;
 const at=Number(c?.closedAt)||0;
 return at>0&&at<=Date.now()?dateInput(new Date(at)):'';
}
function isDayClosed(day=today()){
 return data.closes.some(c=>closeBusinessDate(c)===day);
}
function cashReopensAt(){
 if(!isDayClosed())return null;
 const now=new Date();
 return new Date(now.getFullYear(),now.getMonth(),now.getDate()+1,0,0,0,0);
}
function cashReopenLabel(when=cashReopensAt()){
 if(!when)return '';
 const day=new Intl.DateTimeFormat('es-ES',{day:'2-digit',month:'2-digit',year:'numeric'}).format(when);
 // Media noche siempre se presenta como 00:00 sin variaciones regionales.
 return `${day} a las 00:00`;
}
function client(id){return data.clients.find(c=>c.id===id)}
function loan(id){return data.loans.find(l=>l.id===id)}
function paid(lid){return data.payments.filter(p=>p.loanId===lid).reduce((a,p)=>a+Number(p.amount),0)}
function total(l){return Number(l.principal)*(1+Number(l.interest)/100)}
function balance(l){return Math.max(0,total(l)-paid(l.id))}
function installment(l){return Number(l.count)>0?total(l)/Number(l.count):total(l)}
function round(n){return Math.round((n+Number.EPSILON)*100)/100}
function dueDates(l){const out=[],start=parseDate(l.startDate);let cur=new Date(start),guard=0;while(out.length<Number(l.count)&&guard++<1500){if(l.frequency==='weekly'){if(l.weeklyDays?.length){cur.setDate(cur.getDate()+1);if(l.weeklyDays.includes(cur.getDay()))out.push(dateInput(cur))}else{cur.setDate(cur.getDate()+7);out.push(dateInput(cur))}}else if(l.frequency==='fortnightly'){if(l.monthDays?.length){cur.setDate(cur.getDate()+1);if(l.monthDays.includes(cur.getDate()))out.push(dateInput(cur))}else{cur.setDate(cur.getDate()+15);out.push(dateInput(cur))}}else{let year=cur.getFullYear(),month=cur.getMonth()+1,day=Number(l.monthDays?.[0]||start.getDate());const last=new Date(year,month+1,0).getDate();cur=new Date(year,month,Math.min(day,last),12);out.push(dateInput(cur))}}return out}
function latestCloseTime(){return data.closes.reduce((max,c)=>Math.max(max,Number(c.closedAt)||0),0)}
function addCorrection(amount, concept, loanId=''){
 const a=round(amount);if(Math.abs(a)<0.005)return;
 data.movements.push({id:id(),kind:'Ajuste',amount:a,date:today(),concept,loanId,createdAt:Date.now(),system:true});
}
function removeLoanAndPayments(lid){
 const l=loan(lid);if(!l)return;
 const attached=data.payments.filter(p=>p.loanId===lid);
 const allPaid=round(attached.reduce((sum,p)=>sum+Number(p.amount),0));
 const historical=round(attached.filter(p=>latestCloseTime()>0 && Number(p.createdAt||0)<latestCloseTime()).reduce((sum,p)=>sum+Number(p.amount),0));
 const delta=round(Number(l.principal)-allPaid);
 data.cashBase=round(Number(data.cashBase||0)+delta);
 addCorrection(Number(l.principal),'Anulación: capital devuelto · '+(l.title||'Crédito'),lid);
 if(historical) addCorrection(-historical,'Reversión de cobros de cierres anteriores · '+(l.title||'Crédito'),lid);
 data.payments=data.payments.filter(p=>p.loanId!==lid);
 data.loans=data.loans.filter(x=>x.id!==lid);
}
function removeMovement(mid){
 const m=data.movements.find(x=>x.id===mid);if(!m)return;
 if(m.system||m.loanId)throw Error('El movimiento pertenece a un crédito o ajuste protegido.');
 const delta=m.kind==='Egreso'?-Number(m.amount):Number(m.amount);
 data.cashBase=round(Number(data.cashBase||0)-delta);
 if(latestCloseTime()>0 && Number(m.createdAt||0)<latestCloseTime())addCorrection(-delta,'Reversión de movimiento de un cierre anterior · '+(m.concept||m.kind));
 data.movements=data.movements.filter(x=>x.id!==mid);
}
function removePayment(pid){
 const p=data.payments.find(x=>x.id===pid);if(!p)return;
 data.cashBase=round(Number(data.cashBase||0)-Number(p.amount));
 if(latestCloseTime()>0 && Number(p.createdAt||0)<latestCloseTime())addCorrection(-Number(p.amount),'Abono eliminado de un cierre anterior',p.loanId);
 data.payments=data.payments.filter(x=>x.id!==pid);
}
function paymentSchedule(l){
 const dates=dueDates(l),each=installment(l),t=total(l),already=paid(l.id);
 return dates.map((date,i)=>{const scheduled=round(i===dates.length-1?t-round(each*(dates.length-1)):each); const before=round(each*i); const unpaid=round(Math.max(0,Math.min(scheduled,before+scheduled-already)));return {date,unpaid,number:i+1}}).filter(x=>x.unpaid>0.005);
}
function suggestedPayment(l){return Math.min(balance(l),paymentSchedule(l)[0]?.unpaid||installment(l))}
function overdueAmount(l){const past=dueDates(l).filter(d=>d<today()).length;return Math.max(0,Math.min(total(l),past*installment(l))-paid(l.id))}
function initials(name='?'){return name.trim().split(/\s+/).slice(0,2).map(x=>x[0]||'').join('').toUpperCase()}
function notify(msg){const el=$('#toast');el.textContent=msg;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),2600)}
function showTab(tab){currentTab=tab;$$('.view').forEach(v=>v.classList.toggle('active',v.id===tab));$$('.tab').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));$('.welcome').style.display=tab==='dashboard'?'flex':'none';render();window.scrollTo({top:0,behavior:'smooth'})}
$$('.tab').forEach(b=>b.addEventListener('click',()=>showTab(b.dataset.tab)));
function empty(title,desc,button=''){return `<div class="empty"><div class="emoji">◌</div><b>${title}</b><div>${desc}</div>${button?`<div style="margin-top:14px">${button}</div>`:''}</div>`}
function section(title,subtitle,button=''){return `<div class="sectionhead"><div><h2>${title}</h2>${subtitle?`<p>${subtitle}</p>`:''}</div>${button}</div>`}
function btn(label,action,cls='primary',icon=''){return `<button type="button" class="btn ${cls}" data-action="${action}">${icon?`<span>${icon}</span>`:''}${label}</button>`}
function cardClient(c){const loans=data.loans.filter(l=>l.clientId===c.id);const bal=loans.reduce((s,l)=>s+balance(l),0);return `<article class="card"><div class="rowtop"><div style="display:flex;gap:11px;min-width:0"><div class="brandicon" style="width:42px;height:42px;border-radius:14px;flex-shrink:0;font-size:14px">${esc(initials(c.name))}</div><div style="min-width:0"><div class="cardtitle">${esc(c.name)}</div><div class="sub">${esc(c.phone||'Sin teléfono')} · ${loans.length} crédito(s)</div><div class="sub">${esc(c.document||'Documento no registrado')}</div></div></div><span class="pill ${bal>0?'amber':'green'}">${bal>0?'Con saldo':'Al día'}</span></div><div class="divider"></div><div class="row"><div><div class="sub">Saldo pendiente</div><div class="amount">${money(bal)}</div></div><div class="stickyactions">${btn('Ver','client-detail:'+c.id,'secondary')}${btn('⋯','client-menu:'+c.id,'ghost')}</div></div></article>`}
function cardLoan(l){const c=client(l.clientId);const b=balance(l);const pct=total(l)?Math.min(100,paid(l.id)/total(l)*100):0;return `<article class="card"><div class="rowtop"><div><div class="cardtitle">${esc(l.title||'Crédito')} · ${esc(c?.name||'Cliente eliminado')}</div><div class="sub">Inicio ${fmtDate(l.startDate)} · ${esc(l.frequency)}</div></div><span class="pill ${b<=.009?'green':'amber'}">${b<=.009?'Pagado':'Activo'}</span></div><div class="detailgrid" style="margin-top:14px"><div class="detailbox"><small>Capital</small><b>${money(l.principal)}</b></div><div class="detailbox"><small>Total con interés</small><b>${money(total(l))}</b></div><div class="detailbox"><small>Cuota estimada</small><b>${money(installment(l))}</b></div><div class="detailbox"><small>Saldo pendiente</small><b>${money(b)}</b></div></div><div class="progress"><i style="width:${pct}%"></i></div><div class="row" style="margin-top:13px"><span class="sub">${money(paid(l.id))} pagado · ${Number(l.count)} cuotas</span><div class="stickyactions">${b>.009?btn('Cobrar','pay-loan:'+l.id,'primary'):''}${btn('Detalle','loan-detail:'+l.id,'secondary')}${btn('⋯','loan-menu:'+l.id,'ghost')}</div></div></article>`}
function renderDashboard(){const outstanding=data.loans.reduce((s,l)=>s+balance(l),0),collected=data.payments.filter(p=>p.date===today()).reduce((s,p)=>s+Number(p.amount),0),late=data.loans.reduce((s,l)=>s+overdueAmount(l),0),dueToday=data.loans.reduce((s,l)=>s+dueDates(l).filter(d=>d===today()).length,0);const recent=[...data.payments].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,4);$('#dashboard').innerHTML=`<div class="metrics"><div class="metric"><div class="metricicon">↗</div><strong>${money(outstanding)}</strong><span>Saldo por cobrar</span></div><div class="metric"><div class="metricicon">✓</div><strong>${money(collected)}</strong><span>Recaudado hoy</span></div><div class="metric"><div class="metricicon">◷</div><strong>${money(late)}</strong><span>Cuotas vencidas estimadas</span></div><div class="metric"><div class="metricicon">♙</div><strong>${data.clients.length}</strong><span>Clientes registrados</span></div></div>${section('Accesos rápidos','Registra movimientos en pocos pasos')}<div class="quickgrid"><button class="quick" data-action="add-client"><span>＋</span>Nuevo cliente<small>Datos y contacto</small></button><button class="quick" data-action="add-loan"><span>▤</span>Nuevo crédito<small>Capital y cuotas</small></button><button class="quick" data-action="choose-payment"><span>⇄</span>Registrar cobro<small>Abono o cuota</small></button><button class="quick" data-action="add-movement"><span>▣</span>Movimiento de caja<small>Ingreso o egreso</small></button></div>${section('Actividad reciente','Últimos abonos registrados')}${recent.length?recent.map(p=>`<div class="card"><div class="row"><div><div class="cardtitle">${esc(client(loan(p.loanId)?.clientId)?.name||'Cliente')}</div><div class="sub">${fmtDate(p.date)}${p.note?' · '+esc(p.note):''}</div></div><strong class="amount" style="color:var(--green)">+${money(p.amount)}</strong></div></div>`).join(''):empty('Aún no hay cobros','Los cobros registrados aparecerán aquí.')}`}
function renderClients(){const q=($('#clientSearch')?.value||'').toLowerCase();const list=data.clients.filter(c=>(c.name+' '+c.phone+' '+c.document).toLowerCase().includes(q)).sort((a,b)=>a.name.localeCompare(b.name));$('#clients').innerHTML=section('Clientes',`${data.clients.length} cliente(s)`,btn('＋ Agregar','add-client','primary'))+`<input id="clientSearch" class="search" placeholder="Buscar por nombre, teléfono o documento…" value="${esc(q)}">`+(list.length?list.map(cardClient).join(''):empty(q?'Sin resultados':'Todavía no hay clientes',q?'Prueba con otro término.':'Agrega tu primer cliente para comenzar.',btn('＋ Nuevo cliente','add-client','primary')));$('#clientSearch')?.addEventListener('input',e=>{const pos=e.target.selectionStart;renderClients();const el=$('#clientSearch');el.focus();el.setSelectionRange(pos,pos)})}
function renderLoans(){const q=($('#loanSearch')?.value||'').toLowerCase();const list=data.loans.filter(l=>((l.title||'')+' '+(client(l.clientId)?.name||'')).toLowerCase().includes(q)).sort((a,b)=>b.startDate.localeCompare(a.startDate));$('#loans').innerHTML=section('Créditos',`${data.loans.length} crédito(s)`,btn('＋ Crear','add-loan','primary'))+`<input id="loanSearch" class="search" placeholder="Buscar por cliente o crédito…" value="${esc(q)}">`+(list.length?list.map(cardLoan).join(''):empty('Sin créditos todavía','Crea un crédito para calcular cuotas y saldos.',data.clients.length?btn('＋ Nuevo crédito','add-loan','primary'):btn('＋ Crear cliente primero','add-client','primary')));$('#loanSearch')?.addEventListener('input',e=>{const pos=e.target.selectionStart;renderLoans();$('#loanSearch').focus();$('#loanSearch').setSelectionRange(pos,pos)})}
function renderCollections(){
 const filter=collectionFilter,q=collectionSearch.toLowerCase(),now=today(),dt=new Date();dt.setDate(dt.getDate()+7);const seven=dateInput(dt);dt.setDate(dt.getDate()+23);const thirty=dateInput(dt);
 const nextMonthStart=new Date(new Date().getFullYear(),new Date().getMonth()+1,1),nextMonthEnd=new Date(new Date().getFullYear(),new Date().getMonth()+2,0);
 const matchDate=d=>filter==='all'||(filter==='overdue'&&d<now)||(filter==='today'&&d===now)||(filter==='7'&&d>=now&&d<=seven)||(filter==='30'&&d>=now&&d<=thirty)||(filter==='nextmonth'&&d>=dateInput(nextMonthStart)&&d<=dateInput(nextMonthEnd))||(filter==='future'&&d>now);
 const matches=data.clients.filter(c=>((c.name||'')+' '+(c.phone||'')).toLowerCase().includes(q)).map(c=>{
  const ls=data.loans.filter(l=>l.clientId===c.id&&balance(l)>0.005),schedule=ls.flatMap(l=>paymentSchedule(l).filter(x=>matchDate(x.date)).map(x=>({...x,loan:l}))).sort((a,b)=>a.date.localeCompare(b.date));
  return {c,ls,schedule,summary:round(schedule.reduce((s,x)=>s+x.unpaid,0))}
 }).filter(x=>x.schedule.length>0).sort((a,b)=>a.schedule[0].date.localeCompare(b.schedule[0].date));
 const filters=[['all','Todos'],['overdue','Vencidos'],['today','Hoy'],['7','Próx. 7 días'],['30','Próx. 30 días'],['nextmonth','Mes siguiente'],['future','Futuros']];
 $('#collections').innerHTML=section('Cobros','Próximos pagos y abonos por cliente',btn('＋ Registrar','choose-payment','primary'))+
 `<div class="card"><label for="collectionFilter" class="fieldlabel">Ver cobros</label><select id="collectionFilter" class="search" aria-label="Filtrar cobros">${filters.map(([v,t])=>`<option value="${v}" ${v===filter?'selected':''}>${t}</option>`).join('')}</select><input id="collectionSearch" class="search" aria-label="Buscar cliente" placeholder="Buscar por nombre o teléfono" value="${esc(collectionSearch)}"><div class="sub">Total de cuotas en el filtro: <b>${money(matches.reduce((sum,x)=>sum+x.summary,0))}</b></div></div>`+
 (matches.length?matches.map(({c,ls,schedule,summary})=>{
 const first=schedule[0],dueLabel=first.date<now?'Vencido':first.date===now?'Hoy':fmtDate(first.date),quick=ls.length===1?'pay-loan:'+ls[0].id:'pay-client:'+c.id;
 return `<article class="card"><div class="rowtop"><div><div class="cardtitle">${esc(c.name)}</div><div class="sub">${esc(c.phone||'Sin teléfono')} · ${ls.length} crédito(s)</div></div><span class="pill ${first.date<now?'red':first.date===now?'amber':'green'}">${dueLabel}</span></div><div class="detailgrid" style="margin-top:10px"><div class="detailbox"><small>Cuota siguiente</small><b>${money(suggestedPayment(first.loan))}</b></div><div class="detailbox"><small>Programado en filtro</small><b>${money(summary)}</b></div></div><div class="stickyactions">${btn('Cobrar '+money(suggestedPayment(first.loan)),quick,'primary')}${btn('Historial','payments-client:'+c.id,'secondary')}</div></article>`}).join(''):empty('Sin cobros en esta fecha','Prueba con otro filtro o registra un crédito nuevo.'));
 $('#collectionFilter').addEventListener('change',e=>{collectionFilter=e.target.value;renderCollections()});
 $('#collectionSearch').addEventListener('input',e=>{collectionSearch=e.target.value;const pos=e.target.selectionStart;renderCollections();const el=$('#collectionSearch');el.focus();el.setSelectionRange(pos,pos)});
}
function cashSummary(){
 const from=latestCloseTime();
 const inPeriod=x=>Number(x.createdAt||0)>=from||(from===0&&!x.createdAt);
 const payments=data.payments.filter(inPeriod),mov=data.movements.filter(inPeriod);
 return {collected:round(payments.reduce((s,p)=>s+Number(p.amount),0)),count:payments.length,
 expenses:round(mov.filter(m=>m.kind==='Egreso'||(m.kind==='Ajuste'&&Number(m.amount)<0)).reduce((s,m)=>s+Math.abs(Number(m.amount)),0)),
 income:round(mov.filter(m=>m.kind==='Ingreso'||m.kind==='Aporte a caja base'||(m.kind==='Ajuste'&&Number(m.amount)>0)).reduce((s,m)=>s+Number(m.amount),0)),
 base:Number(data.cashBase)||0,newClients:data.clients.filter(c=>c.createdAt===today()).length,
 missing:data.loans.reduce((s,l)=>s+overdueAmount(l),0),periodStart:from?new Date(from).toLocaleString('es'):'Inicio del registro'}
}
function renderCash(){const s=cashSummary(),closed=isDayClosed();$('#cash').innerHTML=section('Caja','Periodo desde el último cierre · '+fmtDate(today()),btn('＋ Movimiento','add-movement','primary'))+(closed?`<div class="card" style="border:1px solid var(--green);background:var(--soft-green,#eef8f1)"><div class="cardtitle">🔒 Caja cerrada por hoy</div><p class="sub">Ya se realizó un cierre hoy. Apertura automática: ${cashReopenLabel()} (hora local).</p></div>`:'')+`<div class="metrics"><div class="metric"><div class="metricicon">▣</div><strong>${money(s.base)}</strong><span>Saldo actual de caja base</span></div><div class="metric"><div class="metricicon">✓</div><strong>${money(s.collected)}</strong><span>Recaudación desde último cierre</span></div><div class="metric"><div class="metricicon">#</div><strong>${s.count}</strong><span>Número de cobros</span></div><div class="metric"><div class="metricicon">↘</div><strong>${money(s.expenses)}</strong><span>Egresos</span></div><div class="metric"><div class="metricicon">↗</div><strong>${money(s.income)}</strong><span>Otros ingresos</span></div></div><div class="card" style="margin-top:12px"><div class="row"><div><div class="cardtitle">Periodo de caja</div><div class="sub">${esc(s.periodStart)}${isDayClosed()?' · Reapertura: '+cashReopenLabel():''}</div></div><div class="stickyactions">${btn('＋ Agregar a caja base','add-base','primary')}</div></div><div class="divider"></div><div class="row"><div><div class="cardtitle">Cuotas vencidas estimadas</div><div class="sub">Según calendario de pagos y abonos registrados</div></div><strong class="amount">${money(s.missing)}</strong></div><div class="divider"></div><div class="row"><div><div class="cardtitle">Nuevos clientes</div><div class="sub">Registrados hoy</div></div><strong class="amount">${s.newClients}</strong></div>${closed?'<button class="btn full" style="margin-top:15px" disabled>🔒 Caja cerrada por hoy</button>':'<button class="btn primary full" style="margin-top:15px" data-action="close-cash">▣ Realizar cierre de caja</button>'}</div>${section('Movimientos del periodo','Ingresos, egresos, capital entregado y ajustes')}${data.movements.filter(m=>Number(m.createdAt||0)>=latestCloseTime()).length?data.movements.filter(m=>Number(m.createdAt||0)>=latestCloseTime()).map(m=>`<div class="card"><div class="row"><div><div class="cardtitle">${esc(m.concept)}</div><div class="sub">${esc(m.kind)} · ${fmtDate(m.date)}</div></div><strong class="amount" style="color:${(m.kind==='Ingreso'||m.kind==='Aporte a caja base'||(m.kind==='Ajuste'&&m.amount>0))?'var(--green)':'var(--red)'}">${(m.kind==='Ingreso'||m.kind==='Aporte a caja base'||(m.kind==='Ajuste'&&m.amount>0))?'+':'−'}${money(Math.abs(Number(m.amount)))}</strong></div><div class="stickyactions">${m.system||m.loanId?'':btn('Eliminar','delete-movement:'+m.id,'danger small')}</div></div>`).join(''):empty('Sin movimientos manuales','Añade ingresos o egresos si hace falta.')}${section('Historial de cierres',`${data.closes.length} cierre(s) guardados`)}${data.closes.length?[...data.closes].sort((a,b)=>b.date.localeCompare(a.date)).map(c=>`<div class="card"><div class="rowtop"><div><div class="cardtitle">Cierre · ${fmtDate(c.date)}</div><div class="sub">${c.count} cobro(s) · ${c.newClients} nuevo(s) cliente(s)</div></div><strong class="amount">${money(c.collected)}</strong></div><div class="detailgrid" style="margin-top:12px"><div class="detailbox"><small>Egresos</small><b>${money(c.expenses)}</b></div><div class="detailbox"><small>Otros ingresos</small><b>${money(c.income)}</b></div><div class="detailbox"><small>Vencido estimado</small><b>${money(c.missing)}</b></div><div class="detailbox"><small>Neto operativo del período</small><b>${money(c.collected+c.income-c.expenses)}</b></div></div>${c.notes?`<p class="sub">${esc(c.notes)}</p>`:''}</div>`).join(''):empty('Sin cierres registrados','El cierre de caja guardará una fotografía del día.')}`}
function renderCharts(){
 const now=new Date(),monthVal=$('#chartMonth')?.value||`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`,[yy,mm]=monthVal.split('-').map(Number),start=`${yy}-${String(mm).padStart(2,'0')}-01`,end=`${yy}-${String(mm).padStart(2,'0')}-${String(new Date(yy,mm,0).getDate()).padStart(2,'0')}`;
 const inMonth=d=>d>=start&&d<=end, loans=data.loans.filter(l=>inMonth(l.startDate)), payments=data.payments.filter(p=>inMonth(p.date)), movements=data.movements.filter(m=>inMonth(m.date));
 const capitalPrestado=loans.reduce((a,l)=>a+Number(l.principal),0),interesPrevisto=loans.reduce((a,l)=>a+Number(l.principal)*Number(l.interest)/100,0),capitalRecuperado=payments.reduce((a,p)=>{const l=loan(p.loanId);return a+(l?Number(p.amount)*Number(l.principal)/Math.max(0.01,total(l)):0)},0),gananciaRecibida=payments.reduce((a,p)=>{const l=loan(p.loanId);return a+(l?Number(p.amount)*Number(l.principal)*Number(l.interest)/100/Math.max(0.01,total(l)):0)},0),cobrado=payments.reduce((a,p)=>a+Number(p.amount),0),ingresos=movements.filter(m=>m.kind==='Ingreso'||m.kind==='Aporte a caja base').reduce((a,m)=>a+Number(m.amount),0),egresos=movements.filter(m=>m.kind==='Egreso').reduce((a,m)=>a+Number(m.amount),0),pendiente=data.loans.reduce((a,l)=>a+balance(l),0);
 const days=Array.from({length:new Date(yy,mm,0).getDate()},(_,i)=>`${yy}-${String(mm).padStart(2,'0')}-${String(i+1).padStart(2,'0')}`),daily=days.map(d=>({d,total:payments.filter(p=>p.date===d).reduce((a,p)=>a+Number(p.amount),0)})),max=Math.max(1,...daily.map(x=>x.total));
 const bars=(title,sub,items)=>`<div class="card chartcard"><div class="cardtitle">${title}</div><div class="sub">${sub}</div><div class="bars">${items.map(x=>`<div class="baritem"><div class="barvalue">${money(x.value)}</div><div class="bartrack"><i style="height:${Math.max(3,x.value/Math.max(1,...items.map(y=>y.value))*100)}%"></i></div><small>${esc(x.label)}</small></div>`).join('')}</div></div>`;
 $('#charts').innerHTML=section('Gráficos e informes','Créditos, capital, intereses y caja')+`<div class="card"><label for="chartMonth" class="fieldlabel">Mes del informe</label><input id="chartMonth" type="month" value="${monthVal}" class="search"></div><div class="metrics"><div class="metric"><div class="metricicon">↗</div><strong>${money(capitalPrestado)}</strong><span>Capital prestado en el mes</span></div><div class="metric"><div class="metricicon">◇</div><strong>${money(interesPrevisto)}</strong><span>Ganancia prevista en créditos nuevos</span></div><div class="metric"><div class="metricicon">✓</div><strong>${money(capitalRecuperado)}</strong><span>Capital recuperado estimado</span></div><div class="metric"><div class="metricicon">＋</div><strong>${money(gananciaRecibida)}</strong><span>Interés recibido estimado</span></div></div><div class="metrics" style="margin-top:10px"><div class="metric"><strong>${money(cobrado)}</strong><span>Total cobrado</span></div><div class="metric"><strong>${money(pendiente)}</strong><span>Saldo pendiente total</span></div><div class="metric"><strong>${loans.length}</strong><span>Créditos nuevos del mes</span></div><div class="metric"><strong>${payments.length}</strong><span>Pagos registrados en el mes</span></div></div>${bars('Capital e interés previstos','Nuevos créditos originados en el mes',[{label:'Capital',value:capitalPrestado},{label:'Interés',value:interesPrevisto}])}${bars('Entradas y salidas de caja','Movimientos del mes',[{label:'Cobros',value:cobrado},{label:'Ingresos / aportes',value:ingresos},{label:'Egresos',value:egresos}])}<div class="card chartcard"><div class="cardtitle">Recaudación por día</div><div class="sub">Importe de pagos registrados en cada fecha del mes</div><div class="bars dailybars">${daily.map(x=>`<div class="baritem"><div class="bartrack"><i style="height:${Math.max(2,x.total/max*100)}%"></i></div><small>${Number(x.d.slice(-2))}</small></div>`).join('')}</div></div><div class="card"><div class="cardtitle">Cómo se calculan los importes</div><p class="sub">La ganancia prevista es el interés acordado en créditos nuevos del mes. La ganancia recibida se estima proporcionalmente sobre los abonos del mes. El capital recuperado es una estimación proporcional; los pagos reales pueden no seguir un reparto exacto capital/interés.</p></div>`;
 $('#chartMonth').addEventListener('change',()=>renderCharts());
}
function renderSettings(){
 $('#settings').innerHTML=section('Ajustes','Esta cartera pertenece solamente a este iPhone')+
 `<div class="card"><div class="cardtitle">📲 Instalación en iPhone</div><p class="sub">Abre el enlace HTTPS desde <b>Safari</b> en cada teléfono. Pulsa <b>Compartir → Añadir a pantalla de inicio → Añadir</b>. Inicia una cartera diferente en cada dispositivo.</p><div class="stickyactions">${btn('Ver guía completa','install-help','secondary')}</div></div>`+
 `<div class="card"><div class="cardtitle">📱 Independiente por dispositivo</div><p class="sub">Cada iPhone tiene sus propios clientes, créditos, cobros y caja. No hay cuentas, servidores de datos ni sincronización entre iPhone. Compartir el enlace de instalación no comparte la información.</p><div class="installhint">Guarda una copia de seguridad fuera de la aplicación con frecuencia. La memoria web puede perderse al borrar los datos de Safari o por falta de espacio.</div></div>`+
 `<div class="card"><div class="cardtitle">⬇️ Copia de seguridad completa</div><p class="sub">Exporta en JSON clientes, préstamos, abonos, movimientos, cierres y comprobantes guardados en la app. Puedes conservar el archivo en Archivos o iCloud Drive y restaurarlo cuando lo necesites. Al importar, se reemplaza la cartera actual de este dispositivo.</p><div class="stickyactions">${btn('Exportar copia','export-backup','primary')}${btn('Importar copia','import-backup','secondary')}</div></div>`+
 `<div class="card"><div class="cardtitle">Datos de este iPhone</div><div class="sub">${data.clients.length} clientes · ${data.loans.length} créditos · ${data.payments.length} abonos</div><div class="divider"></div><div class="note"><b>Zona peligrosa.</b> Al restablecer se borrarán todos los datos locales. Necesitarás escribir <b>confirmo</b>.</div><div class="stickyactions">${btn('Restablecer a cero','wipe-data','danger')}</div></div>`+
 `<div class="card"><div class="cardtitle">Funcionamiento</div><p class="sub">BRL · Interés fijo sobre el capital inicial · Un cierre por día; reapertura a las 00:00 del día siguiente · Sin internet después de la primera carga completa · Versión iPhone 1.0 independiente.</p></div>`;
}
function render(){if(currentTab==='dashboard')renderDashboard();if(currentTab==='clients')renderClients();if(currentTab==='loans')renderLoans();if(currentTab==='collections')renderCollections();if(currentTab==='cash')renderCash();if(currentTab==='charts')renderCharts();if(currentTab==='settings')renderSettings()}
function openModal(title,body,submitLabel='Guardar',onSubmit=null){$('#modalRoot').innerHTML=`<div class="modalback" data-action="modal-backdrop"><section class="modal" role="dialog" aria-modal="true"><div class="modalhead"><h2>${title}</h2><button class="xbtn" data-action="close-modal" aria-label="Cerrar">×</button></div><form id="activeForm">${body}<div class="modalactions"><button type="button" class="btn ghost" data-action="close-modal">Cancelar</button><button type="submit" class="btn primary">${submitLabel}</button></div></form></section></div>`;$('#activeForm').addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget;if(!onSubmit){closeModal();return}if(form.dataset.busy==='1')return;const values=new FormData(form),controls=[...form.querySelectorAll('button,input,select,textarea')].map(el=>[el,el.disabled]);const submit=form.querySelector('[type=submit]'),label=submit?.textContent;form.dataset.busy='1';form.setAttribute('aria-busy','true');controls.forEach(([el])=>el.disabled=true);if(submit)submit.textContent='Guardando…';try{await onSubmit(values,form)}catch(err){console.error(err);notify('No se completó: '+String(err.message||'revisa los datos y el almacenamiento').slice(0,150))}finally{form.dataset.busy='0';form.removeAttribute('aria-busy');controls.forEach(([el,disabled])=>el.disabled=disabled);if(submit)submit.textContent=label}});}
function closeModal(){$('#modalRoot').innerHTML=''}
function field(label,name,value='',type='text',opts={}){let idn='f-'+name;let req=opts.required?'required':'';let attrs=opts.attrs||'';let input=type==='textarea'?`<textarea id="${idn}" name="${name}" ${req} ${attrs}>${esc(value)}</textarea>`:type==='select'?`<select id="${idn}" name="${name}" ${req} ${attrs}>${opts.options||''}</select>`:`<input id="${idn}" name="${name}" type="${type}" value="${esc(value)}" ${req} ${attrs}>`;return `<div class="field ${opts.full?'full':''}"><label for="${idn}">${label}</label>${input}</div>`}
function addClient(existing=null){const c=existing||{name:'',phone:'',document:'',address:'',reference:'',notes:''};openModal(existing?'Editar cliente':'Nuevo cliente',`<div class="formgrid">${field('Nombre completo *','name',c.name,'text',{required:true,full:true})}${field('Teléfono','phone',c.phone,'tel')}${field('Documento','document',c.document)}${field('Dirección','address',c.address,'text',{full:true})}${field('Referencia / contacto alternativo','reference',c.reference,'text',{full:true})}${field('Notas','notes',c.notes,'textarea',{full:true})}</div>`,existing?'Guardar cambios':'Crear cliente',(f)=>{const name=f.get('name').trim();if(!name)return;const vals={name,phone:f.get('phone').trim(),document:f.get('document').trim(),address:f.get('address').trim(),reference:f.get('reference').trim(),notes:f.get('notes').trim()};if(existing)Object.assign(existing,vals);else data.clients.push({id:id(),...vals,createdAt:today()});save();closeModal();render();notify(existing?'Cliente actualizado':'Cliente creado')})}
function addLoan(existing=null,clientId=null){if(isDayClosed()){notify('Caja cerrada. Se abre a las 00:00 del día siguiente.');return}if(!data.clients.length){notify('Primero registra un cliente');addClient();return}const l=existing||{clientId:clientId||data.clients[0].id,title:'Crédito',principal:'',interest:0,count:10,startDate:today(),frequency:'daily',weeklyDays:[],monthDays:[],notes:''};const clientOptions=data.clients.map(c=>`<option value="${c.id}" ${c.id===l.clientId?'selected':''}>${esc(c.name)}</option>`).join('');const weekdays=[['0','Dom'],['1','Lun'],['2','Mar'],['3','Mié'],['4','Jue'],['5','Vie'],['6','Sáb']];const weekChecks=weekdays.map(([v,n])=>`<label><input type="checkbox" name="weeklyDays" value="${v}" ${(l.weeklyDays||[]).includes(Number(v))?'checked':''}>${n}</label>`).join('');const monthChecks=[1,5,10,15,20,25,28,30].map(v=>`<label><input type="checkbox" name="monthDays" value="${v}" ${(l.monthDays||[]).includes(v)?'checked':''}>${v}</label>`).join('');openModal(existing?'Editar crédito':'Nuevo crédito',`<div class="formgrid">${field('Cliente *','clientId','','select',{required:true,options:clientOptions,full:true})}${field('Nombre del crédito','title',l.title)}${field('Capital (R$) *','principal',l.principal,'number',{required:true,attrs:'min="0.01" step="0.01"'})}${field('Interés fijo (%)','interest',l.interest,'number',{attrs:'min="0" step="0.01"'})}${field('Número de cuotas *','count',l.count,'number',{required:true,attrs:'min="1" max="500" step="1"'})}${field('Fecha real del crédito *','startDate',l.startDate,'date',{required:true})}${field('Frecuencia','frequency','','select',{options:`<option value="daily" ${l.frequency==='daily'?'selected':''}>Diaria</option><option value="weekly" ${l.frequency==='weekly'?'selected':''}>Semanal</option><option value="fortnightly" ${l.frequency==='fortnightly'?'selected':''}>Quincenal</option><option value="monthly" ${l.frequency==='monthly'?'selected':''}>Mensual</option>`})}<div class="field full"><label>Días de cobro semanal (opcional)</label><div class="checkrow">${weekChecks}</div><div class="sub">Si no marcas días, se programa cada 7 días.</div></div><div class="field full"><label>Días del mes (opcional para quincenal; mensual usa el primer día marcado)</label><div class="checkrow">${monthChecks}</div><div class="sub">Quincenal sin días: cada 15 días. Mensual: un cobro por mes.</div></div>${field('Notas','notes',l.notes,'textarea',{full:true})}<div class="field full"><div class="note" id="loanPreview">El total y la cuota se calcularán al guardar.</div></div></div>`,existing?'Guardar cambios':'Crear crédito',(f)=>{const principal=Number(f.get('principal')),interest=Number(f.get('interest')||0),count=Number(f.get('count'));if(!Number.isFinite(principal)||principal<=0||principal>1000000000||!Number.isFinite(interest)||interest<0||interest>1000||!Number.isInteger(count)||count<1||count>500){notify('Revisa capital, interés y número de cuotas (máximo 500).');return}if(existing&&round(principal*(1+interest/100))<paid(existing.id)-0.005){notify('No puedes reducir el total por debajo de lo ya cobrado.');return}const weeklyDays=f.getAll('weeklyDays').map(Number),monthDays=f.getAll('monthDays').map(Number);const vals={clientId:f.get('clientId'),title:f.get('title').trim()||'Crédito',principal:round(principal),interest:round(interest),count:Math.floor(count),startDate:f.get('startDate'),frequency:f.get('frequency'),weeklyDays,monthDays,notes:f.get('notes').trim()};if(existing){
 const delta=round(Number(existing.principal)-Number(vals.principal));
 if(Math.abs(delta)>0.005){data.cashBase=round(Number(data.cashBase||0)+delta);addCorrection(delta,'Edición de capital · '+vals.title,existing.id)}
 Object.assign(existing,vals)
 }else{const newLoan={id:id(),...vals};data.loans.push(newLoan);data.cashBase=round((Number(data.cashBase)||0)-Number(vals.principal));data.movements.push({id:id(),kind:'Egreso',amount:Number(vals.principal),date:today(),concept:'Capital entregado: '+vals.title,createdAt:Date.now(),loanId:newLoan.id});}save();closeModal();render();notify(existing?'Crédito actualizado':'Crédito creado')});const principalInput=$('#f-principal'),interestInput=$('#f-interest'),countInput=$('#f-count');const preview=()=>{const p=Number(principalInput.value)||0,i=Number(interestInput.value)||0,n=Number(countInput.value)||1;$('#loanPreview').innerHTML=`Total del crédito: <b>${money(p*(1+i/100))}</b><br>Cuota estimada: <b>${money(p*(1+i/100)/n)}</b> · Interés calculado sobre capital original.`};[principalInput,interestInput,countInput].forEach(el=>el.addEventListener('input',preview));preview()}
// Cobro de una o varias cuotas: el selector empieza siempre en 1.
// La distribución real permanece en paymentSchedule (abonos aplicados a cuotas en orden).
function pendingInstallmentsForPayment(l){
 if(!l)return [];
 return paymentSchedule(l).filter(q=>Number.isFinite(Number(q.unpaid))&&Number(q.unpaid)>.005);
}
function paymentSuggestionForInstallments(l,count=1){
 if(!l)return 0;
 const pending=pendingInstallmentsForPayment(l);
 const safeCount=Math.max(1,Math.min(pending.length,Math.trunc(Number(count)||1)));
 // Sumar centavos, no flotantes, para conservar importes exactos de cuotas parciales.
 const cents=pending.slice(0,safeCount).reduce((sum,q)=>sum+Math.round(Number(q.unpaid)*100),0);
 return Math.min(Math.round(balance(l)*100),cents)/100;
}
function addPayment(loanId=null,clientId=null){
 if(isDayClosed()){
  notify('Caja cerrada hasta las 00:00 del día siguiente al cierre.');return;
 }
 let options=data.loans.filter(l=>balance(l)>.009&&(!clientId||l.clientId===clientId));
 if(loanId)options=options.filter(l=>l.id===loanId);
 if(!options.length){notify('No hay créditos con saldo para cobrar');return}
 const selected=options.find(l=>l.id===loanId)||options[0];
 const optionMarkup=options.map(l=>`<option value="${esc(l.id)}" ${l.id===selected.id?'selected':''}>${esc(client(l.clientId)?.name||'Cliente')} · ${esc(l.title||'Crédito')} (${money(balance(l))} pendiente)</option>`).join('');
 openModal('Registrar abono',`<div class="formgrid">
  ${field('Crédito *','loanId','','select',{required:true,options:optionMarkup,full:true})}
  <div class="field full"><label for="f-installmentCount">Cuotas que deseas pagar</label>
   <div class="payment-stepper" role="group" aria-label="Cantidad de cuotas a pagar">
    <button type="button" id="quotaMinus" class="btn secondary" aria-label="Quitar una cuota">−</button>
    <input id="f-installmentCount" name="installmentCount" type="number" min="1" max="1" step="1" value="1" inputmode="numeric" required aria-label="Cantidad de cuotas" />
    <button type="button" id="quotaPlus" class="btn secondary" aria-label="Agregar una cuota">＋</button>
   </div>
   <div id="quotaSummary" class="payment-quota-summary" aria-live="polite"></div>
  </div>
  ${field('Importe recibido (R$) *','amount',paymentSuggestionForInstallments(selected,1),'number',{required:true,attrs:'min="0.01" step="0.01"'})}
  <div class="field full"><div class="sub">Importe sugerido según las cuotas seleccionadas. Puedes modificarlo para registrar un abono parcial o diferente.</div></div>
  ${field('Fecha del cobro *','date',today(),'date',{required:true})}
  ${field('Concepto / nota','note','','text',{full:true})}
  <div class="field full"><label>Adjuntar comprobante (imagen o PDF)</label><input name="receipt" type="file" accept="image/*,application/pdf"><div class="sub">Se guardará en los datos locales. Máximo 600 KB por comprobante.</div></div>
 </div>`, 'Guardar abono',async(f,form)=>{
  if(isDayClosed()){closeModal();render();notify('Caja cerrada hasta las 00:00 del día siguiente al cierre.');return}
  const payDate=f.get('date');
  if(!miCarteraStrictDate(payDate)){notify('Introduce una fecha válida.');return}
  if(payDate>today()){notify('No puedes registrar un pago con fecha futura.');return}
  if(isDayClosed(payDate)){notify('Ese día ya está cerrado y no admite nuevos pagos.');return}
  const l=loan(f.get('loanId'));
  const amount=round(Number(f.get('amount')));
  const chosenCount=Number(f.get('installmentCount'));
  const available=l?pendingInstallmentsForPayment(l).length:0;
  if(!l||!options.some(x=>x.id===l.id)||!Number.isInteger(chosenCount)||chosenCount<1||chosenCount>available){notify('Selecciona un crédito y una cantidad válida de cuotas.');return}
  if(!Number.isFinite(amount)||amount<=0){notify('Introduce un importe válido.');return}
  if(Math.round(amount*100)>Math.round(balance(l)*100)){notify('El abono supera el saldo pendiente. Revisa el importe.');return}
  let receipt='';
  const file=form.querySelector('[name=receipt]')?.files?.[0];
  if(file){
   if(file.size>600*1024){notify('El comprobante supera 600 KB. Elige una imagen o PDF más pequeño.');return}
   receipt=await fileToDataURL(file);
   if(!safeReceipt(receipt)){notify('El comprobante debe ser una imagen PNG, JPEG, WebP, GIF o un PDF.');return}
  }
  if(isDayClosed()||isDayClosed(payDate)){notify('La caja está cerrada para esa fecha. No se registró el pago.');return}
  if(loan(l.id)!==l||amount>round(balance(l))){notify('El crédito cambió mientras se cargaba el comprobante. Vuelve a abrir el cobro.');return}
  data.payments.push({id:id(),loanId:l.id,amount,date:payDate,note:String(f.get('note')||'').trim(),receipt,fileName:file?.name||'',selectedInstallments:chosenCount,createdAt:Date.now()});
  data.cashBase=round((Number(data.cashBase)||0)+amount);
  if(!save())return;
  closeModal();render();notify(`Abono registrado · ${chosenCount} cuota(s) seleccionada(s)`);
 });
 const picker=$('#f-loanId');
 const countInput=$('#f-installmentCount');
 const amountInput=$('#f-amount');
 const summary=$('#quotaSummary');
 const minus=$('#quotaMinus'),plus=$('#quotaPlus');
 function updateQuotaSuggestion(resetCount=false){
  const selectedLoan=loan(picker.value);
  const pending=pendingInstallmentsForPayment(selectedLoan);
  const max=Math.max(1,pending.length);
  countInput.max=String(max);
  const requested=resetCount?1:Math.trunc(Number(countInput.value)||1);
  const quantity=Math.max(1,Math.min(max,requested));
  countInput.value=String(quantity);
  minus.disabled=quantity<=1;
  plus.disabled=quantity>=max;
  const chosen=pending.slice(0,quantity);
  const suggested=paymentSuggestionForInstallments(selectedLoan,quantity);
  amountInput.value=suggested.toFixed(2);
  const installmentList=chosen.map(q=>`#${q.number}`).join(', ');
  summary.textContent=chosen.length?
    `Cuota${chosen.length===1?'':'s'} ${installmentList} · Total sugerido: ${money(suggested)} · Saldo del crédito: ${money(balance(selectedLoan))}`:
    'Este préstamo ya no tiene cuotas pendientes.';
 }
 minus.addEventListener('click',()=>{countInput.value=String(Number(countInput.value)-1);updateQuotaSuggestion()});
 plus.addEventListener('click',()=>{countInput.value=String(Number(countInput.value)+1);updateQuotaSuggestion()});
 countInput.addEventListener('change',()=>updateQuotaSuggestion());
 picker.addEventListener('change',()=>updateQuotaSuggestion(true));
 updateQuotaSuggestion(true);
}
function fileToDataURL(file){return new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=rej;r.readAsDataURL(file)})}
function addBase(){if(isDayClosed()){notify('Caja cerrada. Se abre a las 00:00 del día siguiente.');return}openModal('Agregar dinero a caja base',`<div class="formgrid">${field('Importe (R$) *','amount','','number',{required:true,attrs:'min="0.01" step="0.01"'})}${field('Fecha *','date',today(),'date',{required:true})}${field('Concepto','concept','Aporte a caja base','text',{full:true})}</div>`,'Agregar dinero',f=>{const amount=round(Number(f.get('amount')));if(isDayClosed()){notify('Caja cerrada. No se guardó el movimiento.');return}if(!Number.isFinite(amount)||amount<=0||!miCarteraStrictDate(f.get('date'))||f.get('date')>today()||isDayClosed(f.get('date'))){notify('Revisa el importe y la fecha: debe ser válida, no futura y estar abierta.');return}data.cashBase=round((Number(data.cashBase)||0)+amount);data.movements.push({id:id(),kind:'Aporte a caja base',amount,date:f.get('date'),concept:f.get('concept').trim()||'Aporte a caja base',createdAt:Date.now()});save();closeModal();render();notify('Dinero agregado a caja base')})}
function addMovement(){if(isDayClosed()){notify('Caja cerrada. Se abre a las 00:00 del día siguiente.');return}openModal('Movimiento de caja',`<div class="formgrid">${field('Tipo','kind','','select',{options:'<option>Ingreso</option><option>Egreso</option><option>Aporte a caja base</option>'})}${field('Importe (R$) *','amount','','number',{required:true,attrs:'min="0.01" step="0.01"'})}${field('Fecha *','date',today(),'date',{required:true})}${field('Concepto *','concept','','text',{required:true,full:true})}</div>`, 'Guardar movimiento',f=>{const amount=round(Number(f.get('amount'))),concept=f.get('concept').trim();if(isDayClosed()){notify('Caja cerrada. No se guardó el movimiento.');return}if(!Number.isFinite(amount)||amount<=0||!concept||!miCarteraStrictDate(f.get('date'))||f.get('date')>today()||isDayClosed(f.get('date'))){notify('Revisa importe, concepto y fecha: debe estar abierta y no ser futura.');return}const kind=f.get('kind');data.movements.push({id:id(),kind,amount,date:f.get('date'),concept,createdAt:Date.now()});if(kind==='Ingreso'||kind==='Aporte a caja base')data.cashBase=round((Number(data.cashBase)||0)+amount);else data.cashBase=round((Number(data.cashBase)||0)-amount);save();closeModal();render();notify('Movimiento guardado')})}
function closeCash(){if(isDayClosed()){notify('Ya cerraste la Caja de hoy. Se abre mañana a las 00:00.');render();return}
 const openedOnDay=today(),s=cashSummary();
 openModal('Cierre de caja · '+fmtDate(openedOnDay),cashCloseMarkup(s),'Guardar cierre',f=>{
 if(today()!==openedOnDay){closeModal();render();notify('Cambió el día: no puedes cerrar retroactivamente. Abre un nuevo cierre para hoy.');return}
 if(isDayClosed()){closeModal();render();notify('Ya existe un cierre para hoy.');return}
 const freshSummary=cashSummary();Object.assign(s,freshSummary);
 data.closes.push({id:id(),date:openedOnDay,closedAt:Date.now(),cashBase:s.base,collected:s.collected,count:s.count,missing:s.missing,expenses:s.expenses,income:s.income,loanCapital:s.loanCapital||0,adjustments:s.adjustments||0,newClients:s.newClients,notes:f.get('notes').trim()});
 if(!save()){data.closes.pop();return}
 closeModal();render();notify('Cierre guardado. Apertura automática: '+cashReopenLabel());
 })}
function detailClient(cid){const c=client(cid);if(!c)return;const ls=data.loans.filter(l=>l.clientId===cid);openModal(esc(c.name),`<div class="detailgrid"><div class="detailbox"><small>Teléfono</small><b>${esc(c.phone||'—')}</b></div><div class="detailbox"><small>Documento</small><b>${esc(c.document||'—')}</b></div><div class="detailbox"><small>Dirección</small><b>${esc(c.address||'—')}</b></div><div class="detailbox"><small>Referencia</small><b>${esc(c.reference||'—')}</b></div></div>${c.notes?`<div class="card" style="margin-top:10px"><div class="sub">Notas</div>${esc(c.notes)}</div>`:''}<div class="divider"></div><div class="cardtitle">Créditos de este cliente</div>${ls.length?ls.map(l=>`<div class="card"><div class="row"><div><div class="cardtitle">${esc(l.title)}</div><div class="sub">${esc(l.frequency)} · ${l.count} cuotas</div></div><b>${money(balance(l))}</b></div><div class="stickyactions">${btn('Ver crédito','loan-detail:'+l.id,'secondary')}${balance(l)>.009?btn('Cobrar','pay-loan:'+l.id,'primary'):''}</div></div>`).join(''):empty('Sin créditos','Este cliente aún no tiene créditos.')}`, 'Cerrar',null);}
function detailLoan(lid){const l=loan(lid);if(!l)return;const c=client(l.clientId),ps=data.payments.filter(p=>p.loanId===lid).sort((a,b)=>b.date.localeCompare(a.date)),dates=dueDates(l);openModal(esc(l.title),`<div class="sub">Cliente: <b>${esc(c?.name||'Cliente')}</b> · Inicio: ${fmtDate(l.startDate)}</div><div class="detailgrid" style="margin-top:12px"><div class="detailbox"><small>Capital</small><b>${money(l.principal)}</b></div><div class="detailbox"><small>Interés fijo</small><b>${Number(l.interest)}%</b></div><div class="detailbox"><small>Total a pagar</small><b>${money(total(l))}</b></div><div class="detailbox"><small>Saldo</small><b>${money(balance(l))}</b></div></div><div class="card" style="margin-top:12px"><div class="row"><span class="sub">Pagado hasta ahora</span><b>${money(paid(l.id))}</b></div><div class="progress"><i style="width:${Math.min(100,paid(l.id)/total(l)*100)}%"></i></div><div class="sub">${l.count} cuotas · ${esc(l.frequency)} · Cuota aproximada ${money(installment(l))}</div></div>${l.notes?`<p class="sub">${esc(l.notes)}</p>`:''}<div class="divider"></div><div class="cardtitle">Calendario de cuotas</div>${dates.map((d,i)=>`<div class="row" style="padding:9px 0;border-bottom:1px solid var(--line)"><div><b style="font-size:12px">Cuota ${i+1}</b><div class="sub">${fmtDate(d)}</div></div><div style="text-align:right"><b>${money(i===dates.length-1?Math.max(0,total(l)-installment(l)*(dates.length-1)):installment(l))}</b><div class="sub">${d<today()?'Vencida':d===today()?'Hoy':'Programada'}</div></div></div>`).join('')}<div class="divider"></div><div class="cardtitle">Historial de abonos</div>${ps.length?ps.map(p=>`<div class="card"><div class="row"><div><b>${fmtDate(p.date)}</b><div class="sub">${esc(p.note||'Abono')}${p.fileName?`<br>${esc(p.fileName)}`:''}</div>${p.receipt?`<a class="receiptlink" href="${safeReceipt(p.receipt)}" target="_blank" rel="noopener">Abrir comprobante</a>`:''}</div><strong>${money(p.amount)}</strong></div></div>`).join(''):empty('Sin abonos','Todavía no se han registrado pagos.')}`,'Cerrar',null)}
function clientPayments(cid){const c=client(cid),ps=data.payments.filter(p=>client(loan(p.loanId)?.clientId)?.id===cid).sort((a,b)=>b.date.localeCompare(a.date));openModal('Cobros · '+esc(c?.name||'Cliente'),ps.length?ps.map(p=>`<div class="card"><div class="row"><div><b>${fmtDate(p.date)}</b><div class="sub">${esc(loan(p.loanId)?.title||'Crédito')} · ${esc(p.note||'Abono')}</div>${p.receipt?`<a class="receiptlink" href="${safeReceipt(p.receipt)}" target="_blank" rel="noopener">Ver comprobante ${esc(p.fileName||'')}</a>`:''}</div><strong>${money(p.amount)}</strong></div><div class="stickyactions">${btn('Eliminar abono','delete-payment:'+p.id,'danger small')}</div></div>`).join(''):empty('Sin historial','No hay abonos para este cliente.'),'Cerrar',null)}
function clientMenu(cid){const c=client(cid);if(!c)return;openModal('Opciones de cliente',`<div class="card"><div class="cardtitle">${esc(c.name)}</div><div class="stickyactions">${btn('Editar datos','edit-client:'+cid,'secondary')}${btn('Crear crédito','add-loan-client:'+cid,'primary')}</div><div class="stickyactions">${btn('Ver cobros','payments-client:'+cid,'secondary')}${btn('Eliminar cliente','delete-client:'+cid,'danger')}</div></div><div class="note">Eliminar un cliente también eliminará sus créditos y abonos asociados. Esta acción no se puede deshacer.</div>`,'Cerrar',null)}
function loanMenu(lid){const l=loan(lid);if(!l)return;openModal('Opciones del crédito',`<div class="card"><div class="cardtitle">${esc(l.title)}</div><div class="stickyactions">${btn('Editar crédito','edit-loan:'+lid,'secondary')}${btn('Ver detalle','loan-detail:'+lid,'primary')}</div><div class="stickyactions">${balance(l)>.009?btn('Registrar abono','pay-loan:'+lid,'secondary'):''}${btn('Eliminar crédito','delete-loan:'+lid,'danger')}</div></div><div class="note">Eliminar un crédito también elimina su historial de abonos.</div>`,'Cerrar',null)}
function askDelete(message,callback){if(confirm(message)){callback();save();closeModal();render();notify('Registro eliminado')}}
function exportBackup(){const blob=new Blob([JSON.stringify({...data,backupCreatedAt:new Date().toISOString()},null,2)],{type:'application/json'});downloadBlob(blob,`MiCartera-copia-${today()}.json`);notify('Copia de seguridad preparada')}
function downloadBlob(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500)}
function backupIsValid(d){
 if(!d||typeof d!=='object'||!['clients','loans','payments','movements','closes'].every(k=>Array.isArray(d[k])&&d[k].length<=25000))return false;
 const isId=x=>typeof x==='string'&&/^[\w.:-]{1,100}$/.test(x);
 const num=x=>typeof x==='number'&&Number.isFinite(x)&&Math.abs(x)<1e12;
 const date=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x);
 const distinct=arr=>new Set(arr.map(x=>x.id)).size===arr.length;
 const cs=new Set(d.clients.map(x=>x.id)),ls=new Set(d.loans.map(x=>x.id));
 if(!num(d.cashBase)||!distinct(d.clients)||!distinct(d.loans)||!distinct(d.payments)||!distinct(d.movements)||!distinct(d.closes))return false;
 if(!d.clients.every(c=>c&&isId(c.id)&&typeof c.name==='string'&&c.name.length<=500))return false;
 if(!d.loans.every(l=>l&&isId(l.id)&&cs.has(l.clientId)&&num(l.principal)&&l.principal>0&&num(l.interest)&&l.interest>=0&&Number.isInteger(l.count)&&l.count>0&&l.count<=500&&date(l.startDate)&&['daily','weekly','fortnightly','monthly'].includes(l.frequency)))return false;
 if(!d.payments.every(p=>p&&isId(p.id)&&ls.has(p.loanId)&&num(p.amount)&&p.amount>0&&date(p.date)&&(!p.receipt||safeReceipt(p.receipt))))return false;
 if(!d.movements.every(m=>m&&isId(m.id)&&['Ajuste','Ingreso','Egreso','Aporte a caja base'].includes(m.kind)&&num(m.amount)&&date(m.date)))return false;
 if(!d.closes.every(c=>c&&isId(c.id)&&date(c.date)&&Number.isFinite(Number(c.closedAt||0))&&Number(c.closedAt||0)>=0&&Number(c.closedAt||0)<1e15))return false;
 return true;
}
function importBackup(){
 const inp=document.createElement('input');inp.type='file';inp.accept='.json,application/json';
 inp.onchange=()=>{const file=inp.files[0];if(!file)return;if(file.size>45*1024*1024){notify('El archivo de respaldo es demasiado grande');return}
 const r=new FileReader();r.onload=()=>{try{
 const d=JSON.parse(r.result);if(!backupIsValid(d))throw new Error('Formato incompatible o incompleto');
 if(!confirm('Esta restauración reemplazará TODOS los datos de este iPhone. ¿Continuar?'))return;
 const fresh={...emptyData(),clients:d.clients,loans:d.loans,payments:d.payments,movements:d.movements,closes:d.closes,cashBase:Number(d.cashBase)||0};
 if(!Number.isFinite(fresh.cashBase))throw new Error('Caja inválida');
 const prev=data;data=fresh;if(save()){render();notify('Cartera restaurada desde la copia')}else{data=prev}
 }catch(e){notify('No se pudo importar: usa una copia JSON exportada desde Mi Cartera iPhone')}};
 r.readAsText(file)};inp.click();
}
function wipeData(){
 const word=prompt('Se borrarán clientes, créditos, abonos, caja y cierres de ESTE iPhone. Para continuar escribe exactamente: confirmo');
 if(word!=='confirmo'){notify('No se borró nada. La palabra debe ser confirmo.');return}
 if(!confirm('ÚLTIMA CONFIRMACIÓN. Se perderán todos los datos locales si no tienes respaldo. ¿Restablecer a cero?'))return;
 const previous=data;data=emptyData();if(save()){closeModal();showTab('dashboard');notify('Mi Cartera restablecida a cero')}else{data=previous}
}
function installationHelp(){
 openModal('Instalar Mi Cartera en iPhone',`<div class="card"><div class="cardtitle">1. Abrir el enlace en Safari</div><p class="sub">Usa Safari y una dirección con HTTPS. La aplicación debe estar publicada; abrir un archivo HTML descargado no permite instalarla como PWA.</p></div><div class="card"><div class="cardtitle">2. Añadir a pantalla de inicio</div><p class="sub">Pulsa Compartir → Añadir a pantalla de inicio → Añadir. Abre Mi Cartera desde el nuevo icono.</p></div><div class="card"><div class="cardtitle">3. Independencia de datos</div><p class="sub">Cada iPhone empieza vacío. No hay usuarios ni sincronización. No importes en otro iPhone la copia de este dispositivo si quieres mantener carteras distintas.</p></div><div class="card"><div class="cardtitle">4. Guardar respaldo</div><p class="sub">En Ajustes, usa Exportar copia; guarda el JSON en Archivos/iCloud Drive o envíalo a un lugar seguro. Usa Importar copia para restaurar en un iPhone nuevo.</p></div><div class="note">El almacenamiento local de Safari/iOS puede perderse. Exporta una copia después de cada jornada de cobros.</div>`,'Cerrar',null);
}
function handleAction(action){if(action==='install-help'){installationHelp();return}if(action==='close-modal'){closeModal();return}if(action==='modal-backdrop'){return}if(action==='add-client'){closeModal();addClient();return}if(action==='add-loan'){closeModal();addLoan();return}if(action==='choose-payment'){closeModal();addPayment();return}if(action==='add-movement'){closeModal();addMovement();return}if(action==='add-base'){closeModal();addBase();return}if(action==='close-cash'){closeModal();closeCash();return}if(action==='export-backup'){exportBackup();return}if(action==='import-backup'){importBackup();return}if(action==='wipe-data'){wipeData();return}if(action.startsWith('client-detail:')){detailClient(action.slice(action.indexOf(':')+1));return}if(action.startsWith('client-menu:')){clientMenu(action.slice(action.indexOf(':')+1));return}if(action.startsWith('edit-client:')){const c=client(action.slice(action.indexOf(':')+1));closeModal();if(c)addClient(c);return}if(action.startsWith('add-loan-client:')){const cid=action.slice(action.indexOf(':')+1);closeModal();addLoan(null,cid);return}if(action.startsWith('delete-client:')){const cid=action.slice(action.indexOf(':')+1),c=client(cid);if(c&& !isDayClosed())askDelete(`¿Eliminar a ${c.name}, todos sus créditos y abonos? La Caja se ajustará automáticamente.`,()=>{data.loans.filter(l=>l.clientId===cid).map(l=>l.id).forEach(removeLoanAndPayments);data.clients=data.clients.filter(x=>x.id!==cid)});else if(isDayClosed())notify('Caja cerrada hasta las 00:00 del día siguiente.');return}if(action.startsWith('loan-detail:')){detailLoan(action.slice(action.indexOf(':')+1));return}if(action.startsWith('loan-menu:')){loanMenu(action.slice(action.indexOf(':')+1));return}if(action.startsWith('edit-loan:')){const l=loan(action.slice(action.indexOf(':')+1));closeModal();if(l)addLoan(l);return}if(action.startsWith('delete-loan:')){const lid=action.slice(action.indexOf(':')+1),l=loan(lid);if(isDayClosed()){notify('Caja cerrada hasta las 00:00 del día siguiente.');return}if(l){const delta=round(Number(l.principal)-paid(lid));askDelete(`¿Eliminar el crédito «${l.title}» y TODOS sus abonos? Capital: ${money(l.principal)}, cobrado: ${money(paid(lid))}. Cambio neto en Caja: ${money(delta)}.`,()=>removeLoanAndPayments(lid))}return}if(action.startsWith('pay-loan:')){const lid=action.slice(action.indexOf(':')+1);closeModal();addPayment(lid);return}if(action.startsWith('pay-client:')){const cid=action.slice(action.indexOf(':')+1);closeModal();addPayment(null,cid);return}if(action.startsWith('payments-client:')){clientPayments(action.slice(action.indexOf(':')+1));return}if(action.startsWith('delete-payment:')){const pid=action.slice(action.indexOf(':')+1),payment=data.payments.find(p=>p.id===pid);if(isDayClosed()){notify('Caja cerrada hasta las 00:00 del día siguiente.');return}if(payment)askDelete(`¿Eliminar este abono de ${money(payment.amount)}? Caja disminuirá ese valor y el saldo pendiente aumentará.`,()=>removePayment(pid));return}if(action.startsWith('delete-movement:')){const mid=action.slice(action.indexOf(':')+1),m=data.movements.find(x=>x.id===mid);if(isDayClosed()){notify('Caja cerrada hasta las 00:00 del día siguiente.');return}if(m&&(m.system||m.loanId)){notify('Este movimiento forma parte de un crédito o un ajuste contable. Edita el crédito en su pestaña.');return}if(m)askDelete('¿Eliminar este movimiento? La Caja se ajustará.',()=>removeMovement(mid));return}}
document.addEventListener('click',e=>{if($('#activeForm')?.dataset.busy==='1'){e.preventDefault();e.stopImmediatePropagation();notify('Espera a que termine el guardado.');}},true);
document.addEventListener('click',e=>{const el=e.target.closest('[data-action]');if(!el)return;handleAction(el.dataset.action)});
$('#backupQuick').addEventListener('click',()=>exportBackup());$('#todayLabel').textContent=new Intl.DateTimeFormat('es',{weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(new Date());
if('serviceWorker'in navigator && (location.protocol==='https:'||location.hostname==='localhost')){navigator.serviceWorker.register('./sw.js').catch(()=>{})}
render();
