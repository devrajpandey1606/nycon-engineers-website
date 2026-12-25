/**
 * NYCON ENGINEERS — MASTER FRONTEND CONTROLLER
 * Handles navigation drawer, active state, live shaft simulator, toast system & hidden Admin gateway.
 * Motto: "Service Before Self"
 */

document.addEventListener('DOMContentLoaded', () => {
    initMobileNav();
    initElevatorSimulator();
    initSecretAdminGateway();
    highlightActivePage();
});

/* Global Toast Helper (replaces raw browser alerts) */
window.nyconToast = function (message, variant = 'info') {
    let toast = document.getElementById('globalNyconToast');
    if (!toast) {
        toast = document.createElement('div');
        toast.id = 'globalNyconToast';
        toast.className = 'nycon-toast';
        document.body.appendChild(toast);
    }
    toast.className = 'nycon-toast show ' + (variant === 'error' ? 'error' : variant === 'success' ? 'success' : '');
    toast.textContent = message;
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => { toast.classList.remove('show'); }, 3200);
};

/* 1. Mobile Navigation Drawer */
function initMobileNav() {
    const toggleBtn = document.querySelector('.mobile-toggle');
    const drawer = document.querySelector('.mobile-drawer');
    if (!toggleBtn || !drawer) return;

    toggleBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const isOpen = drawer.classList.toggle('open');
        toggleBtn.setAttribute('aria-expanded', isOpen);
        document.body.style.overflow = isOpen ? 'hidden' : '';
    });

    document.addEventListener('click', (e) => {
        if (drawer.classList.contains('open') && !drawer.contains(e.target) && !toggleBtn.contains(e.target)) {
            drawer.classList.remove('open');
            toggleBtn.setAttribute('aria-expanded', 'false');
            document.body.style.overflow = '';
        }
    });

    drawer.querySelectorAll('.mobile-nav-link, .btn').forEach(link => {
        link.addEventListener('click', () => {
            drawer.classList.remove('open');
            toggleBtn.setAttribute('aria-expanded', 'false');
            document.body.style.overflow = '';
        });
    });
}

/* 2. Active Page Indicator */
function highlightActivePage() {
    const currentPath = window.location.pathname.split('/').pop() || 'index.html';
    document.querySelectorAll('.nav-link, .mobile-nav-link').forEach(link => {
        const href = link.getAttribute('href');
        const active = href && (href === currentPath || (currentPath === '' && href === 'index.html'));
        link.classList.toggle('active', !!active);
    });
}

/* 3. Interactive Glass Shaft Simulator */
function initElevatorSimulator() {
    const cabin = document.getElementById('simCabin');
    const cabinFloorTag = document.getElementById('cabinFloorTag');
    const telemSpeed = document.getElementById('telemSpeed');
    const telemPower = document.getElementById('telemPower');
    const telemFloor = document.getElementById('telemFloor');
    const telemDoor = document.getElementById('telemDoor');
    const floorButtons = document.querySelectorAll('.floor-btn');
    if (!cabin || !floorButtons.length) return;

    const floorConfig = {
        'G':  { top: 254, label: 'LOBBY (G)', speed: 0 },
        '12': { top: 193, label: 'FL 12', speed: 4.5 },
        '24': { top: 132, label: 'FL 24', speed: 6.0 },
        '38': { top: 71,  label: 'FL 38', speed: 7.0 },
        'PH': { top: 12,  label: 'SKY DECK (PH)', speed: 0 }
    };

    let isMoving = false;
    let currentFloor = 'G';

    floorButtons.forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.preventDefault();
            const target = btn.getAttribute('data-floor');
            if (!floorConfig[target] || isMoving || target === currentFloor) return;
            floorButtons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            travelToFloor(target);
        });
    });

    function travelToFloor(floorKey) {
        isMoving = true;
        const cfg = floorConfig[floorKey];
        const goingUp = cfg.top < floorConfig[currentFloor].top;

        if (telemDoor) telemDoor.textContent = 'LOCKED (INTERLOCK)';
        if (telemSpeed) telemSpeed.textContent = (cfg.speed || 5.5).toFixed(1) + ' m/s';
        if (telemPower) telemPower.textContent = goingUp ? '28.4 kW (DRIVE)' : '-19.2 kW (REGEN)';
        if (telemFloor) telemFloor.textContent = (goingUp ? 'ASC → ' : 'DSC → ') + cfg.label;

        cabin.style.top = cfg.top + 'px';

        setTimeout(() => {
            currentFloor = floorKey;
            if (cabinFloorTag) cabinFloorTag.textContent = floorKey;
            if (telemSpeed) telemSpeed.textContent = '0.0 m/s';
            if (telemPower) telemPower.textContent = '0.3 kW (STANDBY)';
            if (telemDoor) telemDoor.textContent = 'OPEN (CLEAR)';
            if (telemFloor) telemFloor.textContent = cfg.label;
            isMoving = false;
        }, 1180);
    }
}

