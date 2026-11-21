'use strict';
const bars=items=>`<div class="bars">${items.map(([l,v,max,txt])=>`<div class="bar-row"><span>${esc(l)}</span><div class="meter"><i style="width:${max?Math.round(v/max*100):0}%"></i></div><b>${txt??v}</b></div>`).join('')}</div>`;
const confirmed=()=>db.bookings.filter(b=>b.status==='confirmed');
const stopOpts=()=>[['','Unassigned'],...db.stops.map(s=>[s.id,`${s.name} (${routeName(s.routeId)})`])];
const routeOpts=()=>db.routes.map(r=>[r.id,r.name]);

/* ---- Dashboard tabs: overview, students, faculty, bookings, reports ---- */
Pages['admin-dashboard']=()=>{
  const main=$('#main');
  const tabs={overview,students:()=>userTab('student'),faculty:()=>userTab('faculty'),bookings:bookingsTab,reports};
  const render=()=>(tabs[(location.hash||'#overview').slice(1)]||overview)();
  addEventListener('hashchange',render);render();

  function overview(){
    const t=today(),td=confirmed().filter(b=>b.date===t),cap=db.buses.reduce((s,b)=>s+b.capacity,0),count=r=>db.users.filter(u=>u.role===r).length;
    const stats=[['Students','fa-user-graduate',count('student')],['Faculty','fa-chalkboard-user',count('faculty')],['Buses','fa-bus',db.buses.length],['Routes','fa-route',db.routes.length],['Bookings today','fa-ticket',td.length],['Seat utilisation','fa-gauge-high',(cap?Math.round(td.length/cap*100):0)+'%']];
    const recent=[...db.bookings].sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).slice(0,6);
    main.innerHTML=`<div class="page-head"><div><h1>Admin dashboard</h1><p>Today’s transport at a glance.</p></div><a class="btn" href="#bookings"><i class="fa-solid fa-plus"></i>New booking</a></div>
    <div class="grid">${stats.map(([l,i,v])=>`<div class="card"><div class="ic"><i class="fa-solid ${i}"></i></div><div><b>${v}</b><span>${l}</span></div></div>`).join('')}</div>
    <div class="split"><section class="panel"><h2 style="margin-bottom:14px">Today’s occupancy by bus</h2>${bars(db.buses.map(b=>[b.number,taken(b.id,t).length,b.capacity,`${taken(b.id,t).length}/${b.capacity}`]))}</section>
    <aside class="panel"><h2 style="margin-bottom:14px">Latest bookings</h2><div class="list">${recent.map(b=>`<div class="list-item"><div><strong>${esc(byId('users',b.userId)?.name)}</strong><small>${esc(byId('buses',b.busId)?.number)}, seat ${b.seat}, ${fmtDate(b.date)}</small></div>${badge(b.status,b.status==='confirmed'?'ok':'bad')}</div>`).join('')}</div></aside></div>`;
  }
  function userTab(role){
    const label=role==='student'?'Student':'Faculty';
    crud(main,{table:'users',title:label+' management',addLabel:'Add '+label.toLowerCase(),defaults:{role},rows:()=>db.users.filter(u=>u.role===role),
      cols:[['Name',u=>`<div class="person"><span class="avatar">${initials(u.name)}</span><strong>${esc(u.name)}</strong></div>`],['Email',u=>esc(u.email)],['Department',u=>esc(u.dept)],['Assigned stop',u=>esc(stopName(u.stopId))],['Route',u=>esc(routeName(byId('stops',u.stopId)?.routeId))]],
      fields:[{n:'name',l:'Full name'},{n:'email',l:'Email',t:'email'},{n:'phone',l:'Phone',t:'tel',ph:'10 digits'},{n:'dept',l:'Department'},{n:'password',l:'Password',t:'password'},{n:'stopId',l:'Assigned stop',t:'select',opts:stopOpts,req:false}],
      before:(d,row)=>db.users.some(u=>u.email.toLowerCase()===d.email.toLowerCase()&&u!==row)?'That email is already registered.':null,
      cascade:u=>{db.bookings=db.bookings.filter(b=>b.userId!==u.id)},delMsg:`Delete this ${role} and all of their bookings?`});
  }
  function bookingsTab(){
    let date=today();
    const draw=()=>{
      main.innerHTML=`<div class="page-head"><div><h1>Daily bookings</h1><p>View, add and cancel bookings for any date.</p></div><label class="inline-ctl" style="margin:0"><input type="date" id="bd" value="${date}" aria-label="Date"></label></div><div id="bt"></div>`;
      $('#bd').onchange=e=>{date=e.target.value;draw()};
      crud($('#bt'),{table:'bookings',title:'Bookings on '+(date?fmtDate(date):'all dates'),addLabel:'New booking',noEdit:true,delLabel:'Cancel booking',delDone:'Booking cancelled',delMsg:'Cancel this booking and release the seat?',
        rows:()=>db.bookings.filter(b=>!date||b.date===date).sort((a,b)=>a.busId.localeCompare(b.busId)||a.seat-b.seat),
        cols:[['Passenger',b=>esc(byId('users',b.userId)?.name)],['Type',b=>badge(byId('users',b.userId)?.role||'')],['Bus',b=>esc(byId('buses',b.busId)?.number)],['Seat',b=>`<strong>${b.seat}</strong>`],['Status',b=>badge(b.status,b.status==='confirmed'?'ok':'bad')]],
        fields:[{n:'userId',l:'Passenger',t:'select',opts:()=>db.users.filter(u=>u.role!=='admin').map(u=>[u.id,`${u.name} (${u.role})`])},{n:'busId',l:'Bus',t:'select',opts:()=>db.buses.map(b=>[b.id,b.number])},{n:'date',l:'Date',t:'date',min:today()},{n:'seat',l:'Seat number',t:'number',min:1,max:60}],
        onAdd:d=>book(d.userId,d.busId,d.date,d.seat),onDelete:b=>cancelBooking(b.id)});
    };draw();
  }
  function reports(){
    const c=confirmed(),t=today(),days=[0,1,2].map(addDays),cap=db.buses.reduce((s,b)=>s+b.capacity,0),cancelled=db.bookings.filter(b=>b.status==='cancelled').length,max=Math.max(1,...days.map(d=>c.filter(b=>b.date===d).length));
    main.innerHTML=`<div class="page-head"><div><h1>Reports and analytics</h1><p>Booking trends across routes and buses.</p></div><button class="btn" id="csv"><i class="fa-solid fa-download"></i>Export bookings CSV</button></div>
    <div class="grid"><div class="card"><div class="ic"><i class="fa-solid fa-ticket"></i></div><div><b>${c.length}</b><span>Confirmed bookings</span></div></div><div class="card"><div class="ic"><i class="fa-solid fa-ban"></i></div><div><b>${cancelled}</b><span>Cancellations</span></div></div><div class="card"><div class="ic"><i class="fa-solid fa-chair"></i></div><div><b>${cap}</b><span>Total daily seats</span></div></div></div>
    <div class="split"><section class="panel"><h2 style="margin-bottom:14px">Bookings by route</h2>${bars(db.routes.map(r=>[r.name,c.filter(b=>byId('buses',b.busId)?.routeId===r.id).length,c.length]))}</section>
    <section class="panel"><h2 style="margin-bottom:14px">Next three days</h2>${bars(days.map(d=>[fmtDate(d),c.filter(b=>b.date===d).length,max]))}</section></div>
    <section class="panel"><h2 style="margin-bottom:14px">Bus utilisation today</h2>${bars(db.buses.map(b=>{const n=taken(b.id,t).length;return[b.number,n,b.capacity,Math.round(n/b.capacity*100)+'%']}))}</section>
    <section class="panel"><h2 style="margin-bottom:14px">Passenger mix</h2>${bars(['student','faculty'].map(r=>[r[0].toUpperCase()+r.slice(1),c.filter(b=>byId('users',b.userId)?.role===r).length,c.length||1]))}</section>`;
    $('#csv').onclick=()=>{
      const rows=[['Date','Passenger','Role','Bus','Seat','Status'],...db.bookings.map(b=>[b.date,byId('users',b.userId)?.name,byId('users',b.userId)?.role,byId('buses',b.busId)?.number,b.seat,b.status])];
      const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([rows.map(r=>r.map(v=>`"${v}"`).join(',')).join('\n')],{type:'text/csv'}));a.download='bookings.csv';a.click();toast('CSV downloaded');
    };
  }
};

