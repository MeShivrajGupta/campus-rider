'use strict';

const bars = (items) => `<div class="bars">${items.map(([label, value, max, text]) => `<div class="bar-row"><span>${esc(label)}</span><div class="meter"><i style="width:${max ? Math.min(100, Math.round(value / max * 100)) : 0}%"></i></div><b>${esc(text ?? value)}</b></div>`).join('')}</div>`;
const routeOptions = (routes) => routes.map((route) => [idOf(route), route.routeName]);
const busOptions = (buses) => buses.map((bus) => [idOf(bus), `${bus.busNumber}${bus.busName ? ` — ${bus.busName}` : ''}`]);
const stopOptions = (routes) => routes.flatMap((route) => (route.stops || [])
  .filter((stop) => stop.isActive !== false)
  .map((stop) => [idOf(stop), `${stop.name} (${route.routeName})`]));
const userEndpoint = (role) => `/users?role=${encodeURIComponent(role)}`;

Pages['admin-dashboard'] = () => {
  const main = $('#main');
  const tabs = {
    overview: renderOverview,
    students: () => renderUsers('student'),
    faculty: () => renderUsers('faculty'),
    bookings: renderBookings,
    reports: renderReports
  };
  const render = () => (tabs[(location.hash || '#overview').slice(1)] || renderOverview)();
  addEventListener('hashchange', render);
  render();

  async function renderOverview() {
    main.innerHTML = '<div class="panel empty">Loading dashboard statistics…</div>';
    try {
      const data = await api('/dashboard/admin');
      const stats = [
        ['Students', 'fa-user-graduate', data.stats.students],
        ['Faculty', 'fa-chalkboard-user', data.stats.faculty],
        ['Buses', 'fa-bus', data.stats.buses],
        ['Routes', 'fa-route', data.stats.routes],
        ['Bookings today', 'fa-ticket', data.stats.bookingsToday],
        ['Seat utilisation', 'fa-gauge-high', `${data.stats.seatUtilization}%`]
      ];
      main.innerHTML = `<div class="page-head"><div><h1>Admin dashboard</h1><p>Today’s transport at a glance.</p></div><a class="btn" href="#bookings"><i class="fa-solid fa-plus"></i>New booking</a></div>
      <div class="grid">${stats.map(([label, icon, value]) => `<div class="card"><div class="ic"><i class="fa-solid ${icon}"></i></div><div><b>${value}</b><span>${label}</span></div></div>`).join('')}</div>
      <div class="split"><section class="panel"><h2 style="margin-bottom:14px">Today’s occupancy by bus</h2>${bars(data.buses.map((bus) => [bus.busNumber, bus.bookedSeatsToday, bus.totalSeats, `${bus.bookedSeatsToday}/${bus.totalSeats}`]))}</section>
      <aside class="panel"><h2 style="margin-bottom:14px">Latest bookings</h2><div class="list">${data.latestBookings.map((booking) => `<div class="list-item"><div><strong>${esc(populatedName(booking.userId, 'name') || 'Passenger')}</strong><small>${esc(populatedName(booking.busId, 'busNumber') || 'Bus')}, seat ${booking.seatNumber}, ${fmtDate(booking.bookingDate)}</small></div>${badge(booking.status, booking.status === 'confirmed' ? 'ok' : 'bad')}</div>`).join('') || '<p class="empty">No bookings yet.</p>'}</div></aside></div>`;
    } catch (error) {
      showPageError(main, error);
    }
  }

  async function renderUsers(role) {
    main.innerHTML = '<div class="panel empty">Loading passenger records…</div>';
    try {
      let users = [];
      let routes = [];
      const label = role === 'student' ? 'Student' : 'Faculty';
      const fields = (row) => {
        const common = [
          { name: 'name', label: 'Full name' },
          { name: 'email', label: 'Email', type: 'email' },
          { name: 'phone', label: 'Phone', required: false },
          { name: 'department', label: 'Department', required: false }
        ];
        if (role === 'student') common.push({ name: 'enrollmentNumber', label: 'Enrollment number', required: !row });
        common.push(
          { name: 'password', label: row ? 'New password (optional)' : 'Password', type: 'password', minLength: 12, required: !row },
          { name: 'routeId', label: 'Assigned route', type: 'select', options: routeOptions(routes), required: false },
          { name: 'stopId', label: 'Pickup stop', type: 'select', options: stopOptions(routes), required: false }
        );
        return common;
      };
      main.innerHTML = `<div class="page-head"><div><h1>${label} management</h1><p>Manage accounts and assign a route and pickup stop.</p></div></div><div id="user-table"></div>`;
      const formReady = (row, wrapper) => {
        const routeSelect = $('select[name="routeId"]', wrapper);
        const stopSelect = $('select[name="stopId"]', wrapper);
        const updateStops = () => {
          const route = routes.find((item) => idOf(item) === routeSelect.value);
          const selectedStop = stopSelect.value;
          stopSelect.innerHTML = `<option value="">Select…</option>${(route?.stops || []).filter((stop) => stop.isActive !== false).map((stop) => `<option value="${esc(idOf(stop))}">${esc(stop.name)}</option>`).join('')}`;
          if ((route?.stops || []).some((stop) => idOf(stop) === selectedStop && stop.isActive !== false)) {
            stopSelect.value = selectedStop;
          }
        };
        routeSelect.onchange = updateStops;
        if (!row?.routeId) stopSelect.value = '';
      };
      crud($('#user-table', main), {
        title: `${label} records`,
        addLabel: `Add ${label.toLowerCase()}`,
        load: async () => {
          [users, routes] = await Promise.all([apiAll(userEndpoint(role)), api('/routes')]);
          return users;
        },
        columns: [
          ['Name', (user) => `<div class="person"><span class="avatar">${initials(user.name)}</span><strong>${esc(user.name)}</strong></div>`],
          ['Email', (user) => esc(user.email)],
          ['Department', (user) => esc(user.department || '—')],
          ['Assigned stop', (user) => {
            const route = routeFor(routes, user.routeId);
            return esc(stopFor(route, user.stopId)?.name || 'Unassigned');
          }],
          ['Route', (user) => esc(routeName(routes, user.routeId))],
          ['Status', (user) => badge(user.isActive === false ? 'Inactive' : 'Active', user.isActive === false ? 'bad' : 'ok')]
        ],
        fields,
        fromRow: (user) => ({ ...user, routeId: idOf(user.routeId), stopId: idOf(user.stopId), password: '' }),
        formReady,
        toPayload: (values) => {
          const payload = {
            ...values,
            routeId: values.routeId || null,
            stopId: values.stopId || null,
            phone: values.phone || ''
          };
          if (!payload.password) delete payload.password;
          if (!payload.enrollmentNumber) delete payload.enrollmentNumber;
          return payload;
        },
        create: (payload) => api('/users', { method: 'POST', body: JSON.stringify({ ...payload, role }) }),
        update: (id, payload) => api(`/users/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) }),
        action: {
          label: (user) => user.isActive === false ? 'Activate account' : 'Deactivate account',
          icon: (user) => user.isActive === false ? 'fa-user-check' : 'fa-user-slash',
          className: (user) => user.isActive === false ? '' : 'danger',
          confirm: (user) => `${user.isActive === false ? 'Activate' : 'Deactivate'} ${user.name}’s account? Existing bookings will be retained.`,
          run: (user) => api(`/users/${encodeURIComponent(idOf(user))}/status`, {
            method: 'PATCH', body: JSON.stringify({ isActive: user.isActive === false })
          }),
          success: (user) => `${user.name}’s account ${user.isActive === false ? 'activated' : 'deactivated'}.`
        }
      });
    } catch (error) {
      showPageError(main, error);
    }
  }

  async function renderBookings() {
    let bookingDate = today();
    const draw = async () => {
      main.innerHTML = '<div class="panel empty">Loading bookings…</div>';
      try {
        const bookings = await apiAll(`/bookings${bookingDate ? `?bookingDate=${encodeURIComponent(bookingDate)}` : ''}`);
        main.innerHTML = `<div class="page-head"><div><h1>Bookings</h1><p>Review and cancel passenger bookings.</p></div><div class="tools"><label class="inline-ctl" style="margin:0"><input type="date" id="booking-date" value="${esc(bookingDate)}" aria-label="Filter by date"></label><button class="btn" id="new-booking"><i class="fa-solid fa-plus"></i>New booking</button></div></div>
        <div class="panel"><div class="table-wrap"><table><thead><tr><th>Date</th><th>Passenger</th><th>Type</th><th>Bus</th><th>Route</th><th>Stop</th><th>Seat</th><th>Status</th><th></th></tr></thead><tbody>${bookings.map((booking) => {
          const stop = booking.routeId?.stops?.find((item) => idOf(item) === idOf(booking.stopId));
          return `<tr><td>${fmtDate(booking.bookingDate)}</td><td>${esc(populatedName(booking.userId, 'name'))}</td><td>${badge(populatedName(booking.userId, 'role') || '')}</td><td>${esc(populatedName(booking.busId, 'busNumber'))}</td><td>${esc(populatedName(booking.routeId, 'routeName'))}</td><td>${esc(stop?.name || '—')}</td><td><strong>${booking.seatNumber}</strong></td><td>${badge(booking.status, booking.status === 'confirmed' ? 'ok' : 'bad')}</td><td>${booking.status === 'confirmed' ? `<button class="btn sm danger" data-cancel="${esc(idOf(booking))}">Cancel</button>` : ''}</td></tr>`;
        }).join('') || '<tr><td colspan="9" class="empty">No bookings for this date.</td></tr>'}</tbody></table></div></div>`;
        $('#booking-date').onchange = (event) => {
          bookingDate = event.target.value;
          draw();
        };
        $('#new-booking').onclick = () => createBooking(draw);
        $('#main').onclick = (event) => {
          const button = event.target.closest('[data-cancel]');
          if (!button) return;
          confirmBox('Cancel this booking and release its seat?', async () => {
            await api(`/bookings/${encodeURIComponent(button.dataset.cancel)}/cancel`, { method: 'PUT' });
            toast('Booking cancelled.');
            await draw();
          }, 'Cancel booking');
        };
      } catch (error) {
        showPageError(main, error);
      }
    };
    await draw();
  }

  async function createBooking(refresh) {
    try {
      const [users, routes, buses] = await Promise.all([
        apiAll('/users?isActive=true'),
        api('/routes'),
        api('/buses')
      ]);
      const passengers = users.filter((user) => user.role !== 'admin');
      const activeBuses = buses.filter((bus) => bus.status === 'active');
      const fields = [
        { name: 'userId', label: 'Passenger', type: 'select', options: passengers.map((user) => [idOf(user), `${user.name} (${user.role})`]) },
        { name: 'busId', label: 'Bus', type: 'select', options: busOptions(activeBuses) },
        { name: 'bookingDate', label: 'Date', type: 'date', min: today() },
        { name: 'seatNumber', label: 'Seat number', type: 'number', min: 1, max: 300 }
      ];
      await openForm('New booking', fields, null, async (values) => {
        const passenger = passengers.find((user) => idOf(user) === values.userId);
        const route = routeFor(routes, passenger?.routeId);
        const stop = stopFor(route, passenger?.stopId);
        const bus = activeBuses.find((item) => idOf(item) === values.busId);
        if (!route || !stop) throw new Error('Assign this passenger to an active route and pickup stop first.');
        const departureError = bookingTimeError(values.bookingDate, bus?.departureTime);
        if (departureError) throw new Error(departureError);
        await api('/bookings', {
          method: 'POST',
          body: JSON.stringify({
            userId: values.userId,
            busId: values.busId,
            routeId: idOf(route),
            stopId: idOf(stop),
            bookingDate: values.bookingDate,
            seatNumber: values.seatNumber
          })
        });
      }, 'Create booking', {
        successMessage: 'Booking created.',
        afterSave: refresh,
        onReady: (wrapper) => {
          const passengerSelect = $('select[name="userId"]', wrapper);
          const busSelect = $('select[name="busId"]', wrapper);
          const updateBuses = () => {
            const passenger = passengers.find((user) => idOf(user) === passengerSelect.value);
            const route = routeFor(routes, passenger?.routeId);
            const assignedIds = new Set((route?.assignedBuses || []).map(idOf));
            const choices = activeBuses.filter((bus) => assignedIds.has(idOf(bus)));
            busSelect.innerHTML = `<option value="">Select…</option>${busOptions(choices).map(([id, label]) => `<option value="${esc(id)}">${esc(label)}</option>`).join('')}`;
          };
          passengerSelect.onchange = updateBuses;
          updateBuses();
        }
      });
    } catch (error) {
      toast(error.message, 'error');
    }
  }

  async function renderReports() {
    main.innerHTML = '<div class="panel empty">Loading reports…</div>';
    try {
      const data = await api('/dashboard/admin');
      main.innerHTML = `<div class="page-head"><div><h1>Reports and analytics</h1><p>Booking trends across routes and buses.</p></div><button class="btn" id="csv"><i class="fa-solid fa-download"></i>Export bookings CSV</button></div>
      <div class="grid"><div class="card"><div class="ic"><i class="fa-solid fa-ticket"></i></div><div><b>${data.confirmedBookings}</b><span>Confirmed bookings</span></div></div><div class="card"><div class="ic"><i class="fa-solid fa-ban"></i></div><div><b>${data.cancelledBookings}</b><span>Cancellations</span></div></div><div class="card"><div class="ic"><i class="fa-solid fa-chair"></i></div><div><b>${data.totalSeats}</b><span>Total daily seats</span></div></div></div>
      <div class="split"><section class="panel"><h2 style="margin-bottom:14px">Bookings by route</h2>${bars(data.routes.map((route) => [route.routeName, route.confirmedBookings, data.confirmedBookings]))}</section>
      <section class="panel"><h2 style="margin-bottom:14px">Next three days</h2>${bars(data.nextThreeDays.map((day) => [fmtDate(day.date), day.count, Math.max(1, ...data.nextThreeDays.map((item) => item.count))]))}</section></div>
      <section class="panel"><h2 style="margin-bottom:14px">Bus utilisation today</h2>${bars(data.buses.map((bus) => [bus.busNumber, bus.bookedSeatsToday, bus.totalSeats, `${bus.totalSeats ? Math.round(bus.bookedSeatsToday / bus.totalSeats * 100) : 0}%`]))}</section>
      <section class="panel"><h2 style="margin-bottom:14px">Passenger mix</h2>${bars([['Students', data.passengerMix.student, data.confirmedBookings], ['Faculty', data.passengerMix.faculty, data.confirmedBookings]])}</section>`;
      $('#csv').onclick = async () => {
        const button = $('#csv');
        button.disabled = true;
        try {
          const bookings = await apiAll('/bookings');
          const rows = [
            ['Date', 'Passenger', 'Role', 'Bus', 'Route', 'Seat', 'Status'],
            ...bookings.map((booking) => [
              String(booking.bookingDate).slice(0, 10),
              populatedName(booking.userId, 'name'),
              populatedName(booking.userId, 'role'),
              populatedName(booking.busId, 'busNumber'),
              populatedName(booking.routeId, 'routeName'),
              booking.seatNumber,
              booking.status
            ])
          ];
          const csv = rows.map((row) => row.map((value) => `"${String(value ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
          const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
          const link = document.createElement('a');
          link.href = url;
          link.download = 'campusride-bookings.csv';
          link.click();
          URL.revokeObjectURL(url);
          toast('Bookings CSV downloaded.');
        } catch (error) {
          toast(error.message, 'error');
        } finally {
          button.disabled = false;
        }
      };
    } catch (error) {
      showPageError(main, error);
    }
  }
};

Pages.buses = () => {
  const main = $('#main');
  main.innerHTML = '<div class="page-head"><div><h1>Bus management</h1><p>Manage vehicles, seating capacity, driver and departure details.</p></div></div><div id="bus-table"></div>';
  let buses = [];
  let routes = [];
    crud($('#bus-table', main), {
      title: 'Buses',
      addLabel: 'Add bus',
      load: async () => {
        [buses, routes] = await Promise.all([api('/buses'), api('/routes')]);
        return buses;
      },
      columns: [
        ['Bus number', (bus) => `<strong>${esc(bus.busNumber)}</strong>`],
        ['Bus name', (bus) => esc(bus.busName)],
        ['Route', (bus) => {
          const route = routes.find((item) => (item.assignedBuses || []).some((assigned) => idOf(assigned) === idOf(bus)));
          return esc(route?.routeName || 'Unassigned');
        }],
        ['Capacity', (bus) => `${bus.totalSeats} seats`],
        ['Departure', (bus) => esc(bus.departureTime || '—')],
        ['Driver', (bus) => esc(bus.driverName || '—')],
        ['Status', (bus) => badge(bus.status, bus.status === 'active' ? 'ok' : 'bad')]
      ],
      fields: [
        { name: 'busNumber', label: 'Bus number', placeholder: 'MP09-BUS-000' },
        { name: 'busName', label: 'Bus name' },
        { name: 'totalSeats', label: 'Seat capacity', type: 'number', min: 1, max: 300 },
        { name: 'busType', label: 'Bus type' },
        { name: 'departureTime', label: 'Departure time', type: 'time' },
        { name: 'driverName', label: 'Driver name', required: false },
        { name: 'status', label: 'Status', type: 'select', options: [['active', 'Active'], ['inactive', 'Inactive'], ['maintenance', 'Maintenance']] }
      ],
      toPayload: (values) => ({
        ...values,
        departureTime: values.departureTime || undefined,
        driverName: values.driverName || undefined
      }),
      create: (body) => api('/buses', { method: 'POST', body: JSON.stringify(body) }),
      update: (id, body) => api(`/buses/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(body) }),
      remove: {
        confirm: (bus) => `Delete bus ${bus.busNumber}? Buses referenced by routes or bookings cannot be deleted.`,
        run: (bus) => api(`/buses/${encodeURIComponent(idOf(bus))}`, { method: 'DELETE' }),
        success: 'Bus deleted.'
      }
    });
};

Pages.routes = () => {
  const main = $('#main');
  main.innerHTML = '<div class="page-head"><div><h1>Route management</h1><p>Create routes, pickup stops and assign buses.</p></div></div><div id="route-table"></div>';
  let routes = [];
  let buses = [];
    crud($('#route-table', main), {
      title: 'Routes',
      addLabel: 'Add route',
      load: async () => {
        [routes, buses] = await Promise.all([api('/routes'), api('/buses')]);
        return routes;
      },
      columns: [
        ['Route', (route) => `<strong>${esc(route.routeName)}</strong>`],
        ['Starts at', (route) => esc(route.startingPoint)],
        ['Destination', (route) => esc(route.destination)],
        ['Buses', (route) => (route.assignedBuses || []).map((bus) => badge(bus.busNumber)).join(' ') || '<em>None</em>'],
        ['Active stops', (route) => route.stops.filter((stop) => stop.isActive).length]
      ],
      fields: [
        { name: 'routeName', label: 'Route name' },
        { name: 'startingPoint', label: 'Starting point' },
        { name: 'destination', label: 'Destination' },
        { name: 'assignedBuses', label: 'Assigned buses (Ctrl/Command-click to select multiple)', type: 'select-multiple', options: () => busOptions(buses), required: false }
      ],
      fromRow: (route) => ({ ...route, assignedBuses: (route.assignedBuses || []).map(idOf) }),
      toPayload: (values) => ({
        ...values,
        assignedBuses: values.assignedBuses || []
      }),
      create: (body) => api('/routes', { method: 'POST', body: JSON.stringify(body) }),
      update: (id, body) => api(`/routes/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(body) }),
      remove: {
        confirm: (route) => `Delete route ${route.routeName}? Routes with passenger assignments or booking history cannot be deleted.`,
        run: (route) => api(`/routes/${encodeURIComponent(idOf(route))}`, { method: 'DELETE' }),
        success: 'Route deleted.'
      }
    });
};

