# Área administrativa — endpoints (Node-RED)

Contrato entre o painel (`js/adminApi.js`) e o Node-RED em
`https://support.smartcitycaboverde.com`. A implementação de referência está em
[`backend/`](../backend/README.md): dois fluxos Node-RED importáveis e uma migração SQL.

O painel **nunca simula respostas**. Se um endpoint faltar, a vista mostra
«Funcionalidade indisponível» (ou o aviso de CORS, ver §2.4) e o resto continua a funcionar.
**Definições → Verificar endpoints** lista, no próprio painel, os GET disponíveis.

## 1. Estado em produção (verificado a 26/10/2026, só com pedidos GET/OPTIONS)

| Área | Estado |
|---|---|
| `POST /api/admin/login`, `GET /api/admin/session`, `POST /api/admin/logout` | Existem (fluxo de login atual, não incluído no repositório). |
| `GET /api/access/dashboard`, `/users`, `/cards`, `/devices`, `/rooms`, `/permissions`, `/logs` | Existem (fluxo v3). Respondem `401 session_expired` sem sessão. |
| `PATCH` de `users`, `cards`, `permissions` | Definidos no fluxo v3, mas **bloqueados pelo navegador**: o CORS do Node-RED não autoriza `PATCH` (§2.3). |
| Dispositivos IoT (criar/editar/aprovar/credenciais), salas (criar/editar), tipos | **Em falta** → Admin API v4. |
| `register/start`, `register/status`, `register/cancel` | **Em falta** no servidor atual → Admin API v4. |
| Protocolo ESP32 (`/api/device/register`, `/api/device/:id/command`, `/api/access/register/card`, `/api/access/card`, `/api/access/event`, `/api/health`) | **Em falta** no servidor atual (`Cannot GET …`). O firmware v2 aponta para este servidor → Dispositivos v2. |
| `GET /api/access/logs/export` | Em falta → Admin API v4 (o painel gera o CSV no navegador enquanto não existir). |
| `POST /api/door/open`, `GET /api/door/status` | **Em falta e fora do âmbito** (§7). |

## 2. Convenções

### 2.1 Formato

* JSON. Erro: código HTTP + `{ "success": false, "error": "<codigo>", "message": "<texto>" }`.
* Listas: `{ "<recurso>": [...], "total": 42, "page": 1, "pageSize": 10 }`.
* Booleanos podem chegar como `0/1` (MySQL); o painel normaliza.
* Datas: as do MySQL, convertidas pelo Node-RED para ISO 8601. Filtros de data/hora
  são interpretados na hora do escritório (Cabo Verde, UTC−1; variável
  `SMART_OFFICE_UTC_OFFSET_MINUTES`).

| HTTP | Significado | O painel mostra |
|---|---|---|
| 400 / 422 | dados inválidos (`validation_error`, `reader_unavailable`) | «Dados inválidos: …» com a mensagem do servidor |
| 401 | sessão inexistente/expirada | volta ao login |
| 403 | origem não autorizada / sem permissão | «Permissão insuficiente» |
| 404 + JSON | registo inexistente (`device_not_found`, …) | «Não encontrado» |
| 409 | conflito (`device_offline`, `device_disabled`, `card_already_registered`, `device_exists`, `room_in_use`, …) | mensagem específica |
| 500 | `database_error` / `schema_outdated` | «Erro na base de dados» |

### 2.2 Sessão e proteção de escritas

* Cookie `smart_office_admin` (64 hex, `HttpOnly`), criado pelo login atual. O Node-RED
  guarda `SHA-256(token) → expiração` em `global.smartOfficeAdminSessions`.
* O painel usa `credentials: "include"` em todos os pedidos e não guarda passwords nem
  tokens em `localStorage`.
* **CSRF:** as escritas só são aceites se o cabeçalho `Origin` estiver na lista
  `SMART_OFFICE_ALLOWED_ORIGINS` (predefinição `https://smart-office-self.vercel.app`).
  Se o login passar a devolver `csrfToken`, o painel envia-o em `X-CSRF-Token`.

