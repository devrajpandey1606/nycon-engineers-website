/**
 * NYCON ENGINEERS — ENTERPRISE ADMIN COMMAND MATRIX CONTROLLER
 * Handles Inquiry Triage, Live Persistent Fleet Telemetry, Security Audit Trail,
 * RBAC Permission Enforcement, Inline Confirmations & Toast Notifications.
 * Motto: "Service Before Self"
 */

document.addEventListener('DOMContentLoaded', () => {
    initAdminPortal();
});

const WORKFLOW_STAGES = ['New', 'Under Review', 'Quoted', 'Scheduled', 'Closed'];

let currentQueries = [];
let currentFleet = [];
let currentAudit = [];
let activeFilterStatus = 'all';
let activeFilterUrgency = 'all';
let activeAuditCategory = 'all';
let activeSearchQuery = '';
let selectedQuery = null;
let liveStreamEnabled = true;
let liveTickTimer = null;
let inspectorBound = false;

function adminToast(msg, variant = 'info') {
    let t = document.getElementById('globalNyconToast');
    if (!t) return;
    t.className = 'nycon-toast show ' + (variant === 'error' ? 'error' : variant === 'success' ? 'success' : '');
    t.textContent = msg;
    clearTimeout(t._timer);
    t._timer = setTimeout(() => { t.classList.remove('show'); }, 3000);
}

function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

async function initAdminPortal() {
    const authGate  = document.getElementById('adminAuthGate');
    const dashboard = document.getElementById('adminDashboard');
    const loginForm = document.getElementById('adminLoginForm');
    const logoutBtn = document.getElementById('adminLogoutBtn');
    const gateAlert = document.getElementById('gateAlert');

    // Password reveal toggle
    const togglePassBtn = document.getElementById('toggleGatePass');
    const gatePassInput = document.getElementById('gatePass');
    if (togglePassBtn && gatePassInput) {
        togglePassBtn.addEventListener('click', () => {
            gatePassInput.type = gatePassInput.type === 'password' ? 'text' : 'password';
        });
    }

    // 1. Check URL magic passkey
    const urlParams = new URLSearchParams(window.location.search);
    const passkey = urlParams.get('passkey') || urlParams.get('key') || urlParams.get('token');
    if (passkey) {
        const passRes = await window.VertexAPI.loginWithPasskey(passkey);
        if (passRes.success) {
            showDashboard();
            return;
        } else if (gateAlert) {
            gateAlert.style.display = 'block';
            gateAlert.innerHTML = `<div class="alert-box alert-danger">${escapeHtml(passRes.message)}</div>`;
        }
    }

    // 2. Check session (wait for Firebase Auth state hydration if in cloud mode)
    const loggedIn = window.VertexAPI.waitForAuth ? await window.VertexAPI.waitForAuth() : window.VertexAPI.isLoggedIn();
    if (!loggedIn) {
        if (authGate) authGate.style.display = 'flex';
        if (dashboard) dashboard.style.display = 'none';
    } else {
        showDashboard();
    }

    // 3. Login form
    if (loginForm) {
        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const u = document.getElementById('gateUser').value.trim();
            const p = document.getElementById('gatePass').value;
            const submitBtn = document.getElementById('gateSubmitBtn');

            if (gateAlert) gateAlert.style.display = 'none';
            if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'Verifying...'; }

            try {
                const res = await window.VertexAPI.login(u, p);
                if (res.success) {
                    showDashboard();
                } else if (gateAlert) {
                    gateAlert.style.display = 'block';
                    gateAlert.innerHTML = `<div class="alert-box alert-danger">${escapeHtml(res.message || 'Invalid credentials.')}</div>`;
                    gatePassInput.value = '';
                    gatePassInput.focus();
                }
            } finally {
                if (submitBtn) { submitBtn.disabled = false; submitBtn.innerHTML = 'Authenticate Access &rarr;'; }
            }
        });
    }

    if (logoutBtn) {
        logoutBtn.addEventListener('click', async () => {
            clearInterval(liveTickTimer);
            await window.VertexAPI.logout();
            window.location.href = 'admin.html';
        });
    }

    // Filters & actions
    const searchInput = document.getElementById('querySearchInput');
    if (searchInput) searchInput.addEventListener('input', e => { activeSearchQuery = e.target.value.toLowerCase(); renderQueriesTable(); });
    const fStatus = document.getElementById('filterStatus');
    if (fStatus) fStatus.addEventListener('change', e => { activeFilterStatus = e.target.value; renderQueriesTable(); });
    const fUrgency = document.getElementById('filterUrgency');
    if (fUrgency) fUrgency.addEventListener('change', e => { activeFilterUrgency = e.target.value; renderQueriesTable(); });
    const fAudit = document.getElementById('filterAuditCategory');
    if (fAudit) fAudit.addEventListener('change', e => { activeAuditCategory = e.target.value; renderAuditTable(); });

    const refreshBtn = document.getElementById('refreshQueriesBtn');
    if (refreshBtn) refreshBtn.addEventListener('click', async () => { await loadDashboardData(); adminToast('Synced with live backend', 'success'); });
    const exportCsvBtn = document.getElementById('exportCsvBtn');
    if (exportCsvBtn) exportCsvBtn.addEventListener('click', exportQueriesToCSV);

    const liveTickBtn = document.getElementById('toggleLiveTickBtn');
    if (liveTickBtn) {
        liveTickBtn.addEventListener('click', () => {
            liveStreamEnabled = !liveStreamEnabled;
            liveTickBtn.textContent = liveStreamEnabled ? 'Live Stream: ON' : 'Live Stream: PAUSED';
            adminToast(liveStreamEnabled ? 'Live sensor stream resumed' : 'Live sensor stream paused');
        });
    }

    // Tabs
    const tabBtns = document.querySelectorAll('.admin-tab-btn');
    tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            tabBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            const tab = btn.dataset.tab;
            document.getElementById('tabContentQueries').style.display = tab === 'queries' ? 'block' : 'none';
            document.getElementById('tabContentFleet').style.display   = tab === 'fleet'   ? 'block' : 'none';
            document.getElementById('tabContentAudit').style.display   = tab === 'audit'   ? 'block' : 'none';
            if (tab === 'audit') renderAuditTable();
        });
    });

    // Global Escape modal closer
    window.addEventListener('keydown', e => {
        if (e.key === 'Escape') {
            document.getElementById('queryDetailModal')?.classList.remove('open');
            document.getElementById('permissionsModal')?.classList.remove('open');
        }
    });

    initDetailModal();
}

