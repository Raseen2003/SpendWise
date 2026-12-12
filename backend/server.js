require('dotenv').config();
const app = require('./src/app');
const connectDB = require('./src/config/db');
const { startRecurringScheduler } = require('./src/services/recurringScheduler');

const PORT = process.env.PORT || 5000;

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  console.error('Configuration error: JWT_SECRET must be set and at least 32 characters long.');
  process.exit(1);
}

connectDB()
  .then(() => {
    startRecurringScheduler();
    app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
  })
  .catch((err) => {
    console.error('MongoDB connection error:', err.message);
    process.exit(1);
  });
