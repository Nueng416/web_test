'use strict';
const $ = selector => document.querySelector(selector);
const all = selector => document.querySelectorAll(selector);
const nav = $('#nav');
const menu = $('#menu');
const dialog = $('dialog');
const form = $('form');
const receipt = $('#receipt');
const quantity = $('#quantity');
const [minus, plus] = all('.qty button');
const submit = $('button[type=submit]');
const delivery = form.elements.delivery;
const localServer = !!$('meta[name=melo-orders]');
let lang = 'en';
let count = 1;
const t = (en, lo) => lang === 'lo' ? lo : en;
const price = amount => amount.toLocaleString('en-US') + t(' LAK', ' ກີບ');

function showMenu(open) {
  menu.setAttribute('aria-expanded', open);
  nav.classList.toggle('open', open);
}
menu.onclick = () => showMenu(!nav.classList.contains('open'));
document.addEventListener('click', event => {
  if (nav.classList.contains('open') && !menu.contains(event.target)) showMenu(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && nav.classList.contains('open')) {
    showMenu(false);
    menu.focus();
  }
});

const photo = $('.delivery-photo');
const truck = photo.querySelector('img');
function finishPhoto() { photo.classList.remove('skeleton'); }
if (!truck.complete) {
  photo.classList.add('skeleton');
  truck.addEventListener('load', finishPhoto, {once:true});
  truck.addEventListener('error', finishPhoto, {once:true});
}

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const art = $('.hero-art');
const indicator = $('.nav-indicator');
const sections = [...all('nav a')].map(link => ({link, section:$(link.hash)}));
let currentSection;
let viewportFrame;
let lastDepth;

// Measure only when layout changes. Scroll frames use cached document offsets.
function measureSections() {
  for (const item of sections) {
    item.top = item.section.offsetTop;
    item.center = item.link.offsetLeft + (item.link.offsetWidth - indicator.offsetWidth) / 2;
  }
  currentSection = null;
  scheduleViewport();
}
function updateViewport() {
  viewportFrame = 0;
  const y = Math.max(0, window.scrollY);
  const marker = y + innerHeight * .32;
  const active = sections.findLast(item => item.top <= marker) || sections[0];
  if (active !== currentSection) {
    for (const item of sections) {
      if (item === active) item.link.setAttribute('aria-current','location');
      else item.link.removeAttribute('aria-current');
    }
    indicator.style.transform = 'translateX(' + active.center + 'px)';
    currentSection = active;
  }
  const depth = reduced.matches ? 0 : Math.min(24, y * .045);
  if (depth !== lastDepth) {
    art.style.transform = depth ? 'translate3d(0,' + depth + 'px,0)' : '';
    lastDepth = depth;
  }
}
function scheduleViewport() {
  if (!viewportFrame) viewportFrame = requestAnimationFrame(updateViewport);
}
window.addEventListener('scroll', scheduleViewport, {passive:true});
window.addEventListener('resize', measureSections);
reduced.addEventListener('change', scheduleViewport);
if ('ResizeObserver' in window) {
  const layout = new ResizeObserver(measureSections);
  layout.observe(nav);
  layout.observe($('main'));
}

if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver(entries => {
    for (const {target,isIntersecting} of entries) {
      if (!isIntersecting) continue;
      observer.unobserve(target);
      target.classList.remove('pending');
    }
  }, {rootMargin:'0px 0px 16px'});
  const belowFold = [...all('.reveal')].filter(section => section.getBoundingClientRect().top >= innerHeight);
  for (const section of belowFold) {
    section.classList.add('pending');
    observer.observe(section);
  }
}

// Track the fixed wrapper so moving the button never changes the measured center.
const magnet = $('.magnet');
const heroButton = magnet.querySelector('button');
const canPull = matchMedia('(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)');
let pullFrame;
let pointer;
function resetPull() {
  cancelAnimationFrame(pullFrame);
  pullFrame = 0;
  heroButton.style.removeProperty('--pull-x');
  heroButton.style.removeProperty('--pull-y');
}
function updatePull() {
  pullFrame = 0;
  const box = magnet.getBoundingClientRect();
  const dx = pointer.clientX - box.left - box.width / 2;
  const dy = pointer.clientY - box.top - box.height / 2;
  const weight = Math.min(.1, 5 / Math.max(1, Math.hypot(dx,dy)));
  heroButton.style.setProperty('--pull-x', dx * weight + 'px');
  heroButton.style.setProperty('--pull-y', dy * weight + 'px');
}
magnet.addEventListener('pointermove', event => {
  if (!canPull.matches || event.pointerType === 'touch') return;
  pointer = event;
  if (!pullFrame) pullFrame = requestAnimationFrame(updatePull);
}, {passive:true});
magnet.addEventListener('pointerleave', resetPull);
magnet.addEventListener('pointercancel', resetPull);
canPull.addEventListener('change', resetPull);
window.addEventListener('blur', resetPull);

