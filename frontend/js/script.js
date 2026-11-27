'use strict';
/* ===== Helpers ===== */
const DB_KEY='cbms_db',SESSION_KEY='cbms_session';
const API_TOKEN_KEY='cbms_api_token',API_USER_KEY='cbms_api_user';
const API_URL='http://localhost:5000/api';
async function api(path,options={}){
  const token=localStorage.getItem(API_TOKEN_KEY);
  const headers={'Content-Type':'application/json',...(options.headers||{})};
  if(token)headers.Authorization=`Bearer ${token}`;
  const response=await fetch(API_URL+path,{...options,headers});
  const body=await response.json().catch(()=>({success:false,message:'The server returned an invalid response.'}));
  if(!response.ok)throw new Error(body.message||'The request failed.');
  return body.data;
}
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const isoDate=d=>new Date(d.getTime()-d.getTimezoneOffset()*6e4).toISOString().slice(0,10);
const today=()=>isoDate(new Date());
const addDays=n=>{const d=new Date();d.setDate(d.getDate()+n);return isoDate(d)};
const fmtDate=s=>new Date(s+'T00:00').toLocaleDateString('en-IN',{weekday:'short',day:'numeric',month:'short'});
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=p=>p+Date.now().toString(36)+Math.random().toString(36).slice(2,5);
const initials=n=>n.replace(/^(Dr\.|Prof\.)\s/,'').split(' ').map(w=>w[0]).slice(0,2).join('').toUpperCase();
const badge=(t,c='')=>`<span class="badge ${c}">${esc(t)}</span>`;
const Pages={};

/* ===== Demo data (swap for API calls when Node/Express/MongoDB arrives) ===== */
function seed(){
  const routes=[['r1','Vijay Nagar – College','Vijay Nagar'],['r2','Palasia – College','Palasia'],['r3','Rajwada – College','Rajwada']].map(([id,name,start])=>({id,name,start,end:'College Campus'}));
  const buses=[['b1','MP09-BUS-101','r1',40,'07:30','Ramesh Yadav'],['b2','MP09-BUS-102','r1',36,'07:50','Sunil Patel'],['b3','MP09-BUS-201','r2',40,'07:20','Mohan Singh'],['b4','MP09-BUS-202','r2',32,'07:40','Dinesh Rathore'],['b5','MP09-BUS-203','r2',40,'08:00','Kailash Joshi'],['b6','MP09-BUS-301','r3',40,'07:30','Arvind Mishra']].map(([id,number,routeId,capacity,departure,driver])=>({id,number,routeId,capacity,departure,driver}));
  const stops=['Vijay Nagar Square','Scheme 54','Bombay Hospital','Palasia Square','Geeta Bhawan','Bhawarkuan','Rajwada','Sarafa Bazar','Regal Square'].map((name,i)=>({id:'s'+(i+1),name,routeId:'r'+(Math.floor(i/3)+1),time:['07:00','07:10','07:20'][i%3]}));
  const F=['Rahul','Priya','Aman','Neha','Karan','Sneha','Vikas','Anjali','Rohit','Pooja','Harsh','Isha'],L=['Verma','Sharma','Gupta','Patel','Singh','Joshi','Yadav','Mehta','Jain'],D=['CSE','ECE','ME','Civil','IT'];
  const users=[{id:'u0',name:'Admin Office',email:'`admin@college.edu`',password:'admin@123',role:'admin',phone:'9800000000',dept:'Transport Office',stopId:''}];
  const phone=i=>'98'+String(26000000+i*7919);
  for(let i=0;i<36;i++){const f=F[i%12],l=L[(i*5+Math.floor(i/12))%9];users.push({id:'u'+(i+1),name:`${f} ${l}`,email:i<12?`${f.toLowerCase()}@college.edu`:`${f.toLowerCase()}.${l.toLowerCase()}@college.edu`,password:'student123',role:'student',phone:phone(i),dept:D[i%5],stopId:'s'+(i%9+1)})}
  ['Dr. Anita Sharma','Prof. Suresh Nair','Dr. Meena Kulkarni','Prof. Rajesh Iyer'].forEach((n,i)=>users.push({id:'u'+(100+i),name:n,email:n.split(' ').pop().toLowerCase()+'@college.edu',password:'faculty123',role:'faculty',phone:phone(50+i),dept:D[i],stopId:'s'+(i*2+1)}));
  const bookings=[];let k=0;
  users.filter(u=>u.role!=='admin').forEach((u,i)=>{
    if(i%3===2)return;
    const bs=buses.filter(b=>b.routeId===stops.find(s=>s.id===u.stopId).routeId);
    [0,1].forEach(off=>{
      if(off&&i%2)return;
      const date=addDays(off),bus=bs[(i+off)%bs.length];let seat=(i*5+off*3)%bus.capacity+1;
      while(bookings.some(b=>b.busId===bus.id&&b.date===date&&b.seat===seat))seat=seat%bus.capacity+1;
      bookings.push({id:'k'+(++k),userId:u.id,busId:bus.id,date,seat,status:'confirmed',createdAt:new Date().toISOString()});
    });
  });
  return{routes,buses,stops,users,bookings};
}
const DB={
  load(){let d=null;try{d=JSON.parse(localStorage.getItem(DB_KEY))}catch{}if(!d){d=seed();localStorage.setItem(DB_KEY,JSON.stringify(d))}return d},
  save(){localStorage.setItem(DB_KEY,JSON.stringify(db))},
  reset(){localStorage.removeItem(DB_KEY);location.reload()}
};
const db=DB.load();
const byId=(t,id)=>db[t].find(x=>x.id===id);
const routeName=id=>byId('routes',id)?.name||'—';
const stopName=id=>byId('stops',id)?.name||'Unassigned';
const busesOn=rid=>db.buses.filter(b=>b.routeId===rid);
const taken=(busId,date)=>db.bookings.filter(b=>b.busId===busId&&b.date===date&&b.status==='confirmed');
const myPlan=u=>{const stop=byId('stops',u.stopId),route=stop&&byId('routes',stop.routeId);return{stop,route,buses:route?busesOn(route.id):[]}};