Pages.stops = () => {
  const main = $('#main');
  main.innerHTML = '<div class="page-head"><div><h1>Stop management</h1><p>Maintain pickup stops for each route. Passenger assignments are managed in Students and Faculty.</p></div></div><div id="stop-table"></div>';
  let routes = [];
  const flattened = () => routes.flatMap((route) => (route.stops || []).map((stop) => ({
      ...stop,
      routeId: idOf(route),
      routeName: route.routeName
    })));
    crud($('#stop-table', main), {
      title: 'Pickup stops',
      addLabel: 'Add stop',
      load: async () => {
        routes = await api('/routes');
        return flattened();
      },
      columns: [
        ['Stop', (stop) => `<strong>${esc(stop.name)}</strong>`],
        ['Route', (stop) => esc(stop.routeName)],
        ['Address', (stop) => esc(stop.address || '—')],
        ['Order', (stop) => Number(stop.order) + 1],
        ['Status', (stop) => badge(stop.isActive ? 'Active' : 'Inactive', stop.isActive ? 'ok' : 'bad')]
      ],
      fields: (row) => [
        ...(!row ? [{ name: 'routeId', label: 'Route', type: 'select', options: () => routeOptions(routes) }] : []),
        { name: 'name', label: 'Stop name' },
        { name: 'address', label: 'Address', required: false },
        { name: 'order', label: 'Order', type: 'number', min: 0, max: 100 },
        { name: 'isActive', label: 'Status', type: 'select', options: [['true', 'Active'], ['false', 'Inactive']] }
      ],
      fromRow: (stop) => ({ ...stop, order: Number(stop.order), isActive: String(stop.isActive) }),
      toPayload: (values) => {
        const payload = { ...values, order: Number(values.order), isActive: values.isActive === 'true' };
        if (!payload.address) delete payload.address;
        return payload;
      },
      create: (body) => {
        const { routeId, ...stop } = body;
        return api(`/routes/${encodeURIComponent(routeId)}/stops`, { method: 'POST', body: JSON.stringify(stop) });
      },
      update: (stopId, body, original) => {
        const route = routes.find((item) => (item.stops || []).some((stop) => idOf(stop) === idOf(original)));
        return api(`/routes/${encodeURIComponent(idOf(route))}/stops/${encodeURIComponent(stopId)}`, {
          method: 'PUT', body: JSON.stringify(body)
        });
      },
      remove: {
        confirm: (stop) => `Delete ${stop.name}? Stops referenced by passenger assignments or booking history cannot be deleted.`,
        run: (stop) => api(`/routes/${encodeURIComponent(stop.routeId)}/stops/${encodeURIComponent(idOf(stop))}`, { method: 'DELETE' }),
        success: 'Stop deleted.'
      }
    });
};
