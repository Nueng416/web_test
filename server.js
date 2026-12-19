// Run with Node.js 24+. No packages or service credentials required.
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {randomUUID,randomBytes} = require('node:crypto');
const {DatabaseSync} = require('node:sqlite');
const Melo = require('./pricing.js');

const folder = process.env.MELO_DATA || path.join(os.homedir(), '.melo');
fs.mkdirSync(folder,{recursive:true,mode:0o700});
const db = new DatabaseSync(path.join(folder,'orders.sqlite'));
db.exec(`CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY, created_utc TEXT DEFAULT CURRENT_TIMESTAMP,
  customer TEXT NOT NULL, phone TEXT NOT NULL, address TEXT NOT NULL,
  delivery TEXT NOT NULL, bottles INTEGER NOT NULL, total_lak INTEGER NOT NULL
)`);
// Upgrade existing installations without rewriting their orders.
const columns = db.prepare('PRAGMA table_info(orders)').all().map(row => row.name);
for (const [key,initial] of Object.entries({village:'',location:'',status:'pending'})) {
  if (!columns.includes(key)) db.exec(`ALTER TABLE orders ADD COLUMN ${key} TEXT NOT NULL DEFAULT '${initial}'`);
}
if (process.argv.includes('--orders')) {
  console.table(db.prepare('SELECT * FROM orders ORDER BY created_utc DESC').all());
  db.close();
  process.exit(0);
}
const save = db.prepare('INSERT INTO orders(id,customer,phone,address,delivery,bottles,total_lak,village,location) VALUES(?,?,?,?,?,?,?,?,?)');
const list = db.prepare('SELECT * FROM orders ORDER BY created_utc DESC, rowid DESC');
const update = db.prepare('UPDATE orders SET status=? WHERE id=? AND status=?');
const stages = {
  pending:['confirmed','outside','cancelled'], confirmed:['dispatch','cancelled','pending'],
  dispatch:['delivered','confirmed'], delivered:['dispatch'], outside:['pending'], cancelled:['pending']
};
const accessFile = path.join(folder,'admin-code.txt');
if (!fs.existsSync(accessFile)) fs.writeFileSync(accessFile,randomBytes(15).toString('base64url'),{mode:0o600,flag:'wx'});
const accessCode = fs.readFileSync(accessFile,'utf8').trim();
if (accessCode.length < 12) throw new Error('Invalid admin code file');
const sessions = new Map();
function sessionId(req) {
  return req.headers.cookie?.match(/(?:^|;\s*)melo_session=([a-f0-9]{64})(?:;|$)/)?.[1];
}
const types = {html:'text/html; charset=utf-8',css:'text/css',js:'text/javascript',svg:'image/svg+xml',webp:'image/webp',woff2:'font/woff2'};
const routes = new Map();
for (const name of ['index.html','style.css','pricing.js','script.js','admin.html','admin.css','admin.js',...fs.readdirSync(path.join(__dirname,'assets')).map(f=>'assets/'+f)]) {
  const ext = path.extname(name).slice(1);
  if (!types[ext]) continue;
  let body = fs.readFileSync(path.join(__dirname,name));
  if (name === 'index.html') body = body.toString().replace('</head>','  <meta name="melo-orders" content="local">\n</head>');
  routes.set('/'+name, {body, type:types[ext]});
}
const port = Number(process.env.PORT || 3080);
const host = '127.0.0.1';
http.createServer(async (req,res) => {
  function send(status,body='',type='text/plain') {
    res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
      'Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"});
    res.end(body);
  }
  try {
    if (![host+':'+port,'localhost:'+port].includes(req.headers.host)) return send(403);
    const route = req.url.split('?')[0];
    const session = sessionId(req);
    const authorized = sessions.get(session) > Date.now();
    if (req.method === 'GET' && route === '/api/admin/orders') {
      if (!authorized) return send(401);
      return send(200,JSON.stringify({orders:list.all(),stages}),'application/json');
    }
    if (req.method === 'GET' || req.method === 'HEAD') {
      const file = routes.get(route === '/' ? '/index.html' : route === '/admin' ? '/admin.html' : route);
      return file ? send(200,file.body,file.type) : send(404);
    }
    if (req.method !== 'POST' || !['/api/orders','/api/admin/login','/api/admin/logout','/api/admin/status'].includes(route)) return send(404);
    if (req.headers.origin && req.headers.origin !== 'http://'+req.headers.host) return send(403);
    if (req.headers['content-type']?.split(';')[0] !== 'application/json') return send(415);
    let raw = '';
    req.setEncoding('utf8');
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 8192) return send(413);
    }
    let order;
    try { order = JSON.parse(raw); } catch { return send(400); }
    if (route === '/api/admin/login') {
      if (order?.code !== accessCode) return send(401);
      for (const [key,expiry] of sessions) if (expiry < Date.now()) sessions.delete(key);
      const key = randomBytes(32).toString('hex');
      sessions.set(key,Date.now()+43200000);
      res.setHeader('Set-Cookie','melo_session='+key+'; Path=/api/admin; SameSite=Strict; HttpOnly; Max-Age=43200');
      return send(200,'{}','application/json');
    }
    if (route === '/api/admin/logout') {
      sessions.delete(session);
      res.setHeader('Set-Cookie','melo_session=; Path=/api/admin; SameSite=Strict; HttpOnly; Max-Age=0');
      return send(200,'{}','application/json');
    }
    if (route === '/api/admin/status') {
      if (!authorized) return send(401);
      const {id,from,status} = order || {};
      if (typeof id !== 'string' || typeof from !== 'string' || !Object.hasOwn(stages,from) || !stages[from].includes(status)) return send(400);
      if (!update.run(status,id,from).changes) return send(409);
      return send(200,'{}','application/json');
    }
    if (!order || Melo.validate(order)) return send(400);
    const {count,customer,phone,address,delivery,village,location=''} = order;
    const id = 'ML-' + randomUUID().slice(0,8).toUpperCase();
    const total = Melo.unitPrice(count) * count;
    save.run(id,customer.trim(),phone.trim(),address.trim(),delivery,count,total,village.trim(),location.trim());
    send(201,JSON.stringify({id,total}),'application/json');
  } catch {
    send(500);
  }
}).listen(port,host,()=>console.log('Melo is running at http://'+host+':'+port));
