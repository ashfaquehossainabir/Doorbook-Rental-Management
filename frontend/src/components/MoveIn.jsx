import { useState } from 'react';
import { post } from '../lib/api';
import { useSave } from '../lib/hooks';
import { useAuth } from '../context/Auth';
import { useLive } from '../context/Live';
import LeaseFields, { leaseBody, newLease, useVacant } from './LeaseFields';
import { useToday } from './bits';
import { Button, Empty, FormError, Modal, useFeedback } from './ui';

export default function MoveIn({ tenant, onClose }) {
  const { account } = useAuth();
  const { touch } = useLive();
  const { toast } = useFeedback();
  const today = useToday();
  const vacant = useVacant();
  const [lease, setLease] = useState(() => newLease(account, today));
  const { run, busy, error } = useSave(async () => {
    await post(`/tenants/${tenant._id}/lease`, leaseBody(lease, today));
    touch();
    toast(`${tenant.name} has a home`);
    onClose();
  });
  const none = vacant.ready && !vacant.groups.length;
  return (
    <Modal title="Choose a home" sub={tenant.name} onClose={onClose} onSubmit={run} footer={<><Button onClick={onClose}>Cancel</Button><Button type="submit" variant="primary" busy={busy} disabled={none}>Move in</Button></>}>
      <FormError>{error}</FormError>
      {none ? <Empty title="No vacant unit" text="Add a unit to a property, or move someone out first." /> : <LeaseFields value={lease} onChange={setLease} vacant={vacant} />}
    </Modal>
  );
}
