import mongoose from 'mongoose';

export const REPAIR_STATUS = ['new', 'scheduled', 'working', 'done', 'cancelled'];
export const REPAIR_KINDS = ['plumbing', 'electrical', 'appliance', 'door', 'wall', 'gas', 'lift', 'pest', 'other'];

const event = new mongoose.Schema({ kind: { type: String, enum: ['comment', 'status'] }, text: String, name: String, role: String, at: { type: Date, default: Date.now } });

const schema = new mongoose.Schema(
  {
    account: { type: mongoose.ObjectId, required: true, index: true },
    ref: { type: Number, required: true },
    property: { type: mongoose.ObjectId, ref: 'Property', required: true },
    unit: { type: mongoose.ObjectId, ref: 'Unit' }, // empty for shared areas
    tenant: { type: mongoose.ObjectId, ref: 'Tenant', index: true },
    title: { type: String, required: true },
    details: String,
    kind: { type: String, enum: REPAIR_KINDS, default: 'other' },
    urgent: { type: Boolean, default: false },
    status: { type: String, enum: REPAIR_STATUS, default: 'new' },
    access: String, // when someone may come in
    worker: String,
    workerPhone: String,
    visitOn: String,
    cost: Number,
    paidBy: { type: String, enum: ['landlord', 'tenant'] },
    photos: { type: [String], default: [] },
    events: { type: [event], default: [] },
    doneAt: Date,
    fromTenant: { type: Boolean, default: false },
    unseen: { type: Boolean, default: false }, // news from the tenant the landlord has not opened
    unseenTenant: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export default mongoose.model('Repair', schema);
