/**
 * NYCON ENGINEERS — RBAC ACCESS & KEY DELEGATION CONTROLLER
 * Password-safe session switching, magic pass generation, live directory sync.
 * Motto: "Service Before Self"
 */

document.addEventListener('DOMContentLoaded', () => {
    initAccessPortal();
});

function accessToast(msg, variant = 'info') {
    const t = document.getElementById('globalNyconToast');
    if (!t) return;
    t.className = 'nycon-toast show ' + (variant === 'error' ? 'error' : variant === 'success' ? 'success' : '');
    t.textContent = msg;
    clearTimeout(t._timer);
    t._timer = setTimeout(() => { t.classList.remove('show'); }, 3000);
}

function escapeHtml(str) {
    if (!str) return '';
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

async function initAccessPortal() {
    if (window.VertexAPI.waitForAuth) {
        await window.VertexAPI.waitForAuth();
    }
    const isCloud = window.VertexAPI.isFirebaseMode && window.VertexAPI.isFirebaseMode();
    if (isCloud) {
        const quickCard = document.querySelector('.access-card-wide');
        if (quickCard) quickCard.style.display = 'none';

        if (!window.VertexAPI.isLoggedIn() || !window.VertexAPI.hasPermission('access:manage')) {
            renderSessionStatus();
            const grid = document.querySelector('.access-grid');
            const reg  = document.querySelector('.registry-panel');
            if (grid) {
                grid.innerHTML = `
                    <div class="access-card access-card-wide" style="text-align:center;padding:2.5rem 1.5rem;">
                        <h2 style="margin-bottom:0.5rem;">Restricted RBAC Authority</h2>
                        <p style="font-size:0.92rem;color:var(--ink-muted);max-width:480px;margin:0 auto 1.25rem;">
                            Sign in with a verified <strong>Super Administrator</strong> Firebase account holding <code>access:manage</code> permission to view or update admin roles, staff accounts, and delegation records.
                        </p>
                        <a href="admin.html" class="btn btn-primary btn-lg">Sign In via Admin Portal &rarr;</a>
                    </div>
                `;
            }
            if (reg) reg.style.display = 'none';
            return;
        }
    }

    renderSessionStatus();
    initPermissionCheckboxes();
    if (!isCloud) initDirectAuthButtons();
    initMagicPassGenerator();
    initAccountProvisioning();
    initRegistryTables();

    const toggleAcc = document.getElementById('toggleAccPass');
    const accPass = document.getElementById('accPassword');
    if (toggleAcc && accPass) {
        toggleAcc.addEventListener('click', () => {
            accPass.type = accPass.type === 'password' ? 'text' : 'password';
        });
    }
}

function renderSessionStatus() {
    const nameEl    = document.getElementById('sessionUserName');
    const badgeEl   = document.getElementById('sessionRoleBadge');
    const iconWrap  = document.getElementById('sessionIconWrap');
    const permList  = document.getElementById('sessionPermList');
    const logoutBtn = document.getElementById('btnSessionLogout');
    if (!nameEl) return;

    if (!window.VertexAPI.isLoggedIn()) {
        nameEl.textContent = 'Standby Workstation (Unauthenticated)';
        badgeEl.textContent = 'STANDBY';
        badgeEl.className = 'admin-title-badge';
        iconWrap.textContent = '—';
        permList.innerHTML = `<span style="font-size:0.76rem;color:var(--ink-muted);">Select a quick grant below or log in via admin.html.</span>`;
        logoutBtn.style.display = 'none';
        return;
    }

    const user = window.VertexAPI.getOperatorInfo();
    logoutBtn.style.display = 'inline-flex';
    nameEl.textContent = `${user.name} (${user.callsign || user.username || 'ADMIN'})`;
    badgeEl.textContent = (user.role || 'Super Administrator').toUpperCase();
    iconWrap.textContent = (user.role === 'Super Administrator') ? 'SA' : (user.role.includes('Fleet') ? 'FM' : (user.role.includes('Audit') ? 'AU' : 'DT'));

    const perms = window.VertexAPI.getCurrentPermissions();
    permList.innerHTML = perms.map(p => {
        const def = window.VertexAPI.ALL_PERMISSIONS.find(item => item.key === p);
        return `<span class="perm-chip success">${escapeHtml(def ? def.label : p)}</span>`;
    }).join('');

    logoutBtn.onclick = async () => {
        await window.VertexAPI.logout();
        accessToast('Disconnected active session');
        if (window.VertexAPI.isFirebaseMode && window.VertexAPI.isFirebaseMode()) {
            window.location.reload();
        } else {
            renderSessionStatus();
        }
    };
}

function initPermissionCheckboxes() {
    const allPerms = window.VertexAPI.ALL_PERMISSIONS;
    const passContainer = document.getElementById('passPermCheckboxes');
    const accContainer  = document.getElementById('accPermCheckboxes');
    const passRoleSel   = document.getElementById('passRole');
    const accRoleSel    = document.getElementById('accRole');

    function renderBoxes(container, prefix, role) {
        if (!container) return;
        const defaults = window.VertexAPI.ROLE_PERMISSIONS[role] || [];
        container.innerHTML = allPerms.map(p => `
            <label class="perm-check-item">
                <input type="checkbox" name="${prefix}_perm" value="${p.key}" ${defaults.includes(p.key) ? 'checked' : ''}>
                <div>
                    <strong style="color:var(--ink-primary);">${escapeHtml(p.label)}</strong>
                    <div style="font-size:0.68rem;color:var(--ink-muted);line-height:1.25;">${escapeHtml(p.desc)}</div>
                </div>
            </label>
        `).join('');
    }

    renderBoxes(passContainer, 'pass', passRoleSel.value);
    renderBoxes(accContainer, 'acc', accRoleSel.value);

    passRoleSel.addEventListener('change', e => renderBoxes(passContainer, 'pass', e.target.value));
    accRoleSel.addEventListener('change', e => renderBoxes(accContainer, 'acc', e.target.value));

    document.getElementById('btnPassSelectAllPerms').onclick = () => {
        document.querySelectorAll('input[name="pass_perm"]').forEach(cb => cb.checked = true);
        accessToast('All 8 permissions selected for pass');
    };
    document.getElementById('btnPassResetRolePerms').onclick = () => renderBoxes(passContainer, 'pass', passRoleSel.value);

    document.getElementById('btnAccSelectAllPerms').onclick = () => {
        document.querySelectorAll('input[name="acc_perm"]').forEach(cb => cb.checked = true);
        accessToast('All 8 permissions selected for account');
    };
    document.getElementById('btnAccResetRolePerms').onclick = () => renderBoxes(accContainer, 'acc', accRoleSel.value);
}

function initDirectAuthButtons() {
    const grant = (role, label) => {
        window.VertexAPI.grantDirectAccess(role, label, window.VertexAPI.ROLE_PERMISSIONS[role]);
        accessToast(`Granted ${role}. Launching Admin Matrix...`, 'success');
        setTimeout(() => { window.location.href = 'admin.html'; }, 420);
    };
    document.getElementById('btnGrantAllPermissionsNow').addEventListener('click', () => grant('Super Administrator', 'Nycon Master Administrator (Executive Grant)'));
    document.getElementById('btnAuthDispatcher').addEventListener('click', () => grant('Dispatch & Triage Admin', 'Duty Dispatch Admin (Direct)'));
    document.getElementById('btnAuthFleetTech').addEventListener('click', () => grant('Fleet Maintenance Engineer', 'Field Telemetry Engineer (Direct)'));
    document.getElementById('btnAuthAuditor').addEventListener('click', () => grant('Auditor / Read-Only', 'Safety Auditor (Direct)'));
}

function initMagicPassGenerator() {
    const form = document.getElementById('passGenForm');
    if (!form) return;
    form.addEventListener('submit', async e => {
        e.preventDefault();
        const perms = Array.from(document.querySelectorAll('input[name="pass_perm"]:checked')).map(cb => cb.value);
        if (!perms.length) { accessToast('Select at least one permission', 'error'); return; }

        const pass = await window.VertexAPI.createAccessPass({
            name: document.getElementById('passStaffName').value.trim(),
            role: document.getElementById('passRole').value,
            durationHours: parseInt(document.getElementById('passDuration').value, 10),
            permissions: perms,
            notes: document.getElementById('passNotes').value.trim()
        });

        const baseUrl = window.location.href.split('?')[0].replace('access.html', '');
        const magicUrl = `${baseUrl}admin.html?passkey=${encodeURIComponent(pass.passkey)}`;
        document.getElementById('passTokenDisplay').textContent = pass.passkey;
        document.getElementById('passLinkInput').value = magicUrl;
        document.getElementById('btnLaunchPassLink').href = magicUrl;
        document.getElementById('generatedPassBox').style.display = 'block';
        accessToast('Magic Access Pass issued & synced', 'success');
        await renderPassesTable();
    });

    document.getElementById('btnCopyPassLink').addEventListener('click', () => {
        const input = document.getElementById('passLinkInput');
        navigator.clipboard.writeText(input.value).then(() => accessToast('Magic link copied', 'success')).catch(() => { input.select(); document.execCommand('copy'); accessToast('Magic link copied', 'success'); });
    });
}

function initAccountProvisioning() {
    const form = document.getElementById('accountCreateForm');
    if (!form) return;
    form.addEventListener('submit', async e => {
        e.preventDefault();
        const perms = Array.from(document.querySelectorAll('input[name="acc_perm"]:checked')).map(cb => cb.value);
        if (!perms.length) { accessToast('Select at least one permission', 'error'); return; }
        const username = document.getElementById('accUsername').value.trim();

        const res = await window.VertexAPI.createAdminAccount({
            name: document.getElementById('accFullName').value.trim(),
            username,
            password: document.getElementById('accPassword').value,
            role: document.getElementById('accRole').value,
            permissions: perms,
            station: document.getElementById('accStation').value.trim()
        });

        if (res.success) {
            accessToast(`Provisioned admin account "${username}"`, 'success');
            form.reset();
            initPermissionCheckboxes();
            await renderAccountsTable();
        } else {
            accessToast(res.message || 'Could not provision account', 'error');
        }
    });
}

function initRegistryTables() {
    document.getElementById('btnRefreshRegistry').addEventListener('click', async () => {
        await renderAccountsTable();
        await renderPassesTable();
        renderSessionStatus();
        accessToast('Directory synced from backend', 'success');
    });
    renderAccountsTable();
    renderPassesTable();
}

async function renderAccountsTable() {
    const tbody = document.getElementById('accountsTableBody');
    const badge = document.getElementById('accCountBadge');
    if (!tbody) return;
    const accounts = await window.VertexAPI.getAdminAccounts();
    badge.textContent = `${accounts.length} Accounts`;

    const isCloud = window.VertexAPI.isFirebaseMode && window.VertexAPI.isFirebaseMode();
    const myUid = (window.VertexAPI.getOperatorInfo() || {}).uid || '';
    tbody.innerHTML = accounts.map(a => {
        const keyId = isCloud ? (a.uid || a.id) : a.username;
        const isRootOrSelf = (a.username || '').toLowerCase() === 'admin' || (isCloud && myUid && a.uid === myUid);
        const perms = a.permissions || window.VertexAPI.ROLE_PERMISSIONS[a.role] || [];
        const chips = perms.map(p => {
            const def = window.VertexAPI.ALL_PERMISSIONS.find(i => i.key === p);
            return `<span class="perm-chip">${escapeHtml(def ? def.label : p)}</span>`;
        }).join('');

        return `
            <tr>
                <td><strong style="color:var(--ink-primary);">${escapeHtml(a.name)}</strong>${a.role === 'Super Administrator' ? ' <span class="admin-title-badge" style="font-size:0.6rem;">Root</span>' : ''}</td>
                <td><code class="mono" style="font-weight:700;color:var(--brand-primary);background:var(--brand-sky-soft);padding:0.2rem 0.55rem;border-radius:6px;">${escapeHtml(a.email || a.username)}</code></td>
                <td><div style="font-weight:700;color:var(--ink-primary);font-size:0.84rem;">${escapeHtml(window.VertexAPI.normalizeRole(a.role))}</div><div class="perm-chip-list">${chips}</div></td>
                <td style="font-size:0.84rem;color:var(--ink-muted);">${escapeHtml(a.station || 'Central Desk')}</td>
                <td style="text-align:right;white-space:nowrap;">
                    <div style="display:inline-flex;gap:0.4rem;align-items:center;" id="accActions_${escapeHtml(keyId)}">
                        ${!isCloud ? `<button type="button" class="btn btn-primary btn-sm" onclick="testAccountSession('${escapeHtml(a.username)}')">Test Session &rarr;</button>` : ''}
                        ${!isRootOrSelf ? `<button type="button" class="btn btn-danger-outline btn-sm" onclick="confirmDeleteAccount('${escapeHtml(keyId)}')">${isCloud ? 'Revoke' : 'Delete'}</button>` : '<span style="font-size:0.72rem;color:var(--ink-muted);">Active Self</span>'}
                    </div>
                </td>
            </tr>
        `;
    }).join('');
}

async function renderPassesTable() {
    const tbody = document.getElementById('passesTableBody');
    const badge = document.getElementById('passCountBadge');
    if (!tbody) return;
    const passes = await window.VertexAPI.getAccessPasses();
    badge.textContent = `${passes.length} Passes`;

    if (!passes.length) {
        tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:2rem;color:var(--ink-muted);">No delegated access passes issued yet.</td></tr>`;
        return;
    }

    const baseUrl = window.location.href.split('?')[0].replace('access.html', '');
    tbody.innerHTML = passes.map(p => {
        const isRevoked = p.status === 'Revoked';
        const isExpired = p.expiresAt && new Date(p.expiresAt) < new Date();
        const magicUrl = `${baseUrl}admin.html?passkey=${encodeURIComponent(p.passkey)}`;
        const statusBadge = isRevoked
            ? `<span class="badge-status badge-urgency-emergency">Revoked</span>`
            : isExpired
                ? `<span class="badge-status badge-closed">Expired</span>`
                : `<span class="badge-status badge-scheduled">Active</span>`;
        const expiryStr = p.expiresAt ? new Date(p.expiresAt).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : 'Permanent';
        const perms = p.permissions || window.VertexAPI.ROLE_PERMISSIONS[p.role] || [];
        const chips = perms.map(perm => {
            const def = window.VertexAPI.ALL_PERMISSIONS.find(i => i.key === perm);
            return `<span class="perm-chip">${escapeHtml(def ? def.label : perm)}</span>`;
        }).join('');

        const isCloud = window.VertexAPI.isFirebaseMode && window.VertexAPI.isFirebaseMode();
        return `
            <tr>
                <td><strong style="color:var(--ink-primary);">${escapeHtml(p.name)}</strong><div class="mono" style="font-size:0.72rem;color:var(--ink-muted);">${escapeHtml(p.id)}</div></td>
                <td><code class="mono" style="font-weight:700;color:#0f766e;background:var(--brand-teal-soft);padding:0.2rem 0.5rem;border-radius:6px;font-size:0.75rem;">${escapeHtml(p.passkey)}</code></td>
                <td><div style="font-weight:700;color:var(--ink-primary);font-size:0.84rem;">${escapeHtml(window.VertexAPI.normalizeRole(p.role))}</div><div class="perm-chip-list">${chips}</div></td>
                <td class="mono" style="font-size:0.78rem;color:var(--ink-muted);white-space:nowrap;">${expiryStr}</td>
                <td>${statusBadge}</td>
                <td style="text-align:right;white-space:nowrap;">
                    <div style="display:inline-flex;gap:0.4rem;align-items:center;" id="passActions_${escapeHtml(p.id)}">
                        ${!isCloud && !isRevoked && !isExpired ? `<a href="${magicUrl}" class="btn btn-primary btn-sm">Launch &rarr;</a><button type="button" class="btn btn-outline btn-sm" onclick="copyDirectLink('${magicUrl}')">Copy</button>` : ''}
                        <button type="button" class="btn btn-outline btn-sm" onclick="togglePassStatus('${escapeHtml(p.id)}')">${isRevoked ? 'Activate' : 'Revoke'}</button>
                        <button type="button" class="btn btn-danger-outline btn-sm" onclick="confirmDeletePass('${escapeHtml(p.id)}')">Delete</button>
                    </div>
                </td>
            </tr>
        `;
    }).join('');
}

// Password-safe RBAC session switcher
window.testAccountSession = async function (username) {
    const res = await window.VertexAPI.switchAdminSession(username);
    if (res.success) {
        accessToast(`Switched session to ${username}. Launching Matrix...`, 'success');
        setTimeout(() => { window.location.href = 'admin.html'; }, 420);
    } else {
        accessToast(res.message || 'Could not switch session', 'error');
    }
};

window.confirmDeleteAccount = function (username) {
    const wrap = document.getElementById(`accActions_${username}`);
    if (!wrap) return;
    wrap.innerHTML = `<span class="confirm-inline-wrap"><button type="button" class="btn btn-sm" style="background:#dc2626;color:#fff;padding:0.22rem 0.65rem;" onclick="execDeleteAccount('${escapeHtml(username)}')">Confirm</button><button type="button" class="btn btn-outline btn-sm" style="padding:0.22rem 0.55rem;" onclick="renderAccountsTable()">Cancel</button></span>`;
};

window.execDeleteAccount = async function (username) {
    await window.VertexAPI.deleteAdminAccount(username);
    accessToast(`Removed admin account "${username}"`);
    await renderAccountsTable();
};

window.togglePassStatus = async function (id) {
    const res = await window.VertexAPI.revokeAccessPass(id);
    if (res.success) { accessToast(`Pass ${id} is now ${res.status}`); await renderPassesTable(); }
};

window.confirmDeletePass = function (id) {
    const wrap = document.getElementById(`passActions_${id}`);
    if (!wrap) return;
    wrap.innerHTML = `<span class="confirm-inline-wrap"><button type="button" class="btn btn-sm" style="background:#dc2626;color:#fff;padding:0.22rem 0.65rem;" onclick="execDeletePass('${escapeHtml(id)}')">Confirm</button><button type="button" class="btn btn-outline btn-sm" style="padding:0.22rem 0.55rem;" onclick="renderPassesTable()">Cancel</button></span>`;
};

window.execDeletePass = async function (id) {
    await window.VertexAPI.deleteAccessPass(id);
    accessToast(`Deleted pass ${id}`);
    await renderPassesTable();
};

window.copyDirectLink = function (url) {
    navigator.clipboard.writeText(url).then(() => accessToast('Magic link copied to clipboard', 'success')).catch(() => accessToast('Magic link ready'));
};
