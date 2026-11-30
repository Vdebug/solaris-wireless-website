// Local dev server: serves the static site and runs the SAME contact handler
// as production (api/contact.js), so the two can never drift apart.
// Needs RESEND_API_KEY in backend/.env (or the repo-root .env).
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const express = require('express');
const cors = require('cors');
const contactHandler = require('../api/contact.js');

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '..')));

app.all('/api/contact', (req, res) => contactHandler(req, res));
app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));

app.listen(PORT, () => {
  console.log(`Solaris Wireless -> http://localhost:${PORT}`);
});
