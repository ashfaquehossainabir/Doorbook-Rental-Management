import mongoose from 'mongoose';

const schema = new mongoose.Schema(
  {
    account: { type: mongoose.ObjectId, required: true, index: true },
    property: { type: mongoose.ObjectId, ref: 'Property', required: true },
    label: { type: String, required: true },
    floor: { type: Number, default: 0 },
    beds: { type: Number, default: 0 },
    baths: { type: Number, default: 0 },
    size: { type: Number, default: 0 },
    rent: { type: Number, default: 0 }, // asking rent
    off: { type: Boolean, default: false }, // not for rent right now
    notes: String,
  },
  { timestamps: true }
);
schema.index({ property: 1, label: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });

export default mongoose.model('Unit', schema);