/* ===== Booking logic (returns an error string, or null on success) ===== */
function book(userId,busId,date,seat){
  const u=byId('users',userId),bus=byId('buses',busId),{route}=myPlan(u);
  if(!bus)return'Select a bus.';
  if(date<today())return'You cannot book a past date.';
  if(!route||route.id!==bus.routeId)return'This bus does not run on the passenger’s assigned route.';
  if(!Number.isInteger(seat)||seat<1||seat>bus.capacity)return`Seat number must be between 1 and ${bus.capacity}.`;
  if(db.bookings.some(b=>b.userId===userId&&b.date===date&&b.status==='confirmed'))return'This person already has a booking for that date.';
  if(taken(busId,date).some(b=>b.seat===seat))return`Seat ${seat} was just taken. Pick another seat.`;
  db.bookings.push({id:uid('k'),userId,busId,date,seat,status:'confirmed',createdAt:new Date().toISOString()});
  DB.save();return null;
}
function cancelBooking(id){const b=byId('bookings',id);if(b){b.status='cancelled';DB.save()}}

/* ===== Auth + role-based navigation ===== */
const HOME={admin:'admin-dashboard.html',student:'student-dashboard.html',faculty:'faculty-dashboard.html'};
const ACCESS={'admin-dashboard':['admin'],'student-dashboard':['student'],'faculty-dashboard':['faculty'],buses:['admin'],routes:['admin'],stops:['admin'],booking:['student','faculty'],history:['student','faculty'],profile:['admin','student','faculty']};
const userNav=h=>[['Dashboard','fa-gauge',h],['Book a seat','fa-chair','booking.html'],['Booking history','fa-clock-rotate-left','history.html'],['Profile','fa-user','profile.html']];
const NAV={
  admin:[['Dashboard','fa-gauge','admin-dashboard.html'],['Students','fa-user-graduate','admin-dashboard.html#students'],['Faculty','fa-chalkboard-user','admin-dashboard.html#faculty'],['Buses','fa-bus','buses.html'],['Routes','fa-route','routes.html'],['Stops','fa-location-dot','stops.html'],['Bookings','fa-ticket','admin-dashboard.html#bookings'],['Reports','fa-chart-column','admin-dashboard.html#reports'],['Profile','fa-user','profile.html']],
  student:userNav('student-dashboard.html'),faculty:userNav('faculty-dashboard.html')
};
const getUser=()=>{
  const apiUser=localStorage.getItem(API_USER_KEY);
  if(apiUser){try{return JSON.parse(apiUser)}catch{}}
  return byId('users',localStorage.getItem(SESSION_KEY));
};
const logout=()=>{
  localStorage.removeItem(SESSION_KEY);
  localStorage.removeItem(API_TOKEN_KEY);
  localStorage.removeItem(API_USER_KEY);
  location.href='../index.html';
};