const messages = {
  village: ['Enter your village or area in Luang Prabang.', 'ກະລຸນາໃສ່ຊື່ບ້ານ ຫຼື ເຂດໃນຫຼວງພະບາງ.'],
  location: ['Use a Google Maps share link, latitude and longitude, or leave this field blank.', 'ໃສ່ລິ້ງ Google Maps ຫຼື ພິກັດ ຫຼື ປະໄວ້ຫວ່າງ.'],
  customer: ['Enter your name.', 'ກະລຸນາໃສ່ຊື່ຜູ້ຮັບ.'],
  phone: ['Enter a phone number with 8–15 digits.', 'ກະລຸນາໃສ່ເບີໂທ 8–15 ຕົວເລກ.'],
  address: ['Enter your full address (at least 5 characters).', 'ກະລຸນາໃສ່ທີ່ຢູ່ໃຫ້ຄົບ ຢ່າງໜ້ອຍ 5 ຕົວອັກສອນ.'],
  delivery: ['Choose a date between tomorrow and 30 days from today.', 'ເລືອກມື້ສົ່ງລະຫວ່າງມື້ອື່ນ ແລະ 30 ມື້ຂ້າງໜ້າ.'],
  failed: ['Could not confirm your order. Check the local server and try again.', 'ຢືນຢັນຄຳສັ່ງຊື້ບໍ່ສຳເລັດ. ກວດສອບເຊີບເວີ ແລ້ວລອງໃໝ່.']
};

function translate(next) {
  lang = next === 'lo' ? 'lo' : 'en';
  document.documentElement.lang = lang;
  document.title = t('Melo — 20L water delivery in Luang Prabang','Melo — ບໍລິການສົ່ງນ້ຳດື່ມ 20 ລິດ ໃນຫຼວງພະບາງ');
  all('[data-lo]').forEach(el => {
    el.dataset.en ??= el.textContent;
    el.textContent = el.dataset[lang];
  });
  for (const key of ['alt','placeholder']) {
    const el = $('[data-' + key + ']');
    el.dataset.english ??= el[key];
    el[key] = t(el.dataset.english,el.dataset[key]);
  }
  all('.languages button').forEach(button => button.setAttribute('aria-pressed',button.lang === lang));
  all('.prices article').forEach(card => {
    card.querySelector('strong').textContent = price(Melo.unitPrice(Number(card.querySelector('button').dataset.order)));
  });
  $('#mode').textContent = localServer
    ? t('Demo only. Orders are saved on this computer. No deliveries will be made.', 'ລະບົບສາທິດ. ບັນທຶກຄຳສັ່ງຊື້ໃນເຄື່ອງນີ້ ແລະ ບໍ່ມີການຈັດສົ່ງຈິງ.')
    : t('Preview only. Orders will not be sent or saved.', 'ໂໝດຕົວຢ່າງ. ຄຳສັ່ງຊື້ຈະບໍ່ຖືກສົ່ງ ຫຼື ບັນທຶກ.');
  if (!localServer) submit.textContent = t('Preview order','ເບິ່ງຕົວຢ່າງຄຳສັ່ງຊື້');
  measureSections();
}
all('.languages button').forEach(button => {
  button.onclick = () => {
    if (button.lang === lang) return;
    translate(button.lang);
    try { localStorage.setItem('melo-lang',lang); } catch {}
  };
});
let savedLanguage;
try { savedLanguage = localStorage.getItem('melo-lang'); } catch {}
translate(savedLanguage);

