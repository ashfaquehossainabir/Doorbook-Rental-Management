import { Router } from 'express';
import Notice from '../models/Notice.js';
import Property from '../models/Property.js';
import { needText } from '../utils/http.js';
import { own } from '../utils/scope.js';

const router = Router();
const read = async (req) => ({
  title: needText(req.body.title, 'Title', 100),
  body: needText(req.body.body, 'Message', 2000),
  property: req.body.property ? (await own(Property, req, req.body.property, 'property'))._id : undefined,
});

router.get('/', async (req, res) => res.json(await Notice.find({ account: req.account._id }).sort({ createdAt: -1 }).populate('property', 'name').lean()));
router.post('/', async (req, res) => res.status(201).json(await Notice.create({ ...(await read(req)), account: req.account._id })));
router.patch('/:id', async (req, res) => {
  const notice = await own(Notice, req, req.params.id, 'notice');
  notice.set(await read(req));
  res.json(await notice.save());
});
router.delete('/:id', async (req, res) => {
  await (await own(Notice, req, req.params.id, 'notice')).deleteOne();
  res.json({ ok: true });
});

export default router;
