/**
 * NYCON ENGINEERS — ENTERPRISE API CLIENT, RBAC PERMISSIONS & FIREBASE CLOUD ENGINE
 * Primary Cloud Backend: Firebase Authentication + Cloud Firestore (when configured & loaded).
 * Fallback Backends: Local PowerShell Server (5050), InfinityFree PHP (api.php), or offline localStorage.
 * Never embeds hardcoded admin passwords or passkeys.
 * Motto: "Service Before Self"
 */

const VertexAPI = (function () {
    function fb() {
        return (window.NyconFirebase && window.NyconFirebase.ready) ? window.NyconFirebase : null;
    }

    function isFirebaseMode() {
        return !!fb();
    }

    function getApiUrl(endpoint) {
        const hostname = window.location.hostname || '';
        const port = window.location.port || '';
        const isLocal = hostname === '127.0.0.1' || hostname === 'localhost' || port === '5050';
        if (isLocal) return `/api/${endpoint}`;
        if (!window.location.protocol.startsWith('http')) return `http://127.0.0.1:5050/api/${endpoint}`;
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
        'Dispatch & Triage Operator': DISPATCH_PERMS,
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

    const VALID_URGENCY = ['Low', 'Medium', 'High', 'Emergency'];
    const VALID_STATUS  = ['New', 'Under Review', 'Quoted', 'Scheduled', 'Closed'];

    const DEFAULT_ACCOUNTS = [];
    const DEFAULT_PASSES   = [];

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

    function clampStr(val, maxLen, fallback = '') {
        const s = (val === null || val === undefined) ? fallback : String(val).trim();
        return s.length > maxLen ? s.slice(0, maxLen) : s;
    }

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
        return role || 'Dispatch & Triage Admin';
    }

    async function writeAuditFirebase(category, action, target) {
        const ctx = fb();
        if (!ctx || !ctx.auth.currentUser) return;
        const user = getStoredUser() || {};
        const evId = 'AUD-' + Date.now() + '-' + Math.floor(100 + Math.random() * 900);
        try {
            await ctx.db.collection('audit_log').doc(evId).set({
                id: evId,
                timestamp: new Date().toISOString(),
                actor: clampStr(user.name || ctx.auth.currentUser.email || 'Admin', 120),
                actorUid: ctx.auth.currentUser.uid,
                role: clampStr(user.role || 'Admin', 80),
                category: ['SECURITY', 'DISPATCH', 'TELEMETRY', 'INQUIRY', 'SYSTEM'].includes(category) ? category : 'SYSTEM',
                action: clampStr(action, 500),
                target: clampStr(target || '', 120)
            });
        } catch (e) {
            console.warn('Audit log write skipped:', e.message);
        }
    }

    function getStoredUser() {
        try { return JSON.parse(sessionStorage.getItem(STORAGE_KEY_USER)); } catch (e) { return null; }
    }

    async function loadAdminProfileFromFirebase(firebaseUser) {
        const ctx = fb();
        if (!ctx || !firebaseUser) return null;
        const docSnap = await ctx.db.collection('admins').doc(firebaseUser.uid).get();
        if (!docSnap.exists) return null;
        const data = docSnap.data();
        if (!data || data.active !== true) return null;
        const role = normalizeRole(data.role);
        return {
            id: data.id || firebaseUser.uid.slice(0, 8),
            uid: firebaseUser.uid,
            name: data.name || firebaseUser.email,
            email: data.email || firebaseUser.email,
            username: data.username || (firebaseUser.email || '').split('@')[0],
            callsign: (data.username || (firebaseUser.email || '').split('@')[0]).toUpperCase(),
            station: data.station || 'Nycon Central Core Matrix',
            role,
            permissions: Array.isArray(data.permissions) ? data.permissions : (ROLE_PERMISSIONS[role] || [])
        };
    }

    function saveSession(token, userObj) {
        sessionStorage.setItem(STORAGE_KEY_TOKEN, token);
        sessionStorage.setItem(STORAGE_KEY_USER, JSON.stringify(userObj));
    }

    function clearSession() {
        sessionStorage.removeItem(STORAGE_KEY_TOKEN);
        sessionStorage.removeItem(STORAGE_KEY_USER);
    }

    let authReadyPromise = null;

    return {
        ROLE_PERMISSIONS,
        ALL_PERMISSIONS,
        normalizeRole,
        isFirebaseMode,

        async waitForAuth() {
            const ctx = fb();
            if (!ctx) return this.isLoggedIn();
            if (!authReadyPromise) {
                authReadyPromise = new Promise((resolve) => {
                    const unsub = ctx.auth.onAuthStateChanged(async (user) => {
                        unsub();
                        if (user) {
                            try {
                                const profile = await loadAdminProfileFromFirebase(user);
                                if (profile) {
                                    saveSession(user.uid, profile);
                                    resolve(true);
                                    return;
                                }
                            } catch (e) {
                                console.warn('Admin profile check failed:', e.message);
                            }
                            await ctx.auth.signOut().catch(() => {});
                            clearSession();
                            resolve(false);
                        } else {
                            clearSession();
                            resolve(false);
                        }
                    });
                });
            }
            return authReadyPromise;
        },

        async checkServerStatus() {
            if (isFirebaseMode()) {
                return { online: true, mode: 'firebase', server: 'Firebase Cloud Firestore' };
            }
            try {
                const res = await fetch(getApiUrl('health'), { method: 'GET', signal: AbortSignal.timeout(2200) });
                if (res.ok) {
                    const data = await safeJson(res);
                    if (data && data.server) return { online: true, mode: 'local-api', ...data };
                }
            } catch (e) {}
            return { online: false, mode: 'local-sync' };
        },

        // --- QUERIES ---
        async getQueries() {
            const ctx = fb();
            if (ctx) {
                const snap = await ctx.db.collection('inquiries').get();
                const items = [];
                snap.forEach(doc => items.push({ id: doc.id, ...doc.data() }));
                items.sort((a, b) => String(b.timestamp || '').localeCompare(String(a.timestamp || '')));
                return items;
            }
            try {
                const res = await fetch(getApiUrl('queries'), { method: 'GET', signal: AbortSignal.timeout(2500) });
                if (res.ok) {
                    const data = await safeJson(res);
                    const queries = Array.isArray(data) ? data : (data && Array.isArray(data.value) ? data.value : null);
                    if (queries) { writeLS(STORAGE_KEY_QUERIES, queries); return queries; }
                }
            } catch (e) {}
            return readLS(STORAGE_KEY_QUERIES, SEED_QUERIES);
        },

        async trackQuery(ticketId) {
            const id = (ticketId || '').trim().toUpperCase();
            if (!id) return { success: false, message: 'Please enter a valid NYC-XXXXX tracking reference.' };

            const ctx = fb();
            if (ctx) {
                try {
                    const snap = await ctx.db.collection('public_tickets').doc(id).get();
                    if (!snap.exists) {
                        return { success: false, message: `No inquiry found matching ticket ID '${id}'.` };
                    }
                    return { success: true, ticket: snap.data() };
                } catch (e) {
                    return { success: false, message: 'Unable to look up ticket right now. Please try again.' };
                }
            }

            try {
                const url = getApiUrl('queries/track') + (getApiUrl('queries/track').includes('?') ? `&id=${encodeURIComponent(id)}` : `?id=${encodeURIComponent(id)}`);
                const res = await fetch(url, { method: 'GET', signal: AbortSignal.timeout(2500) });
                const data = await safeJson(res);
                if (data) return data;
            } catch (e) {}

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
            const nowIso = new Date().toISOString();
            const floorsInt = Math.min(200, Math.max(1, parseInt(formData.floors, 10) || 1));
            const urgencyVal = VALID_URGENCY.includes(formData.urgency) ? formData.urgency : 'Medium';

            const entry = {
                id: newId,
                timestamp: nowIso,
                customerName: clampStr(formData.customerName, 120, 'Client Inquiry'),
                email: clampStr(formData.email, 160, ''),
                phone: clampStr(formData.phone, 40, ''),
                company: clampStr(formData.company, 160, 'Private Project'),
                buildingType: clampStr(formData.buildingType, 100, 'Commercial'),
                elevatorType: clampStr(formData.elevatorType, 120, 'Nycon Ocean-X'),
                floors: floorsInt,
                capacity: clampStr(formData.capacity, 80, 'Standard'),
                speed: clampStr(formData.speed, 40, '2.5 m/s'),
                urgency: urgencyVal,
                serviceType: clampStr(formData.serviceType, 100, 'New Installation'),
                estimatedBudget: clampStr(formData.estimatedBudget, 80, 'TBD'),
                message: clampStr(formData.message, 3000, ''),
                status: 'New',
                operatorNotes: 'Received via Nycon online portal. Pending engineering review.',
                operatorReply: ''
            };

            const ctx = fb();
            if (ctx) {
                try {
                    const publicMirror = {
                        id: entry.id,
                        timestamp: entry.timestamp,
                        company: entry.company,
                        buildingType: entry.buildingType,
                        elevatorType: entry.elevatorType,
                        serviceType: entry.serviceType,
                        floors: entry.floors,
                        capacity: entry.capacity,
                        speed: entry.speed,
                        urgency: entry.urgency,
                        estimatedBudget: entry.estimatedBudget,
                        status: 'New',
                        adminReply: ''
                    };
                    const batch = ctx.db.batch();
                    batch.set(ctx.db.collection('inquiries').doc(newId), entry);
                    batch.set(ctx.db.collection('public_tickets').doc(newId), publicMirror);
                    await batch.commit();
                    return { success: true, query: entry };
                } catch (e) {
                    console.error('Firestore submitQuery error:', e);
                    return { success: false, message: e.message || 'Submission failed.' };
                }
            }

            try {
                const res = await fetch(getApiUrl('queries'), {
                    method: 'POST', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(entry), signal: AbortSignal.timeout(2500)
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
            const ctx = fb();
            if (ctx) {
                try {
                    const inqPatch = {};
                    const pubPatch = {};
                    if (updateFields.status !== undefined && VALID_STATUS.includes(updateFields.status) && this.hasPermission('queries:edit')) {
                        inqPatch.status = updateFields.status;
                        pubPatch.status = updateFields.status;
                    }
                    if (updateFields.operatorNotes !== undefined && this.hasPermission('queries:edit')) {
                        inqPatch.operatorNotes = clampStr(updateFields.operatorNotes, 4000, '');
                    }
                    if (updateFields.operatorReply !== undefined && this.hasPermission('queries:reply')) {
                        inqPatch.operatorReply = clampStr(updateFields.operatorReply, 4000, '');
                        pubPatch.adminReply = inqPatch.operatorReply;
                    }
                    if (!Object.keys(inqPatch).length) {
                        return { success: false, message: 'No permitted fields to update.' };
                    }
                    const batch = ctx.db.batch();
                    batch.update(ctx.db.collection('inquiries').doc(id), inqPatch);
                    if (Object.keys(pubPatch).length) {
                        batch.update(ctx.db.collection('public_tickets').doc(id), pubPatch);
                    }
                    await batch.commit();
                    await writeAuditFirebase('DISPATCH', `Updated ticket ${id}` + (inqPatch.status ? ` status to '${inqPatch.status}'` : ''), id);
                    return { success: true };
                } catch (e) {
                    return { success: false, message: e.message || 'Update denied by security rules.' };
                }
            }

            const user = this.getOperatorInfo();
            const payload = { id, actor: user.name, actorRole: user.role, ...updateFields };
            try {
                const res = await fetch(getApiUrl('queries'), {
                    method: 'PATCH', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload), signal: AbortSignal.timeout(2200)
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
            if (item) { Object.assign(item, updateFields); writeLS(STORAGE_KEY_QUERIES, list); return { success: true }; }
            return { success: false, message: 'Inquiry not found' };
        },

        async deleteQuery(id) {
            const ctx = fb();
            if (ctx) {
                try {
                    const batch = ctx.db.batch();
                    batch.delete(ctx.db.collection('inquiries').doc(id));
                    batch.delete(ctx.db.collection('public_tickets').doc(id));
                    await batch.commit();
                    await writeAuditFirebase('DISPATCH', `Deleted ticket ${id}`, id);
                    return { success: true };
                } catch (e) {
                    return { success: false, message: e.message || 'Delete denied.' };
                }
            }

            try {
                await fetch(getApiUrl('queries'), {
                    method: 'DELETE', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ id }), signal: AbortSignal.timeout(2200)
                });
            } catch (e) {}
            writeLS(STORAGE_KEY_QUERIES, readLS(STORAGE_KEY_QUERIES, SEED_QUERIES).filter(q => q.id !== id));
            return { success: true };
        },

        // --- FLEET TELEMETRY ---
        async getFleet() {
            const ctx = fb();
            if (ctx) {
                const snap = await ctx.db.collection('fleet').get();
                const items = [];
                snap.forEach(doc => items.push({ id: doc.id, ...doc.data() }));
                return items;
            }
            try {
                const res = await fetch(getApiUrl('fleet'), { method: 'GET', signal: AbortSignal.timeout(2200) });
                if (res.ok) {
                    const data = await safeJson(res);
                    const arr = Array.isArray(data) ? data : (data && Array.isArray(data.value) ? data.value : null);
                    if (arr && arr.length) { writeLS(STORAGE_KEY_FLEET, arr); return arr; }
                }
            } catch (e) {}
            return readLS(STORAGE_KEY_FLEET, SEED_FLEET);
        },

        async updateFleetUnit(id, patchFields) {
            const ctx = fb();
            if (ctx) {
                try {
                    const allowed = ['status','position','floorNum','speed','loadKg','loadPct','motorTempC','vibrationRms','regenKwh','doorCycles','safetyState','alertFlag','assignedTech','techEta'];
                    const clean = { updatedAt: new Date().toISOString() };
                    allowed.forEach(k => { if (patchFields[k] !== undefined) clean[k] = patchFields[k]; });
                    await ctx.db.collection('fleet').doc(id).update(clean);
                    await writeAuditFirebase('TELEMETRY', patchFields.actionNote || `Updated telemetry state for ${id}`, id);
                    const doc = await ctx.db.collection('fleet').doc(id).get();
                    return { success: true, unit: { id: doc.id, ...doc.data() } };
                } catch (e) {
                    return { success: false, message: e.message || 'Telemetry update denied.' };
                }
            }

            const user = this.getOperatorInfo();
            const payload = { id, actor: user.name, actorRole: user.role, ...patchFields };
            try {
                const res = await fetch(getApiUrl('fleet'), {
                    method: 'PATCH', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload), signal: AbortSignal.timeout(2200)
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
            if (item) { Object.assign(item, patchFields); writeLS(STORAGE_KEY_FLEET, list); return { success: true, unit: item }; }
            return { success: false, message: 'Unit not found' };
        },

        // --- AUDIT TRAIL ---
        async getAuditLog() {
            const ctx = fb();
            if (ctx) {
                const snap = await ctx.db.collection('audit_log').get();
                const items = [];
                snap.forEach(doc => items.push({ id: doc.id, ...doc.data() }));
                items.sort((a, b) => String(b.timestamp || '').localeCompare(String(a.timestamp || '')));
                return items;
            }
            try {
                const res = await fetch(getApiUrl('audit'), { method: 'GET', signal: AbortSignal.timeout(2200) });
                if (res.ok) {
                    const data = await safeJson(res);
                    if (Array.isArray(data)) { writeLS(STORAGE_KEY_AUDIT, data); return data; }
                }
            } catch (e) {}
            return readLS(STORAGE_KEY_AUDIT, []);
        },

        async getStats() {
            if (isFirebaseMode()) {
                try {
                    const [queries, fleet] = await Promise.all([this.getQueries(), this.getFleet()]);
                    return {
                        totalQueries: queries.length,
                        newQueries: queries.filter(q => q.status === 'New').length,
                        urgentQueries: queries.filter(q => q.urgency === 'Emergency' || q.urgency === 'High').length,
                        quotedQueries: queries.filter(q => q.status === 'Quoted').length,
                        scheduledQueries: queries.filter(q => q.status === 'Scheduled').length,
                        fleetStatus: '99.98% Operational',
                        activeHolds: fleet.filter(u => u.status === 'SERVICE HOLD').length,
                        regenKwhToday: Number(fleet.reduce((acc, u) => acc + (Number(u.regenKwh) || 0), 0).toFixed(1))
                    };
                } catch (e) {
                    return { totalQueries: 0, newQueries: 0, urgentQueries: 0, regenKwhToday: 0 };
                }
            }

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
            if (!u || !p) return { success: false, message: 'Please enter both your Admin email and password.' };

            const ctx = fb();
            if (ctx) {
                try {
                    const cred = await ctx.auth.signInWithEmailAndPassword(u, p);
                    const profile = await loadAdminProfileFromFirebase(cred.user);
                    if (!profile) {
                        await ctx.auth.signOut().catch(() => {});
                        clearSession();
                        return { success: false, message: 'Access Denied: This account is not registered as an active Nycon Admin.' };
                    }
                    saveSession(cred.user.uid, profile);
                    authReadyPromise = Promise.resolve(true);
                    await writeAuditFirebase('SECURITY', 'Authenticated into Admin Command Matrix', profile.email);
                    return { success: true, token: cred.user.uid, user: profile };
                } catch (e) {
                    const code = e && e.code ? e.code : '';
                    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found' || code === 'auth/invalid-email') {
                        return { success: false, message: 'Access Denied: Invalid Admin email or password.' };
                    }
                    if (code === 'auth/too-many-requests') {
                        return { success: false, message: 'Too many failed attempts. Please wait a few minutes and retry.' };
                    }
                    return { success: false, message: e.message || 'Authentication failed.' };
                }
            }

            try {
                const res = await fetch(getApiUrl('admin/login'), {
                    method: 'POST', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ username: u, password: p }), signal: AbortSignal.timeout(2500)
                });
                const data = await safeJson(res);
                if (res.ok && data && data.success) {
                    const role = normalizeRole(data.role);
                    const userObj = {
                        name: data.operator || 'System Administrator',
                        username: data.username || u,
                        callsign: (data.username || u).toUpperCase(),
                        station: data.station || 'Nycon Central Core Matrix',
                        role, permissions: data.permissions || ROLE_PERMISSIONS[role] || FULL_PERMS
                    };
                    saveSession(data.token || ('NYC_TOKEN_' + Date.now()), userObj);
                    return { success: true, token: data.token, user: userObj };
                }
                if (res.status === 401 && data && data.message) return { success: false, message: data.message };
            } catch (e) {}

            return {
                success: false,
                message: 'Authentication backend unavailable. Run the local server or ensure Firebase Auth is configured.'
            };
        },

        async switchAdminSession(username) {
            if (isFirebaseMode()) {
                return { success: false, message: 'Cloud mode requires signing in with that account\'s real email and password.' };
            }
            const cleanUser = (username || '').trim().toLowerCase();
            try {
                const res = await fetch(getApiUrl('admins/switch'), {
                    method: 'POST', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ username: cleanUser }), signal: AbortSignal.timeout(2500)
                });
                const data = await safeJson(res);
                if (res.ok && data && data.success) {
                    const role = normalizeRole(data.role);
                    const userObj = {
                        name: data.operator, username: data.username, callsign: data.username.toUpperCase(),
                        station: data.station || 'Nycon Central Core Matrix', role,
                        permissions: data.permissions || ROLE_PERMISSIONS[role] || DISPATCH_PERMS
                    };
                    saveSession(data.token, userObj);
                    return { success: true, user: userObj };
                }
            } catch (e) {}
            return { success: false, message: 'Session switch unavailable.' };
        },

        async loginWithPasskey(passkey) {
            if (isFirebaseMode()) {
                return { success: false, message: 'Magic pass links are disabled in cloud mode. Please sign in with your Firebase Admin email and password.' };
            }
            if (!passkey) return { success: false, message: 'No passkey provided.' };
            const cleanKey = passkey.trim();
            try {
                const res = await fetch(getApiUrl('passes/verify'), {
                    method: 'POST', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ passkey: cleanKey }), signal: AbortSignal.timeout(2500)
                });
                const data = await safeJson(res);
                if (res.ok && data && data.success && data.pass) {
                    const role = normalizeRole(data.role || data.pass.role);
                    const userObj = {
                        name: data.operator || data.pass.name, username: data.pass.id, callsign: data.pass.id,
                        station: data.station || 'Delegated Terminal', role,
                        permissions: data.permissions || data.pass.permissions || ROLE_PERMISSIONS[role] || [],
                        passkey: data.pass.passkey, expiresAt: data.pass.expiresAt, isPass: true
                    };
                    saveSession(data.token || ('NYC_PASS_' + Date.now()), userObj);
                    return { success: true, token: data.token, user: userObj };
                }
                if (data && data.message) return { success: false, message: data.message };
            } catch (e) {}
            return { success: false, message: 'Pass verification unavailable.' };
        },

        grantDirectAccess(role = 'Super Administrator', name = 'Direct Access Admin', customPermissions = null) {
            if (isFirebaseMode()) {
                return { success: false, message: 'Direct grants are disabled in cloud mode.' };
            }
            const normRole = normalizeRole(role);
            const token = 'NYC_DIRECT_' + Date.now();
            const perms = customPermissions || ROLE_PERMISSIONS[normRole] || FULL_PERMS;
            const userObj = {
                name, username: 'direct_admin', callsign: 'NYCON-DIRECT',
                station: 'Authorized Workstation', role: normRole, permissions: perms, isDirect: true
            };
            saveSession(token, userObj);
            return { success: true, token, user: userObj };
        },

        isLoggedIn() {
            const ctx = fb();
            if (ctx) return !!(ctx.auth.currentUser && sessionStorage.getItem(STORAGE_KEY_TOKEN));
            return !!sessionStorage.getItem(STORAGE_KEY_TOKEN);
        },

        getOperatorInfo() {
            const user = getStoredUser();
            if (user) {
                user.role = normalizeRole(user.role);
                if (!Array.isArray(user.permissions)) {
                    user.permissions = ROLE_PERMISSIONS[user.role] || [];
                }
                return user;
            }
            return {
                name: 'Guest', callsign: 'UNAUTH',
                role: 'Auditor / Read-Only', permissions: [], station: '—'
            };
        },

        hasPermission(permKey) {
            const user = getStoredUser();
            if (!user) return false;
            if (normalizeRole(user.role) === 'Super Administrator') return true;
            return Array.isArray(user.permissions) && user.permissions.includes(permKey);
        },

        getCurrentPermissions() {
            const user = getStoredUser();
            return (user && Array.isArray(user.permissions)) ? user.permissions : [];
        },

        async logout() {
            const ctx = fb();
            if (ctx && ctx.auth.currentUser) {
                await writeAuditFirebase('SECURITY', 'Disconnected Admin session', ctx.auth.currentUser.email || '').catch(() => {});
                await ctx.auth.signOut().catch(() => {});
            }
            clearSession();
            authReadyPromise = Promise.resolve(false);
        },

        // --- PASSES & ACCOUNTS ---
        async getAccessPasses() {
            const ctx = fb();
            if (ctx) {
                const snap = await ctx.db.collection('access_passes').get();
                const items = [];
                snap.forEach(doc => items.push({ id: doc.id, ...doc.data() }));
                items.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
                return items;
            }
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
            const randSuffix = Math.random().toString(36).substring(2, 8).toUpperCase();
            const newPass = {
                id: 'PASS-' + Math.floor(1000 + Math.random() * 9000),
                passkey: 'NYC-PASS-' + randSuffix + '-' + Math.floor(100 + Math.random() * 900),
                name: clampStr(name, 120, 'Delegated Admin'),
                role: normRole,
                permissions: perms,
                createdAt: new Date().toISOString(),
                expiresAt: parseInt(durationHours, 10) === 0
                    ? new Date(Date.now() + 86400000 * 365 * 5).toISOString()
                    : new Date(Date.now() + parseInt(durationHours, 10) * 3600000).toISOString(),
                status: 'Active',
                notes: clampStr(notes, 300, 'Delegated access pass record')
            };

            const ctx = fb();
            if (ctx) {
                await ctx.db.collection('access_passes').doc(newPass.id).set(newPass);
                await writeAuditFirebase('SECURITY', `Created delegation pass record ${newPass.id} (${normRole})`, newPass.id);
                return newPass;
            }

            try {
                const res = await fetch(getApiUrl('passes'), {
                    method: 'POST', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(newPass), signal: AbortSignal.timeout(2500)
                });
                if (res.ok) {
                    const data = await safeJson(res);
                    if (data && data.pass) return data.pass;
                }
            } catch (e) {}
            const list = readLS(STORAGE_KEY_PASSES, DEFAULT_PASSES);
            list.unshift(newPass); writeLS(STORAGE_KEY_PASSES, list);
            return newPass;
        },

        async revokeAccessPass(id) {
            const ctx = fb();
            if (ctx) {
                const ref = ctx.db.collection('access_passes').doc(id);
                const snap = await ref.get();
                if (!snap.exists) return { success: false, message: 'Pass not found' };
                const nextStatus = snap.data().status === 'Revoked' ? 'Active' : 'Revoked';
                await ref.update({ status: nextStatus });
                await writeAuditFirebase('SECURITY', `Set pass ${id} status to ${nextStatus}`, id);
                return { success: true, status: nextStatus };
            }
            try {
                const res = await fetch(getApiUrl('passes'), {
                    method: 'PATCH', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ id }), signal: AbortSignal.timeout(2200)
                });
                if (res.ok) {
                    const data = await safeJson(res);
                    if (data && data.status) return { success: true, status: data.status };
                }
            } catch (e) {}
            return { success: false, message: 'Pass update failed' };
        },

        async deleteAccessPass(id) {
            const ctx = fb();
            if (ctx) {
                await ctx.db.collection('access_passes').doc(id).delete();
                await writeAuditFirebase('SECURITY', `Deleted pass record ${id}`, id);
                return { success: true };
            }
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
            const ctx = fb();
            if (ctx) {
                const snap = await ctx.db.collection('admins').get();
                const items = [];
                snap.forEach(doc => items.push({ uid: doc.id, password: '••••••••', ...doc.data() }));
                return items;
            }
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
            const cleanEmail = (username || '').trim().toLowerCase();
            const normRole = normalizeRole(role);
            const perms = permissions || ROLE_PERMISSIONS[normRole] || DISPATCH_PERMS;
            if (!cleanEmail || !password) return { success: false, message: 'Admin email and password are required.' };

            const ctx = fb();
            if (ctx) {
                if (!cleanEmail.includes('@')) {
                    return { success: false, message: 'Enter a valid email address for the new Firebase Admin account.' };
                }
                if (password.length < 6) {
                    return { success: false, message: 'Password must be at least 6 characters.' };
                }
                const secName = 'nycon-provision-' + Date.now();
                let secApp = null;
                try {
                    secApp = firebase.initializeApp(ctx.config, secName);
                    const secAuth = secApp.auth();
                    const cred = await secAuth.createUserWithEmailAndPassword(cleanEmail, password);
                    const newUid = cred.user.uid;
                    await secAuth.signOut().catch(() => {});

                    const newAdminDoc = {
                        id: 'ADM-' + Math.floor(100 + Math.random() * 900),
                        uid: newUid,
                        name: clampStr(name, 120, cleanEmail.split('@')[0]),
                        email: cleanEmail,
                        username: cleanEmail.split('@')[0],
                        role: normRole,
                        permissions: perms,
                        station: clampStr(station, 120, 'Regional Station'),
                        active: true,
                        createdAt: new Date().toISOString()
                    };
                    await ctx.db.collection('admins').doc(newUid).set(newAdminDoc);
                    await writeAuditFirebase('SECURITY', `Provisioned Firebase Admin account ${cleanEmail} (${normRole})`, newAdminDoc.id);
                    return { success: true, account: { ...newAdminDoc, password: '••••••••' } };
                } catch (e) {
                    return { success: false, message: e.message || 'Could not provision Firebase Admin account.' };
                } finally {
                    if (secApp) await secApp.delete().catch(() => {});
                }
            }

            const payload = { name: name || ('Admin ' + cleanEmail), username: cleanEmail, password, role: normRole, permissions: perms, station };
            try {
                const res = await fetch(getApiUrl('admins'), {
                    method: 'POST', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload), signal: AbortSignal.timeout(2500)
                });
                const data = await safeJson(res);
                if (res.ok && data && data.admin) return { success: true, account: data.admin };
                if (data && data.message) return { success: false, message: data.message };
            } catch (e) {}
            return { success: false, message: 'Account provisioning unavailable.' };
        },

        async deleteAdminAccount(identifier) {
            const ctx = fb();
            if (ctx) {
                try {
                    if (ctx.auth.currentUser && identifier === ctx.auth.currentUser.uid) {
                        return { success: false, message: 'Cannot revoke your own active Super Admin account.' };
                    }
                    await ctx.db.collection('admins').doc(identifier).delete();
                    await writeAuditFirebase('SECURITY', `Revoked Admin Firestore profile ${identifier}`, identifier);
                    return { success: true };
                } catch (e) {
                    return { success: false, message: e.message || 'Delete denied.' };
                }
            }
            const cleanUser = (identifier || '').trim().toLowerCase();
            if (cleanUser === 'admin') return { success: false, message: 'Cannot delete primary root admin account.' };
            try {
                await fetch(getApiUrl('admins'), {
                    method: 'DELETE', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ username: cleanUser }), signal: AbortSignal.timeout(2200)
                });
            } catch (e) {}
            return { success: true };
        }
    };
})();
window.VertexAPI = VertexAPI;
