import mongoose from 'mongoose';

export const KINDS = ['rent', 'electricity', 'gas', 'water', 'internet', 'service', 'repair', 'late', 'other'];

// Something a tenant owes.
const schema = new mongoose.Schema(
  {
    account: { type: mongoose.ObjectId, required: true },
    lease: { type: mongoose.ObjectId, ref: 'Lease', required: true },
    tenant: { type: mongoose.ObjectId, ref: 'Tenant', required: true, index: true },
    unit: { type: mongoose.ObjectId, ref: 'Unit', required: true },
    property: { type: mongoose.ObjectId, ref: 'Property', required: true },
    repair: { type: mongoose.ObjectId, ref: 'Repair' },
    kind: { type: String, enum: KINDS, required: true },
    label: { type: String, required: true },
    period: { type: String, required: true },
    dueDate: { type: String, required: true },
    amount: { type: Number, required: true },
    meter: { type: new mongoose.Schema({ prev: Number, current: Number, rate: Number }, { _id: false }), default: undefined },
    note: String,
    key: String, // set on automatic charges, so each is made only once
    void: { type: Boolean, default: false }, // removed; kept so an automatic charge does not come back
    paid: { type: Number, default: 0 }, // kept up to date by settle()
    open: { type: Boolean, default: true },
  },
  { timestamps: true }
);
schema.index({ key: 1 }, { unique: true, partialFilterExpression: { key: { $exists: true } } });
schema.index({ account: 1, period: 1 });
schema.index({ account: 1, open: 1 });
schema.index({ lease: 1 });

export default mongoose.model('Charge', schema);
