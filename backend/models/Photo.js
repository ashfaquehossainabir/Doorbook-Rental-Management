import mongoose from 'mongoose';

// Photos live in the database, so they survive on hosts that wipe their disk.
const schema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  account: { type: mongoose.ObjectId, required: true },
  repair: { type: mongoose.ObjectId, required: true, index: true },
  mime: { type: String, required: true },
  data: { type: Buffer, required: true },
});

export default mongoose.model('Photo', schema);
