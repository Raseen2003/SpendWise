const express = require('express');
const cors = require('cors');

const authRoutes = require('./routes/authRoutes');
const transactionRoutes = require('./routes/transactionRoutes');

const app = express();

app.use(cors());
app.use(express.json());

app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', message: 'Finance Tracker API running' });
});
 

app.use('/api/auth', authRoutes);
app.use('/api/transactions', transactionRoutes);


module.exports = app;