async function showDashboard() {
    const authGate  = document.getElementById('adminAuthGate');
    const dashboard = document.getElementById('adminDashboard');
    const adminInfo = window.VertexAPI.getOperatorInfo();

    const callsignEl = document.getElementById('adminCallsignDisplay');
    const badgeEl    = document.getElementById('adminRoleBadge');
    if (callsignEl) callsignEl.textContent = adminInfo.name || adminInfo.callsign || 'Admin';
    if (badgeEl) badgeEl.textContent = (adminInfo.role || 'Super Administrator').toUpperCase();

    const passBanner = document.getElementById('delegationPassBanner');
    if (passBanner) {
        if (adminInfo.isPass && adminInfo.passkey) {
            passBanner.style.display = 'flex';
            document.getElementById('bannerPassKey').textContent = adminInfo.passkey;
            document.getElementById('bannerPassRole').textContent = adminInfo.role || 'Delegated Admin';
            if (adminInfo.expiresAt) {
                const diffH = Math.round((new Date(adminInfo.expiresAt) - new Date()) / 3600000);
                document.getElementById('bannerPassExpiry').textContent = diffH > 24
                    ? `Expires in ${Math.round(diffH / 24)} days`
                    : (diffH > 0 ? `Expires in ${diffH} hours` : 'Expiring soon');
            }
        } else {
            passBanner.style.display = 'none';
        }
    }

    const exportBtn = document.getElementById('exportCsvBtn');
    if (exportBtn) exportBtn.style.display = window.VertexAPI.hasPermission('export:csv') ? 'inline-flex' : 'none';

    const fleetNotice = document.getElementById('fleetPermissionNotice');
    if (fleetNotice) fleetNotice.style.display = window.VertexAPI.hasPermission('telemetry:control') ? 'none' : 'flex';

    initPermissionsInspector();

    if (authGate) authGate.style.display = 'none';
    if (dashboard) dashboard.style.display = 'block';

    await loadDashboardData();
    startLiveTelemetryTicker();
}

