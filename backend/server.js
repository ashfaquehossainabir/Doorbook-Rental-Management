import 'dotenv/config';
import mongoose from 'mongoose';

const { MONGO_URI, JWT_SECRET, PORT = 5000 } = process.env;
if (!MONGO_URI || !JWT_SECRET || JWT_SECRET.length < 32) {
  console.error('Set MONGO_URI and a JWT_SECRET of at least 32 characters in backend/.env (see .env.example).');
  process.exit(1);
}

const { default: app } = await import('./app.js');
try {
  await mongoose.connect(MONGO_URI);
  // Build indexes before taking requests: they stop two leases on one unit and double bills.
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
} catch (err) {
  console.error('Could not connect to MongoDB:', err.message);
  process.exit(1);
}
app.listen(PORT, (err) => {
  if (err) {
    console.error(
      err.code === 'EADDRINUSE'
        ? `Port ${PORT} is already in use. Close the other program, or set another PORT in backend/.env and the same port in VITE_API_URL in frontend/.env.`
        : `Could not start the server: ${err.message}`
    );
    process.exit(1);
  }
  console.log(`Doorbook API is running on http://localhost:${PORT}`);
});
