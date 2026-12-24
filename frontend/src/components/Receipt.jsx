import { MessageCircle, Printer, Trash2 } from 'lucide-react';
import { remove } from '../lib/api';
import { useApi, useSave } from '../lib/hooks';
import { day, monthOf, round, sum, whatsapp } from '../lib/format';
import { methodName } from '../lib/options';
import { useAuth } from '../context/Auth';
import { useLive } from '../context/Live';
import { place, Total, useMoney } from './bits';
import { Button, Failed, FormError, Loading, Modal, useFeedback } from './ui';

// Landlords open a receipt by id. In the tenant portal the payment is already on the page.
export default function Receipt({ id, payment: given, onClose }) {
  const { account, isTenant } = useAuth();
  const { touch } = useLive();
  const { toast, confirm } = useFeedback();
  const money = useMoney();
  const { data, error: failed, reload } = useApi(given ? null : `/payments/${id}`);
  const p = given || data;
  const drop = useSave(async () => {
    if (!(await confirm({ title: `Delete receipt ${p.receiptNo}?`, text: `${money(p.amount)} will show as unpaid again. Use this only for a payment recorded by mistake.`, action: 'Delete payment' }))) return;
    await remove(`/payments/${p._id}`);
    touch();
    toast('Payment deleted');
    onClose();
  });
  if (!p) return <Modal title="Receipt" onClose={onClose}>{failed ? <Failed error={failed} retry={reload} /> : <Loading />}</Modal>;
  const credit = round(p.amount - sum(p.applied, (a) => a.amount));
  const words = `Hello ${p.tenant.name}, we received ${money(p.amount)} for ${place(p)} on ${day(p.date)}. Receipt ${p.receiptNo}. Thank you.\n${account.name}`;
  return (
    <Modal title={`Receipt ${p.receiptNo}`} onClose={onClose} className="paper"
      footer={<>{!isTenant && p.method !== 'deposit' && <Button variant="quiet-danger" icon={Trash2} busy={drop.busy} onClick={drop.run}>Delete</Button>}<span className="grow" /><Button icon={Printer} onClick={() => window.print()}>Print</Button>{!isTenant && <a className="btn btn-primary" href={whatsapp(p.tenant.phone, words, account)} target="_blank" rel="noreferrer"><MessageCircle size={17} /><span>Send on WhatsApp</span></a>}</>}>
      <FormError>{drop.error}</FormError>
      <div className="receipt-top"><div><b>{account.name}</b>{account.address && <span>{account.address}</span>}{account.phone && <span>{account.phone}</span>}</div><div className="stamp">Paid</div></div>
      <div className="receipt-sum"><span>Received from {p.tenant.name}</span><b>{money(p.amount)}</b></div>
      <dl className="facts">
        <div><dt>Home</dt><dd>{place(p)}</dd></div>
        <div><dt>Date</dt><dd>{day(p.date)}</dd></div>
        <div><dt>Paid by</dt><dd>{methodName(p.method)}</dd></div>
        {p.reference && <div><dt>Reference</dt><dd>{p.reference}</dd></div>}
      </dl>
      <ul className="lines">
        {p.applied.map((a) => <Total key={a.charge} label={`${a.label}, ${monthOf(a.period)}`} value={money(a.amount)} />)}
        {credit > 0 && <Total label="Credit for the next bill" value={money(credit)} />}
        <Total label="Total" value={money(p.amount)} strong />
      </ul>
      {p.note && <p className="note">{p.note}</p>}
    </Modal>
  );
}
