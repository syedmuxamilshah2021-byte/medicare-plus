process.env.TZ = process.env.TZ || 'Asia/Karachi';
const { createApp, start } = require('./lib/server-base');
const { db, save, id } = require('./lib/db');
const { clean, missing, isPhone, adminOnly, mountContact } = require('./lib/util');

const app = createApp();
const SLOT_MINUTES = 30;
const STATUSES = ['Booked', 'Completed', 'No-show', 'Cancelled'];
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const pad = (n) => String(n).padStart(2, '0');
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const nowTime = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const toMin = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const toTime = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;

function publicDoctor(d) {
  return { ...d, dayNames: d.days.map((n) => DAY_NAMES[n]) };
}

// All slots for a doctor on a date, marked free or taken. Returns { error } on bad input.
function slotsFor(doc, date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '') || isNaN(Date.parse(date))) return { error: 'Please select a valid date' };
  if (date < todayStr()) return { error: 'Date cannot be in the past' };
  const weekday = new Date(date + 'T12:00:00').getDay();
  if (!doc.days.includes(weekday)) {
    return { slots: [], message: `${doc.name} is not available on ${DAY_NAMES[weekday]}. Available: ${doc.days.map((n) => DAY_NAMES[n]).join(', ')}` };
  }
  const taken = db().appointments
    .filter((a) => a.doctorId === doc.id && a.date === date && a.status !== 'Cancelled')
    .map((a) => a.time);
  const slots = [];
  for (let m = toMin(doc.start); m < toMin(doc.end); m += SLOT_MINUTES) {
    const time = toTime(m);
    const past = date === todayStr() && time <= nowTime();
    slots.push({ time, free: !past && !taken.includes(time) });
  }
  return { slots };
}

app.get('/api/specialties', (req, res) => {
  res.json([...new Set(db().doctors.map((d) => d.specialty))]);
});

app.get('/api/doctors', (req, res) => {
  const { specialty, q } = req.query;
  let list = db().doctors;
  if (specialty) list = list.filter((d) => d.specialty === specialty);
  if (q) {
    const s = String(q).toLowerCase();
    list = list.filter((d) => (d.name + ' ' + d.specialty + ' ' + d.bio).toLowerCase().includes(s));
  }
  res.json(list.map(publicDoctor));
});

app.get('/api/doctors/:id', (req, res) => {
  const doc = db().doctors.find((d) => d.id === req.params.id);
  if (!doc) return res.status(404).json({ error: 'Doctor not found' });
  res.json(publicDoctor(doc));
});

app.get('/api/doctors/:id/slots', (req, res) => {
  const doc = db().doctors.find((d) => d.id === req.params.id);
  if (!doc) return res.status(404).json({ error: 'Doctor not found' });
  const r = slotsFor(doc, req.query.date);
  if (r.error) return res.status(400).json({ error: r.error });
  res.json(r);
});

app.post('/api/appointments', (req, res) => {
  const b = req.body || {};
  const err = missing(b, ['doctorId', 'date', 'time', 'patientName', 'phone', 'age']);
  if (err) return res.status(400).json({ error: err });
  const doc = db().doctors.find((d) => d.id === b.doctorId);
  if (!doc) return res.status(404).json({ error: 'Doctor not found' });
  if (!isPhone(b.phone)) return res.status(400).json({ error: 'Please enter a valid phone number' });
  const age = Number(b.age);
  if (!(age >= 0 && age <= 120)) return res.status(400).json({ error: 'Please enter a valid age' });
  const r = slotsFor(doc, b.date);
  if (r.error) return res.status(400).json({ error: r.error });
  const slot = r.slots.find((s) => s.time === b.time);
  if (!slot) return res.status(400).json({ error: 'Selected time is not in the doctor\'s schedule' });
  if (!slot.free) return res.status(409).json({ error: 'Sorry, this slot was just taken. Please pick another time.' });

  const appt = {
    id: id('MC'),
    doctorId: doc.id,
    doctorName: doc.name,
    specialty: doc.specialty,
    fee: doc.fee,
    date: b.date,
    time: b.time,
    patient: { name: clean(b.patientName, 80), phone: clean(b.phone, 20), age, gender: clean(b.gender, 10) },
    reason: clean(b.reason, 300),
    status: 'Booked',
    createdAt: new Date().toISOString(),
  };
  db().appointments.unshift(appt);
  save();
  res.status(201).json(appt);
});

function findOwn(req) {
  const a = db().appointments.find((x) => x.id === String(req.params.id).trim().toUpperCase());
  const phone = String(req.query.phone || (req.body && req.body.phone) || '').replace(/\D/g, '');
  return a && phone && a.patient.phone.replace(/\D/g, '') === phone ? a : null;
}

app.get('/api/appointments/:id', (req, res) => {
  const a = findOwn(req);
  if (!a) return res.status(404).json({ error: 'No appointment found with this ID and phone number' });
  res.json(a);
});

app.post('/api/appointments/:id/cancel', (req, res) => {
  const a = findOwn(req);
  if (!a) return res.status(404).json({ error: 'No appointment found with this ID and phone number' });
  if (a.status !== 'Booked') return res.status(400).json({ error: `This appointment is already ${a.status.toLowerCase()}` });
  a.status = 'Cancelled';
  save();
  res.json(a);
});

app.get('/api/admin/appointments', adminOnly, (req, res) => {
  const all = db().appointments;
  const list = req.query.date ? all.filter((a) => a.date === req.query.date) : all;
  const today = todayStr();
  res.json({
    stats: {
      total: all.length,
      today: all.filter((a) => a.date === today && a.status !== 'Cancelled').length,
      upcoming: all.filter((a) => a.date >= today && a.status === 'Booked').length,
      completed: all.filter((a) => a.status === 'Completed').length,
    },
    appointments: list.slice().sort((x, y) => (x.date + x.time).localeCompare(y.date + y.time)),
  });
});

app.patch('/api/admin/appointments/:id', adminOnly, (req, res) => {
  const a = db().appointments.find((x) => x.id === req.params.id);
  if (!a) return res.status(404).json({ error: 'Appointment not found' });
  const status = req.body && req.body.status;
  if (!STATUSES.includes(status)) return res.status(400).json({ error: 'Invalid status' });
  // Restoring a cancelled appointment must not double-book the slot
  if (a.status === 'Cancelled' && status !== 'Cancelled' && db().appointments.some((x) =>
    x.id !== a.id && x.doctorId === a.doctorId && x.date === a.date && x.time === a.time && x.status !== 'Cancelled')) {
    return res.status(409).json({ error: 'This slot has been booked by another patient' });
  }
  a.status = status;
  save();
  res.json(a);
});

mountContact(app);
start(app, 'MediCare Plus');
