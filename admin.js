'use strict';
const $ = selector => document.querySelector(selector);
const states = {
  pending:['Check area','ລໍກວດສອບເຂດ'],
  confirmed:['Confirmed','ຢືນຢັນແລ້ວ'],
  dispatch:['Out for delivery','ກຳລັງຈັດສົ່ງ'],
  delivered:['Delivered','ສົ່ງແລ້ວ'],
  outside:['Outside area','ນອກເຂດຈັດສົ່ງ'],
  cancelled:['Cancelled','ຍົກເລີກ']
};
const board = $('#board');
const login = $('#login');
const filter = $('#filter');
const day = $('#day');
const search = $('#search');
const list = $('#list');
let lang = 'lo';
let orders = [];
let stages = {};
let busy = false;
let generation = 0;
let savedTimer;
const t = (en,lo) => lang === 'lo' ? lo : en;
function message(text='',problem=false) {
  clearTimeout(savedTimer);
  $('#message').textContent = text;
  $('#message').classList.toggle('problem',problem);
}
function savedMessage() {
  message(t('Status saved.','ບັນທຶກສະຖານະແລ້ວ.'));
  const mark = document.createElement('i');
  mark.className = 'success-mark';
  mark.setAttribute('aria-hidden','true');
  $('#message').prepend(mark);
  savedTimer = setTimeout(() => message(),3500);
}
function translate() {
  document.documentElement.lang = lang;
  document.querySelectorAll('.languages button').forEach(button => {
    button.setAttribute('aria-pressed',button.lang === lang);
  });
  document.title = t('Melo · Delivery orders','Melo · ລາຍການຈັດສົ່ງ');
  document.querySelectorAll('[data-en]').forEach(el => {
    el.dataset.lo ??= el.textContent;
    el.textContent = el.dataset[lang];
  });
  const value = filter.value;
  filter.replaceChildren(new Option(t('All orders','ທັງໝົດ'),''));
  for (const key of Object.keys(states)) filter.add(new Option(t(...states[key]),key));
  filter.value = value;
  search.placeholder = t('Name, phone, village or ID','ຊື່, ເບີໂທ, ຊື່ບ້ານ ຫຼື ລະຫັດ');
  message();
  render();
}
function render() {
  const q = search.value.trim().toLowerCase();
  const rows = orders.filter(o => (!filter.value || o.status === filter.value)
    && (!day.value || o.delivery === day.value)
    && [o.customer,o.phone,o.phone.replace(/\D/g,''),o.village,o.id,o.address].some(v=>v.toLowerCase().includes(q)));
  const pending = orders.filter(o=>o.status==='pending').length;
  $('#summary').textContent = t(`Showing ${rows.length} of ${orders.length} · ${pending} awaiting area check`,
    `ສະແດງ ${rows.length} ຈາກ ${orders.length} ລາຍການ · ລໍກວດສອບເຂດ ${pending} ລາຍການ`);
  list.replaceChildren();
  if (!rows.length) list.textContent = orders.length ? t('No matching orders.','ບໍ່ພົບລາຍການທີ່ຄົ້ນຫາ.') : t('New orders will appear here.','ຄຳສັ່ງຊື້ໃໝ່ຈະປາກົດຢູ່ນີ້.');
  rows.forEach(o => {
    const card = $('#card').content.firstElementChild.cloneNode(true);
    card.dataset.status = o.status;
    const el = selector => card.querySelector(selector);
    el('.id').textContent = o.id;
    el('.state').textContent = t(...states[o.status]);
    el('h2').textContent = o.customer;
    el('.items').textContent = o.delivery.split('-').reverse().join('/')+' · '+o.bottles+' × 20L · '+o.total_lak.toLocaleString('en-US')+t(' LAK',' ກີບ');
    el('.place').textContent = o.village || t('Village unspecified','ບໍ່ລະບຸຊື່ບ້ານ');
    el('.address').textContent = o.address;
    el('.phone').textContent = t('Call ','ໂທ ')+o.phone;
    el('.phone').href = 'tel:'+o.phone.replace(/[^+\d]/g,'');
    const url = Melo.mapUrl(o.location);
    if (url) {
      el('.map').href = url;
      el('.map').textContent = t('Open map ↗','ເປີດແຜນທີ່ ↗');
    } else el('.map').remove();
    const select = el('select');
    const save = el('button');
    select.setAttribute('aria-label',t('Status ','ສະຖານະ ')+o.id);
    for (const key of [o.status,...stages[o.status]]) select.add(new Option(t(...states[key]),key));
    save.textContent = t('Save','ບັນທຶກ');
    save.disabled = true;
    select.onchange = () => save.disabled = select.value === o.status;
    save.onclick = () => sync('status',{id:o.id,from:o.status,status:select.value},save);
    list.append(card);
  });
}
function signedIn(active) {
  login.hidden = active;
  board.hidden = $('#logout').hidden = !active;
  if (!active) {
    orders = [];
    search.value = day.value = filter.value = '';
    list.replaceChildren();
    login.reset();
  }
}
async function request(path,data) {
  const response = await fetch('/api/admin/'+path,{
    signal:AbortSignal.timeout(10000),
    ...(data ? {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)} : {})
  });
  if (!response.ok) throw response;
  return response.json();
}
async function sync(action='refresh',data,button) {
  if (busy && action==='poll') return;
  const current = ++generation;
  busy = true;
  // Silent polling leaves the live list and any edits in place.
  if (button) {
    button.disabled = true;
    button.setAttribute('aria-busy','true');
  }
  const loading = action==='initial' ? $('#loading') : null;
  const pending = (button || loading) && setTimeout(() => {
    if (loading) loading.hidden = false;
    button?.classList.add('skeleton');
  },150);
  try {
    if (data) await request(action,data);
    if (current !== generation) return;
    if (action==='logout') { signedIn(false); message(); return; }
    const result = await request('orders');
    if (current !== generation) return;
    const changed = JSON.stringify(result.orders)!==JSON.stringify(orders);
    const added = !board.hidden && result.orders.some(o=>!orders.some(prev=>prev.id===o.id));
    if (action==='poll' && !changed) {
      if ($('#message').classList.contains('problem')) message();
      return;
    }
    if (action==='poll' && list.querySelector('button:enabled')) {
      message(t('New data available. Save your changes or refresh.','ມີຂໍ້ມູນໃໝ່. ບັນທຶກ ຫຼື ໂຫຼດຄືນ.'));
      return;
    }
    orders = result.orders;
    stages = result.stages;
    signedIn(true);
    login.reset();
    render();
    if (added) message(t('New order received. Check the delivery area.','ມີຄຳສັ່ງຊື້ໃໝ່. ກວດສອບເຂດຈັດສົ່ງ.'));
    else if (action==='status') savedMessage();
    else message();
  } catch (e) {
    if (current !== generation) return;
    if (action==='initial') signedIn(false);
    if (e.status===401) {
      signedIn(false);
      if (action!=='initial') message(action==='login' ? t('Incorrect access code.','ລະຫັດບໍ່ຖືກຕ້ອງ.') : t('Please sign in again.','ກະລຸນາເຂົ້າລະບົບອີກຄັ້ງ.'),true);
    } else if (e.status===409) message(t('Status changed elsewhere. Refresh to check.','ສະຖານະປ່ຽນແລ້ວ. ກະລຸນາໂຫຼດຄືນ.'),true);
    else message(t('Could not sync. Check the server and refresh.','ບໍ່ສາມາດອັບເດດ. ກວດສອບເຊີບເວີ ແລ້ວໂຫຼດຄືນ.'),true);
  } finally {
    clearTimeout(pending);
    if (loading) loading.hidden = true;
    if (button) {
      button.classList.remove('skeleton');
      button.removeAttribute('aria-busy');
      button.disabled = false;
    }
    if (current===generation) busy = false;
  }
}
login.onsubmit = event => {
  event.preventDefault();
  sync('login',{code:login.elements.code.value.trim()},login.querySelector('button'));
};
document.querySelectorAll('.languages button').forEach(button => {
  button.onclick = () => {
    if (lang === button.lang) return;
    lang = button.lang;
    translate();
  };
});
$('#logout').onclick = () => {signedIn(false);sync('logout',{});};
$('#refresh').onclick = () => sync('refresh',null,$('#refresh'));
$('#clear').onclick = () => {search.value=day.value=filter.value='';render();};
search.oninput = day.onchange = filter.onchange = render;
translate();
sync('initial');
setInterval(()=>{if (!board.hidden) sync('poll');},15000);
