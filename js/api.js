/**
 * NYCON ENGINEERS — ENTERPRISE API CLIENT, RBAC PERMISSIONS & SYNC ENGINE
 * Supports Local PowerShell Server (5050), InfinityFree PHP (nyconengineers.my-board.org),
 * and Offline LocalStorage fallback with automatic bi-directional synchronization.
 * Motto: "Service Before Self"
 */

const VertexAPI = (function () {
    function getApiUrl(endpoint) {
        const hostname = window.location.hostname || '';
        const port = window.location.port || '';
        const isLocal = hostname === '127.0.0.1' || hostname === 'localhost' || port === '5050';
        if (isLocal) {
            return `/api/${endpoint}`;
        }
        if (!window.location.protocol.startsWith('http')) {
            return `http://127.0.0.1:5050/api/${endpoint}`;
        }
        return `api.php?endpoint=${endpoint}`;
    }

    const STORAGE_KEY_QUERIES  = 'nycon_elevator_queries';
    const STORAGE_KEY_TOKEN    = 'nycon_admin_token';
    const STORAGE_KEY_USER     = 'nycon_admin_user';
    const STORAGE_KEY_PASSES   = 'nycon_access_passes';
    const STORAGE_KEY_ACCOUNTS = 'nycon_admin_accounts';
    const STORAGE_KEY_FLEET    = 'nycon_elevator_fleet';
    const STORAGE_KEY_AUDIT    = 'nycon_audit_log';

    const FULL_PERMS = [
        'queries:view', 'queries:edit', 'queries:delete', 'queries:reply',
        'telemetry:view', 'telemetry:control', 'access:manage', 'export:csv'
    ];
    const DISPATCH_PERMS = ['queries:view', 'queries:edit', 'queries:reply', 'telemetry:view', 'export:csv'];
    const FLEET_PERMS    = ['queries:view', 'telemetry:view', 'telemetry:control'];
    const AUDIT_PERMS    = ['queries:view', 'telemetry:view', 'export:csv'];

    const ROLE_PERMISSIONS = {
        'Super Administrator': FULL_PERMS,
        'Dispatch & Triage Admin': DISPATCH_PERMS,
        'Dispatch & Triage Operator': DISPATCH_PERMS, // backward compatibility alias
        'Fleet Maintenance Engineer': FLEET_PERMS,
        'Auditor / Read-Only': AUDIT_PERMS
    };

    const ALL_PERMISSIONS = [
        { key: 'queries:view',      label: 'View Inquiries & Quotes',     desc: 'Read customer requests and shaft specifications' },
        { key: 'queries:edit',      label: 'Update Status & Notes',       desc: 'Transition ticket lifecycle and log engineering notes' },
        { key: 'queries:delete',    label: 'Delete Inquiries',            desc: 'Permanently remove customer inquiry records' },
        { key: 'queries:reply',     label: 'Transmit Client Replies',     desc: 'Publish official Admin replies visible in ticket tracker' },
        { key: 'telemetry:view',    label: 'View Shaft Telemetry',        desc: 'Inspect live speed, load, temperature, and vibration RMS' },
        { key: 'telemetry:control', label: 'Safety Holds & Dispatch',     desc: 'Engage/release service holds and dispatch field crews' },
        { key: 'access:manage',     label: 'Access & Key Delegation',     desc: 'Issue magic passes, provision admins, revoke credentials' },
        { key: 'export:csv',        label: 'Export CSV & Reports',        desc: 'Export inquiries and operational logs to CSV' }
    ];

    const DEFAULT_ACCOUNTS = [
        {
            id: 'ADM-001',
            name: 'Nycon Master Administrator',
            username: 'admin',
            password: '••••••••',
            role: 'Super Administrator',
            permissions: FULL_PERMS,
            station: 'Nycon Central Core Matrix',
            createdAt: '2026-11-14T00:00:00Z'
        },
        {
            id: 'ADM-002',
            name: 'Sarah Chen - Chief Dispatcher',
            username: 'sarah_dispatch',
            password: '••••••••',
            role: 'Dispatch & Triage Admin',
            permissions: DISPATCH_PERMS,
            station: 'Miami Coastal Atrium',
            createdAt: '2026-11-14T02:00:00Z'
        },
        {
            id: 'ADM-003',
            name: 'Marcus Vance - Chief Field Engineer',
            username: 'marcus_tech',
            password: '••••••••',
            role: 'Fleet Maintenance Engineer',
            permissions: FLEET_PERMS,
            station: 'Biscayne Bay Hub',
            createdAt: '2026-11-14T03:00:00Z'
        }
    ];

    const DEFAULT_PASSES = [];

    const SEED_QUERIES = [
        {
            id: 'NYC-90412',
            timestamp: '2026-11-14T02:22:00Z',
            customerName: 'Marcus Sterling',
            email: 'm.sterling@apexholdings.com',
            phone: '+1 (555) 382-9910',
            company: 'Apex Coastal Towers',
            buildingType: 'Commercial High-Rise',
            elevatorType: 'Nycon Ocean-X Gearless',
            floors: 34,
            capacity: '24 Passengers (1800 kg)',
            speed: '6.0 m/s',
            urgency: 'High',
            serviceType: 'New Installation',
            estimatedBudget: '$450,000 - $600,000',
            message: 'We require 4 high-speed destination dispatch elevators for our coastal headquarters. Energy regenerative drives and marine-grade brushed bronze cabin finishes required.',
            status: 'Under Review',
            operatorNotes: 'Blueprints received. Assigned to Chief Mobility Engineer Sarah Chen.',
            operatorReply: 'Hello Marcus, Nycon Engineers technical desk has initiated the preliminary traffic analysis for your 34-story tower.'
        },
        {
            id: 'NYC-88204',
            timestamp: '2026-11-13T18:45:00Z',
            customerName: 'Elena Rostova',
            email: 'elena.r@azuregrandhotel.com',
            phone: '+1 (555) 749-2180',
            company: 'Azure Grand Ocean Resort',
            buildingType: 'Hospitality & Luxury',
            elevatorType: 'Nycon Riviera Panoramic Glass',
            floors: 18,
            capacity: '16 Passengers (1250 kg)',
            speed: '2.5 m/s',
            urgency: 'Medium',
            serviceType: 'Modernization',
            estimatedBudget: '$220,000 - $310,000',
            message: 'Seeking 2 scenic exterior glass elevator capsules facing the beachfront atrium with warm LED lighting and quiet guide rails.',
            status: 'Quoted',
            operatorNotes: 'Quote #Q-2026-882 sent. Customer requested 3D render of curved capsule.',
            operatorReply: 'Elena, Nycon Engineers design studio has finalized the oceanfront panoramic renders. Proposal dispatched to your email.'
        }
    ];

    const SEED_FLEET = [
        {
            id: 'FLT-CAT-04', building: 'Coastal Apex Tower', location: 'Miami Coastal',
            carLabel: 'Car #04 • Ocean-X', status: 'TRAVELING', position: 'Floor 58 (Ascending)',
            floorNum: 58, maxFloors: 68, speed: 6.8, loadKg: 1420, loadPct: 78,
            motorTempC: 42, vibrationRms: 0.03, regenKwh: 46.2, doorCycles: 112450,
            safetyState: 'Nominal • Dual Disc Clear', alertFlag: '', assignedTech: 'Standby Auto-Monitor', techEta: ''
        },
        {
            id: 'FLT-AGR-01', building: 'Azure Grand Ocean Resort', location: 'Biscayne Bay',
            carLabel: 'Car #01 • Riviera Glass', status: 'DOORS OPEN', position: 'Sky Deck (PH)',
            floorNum: 24, maxFloors: 24, speed: 0.0, loadKg: 620, loadPct: 45,
            motorTempC: 36, vibrationRms: 0.02, regenKwh: 29.8, doorCycles: 84120,
            safetyState: 'Curtain Clear • 21°C Cabin', alertFlag: '', assignedTech: 'Standby Auto-Monitor', techEta: ''
        },
        {
            id: 'FLT-SJM-02', building: 'St. Jude Metro Medical', location: 'Chicago',
            carLabel: 'Car #02 • Medix-Care', status: 'SERVICE HOLD', position: 'Floor 02 (Holding)',
            floorNum: 2, maxFloors: 12, speed: 0.0, loadKg: 0, loadPct: 0,
            motorTempC: 51, vibrationRms: 0.14, regenKwh: 12.4, doorCycles: 203910,
            safetyState: 'Mechanically Locked', alertFlag: 'Brake Harmonic Variance Detected',
            assignedTech: 'Field Crew Alpha-3 En Route', techEta: '11 min'
        },
        {
            id: 'FLT-FTS-09', building: 'Frankfurt Trade Spire', location: 'Frankfurt',
            carLabel: 'Car #09 • Ocean-X', status: 'STANDBY', position: 'Lobby (G)',
            floorNum: 0, maxFloors: 52, speed: 0.0, loadKg: 0, loadPct: 0,
            motorTempC: 31, vibrationRms: 0.01, regenKwh: 38.4, doorCycles: 95840,
            safetyState: '5G Dual Carrier Online', alertFlag: '', assignedTech: 'Next PM: Jan 14, 2027', techEta: ''
        }
    ];

    function readLS(key, fallback) {
        try {
            const raw = localStorage.getItem(key);
            if (!raw) {
                localStorage.setItem(key, JSON.stringify(fallback));
                return fallback;
            }
            const parsed = JSON.parse(raw);
            return Array.isArray(parsed) ? parsed : fallback;
        } catch (e) {
            return fallback;
        }
    }

    function writeLS(key, val) {
        try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
    }

    async function safeJson(res) {
        if (!res) return null;
        try {
            const text = await res.text();
            if (!text || text.trim().startsWith('<')) return null;
            return JSON.parse(text);
        } catch (e) {
            return null;
        }
    }

    function normalizeRole(role) {
        if (role === 'Dispatch & Triage Operator') return 'Dispatch & Triage Admin';
        return role || 'Super Administrator';
    }

    return {
        ROLE_PERMISSIONS,
        ALL_PERMISSIONS,
        normalizeRole,

        async checkServerStatus() {
            try {
                const res = await fetch(getApiUrl('health'), { method: 'GET', signal: AbortSignal.timeout(2200) });
                if (res.ok) {
                    const data = await safeJson(res);
                    if (data && data.server) return { online: true, ...data };
                }
            } catch (e) {}
            return { online: false, mode: 'local-sync' };
        },

        // --- QUERIES ---
        async getQueries() {
            try {
                const res = await fetch(getApiUrl('queries'), { method: 'GET', signal: AbortSignal.timeout(2500) });
                if (res.ok) {
                    const data = await safeJson(res);
                    const queries = Array.isArray(data) ? data : (data && Array.isArray(data.value) ? data.value : null);
                    if (queries) {
                        writeLS(STORAGE_KEY_QUERIES, queries);
                        return queries;
                    }
                }
            } catch (e) {}
            return readLS(STORAGE_KEY_QUERIES, SEED_QUERIES);
        },

        async trackQuery(ticketId) {
            const id = (ticketId || '').trim().toUpperCase();
            if (!id) return { success: false, message: 'Please enter a valid NYC-XXXXX tracking reference.' };
            try {
                const url = getApiUrl(`queries/track`) + (getApiUrl('queries/track').includes('?') ? `&id=${encodeURIComponent(id)}` : `?id=${encodeURIComponent(id)}`);
                const res = await fetch(url, { method: 'GET', signal: AbortSignal.timeout(2500) });
                const data = await safeJson(res);
                if (data) return data;
            } catch (e) {}

            // LocalStorage fallback (still redacts private email/phone/internal notes)
            const q = readLS(STORAGE_KEY_QUERIES, SEED_QUERIES).find(item => (item.id || '').toUpperCase() === id);
            if (!q) return { success: false, message: `No inquiry found matching ticket ID '${id}'.` };
            return {
                success: true,
                ticket: {
                    id: q.id, timestamp: q.timestamp, company: q.company,
                    buildingType: q.buildingType, elevatorType: q.elevatorType,
                    serviceType: q.serviceType, floors: q.floors, capacity: q.capacity,
                    speed: q.speed, urgency: q.urgency, estimatedBudget: q.estimatedBudget,
                    status: q.status, adminReply: q.operatorReply || ''
                }
            };
        },

        async submitQuery(formData) {
            const newId = 'NYC-' + Math.floor(10000 + Math.random() * 90000);
            const entry = {
                id: newId,
                timestamp: new Date().toISOString(),
                customerName: formData.customerName || 'Anonymous Client',
                email: formData.email || '',
                phone: formData.phone || '',
                company: formData.company || 'Private Project',
                buildingType: formData.buildingType || 'Commercial',
                elevatorType: formData.elevatorType || 'Nycon Ocean-X',
                floors: parseInt(formData.floors, 10) || 10,
                capacity: formData.capacity || 'Standard',
                speed: formData.speed || '2.5 m/s',
                urgency: formData.urgency || 'Medium',
                serviceType: formData.serviceType || 'New Installation',
                estimatedBudget: formData.estimatedBudget || 'TBD',
                message: formData.message || '',
                status: 'New',
                operatorNotes: 'Received via Nycon online portal. Pending engineering review.',
                operatorReply: ''
            };

            try {
                const res = await fetch(getApiUrl('queries'), {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(entry),
                    signal: AbortSignal.timeout(2500)
                });
                if (res.ok) {
                    const data = await safeJson(res);
                    if (data && data.success) {
                        const list = readLS(STORAGE_KEY_QUERIES, SEED_QUERIES);
                        list.unshift(data.query || entry);
                        writeLS(STORAGE_KEY_QUERIES, list);
                        return { success: true, query: data.query || entry };
                    }
                }
            } catch (e) {}

            const list = readLS(STORAGE_KEY_QUERIES, SEED_QUERIES);
            list.unshift(entry);
            writeLS(STORAGE_KEY_QUERIES, list);
            return { success: true, query: entry };
        },

        async updateQuery(id, updateFields) {
            const user = this.getOperatorInfo();
            const payload = { id, actor: user.name, actorRole: user.role, ...updateFields };
            try {
                const res = await fetch(getApiUrl('queries'), {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload),
                    signal: AbortSignal.timeout(2200)
                });
                if (res.ok) {
                    const data = await safeJson(res);
                    if (data && data.success) {
                        const list = readLS(STORAGE_KEY_QUERIES, SEED_QUERIES);
                        const item = list.find(q => q.id === id);
                        if (item) { Object.assign(item, updateFields); writeLS(STORAGE_KEY_QUERIES, list); }
                        return { success: true };
                    }
                }
            } catch (e) {}

            const list = readLS(STORAGE_KEY_QUERIES, SEED_QUERIES);
            const item = list.find(q => q.id === id);
            if (item) {
                Object.assign(item, updateFields);
                writeLS(STORAGE_KEY_QUERIES, list);
                return { success: true };
            }
            return { success: false, message: 'Inquiry not found' };
        },

        async deleteQuery(id) {
            try {
                await fetch(getApiUrl('queries'), {
                    method: 'DELETE',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ id }),
                    signal: AbortSignal.timeout(2200)
                });
            } catch (e) {}
            const list = readLS(STORAGE_KEY_QUERIES, SEED_QUERIES).filter(q => q.id !== id);
            writeLS(STORAGE_KEY_QUERIES, list);
            return { success: true };
        },

        // --- FLEET TELEMETRY ---
        async getFleet() {
            try {
                const res = await fetch(getApiUrl('fleet'), { method: 'GET', signal: AbortSignal.timeout(2200) });
                if (res.ok) {
                    const data = await safeJson(res);
                    const arr = Array.isArray(data) ? data : (data && Array.isArray(data.value) ? data.value : null);
                    if (arr && arr.length) {
                        writeLS(STORAGE_KEY_FLEET, arr);
                        return arr;
                    }
                }
            } catch (e) {}
            return readLS(STORAGE_KEY_FLEET, SEED_FLEET);
        },

        async updateFleetUnit(id, patchFields) {
            const user = this.getOperatorInfo();
            const payload = { id, actor: user.name, actorRole: user.role, ...patchFields };
            try {
                const res = await fetch(getApiUrl('fleet'), {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload),
                    signal: AbortSignal.timeout(2200)
                });
                if (res.ok) {
                    const data = await safeJson(res);
                    if (data && data.success && data.unit) {
                        const list = readLS(STORAGE_KEY_FLEET, SEED_FLEET);
                        const idx = list.findIndex(u => u.id === id);
                        if (idx >= 0) { list[idx] = data.unit; writeLS(STORAGE_KEY_FLEET, list); }
                        return { success: true, unit: data.unit };
                    }
                }
            } catch (e) {}

            const list = readLS(STORAGE_KEY_FLEET, SEED_FLEET);
            const item = list.find(u => u.id === id);
            if (item) {
                Object.assign(item, patchFields);
                writeLS(STORAGE_KEY_FLEET, list);
                return { success: true, unit: item };
            }
            return { success: false, message: 'Unit not found' };
        },

        // --- AUDIT TRAIL ---
        async getAuditLog() {
            try {
                const res = await fetch(getApiUrl('audit'), { method: 'GET', signal: AbortSignal.timeout(2200) });
                if (res.ok) {
                    const data = await safeJson(res);
                    if (Array.isArray(data)) {
                        writeLS(STORAGE_KEY_AUDIT, data);
                        return data;
                    }
                }
            } catch (e) {}
            return readLS(STORAGE_KEY_AUDIT, []);
        },

        async getStats() {
            try {
                const res = await fetch(getApiUrl('stats'), { method: 'GET', signal: AbortSignal.timeout(2200) });
                if (res.ok) {
                    const data = await safeJson(res);
                    if (data && data.totalQueries !== undefined) return data;
                }
            } catch (e) {}

            const queries = readLS(STORAGE_KEY_QUERIES, SEED_QUERIES);
            const fleet = readLS(STORAGE_KEY_FLEET, SEED_FLEET);
            return {
                totalQueries: queries.length,
                newQueries: queries.filter(q => q.status === 'New').length,
                urgentQueries: queries.filter(q => q.urgency === 'Emergency' || q.urgency === 'High').length,
                quotedQueries: queries.filter(q => q.status === 'Quoted').length,
                scheduledQueries: queries.filter(q => q.status === 'Scheduled').length,
                fleetStatus: '99.98% Operational',
                activeTractionUnits: 1420,
                activeHolds: fleet.filter(u => u.status === 'SERVICE HOLD').length,
                regenKwhToday: Number(fleet.reduce((acc, u) => acc + (Number(u.regenKwh) || 0), 0).toFixed(1)),
                averageResponseMinutes: 4.2
            };
        },

        // --- AUTHENTICATION & RBAC ---
        async login(username, password) {
            const u = (username || '').trim();
            const p = (password || '').trim();
            if (!u || !p) {
                return { success: false, message: 'Please enter both your Admin ID and password.' };
            }

            try {
                const res = await fetch(getApiUrl('admin/login'), {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ username: u, password: p }),
                    signal: AbortSignal.timeout(2500)
                });
                const data = await safeJson(res);
                if (res.ok && data && data.success) {
                    const role = normalizeRole(data.role);
                    const userObj = {
                        name: data.operator || 'System Administrator',
                        username: data.username || u,
                        callsign: (data.username || u).toUpperCase(),
                        station: data.station || 'Nycon Central Core Matrix',
                        role,
                        permissions: data.permissions || ROLE_PERMISSIONS[role] || FULL_PERMS
                    };
                    sessionStorage.setItem(STORAGE_KEY_TOKEN, data.token || ('NYC_TOKEN_' + Date.now()));
                    sessionStorage.setItem(STORAGE_KEY_USER, JSON.stringify(userObj));
                    return { success: true, token: data.token, user: userObj };
                }
                if (res.status === 401 && data && data.message) {
                    return { success: false, message: data.message };
                }
            } catch (e) {}

            // No hardcoded client-side passwords in static/public mode.
            // Use the local server (server.ps1), PHP backend (api.php), or Firebase Auth when configured.
            return {
                success: false,
                message: 'Authentication backend unavailable in static mode. Run the local server or connect a live auth backend.'
            };
        },

        async switchAdminSession(username) {
            const cleanUser = (username || '').trim().toLowerCase();
            try {
                const res = await fetch(getApiUrl('admins/switch'), {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ username: cleanUser }),
                    signal: AbortSignal.timeout(2500)
                });
                const data = await safeJson(res);
                if (res.ok && data && data.success) {
                    const role = normalizeRole(data.role);
                    const userObj = {
                        name: data.operator,
                        username: data.username,
                        callsign: data.username.toUpperCase(),
                        station: data.station || 'Nycon Central Core Matrix',
                        role,
                        permissions: data.permissions || ROLE_PERMISSIONS[role] || DISPATCH_PERMS
                    };
                    sessionStorage.setItem(STORAGE_KEY_TOKEN, data.token);
                    sessionStorage.setItem(STORAGE_KEY_USER, JSON.stringify(userObj));
                    return { success: true, user: userObj };
                }
            } catch (e) {}

            const acc = readLS(STORAGE_KEY_ACCOUNTS, DEFAULT_ACCOUNTS).find(a => (a.username || '').toLowerCase() === cleanUser);
            if (!acc) return { success: false, message: 'Account not found.' };
            const role = normalizeRole(acc.role);
            const userObj = {
                name: acc.name, username: acc.username, callsign: acc.username.toUpperCase(),
                station: acc.station || 'Regional Desk', role,
                permissions: acc.permissions || ROLE_PERMISSIONS[role] || DISPATCH_PERMS
            };
            sessionStorage.setItem(STORAGE_KEY_TOKEN, 'NYC_SWITCH_' + Date.now());
            sessionStorage.setItem(STORAGE_KEY_USER, JSON.stringify(userObj));
            return { success: true, user: userObj };
        },

        async loginWithPasskey(passkey) {
            if (!passkey) return { success: false, message: 'No passkey provided.' };
            const cleanKey = passkey.trim();

            try {
                const res = await fetch(getApiUrl('passes/verify'), {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ passkey: cleanKey }),
                    signal: AbortSignal.timeout(2500)
                });
                const data = await safeJson(res);
                if (res.ok && data && data.success && data.pass) {
                    const role = normalizeRole(data.role || data.pass.role);
                    const userObj = {
                        name: data.operator || data.pass.name,
                        username: data.pass.id,
                        callsign: data.pass.id,
                        station: data.station || 'Delegated Terminal',
                        role,
                        permissions: data.permissions || data.pass.permissions || ROLE_PERMISSIONS[role] || [],
                        passkey: data.pass.passkey,
                        expiresAt: data.pass.expiresAt,
                        isPass: true
                    };
                    sessionStorage.setItem(STORAGE_KEY_TOKEN, data.token || ('NYC_PASS_' + Date.now()));
                    sessionStorage.setItem(STORAGE_KEY_USER, JSON.stringify(userObj));
                    return { success: true, token: data.token, user: userObj };
                }
                if (data && data.message) return { success: false, message: data.message };
            } catch (e) {}

            const pass = readLS(STORAGE_KEY_PASSES, DEFAULT_PASSES).find(p => p.passkey === cleanKey || p.id === cleanKey);
            if (!pass) return { success: false, message: 'Invalid Access Pass token.' };
            if (pass.status === 'Revoked') return { success: false, message: 'This Access Pass has been revoked by an administrator.' };
            if (pass.expiresAt && new Date(pass.expiresAt) < new Date()) return { success: false, message: 'This Access Pass has expired.' };

            const role = normalizeRole(pass.role);
            const userObj = {
                name: pass.name, username: pass.id, callsign: pass.id, station: 'Delegated Terminal',
                role, permissions: pass.permissions || ROLE_PERMISSIONS[role] || [],
                passkey: pass.passkey, expiresAt: pass.expiresAt, isPass: true
            };
            sessionStorage.setItem(STORAGE_KEY_TOKEN, 'NYC_PASS_TOKEN_' + Date.now());
            sessionStorage.setItem(STORAGE_KEY_USER, JSON.stringify(userObj));
            return { success: true, user: userObj };
        },

        grantDirectAccess(role = 'Super Administrator', name = 'Direct Access Admin', customPermissions = null) {
            const normRole = normalizeRole(role);
            const token = 'NYC_DIRECT_' + Date.now();
            const perms = customPermissions || ROLE_PERMISSIONS[normRole] || FULL_PERMS;
            const userObj = {
                name, username: 'direct_admin', callsign: 'NYCON-DIRECT',
                station: 'Authorized Workstation', role: normRole, permissions: perms, isDirect: true
            };
            sessionStorage.setItem(STORAGE_KEY_TOKEN, token);
            sessionStorage.setItem(STORAGE_KEY_USER, JSON.stringify(userObj));
            return { success: true, token, user: userObj };
        },

        isLoggedIn() {
            return !!sessionStorage.getItem(STORAGE_KEY_TOKEN);
        },

        getOperatorInfo() {
            try {
                const user = JSON.parse(sessionStorage.getItem(STORAGE_KEY_USER));
                if (user) {
                    user.role = normalizeRole(user.role);
                    if (!Array.isArray(user.permissions)) {
                        user.permissions = ROLE_PERMISSIONS[user.role] || FULL_PERMS;
                    }
                    return user;
                }
            } catch (e) {}
            return {
                name: 'Nycon Administrator', callsign: 'NYCON-ADMIN-1',
                role: 'Super Administrator', permissions: FULL_PERMS, station: 'Nycon Central Core'
            };
        },

        hasPermission(permKey) {
            const user = this.getOperatorInfo();
            if (!user) return false;
            if (user.role === 'Super Administrator') return true;
            return Array.isArray(user.permissions) && user.permissions.includes(permKey);
        },

        getCurrentPermissions() {
            const user = this.getOperatorInfo();
            return (user && Array.isArray(user.permissions)) ? user.permissions : FULL_PERMS;
        },

        logout() {
            sessionStorage.removeItem(STORAGE_KEY_TOKEN);
            sessionStorage.removeItem(STORAGE_KEY_USER);
        },

        // --- PASSES & ACCOUNTS ---
        async getAccessPasses() {
            try {
                const res = await fetch(getApiUrl('passes'), { method: 'GET', signal: AbortSignal.timeout(2500) });
                if (res.ok) {
                    const data = await safeJson(res);
                    const passes = Array.isArray(data) ? data : (data && Array.isArray(data.value) ? data.value : null);
                    if (passes) { writeLS(STORAGE_KEY_PASSES, passes); return passes; }
                }
            } catch (e) {}
            return readLS(STORAGE_KEY_PASSES, DEFAULT_PASSES);
        },

        async createAccessPass({ name, role, durationHours = 24, permissions = null, notes = '' }) {
            const normRole = normalizeRole(role);
            const perms = permissions || ROLE_PERMISSIONS[normRole] || DISPATCH_PERMS;
            const payload = {
                name: name || 'Delegated Admin', role: normRole,
                durationHours: parseInt(durationHours, 10), permissions: perms, notes: notes || 'Delegated access pass'
            };
            try {
                const res = await fetch(getApiUrl('passes'), {
                    method: 'POST', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload), signal: AbortSignal.timeout(2500)
                });
                if (res.ok) {
                    const data = await safeJson(res);
                    if (data && data.pass) {
                        const list = readLS(STORAGE_KEY_PASSES, DEFAULT_PASSES);
                        list.unshift(data.pass); writeLS(STORAGE_KEY_PASSES, list);
                        return data.pass;
                    }
                }
            } catch (e) {}

            const passes = readLS(STORAGE_KEY_PASSES, DEFAULT_PASSES);
            const randSuffix = Math.random().toString(36).substring(2, 8).toUpperCase();
            const newPass = {
                id: 'PASS-' + Math.floor(1000 + Math.random() * 9000),
                passkey: 'NYC-PASS-' + randSuffix + '-' + Math.floor(100 + Math.random() * 900),
                name: payload.name, role: payload.role, permissions: perms,
                createdAt: new Date().toISOString(),
                expiresAt: payload.durationHours === 0
                    ? new Date(Date.now() + 86400000 * 365 * 5).toISOString()
                    : new Date(Date.now() + payload.durationHours * 3600000).toISOString(),
                status: 'Active', notes: payload.notes
            };
            passes.unshift(newPass); writeLS(STORAGE_KEY_PASSES, passes);
            return newPass;
        },

        async revokeAccessPass(id) {
            try {
                const res = await fetch(getApiUrl('passes'), {
                    method: 'PATCH', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ id }), signal: AbortSignal.timeout(2200)
                });
                if (res.ok) {
                    const data = await safeJson(res);
                    if (data && data.status) {
                        const list = readLS(STORAGE_KEY_PASSES, DEFAULT_PASSES);
                        const t = list.find(p => p.id === id || p.passkey === id);
                        if (t) { t.status = data.status; writeLS(STORAGE_KEY_PASSES, list); }
                        return { success: true, status: data.status };
                    }
                }
            } catch (e) {}
            const list = readLS(STORAGE_KEY_PASSES, DEFAULT_PASSES);
            const t = list.find(p => p.id === id || p.passkey === id);
            if (t) { t.status = t.status === 'Revoked' ? 'Active' : 'Revoked'; writeLS(STORAGE_KEY_PASSES, list); return { success: true, status: t.status }; }
            return { success: false, message: 'Pass not found' };
        },

        async deleteAccessPass(id) {
            try {
                await fetch(getApiUrl('passes'), {
                    method: 'DELETE', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ id }), signal: AbortSignal.timeout(2200)
                });
            } catch (e) {}
            writeLS(STORAGE_KEY_PASSES, readLS(STORAGE_KEY_PASSES, DEFAULT_PASSES).filter(p => p.id !== id && p.passkey !== id));
            return { success: true };
        },

        async getAdminAccounts() {
            try {
                const res = await fetch(getApiUrl('admins'), { method: 'GET', signal: AbortSignal.timeout(2500) });
                if (res.ok) {
                    const data = await safeJson(res);
                    const arr = Array.isArray(data) ? data : (data && Array.isArray(data.value) ? data.value : null);
                    if (arr) { writeLS(STORAGE_KEY_ACCOUNTS, arr); return arr; }
                }
            } catch (e) {}
            return readLS(STORAGE_KEY_ACCOUNTS, DEFAULT_ACCOUNTS);
        },

        async createAdminAccount({ name, username, password, role = 'Dispatch & Triage Admin', permissions = null, station = 'Regional Station' }) {
            const cleanUser = (username || '').trim().toLowerCase();
            const normRole = normalizeRole(role);
            const perms = permissions || ROLE_PERMISSIONS[normRole] || DISPATCH_PERMS;
            if (!cleanUser || !password) return { success: false, message: 'Admin ID and password are required.' };

            const payload = { name: name || ('Admin ' + cleanUser), username: cleanUser, password, role: normRole, permissions: perms, station };
            try {
                const res = await fetch(getApiUrl('admins'), {
                    method: 'POST', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload), signal: AbortSignal.timeout(2500)
                });
                const data = await safeJson(res);
                if (res.ok && data && data.admin) {
                    const accs = readLS(STORAGE_KEY_ACCOUNTS, DEFAULT_ACCOUNTS);
                    accs.push(data.admin); writeLS(STORAGE_KEY_ACCOUNTS, accs);
                    return { success: true, account: data.admin };
                }
                if (data && data.message) return { success: false, message: data.message };
            } catch (e) {}

            const accs = readLS(STORAGE_KEY_ACCOUNTS, DEFAULT_ACCOUNTS);
            if (accs.some(a => a.username.toLowerCase() === cleanUser)) return { success: false, message: 'An account with this Admin ID already exists.' };
            const newAcc = { id: 'ADM-' + Math.floor(100 + Math.random() * 900), name: payload.name, username: cleanUser, password: '••••••••', role: normRole, permissions: perms, station, createdAt: new Date().toISOString() };
            accs.push(newAcc); writeLS(STORAGE_KEY_ACCOUNTS, accs);
            return { success: true, account: newAcc };
        },

        async deleteAdminAccount(username) {
            const cleanUser = (username || '').trim().toLowerCase();
            if (cleanUser === 'admin') return { success: false, message: 'Cannot delete primary root admin account.' };
            try {
                await fetch(getApiUrl('admins'), {
                    method: 'DELETE', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ username: cleanUser }), signal: AbortSignal.timeout(2200)
                });
            } catch (e) {}
            writeLS(STORAGE_KEY_ACCOUNTS, readLS(STORAGE_KEY_ACCOUNTS, DEFAULT_ACCOUNTS).filter(a => a.username.toLowerCase() !== cleanUser));
            return { success: true };
        }
    };
})();
window.VertexAPI = VertexAPI;