function renderSidebar(){
  const u=getUser(),file=location.pathname.split('/').pop(),h=location.hash;
  $('#sidebar').innerHTML=`<div class="brand"><i class="fa-solid fa-bus-simple"></i>CampusRide</div><nav aria-label="Main">${NAV[u.role].map(([l,i,href])=>`<a href="${href}" class="${href===file+h||(href===file&&(!h||h==='#overview'))?'active':''}"><i class="fa-solid ${i}"></i>${l}</a>`).join('')}</nav><button class="logout" id="logout"><i class="fa-solid fa-right-from-bracket"></i>Log out</button>`;
  $('#logout').onclick=logout;
}
function renderShell(){
  const u=getUser();
  $('#topbar').innerHTML=`<button class="menu-btn" aria-label="Menu" id="menu"><i class="fa-solid fa-bars"></i></button><span class="today-chip"><i class="fa-regular fa-calendar"></i> ${fmtDate(today())}</span><div class="who"><div><strong>${esc(u.name)}</strong><small>${u.role}</small></div><span class="avatar">${initials(u.name)}</span></div>`;
  renderSidebar();
  $('#menu').onclick=()=>$('#sidebar').classList.toggle('open');
  $('#sidebar').addEventListener('click',e=>{if(e.target.closest('nav a'))$('#sidebar').classList.remove('open')});
  addEventListener('hashchange',renderSidebar);
}