/* ---- Buses: capacity + route assignment ---- */
Pages['buses']=()=>{
  $('#main').innerHTML='<div class="page-head"><div><h1>Bus management</h1><p>Set capacity, departure times and assign each bus to a route.</p></div></div><div id="t"></div>';
  crud($('#t'),{table:'buses',title:'Buses',addLabel:'Add bus',rows:()=>db.buses,
    cols:[['Bus number',b=>`<strong>${esc(b.number)}</strong>`],['Route',b=>esc(routeName(b.routeId))],['Capacity',b=>b.capacity+' seats'],['Departure',b=>b.departure],['Driver',b=>esc(b.driver)],['Booked today',b=>badge(taken(b.id,today()).length+'/'+b.capacity)]],
    fields:[{n:'number',l:'Bus number',ph:'MP09-BUS-000'},{n:'routeId',l:'Assigned route',t:'select',opts:routeOpts},{n:'capacity',l:'Seat capacity',t:'number',min:10,max:60},{n:'departure',l:'Departure time',t:'time'},{n:'driver',l:'Driver name'}],
    before:(d,row)=>{
      if(db.buses.some(b=>b.number.toLowerCase()===d.number.toLowerCase()&&b!==row))return'That bus number already exists.';
      const max=row?Math.max(0,...db.bookings.filter(b=>b.busId===row.id&&b.status==='confirmed'&&b.date>=today()).map(b=>b.seat)):0;
      if(d.capacity<max)return`Capacity cannot be below ${max}, because seat ${max} is already booked.`;
    },
    cascade:b=>db.bookings.forEach(k=>{if(k.busId===b.id&&k.status==='confirmed')k.status='cancelled'}),delMsg:'Delete this bus? Its confirmed bookings will be cancelled.'});
};

