import mongoose from 'mongoose';

export const PROPERTY_TYPES = ['building', 'house', 'commercial', 'mess'];

const schema = new mongoose.Schema(
  {
    account: { type: mongoose.ObjectId, required: true, index: true },
    name: { type: String, required: true },
    type: { type: String, enum: PROPERTY_TYPES, default: 'building' },
    address: String,
    area: String,
    caretaker: String,
    caretakerPhone: String,
    notes: String,
    tint: { type: Number, default: 0 },
  },
  { timestamps: true }
);

export default mongoose.model('Property', schema);