/* 4. Hidden Admin Gateway (Ctrl+Shift+A or Triple-click footer dot) */
function initSecretAdminGateway() {
    let secretClickCount = 0;
    let secretTimer = null;

    let modalOverlay = document.getElementById('secretAdminModal');
    if (!modalOverlay) {
        modalOverlay = document.createElement('div');
        modalOverlay.id = 'secretAdminModal';
        modalOverlay.className = 'admin-modal-overlay';
        modalOverlay.innerHTML = `
            <div class="admin-modal-card" role="dialog" aria-modal="true" aria-label="Restricted Admin Gateway">
                <button type="button" class="admin-modal-close" id="closeAdminModal" aria-label="Close">&times;</button>
                <div style="text-align:center;">
                    <img src="assets/nycon-logo.jpg" alt="Nycon Engineers Logo" style="width:62px;height:62px;border-radius:14px;border:1.5px solid rgba(2,132,199,0.45);box-shadow:0 8px 20px rgba(7,16,31,0.18);margin:0 auto 0.85rem;display:block;">
                    <div style="font-size:0.68rem;font-weight:800;color:#0284c7;letter-spacing:0.14em;text-transform:uppercase;">Service Before Self</div>
                    <h2 style="font-size:1.3rem;color:#0a1628;margin:0.2rem 0;">Nycon Admin Gateway</h2>
                    <p style="font-size:0.84rem;color:#64748b;">Restricted Dispatch &amp; Administration Access</p>
                </div>

                <div id="modalAuthAlert" style="display:none;padding:0.65rem 0.85rem;border-radius:10px;font-size:0.82rem;font-weight:600;text-align:center;"></div>

                <form id="secretLoginForm" style="display:flex;flex-direction:column;gap:0.95rem;">
                    <div class="form-group">
                        <label class="form-label" for="adminUserField">Admin ID / Username</label>
                        <input type="text" id="adminUserField" class="form-control" placeholder="Enter Admin ID" autocomplete="username" required>
                    </div>
                    <div class="form-group">
                        <label class="form-label" for="adminPassField">Password</label>
                        <input type="password" id="adminPassField" class="form-control" placeholder="Enter password" autocomplete="current-password" required>
                    </div>
                    <button type="submit" id="secretSubmitBtn" class="btn btn-primary" style="width:100%;margin-top:0.25rem;">Authenticate &rarr;</button>
                    <a href="admin.html" class="btn btn-outline btn-sm" style="width:100%;">Open Full Admin Portal</a>
                </form>
            </div>
        `;
        document.body.appendChild(modalOverlay);
    }

    const closeBtn = document.getElementById('closeAdminModal');
    if (closeBtn) closeBtn.addEventListener('click', () => modalOverlay.classList.remove('open'));
    modalOverlay.addEventListener('click', (e) => {
        if (e.target === modalOverlay) modalOverlay.classList.remove('open');
    });

    window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && modalOverlay.classList.contains('open')) {
            modalOverlay.classList.remove('open');
        }
        if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'A' || e.key === 'a')) {
            e.preventDefault();
            modalOverlay.classList.toggle('open');
            const userField = document.getElementById('adminUserField');
            if (userField && modalOverlay.classList.contains('open')) userField.focus();
        }
    });

    document.addEventListener('click', (e) => {
        if (e.target.classList.contains('secret-operator-trigger')) {
            secretClickCount++;
            clearTimeout(secretTimer);
            if (secretClickCount >= 3) {
                secretClickCount = 0;
                modalOverlay.classList.add('open');
            } else {
                secretTimer = setTimeout(() => { secretClickCount = 0; }, 1200);
            }
        }
    });

    const loginForm = document.getElementById('secretLoginForm');
    if (loginForm) {
        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const u = document.getElementById('adminUserField').value.trim();
            const p = document.getElementById('adminPassField').value;
            const alertBox = document.getElementById('modalAuthAlert');
            const submitBtn = document.getElementById('secretSubmitBtn');

            if (!u || !p || !window.VertexAPI) return;
            if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'Verifying...'; }

            const res = await window.VertexAPI.login(u, p);
            if (res.success) {
                alertBox.style.display = 'block';
                alertBox.style.background = '#d1fae5';
                alertBox.style.color = '#065f46';
                alertBox.textContent = 'Authenticated. Redirecting to Admin Command Matrix...';
                setTimeout(() => { window.location.href = 'admin.html'; }, 350);
            } else {
                alertBox.style.display = 'block';
                alertBox.style.background = '#fee2e2';
                alertBox.style.color = '#991b1b';
                alertBox.textContent = res.message || 'Invalid Admin ID or password.';
                document.getElementById('adminPassField').value = '';
                if (submitBtn) { submitBtn.disabled = false; submitBtn.innerHTML = 'Authenticate &rarr;'; }
            }
        });
    }
}