### 2.3 CORS — correção obrigatória no `server.js` da Hostinger

```js
httpNodeCors: {
  origin: "https://smart-office-self.vercel.app",
  methods: "GET,PUT,POST,PATCH,DELETE,OPTIONS",   // ← falta PATCH hoje
  allowedHeaders: "Content-Type,Authorization,X-CSRF-Token",
  credentials: true,
  optionsSuccessStatus: 204
},
functionGlobalContext: { crypto: require("crypto") },  // usado pelos fluxos
```

Reiniciar o Node-RED depois de alterar.

### 2.4 Endpoints inexistentes aparecem como CORS no navegador

O Node-RED responde a rotas inexistentes com um `404` **sem** cabeçalhos CORS. O navegador
não deixa ler essa resposta, por isso o painel mostra «Pedido bloqueado (CORS)» com as duas
causas possíveis (endpoint em falta ou método não autorizado). Para confirmar qual é:
`curl -i -H "Origin: https://smart-office-self.vercel.app" https://support.smartcitycaboverde.com/<rota>`.

## 3. Admin API v4 (painel, requer sessão)

`backend/node-red/smart-office-admin-api-v4.json`

| Método | Rota | Corpo / parâmetros | Resposta |
|---|---|---|---|
| GET | `/api/access/dashboard` | — | `stats{activeUsers, entriesToday, exitsToday, deniedToday, devicesOnline, devicesOffline, devicesPending, doorsCount}`, `recent[]`, `recentCards[]` |
| GET | `/api/access/users` | `q, status, id, page, pageSize` | `users[], total` |
| POST | `/api/access/users` | `name, contact, email, active` | `201 user{id}` |
| PATCH | `/api/access/users/:id` | `name, contact, email, active, revokeCards` | `updated` |
| DELETE | `/api/access/users/:id` | — | `deleted`; apaga também cartões e permissões. O histórico mantém-se, sem nome associado |
| GET | `/api/access/cards` | `uid, user, userId, status, page, pageSize` | `cards[]` (com `lastUsedAt`), `total` |
| PATCH | `/api/access/cards/:id` | `status: active\|revoked` | `updated` |
| GET | `/api/access/permissions` | `userId` | `permissions[]` agrupadas por sala |
| PATCH | `/api/access/permissions/:userId` | `roomId, canEnter, canExit` | cria nos cartões em falta e atualiza todos |
| GET | `/api/access/rooms` | — | `rooms[]` com `deviceCount` |
| POST | `/api/access/rooms` | `id, name, description` | `201`; `409 room_exists` |
| PATCH | `/api/access/rooms/:id` | `name, description, newId` | `409 room_in_use` se mudar o ID de uma sala usada |
| GET | `/api/access/device-types` | — | `types[]{id, label, rfidCapable, configSchema[]}` |
| GET | `/api/access/devices` | `q, type, status, connection, roomId, rfid=1` | `devices[]` (ver abaixo) |
| POST | `/api/access/devices` | `deviceId, name, type, roomId, hardwareId, description, active, readers[], config{}` | `201 device`; `409 device_exists` |
| PATCH | `/api/access/devices/:id` | mesmos campos (exceto `deviceId`) | `device` atualizado; `409 device_not_approved` ao ativar um pendente |
| DELETE | `/api/access/devices/:id` | — | `deleted`; o histórico mantém-se. Um ESP32 ainda ligado volta a aparecer como pendente, sem credencial |
| POST | `/api/access/devices/:id/approve` · `reject` · `revoke` | — | `device` atualizado |
| POST | `/api/access/devices/:id/credentials` | — | `device`, `credential{deviceKey, header}` — **a chave só é devolvida uma vez** |
| GET | `/api/access/devices/:id/status` | — | `online, secondsSinceSeen, message` (teste de comunicação) |
| GET | `/api/access/logs` | `q, userId, roomId, deviceId, readerId, direction, result, dateFrom, dateTo, timeFrom, timeTo, order, page, pageSize` | `logs[], total` |
| GET | `/api/access/logs/export` | mesmos filtros | `text/csv` (máx. 10 000 linhas) |
| POST | `/api/access/register/start` | `name, contact, userId?, deviceId, readerId, doorId, permissions{canEnter,canExit}, schedule{from,to}\|null, active` | `201 registrationId, expiresAt` |
| GET | `/api/access/register/status` | `id` (ou `registrationId`) | `status, uid, name, deviceName, roomName, deviceOnline, ownerName, errorCode` |
| POST | `/api/access/register/cancel` | `registrationId` | `cancelled`; `409 registration_not_cancellable` + `status` real |

