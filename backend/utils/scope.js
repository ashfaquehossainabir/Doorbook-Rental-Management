// Loads a record only if it belongs to the signed-in person's account.
import { missing, needId } from './http.js';

export async function own(Model, req, id, label, extra = {}) {
  const found = await Model.findOne({ _id: needId(id, label), account: req.account._id, ...extra });
  if (!found) throw missing(label[0].toUpperCase() + label.slice(1));
  return found;
}
export const PLACE = [{ path: 'unit', select: 'label floor' }, { path: 'property', select: 'name area tint type' }];
export const WHO = { path: 'tenant', select: 'name phone email' };
