'use strict';

const API_TOKEN_KEY = 'cbms_api_token';
const API_URL = 'https://campus-rider-ctj0.onrender.com/api';
const INDIA_TIME_ZONE = 'Asia/Kolkata';
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const Pages = {};
let currentUser = null;

function indiaClock(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: INDIA_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return {
    date: `${values.year}-${values.month}-${values.day}`,
    minutes: Number(values.hour) * 60 + Number(values.minute)
  };
}
const today = () => indiaClock().date;
const addDays = (days) => {
  const date = new Date(`${today()}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};
const fmtDate = (value) => new Date(`${String(value).slice(0, 10)}T00:00:00.000Z`)
  .toLocaleDateString('en-IN', { timeZone: INDIA_TIME_ZONE, weekday: 'short', day: 'numeric', month: 'short' });
function bookingTimeError(date, departureTime, now = new Date()) {
  const current = indiaClock(now);
  if (date < current.date) return 'Bookings cannot be made for a past date.';
  if (date !== current.date) return '';
  if (typeof departureTime !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(departureTime)) {
    return 'Departure time is not configured for this bus. Please contact the transport office.';
  }
  const [hours, minutes] = departureTime.split(':').map(Number);
  if (current.minutes >= hours * 60 + minutes) {
    return 'This bus has already departed. Please select another date or bus.';
  }
  return '';
}
const idOf = (value) => String(value?._id ?? value?.id ?? value ?? '');
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));
const initials = (name = '') => name.replace(/^(Dr\.|Prof\.)\s/, '')
  .split(/\s+/).filter(Boolean).map((word) => word[0]).slice(0, 2).join('').toUpperCase();
const badge = (text, className = '') => `<span class="badge ${className}">${esc(text)}</span>`;
const HOME = {
  admin: 'admin-dashboard.html',
  student: 'student-dashboard.html',
  faculty: 'faculty-dashboard.html'
};
const ACCESS = {
  'admin-dashboard': ['admin'],
  'student-dashboard': ['student'],
  'faculty-dashboard': ['faculty'],
  buses: ['admin'],
  routes: ['admin'],
  stops: ['admin'],
  booking: ['student', 'faculty'],
  history: ['student', 'faculty'],
  profile: ['admin', 'student', 'faculty']
};
const userNav = (home) => [
  ['Dashboard', 'fa-gauge', home],
  ['Book a seat', 'fa-chair', 'booking.html'],
  ['Booking history', 'fa-clock-rotate-left', 'history.html'],
  ['Profile', 'fa-user', 'profile.html']
];
const NAV = {
  admin: [
    ['Dashboard', 'fa-gauge', 'admin-dashboard.html'],
    ['Students', 'fa-user-graduate', 'admin-dashboard.html#students'],
    ['Faculty', 'fa-chalkboard-user', 'admin-dashboard.html#faculty'],
    ['Buses', 'fa-bus', 'buses.html'],
    ['Routes', 'fa-route', 'routes.html'],
    ['Stops', 'fa-location-dot', 'stops.html'],
    ['Bookings', 'fa-ticket', 'admin-dashboard.html#bookings'],
    ['Reports', 'fa-chart-column', 'admin-dashboard.html#reports'],
    ['Profile', 'fa-user', 'profile.html']
  ],
  student: userNav('student-dashboard.html'),
  faculty: userNav('faculty-dashboard.html')
};

async function request(path, options = {}) {
  const token = localStorage.getItem(API_TOKEN_KEY);
  const headers = { ...(options.headers || {}) };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  let response;
  try {
    response = await fetch(API_URL + path, { ...options, headers });
  } catch (_error) {
    throw new Error('Cannot connect to the CampusRide API at localhost:5000. Start the backend and MongoDB, then try again.');
  }

  const responseText = response.status === 204 ? '' : await response.text();
  let body = {};
  if (responseText) {
    try {
      body = JSON.parse(responseText);
    } catch (_error) {
      throw new Error('The server returned an invalid response.');
    }
  }
  if (!response.ok) {
    if (response.status === 401 && token) {
      localStorage.removeItem(API_TOKEN_KEY);
    }
    throw new Error(body.message || `Request failed with status ${response.status}.`);
  }
  return body;
}

async function api(path, options = {}) {
  const body = await request(path, options);
  return body.data;
}

async function apiAll(path) {
  const rows = [];
  let page = 1;
  let totalPages = 1;
  do {
    const separator = path.includes('?') ? '&' : '?';
    const body = await request(`${path}${separator}page=${page}&limit=100`);
    rows.push(...(body.data || []));
    totalPages = body.meta?.totalPages || 1;
    page += 1;
  } while (page <= totalPages);
  return rows;
}

function toast(message, type = 'success') {
  let wrapper = $('.toast-wrap');
  if (!wrapper) {
    wrapper = document.createElement('div');
    wrapper.className = 'toast-wrap';
    document.body.append(wrapper);
  }
  const item = document.createElement('div');
  item.className = `toast ${type}`;
  item.setAttribute('role', type === 'error' ? 'alert' : 'status');
  item.textContent = message;
  wrapper.append(item);
  setTimeout(() => item.remove(), 4000);
}

function showPageError(main, error) {
  main.innerHTML = `<section class="panel"><p class="form-err" role="alert">${esc(error.message || error)}</p><button class="btn" id="retry">Retry</button></section>`;
  $('#retry', main)?.addEventListener('click', () => location.reload());
}

function renderSidebar() {
  const file = location.pathname.split('/').pop();
  const hash = location.hash;
  $('#sidebar').innerHTML = `<div class="brand"><i class="fa-solid fa-bus-simple"></i>CampusRide</div><nav aria-label="Main">${NAV[currentUser.role].map(([label, icon, href]) => `<a href="${href}" class="${href === file + hash || (href === file && (!hash || hash === '#overview')) ? 'active' : ''}"><i class="fa-solid ${icon}"></i>${label}</a>`).join('')}</nav><button class="logout" id="logout"><i class="fa-solid fa-right-from-bracket"></i>Log out</button>`;
  $('#logout').onclick = () => {
    localStorage.removeItem(API_TOKEN_KEY);
    location.href = '../index.html';
  };
}

function renderShell() {
  $('#topbar').innerHTML = `<button class="menu-btn" aria-label="Menu" id="menu"><i class="fa-solid fa-bars"></i></button><span class="today-chip"><i class="fa-regular fa-calendar"></i> ${fmtDate(today())}</span><div class="who"><div><strong>${esc(currentUser.name)}</strong><small>${esc(currentUser.role)}</small></div><span class="avatar">${initials(currentUser.name)}</span></div>`;
  renderSidebar();
  $('#menu').onclick = () => $('#sidebar').classList.toggle('open');
  $('#sidebar').addEventListener('click', (event) => {
    if (event.target.closest('nav a')) $('#sidebar').classList.remove('open');
  });
  addEventListener('hashchange', renderSidebar);
}

function modal(title, content) {
  closeModal();
  const wrapper = document.createElement('div');
  wrapper.className = 'modal-bg';
  wrapper.innerHTML = `<div class="modal" role="dialog" aria-modal="true"><header><h2>${title}</h2><button class="icon-btn" data-close aria-label="Close">✕</button></header><div class="modal-body">${content}</div></div>`;
  wrapper.addEventListener('click', (event) => {
    if (event.target === wrapper || event.target.closest('[data-close]')) closeModal();
  });
  document.body.append(wrapper);
  return wrapper;
}
const closeModal = () => $$('.modal-bg').forEach((item) => item.remove());

function confirmBox(message, yes, label = 'Confirm', keep = 'Go back') {
  const wrapper = modal('Please confirm', `<p>${esc(message)}</p><div class="form-actions" style="margin-top:20px"><button class="btn ghost" data-close>${esc(keep)}</button><button class="btn danger" id="yes">${esc(label)}</button></div>`);
  $('#yes', wrapper).onclick = async () => {
    $('#yes', wrapper).disabled = true;
    try {
      await yes();
      closeModal();
    } catch (error) {
      $('#yes', wrapper).disabled = false;
      toast(error.message, 'error');
    }
  };
}

function fieldHTML(field, value) {
  const currentValue = value ?? '';
  const options = typeof field.options === 'function' ? field.options() : (field.options || []);
  const baseAttrs = `name="${esc(field.name)}" ${field.min !== undefined ? `min="${field.min}"` : ''} ${field.max !== undefined ? `max="${field.max}"` : ''} ${field.minLength ? `minlength="${field.minLength}"` : ''} ${field.required === false ? '' : 'required'} ${field.disabled ? 'disabled' : ''} placeholder="${esc(field.placeholder || '')}"`;
  let input;
  if (field.type === 'select' || field.type === 'select-multiple') {
    const multiple = field.type === 'select-multiple';
    const selectedValues = multiple && Array.isArray(currentValue) ? currentValue.map(idOf) : [idOf(currentValue)];
    input = `<select ${baseAttrs} ${multiple ? 'multiple' : ''}>${multiple ? '' : `<option value="">${esc(field.emptyLabel || 'Select…')}</option>`}${options.map(([key, label]) => `<option value="${esc(idOf(key))}" ${selectedValues.includes(idOf(key)) && idOf(key) !== '' ? 'selected' : ''}>${esc(label)}</option>`).join('')}</select>`;
  } else {
    input = `<input type="${field.type || 'text'}" ${baseAttrs} value="${field.type === 'password' ? '' : esc(currentValue)}">`;
  }
  return `<label class="field"><span>${esc(field.label)}</span>${input}<small class="err"></small></label>`;
}

function validate(form, fields) {
  let valid = true;
  const values = {};
  for (const field of fields) {
    const element = form.elements[field.name];
    const value = field.type === 'select-multiple'
      ? [...element.selectedOptions].map((option) => option.value)
      : element.value.trim();
    let message = '';
    if (field.required !== false && (!value || (Array.isArray(value) && !value.length))) message = `${field.label} is required.`;
    else if (field.type === 'email' && value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) message = 'Enter a valid email address.';
    else if (field.type === 'password' && value && value.length < (field.minLength || 12)) message = `Use at least ${field.minLength || 12} characters.`;
    else if (field.type === 'number' && value && (!Number.isInteger(Number(value)) || Number(value) < field.min || Number(value) > field.max)) message = `${field.label} must be between ${field.min} and ${field.max}.`;
    else if (field.type === 'date' && value && field.min && value < field.min) message = 'Choose today or a later date.';
    const wrapper = element.closest('.field');
    wrapper.classList.toggle('invalid', Boolean(message));
    $('.err', wrapper).textContent = message;
    if (message) valid = false;
    values[field.name] = field.type === 'number' && value ? Number(value) : value;
  }
  return valid ? values : null;
}

async function openForm(title, fields, row, onSave, submitLabel = 'Save changes', options = {}) {
  const formFields = typeof fields === 'function' ? fields(row) : fields;
  const wrapper = modal(title, `<form novalidate><div class="form-err" role="alert"></div><div class="two">${formFields.map((field) => fieldHTML(field, row?.[field.name])).join('')}</div><div class="form-actions"><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn" type="submit">${esc(submitLabel)}</button></div></form>`);
  if (options.onReady) options.onReady(wrapper);
  $('form', wrapper).onsubmit = async (event) => {
    event.preventDefault();
    const values = validate(event.target, formFields);
    if (!values) return;
    const button = $('button[type="submit"],button:not([type])', event.target);
    button.disabled = true;
    $('.form-err', wrapper).textContent = '';
    try {
      await onSave(values);
      closeModal();
      toast(options.successMessage || (row ? 'Changes saved.' : 'Record added.'));
      if (options.afterSave) await options.afterSave();
    } catch (error) {
      $('.form-err', wrapper).textContent = error.message;
      button.disabled = false;
    }
  };
}

function crud(element, config) {
  let rows = [];
  const draw = async () => {
    element.innerHTML = '<div class="panel"><p class="empty">Loading records…</p></div>';
    try {
      rows = await config.load();
      element.innerHTML = `<div class="panel"><div class="panel-head"><h2>${esc(config.title)} (${rows.length})</h2><div class="tools"><input class="search" type="search" placeholder="Search…" aria-label="Search">${config.addLabel ? `<button class="btn" id="add"><i class="fa-solid fa-plus"></i>${esc(config.addLabel)}</button>` : ''}</div></div><div class="table-wrap"><table><thead><tr>${config.columns.map((column) => `<th>${esc(column[0])}</th>`).join('')}<th>Actions</th></tr></thead><tbody>${rows.map((row) => `<tr data-id="${esc(idOf(row))}">${config.columns.map((column) => `<td>${column[1](row)}</td>`).join('')}<td class="actions">${config.noEdit ? '' : '<button class="icon-btn" data-edit aria-label="Edit"><i class="fa-solid fa-pen"></i></button>'}${config.action ? `<button class="icon-btn ${esc(typeof config.action.className === 'function' ? config.action.className(row) : config.action.className || '')}" data-action aria-label="${esc(config.action.label(row))}" title="${esc(config.action.label(row))}"><i class="fa-solid ${esc(config.action.icon(row))}"></i></button>` : ''}${config.remove ? '<button class="icon-btn danger" data-remove aria-label="Delete"><i class="fa-solid fa-trash"></i></button>' : ''}</td></tr>`).join('') || `<tr><td colspan="99" class="empty">${esc(config.emptyMessage || 'No records found.')}</td></tr>`}</tbody></table></div></div>`;
      $('.search', element).oninput = (event) => $$('.table-wrap tbody tr', element).forEach((row) => {
        row.hidden = !row.textContent.toLowerCase().includes(event.target.value.toLowerCase());
      });
      $('#add', element)?.addEventListener('click', () => openForm(
        config.addLabel, config.fields, null,
        async (values) => config.create(config.toPayload ? config.toPayload(values) : values),
        'Add', {
          afterSave: draw,
          onReady: (wrapper) => config.formReady?.(null, wrapper)
        }
      ));
      $$('tr[data-id]', element).forEach((tableRow) => {
        const row = rows.find((item) => idOf(item) === tableRow.dataset.id);
        tableRow.querySelector('[data-edit]')?.addEventListener('click', () => openForm(
          config.editTitle || 'Edit record', config.fields, config.fromRow ? config.fromRow(row) : row,
          async (values) => config.update(idOf(row), config.toPayload ? config.toPayload(values, row) : values, row),
          'Save changes', {
            afterSave: draw,
            onReady: (wrapper) => config.formReady?.(row, wrapper)
          }
        ));
        tableRow.querySelector('[data-action]')?.addEventListener('click', () => {
          confirmBox(
            config.action.confirm(row),
            async () => {
              await config.action.run(row);
              toast(config.action.success(row));
              await draw();
            },
            config.action.label(row)
          );
        });
        tableRow.querySelector('[data-remove]')?.addEventListener('click', () => {
          confirmBox(config.remove.confirm(row), async () => {
            await config.remove.run(row);
            toast(config.remove.success || 'Record deleted.');
            await draw();
          }, config.remove.label || 'Delete');
        });
      });
    } catch (error) {
      showPageError(element, error);
    }
  };
  draw();
  return { refresh: draw, getRows: () => rows };
}

const routeFor = (routes, routeId) => routes.find((route) => idOf(route) === idOf(routeId));
const stopFor = (route, stopId) => route?.stops?.find((stop) => idOf(stop) === idOf(stopId));
const routeName = (routes, routeId) => routeFor(routes, routeId)?.routeName || 'Unassigned';
const busName = (bus) => bus?.busNumber || 'Unknown bus';
const populatedName = (value, key) => value && typeof value === 'object' ? value[key] : '';

function noStop() {
  return '<div class="panel empty"><p>You have no bus route and pickup stop assigned yet. Ask the transport office to assign them.</p></div>';
}

function bindCancel(root, after) {
  root.onclick = (event) => {
    const button = event.target.closest('[data-cancel]');
    if (!button) return;
    confirmBox('Cancel this seat booking? The seat will be released for others.', async () => {
      await api(`/bookings/${encodeURIComponent(button.dataset.cancel)}/cancel`, { method: 'PUT' });
      toast('Booking cancelled.');
      await after();
    }, 'Cancel booking', 'Keep booking');
  };
}

async function userDashboard() {
  const main = $('#main');
  main.innerHTML = '<div class="panel empty">Loading your dashboard…</div>';
  try {
    const [routes, bookings] = await Promise.all([
      api('/routes'), apiAll('/bookings/my-bookings')
    ]);
    const route = routeFor(routes, currentUser.routeId);
    const stop = stopFor(route, currentUser.stopId);
    if (!route || !stop) {
      main.innerHTML = `<div class="page-head"><div><h1>Good day, ${esc(currentUser.name.split(' ')[0])}</h1><p>${esc(currentUser.department || '')}</p></div><a class="btn" href="booking.html"><i class="fa-solid fa-chair"></i>Book a seat</a></div>${noStop()}`;
      return;
    }
    const routeBuses = (route.assignedBuses || []).filter((bus) => bus.status === 'active');
    const upcoming = bookings.filter((booking) => booking.status === 'confirmed' && String(booking.bookingDate).slice(0, 10) >= today())
      .sort((a, b) => String(a.bookingDate).localeCompare(String(b.bookingDate)));
    const availabilities = await Promise.all(routeBuses.map((bus) =>
      api(`/buses/${encodeURIComponent(idOf(bus))}/availability?bookingDate=${today()}`)
    ));
    const draw = () => {
      main.innerHTML = `<div class="page-head"><div><h1>Good day, ${esc(currentUser.name.replace(/^(Dr\.|Prof\.)\s/, '').split(' ')[0])}</h1><p>${esc(currentUser.department || '')} department</p></div><a class="btn" href="booking.html"><i class="fa-solid fa-chair"></i>Book a seat</a></div>
      <div class="grid"><div class="card"><div class="ic"><i class="fa-solid fa-route"></i></div><div><b class="sm-val">${esc(route.routeName)}</b><span>Assigned route</span></div></div>
      <div class="card"><div class="ic"><i class="fa-solid fa-location-dot"></i></div><div><b class="sm-val">${esc(stop.name)}</b><span>Pickup stop #${Number(stop.order) + 1}</span></div></div>
      <div class="card"><div class="ic"><i class="fa-solid fa-bus"></i></div><div><b>${routeBuses.length}</b><span>Active buses on route</span></div></div>
      <div class="card"><div class="ic"><i class="fa-solid fa-ticket"></i></div><div><b>${upcoming.length}</b><span>Upcoming bookings</span></div></div></div>
      <section class="panel"><div class="panel-head"><h2>Buses on your route</h2></div><div class="table-wrap"><table><thead><tr><th>Bus</th><th>Name</th><th>Departure</th><th>Driver</th><th>Seats left today</th><th></th></tr></thead><tbody>${routeBuses.map((bus, index) => {
        const availability = availabilities[index];
        return `<tr><td><strong>${esc(busName(bus))}</strong></td><td>${esc(bus.busName)}</td><td>${esc(bus.departureTime || '—')}</td><td>${esc(bus.driverName || '—')}</td><td>${badge(`${availability.availableSeats} of ${availability.totalSeats}`, availability.availableSeats ? 'ok' : 'bad')}</td><td><a class="btn sm ghost" href="booking.html">View seats</a></td></tr>`;
      }).join('') || '<tr><td colspan="6" class="empty">No active buses are assigned to your route.</td></tr>'}</tbody></table></div></section>
      <section class="panel"><div class="panel-head"><h2>Upcoming bookings</h2></div><div class="list">${upcoming.map((booking) => {
        const bus = booking.busId;
        const date = String(booking.bookingDate).slice(0, 10);
        return `<div class="list-item"><div><strong>${fmtDate(date)}: seat ${booking.seatNumber}</strong><small>${esc(populatedName(bus, 'busNumber'))}</small></div><button class="btn sm danger" data-cancel="${esc(idOf(booking))}">Cancel</button></div>`;
      }).join('') || '<p class="empty">No upcoming bookings. Reserve a seat for your next ride.</p>'}</div></section>`;
    };
    bindCancel(main, userDashboard);
    draw();
  } catch (error) {
    showPageError(main, error);
  }
}

async function bookingPage() {
  const main = $('#main');
  main.innerHTML = '<div class="panel empty">Loading routes and available seats…</div>';
  try {
    const [routes, buses, bookings] = await Promise.all([
      api('/routes'), api('/buses'), apiAll('/bookings/my-bookings')
    ]);
    const route = routeFor(routes, currentUser.routeId);
    const stop = stopFor(route, currentUser.stopId);
    const routeBuses = route ? (route.assignedBuses || []).filter((bus) => bus.status === 'active') : [];
    if (!route || !stop || !routeBuses.length) {
      main.innerHTML = `<div class="page-head"><h1>Book a seat</h1></div>${noStop()}`;
      return;
    }

    const state = { date: today(), busId: idOf(routeBuses[0]), seat: null, availability: null };
    const redraw = async () => {
      try {
        if (!state.date) throw new Error('Choose a travel date.');
        await draw();
      } catch (error) {
        showPageError(main, error);
      }
    };
    const draw = async () => {
      const bus = buses.find((item) => idOf(item) === state.busId) || routeBuses.find((item) => idOf(item) === state.busId);
      state.availability = await api(`/buses/${encodeURIComponent(state.busId)}/availability?bookingDate=${encodeURIComponent(state.date)}`);
      const departureError = bookingTimeError(state.date, bus?.departureTime);
      const mine = bookings.find((booking) => booking.status === 'confirmed' && String(booking.bookingDate).slice(0, 10) === state.date);
      const mineBus = mine && (mine.busId?._id ? mine.busId : buses.find((item) => idOf(item) === mine.busId));
      const available = new Set(state.availability.availableSeatNumbers);
      let seats = '';
      for (let seat = 1; seat <= state.availability.totalSeats; seat += 1) {
        if ((seat - 1) % 4 === 2) seats += '<span class="aisle"></span>';
        const isAvailable = available.has(seat);
        const selected = state.seat === seat;
        const className = isAvailable ? (selected ? 'selected' : 'available') : 'booked';
        seats += `<button class="seat ${className}" data-seat="${seat}" ${isAvailable && !departureError ? '' : 'disabled'} aria-label="Seat ${seat}, ${className}">${seat}</button>`;
      }
      main.innerHTML = `<div class="page-head"><div><h1>Book a seat</h1><p>${esc(route.routeName)}, boarding at ${esc(stop.name)}</p></div></div>
      <div class="split"><section class="panel"><div class="inline-ctl"><label>Travel date<input type="date" id="date" min="${today()}" value="${state.date}"></label>
      <label>Bus<select id="bus">${routeBuses.map((item) => `<option value="${esc(idOf(item))}" ${idOf(item) === state.busId ? 'selected' : ''}>${esc(busName(item))}${item.departureTime ? `, ${esc(item.departureTime)}` : ''}</option>`).join('')}</select></label></div>
      ${mine ? `<div class="notice"><span>You hold seat <strong>${mine.seatNumber}</strong> on ${esc(populatedName(mineBus, 'busNumber'))} for this date.</span><button class="btn sm danger" data-cancel="${esc(idOf(mine))}">Cancel booking</button></div>` : ''}
      ${departureError ? `<div class="notice" role="alert">${esc(departureError)}</div>` : ''}
      <div class="legend"><span><i class="lg-available"></i>Available</span><span><i class="lg-booked"></i>Booked</span><span><i class="lg-selected"></i>Selected</span></div>
      <div class="bus-shell"><div class="bus-front"><span>Front</span><span><i class="fa-solid fa-van-shuttle"></i> ${esc(bus?.driverName || 'Driver')}</span></div><div class="seatmap">${seats}</div></div></section>
      <aside class="panel summary"><h2>Trip summary</h2><dl><dt>Bus number</dt><dd>${esc(busName(bus))}</dd><dt>Route</dt><dd>${esc(route.routeName)}</dd><dt>Departure</dt><dd>${esc(bus?.departureTime || '—')}</dd><dt>Total seats</dt><dd>${state.availability.totalSeats}</dd><dt>Available</dt><dd style="color:var(--ok)">${state.availability.availableSeats}</dd><dt>Booked</dt><dd style="color:var(--bad)">${state.availability.bookedSeats}</dd><dt>Your seat</dt><dd>${state.seat ?? (mine ? mine.seatNumber : 'Not selected')}</dd></dl>
      <button class="btn" id="confirm" style="width:100%" ${state.seat && !mine && !departureError ? '' : 'disabled'}><i class="fa-solid fa-check"></i>Confirm booking</button></aside></div>`;
      $('#date').onchange = async (event) => {
        state.date = event.target.value;
        state.seat = null;
        await redraw();
      };
      $('#bus').onchange = async (event) => {
        state.busId = event.target.value;
        state.seat = null;
        await redraw();
      };
      $$('.seat.available,.seat.selected', main).forEach((button) => {
        button.onclick = async () => {
          if (mine) return toast('You already have a booking for this date. Cancel it to choose another seat.', 'error');
          state.seat = Number(button.dataset.seat);
          await redraw();
        };
      });
      $('#confirm').onclick = async () => {
        const latestDepartureError = bookingTimeError(state.date, bus?.departureTime);
        if (latestDepartureError) {
          toast(latestDepartureError, 'error');
          await redraw();
          return;
        }
        const button = $('#confirm');
        button.disabled = true;
        try {
          await api('/bookings', {
            method: 'POST',
            body: JSON.stringify({
              busId: state.busId, routeId: idOf(route), stopId: idOf(stop),
              bookingDate: state.date, seatNumber: state.seat
            })
          });
          toast(`Seat ${state.seat} booked on ${busName(bus)}.`);
          state.seat = null;
          bookings.splice(0, bookings.length, ...await apiAll('/bookings/my-bookings'));
          await redraw();
        } catch (error) {
          toast(error.message, 'error');
          await redraw();
        }
      };
    };
    bindCancel(main, async () => {
      bookings.splice(0, bookings.length, ...await apiAll('/bookings/my-bookings'));
      await draw();
    });
    await draw();
  } catch (error) {
    showPageError(main, error);
  }
}

async function historyPage() {
  const main = $('#main');
  main.innerHTML = '<div class="panel empty">Loading booking history…</div>';
  try {
    const [bookings, routes] = await Promise.all([
      apiAll('/bookings/my-bookings'), api('/routes')
    ]);
    let filter = 'all';
    const draw = () => {
      const rows = bookings.filter((booking) => filter === 'all' || booking.status === filter)
        .sort((a, b) => String(b.bookingDate).localeCompare(String(a.bookingDate)) || String(b.createdAt).localeCompare(String(a.createdAt)));
      main.innerHTML = `<div class="page-head"><div><h1>Booking history</h1><p>Every seat you have reserved or cancelled.</p></div><label class="inline-ctl" style="margin:0"><select id="filter" aria-label="Filter"><option value="all">All bookings</option><option value="confirmed" ${filter === 'confirmed' ? 'selected' : ''}>Confirmed</option><option value="cancelled" ${filter === 'cancelled' ? 'selected' : ''}>Cancelled</option></select></label></div>
      <div class="panel"><div class="table-wrap"><table><thead><tr><th>Date</th><th>Bus</th><th>Route</th><th>Seat</th><th>Status</th><th>Booked on</th><th></th></tr></thead><tbody>${rows.map((booking) => {
        const date = String(booking.bookingDate).slice(0, 10);
        const route = booking.routeId?.routeName || routeName(routes, booking.routeId);
        const bus = booking.busId?.busNumber || 'Unknown bus';
        return `<tr><td>${fmtDate(date)}</td><td>${esc(bus)}</td><td>${esc(route)}</td><td><strong>${booking.seatNumber}</strong></td><td>${badge(booking.status, booking.status === 'confirmed' ? 'ok' : 'bad')}</td><td>${new Date(booking.createdAt).toLocaleDateString('en-IN')}</td><td>${booking.status === 'confirmed' && date >= today() ? `<button class="btn sm danger" data-cancel="${esc(idOf(booking))}">Cancel</button>` : ''}</td></tr>`;
      }).join('') || '<tr><td colspan="7" class="empty">No bookings found for this filter.</td></tr>'}</tbody></table></div></div>`;
      $('#filter').onchange = (event) => {
        filter = event.target.value;
        draw();
      };
    };
    bindCancel(main, async () => {
      bookings.splice(0, bookings.length, ...await apiAll('/bookings/my-bookings'));
      draw();
    });
    draw();
  } catch (error) {
    showPageError(main, error);
  }
}

async function profilePage() {
  const main = $('#main');
  main.innerHTML = '<div class="panel empty profile-loading" role="status"><i class="fa-solid fa-circle-notch fa-spin" aria-hidden="true"></i> Loading your profile…</div>';
  try {
    const profile = await api('/auth/profile');
    currentUser = profile;
    const isAdmin = profile.role === 'admin';
    const [routes, bookings] = isAdmin
      ? [[], []]
      : await Promise.all([api('/routes'), apiAll('/bookings/my-bookings')]);
    const route = routeFor(routes, profile.routeId);
    const stop = stopFor(route, profile.stopId);
    const upcomingBooking = bookings
      .filter((booking) => booking.status === 'confirmed' && String(booking.bookingDate).slice(0, 10) >= today())
      .sort((a, b) => String(a.bookingDate).localeCompare(String(b.bookingDate)))[0];
    const latestBooking = upcomingBooking || bookings[0];
    const routeBuses = route?.assignedBuses || [];
    const assignedBus = upcomingBooking?.busId || (routeBuses.length === 1 ? routeBuses[0] : null);
    const busLabel = assignedBus?.busNumber
      ? `${assignedBus.busNumber}${assignedBus.busName ? ` · ${assignedBus.busName}` : ''}`
      : routeBuses.length > 1 ? `${routeBuses.length} buses on route` : 'Not assigned';
    const department = profile.department || 'Not provided';
    const roleLabel = { student: 'Student', faculty: 'Faculty', admin: 'Administrator' }[profile.role] || 'Account';
    const roleDescription = isAdmin
      ? 'Manage routes, buses, bookings, and campus travel.'
      : `Your ${roleLabel.toLowerCase()} account and campus transportation details.`;
    const bookingSummary = isAdmin
      ? 'Not applicable'
      : latestBooking
        ? `${latestBooking.status === 'confirmed' ? 'Confirmed' : 'Cancelled'}${latestBooking.status === 'confirmed' ? ` · ${fmtDate(String(latestBooking.bookingDate).slice(0, 10))}` : ''}`
        : 'No bookings yet';
    const personalRows = [
      ['Full name', profile.name, 'fa-user'],
      ['Email address', profile.email, 'fa-envelope'],
      ['Phone number', profile.phone, 'fa-phone'],
      ['Department', profile.department, 'fa-building']
    ];
    if (profile.role === 'student') personalRows.push(['Enrollment number', profile.enrollmentNumber, 'fa-id-card']);
    const busNames = routeBuses.map((bus) => bus?.busNumber).filter(Boolean);

    main.innerHTML = `<div class="profile-page">
      <section class="profile-hero" aria-labelledby="profile-name">
        <div class="profile-hero-pattern" aria-hidden="true"></div>
        <div class="profile-hero-content">
          <div class="profile-identity">
            <span class="profile-avatar" aria-hidden="true">${esc(initials(profile.name) || 'U')}</span>
            <div class="profile-heading">
              <span class="profile-eyebrow"><i class="fa-solid fa-shield-halved" aria-hidden="true"></i> CampusRide account</span>
              <h1 id="profile-name">${esc(profile.name || 'CampusRide user')}</h1>
              <p>${esc(department)} <span aria-hidden="true">·</span> ${esc(roleLabel)}</p>
            </div>
          </div>
          <div class="profile-actions">
            <button type="button" class="btn profile-action-primary" data-edit-profile><i class="fa-solid fa-pen" aria-hidden="true"></i> Edit profile</button>
            <button type="button" class="btn profile-action-secondary" data-change-password><i class="fa-solid fa-lock" aria-hidden="true"></i> Change password</button>
            <button type="button" class="btn profile-action-secondary" data-profile-logout><i class="fa-solid fa-right-from-bracket" aria-hidden="true"></i> Log out</button>
          </div>
        </div>
      </section>

      <section class="profile-stats" aria-label="Account summary">
        <article class="profile-stat"><span class="profile-stat-icon"><i class="fa-solid fa-bus" aria-hidden="true"></i></span><div><span class="profile-stat-label">Assigned bus</span><strong>${esc(isAdmin ? 'Not applicable' : busLabel)}</strong><small>${isAdmin ? 'Admin account' : esc(route?.routeName || 'No route assigned')}</small></div></article>
        <article class="profile-stat"><span class="profile-stat-icon profile-stat-purple"><i class="fa-solid fa-ticket" aria-hidden="true"></i></span><div><span class="profile-stat-label">Booking status</span><strong>${esc(bookingSummary)}</strong><small>${isAdmin ? 'Passenger bookings not applicable' : latestBooking ? `Seat ${esc(latestBooking.seatNumber ?? '—')}` : 'Your latest travel activity'}</small></div></article>
        <article class="profile-stat"><span class="profile-stat-icon profile-stat-green"><i class="fa-solid fa-user-shield" aria-hidden="true"></i></span><div><span class="profile-stat-label">Account role</span><strong>${esc(roleLabel)}</strong><small>${profile.isActive === false ? 'Account inactive' : 'Account active'}</small></div></article>
      </section>

      <div class="profile-sections">
        <section class="panel profile-panel" aria-labelledby="personal-title">
          <div class="profile-panel-heading"><span class="profile-section-icon"><i class="fa-solid fa-address-card" aria-hidden="true"></i></span><div><h2 id="personal-title">Personal information</h2><p>Your account details${isAdmin ? ' and administrator access' : ''}.</p></div></div>
          <div class="profile-details">${personalRows.map(([label, value, icon]) => `<div class="profile-detail"><span class="profile-detail-icon"><i class="fa-solid ${icon}" aria-hidden="true"></i></span><div><span>${esc(label)}</span><strong>${esc(value || 'Not provided')}</strong></div></div>`).join('')}</div>
        </section>
        ${isAdmin ? `<section class="panel profile-panel profile-admin-panel" aria-labelledby="admin-access-title">
          <div class="profile-panel-heading"><span class="profile-section-icon profile-section-blue"><i class="fa-solid fa-user-shield" aria-hidden="true"></i></span><div><h2 id="admin-access-title">Administrator access</h2><p>${esc(roleDescription)}</p></div></div>
          <div class="profile-role-note"><i class="fa-solid ${profile.isActive === false ? 'fa-circle-exclamation' : 'fa-circle-check'}" aria-hidden="true"></i><span><strong>${profile.isActive === false ? 'Account inactive' : 'Account active'}</strong><small>${profile.isActive === false ? 'Contact a system operator if you need access restored.' : 'Your account can access CampusRide administration tools.'}</small></span></div>
        </section>` : `<section class="panel profile-panel" aria-labelledby="transport-title">
          <div class="profile-panel-heading"><span class="profile-section-icon profile-section-blue"><i class="fa-solid fa-route" aria-hidden="true"></i></span><div><h2 id="transport-title">Transportation details</h2><p>Your assigned campus route and booking.</p></div></div>
          <div class="profile-details">
            <div class="profile-detail"><span class="profile-detail-icon"><i class="fa-solid fa-map-location-dot" aria-hidden="true"></i></span><div><span>Assigned route</span><strong>${esc(route?.routeName || 'Not assigned')}</strong>${route ? `<small>${esc(route.startingPoint || '')}${route.startingPoint && route.destination ? ' → ' : ''}${esc(route.destination || '')}</small>` : ''}</div></div>
            <div class="profile-detail"><span class="profile-detail-icon"><i class="fa-solid fa-location-dot" aria-hidden="true"></i></span><div><span>Pickup stop</span><strong>${esc(stop?.name || 'Not assigned')}</strong>${stop?.address ? `<small>${esc(stop.address)}</small>` : ''}</div></div>
            <div class="profile-detail"><span class="profile-detail-icon"><i class="fa-solid fa-bus-simple" aria-hidden="true"></i></span><div><span>Route buses</span><strong>${esc(busNames.length ? busNames.join(', ') : 'No bus assigned')}</strong>${assignedBus?.busType ? `<small>${esc(assignedBus.busType)}</small>` : ''}</div></div>
            <div class="profile-detail"><span class="profile-detail-icon"><i class="fa-solid fa-calendar-check" aria-hidden="true"></i></span><div><span>${upcomingBooking ? 'Next booking' : 'Latest booking'}</span><strong>${latestBooking ? `${esc(fmtDate(String(latestBooking.bookingDate).slice(0, 10)))} · Seat ${esc(latestBooking.seatNumber ?? '—')}` : 'No booking yet'}</strong>${latestBooking ? `<small>${esc(latestBooking.status)}</small>` : ''}</div></div>
          </div>
        </section>`}
      </div>
    </div>`;

    $('[data-edit-profile]', main).onclick = () => openForm('Edit profile', [
      { name: 'name', label: 'Full name' },
      { name: 'phone', label: 'Phone number', required: false }
    ], profile, async (values) => {
      currentUser = await api('/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ name: values.name, phone: values.phone })
      });
    }, 'Save changes', { successMessage: 'Profile updated.', afterSave: async () => {
      await profilePage();
      renderShell();
    } });

    $('[data-change-password]', main).onclick = () => {
      const passwordFields = [
        { name: 'currentPassword', label: 'Current password', type: 'password', minLength: 12 },
        { name: 'newPassword', label: 'New password', type: 'password', minLength: 12 },
        { name: 'confirmPassword', label: 'Confirm new password', type: 'password', minLength: 12 }
      ];
      const wrapper = modal('Change password', `<p class="profile-modal-help">Choose a new password with at least 12 characters.</p><form novalidate><div class="form-err" role="alert"></div>${passwordFields.map((field) => fieldHTML(field, '')).join('')}<div class="form-actions"><button type="button" class="btn ghost" data-close>Cancel</button><button type="submit" class="btn">Update password</button></div></form>`);
      $('form', wrapper).onsubmit = async (event) => {
        event.preventDefault();
        const values = validate(event.target, passwordFields);
        if (!values) return;
        const formError = $('.form-err', wrapper);
        if (values.newPassword !== values.confirmPassword) {
          formError.textContent = 'New password and confirmation do not match.';
          return;
        }
        const button = $('button[type="submit"]', event.target);
        button.disabled = true;
        formError.textContent = '';
        try {
          currentUser = await api('/auth/profile', {
            method: 'PATCH',
            body: JSON.stringify({
              currentPassword: values.currentPassword,
              newPassword: values.newPassword
            })
          });
          closeModal();
          toast('Password updated.');
        } catch (error) {
          formError.textContent = error.message;
          button.disabled = false;
        }
      };
    };
    $('[data-profile-logout]', main).onclick = () => {
      localStorage.removeItem(API_TOKEN_KEY);
      location.href = '../index.html';
    };
  } catch (error) {
    showPageError(main, error);
  }
}