Dispositivo: `id` (numérico, usado nos PATCH), `deviceId`, `name`, `type`, `typeLabel`,
`rfidCapable`, `roomId`, `roomName`, `approvalStatus` (`pending|approved|rejected|revoked`),
`active`, `online`, `secondsSinceSeen`, `lastSeen`, `readers[]`, `ipAddress`,
`firmwareVersion`, `wifiRssi`, `hardwareId`, `hasCredential`, `config`.

* **Ativo/Inativo** = decisão do administrador. **Online/Offline** = heartbeat nos últimos 90 s.
* Erros de `register/start`, verificados antes de criar o pedido: `device_not_found` (404),
  `device_not_approved`, `device_disabled`, `device_offline` (409), `reader_unavailable`
  (422, sem leitor RFID ou leitor não instalado), `room_not_found`, `user_not_found` (404).
* Estados de `register/status`: `waiting_card` → `completed`, ou `duplicate`, `expired`,
  `cancelled` (`errorCode: superseded` se outro registo o substituiu), `error`
  (`errorCode: device_disabled | database_error | user_not_found | door_not_defined`).
  `completed` só existe depois do `COMMIT` no MySQL.

Todas as escritas ficam em `access_admin_audit`.

## 4. Dispositivos v2 (ESP32, sem sessão)

`backend/node-red/smart-office-device-api-v2.json`. Contrato igual ao do firmware
`SmartOffice_ESP32_RC522_v2`: o firmware não precisa de alterações.

| Método | Rota | Notas |
|---|---|---|
| POST | `/api/device/register` | Heartbeat a cada 60 s. Dispositivo desconhecido → criado como **pendente**. Nunca reativa nem renomeia (antes forçava `active=1`). MAC diferente → `409 hardware_mismatch`. |
| GET | `/api/device/:deviceId/command` | Polling a cada 2 s; devolve `REGISTER_CARD` só a dispositivos aprovados e ativos. Atualiza o heartbeat no máximo a cada 20 s. |
| POST | `/api/access/register/card` | Chama `register_access_card` (migração). |
| POST | `/api/access/card` | Decisão de acesso: aprovação, estado, permissão e **janela horária**. |
| POST | `/api/access/event` | Grava `user_id`/`card_id` (antes ficavam vazios → «Cartão desconhecido»). Reenvio do mesmo `eventId` → 200. |
| GET | `/api/health` | — |

**Credencial do dispositivo:** se o painel gerou uma credencial, o ESP32 tem de enviar
`X-Device-Key` (o firmware já o faz com `DEVICE_API_KEY`). Sem credencial, o dispositivo
continua a funcionar (transição), e o painel mostra «Sem credencial».

## 5. Base de dados

`backend/sql/001_device_management.sql`, idempotente:

* novas tabelas `access_device_types` (10 tipos), `access_rooms` (preenchida a partir dos `door_id` existentes) e `access_admin_audit`;
* novas colunas em `access_devices` (tipo, aprovação, leitores, configuração, credencial), em `access_registration_requests` (sala, permissões, horário, utilizador existente) e em `access_permissions` (`time_from`, `time_to`);
* `register_access_card` substituído (mesma assinatura): usa os dados do formulário e marca `duplicate`/`expired`/`error` para o painel ver.