/* ---- Routes ---- */
Pages['routes']=()=>{
  $('#main').innerHTML='<div class="page-head"><div><h1>Route management</h1><p>Create routes here, then assign buses to them from Bus management.</p></div></div><div id="t"></div>';
  crud($('#t'),{table:'routes',title:'Routes',addLabel:'Add route',rows:()=>db.routes,
    cols:[['Route',r=>`<strong>${esc(r.name)}</strong>`],['Starts at',r=>esc(r.start)],['Ends at',r=>esc(r.end)],['Buses',r=>busesOn(r.id).map(b=>badge(b.number)).join(' ')||'<em>None</em>'],['Stops',r=>db.stops.filter(s=>s.routeId===r.id).length]],
    fields:[{n:'name',l:'Route name'},{n:'start',l:'Starting point'},{n:'end',l:'Destination'}],
    before:(d,row)=>db.routes.some(r=>r.name.toLowerCase()===d.name.toLowerCase()&&r!==row)?'A route with that name already exists.':null,
    guard:r=>busesOn(r.id).length||db.stops.some(s=>s.routeId===r.id)?'Reassign or delete this route’s buses and stops first.':null});
};

/* ---- Stops (assign people to stops from the Students / Faculty tabs) ---- */
Pages['stops']=()=>{
  $('#main').innerHTML='<div class="page-head"><div><h1>Stop management</h1><p>Add pickup stops to routes. Assign students and faculty to stops in their records.</p></div></div><div id="t"></div>';
  crud($('#t'),{table:'stops',title:'Stops',addLabel:'Add stop',rows:()=>db.stops,
    cols:[['Stop',s=>`<strong>${esc(s.name)}</strong>`],['Route',s=>esc(routeName(s.routeId))],['Pickup time',s=>s.time],['Students',s=>db.users.filter(u=>u.stopId===s.id&&u.role==='student').length],['Faculty',s=>db.users.filter(u=>u.stopId===s.id&&u.role==='faculty').length]],
    fields:[{n:'name',l:'Stop name'},{n:'routeId',l:'Route',t:'select',opts:routeOpts},{n:'time',l:'Pickup time',t:'time'}],
    cascade:s=>db.users.forEach(u=>{if(u.stopId===s.id)u.stopId=''}),delMsg:'Delete this stop? People assigned to it will become unassigned.'});
};