Pages.booking = bookingPage;
Pages.history = historyPage;
Pages.profile = profilePage;
Pages._userDashboard = userDashboard;

async function initLogin() {
  const form = $('#login');
  const token = localStorage.getItem(API_TOKEN_KEY);
  if (token) {
    try {
      currentUser = await api('/auth/profile');
      location.replace(`pages/${HOME[currentUser.role]}`);
      return;
    } catch (_error) {
      localStorage.removeItem(API_TOKEN_KEY);
    }
  }
  let selectedRole = 'student';
  $$('.role-tabs button').forEach((button) => {
    button.onclick = () => {
      selectedRole = button.dataset.role;
      $$('.role-tabs button').forEach((tab) => tab.classList.toggle('on', tab === button));
    };
  });
  form.onsubmit = async (event) => {
    event.preventDefault();
    const values = validate(form, [
      { name: 'email', label: 'Email', type: 'email' },
      { name: 'password', label: 'Password', type: 'password', minLength: 12 }
    ]);
    if (!values) return;
    const message = $('.form-err', form);
    message.textContent = '';
    const button = $('button[type="submit"],button:not([type])', form);
    button.disabled = true;
    try {
      const result = await api('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: values.email, password: values.password })
      });
      if (result.user.role !== selectedRole) {
        message.textContent = `This account is not registered as ${selectedRole}.`;
        button.disabled = false;
        return;
      }
      localStorage.setItem(API_TOKEN_KEY, result.token);
      location.href = `pages/${HOME[result.user.role]}`;
    } catch (error) {
      message.textContent = error.message;
      button.disabled = false;
    }
  };
}

document.addEventListener('DOMContentLoaded', async () => {
  const page = document.body.dataset.page;
  if (page === 'login') {
    await initLogin();
    return;
  }
  if (!localStorage.getItem(API_TOKEN_KEY)) {
    location.replace('../index.html');
    return;
  }
  try {
    currentUser = await api('/auth/profile');
  } catch (_error) {
    localStorage.removeItem(API_TOKEN_KEY);
    location.replace('../index.html');
    return;
  }
  if (!ACCESS[page]) {
    showPageError($('#main'), new Error('This page is not available.'));
    return;
  }
  if (!ACCESS[page].includes(currentUser.role)) {
    location.replace(HOME[currentUser.role]);
    return;
  }
  renderShell();
  if (page === 'admin-dashboard') {
    Pages['admin-dashboard']?.();
  } else if (page === 'student-dashboard' || page === 'faculty-dashboard') {
    await Pages._userDashboard();
  } else {
    await Pages[page]?.();
  }
});