function initPermissionsInspector() {
    if (inspectorBound) return;
    inspectorBound = true;
    const btn   = document.getElementById('btnRoleInspector');
    const modal = document.getElementById('permissionsModal');
    const c1    = document.getElementById('closePermModal');
    const c2    = document.getElementById('closePermModalFooter');
    if (!btn || !modal) return;

    btn.addEventListener('click', () => {
        const info = window.VertexAPI.getOperatorInfo();
        document.getElementById('permInspectorRoleTitle').textContent = `${info.name} — ${info.role}`;
        document.getElementById('permInspectorStation').textContent = `Station: ${info.station || 'Nycon Central Core Matrix'}`;
        document.getElementById('permChecklistContainer').innerHTML = window.VertexAPI.ALL_PERMISSIONS.map(p => {
            const has = window.VertexAPI.hasPermission(p.key);
            return `
                <div style="display:flex;align-items:center;justify-content:space-between;gap:0.75rem;padding:0.65rem 0.85rem;background:${has ? '#f0fdf4' : '#fef2f2'};border:1px solid ${has ? '#bbf7d0' : '#fecaca'};border-radius:10px;">
                    <div>
                        <strong style="font-size:0.84rem;color:${has ? '#166534' : '#991b1b'};">${escapeHtml(p.label)}</strong>
                        <div style="font-size:0.74rem;color:#64748b;">${escapeHtml(p.desc)}</div>
                    </div>
                    <span class="badge-status ${has ? 'badge-scheduled' : 'badge-urgency-emergency'}">${has ? 'Granted' : 'Restricted'}</span>
                </div>
            `;
        }).join('');
        modal.classList.add('open');
    });

    if (c1) c1.addEventListener('click', () => modal.classList.remove('open'));
    if (c2) c2.addEventListener('click', () => modal.classList.remove('open'));
    modal.addEventListener('click', e => { if (e.target === modal) modal.classList.remove('open'); });
}

async function loadDashboardData() {
    try {
        currentQueries = await window.VertexAPI.getQueries();
        renderQueriesTable();

        currentFleet = await window.VertexAPI.getFleet();
        renderFleetGrid();

        currentAudit = await window.VertexAPI.getAuditLog();
        renderAuditTable();

        const serverStatus = await window.VertexAPI.checkServerStatus();
        const badge = document.getElementById('serverConnectionMode');
        if (badge) {
            if (serverStatus && serverStatus.online) {
                badge.className = 'badge-vibrant badge-emerald';
                const label = serverStatus.mode === 'firebase' ? 'FIREBASE CLOUD' : 'BACKEND ONLINE';
                badge.innerHTML = `<span class="pulse-dot"></span><span>${label}</span>`;
            } else {
                badge.className = 'badge-vibrant';
                badge.innerHTML = `<span class="pulse-dot ocean"></span><span>LOCAL SYNC</span>`;
            }
        }

        const stats = await window.VertexAPI.getStats();
        document.getElementById('statTotalQueries').textContent = stats.totalQueries ?? currentQueries.length;
        document.getElementById('statNewQueries').textContent = stats.newQueries ?? currentQueries.filter(q => q.status === 'New').length;
        document.getElementById('statUrgentQueries').textContent = stats.urgentQueries ?? currentQueries.filter(q => q.urgency === 'High' || q.urgency === 'Emergency').length;
        document.getElementById('statRegenToday').textContent = `${stats.regenKwhToday ?? 0} kWh`;
        document.getElementById('tabBadgeQueries').textContent = currentQueries.length;
        document.getElementById('tabBadgeFleet').textContent = currentFleet.length;
        document.getElementById('tabBadgeAudit').textContent = currentAudit.length;
    } catch (err) {
        console.error('Dashboard sync error:', err);
    }
}

