import { useEffect, useRef, useState } from 'react';
import { Copy, MessageCircle } from 'lucide-react';
import { post } from '../lib/api';
import { whatsapp } from '../lib/format';
import { copy, inviteLink } from '../lib/share';
import { useAuth } from '../context/Auth';
import { Button, FormError, Loading, Modal, TextField, useFeedback } from './ui';

export default function Invite({ tenant, onClose }) {
  const { account } = useAuth();
  const { toast } = useFeedback();
  const [link, setLink] = useState('');
  const [error, setError] = useState('');
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current) return; // each call replaces the last link, so ask only once
    asked.current = true;
    post(`/tenants/${tenant._id}/invite`).then((r) => setLink(inviteLink(r.token)), (err) => setError(err.message));
  }, [tenant._id]);
  const words = `Hello ${tenant.name}, here is your link to see your rent, bills and repairs online: ${link}\n${account.name}`;
  return (
    <Modal title={`Invite ${tenant.name}`} sub="They choose their own password. The link works once, for 14 days." onClose={onClose}
      footer={link && <><Button icon={Copy} onClick={async () => ((await copy(link)) ? toast('Link copied') : toast('Copy the link from the box.', 'bad'))}>Copy link</Button><a className="btn btn-primary" href={whatsapp(tenant.phone, words, account)} target="_blank" rel="noreferrer"><MessageCircle size={17} /><span>Send on WhatsApp</span></a></>}>
      <FormError>{error}</FormError>
      {!link && !error && <Loading rows={2} />}
      {link && <TextField label="Invitation link" readOnly value={link} onFocus={(e) => e.target.select()} hint="Making a new link later turns this one off." />}
    </Modal>
  );
}
