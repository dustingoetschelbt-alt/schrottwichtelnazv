const express = require('express');
const path = require('path');
const fs = require('fs');
const bodyParser = require('body-parser');
const session = require('express-session');

const app = express();
const PORT = process.env.PORT || 3000;

// Teilnehmer-Liste
const participants = [
  { id: 'dustin',   name: 'Dustin Götschel' },
  { id: 'vanessa',  name: 'Vanessa Gorenflo' },
  { id: 'michael',  name: 'Michael Imgrund' },
  { id: 'jochen',   name: 'Jochen Schertheim' },
  { id: 'nico',     name: 'Nico Ebersoll' },
  { id: 'gerhard',  name: 'Gerhard Süpfle' },
  { id: 'friedrich',name: 'Friedrich Dieterle' }
];

const ADMIN_USERNAME = 'Dustin';
const ADMIN_PASSWORD = 'Hallo';

const DATA_FILE = path.join(__dirname, 'data.json');

// Middleware
app.use(bodyParser.json());

app.use(session({
  secret: 'super-secret-schrottwichteln-key',
  resave: false,
  saveUninitialized: false
}));

app.use(express.static(path.join(__dirname, 'public')));

// Hilfsfunktionen zum Laden/Speichern der Daten
function loadData() {
  if (!fs.existsSync(DATA_FILE)) {
    return { assignments: {}, drawn: [] };
  }
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    const data = JSON.parse(raw);
    return {
      assignments: data.assignments || {},
      drawn: data.drawn || []
    };
  } catch (err) {
    console.error('Fehler beim Laden von data.json:', err);
    return { assignments: {}, drawn: [] };
  }
}

function saveData(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), 'utf8');
}

// Zufällige Derangement-Erzeugung (keiner zieht sich selbst)
function createDerangement() {
  const ids = participants.map(p => p.id);
  let derangement = [...ids];
  const original = [...ids];

  let attempts = 0;
  const maxAttempts = 1000;

  do {
    for (let i = derangement.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [derangement[i], derangement[j]] = [derangement[j], derangement[i]];
    }
    attempts++;
  } while (!isDerangement(original, derangement) && attempts < maxAttempts);

  if (!isDerangement(original, derangement)) {
    throw new Error('Konnte kein gültiges Derangement erzeugen.');
  }

  const assignments = {};
  for (let i = 0; i < ids.length; i++) {
    assignments[ids[i]] = derangement[i];
  }
  return assignments;
}

function isDerangement(original, perm) {
  if (original.length !== perm.length) return false;
  for (let i = 0; i < original.length; i++) {
    if (original[i] === perm[i]) {
      return false;
    }
  }
  return true;
}

function getParticipantById(id) {
  return participants.find(p => p.id === id);
}

// API: Teilnehmerliste (ohne Partner, ohne Status wer schon gezogen hat)
app.get('/api/participants', (req, res) => {
  const list = participants.map(p => ({
    id: p.id,
    name: p.name
  }));

  res.json({ participants: list });
});

// API: Ziehung für eine Person
app.post('/api/draw', (req, res) => {
  const { participantId } = req.body;

  if (!participantId) {
    return res.status(400).json({ success: false, message: 'participantId fehlt.' });
  }

  const participant = getParticipantById(participantId);
  if (!participant) {
    return res.status(400).json({ success: false, message: 'Unbekannter Teilnehmer.' });
  }

  const data = loadData();

  if (data.drawn.includes(participantId)) {
    return res.status(400).json({
      success: false,
      message: 'Du hast deinen Wichtelpartner bereits gezogen.'
    });
  }

  if (!data.assignments || Object.keys(data.assignments).length === 0) {
    try {
      data.assignments = createDerangement();
    } catch (err) {
      console.error('Fehler beim Erzeugen des Derangements:', err);
      return res.status(500).json({
        success: false,
        message: 'Interner Fehler bei der Auslosung.'
      });
    }
  }

  const receiverId = data.assignments[participantId];
  const receiver = getParticipantById(receiverId);

  if (!receiver) {
    return res.status(500).json({
      success: false,
      message: 'Interner Fehler: Kein Partner gefunden.'
    });
  }

  if (!data.drawn.includes(participantId)) {
    data.drawn.push(participantId);
  }

  saveData(data);

  res.json({
    success: true,
    receiverName: receiver.name
  });
});

// API: Admin-Login
app.post('/api/admin/login', (req, res) => {
  const { username, password } = req.body;

  if (username === ADMIN_USERNAME && password === ADMIN_PASSWORD) {
    req.session.isAdmin = true;
    return res.json({ success: true, message: 'Erfolgreich eingeloggt.' });
  } else {
    return res.status(401).json({ success: false, message: 'Login-Daten ungültig.' });
  }
});

// API: Admin-Status
app.get('/api/admin/status', (req, res) => {
  res.json({ isAdmin: !!req.session.isAdmin });
});

// API: Admin-Logout
app.post('/api/admin/logout', (req, res) => {
  req.session.destroy(err => {
    if (err) {
      console.error('Fehler beim Logout:', err);
      return res.status(500).json({ success: false, message: 'Logout fehlgeschlagen.' });
    }
    res.json({ success: true, message: 'Ausgeloggt.' });
  });
});

// API: Admin-Reset
app.post('/api/admin/reset', (req, res) => {
  if (!req.session.isAdmin) {
    return res.status(403).json({ success: false, message: 'Nicht autorisiert.' });
  }

  const emptyData = { assignments: {}, drawn: [] };
  saveData(emptyData);

  res.json({ success: true, message: 'Auslosung zurückgesetzt.' });
});

app.listen(PORT, () => {
  console.log(`Schrottwichteln-Server läuft auf http://localhost:${PORT}`);
});