Os dispositivos existentes ficam `approved` e ativos, por isso nada deixa de funcionar.

## 6. Ainda indisponível

| Funcionalidade | Porquê | O painel |
|---|---|---|
| Abrir porta remotamente (`POST /api/door/open`, `GET /api/door/status`) | O firmware v2 ignora deliberadamente `OPEN_DOOR`. É preciso um comando autenticado no firmware e no fluxo. | Pede confirmação e depois mostra «Abertura remota indisponível — nenhum comando foi confirmado». |
| Teste de comunicação ativo (ping) | O firmware não responde a comandos de teste | «Testar comunicação» lê o último heartbeat |
| Permissões administrativas por utilizador admin | O login atual não devolve `permissions` | O painel não esconde nada; o backend decide |

## 7. Notas de segurança

* O UID de um cartão RC522/PN532 pode ser copiado. Para portas sensíveis, usar cartões com autenticação criptográfica (ex.: DESFire EV2/EV3).
* As credenciais de dispositivo são geradas no servidor (`crypto.randomBytes`), guardadas apenas como SHA-256 e mostradas uma única vez. O painel nunca as gera.
* O frontend nunca fala com o ESP32: painel → Node-RED → MySQL/ESP32.

## 8. Multi-empresa e administradores — Admin API v5 (interface pronta, backend por fazer)

A interface (`js/adminOrg.js`) já usa estes endpoints. Enquanto não existirem, as vistas
novas mostram «Funcionalidade indisponível» e o seletor de empresa fica escondido; o resto
do painel continua igual. Para ver tudo a funcionar sem backend: **`index.html?demo=1&admin=1`**
(servidor falso em memória, `js/adminDemo.js`; `?demo=0` desliga).

### 8.1 Modelo

* **Empresa** (`access_companies`): `id` (slug), `name`, `nif`, `email`, `phone`, `color`,
  `status` (`active|suspended`), `settings` JSON (`openFrom`, `openTo`, `days[1..7]`,
  `enforceHours`, `allowDelegation`, `maxAdmins`, `alertEmail`).
* **Sala** ganha `company_id` (NULL = área comum, gerida pela plataforma). Utilizadores ganham
  `company_id` (deduzido da sala no registo RFID).
* **Administrador** (`access_admins`): `username`, `name`, `email`, `contact`, `role`,
  `company_id` (NULL só para `superadmin`), `room_ids` JSON (NULL = todas as salas da empresa),
  `permissions` JSON (NULL = predefinições do papel), `status` (`active|suspended`),
  `must_change_password`, `expires_at`, `last_login_at`, `created_by`, hash da palavra-passe.
* **Auditoria**: reaproveitar `access_admin_audit` com `actor_id`, `company_id`, `action`,
  `target_name`, `details`, `ip`.

### 8.2 Papéis e permissões

| Papel | Âmbito | Permissões predefinidas |
|---|---|---|
| `superadmin` | plataforma | todas |
| `company_admin` | empresa | `admins.manage audit.view rooms.manage door.open users.manage cards.manage register.cards permissions.manage logs.view logs.export` |
| `operator` | empresa | `door.open users.manage cards.manage register.cards logs.view` |
| `viewer` | empresa | `logs.view logs.export audit.view` |

`companies.manage` e `devices.manage` são só da plataforma. Regras que o servidor tem de impor
(a UI já as respeita, mas não é a UI que decide):

* um admin de empresa só vê/gere a sua empresa (`403 scope_violation`), nunca contas `superadmin`;
* não pode atribuir permissões que não tem (`403 permission_escalation`);
* ninguém suspende, elimina ou muda o papel da própria conta (`403 cannot_modify_self`);
* nunca ficar sem super administrador ativo (`409 last_superadmin`);
* `settings.allowDelegation=false` → admins da empresa não criam outros admins;
* `settings.maxAdmins` limita o número de contas da empresa;
* empresa suspensa → os seus admins não iniciam sessão (`403 company_suspended`) e os cartões
  dos seus utilizadores são negados;
