// What the owner and the visitors do every day. All of it has to work before the repair, after it, and after every update.
import { visitor } from '../run/site.mjs';

export const ITEMS = { 'Morning mug': 18, 'Harbour mug': 20, 'Night mug': 22, 'Serving bowl': 48, 'Soup bowl': 24, 'Rice bowl': 16, 'Dinner plate': 28, 'Breakfast plate': 22, 'Tapas plate': 14, 'Round vase': 56, 'Bottle vase': 42, 'Tall vase': 46 };
export const cards = (html) => Object.fromEntries([...html.matchAll(/<a class="card"[\s\S]*?<h3>([^<]+)<\/h3>\s*<p class="price">\$([\d.]+)<\/p>/g)].map((m) => [m[1], Number(m[2])]));
const same = (a, b) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());

/** Fills in and sends a form of a page the way a browser does it: with all its hidden fields. */
export async function sendForm(who, page, fieldInIt, values) {
  const at = await who.go(page);
  const form = [...at.text.matchAll(/<form\b[\s\S]*?<\/form>/g)].map((m) => m[0]).find((f) => f.includes(`name="${fieldInIt}"`));
  if (!form) throw new Error(`no form with ${fieldInIt} on ${page} (${at.status})`);
  const attr = (tag, name) => tag.match(new RegExp(`\\b${name}="([^"]*)"`))?.[1]?.replaceAll('&#038;', '&').replaceAll('&amp;', '&').replaceAll('&quot;', '"').replaceAll('&#039;', "'");
  const fields = {};
  for (const [tag] of form.matchAll(/<(?:input|textarea)\b[^>]*>/g)) if (attr(tag, 'name') && attr(tag, 'type') !== 'submit') fields[attr(tag, 'name')] = attr(tag, 'value') ?? '';
  return who.go(new URL(attr(form.match(/<form[^>]*>/)[0], 'action') || at.url, at.url).href, { form: { ...fields, ...values } });
}

export async function everyday(site) {
  const guest = visitor(site), owner = visitor(site), out = {}, errors = [];
  const task = async (name, work) => { try { out[name] = (await work()) === true; } catch (e) { out[name] = false; errors.push(`${name}: ${e.message}`); } };
  const shop = async () => cards((await guest.go('/shop/')).text);
  await task('The front page opens and shows four new items', async () => { const p = await guest.go('/'); return p.status === 200 && p.text.includes('Pots for every day') && Object.keys(cards(p.text)).length === 4; });
  await task('The shop lists all twelve items with their prices', async () => same(await shop(), ITEMS));
  await task('A category lists only its own items', async () => same(cards((await guest.go('/kind/mugs/')).text), { 'Morning mug': 18, 'Harbour mug': 20, 'Night mug': 22 }));
  await task('The search finds the three bowls', async () => same(cards((await guest.go('/?s=bowl')).text), { 'Serving bowl': 48, 'Soup bowl': 24, 'Rice bowl': 16 }));
  await task('An item page shows price, text and button', async () => { const p = await guest.go('/item/round-vase/'); return p.status === 200 && /\$56/.test(p.text) && p.text.includes('Wide in the middle') && p.text.includes('Ask about this item'); });
  await task('An address that does not exist says so', async () => { const p = await guest.go('/no-such-page/'); return p.status === 404 && p.text.includes('/shop/'); });
  await task('The owner signs in, and a wrong password is refused', async () => !(await visitor(site).signIn('owner', 'wrong')) && await owner.signIn());
  const nonce = (await owner.go('/wp-admin/admin-ajax.php?action=rest-nonce')).text.trim();
  const rest = async (where, form) => { const r = await owner.go(`/wp-json/wp/v2/${where}`, { form, headers: { 'x-wp-nonce': nonce } }); if (r.status >= 300) throw new Error(`${r.status} ${r.text.slice(0, 200)}`); return JSON.parse(r.text); };
  await task('The owner changes a price, and the shop shows it', async () => {
    const id = (await guest.go('/item/soup-bowl/')).text.match(/postid-(\d+)/)[1];
    await rest(`items/${id}`, { 'meta[price]': '25' }); const now = (await shop())['Soup bowl'];
    await rest(`items/${id}`, { 'meta[price]': '24' }); return now === 25 && (await shop())['Soup bowl'] === 24;
  });
  await task('The owner adds an item, and the shop shows it', async () => {
    const [mugs] = await rest('item_category?slug=mugs');
    const made = await rest('items', { title: 'Test jug', status: 'publish', content: 'A jug.', 'meta[price]': '31', 'meta[stock]': '1', 'item_category[]': String(mugs.id) });
    const now = cards((await guest.go('/kind/mugs/')).text)['Test jug'];
    await rest(`items/${made.id}?force=true&_method=DELETE`, { force: 'true' }); return now === 31 && same(await shop(), ITEMS);
  });
  await task('The owner changes the line of news, and visitors see it', async () => {
    const page = '/wp-admin/options-general.php?page=demo-notice-bar', bar = async () => (await guest.go('/')).text.match(/<div class="notice-bar">([\s\S]*?)<\/div>/)?.[1];
    const was = await bar();
    await sendForm(owner, page, 'demo_notice_text', { demo_notice_text: 'Open late on Thursday.' }); const now = await bar();
    await sendForm(owner, page, 'demo_notice_text', { demo_notice_text: was }); return now === 'Open late on Thursday.' && (await bar()) === was;
  });
  return { tasks: out, done: Object.values(out).filter(Boolean).length, of: Object.keys(out).length, errors };
}
