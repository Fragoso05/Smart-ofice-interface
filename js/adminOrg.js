// ============================================================
// ÁREA ADMINISTRATIVA — EMPRESAS, ADMINISTRADORES E AUDITORIA
//
// Modelo multi-empresa:
//   • Plataforma (super administrador) → gere todas as empresas, salas comuns,
//     dispositivos IoT e qualquer administrador.
//   • Empresa → ocupa uma ou mais salas/portas; os seus administradores só veem
//     e gerem as salas, utilizadores, cartões e histórico dessa empresa.
//   • Cada administrador tem um papel (conjunto de permissões predefinido),
//     pode ter permissões personalizadas e pode ficar limitado a salas específicas.
//
// O frontend só esconde o que a conta não pode fazer; quem decide é o servidor.
// As vistas usam o "kit" de helpers que o AdminApp lhe passa (ver admin.js).
// ============================================================

const AdminOrg = (() => {

  // ============================================================
  // CATÁLOGO DE PERMISSÕES E PAPÉIS
  // ============================================================

  const PERMISSION_GROUPS = [
    {
      id: "platform", label: "Plataforma", platformOnly: true, items: [
        ["companies.manage", "Gerir empresas", "Criar, suspender e atribuir salas a empresas"],
        ["devices.manage", "Gerir dispositivos IoT", "Aprovar ESP32, gerar credenciais, associar a salas"],
      ],
    },
    {
      id: "admins", label: "Administração", items: [
        ["admins.manage", "Gerir administradores", "Criar contas, mudar papéis, suspender e repor palavras-passe"],
        ["audit.view", "Ver auditoria", "Consultar quem fez o quê na área administrativa"],
      ],
    },
    {
      id: "doors", label: "Salas e portas", items: [
        ["rooms.manage", "Editar salas e portas", "Nome, descrição e dispositivos associados"],
        ["door.open", "Abrir portas remotamente", "Comando de abertura a partir do painel"],
      ],
    },
    {
      id: "people", label: "Pessoas e cartões", items: [
        ["users.manage", "Gerir utilizadores", "Criar, editar, desativar e eliminar utilizadores"],
        ["cards.manage", "Gerir cartões", "Revogar e consultar cartões RFID"],
        ["register.cards", "Registar cartões RFID", "Iniciar registos num leitor"],
        ["permissions.manage", "Definir permissões de acesso", "Entrada/saída por sala e horários"],
      ],
    },
    {
      id: "logs", label: "Histórico", items: [
        ["logs.view", "Ver histórico de acessos", "Entradas, saídas e acessos negados"],
        ["logs.export", "Exportar histórico", "Descarregar CSV"],
      ],
    },
  ];

  const ALL_PERMISSIONS = PERMISSION_GROUPS.flatMap((g) => g.items.map(([id]) => id));
  const PLATFORM_ONLY = new Set(PERMISSION_GROUPS.filter((g) => g.platformOnly).flatMap((g) => g.items.map(([id]) => id)));
  const PERMISSION_LABEL = Object.fromEntries(PERMISSION_GROUPS.flatMap((g) => g.items.map(([id, label]) => [id, label])));

  const ROLES = {
    superadmin: {
      label: "Super administrador",
      short: "Super admin",
      scope: "platform",
      desc: "Toda a plataforma: empresas, áreas comuns, dispositivos e todos os administradores.",
      permissions: ALL_PERMISSIONS,
    },
    company_admin: {
      label: "Administrador da empresa",
      short: "Admin empresa",
      scope: "company",
      desc: "Gere a empresa: portas, utilizadores, cartões, permissões e a equipa de administração.",
      permissions: ["admins.manage", "audit.view", "rooms.manage", "door.open", "users.manage", "cards.manage", "register.cards", "permissions.manage", "logs.view", "logs.export"],
    },
    operator: {
      label: "Operador / Receção",
      short: "Operador",
      scope: "company",
      desc: "Dia a dia: regista cartões, abre portas e consulta o histórico das salas atribuídas.",
      permissions: ["door.open", "users.manage", "cards.manage", "register.cards", "logs.view"],
    },
    viewer: {
      label: "Auditor (só leitura)",
      short: "Auditor",
      scope: "company",
      desc: "Consulta o histórico de acessos e a auditoria, sem alterar nada.",
      permissions: ["logs.view", "logs.export", "audit.view"],
    },
  };

  const ROLE_ORDER = ["superadmin", "company_admin", "operator", "viewer"];
  const ROLE_ICON = { superadmin: "crown", company_admin: "building", operator: "badge", viewer: "eye" };

  const ADMIN_STATUS = {
    active: ["Ativo", "ok"],
    invited: ["Convite pendente", "warn"],
    suspended: ["Suspenso", "fail"],
    expired: ["Expirado", "off"],
  };

  const COMPANY_STATUS = {
    active: ["Ativa", "ok"],
    suspended: ["Suspensa", "fail"],
  };

  const PALETTE = ["#6366f1", "#0ea5e9", "#14b8a6", "#22c55e", "#eab308", "#f97316", "#ef4444", "#ec4899", "#a855f7", "#64748b"];
  const DAYS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

  const AUDIT_ACTIONS = {
    "admin.login": "Iniciou sessão",
    "admin.login_failed": "Falhou o início de sessão",
    "admin.logout": "Terminou sessão",
    "admin.create": "Criou administrador",
    "admin.update": "Alterou administrador",
    "admin.delete": "Eliminou administrador",
    "admin.suspend": "Suspendeu administrador",
    "admin.reactivate": "Reativou administrador",
    "admin.reset_password": "Repôs palavra-passe",
    "admin.revoke_sessions": "Terminou as sessões de um administrador",
    "admin.password_change": "Mudou a própria palavra-passe",
    "company.create": "Criou empresa",
    "company.update": "Alterou empresa",
    "company.policy": "Alterou a política de acesso",
    "company.suspend": "Suspendeu empresa",
    "company.reactivate": "Reativou empresa",
    "company.delete": "Eliminou empresa",
    "room.create": "Criou sala/porta",
    "room.update": "Alterou sala/porta",
    "room.assign": "Atribuiu sala a empresa",
    "room.unassign": "Passou sala para área comum",
    "user.create": "Criou utilizador",
    "user.update": "Alterou utilizador",
    "user.delete": "Eliminou utilizador",
    "card.revoke": "Revogou cartão",
    "permission.update": "Alterou permissões de acesso",
    "register.start": "Iniciou registo RFID",
    "device.create": "Adicionou dispositivo",
    "device.update": "Alterou dispositivo",
    "device.approve": "Aprovou dispositivo",
    "device.delete": "Eliminou dispositivo",
    "door.open": "Abriu porta remotamente",
  };

  const AUDIT_CATEGORIES = [
    ["", "Todas as ações"],
    ["admin", "Administradores"],
    ["company", "Empresas"],
    ["room", "Salas e portas"],
    ["user", "Utilizadores e cartões"],
    ["device", "Dispositivos"],
    ["door", "Abertura de portas"],
  ];

  // Permissões efetivas de um papel conhecido (para contas sem lista explícita)
  function rolePermissions(role) {
    return ROLES[role] ? ROLES[role].permissions : null;
  }

  // ============================================================
  // FÁBRICA DAS VISTAS (recebe os helpers do AdminApp)
  // ============================================================

  function create(kit) {
    const {
      esc, h, ICON, first, flag, toPage, debounce, loadingHtml, emptyHtml, showError, toast,
      openDialog, closeDialog, confirmDialog, formDialog, withBusy, pagerHtml, statusPill,
      fmtFull, fmtRelative, fmtDate, errorText, isAbort, normalizeRoom, normalizeDevice, invalidateRefData,
      PAGE_SIZE,
    } = kit;
    const go = (...args) => kit.go(...args);

    // ------------------------------------------------------------
    // Helpers do âmbito da conta atual
    // ------------------------------------------------------------

    const me = () => AdminAuth.current() || {};
    const isSuper = () => AdminAuth.isSuper();
    const can = (perm) => AdminAuth.can(perm);

    function myPermissions() {
      if (isSuper()) return ALL_PERMISSIONS;
      const admin = me();
      return admin.permissions || rolePermissions(admin.role) || ALL_PERMISSIONS;
    }

    // Papéis que a conta atual pode atribuir (nunca acima do seu)
    function assignableRoles() {
      if (isSuper()) return ROLE_ORDER;
      const mine = myPermissions();
      return ROLE_ORDER.filter((r) => r !== "superadmin" && ROLES[r].permissions.every((p) => mine.includes(p)));
    }

    function safeColor(value, fallbackSeed = "") {
      if (/^#[0-9a-f]{6}$/i.test(String(value || ""))) return value;
      let hash = 0;
      for (const ch of String(fallbackSeed)) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
      return PALETTE[hash % PALETTE.length];
    }

    function initials(name) {
      const parts = String(name || "?").trim().split(/\s+/).filter(Boolean);
      const letters = parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : (parts[0] || "?").slice(0, 2);
      return letters.toUpperCase();
    }

    function avatar(name, color, size = "") {
      return `<span class="adm-avatar ${size ? `adm-avatar--${size}` : ""}" style="--c:${esc(safeColor(color, name))}">${esc(initials(name))}</span>`;
    }

    function rolePill(role) {
      const meta = ROLES[role];
      return `<span class="adm-role adm-role--${esc(role || "custom")}">${ICON[ROLE_ICON[role]] || ""}${esc(meta ? meta.short : role || "Personalizado")}</span>`;
    }

    function companyChip(admin) {
      if (!admin.companyId) return `<span class="adm-chip adm-chip--platform">${ICON.shield}Plataforma</span>`;
      return `<span class="adm-chip adm-company-chip"><i style="--c:${esc(safeColor(admin.companyColor, admin.companyName || admin.companyId))}"></i>${esc(admin.companyName || admin.companyId)}</span>`;
    }

    function tonePill(map, key) {
      const [label, tone] = map[key] || [key || "—", "off"];
      return `<span class="adm-pill adm-pill--${tone}">${esc(label)}</span>`;
    }

    function slugify(text) {
      return String(text || "")
        .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
        .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
    }

    async function allRooms(signal) {
      const data = await AdminApi.request("GET", AdminApi.ENDPOINTS.rooms, { query: { companyId: "" }, signal });
      return toPage(data, "rooms").items.map(normalizeRoom);
    }

    async function allDevices(signal) {
      const data = await AdminApi.request("GET", AdminApi.ENDPOINTS.devices, { query: { companyId: "" }, signal });
      return toPage(data, "devices").items.map(normalizeDevice);
    }

    // ------------------------------------------------------------
    // Normalização
    // ------------------------------------------------------------

    function normalizeCompany(c) {
      const settings = c.settings && typeof c.settings === "object" ? c.settings : {};
      return {
        id: first(c.id, c.companyId, c.slug),
        name: first(c.name, c.companyName, c.id, "—"),
        nif: first(c.nif, c.taxId) ?? "",
        email: first(c.email, c.contactEmail) ?? "",
        phone: first(c.phone, c.contact) ?? "",
        color: safeColor(c.color, first(c.name, c.id)),
        status: String(first(c.status, flag(c.active, true) ? "active" : "suspended")).toLowerCase(),
        roomCount: Number(first(c.roomCount, c.roomsCount, Array.isArray(c.rooms) ? c.rooms.length : undefined, 0)),
        deviceCount: Number(first(c.deviceCount, 0)),
        devicesOnline: Number(first(c.devicesOnline, 0)),
        userCount: Number(first(c.userCount, c.usersCount, 0)),
        adminCount: Number(first(c.adminCount, c.adminsCount, 0)),
        entriesToday: first(c.entriesToday),
        deniedToday: first(c.deniedToday),
        createdAt: first(c.createdAt, c.created_at),
        settings: {
          openFrom: settings.openFrom || "07:00",
          openTo: settings.openTo || "20:00",
          days: Array.isArray(settings.days) ? settings.days.map(Number) : [1, 2, 3, 4, 5],
          enforceHours: flag(settings.enforceHours, false),
          allowDelegation: flag(settings.allowDelegation, true),
          maxAdmins: Number(first(settings.maxAdmins, 5)),
          alertEmail: settings.alertEmail || "",
        },
        raw: c,
      };
    }

    function normalizeAdmin(a) {
      const roomIds = first(a.roomIds, a.rooms);
      const expiresAt = first(a.expiresAt, a.expires_at);
      const lastLoginAt = first(a.lastLoginAt, a.last_login_at, a.lastLogin);
      const mustChange = flag(first(a.mustChangePassword, a.must_change_password), false);
      let status = String(first(a.status, a.active !== undefined ? (flag(a.active) ? "active" : "suspended") : "active")).toLowerCase();
      if (status === "active" && expiresAt && new Date(expiresAt).getTime() < Date.now()) status = "expired";
      if (status === "active" && mustChange && !lastLoginAt) status = "invited";
      const company = a.company && typeof a.company === "object" ? a.company : {};
      return {
        id: first(a.id, a.adminId),
        name: first(a.name, a.displayName, a.username, "—"),
        username: first(a.username, a.login) ?? "",
        email: first(a.email) ?? "",
        contact: first(a.contact, a.phone) ?? "",
        role: first(a.role) || "company_admin",
        companyId: first(a.companyId, a.company_id, company.id) ?? null,
        companyName: first(a.companyName, company.name) ?? "",
        companyColor: first(a.companyColor, company.color) ?? "",
        roomIds: Array.isArray(roomIds) && roomIds.length ? roomIds.map((r) => String(typeof r === "object" ? first(r.id, r.roomId) : r)) : null,
        roomNames: Array.isArray(a.roomNames) ? a.roomNames : [],
        permissions: Array.isArray(a.permissions) ? a.permissions : null,
        status,
        mustChangePassword: mustChange,
        lastLoginAt,
        createdAt: first(a.createdAt, a.created_at),
        createdBy: first(a.createdByName, a.createdBy),
        expiresAt,
        activeSessions: first(a.activeSessions, a.sessions),
        raw: a,
      };
    }

    function effectivePermissions(admin) {
      if (admin.role === "superadmin") return ALL_PERMISSIONS;
      return admin.permissions || rolePermissions(admin.role) || [];
    }

    function isCustomized(admin) {
      if (admin.role === "superadmin" || !admin.permissions) return false;
      const defaults = rolePermissions(admin.role) || [];
      return defaults.length !== admin.permissions.length || defaults.some((p) => !admin.permissions.includes(p));
    }

    function normalizeAudit(e) {
      return {
        id: first(e.id),
        timestamp: first(e.timestamp, e.createdAt, e.created_at),
        actorName: first(e.actorName, e.adminName, e.actor && e.actor.name, e.username, "Sistema"),
        actorUsername: first(e.actorUsername, e.adminUsername, e.actor && e.actor.username) ?? "",
        companyName: first(e.companyName, e.company && e.company.name) ?? "",
        action: first(e.action, e.event) ?? "",
        targetName: first(e.targetName, e.target && e.target.name, e.target) ?? "",
        details: first(e.details, e.message, e.summary) ?? "",
        ip: first(e.ip, e.ipAddress) ?? "",
      };
    }

    function actionLabel(action) {
      return AUDIT_ACTIONS[action] || action || "—";
    }

    function actionTone(action) {
      if (/delete|suspend|failed|revoke/.test(action)) return "fail";
      if (/create|reactivate|approve|assign$/.test(action)) return "ok";
      if (/door\.open|reset_password|unassign/.test(action)) return "warn";
      return "off";
    }

    function auditListHtml(items, { empty = "Sem atividade registada.", showCompany = false } = {}) {
      if (!items.length) return emptyHtml(empty);
      return `<ul class="adm-timeline">${items.map((e) => `
        <li class="adm-timeline__item adm-timeline__item--${actionTone(e.action)}">
          <div class="adm-timeline__main">
            <strong>${esc(actionLabel(e.action))}</strong>${e.targetName ? ` <span>· ${esc(e.targetName)}</span>` : ""}
            <small>${esc(e.actorName)}${showCompany && e.companyName ? ` · ${esc(e.companyName)}` : ""}${e.details ? ` · ${esc(e.details)}` : ""}</small>
          </div>
          <time>${esc(fmtRelative(e.timestamp))}</time>
        </li>`).join("")}</ul>`;
    }

    // Mostra uma palavra-passe temporária uma única vez
    function showSecret({ title, message, username, password }) {
      const card = openDialog(`
        <div class="adm-dialog__title">${esc(title)}</div>
        <div class="adm-dialog__text">${esc(message)}</div>
        <dl class="adm-dialog__details"><dt>Utilizador</dt><dd class="adm-mono">${esc(username)}</dd></dl>
        <div class="adm-secret adm-secret--big"><code class="adm-mono" data-slot="secret">${esc(password)}</code></div>
        <p class="adm-hint">Só é mostrada agora. No primeiro início de sessão a pessoa tem de definir uma palavra-passe própria.</p>
        <div class="adm-dialog__actions">
          <button type="button" class="adm-btn adm-btn--ghost" data-copy>${ICON.copy}Copiar</button>
          <button type="button" class="adm-btn adm-btn--primary" data-close-secret>Já anotei</button>
        </div>`);
      card.querySelector("[data-copy]").addEventListener("click", async (e) => {
        const btn = e.currentTarget;
        try {
          await navigator.clipboard.writeText(password);
          btn.textContent = "Copiado";
        } catch (_) {
          const range = document.createRange();
          range.selectNodeContents(card.querySelector('[data-slot="secret"]'));
          const sel = window.getSelection();
          sel.removeAllRanges();
          sel.addRange(range);
          btn.textContent = "Selecionado — copie manualmente";
        }
      });
      return new Promise((resolve) => {
        card.querySelector("[data-close-secret]").addEventListener("click", () => { closeDialog(); resolve(); });
      });
    }

    // ============================================================
    // CONTEXTO DE EMPRESA (seletor na barra superior)
    // ============================================================

    let scopeButton = null;
    let scopeCompany = null; // { id, name, color } ou null = todas
    let scopeAvailable = false;

    function renderScopeButton() {
      if (!scopeButton) return;
      const admin = me();
      if (!isSuper()) {
        // Conta de empresa: contexto fixo, só informativo
        scopeButton.hidden = !admin.companyId;
        scopeButton.disabled = true;
        scopeButton.innerHTML = admin.companyId
          ? `<i style="--c:${esc(safeColor(admin.companyColor, admin.companyName))}"></i><span>${esc(admin.companyName || admin.companyId)}</span>`
          : "";
        return;
      }
      scopeButton.hidden = !scopeAvailable;
      scopeButton.disabled = false;
      scopeButton.classList.toggle("is-scoped", Boolean(scopeCompany));
      scopeButton.innerHTML = scopeCompany
        ? `<i style="--c:${esc(scopeCompany.color)}"></i><span>${esc(scopeCompany.name)}</span>${ICON.chevron}`
        : `${ICON.globe}<span>Todas</span>${ICON.chevron}`;
      scopeButton.title = "Mudar o contexto de empresa";
    }

    function setCompanyScope(company, { reload = true } = {}) {
      scopeCompany = company ? { id: String(company.id), name: company.name, color: safeColor(company.color, company.name) } : null;
      AdminApi.setScope({ companyId: scopeCompany ? scopeCompany.id : null });
      invalidateRefData();
      renderScopeButton();
      if (reload) kit.reload();
    }

    function currentScope() {
      return scopeCompany;
    }

    async function openScopePicker() {
      if (!isSuper()) return;
      const card = openDialog(`
        <div class="adm-dialog__title">Contexto de empresa</div>
        <div class="adm-dialog__text">Todas as vistas (salas, utilizadores, cartões, histórico…) passam a mostrar só os dados da empresa escolhida.</div>
        <div data-slot="list">${loadingHtml()}</div>
        <div class="adm-dialog__actions"><button type="button" class="adm-btn adm-btn--ghost" data-dialog-cancel>Fechar</button></div>`);
      card.querySelector("[data-dialog-cancel]").addEventListener("click", closeDialog);
      const slot = card.querySelector('[data-slot="list"]');
      let companies;
      try {
        companies = toPage(await AdminApi.listCompanies({ pageSize: 200 }), "companies").items.map(normalizeCompany);
      } catch (error) {
        showError(slot, error, () => { closeDialog(); openScopePicker(); });
        return;
      }
      const current = scopeCompany ? scopeCompany.id : "";
      slot.innerHTML = `<ul class="adm-list adm-list--pick adm-scope-list">
        <li><button type="button" class="adm-pick ${current === "" ? "is-active" : ""}" data-pick="">
          <span class="adm-pick__row">${`<span class="adm-avatar adm-avatar--globe">${ICON.globe}</span>`}<span><strong>Todas as empresas</strong><small>Visão da plataforma, inclui áreas comuns</small></span></span>
        </button></li>
        ${companies.map((c, i) => `
          <li><button type="button" class="adm-pick ${String(c.id) === current ? "is-active" : ""}" data-pick="${i}">
            <span class="adm-pick__row">${avatar(c.name, c.color)}<span><strong>${esc(c.name)}</strong><small>${c.roomCount} sala(s) · ${c.userCount} utilizador(es)</small></span></span>
            ${c.status !== "active" ? tonePill(COMPANY_STATUS, c.status) : ""}
          </button></li>`).join("")}
      </ul>`;
      slot.addEventListener("click", (event) => {
        const btn = event.target.closest("[data-pick]");
        if (!btn) return;
        closeDialog();
        setCompanyScope(btn.dataset.pick === "" ? null : companies[Number(btn.dataset.pick)]);
      });
    }

    function mountScope(button) {
      scopeButton = button;
      button.addEventListener("click", openScopePicker);
      renderScopeButton();
    }

    // Chamado depois do login: decide se o seletor aparece e repõe o contexto
    async function onSessionStart() {
      const admin = me();
      scopeCompany = null;
      scopeAvailable = false;
      if (!isSuper() && admin.companyId) {
        // O servidor também filtra pela sessão; o parâmetro só torna o contexto explícito
        AdminApi.setScope({ companyId: admin.companyId });
      } else {
        AdminApi.setScope(null);
      }
      renderScopeButton();
      if (isSuper()) {
        try {
          await AdminApi.listCompanies({ pageSize: 1 }, { retries: 0 });
          scopeAvailable = true;
        } catch (_) {
          scopeAvailable = false; // backend sem multi-empresa: o seletor fica escondido
        }
        renderScopeButton();
      }
    }

    function onSessionEnd() {
      scopeCompany = null;
      scopeAvailable = false;
      AdminApi.setScope(null);
      renderScopeButton();
    }

    // ============================================================
    // VISTA: EMPRESAS
    // ============================================================

    async function renderCompanies(root, ctx) {
      const state = { q: "", status: "" };
      root.innerHTML = `
        <p class="adm-subtitle">Cada empresa ocupa uma ou mais salas e tem a sua própria equipa de administração, utilizadores e cartões.</p>
        <div class="adm-toolbar">
          <input type="search" class="adm-input adm-toolbar__grow" placeholder="Pesquisar por nome, NIF ou email…" data-field="q" maxlength="80">
          <select class="adm-input" data-field="status">
            <option value="">Todas</option>
            <option value="active">Ativas</option>
            <option value="suspended">Suspensas</option>
          </select>
          <button type="button" class="adm-btn adm-btn--primary" data-action="new">${ICON.plus}Nova empresa</button>
        </div>
        <div class="adm-stats adm-stats--3" data-slot="stats"></div>
        <div data-slot="list">${loadingHtml()}</div>`;

      const statsSlot = root.querySelector('[data-slot="stats"]');
      const listSlot = root.querySelector('[data-slot="list"]');
      let companies = [];

      async function load() {
        let data;
        let rooms = null;
        try {
          [data, rooms] = await Promise.all([
            AdminApi.listCompanies({ q: state.q, status: state.status, pageSize: 200 }, { signal: ctx.signal }),
            allRooms(ctx.signal).catch(() => null),
          ]);
        } catch (error) {
          if (!ctx.signal.aborted) {
            statsSlot.innerHTML = "";
            showError(listSlot, error, load);
          }
          return;
        }
        if (ctx.signal.aborted) return;
        companies = toPage(data, "companies").items.map(normalizeCompany);

        const commonRooms = rooms ? rooms.filter((r) => !r.companyId) : [];
        const stat = (label, value, icon, extra = "") => `
          <div class="adm-stat ${extra}"><div class="adm-stat__head"><span>${esc(label)}</span>${ICON[icon]}</div>
          <div class="adm-stat__value">${value === null ? "—" : esc(value)}</div></div>`;
        statsSlot.innerHTML =
          stat("Empresas ativas", companies.filter((c) => c.status === "active").length, "building") +
          stat("Salas atribuídas", rooms ? rooms.length - commonRooms.length : null, "door") +
          stat("Áreas comuns", rooms ? commonRooms.length : null, "globe");

        if (!companies.length) {
          listSlot.innerHTML = emptyHtml(state.q || state.status ? "Nenhuma empresa corresponde à pesquisa." : "Ainda não existem empresas. Crie a primeira com «Nova empresa».");
          return;
        }

        listSlot.innerHTML = `<div class="adm-companies">
          ${companies.map((c, i) => `
            <article class="adm-company ${c.status !== "active" ? "is-suspended" : ""}" style="--c:${esc(c.color)}">
              <div class="adm-company__head" data-open="${i}" role="button" tabindex="0">
                ${avatar(c.name, c.color, "lg")}
                <div class="adm-company__title"><h3>${esc(c.name)}</h3><small>${esc([c.nif && `NIF ${c.nif}`, c.email].filter(Boolean).join(" · ") || c.id)}</small></div>
                ${tonePill(COMPANY_STATUS, c.status)}
              </div>
              <div class="adm-company__stats">
                <div><strong>${c.roomCount}</strong><span>Salas</span></div>
                <div><strong>${c.devicesOnline}<em>/${c.deviceCount}</em></strong><span>Online</span></div>
                <div><strong>${c.userCount}</strong><span>Utilizadores</span></div>
                <div><strong>${c.adminCount}</strong><span>Admins</span></div>
              </div>
              <div class="adm-company__actions">
                <button type="button" class="adm-btn adm-btn--ghost adm-btn--sm" data-scope="${i}" ${c.status !== "active" ? "disabled" : ""}>${ICON.swap}Gerir como empresa</button>
                <button type="button" class="adm-btn adm-btn--ghost adm-btn--sm" data-open="${i}">Detalhes</button>
              </div>
            </article>`).join("")}
          ${rooms ? `
            <article class="adm-company adm-company--common">
              <div class="adm-company__head">
                <span class="adm-avatar adm-avatar--lg adm-avatar--globe">${ICON.globe}</span>
                <div class="adm-company__title"><h3>Áreas comuns</h3><small>Salas sem empresa, geridas pela plataforma</small></div>
              </div>
              <p class="adm-hint">${commonRooms.length ? esc(commonRooms.map((r) => r.name).join(", ")) : "Todas as salas estão atribuídas a empresas."}</p>
              <div class="adm-company__actions">
                <button type="button" class="adm-btn adm-btn--ghost adm-btn--sm" data-common>${ICON.door}Ver salas</button>
              </div>
            </article>` : ""}
        </div>`;
      }

      listSlot.addEventListener("click", (event) => {
        const open = event.target.closest("[data-open]");
        if (open) return go("companyDetail", { company: companies[Number(open.dataset.open)] });
        const scope = event.target.closest("[data-scope]");
        if (scope && !scope.disabled) {
          setCompanyScope(companies[Number(scope.dataset.scope)], { reload: false });
          toast(`Contexto: ${companies[Number(scope.dataset.scope)].name}`, "ok");
          return go("dashboard");
        }
        if (event.target.closest("[data-common]")) {
          setCompanyScope(null, { reload: false });
          go("rooms");
        }
      });

      const reload = debounce(() => load(), 300);
      root.querySelector('[data-field="q"]').addEventListener("input", (e) => { state.q = e.target.value.trim(); reload(); });
      root.querySelector('[data-field="status"]').addEventListener("change", (e) => { state.status = e.target.value; load(); });
      root.querySelector('[data-action="new"]').addEventListener("click", () => companyDialog(null, (created) => go("companyDetail", { company: created })));

      await load();
    }

    // Criar / editar empresa
    function companyDialog(company, onDone) {
      const color = company ? company.color : PALETTE[Math.floor(Math.random() * PALETTE.length)];
      const form = formDialog({
        title: company ? "Editar empresa" : "Nova empresa",
        submitLabel: company ? "Guardar" : "Criar empresa",
        body: `
          <label class="adm-field"><span>Nome da empresa</span><input class="adm-input" name="name" maxlength="100" value="${esc(company ? company.name : "")}" required></label>
          <label class="adm-field"><span>Identificador</span><input class="adm-input adm-mono" name="id" maxlength="40" value="${esc(company ? company.id : "")}" ${company ? "disabled" : ""} placeholder="gerado a partir do nome" autocapitalize="off" spellcheck="false"></label>
          <div class="adm-form__row">
            <label class="adm-field"><span>NIF (opcional)</span><input class="adm-input" name="nif" inputmode="numeric" maxlength="15" value="${esc(company ? company.nif : "")}"></label>
            <label class="adm-field"><span>Telefone (opcional)</span><input class="adm-input" name="phone" type="tel" maxlength="30" value="${esc(company ? company.phone : "")}"></label>
          </div>
          <label class="adm-field"><span>Email de contacto (opcional)</span><input class="adm-input" name="email" type="email" maxlength="120" value="${esc(company ? company.email : "")}"></label>
          <div class="adm-field"><span>Cor de identificação</span>
            <div class="adm-swatches">${PALETTE.map((c) => `<label class="adm-swatch" style="--c:${c}"><input type="radio" name="color" value="${c}" ${c === color ? "checked" : ""}><span></span></label>`).join("")}</div>
          </div>`,
        onSubmit: async (f) => {
          const name = f.name.value.trim();
          const id = (f.id.value.trim() || slugify(name)).toLowerCase();
          const nif = f.nif.value.replace(/\s+/g, "");
          const email = f.email.value.trim();
          if (name.length < 2) throw new AdminApi.ApiError("Indique o nome da empresa.", { status: 422 });
          if (!company && !/^[a-z0-9][a-z0-9-]{1,39}$/.test(id)) throw new AdminApi.ApiError("Identificador inválido (minúsculas, números e «-»).", { status: 422 });
          if (nif && !/^\d{5,15}$/.test(nif)) throw new AdminApi.ApiError("NIF inválido (só números).", { status: 422 });
          if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AdminApi.ApiError("Email inválido.", { status: 422 });
          const payload = { name, nif, email, phone: f.phone.value.trim(), color: f.color.value };
          let result;
          if (company) {
            result = await AdminApi.updateCompany(company.id, payload);
            toast("Empresa atualizada.", "ok");
          } else {
            result = await AdminApi.createCompany({ id, ...payload });
            toast("Empresa criada.", "ok");
          }
          const saved = result && (result.company || result.id) ? normalizeCompany(result.company || result) : { ...(company || {}), id, ...payload };
          if (scopeCompany && company && String(scopeCompany.id) === String(company.id)) setCompanyScope(saved, { reload: false });
          if (onDone) onDone(saved);
          return true;
        },
      });
      if (!company) {
        let touched = false;
        form.id.addEventListener("input", () => { touched = true; });
        form.name.addEventListener("input", () => { if (!touched) form.id.value = slugify(form.name.value); });
      }
    }

    // ============================================================
    // VISTA: DETALHE DA EMPRESA
    // ============================================================

    async function renderCompanyDetail(root, ctx) {
      let company = ctx.params.company;
      root.innerHTML = `
        <button type="button" class="adm-link-back" data-action="back">${ICON.back}Empresas</button>
        <div data-slot="head">${loadingHtml()}</div>
        <div class="adm-stats" data-slot="stats"></div>
        <div class="adm-grid-2">
          <section class="adm-panel">
            <div class="adm-panel__head"><h2>Salas e portas</h2>
              <div class="adm-list__right">
                <button type="button" class="adm-btn adm-btn--ghost adm-btn--sm" data-action="assign">${ICON.link}Atribuir sala</button>
              </div>
            </div>
            <div data-slot="rooms">${loadingHtml()}</div>
          </section>
          <section class="adm-panel">
            <div class="adm-panel__head"><h2>Administradores</h2>
              <button type="button" class="adm-btn adm-btn--ghost adm-btn--sm" data-action="add-admin">${ICON.plus}Adicionar</button>
            </div>
            <div data-slot="admins">${loadingHtml()}</div>
          </section>
        </div>
        <section class="adm-panel">
          <div class="adm-panel__head"><h2>Política de acesso</h2><span class="adm-chip">Aplica-se a todas as salas da empresa</span></div>
          <div data-slot="policy"></div>
        </section>
        <section class="adm-panel">
          <div class="adm-panel__head"><h2>Atividade recente</h2>
            <button type="button" class="adm-btn adm-btn--ghost adm-btn--sm" data-action="audit">${ICON.audit}Ver auditoria</button>
          </div>
          <div data-slot="audit">${loadingHtml()}</div>
        </section>`;

      const $ = (s) => root.querySelector(`[data-slot="${s}"]`);
      let rooms = [];
      let devices = [];
      let companyRooms = [];

      root.querySelector('[data-action="back"]').addEventListener("click", () => go("companies"));
      root.querySelector('[data-action="add-admin"]').addEventListener("click", () => go("adminForm", { companyId: company.id, from: { view: "companyDetail", params: { company } } }));
      root.querySelector('[data-action="audit"]').addEventListener("click", () => go("audit", { companyId: company.id }));
      root.querySelector('[data-action="assign"]').addEventListener("click", () => assignRoomDialog());

      function renderHead() {
        kit.setTitle(company.name);
        $("head").innerHTML = `
          <section class="adm-panel adm-profile" style="--c:${esc(company.color)}">
            ${avatar(company.name, company.color, "xl")}
            <div class="adm-profile__main">
              <h2>${esc(company.name)} ${tonePill(COMPANY_STATUS, company.status)}</h2>
              <small class="adm-mono">${esc(company.id)}</small>
              <div class="adm-profile__meta">
                ${company.nif ? `<span>NIF ${esc(company.nif)}</span>` : ""}
                ${company.email ? `<span>${esc(company.email)}</span>` : ""}
                ${company.phone ? `<span>${esc(company.phone)}</span>` : ""}
                ${company.createdAt ? `<span>Desde ${esc(fmtDate(company.createdAt))}</span>` : ""}
              </div>
            </div>
            <div class="adm-profile__actions">
              <button type="button" class="adm-btn adm-btn--primary adm-btn--sm" data-act="scope" ${company.status !== "active" ? "disabled" : ""}>${ICON.swap}Gerir como empresa</button>
              <button type="button" class="adm-btn adm-btn--ghost adm-btn--sm" data-act="edit">${ICON.edit}Editar</button>
              <button type="button" class="adm-btn adm-btn--ghost adm-btn--sm" data-act="status">${company.status === "active" ? `${ICON.pause}Suspender` : `${ICON.power}Reativar`}</button>
              <button type="button" class="adm-btn adm-btn--danger adm-btn--sm" data-act="delete">${ICON.trash}Eliminar</button>
            </div>
          </section>`;
      }

      function renderStats() {
        const inCompany = devices.filter((d) => companyRooms.some((r) => String(r.id) === String(d.roomId)));
        const online = inCompany.filter((d) => d.online && d.active && d.approvalStatus === "approved").length;
        const stat = (label, value, icon, tone = "") => `
          <div class="adm-stat ${tone}"><div class="adm-stat__head"><span>${esc(label)}</span>${ICON[icon]}</div>
          <div class="adm-stat__value">${value === null || value === undefined ? "—" : esc(value)}</div></div>`;
        $("stats").innerHTML =
          stat("Salas / portas", companyRooms.length, "door") +
          stat("Dispositivos online", `${online}/${inCompany.length}`, "iot", inCompany.length && online < inCompany.length ? "adm-stat--warn" : "") +
          stat("Utilizadores", company.userCount, "users") +
          stat("Acessos negados hoje", company.deniedToday ?? null, "denied", "adm-stat--danger");
      }

      function renderRooms() {
        if (!companyRooms.length) {
          $("rooms").innerHTML = emptyHtml("Sem salas atribuídas. Use «Atribuir sala» para dar à empresa o controlo de uma porta.");
          return;
        }
        $("rooms").innerHTML = `<ul class="adm-list">${companyRooms.map((r, i) => {
          const inRoom = devices.filter((d) => String(d.roomId) === String(r.id));
          const online = inRoom.filter((d) => d.online && d.active).length;
          return `
            <li class="adm-list__item">
              <div><span class="adm-td-main">${esc(r.name)}</span><small class="adm-mono">${esc(r.id)}</small></div>
              <div class="adm-list__right">
                ${inRoom.length ? statusPill(online > 0, `${online}/${inRoom.length} online`, "Offline") : `<span class="adm-chip">Sem dispositivo</span>`}
                <button type="button" class="adm-btn adm-btn--ghost adm-btn--sm adm-btn--icon" data-unassign="${i}" title="Passar para área comum" aria-label="Retirar sala da empresa">${ICON.unlink}</button>
              </div>
            </li>`;
        }).join("")}</ul>`;
      }

      async function loadAdmins() {
        try {
          const list = toPage(await AdminApi.listAdmins({ companyId: company.id, pageSize: 50 }, { signal: ctx.signal }), "admins").items.map(normalizeAdmin);
          if (ctx.signal.aborted) return;
          $("admins").innerHTML = list.length ? `<ul class="adm-list">${list.map((a, i) => `
            <li class="adm-list__item adm-list__item--click" data-admin="${i}">
              <div class="adm-person">${avatar(a.name, company.color, "sm")}<div><span class="adm-td-main">${esc(a.name)}</span><small>@${esc(a.username)}</small></div></div>
              <div class="adm-list__right">${rolePill(a.role)}${a.status !== "active" ? tonePill(ADMIN_STATUS, a.status) : ""}</div>
            </li>`).join("")}</ul>` : emptyHtml("Ainda sem administradores. Adicione o responsável da empresa.");
          $("admins").onclick = (e) => {
            const row = e.target.closest("[data-admin]");
            if (row) go("adminDetail", { admin: list[Number(row.dataset.admin)] });
          };
        } catch (error) {
          if (!ctx.signal.aborted) showError($("admins"), error, loadAdmins);
        }
      }

      async function loadAudit() {
        try {
          const list = toPage(await AdminApi.listAudit({ companyId: company.id, page: 1, pageSize: 6 }, { signal: ctx.signal }), "events").items.map(normalizeAudit);
          if (!ctx.signal.aborted) $("audit").innerHTML = auditListHtml(list);
        } catch (error) {
          if (!ctx.signal.aborted) showError($("audit"), error, loadAudit);
        }
      }

      function renderPolicy() {
        const s = company.settings;
        $("policy").innerHTML = `
          <form class="adm-form" data-form="policy">
            <div class="adm-form__row adm-form__row--3">
              <label class="adm-field"><span>Abertura</span><input class="adm-input" type="time" name="openFrom" value="${esc(s.openFrom)}"></label>
              <label class="adm-field"><span>Fecho</span><input class="adm-input" type="time" name="openTo" value="${esc(s.openTo)}"></label>
              <label class="adm-field"><span>Máx. administradores</span><input class="adm-input" type="number" name="maxAdmins" min="1" max="50" value="${esc(s.maxAdmins)}"></label>
            </div>
            <div class="adm-field"><span>Dias de funcionamento</span>
              <div class="adm-days">${DAYS.map((d, i) => `<label class="adm-day"><input type="checkbox" name="days" value="${i + 1}" ${s.days.includes(i + 1) ? "checked" : ""}><span>${d}</span></label>`).join("")}</div>
            </div>
            <label class="adm-switch"><span><strong>Negar acessos fora do horário</strong><small>Cartões com horário próprio na permissão continuam a usar esse horário</small></span><input type="checkbox" name="enforceHours" ${s.enforceHours ? "checked" : ""}></label>
            <label class="adm-switch"><span><strong>Delegação de administração</strong><small>Os administradores da empresa podem criar e gerir outros administradores da mesma empresa</small></span><input type="checkbox" name="allowDelegation" ${s.allowDelegation ? "checked" : ""}></label>
            <label class="adm-field"><span>Alertas de acesso negado (email, opcional)</span><input class="adm-input" type="email" name="alertEmail" maxlength="120" value="${esc(s.alertEmail)}" placeholder="seguranca@empresa.cv"></label>
            <div class="adm-form__actions"><button type="submit" class="adm-btn adm-btn--primary">Guardar política</button></div>
          </form>`;
        const form = $("policy").querySelector("form");
        form.addEventListener("submit", (event) => {
          event.preventDefault();
          const days = [...form.querySelectorAll('[name="days"]:checked')].map((i) => Number(i.value));
          if (!days.length) return toast("Escolha pelo menos um dia de funcionamento.", "error");
          if (form.openFrom.value === form.openTo.value) return toast("A abertura e o fecho não podem ser iguais.", "error");
          const settings = {
            openFrom: form.openFrom.value,
            openTo: form.openTo.value,
            days,
            enforceHours: form.enforceHours.checked,
            allowDelegation: form.allowDelegation.checked,
            maxAdmins: Math.max(1, Math.min(50, Number(form.maxAdmins.value) || 5)),
            alertEmail: form.alertEmail.value.trim(),
          };
          withBusy(form.querySelector('[type="submit"]'), "A guardar…", async () => {
            try {
              await AdminApi.updateCompany(company.id, { settings });
              company.settings = settings;
              toast("Política de acesso guardada.", "ok");
            } catch (error) {
              toast(errorText(error), "error");
            }
          });
        });
      }

      function assignRoomDialog() {
        const candidates = rooms.filter((r) => String(r.companyId || "") !== String(company.id));
        if (!candidates.length) return toast("Não existem outras salas. Crie-as em «Salas e portas».", "error");
        const card = openDialog(`
          <div class="adm-dialog__title">Atribuir sala a ${esc(company.name)}</div>
          <div class="adm-dialog__text">A empresa passa a controlar a porta: os seus administradores registam cartões e definem permissões nesta sala.</div>
          <ul class="adm-list adm-list--pick">${candidates.map((r, i) => `
            <li><button type="button" class="adm-pick" data-pick="${i}">
              <span><strong>${esc(r.name)}</strong><small>${r.companyId ? `Atualmente: ${esc(r.companyName || r.companyId)}` : "Área comum"}</small></span>
              ${r.companyId ? `<span class="adm-pill adm-pill--warn">Mudar de empresa</span>` : `<span class="adm-chip">Livre</span>`}
            </button></li>`).join("")}</ul>
          <div class="adm-dialog__actions"><button type="button" class="adm-btn adm-btn--ghost" data-dialog-cancel>Cancelar</button></div>`);
        card.querySelector("[data-dialog-cancel]").addEventListener("click", closeDialog);
        card.addEventListener("click", async (event) => {
          const btn = event.target.closest("[data-pick]");
          if (!btn || btn.disabled) return;
          const room = candidates[Number(btn.dataset.pick)];
          if (room.companyId) {
            closeDialog();
            const ok = await confirmDialog({
              title: "Mudar sala de empresa",
              message: "As permissões dos utilizadores da empresa anterior nesta sala são removidas e os seus cartões deixam de abrir esta porta.",
              details: [["Sala", room.name], ["De", room.companyName || room.companyId], ["Para", company.name]],
              confirmLabel: "Mudar",
              danger: true,
            });
            if (!ok) return;
          } else {
            btn.disabled = true;
          }
          try {
            await AdminApi.updateRoom(room.id, { companyId: company.id });
            closeDialog();
            toast(`${room.name} atribuída a ${company.name}.`, "ok");
            invalidateRefData();
            load();
          } catch (error) {
            btn.disabled = false;
            toast(errorText(error), "error");
          }
        });
      }

      $("rooms").addEventListener("click", async (event) => {
        const btn = event.target.closest("[data-unassign]");
        if (!btn) return;
        const room = companyRooms[Number(btn.dataset.unassign)];
        const ok = await confirmDialog({
          title: "Passar para área comum",
          message: "A sala deixa de pertencer à empresa. As permissões dos utilizadores da empresa nesta sala são removidas.",
          details: [["Sala", room.name], ["Empresa", company.name]],
          confirmLabel: "Retirar",
          danger: true,
        });
        if (!ok) return;
        await withBusy(btn, "…", async () => {
          try {
            await AdminApi.updateRoom(room.id, { companyId: null });
            toast(`${room.name} passou para área comum.`, "ok");
            invalidateRefData();
            load();
          } catch (error) {
            toast(errorText(error), "error");
          }
        });
      });

      $("head").addEventListener("click", async (event) => {
        const btn = event.target.closest("[data-act]");
        if (!btn || btn.disabled) return;
        const act = btn.dataset.act;
        if (act === "scope") {
          setCompanyScope(company, { reload: false });
          toast(`Contexto: ${company.name}`, "ok");
          return go("dashboard");
        }
        if (act === "edit") return companyDialog(company, (saved) => { company = { ...company, ...saved, settings: company.settings }; renderHead(); });
        if (act === "status") {
          const suspend = company.status === "active";
          const ok = await confirmDialog({
            title: suspend ? "Suspender empresa" : "Reativar empresa",
            message: suspend
              ? "Os administradores da empresa deixam de conseguir iniciar sessão e os cartões dos seus utilizadores deixam de abrir as portas até reativar."
              : "Os administradores e os cartões da empresa voltam a funcionar.",
            details: [["Empresa", company.name], ["Salas", String(companyRooms.length)], ["Utilizadores", String(company.userCount)]],
            confirmLabel: suspend ? "Suspender" : "Reativar",
            danger: suspend,
          });
          if (!ok) return;
          return withBusy(btn, "…", async () => {
            try {
              await AdminApi.updateCompany(company.id, { status: suspend ? "suspended" : "active" });
              company.status = suspend ? "suspended" : "active";
              toast(suspend ? "Empresa suspensa." : "Empresa reativada.", "ok");
              if (suspend && scopeCompany && String(scopeCompany.id) === String(company.id)) setCompanyScope(null, { reload: false });
              renderHead();
            } catch (error) {
              toast(errorText(error), "error");
            }
          });
        }
        if (act === "delete") {
          const ok = await confirmDialog({
            title: "Eliminar empresa",
            message: "Só é possível eliminar uma empresa sem salas, utilizadores nem administradores. Retire primeiro as salas e elimine ou mova as contas. Não pode ser anulado.",
            details: [["Empresa", company.name], ["Salas", String(companyRooms.length)], ["Utilizadores", String(company.userCount)]],
            confirmLabel: "Eliminar",
            danger: true,
          });
          if (!ok) return;
          return withBusy(btn, "A eliminar…", async () => {
            try {
              await AdminApi.deleteCompany(company.id);
              toast("Empresa eliminada.", "ok");
              if (scopeCompany && String(scopeCompany.id) === String(company.id)) setCompanyScope(null, { reload: false });
              go("companies");
            } catch (error) {
              toast(errorText(error), "error");
            }
          });
        }
      });

      async function load() {
        let detail;
        try {
          [detail, rooms, devices] = await Promise.all([
            AdminApi.getCompany(company.id, { signal: ctx.signal }),
            allRooms(ctx.signal),
            allDevices(ctx.signal).catch(() => []),
          ]);
        } catch (error) {
          if (!ctx.signal.aborted) showError($("head"), error, load);
          return;
        }
        if (ctx.signal.aborted) return;
        company = normalizeCompany((detail && detail.company) || detail || company.raw || company);
        companyRooms = rooms.filter((r) => String(r.companyId || "") === String(company.id));
        renderHead();
        renderStats();
        renderRooms();
        renderPolicy();
      }

      await load();
      loadAdmins();
      loadAudit();
    }

    // ============================================================
    // VISTA: ADMINISTRADORES (equipas por empresa)
    //   Para cada empresa: cartões dos administradores e os funcionários
    //   (utilizadores com cartão) registados nela.
    // ============================================================

    const STAFF_PREVIEW = 8;

    async function renderAdmins(root, ctx) {
      const state = { q: "", role: "", status: "", companyId: ctx.params.companyId || "" };
      const showCompanyFilter = isSuper() && !scopeCompany;
      const canSeeStaff = can("users.manage");
      const expanded = new Set(); // empresas com a lista completa de funcionários aberta

      root.innerHTML = `
        <div class="adm-summary" data-slot="stats"></div>
        <div class="adm-toolbar">
          <input type="search" class="adm-input adm-toolbar__grow" placeholder="Pesquisar administrador ou funcionário…" data-field="q" maxlength="80">
          <select class="adm-input" data-field="role">
            <option value="">Todos os papéis</option>
            ${ROLE_ORDER.filter((r) => isSuper() || r !== "superadmin").map((r) => `<option value="${r}">${esc(ROLES[r].label)}</option>`).join("")}
          </select>
          <select class="adm-input" data-field="status">
            <option value="">Todos os estados</option>
            ${Object.entries(ADMIN_STATUS).map(([k, [label]]) => `<option value="${k}">${esc(label)}</option>`).join("")}
          </select>
          ${showCompanyFilter ? `<select class="adm-input" data-field="companyId"><option value="">Todas as empresas</option></select>` : ""}
          <button type="button" class="adm-btn adm-btn--primary" data-action="new">${ICON.plus}Novo administrador</button>
        </div>
        <div data-slot="groups">${loadingHtml()}</div>`;

      const statsSlot = root.querySelector('[data-slot="stats"]');
      const slot = root.querySelector('[data-slot="groups"]');
      let admins = [];
      let users = [];
      let companies = [];
      let groups = [];

      async function load() {
        slot.innerHTML = loadingHtml();
        let adminData;
        let userData = null;
        let companyData = null;
        try {
          [adminData, userData, companyData] = await Promise.all([
            AdminApi.listAdmins({ pageSize: 500 }, { signal: ctx.signal }),
            canSeeStaff ? AdminApi.listUsers({ pageSize: 500 }, { signal: ctx.signal }).catch((e) => (isAbort(e) ? Promise.reject(e) : null)) : null,
            AdminApi.listCompanies({ pageSize: 200 }, { signal: ctx.signal, retries: 0 }).catch((e) => (isAbort(e) ? Promise.reject(e) : null)),
          ]);
        } catch (error) {
          if (!ctx.signal.aborted) { statsSlot.innerHTML = ""; showError(slot, error, load); }
          return;
        }
        if (ctx.signal.aborted) return;

        admins = toPage(adminData, "admins").items.map(normalizeAdmin);
        users = userData ? toPage(userData, "users").items.map(kit.normalizeUser) : [];
        companies = companyData ? toPage(companyData, "companies").items.map(normalizeCompany) : [];
        if (!isSuper()) {
          const mine = me();
          companies = companies.filter((c) => String(c.id) === String(mine.companyId));
          if (!companies.length && mine.companyId) companies = [normalizeCompany({ id: mine.companyId, name: mine.companyName, color: mine.companyColor })];
        } else if (scopeCompany) {
          companies = companies.filter((c) => String(c.id) === String(scopeCompany.id));
        }

        if (showCompanyFilter) {
          const select = root.querySelector('[data-field="companyId"]');
          select.innerHTML = `<option value="">Todas as empresas</option><option value="platform">Plataforma</option>${companies.map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join("")}`;
          select.value = state.companyId;
        }

        buildGroups();
        renderStats();
        renderGroups();
      }

      // Agrupa administradores e funcionários por empresa
      function buildGroups() {
        const byId = new Map();
        const ensure = (id, meta) => {
          const key = id ? String(id) : "";
          if (!byId.has(key)) byId.set(key, { id: key, admins: [], staff: [], ...meta });
          return byId.get(key);
        };
        if (isSuper() && !scopeCompany) ensure("", { name: "Plataforma", platform: true, color: "" });
        companies.forEach((c) => ensure(c.id, { name: c.name, color: c.color, company: c }));
        admins.forEach((a) => {
          if (!a.companyId && !isSuper()) return;
          const g = byId.get(a.companyId ? String(a.companyId) : "") || ensure(a.companyId, { name: a.companyName || a.companyId, color: a.companyColor, company: null });
          g.admins.push(a);
        });
        users.forEach((u) => {
          const key = u.companyId ? String(u.companyId) : (isSuper() ? "" : String(me().companyId || ""));
          const g = byId.get(key) || ensure(key, { name: u.companyName || key || "Sem empresa", color: "", company: null });
          g.staff.push(u);
        });
        groups = [...byId.values()].sort((a, b) => (b.platform ? 1 : 0) - (a.platform ? 1 : 0) || a.name.localeCompare(b.name, "pt"));
      }

      function renderStats() {
        const count = (key) => admins.filter((a) => a.status === key).length;
        const chip = (label, value, icon, tone, filter) => `
          <button type="button" class="adm-summary__item adm-summary__item--${tone} ${state.status === filter && filter ? "is-active" : ""}" ${filter ? `data-status-filter="${filter}"` : "disabled"}>
            ${ICON[icon]}<strong>${esc(value)}</strong><span>${esc(label)}</span></button>`;
        statsSlot.innerHTML =
          chip("ativos", count("active"), "adminUser", "ok", "active") +
          chip("convites pendentes", count("invited"), "mail", "warn", "invited") +
          chip("suspensos", count("suspended"), "pause", "fail", "suspended") +
          (canSeeStaff ? chip("funcionários", users.filter((u) => u.active).length, "users", "off", "") : "");
      }

      const adminMatches = (a) =>
        (!state.role || a.role === state.role) &&
        (!state.status || a.status === state.status) &&
        (!state.q || [a.name, a.username, a.email].some((t) => String(t || "").toLowerCase().includes(state.q.toLowerCase())));
      const staffMatches = (u) =>
        !state.role && !state.status &&
        (!state.q || [u.name, u.contact, ...(u.rooms || [])].some((t) => String(t || "").toLowerCase().includes(state.q.toLowerCase())));

      function adminCard(a, gi, ai) {
        const self = String(a.id) === String(me().id);
        return `
          <article class="adm-admin-card ${a.status !== "active" ? `is-${a.status}` : ""}" data-admin="${gi}:${ai}" role="button" tabindex="0">
            <div class="adm-admin-card__top">
              ${avatar(a.name, a.companyColor || groups[gi].color, "")}
              <div class="adm-admin-card__name"><strong>${esc(a.name)}</strong><small>@${esc(a.username)}${self ? " · você" : ""}</small></div>
            </div>
            <div class="adm-admin-card__meta">${rolePill(a.role)}${a.status !== "active" ? tonePill(ADMIN_STATUS, a.status) : ""}${isCustomized(a) ? `<span class="adm-chip">Personalizado</span>` : ""}</div>
            <div class="adm-admin-card__foot">
              <span>${ICON.door}${a.role === "superadmin" ? "Toda a plataforma" : a.roomIds ? `${a.roomIds.length} sala(s)` : "Todas as salas"}</span>
              <span>${ICON.clock}${esc(a.lastLoginAt ? fmtRelative(a.lastLoginAt) : "Nunca entrou")}</span>
            </div>
          </article>`;
      }

      function staffCard(u, gi, ui, color) {
        return `
          <button type="button" class="adm-staff-card ${u.active ? "" : "is-inactive"}" data-user="${gi}:${ui}">
            ${avatar(u.name, color, "sm")}
            <span class="adm-staff-card__main"><strong>${esc(u.name)}</strong><small>${esc(u.rooms && u.rooms.length ? u.rooms.slice(0, 2).join(", ") + (u.rooms.length > 2 ? ` +${u.rooms.length - 2}` : "") : u.contact || "Sem salas")}</small></span>
            <span class="adm-staff-card__side">${u.active ? `<span title="Cartões">${ICON.card}${u.cardCount}</span>` : `<span class="adm-pill adm-pill--off">Inativo</span>`}</span>
          </button>`;
      }

      function renderGroups() {
        const filtering = Boolean(state.q || state.role || state.status);
        const visible = groups
          .map((g, gi) => ({ g, gi, admins: g.admins.filter(adminMatches), staff: g.staff.filter(staffMatches) }))
          .filter(({ g, admins: a, staff: s }) =>
            (!state.companyId || (state.companyId === "platform" ? g.platform : g.id === state.companyId)) &&
            (!filtering || a.length || s.length));

        if (!visible.length) {
          slot.innerHTML = emptyHtml(filtering ? "Nenhum administrador ou funcionário corresponde à pesquisa." : "Ainda não existem administradores.");
          return;
        }

        slot.innerHTML = visible.map(({ g, gi, admins: list, staff }) => {
          const color = g.platform ? "" : safeColor(g.color, g.name);
          const open = expanded.has(g.id) || filtering;
          const shownStaff = open ? staff : staff.slice(0, STAFF_PREVIEW);
          const suspended = g.company && g.company.status !== "active";
          const canAdd = !g.platform || isSuper();
          return `
            <section class="adm-team ${suspended ? "is-suspended" : ""}" ${color ? `style="--c:${esc(color)}"` : ""}>
              <header class="adm-team__head">
                ${g.platform ? `<span class="adm-avatar adm-avatar--lg adm-avatar--globe">${ICON.shield}</span>` : avatar(g.name, color, "lg")}
                <div class="adm-team__title">
                  <h2>${esc(g.name)} ${suspended ? tonePill(COMPANY_STATUS, g.company.status) : ""}</h2>
                  <small>${g.admins.length} administrador(es)${g.platform ? " da plataforma" : canSeeStaff ? ` · ${g.staff.length} funcionário(s)` : ""}</small>
                </div>
                <div class="adm-team__actions">
                  ${canAdd ? `<button type="button" class="adm-btn adm-btn--ghost adm-btn--sm" data-add="${gi}">${ICON.plus}Administrador</button>` : ""}
                  ${g.company && isSuper() ? `<button type="button" class="adm-btn adm-btn--ghost adm-btn--sm adm-btn--icon" data-company="${gi}" title="Detalhes da empresa" aria-label="Detalhes da empresa">${ICON.building}</button>` : ""}
                </div>
              </header>

              <h3 class="adm-team__label">${ICON.adminUser}Administradores</h3>
              ${list.length
                ? `<div class="adm-admin-cards">${list.map((a) => adminCard(a, gi, g.admins.indexOf(a))).join("")}</div>`
                : `<p class="adm-hint">${filtering ? "Nenhum administrador corresponde." : "Ainda sem administradores — adicione o responsável."}</p>`}

              ${!g.platform && canSeeStaff ? `
                <h3 class="adm-team__label">${ICON.users}Funcionários registados <span>${staff.length}</span>
                  ${can("register.cards") && !suspended ? `<button type="button" class="adm-btn adm-btn--ghost adm-btn--sm" data-register="${gi}">${ICON.rfid}Registar</button>` : ""}
                </h3>
                ${staff.length
                  ? `<div class="adm-staff">${shownStaff.map((u) => staffCard(u, gi, g.staff.indexOf(u), color)).join("")}</div>
                     ${!filtering && staff.length > STAFF_PREVIEW ? `<button type="button" class="adm-btn adm-btn--ghost adm-btn--sm adm-team__more" data-more="${esc(g.id)}">${open ? "Mostrar menos" : `Mostrar todos (${staff.length})`}</button>` : ""}`
                  : `<p class="adm-hint">${filtering ? "Nenhum funcionário corresponde." : "Ainda não há funcionários com cartão nesta empresa."}</p>`}` : ""}
            </section>`;
        }).join("");
      }

      slot.addEventListener("click", (event) => {
        const t = event.target;
        const adminEl = t.closest("[data-admin]");
        if (adminEl) {
          const [gi, ai] = adminEl.dataset.admin.split(":").map(Number);
          return go("adminDetail", { admin: groups[gi].admins[ai] });
        }
        const userEl = t.closest("[data-user]");
        if (userEl) {
          const [gi, ui] = userEl.dataset.user.split(":").map(Number);
          return go("userDetail", { user: groups[gi].staff[ui] });
        }
        const add = t.closest("[data-add]");
        if (add) {
          const g = groups[Number(add.dataset.add)];
          return go("adminForm", { companyId: g.platform ? undefined : g.id, platform: g.platform });
        }
        const company = t.closest("[data-company]");
        if (company) return go("companyDetail", { company: groups[Number(company.dataset.company)].company });
        const reg = t.closest("[data-register]");
        if (reg) {
          const g = groups[Number(reg.dataset.register)];
          if (isSuper() && g.company && (!scopeCompany || String(scopeCompany.id) !== g.id)) setCompanyScope(g.company, { reload: false });
          return go("register");
        }
        const more = t.closest("[data-more]");
        if (more) {
          const id = more.dataset.more;
          if (expanded.has(id)) expanded.delete(id); else expanded.add(id);
          renderGroups();
        }
      });
      slot.addEventListener("keydown", (event) => {
        if ((event.key === "Enter" || event.key === " ") && event.target.matches("[data-admin]")) {
          event.preventDefault();
          event.target.click();
        }
      });

      statsSlot.addEventListener("click", (event) => {
        const card = event.target.closest("[data-status-filter]");
        if (!card) return;
        state.status = state.status === card.dataset.statusFilter ? "" : card.dataset.statusFilter;
        root.querySelector('[data-field="status"]').value = state.status;
        renderStats();
        renderGroups();
      });

      const rerender = debounce(() => renderGroups(), 200);
      root.querySelector('[data-field="q"]').addEventListener("input", (e) => { state.q = e.target.value.trim(); rerender(); });
      ["role", "status", "companyId"].forEach((key) => {
        const el = root.querySelector(`[data-field="${key}"]`);
        if (el) el.addEventListener("change", (e) => { state[key] = e.target.value; renderStats(); renderGroups(); });
      });
      root.querySelector('[data-action="new"]').addEventListener("click", () =>
        go("adminForm", { companyId: state.companyId && state.companyId !== "platform" ? state.companyId : undefined }));

      await load();
    }

    // ============================================================
    // VISTA: CRIAR / EDITAR ADMINISTRADOR
    // ============================================================

    async function renderAdminForm(root, ctx) {
      const editing = ctx.params.admin || null;
      const admin = me();
      const self = editing && String(editing.id) === String(admin.id);
      const back = ctx.params.from || (editing ? { view: "adminDetail", params: { admin: editing } } : { view: "admins", params: {} });

      root.innerHTML = loadingHtml();
      let companies = [];
      let rooms = [];
      try {
        const [companyData, roomList] = await Promise.all([
          isSuper() ? AdminApi.listCompanies({ pageSize: 200 }, { signal: ctx.signal }) : Promise.resolve(null),
          allRooms(ctx.signal).catch(() => []),
        ]);
        companies = companyData ? toPage(companyData, "companies").items.map(normalizeCompany).filter((c) => c.status === "active" || (editing && String(c.id) === String(editing.companyId))) : [];
        rooms = roomList;
      } catch (error) {
        if (!ctx.signal.aborted) showError(root, error, () => go("adminForm", ctx.params));
        return;
      }
      if (ctx.signal.aborted) return;

      const roles = assignableRoles();
      const initialRole = editing ? editing.role
        : ctx.params.platform && roles.includes("superadmin") ? "superadmin"
        : (roles.includes("company_admin") ? "company_admin" : roles[0]);
      if (editing && !roles.includes(editing.role)) roles.unshift(editing.role);
      const initialCompany = editing ? editing.companyId
        : !isSuper() ? admin.companyId
        : ctx.params.companyId || (scopeCompany && scopeCompany.id) || (companies[0] && companies[0].id) || "";
      const grantable = new Set(myPermissions());

      root.innerHTML = `
        <button type="button" class="adm-link-back" data-action="back">${ICON.back}Voltar</button>
        <form class="adm-form adm-admin-form" data-form="admin" novalidate>
          ${self ? `<div class="adm-note">${ICON.alert}<span>Está a editar a sua própria conta: papel, empresa e permissões só podem ser alterados por outro administrador.</span></div>` : ""}
          <section class="adm-panel">
            <div class="adm-panel__head"><h2>${ICON.adminUser}Identidade</h2></div>
            <div class="adm-form__row">
              <label class="adm-field"><span>Nome completo</span><input class="adm-input" name="name" maxlength="100" value="${esc(editing ? editing.name : "")}" required></label>
              <label class="adm-field"><span>Utilizador (login)</span><input class="adm-input adm-mono" name="username" maxlength="32" value="${esc(editing ? editing.username : "")}" ${editing ? "disabled" : ""} autocapitalize="off" spellcheck="false" placeholder="ex.: maria.lopes"></label>
            </div>
            <div class="adm-form__row">
              <label class="adm-field"><span>Email</span><input class="adm-input" type="email" name="email" maxlength="120" value="${esc(editing ? editing.email : "")}" placeholder="para recuperação e alertas"></label>
              <label class="adm-field"><span>Contacto (opcional)</span><input class="adm-input" type="tel" name="contact" maxlength="30" value="${esc(editing ? editing.contact : "")}"></label>
            </div>
          </section>

          <section class="adm-panel">
            <div class="adm-panel__head"><h2>${ICON.key}Papel</h2></div>
            <div class="adm-roles">${roles.map((r) => `
              <label class="adm-role-card">
                <input type="radio" name="role" value="${r}" ${r === initialRole ? "checked" : ""} ${self ? "disabled" : ""}>
                <span class="adm-role-card__body">
                  <span class="adm-role-card__title"><span class="adm-role adm-role--${r} adm-role--icon">${ICON[ROLE_ICON[r]]}</span>${esc(ROLES[r].label)}</span>
                  <small>${esc(ROLES[r].desc)}</small>
                </span>
              </label>`).join("")}
            </div>
          </section>

          <section class="adm-panel" data-slot="scope-panel">
            <div class="adm-panel__head"><h2>${ICON.building}Empresa e salas</h2></div>
            ${isSuper()
              ? `<label class="adm-field"><span>Empresa</span><select class="adm-input" name="companyId" ${self ? "disabled" : ""}>
                  ${companies.length ? "" : `<option value="">Sem empresas — crie uma primeiro</option>`}
                  ${companies.map((c) => `<option value="${esc(c.id)}" ${String(c.id) === String(initialCompany) ? "selected" : ""}>${esc(c.name)}</option>`).join("")}
                </select></label>`
              : `<div class="adm-field"><span>Empresa</span><div class="adm-readonly">${companyChip(admin)}<small>Só pode criar administradores da sua empresa.</small></div></div>`}
            <div class="adm-field"><span>Salas que pode gerir</span>
              <div class="adm-segment">
                <label><input type="radio" name="scope" value="all" ${!editing || !editing.roomIds ? "checked" : ""} ${self ? "disabled" : ""}><span>Todas as salas da empresa</span></label>
                <label><input type="radio" name="scope" value="rooms" ${editing && editing.roomIds ? "checked" : ""} ${self ? "disabled" : ""}><span>Só salas escolhidas</span></label>
              </div>
            </div>
            <div class="adm-pick-grid" data-slot="rooms"></div>
          </section>

          <section class="adm-panel">
            <div class="adm-panel__head"><h2>${ICON.shield}Permissões</h2>
              <div class="adm-list__right">
                <span class="adm-chip hidden" data-slot="custom">Personalizado</span>
                <button type="button" class="adm-btn adm-btn--ghost adm-btn--sm" data-action="reset-perms" ${self ? "disabled" : ""}>${ICON.refresh}Predefinições do papel</button>
              </div>
            </div>
            <div class="adm-perms" data-slot="perms"></div>
          </section>

          <section class="adm-panel">
            <div class="adm-panel__head"><h2>${ICON.clock}Validade e acesso</h2></div>
            <div class="adm-form__row">
              <label class="adm-field"><span>Acesso válido até (opcional)</span><input class="adm-input" type="date" name="expiresAt" value="${esc(editing && editing.expiresAt ? String(editing.expiresAt).slice(0, 10) : "")}" ${self ? "disabled" : ""}></label>
              <div class="adm-field"><span>Palavra-passe</span><div class="adm-readonly"><small>${editing ? "Use «Repor palavra-passe» no detalhe da conta." : "O servidor gera uma palavra-passe temporária, mostrada uma única vez. No primeiro login é obrigatório mudá-la."}</small></div></div>
            </div>
          </section>

          <div class="adm-login__msg adm-login__msg--error hidden" data-slot="error" role="alert"></div>
          <div class="adm-form__actions adm-form__actions--sticky">
            <button type="button" class="adm-btn adm-btn--ghost" data-action="cancel">Cancelar</button>
            <button type="submit" class="adm-btn adm-btn--primary">${editing ? "Guardar alterações" : `${ICON.plus}Criar administrador`}</button>
          </div>
        </form>`;

      const form = root.querySelector("form");
      const roomsSlot = root.querySelector('[data-slot="rooms"]');
      const permsSlot = root.querySelector('[data-slot="perms"]');
      const scopePanel = root.querySelector('[data-slot="scope-panel"]');
      const customChip = root.querySelector('[data-slot="custom"]');
      const errorSlot = root.querySelector('[data-slot="error"]');
      const selectedRooms = new Set(editing && editing.roomIds ? editing.roomIds : []);
      let checkedPerms = new Set(editing ? effectivePermissions(editing) : ROLES[initialRole].permissions.filter((p) => grantable.has(p)));

      const roleValue = () => (form.querySelector('[name="role"]:checked') || {}).value || initialRole;
      const companyValue = () => (isSuper() ? (form.companyId ? form.companyId.value : "") : admin.companyId);

      function renderRooms() {
        const role = roleValue();
        scopePanel.classList.toggle("hidden", role === "superadmin");
        const scopeRooms = form.scope.value === "rooms";
        let list = rooms.filter((r) => String(r.companyId || "") === String(companyValue() || ""));
        // Admin de empresa limitado a salas: não pode dar mais do que tem
        if (!isSuper() && admin.roomIds) list = list.filter((r) => admin.roomIds.includes(String(r.id)));
        if (!scopeRooms) {
          roomsSlot.innerHTML = list.length
            ? `<p class="adm-hint">Inclui as ${list.length} sala(s) atuais e as que forem atribuídas à empresa no futuro.</p>`
            : `<p class="adm-hint">Esta empresa ainda não tem salas atribuídas.</p>`;
          return;
        }
        roomsSlot.innerHTML = list.length ? list.map((r) => `
          <label class="adm-check"><input type="checkbox" name="room" value="${esc(r.id)}" ${selectedRooms.has(String(r.id)) ? "checked" : ""} ${self ? "disabled" : ""}>
            <span><strong>${esc(r.name)}</strong><small class="adm-mono">${esc(r.id)}</small></span></label>`).join("")
          : `<p class="adm-hint">Esta empresa ainda não tem salas atribuídas.</p>`;
      }

      function renderPerms() {
        const role = roleValue();
        const full = role === "superadmin";
        const defaults = new Set(ROLES[role] ? ROLES[role].permissions : []);
        permsSlot.innerHTML = PERMISSION_GROUPS.map((g) => {
          const platformLocked = g.platformOnly && !full;
          return `
            <fieldset class="adm-perm-group ${platformLocked ? "is-locked" : ""}">
              <legend>${esc(g.label)}${g.platformOnly ? ` <small>só super administrador</small>` : ""}</legend>
              ${g.items.map(([id, label, desc]) => {
                const disabled = self || full || platformLocked || !grantable.has(id);
                const checked = full || (!platformLocked && checkedPerms.has(id));
                return `<label class="adm-switch ${disabled ? "is-disabled" : ""}">
                  <span><strong>${esc(label)}${!full && defaults.has(id) ? "" : ""}</strong><small>${esc(desc)}${!grantable.has(id) && !full ? " · a sua conta não tem esta permissão" : ""}</small></span>
                  <input type="checkbox" name="perm" value="${id}" ${checked ? "checked" : ""} ${disabled ? "disabled" : ""}>
                </label>`;
              }).join("")}
            </fieldset>`;
        }).join("");
        const custom = !full && (defaults.size !== checkedPerms.size || [...defaults].some((p) => !checkedPerms.has(p)));
        customChip.classList.toggle("hidden", !custom);
      }

      form.addEventListener("change", (event) => {
        const t = event.target;
        if (t.name === "role") {
          checkedPerms = new Set(ROLES[t.value].permissions.filter((p) => grantable.has(p) && !(PLATFORM_ONLY.has(p) && t.value !== "superadmin")));
          renderRooms();
          renderPerms();
        } else if (t.name === "companyId") {
          selectedRooms.clear();
          renderRooms();
        } else if (t.name === "scope") {
          renderRooms();
        } else if (t.name === "room") {
          if (t.checked) selectedRooms.add(t.value); else selectedRooms.delete(t.value);
        } else if (t.name === "perm") {
          if (t.checked) checkedPerms.add(t.value); else checkedPerms.delete(t.value);
          renderPerms();
        }
      });

      root.querySelector('[data-action="reset-perms"]').addEventListener("click", () => {
        checkedPerms = new Set(ROLES[roleValue()].permissions.filter((p) => grantable.has(p)));
        renderPerms();
      });
      const goBack = () => go(back.view, back.params || {});
      root.querySelector('[data-action="back"]').addEventListener("click", goBack);
      root.querySelector('[data-action="cancel"]').addEventListener("click", goBack);

      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        errorSlot.classList.add("hidden");
        const fail = (msg) => {
          errorSlot.textContent = msg;
          errorSlot.classList.remove("hidden");
          errorSlot.scrollIntoView({ behavior: "smooth", block: "center" });
        };
        const role = roleValue();
        const name = form.name.value.trim();
        const username = editing ? editing.username : form.username.value.trim().toLowerCase();
        const email = form.email.value.trim();
        const companyId = role === "superadmin" ? null : companyValue();
        const roomIds = role !== "superadmin" && form.scope.value === "rooms" ? [...selectedRooms] : null;

        if (name.length < 2) return fail("Indique o nome completo.");
        if (!editing && !/^[a-z0-9][a-z0-9._-]{2,31}$/.test(username)) return fail("Utilizador inválido: 3–32 caracteres (minúsculas, números, «.», «_» ou «-»).");
        if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("Email inválido.");
        if (role !== "superadmin" && !companyId) return fail("Escolha a empresa do administrador.");
        if (roomIds && !roomIds.length) return fail("Escolha pelo menos uma sala, ou selecione «Todas as salas da empresa».");
        const permissions = role === "superadmin" ? null : [...checkedPerms].filter((p) => !PLATFORM_ONLY.has(p));
        if (permissions && !permissions.length) return fail("Atribua pelo menos uma permissão.");

        const payload = {
          name, email, contact: form.contact.value.trim(),
          ...(self ? {} : { role, companyId, roomIds, permissions, expiresAt: form.expiresAt.value || null }),
        };

        await withBusy(form.querySelector('[type="submit"]'), "A guardar…", async () => {
          try {
            if (editing) {
              const result = await AdminApi.updateAdmin(editing.id, payload);
              toast("Administrador atualizado.", "ok");
              const saved = normalizeAdmin((result && result.admin) || { ...editing.raw, ...payload, id: editing.id, username: editing.username });
              go("adminDetail", { admin: saved });
            } else {
              const result = await AdminApi.createAdmin({ username, ...payload });
              const created = normalizeAdmin((result && result.admin) || { ...payload, username, id: result && result.id });
              const password = result && (result.temporaryPassword || (result.credential && result.credential.password));
              if (password) {
                await showSecret({
                  title: "Administrador criado",
                  message: `Entregue a ${created.name} estes dados de acesso de forma segura (pessoalmente ou por um canal privado).`,
                  username, password,
                });
              } else {
                toast(result && result.inviteSent ? "Administrador criado. Convite enviado por email." : "Administrador criado.", "ok");
              }
              go("adminDetail", { admin: created });
            }
          } catch (error) {
            if (error.kind !== "unauthorized") fail(errorText(error));
          }
        });
      });

      renderRooms();
      renderPerms();
    }

    // ============================================================
    // VISTA: DETALHE DO ADMINISTRADOR
    // ============================================================

    async function renderAdminDetail(root, ctx) {
      let target = ctx.params.admin;
      root.innerHTML = `
        <button type="button" class="adm-link-back" data-action="back">${ICON.back}Administradores</button>
        <div data-slot="head">${loadingHtml()}</div>
        <div class="adm-grid-2">
          <section class="adm-panel"><div class="adm-panel__head"><h2>Conta</h2></div><div data-slot="account"></div></section>
          <section class="adm-panel"><div class="adm-panel__head"><h2>Âmbito</h2></div><div data-slot="scope"></div></section>
        </div>
        <section class="adm-panel"><div class="adm-panel__head"><h2>Permissões</h2><span data-slot="custom"></span></div><div data-slot="perms"></div></section>
        <section class="adm-panel"><div class="adm-panel__head"><h2>Atividade desta conta</h2></div><div data-slot="audit">${loadingHtml()}</div></section>`;

      const $ = (s) => root.querySelector(`[data-slot="${s}"]`);
      root.querySelector('[data-action="back"]').addEventListener("click", () => go("admins"));
      let roomNames = new Map();

      function render() {
        const self = String(target.id) === String(me().id);
        const protectedTarget = target.role === "superadmin" && !isSuper();
        kit.setTitle(target.name);
        $("head").innerHTML = `
          <section class="adm-panel adm-profile">
            ${avatar(target.name, target.companyColor, "xl")}
            <div class="adm-profile__main">
              <h2>${esc(target.name)} ${self ? `<span class="adm-chip adm-chip--you">A sua conta</span>` : ""}</h2>
              <small class="adm-mono">@${esc(target.username)}</small>
              <div class="adm-profile__meta">${rolePill(target.role)} ${companyChip(target)} ${tonePill(ADMIN_STATUS, target.status)}</div>
            </div>
            <div class="adm-profile__actions">
              <button type="button" class="adm-btn adm-btn--primary adm-btn--sm" data-act="edit" ${protectedTarget ? "disabled" : ""}>${ICON.edit}Editar</button>
              <button type="button" class="adm-btn adm-btn--ghost adm-btn--sm" data-act="reset" ${self || protectedTarget ? "disabled" : ""}>${ICON.key}Repor palavra-passe</button>
              <button type="button" class="adm-btn adm-btn--ghost adm-btn--sm" data-act="sessions" ${protectedTarget ? "disabled" : ""}>${ICON.logout}Terminar sessões</button>
              <button type="button" class="adm-btn adm-btn--ghost adm-btn--sm" data-act="status" ${self || protectedTarget ? "disabled" : ""}>${target.status === "suspended" ? `${ICON.power}Reativar` : `${ICON.pause}Suspender`}</button>
              <button type="button" class="adm-btn adm-btn--danger adm-btn--sm" data-act="delete" ${self || protectedTarget ? "disabled" : ""}>${ICON.trash}Eliminar</button>
            </div>
          </section>`;

        $("account").innerHTML = `<dl class="adm-dialog__details adm-dl">
          <dt>Email</dt><dd>${esc(target.email || "—")}</dd>
          <dt>Contacto</dt><dd>${esc(target.contact || "—")}</dd>
          <dt>Criada em</dt><dd>${esc(fmtFull(target.createdAt))}${target.createdBy ? ` · por ${esc(target.createdBy)}` : ""}</dd>
          <dt>Último acesso</dt><dd>${esc(target.lastLoginAt ? fmtFull(target.lastLoginAt) : "Nunca iniciou sessão")}</dd>
          <dt>Sessões ativas</dt><dd>${esc(target.activeSessions ?? "—")}</dd>
          <dt>Validade</dt><dd>${esc(target.expiresAt ? fmtDate(target.expiresAt) : "Sem data de fim")}</dd>
          <dt>Palavra-passe</dt><dd>${target.mustChangePassword ? `<span class="adm-pill adm-pill--warn">Temporária</span>` : "Definida pelo próprio"}</dd>
        </dl>`;

        if (target.role === "superadmin") {
          $("scope").innerHTML = `<p class="adm-hint">Acesso total a todas as empresas, áreas comuns e dispositivos da plataforma.</p>`;
        } else {
          $("scope").innerHTML = `
            <div class="adm-scope-summary">${companyChip(target)}</div>
            ${target.roomIds
              ? `<div class="adm-chips">${target.roomIds.map((id) => `<span class="adm-chip">${ICON.door}${esc(roomNames.get(id) || id)}</span>`).join("")}</div>`
              : `<p class="adm-hint">Todas as salas da empresa, incluindo as que forem atribuídas no futuro.</p>`}`;
        }

        const perms = new Set(effectivePermissions(target));
        $("custom").innerHTML = isCustomized(target) ? `<span class="adm-chip">Personalizado</span>` : "";
        $("perms").innerHTML = `<div class="adm-perm-summary">${PERMISSION_GROUPS.map((g) => `
          <div class="adm-perm-summary__group"><h3>${esc(g.label)}</h3>
            <ul>${g.items.map(([id, label]) => `<li class="${perms.has(id) ? "is-on" : "is-off"}">${perms.has(id) ? ICON.ok : ICON.fail}<span>${esc(label)}</span></li>`).join("")}</ul>
          </div>`).join("")}</div>`;
      }

      $("head").addEventListener("click", async (event) => {
        const btn = event.target.closest("[data-act]");
        if (!btn || btn.disabled) return;
        const act = btn.dataset.act;
        if (act === "edit") return go("adminForm", { admin: target });
        if (act === "reset") {
          const ok = await confirmDialog({
            title: "Repor palavra-passe",
            message: "É gerada uma nova palavra-passe temporária e todas as sessões desta conta são terminadas. A pessoa terá de a mudar no próximo login.",
            details: [["Administrador", `${target.name} (@${target.username})`]],
            confirmLabel: "Repor",
          });
          if (!ok) return;
          return withBusy(btn, "A gerar…", async () => {
            try {
              const result = await AdminApi.adminAction(target.id, "reset-password");
              target = { ...target, mustChangePassword: true, activeSessions: 0 };
              render();
              const password = result && (result.temporaryPassword || (result.credential && result.credential.password));
              if (password) await showSecret({ title: "Nova palavra-passe temporária", message: `Entregue a ${target.name} de forma segura.`, username: target.username, password });
              else toast(result && result.inviteSent ? "Ligação de reposição enviada por email." : "Palavra-passe reposta.", "ok");
            } catch (error) {
              toast(errorText(error), "error");
            }
          });
        }
        if (act === "sessions") {
          const ok = await confirmDialog({
            title: "Terminar sessões",
            message: "Todas as sessões abertas desta conta (incluindo noutros ecrãs) são terminadas de imediato.",
            details: [["Administrador", target.name]],
            confirmLabel: "Terminar",
          });
          if (!ok) return;
          return withBusy(btn, "…", async () => {
            try {
              await AdminApi.adminAction(target.id, "revoke-sessions");
              toast("Sessões terminadas.", "ok");
              if (String(target.id) === String(me().id)) return kit.lock("logout");
              target = { ...target, activeSessions: 0 };
              render();
            } catch (error) {
              toast(errorText(error), "error");
            }
          });
        }
        if (act === "status") {
          const suspend = target.status !== "suspended";
          const ok = await confirmDialog({
            title: suspend ? "Suspender administrador" : "Reativar administrador",
            message: suspend ? "A conta deixa de conseguir iniciar sessão e as sessões abertas são terminadas. Pode reativá-la a qualquer momento." : "A conta volta a poder iniciar sessão.",
            details: [["Administrador", `${target.name} (@${target.username})`]],
            confirmLabel: suspend ? "Suspender" : "Reativar",
            danger: suspend,
          });
          if (!ok) return;
          return withBusy(btn, "…", async () => {
            try {
              await AdminApi.updateAdmin(target.id, { status: suspend ? "suspended" : "active" });
              target = { ...target, status: suspend ? "suspended" : (target.mustChangePassword && !target.lastLoginAt ? "invited" : "active") };
              toast(suspend ? "Administrador suspenso." : "Administrador reativado.", "ok");
              render();
              loadAudit();
            } catch (error) {
              toast(errorText(error), "error");
            }
          });
        }
        if (act === "delete") {
          const ok = await confirmDialog({
            title: "Eliminar administrador",
            message: "Apaga a conta definitivamente. As ações já registadas na auditoria mantêm-se. Para bloquear temporariamente, use «Suspender».",
            details: [["Administrador", `${target.name} (@${target.username})`], ["Papel", ROLES[target.role] ? ROLES[target.role].label : target.role]],
            confirmLabel: "Eliminar",
            danger: true,
          });
          if (!ok) return;
          return withBusy(btn, "A eliminar…", async () => {
            try {
              await AdminApi.deleteAdmin(target.id);
              toast("Administrador eliminado.", "ok");
              go("admins");
            } catch (error) {
              toast(errorText(error), "error");
            }
          });
        }
      });

      async function loadAudit() {
        try {
          const list = toPage(await AdminApi.listAudit({ adminId: target.id, page: 1, pageSize: 8 }, { signal: ctx.signal }), "events").items.map(normalizeAudit);
          if (!ctx.signal.aborted) $("audit").innerHTML = auditListHtml(list, { empty: "Esta conta ainda não fez nenhuma ação.", showCompany: isSuper() });
        } catch (error) {
          if (!ctx.signal.aborted) showError($("audit"), error, loadAudit);
        }
      }

      render();
      try {
        const [fresh, rooms] = await Promise.all([
          AdminApi.listAdmins({ id: target.id, companyId: "" }, { signal: ctx.signal }),
          allRooms(ctx.signal).catch(() => []),
        ]);
        if (ctx.signal.aborted) return;
        roomNames = new Map(rooms.map((r) => [String(r.id), r.name]));
        const item = toPage(fresh, "admins").items.find((a) => String(first(a.id, a.adminId)) === String(target.id));
        if (item) target = normalizeAdmin(item);
        render();
      } catch (error) {
        if (!ctx.signal.aborted && error.kind !== "unavailable") toast(errorText(error), "error");
      }
      loadAudit();
    }

    // ============================================================
    // VISTA: AUDITORIA
    // ============================================================

    async function renderAudit(root, ctx) {
      const state = { q: "", category: "", companyId: ctx.params.companyId || "", dateFrom: "", dateTo: "", page: 1 };
      const showCompany = isSuper() && !scopeCompany;
      root.innerHTML = `
        <p class="adm-subtitle">Registo imutável de todas as ações feitas na área administrativa${isSuper() ? "" : " da sua empresa"}.</p>
        <div class="adm-filters">
          <label class="adm-field"><span>Pesquisar</span><input type="search" class="adm-input" data-field="q" placeholder="Administrador, alvo ou detalhe…" maxlength="80"></label>
          <label class="adm-field"><span>Tipo de ação</span><select class="adm-input" data-field="category">${AUDIT_CATEGORIES.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join("")}</select></label>
          ${showCompany ? `<label class="adm-field"><span>Empresa</span><select class="adm-input" data-field="companyId"><option value="">Todas</option><option value="platform">Plataforma</option></select></label>` : ""}
          <label class="adm-field"><span>De</span><input type="date" class="adm-input" data-field="dateFrom"></label>
          <label class="adm-field"><span>Até</span><input type="date" class="adm-input" data-field="dateTo"></label>
        </div>
        <div data-slot="results">${loadingHtml()}</div>`;

      const slot = root.querySelector('[data-slot="results"]');

      if (showCompany) {
        AdminApi.listCompanies({ pageSize: 200 }, { signal: ctx.signal }).then((data) => {
          const select = root.querySelector('[data-field="companyId"]');
          toPage(data, "companies").items.map(normalizeCompany).forEach((c) => {
            select.insertAdjacentHTML("beforeend", `<option value="${esc(c.id)}" ${String(c.id) === state.companyId ? "selected" : ""}>${esc(c.name)}</option>`);
          });
        }).catch(() => {});
      }

      async function load() {
        slot.innerHTML = loadingHtml();
        let page;
        try {
          const query = { q: state.q, category: state.category, dateFrom: state.dateFrom, dateTo: state.dateTo, page: state.page, pageSize: PAGE_SIZE, tz: kit.officeTz() };
          if (state.companyId) query.companyId = state.companyId;
          page = toPage(await AdminApi.listAudit(query, { signal: ctx.signal }), "events");
        } catch (error) {
          if (!ctx.signal.aborted) showError(slot, error, load);
          return;
        }
        if (ctx.signal.aborted) return;
        const items = page.items.map(normalizeAudit);
        if (!items.length) {
          slot.innerHTML = emptyHtml("Nenhuma ação corresponde aos filtros.");
          return;
        }
        slot.innerHTML = `
          <div class="adm-table-wrap">
            <table class="adm-table">
              <thead><tr><th>Data e hora</th><th>Administrador</th>${showCompany ? `<th class="adm-hide-sm">Empresa</th>` : ""}<th>Ação</th><th class="adm-hide-md">Detalhe</th></tr></thead>
              <tbody>${items.map((e) => `
                <tr>
                  <td class="adm-td-date"><span>${esc(kit.fmtDay(e.timestamp))}</span> ${esc(kit.fmtTime(e.timestamp))}</td>
                  <td><span class="adm-td-main">${esc(e.actorName)}</span>${e.actorUsername ? `<small>@${esc(e.actorUsername)}</small>` : ""}</td>
                  ${showCompany ? `<td class="adm-hide-sm">${esc(e.companyName || "Plataforma")}</td>` : ""}
                  <td><span class="adm-pill adm-pill--${actionTone(e.action)}">${esc(actionLabel(e.action))}</span>${e.targetName ? `<small>${esc(e.targetName)}</small>` : ""}</td>
                  <td class="adm-hide-md">${esc(e.details || "—")}${e.ip ? `<small class="adm-mono">${esc(e.ip)}</small>` : ""}</td>
                </tr>`).join("")}
              </tbody>
            </table>
          </div>
          ${pagerHtml(state.page, page.total, items.length)}`;
      }

      slot.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-page]");
        if (!btn || btn.disabled) return;
        state.page = Number(btn.dataset.page);
        load();
      });
      const reload = debounce(() => { state.page = 1; load(); }, 300);
      root.querySelector('[data-field="q"]').addEventListener("input", (e) => { state.q = e.target.value.trim(); reload(); });
      ["category", "companyId", "dateFrom", "dateTo"].forEach((key) => {
        const el = root.querySelector(`[data-field="${key}"]`);
        if (el) el.addEventListener("change", (e) => { state[key] = e.target.value; state.page = 1; load(); });
      });

      await load();
    }

    // ============================================================
    // A MINHA CONTA (mudança de palavra-passe; obrigatória no 1.º login)
    // ============================================================

    function passwordRules(value) {
      return [
        [value.length >= 10, "Pelo menos 10 caracteres"],
        [/[a-zA-Z]/.test(value) && /\d/.test(value), "Letras e números"],
        [/[A-Z]/.test(value) && /[a-z]/.test(value), "Maiúsculas e minúsculas"],
      ];
    }

    async function renderAccount(root, ctx) {
      const admin = me();
      const forced = Boolean(ctx.params.forced);
      root.innerHTML = `
        ${forced ? `<div class="adm-note adm-note--warn">${ICON.key}<span><strong>Defina a sua palavra-passe.</strong> Entrou com uma palavra-passe temporária; para continuar tem de escolher uma nova.</span></div>` : ""}
        <div class="adm-grid-2">
          <section class="adm-panel adm-profile adm-profile--compact">
            ${avatar(admin.displayName, admin.companyColor, "xl")}
            <div class="adm-profile__main">
              <h2>${esc(admin.displayName)}</h2>
              <small class="adm-mono">@${esc(admin.username)}</small>
              <div class="adm-profile__meta">${admin.role ? rolePill(admin.role) : ""} ${isSuper() ? companyChip({ companyId: null }) : companyChip(admin)}</div>
              ${admin.roomIds ? `<p class="adm-hint">Limitado a ${admin.roomIds.length} sala(s).</p>` : ""}
            </div>
          </section>
          <section class="adm-panel">
            <div class="adm-panel__head"><h2>${ICON.key}Mudar palavra-passe</h2></div>
            <form class="adm-form" data-form="password" novalidate autocomplete="off">
              <label class="adm-field"><span>${forced ? "Palavra-passe temporária" : "Palavra-passe atual"}</span><input class="adm-input" type="password" name="current" autocomplete="current-password" maxlength="256"></label>
              <label class="adm-field"><span>Nova palavra-passe</span><input class="adm-input" type="password" name="next" autocomplete="new-password" maxlength="256"></label>
              <label class="adm-field"><span>Repetir nova palavra-passe</span><input class="adm-input" type="password" name="confirm" autocomplete="new-password" maxlength="256"></label>
              <ul class="adm-rules" data-slot="rules"></ul>
              <div class="adm-login__msg adm-login__msg--error hidden" data-slot="error" role="alert"></div>
              <div class="adm-form__actions">
                ${forced ? `<button type="button" class="adm-btn adm-btn--ghost" data-action="logout">${ICON.logout}Sair</button>` : ""}
                <button type="submit" class="adm-btn adm-btn--primary">Guardar palavra-passe</button>
              </div>
            </form>
          </section>
        </div>`;

      const form = root.querySelector("form");
      const rulesSlot = root.querySelector('[data-slot="rules"]');
      const errorSlot = root.querySelector('[data-slot="error"]');
      const paintRules = () => {
        rulesSlot.innerHTML = passwordRules(form.next.value).map(([ok, label]) => `<li class="${ok ? "is-on" : ""}">${ok ? ICON.ok : ICON.dot}${esc(label)}</li>`).join("");
      };
      form.next.addEventListener("input", paintRules);
      paintRules();
      const logoutBtn = root.querySelector('[data-action="logout"]');
      if (logoutBtn) logoutBtn.addEventListener("click", () => kit.lock("logout"));

      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        errorSlot.classList.add("hidden");
        const fail = (msg) => { errorSlot.textContent = msg; errorSlot.classList.remove("hidden"); };
        if (!form.current.value) return fail("Indique a palavra-passe atual.");
        if (passwordRules(form.next.value).some(([ok]) => !ok)) return fail("A nova palavra-passe não cumpre os requisitos.");
        if (form.next.value !== form.confirm.value) return fail("As palavras-passe novas não coincidem.");
        if (form.next.value === form.current.value) return fail("A nova palavra-passe tem de ser diferente da atual.");
        await withBusy(form.querySelector('[type="submit"]'), "A guardar…", async () => {
          try {
            await AdminApi.changeMyPassword(form.current.value, form.next.value);
            form.reset();
            paintRules();
            AdminAuth.passwordChanged();
            toast("Palavra-passe atualizada.", "ok");
            if (forced) kit.unlockShell();
          } catch (error) {
            if (error.kind !== "unauthorized") fail(errorText(error));
          }
        });
      });
      setTimeout(() => form.current.focus(), 60);
    }

    // ============================================================
    // DASHBOARD: resumo por empresa (só super administrador, sem contexto)
    // ============================================================

    async function mountDashboardCompanies(slot, ctx) {
      if (!isSuper() || scopeCompany || !scopeAvailable) return;
      slot.innerHTML = `<div class="adm-section-head"><h2>Empresas</h2><button type="button" class="adm-btn adm-btn--ghost adm-btn--sm" data-go-companies>Ver todas</button></div><div data-slot="c">${loadingHtml()}</div>`;
      slot.querySelector("[data-go-companies]").addEventListener("click", () => go("companies"));
      const inner = slot.querySelector('[data-slot="c"]');
      try {
        const list = toPage(await AdminApi.listCompanies({ pageSize: 50 }, { signal: ctx.signal }), "companies").items.map(normalizeCompany);
        if (ctx.signal.aborted) return;
        if (!list.length) { inner.innerHTML = emptyHtml("Ainda não existem empresas."); return; }
        inner.innerHTML = `<div class="adm-company-strip">${list.map((c, i) => `
          <button type="button" class="adm-company-mini ${c.status !== "active" ? "is-suspended" : ""}" data-company="${i}" style="--c:${esc(c.color)}">
            ${avatar(c.name, c.color, "sm")}
            <span class="adm-company-mini__name">${esc(c.name)}</span>
            <span class="adm-company-mini__stats">
              <span title="Entradas hoje">${ICON.entry}${esc(c.entriesToday ?? "—")}</span>
              <span title="Negados hoje" class="${Number(c.deniedToday) ? "is-fail" : ""}">${ICON.denied}${esc(c.deniedToday ?? "—")}</span>
              <span title="Dispositivos online">${ICON.iot}${c.devicesOnline}/${c.deviceCount}</span>
            </span>
          </button>`).join("")}</div>`;
        inner.addEventListener("click", (event) => {
          const btn = event.target.closest("[data-company]");
          if (btn) go("companyDetail", { company: list[Number(btn.dataset.company)] });
        });
      } catch (error) {
        if (!ctx.signal.aborted) slot.innerHTML = "";
      }
    }

    return {
      renderers: {
        companies: renderCompanies,
        companyDetail: renderCompanyDetail,
        admins: renderAdmins,
        adminForm: renderAdminForm,
        adminDetail: renderAdminDetail,
        audit: renderAudit,
        account: renderAccount,
      },
      navParent: { companyDetail: "companies", adminForm: "admins", adminDetail: "admins" },
      titles: {
        adminForm: (p) => (p.admin ? "Editar administrador" : "Novo administrador"),
      },
      mountScope,
      onSessionStart,
      onSessionEnd,
      currentScope,
      setCompanyScope,
      mountDashboardCompanies,
      safeColor,
      avatar,
    };
  }

  return {
    ROLES,
    ROLE_ORDER,
    PERMISSION_GROUPS,
    ALL_PERMISSIONS,
    rolePermissions,
    create,
  };

})();
