/**
 * NYCON ENGINEERS — INTERACTIVE QUOTE STUDIO & ENGINEERING ESTIMATOR
 * Live itemized pricing, model photo preview, shaft kinematics, ReGen ROI & PDF print sheet.
 * Motto: "Service Before Self"
 */

document.addEventListener('DOMContentLoaded', () => {
    initElevatorConfigurator();
});

const MODEL_META = {
    'Ocean-X': {
        badge: 'Nycon Ocean-X',
        photo: 'assets/model-ocean-x.jpg',
        pit: '1,600 mm',
        baseMin: 115000,
        baseMax: 175000,
        floorUnit: 4100,
        leadBase: 12,
        speedFn: f => (f > 40 ? 7.0 : f > 22 ? 5.0 : f > 12 ? 3.5 : 2.5)
    },
    'Riviera': {
        badge: 'Nycon Riviera',
        photo: 'assets/model-riviera.jpg',
        pit: '1,200 mm',
        baseMin: 98000,
        baseMax: 148000,
        floorUnit: 4400,
        leadBase: 14,
        speedFn: f => (f > 18 ? 3.0 : 2.0)
    },
    'Breeza': {
        badge: 'Nycon Breeza',
        photo: 'assets/model-breeza.jpg',
        pit: '0 mm (Pitless)',
        baseMin: 36000,
        baseMax: 52000,
        floorUnit: 3200,
        leadBase: 6,
        speedFn: () => 1.0
    },
    'Freight': {
        badge: 'Nycon Titan-Freight',
        photo: 'assets/model-freight.jpg',
        pit: '1,500 mm',
        baseMin: 82000,
        baseMax: 128000,
        floorUnit: 3900,
        leadBase: 10,
        speedFn: f => (f > 10 ? 1.5 : 1.0)
    },
    'Medix': {
        badge: 'Nycon Medix-Care',
        photo: 'assets/model-medix.jpg',
        pit: '1,400 mm',
        baseMin: 86000,
        baseMax: 132000,
        floorUnit: 3800,
        leadBase: 10,
        speedFn: f => (f > 12 ? 2.0 : 1.5)
    }
};

function getModelProfile(modelValue) {
    for (const key of Object.keys(MODEL_META)) {
        if (modelValue.includes(key)) return MODEL_META[key];
    }
    return MODEL_META['Ocean-X'];
}