/* ===== UI helpers ===== */
function toast(msg,type='success'){
  let w=$('.toast-wrap');if(!w){w=document.createElement('div');w.className='toast-wrap';document.body.append(w)}
  const t=document.createElement('div');t.className='toast '+type;t.setAttribute('role','status');t.textContent=msg;w.append(t);setTimeout(()=>t.remove(),3200);
}
function modal(title,body){
  closeModal();const m=document.createElement('div');m.className='modal-bg';
  m.innerHTML=`<div class="modal" role="dialog" aria-modal="true"><header><h2>${title}</h2><button class="icon-btn" data-close aria-label="Close">✕</button></header><div class="modal-body">${body}</div></div>`;
  m.addEventListener('click',e=>{if(e.target===m||e.target.closest('[data-close]'))closeModal()});document.body.append(m);return m;
}
const closeModal=()=>$$('.modal-bg').forEach(m=>m.remove());
function confirmBox(msg,yes,label='Confirm',keep='Go back'){
  const m=modal('Please confirm',`<p>${msg}</p><div class="form-actions" style="margin-top:20px"><button class="btn ghost" data-close>${keep}</button><button class="btn danger" id="yes">${label}</button></div>`);
  $('#yes',m).onclick=()=>{closeModal();yes()};
}
function fieldHTML(f,val){
  const v=val??'',attrs=`name="${f.n}" ${f.min!=null?`min="${f.min}"`:''} ${f.max!=null?`max="${f.max}"`:''} placeholder="${f.ph||''}"`;
  const input=f.t==='select'?`<select ${attrs}>${f.opts().map(([k,l])=>`<option value="${esc(k)}" ${k==v?'selected':''}>${esc(l)}</option>`).join('')}</select>`:`<input type="${f.t||'text'}" value="${esc(v)}" ${attrs}>`;
  return`<label class="field"><span>${f.l}</span>${input}<small class="err"></small></label>`;
}
function validate(form,fields){
  let ok=true;const data={};
  fields.forEach(f=>{
    const el=form.elements[f.n],v=el.value.trim();let err='';
    if(f.req!==false&&!v)err=`${f.l} is required.`;
    else if(f.t==='email'&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v))err='Enter a valid email address.';
    else if(f.t==='tel'&&v&&!/^\d{10}$/.test(v))err='Enter a 10-digit phone number.';
    else if(f.t==='password'&&v&&v.length<6)err='Use at least 6 characters.';
    else if(f.t==='number'&&(isNaN(v)||+v<f.min||+v>f.max))err=`${f.l} must be between ${f.min} and ${f.max}.`;
    else if(f.t==='date'&&f.min&&v<f.min)err='Choose today or a later date.';
    const box=el.closest('.field');box.classList.toggle('invalid',!!err);$('.err',box).textContent=err;
    if(err)ok=false;data[f.n]=f.t==='number'?+v:v;
  });
  return ok?data:null;
}
function openForm(title,fields,row,onSave,submitLabel='Save changes'){
  const m=modal(title,`<form novalidate><div class="form-err"></div><div class="two">${fields.map(f=>fieldHTML(f,row?.[f.n])).join('')}</div><div class="form-actions"><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn">${submitLabel}</button></div></form>`);
  $('form',m).onsubmit=e=>{e.preventDefault();const data=validate(e.target,fields);if(!data)return;const err=onSave(data);if(err)$('.form-err',m).textContent=err;else closeModal()};
}
/* Generic table with add/edit/delete: used by buses, routes, stops, students, faculty, bookings */
function crud(el,cfg){
  const draw=()=>{
    const rows=cfg.rows();
    el.innerHTML=`<div class="panel"><div class="panel-head"><h2>${cfg.title} (${rows.length})</h2><div class="tools"><input class="search" type="search" placeholder="Search…" aria-label="Search"><button class="btn" id="add"><i class="fa-solid fa-plus"></i>${cfg.addLabel||'Add new'}</button></div></div><div class="table-wrap"><table><thead><tr>${cfg.cols.map(c=>`<th>${c[0]}</th>`).join('')}<th>Actions</th></tr></thead><tbody>${rows.map(r=>`<tr data-id="${r.id}">${cfg.cols.map(c=>`<td>${c[1](r)}</td>`).join('')}<td class="actions">${cfg.noEdit?'':'<button class="icon-btn" data-edit aria-label="Edit"><i class="fa-solid fa-pen"></i></button>'}<button class="icon-btn danger" data-del aria-label="${cfg.delLabel||'Delete'}" title="${cfg.delLabel||'Delete'}"><i class="fa-solid ${cfg.noEdit?'fa-ban':'fa-trash'}"></i></button></td></tr>`).join('')||`<tr><td colspan="99" class="empty">Nothing here yet. Use “${cfg.addLabel||'Add new'}” to create the first record.</td></tr>`}</tbody></table></div></div>`;
    $('.search',el).oninput=e=>$$('tbody tr',el).forEach(tr=>tr.hidden=!tr.textContent.toLowerCase().includes(e.target.value.toLowerCase()));
    $('#add',el).onclick=()=>openForm(cfg.addLabel||'Add new',cfg.fields,null,save(null),'Add');
    $$('tr[data-id]',el).forEach(tr=>{
      const row=byId(cfg.table,tr.dataset.id);
      tr.querySelector('[data-edit]')?.addEventListener('click',()=>openForm('Edit record',cfg.fields,row,save(row)));
      tr.querySelector('[data-del]').addEventListener('click',()=>{
        const block=cfg.guard?.(row);if(block)return toast(block,'error');
        confirmBox(cfg.delMsg||'Delete this record? This cannot be undone.',()=>{
          if(cfg.onDelete)cfg.onDelete(row);else{db[cfg.table]=db[cfg.table].filter(x=>x.id!==row.id);cfg.cascade?.(row)}
          DB.save();toast(cfg.delDone||'Record deleted');draw();
        },cfg.delLabel||'Delete');
      });
    });
  };
  const save=row=>data=>{
    const err=cfg.before?.(data,row);if(err)return err;
    if(cfg.onAdd&&!row){const e=cfg.onAdd(data);if(e)return e}
    else if(row)Object.assign(row,data);
    else{db[cfg.table].push({id:uid(cfg.table[0]),...cfg.defaults,...data});DB.save()}
    DB.save();toast(row?'Changes saved':'Record added');draw();
  };
  draw();
}

