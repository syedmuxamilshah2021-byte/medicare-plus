/* MediCare Plus - page logic */
(function () {
  const { api, toast, esc, money, param, handleForm, fmtDate, adminPanel, isoDate, statCards, img, icon, stars } = window.App;
  const SPEC_ICON = {
    'General Physician': 'stethoscope', Cardiologist: 'heart', Gynecologist: 'user',
    Pediatrician: 'baby', Dermatologist: 'sparkles', 'Orthopedic Surgeon': 'bone',
  };
  const SPEC_TEXT = {
    'General Physician': 'Check-ups, fevers, diabetes and blood pressure care.',
    Cardiologist: 'Heart health, chest pain, ECG and echo.',
    Gynecologist: "Pregnancy care and women's health.",
    Pediatrician: 'Child health, growth and vaccinations.',
    Dermatologist: 'Skin, hair and nail treatments.',
    'Orthopedic Surgeon': 'Joint pain, fractures and sports injuries.',
  };
  const to12h = (t) => {
    const [h, m] = t.split(':').map(Number);
    return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
  };

  function doctorCard(d) {
    const q = encodeURIComponent(d.id);
    return `
      <article class="card card-hover doc-card">
        <a class="card-media" href="/doctor?id=${q}"><img src="${img(d.image, 600)}" alt="${esc(d.name)}" loading="lazy"><span class="tag badge badge-dark">${esc(d.specialty)}</span></a>
        <div class="dish-top">${stars(Math.round(d.rating))}<span class="muted">${d.rating} (${d.reviews} reviews)</span></div>
        <h3><a href="/doctor?id=${q}">${esc(d.name)}</a></h3>
        <p class="muted" style="font-size:.9rem;margin-bottom:6px">${esc(d.qualification)} · ${d.experience} years experience</p>
        <div class="meta"><span>${icon('calendar')} ${d.dayNames.join(', ')}</span><span>${icon('clock')} ${to12h(d.start)} – ${to12h(d.end)}</span></div>
        <div class="card-row">
          <span class="price">${money(d.fee)} <small>/ visit</small></span>
          <a class="btn btn-sm" href="/appointment?doctor=${encodeURIComponent(d.id)}">Book</a>
        </div>
      </article>`;
  }

  async function initHome() {
    const spGrid = document.getElementById('specialtyGrid');
    const docGrid = document.getElementById('doctorPreview');
    try {
      const [specs, docs] = await Promise.all([api.get('/api/specialties'), api.get('/api/doctors')]);
      spGrid.innerHTML = specs.map((s) => `
        <a class="card card-hover spec" href="/doctors?specialty=${encodeURIComponent(s)}">
          <div class="icon-box">${icon(SPEC_ICON[s] || 'stethoscope')}</div><h3>${esc(s)}</h3>
          <p class="muted">${esc(SPEC_TEXT[s] || '')}</p>
          <span class="link-arrow">${docs.filter((d) => d.specialty === s).length} doctor(s) ${icon('arrow')}</span>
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
        <div class="card-media"><img src="${img(doc.image, 600)}" alt="${esc(doc.name)}"></div>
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

  async function initDoctor() {
    const id = param('id');
    if (!id) { location.replace('/doctors'); return; }
    const box = document.getElementById('docProfile');
    let d;
    try { d = await api.get('/api/doctors/' + encodeURIComponent(id)); } catch (e) {
      box.innerHTML = `<div class="empty">${esc(e.message)}. <a href="/doctors">See all doctors</a></div>`;
      return;
    }
    document.title = d.name + ' | MediCare Plus';
    document.getElementById('docTitle').textContent = d.name;
    document.getElementById('crumbName').textContent = d.name;
    document.getElementById('docSub').textContent = `${d.specialty} · ${d.qualification}`;
    box.innerHTML = `
      <div class="split profile">
        <div>
          <div class="card profile-card">
            <img class="profile-photo" src="${img(d.image, 700)}" alt="${esc(d.name)}">
            <div>
              <span class="badge">${esc(d.specialty)}</span>
              <h2 style="margin:10px 0 6px;font-size:2rem">${esc(d.name)}</h2>
              <p class="muted">${esc(d.qualification)}</p>
              <div class="dish-top">${stars(Math.round(d.rating))}<span class="muted">${d.rating} from ${d.reviews} patient reviews</span></div>
              <p class="lead" style="margin-top:14px">${esc(d.bio)}</p>
            </div>
          </div>
          <div class="grid grid-3" style="margin-top:24px">
            <div class="card feature"><div class="icon-box">${icon('award')}</div><div><h3>${d.experience} years</h3><p>Clinical experience</p></div></div>
            <div class="card feature"><div class="icon-box">${icon('globe')}</div><div><h3>Languages</h3><p>${d.languages.map(esc).join(', ')}</p></div></div>
            <div class="card feature"><div class="icon-box">${icon('book')}</div><div><h3>Trained at</h3><p>${esc(d.trained)}</p></div></div>
          </div>
        </div>
        <aside class="card sticky">
          <h3>Clinic schedule</h3>
          <div class="summary-line"><span>Days</span><span>${d.dayNames.join(', ')}</span></div>
          <div class="summary-line"><span>Timings</span><span>${to12h(d.start)} – ${to12h(d.end)}</span></div>
          <div class="summary-line"><span>Slot length</span><span>30 minutes</span></div>
          <div class="summary-line total"><span>Consultation fee</span><span>${money(d.fee)}</span></div>
          <a class="btn btn-block" style="margin-top:14px" href="/appointment?doctor=${encodeURIComponent(d.id)}">${icon('calendar')} Book with ${esc(d.name.split(' ').slice(0, 2).join(' '))}</a>
          <p class="muted" style="font-size:.85rem;margin:12px 0 0">Fee is paid at reception. Free cancellation any time before your visit.</p>
        </aside>
      </div>`;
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
    const inits = { index: initHome, doctors: initDoctors, doctor: initDoctor, appointment: initAppointment, status: initStatus, admin: initAdmin };
    const fn = inits[document.body.dataset.page];
    if (fn) fn();
  });
})();
