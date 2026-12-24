import { Banknote, Bath, Bug, Building2, CookingPot, DoorOpen, Droplets, Flame, House, Landmark, Paintbrush, Plug, ReceiptText, ShieldCheck, Sparkles, Store, TriangleAlert, Users, UsersRound, WashingMachine, Wifi, Wrench, Zap, ArrowUpDown } from 'lucide-react';

export const PROPERTY_TYPES = { building: ['Apartment building', Building2], house: ['House', House], commercial: ['Shops or offices', Store], mess: ['Mess or hostel', Users] };

// What a tenant can owe. The first list can be billed by hand.
export const BILLS = { electricity: ['Electricity', Zap], gas: ['Gas', Flame], water: ['Water', Droplets], internet: ['Internet', Wifi], service: ['Service charge', Sparkles], repair: ['Repair', Wrench], other: ['Other', ReceiptText] };
export const CHARGES = { rent: ['Rent', Banknote], ...BILLS, late: ['Late fee', TriangleAlert] };
export const METERED = ['electricity', 'gas', 'water'];
export const METER_UNIT = { electricity: 'kWh', gas: 'm³', water: 'm³' };

export const METHODS = { cash: 'Cash', bkash: 'bKash', nagad: 'Nagad', rocket: 'Rocket', bank: 'Bank transfer', card: 'Card', cheque: 'Cheque', other: 'Other' };
export const methodName = (key) => (key === 'deposit' ? 'From deposit' : METHODS[key] || key);

export const REPAIR_KINDS = { plumbing: ['Plumbing', Bath], electrical: ['Electrical', Plug], appliance: ['Appliance', WashingMachine], door: ['Door, lock or window', DoorOpen], wall: ['Wall, ceiling or paint', Paintbrush], gas: ['Gas or stove', CookingPot], lift: ['Lift', ArrowUpDown], pest: ['Pests', Bug], other: ['Something else', Wrench] };
export const REPAIR_STATUS = { new: ['New', 'accent'], scheduled: ['Visit planned', 'info'], working: ['In progress', 'warn'], done: ['Done', 'ok'], cancelled: ['Cancelled', 'mute'] };
export const REPAIR_OPEN = ['new', 'scheduled', 'working'];

export const EXPENSE_KINDS = { repair: ['Repairs', Wrench], utilities: ['Utilities', Zap], staff: ['Staff', UsersRound], tax: ['Tax and fees', Landmark], loan: ['Loan', Banknote], insurance: ['Insurance', ShieldCheck], cleaning: ['Cleaning', Sparkles], other: ['Other', ReceiptText] };

// How a unit's door looks, and what each colour means.
export const DOORS = { paid: ['Paid', 'ok'], due: ['Due', 'warn'], overdue: ['Late', 'bad'], reserved: ['Moving in', 'accent'], vacant: ['Vacant', 'mute'], off: ['Off the market', 'mute'] };

export const CHARGE_STATES = { paid: ['Paid', 'ok'], partial: ['Part paid', 'warn'], due: ['Due', 'warn'], overdue: ['Late', 'bad'] };
export const stateOf = (charge, today) => (!charge.open ? 'paid' : charge.dueDate < today ? 'overdue' : charge.paid > 0 ? 'partial' : 'due');

export const CURRENCIES = ['BDT', 'INR', 'PKR', 'LKR', 'NPR', 'USD', 'EUR', 'GBP', 'AED', 'SAR', 'MYR', 'SGD', 'CAD', 'AUD'];
