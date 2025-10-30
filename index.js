const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const cors = require('cors');
const { v4: uuidv4 } = require('uuid');

const app = express();
app.use(express.json());
app.use(cors());


const db = new sqlite3.Database('./dev.db', (err) => {
  if (err) console.error(err.message);
  else console.log('Connected to SQLite database.');
});

// Create tables
db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE,
    name TEXT
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS slots (
    id TEXT PRIMARY KEY,
    title TEXT,
    startTime TEXT,
    endTime TEXT,
    swappable INTEGER DEFAULT 0,
    userId TEXT,
    FOREIGN KEY (userId) REFERENCES users(id)
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS swap_requests (
    id TEXT PRIMARY KEY,
    fromUserId TEXT,
    toUserId TEXT,
    fromSlotId TEXT,
    toSlotId TEXT,
    status TEXT,
    createdAt TEXT,
    FOREIGN KEY (fromUserId) REFERENCES users(id),
    FOREIGN KEY (toUserId) REFERENCES users(id),
    FOREIGN KEY (fromSlotId) REFERENCES slots(id),
    FOREIGN KEY (toSlotId) REFERENCES slots(id)
  )`);
});


app.get('/', (req, res) => {
  res.send('SlotSwapper backend running with plain SQLite!');
});

// Create a user
app.post('/users', (req, res) => {
  const { email, name } = req.body;
  const id = uuidv4();
  db.run(`INSERT INTO users (id, email, name) VALUES (?, ?, ?)`, [id, email, name], function (err) {
    if (err) return res.status(400).json({ error: err.message });
    res.json({ id, email, name });
  });
});

app.get('/users/:userId/slots', (req, res) => {
  db.all(`SELECT * FROM slots WHERE userId = ?`, [req.params.userId], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

app.patch('/slots/:id', (req, res) => {
  const { title, startTime, endTime, swappable } = req.body;
  let fields = [];
  let values = [];
  
  if (title !== undefined) { fields.push('title = ?'); values.push(title); }
  if (startTime !== undefined) { fields.push('startTime = ?'); values.push(startTime); }
  if (endTime !== undefined) { fields.push('endTime = ?'); values.push(endTime); }
  if (swappable !== undefined) { fields.push('swappable = ?'); values.push(swappable ? 1 : 0); }
  
  if (fields.length === 0) return res.status(400).json({ error: 'No fields provided' });
  
  values.push(req.params.id);
  db.run(
    `UPDATE slots SET ${fields.join(', ')} WHERE id = ?`,
    values,
    function (err) {
      if (err) return res.status(400).json({ error: err.message });
      res.json({ id: req.params.id, ...req.body });
    }
  );
});

app.delete('/slots/:id', (req, res) => {
  db.run(`DELETE FROM slots WHERE id = ?`, [req.params.id], function (err) {
    if (err) return res.status(400).json({ error: err.message });
    res.json({ id: req.params.id, deleted: true });
  });
});

app.get('/swap-requests/outgoing/:userId', (req, res) => {
  db.all(
    `SELECT * FROM swap_requests WHERE fromUserId = ?`,
    [req.params.userId],
    (err, rows) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(rows);
    }
  );
});



// Create a slot
app.post('/slots', (req, res) => {
  const { title, startTime, endTime, swappable, userId } = req.body;
  const id = uuidv4();
  db.run(
    `INSERT INTO slots (id, title, startTime, endTime, swappable, userId) VALUES (?, ?, ?, ?, ?, ?)`,
    [id, title, startTime, endTime, swappable ? 1 : 0, userId],
    function (err) {
      if (err) return res.status(400).json({ error: err.message });
      res.json({ id, title, startTime, endTime, swappable: !!swappable, userId });
    }
  );
});

app.get('/swappable-slots/:userId', (req, res) => {
  db.all(
    `SELECT * FROM slots WHERE swappable = 1 AND userId != ?`,
    [req.params.userId],
    (err, rows) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(rows);
    }
  );
});

app.post('/swap-requests', (req, res) => {
  const { fromUserId, toUserId, fromSlotId, toSlotId } = req.body;
  const id = uuidv4();
  const status = 'Pending';
  const createdAt = new Date().toISOString();
  db.run(
    `INSERT INTO swap_requests (id, fromUserId, toUserId, fromSlotId, toSlotId, status, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [id, fromUserId, toUserId, fromSlotId, toSlotId, status, createdAt],
    function (err) {
      if (err) return res.status(400).json({ error: err.message });
      res.json({ id, fromUserId, toUserId, fromSlotId, toSlotId, status, createdAt });
    }
  );
});

app.get('/swap-requests/incoming/:userId', (req, res) => {
  db.all(
    `SELECT * FROM swap_requests WHERE toUserId = ?`,
    [req.params.userId],
    (err, rows) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(rows);
    }
  );
});


app.patch('/swap-requests/:id', (req, res) => {
  const { status } = req.body;
  db.run(
    `UPDATE swap_requests SET status = ? WHERE id = ?`,
    [status, req.params.id],
    function (err) {
      if (err) return res.status(400).json({ error: err.message });
      res.json({ id: req.params.id, status });
    }
  );
});

const PORT = 5000;
app.listen(PORT, () => {
  console.log(`Backend running at http://localhost:${PORT}`);
});
