/* MediCare Plus - page logic */
(function () {
  const { api, toast, esc, money, param, handleForm, fmtDate, adminPanel, isoDate, statCards } = window.App;
  const ICONS = {
    'General Physician': '🩺', Cardiologist: '❤️', Gynecologist: '🤰',
    Pediatrician: '🧸', Dermatologist: '✨', 'Orthopedic Surgeon': '🦴',
  };
  const to12h = (t) => {
    const [h, m] = t.split(':').map(Number);
    return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
  };

  function doctorCard(d) {
    return `
      <div class="card card-hover">
        <div class="card-media">${d.emoji}</div>
        <span class="badge">${esc(d.specialty)}</span>
        <h3 style="margin-top:10px">${esc(d.name)}</h3>
        <p class="muted" style="font-size:.88rem;margin-bottom:6px">${esc(d.qualification)} · ${d.experience} yrs experience</p>
        <p class="muted" style="font-size:.88rem">🗓 ${d.dayNames.join(', ')} · ${to12h(d.start)} to ${to12h(d.end)}</p>
        <div class="card-row">
          <span class="price">${money(d.fee)}</span>
          <a class="btn btn-sm" href="/appointment?doctor=${encodeURIComponent(d.id)}">Book</a>
        </div>
      </div>`;
  }

  async function initHome() {
    const spGrid = document.getElementById('specialtyGrid');
    const docGrid = document.getElementById('doctorPreview');
    try {
      const [specs, docs] = await Promise.all([api.get('/api/specialties'), api.get('/api/doctors')]);
      spGrid.innerHTML = specs.map((s) => `
        <a class="card card-hover" href="/doctors?specialty=${encodeURIComponent(s)}" style="color:inherit">
          <div class="icon-box">${ICONS[s] || '🩺'}</div><h3>${esc(s)}</h3>
          <p class="muted" style="margin:0">${docs.filter((d) => d.specialty === s).length} doctor(s) available</p>
        </a>`).join('');
      docGrid.innerHTML = docs.slice(0, 3).map(doctorCard).join('');
    } catch (e) {
      spGrid.innerHTML = docGrid.innerHTML = `<div class="empty">${esc(e.message)}</div>`;
    }
  }

  async function initDoctors() {
    const grid = document.getElementById('doctorsGrid');
    const search = document.getElementById('docSearch');
    const sel = document.getElementById('docSpecialty');
    try {
      const specs = await api.get('/api/specialties');
      sel.innerHTML += specs.map((s) => `<option>${esc(s)}</option>`).join('');
    } catch (e) { /* filters stay empty */ }
    if (param('specialty')) sel.value = param('specialty');
    let t;
    async function load() {
      try {
        const docs = await api.get(`/api/doctors?specialty=${encodeURIComponent(sel.value)}&q=${encodeURIComponent(search.value.trim())}`);
        grid.innerHTML = docs.length ? docs.map(doctorCard).join('') : '<div class="empty">No doctors match your search.</div>';
      } catch (e) { grid.innerHTML = `<div class="empty">${esc(e.message)}</div>`; }
    }
    sel.addEventListener('change', load);
    search.addEventListener('input', () => { clearTimeout(t); t = setTimeout(load, 250); });
    load();
  }

  async function initAppointment() {
    const docSel = document.getElementById('doctorId');
    const dateEl = document.getElementById('date');
    const slotsEl = document.getElementById('slots');
    const timeEl = document.getElementById('time');
    const summary = document.getElementById('doctorSummary');
    let doctors = [];
    try { doctors = await api.get('/api/doctors'); } catch (e) { toast(e.message, 'error'); return; }
    docSel.innerHTML = doctors.map((d) => `<option value="${esc(d.id)}">${esc(d.name)} (${esc(d.specialty)})</option>`).join('');
    if (param('doctor') && doctors.some((d) => d.id === param('doctor'))) docSel.value = param('doctor');

    // default date: next day this doctor works
    function nextWorkingDay(doc) {
      const d = new Date();
      for (let i = 0; i < 8; i++) {
        if (doc.days.includes(d.getDay()) && (i > 0 || new Date().getHours() < Number(doc.end.split(':')[0]) - 1)) return isoDate(d);
        d.setDate(d.getDate() + 1);
      }
      return isoDate(new Date());
    }

    dateEl.min = isoDate(new Date());

    function renderSummary(doc) {
      summary.innerHTML = `
        <div class="card-media" style="font-size:4.5rem">${doc.emoji}</div>
        <h3>${esc(doc.name)}</h3>
        <span class="badge">${esc(doc.specialty)}</span>
        <p class="muted" style="margin-top:10px;font-size:.9rem">${esc(doc.bio)}</p>
        <div class="summary-line"><span>Qualification</span><span>${esc(doc.qualification)}</span></div>
        <div class="summary-line"><span>Days</span><span>${doc.dayNames.join(', ')}</span></div>
        <div class="summary-line"><span>Timings</span><span>${to12h(doc.start)} - ${to12h(doc.end)}</span></div>
        <div class="summary-line total"><span>Consultation fee</span><span>${money(doc.fee)}</span></div>
        <p class="muted" style="font-size:.85rem">Pay at the clinic reception.</p>`;
    }

    async function loadSlots() {
      timeEl.value = '';
      slotsEl.innerHTML = '<span class="muted">Loading slots...</span>';
      try {
        const r = await api.get(`/api/doctors/${encodeURIComponent(docSel.value)}/slots?date=${dateEl.value}`);
        if (r.message) { slotsEl.innerHTML = `<span class="badge badge-yellow">${esc(r.message)}</span>`; return; }
        const free = r.slots.filter((s) => s.free);
        slotsEl.innerHTML = free.length
          ? r.slots.map((s) => `<button type="button" class="slot" data-time="${s.time}" ${s.free ? '' : 'disabled'}>${to12h(s.time)}</button>`).join('')
          : '<span class="badge badge-red">Fully booked on this date. Please pick another day.</span>';
      } catch (e) {
        slotsEl.innerHTML = `<span class="badge badge-yellow">${esc(e.message)}</span>`;
      }
    }

    function onDoctorChange() {
      const doc = doctors.find((d) => d.id === docSel.value);
      renderSummary(doc);
      dateEl.value = nextWorkingDay(doc);
      loadSlots();
    }

    slotsEl.addEventListener('click', (e) => {
      const b = e.target.closest('.slot');
      if (!b || b.disabled) return;
      slotsEl.querySelectorAll('.slot').forEach((s) => s.classList.remove('active'));
      b.classList.add('active');
      timeEl.value = b.dataset.time;
    });
    docSel.addEventListener('change', onDoctorChange);
    dateEl.addEventListener('change', loadSlots);
    onDoctorChange();

    handleForm(document.getElementById('apptForm'), async (data) => {
      if (!data.time) throw new Error('Please select a time slot');
      try {
        const a = await api.post('/api/appointments', data);
        toast('Appointment booked! ID: ' + a.id);
        setTimeout(() => {
          location.href = `/status?id=${encodeURIComponent(a.id)}&phone=${encodeURIComponent(a.patient.phone)}`;
        }, 900);
      } catch (e) {
        if (e.status === 409) loadSlots();
        throw e;
      }
    });
  }

  function badge(s) {
    const cls = { Booked: 'badge-green', Completed: 'badge-gray', 'No-show': 'badge-yellow', Cancelled: 'badge-red' }[s];
    return `<span class="badge ${cls}">${esc(s)}</span>`;
  }

  function initStatus() {
    const box = document.getElementById('statusResult');
    let current = null;
    function render(a) {
      current = a;
      box.innerHTML = `
        <div class="card-row" style="margin-top:0"><h3 style="margin:0">Appointment ${esc(a.id)}</h3>${badge(a.status)}</div>
        <p class="muted">Booked on ${fmtDate(a.createdAt)}</p>
        <div class="summary-line"><span>Patient</span><span>${esc(a.patient.name)} (${a.patient.age} yrs)</span></div>
        <div class="summary-line"><span>Doctor</span><span>${esc(a.doctorName)}</span></div>
        <div class="summary-line"><span>Specialty</span><span>${esc(a.specialty)}</span></div>
        <div class="summary-line"><span>Date</span><span>${fmtDate(a.date)}</span></div>
        <div class="summary-line"><span>Time</span><span>${to12h(a.time)}</span></div>
        <div class="summary-line total"><span>Fee (pay at clinic)</span><span>${money(a.fee)}</span></div>
        <p class="muted" style="font-size:.88rem">Please arrive 10 minutes early and show this ID at reception.</p>
        ${a.status === 'Booked' ? '<button class="btn btn-danger btn-sm" id="cancelBtn">Cancel Appointment</button>' : ''}`;
      box.classList.remove('hidden');
    }
    const find = async (aid, phone) =>
      render(await api.get(`/api/appointments/${encodeURIComponent(aid)}?phone=${encodeURIComponent(phone)}`));

    handleForm(document.getElementById('statusForm'), async (d) => { box.classList.add('hidden'); await find(d.id, d.phone); });
    box.addEventListener('click', async (e) => {
      if (e.target.id !== 'cancelBtn' || !current) return;
      if (!window.confirm('Cancel this appointment?')) return;
      try {
        render(await api.post(`/api/appointments/${encodeURIComponent(current.id)}/cancel`, { phone: current.patient.phone }));
        toast('Appointment cancelled');
      } catch (err) { toast(err.message, 'error'); }
    });
    if (param('id') && param('phone')) {
      document.getElementById('aid').value = param('id');
      document.getElementById('aphone').value = param('phone');
      find(param('id'), param('phone')).catch((e) => toast(e.message, 'error'));
    }
  }

  function initAdmin() {
    const dateEl = document.getElementById('adminDate');
    const statuses = ['Booked', 'Completed', 'No-show', 'Cancelled'];
    const panel = adminPanel('mc_admin', async (headers) => {
      const r = await api.get('/api/admin/appointments?date=' + dateEl.value, headers);
      document.getElementById('statsGrid').innerHTML = statCards([
        ['Total appointments', r.stats.total], ['Today', r.stats.today],
        ['Upcoming', r.stats.upcoming], ['Completed', r.stats.completed],
      ]);
      document.getElementById('apptBody').innerHTML = r.appointments.length ? r.appointments.map((a) => `
        <tr>
          <td><strong>${esc(a.id)}</strong></td>
          <td>${fmtDate(a.date)}<br><span class="muted">${to12h(a.time)}</span></td>
          <td>${esc(a.patient.name)}<br><span class="muted">${esc(a.patient.phone)} · ${a.patient.age} yrs · ${esc(a.patient.gender)}</span></td>
          <td>${esc(a.doctorName)}<br><span class="muted">${esc(a.specialty)}</span></td>
          <td>${esc(a.reason) || '<span class="muted">-</span>'}</td>
          <td><select data-appt="${esc(a.id)}">${statuses.map((s) => `<option${s === a.status ? ' selected' : ''}>${s}</option>`).join('')}</select></td>
        </tr>`).join('') : '<tr><td colspan="6" class="empty">No appointments for this filter.</td></tr>';
    });
    dateEl.addEventListener('change', () => panel.refresh().catch((e) => toast(e.message, 'error')));
    document.getElementById('allDates').addEventListener('click', () => { dateEl.value = ''; panel.refresh().catch((e) => toast(e.message, 'error')); });
    document.getElementById('apptBody').addEventListener('change', async (e) => {
      const sel = e.target.closest('[data-appt]');
      if (!sel) return;
      try {
        await api.patch('/api/admin/appointments/' + encodeURIComponent(sel.dataset.appt), { status: sel.value }, panel.headers());
        toast('Status updated');
        panel.refresh();
      } catch (err) { toast(err.message, 'error'); }
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    const inits = { index: initHome, doctors: initDoctors, appointment: initAppointment, status: initStatus, admin: initAdmin };
    const fn = inits[document.body.dataset.page];
    if (fn) fn();
  });
})();
