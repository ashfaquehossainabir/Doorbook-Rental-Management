import mongoose from 'mongoose';

const schema = new mongoose.Schema(
  {
    account: { type: mongoose.ObjectId, required: true, index: true },
    property: { type: mongoose.ObjectId, ref: 'Property' }, // empty: every tenant
    title: { type: String, required: true },
    body: { type: String, required: true },
  },
  { timestamps: true }
);

export default mongoose.model('Notice', schema);