/* ===== Shared user panel (student + faculty) ===== */
function bindCancel(root,after){
  root.addEventListener('click',e=>{const b=e.target.closest('[data-cancel]');if(!b)return;
    confirmBox('Cancel this seat booking? The seat will be released for others.',()=>{cancelBooking(b.dataset.cancel);toast('Booking cancelled');after()},'Cancel booking','Keep booking')});
}
const upcoming=u=>db.bookings.filter(b=>b.userId===u.id&&b.status==='confirmed'&&b.date>=today()).sort((a,b)=>a.date.localeCompare(b.date));
const noStop=()=>`<div class="panel empty"><p>You have no bus stop assigned yet. Ask the transport office to assign one.</p></div>`;

function userDashboard(){
  const u=getUser(),{stop,route,buses}=myPlan(u),main=$('#main'),t=today();
  const draw=()=>{
    const next=upcoming(u);
    main.innerHTML=`<div class="page-head"><div><h1>Good day, ${esc(u.name.replace(/^(Dr\.|Prof\.)\s/,'').split(' ')[0])}</h1><p>${esc(u.dept)} department</p></div><a class="btn" href="booking.html"><i class="fa-solid fa-chair"></i>Book a seat</a></div>
    ${!stop?noStop():`<div class="grid">
      <div class="card"><div class="ic"><i class="fa-solid fa-route"></i></div><div><b class="sm-val">${esc(route.name)}</b><span>Assigned route</span></div></div>
      <div class="card"><div class="ic"><i class="fa-solid fa-location-dot"></i></div><div><b class="sm-val">${esc(stop.name)}</b><span>Pickup at ${stop.time}</span></div></div>
      <div class="card"><div class="ic"><i class="fa-solid fa-bus"></i></div><div><b>${buses.length}</b><span>Bus${buses.length>1?'es':''} on your route</span></div></div>
      <div class="card"><div class="ic"><i class="fa-solid fa-ticket"></i></div><div><b>${next.length}</b><span>Upcoming booking${next.length===1?'':'s'}</span></div></div></div>
    <section class="panel"><div class="panel-head"><h2>Buses on your route</h2></div><div class="table-wrap"><table><thead><tr><th>Bus</th><th>Departure</th><th>Driver</th><th>Seats left today</th><th></th></tr></thead><tbody>${buses.map(b=>{const left=b.capacity-taken(b.id,t).length;return`<tr><td><strong>${esc(b.number)}</strong></td><td>${b.departure}</td><td>${esc(b.driver)}</td><td>${badge(left+' of '+b.capacity,left?'ok':'bad')}</td><td><a class="btn sm ghost" href="booking.html">View seats</a></td></tr>`}).join('')}</tbody></table></div></section>
    <section class="panel"><div class="panel-head"><h2>Upcoming bookings</h2></div><div class="list">${next.map(b=>{const bus=byId('buses',b.busId);return`<div class="list-item"><div><strong>${fmtDate(b.date)}: seat ${b.seat}</strong><small>${esc(bus.number)}, departs ${bus.departure}</small></div><button class="btn sm danger" data-cancel="${b.id}">Cancel</button></div>`}).join('')||'<p class="empty">No upcoming bookings. Reserve a seat for tomorrow’s ride.</p>'}</div></section>`}`;
  };
  bindCancel(main,draw);draw();
}