function initElevatorConfigurator() {
    const form = document.getElementById('elevatorQuoteForm');
    if (!form) return;

    const modelSelect    = document.getElementById('cfgModel');
    const serviceSelect  = document.getElementById('cfgService');
    const floorsInput    = document.getElementById('cfgFloors');
    const capacitySelect = document.getElementById('cfgCapacity');
    const finishSelect   = document.getElementById('cfgFinish');
    const driveSelect    = document.getElementById('cfgDrive');
    const urgencySelect  = document.getElementById('cfgUrgency');
    const submitBtn      = document.getElementById('submitQuoteBtn');
    const successBox     = document.getElementById('quoteSuccessMessage');
    const printBtn       = document.getElementById('printSpecBtn');
    const printDateStamp = document.getElementById('printDateStamp');

    if (printDateStamp) {
        printDateStamp.textContent = 'Spec Date: ' + new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
    }

    // URL Pre-selection
    const params = new URLSearchParams(window.location.search);
    if (params.has('model') && modelSelect) {
        const target = params.get('model').toLowerCase();
        for (const opt of modelSelect.options) {
            if (opt.value.toLowerCase().includes(target)) { modelSelect.value = opt.value; break; }
        }
    }
    if (params.has('service') && serviceSelect) {
        const target = params.get('service').toLowerCase();
        for (const opt of serviceSelect.options) {
            if (opt.value.toLowerCase().includes(target)) { serviceSelect.value = opt.value; break; }
        }
    }
    if (params.has('urgency') && urgencySelect) {
        urgencySelect.value = params.get('urgency') === 'emergency' ? 'Emergency' : params.get('urgency');
    }

    // Sync Visual Model Tiles <-> Select
    const modelTiles = document.querySelectorAll('.model-pick-tile');
    function syncModelTiles() {
        const current = (modelSelect.value || '').trim();
        modelTiles.forEach(tile => {
            const match = (tile.dataset.model || '').trim() === current;
            tile.classList.toggle('active', match);
            tile.setAttribute('aria-pressed', match ? 'true' : 'false');
        });
    }
    modelTiles.forEach(tile => {
        tile.addEventListener('click', () => {
            modelSelect.value = tile.dataset.model;
            syncModelTiles();
            calculateEstimate();
        });
    });

    // Sync Finish Swatches <-> Select
    const swatches = document.querySelectorAll('.swatch-pill');
    function syncSwatches() {
        const current = (finishSelect.value || '').trim();
        swatches.forEach(sw => {
            const match = (sw.dataset.finish || '').trim() === current;
            sw.classList.toggle('active', match);
            sw.setAttribute('aria-pressed', match ? 'true' : 'false');
        });
    }
    swatches.forEach(sw => {
        sw.addEventListener('click', () => {
            finishSelect.value = sw.dataset.finish;
            syncSwatches();
            calculateEstimate();
        });
    });

    function calculateEstimate() {
        const modelVal  = modelSelect.value;
        const profile   = getModelProfile(modelVal);
        const floors    = Math.max(2, parseInt(floorsInput.value, 10) || 10);
        const service   = serviceSelect.value;
        const capacity  = capacitySelect.value;
        const finish    = finishSelect.value;
        const drive     = driveSelect.value;

        const riseMeters = Number((floors * 3.7).toFixed(1));
        const speedNum   = profile.speedFn(floors);
        const travelSec  = Math.round((riseMeters / speedNum) + 4.5);

        let baseMin = profile.baseMin;
        let baseMax = profile.baseMax;
        if (service.includes('Maintenance')) {
            baseMin = Math.round(baseMin * 0.14);
            baseMax = Math.round(baseMax * 0.16);
        } else if (service.includes('Modernization')) {
            baseMin = Math.round(baseMin * 0.72);
            baseMax = Math.round(baseMax * 0.75);
        } else if (service.includes('Retrofit')) {
            baseMin = Math.round(baseMin * 0.42);
            baseMax = Math.round(baseMax * 0.48);
        } else if (service.includes('Renovation')) {
            baseMin = 24000;
            baseMax = 42000;
        }

        const shaftCost = service.includes('Maintenance')
            ? floors * 420
            : service.includes('Renovation')
                ? floors * 180
                : floors * profile.floorUnit;

        let finishAdj = 0;
        if (finish.includes('Glass') || finish.includes('Sandstone')) finishAdj += 16000;
        if (finish.includes('Medical')) finishAdj += 12000;
        if (capacity.includes('2,500')) finishAdj += 18000;
        else if (capacity.includes('5,000')) finishAdj += 28000;
        else if (capacity.includes('1,600')) finishAdj += 8500;

        let driveAdj = 0;
        if (drive.includes('AI Neuro') || drive.includes('MagLev')) driveAdj = 22000;
        else if (drive.includes('Hydraulic')) driveAdj = -6000;

        if (service.includes('Maintenance')) {
            finishAdj = Math.round(Math.max(0, finishAdj) * 0.1);
            driveAdj = Math.round(Math.max(0, driveAdj) * 0.1);
        }

        const totalMin = Math.max(4500, baseMin + shaftCost + finishAdj + driveAdj);
        const totalMax = Math.max(totalMin + 4000, Math.round(baseMax + shaftCost * 1.28 + Math.max(0, finishAdj) * 1.2 + Math.max(0, driveAdj) * 1.25));

        // Annual ReGen Savings estimate (kWh & USD @ $0.16/kWh commercial)
        const annualKwhSaved = drive.includes('Regenerative') || drive.includes('AI')
            ? Math.round(floors * 680 * (speedNum / 2.2))
            : Math.round(floors * 260);
        const annualUsdSaved = Math.round(annualKwhSaved * 0.16);

        const leadLow = service.includes('Maintenance') ? 1 : profile.leadBase + (floors > 30 ? 4 : 0);
        const leadHigh = leadLow + (service.includes('Maintenance') ? 1 : 3);

        // Update UI
        const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
        setTxt('cfgFloorsDisplay', `${floors} Floors`);
        setTxt('cfgShaftHeight', `≈ ${riseMeters} m rise`);
        setTxt('estPriceMin', '$' + totalMin.toLocaleString());
        setTxt('estPriceMax', '$' + totalMax.toLocaleString());
        setTxt('estSpeed', `${speedNum.toFixed(1)} m/s`);
        setTxt('estTravelTime', `${travelSec} sec`);
        setTxt('estEnergySave', `$${annualUsdSaved.toLocaleString()}/yr`);
        setTxt('estLeadTime', `${leadLow}–${leadHigh} wks`);
        setTxt('estModelBadge', profile.badge);
        setTxt('estPitBadge', `Pit: ${profile.pit}`);
        setTxt('brkBase', '$' + baseMin.toLocaleString());
        setTxt('brkFloors', String(floors));
        setTxt('brkShaft', '$' + shaftCost.toLocaleString());
        setTxt('brkFinish', (finishAdj >= 0 ? '+$' : '-$') + Math.abs(finishAdj).toLocaleString());
        setTxt('brkDrive', (driveAdj >= 0 ? '+$' : '-$') + Math.abs(driveAdj).toLocaleString());
        setTxt('sumService', service.replace('Complete ', '').replace('Building ', ''));
        setTxt('sumFinish', finish.split('&')[0].trim());
        setTxt('sumRise', `${riseMeters} m (${floors} stops)`);

        const previewImg = document.getElementById('estModelPhoto');
        if (previewImg && previewImg.getAttribute('src') !== profile.photo) {
            previewImg.style.opacity = '0.35';
            setTimeout(() => {
                previewImg.src = profile.photo;
                previewImg.alt = profile.badge + ' preview';
                previewImg.style.opacity = '1';
            }, 90);
        }

        return {
            minFormatted: '$' + totalMin.toLocaleString(),
            maxFormatted: '$' + totalMax.toLocaleString(),
            speed: `${speedNum.toFixed(1)} m/s`,
            profile,
            riseMeters,
            annualUsdSaved
        };
    }

    [modelSelect, serviceSelect, floorsInput, capacitySelect, finishSelect, driveSelect].forEach(el => {
        if (!el) return;
        el.addEventListener('input', () => { syncModelTiles(); syncSwatches(); calculateEstimate(); });
        el.addEventListener('change', () => { syncModelTiles(); syncSwatches(); calculateEstimate(); });
    });

    // Step indicator highlights on focus
    const stepChip1 = document.getElementById('stepChip1');
    const stepChip2 = document.getElementById('stepChip2');
    const stepChip3 = document.getElementById('stepChip3');
    ['clientName', 'clientEmail', 'clientPhone', 'clientCompany'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.addEventListener('focus', () => {
            if (stepChip1) stepChip1.classList.remove('active');
            if (stepChip2) stepChip2.classList.add('active');
        });
    });

    if (printBtn) {
        printBtn.addEventListener('click', () => window.print());
    }

    syncModelTiles();
    syncSwatches();
    calculateEstimate();

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.innerHTML = '<span>Transmitting to Nycon Admins...</span>';
        }

        const est = calculateEstimate();
        const formData = {
            customerName: document.getElementById('clientName').value.trim(),
            email: document.getElementById('clientEmail').value.trim(),
            phone: document.getElementById('clientPhone').value.trim(),
            company: document.getElementById('clientCompany').value.trim() || 'Private Client',
            buildingType: document.getElementById('cfgBuildingType').value,
            elevatorType: modelSelect.value,
            floors: parseInt(floorsInput.value, 10) || 10,
            capacity: capacitySelect.value,
            speed: est.speed,
            urgency: urgencySelect.value,
            serviceType: serviceSelect.value,
            estimatedBudget: `${est.minFormatted} - ${est.maxFormatted}`,
            message: `[Finish: ${finishSelect.value} | Drive: ${driveSelect.value} | Rise: ${est.riseMeters}m] ` + document.getElementById('clientMessage').value.trim()
        };

        try {
            const res = await window.VertexAPI.submitQuery(formData);
            if (res.success && res.query) {
                form.style.display = 'none';
                successBox.style.display = 'block';
                const tid = res.query.id;
                document.getElementById('ticketTrackingId').textContent = tid;

                const trackLink = document.getElementById('trackTicketLink');
                if (trackLink) trackLink.href = `contact.html?ticket=${encodeURIComponent(tid)}`;

                const summary = document.getElementById('submittedSpecSummary');
                if (summary) {
                    summary.innerHTML = `
                        <div><span style="color:var(--ink-muted);display:block;font-size:0.7rem;text-transform:uppercase;font-weight:700;">System</span><strong>${est.profile.badge}</strong></div>
                        <div><span style="color:var(--ink-muted);display:block;font-size:0.7rem;text-transform:uppercase;font-weight:700;">Estimate</span><strong class="mono">${est.minFormatted}–${est.maxFormatted}</strong></div>
                        <div><span style="color:var(--ink-muted);display:block;font-size:0.7rem;text-transform:uppercase;font-weight:700;">Floors / Speed</span><strong class="mono">${formData.floors}F • ${est.speed}</strong></div>
                        <div><span style="color:var(--ink-muted);display:block;font-size:0.7rem;text-transform:uppercase;font-weight:700;">Priority</span><strong>${formData.urgency}</strong></div>
                    `;
                }

                if (stepChip1) stepChip1.classList.remove('active');
                if (stepChip2) stepChip2.classList.remove('active');
                if (stepChip3) stepChip3.classList.add('active');

                const copyBtn = document.getElementById('copyTicketBtn');
                if (copyBtn) {
                    copyBtn.onclick = () => {
                        navigator.clipboard.writeText(tid).catch(() => {});
                        copyBtn.textContent = 'Copied ✓';
                        if (window.nyconToast) window.nyconToast(`Copied reference ID ${tid}`, 'success');
                        setTimeout(() => { copyBtn.textContent = 'Copy ID'; }, 2000);
                    };
                }

                const againBtn = document.getElementById('configureAnotherBtn');
                if (againBtn) {
                    againBtn.onclick = () => {
                        successBox.style.display = 'none';
                        form.style.display = 'grid';
                        submitBtn.disabled = false;
                        submitBtn.innerHTML = '<span>Submit Official Inquiry</span>';
                        if (stepChip3) stepChip3.classList.remove('active');
                        if (stepChip1) stepChip1.classList.add('active');
                    };
                }

                window.scrollTo({ top: 0, behavior: 'smooth' });
            } else {
                if (window.nyconToast) window.nyconToast('Submission failed. Please retry.', 'error');
                submitBtn.disabled = false;
                submitBtn.textContent = 'Submit Official Inquiry';
            }
        } catch (err) {
            console.error('Error submitting query', err);
            if (window.nyconToast) window.nyconToast('Network error submitting inquiry. Please try again.', 'error');
            submitBtn.disabled = false;
            submitBtn.textContent = 'Submit Official Inquiry';
        }
    });
}