function setCount(value) {
  count = Math.min(Melo.maxCount, Math.max(1, value));
  quantity.value = count;
  minus.disabled = count <= 1;
  plus.disabled = count >= Melo.maxCount;
  $('#unit').textContent = price(Melo.unitPrice(count)) + t(' per bottle',' ຕໍ່ຖັງ');
  $('#total').textContent = price(count * Melo.unitPrice(count));
}
minus.onclick = () => setCount(count - 1);
plus.onclick = () => setCount(count + 1);
const locationInput = form.elements.namedItem('location');
const locate = $('#locate');
const pinNote = $('#pin-note');
const previewPin = $('#preview-pin');
let pinRequest = 0;
function refreshPin() {
  pinRequest++;
  const url = Melo.mapUrl(locationInput.value);
  previewPin.hidden = !url;
  if (url) previewPin.href = url;
  else previewPin.removeAttribute('href');
  pinNote.textContent = url ? t('Check the pin before submitting.', 'ກວດສອບຈຸດສົ່ງກ່ອນສົ່ງຄຳຂໍ.') : pinNote.dataset[lang];
  locate.disabled = false;
}
locationInput.addEventListener('input',refreshPin);
locate.onclick = () => {
  const request = ++pinRequest;
  const failed = () => {
    if (request !== pinRequest) return;
    locate.disabled = false;
    pinNote.textContent = t('Location unavailable. Paste a Google Maps link or use your written address.', 'ບໍ່ພົບຕຳແໜ່ງ. ໃສ່ລິ້ງ Google Maps ຫຼື ຂຽນທີ່ຢູ່ແທນ.');
  };
  if (!navigator.geolocation) return failed();
  locate.disabled = true;
  pinNote.textContent = t('Finding your location…','ກຳລັງຊອກຫາຕຳແໜ່ງ…');
  navigator.geolocation.getCurrentPosition(({coords}) => {
    if (request !== pinRequest) return;
    locationInput.value = coords.latitude.toFixed(6) + ', ' + coords.longitude.toFixed(6);
    refreshPin();
    $('#error').textContent = '';
  },failed,{enableHighAccuracy:true,timeout:10000});
};
dialog.addEventListener('close', () => { pinRequest++; });
all('[data-order]').forEach(button => {
  button.onclick = () => {
    form.hidden = false;
    receipt.hidden = true;
    $('#error').textContent = '';
    setCount(Number(button.dataset.order));
    refreshPin();
    delivery.min = Melo.deliveryDay(1);
    delivery.max = Melo.deliveryDay(30);
    if (delivery.value < delivery.min) delivery.value = delivery.min;
    dialog.showModal();
    dialog.scrollTop = 0;
  };
});
$('.close').onclick = $('#receipt button').onclick = () => dialog.close();
dialog.onclick = e => {
  if (e.target !== dialog) return;
  const box = dialog.getBoundingClientRect();
  if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) dialog.close();
};

form.noValidate = true;
form.oninput = () => $('#error').textContent = '';
form.onsubmit = async event => {
  event.preventDefault();
  if (submit.disabled) return;
  if (locate.disabled) {
    $('#error').textContent = t('Wait for the location check to finish.', 'ກະລຸນາລໍຖ້າການຄົ້ນຫາຕຳແໜ່ງ.');
    return;
  }
  const order = {...Object.fromEntries(new FormData(form)), count};
  const field = Melo.validate(order);
  if (field) {
    $('#error').textContent = t(...messages[field]);
    form.elements[field].focus();
    return;
  }
  const controls = [...all('dialog button, dialog input, dialog textarea')];
  controls.forEach(control => control.disabled = true);
  dialog.oncancel = e => e.preventDefault();
  // Keep fast saves instantaneous. Slow saves get a same-size placeholder.
  form.setAttribute('aria-busy','true');
  const pending = setTimeout(() => submit.classList.add('skeleton'), 150);
  const backdrop = dialog.onclick;
  dialog.onclick = null;
  try {
    let id;
    if (localServer) {
      const response = await fetch('/api/orders', {
        method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(order),
        signal:AbortSignal.timeout(10000)
      });
      if (!response.ok) throw new Error();
      id = (await response.json()).id;
      if (!id) throw new Error();
    }
    $('#receipt h3').textContent = id ? t('Pending area check · ', 'ລໍຖ້າກວດສອບເຂດ · ')+id : t('Order preview','ຕົວຢ່າງຄຳສັ່ງຊື້');
    const date = lang === 'lo' ? order.delivery.split('-').reverse().join('/')
      : new Date(order.delivery+'T12:00:00').toLocaleDateString('en-GB',{dateStyle:'medium'});
    $('#receipt p').textContent = order.village+' · '+count+' × 20L · '+date+' · '+price(count * Melo.unitPrice(count));
    $('#receipt b').textContent = $('#mode').textContent;
    form.hidden = true;
    receipt.hidden = false;
    form.reset();
  } catch {
    $('#error').textContent = t(...messages.failed);
  } finally {
    clearTimeout(pending);
    submit.classList.remove('skeleton');
    form.removeAttribute('aria-busy');
    controls.forEach(control => control.disabled = false);
    dialog.oncancel = null;
    dialog.onclick = backdrop;
    if (receipt.hidden) setCount(count);
    else $('#receipt button').focus();
  }
};