function bookingPage(){
  const u=getUser(),{stop,route,buses}=myPlan(u),main=$('#main');
  if(!buses.length){main.innerHTML=`<div class="page-head"><h1>Book a seat</h1></div>${noStop()}`;return}
  const st={date:today(),busId:buses[0].id,seat:null};
  const draw=()=>{
    const bus=byId('buses',st.busId),set=new Map(taken(bus.id,st.date).map(b=>[b.seat,b.userId])),mine=db.bookings.find(b=>b.userId===u.id&&b.date===st.date&&b.status==='confirmed');
    const mineBus=mine&&byId('buses',mine.busId),free=bus.capacity-set.size;
    let seats='';for(let i=1;i<=bus.capacity;i++){
      if((i-1)%4===2)seats+='<span class="aisle"></span>';
      const bk=set.has(i),cls=bk?'booked':st.seat===i?'selected':'available';
      seats+=`<button class="seat ${cls} ${set.get(i)===u.id?'mine':''}" data-seat="${i}" ${bk?'disabled':''} aria-label="Seat ${i}, ${cls}" title="${set.get(i)===u.id?'Your seat':''}">${i}</button>`;
    }
    main.innerHTML=`<div class="page-head"><div><h1>Book a seat</h1><p>${esc(route.name)}, boarding at ${esc(stop.name)} (${stop.time})</p></div></div>
    <div class="split"><section class="panel">
      <div class="inline-ctl"><label>Travel date<select id="date">${[0,1,2].map(n=>`<option value="${addDays(n)}" ${addDays(n)===st.date?'selected':''}>${n?fmtDate(addDays(n)):'Today, '+fmtDate(addDays(0))}</option>`).join('')}</select></label>
      <label>Bus<select id="bus">${buses.map(b=>`<option value="${b.id}" ${b.id===st.busId?'selected':''}>${esc(b.number)}, ${b.departure}</option>`).join('')}</select></label></div>
      ${mine?`<div class="notice"><span>You hold seat <strong>${mine.seat}</strong> on ${esc(mineBus.number)} for this date.</span><button class="btn sm danger" data-cancel="${mine.id}">Cancel booking</button></div>`:''}
      <div class="legend"><span><i class="lg-available"></i>Available</span><span><i class="lg-booked"></i>Booked</span><span><i class="lg-selected"></i>Selected</span></div>
      <div class="bus-shell"><div class="bus-front"><span>Front</span><span><i class="fa-solid fa-van-shuttle"></i> Driver</span></div><div class="seatmap">${seats}</div></div></section>
    <aside class="panel summary"><h2>Trip summary</h2><dl><dt>Bus number</dt><dd>${esc(bus.number)}</dd><dt>Route</dt><dd>${esc(route.name)}</dd><dt>Departure</dt><dd>${bus.departure}</dd><dt>Total seats</dt><dd>${bus.capacity}</dd><dt>Available</dt><dd style="color:var(--ok)">${free}</dd><dt>Booked</dt><dd style="color:var(--bad)">${set.size}</dd><dt>Your seat</dt><dd>${st.seat??'Not selected'}</dd></dl>
      <button class="btn" id="confirm" style="width:100%" ${st.seat&&!mine?'':'disabled'}><i class="fa-solid fa-check"></i>Confirm booking</button></aside></div>`;
    $('#date').onchange=e=>{st.date=e.target.value;st.seat=null;draw()};
    $('#bus').onchange=e=>{st.busId=e.target.value;st.seat=null;draw()};
    $$('.seat.available,.seat.selected',main).forEach(s=>s.onclick=()=>{if(mine)return toast('You already have a booking for this date. Cancel it to pick another seat.','error');st.seat=+s.dataset.seat;draw()});
    $('#confirm').onclick=()=>{const seat=st.seat,err=book(u.id,st.busId,st.date,seat);if(err)toast(err,'error');else toast(`Seat ${seat} booked on ${bus.number}`);st.seat=null;draw()};
  };
  bindCancel(main,draw);draw();
}