function renderQueriesTable() {
    const tbody = document.getElementById('queriesTableBody');
    const countEl = document.getElementById('matchingQueriesCount');
    if (!tbody) return;

    const filtered = currentQueries.filter(q => {
        if (activeFilterStatus !== 'all' && (q.status || '').toLowerCase() !== activeFilterStatus) return false;
        if (activeFilterUrgency !== 'all' && (q.urgency || '').toLowerCase() !== activeFilterUrgency) return false;
        if (activeSearchQuery) {
            const hay = `${q.id} ${q.customerName} ${q.email} ${q.company} ${q.buildingType} ${q.elevatorType}`.toLowerCase();
            if (!hay.includes(activeSearchQuery)) return false;
        }
        return true;
    });

    if (countEl) countEl.textContent = `${filtered.length} Inquiries`;
    if (!filtered.length) {
        tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:3rem 1rem;color:var(--ink-muted);">No inquiries match your current search or filter criteria.</td></tr>`;
        return;
    }

    tbody.innerHTML = filtered.map(q => {
        const dt = new Date(q.timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
        const statusCls = q.status === 'Under Review' ? 'badge-review' : q.status === 'Quoted' ? 'badge-quoted' : q.status === 'Scheduled' ? 'badge-scheduled' : q.status === 'Closed' ? 'badge-closed' : 'badge-new';
        const urgCls = q.urgency === 'Emergency' ? 'badge-urgency-emergency' : q.urgency === 'High' ? 'badge-urgency-high' : q.urgency === 'Low' ? 'badge-urgency-low' : 'badge-urgency-medium';

        return `
            <tr>
                <td><strong class="mono" style="color:var(--brand-primary);font-size:0.88rem;">${escapeHtml(q.id)}</strong><div style="font-size:0.72rem;color:var(--ink-muted);margin-top:2px;">${dt}</div></td>
                <td><div style="font-weight:700;color:var(--ink-primary);">${escapeHtml(q.customerName)}</div><div style="font-size:0.76rem;color:var(--ink-muted);">${escapeHtml(q.company || '')}</div></td>
                <td><div style="font-weight:600;color:var(--ink-primary);">${escapeHtml(q.elevatorType)}</div><div style="font-size:0.76rem;color:var(--ink-muted);">${escapeHtml(q.floors)}F &bull; ${escapeHtml(q.serviceType)}</div></td>
                <td><span class="badge-status ${urgCls}">${escapeHtml(q.urgency)}</span></td>
                <td><span class="badge-status ${statusCls}">${escapeHtml(q.status)}</span></td>
                <td class="mono" style="font-weight:700;color:var(--ink-primary);white-space:nowrap;">${escapeHtml(q.estimatedBudget || 'TBD')}</td>
                <td style="text-align:right;"><button type="button" class="btn btn-outline btn-sm" onclick="openQueryDetail('${escapeHtml(q.id)}')">Inspect &rarr;</button></td>
            </tr>
        `;
    }).join('');
}

function renderFleetGrid() {
    const grid = document.getElementById('fleetCardsGrid');
    if (!grid) return;
    const canControl = window.VertexAPI.hasPermission('telemetry:control');

    const holds = currentFleet.filter(u => u.status === 'SERVICE HOLD').length;
    const healthBadge = document.getElementById('fleetHealthBadge');
    if (healthBadge) {
        if (holds > 0) {
            healthBadge.className = 'badge-vibrant badge-danger';
            healthBadge.innerHTML = `<span class="pulse-dot danger"></span><span>${holds} Service Hold${holds > 1 ? 's' : ''} Active</span>`;
        } else {
            healthBadge.className = 'badge-vibrant badge-emerald';
            healthBadge.innerHTML = `<span class="pulse-dot"></span><span>All Shafts Nominal</span>`;
        }
    }

    grid.innerHTML = currentFleet.map(u => {
        const isHold = u.status === 'SERVICE HOLD';
        const statusCls = isHold ? 'badge-urgency-emergency' : u.status === 'TRAVELING' ? 'badge-scheduled' : u.status === 'DOORS OPEN' ? 'badge-new' : 'badge-closed';

        return `
            <div class="fleet-unit-card ${isHold ? 'active-alert' : ''}">
                <div class="unit-head">
                    <div>
                        <div style="font-weight:800;font-size:1rem;color:var(--ink-primary);">${escapeHtml(u.building)}</div>
                        <div style="font-size:0.76rem;color:var(--ink-muted);">${escapeHtml(u.location)} &bull; ${escapeHtml(u.carLabel)}</div>
                    </div>
                    <span class="badge-status ${statusCls}">${escapeHtml(u.status)}</span>
                </div>

                <div class="unit-metrics-list">
                    <div class="unit-metric-cell"><span>Position</span><span>${escapeHtml(u.position)}</span></div>
                    <div class="unit-metric-cell"><span>Velocity</span><span>${Number(u.speed).toFixed(1)} m/s</span></div>
                    <div class="unit-metric-cell"><span>Load</span><span>${escapeHtml(u.loadKg)} kg (${escapeHtml(u.loadPct)}%)</span></div>
                    <div class="unit-metric-cell"><span>Motor Core</span><span>${escapeHtml(u.motorTempC)}&deg;C</span></div>
                    <div class="unit-metric-cell"><span>Vibration RMS</span><span style="color:${Number(u.vibrationRms) >= 0.1 ? '#dc2626' : '#047857'};">${Number(u.vibrationRms).toFixed(2)} g</span></div>
                    <div class="unit-metric-cell"><span>ReGen Today</span><span style="color:var(--brand-primary);">${Number(u.regenKwh).toFixed(1)} kWh</span></div>
                </div>

                <div style="font-size:0.78rem;color:${isHold ? '#b91c1c' : 'var(--ink-muted)'};font-weight:600;">
                    ${u.alertFlag ? `Alert: ${escapeHtml(u.alertFlag)} • ` : ''}${escapeHtml(u.assignedTech || '')}${u.techEta ? ` (ETA ${escapeHtml(u.techEta)})` : ''}
                </div>

                <div class="unit-actions">
                    <button type="button" class="btn ${isHold ? 'btn-primary' : 'btn-danger-outline'} btn-sm" ${canControl ? '' : 'disabled'} onclick="toggleFleetHold('${escapeHtml(u.id)}')">
                        ${isHold ? 'Resume Normal Service' : 'Engage Service Hold'}
                    </button>
                    <button type="button" class="btn btn-outline btn-sm" ${canControl ? '' : 'disabled'} onclick="dispatchFieldCrew('${escapeHtml(u.id)}')">
                        Dispatch Field Crew
                    </button>
                </div>
            </div>
        `;
    }).join('');
}

window.toggleFleetHold = async function (id) {
    if (!window.VertexAPI.hasPermission('telemetry:control')) {
        adminToast('Permission denied: telemetry:control required', 'error');
        return;
    }
    const unit = currentFleet.find(u => u.id === id);
    if (!unit) return;
    const isHold = unit.status === 'SERVICE HOLD';
    const patch = isHold
        ? { status: 'STANDBY', speed: 0, safetyState: 'Cleared & Released', alertFlag: '', assignedTech: 'Standby Auto-Monitor', techEta: '', actionNote: `Released Service Hold on ${unit.building} (${unit.id})` }
        : { status: 'SERVICE HOLD', speed: 0, safetyState: 'Mechanically Locked', alertFlag: 'Manual Admin Hold Engaged', actionNote: `Engaged Service Hold on ${unit.building} (${unit.id})` };

    const res = await window.VertexAPI.updateFleetUnit(id, patch);
    if (res.success) {
        adminToast(isHold ? `${unit.building} returned to standby` : `${unit.building} placed on Service Hold`, isHold ? 'success' : 'info');
        await loadDashboardData();
    }
};

window.dispatchFieldCrew = async function (id) {
    if (!window.VertexAPI.hasPermission('telemetry:control')) {
        adminToast('Permission denied: telemetry:control required', 'error');
        return;
    }
    const unit = currentFleet.find(u => u.id === id);
    if (!unit) return;
    const eta = (8 + Math.floor(Math.random() * 7)) + ' min';
    const res = await window.VertexAPI.updateFleetUnit(id, {
        assignedTech: 'Nycon Rapid Crew Dispatched',
        techEta: eta,
        actionNote: `Dispatched rapid field crew to ${unit.building} (ETA ${eta})`
    });
    if (res.success) {
        adminToast(`Field crew dispatched to ${unit.building} (ETA ${eta})`, 'success');
        await loadDashboardData();
    }
};

function startLiveTelemetryTicker() {
    clearInterval(liveTickTimer);
    liveTickTimer = setInterval(() => {
        if (!liveStreamEnabled || !currentFleet.length) return;
        const fleetTab = document.getElementById('tabContentFleet');
        if (!fleetTab || fleetTab.style.display === 'none') return;
        currentFleet.forEach(u => {
            if (u.status === 'TRAVELING') {
                u.regenKwh = Number((Number(u.regenKwh) + 0.1).toFixed(1));
                u.vibrationRms = Number((0.02 + Math.random() * 0.02).toFixed(2));
                u.motorTempC = Math.min(48, Math.max(37, u.motorTempC + (Math.random() > 0.5 ? 1 : -1)));
            }
        });
        renderFleetGrid();
    }, 3500);
}

function renderAuditTable() {
    const tbody = document.getElementById('auditTableBody');
    if (!tbody) return;
    const rows = currentAudit.filter(ev => activeAuditCategory === 'all' || (ev.category || '').toUpperCase() === activeAuditCategory);
    if (!rows.length) {
        tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;padding:2.5rem;color:var(--ink-muted);">No audit records in this category.</td></tr>`;
        return;
    }
    tbody.innerHTML = rows.map(ev => {
        const dt = new Date(ev.timestamp).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
        const catCls = ev.category === 'SECURITY' ? 'badge-quoted' : ev.category === 'TELEMETRY' ? 'badge-urgency-high' : ev.category === 'DISPATCH' ? 'badge-scheduled' : 'badge-new';
        return `
            <tr>
                <td><strong class="mono" style="color:var(--ink-primary);font-size:0.8rem;">${escapeHtml(ev.id)}</strong><div style="font-size:0.72rem;color:var(--ink-muted);">${dt}</div></td>
                <td><span class="badge-status ${catCls}">${escapeHtml(ev.category)}</span></td>
                <td><div style="font-weight:700;color:var(--ink-primary);">${escapeHtml(ev.actor)}</div><div style="font-size:0.74rem;color:var(--ink-muted);">${escapeHtml(ev.role)}</div></td>
                <td style="color:var(--ink-secondary);">${escapeHtml(ev.action)}</td>
                <td><code class="mono" style="font-size:0.76rem;background:var(--bg-subtle);padding:0.2rem 0.5rem;border-radius:6px;">${escapeHtml(ev.target || '—')}</code></td>
            </tr>
        `;
    }).join('');
}

function initDetailModal() {
    const modal = document.getElementById('queryDetailModal');
    const closeBtn = document.getElementById('closeDetailModal');
    const cancelBtn = document.getElementById('cancelDetailModalBtn');
    const printBtn = document.getElementById('printDossierBtn');
    const form = document.getElementById('adminActionForm');

    const closeModal = () => { modal.classList.remove('open'); resetDeleteControl(); };
    if (closeBtn) closeBtn.addEventListener('click', closeModal);
    if (cancelBtn) cancelBtn.addEventListener('click', closeModal);
    if (modal) modal.addEventListener('click', e => { if (e.target === modal) closeModal(); });
    if (printBtn) printBtn.addEventListener('click', () => window.print());

    if (form) {
        form.addEventListener('submit', async e => {
            e.preventDefault();
            if (!selectedQuery) return;
            const saveBtn = document.getElementById('saveDossierBtn');
            saveBtn.disabled = true;
            const res = await window.VertexAPI.updateQuery(selectedQuery.id, {
                status: document.getElementById('modalQueryStatus').value,
                operatorNotes: document.getElementById('modalAdminNotes').value,
                operatorReply: document.getElementById('modalAdminReply').value
            });
            saveBtn.disabled = false;
            if (res.success) {
                adminToast(`Saved & dispatched update for ${selectedQuery.id}`, 'success');
                closeModal();
                await loadDashboardData();
            } else {
                adminToast(res.message || 'Failed to save inquiry update', 'error');
            }
        });
    }
    resetDeleteControl();
}

function resetDeleteControl() {
    const area = document.getElementById('deleteControlArea');
    if (!area) return;
    if (!window.VertexAPI.hasPermission('queries:delete')) {
        area.innerHTML = `<span style="font-size:0.75rem;color:var(--ink-muted);">Delete restricted by role</span>`;
        return;
    }
    area.innerHTML = `<button type="button" id="modalDeleteQueryBtn" class="btn btn-danger-outline btn-sm">Delete Inquiry</button>`;
    const delBtn = document.getElementById('modalDeleteQueryBtn');
    delBtn.addEventListener('click', () => {
        area.innerHTML = `
            <span class="confirm-inline-wrap">
                <span style="font-size:0.75rem;font-weight:700;color:#991b1b;padding:0 0.25rem;">Delete forever?</span>
                <button type="button" id="confirmDeleteYes" class="btn btn-sm" style="background:#dc2626;color:#fff;padding:0.25rem 0.65rem;">Yes</button>
                <button type="button" id="confirmDeleteNo" class="btn btn-outline btn-sm" style="padding:0.25rem 0.6rem;">Cancel</button>
            </span>
        `;
        document.getElementById('confirmDeleteNo').onclick = resetDeleteControl;
        document.getElementById('confirmDeleteYes').onclick = async () => {
            if (!selectedQuery) return;
            await window.VertexAPI.deleteQuery(selectedQuery.id);
            document.getElementById('queryDetailModal').classList.remove('open');
            adminToast(`Deleted ticket ${selectedQuery.id}`, 'info');
            await loadDashboardData();
        };
    });
}

window.openQueryDetail = function (id) {
    const item = currentQueries.find(q => q.id === id);
    if (!item) return;
    selectedQuery = item;

    document.getElementById('modalTicketId').textContent = item.id;
    document.getElementById('modalCreatedDate').textContent = new Date(item.timestamp).toLocaleString();
    document.getElementById('modalClientName').textContent = item.customerName;
    document.getElementById('modalClientCompany').textContent = item.company || 'Private Client';
    const emailEl = document.getElementById('modalClientEmail');
    emailEl.textContent = item.email || '—'; emailEl.href = item.email ? `mailto:${item.email}` : '#';
    const phoneEl = document.getElementById('modalClientPhone');
    phoneEl.textContent = item.phone || '—'; phoneEl.href = item.phone ? `tel:${item.phone}` : '#';
    document.getElementById('modalBuildingType').textContent = item.buildingType;
    document.getElementById('modalElevatorType').textContent = item.elevatorType;
    document.getElementById('modalFloors').textContent = `${item.floors} Floors`;
    document.getElementById('modalCapacity').textContent = item.capacity;
    document.getElementById('modalSpeed').textContent = item.speed;
    document.getElementById('modalBudget').textContent = item.estimatedBudget;
    document.getElementById('modalClientMessage').textContent = item.message || 'No additional specifications provided.';
    document.getElementById('modalQueryStatus').value = item.status;
    document.getElementById('modalAdminNotes').value = item.operatorNotes || '';
    document.getElementById('modalAdminReply').value = item.operatorReply || '';

    const currIdx = Math.max(0, WORKFLOW_STAGES.findIndex(s => s.toLowerCase() === (item.status || 'new').toLowerCase()));
    document.getElementById('dossierStepper').innerHTML = WORKFLOW_STAGES.map((st, idx) => {
        const cls = idx < currIdx ? 'done' : idx === currIdx ? 'current' : '';
        return `<div class="pipeline-node ${cls}"><div class="pipeline-dot">${idx < currIdx ? '&#10003;' : (idx + 1)}</div><span class="pipeline-label">${st}</span></div>`;
    }).join('');

    const canEdit = window.VertexAPI.hasPermission('queries:edit');
    const canReply = window.VertexAPI.hasPermission('queries:reply');
    document.getElementById('modalQueryStatus').disabled = !canEdit;
    document.getElementById('modalAdminNotes').disabled = !canEdit;
    document.getElementById('modalAdminReply').disabled = !canReply;
    const saveBtn = document.getElementById('saveDossierBtn');
    saveBtn.disabled = (!canEdit && !canReply);
    saveBtn.textContent = (!canEdit && !canReply) ? 'Read-Only Access' : 'Save & Dispatch →';

    resetDeleteControl();
    document.getElementById('queryDetailModal').classList.add('open');
};

function exportQueriesToCSV() {
    if (!window.VertexAPI.hasPermission('export:csv')) { adminToast('Permission denied: export:csv required', 'error'); return; }
    if (!currentQueries.length) { adminToast('No inquiries available to export'); return; }
    const headers = ['ID','Date','Customer','Email','Phone','Company','Building','Model','Floors','Capacity','Speed','Priority','Service','Budget','Status','Admin Notes','Admin Reply'];
    const rows = currentQueries.map(q => [
        q.id, new Date(q.timestamp).toISOString(), q.customerName, q.email, q.phone, q.company,
        q.buildingType, q.elevatorType, q.floors, q.capacity, q.speed, q.urgency,
        q.serviceType, q.estimatedBudget, q.status, q.operatorNotes, q.operatorReply
    ].map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','));
    const csv = 'data:text/csv;charset=utf-8,' + encodeURIComponent([headers.join(','), ...rows].join('\n'));
    const a = document.createElement('a');
    a.href = csv;
    a.download = `Nycon_Engineers_Inquiries_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    adminToast('CSV spreadsheet exported', 'success');
}
