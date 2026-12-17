// ============================================================
// MODO DEMONSTRAÇÃO (só com ?demo=1)
//
// Servidor falso em memória para testar a interface multi-empresa antes de o
// backend existir. Interceta apenas os pedidos fetch para /api/admin/*,
// /api/access/* e /api/door/*; tudo o resto (painel, clima) segue normalmente.
// Os dados são fictícios e desaparecem ao recarregar. ?demo=0 desativa.
//
// Contas de demonstração (qualquer palavra-passe):
//   nico            → super administrador (plataforma)
//   maria.lopes     → administradora da empresa Nos Zona Smart
//   joao.tavares    → operador, só Escritório A
//   rececao.techcv  → convite pendente (obriga a mudar a palavra-passe)
//   pedro.gomes     → conta suspensa
// ============================================================

(() => {
  const params = new URLSearchParams(window.location.search);
  try {
    if (params.get("demo") === "0") sessionStorage.removeItem("smartOfficeDemo");
    if (params.get("demo") === "1") sessionStorage.setItem("smartOfficeDemo", "1");
    if (sessionStorage.getItem("smartOfficeDemo") !== "1") return;
  } catch (_) {
    if (params.get("demo") !== "1") return;
  }

  window.SMART_OFFICE_DEMO = true;
  console.info("[Smart Office] Modo demonstração ativo — dados fictícios em memória.");

  // ------------------------------------------------------------
  // DADOS
  // ------------------------------------------------------------

  const now = () => new Date();
  const iso = (d) => new Date(d).toISOString();
  const ago = (min) => iso(Date.now() - min * 60000);

  const ROLE_PERMS = {
    company_admin: ["admins.manage", "audit.view", "rooms.manage", "door.open", "users.manage", "cards.manage", "register.cards", "permissions.manage", "logs.view", "logs.export"],
    operator: ["door.open", "users.manage", "cards.manage", "register.cards", "logs.view"],
    viewer: ["logs.view", "logs.export", "audit.view"],
  };

  const db = {
    companies: [
      { id: "noszona", name: "Nos Zona Smart", nif: "265123456", email: "geral@noszona.cv", phone: "+238 333 1010", color: "#0ea5e9", status: "active", createdAt: ago(60 * 24 * 120), settings: { openFrom: "07:30", openTo: "19:00", days: [1, 2, 3, 4, 5], enforceHours: false, allowDelegation: true, maxAdmins: 6, alertEmail: "seguranca@noszona.cv" } },
      { id: "techcv", name: "TechCV Lda", nif: "271998001", email: "info@techcv.cv", phone: "+238 991 2233", color: "#22c55e", status: "active", createdAt: ago(60 * 24 * 60), settings: { openFrom: "08:00", openTo: "18:00", days: [1, 2, 3, 4, 5, 6], enforceHours: true, allowDelegation: true, maxAdmins: 4, alertEmail: "" } },
      { id: "atlantico", name: "Atlântico Consultores", nif: "259004417", email: "contacto@atlantico.cv", phone: "", color: "#f97316", status: "active", createdAt: ago(60 * 24 * 30), settings: { openFrom: "09:00", openTo: "17:30", days: [1, 2, 3, 4, 5], enforceHours: false, allowDelegation: false, maxAdmins: 3, alertEmail: "" } },
      { id: "kriol", name: "Kriol Studio", nif: "", email: "ola@kriol.studio", phone: "", color: "#a855f7", status: "suspended", createdAt: ago(60 * 24 * 200), settings: {} },
    ],
    rooms: [
      { id: "entrada-principal", name: "Entrada principal", description: "Porta de vidro da rua", companyId: null },
      { id: "sala-reunioes", name: "Sala de reuniões", description: "Partilhada, reserva na receção", companyId: null },
      { id: "escritorio-a", name: "Escritório A", description: "Piso 1, ala norte", companyId: "noszona" },
      { id: "laboratorio-iot", name: "Laboratório IoT", description: "", companyId: "noszona" },
      { id: "escritorio-b", name: "Escritório B", description: "Piso 1, ala sul", companyId: "techcv" },
      { id: "sala-servidores", name: "Sala de servidores", description: "Acesso restrito", companyId: "techcv" },
      { id: "escritorio-c", name: "Escritório C", description: "Piso 2", companyId: "atlantico" },
      { id: "estudio", name: "Estúdio", description: "", companyId: "kriol" },
    ],
    devices: [],
    users: [],
    cards: [],
    permissions: [],
    logs: [],
    admins: [
      { id: 1, name: "Nico Fragoso", username: "nico", email: "nico@noszona.cv", contact: "", role: "superadmin", companyId: null, roomIds: null, permissions: null, status: "active", mustChangePassword: false, lastLoginAt: ago(60 * 20), createdAt: ago(60 * 24 * 300), createdByName: "Sistema", activeSessions: 1 },
      { id: 2, name: "Loide Monteiro", username: "loide", email: "loide@noszona.cv", contact: "", role: "superadmin", companyId: null, roomIds: null, permissions: null, status: "active", mustChangePassword: false, lastLoginAt: ago(60 * 26), createdAt: ago(60 * 24 * 280), createdByName: "Nico Fragoso", activeSessions: 0 },
      { id: 3, name: "Maria Lopes", username: "maria.lopes", email: "maria@noszona.cv", contact: "+238 955 0001", role: "company_admin", companyId: "noszona", roomIds: null, permissions: null, status: "active", mustChangePassword: false, lastLoginAt: ago(95), createdAt: ago(60 * 24 * 90), createdByName: "Nico Fragoso", activeSessions: 1 },
      { id: 4, name: "João Tavares", username: "joao.tavares", email: "", contact: "", role: "operator", companyId: "noszona", roomIds: ["escritorio-a"], permissions: null, status: "active", mustChangePassword: false, lastLoginAt: ago(60 * 3), createdAt: ago(60 * 24 * 40), createdByName: "Maria Lopes", activeSessions: 0 },
      { id: 5, name: "Ana Silva", username: "ana.silva", email: "ana@techcv.cv", contact: "", role: "company_admin", companyId: "techcv", roomIds: null, permissions: ["admins.manage", "audit.view", "rooms.manage", "door.open", "users.manage", "cards.manage", "register.cards", "permissions.manage", "logs.view"], status: "active", mustChangePassword: false, lastLoginAt: ago(60 * 30), createdAt: ago(60 * 24 * 55), createdByName: "Nico Fragoso", activeSessions: 0 },
      { id: 6, name: "Receção TechCV", username: "rececao.techcv", email: "rececao@techcv.cv", contact: "", role: "operator", companyId: "techcv", roomIds: ["escritorio-b"], permissions: null, status: "active", mustChangePassword: true, lastLoginAt: null, createdAt: ago(60 * 5), createdByName: "Ana Silva", activeSessions: 0 },
      { id: 7, name: "Carlos Mendes", username: "carlos.mendes", email: "carlos@atlantico.cv", contact: "", role: "viewer", companyId: "atlantico", roomIds: null, permissions: null, status: "active", mustChangePassword: false, lastLoginAt: ago(60 * 24 * 3), createdAt: ago(60 * 24 * 20), createdByName: "Nico Fragoso", activeSessions: 0, expiresAt: iso(Date.now() + 86400000 * 45) },
      { id: 8, name: "Pedro Gomes", username: "pedro.gomes", email: "pedro@atlantico.cv", contact: "", role: "company_admin", companyId: "atlantico", roomIds: null, permissions: null, status: "suspended", mustChangePassword: false, lastLoginAt: ago(60 * 24 * 12), createdAt: ago(60 * 24 * 28), createdByName: "Nico Fragoso", activeSessions: 0 },
      { id: 9, name: "Kriol Admin", username: "kriol.admin", email: "", contact: "", role: "company_admin", companyId: "kriol", roomIds: null, permissions: null, status: "active", mustChangePassword: false, lastLoginAt: ago(60 * 24 * 40), createdAt: ago(60 * 24 * 190), createdByName: "Nico Fragoso", activeSessions: 0 },
    ],
    audit: [],
    registrations: new Map(),
    seq: { admin: 10, user: 100, card: 500, device: 20, log: 1, audit: 1, reg: 1 },
  };

  const deviceSeed = [
    ["esp32-entrada", "Leitor entrada principal", "entrada-principal", 12],
    ["esp32-reunioes", "Leitor sala de reuniões", "sala-reunioes", 25],
    ["esp32-esc-a", "Leitor Escritório A", "escritorio-a", 8],
    ["esp32-lab", "Leitor Laboratório IoT", "laboratorio-iot", 60 * 7],
    ["esp32-esc-b", "Leitor Escritório B", "escritorio-b", 30],
    ["esp32-servidores", "Leitor sala de servidores", "sala-servidores", 15],
    ["esp32-esc-c", "Leitor Escritório C", "escritorio-c", 40],
    ["esp32-estudio", "Leitor Estúdio", "estudio", 60 * 24 * 9],
  ];
  deviceSeed.forEach(([deviceId, name, roomId, secs], i) => db.devices.push({
    id: i + 1, deviceId, name, type: "esp32_rfid", roomId, approvalStatus: "approved", active: true,
    lastSeenMs: Date.now() - secs * 1000, readers: ["outside", "inside"], ipAddress: `192.168.1.${40 + i}`,
    firmwareVersion: "2.0.3", wifiRssi: -48 - i * 4, hardwareId: `24:6F:28:AA:0${i}:1${i}`, hasCredential: i % 3 !== 2, description: "", config: {},
  }));
  db.devices.push({ id: 9, deviceId: "esp32-a1b2c3", name: "esp32-a1b2c3", type: "esp32_rfid", roomId: null, approvalStatus: "pending", active: false, lastSeenMs: Date.now() - 20000, readers: ["outside"], ipAddress: "192.168.1.77", firmwareVersion: "2.0.3", wifiRssi: -61, hardwareId: "24:6F:28:BB:77:01", hasCredential: false, description: "", config: {} });

  const people = [
    ["Ivone Barros", "noszona", ["entrada-principal", "escritorio-a", "laboratorio-iot"]],
    ["Hélder Fortes", "noszona", ["entrada-principal", "escritorio-a"]],
    ["Sónia Correia", "noszona", ["entrada-principal", "laboratorio-iot", "sala-reunioes"]],
    ["Edson Varela", "noszona", ["entrada-principal", "escritorio-a"]],
    ["Djamila Rocha", "techcv", ["entrada-principal", "escritorio-b"]],
    ["Wilson Semedo", "techcv", ["entrada-principal", "escritorio-b", "sala-servidores"]],
    ["Katia Pina", "techcv", ["entrada-principal", "escritorio-b", "sala-reunioes"]],
    ["Rui Andrade", "atlantico", ["entrada-principal", "escritorio-c"]],
    ["Neusa Duarte", "atlantico", ["entrada-principal", "escritorio-c", "sala-reunioes"]],
    ["Paulo Brito", "kriol", ["entrada-principal", "estudio"]],
  ];
  const uid = () => Array.from({ length: 4 }, () => Math.floor(Math.random() * 256).toString(16).padStart(2, "0").toUpperCase()).join(":");
  people.forEach(([name, companyId, rooms], i) => {
    const userId = db.seq.user++;
    db.users.push({ id: userId, name, contact: `+238 9${String(5000000 + i * 1371).slice(0, 6)}`, companyId, active: i !== 3, createdAt: ago(60 * 24 * (30 + i * 3)) });
    db.cards.push({ id: db.seq.card++, uid: uid(), userId, status: i === 3 ? "revoked" : "active", createdAt: ago(60 * 24 * (30 + i * 3)), lastUsedAt: null });
    rooms.forEach((roomId) => db.permissions.push({ userId, roomId, canEnter: true, canExit: true, scheduleFrom: null, scheduleTo: null }));
  });

  // Histórico das últimas ~30 horas
  for (let i = 0; i < 90; i++) {
    const user = db.users[Math.floor(Math.random() * db.users.length)];
    const perms = db.permissions.filter((p) => p.userId === user.id);
    const unknown = Math.random() < 0.06;
    const roomId = unknown ? "entrada-principal" : (Math.random() < 0.12 ? "sala-servidores" : perms[Math.floor(Math.random() * perms.length)].roomId);
    const allowedPerm = perms.some((p) => p.roomId === roomId);
    const company = db.companies.find((c) => c.id === user.companyId);
    const allowed = !unknown && allowedPerm && user.active && company.status === "active";
    const device = db.devices.find((d) => d.roomId === roomId);
    const card = db.cards.find((c) => c.userId === user.id);
    const ts = Date.now() - Math.floor(Math.random() * 30 * 3600 * 1000);
    db.logs.push({
      id: db.seq.log++, timestamp: iso(ts), userId: unknown ? null : user.id, userName: unknown ? null : user.name,
      uid: unknown ? uid() : card.uid, roomId, deviceId: device ? device.deviceId : null,
      readerId: Math.random() < 0.65 ? "outside" : "inside", allowed,
      reason: allowed ? null : unknown ? "Cartão desconhecido" : !user.active ? "Utilizador inativo" : company.status !== "active" ? "Empresa suspensa" : "Sem permissão nesta sala",
    });
    if (allowed && card && (!card.lastUsedAt || card.lastUsedAt < iso(ts))) card.lastUsedAt = iso(ts);
  }
  db.logs.sort((a, b) => b.timestamp.localeCompare(a.timestamp));

  // Auditoria inicial
  const auditSeed = [
    [1, "company.create", "kriol", "Kriol Studio", "", 60 * 24 * 200],
    [1, "company.create", "techcv", "TechCV Lda", "", 60 * 24 * 60],
    [1, "room.assign", "techcv", "Sala de servidores", "→ TechCV Lda", 60 * 24 * 59],
    [1, "admin.create", "techcv", "Ana Silva", "Administrador da empresa", 60 * 24 * 55],
    [3, "admin.create", "noszona", "João Tavares", "Operador · Escritório A", 60 * 24 * 40],
    [1, "company.create", "atlantico", "Atlântico Consultores", "", 60 * 24 * 30],
    [1, "admin.suspend", "atlantico", "Pedro Gomes", "Saiu da empresa", 60 * 24 * 11],
    [1, "company.suspend", "kriol", "Kriol Studio", "Contrato terminado", 60 * 24 * 8],
    [5, "company.policy", "techcv", "TechCV Lda", "Horário 08:00–18:00, Seg–Sáb", 60 * 24 * 2],
    [3, "permission.update", "noszona", "Sónia Correia", "Laboratório IoT: entrada e saída", 60 * 9],
    [5, "admin.create", "techcv", "Receção TechCV", "Operador · Escritório B", 60 * 5],
    [4, "register.start", "noszona", "Edson Varela", "Escritório A", 60 * 3],
    [3, "admin.login", "noszona", "", "", 95],
    [1, "admin.login", null, "", "", 20],
  ];
  auditSeed.forEach(([actorId, action, companyId, targetName, details, min]) => {
    const actor = db.admins.find((a) => a.id === actorId);
    db.audit.push({ id: db.seq.audit++, timestamp: ago(min), actorId, actorName: actor.name, actorUsername: actor.username, companyId, action, targetName, details, ip: "192.168.1.10" });
  });
  db.audit.sort((a, b) => b.timestamp.localeCompare(a.timestamp));

  // ------------------------------------------------------------
  // SESSÃO
  // ------------------------------------------------------------

  let sessionAdminId = null;
  const passwords = new Map(); // id → palavra-passe (só para mudança de palavra-passe)

  const actor = () => db.admins.find((a) => a.id === sessionAdminId) || null;
  const isSuper = (a) => a && a.role === "superadmin";
  const permsOf = (a) => (isSuper(a) ? ["*"] : a.permissions || ROLE_PERMS[a.role] || []);
  const hasPerm = (a, p) => isSuper(a) || permsOf(a).includes(p);
  const companyOf = (id) => db.companies.find((c) => c.id === id) || null;
  const roomOf = (id) => db.rooms.find((r) => r.id === id) || null;

  function sessionShape(a) {
    const c = companyOf(a.companyId);
    return {
      id: a.id, username: a.username, displayName: a.name, email: a.email, role: a.role,
      companyId: a.companyId, companyName: c ? c.name : "", companyColor: c ? c.color : "",
      roomIds: a.roomIds, permissions: isSuper(a) ? null : permsOf(a), mustChangePassword: a.mustChangePassword,
    };
  }

  function audit(action, { companyId = null, targetName = "", details = "" } = {}) {
    const a = actor();
    db.audit.unshift({ id: db.seq.audit++, timestamp: iso(now()), actorId: a ? a.id : null, actorName: a ? a.name : "Sistema", actorUsername: a ? a.username : "", companyId, action, targetName, details, ip: "192.168.1.10" });
  }

  // ------------------------------------------------------------
  // ÂMBITO (empresa e salas visíveis para a conta)
  // ------------------------------------------------------------

  class HttpError extends Error {
    constructor(status, code, message) { super(message); this.status = status; this.code = code; }
  }
  const fail = (status, code, message) => { throw new HttpError(status, code, message); };

  // Empresa efetiva do pedido: undefined = todas (só super)
  function scopeCompany(q) {
    const a = actor();
    const requested = q.get("companyId");
    if (isSuper(a)) return requested ? requested : undefined;
    if (requested && requested !== a.companyId && requested !== "platform") fail(403, "scope_violation", "Fora do âmbito da sua conta.");
    return a.companyId;
  }

  function visibleRooms(q) {
    const a = actor();
    const company = scopeCompany(q);
    let rooms = db.rooms;
    if (company !== undefined) rooms = rooms.filter((r) => r.companyId === company);
    if (!isSuper(a) && a.roomIds) rooms = rooms.filter((r) => a.roomIds.includes(r.id));
    return rooms;
  }

  function visibleUsers(q) {
    const company = scopeCompany(q);
    return company === undefined ? db.users : db.users.filter((u) => u.companyId === company);
  }

  // ------------------------------------------------------------
  // FORMATAÇÃO
  // ------------------------------------------------------------

  function roomOut(r) {
    const c = companyOf(r.companyId);
    return { id: r.id, name: r.name, description: r.description, deviceCount: db.devices.filter((d) => d.roomId === r.id).length, companyId: r.companyId, companyName: c ? c.name : "", companyColor: c ? c.color : "" };
  }

  function deviceOut(d) {
    const secs = Math.round((Date.now() - d.lastSeenMs) / 1000);
    const room = roomOf(d.roomId);
    return {
      id: d.id, deviceId: d.deviceId, name: d.name, type: d.type, typeLabel: "ESP32 + RFID", rfidCapable: true,
      roomId: d.roomId, roomName: room ? room.name : null, approvalStatus: d.approvalStatus, active: d.active,
      online: secs <= 90, secondsSinceSeen: secs, lastSeen: iso(d.lastSeenMs), readers: d.readers, ipAddress: d.ipAddress,
      firmwareVersion: d.firmwareVersion, wifiRssi: d.wifiRssi, hardwareId: d.hardwareId, hasCredential: d.hasCredential,
      description: d.description, config: d.config, companyId: room ? room.companyId : null,
    };
  }

  function userOut(u) {
    const c = companyOf(u.companyId);
    const rooms = db.permissions.filter((p) => p.userId === u.id && (p.canEnter || p.canExit)).map((p) => (roomOf(p.roomId) || {}).name).filter(Boolean);
    return { id: u.id, name: u.name, contact: u.contact, email: u.email || "", active: u.active, createdAt: u.createdAt, cardCount: db.cards.filter((k) => k.userId === u.id).length, rooms, companyId: u.companyId, companyName: c ? c.name : "" };
  }

  function cardOut(k) {
    const u = db.users.find((x) => x.id === k.userId);
    const rooms = db.permissions.filter((p) => p.userId === k.userId).map((p) => (roomOf(p.roomId) || {}).name).filter(Boolean);
    return { id: k.id, uid: k.uid, userId: k.userId, userName: u ? u.name : null, status: k.status, createdAt: k.createdAt, lastUsedAt: k.lastUsedAt, permissions: rooms };
  }

  function logOut(l) {
    const room = roomOf(l.roomId);
    return { ...l, roomName: room ? room.name : l.roomId, direction: l.readerId === "outside" ? "in" : "out" };
  }

  function companyOut(c) {
    const rooms = db.rooms.filter((r) => r.companyId === c.id);
    const devices = db.devices.filter((d) => rooms.some((r) => r.id === d.roomId));
    const today = new Date().toISOString().slice(0, 10);
    const logs = db.logs.filter((l) => l.timestamp.slice(0, 10) === today && db.users.some((u) => u.id === l.userId && u.companyId === c.id));
    return {
      ...c,
      roomCount: rooms.length,
      deviceCount: devices.length,
      devicesOnline: devices.filter((d) => d.active && Date.now() - d.lastSeenMs <= 90000).length,
      userCount: db.users.filter((u) => u.companyId === c.id && u.active).length,
      adminCount: db.admins.filter((a) => a.companyId === c.id).length,
      entriesToday: logs.filter((l) => l.allowed && l.readerId === "outside").length,
      deniedToday: logs.filter((l) => !l.allowed).length,
    };
  }

  function adminOut(a) {
    const c = companyOf(a.companyId);
    return { ...a, companyName: c ? c.name : "", companyColor: c ? c.color : "", roomNames: (a.roomIds || []).map((id) => (roomOf(id) || {}).name || id) };
  }

  function page(list, q, key, extra = {}) {
    const size = Math.max(1, Math.min(500, Number(q.get("pageSize")) || 10));
    const p = Math.max(1, Number(q.get("page")) || 1);
    return { [key]: list.slice((p - 1) * size, p * size), total: list.length, page: p, pageSize: size, ...extra };
  }

  const match = (text, q) => !q || String(text || "").toLowerCase().includes(q.toLowerCase());

  // ------------------------------------------------------------
  // ROTAS
  // ------------------------------------------------------------

  const routes = [];
  const route = (method, pattern, handler, { auth = true } = {}) => {
    const keys = [];
    const re = new RegExp("^" + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return "([^/]+)"; }) + "$");
    routes.push({ method, re, keys, handler, auth });
  };

  // --- Sessão ---
  route("POST", "/api/admin/login", ({ body }) => {
    const a = db.admins.find((x) => x.username === String(body.username || "").trim().toLowerCase());
    if (!a || !body.password) fail(401, "invalid_credentials", "Utilizador ou palavra-passe incorretos.");
    if (a.status === "suspended") fail(403, "forbidden", "Esta conta está suspensa. Contacte o administrador.");
    if (a.expiresAt && new Date(a.expiresAt) < now()) fail(403, "forbidden", "Esta conta expirou.");
    const c = companyOf(a.companyId);
    if (c && c.status !== "active") fail(403, "company_suspended", `A empresa ${c.name} está suspensa.`);
    sessionAdminId = a.id;
    if (!passwords.has(a.id)) passwords.set(a.id, body.password);
    if (!a.mustChangePassword) a.lastLoginAt = iso(now());
    a.activeSessions = (a.activeSessions || 0) + 1;
    audit("admin.login", { companyId: a.companyId });
    return { success: true, authenticated: true, admin: sessionShape(a), mustChangePassword: a.mustChangePassword };
  }, { auth: false });

  route("GET", "/api/admin/session", () => {
    const a = actor();
    return a ? { authenticated: true, admin: sessionShape(a) } : { authenticated: false };
  }, { auth: false });

  route("POST", "/api/admin/logout", () => {
    const a = actor();
    if (a) a.activeSessions = Math.max(0, (a.activeSessions || 1) - 1);
    sessionAdminId = null;
    return { success: true };
  }, { auth: false });

  route("POST", "/api/admin/me/password", ({ body }) => {
    const a = actor();
    const next = String(body.newPassword || "");
    if (!body.currentPassword) fail(422, "validation_error", "Indique a palavra-passe atual.");
    if (passwords.has(a.id) && passwords.get(a.id) !== body.currentPassword) fail(422, "password_mismatch", "A palavra-passe atual está incorreta.");
    if (next.length < 10 || !/\d/.test(next) || !/[a-z]/.test(next) || !/[A-Z]/.test(next)) fail(422, "weak_password", "A palavra-passe não cumpre os requisitos mínimos.");
    passwords.set(a.id, next);
    a.mustChangePassword = false;
    a.lastLoginAt = iso(now());
    audit("admin.password_change", { companyId: a.companyId });
    return { success: true };
  });

  // --- Empresas ---
  route("GET", "/api/admin/companies", ({ q }) => {
    const a = actor();
    let list = isSuper(a) ? db.companies : db.companies.filter((c) => c.id === a.companyId);
    const status = q.get("status");
    const text = q.get("q");
    list = list.filter((c) => (!status || c.status === status) && (match(c.name, text) || match(c.nif, text) || match(c.email, text)));
    return page(list.map(companyOut), q, "companies");
  });

  route("GET", "/api/admin/companies/:id", ({ p }) => {
    const a = actor();
    const c = companyOf(p.id);
    if (!c) fail(404, "company_not_found", "Empresa não encontrada.");
    if (!isSuper(a) && a.companyId !== c.id) fail(403, "scope_violation", "Fora do âmbito da sua conta.");
    return { company: companyOut(c) };
  });

  route("POST", "/api/admin/companies", ({ body }) => {
    if (!hasPerm(actor(), "companies.manage")) fail(403, "forbidden", "Só o super administrador cria empresas.");
    if (companyOf(body.id)) fail(409, "company_exists", "Já existe uma empresa com esse identificador.");
    const c = { id: body.id, name: body.name, nif: body.nif || "", email: body.email || "", phone: body.phone || "", color: body.color, status: "active", createdAt: iso(now()), settings: { openFrom: "08:00", openTo: "18:00", days: [1, 2, 3, 4, 5], enforceHours: false, allowDelegation: true, maxAdmins: 5, alertEmail: "" } };
    db.companies.push(c);
    audit("company.create", { companyId: c.id, targetName: c.name });
    return [201, { success: true, company: companyOut(c) }];
  });

  route("PATCH", "/api/admin/companies/:id", ({ p, body }) => {
    const a = actor();
    const c = companyOf(p.id);
    if (!c) fail(404, "company_not_found", "Empresa não encontrada.");
    if (!isSuper(a)) fail(403, "forbidden", "Só o super administrador altera empresas.");
    if (body.status && body.status !== c.status) {
      c.status = body.status;
      audit(body.status === "suspended" ? "company.suspend" : "company.reactivate", { companyId: c.id, targetName: c.name });
    }
    if (body.settings) {
      c.settings = { ...c.settings, ...body.settings };
      audit("company.policy", { companyId: c.id, targetName: c.name, details: `Horário ${c.settings.openFrom}–${c.settings.openTo}` });
    }
    ["name", "nif", "email", "phone", "color"].forEach((k) => { if (body[k] !== undefined) c[k] = body[k]; });
    if (body.name !== undefined) audit("company.update", { companyId: c.id, targetName: c.name });
    return { success: true, company: companyOut(c) };
  });

  route("DELETE", "/api/admin/companies/:id", ({ p }) => {
    if (!isSuper(actor())) fail(403, "forbidden", "Só o super administrador elimina empresas.");
    const c = companyOf(p.id);
    if (!c) fail(404, "company_not_found", "Empresa não encontrada.");
    const busy = db.rooms.some((r) => r.companyId === c.id) || db.users.some((u) => u.companyId === c.id) || db.admins.some((x) => x.companyId === c.id);
    if (busy) fail(409, "company_not_empty", "A empresa ainda tem salas, utilizadores ou administradores associados.");
    db.companies = db.companies.filter((x) => x !== c);
    audit("company.delete", { targetName: c.name });
    return { success: true, deleted: true };
  });

  // --- Administradores ---
  function assertCanManage(a, target) {
    if (!hasPerm(a, "admins.manage")) fail(403, "forbidden", "Sem permissão para gerir administradores.");
    if (!isSuper(a)) {
      if (target.role === "superadmin" || target.companyId !== a.companyId) fail(403, "scope_violation", "Fora do âmbito da sua conta.");
      const company = companyOf(a.companyId);
      if (company && company.settings && company.settings.allowDelegation === false) fail(403, "forbidden", "A política da empresa não permite delegar administração.");
    }
  }

  route("GET", "/api/admin/admins", ({ q }) => {
    const a = actor();
    if (!hasPerm(a, "admins.manage") && q.get("id") !== String(a.id)) fail(403, "forbidden", "Sem permissão para gerir administradores.");
    const company = scopeCompany(q);
    let list = db.admins;
    if (company === "platform") list = list.filter((x) => !x.companyId);
    else if (company !== undefined) list = list.filter((x) => x.companyId === company);
    if (!isSuper(a)) list = list.filter((x) => x.role !== "superadmin");
    if (q.get("id")) list = list.filter((x) => String(x.id) === q.get("id"));
    if (q.get("role")) list = list.filter((x) => x.role === q.get("role"));
    const text = q.get("q");
    if (text) list = list.filter((x) => match(x.name, text) || match(x.username, text) || match(x.email, text));
    const statusOf = (x) => (x.status === "active" && x.mustChangePassword && !x.lastLoginAt ? "invited" : x.status);
    const summary = { active: list.filter((x) => statusOf(x) === "active").length, invited: list.filter((x) => statusOf(x) === "invited").length, suspended: list.filter((x) => statusOf(x) === "suspended").length };
    if (q.get("status")) list = list.filter((x) => statusOf(x) === q.get("status"));
    return page(list.map(adminOut), q, "admins", { summary });
  });

  const tempPassword = () => {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
    return Array.from({ length: 12 }, (_, i) => (i === 4 || i === 8 ? "-" : chars[Math.floor(Math.random() * chars.length)])).join("");
  };

  route("POST", "/api/admin/admins", ({ body }) => {
    const a = actor();
    const draft = { role: body.role, companyId: body.companyId || null };
    assertCanManage(a, draft);
    if (!/^[a-z0-9][a-z0-9._-]{2,31}$/.test(body.username || "")) fail(422, "validation_error", "Utilizador inválido.");
    if (db.admins.some((x) => x.username === body.username)) fail(409, "admin_exists", "Já existe um administrador com esse nome de utilizador.");
    if (body.role !== "superadmin" && !companyOf(body.companyId)) fail(422, "validation_error", "Empresa inválida.");
    if (!isSuper(a) && (body.permissions || []).some((p) => !permsOf(a).includes(p))) fail(403, "permission_escalation", "Não pode atribuir permissões que a sua conta não tem.");
    const company = companyOf(body.companyId);
    if (company && db.admins.filter((x) => x.companyId === company.id).length >= (company.settings.maxAdmins || 99)) fail(409, "validation_error", `Limite de ${company.settings.maxAdmins} administradores atingido para ${company.name}.`);
    const created = {
      id: db.seq.admin++, name: body.name, username: body.username, email: body.email || "", contact: body.contact || "",
      role: body.role, companyId: body.role === "superadmin" ? null : body.companyId, roomIds: body.roomIds || null,
      permissions: body.role === "superadmin" ? null : body.permissions, status: "active", mustChangePassword: true,
      lastLoginAt: null, createdAt: iso(now()), createdByName: a.name, activeSessions: 0, expiresAt: body.expiresAt || null,
    };
    db.admins.push(created);
    const password = tempPassword();
    passwords.set(created.id, password);
    audit("admin.create", { companyId: created.companyId, targetName: created.name, details: body.role });
    return [201, { success: true, admin: adminOut(created), temporaryPassword: password }];
  });

  route("PATCH", "/api/admin/admins/:id", ({ p, body }) => {
    const a = actor();
    const target = db.admins.find((x) => String(x.id) === p.id);
    if (!target) fail(404, "admin_not_found", "Administrador não encontrado.");
    const self = target.id === a.id;
    if (!self) assertCanManage(a, target);
    if (self && (body.status || body.role || body.companyId !== undefined || body.permissions)) fail(403, "cannot_modify_self", "Não pode alterar o papel, a empresa ou o estado da sua própria conta.");
    const supers = db.admins.filter((x) => x.role === "superadmin" && x.status === "active");
    if (target.role === "superadmin" && supers.length === 1 && ((body.role && body.role !== "superadmin") || body.status === "suspended")) fail(409, "last_superadmin", "Não é possível remover ou rebaixar o último super administrador.");
    if (body.status && body.status !== target.status) {
      target.status = body.status;
      if (body.status === "suspended") target.activeSessions = 0;
      audit(body.status === "suspended" ? "admin.suspend" : "admin.reactivate", { companyId: target.companyId, targetName: target.name });
      return { success: true, admin: adminOut(target) };
    }
    ["name", "email", "contact", "role", "roomIds", "permissions", "expiresAt"].forEach((k) => { if (body[k] !== undefined) target[k] = body[k]; });
    if (body.companyId !== undefined) target.companyId = body.companyId;
    if (target.role === "superadmin") { target.companyId = null; target.permissions = null; target.roomIds = null; }
    audit("admin.update", { companyId: target.companyId, targetName: target.name });
    return { success: true, admin: adminOut(target) };
  });

  route("DELETE", "/api/admin/admins/:id", ({ p }) => {
    const a = actor();
    const target = db.admins.find((x) => String(x.id) === p.id);
    if (!target) fail(404, "admin_not_found", "Administrador não encontrado.");
    if (target.id === a.id) fail(403, "cannot_modify_self", "Não pode eliminar a sua própria conta.");
    assertCanManage(a, target);
    if (target.role === "superadmin" && db.admins.filter((x) => x.role === "superadmin").length === 1) fail(409, "last_superadmin", "Não é possível eliminar o último super administrador.");
    db.admins = db.admins.filter((x) => x !== target);
    audit("admin.delete", { companyId: target.companyId, targetName: target.name });
    return { success: true, deleted: true };
  });

  route("POST", "/api/admin/admins/:id/:action", ({ p }) => {
    const a = actor();
    const target = db.admins.find((x) => String(x.id) === p.id);
    if (!target) fail(404, "admin_not_found", "Administrador não encontrado.");
    if (target.id !== a.id) assertCanManage(a, target);
    if (p.action === "reset-password") {
      if (target.id === a.id) fail(403, "cannot_modify_self", "Use «A minha conta» para mudar a sua palavra-passe.");
      const password = tempPassword();
      passwords.set(target.id, password);
      target.mustChangePassword = true;
      target.activeSessions = 0;
      audit("admin.reset_password", { companyId: target.companyId, targetName: target.name });
      return { success: true, temporaryPassword: password };
    }
    if (p.action === "revoke-sessions") {
      const n = target.activeSessions || 0;
      target.activeSessions = 0;
      if (target.id === a.id) sessionAdminId = null;
      audit("admin.revoke_sessions", { companyId: target.companyId, targetName: target.name, details: `${n} sessão(ões)` });
      return { success: true, revoked: n };
    }
    fail(404, "not_found", "Ação desconhecida.");
  });

  route("GET", "/api/admin/audit", ({ q }) => {
    const a = actor();
    if (!hasPerm(a, "audit.view") && !hasPerm(a, "admins.manage")) fail(403, "forbidden", "Sem permissão para ver a auditoria.");
    const company = scopeCompany(q);
    let list = db.audit;
    if (company === "platform") list = list.filter((e) => !e.companyId);
    else if (company !== undefined) list = list.filter((e) => e.companyId === company);
    if (q.get("adminId")) list = list.filter((e) => String(e.actorId) === q.get("adminId"));
    const cat = q.get("category");
    if (cat) list = list.filter((e) => (cat === "user" ? /^(user|card|permission|register)\./.test(e.action) : e.action.startsWith(cat + ".")));
    const text = q.get("q");
    if (text) list = list.filter((e) => match(e.actorName, text) || match(e.targetName, text) || match(e.details, text));
    if (q.get("dateFrom")) list = list.filter((e) => e.timestamp.slice(0, 10) >= q.get("dateFrom"));
    if (q.get("dateTo")) list = list.filter((e) => e.timestamp.slice(0, 10) <= q.get("dateTo"));
    return page(list.map((e) => ({ ...e, companyName: (companyOf(e.companyId) || {}).name || "" })), q, "events");
  });

  // --- Controlo de acessos (contrato existente, agora com âmbito de empresa) ---
  route("GET", "/api/access/dashboard", ({ q }) => {
    const rooms = visibleRooms(q).map((r) => r.id);
    const today = new Date().toISOString().slice(0, 10);
    const logs = db.logs.filter((l) => rooms.includes(l.roomId));
    const todays = logs.filter((l) => l.timestamp.slice(0, 10) === today);
    const devices = db.devices.filter((d) => rooms.includes(d.roomId) || (isSuper(actor()) && scopeCompany(q) === undefined && !d.roomId));
    const online = devices.filter((d) => d.approvalStatus === "approved" && d.active && Date.now() - d.lastSeenMs <= 90000).length;
    return {
      stats: {
        activeUsers: visibleUsers(q).filter((u) => u.active).length,
        entriesToday: todays.filter((l) => l.allowed && l.readerId === "outside").length,
        exitsToday: todays.filter((l) => l.allowed && l.readerId === "inside").length,
        deniedToday: todays.filter((l) => !l.allowed).length,
        devicesOnline: online,
        devicesOffline: devices.filter((d) => d.approvalStatus === "approved" && d.active).length - online,
        devicesPending: devices.filter((d) => d.approvalStatus === "pending").length,
        doorsCount: rooms.length,
      },
      recent: logs.slice(0, 8).map(logOut),
      recentCards: db.cards.filter((k) => visibleUsers(q).some((u) => u.id === k.userId)).sort((x, y) => y.createdAt.localeCompare(x.createdAt)).slice(0, 4).map(cardOut),
    };
  });

  route("GET", "/api/access/rooms", ({ q }) => ({ rooms: visibleRooms(q).map(roomOut), total: visibleRooms(q).length }));

  route("POST", "/api/access/rooms", ({ body, q }) => {
    const a = actor();
    if (db.rooms.some((r) => r.id === body.id)) fail(409, "room_exists", "Já existe uma sala/porta com esse identificador.");
    const companyId = isSuper(a) ? (body.companyId !== undefined ? body.companyId : scopeCompany(q) || null) : a.companyId;
    const room = { id: body.id, name: body.name, description: body.description || "", companyId };
    db.rooms.push(room);
    audit("room.create", { companyId, targetName: room.name });
    return [201, { success: true, room: roomOut(room) }];
  });

  route("PATCH", "/api/access/rooms/:id", ({ p, body }) => {
    const a = actor();
    const room = roomOf(decodeURIComponent(p.id));
    if (!room) fail(404, "room_not_found", "Sala/porta inexistente.");
    if (!isSuper(a) && room.companyId !== a.companyId) fail(403, "scope_violation", "Fora do âmbito da sua conta.");
    if (body.companyId !== undefined && body.companyId !== room.companyId) {
      if (!isSuper(a)) fail(403, "forbidden", "Só o super administrador atribui salas a empresas.");
      const before = room.companyId;
      room.companyId = body.companyId || null;
      // As permissões de utilizadores de outra empresa nesta sala deixam de valer
      db.permissions = db.permissions.filter((perm) => perm.roomId !== room.id || (db.users.find((u) => u.id === perm.userId) || {}).companyId === room.companyId);
      audit(room.companyId ? "room.assign" : "room.unassign", { companyId: room.companyId || before, targetName: room.name, details: room.companyId ? `→ ${(companyOf(room.companyId) || {}).name}` : "" });
    }
    if (body.name !== undefined) room.name = body.name;
    if (body.description !== undefined) room.description = body.description;
    if (body.newId && body.newId !== room.id) {
      if (db.devices.some((d) => d.roomId === room.id) || db.permissions.some((x) => x.roomId === room.id)) fail(409, "room_in_use", "A sala/porta está em uso.");
      room.id = body.newId;
    }
    if (body.name !== undefined) audit("room.update", { companyId: room.companyId, targetName: room.name });
    return { success: true, room: roomOut(room) };
  });

  route("GET", "/api/access/users", ({ q }) => {
    let list = visibleUsers(q);
    if (q.get("id")) list = list.filter((u) => String(u.id) === q.get("id"));
    const text = q.get("q");
    if (text) list = list.filter((u) => match(u.name, text) || match(u.contact, text));
    if (q.get("status")) list = list.filter((u) => (q.get("status") === "active" ? u.active : !u.active));
    return page(list.map(userOut), q, "users");
  });

  route("POST", "/api/access/users", ({ body, q }) => {
    const a = actor();
    const u = { id: db.seq.user++, name: body.name, contact: body.contact || "", email: body.email || "", active: body.active !== false, createdAt: iso(now()), companyId: isSuper(a) ? scopeCompany(q) || null : a.companyId };
    db.users.push(u);
    audit("user.create", { companyId: u.companyId, targetName: u.name });
    return [201, { success: true, user: userOut(u) }];
  });

  route("PATCH", "/api/access/users/:id", ({ p, body, q }) => {
    const u = visibleUsers(q).find((x) => String(x.id) === p.id);
    if (!u) fail(404, "user_not_found", "Utilizador não encontrado.");
    ["name", "contact", "email"].forEach((k) => { if (body[k] !== undefined) u[k] = body[k]; });
    if (body.active !== undefined) u.active = body.active;
    if (body.revokeCards) db.cards.filter((k) => k.userId === u.id).forEach((k) => (k.status = "revoked"));
    audit("user.update", { companyId: u.companyId, targetName: u.name });
    return { success: true, updated: true };
  });

  route("DELETE", "/api/access/users/:id", ({ p, q }) => {
    const u = visibleUsers(q).find((x) => String(x.id) === p.id);
    if (!u) fail(404, "user_not_found", "Utilizador não encontrado.");
    db.users = db.users.filter((x) => x !== u);
    db.cards = db.cards.filter((k) => k.userId !== u.id);
    db.permissions = db.permissions.filter((x) => x.userId !== u.id);
    db.logs.forEach((l) => { if (l.userId === u.id) { l.userId = null; l.userName = null; } });
    audit("user.delete", { companyId: u.companyId, targetName: u.name });
    return { success: true, deleted: true };
  });

  route("GET", "/api/access/cards", ({ q }) => {
    const users = visibleUsers(q);
    let list = db.cards.filter((k) => users.some((u) => u.id === k.userId));
    if (q.get("userId")) list = list.filter((k) => String(k.userId) === q.get("userId"));
    if (q.get("uid")) list = list.filter((k) => match(k.uid, q.get("uid")));
    if (q.get("user")) list = list.filter((k) => match((users.find((u) => u.id === k.userId) || {}).name, q.get("user")));
    if (q.get("status")) list = list.filter((k) => k.status === q.get("status"));
    return page(list.map(cardOut), q, "cards");
  });

  route("PATCH", "/api/access/cards/:id", ({ p, body }) => {
    const k = db.cards.find((x) => String(x.id) === p.id);
    if (!k) fail(404, "not_found", "Cartão não encontrado.");
    k.status = body.status;
    const u = db.users.find((x) => x.id === k.userId);
    audit("card.revoke", { companyId: u && u.companyId, targetName: k.uid });
    return { success: true, updated: true };
  });

  route("GET", "/api/access/permissions", ({ q }) => {
    const rooms = visibleRooms(q);
    const list = db.permissions.filter((x) => String(x.userId) === q.get("userId") && rooms.some((r) => r.id === x.roomId));
    return { permissions: list.map((x) => ({ ...x, roomName: (roomOf(x.roomId) || {}).name })) };
  });

  route("PATCH", "/api/access/permissions/:userId", ({ p, body, q }) => {
    if (!visibleRooms(q).some((r) => r.id === body.roomId)) fail(403, "scope_violation", "Fora do âmbito da sua conta.");
    let perm = db.permissions.find((x) => String(x.userId) === p.userId && x.roomId === body.roomId);
    if (!perm) { perm = { userId: Number(p.userId), roomId: body.roomId }; db.permissions.push(perm); }
    perm.canEnter = Boolean(body.canEnter);
    perm.canExit = Boolean(body.canExit);
    const u = db.users.find((x) => String(x.id) === p.userId);
    audit("permission.update", { companyId: u && u.companyId, targetName: u && u.name, details: (roomOf(body.roomId) || {}).name });
    return { success: true, updated: true };
  });

  route("GET", "/api/access/device-types", () => ({ types: [
    { id: "esp32_rfid", label: "ESP32 + leitor RFID", rfidCapable: true, configSchema: [] },
    { id: "relay", label: "Relé de porta", rfidCapable: false, configSchema: [] },
  ] }));

  route("GET", "/api/access/devices", ({ q }) => {
    const rooms = visibleRooms(q).map((r) => r.id);
    const all = isSuper(actor()) && scopeCompany(q) === undefined;
    let list = db.devices.filter((d) => rooms.includes(d.roomId) || (all && !d.roomId));
    if (q.get("q")) list = list.filter((d) => match(d.deviceId, q.get("q")) || match(d.name, q.get("q")));
    return { devices: list.map(deviceOut), total: list.length };
  });

  route("POST", "/api/access/devices", ({ body }) => {
    if (db.devices.some((d) => d.deviceId === body.deviceId)) fail(409, "device_exists", "Já existe um dispositivo com esse identificador.");
    const d = { id: db.seq.device++, deviceId: body.deviceId, name: body.name || body.deviceId, type: body.type || "esp32_rfid", roomId: body.roomId || null, approvalStatus: "approved", active: body.active !== false, lastSeenMs: 0, readers: body.readers || ["outside"], ipAddress: "", firmwareVersion: "", wifiRssi: null, hardwareId: body.hardwareId || "", hasCredential: false, description: body.description || "", config: body.config || {} };
    db.devices.push(d);
    audit("device.create", { companyId: (roomOf(d.roomId) || {}).companyId || null, targetName: d.name });
    return [201, { success: true, device: deviceOut(d) }];
  });

  route("PATCH", "/api/access/devices/:id", ({ p, body }) => {
    const d = db.devices.find((x) => String(x.id) === p.id);
    if (!d) fail(404, "device_not_found", "Dispositivo desconhecido.");
    ["name", "type", "roomId", "hardwareId", "description", "active", "readers", "config"].forEach((k) => { if (body[k] !== undefined) d[k] = body[k]; });
    audit("device.update", { companyId: (roomOf(d.roomId) || {}).companyId || null, targetName: d.name });
    return { success: true, device: deviceOut(d) };
  });

  route("DELETE", "/api/access/devices/:id", ({ p }) => {
    const d = db.devices.find((x) => String(x.id) === p.id);
    if (!d) fail(404, "device_not_found", "Dispositivo desconhecido.");
    db.devices = db.devices.filter((x) => x !== d);
    audit("device.delete", { targetName: d.name });
    return { success: true, deleted: true };
  });

  route("POST", "/api/access/devices/:id/:action", ({ p }) => {
    const d = db.devices.find((x) => String(x.id) === p.id);
    if (!d) fail(404, "device_not_found", "Dispositivo desconhecido.");
    if (p.action === "credentials") {
      d.hasCredential = true;
      return { success: true, device: deviceOut(d), credential: { deviceKey: Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join(""), header: "X-Device-Key" } };
    }
    d.approvalStatus = { approve: "approved", reject: "rejected", revoke: "revoked" }[p.action] || d.approvalStatus;
    if (p.action === "approve") { d.active = true; audit("device.approve", { targetName: d.name }); }
    return { success: true, device: deviceOut(d) };
  });

  route("GET", "/api/access/devices/:id/status", ({ p }) => {
    const d = db.devices.find((x) => String(x.id) === p.id);
    if (!d) fail(404, "device_not_found", "Dispositivo desconhecido.");
    const out = deviceOut(d);
    return { online: out.online, secondsSinceSeen: out.secondsSinceSeen, message: out.online ? "Heartbeat recente." : "Sem heartbeat recente." };
  });

  function filteredLogs(q) {
    const rooms = visibleRooms(q).map((r) => r.id);
    let list = db.logs.filter((l) => rooms.includes(l.roomId));
    const eq = (k, v) => { if (q.get(k)) list = list.filter((l) => String(v(l)) === q.get(k)); };
    eq("userId", (l) => l.userId);
    eq("roomId", (l) => l.roomId);
    eq("deviceId", (l) => l.deviceId);
    eq("readerId", (l) => l.readerId);
    if (q.get("direction")) list = list.filter((l) => (q.get("direction") === "in") === (l.readerId === "outside"));
    if (q.get("result")) list = list.filter((l) => (q.get("result") === "allowed") === l.allowed);
    if (q.get("q")) list = list.filter((l) => match(l.userName, q.get("q")) || match(l.uid, q.get("q")));
    if (q.get("dateFrom")) list = list.filter((l) => l.timestamp.slice(0, 10) >= q.get("dateFrom"));
    if (q.get("dateTo")) list = list.filter((l) => l.timestamp.slice(0, 10) <= q.get("dateTo"));
    if (q.get("order") === "asc") list = [...list].reverse();
    return list;
  }

  route("GET", "/api/access/logs", ({ q }) => page(filteredLogs(q).map(logOut), q, "logs"));

  route("GET", "/api/access/logs/export", ({ q }) => {
    const rows = filteredLogs(q).map(logOut).map((l) => [l.timestamp, l.userName || "Cartão desconhecido", l.uid, l.roomName, l.direction, l.allowed ? "permitido" : "negado"].join(";"));
    return { __csv: ["data;utilizador;uid;sala;movimento;resultado", ...rows].join("\n") };
  });

  route("POST", "/api/access/register/start", ({ body, q }) => {
    const a = actor();
    if (!visibleRooms(q).some((r) => r.id === body.doorId)) fail(403, "scope_violation", "Sala fora do âmbito da sua conta.");
    const d = db.devices.find((x) => x.deviceId === body.deviceId);
    if (!d) fail(404, "device_not_found", "Dispositivo desconhecido.");
    if (Date.now() - d.lastSeenMs > 90000) fail(409, "device_offline", "O ESP32 está offline (sem heartbeat recente).");
    const id = `reg-${db.seq.reg++}`;
    db.registrations.set(id, { id, body, startedAt: Date.now(), status: "waiting_card", companyId: (roomOf(body.doorId) || {}).companyId || a.companyId || null });
    audit("register.start", { companyId: (roomOf(body.doorId) || {}).companyId, targetName: body.name, details: (roomOf(body.doorId) || {}).name });
    return [201, { success: true, registrationId: id, expiresAt: iso(Date.now() + 60000) }];
  });

  route("GET", "/api/access/register/status", ({ q }) => {
    const reg = db.registrations.get(q.get("id") || q.get("registrationId"));
    if (!reg) fail(404, "registration_not_found", "Sessão de registo não encontrada ou expirada.");
    if (reg.status === "waiting_card" && Date.now() - reg.startedAt > 4500) {
      const b = reg.body;
      let user = b.userId ? db.users.find((u) => u.id === b.userId) : null;
      if (!user) {
        user = { id: db.seq.user++, name: b.name, contact: b.contact || "", active: b.active !== false, createdAt: iso(now()), companyId: reg.companyId };
        db.users.push(user);
      }
      const card = { id: db.seq.card++, uid: uid(), userId: user.id, status: "active", createdAt: iso(now()), lastUsedAt: null };
      db.cards.push(card);
      db.permissions = db.permissions.filter((x) => !(x.userId === user.id && x.roomId === b.doorId));
      db.permissions.push({ userId: user.id, roomId: b.doorId, canEnter: b.permissions.canEnter, canExit: b.permissions.canExit, scheduleFrom: b.schedule && b.schedule.from, scheduleTo: b.schedule && b.schedule.to });
      reg.status = "completed";
      reg.uid = card.uid;
      reg.name = user.name;
    }
    const d = db.devices.find((x) => x.deviceId === reg.body.deviceId);
    return { status: reg.status, uid: reg.uid || null, name: reg.name || reg.body.name, deviceName: d && d.name, roomName: (roomOf(reg.body.doorId) || {}).name, deviceOnline: true };
  });

  route("POST", "/api/access/register/cancel", ({ body }) => {
    const reg = db.registrations.get(body.registrationId);
    if (!reg) fail(404, "registration_not_found", "Sessão de registo não encontrada.");
    if (reg.status !== "waiting_card") fail(409, "registration_not_cancellable", "O registo já não pode ser cancelado.");
    reg.status = "cancelled";
    return { success: true, cancelled: true };
  });

  // ------------------------------------------------------------
  // INTERCEÇÃO DO FETCH
  // ------------------------------------------------------------

  const realFetch = window.fetch.bind(window);
  const HANDLED = /^\/api\/(admin|access|door)\//;

  const jsonResponse = (status, body) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

  window.fetch = async (input, init = {}) => {
    let url;
    try {
      url = new URL(typeof input === "string" ? input : input.url, window.location.href);
    } catch (_) {
      return realFetch(input, init);
    }
    if (!HANDLED.test(url.pathname)) return realFetch(input, init);
    if (init.mode === "no-cors") return new Response(null, { status: 200 });

    const method = String(init.method || "GET").toUpperCase();
    await new Promise((r) => setTimeout(r, 120 + Math.random() * 220)); // latência realista
    if (init.signal && init.signal.aborted) throw new DOMException("Aborted", "AbortError");

    for (const r of routes) {
      if (r.method !== method) continue;
      const m = url.pathname.match(r.re);
      if (!m) continue;
      const p = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
      try {
        if (r.auth && !actor()) return jsonResponse(401, { success: false, error: "session_expired", message: "Sessão expirada." });
        let body = {};
        if (init.body) { try { body = JSON.parse(init.body); } catch (_) { body = {}; } }
        const result = r.handler({ p, q: url.searchParams, body });
        const [status, payload] = Array.isArray(result) ? result : [200, result];
        if (payload && payload.__csv !== undefined) return new Response(payload.__csv, { status: 200, headers: { "Content-Type": "text/csv; charset=utf-8" } });
        return jsonResponse(status, payload);
      } catch (error) {
        if (error instanceof HttpError) return jsonResponse(error.status, { success: false, error: error.code, message: error.message });
        console.error("[Demo]", error);
        return jsonResponse(500, { success: false, error: "database_error", message: String(error.message || error) });
      }
    }
    // Rota inexistente: igual ao Node-RED ("Cannot GET …", sem JSON)
    return new Response(`Cannot ${method} ${url.pathname}`, { status: 404, headers: { "Content-Type": "text/html" } });
  };

  // Atalho: ?demo=1&admin=1 abre logo a área administrativa
  if (params.get("admin") === "1") {
    window.addEventListener("load", () => setTimeout(() => { if (typeof openAdminArea === "function") openAdminArea(); }, 300));
  }

  // Dica de contas no ecrã de login
  window.addEventListener("DOMContentLoaded", () => {
    const card = document.getElementById("admin-login-form");
    if (!card) return;
    const hint = document.createElement("p");
    hint.className = "adm-hint adm-demo-hint";
    hint.innerHTML = "<strong>Demo</strong> · qualquer palavra-passe · <code>nico</code> super admin · <code>maria.lopes</code> admin de empresa · <code>joao.tavares</code> operador · <code>rececao.techcv</code> 1.º login";
    card.appendChild(hint);
  });
})();