function historyPage(){
  const u=getUser(),main=$('#main');let filter='all';
  const draw=()=>{
    const rows=db.bookings.filter(b=>b.userId===u.id&&(filter==='all'||b.status===filter)).sort((a,b)=>b.date.localeCompare(a.date)||b.createdAt.localeCompare(a.createdAt));
    main.innerHTML=`<div class="page-head"><div><h1>Booking history</h1><p>Every seat you have reserved or cancelled.</p></div><label class="inline-ctl" style="margin:0"><select id="f" aria-label="Filter"><option value="all">All bookings</option><option value="confirmed" ${filter==='confirmed'?'selected':''}>Confirmed</option><option value="cancelled" ${filter==='cancelled'?'selected':''}>Cancelled</option></select></label></div>
    <div class="panel"><div class="table-wrap"><table><thead><tr><th>Date</th><th>Bus</th><th>Route</th><th>Seat</th><th>Status</th><th>Booked on</th><th></th></tr></thead><tbody>${rows.map(b=>{const bus=byId('buses',b.busId);return`<tr><td>${fmtDate(b.date)}</td><td>${esc(bus?.number)}</td><td>${esc(routeName(bus?.routeId))}</td><td><strong>${b.seat}</strong></td><td>${badge(b.status,b.status==='confirmed'?'ok':'bad')}</td><td>${new Date(b.createdAt).toLocaleDateString('en-IN')}</td><td>${b.status==='confirmed'&&b.date>=today()?`<button class="btn sm danger" data-cancel="${b.id}">Cancel</button>`:''}</td></tr>`}).join('')||'<tr><td colspan="7" class="empty">No bookings found for this filter.</td></tr>'}</tbody></table></div></div>`;
    $('#f').onchange=e=>{filter=e.target.value;draw()};
  };
  bindCancel(main,draw);draw();
}

function profilePage(){
  const u=getUser(),{stop,route}=myPlan(u),main=$('#main');
  const fields=[{n:'name',l:'Full name'},{n:'phone',l:'Phone',t:'tel',ph:'10 digits'},{n:'password',l:'New password',t:'password',req:false,ph:'Leave blank to keep current'}];
  main.innerHTML=`<div class="page-head"><div><h1>My profile</h1><p>Your details and travel assignment.</p></div></div><div class="split">
  <section class="panel"><h2 style="margin-bottom:16px">Edit details</h2><form id="pf" novalidate><div class="two">${fields.map(f=>fieldHTML(f,f.n==='password'?'':u[f.n])).join('')}</div><button class="btn">Save changes</button></form></section>
  <aside class="panel summary"><div class="person" style="margin-bottom:6px"><span class="avatar">${initials(u.name)}</span><div><strong>${esc(u.name)}</strong><br>${badge(u.role)}</div></div>
  <dl><dt>Email</dt><dd>${esc(u.email)}</dd><dt>Department</dt><dd>${esc(u.dept)}</dd>${u.role!=='admin'?`<dt>Route</dt><dd>${esc(route?.name||'—')}</dd><dt>Stop</dt><dd>${esc(stop?.name||'Unassigned')}</dd>`:''}</dl></aside></div>`;
  $('#pf').onsubmit=e=>{e.preventDefault();const d=validate(e.target,fields);if(!d)return;u.name=d.name;u.phone=d.phone;if(d.password)u.password=d.password;DB.save();toast('Profile updated');profilePage();renderShell()};
}
Pages['booking']=bookingPage;Pages['history']=historyPage;Pages['profile']=profilePage;Pages._userDashboard=userDashboard;

/* ===== Login page ===== */
function initLogin(){
  const cur=getUser();if(cur)return location.replace('pages/'+HOME[cur.role]);
  let role='student';const form=$('#login');
  $$('.role-tabs button').forEach(b=>b.onclick=()=>{role=b.dataset.role;$$('.role-tabs button').forEach(x=>x.classList.toggle('on',x===b))});
  form.onsubmit=async e=>{
    e.preventDefault();
    const d=validate(form,[{n:'email',l:'Email',t:'email'},{n:'password',l:'Password'}]);if(!d)return;
    try{
      const result=await api('/auth/login',{method:'POST',body:JSON.stringify(d)});
      if(result.user.role!==role){
        $('.form-err').textContent=`This account is not registered as ${role}.`;
        return;
      }
      localStorage.setItem(API_TOKEN_KEY,result.token);
      localStorage.setItem(API_USER_KEY,JSON.stringify(result.user));
      localStorage.removeItem(SESSION_KEY);
      location.href='pages/'+HOME[result.user.role];
    }catch(error){
      $('.form-err').textContent=error.message;
    }
  };
}

document.addEventListener('DOMContentLoaded',()=>{
  const page=document.body.dataset.page;
  if(page==='login')return initLogin();
  const u=getUser();
  if(!u)return location.replace('../index.html');
  if(!ACCESS[page].includes(u.role))return location.replace(HOME[u.role]);
  renderShell();Pages[page]?.();
});