* admin limitado a salas (`room_ids`) só vê essas salas, os seus utilizadores e eventos.

### 8.3 Sessão

`POST /api/admin/login` e `GET /api/admin/session` passam a devolver:

```json
{ "authenticated": true, "mustChangePassword": false,
  "admin": { "id": 3, "username": "maria.lopes", "displayName": "Maria Lopes", "role": "company_admin",
             "companyId": "noszona", "companyName": "Nos Zona Smart", "companyColor": "#0ea5e9",
             "roomIds": null, "permissions": ["users.manage", "..."] } }
```

Com `mustChangePassword: true` a interface só deixa abrir «A minha conta» até
`POST /api/admin/me/password { currentPassword, newPassword }` (mín. 10 caracteres, maiúsculas,
minúsculas e números; `422 weak_password` / `password_mismatch`).

### 8.4 Contexto de empresa

Todos os pedidos da área admin levam `?companyId=<id>` quando há uma empresa em contexto
(sempre, para contas de empresa). Sem parâmetro = todas (só super administrador).
`companyId=platform` filtra o que pertence à plataforma (admins/auditoria).
As rotas existentes (`/api/access/*`) têm de filtrar por este parâmetro **e** pela sessão.

### 8.5 Endpoints novos

| Método | Rota | Corpo / parâmetros | Resposta |
|---|---|---|---|
| GET | `/api/admin/companies` | `q, status, page, pageSize` | `companies[]` com `roomCount, deviceCount, devicesOnline, userCount, adminCount, entriesToday, deniedToday, settings`, `total` |
| GET | `/api/admin/companies/:id` | — | `company` |
| POST | `/api/admin/companies` | `id, name, nif, email, phone, color` | `201 company`; `409 company_exists` |
| PATCH | `/api/admin/companies/:id` | campos acima, `status`, `settings{}` | `company` |
| DELETE | `/api/admin/companies/:id` | — | `deleted`; `409 company_not_empty` |
| PATCH | `/api/access/rooms/:id` | **`companyId`** (null = área comum) | ao mudar, remove permissões de utilizadores de outras empresas nessa sala |
| POST | `/api/access/rooms` | **`companyId`** opcional | — |
| GET | `/api/admin/admins` | `q, role, status (active\|invited\|suspended\|expired), companyId, id, page, pageSize` | `admins[]`, `total`, `summary{active, invited, suspended}` |
| POST | `/api/admin/admins` | `username, name, email, contact, role, companyId, roomIds\|null, permissions\|null, expiresAt\|null` | `201 admin`, **`temporaryPassword`** (mostrada uma vez); `409 admin_exists` |
| PATCH | `/api/admin/admins/:id` | mesmos campos (exceto `username`) ou `status` | `admin` |
| DELETE | `/api/admin/admins/:id` | — | `deleted` |
| POST | `/api/admin/admins/:id/reset-password` | — | `temporaryPassword`; termina as sessões e marca `must_change_password` |
| POST | `/api/admin/admins/:id/revoke-sessions` | — | `revoked` |
| POST | `/api/admin/me/password` | `currentPassword, newPassword` | `success` |
| GET | `/api/admin/audit` | `q, category (admin\|company\|room\|user\|device\|door), adminId, companyId, dateFrom, dateTo, page, pageSize` | `events[]{timestamp, actorName, actorUsername, companyName, action, targetName, details, ip}`, `total` |

Ações de auditoria usadas pela interface: `admin.login`, `admin.login_failed`, `admin.create`,
`admin.update`, `admin.delete`, `admin.suspend`, `admin.reactivate`, `admin.reset_password`,
`admin.revoke_sessions`, `admin.password_change`, `company.create|update|policy|suspend|reactivate|delete`,
`room.create|update|assign|unassign`, `user.create|update|delete`, `card.revoke`,
`permission.update`, `register.start`, `device.create|update|approve|delete`, `door.open`.

**CORS:** nada de novo (os métodos já incluem `PATCH`/`DELETE`).
