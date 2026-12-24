import mongoose from 'mongoose';

export const METHODS = ['cash', 'bkash', 'nagad', 'rocket', 'bank', 'card', 'cheque', 'other'];

const schema = new mongoose.Schema(
  {
    account: { type: mongoose.ObjectId, required: true },
    lease: { type: mongoose.ObjectId, ref: 'Lease', required: true, index: true },
    tenant: { type: mongoose.ObjectId, ref: 'Tenant', required: true },
    unit: { type: mongoose.ObjectId, ref: 'Unit', required: true },
    property: { type: mongoose.ObjectId, ref: 'Property', required: true },
    amount: { type: Number, required: true },
    date: { type: String, required: true },
    method: { type: String, enum: [...METHODS, 'deposit'], default: 'cash' },
    reference: String,
    note: String,
    // pending: the tenant says it was sent. It counts once the landlord confirms it.
    status: { type: String, enum: ['pending', 'confirmed', 'rejected'], default: 'confirmed' },
    reason: String,
    receiptNo: Number,
    charge: { type: mongoose.ObjectId, ref: 'Charge' }, // pay this one first; the rest goes to the oldest
    applied: { type: [new mongoose.Schema({ charge: mongoose.ObjectId, label: String, period: String, amount: Number }, { _id: false })], default: [] },
    fromTenant: { type: Boolean, default: false },
  },
  { timestamps: true }
);
schema.index({ account: 1, date: -1 });
schema.index({ account: 1, status: 1 });

export default mongoose.model('Payment', schema);
