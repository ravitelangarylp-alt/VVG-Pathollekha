window.matchStudentNames = function(dbName, uiName) {
    if(!dbName || !uiName) return false;
    // अत्यन्त काठिन्यवत् म्यचिङ्ग - सर्वान् स्पेस, विसर्ग, कोलन एवम् अगोचरान् अक्षरान् तुदति
    let cleanDb = String(dbName).split('(')[0].replace(/[\s:ः\u200B-\u200D\uFEFF]/g, '').trim();
    let cleanUi = String(uiName).split('(')[0].replace(/[\s:ः\u200B-\u200D\uFEFF]/g, '').trim();
    return cleanDb === cleanUi && cleanDb !== "";
};

// ============================================================
// LOGIN GATEWAY & SESSION MANAGEMENT
// ============================================================
const SESSION_KEY = 'vvg_session';

function syncFcmTokenToSheet(token) {
    if (!token) return;
    try { localStorage.setItem('vvg_fcm_token', token); } catch (e) {}
    const acharya = (typeof currentLoggedIn !== 'undefined' && currentLoggedIn) ? currentLoggedIn : '';
    if (!acharya) return;
    if (typeof GOOGLE_SCRIPT_URL === 'undefined') return;
    const formData = new URLSearchParams();
    formData.append('action', 'saveFcmToken');
    formData.append('acharya', acharya);
    formData.append('token', token);
    fetch(GOOGLE_SCRIPT_URL, { method: 'POST', body: formData }).catch(() => {});
}

// Backward-compatible: resolve token from Android bridge, stored token, or in-memory token
function syncVvgFcmToken(acharyaName) {
    if (!acharyaName) return;
    const token = (window.VVGApp && typeof window.VVGApp.getFcmToken === 'function')
        ? window.VVGApp.getFcmToken()
        : (window._vvgFcmToken || localStorage.getItem('vvg_fcm_token') || '');
    syncFcmTokenToSheet(token);
}

window.onVvgTokenReady = function(token) {
    window._vvgFcmToken = token;
    syncFcmTokenToSheet(token);
};

// Android bridge callback name exposed for WebView injection
window.receiveFcmToken = syncFcmTokenToSheet;

function saveSession(userData) {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(userData));
    if (userData && userData.name) {
        const stored = localStorage.getItem('vvg_fcm_token') || '';
        if (stored) syncFcmTokenToSheet(stored);
        else syncVvgFcmToken(userData.name);
    }
}

function getSession() {
    try {
        const data = sessionStorage.getItem(SESSION_KEY);
        return data ? JSON.parse(data) : null;
    } catch (e) {
        return null;
    }
}

function clearSession() {
    sessionStorage.removeItem(SESSION_KEY);
}

function restoreSession() {
    const session = getSession();
    if (session) {
        currentLoggedIn = session.name || "";
        isAdmin = session.role === 'admin' || false;
        isGana = session.role === 'gana' || false;
        currentGana = session.gana || "";
        syncVvgFcmToken(currentLoggedIn);
        return true;
    }
    return false;
}
function showLoginGateway() {
    document.getElementById('loginGateway').style.display = 'flex';
    document.getElementById('appShell').style.display = 'none';
    // Reset to login tab
    switchLoginTab('login');
    // Update login button state based on data loading status
    updateLoginButtonState();
}

function hideLoginGateway() {
    document.getElementById('loginGateway').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
}

function switchLoginTab(tab) {
    document.querySelectorAll('.login-tab').forEach(btn => {
        btn.classList.remove('active');
        btn.setAttribute('aria-selected', 'false');
    });
    document.querySelectorAll('.login-tab-panel').forEach(panel => panel.hidden = true);
    
    const activeBtn = document.querySelector(`.login-tab[data-tab="${tab}"]`);
    const activePanel = document.getElementById(`${tab}Tab`);
    if (activeBtn) {
        activeBtn.classList.add('active');
        activeBtn.setAttribute('aria-selected', 'true');
    }
    if (activePanel) activePanel.hidden = false;
}

function getSelectedRole() {
    const checked = document.querySelector('input[name="role"]:checked');
    return checked ? checked.value : 'acharya';
}

function getSelectedCreateRole() {
    const checked = document.querySelector('input[name="createRole"]:checked');
    return checked ? checked.value : 'acharya';
}

function updateRolePillSelection(containerSelector, role) {
    document.querySelectorAll(`${containerSelector} .role-pill`).forEach(pill => {
        const input = pill.querySelector('input[type="radio"]');
        if (input && input.value === role) {
            input.checked = true;
        }
    });
}

function handleLoginRoleChange() {
    const role = getSelectedRole();
    const usernameGroup = document.getElementById('usernameGroup');
    const usernameInput = document.getElementById('loginUsername');
    const pinAndLoginFields = document.getElementById('pinAndLoginFields');
    const parentComingSoon = document.getElementById('parentComingSoon');
    const ganaRoleField = document.getElementById('ganaRoleField');
    
    if (role === 'parent') {
        if (usernameGroup) usernameGroup.style.display = 'none';
        if (usernameInput) usernameInput.removeAttribute('required');
        if (pinAndLoginFields) pinAndLoginFields.style.display = 'none';
        if (parentComingSoon) parentComingSoon.style.display = 'block';
        if (ganaRoleField) ganaRoleField.style.display = 'none';
    } else if (role === 'gana') {
        if (usernameGroup) usernameGroup.style.display = 'none';
        if (usernameInput) usernameInput.removeAttribute('required');
        if (pinAndLoginFields) pinAndLoginFields.style.display = 'block';
        if (parentComingSoon) parentComingSoon.style.display = 'none';
        if (ganaRoleField) ganaRoleField.style.display = 'block';
    } else {
        if (usernameGroup) usernameGroup.style.display = 'block';
        if (usernameInput) usernameInput.setAttribute('required', 'required');
        if (pinAndLoginFields) pinAndLoginFields.style.display = 'block';
        if (parentComingSoon) parentComingSoon.style.display = 'none';
        if (ganaRoleField) ganaRoleField.style.display = 'none';
    }
}

async function handleLogin(event) {
    event.preventDefault();

    const btn = event.target.querySelector('button[type="submit"]');
    const origText = btn.innerText;

    // Show/hide error message helper
    const errEl = document.getElementById('loginErrorMsg');
    const showErr = (msg) => { if (errEl) { errEl.textContent = msg; errEl.style.display = 'block'; } };
    const hideErr = () => { if (errEl) { errEl.style.display = 'none'; } };

    try {
        hideErr();

        const role = getSelectedRole();
        const username = document.getElementById('loginUsername').value.trim();
        const pin = document.getElementById('loginPin').value.trim();

        // Manual validation (novalidate on form, so we validate manually)
        if (role !== 'gana' && !username) { showErr("कृपया यूजरनाम लिखें! (Please enter username)"); btn.innerText = origText; btn.disabled = false; return; }
        if (!pin) { showErr("कृपया पासवर्ड/फोन नंबर लिखें! (Please enter PIN/password)"); btn.innerText = origText; btn.disabled = false; return; }

        // Ensure data is loaded before proceeding (load from cache instantly, refresh in background)
        if (!isDataLoaded) {
            btn.innerText = "सम्पर्कः क्रियते...";
            btn.disabled = true;
            await ensureDataLoaded();
        }

        btn.innerText = "प्रवेशयतु...";
        btn.disabled = true;

        // Normalize entered password (phone number)
        const normalizedPin = normalizePhone(pin);

        if (role === 'admin') {
            const adminUser = username.toLowerCase().trim();
            const adminPass = settingsData['AdminPassword'] || '9999';
            if (adminUser === 'admin' && pin === String(adminPass).trim()) {
                isAdmin = true;
                currentLoggedIn = "Admin";
                saveSession({ name: "Admin", role: 'admin', timestamp: Date.now() });
                hideLoginGateway();
                initializeApp();
                document.getElementById('floatingAskAiBtn').style.display = 'block';
                document.getElementById('floatingLiveBtn').style.display = 'block';
            } else {
                showErr("असमीचीनः प्रशासक-यूजरनाम/पासवर्ड!");
                btn.innerText = origText;
                btn.disabled = false;
            }
        } else if (role === 'acharya') {
            const enteredInput = username.trim();
            const enteredLower = enteredInput.toLowerCase();
            const normalizedPin = normalizePhone(pin);

            const matchedAcharya = acharyasData.find(a => {
                if (!a.Name) return false;
                const usernameMatch = String(a.Username || '').trim().toLowerCase() === enteredLower;
                const nameMatch = String(a.Name || '').trim() === enteredInput;
                return usernameMatch || nameMatch;
            });

            if (matchedAcharya) {
                const storedPassword = normalizePhone(String(matchedAcharya.Password || "").trim());
                if (storedPassword === normalizedPin) {
                    isAdmin = false;
                    currentLoggedIn = matchedAcharya.Name;
                    saveSession({ name: matchedAcharya.Name, role: 'acharya', timestamp: Date.now() });
                    hideLoginGateway();
                    initializeApp();
                    document.getElementById('floatingAskAiBtn').style.display = 'block';
                    document.getElementById('floatingLiveBtn').style.display = 'block';
                    checkAndShowPendingAcharyasPopup();
                } else {
                    showErr("असमीचीनः फोन नंबर/पिन!");
                    btn.innerText = origText;
                    btn.disabled = false;
                }
            } else {
                showErr("यूजरनाम/नाम न लब्धः (Username or Sanskrit name not found)!");
                btn.innerText = origText;
                btn.disabled = false;
            }
        } else if (role === 'parent') {
            isAdmin = false;
            currentLoggedIn = username;
            saveSession({ name: username, role: 'parent', timestamp: Date.now() });
            hideLoginGateway();
            initializeApp();
            document.getElementById('floatingAskAiBtn').style.display = 'block';
            document.getElementById('floatingLiveBtn').style.display = 'block';
        } else if (role === 'gana') {
            const ganaSelect = document.getElementById('ganaRoleSelect');
            const gana = ganaSelect ? ganaSelect.value.trim() : '';
            if (!gana) { showErr("कृपया गणं चिनोतु! (Please select a Gana)"); btn.innerText = origText; btn.disabled = false; return; }

            const ganaToUsername = {
                'तपः': 'tapas',
                'तेजः': 'tejas',
                'ओजः': 'ojas',
                'वर्चः': 'varchas',
                'प्रेयः': 'preyah',
                'श्रेयः': 'shreyas',
                'भ्राजः': 'bhrajas',
                'यशः': 'yashas'
            };
            const ganaUsername = ganaToUsername[gana] || gana;

            try {
                const formData = new URLSearchParams();
                formData.append('action', 'ganaLogin');
                formData.append('username', ganaUsername);
                formData.append('password', pin);
                formData.append('gana', gana);

                const response = await fetch(GOOGLE_SCRIPT_URL, { method: 'POST', body: formData });
                const result = await response.text();
                let res;
                try { res = JSON.parse(result); } catch (e) { res = { status: 'error', message: result }; }

                if (res.status === 'success' && res.gana) {
                    isGana = true;
                    currentGana = res.gana;
                    currentLoggedIn = res.username || username;
                    saveSession({ name: currentLoggedIn, role: 'gana', gana: currentGana, timestamp: Date.now() });
                    hideLoginGateway();
                    showGanaDashboard();
                } else {
                    showErr(res.message || "गण-प्रमुखः प्रवेशे दोषः जातः। (Gana login failed)");
                    btn.innerText = origText;
                    btn.disabled = false;
                }
            } catch (e) {
                console.error("Gana login error:", e);
                showErr("नेटवर्क-दोषः। कृपया पुनः प्रयत्नतु। (Network error)");
                btn.innerText = origText;
                btn.disabled = false;
            }
        }
    } catch (err) {
        console.error("Login error:", err);
        showErr("दोषः जातः। कृपया पुनः प्रयत्नतु। (Error, please try again)");
        btn.innerText = origText;
        btn.disabled = false;
    } finally {
        // Final safety net: ensure button is re-enabled if still disabled
        setTimeout(() => {
            const b = document.querySelector('#loginForm button[type="submit"]');
            if (b && b.disabled) {
                b.disabled = false;
                b.innerText = 'प्रवेशः (Login)';
            }
        }, 100);
    }
}


async function handleGanaLogin(event) {
    event.preventDefault();
    
    if (!isDataLoaded) {
        alert("दत्तांशः आगच्छन् अस्ति... कृपया क्षणम् प्रतीक्षतु। (Data loading... please wait)");
        return;
    }
    
    const ganaSelect = document.getElementById('ganaSelect');
    const ganaUsername = document.getElementById('ganaUsername');
    const ganaPin = document.getElementById('ganaPin');
    
    const gana = ganaSelect ? ganaSelect.value.trim() : '';
    const username = ganaUsername ? ganaUsername.value.trim() : '';
    const password = ganaPin ? ganaPin.value.trim() : '';
    
    if (!gana) return alert("कृपया गणं चिनोतु! (Please select a Gana)");
    if (!username) return alert("कृपया यूजरनाम लिखें!");
    if (!password) return alert("कृपया पिन लिखें!");
    
    const btn = event.target.querySelector('button[type="submit"]');
    const origText = btn.innerText;
    btn.innerText = "प्रवेशयतु...";
    btn.disabled = true;
    
    try {
        const formData = new URLSearchParams();
        formData.append('action', 'ganaLogin');
        formData.append('username', username);
        formData.append('password', password);
        formData.append('gana', gana);
        
        const response = await fetch(GOOGLE_SCRIPT_URL, { method: 'POST', body: formData });
        const result = await response.text();
        let res;
        try { res = JSON.parse(result); } catch (e) { res = { status: 'error', message: result }; }
        
        if (res.status === 'success' && res.gana) {
            isGana = true;
            currentGana = res.gana;
            currentLoggedIn = res.username || username;
            saveSession({ name: currentLoggedIn, role: 'gana', gana: currentGana, timestamp: Date.now() });
            hideLoginGateway();
            showGanaDashboard();
        } else {
            alert(res.message || "गण-प्रमुखः प्रवेशे दोषः जातः। (Gana login failed)");
        }
    } catch (e) {
        console.error("Gana login error:", e);
        alert("नेटवर्क-दोषः। कृपया पुनः प्रयत्नतु। (Network error)");
    } finally {
        btn.innerText = origText;
        btn.disabled = false;
    }
}

// ============================================================
// GANA DASHBOARD & CLASS TIMING LOGGER
// ============================================================

function logoutGana() {
    isGana = false;
    currentGana = "";
    currentLoggedIn = "";
    clearSession();
    const ganaView = document.getElementById('ganaDashboardView');
    if (ganaView) ganaView.style.display = 'none';
    const sidebar = document.getElementById('sidebar');
    if (sidebar) sidebar.style.display = '';
    const bottomNav = document.getElementById('bottomNav');
    if (bottomNav) bottomNav.style.display = '';
    showLoginGateway();
}

function showGanaDashboard() {
    // Hide login gateway and main app shell
    const loginGateway = document.getElementById('loginGateway');
    if (loginGateway) loginGateway.style.display = 'none';
    const appShell = document.getElementById('appShell');
    if (appShell) appShell.style.display = 'none';
    
    // Show gana dashboard (now outside #appShell so it's not hidden)
    const ganaView = document.getElementById('ganaDashboardView');
    if (ganaView) {
        ganaView.style.display = 'block';
        ganaView.style.opacity = '1';
        ganaView.style.pointerEvents = 'auto';
        ganaView.style.visibility = 'visible';
    }
    
    // Hide sidebar and bottom nav for Gana role
    const sidebar = document.getElementById('sidebar');
    if (sidebar) sidebar.style.display = 'none';
    const bottomNav = document.getElementById('bottomNav');
    if (bottomNav) bottomNav.style.display = 'none';
    
    renderGanaDashboard();
}

function renderGanaDashboard() {
    // Header
    const headerEl = document.getElementById('ganaDashboardHeader');
    if (headerEl) {
        headerEl.textContent = `${currentGana} — गण-पाठोल्लेखः • ${currentLoggedIn}`;
    }
    
    // Today's date (IST)
    const now = new Date();
    const istOffset = 5 * 60 + 30;
    const istTime = new Date(now.getTime() + istOffset * 60000);
    const yyyy = istTime.getUTCFullYear();
    const mm = String(istTime.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(istTime.getUTCDate()).padStart(2, '0');
    const todayStr = `${yyyy}-${mm}-${dd}`;
    const dateEl = document.getElementById('ganaTodayDate');
    if (dateEl) dateEl.textContent = `${dd}/${mm}/${yyyy}`;

    // Reset scheduled time display
    const schedDisplay = document.getElementById('ganaScheduledTimeDisplay');
    const schedValue = document.getElementById('ganaScheduledTimeValue');
    if (schedDisplay) schedDisplay.style.display = 'none';
    if (schedValue) schedValue.textContent = '--';

    // Reset digital time pickers to scheduled start of day (06:00) / end (10:00) default
    const startInput = document.getElementById('ganaActualStart');
    const endInput = document.getElementById('ganaActualEnd');
    if (startInput) startInput.value = '06:00';
    if (endInput) endInput.value = '10:00';
    initTimePicker('start', '06:00');
    initTimePicker('end', '10:00');

    // Reset Class Not Held checkbox
    const notHeldCb = document.getElementById('ganaClassNotHeld');
    if (notHeldCb) notHeldCb.checked = false;
    toggleNotHeldUI();

    // Build class cards from timetable for this gana (exclude इतरकार्यम्)
    const cardsContainer = document.getElementById('ganaClassCardsContainer');
    if (!cardsContainer) return;

    // Build lookup of today's logged status per class key
    const todayLogsMap = {};
    (ganaLogsData || []).forEach(log => {
        const logDate = normalizeSheetDate(log['दिनाङ्कः (Date)'] || log.date || '');
        if (logDate === todayStr && log.gana === currentGana) {
            const key = `${log['आचार्यः (Acharya)'] || log.acharya}|${log.subject || log['विषयः (Subject)']}`;
            todayLogsMap[key] = log;
        }
    });

    const seen = new Set();
    let hasClasses = false;
    cardsContainer.innerHTML = '';

    for (const [acharya, classes] of Object.entries(timetableData || {})) {
        (classes || []).forEach(cls => {
            if (!cls.gana || cls.gana === 'इतरकार्यम्') return;
            if (cls.gana !== currentGana) return;
            const key = `${acharya}|${cls.subject}`;
            if (seen.has(key)) return;
            seen.add(key);
            hasClasses = true;

            const log = todayLogsMap[key];
            let status = 'pending';
            if (log) {
                const desc = log['विवरणम् (Lesson Description)'] || log.description || '';
                if (desc.includes('Class Not Held') || desc.includes('न अभवत्')) {
                    status = 'not-held';
                } else {
                    status = 'logged';
                }
            }

            const card = document.createElement('div');
            card.className = `gana-card status-${status}`;
            card.dataset.acharya = acharya;
            card.dataset.subject = cls.subject;
            card.dataset.time = cls.time || '';
            card.onclick = () => selectGanaClassCard(card);

            const statusLabel = status === 'pending' ? '⏳ अवशिष्टः' : status === 'logged' ? '✅ प्रविष्टः' : '❌ न अभवत्';

            card.innerHTML = `
                <div class="gana-card-subject">${escapeHtml(cls.subject)}</div>
                <div class="gana-card-acharya">${escapeHtml(acharya)}</div>
                <div class="gana-card-time">${cls.time || '—'}</div>
                <div class="gana-card-badge">${statusLabel}</div>
            `;
            cardsContainer.appendChild(card);
        });
    }

    if (!hasClasses) {
        cardsContainer.innerHTML = '<div style="grid-column: 1 / -1; text-align: center; padding: 40px; color: var(--text-muted);">कोऽपि पाठः न अस्ति (No classes for this Gana)</div>';
    }

    // Render today's logs
    renderGanaLogs(todayStr);
}

function selectGanaClassCard(card) {
    // Remove active from all cards
    document.querySelectorAll('#ganaClassCardsContainer .gana-card').forEach(c => c.classList.remove('active'));
    card.classList.add('active');

    const acharya = card.dataset.acharya || '';
    const subject = card.dataset.subject || '';
    const time = card.dataset.time || '';

    const schedDisplay = document.getElementById('ganaScheduledTimeDisplay');
    const schedValue = document.getElementById('ganaScheduledTimeValue');
    if (schedDisplay) schedDisplay.style.display = 'block';
    if (schedValue) schedValue.textContent = time || '--';

    // Auto-set wheel pickers to scheduled start/end
    const startInput = document.getElementById('ganaActualStart');
    const endInput = document.getElementById('ganaActualEnd');
    const range = parseTimeRange(time);
    if (range && startInput && endInput) {
        const toHHMM = (totalMin) => {
            const h = Math.floor(totalMin / 60) % 24;
            const m = totalMin % 60;
            return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
        };
        startInput.value = toHHMM(range.start);
        endInput.value = toHHMM(range.end);
        initTimePicker('start', startInput.value);
        initTimePicker('end', endInput.value);
    }

    // Store selected class data on the card for submission
    card.dataset.selected = 'true';
}

/* ============================================================
   DIGITAL CLOCK TIME PICKER LOGIC
   ============================================================ */
const timePickerHours = [];
const timePickerMinutes = [];
for (let h = 1; h <= 12; h++) timePickerHours.push(String(h).padStart(2, '0'));
for (let m = 0; m < 60; m++) timePickerMinutes.push(String(m).padStart(2, '0'));

function initTimePicker(type, timeValue) {
    const [hh, mm] = timeValue.split(':').map(Number);
    const hour12 = ((hh + 11) % 12) + 1;
    const ampm = hh >= 12 ? 'PM' : 'AM';

    const hourSel = document.getElementById(`gana${type.charAt(0).toUpperCase() + type.slice(1)}Hour`);
    const minuteSel = document.getElementById(`gana${type.charAt(0).toUpperCase() + type.slice(1)}Minute`);

    if (hourSel) hourSel.value = String(hour12).padStart(2, "0");
    if (minuteSel) minuteSel.value = String(mm).padStart(2, "0");

    // Set AM/PM active button
    document.querySelectorAll(`.ampm-btn[data-type="${type}"]`).forEach(btn => {
        btn.classList.toggle('active', btn.dataset.value === ampm);
    });

    updateTimeInput(type);
    updateTimeValidation();
    updateDurationBadge();
}

function populateTimeSelects() {
    const hourSelects = document.querySelectorAll('#ganaStartHour, #ganaEndHour');
    const minuteSelects = document.querySelectorAll('#ganaStartMinute, #ganaEndMinute');

    hourSelects.forEach(sel => {
        if (sel.options.length === 0) {
            timePickerHours.forEach(h => {
                const opt = document.createElement('option');
                opt.value = h;
                opt.textContent = h;
                sel.appendChild(opt);
            });
        }
    });

    minuteSelects.forEach(sel => {
        if (sel.options.length === 0) {
            timePickerMinutes.forEach(m => {
                const opt = document.createElement('option');
                opt.value = m;
                opt.textContent = m;
                sel.appendChild(opt);
            });
        }
    });
}

function setAmPm(type, value) {
    document.querySelectorAll().forEach(btn => {
        btn.classList.toggle('active', btn.dataset.value === value);
    });
    updateTimeInput(type);
    updateTimeValidation();
    updateDurationBadge();
}

function updateTimeInput(type) {
    const prefix = type.charAt(0).toUpperCase() + type.slice(1);
    const hourSel = document.getElementById(`gana${prefix}Hour`);
    const minuteSel = document.getElementById(`gana${prefix}Minute`);
    const ampmBtn = document.querySelector();
    const hiddenInput = document.getElementById(`ganaActual${prefix}`);

    if (!hourSel || !minuteSel || !ampmBtn || !hiddenInput) return;

    const h = parseInt(hourSel.value, 10);
    const m = parseInt(minuteSel.value, 10);
    const a = ampmBtn.dataset.value;

    let h24 = h;
    if (a === 'PM' && h < 12) h24 = h + 12;
    if (a === 'AM' && h === 12) h24 = 0;

    hiddenInput.value = `${String(h24).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    updateDurationBadge();
}

function updateTimeValidation() {
    const warning = document.getElementById('invalidTimeWarning');
    const startInput = document.getElementById('ganaActualStart');
    const endInput = document.getElementById('ganaActualEnd');

    if (!warning || !startInput || !endInput) return;

    const start = startInput.value;
    const end = endInput.value;

    if (!start || !end) {
        warning.style.display = 'none';
        return;
    }

    const [sh, sm] = start.split(':').map(Number);
    const [eh, em] = end.split(':').map(Number);
    const startMin = sh * 60 + sm;
    const endMin = eh * 60 + em;

    if (endMin <= startMin) {
        warning.style.display = 'block';
    } else {
        warning.style.display = 'none';
    }
}

function addTimeSelectWheelSupport() {
    document.querySelectorAll('.time-select').forEach(sel => {
        sel.addEventListener('wheel', (e) => {
            e.preventDefault();
            const delta = e.deltaY > 0 ? 1 : -1;
            const options = Array.from(sel.options);
            const activeIdx = options.findIndex(o => o.selected);
            if (activeIdx < 0) return;
            let newIdx = activeIdx + delta;
            if (newIdx < 0) newIdx = 0;
            if (newIdx >= options.length) newIdx = options.length - 1;
            sel.selectedIndex = newIdx;
            sel.dispatchEvent(new Event('change'));
        }, { passive: false });
    });
}

function toggleNotHeldUI() {
    const cb = document.getElementById('ganaClassNotHeld');
    const startCard = document.querySelector('.time-picker-card:nth-child(1)');
    const endCard = document.querySelector('.time-picker-card:nth-child(2)');
    const startInput = document.getElementById('ganaActualStart');
    const endInput = document.getElementById('ganaActualEnd');
    if (!cb) return;
    const disabled = cb.checked;
    if (startCard) startCard.style.opacity = disabled ? '0.5' : '1';
    if (endCard) endCard.style.opacity = disabled ? '0.5' : '1';
    if (disabled) {
        updateDurationBadge();
    } else {
        updateDurationBadge();
    }
}

function initNotHeldCheckbox() {
    const cb = document.getElementById('ganaClassNotHeld');
    if (cb) {
        cb.addEventListener('change', toggleNotHeldUI);
    }
}

// Initialize time picker dropdowns and wheel support
populateTimeSelects();
addTimeSelectWheelSupport();

// Add change listeners for live duration recalculation
['ganaStartHour', 'ganaStartMinute', 'ganaEndHour', 'ganaEndMinute'].forEach(id => {
    const sel = document.getElementById(id);
    if (sel) {
        sel.addEventListener('change', () => {
            const type = id.startsWith('ganaStart') ? 'start' : 'end';
            updateTimeInput(type);
            updateTimeValidation();
            updateDurationBadge();
        });
    }
});

// Add AM/PM button click listeners (also handles dynamic)
document.querySelectorAll('.ampm-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        const type = btn.dataset.type;
        const value = btn.dataset.value;
        setAmPm(type, value);
    });
});

async function saveGanaLog(event) {
    event.preventDefault();
    
    if (!currentGana) return alert("गण सेसन लब्धः न अस्ति। कृपया पुनः प्रवेशयतु।");
    
    const notHeldCb = document.getElementById('ganaClassNotHeld');
    const actualStart = document.getElementById('ganaActualStart');
    const actualEnd = document.getElementById('ganaActualEnd');
    const remarks = document.getElementById('ganaRemarks');
    
    // Find active card
    const activeCard = document.querySelector('#ganaClassCardsContainer .gana-card.active');
    if (!activeCard) return alert("कृपया पाठं चिनोतु! (Please select a class)");
    if (!notHeldCb.checked && (!actualStart.value || !actualEnd.value)) return alert("कृपया समयं चिनोतु! (Please select start and end time)");
    
    const cls = {
        acharya: activeCard.dataset.acharya || '',
        subject: activeCard.dataset.subject || '',
        time: activeCard.dataset.time || ''
    };
    
    // Today's date IST
    const now = new Date();
    const istOffset = 5 * 60 + 30;
    const istTime = new Date(now.getTime() + istOffset * 60000);
    const yyyy = istTime.getUTCFullYear();
    const mm = String(istTime.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(istTime.getUTCDate()).padStart(2, '0');
    const dateStr = `${yyyy}-${mm}-${dd}`;
    
    const isNotHeld = notHeldCb.checked;
    const actualStartVal = isNotHeld ? 'Class Not Held' : actualStart.value;
    const actualEndVal = isNotHeld ? 'Class Not Held' : actualEnd.value;
    const remarksVal = isNotHeld ? 'Class Not Held' : (remarks ? remarks.value : '');
    
    const btn = event.target.querySelector('button[type="submit"]');
    const origText = btn.innerText;
    btn.innerText = "लिख्यति...";
    btn.disabled = true;
    
    try {
        const formData = new URLSearchParams();
        formData.append('action', 'saveGanaLog');
        formData.append('date', dateStr);
        formData.append('gana', currentGana);
        formData.append('acharya', cls.acharya);
        formData.append('subject', cls.subject);
        formData.append('scheduledTime', cls.time || '');
        formData.append('actualStart', actualStartVal);
        formData.append('actualEnd', actualEndVal);
        const durationStr = calculateDuration(actualStartVal, actualEndVal);
        formData.append('duration', durationStr);
        formData.append('remarks', remarksVal);
        
        const response = await fetch(GOOGLE_SCRIPT_URL, { method: 'POST', body: formData });
        const result = await response.text();
        let res;
        try { res = JSON.parse(result); } catch (e) { res = { status: 'error', message: result }; }
        
        if (res.status === 'success') {
            showToast('पाठ-समयं लिप्तम् अस्ति! (Class time logged!)', 'success');
            if (!isNotHeld) {
                if (actualStart) actualStart.value = '';
                if (actualEnd) actualEnd.value = '';
                if (remarks) remarks.value = '';
            }
            initTimePicker('start', '06:00');
            initTimePicker('end', '10:00');
            renderGanaLogs(dateStr);
            renderGanaDashboard();
        } else {
            showToast(res.message || 'लेखनं अपफलं! (Failed to log)', 'error');
        }
    } catch (e) {
        console.error("Save gana log error:", e);
        showToast('नेटवर्क-दोषः। (Network error)', 'error');
    } finally {
        btn.innerText = origText;
        btn.disabled = false;
    }
}

function renderGanaLogs(dateStr) {
    const listEl = document.getElementById('ganaLogsList');
    if (!listEl) return;
    
    const todayLogs = (ganaLogsData || []).filter(log => {
        const logDate = normalizeSheetDate(log['दिनाङ्कः (Date)'] || log.date || '');
        return logDate === dateStr && log.gana === currentGana;
    });
    
    listEl.innerHTML = '';
    
    if (todayLogs.length === 0) {
        listEl.innerHTML = '<div style="text-align: center; color: var(--text-muted); padding: 20px;">अद्य कोऽपि पाठः लिप्तः न अस्ति। (No classes logged today)</div>';
        return;
    }
    
    todayLogs.forEach(log => {
        const desc = log['विवरणम् (Lesson Description)'] || log.description || '';
        const isNotHeld = desc.includes('Class Not Held') || desc.includes('न अभवत्');
        const statusClass = isNotHeld ? 'status-not-held' : 'status-logged';
        const badgeBg = isNotHeld ? '#FFCDD2' : '#C8E6C9';
        const badgeText = isNotHeld ? '#B71C1C' : '#1B5E20';
        const borderColor = isNotHeld ? '#F44336' : '#4CAF50';
        const bgColor = isNotHeld ? '#FFEBEE' : '#E8F5E9';

        const el = document.createElement('div');
        el.style.background = bgColor;
        el.style.border = `2px solid ${borderColor}`;
        el.style.borderRadius = 'var(--radius-md)';
        el.style.padding = '10px 14px';
        el.style.fontSize = '0.9rem';
        el.style.color = isNotHeld ? '#B71C1C' : '#1B5E20';
        el.style.display = 'flex';
        el.style.justifyContent = 'space-between';
        el.style.alignItems = 'center';
        el.style.flexWrap = 'wrap';
        el.style.gap = '10px';
        
        el.innerHTML = `
            <div style="flex: 1; min-width: 200px;">
                <div style="font-weight: 700; color: inherit;">${escapeHtml(log.subject || '')}</div>
                <div style="font-size: 0.8rem; color: inherit; opacity: 0.8;">${escapeHtml(log.acharya || '')}</div>
                <div style="font-size: 0.7rem; margin-top: 4px; padding: 2px 8px; border-radius: 10px; background: ${badgeBg}; color: ${badgeText}; font-weight: 700; text-transform: uppercase; display: inline-block;">
                    ${isNotHeld ? 'न अभवत्' : 'प्रविष्टः'}
                </div>
            </div>
            <div style="text-align: right; font-size: 0.85rem; color: inherit; font-family: monospace;">
                <div>नियत: ${escapeHtml(log.scheduledTime || '--')}</div>
                <div>वास्तविक: ${escapeHtml(log.actualStart || '--')} — ${escapeHtml(log.actualEnd || '--')}</div>
                <div style="margin-top: 4px;">⏱️ अवधिः: ${escapeHtml(log.duration || calculateDuration(log.actualStart || '', log.actualEnd || ''))}</div>
            </div>
            </div>
        `;
        listEl.appendChild(el);
    });
}

// Wire up the gana timing form submit
document.addEventListener('DOMContentLoaded', () => {
    const ganaForm = document.getElementById('ganaTimingForm');
    if (ganaForm) {
        ganaForm.addEventListener('submit', saveGanaLog);
    }
    initNotHeldCheckbox();
});
async function handleCreateProfile(event) {
    event.preventDefault();
    const name = document.getElementById('createName').value.trim();
    const role = getSelectedCreateRole();
    const phone = document.getElementById('createPhone').value.trim();
    const pin = document.getElementById('createPin').value.trim();
    
    if (!name) return alert("कृपया पूर्ण नाम लिखें!");
    if (!phone || phone.length !== 10) return alert("कृपया १० अंकों की दूरभाष सङ्ख्या लिखें!");
    if (!pin || pin.length !== 4) return alert("कृपया ४ अंकों का पिन सेट करें!");
    
    const btn = event.target.querySelector('button[type="submit"]');
    const origText = btn.innerText;
    btn.innerText = "निर्मीयते...";
    btn.disabled = true;
    
    try {
        const formData = new URLSearchParams();
        formData.append('action', 'createProfileRequest');
        formData.append('name', name);
        formData.append('role', role);
        formData.append('phone', phone);
        formData.append('pin', pin);
        
        const response = await fetch(GOOGLE_SCRIPT_URL, { method: "POST", body: formData });
        const result = await response.json();
        
        if (result.status === 'success') {
            alert("प्रोफैल् अनुरोधं समर्पितम्! प्रशासकस्य अनुमोदनानन्तरम् प्रवेशं भविष्यति।\n(Profile request submitted! Access will be granted after admin approval.)");
            document.getElementById('createProfileForm').reset();
            switchLoginTab('login');
        } else {
            alert("दोषः: " + (result.message || "Unknown error"));
        }
    } catch (e) {
        console.error("Create profile error:", e);
        alert("दोषः जातः! सर्वरसंयोगं परीक्षतु।");
    } finally {
        btn.innerText = origText;
        btn.disabled = false;
    }
}

function initializeApp() {
    // Update user displays
    const displayName = currentLoggedIn || "आचार्यः";
    const roleLabel = isAdmin ? "Admin" : "Acharya";
    
    document.getElementById('sidebarUserName').textContent = displayName;
    document.getElementById('sidebarUserRole').textContent = roleLabel;
    document.getElementById('sidebarUserAvatar').textContent = displayName.charAt(0);
    document.getElementById('mobileUserName').textContent = displayName;
    document.getElementById('mobileUserAvatar').textContent = displayName.charAt(0);
    document.getElementById('dropdownUserName').textContent = displayName;
    document.getElementById('dropdownUserRole').textContent = roleLabel;
    
    // Show/hide admin link in more menu
    document.getElementById('moreAdminLink').style.display = isAdmin ? 'flex' : 'none';
    
    // Show/hide Admin Hub sidebar button (Admin only)
    const adminHubBtn = document.getElementById('navAdminHubBtn');
    if (adminHubBtn) adminHubBtn.style.display = isAdmin ? 'flex' : 'none';
    
    // Initialize UI
    const todayStr = new Date().toISOString().split('T')[0];
    const todayStrForHeader = getSanskritDayAndDate(todayStr);
    
    const firstDay = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split('T')[0];
    if (document.getElementById('advFilterFrom')) document.getElementById('advFilterFrom').value = firstDay;
    if (document.getElementById('advFilterTo')) document.getElementById('advFilterTo').value = todayStr;
    if (document.getElementById('notifStartDate')) document.getElementById('notifStartDate').value = todayStr;
    if (document.getElementById('notifEndDate')) document.getElementById('notifEndDate').value = todayStr;
    
    const dateInputObj = document.getElementById('dateInput');
    if (dateInputObj) {
        dateInputObj.value = todayStr;
        dateInputObj.setAttribute('readonly', 'true');
    }
    
    // Initialize date selector for backdated lesson logging
    initDateSelector();
    
    populateAcharyaDropdowns();
    setupPareeksheDropdown();
    updateTodayView();
    displayActiveNotifications();
    checkAndShowAvalokanamBanner();
    
    // Initialize notices data if empty (pre-seed with welcome notice)
    const notices = getNoticesData();
    if (notices.length === 0) {
        const welcomeNotice = {
            id: 'notice_welcome',
            title: 'वेदविज्ञानगुरुकुलम् पोर्टले स्वागतम्',
            category: 'general',
            date: new Date().toISOString().split('T')[0],
            description: 'पाठोल्लेख-प्रणाल्यां स्वागतम्। अत्र सर्वाः आधिकारिकाः सूचनाः, अनध्यायाः, परीक्षाः च द्रष्टव्याः सन्ति।',
            createdAt: new Date().toISOString()
        };
        saveNoticesData([welcomeNotice]);
    }
    
    // Render latest notice banner on dashboard
    renderLatestNoticeBanner();
    
    // Show appropriate view based on login state
    if (currentLoggedIn && !isAdmin) {
        hideLoginGateway();
        showSection('entryFormSection');
        document.getElementById('loggedInAcharya').innerText = "स्वागतम्, " + getVocative(currentLoggedIn);
        switchEntryTab('classes');
        populateClassDropdown(currentLoggedIn, todayStr);
        renderAcharyaMessages();
        checkFormHolidayState();
        checkAndShowAvalokanamBanner();
        checkAvalokanamVisibility();
    } else if (isAdmin) {
        hideLoginGateway();
        showSection('adminPanelView');
        resetAdvancedFilters();
        populateCMSDropdowns();
        updateAdminAvalokanamUI();
    } else {
        // No valid session - ensure login gateway is shown
        showLoginGateway();
        showSection('dashboard');
    }

    // Start live classes auto-refresh (every 60 seconds)
    initLiveClasses();

    // Sync FCM token on startup if logged-in acharya and a stored/Android token exists
    if (typeof currentLoggedIn !== 'undefined' && currentLoggedIn) {
        const androidToken = (window.VVGApp && typeof window.VVGApp.getFcmToken === 'function')
            ? window.VVGApp.getFcmToken() : '';
        const token = androidToken || localStorage.getItem('vvg_fcm_token') || window._vvgFcmToken || '';
        if (token) syncFcmTokenToSheet(token);
    }
}

function logout() {
    currentLoggedIn = "";
    isAdmin = false;
    clearSession();
    document.getElementById('descriptionInput').value = "";
    document.getElementById('attendanceSection').style.display = "none";
    const mbox = document.getElementById('acharyaMessageContainer');
    if (mbox) mbox.innerHTML = "";
    // Hide Admin Hub sidebar button
    const adminHubBtn = document.getElementById('navAdminHubBtn');
    if (adminHubBtn) adminHubBtn.style.display = 'none';
    // Hide floating live button and close live modal on logout
    const liveBtn = document.getElementById('floatingLiveBtn');
    if (liveBtn) liveBtn.style.display = 'none';
    closeLiveClassesModal();
    closeModals();
    showLoginGateway();
}

// ============================================================
// TOAST NOTIFICATIONS
// ============================================================
function showToast(message, type = 'success') {
    let container = document.getElementById('toastContainer');
    if (!container) {
        container = document.createElement('div');
        container.id = 'toastContainer';
        document.body.appendChild(container);
    }
    
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    container.appendChild(toast);
    
    // Auto-remove after 2.5 seconds
    setTimeout(() => {
        toast.classList.add('fade-out');
        setTimeout(() => toast.remove(), 300);
    }, 2500);
}

let currentLoggedIn = "";
let isAdmin = false;
let isGana = false;
let currentGana = "";
let allSettingsArray = [];
let hasShownPendingPopup = false;
let isDataLoaded = false;
let selectedLogDate = "";
let selectedPradarshiniDate = "";
// Gana logs data
let ganaLogsData = [];
// Acharya username map: lowercase username -> { sanskritName, password }
let acharyaUsernameMap = {};
// Raw acharyas data from Google Sheets for login verification
let acharyasData = [];
// Acharya CV & Contributions data
let acharyaCVData = [];
let acharyaContributionsData = [];

// Normalize phone: keep only digits, take last 10
function normalizePhone(val) {
  return String(val || '').replace(/\D/g, '').slice(-10);
}

window.onload = function() {
    // Instant boot: load cached data from localStorage if available
    try {
        const cached = localStorage.getItem('vvg_cached_data');
        if (cached) {
            const parsed = JSON.parse(cached);
            applyCachedData(parsed);
            isDataLoaded = true;
            updateLoginButtonState();
        }
    } catch (e) {
        console.error("Cache boot error:", e);
    }

    // Check for existing session
    if (restoreSession()) {
        // Session exists, refresh data in background then initialize appropriate view
        fetchAndCacheData().then(() => {
            if (isGana) {
                showGanaDashboard();
            } else {
                initializeApp();
            }
        }).catch(err => {
            console.error("Data fetch error:", err);
            showLoginGateway();
        });
    } else {
        // No session, show login gateway immediately (button already enabled from cache)
        showLoginGateway();
        // Refresh data in background for dropdowns etc
        fetchAndCacheData().then(() => {
            populateAcharyaDropdowns();
            setupPareeksheDropdown();
            updateTodayView();
            displayActiveNotifications();
            checkAndShowAvalokanamBanner();
            updateLoginButtonState();
            renderLatestNoticeBanner();
        }).catch(err => {
            console.error("Background fetch error:", err);
            updateLoginButtonState();
        });
    }

    // Setup login form handlers
    const loginForm = document.getElementById('loginForm');
    if (loginForm) {
        loginForm.addEventListener('submit', handleLogin);
    }
    
    const createForm = document.getElementById('createProfileForm');
    if (createForm) {
        createForm.addEventListener('submit', handleCreateProfile);
    }

    const ganaLoginForm = document.getElementById('ganaLoginForm');
    if (ganaLoginForm) {
        ganaLoginForm.addEventListener('submit', handleGanaLogin);
    }
    
    // Login tab switching
    document.querySelectorAll('.login-tab').forEach(btn => {
        btn.addEventListener('click', () => switchLoginTab(btn.dataset.tab));
    });
    
    // Role selection change handler (Parent portal coming soon)
    document.querySelectorAll('input[name="role"]').forEach(radio => {
        radio.addEventListener('change', handleLoginRoleChange);
    });
    
    // Setup date input change handler
    const dateInputObj = document.getElementById('dateInput');
    if (dateInputObj) {
        dateInputObj.addEventListener('change', function() {
            checkFormHolidayState();
            const dateStr = this.value;
            if (isAdmin) {
                populateAdminClassDropdown(dateStr);
            } else if (currentLoggedIn) {
                populateClassDropdown(currentLoggedIn, dateStr);
            }
            handleClassSelection();
            switchEntryTab('classes');
        });
    }
    
    // Sidebar navigation
    document.querySelectorAll('.nav-item').forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();
            const section = item.dataset.section;
            if (section) {
                showSection(section);
                // Update active state
                document.querySelectorAll('.nav-item').forEach(nav => nav.classList.remove('active'));
                item.classList.add('active');
                // Update bottom nav
                document.querySelectorAll('.bottom-nav-item').forEach(bn => {
                    bn.classList.toggle('active', bn.dataset.section === section);
                });
                // Close more menu if open
                document.getElementById('moreMenu').hidden = true;
                document.getElementById('moreMenuToggle').classList.remove('active');
                // Close sidebar on mobile
                closeSidebar();
            }
        });
    });
    
    // Sidebar user profile click -> open my profile
    const sidebarUserProfileBtn = document.getElementById('sidebarUserProfileBtn');
    if (sidebarUserProfileBtn) {
        sidebarUserProfileBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            openMyAcharyaProfile();
        });
    }
    
    // Sidebar toggle (hamburger menu)
    const sidebarToggleBtn = document.getElementById('sidebarToggleBtn');
    const sidebarBackdrop = document.getElementById('sidebarBackdrop');
    if (sidebarToggleBtn) {
        sidebarToggleBtn.addEventListener('click', toggleSidebar);
    }
    if (sidebarBackdrop) {
        sidebarBackdrop.addEventListener('click', closeSidebar);
    }
    
    function toggleSidebar() {
        const sidebar = document.getElementById('sidebar');
        const backdrop = document.getElementById('sidebarBackdrop');
        const btn = document.getElementById('sidebarToggleBtn');
        if (!sidebar || !backdrop) return;
        
        const isOpen = sidebar.classList.toggle('open');
        backdrop.hidden = !isOpen;
        if (isOpen) {
            setTimeout(() => backdrop.classList.add('visible'), 10);
        } else {
            backdrop.classList.remove('visible');
        }
        if (btn) {
            btn.setAttribute('aria-expanded', isOpen);
        }
    }
    
    function closeSidebar() {
        const sidebar = document.getElementById('sidebar');
        const backdrop = document.getElementById('sidebarBackdrop');
        const btn = document.getElementById('sidebarToggleBtn');
        if (sidebar) sidebar.classList.remove('open');
        if (backdrop) {
            backdrop.classList.remove('visible');
            setTimeout(() => backdrop.hidden = true, 300);
        }
        if (btn) btn.setAttribute('aria-expanded', 'false');
    }
    
    // Bottom navigation
    document.querySelectorAll('.bottom-nav-item').forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();
            const section = item.dataset.section;
            if (section && section !== 'moreMenu') {
                showSection(section);
                // Update active state
                document.querySelectorAll('.bottom-nav-item').forEach(bn => bn.classList.remove('active'));
                item.classList.add('active');
                // Update sidebar
                document.querySelectorAll('.nav-item').forEach(nav => {
                    nav.classList.toggle('active', nav.dataset.section === section);
                });
            } else if (section === 'moreMenu') {
                toggleMoreMenu();
            }
        });
    });
    
    // More menu toggle
    document.getElementById('moreMenuToggle')?.addEventListener('click', (e) => {
        e.preventDefault();
        toggleMoreMenu();
    });
    
    document.getElementById('moreMenuClose')?.addEventListener('click', () => {
        document.getElementById('moreMenu').hidden = true;
        document.getElementById('moreMenuToggle').classList.remove('active');
    });
    
    document.getElementById('moreMenu')?.querySelector('.more-menu-backdrop')?.addEventListener('click', () => {
        document.getElementById('moreMenu').hidden = true;
        document.getElementById('moreMenuToggle').classList.remove('active');
    });
    
    // More menu items
    document.querySelectorAll('.more-menu-item').forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();
            const section = item.dataset.section;
            if (section) {
                showSection(section);
                document.querySelectorAll('.nav-item').forEach(nav => {
                    nav.classList.toggle('active', nav.dataset.section === section);
                });
                document.querySelectorAll('.bottom-nav-item').forEach(bn => {
                    bn.classList.toggle('active', bn.dataset.section === section);
                });
                document.getElementById('moreMenu').hidden = true;
                document.getElementById('moreMenuToggle').classList.remove('active');
            }
        });
    });
    
    // Mobile user dropdown
    document.getElementById('mobileUserBtn')?.addEventListener('click', () => {
        const dropdown = document.getElementById('mobileUserDropdown');
        const expanded = dropdown.hidden;
        dropdown.hidden = !expanded;
        document.getElementById('mobileUserBtn').setAttribute('aria-expanded', expanded);
    });
    
    // Close dropdown on outside click
    document.addEventListener('click', (e) => {
        const menu = document.getElementById('mobileUserMenu');
        const dropdown = document.getElementById('mobileUserDropdown');
        if (menu && dropdown && !menu.contains(e.target)) {
            dropdown.hidden = true;
            document.getElementById('mobileUserBtn').setAttribute('aria-expanded', 'false');
        }
    });
    
    // Mobile logout
    document.getElementById('mobileLogoutBtn')?.addEventListener('click', (e) => {
        e.stopPropagation();
        logout();
    });
    
    // Sidebar logout
    document.getElementById('sidebarLogout')?.addEventListener('click', (e) => {
        e.stopPropagation();
        logout();
    });
};

function toggleMoreMenu() {
    const menu = document.getElementById('moreMenu');
    const toggle = document.getElementById('moreMenuToggle');
    const isHidden = menu.hidden;
    menu.hidden = !isHidden;
    toggle.classList.toggle('active', !isHidden);
}

function fetchDataFromGoogleSheets() {
    try {
        const today = new Date(); 
        
        const firstDay = new Date(today.getFullYear(), today.getMonth(), 1).toISOString().split('T')[0];
        if(document.getElementById('advFilterFrom')) document.getElementById('advFilterFrom').value = firstDay; 
        if(document.getElementById('advFilterTo')) document.getElementById('advFilterTo').value = today.toISOString().split('T')[0];
        if(document.getElementById('notifStartDate')) document.getElementById('notifStartDate').value = today.toISOString().split('T')[0]; 
        if(document.getElementById('notifEndDate')) document.getElementById('notifEndDate').value = today.toISOString().split('T')[0];
        
        const dateInputObj = document.getElementById('dateInput');
        if(dateInputObj) { 
            dateInputObj.addEventListener('change', function() { 
                checkFormHolidayState(); 
                const dateStr = this.value; 
                if(isAdmin) { populateAdminClassDropdown(dateStr); } 
                else if(currentLoggedIn) { populateClassDropdown(currentLoggedIn, dateStr); } 
                handleClassSelection(); 
                switchEntryTab('classes'); 
            }); 
        }
    } catch(e) { console.error("Startup Setup Error:", e); }
    
    fetchDataFromGoogleSheets(); 
};

function getSanskritDayAndDate(dateStr) { const d = new Date(dateStr); const days = ["भानुवासरः", "सोमवासरः", "मङ्गलवासरः", "बुधवासरः", "गुरुवासरः", "शुक्रवासरः", "शनिवासरः"]; return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()} - ${days[d.getDay()]}`; }
function translateNumbersToDevanagari(num) { const digits = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९']; return String(num).split('').map(d => digits[d] || d).join(''); }
function normalizeSheetDate(dStr) {
    if(!dStr) return ""; dStr = String(dStr).trim();
    if(dStr.match(/^\d{4}-\d{2}-\d{2}/)) return dStr.substring(0, 10);
    if(dStr.includes('/')) { let p = dStr.split('/'); if(p.length === 3) { let p0 = p[0].padStart(2, '0'); let p1 = p[1].padStart(2, '0'); let p2 = p[2].split(' ')[0]; if(p2.length === 4) { let dd = p0, mm = p1, yyyy = p2; if(parseInt(mm) > 12) { mm = p0; dd = p1; } return `${yyyy}-${mm}-${dd}`; } } }
    if(dStr.includes('-')) { let p = dStr.split('-'); if(p.length === 3 && p[2].length >= 4) { let p0 = p[0].padStart(2, '0'); let p1 = p[1].padStart(2, '0'); let yyyy = p[2].substring(0,4); let dd = p0, mm = p1; if(parseInt(mm) > 12) { mm = p0; dd = p1; } return `${yyyy}-${mm}-${dd}`; } }
    let d = new Date(dStr); if(!isNaN(d.getTime())) { return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; }
    if(dStr.includes('T')) return dStr.split('T')[0]; return dStr;
}
function normalizeKeyStr(str) { return (str || "").toString().replace(/[\s\-\–\—_]/g, '').toLowerCase(); }
function makeKey(ach, gana, sub) { return normalizeKeyStr(ach) + '|' + normalizeKeyStr(gana) + '|' + normalizeKeyStr(sub); }

function setupDailyReminder() {
    const now = new Date(); const yyyy = now.getFullYear(); const mm = String(now.getMonth() + 1).padStart(2, '0'); const dd = String(now.getDate()).padStart(2, '0');
    const dtStart = yyyy + mm + dd + "T200000"; const dtEnd = yyyy + mm + dd + "T201000"; const websiteUrl = window.location.href;
    const icsData = "BEGIN:VCALENDAR\nVERSION:2.0\nPRODID:-//Veda Vijnana Gurukulam//Pathollekh//EN\nBEGIN:VEVENT\nDTSTART:" + dtStart + "\nDTEND:" + dtEnd + "\nRRULE:FREQ=DAILY\nSUMMARY:पाठोल्लेखः - स्मरणम्\nDESCRIPTION:आचार्य, कृपया अद्यतन-पाठस्य विवरणम् अत्र लिखतु।\nलिंक: " + websiteUrl + "\nBEGIN:VALARM\nTRIGGER:-PT0M\nACTION:DISPLAY\nDESCRIPTION:Reminder\nEND:VALARM\nEND:VEVENT\nEND:VCALENDAR";
    const blob = new Blob([icsData], { type: 'text/calendar;charset=utf-8' }); const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'Pathollekh_Reminder.ics'; document.body.appendChild(a); a.click(); document.body.removeChild(a); window.URL.revokeObjectURL(url);
    document.getElementById('reminderBanner').style.display = 'none'; alert("अलारम्-सञ्चिका (Alarm file) अवतीर्णा अस्ति। कृपया 'Save' नोदयतु!");
}

function ensureDataLoaded() {
    return new Promise((resolve, reject) => {
        // If already loaded, resolve immediately
        if (isDataLoaded) {
            resolve();
            return;
        }

        // Try loading from localStorage cache first (instant boot)
        try {
            const cached = localStorage.getItem('vvg_cached_data');
            if (cached) {
                const parsed = JSON.parse(cached);
                applyCachedData(parsed);
                isDataLoaded = true;
                updateLoginButtonState();
                resolve();
                // Refresh in background
                fetchAndCacheData().then(() => resolve()).catch(() => resolve());
                return;
            }
        } catch (e) {
            console.error("Cache read error:", e);
        }

        // No cache: fetch from server with timeout + retry
        fetchAndCacheData().then(() => resolve()).catch(err => {
            // Mark loaded anyway so login isn't blocked forever
            isDataLoaded = true;
            updateLoginButtonState();
            reject(err);
        });
    });
}

function fetchAndCacheData() {
    return new Promise((resolve, reject) => {
        const attempt = (retryCount) => {
            const cacheBuster = GOOGLE_SCRIPT_URL + (GOOGLE_SCRIPT_URL.includes('?') ? '&' : '?') + 't=' + new Date().getTime();
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 15000);

            fetch(cacheBuster, { signal: controller.signal })
                .then(res => res.json())
                .then(data => {
                    clearTimeout(timeoutId);
                    // Cache the data
                    try {
                        localStorage.setItem('vvg_cached_data', JSON.stringify(data));
                    } catch (e) { console.error("Cache write error:", e); }
                    applyCachedData(data);
                    isDataLoaded = true;
                    updateLoginButtonState();
                    renderLatestNoticeBanner();
                    resolve();
                })
                .catch(err => {
                    clearTimeout(timeoutId);
                    if (retryCount > 0) {
                        // Retry once
                        attempt(retryCount - 1);
                    } else {
                        console.error("Fetch failed after retries:", err);
                        isDataLoaded = true;
                        updateLoginButtonState();
                        reject(err);
                    }
                });
        };
        attempt(1); // 1 retry = 2 attempts total
    });
}

function applyCachedData(data) {
    fetchedLogs = data.logs || []; fetchedLogs.forEach(log => { log.normalizedDate = normalizeSheetDate(log['दिनाङ्कः (Date)']); });
    fetchedNotifications = data.notifications || [];
    studentsData = (data.students || []).map(s => ({name: s.Name, vibhaga: s.Vibhaga, gana: s.Gana, vedapatha: s.Vedapatha, rowIdx: s.rowIdx}));
    acharyaPasswords = {}; vedaAcharyaMapping = {}; acharyaUsernameMap = {}; acharyasData = [];

    (data.acharyas || []).forEach(a => {
        if(!a.Name) return;
        const rawPassword = String(a.Password || "").trim();
        const normalizedPassword = normalizePhone(rawPassword);
        acharyaPasswords[a.Name] = rawPassword;
        if(a.Vedapatha_Mapping && a.Vedapatha_Mapping !== "-") vedaAcharyaMapping[a.Name] = a.Vedapatha_Mapping;
        acharyasData.push(a);
        const usernameKey = (a.Username || "").toString().toLowerCase().trim();
        const nameKey = a.Name.toString().trim();
        if (usernameKey) {
            acharyaUsernameMap[usernameKey] = {
                sanskritName: a.Name,
                password: normalizedPassword
            };
        }
        if (nameKey) {
            acharyaUsernameMap[nameKey.toLowerCase()] = {
                sanskritName: a.Name,
                password: normalizedPassword
            };
        }
    });

    timetableData = {};
    (data.timetable || []).forEach(t => { if(!t.Acharya) return; if(!timetableData[t.Acharya]) timetableData[t.Acharya] = []; timetableData[t.Acharya].push({gana: t.Gana || "", time: t.Time || "", subject: t.Subject || "", vibhaga: t.Vibhaga || "", rowIdx: t.rowIdx}); });
    holidaysData = data.holidays || []; holidaysData.forEach(h => { h.normalizedDate = normalizeSheetDate(h.Date); });
    messagesData = data.messages || []; avalokanamData = data.avalokanam || []; charitryaData = data.charitrya || []; pareeksheData = data.veda_pareekshe || [];
    allSettingsArray = data.settings || [];
    settingsData = {}; (data.settings || []).forEach(row => { if(row.Category) settingsData[row.Category] = row.Value; });

    if (Array.isArray(data.notices)) {
        const notices = data.notices.map(r => ({
            id: r.ID || r.id || 'notice_' + Date.now(),
            title: r.Title || r.title || '',
            category: r.Category || r.category || 'general',
            date: r.Date || r.date || '',
            description: r.Description || r.description || ''
        }));
        saveNoticesData(notices);
    }

    if (Array.isArray(data.syllabus)) {
        const syllabusData = {};
        data.syllabus.forEach(r => {
            const subjectKey = r.SubjectKey || r.subjectKey;
            if (!subjectKey) return;
            if (!syllabusData[subjectKey]) syllabusData[subjectKey] = [];
            syllabusData[subjectKey].push({
                id: r.ID || r.id || `${subjectKey}__${SEMESTER_PAKSHAS.indexOf(r.Paksha || r.paksha)}`,
                paksha: r.Paksha || r.paksha || '',
                topic: r.Topic || r.topic || '',
                completed: String(r.Completed || r.completed || '').toLowerCase() === 'true'
            });
        });
        Object.keys(syllabusData).forEach(key => {
            syllabusData[key].sort((a, b) => SEMESTER_PAKSHAS.indexOf(a.paksha) - SEMESTER_PAKSHAS.indexOf(b.paksha));
        });
        saveSyllabusData(syllabusData);
    }

    acharyaCVData = data.acharya_cv || [];
    acharyaContributionsData = data.acharya_contributions || [];
    ganaLogsData = data.gana_logs || [];
}

function fetchDataFromGoogleSheets() {
    return new Promise((resolve, reject) => {
        const cacheBuster = GOOGLE_SCRIPT_URL + (GOOGLE_SCRIPT_URL.includes('?') ? '&' : '?') + 't=' + new Date().getTime();
        fetch(cacheBuster).then(res => res.json()).then(data => {
            fetchedLogs = data.logs || []; fetchedLogs.forEach(log => { log.normalizedDate = normalizeSheetDate(log['दिनाङ्कः (Date)']); });
            fetchedNotifications = data.notifications || [];
            studentsData = (data.students || []).map(s => ({name: s.Name, vibhaga: s.Vibhaga, gana: s.Gana, vedapatha: s.Vedapatha, rowIdx: s.rowIdx}));
            acharyaPasswords = {}; vedaAcharyaMapping = {}; acharyaUsernameMap = {}; acharyasData = [];
            
            (data.acharyas || []).forEach(a => { 
                if(!a.Name) return; 
                const rawPassword = String(a.Password || "").trim();
                const normalizedPassword = normalizePhone(rawPassword);
                acharyaPasswords[a.Name] = rawPassword;
                if(a.Vedapatha_Mapping && a.Vedapatha_Mapping !== "-") vedaAcharyaMapping[a.Name] = a.Vedapatha_Mapping;
                // Store raw data for login verification
                acharyasData.push(a);
                // Build username map: use Username column if available, also allow login by Sanskrit Name
                const usernameKey = (a.Username || "").toString().toLowerCase().trim();
                const nameKey = a.Name.toString().trim();
                if (usernameKey) {
                    acharyaUsernameMap[usernameKey] = { 
                        sanskritName: a.Name, 
                        password: normalizedPassword 
                    };
                }
                // Also allow login by exact Sanskrit name (lowercased for map lookup)
                if (nameKey) {
                    acharyaUsernameMap[nameKey.toLowerCase()] = { 
                        sanskritName: a.Name, 
                        password: normalizedPassword 
                    };
                }
            });
            
            timetableData = {};
            (data.timetable || []).forEach(t => { if(!t.Acharya) return; if(!timetableData[t.Acharya]) timetableData[t.Acharya] = []; timetableData[t.Acharya].push({gana: t.Gana || "", time: t.Time || "", subject: t.Subject || "", vibhaga: t.Vibhaga || "", rowIdx: t.rowIdx}); });
            holidaysData = data.holidays || []; holidaysData.forEach(h => { h.normalizedDate = normalizeSheetDate(h.Date); });
            messagesData = data.messages || []; avalokanamData = data.avalokanam || []; charitryaData = data.charitrya || []; pareeksheData = data.veda_pareekshe || [];
            allSettingsArray = data.settings || [];
            settingsData = {}; (data.settings || []).forEach(row => { if(row.Category) settingsData[row.Category] = row.Value; });
            
            // Parse Notices from Google Sheets
            if (Array.isArray(data.notices)) {
                const notices = data.notices.map(r => ({
                    id: r.ID || r.id || 'notice_' + Date.now(),
                    title: r.Title || r.title || '',
                    category: r.Category || r.category || 'general',
                    date: r.Date || r.date || '',
                    description: r.Description || r.description || ''
                }));
                saveNoticesData(notices);
            }
            
            // Parse Syllabus from Google Sheets
            if (Array.isArray(data.syllabus)) {
                const syllabusData = {};
                data.syllabus.forEach(r => {
                    const subjectKey = r.SubjectKey || r.subjectKey;
                    if (!subjectKey) return;
                    if (!syllabusData[subjectKey]) syllabusData[subjectKey] = [];
                    syllabusData[subjectKey].push({
                        id: r.ID || r.id || `${subjectKey}__${SEMESTER_PAKSHAS.indexOf(r.Paksha || r.paksha)}`,
                        paksha: r.Paksha || r.paksha || '',
                        topic: r.Topic || r.topic || '',
                        completed: String(r.Completed || r.completed || '').toLowerCase() === 'true'
                    });
                });
                // Ensure each subject's pakshas are sorted by SEMESTER_PAKSHAS order
                Object.keys(syllabusData).forEach(key => {
                    syllabusData[key].sort((a, b) => SEMESTER_PAKSHAS.indexOf(a.paksha) - SEMESTER_PAKSHAS.indexOf(b.paksha));
                });
                saveSyllabusData(syllabusData);
            }
            
            // Parse Acharya CV & Contributions data
            acharyaCVData = data.acharya_cv || [];
            acharyaContributionsData = data.acharya_contributions || [];
            
            // Parse Gana logs data
            ganaLogsData = data.gana_logs || [];
            
            isDataLoaded = true;
            // Cache data for instant boot on next page load
            try { localStorage.setItem('vvg_cached_data', JSON.stringify(data)); } catch (e) { console.error("Cache write error:", e); }
            updateLoginButtonState();
            renderLatestNoticeBanner();
            // Refresh UI if those views are currently open
            if (document.getElementById('noticeBoardView')?.style.display !== 'none') renderNoticeBoard();
            if (document.getElementById('syllabusView')?.style.display !== 'none') renderSyllabusTracker();
            resolve();
        }).catch(err => {
            console.error(err);
            const errBox = document.getElementById('todayDataContainer');
            if(errBox) errBox.innerHTML = "<div class='log-desc' style='color:red; text-align:center; padding:20px;'>दत्तांश-प्राप्तौ दोषः जातः। (Network Error)</div>";
            isDataLoaded = true;
            updateLoginButtonState();
            renderLatestNoticeBanner();
            reject(err);
        });
    });
}

function updateLoginButtonState() {
    const loginBtn = document.querySelector('#loginForm button[type="submit"]');
    if (loginBtn) {
        loginBtn.disabled = false; // Never block login based on data load state
        loginBtn.innerText = 'प्रवेशः (Login)';
    }
}

function populateAcharyaDropdowns() { const selectModal = document.getElementById('acharyaSelect'); if(!selectModal) return; let htmlStr = '<option value="">-- आचार्यं चिनोतु --</option>'; for(let ach in acharyaPasswords) { htmlStr += `<option value="${ach}">${ach}</option>`; } selectModal.innerHTML = htmlStr; }

function displayActiveNotifications() {
    const now = new Date(); const todayStr = new Date(now.getTime() - (now.getTimezoneOffset() * 60000)).toISOString().split('T')[0]; const currentTime = now.toTimeString().slice(0,5);
    let activeNotifs = fetchedNotifications.filter(n => { if (!n['StartDate'] || !n['EndDate']) return false; let sd = normalizeSheetDate(n['StartDate']); let ed = normalizeSheetDate(n['EndDate']); if (todayStr >= sd && todayStr <= ed) { try { if (n['StartTime'] && n['EndTime'] && String(n['StartTime']).includes(':') && String(n['EndTime']).includes(':')) { let stStr = String(n['StartTime']); let etStr = String(n['EndTime']); let st = stStr.includes('T') ? stStr.split('T')[1].slice(0,5) : stStr.slice(0,5); let et = etStr.includes('T') ? etStr.split('T')[1].slice(0,5) : etStr.slice(0,5); if (todayStr === sd && currentTime < st) return false; if (todayStr === ed && currentTime > et) return false; } } catch(e) {} return true; } return false; });
    const banner = document.getElementById('notificationBanner'); const marquee = document.getElementById('notificationText'); if(!banner || !marquee) return;
    if (activeNotifs.length > 0) { marquee.innerHTML = activeNotifs.map(n => `<span class="notif-item"><span class="notif-author">📢 ${n['Acharya']} :</span> ${n['Message']}</span>`).join(" &nbsp; | &nbsp; "); banner.style.display = "block"; } else { banner.style.display = "none"; }
}
 
// Render Acharya messages from admin
function renderAcharyaMessages() {
    const container = document.getElementById('acharyaMessageContainer');
    if (!container) return;
    
    const acharyaMessages = messagesData.filter(m => {
        const target = m.Acharya || m.acharya || m.targetAcharya;
        return target && target.toLowerCase().trim() === currentLoggedIn.toLowerCase().trim();
    });
    
    if (acharyaMessages.length === 0) {
        container.innerHTML = "";
        return;
    }
    
    container.innerHTML = acharyaMessages.map(m => {
        const expiry = m.Expiry || m.expiry || m.ExpiryDate || m.expiryDate;
        const isExpired = expiry && new Date(expiry) < new Date();
        return `
            <div class="message-box" style="background: ${isExpired ? '#FFFDE7' : '#E3F2FD'}; border-left-color: ${isExpired ? '#FBC02D' : '#1976D2'};">
                <h4 style="color: ${isExpired ? '#B76E00' : '#1565C0'}; margin: 0 0 10px 0; font-family: 'Playfair Display', serif; font-size: 1.1rem;">
                    ${isExpired ? '⚠️ कालातीतम् (Expired): ' : '📩 '} ${m.Message || m.message || m.Content || m.content}
                </h4>
                ${expiry ? `<p style="margin: 0; font-size: 0.85rem; color: var(--text-muted);">कालमर्यादा (Expires): ${getSanskritDayAndDate(expiry)}</p>` : ''}
            </div>
        `;
    }).join('');
}

function checkAndShowPendingAcharyasPopup() {
    if (hasShownPendingPopup) return;
    
    const today = new Date();
    const todayStr = today.toISOString().split('T')[0];
    
    const isHoliday = fetchedLogs.some(l => l.normalizedDate === todayStr && l['विषयः (Subject)'] === "अनध्यायः") || 
                      holidaysData.some(h => h.normalizedDate === todayStr);
    if (isHoliday) return;
    
    const pendingList = [];
    
    for (let ach in acharyaPasswords) {
        const classes = (timetableData[ach] || []).filter(c => c.gana !== "इतरकार्यम्" && c.gana !== "दायित्वम्");
        if (classes.length === 0) continue;
        
        let completedCount = 0;
        classes.forEach(cls => {
            const key = makeKey(ach, cls.gana, cls.subject);
            const log = fetchedLogs.find(l => l.normalizedDate === todayStr && makeKey(l['आचार्यः (Acharya)'], l['गणः (Class/Gana)'], l['विषयः (Subject)']) === key);
            if (log) completedCount++;
        });
        
        const pendingCount = classes.length - completedCount;
        if (pendingCount > 0) {
            pendingList.push({ name: ach, pending: pendingCount, total: classes.length });
        }
    }
    
    if (pendingList.length > 0) {
        const container = document.getElementById('pendingAcharyasList');
        if (!container) return;
        
        let html = '<div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 6px;">';
        pendingList.forEach(item => {
            html += `<div style="padding: 6px 8px; border-radius: 6px; background: #FFFDE7; border: 1px solid #FBC02D; display: flex; justify-content: space-between; align-items: center; gap: 4px;">
                <span style="font-size: 0.82rem; font-weight: bold; color: #B76E00; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${item.name}</span>
                <span style="font-size: 0.75rem; font-weight: bold; color: #C62828; background: #FFEBEE; padding: 2px 6px; border-radius: 10px; white-space: nowrap;">${item.pending}/${item.total}</span>
            </div>`;
        });
        html += '</div>';
        
        container.innerHTML = html;
        document.getElementById('pendingAcharyasModal').style.display = 'flex';
        hasShownPendingPopup = true;
    }
}

// ----------------------------------------------------
// UI VIEW NAVIGATION ENGINE
// ----------------------------------------------------
function showSection(sectionId) {
    hideAttendanceDetailPopover();
    document.querySelectorAll('.view-section').forEach(sec => sec.style.display = 'none');
    
    const targetSec = document.getElementById(sectionId);
    if(targetSec) targetSec.style.display = 'block';
    
    // Update active states for sidebar and bottom nav
    document.querySelectorAll('.nav-item').forEach(nav => {
        nav.classList.toggle('active', nav.dataset.section === sectionId);
    });
    document.querySelectorAll('.bottom-nav-item').forEach(bn => {
        bn.classList.toggle('active', bn.dataset.section === sectionId);
    });
    
    if (sectionId === 'pradarshini') {
        const today = new Date();
        const yyyy = today.getFullYear();
        const mm = String(today.getMonth() + 1).padStart(2, '0');
        const dd = String(today.getDate()).padStart(2, '0');
        const todayStr = `${yyyy}-${mm}-${dd}`;
        selectedPradarshiniDate = todayStr;
        const dateInput = document.getElementById('pradarshiniDateInput');
        if (dateInput) {
            dateInput.value = selectedPradarshiniDate;
            dateInput.setAttribute('max', selectedPradarshiniDate);
            dateInput.onchange = onPradarshiniDateInputChange;
        }
        const btnPrev = document.getElementById('btnPradarshiniPrev');
        const btnNext = document.getElementById('btnPradarshiniNext');
        if (btnPrev) btnPrev.onclick = () => setPradarshiniDateOffset(-1);
        if (btnNext) {
            btnNext.onclick = () => setPradarshiniDateOffset(1);
            btnNext.disabled = selectedPradarshiniDate === todayStr;
            btnNext.style.opacity = btnNext.disabled ? '0.5' : '1';
            btnNext.style.cursor = btnNext.disabled ? 'not-allowed' : 'pointer';
        }
        generatePradarshiniBoard();
    } else if (sectionId === 'satraView') {
        // Legacy redirect to unified satravalokanam
        showSection('satravalokanamView');
    } else if (sectionId === 'pareeksheView') {
        // Legacy redirect to unified exam dept
        showSection('examDeptView');
    } else if (sectionId === 'reportCardsView') {
        // Legacy redirect to unified satravalokanam
        showSection('satravalokanamView');
    } else if (sectionId === 'avalokanam') {
        // Legacy redirect
        showSection('satravalokanamView');
    } else if (sectionId === 'studentProfileView') {
        renderStudentsDirectory();
    } else if (sectionId === 'studentClassLogsView') {
        const targetSec = document.getElementById(sectionId);
        if (targetSec) {
            targetSec.style.setProperty('display', 'block', 'important');
        }
        initStudentClassLogsView();
    } else if (sectionId === 'attendanceView') {
        // Initialize month picker to current month
        const monthPicker = document.getElementById('attMonthPicker');
        if (monthPicker && !monthPicker.value) {
            const today = new Date();
            const yyyy = today.getFullYear();
            const mm = String(today.getMonth() + 1).padStart(2, '0');
            monthPicker.value = `${yyyy}-${mm}`;
        }
        renderAttendanceMatrix();
    } else if (sectionId === 'syllabusView') {
        populateSyllabusFilters();
        renderSyllabusTracker();
    } else if (sectionId === 'noticeBoardView') {
        const addBtn = document.getElementById('addNoticeBtn');
        if (addBtn) addBtn.style.display = isAdmin ? 'inline-flex' : 'none';
        renderNoticeBoard();
    } else if (sectionId === 'adminHubView') {
        if (!isAdmin) {
            showSection('dashboard');
            return;
        }
        // Show Admin Hub sidebar button
        const adminHubBtn = document.getElementById('navAdminHubBtn');
        if (adminHubBtn) adminHubBtn.style.display = 'flex';
        // Default to paksha report sub-tab
        switchAdminHubSubTab('pakshaReport');
        renderPakshaReport();
    } else if (sectionId === 'satravalokanamView') {
        renderSatravalokanamStep1();
    } else if (sectionId === 'examDeptView') {
        renderExamDeptLevel1();
    } else if (sectionId === 'acharyaProfileView') {
        initAcharyaProfileView();
    }
}

function goToDashboard() {
    showSection('dashboard');
}

// ============================================================
// STUDENT 360° PROFILE MODULE
// ============================================================

function renderStudentsDirectory() {
    const ganaFilter = document.getElementById('studentFilterGana')?.value || '';
    const searchText = document.getElementById('studentSearchInput')?.value?.toLowerCase().trim() || '';
    const container = document.getElementById('studentsGridContainer');
    if (!container) return;

    let filteredStudents = studentsData;
    
    if (ganaFilter) {
        filteredStudents = filteredStudents.filter(s => s.gana === ganaFilter);
    }
    if (searchText) {
        filteredStudents = filteredStudents.filter(s => 
            s.name.toLowerCase().includes(searchText) ||
            (s.vedapatha && s.vedapatha.toLowerCase().includes(searchText))
        );
    }

    if (filteredStudents.length === 0) {
        container.innerHTML = `
            <div style="grid-column: 1 / -1; text-align: center; padding: 40px; color: var(--text-muted);">
                <div style="font-size: 3rem; margin-bottom: 16px;">🎓</div>
                <p style="font-size: 1.1rem;">कोऽपि छात्रः न लब्धः (No students found)</p>
                <p style="font-size: 0.9rem; margin-top: 8px;">फिल्टर परिवर्तयतु वा नामम् अन्वेषयतु।</p>
            </div>
        `;
        return;
    }

    container.innerHTML = filteredStudents.map(student => {
        const attendancePct = calculateStudentAttendance(student.name, student.gana, student.vedapatha);
        const attendanceClass = attendancePct === null ? 'attendance-na' : 
            attendancePct >= 75 ? 'attendance-good' : attendancePct >= 50 ? 'attendance-warn' : 'attendance-poor';
        const attendanceLabel = attendancePct === null ? 'N/A' : `${attendancePct}%`;
        
        return `
            <div class="student-card" onclick="openStudent360('${escapeQuotes(student.name)}')" style="cursor: pointer;">
                <div class="student-card-header">
                    <div>
                        <h4 style="margin: 0 0 4px 0; color: var(--primary-brand); font-family: 'Playfair Display', serif;">${student.name}</h4>
                        <div style="display: flex; gap: 8px; flex-wrap: wrap;">
                            <span class="badge badge-gana">${student.gana || '—'}</span>
                            ${student.vedapatha ? `<span class="badge badge-vedapatha">${student.vedapatha}</span>` : ''}
                        </div>
                    </div>
                    <div class="student-attendance ${attendanceClass}" style="font-weight: 600; font-size: 1.1rem;">
                        ${attendanceLabel}
                    </div>
                </div>
                <div class="student-card-footer" style="margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--border-light); display: flex; justify-content: space-between; align-items: center; font-size: 0.85rem; color: var(--text-muted);">
                    <span>विभागः: ${student.vibhaga || '—'}</span>
                    <span style="color: var(--secondary-accent); font-weight: 600;">क्लिक कुर्वन्तु ▸</span>
                </div>
            </div>
        `;
    }).join('');
}

function initStudentClassLogsView() {
    // Set default date to today (IST)
    const dateInput = document.getElementById('studentClassLogDate');
    if (dateInput) {
        const now = new Date();
        const istOffset = 5 * 60 + 30;
        const istTime = new Date(now.getTime() + istOffset * 60000);
        const yyyy = istTime.getUTCFullYear();
        const mm = String(istTime.getUTCMonth() + 1).padStart(2, '0');
        const dd = String(istTime.getUTCDate()).padStart(2, '0');
        dateInput.value = `${yyyy}-${mm}-${dd}`;
    }

    // Populate Acharya dropdown from timetableData
    const acharyaSelect = document.getElementById('studentClassLogAcharya');
    if (acharyaSelect) {
        const acharyas = new Set();
        Object.entries(timetableData || {}).forEach(([ach, classes]) => {
            if (ach) acharyas.add(ach);
        });
        // Also add acharyas from fetchedLogs
        (fetchedLogs || []).forEach(log => {
            const a = log['आचार्यः (Acharya)'] || log.acharya || '';
            if (a) acharyas.add(a);
        });
        acharyaSelect.innerHTML = '<option value="">सर्वे आचार्याः (All)</option>';
        [...acharyas].sort().forEach(ach => {
            acharyaSelect.innerHTML += `<option value="${escapeQuotes(ach)}">${escapeHtml(ach)}</option>`;
        });
    }

    // Wire up filter change listeners
    const dateInput2 = document.getElementById('studentClassLogDate');
    const ganaSelect = document.getElementById('studentClassLogGana');
    const acharyaSelect2 = document.getElementById('studentClassLogAcharya');
    [dateInput2, ganaSelect, acharyaSelect2].forEach(el => {
        if (el) el.addEventListener('change', renderStudentClassTimingLogs);
    });

    renderStudentClassTimingLogs();
}

function renderStudentClassTimingLogs() {
    const container = document.getElementById('studentClassLogsContainer');
    if (!container) return;

    const dateFilter = document.getElementById('studentClassLogDate')?.value || '';
    const ganaFilter = document.getElementById('studentClassLogGana')?.value || '';
    const acharyaFilter = document.getElementById('studentClassLogAcharya')?.value || '';

    const filteredLogs = (ganaLogsData || []).filter(log => {
        const logDate = normalizeSheetDate(log['दिनाङ्कः (Date)'] || log.date || '');
        if (dateFilter && logDate !== dateFilter) return false;
        if (ganaFilter && (log.gana || '') !== ganaFilter) return false;
        if (acharyaFilter && (log['आचार्यः (Acharya)'] || log.acharya || '') !== acharyaFilter) return false;
        return true;
    });

    if (filteredLogs.length === 0) {
        container.innerHTML = `
            <div style="text-align: center; padding: 40px; color: var(--text-muted);">
                <div style="font-size: 3rem; margin-bottom: 16px;">📝</div>
                <p style="font-size: 1.1rem;">अस्मिन् दिनाङ्के कोऽपि छात्र-पाठोल्लेखः नास्ति (No student logs found)</p>
                <p style="font-size: 0.9rem; margin-top: 8px;">फिल्टर परिवर्तयतु वा नूतनं प्रवेशम् गमयतु।</p>
            </div>
        `;
        return;
    }

    // Sort by date desc, then by gana
    filteredLogs.sort((a, b) => {
        const dateA = normalizeSheetDate(a['दिनाङ्कः (Date)'] || a.date || '');
        const dateB = normalizeSheetDate(b['दिनाङ्कः (Date)'] || b.date || '');
        if (dateA !== dateB) return dateB.localeCompare(dateA);
        return (a.gana || '').localeCompare(b.gana || '');
    });

    let html = `<table style="width: 100%; border-collapse: collapse; font-size: 0.9rem;">
        <thead>
            <tr style="background: var(--bg-secondary); color: var(--primary-brand); font-weight: 700; text-align: left;">
                <th style="padding: 10px; border: 1px solid var(--border-light);">दिनाङ्कः (Date)</th>
                <th style="padding: 10px; border: 1px solid var(--border-light);">गणः (Gana)</th>
                <th style="padding: 10px; border: 1px solid var(--border-light);">विषयः (Subject)</th>
                <th style="padding: 10px; border: 1px solid var(--border-light);">आचार्यः (Acharya)</th>
                <th style="padding: 10px; border: 1px solid var(--border-light); text-align: center;">नियत-समयः (Scheduled)</th>
                <th style="padding: 10px; border: 1px solid var(--border-light); text-align: center;">वास्तविक-आरम्भः — अन्तः (Actual)</th>
                <th style="padding: 10px; border: 1px solid var(--border-light); text-align: center;">अवधिः (Duration)</th>
                <th style="padding: 10px; border: 1px solid var(--border-light);">टिप्पणी (Remarks)</th>
            </tr>
        </thead>
        <tbody>`;

    filteredLogs.forEach(log => {
        const logDate = normalizeSheetDate(log['दिनाङ्कः (Date)'] || log.date || '');
        const formattedDate = logDate ? `${logDate.substring(8,10)}/${logDate.substring(5,7)}/${logDate.substring(0,4)}` : '—';
        const gana = log.gana || '—';
        const subject = log.subject || '—';
        const acharya = log['आचार्यः (Acharya)'] || log.acharya || '—';
        const scheduledTime = log.scheduledTime || '—';
        const actualStart = log.actualStart || '—';
        const actualEnd = log.actualEnd || '—';
        const remarks = log.remarks || log.description || '—';

        html += `
            <tr style="border-bottom: 1px solid var(--border-light);">
                <td style="padding: 10px; border: 1px solid var(--border-light); font-weight: 600; color: var(--primary-brand);">${escapeHtml(formattedDate)}</td>
                <td style="padding: 10px; border: 1px solid var(--border-light);">${escapeHtml(gana)}</td>
                <td style="padding: 10px; border: 1px solid var(--border-light);">${escapeHtml(subject)}</td>
                <td style="padding: 10px; border: 1px solid var(--border-light);">${escapeHtml(acharya)}</td>
                <td style="padding: 10px; border: 1px solid var(--border-light); text-align: center; font-family: monospace;">${escapeHtml(scheduledTime)}</td>
                <td style="padding: 10px; border: 1px solid var(--border-light); text-align: center; font-family: monospace; color: var(--secondary-accent);">${escapeHtml(actualStart)} — ${escapeHtml(actualEnd)}</td>
                <td style="padding: 10px; border: 1px solid var(--border-light); text-align: center; font-family: monospace; font-size: 0.85rem; color: var(--primary-brand);">${escapeHtml(log.duration || calculateDuration(actualStart, actualEnd))}</td>
                <td style="padding: 10px; border: 1px solid var(--border-light); font-size: 0.85rem; color: var(--text-muted);">${escapeHtml(remarks)}</td>
            </tr>
        `;
    });

    html += `</tbody></table>`;
    container.innerHTML = html;
}

function clearStudentClassLogDate() {
    const dateInput = document.getElementById('studentClassLogDate');
    if (dateInput) dateInput.value = '';
    renderStudentClassTimingLogs();
}

function calculateStudentAttendance(studentName, gana, vedapatha) {
    // Find logs where this student's Gana or Vedapatha matches and attendance was recorded
    let totalExpected = 0;
    let totalPresent = 0;
    
    fetchedLogs.forEach(log => {
        // Check if this log is for a class this student would attend
        const logGana = log['गणः (Class/Gana)'] || '';
        const logSubject = log['विषयः (Subject)'] || '';
        
        let isExpected = false;
        
        // Check by Gana match (including split ganas like "तपः + तेजः")
        if (gana && logGana.includes(gana)) {
            isExpected = true;
        }
        // Check by Vedapatha match (for Veda classes)
        if (!isExpected && vedapatha && logSubject.includes(vedapatha)) {
            isExpected = true;
        }
        
        if (isExpected) {
            totalExpected++;
            const presentList = (log['उपस्थिताः (Present)'] || '').toLowerCase();
            if (presentList.includes(studentName.toLowerCase())) {
                totalPresent++;
            }
        }
    });
    
    if (totalExpected === 0) return null;
    return Math.round((totalPresent / totalExpected) * 100);
}

function openStudent360(studentName) {
    const student = studentsData.find(s => window.matchStudentNames(s.name, studentName));
    if (!student) {
        alert("छात्रः न लब्धः (Student not found)");
        return;
    }

    const attendancePct = calculateStudentAttendance(student.name, student.gana, student.vedapatha);
    const attendanceClass = attendancePct === null ? 'attendance-na' : 
        attendancePct >= 75 ? 'attendance-good' : attendancePct >= 50 ? 'attendance-warn' : 'attendance-poor';
    const attendanceLabel = attendancePct === null ? 'N/A (कोऽपि पाठः न लब्धः)' : `${attendancePct}%`;

    // Get Avalokanam evaluations for this student
    const avalokanamRecords = avalokanamData.filter(a => 
        window.matchStudentNames(a.Student || a.student || a.StudentName, student.name)
    );

    // Get Pareekshe records for this student
    const pareeksheRecords = pareeksheData.filter(p => 
        window.matchStudentNames(p.Student || p.student || p.StudentName, student.name)
    );

    const content = document.getElementById('studentDetailContent');
    document.getElementById('studentDetailTitle').textContent = student.name;
    content.innerHTML = `
        <div class="student-360-header" style="display: flex; gap: 20px; align-items: flex-start; margin-bottom: 24px; padding-bottom: 20px; border-bottom: 1px solid var(--border-light);">
            <div class="student-360-avatar" style="width: 80px; height: 80px; border-radius: 50%; background: linear-gradient(135deg, var(--primary-brand), var(--secondary-accent)); color: white; display: flex; align-items: center; justify-content: center; font-family: 'Playfair Display', serif; font-size: 2rem; font-weight: 600; flex-shrink: 0;">
                ${student.name.charAt(0)}
            </div>
            <div style="flex: 1; min-width: 0;">
                <h3 style="margin: 0 0 8px 0; color: var(--primary-brand); font-family: 'Playfair Display', serif;">${student.name}</h3>
                <div style="display: flex; gap: 12px; flex-wrap: wrap; margin-bottom: 12px;">
                    <span class="badge badge-gana" style="background: var(--primary-brand); color: white;">गणः: ${student.gana || '—'}</span>
                    <span class="badge badge-vibhaga" style="background: var(--secondary-accent); color: white;">विभागः: ${student.vibhaga || '—'}</span>
                    ${student.vedapatha ? `<span class="badge badge-vedapatha" style="background: #1565C0; color: white;">वेदपाठः: ${student.vedapatha}</span>` : ''}
                </div>
                <div class="student-attendance ${attendanceClass}" style="display: inline-flex; align-items: center; gap: 8px; padding: 8px 16px; border-radius: var(--radius-pill); font-weight: 600; font-size: 1rem; cursor: pointer;" onclick="showStudentDateWiseAttendance('${escapeQuotes(student.name)}', '${escapeQuotes(student.gana)}', '${escapeQuotes(student.vedapatha || '')}')" title="दैनिक-उपस्थितिं पश्यतु (View date-wise attendance)">
                    <span>📊 उपस्थितिः</span>
                    <span>${attendanceLabel}</span>
                </div>
            </div>
        </div>

        ${avalokanamRecords.length > 0 ? `
            <div class="student-360-section" style="margin-bottom: 24px;">
                <h4 style="color: var(--primary-brand); margin: 0 0 16px 0; font-family: 'Playfair Display', serif; border-bottom: 2px solid var(--success-green); padding-bottom: 8px;">📝 पाक्षिक-अवलोकनम् (Evaluations)</h4>
                <div style="display: grid; gap: 12px;">
                    ${avalokanamRecords.map(a => `
                        <div style="background: var(--bg-secondary); padding: 16px; border-radius: var(--radius-md); border: 1px solid var(--border-light);">
                            <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 8px;">
                                <div>
                                    <strong style="color: var(--text-dark);">${a.Subject || a.subject || 'विषयः'}</strong>
                                    <span style="margin-left: 8px; color: var(--text-muted); font-size: 0.85rem;">आचार्यः: ${a.Acharya || a.acharya || '—'}</span>
                                </div>
                                <span style="color: var(--secondary-accent); font-weight: 600;">पक्षः: ${a.Paksha || a.paksha || '—'}</span>
                            </div>
                            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 12px; font-size: 0.9rem;">
                                ${a.Lekhanam || a.lekhanam ? `<div><span style="color: var(--text-muted);">लेखनम्:</span> <strong>${a.Lekhanam || a.lekhanam}</strong></div>` : ''}
                                ${a.Anuvadah || a.anuvadah ? `<div><span style="color: var(--text-muted);">अनुवादः:</span> <strong>${a.Anuvadah || a.anuvadah}</strong></div>` : ''}
                                ${a.Sahabhagita || a.sahabhagita ? `<div><span style="color: var(--text-muted);">सहभागिता:</span> <strong>${a.Sahabhagita || a.sahabhagita}</strong></div>` : ''}
                            </div>
                            ${a.Tippani || a.tippani ? `<div style="margin-top: 8px; padding-top: 8px; border-top: 1px dashed var(--border-light); color: var(--text-muted);"><strong>टिप्पणी:</strong> ${a.Tippani || a.tippani}</div>` : ''}
                        </div>
                    `).join('')}
                </div>
            </div>
        ` : ''}

        ${pareeksheRecords.length > 0 ? `
            <div class="student-360-section" style="margin-bottom: 24px;">
                <h4 style="color: var(--primary-brand); margin: 0 0 16px 0; font-family: 'Playfair Display', serif; border-bottom: 2px solid var(--success-green); padding-bottom: 8px;">📜 वेद-परीक्षा (Veda Exam Marks)</h4>
                <div style="display: grid; gap: 12px;">
                    ${pareeksheRecords.map(p => `
                        <div style="background: var(--bg-secondary); padding: 16px; border-radius: var(--radius-md); border: 1px solid var(--border-light);">
                            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
                                <strong style="color: var(--text-dark);">परीक्षकः: ${p.Examiner || p.examiner || '—'}</strong>
                                <span style="color: var(--secondary-accent); font-weight: 600;">${p.Percentage || p.percentage || '0'}%</span>
                            </div>
                            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 8px; font-size: 0.9rem;">
                                <div><span style="color: var(--text-muted);">अभिव्यक्ति:</span> <strong>${p.Abhivyakti || p.abhivyakti || 0}/10</strong></div>
                                <div><span style="color: var(--text-muted);">उच्चारणम्:</span> <strong>${p.Uchcharane || p.uchcharane || 0}/20</strong></div>
                                ${p.Subjects_JSON ? JSON.parse(p.Subjects_JSON).map(s => `<div><span style="color: var(--text-muted);">${s.name}:</span> <strong>${s.obtained}/${s.max}</strong></div>`).join('') : ''}
                            </div>
                            ${p.Remarks || p.remarks ? `<div style="margin-top: 8px; padding-top: 8px; border-top: 1px dashed var(--border-light); color: var(--text-muted);"><strong>अभिप्रायः:</strong> ${p.Remarks || p.remarks}</div>` : ''}
                        </div>
                    `).join('')}
                </div>
            </div>
        ` : ''}

        <div style="display: flex; gap: 12px; justify-content: center; flex-wrap: wrap; padding-top: 16px; border-top: 1px solid var(--border-light);">
            <button class="btn-primary" onclick="viewStudentReport('${escapeQuotes(student.name)}', '${escapeQuotes(student.gana)}'); closeStudentDetailModal();" style="background: var(--primary-brand);">
                👁️ अवलोकन-पत्रं पश्यतु (View Report Card)
            </button>
            <button class="btn-primary" onclick="downloadStudentPDF('${escapeQuotes(student.name)}', '${escapeQuotes(student.gana)}'); closeStudentDetailModal();" style="background: #1565C0;">
                📥 PDF अवतरयतु (Download PDF)
            </button>
            <button class="btn-primary btn-secondary" onclick="closeStudentDetailModal();">
                निरस्यतु (Close)
            </button>
        </div>
    `;

    document.getElementById('studentDetailModal').style.display = 'flex';
}

// Close student detail modal and clear content
function closeStudentDetailModal() {
    document.getElementById('studentDetailModal').style.display = 'none';
    document.getElementById('studentDetailContent').innerHTML = '';
}

// Show date-wise attendance for a student inside the modal
function showStudentDateWiseAttendance(studentName, gana, vedapatha) {
    const student = studentsData.find(s => window.matchStudentNames(s.name, studentName));
    if (!student) return;

    const content = document.getElementById('studentDetailContent');
    document.getElementById('studentDetailTitle').textContent = `${studentName} — दैनिक-उपस्थितिः`;
    
    // Build date-wise attendance data
    const today = new Date();
    const currentMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
    
    content.innerHTML = `
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; padding-bottom: 16px; border-bottom: 1px solid var(--border-light); flex-wrap: wrap; gap: 12px;">
            <h4 style="margin: 0; color: var(--primary-brand); font-family: 'Playfair Display', serif;">${studentName} — दैनिक-उपस्थितिः</h4>
            <div style="display: flex; gap: 12px; align-items: center; flex-wrap: wrap;">
                <button class="btn-primary btn-secondary" onclick="openStudent360('${escapeQuotes(studentName)}')" style="font-size: 0.9rem; padding: 8px 16px;">
                    ← विवरणं प्रति गच्छतु
                </button>
                <label style="font-weight: 600; color: var(--text-dark); font-size: 0.9rem;">मासः:</label>
                <input type="month" id="studentMonthPicker" class="form-control" value="${currentMonth}" style="width: auto; min-width: 160px;" onchange="renderStudentDateWiseAttendance('${escapeQuotes(studentName)}', '${escapeQuotes(gana)}', '${escapeQuotes(vedapatha || '')}')">
            </div>
        </div>
        <div id="studentDateWiseContainer" style="max-height: 500px; overflow-y: auto;">
            <!-- Date-wise attendance rendered by renderStudentDateWiseAttendance -->
        </div>
    `;
    
    renderStudentDateWiseAttendance(studentName, gana, vedapatha);
}

// Render date-wise attendance for a specific student and month
function renderStudentDateWiseAttendance(studentName, gana, vedapatha) {
    const monthValue = document.getElementById('studentMonthPicker')?.value || '';
    const container = document.getElementById('studentDateWiseContainer');
    if (!container) return;

    let targetYear = new Date().getFullYear();
    let targetMonth = new Date().getMonth() + 1;
    if (monthValue) {
        targetYear = parseInt(monthValue.split('-')[0]);
        targetMonth = parseInt(monthValue.split('-')[1]);
    }

    // Get all days in the month
    const daysInMonth = new Date(targetYear, targetMonth, 0).getDate();
    
    // Collect all relevant logs for this student in this month
    const dailyData = {};
    
    for (let day = 1; day <= daysInMonth; day++) {
        const dateStr = `${targetYear}-${String(targetMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        const logsForDay = fetchedLogs.filter(log => {
            if (log.normalizedDate !== dateStr) return false;
            const logGana = log['गणः (Class/Gana)'] || '';
            const logSubject = log['विषयः (Subject)'] || '';
            
            let isExpected = false;
            if (gana && logGana.includes(gana)) isExpected = true;
            if (!isExpected && vedapatha && logSubject.includes(vedapatha)) isExpected = true;
            
            return isExpected;
        });
        
        if (logsForDay.length > 0) {
            let presentCount = 0;
            let totalCount = 0;
            const classPills = [];
            
            logsForDay.forEach(log => {
                totalCount++;
                const presentList = (log['उपस्थिताः (Present)'] || '').toLowerCase();
                const subject = log['विषयः (Subject)'] || 'पाठः';
                if (presentList.includes(studentName.toLowerCase())) {
                    presentCount++;
                    classPills.push({ subject, status: 'present' });
                } else {
                    classPills.push({ subject, status: 'absent' });
                }
            });
            
            dailyData[dateStr] = { classPills, presentCount, totalCount };
        }
    }

    // Sort dates descending (newest first)
    const sortedDates = Object.keys(dailyData).sort().reverse();
    
    if (sortedDates.length === 0) {
        container.innerHTML = `
            <div style="text-align: center; padding: 40px; color: var(--text-muted);">
                <div style="font-size: 2rem; margin-bottom: 12px;">📅</div>
                <p>अस्मिन् मासे कोऽपि पाठः न लब्धाः। (No classes found for this month)</p>
            </div>
        `;
        return;
    }

    container.innerHTML = sortedDates.map(dateStr => {
        const day = dailyData[dateStr];
        const dateObj = new Date(dateStr);
        const formattedDate = `${String(dateObj.getDate()).padStart(2, '0')}/${String(dateObj.getMonth() + 1).padStart(2, '0')}/${dateObj.getFullYear()}`;
        const dayName = ['भानु', 'सोम', 'मङ्गल', 'बुध', 'गुरु', 'शुक्र', 'शनि'][dateObj.getDay()];
        
        return `
            <div style="background: var(--bg-secondary); border: 1px solid var(--border-light); border-radius: var(--radius-md); padding: 16px; margin-bottom: 12px;">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; flex-wrap: wrap; gap: 12px;">
                    <div style="display: flex; align-items: center; gap: 12px;">
                        <div style="background: var(--primary-brand); color: white; width: 48px; height: 48px; border-radius: var(--radius-md); display: flex; flex-direction: column; align-items: center; justify-content: center; font-family: 'Playfair Display', serif; flex-shrink: 0;">
                            <span style="font-size: 1.5rem; font-weight: 600; line-height: 1;">${String(dateObj.getDate()).padStart(2, '0')}</span>
                            <span style="font-size: 0.6rem; text-transform: uppercase; letter-spacing: 0.05em;">${dayName}</span>
                        </div>
                        <div>
                            <div style="font-weight: 600; color: var(--text-dark); font-size: 1rem;">${formattedDate}</div>
                            <div style="font-size: 0.8rem; color: var(--text-muted);">${day.classPills.length} पाठाः</div>
                        </div>
                    </div>
                    <div style="display: flex; align-items: center; gap: 8px; font-weight: 600; font-size: 0.9rem;">
                        ${day.presentCount === day.totalCount ? 
                            `<span style="color: #1B5E20; background: #E8F5E9; padding: 4px 12px; border-radius: var(--radius-pill); border: 1px solid #4CAF50;">उपस्थितः ${day.presentCount}/${day.totalCount}</span>` :
                            day.presentCount > 0 ?
                            `<span style="color: #B76E00; background: #FFFDE7; padding: 4px 12px; border-radius: var(--radius-pill); border: 1px solid #FBC02D;">आंशिकः ${day.presentCount}/${day.totalCount}</span>` :
                            `<span style="color: #C62828; background: #FFEBEE; padding: 4px 12px; border-radius: var(--radius-pill); border: 1px solid #E53935;">अनुपस्थितः ${day.presentCount}/${day.totalCount}</span>`
                        }
                    </div>
                </div>
                <div style="display: flex; flex-wrap: wrap; gap: 6px;">
                    ${day.classPills.map(pill => `
                        <span style="
                            padding: 4px 10px;
                            border-radius: var(--radius-pill);
                            font-size: 0.75rem;
                            font-weight: 600;
                            font-family: 'Inter', sans-serif;
                            ${pill.status === 'present' 
                                ? 'background: #E8F5E9; color: #1B5E20; border: 1px solid #4CAF50;'
                                : 'background: #FFEBEE; color: #C62828; border: 1px solid #E53935;'
                            }
                        ">
                            ${pill.status === 'present' ? '✓' : '✗'} ${pill.subject}
                        </span>
                    `).join('')}
                </div>
            </div>
        `;
    }).join('');
}

function openLoginModal() {
    if (currentLoggedIn) {
        showSection('entryFormSection');
        switchEntryTab('classes');
        populateClassDropdown(currentLoggedIn, selectedLogDate);
        renderAcharyaMessages(); checkAvalokanamStatus();
        document.getElementById('attendanceSection').style.display = "none";
    } else if (isAdmin) {
        openAdminLogEntry();
    } else {
        showLoginGateway();
    }
}

// ============================================================
// ATTENDANCE REGISTER (Gana-wise Monthly Matrix)
// ============================================================

let currentAttendanceGana = 'तपः';

function setAttendanceGana(gana) {
    currentAttendanceGana = gana;
    document.querySelectorAll('#attendanceGanaTabs .pill-tab').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.gana === gana);
    });
    renderAttendanceMatrix();
}

function renderAttendanceMatrix() {
    hideAttendanceDetailPopover();
    const monthPicker = document.getElementById('attMonthPicker');
    if (!monthPicker) return;
    
    const monthValue = monthPicker.value;
    const container = document.getElementById('attendanceMatrixContainer');
    if (!container) return;

    let targetYear = new Date().getFullYear();
    let targetMonth = new Date().getMonth() + 1;
    if (monthValue) {
        targetYear = parseInt(monthValue.split('-')[0]);
        targetMonth = parseInt(monthValue.split('-')[1]);
    } else {
        // Set default value
        const yyyy = targetYear;
        const mm = String(targetMonth).padStart(2, '0');
        monthPicker.value = `${yyyy}-${mm}`;
    }

    // Get students for selected gana
    const students = studentsData.filter(s => s.gana === currentAttendanceGana);
    
    // Get all days in the month
    const daysInMonth = new Date(targetYear, targetMonth, 0).getDate();
    
    // Build header row
    let headerHtml = `
        <table style="width: 100%; border-collapse: collapse; min-width: max(100%, ${(daysInMonth + 1) * 45}px);">
            <thead>
                <tr style="background: var(--bg-secondary); border-bottom: 2px solid var(--border-light);">
                    <th style="position: sticky; left: 0; z-index: 2; background: var(--bg-secondary); border-right: 2px solid var(--border-light); padding: 12px 16px; text-align: left; font-weight: 600; color: var(--primary-brand); min-width: 200px; white-space: nowrap;">
                        छात्रः (Student)
                    </th>
    `;
    
    for (let day = 1; day <= daysInMonth; day++) {
        const dateStr = `${targetYear}-${String(targetMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        const dateObj = new Date(dateStr);
        const dayName = ['भानु', 'सोम', 'मङ्गल', 'बुध', 'गुरु', 'शुक्र', 'शनि'][dateObj.getDay()];
        headerHtml += `
            <th style="padding: 8px 4px; text-align: center; font-weight: 600; color: var(--text-dark); font-size: 0.75rem; border-right: 1px solid var(--border-light); white-space: nowrap; min-width: 45px;">
                <div>${String(day).padStart(2, '0')}</div>
                <div style="font-size: 0.6rem; color: var(--text-muted); text-transform: uppercase;">${dayName}</div>
            </th>
        `;
    }
    headerHtml += `</tr></thead><tbody>`;
    
    // Build rows for each student
    let rowsHtml = '';
    students.forEach(student => {
        const name = student.name;
        rowsHtml += `
            <tr style="border-bottom: 1px solid var(--border-light);">
                <td style="position: sticky; left: 0; z-index: 1; background: var(--bg-card); border-right: 2px solid var(--border-light); padding: 10px 16px; min-width: 200px; white-space: nowrap;">
                    <span style="cursor: pointer; color: var(--primary-brand); font-weight: 600; font-family: 'Playfair Display', serif; transition: color 0.2s;" 
                          onmouseover="this.style.color='var(--secondary-accent)'" 
                          onmouseout="this.style.color='var(--primary-brand)'"
                          onclick="openStudent360('${escapeQuotes(name)}')">
                        ${name}
                    </span>
                </td>
        `;
        
        for (let day = 1; day <= daysInMonth; day++) {
            const dateStr = `${targetYear}-${String(targetMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            
            // Find logs for this student on this date (only classes where पाठोल्लेखः was submitted)
            const bd = buildStudentDayBreakdown(student, dateStr);
            const loggedCount = bd.loggedCount;
            const presentCount = bd.presentCount;
            
            const dateAttr = escapeHtml(dateStr);
            const nameAttr = escapeHtml(name);
            const baseStyle = 'padding: 6px 4px; text-align: center; font-weight: 700; border-radius: 6px;';
            
            let cellHtml = '';
            if (loggedCount === 0) {
                // No Acharya has submitted पाठोल्लेखः for any class of this student's Gana today
                cellHtml = `<td class="att-cell att-unlogged" data-date="${dateAttr}" data-student="${nameAttr}" data-gana="${escapeHtml(student.gana || "")}" style="${baseStyle} color: #9CA3AF; font-size: 1.1rem;">-</td>`;
            } else if (presentCount === loggedCount) {
                // All logged classes present - Green
                cellHtml = `<td class="att-cell att-present" data-date="${dateAttr}" data-student="${nameAttr}" data-gana="${escapeHtml(student.gana || "")}" style="${baseStyle} background: #E8F5E9; border: 1px solid #E0E0E0; color: #1B5E20;">
                    ✓
                </td>`;
            } else if (presentCount > 0) {
                // Partial - Yellow
                cellHtml = `<td class="att-cell att-partial" data-date="${dateAttr}" data-student="${nameAttr}" data-gana="${escapeHtml(student.gana || "")}" style="${baseStyle} background: #FFFDE7; border: 1px solid #E0E0E0; color: #B76E00; font-size: 1rem;">
                    ~
                </td>`;
            } else {
                // All logged classes absent - Red
                cellHtml = `<td class="att-cell att-absent" data-date="${dateAttr}" data-student="${nameAttr}" data-gana="${escapeHtml(student.gana || "")}" style="${baseStyle} background: #FFEBEE; border: 1px solid #E0E0E0; color: #C62828; font-size: 1.1rem;">
                    ✗
                </td>`;
            }
            rowsHtml += cellHtml;
        }
        rowsHtml += `</tr>`;
    });
    
    if (students.length === 0) {
        rowsHtml = `<tr><td colspan="${daysInMonth + 1}" style="text-align: center; padding: 40px; color: var(--text-muted);">अस्मिन् गणे कोऽपि छात्रः न लब्धः।</td></tr>`;
    }
    
    container.innerHTML = headerHtml + rowsHtml + `</tbody></table>`;
    
    initAttendanceMatrixInteractivity();
}

// ============================================================
// ATTENDANCE CLASS-WISE BREAKDOWN POPOVER (Upasthiti View)
// ============================================================

let attendanceDetailPopover = null;
let attendancePopoverTimer = null;
let attendanceDetailOpenKey = null;
let attPopoverHovered = false;

function hideAttendanceDetailPopover() {
    clearTimeout(attendancePopoverTimer);
    attendancePopoverTimer = null;
    if (attendanceDetailPopover) {
        attendanceDetailPopover.remove();
        attendanceDetailPopover = null;
    }
    attendanceDetailOpenKey = null;
}

// Scheduled timetable classes for a student's Gana (excluding non-class duties)
function getStudentScheduledClasses(student) {
    const classes = [];
    const seen = new Set();
    const gana = student.gana || '';
    for (const [acharya, entries] of Object.entries(timetableData || {})) {
        (entries || []).forEach(cls => {
            const clsGana = cls.gana || '';
            if (!clsGana || clsGana === 'इतरकार्यम्' || clsGana === 'दायित्वम्') return;
            const tokens = clsGana.split(' + ').map(g => g.trim());
            if (!tokens.includes(gana)) return;
            const key = acharya + '|' + cls.subject;
            if (seen.has(key)) return;
            seen.add(key);
            classes.push({ acharya: acharya, subject: cls.subject || '', time: cls.time || '', key });
        });
    }
    return classes;
}

function findClassLog(dateStr, acharya, subject, gana) {
    return (fetchedLogs || []).find(log => {
        if (log.normalizedDate !== dateStr) return false;
        if ((log['आचार्यः (Acharya)'] || '') !== acharya) return false;
        if ((log['विषयः (Subject)'] || '') !== subject) return false;
        const logGana = log['गणः (Class/Gana)'] || '';
        const tokens = logGana.split(' + ').map(g => g.trim());
        return tokens.includes(gana) || logGana.includes(gana);
    });
}

// Per-student breakdown for a date: every scheduled class and its attendance status.
// Classes without a submitted पाठोल्लेखः are marked 'unlogged' (rendered as - अलिखितः).
function buildStudentDayBreakdown(student, dateStr) {
    const rows = [];
    const classes = getStudentScheduledClasses(student);
    let loggedCount = 0;
    let presentCount = 0;
    classes.forEach(cls => {
        const log = findClassLog(dateStr, cls.acharya, cls.subject, student.gana || '');
        let status = 'unlogged';
        if (log) {
            loggedCount++;
            const present = (log['उपस्थिताः (Present)'] || '').toLowerCase().includes((student.name || '').toLowerCase());
            status = present ? 'present' : 'absent';
            if (present) presentCount++;
        }
        rows.push({ cls, status });
    });
    return { classes, rows, loggedCount, presentCount };
}

function buildAttendancePopoverHtml(student, dateStr, bd) {
    const d = new Date(dateStr + 'T00:00:00');
    const dayName = ['भानुवासरः', 'सोमवासरः', 'मङ्गलवासरः', 'बुधवासरः', 'गुरुवासरः', 'शुक्रवासरः', 'शनिवासरः'][d.getDay()] || '';
    const dateLabel = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()} — ${dayName}`;
    let rowsHtml = '';
    if (bd.rows.length === 0) {
        rowsHtml = `<tr><td colspan="3" class="att-popover-nodata">अस्मिन् गणे अस्मिन् दिवसे कोऽपि पाठः न आयातः। (No scheduled classes for this Gana on this date)</td></tr>`;
    } else {
        bd.rows.forEach(r => {
            let badge;
            if (r.status === 'present') badge = '<span class="att-popover-badge present">✅ उपस्थितः</span>';
            else if (r.status === 'absent') badge = '<span class="att-popover-badge absent">❌ अनुपस्थितः</span>';
            else badge = '<span class="att-popover-badge unlogged">- अलिखितः</span>';
            const timeTxt = r.cls.time ? ` ${escapeHtml(r.cls.time)}` : '';
            rowsHtml += `<tr>
                <td style="font-weight: 600; white-space: nowrap;">${escapeHtml(r.cls.subject)}${timeTxt}</td>
                <td>${escapeHtml(r.cls.acharya)}</td>
                <td>${badge}</td>
            </tr>`;
        });
    }
    return `<div class="attendance-detail-popover-header">
        <div>उपस्थिति-विवरणम् (Class-wise Breakdown)</div>
        <button class="att-popover-close" onclick="hideAttendancePopover()">✕</button>
    </div>
    <div class="att-popover-meta">
        <span><strong>छात्रः:</strong> ${escapeHtml(student.name)}</span>
        <span><strong>गणः:</strong> ${escapeHtml(student.gana || '')}</span>
        <span><strong>दिनाङ्कः:</strong> ${dateLabel}</span>
    </div>
    <table>
        <thead><tr><th>विषयः (Subject)</th><th>आचार्यः (Acharya)</th><th>स्थितिः (Status)</th></tr></thead>
        <tbody>${rowsHtml}</tbody>
    </table>
    <div class="att-popover-summary">
        लिखितः ${bd.loggedCount} / ${bd.rows.length} पाठाः &bull; उपस्थितः ${bd.presentCount}
    </div>
    <div class="att-popover-hint">बाह्यं क्लिक् करतु वा Esc दबैत् &mdash; Tap outside or press Esc to close</div>
    `;
}

function positionAttendanceDetailPopover(pop, cell) {
    pop.style.visibility = 'hidden';
    pop.style.display = 'block';
    pop.style.left = '0';
    pop.style.top = '0';
    const brect = pop.getBoundingClientRect();
    const crect = cell.getBoundingClientRect();
    const scrollX = window.pageXOffset || document.documentElement.scrollLeft;
    const scrollY = window.pageYOffset || document.documentElement.scrollTop;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const pad = 8;
    let left = crect.left + scrollX;
    let top = crect.bottom + scrollY + pad;
    if (top + brect.height > vh + scrollY - pad) {
        top = crect.top + scrollY - brect.height - pad;
    }
    if (left + brect.width > vw + scrollX - pad) left = vw + scrollX - brect.width - pad;
    if (left < scrollX + pad) left = scrollX + pad;
    if (top < scrollY + pad) top = scrollY + pad;
    pop.style.left = left + 'px';
    pop.style.top = top + 'px';
    pop.style.visibility = '';
    pop.style.display = '';
}

function showAttendanceDetailPopover(cell) {
    hideAttendanceDetailPopover();
    const dateStr = cell.dataset.date;
    const studentName = cell.dataset.student;
    if (!dateStr || !studentName) return;
    const student = (studentsData || []).find(s => s.name === studentName);
    if (!student) return;
    const bd = buildStudentDayBreakdown(student, dateStr);
    const pop = document.createElement('div');
    pop.id = 'attendanceDetailPopover';
    pop.className = 'attendance-detail-popover';
    pop.innerHTML = buildAttendancePopoverHtml(student, dateStr, bd);
    document.body.appendChild(pop);
    positionAttendanceDetailPopover(pop, cell);
    requestAnimationFrame(() => {
        if (pop) pop.classList.add('visible');
    });
    attendanceDetailPopover = pop;
    attendanceOpenKey = dateStr + '|' + studentName;
}

function initAttendanceMatrixInteractivity() {
    if (window.attendanceInteractivityInitialized) return;
    window.attendanceInteractivityInitialized = true;
    const container = document.getElementById('attendanceMatrixContainer');
    if (!container) return;

    // Hover (desktop) — show popover on cell mouseover
    container.addEventListener('mouseover', e => {
        const cell = e.target.closest('.att-cell');
        if (!cell) return;
        clearTimeout(attendancePopoverTimer);
        const key = cell.dataset.date + '|' + cell.dataset.student;
        if (key === attendanceDetailOpenKey && attendanceDetailPopover) return;
        showAttendanceDetailPopover(cell);
    });

    // Hide when leaving the cell unless the mouse enters the popover
    container.addEventListener('mouseout', e => {
        const cell = e.target.closest('.att-cell');
        if (!cell) return;
        attendancePopoverTimer = setTimeout(() => {
            if (!attPopoverHovered && attendanceDetailPopover) hideAttendanceDetailPopover();
        }, 180);
    });

    // Click/tap (desktop & mobile) — toggle popover on the cell
    container.addEventListener('click', e => {
        const cell = e.target.closest('.att-cell');
        if (!cell) return;
        const key = cell.dataset.date + '|' + cell.dataset.student;
        if (key === attendanceDetailOpenKey && attendanceDetailPopover) {
            hideAttendanceDetailPopover();
            return;
        }
        showAttendanceDetailPopover(cell);
    });

    document.addEventListener('mouseover', e => {
        if (e.target.closest('#attendanceDetailPopover')) attPopoverHovered = true;
    });
    document.addEventListener('mouseout', e => {
        if (!e.target.closest('#attendanceDetailPopover')) attPopoverHovered = false;
    });

    // Click outside / close button / Escape to dismiss
    document.addEventListener('click', e => {
        if (!attendanceDetailPopover) return;
        if (e.target.closest('.att-popover-close')) {
            hideAttendanceDetailPopover();
            return;
        }
        if (e.target.closest('#attendanceDetailPopover') || e.target.closest('.att-cell')) return;
        hideAttendanceDetailPopover();
    });
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && attendanceDetailPopover) hideAttendanceDetailPopover();
    });
}

// ============================================================
// SYLLABUS TRACKER (9-Paksha Syllabus Planner)
// ============================================================

// 9 Pakshas for the semester
const SEMESTER_PAKSHAS = [
    "मार्गशीर्ष-शुक्लपक्षः",
    "मार्गशीर्ष-कृष्णपक्षः",
    "पौष-शुक्लपक्षः",
    "पौष-कृष्णपक्षः",
    "माघ-शुक्लपक्षः",
    "माघ-कृष्णपक्षः",
    "फाल्गुन-शुक्लपक्षः",
    "फाल्गुन-कृष्णपक्षः",
    "चैत्र-शुक्लपक्षः"
];

// Paksha date ranges for Admin Hub Reporting
const PAKSHA_RANGES = [
    { id: 'kartika-krishna', label: 'कार्तिक-कृष्णपक्षः (Nov 25 – Dec 09, 2026)', startDate: '2026-11-25', endDate: '2026-12-09' },
    { id: 'margashirsha-shukla', label: 'मार्गशीर्ष-शुक्लपक्षः (Dec 10 – Dec 24, 2026)', startDate: '2026-12-10', endDate: '2026-12-24' },
    { id: 'margashirsha-krishna', label: 'मार्गशीर्ष-कृष्णपक्षः (Dec 25 – Jan 08, 2027)', startDate: '2026-12-25', endDate: '2027-01-08' },
    { id: 'pausha-shukla', label: 'पौष-शुक्लपक्षः (Jan 09 – Jan 22, 2027)', startDate: '2027-01-09', endDate: '2027-01-22' },
    { id: 'pausha-krishna', label: 'पौष-कृष्णपक्षः (Jan 23 – Feb 06, 2027)', startDate: '2027-01-23', endDate: '2027-02-06' },
    { id: 'magha-shukla', label: 'माघ-शुक्लपक्षः (Feb 07 – Feb 20, 2027)', startDate: '2027-02-07', endDate: '2027-02-20' },
    { id: 'magha-krishna', label: 'माघ-कृष्णपक्षः (Feb 21 – Mar 08, 2027)', startDate: '2027-02-21', endDate: '2027-03-08' },
    { id: 'phalguna-shukla', label: 'फाल्गुन-शुक्लपक्षः (Mar 09 – Mar 22, 2027)', startDate: '2027-03-09', endDate: '2027-03-22' },
    { id: 'phalguna-krishna', label: 'फाल्गुन-कृष्णपक्षः (Mar 23 – Apr 06, 2027)', startDate: '2027-03-23', endDate: '2027-04-06' },
    { id: 'chaitra-shukla', label: 'चैत्र-शुक्लपक्षः (Apr 07 – Apr 21, 2027)', startDate: '2027-04-07', endDate: '2027-04-21' }
];

// LocalStorage keys
const SYLLABUS_STORAGE_KEY = 'vvg_syllabus_pakshas';
const NOTICES_STORAGE_KEY = 'vvg_notices';

function getSyllabusData() {
    try {
        const data = localStorage.getItem(SYLLABUS_STORAGE_KEY);
        return data ? JSON.parse(data) : {};
    } catch (e) {
        return {};
    }
}

function saveSyllabusData(data) {
    localStorage.setItem(SYLLABUS_STORAGE_KEY, JSON.stringify(data));
}

function getNoticesData() {
    try {
        const data = localStorage.getItem(NOTICES_STORAGE_KEY);
        return data ? JSON.parse(data) : [];
    } catch (e) {
        return [];
    }
}

function saveNoticesData(data) {
    localStorage.setItem(NOTICES_STORAGE_KEY, JSON.stringify(data));
}

function getCategoryBadge(category) {
    const badges = {
        exam: { bg: '#FFEBEE', text: '#C62828', label: 'परीक्षा', icon: '📝' },
        holiday: { bg: '#FFFDE7', text: '#B76E00', label: 'अनध्यायः', icon: '🏖️' },
        event: { bg: '#E8F5E9', text: '#1B5E20', label: 'उत्सवः', icon: '🎉' },
        general: { bg: '#E3F2FD', text: '#1565C0', label: 'सामान्य', icon: '📋' }
    };
    return badges[category] || badges.general;
}

function getProgressColor(pct) {
    if (pct >= 75) return 'background: linear-gradient(90deg, #2E7D32, #4CAF50);';
    if (pct >= 40) return 'background: linear-gradient(90deg, #D95D16, #F57C00);';
    return 'background: linear-gradient(90deg, #8B261D, #A63329);';
}

function populateSyllabusFilters() {
    const ganaSelect = document.getElementById('syllabusFilterGana');
    const acharyaSelect = document.getElementById('syllabusFilterAcharya');
    if (!ganaSelect || !acharyaSelect) return;
    
    // Populate Acharya dropdown
    let achHtml = '<option value="">सर्व आचार्याः (All Acharyas)</option>';
    const acharyaNames = [...new Set(Object.keys(acharyaPasswords))].sort();
    acharyaNames.forEach(name => {
        achHtml += `<option value="${name}">${name}</option>`;
    });
    acharyaSelect.innerHTML = achHtml;
    
    // If logged in as Acharya, default to their name
    if (!isAdmin && currentLoggedIn) {
        acharyaSelect.value = currentLoggedIn;
    }
}

function renderSyllabusTracker() {
    const ganaFilter = document.getElementById('syllabusFilterGana')?.value || '';
    const acharyaFilter = document.getElementById('syllabusFilterAcharya')?.value || '';
    const container = document.getElementById('syllabusCardsContainer');
    if (!container) return;

    // Extract unique (Subject, Gana, Acharya) from timetable
    const subjectMap = new Map();
    
    for (const [ach, classes] of Object.entries(timetableData)) {
        if (acharyaFilter && ach !== acharyaFilter) continue;
        
        classes.forEach(cls => {
            if (cls.gana === "इतरकार्यम्" || cls.gana === "दायित्वम्") return;
            if (ganaFilter && cls.gana !== ganaFilter) return;
            
            const key = `${cls.subject}__${cls.gana}`;
            if (!subjectMap.has(key)) {
                subjectMap.set(key, {
                    subject: cls.subject,
                    gana: cls.gana,
                    acharya: ach,
                    vibhaga: cls.vibhaga
                });
            }
        });
    }
    
    if (subjectMap.size === 0) {
        container.innerHTML = `
            <div style="grid-column: 1 / -1; text-align: center; padding: 40px; color: var(--text-muted);">
                <div style="font-size: 3rem; margin-bottom: 16px;">📚</div>
                <p style="font-size: 1.1rem;">कोऽपि विषयः न लब्धः (No subjects found)</p>
                <p style="font-size: 0.9rem; margin-top: 8px;">फिल्टर परिवर्तयतु।</p>
            </div>
        `;
        return;
    }
    
    const syllabusData = getSyllabusData();
    
    container.innerHTML = [...subjectMap.values()].map(item => {
        const key = `${item.subject}__${item.gana}`;
        const pakshaData = syllabusData[key] || [];
        
        // Ensure all 9 pakshas exist
        let hasData = pakshaData.length > 0;
        const fullPakshaData = SEMESTER_PAKSHAS.map((paksha, idx) => {
            const existing = pakshaData.find(p => p.paksha === paksha);
            return existing || { id: `${key}__${idx}`, paksha, topic: '', completed: false };
        });
        
        // Calculate progress
        const completedCount = fullPakshaData.filter(p => p.completed).length;
        const progressPct = Math.round((completedCount / 9) * 100);
        const progressColor = getProgressColor(progressPct);
        
        // Find last taught date from logs
        let lastTaught = '—';
        const relevantLogs = fetchedLogs.filter(log => {
            return log['विषयः (Subject)'] === item.subject && 
                   log['गणः (Class/Gana)'] === item.gana &&
                   log['आचार्यः (Acharya)'] === item.acharya;
        });
        if (relevantLogs.length > 0) {
            relevantLogs.sort((a, b) => b.normalizedDate.localeCompare(a.normalizedDate));
            const latest = relevantLogs[0];
            lastTaught = latest.normalizedDate ? getSanskritDayAndDate(latest.normalizedDate) : '—';
        }
        
        const canEdit = isAdmin || currentLoggedIn === item.acharya;
        
        return `
            <div class="card" style="padding: 20px; display: flex; flex-direction: column; min-height: 420px;">
                <div style="margin-bottom: 16px;">
                    <h4 style="color: var(--primary-brand); margin: 0 0 8px 0; font-family: 'Playfair Display', serif;">${item.subject}</h4>
                    <div style="display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 8px;">
                        <span class="badge badge-gana">${item.gana}</span>
                        <span class="badge badge-vibhaga">${item.vibhaga || '—'}</span>
                    </div>
                    <div style="font-size: 0.85rem; color: var(--text-muted);">
                        आचार्यः: <strong style="color: var(--text-dark);">${item.acharya}</strong>
                    </div>
                </div>
                
                <!-- Progress Bar -->
                <div style="margin-bottom: 16px;">
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                        <span style="font-weight: 600; color: var(--text-dark);">प्रगतिः (Progress)</span>
                        <span style="font-weight: 700; color: var(--primary-brand);">${progressPct}%</span>
                    </div>
                    <div style="height: 10px; background: var(--border-light); border-radius: var(--radius-pill); overflow: hidden;">
                        <div style="width: ${progressPct}%; height: 100%; ${progressColor} border-radius: var(--radius-pill); transition: width 0.3s ease;"></div>
                    </div>
                </div>
                
                <!-- Last Taught -->
                <div style="margin-bottom: 16px; padding: 10px; background: var(--bg-secondary); border-radius: var(--radius-md); border: 1px solid var(--border-light); font-size: 0.85rem;">
                    <span style="color: var(--text-muted);">अन्तिम-पाठितः (Last Taught):</span>
                    <span style="color: var(--text-dark); font-weight: 600; margin-left: 8px;">${lastTaught}</span>
                </div>
                
                ${!hasData && canEdit ? `
                    <!-- Generate 9 Pakshas Button -->
                    <button class="btn-primary" onclick="generatePakshas('${escapeQuotes(key)}')" style="width: 100%; background: var(--secondary-accent); margin-bottom: 16px; font-size: 1rem;">
                        ✨ ९-पक्ष-योजना (Generate 9 Pakshas)
                    </button>
                ` : `
                    <!-- Paksha Rows -->
                    <div style="flex: 1; overflow-y: auto; display: flex; flex-direction: column; gap: 8px; max-height: 280px;">
                        ${fullPakshaData.map((p, idx) => `
                            <div style="display: flex; align-items: center; gap: 10px; padding: 10px; background: ${p.completed ? '#E8F5E9' : 'var(--bg-secondary)'}; border: 1px solid ${p.completed ? '#4CAF50' : 'var(--border-light)'}; border-radius: var(--radius-md); transition: all 0.2s;">
                                <input type="checkbox" 
                                    ${p.completed ? 'checked' : ''} 
                                    ${!canEdit ? 'disabled' : ''} 
                                    onchange="togglePakshaCompleted('${escapeQuotes(key)}', ${idx}, this.checked)"
                                    style="width: 18px; height: 18px; accent-color: var(--success-green); flex-shrink: 0;">
                                <span style="font-weight: 600; color: var(--primary-brand); min-width: 140px; font-size: 0.8rem; white-space: nowrap;">${p.paksha}</span>
                                <input type="text" 
                                    value="${p.topic}" 
                                    placeholder="प्रकरणम् / पाठभागः..." 
                                    ${!canEdit ? 'readonly' : ''}
                                    onblur="savePakshaTopic('${escapeQuotes(key)}', ${idx}, this.value)"
                                    onkeypress="if(event.key==='Enter') this.blur()"
                                    style="flex: 1; padding: 6px 10px; border: ${!canEdit ? 'none' : '1px solid var(--border-light)'}; border-radius: var(--radius-sm); background: ${!canEdit ? 'transparent' : 'white'}; font-size: 0.85rem; font-family: inherit; color: var(--text-dark);">
                            </div>
                        `).join('')}
                    </div>
                `}
            </div>
        `;
    }).join('');
}

function generatePakshas(key) {
    const syllabusData = getSyllabusData();
    const fullPakshaData = SEMESTER_PAKSHAS.map((paksha, idx) => ({
        id: `${key}__${idx}`,
        paksha,
        topic: '',
        completed: false
    }));
    syllabusData[key] = fullPakshaData;
    saveSyllabusData(syllabusData);
    renderSyllabusTracker();
}

function togglePakshaCompleted(key, idx, completed) {
    const syllabusData = getSyllabusData();
    if (syllabusData[key] && syllabusData[key][idx]) {
        syllabusData[key][idx].completed = completed;
        saveSyllabusData(syllabusData);
        renderSyllabusTracker();
        showToast(completed ? 'पक्षः पूर्णः (Paksha completed)' : 'पक्षः पुनः खुल्लम् (Paksha reopened)', 'success');
        
        // Sync to Google Sheets
        const item = syllabusData[key][idx];
        const formData = new URLSearchParams();
        formData.append('action', 'saveSyllabus');
        formData.append('subjectKey', key);
        formData.append('paksha', item.paksha);
        formData.append('topic', item.topic || '');
        formData.append('completed', String(completed));
        formData.append('updatedBy', currentLoggedIn || 'Admin');
        fetch(GOOGLE_SCRIPT_URL, { method: 'POST', body: formData })
            .catch(err => console.error('Failed to sync syllabus to Sheets:', err));
    }
}

function savePakshaTopic(key, idx, topic) {
    const syllabusData = getSyllabusData();
    if (syllabusData[key] && syllabusData[key][idx]) {
        syllabusData[key][idx].topic = topic;
        saveSyllabusData(syllabusData);
        showToast('विषयः संचीतः (Topic saved)', 'success');
        
        // Sync to Google Sheets (only if topic is not empty or completed is true)
        const item = syllabusData[key][idx];
        if (topic || item.completed) {
            const formData = new URLSearchParams();
            formData.append('action', 'saveSyllabus');
            formData.append('subjectKey', key);
            formData.append('paksha', item.paksha);
            formData.append('topic', topic || '');
            formData.append('completed', String(item.completed));
            formData.append('updatedBy', currentLoggedIn || 'Admin');
            fetch(GOOGLE_SCRIPT_URL, { method: 'POST', body: formData })
                .catch(err => console.error('Failed to sync syllabus to Sheets:', err));
        }
    }
}

// ============================================================
// NOTICE BOARD & CALENDAR
// ============================================================

function renderLatestNoticeBanner() {
    const banner = document.getElementById('latestNoticeBanner');
    if (!banner) return;
    
    const notices = getNoticesData();
    if (notices.length === 0) {
        banner.style.display = 'none';
        return;
    }
    
    // Sort by date descending, get latest
    const sorted = [...notices].sort((a, b) => new Date(b.date) - new Date(a.date));
    const latest = sorted[0];
    const cat = getCategoryBadge(latest.category);
    
    banner.style.display = 'block';
    banner.innerHTML = `
        <div style="background: ${cat.bg}; border: 1px solid ${cat.text}; border-radius: var(--radius-md); padding: 16px; cursor: pointer; transition: all 0.2s;" 
             onclick="showSection('noticeBoardView')" 
             onmouseover="this.style.boxShadow='var(--shadow-medium)'" 
             onmouseout="this.style.boxShadow='var(--shadow-soft)'">
            <div style="display: flex; align-items: flex-start; gap: 12px;">
                <span style="background: ${cat.text}; color: white; padding: 4px 10px; border-radius: var(--radius-pill); font-size: 0.7rem; font-weight: 600; text-transform: uppercase; flex-shrink: 0;">
                    ${cat.icon} ${cat.label}
                </span>
                <div style="flex: 1; min-width: 0;">
                    <h4 style="margin: 0 0 4px 0; color: var(--primary-brand); font-family: 'Playfair Display', serif; font-size: 1.1rem;">${latest.title}</h4>
                    <p style="margin: 0; color: var(--text-dark); font-size: 0.9rem; line-height: 1.5;">${latest.description}</p>
                    <div style="margin-top: 8px; font-size: 0.75rem; color: var(--text-muted);">
                        दिनाङ्कः: ${latest.date} ${isAdmin ? '• क्लिक कुर्वन्तु सर्वाणि पश्यतु' : ''}
                    </div>
                </div>
            </div>
        </div>
    `;
}

function toggleAddNoticeForm() {
    const form = document.getElementById('addNoticeForm');
    if (!form) return;
    form.style.display = form.style.display === 'none' ? 'block' : 'none';
    if (form.style.display === 'block') {
        document.getElementById('noticeDate').value = new Date().toISOString().split('T')[0];
    }
}

function saveNotice() {
    const title = document.getElementById('noticeTitle')?.value?.trim();
    const category = document.getElementById('noticeCategory')?.value;
    const date = document.getElementById('noticeDate')?.value;
    const description = document.getElementById('noticeDescription')?.value?.trim();
    
    if (!title || !category || !date || !description) {
        showToast("सर्वाणि क्षेत्राणि पूरयन्तु (Please fill all fields)", 'error');
        return;
    }
    
    const notices = getNoticesData();
    const newNotice = {
        id: 'notice_' + Date.now(),
        title,
        category,
        date,
        description,
        createdAt: new Date().toISOString()
    };
    
    notices.unshift(newNotice);
    saveNoticesData(notices);
    
    // Optimistic UI update
    toggleAddNoticeForm();
    document.getElementById('noticeTitle').value = '';
    document.getElementById('noticeCategory').value = '';
    document.getElementById('noticeDate').value = '';
    document.getElementById('noticeDescription').value = '';
    
    renderNoticeBoard();
    renderLatestNoticeBanner();
    showToast('सूचना संचिता (Notice saved)', 'success');
    
    // Sync to Google Sheets
    const formData = new URLSearchParams();
    formData.append('action', 'saveNotice');
    formData.append('id', newNotice.id);
    formData.append('title', title);
    formData.append('category', category);
    formData.append('date', date);
    formData.append('description', description);
    fetch(GOOGLE_SCRIPT_URL, { method: 'POST', body: formData })
        .catch(err => console.error('Failed to sync notice to Sheets:', err));
}

function deleteNotice(noticeId) {
    if (!confirm("खचिदपि अस्य सूचनां अपाकर्तुम् इच्छसि? (Delete this notice?)")) return;
    
    const notices = getNoticesData().filter(n => n.id !== noticeId);
    saveNoticesData(notices);
    renderNoticeBoard();
    renderLatestNoticeBanner();
    showToast('सूचना अपाकृता (Notice deleted)', 'success');
    
    // Sync to Google Sheets
    const formData = new URLSearchParams();
    formData.append('action', 'deleteNotice');
    formData.append('id', noticeId);
    fetch(GOOGLE_SCRIPT_URL, { method: 'POST', body: formData })
        .catch(err => console.error('Failed to delete notice from Sheets:', err));
}

function renderNoticeBoard() {
    const noticesContainer = document.getElementById('noticesListContainer');
    const holidaysContainer = document.getElementById('upcomingHolidaysContainer');
    const addBtn = document.getElementById('addNoticeBtn');
    
    if (addBtn) addBtn.style.display = isAdmin ? 'inline-flex' : 'none';
    
    // Render Notices
    if (noticesContainer) {
        const notices = getNoticesData();
        
        if (notices.length === 0) {
            noticesContainer.innerHTML = `
                <div style="text-align: center; padding: 40px; color: var(--text-muted);">
                    <div style="font-size: 3rem; margin-bottom: 16px;">📋</div>
                    <p style="font-size: 1.1rem;">कोऽपि सूचना न लब्धा (No notices yet)</p>
                    ${isAdmin ? '<p style="font-size: 0.9rem; margin-top: 8px;">उपरि + नूतन-सूचना बट्नं क्लिक कुर्वन्तु।</p>' : ''}
                </div>
            `;
        } else {
            noticesContainer.innerHTML = notices.map(notice => {
                const cat = getCategoryBadge(notice.category);
                const noticeDate = notice.date ? getSanskritDayAndDate(notice.date) : '—';
                
                return `
                    <div style="background: var(--bg-card); border: 1px solid var(--border-light); border-radius: var(--radius-md); padding: 16px; display: flex; gap: 12px; flex-wrap: wrap;">
                        <span style="background: ${cat.bg}; color: ${cat.text}; padding: 6px 12px; border-radius: var(--radius-pill); font-size: 0.7rem; font-weight: 600; text-transform: uppercase; display: inline-flex; align-items: center; gap: 4px; flex-shrink: 0;">
                            ${cat.icon} ${cat.label}
                        </span>
                        <div style="flex: 1; min-width: 200px;">
                            <h4 style="margin: 0 0 8px 0; color: var(--primary-brand); font-family: 'Playfair Display', serif;">${notice.title}</h4>
                            <p style="margin: 0 0 8px 0; color: var(--text-dark); line-height: 1.5;">${notice.description}</p>
                            <div style="font-size: 0.75rem; color: var(--text-muted);">दिनाङ्कः: ${noticeDate}</div>
                        </div>
                        ${isAdmin ? `
                            <button class="btn-primary btn-secondary" onclick="deleteNotice('${notice.id}')" style="padding: 6px 12px; font-size: 0.8rem; align-self: flex-start;">
                                निरस्यतु (Delete)
                            </button>
                        ` : ''}
                    </div>
                `;
            }).join('');
        }
    }
    
    // Render Upcoming Holidays/Events
    if (holidaysContainer) {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        
        // From holidaysData
        const upcomingHolidays = holidaysData
            .filter(h => {
                const hDate = new Date(h.normalizedDate);
                return hDate >= today;
            })
            .sort((a, b) => new Date(a.normalizedDate) - new Date(b.normalizedDate))
            .slice(0, 10);
        
        // From fetchedLogs where subject is अनध्यायः
        const upcomingHolidayLogs = fetchedLogs
            .filter(log => log['विषयः (Subject)'] === 'अनध्यायः')
            .filter(log => {
                const lDate = new Date(log.normalizedDate);
                return lDate >= today;
            })
            .sort((a, b) => new Date(a.normalizedDate) - new Date(b.normalizedDate))
            .slice(0, 10);
        
        const allUpcoming = [
            ...upcomingHolidays.map(h => ({ date: h.normalizedDate, reason: h.Reason, type: 'holiday' })),
            ...upcomingHolidayLogs.map(l => ({ date: l.normalizedDate, reason: l['विवरणम् (Lesson Description)'] || 'अनध्यायः', type: 'holiday' }))
        ].sort((a, b) => new Date(a.date) - new Date(b.date));
        
        if (allUpcoming.length === 0) {
            holidaysContainer.innerHTML = `
                <div style="text-align: center; padding: 20px; color: var(--text-muted);">
                    <p>कोऽपि आगमानि अनध्यायाः न सन्ति। (No upcoming holidays/events)</p>
                </div>
            `;
        } else {
            holidaysContainer.innerHTML = allUpcoming.map(item => {
                const itemDate = new Date(item.date);
                const formatted = getSanskritDayAndDate(item.date);
                
                return `
                    <div style="background: var(--bg-secondary); border: 1px solid var(--border-light); border-radius: var(--radius-md); padding: 12px 16px; display: flex; justify-content: space-between; align-items: center;">
                        <div style="display: flex; align-items: center; gap: 10px;">
                            <span style="width: 10px; height: 10px; border-radius: 50%; background: ${item.type === 'holiday' ? '#E65100' : '#1565C0'}; flex-shrink: 0;"></span>
                            <div>
                                <div style="font-weight: 600; color: var(--text-dark); font-size: 0.9rem;">${item.reason}</div>
                                <div style="font-size: 0.75rem; color: var(--text-muted);">${formatted}</div>
                            </div>
                        </div>
                        <span style="background: #FFFDE7; color: #B76E00; padding: 4px 10px; border-radius: var(--radius-pill); font-size: 0.7rem; font-weight: 600;">
                            ${Math.ceil((itemDate - today) / (1000 * 60 * 60 * 24))} दिनेषु
                        </span>
                    </div>
                `;
            }).join('');
        }
    }
}

// ============================================================
// ADMIN HUB (Paksha-wise Analytics & Reporting)
// ============================================================

function switchAdminHubSubTab(subtab) {
    document.querySelectorAll('#adminHubSubTabs .pill-tab').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.subtab === subtab);
    });
    document.querySelectorAll('.admin-hub-panel').forEach(panel => {
        panel.style.display = 'none';
    });
    
    const targetPanel = document.getElementById(`adminHub${subtab.charAt(0).toUpperCase() + subtab.slice(1)}`);
    if (targetPanel) targetPanel.style.display = 'block';
    
    if (subtab === 'pakshaReport') {
        renderPakshaReport();
    }

    if (subtab === 'notices') {
        renderCustomNotifRecipients();
    }
}

// ============================================================
// CUSTOM PUSH NOTIFICATION (Admin)
// ============================================================

function renderCustomNotifRecipients() {
    const container = document.getElementById('customNotifRecipients');
    const selectAll = document.getElementById('customNotifSelectAll');
    if (!container) return;

    container.innerHTML = '';
    (acharyasData || []).forEach(a => {
        if (!a.Name || !a.Name.trim()) return;
        const label = document.createElement('label');
        label.style.display = 'flex';
        label.style.alignItems = 'center';
        label.style.gap = '8px';
        label.style.cursor = 'pointer';
        label.style.padding = '6px 8px';
        label.style.borderRadius = 'var(--radius-sm)';
        label.style.transition = 'background 0.2s ease';
        label.style.fontSize = '0.85rem';
        label.style.color = 'var(--text-dark)';

        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.value = a.Name;
        cb.name = 'customNotifTarget';
        cb.style.accentColor = 'var(--primary-brand)';
        cb.addEventListener('change', updateCustomNotifSelectAll);

        label.appendChild(cb);
        label.appendChild(document.createTextNode(a.Name));
        container.appendChild(label);
    });

    if (selectAll) selectAll.checked = false;
    selectAll.addEventListener('change', toggleCustomNotifSelectAll);
}

function toggleCustomNotifSelectAll() {
    const selectAll = document.getElementById('customNotifSelectAll');
    const boxes = document.querySelectorAll('#customNotifRecipients input[type="checkbox"]');
    boxes.forEach(cb => { cb.checked = selectAll.checked; });
}

function updateCustomNotifSelectAll() {
    const selectAll = document.getElementById('customNotifSelectAll');
    const boxes = document.querySelectorAll('#customNotifRecipients input[type="checkbox"]');
    if (!boxes.length) { selectAll.checked = false; return; }
    selectAll.checked = [...boxes].every(cb => cb.checked);
}

async function sendCustomNotification() {
    const titleInput = document.getElementById('customNotifTitle');
    const messageInput = document.getElementById('customNotifMessage');
    const btn = document.getElementById('customNotifSendBtn');

    const title = (titleInput && titleInput.value) ? titleInput.value.trim() : '';
    const message = (messageInput && messageInput.value) ? messageInput.value.trim() : '';
    const boxes = document.querySelectorAll('#customNotifRecipients input[type="checkbox"]:checked');
    const selected = Array.from(boxes).map(cb => cb.value);
    const selectAll = document.getElementById('customNotifSelectAll');
    const sendToAll = selectAll ? selectAll.checked : false;

    if (!title) return alert('कृपया शीर्षकं प्रवेशयतु। (Please enter a title)');
    if (!message) return alert('कृपया सन्देशः प्रवेशयतु। (Please enter a message)');
    if (!selected.length) return alert('कृपया कम्पि एकं प्राप्तकर्त्तं चिन्वन्तु। (Please select at least one recipient)');

    const origText = btn.innerText;
    btn.innerText = 'प्रेष्यति... (Sending...)';
    btn.disabled = true;

    const fd = new URLSearchParams();
    fd.append('action', 'sendCustomNotification');
    fd.append('title', title);
    fd.append('message', message);
    fd.append('sendToAll', sendToAll ? 'true' : 'false');
    fd.append('targets', JSON.stringify(selected));

    try {
        const res = await fetch(GOOGLE_SCRIPT_URL, { method: 'POST', body: fd });
        const text = await res.text();
        if (text && text.toLowerCase().includes('ok')) {
            showToast('सूचनाः सर्वेषां प्रेषिताः! (Notification sent!)', 'success');
            if (titleInput) titleInput.value = '';
            if (messageInput) messageInput.value = '';
            if (selectAll) selectAll.checked = false;
            boxes.forEach(cb => { cb.checked = false; });
        } else {
            showToast('प्रेषणे दोषः जातः। (Failed to send)', 'error');
        }
    } catch (e) {
        showToast('नेटवर्क-दोषः। (Network error)', 'error');
    } finally {
        btn.innerText = origText;
        btn.disabled = false;
    }
}

function renderPakshaReport() {
    const pakshaSelect = document.getElementById('reportPakshaSelect');
    if (!pakshaSelect) return;
    
    const pakshaId = pakshaSelect.value;
    const paksha = PAKSHA_RANGES.find(p => p.id === pakshaId);
    if (!paksha) return;
    
    const startDate = paksha.startDate;
    const endDate = paksha.endDate;
    
    // Filter logs within the paksha date range
    const pakshaLogs = fetchedLogs.filter(log => {
        if (!log.normalizedDate) return false;
        if (log.normalizedDate < startDate || log.normalizedDate > endDate) return false;
        // Exclude इतरकार्यम् and दायित्वम्
        const gana = log['गणः (Class/Gana)'] || '';
        const subject = log['विषयः (Subject)'] || '';
        if (gana === 'इतरकार्यम्' || gana === 'दायित्वम्' || subject === 'इतरकार्यम्' || subject === 'दायित्वम्') return false;
        return true;
    });
    
    // Compute KPIs
    const workingDays = new Set(pakshaLogs.map(l => l.normalizedDate)).size;
    const completedClasses = pakshaLogs.filter(l => {
        const att = (l['उपस्थिताः (Present)'] || '').toLowerCase();
        const desc = (l['विवरणम् (Lesson Description)'] || '').toLowerCase();
        return att && !desc.includes('रद्द') && !desc.includes('cancelled') && att !== '0';
    }).length;
    const cancelledClasses = pakshaLogs.filter(l => {
        const desc = (l['विवरणम् (Lesson Description)'] || '').toLowerCase();
        return desc.includes('रद्द') || desc.includes('cancelled');
    }).length;
    const completionPct = (completedClasses / (completedClasses + cancelledClasses || 1)) * 100;
    
    // Render KPI Cards
    const kpiContainer = document.getElementById('pakshaKpiContainer');
    if (kpiContainer) {
        kpiContainer.innerHTML = `
            <div class="summary-card" style="border-top-color: var(--primary-brand);">
                <h4 style="margin: 0 0 8px 0; color: var(--text-muted); font-size: 0.8rem; text-transform: uppercase; letter-spacing: 0.5px;">कार्यदिनानि (Working Days)</h4>
                <p class="val" style="font-size: 2rem; font-weight: 700; color: var(--primary-brand); font-family: 'Playfair Display', serif; margin: 0;">${workingDays}</p>
            </div>
            <div class="summary-card" style="border-top-color: var(--success-green);">
                <h4 style="margin: 0 0 8px 0; color: var(--text-muted); font-size: 0.8rem; text-transform: uppercase; letter-spacing: 0.5px;">सम्पन्नाः पाठाः (Completed)</h4>
                <p class="val" style="font-size: 2rem; font-weight: 700; color: var(--success-green); font-family: 'Playfair Display', serif; margin: 0;">${completedClasses}</p>
            </div>
            <div class="summary-card" style="border-top-color: #D32F2F;">
                <h4 style="margin: 0 0 8px 0; color: var(--text-muted); font-size: 0.8rem; text-transform: uppercase; letter-spacing: 0.5px;">न जाताः पाठाः (Cancelled)</h4>
                <p class="val" style="font-size: 2rem; font-weight: 700; color: #D32F2F; font-family: 'Playfair Display', serif; margin: 0;">${cancelledClasses}</p>
            </div>
            <div class="summary-card" style="border-top-color: var(--secondary-accent);">
                <h4 style="margin: 0 0 8px 0; color: var(--text-muted); font-size: 0.8rem; text-transform: uppercase; letter-spacing: 0.5px;">समग्र-प्रतिशतम् (Completion %)</h4>
                <p class="val" style="font-size: 2rem; font-weight: 700; color: var(--secondary-accent); font-family: 'Playfair Display', serif; margin: 0;">${completionPct.toFixed(1)}%</p>
            </div>
        `;
    }
    
    // Acharya-wise Table
    const acharyaMap = {};
    pakshaLogs.forEach(log => {
        const ach = log['आचार्यः (Acharya)'] || '—';
        const subject = log['विषयः (Subject)'] || '—';
        const att = (log['उपस्थिताः (Present)'] || '').toLowerCase();
        const desc = (log['विवरणम् (Lesson Description)'] || '').toLowerCase();
        
        if (!acharyaMap[ach]) {
            acharyaMap[ach] = { total: 0, completed: 0, cancelled: 0 };
        }
        acharyaMap[ach].total++;
        if (att && !desc.includes('रद्द') && !desc.includes('cancelled') && att !== '0') {
            acharyaMap[ach].completed++;
        } else if (desc.includes('रद्द') || desc.includes('cancelled')) {
            acharyaMap[ach].cancelled++;
        }
    });
    
    const acharyaTableContainer = document.getElementById('pakshaAcharyaTableContainer');
    if (acharyaTableContainer) {
        let achHtml = `
            <table class="report-table" style="width: 100%; min-width: 600px;">
                <thead>
                    <tr style="background: var(--bg-secondary); border-bottom: 2px solid var(--border-light);">
                        <th style="padding: 12px 16px; text-align: left; font-weight: 600; color: var(--primary-brand);">आचार्यः</th>
                        <th style="padding: 12px 16px; text-align: center; font-weight: 600; color: var(--primary-brand);">कुल-पाठाः</th>
                        <th style="padding: 12px 16px; text-align: center; font-weight: 600; color: var(--success-green);">सम्पन्नम् (✓)</th>
                        <th style="padding: 12px 16px; text-align: center; font-weight: 600; color: #D32F2F;">न जातः (✗)</th>
                        <th style="padding: 12px 16px; text-align: center; font-weight: 600; color: var(--primary-brand);">पूर्णता %</th>
                    </tr>
                </thead>
                <tbody>
        `;
        
        Object.entries(acharyaMap).sort((a, b) => b[1].total - a[1].total).forEach(([ach, data]) => {
            const pct = data.total > 0 ? ((data.completed / data.total) * 100).toFixed(1) : 0;
            achHtml += `
                <tr style="border-bottom: 1px solid var(--border-light);">
                    <td style="padding: 12px 16px; font-weight: 600; color: var(--text-dark); font-family: 'Playfair Display', serif;">${ach}</td>
                    <td style="padding: 12px 16px; text-align: center; color: var(--text-dark);">${data.total}</td>
                    <td style="padding: 12px 16px; text-align: center; color: var(--success-green); font-weight: 600;">${data.completed}</td>
                    <td style="padding: 12px 16px; text-align: center; color: #D32F2F; font-weight: 600;">${data.cancelled}</td>
                    <td style="padding: 12px 16px; text-align: center; color: var(--primary-brand); font-weight: 600;">${pct}%</td>
                </tr>
            `;
        });
        
        achHtml += `</tbody></table>`;
        acharyaTableContainer.innerHTML = achHtml;
    }
    
    // Gana-wise Table
    const ganaMap = {};
    pakshaLogs.forEach(log => {
        const gana = (log['गणः (Class/Gana)'] || '—').split(' + ')[0]; // Take first gana if combined
        const subject = log['विषयः (Subject)'] || '—';
        const att = (log['उपस्थिताः (Present)'] || '').toLowerCase();
        const desc = (log['विवरणम् (Lesson Description)'] || '').toLowerCase();
        
        if (!ganaMap[gana]) {
            ganaMap[gana] = { completed: 0, cancelled: 0, attendanceSum: 0, attendanceCount: 0 };
        }
        
        if (desc.includes('रद्द') || desc.includes('cancelled')) {
            ganaMap[gana].cancelled++;
        } else {
            ganaMap[gana].completed++;
        }
        
        // Calculate attendance for this log
        if (att && att !== '0') {
            const presentList = att.split(',').map(s => s.trim()).filter(Boolean);
            const expectedStudents = getExpectedStudents(gana, subject, 'Unknown', log['आचार्यः (Acharya)'] || '');
            if (expectedStudents.length > 0) {
                let presentCount = 0;
                expectedStudents.forEach(s => {
                    if (presentList.includes(s.name.toLowerCase())) presentCount++;
                });
                ganaMap[gana].attendanceSum += (presentCount / expectedStudents.length) * 100;
                ganaMap[gana].attendanceCount++;
            }
        }
    });
    
    const ganaTableContainer = document.getElementById('pakshaGanaTableContainer');
    if (ganaTableContainer) {
        let ganaHtml = `
            <table class="report-table" style="width: 100%; min-width: 500px;">
                <thead>
                    <tr style="background: var(--bg-secondary); border-bottom: 2px solid var(--border-light);">
                        <th style="padding: 12px 16px; text-align: left; font-weight: 600; color: var(--primary-brand);">गणः</th>
                        <th style="padding: 12px 16px; text-align: center; font-weight: 600; color: var(--success-green);">सम्पन्नाः पाठाः</th>
                        <th style="padding: 12px 16px; text-align: center; font-weight: 600; color: #D32F2F;">न जाताः पाठाः</th>
                        <th style="padding: 12px 16px; text-align: center; font-weight: 600; color: var(--primary-brand);">औसत-उपस्थितिः</th>
                    </tr>
                </thead>
                <tbody>
        `;
        
        const ganaOrder = ['तपः', 'तेजः', 'ओजः', 'वर्चः', 'प्रेयः', 'श्रेयः', 'भ्राजः', 'यशः'];
        ganaOrder.forEach(gana => {
            const data = ganaMap[gana];
            if (!data) return;
            const avgAtt = data.attendanceCount > 0 ? (data.attendanceSum / data.attendanceCount).toFixed(1) : 'N/A';
            ganaHtml += `
                <tr style="border-bottom: 1px solid var(--border-light);">
                    <td style="padding: 12px 16px; font-weight: 600; color: var(--text-dark); font-family: 'Playfair Display', serif;">${gana}</td>
                    <td style="padding: 12px 16px; text-align: center; color: var(--success-green); font-weight: 600;">${data.completed}</td>
                    <td style="padding: 12px 16px; text-align: center; color: #D32F2F; font-weight: 600;">${data.cancelled}</td>
                    <td style="padding: 12px 16px; text-align: center; color: var(--primary-brand); font-weight: 600;">${avgAtt}%</td>
                </tr>
            `;
        });
        
        ganaHtml += `</tbody></table>`;
        ganaTableContainer.innerHTML = ganaHtml;
    }
}

function exportPakshaCSV() {
    const pakshaSelect = document.getElementById('reportPakshaSelect');
    if (!pakshaSelect) return;
    
    const pakshaId = pakshaSelect.value;
    const paksha = PAKSHA_RANGES.find(p => p.id === pakshaId);
    if (!paksha) return;
    
    const startDate = paksha.startDate;
    const endDate = paksha.endDate;
    
    const pakshaLogs = fetchedLogs.filter(log => {
        if (!log.normalizedDate) return false;
        if (log.normalizedDate < startDate || log.normalizedDate > endDate) return false;
        const gana = log['गणः (Class/Gana)'] || '';
        const subject = log['विषयः (Subject)'] || '';
        if (gana === 'इतरकार्यम्' || gana === 'दायित्वम्' || subject === 'इतरकार्यम्' || subject === 'दायित्वम्') return false;
        return true;
    });
    
    // Build CSV content with UTF-8 BOM for Sanskrit support in Excel
    let csvContent = '\uFEFF'; // UTF-8 BOM
    
    // Acharya-wise section
    csvContent += 'आचार्य-वार पाक्षिक सारांश (Acharya-wise Paksha Summary)\n';
    csvContent += 'पक्षः (Paksha),' + paksha.label + '\n';
    csvContent += 'आरम्भ-दिनाङ्कः,' + startDate + '\n';
    csvContent += 'अन्तिम-दिनाङ्कः,' + endDate + '\n\n';
    csvContent += 'आचार्यः,कुल-पाठाः,सम्पन्नम् (✓),न जातः (✗),पूर्णता %\n';
    
    const acharyaMap = {};
    pakshaLogs.forEach(log => {
        const ach = log['आचार्यः (Acharya)'] || '—';
        const att = (log['उपस्थिताः (Present)'] || '').toLowerCase();
        const desc = (log['विवरणम् (Lesson Description)'] || '').toLowerCase();
        
        if (!acharyaMap[ach]) {
            acharyaMap[ach] = { total: 0, completed: 0, cancelled: 0 };
        }
        acharyaMap[ach].total++;
        if (att && !desc.includes('रद्द') && !desc.includes('cancelled') && att !== '0') {
            acharyaMap[ach].completed++;
        } else if (desc.includes('रद्द') || desc.includes('cancelled')) {
            acharyaMap[ach].cancelled++;
        }
    });
    
    Object.entries(acharyaMap).sort((a, b) => b[1].total - a[1].total).forEach(([ach, data]) => {
        const pct = data.total > 0 ? ((data.completed / data.total) * 100).toFixed(1) : 0;
        csvContent += `${ach},${data.total},${data.completed},${data.cancelled},${pct}%\n`;
    });
    
    csvContent += '\n\nगण-वार पाक्षिक सारांश (Gana-wise Paksha Summary)\n';
    csvContent += 'गणः,सम्पन्नाः पाठाः,न जाताः पाठाः,औसत-उपस्थितिः\n';
    
    const ganaMap = {};
    pakshaLogs.forEach(log => {
        const gana = (log['गणः (Class/Gana)'] || '—').split(' + ')[0];
        const subject = log['विषयः (Subject)'] || '—';
        const att = (log['उपस्थिताः (Present)'] || '').toLowerCase();
        const desc = (log['विवरणम् (Lesson Description)'] || '').toLowerCase();
        
        if (!ganaMap[gana]) {
            ganaMap[gana] = { completed: 0, cancelled: 0, attendanceSum: 0, attendanceCount: 0 };
        }
        
        if (desc.includes('रद्द') || desc.includes('cancelled')) {
            ganaMap[gana].cancelled++;
        } else {
            ganaMap[gana].completed++;
        }
        
        if (att && att !== '0') {
            const presentList = att.split(',').map(s => s.trim()).filter(Boolean);
            const expectedStudents = getExpectedStudents(gana, subject, 'Unknown', log['आचार्यः (Acharya)'] || '');
            if (expectedStudents.length > 0) {
                let presentCount = 0;
                expectedStudents.forEach(s => {
                    if (presentList.includes(s.name.toLowerCase())) presentCount++;
                });
                ganaMap[gana].attendanceSum += (presentCount / expectedStudents.length) * 100;
                ganaMap[gana].attendanceCount++;
            }
        }
    });
    
    const ganaOrder = ['तपः', 'तेजः', 'ओजः', 'वर्चः', 'प्रेयः', 'श्रेयः', 'भ्राजः', 'यशः'];
    ganaOrder.forEach(gana => {
        const data = ganaMap[gana];
        if (!data) return;
        const avgAtt = data.attendanceCount > 0 ? (data.attendanceSum / data.attendanceCount).toFixed(1) : 'N/A';
        csvContent += `${gana},${data.completed},${data.cancelled},${avgAtt}%\n`;
    });
    
    // Download
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Paksha_Report_${pakshaId}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('CSV निर्यातितम् (CSV exported)', 'success');
}

function exportPakshaPDF() {
    const pakshaSelect = document.getElementById('reportPakshaSelect');
    if (!pakshaSelect) return;
    
    const pakshaId = pakshaSelect.value;
    const paksha = PAKSHA_RANGES.find(p => p.id === pakshaId);
    if (!paksha) return;
    
    const startDate = paksha.startDate;
    const endDate = paksha.endDate;
    
    const pakshaLogs = fetchedLogs.filter(log => {
        if (!log.normalizedDate) return false;
        if (log.normalizedDate < startDate || log.normalizedDate > endDate) return false;
        const gana = log['गणः (Class/Gana)'] || '';
        const subject = log['विषयः (Subject)'] || '';
        if (gana === 'इतरकार्यम्' || gana === 'दायित्वम्' || subject === 'इतरकार्यम्' || subject === 'दायित्वम्') return false;
        return true;
    });
    
    // Generate print-ready HTML
    const printWindow = window.open('', '_blank');
    const todayStr = getSanskritDayAndDate(new Date().toISOString().split('T')[0]);
    
    printWindow.document.write(`
        <html>
        <head>
            <title>पाक्षिक-प्रतिवेदनम् - ${paksha.label}</title>
            <link href="https://fonts.googleapis.com/css2?family=Laila:wght@400;600;700&family=Playfair+Display:ital,wght@0,400;0,500;0,600;1,400;1,500;1,600&family=Tiro+Devanagari+Sanskrit:ital@0;1&display=swap" rel="stylesheet">
            <style>
                body { font-family: 'Laila', 'Tiro Devanagari Sanskrit', sans-serif; background: white; color: #1A1A2E; padding: 40px; margin: 0; }
                .header { text-align: center; margin-bottom: 30px; padding-bottom: 20px; border-bottom: 2px solid #8B261D; }
                .header img { height: 80px; margin-bottom: 10px; }
                .header h1 { color: #8B261D; font-family: 'Playfair Display', serif; margin: 0; font-size: 28px; }
                .header h2 { color: #D95D16; font-family: 'Playfair Display', serif; margin: 10px 0 0; font-size: 20px; }
                .meta { display: flex; justify-content: center; gap: 30px; margin-top: 15px; font-size: 14px; color: #4B5563; }
                .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 15px; margin: 30px 0; }
                .kpi-card { background: #FAFAFA; border: 1px solid #EFEFEF; border-radius: 12px; padding: 20px; text-align: center; }
                .kpi-card h4 { color: #6B7280; font-size: 12px; text-transform: uppercase; letter-spacing: 0.5px; margin: 0 0 10px; font-family: 'Laila', sans-serif; }
                .kpi-card .val { font-family: 'Playfair Display', serif; font-size: 28px; font-weight: 700; margin: 0; }
                .kpi-card:nth-child(1) .val { color: #8B261D; }
                .kpi-card:nth-child(2) .val { color: #2E7D32; }
                .kpi-card:nth-child(3) .val { color: #D32F2F; }
                .kpi-card:nth-child(4) .val { color: #D95D16; }
                table { width: 100%; border-collapse: collapse; margin-top: 30px; font-size: 13px; }
                th, td { padding: 10px 12px; text-align: center; border: 1px solid #E5E7EB; }
                th { background: #F3F4F6; color: #8B261D; font-weight: 600; font-family: 'Laila', sans-serif; }
                td { color: #2D2D3A; }
                tr:nth-child(even) { background: #FAFAFA; }
                .section-title { color: #8B261D; font-family: 'Playfair Display', serif; font-size: 20px; margin: 40px 0 15px; border-bottom: 2px solid #2E7D32; padding-bottom: 8px; }
                .footer { margin-top: 50px; text-align: center; font-size: 12px; color: #9CA3AF; border-top: 1px solid #E5E7EB; padding-top: 20px; }
                @media print { body { padding: 20px; } .no-print { display: none; } }
            </style>
        </head>
        <body>
            <div class="header">
                <img src="logo.png" alt="Logo" onerror="this.style.display='none'">
                <h1>वेदविज्ञानगुरुकुलम्</h1>
                <h2>पाक्षिक-प्रतिवेदनम् (Paksha Report)</h2>
                <div class="meta">
                    <span>पक्षः: ${paksha.label}</span>
                    <span>आरम्भ: ${startDate} | अन्तिम: ${endDate}</span>
                    <span>निर्मितः: ${todayStr}</span>
                </div>
            </div>
            
            <div class="kpi-grid">
                <div class="kpi-card">
                    <h4>कार्यदिनानि (Working Days)</h4>
                    <div class="val">${new Set(pakshaLogs.map(l => l.normalizedDate)).size}</div>
                </div>
                <div class="kpi-card">
                    <h4>सम्पन्नाः पाठाः (Completed)</h4>
                    <div class="val">${pakshaLogs.filter(l => {
                        const att = (l['उपस्थिताः (Present)'] || '').toLowerCase();
                        const desc = (l['विवरणम् (Lesson Description)'] || '').toLowerCase();
                        return att && !desc.includes('रद्द') && !desc.includes('cancelled') && att !== '0';
                    }).length}</div>
                </div>
                <div class="kpi-card">
                    <h4>न जाताः पाठाः (Cancelled)</h4>
                    <div class="val">${pakshaLogs.filter(l => {
                        const desc = (l['विवरणम् (Lesson Description)'] || '').toLowerCase();
                        return desc.includes('रद्द') || desc.includes('cancelled');
                    }).length}</div>
                </div>
                <div class="kpi-card">
                    <h4>समग्र-प्रतिशतम् (Completion %)</h4>
                    <div class="val">${(
                        (pakshaLogs.filter(l => {
                            const att = (l['उपस्थिताः (Present)'] || '').toLowerCase();
                            const desc = (l['विवरणम् (Lesson Description)'] || '').toLowerCase();
                            return att && !desc.includes('रद्द') && !desc.includes('cancelled') && att !== '0';
                        }).length) / 
                        (pakshaLogs.filter(l => {
                            const att = (l['उपस्थिताः (Present)'] || '').toLowerCase();
                            const desc = (l['विवरणम् (Lesson Description)'] || '').toLowerCase();
                            return (att && !desc.includes('रद्द') && !desc.includes('cancelled') && att !== '0') || 
                                   (desc.includes('रद्द') || desc.includes('cancelled'));
                        }).length || 1) * 100
                    ).toFixed(1)}%</div>
                </div>
            </div>
            
            <h3 class="section-title">आचार्य-वार पाक्षिक सारांश</h3>
            <table>
                <thead>
                    <tr>
                        <th>आचार्यः</th>
                        <th>कुल-पाठाः</th>
                        <th>सम्पन्नम् (✓)</th>
                        <th>न जातः (✗)</th>
                        <th>पूर्णता %</th>
                    </tr>
                </thead>
                <tbody>
                    ${(() => {
                        const acharyaMap = {};
                        pakshaLogs.forEach(log => {
                            const ach = log['आचार्यः (Acharya)'] || '—';
                            const att = (log['उपस्थिताः (Present)'] || '').toLowerCase();
                            const desc = (log['विवरणम् (Lesson Description)'] || '').toLowerCase();
                            if (!acharyaMap[ach]) acharyaMap[ach] = { total: 0, completed: 0, cancelled: 0 };
                            acharyaMap[ach].total++;
                            if (att && !desc.includes('रद्द') && !desc.includes('cancelled') && att !== '0') acharyaMap[ach].completed++;
                            else if (desc.includes('रद्द') || desc.includes('cancelled')) acharyaMap[ach].cancelled++;
                        });
                        return Object.entries(acharyaMap).sort((a, b) => b[1].total - a[1].total).map(([ach, data]) => {
                            const pct = data.total > 0 ? ((data.completed / data.total) * 100).toFixed(1) : 0;
                            return `<tr><td style="text-align:left;font-weight:600;">${ach}</td><td>${data.total}</td><td style="color:#2E7D32;">${data.completed}</td><td style="color:#D32F2F;">${data.cancelled}</td><td style="color:#8B261D;font-weight:600;">${pct}%</td></tr>`;
                        }).join('');
                    })()}
                </tbody>
            </table>
            
            <h3 class="section-title">गण-वार पाक्षिक सारांश</h3>
            <table>
                <thead>
                    <tr>
                        <th>गणः</th>
                        <th>सम्पन्नाः पाठाः</th>
                        <th>न जाताः पाठाः</th>
                        <th>औसत-उपस्थितिः</th>
                    </tr>
                </thead>
                <tbody>
                    ${(() => {
                        const ganaMap = {};
                        pakshaLogs.forEach(log => {
                            const gana = (log['गणः (Class/Gana)'] || '—').split(' + ')[0];
                            const subject = log['विषयः (Subject)'] || '—';
                            const att = (log['उपस्थिताः (Present)'] || '').toLowerCase();
                            const desc = (log['विवरणम् (Lesson Description)'] || '').toLowerCase();
                            if (!ganaMap[gana]) ganaMap[gana] = { completed: 0, cancelled: 0, attendanceSum: 0, attendanceCount: 0 };
                            if (desc.includes('रद्द') || desc.includes('cancelled')) ganaMap[gana].cancelled++;
                            else ganaMap[gana].completed++;
                            if (att && att !== '0') {
                                const presentList = att.split(',').map(s => s.trim()).filter(Boolean);
                                const expectedStudents = getExpectedStudents(gana, subject, 'Unknown', log['आचार्यः (Acharya)'] || '');
                                if (expectedStudents.length > 0) {
                                    let presentCount = 0;
                                    expectedStudents.forEach(s => { if (presentList.includes(s.name.toLowerCase())) presentCount++; });
                                    ganaMap[gana].attendanceSum += (presentCount / expectedStudents.length) * 100;
                                    ganaMap[gana].attendanceCount++;
                                }
                            }
                        });
                        const ganaOrder = ['तपः', 'तेजः', 'ओजः', 'वर्चः', 'प्रेयः', 'श्रेयः', 'भ्राजः', 'यशः'];
                        return ganaOrder.map(gana => {
                            const data = ganaMap[gana];
                            if (!data) return '';
                            const avgAtt = data.attendanceCount > 0 ? (data.attendanceSum / data.attendanceCount).toFixed(1) : 'N/A';
                            return `<tr><td style="text-align:left;font-weight:600;">${gana}</td><td style="color:#2E7D32;">${data.completed}</td><td style="color:#D32F2F;">${data.cancelled}</td><td style="color:#8B261D;font-weight:600;">${avgAtt}%</td></tr>`;
                        }).join('');
                    })()}
                </tbody>
            </table>
            
            <div class="footer">
                वेदविज्ञानगुरुकुलम् — पाक्षिक-प्रतिवेदनम् | Generated on ${todayStr}
            </div>
        </body>
        </html>
    `);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => printWindow.print(), 500);
}

function openAdminLogEntry() {
    showSection('entryFormSection');
    switchEntryTab('classes');
    document.getElementById('loggedInAcharya').innerText = "प्रबन्धकः (Admin Entry)";
    const dateInput = document.getElementById('dateInput');
    dateInput.removeAttribute('readonly');
    dateInput.value = selectedLogDate;
    populateAdminClassDropdown(selectedLogDate);
    document.getElementById('attendanceSection').style.display = "none";
    const msgContainer = document.getElementById('acharyaMessageContainer'); if(msgContainer) msgContainer.innerHTML = "";
    const avBanner = document.getElementById('avalokanamAlertBanner'); if(avBanner) avBanner.style.display = "none";
}

function openAdminModal() {
    if (isAdmin) {
        showSection('adminPanelView');
        resetAdvancedFilters(); populateCMSDropdowns(); updateAdminAvalokanamUI();
    } else {
        showLoginGateway();
        switchLoginTab('login');
        updateRolePillSelection('.login-tab-panel:not([hidden]) .role-pills', 'admin');
    }
}

function closeModals() {
    ['adminModal','loginModal','avalokanamModal'].forEach(id => {
        const el = document.getElementById(id);
        if(el) el.style.display = 'none';
    });
    ['adminPin','acharyaPin','acharyaSelect'].forEach(id => {
        const el = document.getElementById(id);
        if(el) el.value = '';
    });
}

function verifyAdmin() {
    const pin = document.getElementById('loginPin').value;
    const username = document.getElementById('loginUsername').value.trim().toLowerCase();
    const adminPass = settingsData['AdminPassword'] || '9999';
    if (username === 'admin' && pin === String(adminPass).trim()) {
        isAdmin = true;
        currentLoggedIn = "Admin";
        saveSession({ name: "Admin", role: 'admin', timestamp: Date.now() });
        closeModals();
        hideLoginGateway();
        initializeApp();
    } else {
        alert("असमीचीनः प्रशासक-यूजरनाम/पासवर्ड!");
    }
}

function getVocative(name) {
    if (name === "विष्णुः") return "विष्णो";
    if (name === "सुब्रह्मण्य. आ.") return name;
    return name.replace(/ः$/, '');
}

function verifyAcharya() {
    const name = document.getElementById('acharyaSelect').value;
    const pin = document.getElementById('acharyaPin').value;
    if(!name) return alert("कृपया आचार्यं चिनोतु!");
    if(acharyaPasswords[name] === pin) {
        closeModals();
        isAdmin = false;
        currentLoggedIn = name;
        saveSession({ name: name, role: 'acharya', timestamp: Date.now() });
        hideLoginGateway();
        initializeApp();
    } else {
        alert("असमीचीनः कूटशब्दः!");
    }
}

function logout() {
    currentLoggedIn = "";
    isAdmin = false;
    clearSession();
    document.getElementById('descriptionInput').value = "";
    document.getElementById('attendanceSection').style.display="none";
    const mbox = document.getElementById('acharyaMessageContainer');
    if(mbox) mbox.innerHTML="";
    closeModals();
    showLoginGateway();
}

// ----------------------------------------------------
// 📊 पाठोल्लेख-प्रदर्शिनी (SLOT-WISE MATRIX BOARD)
// ----------------------------------------------------

// Helper: determine pradarshini cell state from a log entry
function getPradarshiniCellState(log) {
    if (!log) return { state: 'pending', label: '○', cssClass: 'cell-pending', iconTitle: 'शेषः (Pending)', desc: '', att: '' };
    const desc = log['विवरणम् (Lesson Description)'] || '';
    const att = log['उपस्थिताः (Present)'] || '';
    const isPersonal = desc.includes('[अपाठ्यम् - वैयक्तिकम्]') || (desc.includes('[अपाठ्यम्]') && !desc.includes('सांस्थिकम्'));
    const isInstitutional = desc.includes('[अपाठ्यम् - सांस्थिकम्]');
    if (isInstitutional) {
        return { state: 'institutional', label: '◆', cssClass: 'cell-institutional', iconTitle: 'सांस्थिकम् (Institutional Leave)', desc: desc, att: att };
    }
    if (isPersonal) {
        return { state: 'personal', label: '✗', cssClass: 'cell-personal', iconTitle: 'वैयक्तिकम् (Personal Leave)', desc: desc, att: att };
    }
    return { state: 'logged', label: '✓', cssClass: 'cell-logged', iconTitle: 'पाठः कृतः (Taught)', desc: desc, att: att };
}

// ----------------------------------------------------
// 🔴 LIVE CLASSES DETECTION & HIGHLIGHTING
// ----------------------------------------------------

// Parse a time string like "06:30–07:55" or "06:30-07:55" into {start, end} minutes
function parseTimeRange(timeStr) {
    if (!timeStr) return null;
    const t = String(timeStr).trim();
    // Only match strict HH:MM–HH:MM or HH:MM-HH:MM patterns; ignores यथेष्टम् etc.
    if (!/^\d{1,2}:\d{2}\s*[–-]\s*\d{1,2}:\d{2}$/.test(t)) return null;
    const parts = t.split(/[–-]/).map(s => s.trim());
    if (parts.length !== 2) return null;
    const toMinutes = (t) => {
        const m = String(t).match(/^(\d{1,2}):(\d{2})$/);
        if (!m) return null;
        let hour = parseInt(m[1], 10);
        const minute = parseInt(m[2], 10);
        // Treat 1–5 o'clock without AM/PM as PM (afternoon slots like 01:30–02:25)
        if (hour >= 1 && hour <= 5) hour += 12;
        return hour * 60 + minute;
    };
    const start = toMinutes(parts[0]);
    const end = toMinutes(parts[1]);
    if (start === null || end === null) return null;
    return { start, end };
}

// Get current time in IST (UTC+5:30) as minutes since midnight
function getCurrentISTMinutes() {
    const now = new Date();
    const utcMinutes = now.getUTCHours() * 60 + now.getUTCMinutes();
    return utcMinutes + 5 * 60 + 30;
}

// Return array of currently ongoing classes from timetableData
function getCurrentLiveClasses() {
    const nowMin = getCurrentISTMinutes();
    const live = [];
    for (const [acharya, classes] of Object.entries(timetableData || {})) {
        (classes || []).forEach(c => {
            const range = parseTimeRange(c.time);
            if (!range) return;
            const inRange = (range.start <= range.end)
                ? (nowMin >= range.start && nowMin < range.end)
                : (nowMin >= range.start || nowMin < range.end);
            if (inRange) {
                live.push({
                    gana: c.gana || '',
                    subject: c.subject || '',
                    acharya: acharya,
                    time: c.time || '',
                    vibhaga: c.vibhaga || '',
                    sthana: c.sthana || c.location || ''
                });
            }
        });
    }
    return live;
}

// Highlight live class cells in the Pradarshini board
function highlightLiveClasses() {
    const live = getCurrentLiveClasses();
    const liveKeys = new Set(live.map(c => makeKey(c.acharya, c.gana, c.subject)));
    const container = document.getElementById('pradarshiniBoardContainer');
    if (!container) return;
    container.querySelectorAll('td').forEach(cell => {
        const chip = cell.querySelector('.slot-chip');
        if (!chip) return;
        const subjEl = chip.querySelector('.slot-subject');
        const ganaEl = chip.querySelector('.slot-gana');
        if (!subjEl || !ganaEl) return;
        const subject = subjEl.textContent.trim();
        const gana = ganaEl.textContent.replace(/^·\s*/, '').trim();
        const ach = cell.getAttribute('data-ach') || '';
        if (liveKeys.has(makeKey(ach, gana, subject))) {
            cell.classList.add('live-class-active');
            if (!cell.querySelector('.live-badge')) {
                const badge = document.createElement('span');
                badge.className = 'live-badge';
                badge.textContent = '🔴 LIVE';
                chip.appendChild(badge);
            }
        } else {
            cell.classList.remove('live-class-active');
            const badge = cell.querySelector('.live-badge');
            if (badge) badge.remove();
        }
    });
}

// Open Live Classes modal
function openLiveClassesModal() {
    const modal = document.getElementById('liveClassesModal');
    const timeEl = document.getElementById('liveCurrentTime');
    const listEl = document.getElementById('liveClassesList');
    const emptyEl = document.getElementById('liveEmptyState');
    const nextSlotEl = document.getElementById('liveNextSlot');
    if (!modal) return;
    const now = new Date();
    const istMin = getCurrentISTMinutes();
    const istTotal = ((istMin % 1440) + 1440) % 1440;
    const istHours = Math.floor(istTotal / 60);
    const istMins = istTotal % 60;
    if (timeEl) timeEl.textContent = `${String(istHours).padStart(2, '0')}:${String(istMins).padStart(2, '0')} IST`;
    const live = getCurrentLiveClasses();
    listEl.innerHTML = '';
    if (live.length === 0) {
        if (emptyEl) emptyEl.style.display = 'block';
        let next = null;
        for (const [acharya, classes] of Object.entries(timetableData || {})) {
            (classes || []).forEach(c => {
                const range = parseTimeRange(c.time);
                if (!range) return;
                const diff = (range.start - istMin + 1440) % 1440;
                if (diff > 0 && (!next || diff < next.diff)) {
                    next = { diff, acharya, ...c };
                }
            });
        }
        if (nextSlotEl && next) {
            const h = Math.floor(next.diff / 60), m = next.diff % 60;
            nextSlotEl.textContent = `आगामी पाठः — ${escapeHtml(next.subject)} (${escapeHtml(next.gana)}) • ${escapeHtml(next.acharya)} (${next.diff} निमेषानन्तरम्)`;
        } else if (nextSlotEl) {
            nextSlotEl.textContent = '';
        }
    } else {
        if (emptyEl) emptyEl.style.display = 'none';
        live.forEach(c => {
            const card = document.createElement('div');
            card.style.background = '#FFFFFF';
            card.style.border = '1px solid var(--border-light)';
            card.style.borderLeft = '4px solid #B71C1C';
            card.style.borderRadius = 'var(--radius-md)';
            card.style.padding = '12px 14px';
            card.style.boxShadow = 'var(--shadow-soft)';
            let sthanaHtml = '';
            if (c.sthana) sthanaHtml = `<div style="margin-top:6px; display:flex; align-items:center; gap:6px; font-size:0.82rem; color:var(--text-dark);"><span>📍</span><span style="font-weight:600;">Sthana:</span> <span style="font-weight:500;">${escapeHtml(c.sthana)}</span></div>`;
            card.innerHTML = `
                <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; margin-bottom:6px;">
                    <div style="font-weight:700; color:#B71C1C; font-size:0.9rem;">🔴 LIVE</div>
                    <div style="font-size:0.78rem; color:var(--text-muted); white-space:nowrap;">${escapeHtml(c.time)}</div>
                </div>
                <div style="margin-bottom:4px;"><span style="color:var(--secondary-accent); font-weight:600; font-size:0.78rem; text-transform:uppercase; letter-spacing:0.05em;">गणः</span> <div style="font-weight:600; color:var(--text-dark);">${escapeHtml(c.gana)}</div></div>
                <div style="margin-bottom:4px;"><span style="color:var(--secondary-accent); font-weight:600; font-size:0.78rem; text-transform:uppercase; letter-spacing:0.05em;">विषयः</span> <div style="font-weight:600; color:var(--text-dark);">${escapeHtml(c.subject)}</div></div>
                <div style="margin-bottom:4px;"><span style="color:var(--secondary-accent); font-weight:600; font-size:0.78rem; text-transform:uppercase; letter-spacing:0.05em;">आचार्यः</span> <div style="font-weight:600; color:var(--text-dark);">${escapeHtml(c.acharya)}</div></div>
                ${sthanaHtml}
            `;
            listEl.appendChild(card);
        });
    }
    modal.style.display = 'flex';
}

// Close Live Classes modal
function closeLiveClassesModal() {
    const modal = document.getElementById('liveClassesModal');
    if (modal) modal.style.display = 'none';
}

// Start live classes auto-refresh (every 60 seconds)
function initLiveClasses() {
    highlightLiveClasses();
    setInterval(() => {
        highlightLiveClasses();
    }, 60000);
}

function generatePradarshiniBoard() {
    const dateStr = selectedPradarshiniDate || new Date().toISOString().split('T')[0];
    const dateInputEl = document.getElementById('pradarshiniDateInput');
    if (dateInputEl) {
        dateInputEl.value = dateStr;
        dateInputEl.setAttribute('max', dateStr);
    }
    const dateDisplayEl = document.getElementById('pradarshiniDateDisplay');
    if (dateDisplayEl) dateDisplayEl.textContent = getSanskritDayAndDate(dateStr);

    // Build log lookup: key = makeKey(acharya, gana, subject) -> log entry
    const logMap = {};
    fetchedLogs.forEach((log, idx) => {
        if (log.normalizedDate === dateStr && log['विषयः (Subject)'] !== "अनध्यायः") {
            const key = makeKey(log['आचार्यः (Acharya)'], log['गणः (Class/Gana)'], log['विषयः (Subject)']);
            logMap[key] = { ...log, _idx: idx };
        }
    });

    // Determine max regular class slots across all acharyas (minimum 4)
    let maxSlots = 4;
    const acharyaRows = [];
    (acharyasData || []).forEach(a => {
        if (!a.Name) return;
        const matchedKey = Object.keys(timetableData || {}).find(k => String(k).trim() === a.Name) || a.Name;
        const entries = timetableData[matchedKey] || [];
        const regularClasses = entries.filter(c => c.gana && c.gana !== 'इतरकार्यम्');
        const dayitvamClasses = entries.filter(c => c.gana && c.gana === 'इतरकार्यम्');
        if (regularClasses.length > maxSlots) maxSlots = regularClasses.length;
        acharyaRows.push({ name: a.Name, regularClasses, dayitvamClasses });
    });

    // Build slot headers: पाठः 1 .. पाठः N, दायित्वम्
    const slotHeaders = [];
    for (let i = 1; i <= maxSlots; i++) slotHeaders.push(`पाठः ${i}`);
    slotHeaders.push('दायित्वम्');

    let html = `<table class="pradarshini-matrix">
        <thead>
            <tr>
                <th>आचार्यः (Acharya)</th>
                ${slotHeaders.map(h => `<th>${h}</th>`).join('')}
            </tr>
        </thead>
        <tbody>`;

    acharyaRows.forEach(row => {
        html += `<tr><td>${escapeHtml(row.name)}</td>`;

        // Regular class slots: पाठः 1 .. पाठः N
        for (let i = 0; i < maxSlots; i++) {
            const cls = row.regularClasses[i];
            if (cls) {
                const key = makeKey(row.name, cls.gana, cls.subject);
                const log = logMap[key];
                const state = getPradarshiniCellState(log);

                let slotChipCss = 'slot-chip';
                if (state.state === 'logged') slotChipCss = 'slot-chip slot-chip-logged';
                else if (state.state === 'personal') slotChipCss = 'slot-chip slot-chip-personal';
                else if (state.state === 'institutional') slotChipCss = 'slot-chip slot-chip-institutional';
                else slotChipCss = 'slot-chip slot-chip-pending';

                const cellHtml = `<div class="${slotChipCss}">${state.label} <span class="slot-subject">${escapeHtml(cls.subject)}</span><span class="slot-gana">· ${escapeHtml(cls.gana)}</span></div>`;

                const dataAttrs = state.state !== 'pending' ? `data-log-idx="${log._idx}" data-ach="${escapeHtml(row.name)}" data-date="${escapeHtml(dateStr)}" data-gana="${escapeHtml(cls.gana)}" data-subj="${escapeHtml(cls.subject)}" data-desc="${escapeHtml(state.desc)}" data-att="${escapeHtml(state.att)}" data-state="${state.state}"` : '';
                html += `<td class="${state.cssClass}" ${dataAttrs} onclick="handlePradarshiniCellClick(this)">${cellHtml}</td>`;
            } else {
                html += `<td class="cell-empty">—</td>`;
            }
        }

        // दायित्वम् column
        const duty = row.dayitvamClasses[0];
        if (duty) {
            const key = makeKey(row.name, duty.gana, duty.subject);
            const log = logMap[key];
            const state = getPradarshiniCellState(log);
            let slotChipCss = 'slot-chip';
            if (state.state === 'logged') slotChipCss = 'slot-chip slot-chip-logged';
            else if (state.state === 'personal') slotChipCss = 'slot-chip slot-chip-personal';
            else if (state.state === 'institutional') slotChipCss = 'slot-chip slot-chip-institutional';
            else slotChipCss = 'slot-chip slot-chip-pending';

            const cellHtml = `<div class="${slotChipCss}">${state.label} <span class="slot-subject">${escapeHtml(duty.subject)}</span><span class="slot-gana">· ${escapeHtml(duty.gana)}</span></div>`;

            const dataAttrs = state.state !== 'pending' ? `data-log-idx="${log._idx}" data-ach="${escapeHtml(row.name)}" data-date="${escapeHtml(dateStr)}" data-gana="${escapeHtml(duty.gana)}" data-subj="${escapeHtml(duty.subject)}" data-desc="${escapeHtml(state.desc)}" data-att="${escapeHtml(state.att)}" data-state="${state.state}"` : '';
            html += `<td class="${state.cssClass}" ${dataAttrs} onclick="handlePradarshiniCellClick(this)">${cellHtml}</td>`;
        } else {
            html += `<td class="cell-empty">—</td>`;
        }

        html += `</tr>`;
    });

    html += `</tbody></table>`;
    document.getElementById('pradarshiniBoardContainer').innerHTML = html;

    // Attach hover listeners for tooltip
    attachPradarshiniHover();

    // Highlight currently live classes
    highlightLiveClasses();
}

function attachPradarshiniHover() {
    const tooltip = document.getElementById('lessonHoverTooltip');
    if (!tooltip) return;
    document.querySelectorAll('#pradarshiniBoardContainer td[data-log-idx]').forEach(cell => {
        cell.addEventListener('mouseenter', (e) => {
            const desc = cell.getAttribute('data-desc') || '';
            const ach = cell.getAttribute('data-ach') || '';
            const subj = cell.getAttribute('data-subj') || '';
            const gana = cell.getAttribute('data-gana') || '';
            const time = cell.getAttribute('data-time') || '';
            const date = cell.getAttribute('data-date') || '';
            const att = cell.getAttribute('data-att') || '';
            tooltip.innerHTML = `
                <strong>${escapeHtml(subj)} · ${escapeHtml(gana)}</strong>
                <div style="font-size:0.78rem; margin-top:6px; color:#444;">${escapeHtml(ach)} · ${escapeHtml(time)} · ${escapeHtml(date)}</div>
                <div style="font-size:0.8rem; margin-top:6px; color:#666;">${escapeHtml(desc).slice(0, 150)}${desc.length > 150 ? '…' : ''}</div>
                <div class="tooltip-hint">क्लिक् कुरुत — पूर्ण विवरणम् एवं उपस्थितिः</div>
            `;
            const x = e.clientX + 12;
            const y = e.clientY + 12;
            tooltip.style.left = `${Math.min(x, window.innerWidth - 300)}px`;
            tooltip.style.top = `${Math.min(y, window.innerHeight - 160)}px`;
            tooltip.style.display = 'block';
        });
        cell.addEventListener('mouseleave', () => {
            tooltip.style.display = 'none';
        });
    });
}

function handlePradarshiniCellClick(cell) {
    const logIdx = cell.getAttribute('data-log-idx');
    if (logIdx === null || logIdx === undefined) return;
    const idx = parseInt(logIdx, 10);
    const log = fetchedLogs[idx];
    if (!log) return;
    showPradarshiniDetailModal(log);
}

function showPradarshiniDetailModal(log) {
    const modal = document.getElementById('lessonDetailModal');
    if (!modal) return;
    const ach = log['आचार्यः (Acharya)'] || '—';
    const date = log.normalizedDate || '—';
    const time = log['समयः (Time)'] || log['Time'] || '—';
    const gana = log['गणः (Class/Gana)'] || '—';
    const subj = log['विषयः (Subject)'] || '—';
    const desc = log['विवरणम् (Lesson Description)'] || '—';
    const att = log['उपस्थिताः (Present)'] || '';

    document.getElementById('lessonDetailModal').querySelector('h3').textContent = 'पाठ-विवरणम् (Lesson Detail)';

    const detailHtml = `
        <button class="modal-close-btn" onclick="closePradarshiniDetailModal()">✕</button>
        <div class="detail-row"><span class="label">आचार्यः (Acharya)</span><span class="value">${escapeHtml(ach)}</span></div>
        <div class="detail-row"><span class="label">दिनाङ्कः (Date)</span><span class="value">${escapeHtml(date)}</span></div>
        <div class="detail-row"><span class="label">समयः (Time)</span><span class="value">${escapeHtml(time)}</span></div>
        <div class="detail-row"><span class="label">गणः (Gana)</span><span class="value">${escapeHtml(gana)}</span></div>
        <div class="detail-row"><span class="label">विषयः (Subject)</span><span class="value">${escapeHtml(subj)}</span></div>
        <div class="detail-row"><span class="label">पाठ-विवरणम् (Description)</span><span class="value detail-full-desc">${escapeHtml(desc)}</span></div>
        <div class="detail-row attendance-row"><span class="label">उपस्थिति-विवरणम् (Attendance)</span><span class="value">${att ? escapeHtml(att) : 'सर्वैः उपस्थिताः (100% Present)'}</span></div>
        <button class="btn-close-modal" onclick="closePradarshiniDetailModal()">पिदधातु (Close)</button>
    `;
    modal.querySelector('.modal-content').innerHTML = detailHtml;
    modal.style.display = 'flex';
}

function closePradarshiniDetailModal() {
    const modal = document.getElementById('lessonDetailModal');
    if (modal) modal.style.display = 'none';
}

function escapeHtml(str) {
    if (str == null) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

// Day navigation
function setPradarshiniDateOffset(days) {
    const d = new Date(selectedPradarshiniDate + 'T00:00:00');
    d.setDate(d.getDate() + days);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    selectedPradarshiniDate = `${yyyy}-${mm}-${dd}`;
    generatePradarshiniBoard();
    updatePradarshiniNextBtn();
}

function setPradarshiniToday() {
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    selectedPradarshiniDate = `${yyyy}-${mm}-${dd}`;
    generatePradarshiniBoard();
    updatePradarshiniNextBtn();
}

function onPradarshiniDateInputChange() {
    const el = document.getElementById('pradarshiniDateInput');
    if (!el || !el.value) return;
    selectedPradarshiniDate = el.value;
    generatePradarshiniBoard();
    updatePradarshiniNextBtn();
}

function updatePradarshiniNextBtn() {
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    const todayStr = `${yyyy}-${mm}-${dd}`;
    const btnNext = document.getElementById('btnPradarshiniNext');
    if (!btnNext) return;
    const isToday = selectedPradarshiniDate === todayStr;
    btnNext.disabled = isToday;
    btnNext.style.opacity = isToday ? '0.5' : '1';
    btnNext.style.cursor = isToday ? 'not-allowed' : 'pointer';
    const dateInput = document.getElementById('pradarshiniDateInput');
    if (dateInput) {
        dateInput.value = selectedPradarshiniDate;
        dateInput.setAttribute('max', todayStr);
    }
    const dateDisplayEl = document.getElementById('pradarshiniDateDisplay');
    if (dateDisplayEl) dateDisplayEl.textContent = getSanskritDayAndDate(selectedPradarshiniDate);
}

// ----------------------------------------------------
// UI ENGINE: SHARED TIMETABLE GRID GENERATOR
// ----------------------------------------------------
function getTimetableData(targetDateStr) {
    const yMap = {}; let yAch = new Set();
    fetchedLogs.forEach(log => {
        if (log.normalizedDate === targetDateStr && log['विषयः (Subject)'] !== "अनध्यायः") {
            if(log['गणः (Class/Gana)'] !== "इतरकार्यम्" && log['गणः (Class/Gana)'] !== "दायित्वम्") {
               const key = makeKey(log['आचार्यः (Acharya)'], log['गणः (Class/Gana)'], log['विषयः (Subject)']);
               yMap[key] = {desc: log['विवरणम् (Lesson Description)'], att: log['उपस्थिताः (Present)']};
            }
            yAch.add(log['आचार्यः (Acharya)']);
        }
    });

    const times = ["06:30–07:55", "08:30–09:25", "11:00–11:55", "01:30–02:25", "02:30–03:25", "03:30–04:25", "06:30–07:25"];
    const ganas = ["तपः", "तेजः", "ओजः", "वर्चः", "प्रेयः", "श्रेयः", "भ्राजः", "यशः"];
    const tableGrid = {}; ganas.forEach(g => tableGrid[g] = {});
    
    for (const [ach, classes] of Object.entries(timetableData)) {
        classes.forEach(cls => {
            if(!cls.gana || cls.gana === "इतरकार्यम्") return; 
            let clsTime = (cls.time || "").replace('-', '–');
            cls.gana.split(' + ').forEach(g => { if(tableGrid[g]) { if(!tableGrid[g][clsTime]) tableGrid[g][clsTime] = []; tableGrid[g][clsTime].push({ach: ach, sub: cls.subject, vib: cls.vibhaga, originalGana: cls.gana, time: cls.time}); } });
        });
    }

    let html = `<div class="table-wrapper gana-table-wrapper">
        <div id="ganaLegendBar" style="display: flex; align-items: center; gap: 16px; font-size: 0.85rem; flex-wrap: wrap; padding: 12px 16px; background: #FFFDF9; border-bottom: 1px solid var(--border-light); margin-bottom: 8px;">
            <div style="display: flex; align-items: center; gap: 6px;"><span style="display:inline-block;width:10px;height:10px;border-radius:2px;background:#F0F7F0;border:1px solid #2E7D32;"></span><strong style="color:#1B5E20;">✓ पाठः कृतः</strong></div>
            <div style="display: flex; align-items: center; gap: 6px;"><span style="display:inline-block;width:10px;height:10px;border-radius:2px;background:#FFEFEF;border:1px solid #B71C1C;"></span><strong style="color:#B71C1C;">✗ वैयक्तिकम्</strong></div>
            <div style="display: flex; align-items: center; gap: 6px;"><span style="display:inline-block;width:10px;height:10px;border-radius:2px;background:#FFF3E0;border:1px solid #E65100;"></span><strong style="color:#E65100;">◆ सांस्थिकम्</strong></div>
            <div style="display: flex; align-items: center; gap: 6px;"><span style="display:inline-block;width:10px;height:10px;border-radius:2px;background:#FFFFFF;border:1px solid var(--border-light);"></span><strong style="color:#6C757D;">○ शेषः</strong></div>
        </div>
        <table class="gana-matrix"><thead><tr><th style="background:#7A1C1C; color:#FFD700;">गणः</th>`;
    times.forEach(t => html += `<th style="background:#7A1C1C; color:#FFFFFF;">${t}</th>`);
    html += `</tr></thead><tbody>`;
    
    ganas.forEach(gana => {
        html += `<tr><th style="background:#FDF8F1; color:#7A1C1C; font-weight:700; border-right:2px solid #7A1C1C;">${gana}</th>`;
        times.forEach(time => {
            const classes = tableGrid[gana][time];
            if(!classes || classes.length === 0) { html += `<td class="gana-cell-empty">—</td>`; }
            else {
                let subBlocks = '';
                classes.forEach((cls, idx) => {
                    const key = makeKey(cls.ach, cls.originalGana, cls.sub);
                    const log = yMap[key];
                    let state = 'pending'; let label = '○';
                    let bg = '#FFFFFF'; let leftBorder = '4px solid #E2E0DC'; let color = '#6C757D';
                    let desc = ''; let att = '';
                    if (log) {
                        desc = log.desc || ''; att = log.att || '';
                        const isPersonal = desc.includes('[अपाठ्यम् - वैयक्तिकम्]') || (desc.includes('[अपाठ्यम्]') && !desc.includes('सांस्थिकम्'));
                        const isInstitutional = desc.includes('[अपाठ्यम् - सांस्थिकम्]');
                        if (isInstitutional) {
                            state = 'institutional'; label = '◆'; bg = '#FFF3E0'; leftBorder = '4px solid #E65100'; color = '#E65100';
                        } else if (isPersonal) {
                            state = 'personal'; label = '✗'; bg = '#FFEFEF'; leftBorder = '4px solid #B71C1C'; color = '#B71C1C';
                        } else {
                            state = 'logged'; label = '✓'; bg = '#F0F7F0'; leftBorder = '4px solid #2E7D32'; color = '#1B5E20';
                        }
                    }
                    const divider = idx > 0 ? `<div class="gana-sub-divider"></div>` : '';
                    const escSub = escapeHtml(cls.sub); const escAch = escapeHtml(cls.ach);
                    const escDesc = escapeQuotes(desc); const escAtt = escapeQuotes(att);
                    subBlocks += `${divider}<div class="gana-sub-block" style="background:${bg}; border-left:${leftBorder}; color:${color};" onclick="showDescModal('${escSub}', '${escDesc}', '${escAtt}')"><div class="gana-cell-line1">${label} <span style="font-weight:700;">${escSub}</span></div><div class="gana-cell-line2">${escAch}</div></div>`;
                });
                html += `<td class="gana-cell">${subBlocks}</td>`;
            }
        }); html += `</tr>`;
    }); html += `</tbody></table></div>`; 
    
    return { html };
}

function updateTodayView() { 
    const todayDataContainer = document.getElementById('todayDataContainer'); 
    if(!todayDataContainer) return; 
    const todayStr = new Date().toISOString().split('T')[0]; 
    let isHolidayOnTarget = fetchedLogs.some(log => log.normalizedDate === todayStr && log['विषयः (Subject)'] === "अनध्यायः") || holidaysData.some(h => h.normalizedDate === todayStr); 
    if(isHolidayOnTarget) { 
        todayDataContainer.innerHTML = "<div class='holiday-banner' style='display:block;'>अस्मिन् दिने अनध्यायः / विशेषकार्यक्रमः अस्ति। (Holiday)</div>"; 
        return; 
    } 
    const tbData = getTimetableData(todayStr); 
    todayDataContainer.innerHTML = tbData.html; 
}

function escapeQuotes(str) { return str ? str.replace(/'/g, "\\'").replace(/"/g, '&quot;').replace(/\n/g, '\\n') : ''; }
function showDescModal(sub, desc, att) { document.getElementById('detailSubject').innerText = sub; document.getElementById('detailDescription').innerText = desc; document.getElementById('detailAttendance').innerText = att || "ಮಾಹಿತिः नास्ति"; document.getElementById('detailsModal').style.display = 'flex'; }

function getExpectedStudents(ganaStr, subject, vibhaga, acharya) {
    if(!ganaStr || ganaStr === "इतरकार्यम्" || ganaStr === "दायित्वम्") return []; 
    const ganas = ganaStr.split(' + '); 
    let isVedaClass = false; 
    let mappedVeda = vedaAcharyaMapping[acharya];
    
    if (subject.includes('वेद') && !subject.includes('वेदान्त') && !subject.includes('आयुर्वेद')) { 
        isVedaClass = true; 
    } else if (mappedVeda && subject.includes(mappedVeda)) { 
        isVedaClass = true; 
    } else if (["याज्ञवल्क्यः", "कपिलः", "जमदग्निः", "विश्वामित्रः", "कश्यपः", "अत्रिः", "भरद्वाजः", "वसिष्ठः"].some(v => subject.includes(v))) { 
        isVedaClass = true; 
    }

    if (isVedaClass && mappedVeda) { 
        return studentsData.filter(s => s.vedapatha === mappedVeda); 
    } else { 
        return studentsData.filter(s => { 
            if(!ganas.includes(s.gana)) return false; 
            if(vibhaga === 'सामान्य') return true; 
            return s.vibhaga === vibhaga; 
        }); 
    }
}

function checkFormHolidayState() { const dateInput = document.getElementById('dateInput'); if(!dateInput) return; const dateVal = dateInput.value; const isHolDeclared = fetchedLogs.some(log => log.normalizedDate === dateVal && log['विषयः (Subject)'] === "अनध्यायः"); const isCMSHoliday = holidaysData.some(h => h.normalizedDate === dateVal); const banner = document.getElementById('holidayBannerForm'); const submitBtn = document.getElementById('submitBtn'); if(!banner || !submitBtn) return; if((isHolDeclared || isCMSHoliday) && !isAdmin) { banner.style.display = "block"; banner.innerText = "अद्य अनध्यायः / विशेषकार्यक्रमः अस्ति। पाठोल्लेखः न शक्यते। (Holiday Declared)"; submitBtn.disabled = true; } else { banner.style.display = "none"; submitBtn.disabled = false; } }

function toggleCheck(id) { 
    const cb = document.getElementById(id); 
    if(cb) { 
        cb.checked = !cb.checked; 
        const row = cb.closest('.student-checkbox'); 
        if(row) row.classList.toggle('present', cb.checked); 
    } 
}

// --- FORM HANDLING (WITH LEAVE & EDIT LOGIC) ---
function switchEntryTab(tab) {
    if(tab === 'classes') {
        document.getElementById('tabEntryClasses').classList.add('active');
        document.getElementById('tabEntryDuties').classList.remove('active');
        document.getElementById('entryClassesDiv').style.display = 'block';
        document.getElementById('entryDutiesDiv').style.display = 'none';
    } else {
        document.getElementById('tabEntryDuties').classList.add('active');
        document.getElementById('tabEntryClasses').classList.remove('active');
        document.getElementById('entryClassesDiv').style.display = 'none';
        document.getElementById('entryDutiesDiv').style.display = 'block';
        renderDutiesForm();
    }
}

// ============================================================
// DATE SELECTOR — BACKDATED LESSON LOGGING
// ============================================================

function initDateSelector() {
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    const todayStr = `${yyyy}-${mm}-${dd}`;
    selectedLogDate = todayStr;

    // Sync the form's dateInput (read-only/display-only)
    const formDateInput = document.getElementById('dateInput');
    if (formDateInput) formDateInput.value = selectedLogDate;

    updateDateSelectorUI();
}

function setLogDate(mode) {
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');

    let target = new Date(today);
    if (mode === 'yesterday') target.setDate(today.getDate() - 1);
    else target = today;

    const ty = target.getFullYear();
    const tmm = String(target.getMonth() + 1).padStart(2, '0');
    const tdd = String(target.getDate()).padStart(2, '0');
    selectedLogDate = `${ty}-${tmm}-${tdd}`;

    // Also sync the form's dateInput
    const formDateInput = document.getElementById('dateInput');
    if (formDateInput) formDateInput.value = selectedLogDate;

    updateDateSelectorUI();
    reRenderEntryFormForDate();
}

function setLogDateFromInput() {
    // Kept for backward compatibility; manual date picker removed.
    // Date is now restricted to Today / Yesterday only.
}

function updateDateSelectorUI() {
    const today = new Date();
    const ty = today.getFullYear();
    const tmm = String(today.getMonth() + 1).padStart(2, '0');
    const tdd = String(today.getDate()).padStart(2, '0');
    const todayStr = `${ty}-${tmm}-${tdd}`;

    const isToday = selectedLogDate === todayStr;

    // Update pill states (only Today / Yesterday now)
    const pillMap = {
        'today': 'pillToday',
        'yesterday': 'pillYesterday'
    };

    // Determine which pill matches (if any)
    let activeMode = null;
    if (isToday) activeMode = 'today';
    else {
        const yesterday = new Date(today); yesterday.setDate(today.getDate() - 1);
        const yStr = `${yesterday.getFullYear()}-${String(yesterday.getMonth()+1).padStart(2,'0')}-${String(yesterday.getDate()).padStart(2,'0')}`;
        if (selectedLogDate === yStr) activeMode = 'yesterday';
    }

    Object.entries(pillMap).forEach(([mode, id]) => {
        const btn = document.getElementById(id);
        if (!btn) return;
        const isActive = activeMode === mode;
        btn.classList.toggle('active', isActive);
        if (isActive) {
            btn.style.borderColor = '#8B261D';
            btn.style.color = '#8B261D';
            btn.style.background = '#FFFFFF';
        } else {
            btn.style.borderColor = 'var(--border-light)';
            btn.style.color = '#2C1414';
            btn.style.background = '#FFFFFF';
        }
    });

    // Toggle warning banner (visible when Yesterday selected)
    const notice = document.getElementById('pastDateNotice');
    const display = document.getElementById('pastDateDisplay');
    if (notice && display) {
        if (isToday) {
            notice.style.display = 'none';
        } else {
            // Format as DD-MM-YYYY
            const d = new Date(selectedLogDate + 'T00:00:00');
            const dd = String(d.getDate()).padStart(2, '0');
            const mm = String(d.getMonth() + 1).padStart(2, '0');
            const yyyy = d.getFullYear();
            display.textContent = `${dd}-${mm}-${yyyy}`;
            notice.style.display = 'flex';
        }
    }
}

function reRenderEntryFormForDate() {
    // If entry form is visible, re-render class dropdown for selected date
    const entrySection = document.getElementById('entryFormSection');
    if (!entrySection || entrySection.style.display === 'none') return;

    const currentAcharya = currentLoggedIn;
    if (currentAcharya) {
        populateClassDropdown(currentAcharya, selectedLogDate);
        document.getElementById('attendanceSection').style.display = "none";
        document.getElementById('leaveGroup').style.display = "none";
        document.getElementById('descriptionInput').value = "";
        document.getElementById('submitBtn').innerText = "समर्पयतु (Submit)";
    } else if (isAdmin) {
        populateAdminClassDropdown(selectedLogDate);
        document.getElementById('attendanceSection').style.display = "none";
    }
}

function populateClassDropdown(acharyaName, dateStr) {
    const select = document.getElementById('classSelect'); if(!select) return; let htmlStr = '<option value="">-- कक्षां चिनोतु --</option>'; let submittedKeys = new Set();
    fetchedLogs.forEach(log => { if (log.normalizedDate === dateStr && log['आचार्यः (Acharya)'] === acharyaName && log['विषयः (Subject)'] !== "अनध्यायः") { submittedKeys.add(makeKey(log['आचार्यः (Acharya)'], log['गणः (Class/Gana)'], log['विषयः (Subject)'])); } });
    const classes = timetableData[acharyaName] || []; let total = classes.length; let submittedCount = 0;
    classes.forEach(cls => {
        if(cls.gana === "इतरकार्यम्") return;
        const key = makeKey(acharyaName, cls.gana, cls.subject); const isSubmitted = submittedKeys.has(key); if (isSubmitted) submittedCount++;
        const valStr = encodeURIComponent(JSON.stringify({acharya: acharyaName, gana: cls.gana, time: cls.time, subject: cls.subject, vibhaga: cls.vibhaga}));
        if (isSubmitted) { htmlStr += `<option value="${valStr}" disabled style="color: #9E9E9E; background: #EEEEEE;">✅ सम्पन्नम् (Submitted) - ${cls.gana} | ${cls.subject}</option>`; } else { htmlStr += `<option value="${valStr}" style="color: #D35400; font-weight:bold;">⏳ ${cls.gana} गणः | ${cls.time} | ${cls.subject} (${cls.vibhaga})</option>`; }
    });
    select.innerHTML = htmlStr; const statusDiv = document.getElementById('submissionStatus');
    if(statusDiv) { let pending = total - submittedCount; if(pending <= 0 && total > 0) { statusDiv.innerHTML = `<span style="color:#2E7D32;">🎉 अभिनन्दनानि! अद्यतनाः सर्वे पाठाः सम्पन्नाः!</span>`; } else { statusDiv.innerHTML = `<span style="color:#2E7D32;">सम्पन्नाः (Done): ${submittedCount}</span> | <span style="color:#D35400;">अवशिष्टाः (Pending): ${pending}</span>`; } }
}

function populateAdminClassDropdown(dateStr) {
    const select = document.getElementById('classSelect'); if(!select) return; let htmlStr = '<option value="">-- सर्वाः कक्षाः --</option>'; let submittedMap = new Map();
    fetchedLogs.forEach(log => { if (log.normalizedDate === dateStr && log['विषयः (Subject)'] !== "अनध्यायः" && log['गणः (Class/Gana)'] !== "दायित्वम्") { submittedMap.set(makeKey(log['आचार्यः (Acharya)'], log['गणः (Class/Gana)'], log['विषयः (Subject)']), log.rowIdx); } });
    for (const [achName, classes] of Object.entries(timetableData)) { classes.forEach(cls => { 
        if(cls.gana === "इतरकार्यम्") return;
        const key = makeKey(achName, cls.gana, cls.subject); 
        if(submittedMap.has(key)) { 
            const valStr = encodeURIComponent(JSON.stringify({acharya: achName, gana: cls.gana, time: cls.time, subject: cls.subject, vibhaga: cls.vibhaga, rowIdx: submittedMap.get(key)}));
            htmlStr += `<option value="${valStr}" style="color: #1B5E20; background: #E8F5E9;">✅ [EDIT] ${achName} - ${cls.gana} (${cls.subject})</option>`; 
        } else { 
            const valStr = encodeURIComponent(JSON.stringify({acharya: achName, gana: cls.gana, time: cls.time, subject: cls.subject, vibhaga: cls.vibhaga}));
            htmlStr += `<option value="${valStr}">${achName} | ${cls.gana} | ${cls.time} | ${cls.subject}</option>`; 
        }
    }); }
    select.innerHTML = htmlStr; document.getElementById('submissionStatus').innerHTML = ""; 
}

function handleClassSelection() { 
    const clsVal = document.getElementById('classSelect').value; const attSection = document.getElementById('attendanceSection'); const attContainer = document.getElementById('attendanceContainer'); const leaveGroup = document.getElementById('leaveGroup'); const applyAllDiv = document.getElementById('applyAllDiv');
    if(document.getElementById('leaveCheckbox')) document.getElementById('leaveCheckbox').checked = false; if(document.getElementById('applyAllCheckbox')) document.getElementById('applyAllCheckbox').checked = false;
    toggleLeaveMode(); document.getElementById('descriptionInput').value = "";
    if(!clsVal) { attSection.style.display = "none"; if(leaveGroup) leaveGroup.style.display = "none"; return; } 
    const clsData = JSON.parse(decodeURIComponent(clsVal)); 
    
    if(clsData.rowIdx) {
        if(leaveGroup) leaveGroup.style.display = "none"; document.getElementById('submitBtn').innerText = "पारीष्करोतु (Update Log)";
        let logEntry = fetchedLogs.find(l => l.rowIdx === clsData.rowIdx); if(logEntry) document.getElementById('descriptionInput').value = logEntry['विवरणम् (Lesson Description)'];
    } else {
        if(leaveGroup) leaveGroup.style.display = "block"; document.getElementById('submitBtn').innerText = "समर्पयतु (Submit)";
        if(!isAdmin && applyAllDiv) {
            let pendingCount = 0; const dateStr = document.getElementById('dateInput').value;
            (timetableData[currentLoggedIn] || []).forEach(c => { if(c.gana !== "इतरकार्यम्") { let isSub = fetchedLogs.some(l => l.normalizedDate === dateStr && l['आचार्यः (Acharya)'] === currentLoggedIn && makeKey(currentLoggedIn, l['गणः (Class/Gana)'], l['विषयः (Subject)']) === makeKey(currentLoggedIn, c.gana, c.subject)); if(!isSub) pendingCount++; } });
            applyAllDiv.style.display = pendingCount > 1 ? "block" : "none";
        } else if(applyAllDiv) { applyAllDiv.style.display = "none"; }
    }
    if(clsData.gana === "इतरकार्यम्") { attSection.style.display = "none"; return; } 
    attSection.style.display = "block"; let filteredStudents = getExpectedStudents(clsData.gana, clsData.subject, clsData.vibhaga, clsData.acharya); 
    if(filteredStudents.length === 0) { attContainer.innerHTML = "<span style='color:red;'>अस्मिन् वर्गे छात्राः न सन्ति।</span>"; return; } 
    
    let existingAtt = ""; if(clsData.rowIdx) { let logEntry = fetchedLogs.find(l => l.rowIdx === clsData.rowIdx); if(logEntry) existingAtt = logEntry['उपस्थिताः (Present)'] || ""; }
    let html = `<div class="attendance-grid">`; 
    filteredStudents.forEach(student => { 
        let isChecked = clsData.rowIdx ? existingAtt.includes(student.name) : true; 
        let checkedStr = isChecked ? "checked" : ""; 
        let checkedCls = isChecked ? "present" : ""; 
        html += `<div class="student-checkbox ${checkedCls}" onclick="toggleCheck('chk_${student.name}')"><input type="checkbox" id="chk_${student.name}" value="${student.name}" class="att-checkbox" onclick="event.stopPropagation()" ${checkedStr}><label for="chk_${student.name}" onclick="event.stopPropagation()">${student.name}</label></div>`; 
    }); 
    html += `</div>`; attContainer.innerHTML = html;
}

function toggleLeaveMode() {
    const leaveCb = document.getElementById('leaveCheckbox'); const isLeave = leaveCb ? leaveCb.checked : false; const attSection = document.getElementById('attendanceSection'); const descLabel = document.getElementById('descLabel'); const applyAllDiv = document.getElementById('applyAllDiv'); const leaveReasonRadios = document.getElementById('leaveReasonRadios');
    if(isLeave) { if(attSection) attSection.style.display = "none"; if(descLabel) descLabel.innerText = "किं कारणम्? (Reason for Leave/Cancellation)"; if(applyAllDiv) applyAllDiv.style.opacity = "1"; if(leaveReasonRadios) leaveReasonRadios.style.display = "block"; } else { const clsVal = document.getElementById('classSelect').value; if(clsVal && attSection) { const clsData = JSON.parse(decodeURIComponent(clsVal)); if(clsData.gana !== "इतरकार्यम्") attSection.style.display = "block"; } if(descLabel) descLabel.innerText = "पाठस्य विवरणम् (Lesson Description)"; if(applyAllDiv) applyAllDiv.style.opacity = "0.4"; if(document.getElementById('applyAllCheckbox')) document.getElementById('applyAllCheckbox').checked = false; if(leaveReasonRadios) leaveReasonRadios.style.display = "none"; }
}

async function submitLesson() { 
    const clsVal = document.getElementById('classSelect').value; const desc = document.getElementById('descriptionInput').value; const dateVal = selectedLogDate; const isLeave = document.getElementById('leaveCheckbox') ? document.getElementById('leaveCheckbox').checked : false; const applyAll = document.getElementById('applyAllCheckbox') ? document.getElementById('applyAllCheckbox').checked : false;
    // Determine अपाठ्यम् reason tag
    let leaveReasonTag = '';
    if (isLeave) {
        const reasonRadio = document.querySelector('input[name="leaveReason"]:checked');
        if (reasonRadio) {
            if (reasonRadio.value === 'PERSONAL') leaveReasonTag = '[अपाठ्यम् - वैयक्तिकम्] ';
            else if (reasonRadio.value === 'INSTITUTIONAL') leaveReasonTag = '[अपाठ्यम् - सांस्थिकम्] ';
        }
    }
    if(!clsVal) return alert("कृपया कक्षां चिनोतु!"); if(!desc.trim()) return alert(isLeave ? "कृपया कारणं लिखतु! (Please enter reason)" : "कृपया पाठस्य विवरणं लिखतु!"); 
    const clsData = JSON.parse(decodeURIComponent(clsVal)); let presentStudents = []; 
    if(!isLeave && clsData.gana !== "इतरकार्यम्") { document.querySelectorAll('.att-checkbox').forEach(cb => { if(cb.checked) presentStudents.push(cb.value); }); } 
    const attendanceStr = isLeave ? "रद्दम् (Cancelled)" : presentStudents.join(", "); 
    const btn = document.getElementById('submitBtn'); const origText = btn.innerText; btn.innerText = "समर्प्यते..."; btn.disabled = true; 

    if(clsData.rowIdx) {
        const formData = new URLSearchParams(); formData.append('action', 'updateLog'); formData.append('rowIdx', clsData.rowIdx); formData.append('description', leaveReasonTag + desc); formData.append('attendance', attendanceStr); 
        try { await fetch(GOOGLE_SCRIPT_URL, { method: "POST", body: formData }); alert("सफलम्! (Update Success)"); finishSubmit(btn, origText); } catch(e) { alert("दोषः जातः!"); btn.innerText = origText; btn.disabled = false; }
    } else if(isLeave && applyAll) {
        let pendingClasses = [];
        (timetableData[currentLoggedIn] || []).forEach(c => { if(c.gana !== "इतरकार्यम्") { let isSub = fetchedLogs.some(l => l.normalizedDate === dateVal && l['आचार्यः (Acharya)'] === currentLoggedIn && makeKey(currentLoggedIn, l['गणः (Class/Gana)'], l['विषयः (Subject)']) === makeKey(currentLoggedIn, c.gana, c.subject)); if(!isSub) pendingClasses.push(c); } });
        let promises = pendingClasses.map(c => { const fd = new URLSearchParams(); fd.append('action', 'addLog'); fd.append('date', dateVal); fd.append('acharya', currentLoggedIn); fd.append('gana', c.gana); fd.append('time', c.time); fd.append('subject', c.subject); fd.append('description', leaveReasonTag + desc); fd.append('attendance', attendanceStr); return fetch(GOOGLE_SCRIPT_URL, { method: "POST", body: fd }); });
        try { await Promise.all(promises); alert("सफलम्! सर्वाभ्यः कक्षाभ्यः कारणं योजितम्। (Applied to all classes)"); finishSubmit(btn, origText); } catch(e) { alert("दोषः जातः!"); btn.innerText = origText; btn.disabled = false; }
    } else {
        const descFinal = isLeave ? leaveReasonTag + desc : desc; const fd = new URLSearchParams(); fd.append('action', 'addLog'); fd.append('date', dateVal); fd.append('acharya', clsData.acharya); fd.append('gana', clsData.gana); fd.append('time', clsData.time); fd.append('subject', clsData.subject); fd.append('description', descFinal); fd.append('attendance', attendanceStr);
        try { await fetch(GOOGLE_SCRIPT_URL, { method: "POST", body: fd }); alert("सफलम्! (Success)"); finishSubmit(btn, origText); } catch(e) { alert("दोषः जातः!"); btn.innerText = origText; btn.disabled = false; }
    }
}
function finishSubmit(btn, origText) { document.getElementById('descriptionInput').value = ""; document.getElementById('attendanceSection').style.display="none"; if(document.getElementById('leaveGroup')) document.getElementById('leaveGroup').style.display="none"; btn.innerText = origText; btn.disabled = false; fetchDataFromGoogleSheets(); goToDashboard(); }

// --- EXTRA DUTIES LOGIC ---
function renderDutiesForm() {
    const container = document.getElementById('dutiesListContainer');
    if(isAdmin) { container.innerHTML = "<p style='color:#D32F2F; font-weight:bold;'>Admin cannot submit duties directly. Login as an Acharya.</p>"; document.getElementById('submitDutiesBtn').style.display='none'; return; }
    
    let dutyStr = settingsData['Duty_' + currentLoggedIn] || "";
    let duties = dutyStr.split(',').map(s => s.trim()).filter(s => s);
    
    if(duties.length === 0) { container.innerHTML = "<p style='color:#555;'>तदानीं किमपि विशेषदायित्वं नास्ति। (No duties assigned)</p>"; document.getElementById('submitDutiesBtn').style.display='none'; return; }
    
    document.getElementById('submitDutiesBtn').style.display='inline-block';
    const dateStr = document.getElementById('dateInput').value;
    let submittedDuties = new Set();
    fetchedLogs.forEach(l => { if(l.normalizedDate === dateStr && l['आचार्यः (Acharya)'] === currentLoggedIn && l['गणः (Class/Gana)'] === 'दायित्वम्') { submittedDuties.add(l['विषयः (Subject)']); } });

    let html = "";
    duties.forEach((d, i) => {
        let isDone = submittedDuties.has(d);
        if(isDone) {
            html += `<div class="data-card" style="border-left-color: #9E9E9E; background:#F5F5F5; padding:15px; margin-bottom:10px;"><h4 style="margin:0 0 5px 0; color:#757575;">${d}</h4><p style="margin:0; color:#2E7D32; font-weight:bold;">✅ सम्पन्नम् (Submitted)</p></div>`;
        } else {
            html += `<div class="data-card" style="border-left-color: #1565C0; padding:15px; margin-bottom:10px;">
                <h4 style="margin:0 0 10px 0; color:#0D47A1;">${d}</h4>
                <label style="display:flex; align-items:center; gap:8px; font-weight:bold; cursor:pointer; color:#1B5E20; margin-bottom:10px;">
                    <input type="checkbox" id="chk_duty_${i}" value="${d}" style="width:18px; height:18px;" onchange="document.getElementById('desc_duty_${i}').style.display = this.checked ? 'block' : 'none';">
                    अवलोकितम् / सम्पन्नम् (Observed / Done)
                </label>
                <div id="desc_duty_${i}" style="display:none;"><textarea id="txt_duty_${i}" class="form-control" rows="2" placeholder="किम् अवलोकितम्? (ಏನು ಗಮನಿಸಿದ್ದೀರಿ?)..."></textarea></div>
            </div>`;
        }
    });
    container.innerHTML = html;
}

async function submitDuties() {
    const dateVal = document.getElementById('dateInput').value;
    let dutyStr = settingsData['Duty_' + currentLoggedIn] || ""; let duties = dutyStr.split(',').map(s => s.trim()).filter(s => s);
    let toSubmit = []; let hasError = false;

    duties.forEach((d, i) => {
        let chk = document.getElementById('chk_duty_' + i);
        if(chk && chk.checked) { let txt = document.getElementById('txt_duty_' + i).value.trim(); if(!txt) hasError = true; toSubmit.push({ subject: d, desc: txt }); }
    });

    if(toSubmit.length === 0) return alert("कृपया किमपि दायित्वं चिनोतु! (Select at least one duty)");
    if(hasError) return alert("कृपया सर्वेषां दायित्वानां विवरणं लिखतु! (Provide description for all checked duties)");

    const btn = document.getElementById('submitDutiesBtn'); const origText = btn.innerText; btn.innerText = "समर्प्यते..."; btn.disabled = true;
    let promises = toSubmit.map(d => { const fd = new URLSearchParams(); fd.append('action', 'addLog'); fd.append('date', dateVal); fd.append('acharya', currentLoggedIn); fd.append('gana', 'दायित्वम्'); fd.append('time', '-'); fd.append('subject', d.subject); fd.append('description', d.desc); fd.append('attendance', 'अवलोकितम्'); return fetch(GOOGLE_SCRIPT_URL, { method: "POST", body: fd }); });
    try { await Promise.all(promises); alert("सफलम्! (Duties Submitted)"); btn.innerText = origText; btn.disabled = false; fetchDataFromGoogleSheets(); goToDashboard(); } catch(e) { alert("दोषः जातः!"); btn.innerText = origText; btn.disabled = false; }
}


window.renderReportCardsList = function() {
    let gana = document.getElementById('reportCardsGanaSelect').value;
    let container = document.getElementById('reportCardsListContainer');
    if(!gana) { container.innerHTML = ""; return; }

    let filteredStudents = studentsData.filter(s => s.gana === gana);
    let html = `<table class="report-table" style="width:100%;"><thead><tr><th>छात्रः (Student)</th><th>Action</th></tr></thead><tbody>`;

    filteredStudents.forEach(st => {
        html += `<tr>
            <td style="font-weight:bold; font-size:1.1rem; color:#0D47A1;">${st.name}</td>
            <td>
                <button class="btn-primary" style="background:#0288D1; margin:0; margin-right:10px; padding:8px 15px;" onclick="viewStudentReport('${st.name}', '${gana}')">👁️ View</button>
                <button class="btn-primary" style="background:#E53935; margin:0; padding:8px 15px;" onclick="downloadStudentPDF('${st.name}', '${gana}')">📥 Download PDF</button>
            </td>
        </tr>`;
    });
    html += `</tbody></table>`;
    container.innerHTML = html;
};
function switchReportCategory(category, btnElement) {
    document.querySelectorAll('.rep-tab').forEach(el => el.classList.remove('active')); btnElement.classList.add('active');
    document.getElementById('cmsSection').style.display = 'none'; document.getElementById('reportsSection').style.display = 'none'; const aiSec = document.getElementById('aiChatSection'); if(aiSec) aiSec.style.display = 'none';
    if(category === 'lesson') { document.getElementById('reportsSection').style.display = 'block'; document.getElementById('lessonSubTabs').style.display = 'flex'; document.getElementById('attendanceSubTabs').style.display = 'none'; document.querySelector('input[name="repType"][value="acharya_wise"]').checked = true; handleReportTypeChange();
    } else if(category === 'attendance') { document.getElementById('reportsSection').style.display = 'block'; document.getElementById('lessonSubTabs').style.display = 'none'; document.getElementById('attendanceSubTabs').style.display = 'flex'; document.querySelector('input[name="repType"][value="student_overall"]').checked = true; handleReportTypeChange();
    } else if(category === 'cms') { document.getElementById('cmsSection').style.display = 'block'; document.getElementById('reportSnapshotArea').style.display = 'none'; document.getElementById('reportSummaryContainer').style.display = 'none'; handleCMSChange(); 
    } else if(category === 'ai_chat') { if(aiSec) aiSec.style.display = 'block'; document.getElementById('reportSnapshotArea').style.display = 'none'; document.getElementById('reportSummaryContainer').style.display = 'none'; }
}
function handleCMSChange() { document.querySelectorAll('.cms-section').forEach(el => el.classList.remove('active')); const cmsType = document.querySelector('input[name="cmsType"]:checked').value; document.getElementById(cmsType + '_form').classList.add('active'); }

function populateCMSDropdowns() { 
    const achSel = document.getElementById('cmsTimeAch'); const msgAch = document.getElementById('cmsMsgAch'); const dutyAch = document.getElementById('cmsDutyAch');
    if(!achSel || !msgAch || !dutyAch) return; 
    let achHtml = ""; let dutyHtml = '<option value="">-- Select Acharya --</option>'; let msgHtml = '<option value="All">Everyone (सामूहिक-सन्देशः)</option>'; 
    for(let ach in acharyaPasswords) { achHtml += `<option value="${ach}">${ach}</option>`; dutyHtml += `<option value="${ach}">${ach}</option>`; msgHtml += `<option value="${ach}">${ach}</option>`; } 
    achSel.innerHTML = achHtml; msgAch.innerHTML = msgHtml; dutyAch.innerHTML = dutyHtml;
}

function submitCMS(action) {
    const formData = new URLSearchParams(); formData.append('action', action);
    if(action === 'addStudent') { formData.append('name', document.getElementById('cmsStuName').value); formData.append('vibhaga', document.getElementById('cmsStuVibhaga').value); formData.append('gana', document.getElementById('cmsStuGana').value); formData.append('vedapatha', document.getElementById('cmsStuVeda').value || "-"); if(!document.getElementById('cmsStuName').value) return alert("Enter Student Name");
    } else if(action === 'addAcharya') { formData.append('name', document.getElementById('cmsAchName').value); formData.append('password', document.getElementById('cmsAchPass').value); formData.append('vedapatha_mapping', document.getElementById('cmsAchVeda').value || "-"); if(!document.getElementById('cmsAchName').value) return alert("Enter Acharya Name");
    } else if(action === 'addTimetable') { formData.append('acharya', document.getElementById('cmsTimeAch').value); formData.append('gana', document.getElementById('cmsTimeGana').value); formData.append('time', document.getElementById('cmsTimeSlot').value); formData.append('subject', document.getElementById('cmsTimeSubj').value); formData.append('vibhaga', document.getElementById('cmsTimeVib').value); if(!document.getElementById('cmsTimeSubj').value) return alert("Enter Subject");
    } else if(action === 'addHoliday') { formData.append('date', document.getElementById('cmsHolDate').value); formData.append('reason', document.getElementById('cmsHolReason').value); if(!document.getElementById('cmsHolDate').value) return alert("Select Date");
    } else if(action === 'addMessage') { formData.append('targetAcharya', document.getElementById('cmsMsgAch').value); formData.append('message', document.getElementById('cmsMsgText').value); formData.append('expiryDate', document.getElementById('cmsMsgExpiry').value); if(!document.getElementById('cmsMsgText').value) return alert("Type a message!"); }
    fetch(GOOGLE_SCRIPT_URL, { method: "POST", body: formData }).then(res => res.text()).then(data => { alert("Saved Successfully!"); fetchDataFromGoogleSheets(); }).catch(err => alert("Error saving data."));
}

function renderCMSTable() {
    const cmsType = document.querySelector('input[name="cmsType"]:checked').value; 
    if(cmsType === 'cms_avalokanam') return alert("Avalokanam doesn't have a direct CMS table. View 'Avalokanam Report' in the Lesson Reports tab.");
    if(cmsType === 'cms_duties') return alert("Duties do not have a separate table. You can select an Acharya to see/edit their duties in the form above.");
    
    document.getElementById('reportSnapshotArea').style.display = 'block'; document.getElementById('downloadControlsDiv').style.display = 'none'; document.getElementById('deleteControlHeader').style.display = 'block';
    let thead = "", tbody = ""; currentReportTitleStr = "CMS Records"; currentReportDataset = [];
    if(cmsType === 'cms_student') { document.getElementById('reportHeaderTitle').innerText = "Students List"; thead = `<tr><th>Name</th><th>Vibhaga</th><th>Gana</th><th>Vedapatha</th><th>Action</th></tr>`; studentsData.forEach(s => { tbody += `<tr><td>${s.name}</td><td>${s.vibhaga}</td><td>${s.gana}</td><td>${s.vedapatha}</td><td><button class="btn-primary btn-danger" style="padding:4px 8px;font-size:0.8rem;margin:0;" onclick="deleteRecord('deleteRecord', 'Students', ${s.rowIdx})">Del</button></td></tr>`; });
    } else if(cmsType === 'cms_acharya') { document.getElementById('reportHeaderTitle').innerText = "Acharyas List"; thead = `<tr><th>Name</th><th>Password</th><th>Veda Mapping</th><th>Action</th></tr>`; for(let ach in acharyaPasswords) { tbody += `<tr><td style="color:#D35400; font-weight:bold;">${ach}</td><td>${acharyaPasswords[ach]}</td><td>${vedaAcharyaMapping[ach]||"-"}</td><td>Edit in Sheet</td></tr>`; }
    } else if(cmsType === 'cms_timetable') { document.getElementById('reportHeaderTitle').innerText = "Timetable List"; thead = `<tr><th>Acharya</th><th>Gana</th><th>Time</th><th>Subject</th><th>Vibhaga</th><th>Action</th></tr>`; for (const [ach, classes] of Object.entries(timetableData)) { classes.forEach(c => { tbody += `<tr><td>${ach}</td><td>${c.gana}</td><td>${c.time}</td><td>${c.subject}</td><td>${c.vibhaga}</td><td><button class="btn-primary btn-danger" style="padding:4px 8px;font-size:0.8rem;margin:0;" onclick="deleteRecord('deleteRecord', 'Timetable', ${c.rowIdx})">Del</button></td></tr>`; }); }
    } else if(cmsType === 'cms_holiday') { document.getElementById('reportHeaderTitle').innerText = "Holidays List"; thead = `<tr><th>Date</th><th>Reason</th><th>Action</th></tr>`; holidaysData.forEach(h => { tbody += `<tr><td>${h.normalizedDate}</td><td>${h.Reason}</td><td><button class="btn-primary btn-danger" style="padding:4px 8px;font-size:0.8rem;margin:0;" onclick="deleteRecord('deleteRecord', 'Holidays', ${h.rowIdx})">Del</button></td></tr>`; });
    } else if(cmsType === 'cms_message') { document.getElementById('reportHeaderTitle').innerText = "Sent Messages"; thead = `<tr><th>Target</th><th>Message</th><th>Expiry Date</th><th>Action</th></tr>`; messagesData.forEach(m => { tbody += `<tr><td>${m.Target_Acharya}</td><td>${m.Message}</td><td>${m.ExpiryDate?normalizeSheetDate(m.ExpiryDate):'-'}</td><td><button class="btn-primary btn-danger" style="padding:4px 8px;font-size:0.8rem;margin:0;" onclick="deleteRecord('deleteRecord', 'Messages', ${m.rowIdx})">Del</button></td></tr>`; }); }
    if(tbody === "") tbody = `<tr><td colspan="6" style="text-align:center;">No records found.</td></tr>`; document.getElementById('reportTableBody').innerHTML = `<thead>${thead}</thead><tbody>${tbody}</tbody>`;
}

function deleteRecord(actionType, sheetNameOrRowIdx, actualRowIdx) {
    if(!confirm("ಖಚಿತವಾಗಿಯೂ ಈ ಮಾಹಿತಿಯನ್ನು अಳಿಸಬೇಕೇ? (Are you sure you want to delete this?)")) return; const formData = new URLSearchParams(); formData.append('action', actionType); 
    if(actionType === 'deleteRecord') { formData.append('sheetName', sheetNameOrRowIdx); formData.append('rowIdx', actualRowIdx); } else { formData.append('rowIdx', sheetNameOrRowIdx); } 
    fetch(GOOGLE_SCRIPT_URL, { method: "POST", body: formData }).then(res => res.text()).then(data => { alert("अपाकृतम्! (Deleted Successfully)"); fetchDataFromGoogleSheets(); if(actionType === 'deleteLog') generateAdvancedReport(); }).catch(err => alert("दोषः जातः!"));
}

// AVALOKANAM LOGIC
function updateAdminAvalokanamUI() { const pName = document.getElementById('cmsPakshaName'); const sText = document.getElementById('cmsAvalokanamStatusText'); if(!pName || !sText) return; pName.value = settingsData['Avalokanam_Paksha'] || ""; if(settingsData['Avalokanam_Status'] === 'ON') { sText.innerText = "ON (Active)"; sText.style.color = "#2E7D32"; } else { sText.innerText = "OFF (Inactive)"; sText.style.color = "#D32F2F"; } }
function setAvalokanamStatus(status) { let paksha = document.getElementById('cmsPakshaName').value.trim(); if(status === 'ON' && !paksha) return alert("Please enter the Paksha Name first!"); Promise.all([ fetch(GOOGLE_SCRIPT_URL, { method: "POST", body: new URLSearchParams({action: 'updateSetting', key: 'Avalokanam_Status', value: status}) }), fetch(GOOGLE_SCRIPT_URL, { method: "POST", body: new URLSearchParams({action: 'updateSetting', key: 'Avalokanam_Paksha', value: paksha}) }) ]).then(() => { alert("Evaluation Status Updated!"); fetchDataFromGoogleSheets(); }).catch(err => alert("Error updating status.")); }
function checkAndShowAvalokanamBanner() {
    let settingsDataArray = allSettingsArray;
    let avStatus = 'OFF';
    let avPaksha = '';

    if (settingsDataArray && settingsDataArray.length > 0) {
        settingsDataArray.forEach(row => {
            let rowValues = Object.values(row).map(v => String(v).trim().toLowerCase());
            if (rowValues.includes('avalokanam_status')) {
                avStatus = String(row.Value || row.value || Object.values(row)[2] || Object.values(row)[1] || 'OFF').trim().toUpperCase();
            }
            if (rowValues.includes('avalokanam_paksha')) {
                avPaksha = String(row.Value || row.value || Object.values(row)[2] || Object.values(row)[1] || '').trim();
            }
        });
    }

    let banner = document.getElementById('avalokanamAlertBanner');
    if (banner) {
        if (avStatus === 'ON') {
            banner.style.display = 'block';
            let pakshaSpan = document.getElementById('activePakshaName');
            if(pakshaSpan) pakshaSpan.innerText = avPaksha + " ";
            let modalTitle = document.getElementById('avModalPakshaTitle');
            if(modalTitle) modalTitle.innerText = avPaksha;
        } else {
            banner.style.display = 'none';
        }
    }
}

function checkAvalokanamVisibility() {
    if (typeof isAdmin !== 'undefined' && isAdmin) return; 
    
    let isOn = false;
    if (typeof allSettingsArray !== 'undefined' && Array.isArray(allSettingsArray)) {
        let setting = allSettingsArray.find(s => (s.Category || s.category) === 'Avalokanam_Status');
        if (setting && (setting.Value || setting.value) === 'ON') {
            isOn = true;
        }
    }
    
    let container = document.getElementById('acharyaAvalokanamContainer');
    if (container) {
        container.style.display = isOn ? 'block' : 'none';
    }
}
function openAvalokanamModal() {
    document.getElementById('avModalPakshaTitle').innerText = settingsData['Avalokanam_Paksha'] || ""; const sel = document.getElementById('avClassSelect'); 
    let htmlStr = '<option value="">-- कक्षां चिनोतु (Select Class) --</option>'; const classes = timetableData[currentLoggedIn] || []; let submittedSets = new Set();
    avalokanamData.forEach(av => { if(av.Paksha === settingsData['Avalokanam_Paksha'] && av.Acharya === currentLoggedIn) { submittedSets.add(makeKey(currentLoggedIn, av.Gana, av.Subject)); } });
    classes.forEach(cls => {
        if(cls.gana === "इतरकार्यम्") return; let valStr = encodeURIComponent(JSON.stringify({acharya: currentLoggedIn, gana: cls.gana, subject: cls.subject, vibhaga: cls.vibhaga})); let key = makeKey(currentLoggedIn, cls.gana, cls.subject);
        if(submittedSets.has(key)) { htmlStr += `<option value="${valStr}" style="color:#1565C0;">📝 (Partially/Fully Saved) - ${cls.gana} (${cls.subject})</option>`; } else { htmlStr += `<option value="${valStr}">${cls.gana} | ${cls.subject}</option>`; }
    });
    sel.innerHTML = htmlStr; document.getElementById('avStudentsContainer').innerHTML = ""; document.getElementById('avalokanamModal').style.display = 'flex';
}

function renderAvStudents() {
    const val = document.getElementById('avClassSelect').value; const container = document.getElementById('avStudentsContainer'); if(!val) { container.innerHTML = ""; return; }
    const cls = JSON.parse(decodeURIComponent(val)); let students = getExpectedStudents(cls.gana, cls.subject, cls.vibhaga, cls.acharya);
    if(students.length === 0) { container.innerHTML = "<p style='color:red;'>छात्राः न सन्ति।</p>"; return; }
    let html = `<table class="report-table" style="width:100%; min-width:650px;"><thead><tr><th>छात्रः (Student)</th><th>लेखनम् (Notes)</th><th>अनुवादः (Trans.)</th><th>सहभागिता (Part.)</th><th>टिप्पणी (Remarks)</th></tr></thead><tbody>`;
    const selectedPaksha = settingsData['Avalokanam_Paksha'] || "";
    students.forEach(st => { 
        let savedLekhanam = "", savedAnuvadah = "", savedSahabhagita = "", savedTippani = "";
        if (typeof avalokanamData !== 'undefined') {
            let existingRecord = avalokanamData.find(a => 
                String(a.Paksha || a.paksha) === String(selectedPaksha) && 
                String(a.Acharya || a.acharya) === String(currentLoggedIn) && 
                String(a.Student || a.student) === String(st.name)
            );
            if (existingRecord) {
                savedLekhanam = existingRecord.Lekhanam || existingRecord.lekhanam || "";
                savedAnuvadah = existingRecord.Anuvadah || existingRecord.anuvadah || "";
                savedSahabhagita = existingRecord.Sahabhagita || existingRecord.sahabhagita || "";
                savedTippani = existingRecord.Tippani || existingRecord.tippani || "";
            }
        }
        let buildOptions = (savedVal) => {
            let opts = '<option value="">-</option>';
            ["A+", "A", "B+", "B", "C", "NA"].forEach(v => {
                opts += `<option value="${v}" ${v === savedVal ? 'selected' : ''}>${v}</option>`;
            });
            return opts;
        };
        
        html += `<tr class="av-student-row" data-name="${st.name}"><td style="font-weight:bold; color:#1B5E20;">${st.name}</td><td><select class="form-control av-lekhanam" style="padding:6px; margin:0;">${buildOptions(savedLekhanam)}</select></td><td><select class="form-control av-anuvadah" style="padding:6px; margin:0;">${buildOptions(savedAnuvadah)}</select></td><td><select class="form-control av-sahabhagita" style="padding:6px; margin:0;">${buildOptions(savedSahabhagita)}</select></td><td><input type="text" class="form-control av-tippani" style="padding:6px; margin:0;" placeholder="Optional" value="${savedTippani}"></td></tr>`; 
    });
    html += `</tbody></table>`; container.innerHTML = html;
}

function submitAvalokanam() {
    const val = document.getElementById('avClassSelect').value; if(!val) return alert("कृपया कक्षां चिनोतु!"); const cls = JSON.parse(decodeURIComponent(val)); let evalsArr = [];
    document.querySelectorAll('.av-student-row').forEach(row => { let name = row.getAttribute('data-name'); let l = row.querySelector('.av-lekhanam').value; let a = row.querySelector('.av-anuvadah').value; let s = row.querySelector('.av-sahabhagita').value; let t = row.querySelector('.av-tippani').value || ""; if ((l && l !== '-') || (a && a !== '-') || (s && s !== '-') || (t && t.trim() !== '')) { evalsArr.push({student: name, lekhanam: l, anuvadah: a, sahabhagita: s, tippani: t}); } });
    if(evalsArr.length === 0) return alert("कृपया किमपि मूल्याङ्कनं चिनोतु! (Please select at least one grade)");
    let btn = document.getElementById('avSubmitBtn'); btn.innerText = "समर्प्यते..."; btn.disabled = true;
    let formData = new URLSearchParams(); formData.append('action', 'addAvalokanam'); formData.append('paksha', settingsData['Avalokanam_Paksha']); formData.append('acharya', cls.acharya); formData.append('gana', cls.gana); formData.append('subject', cls.subject); formData.append('evaluations', JSON.stringify(evalsArr));
    fetch(GOOGLE_SCRIPT_URL, { method: "POST", body: formData }).then(res => res.text()).then(data => { alert("सफलम्! (Evaluation Submitted)"); document.getElementById('avalokanamModal').style.display='none'; btn.innerText = "समर्पयतु (Submit Evaluation)"; btn.disabled = false; fetchDataFromGoogleSheets(); }).catch(err => { alert("दोषः जातः!"); btn.innerText = "समर्पयतु (Submit Evaluation)"; btn.disabled = false; });
}

// ----------------------------------------------------
// ADVANCED REPORTS LOGIC
// ----------------------------------------------------
function handleReportTypeChange() {
    const rRadio = document.querySelector('input[name="repType"]:checked'); if(!rRadio) return;
    const repType = rRadio.value; const isAttendance = repType.startsWith('student');
    const fStud = document.getElementById('advFilterStudent'); if(fStud) fStud.disabled = !isAttendance && repType !== 'avalokanam_report'; 
    const fAch = document.getElementById('advFilterAcharya'); if(fAch) fAch.disabled = (repType === 'student_overall');
    if(fStud) fStud.style.borderColor = (isAttendance && !fStud.value) ? "#E65100" : "#E0E0E0";
    const fDept = document.getElementById('advFilterDept');
    if(fDept) { if(repType === "dept_vedanta") fDept.value = "वेदान्त"; if(repType === "dept_vyakarana") fDept.value = "व्याकरण"; if(repType === "dept_all") fDept.value = ""; }
    if(repType.startsWith('dept') || repType === 'avalokanam_report') populateCascadingFilters();
}

function populateCascadingFilters() {
    const sDept = document.getElementById('advFilterDept'); const selDept = sDept ? sDept.value : "";
    const sGana = document.getElementById('advFilterGana'); const selGana = sGana ? sGana.value : "";
    const sSubj = document.getElementById('advFilterSubject'); const selSubj = sSubj ? sSubj.value : "";
    const sAch = document.getElementById('advFilterAcharya'); const selAcharya = sAch ? sAch.value : "";
    let validDepts = new Set(['सामान्य', 'वेदान्त', 'व्याकरण']); let validGanas = new Set(); let validSubjects = new Set(); let validAcharyas = new Set(); let validStudents = new Set();
    for (const [ach, classes] of Object.entries(timetableData)) { classes.forEach(cls => { if(cls.gana === "इतरकार्यम्") return; let matchDept = !selDept || cls.vibhaga === selDept; let matchGana = !selGana || cls.gana === selGana || cls.gana.includes(selGana); let matchSubj = !selSubj || cls.subject === selSubj; let matchAcharya = !selAcharya || ach === selAcharya; if (matchDept && matchGana && matchSubj) validAcharyas.add(ach); if (matchDept && matchSubj && matchAcharya) { cls.gana.split(' + ').forEach(g => validGanas.add(g)); } if (matchDept && matchGana && matchAcharya) validSubjects.add(cls.subject); }); }
    studentsData.forEach(s => { if((!selDept || s.vibhaga === selDept) && (!selGana || s.gana === selGana)) { validStudents.add(s.name); } });
    const updateSelect = (id, validSet, defaultText) => { const el = document.getElementById(id); if(!el) return; const currentVal = el.value; el.innerHTML = `<option value="">-- All ${defaultText} --</option>`; [...validSet].sort().forEach(val => { let selected = (val === currentVal) ? "selected" : ""; el.innerHTML += `<option value="${val}" ${selected}>${val}</option>`; }); if(!validSet.has(currentVal)) el.value = ""; };
    updateSelect('advFilterDept', validDepts, "Departments"); updateSelect('advFilterGana', validGanas, "Ganas"); updateSelect('advFilterSubject', validSubjects, "Classes/Subjects"); updateSelect('advFilterAcharya', validAcharyas, "Acharyas"); updateSelect('advFilterStudent', validStudents, "Students");
}

function resetAdvancedFilters() {
    const today = new Date().toISOString().split('T')[0]; const firstDay = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split('T')[0];
    const ids = ['advFilterFrom', 'advFilterTo', 'advFilterDept', 'advFilterGana', 'advFilterSubject', 'advFilterAcharya', 'advFilterStudent'];
    ids.forEach(id => { const el = document.getElementById(id); if(el) el.value = (id === 'advFilterFrom' ? firstDay : (id === 'advFilterTo' ? today : "")); });
    const chips = document.getElementById('activeFilterChips'); if(chips) chips.innerHTML = ""; 
    const rArea = document.getElementById('reportSnapshotArea'); if(rArea) rArea.style.display = 'none'; 
    const rSumm = document.getElementById('reportSummaryContainer'); if(rSumm) rSumm.style.display = 'none'; 
    populateCascadingFilters(); handleReportTypeChange();
}

function generateAdvancedReport() {
    const fFrom = document.getElementById('advFilterFrom').value; const fTo = document.getElementById('advFilterTo').value; const fDept = document.getElementById('advFilterDept').value; const fGana = document.getElementById('advFilterGana').value; const fSubj = document.getElementById('advFilterSubject').value; const fAcharya = document.getElementById('advFilterAcharya').value; const fStudent = document.getElementById('advFilterStudent').value; const repType = document.querySelector('input[name="repType"]:checked').value;
    if(!fFrom || !fTo) return alert("Please select both From and To dates!"); if(repType.startsWith('student') && !fStudent) return alert("Please select a Student for Attendance Reports!");

    currentActiveFiltersArr = [`Date: ${fFrom} to ${fTo}`]; let chipsHtml = `<div class="chip"><span>Date:</span> ${fFrom} to ${fTo}</div>`;
    if(fDept) { chipsHtml += `<div class="chip"><span>Dept:</span> ${fDept}</div>`; currentActiveFiltersArr.push(`Dept: ${fDept}`); } if(fGana) { chipsHtml += `<div class="chip"><span>Gana:</span> ${fGana}</div>`; currentActiveFiltersArr.push(`Gana: ${fGana}`); } if(fSubj) { chipsHtml += `<div class="chip"><span>Subject:</span> ${fSubj}</div>`; currentActiveFiltersArr.push(`Subject: ${fSubj}`); } if(fAcharya) { chipsHtml += `<div class="chip"><span>Acharya:</span> ${fAcharya}</div>`; currentActiveFiltersArr.push(`Acharya: ${fAcharya}`); } if(fStudent) { chipsHtml += `<div class="chip"><span>Student:</span> ${fStudent}</div>`; currentActiveFiltersArr.push(`Student: ${fStudent}`); }
    document.getElementById('activeFilterChips').innerHTML = chipsHtml;

    if(repType === 'avalokanam_report') { let filteredAvalokanam = avalokanamData.filter(av => { if(fAcharya && av.Acharya !== fAcharya) return false; if(fGana && av.Gana !== fGana && !av.Gana.includes(fGana)) return false; if(fSubj && av.Subject !== fSubj) return false; if(fStudent && av.Student !== fStudent) return false; return true; }); renderReportData(repType, filteredAvalokanam, {fFrom, fTo, fDept, fGana, fSubj, fAcharya, fStudent}); return; }

    let filteredLogs = fetchedLogs.filter(log => {
        if(!log.normalizedDate) return false; const lDate = log.normalizedDate;
        if (lDate < fFrom || lDate > fTo) return false; if (log['विषयः (Subject)'] === "अनध्यायः") return false;
        const lAch = (log['आचार्यः (Acharya)']||"").trim(); const lGana = (log['गणः (Class/Gana)']||"").trim(); const lSubj = (log['विषयः (Subject)']||"").trim();
        if (fAcharya && lAch !== fAcharya) return false; if (fGana && lGana !== fGana && !lGana.includes(fGana)) return false; if (fSubj && lSubj !== fSubj) return false;
        if (fDept) { let classVibhaga = ""; (timetableData[lAch] || []).forEach(c => { if(c.subject === lSubj && c.gana === lGana) classVibhaga = c.vibhaga; }); if(classVibhaga !== fDept) return false; }
        if (!repType.startsWith('student') && fStudent) { if(!(log['उपस्थिताः (Present)']||"").includes(fStudent)) return false; } return true;
    });
    renderReportData(repType, filteredLogs, {fFrom, fTo, fDept, fGana, fSubj, fAcharya, fStudent});
}

function renderReportData(repType, logs, filters) {
    const tableBody = document.getElementById('reportTableBody'); const summaryBox = document.getElementById('reportSummaryContainer'); document.getElementById('downloadControlsDiv').style.display = 'flex'; document.getElementById('deleteControlHeader').style.display = (repType === "advanced_combined") ? "block" : "none";
    currentReportDataset = []; currentReportColumns = []; let thead = "", tbody = ""; let stat1 = 0, stat2 = 0; currentReportTitleStr = "";

    if(repType === "avalokanam_report") { currentReportTitleStr = "पाक्षिक-अवलोकनम् Report (Evaluation)"; currentReportColumns = ["Paksha", "Acharya", "Gana", "Subject", "Student", "Lekhanam", "Anuvadah", "Sahabhagita", "Remarks"]; thead = `<tr><th>Paksha</th><th>Acharya</th><th>Gana / Subject</th><th>Student</th><th>Lekhanam</th><th>Anuvadah</th><th>Participation</th><th>Remarks</th></tr>`; logs.forEach(av => { currentReportDataset.push({"Paksha": av.Paksha, "Acharya": av.Acharya, "Gana": av.Gana, "Subject": av.Subject, "Student": av.Student, "Lekhanam": av.Lekhanam, "Anuvadah": av.Anuvadah, "Sahabhagita": av.Sahabhagita, "Remarks": av.Tippani}); tbody += `<tr><td>${av.Paksha}</td><td style="color:#D35400; font-weight:bold;">${av.Acharya}</td><td>${av.Gana}<br><span style="font-size:0.8rem; color:#555;">${av.Subject}</span></td><td style="font-weight:bold; color:#1B5E20;">${av.Student}</td><td>${av.Lekhanam}</td><td>${av.Anuvadah}</td><td>${av.Sahabhagita}</td><td>${av.Tippani}</td></tr>`; stat1++; }); summaryBox.innerHTML = `<div class="summary-card"><h4>Evaluation Records</h4><p class="val">${translateNumbersToDevanagari(stat1)}</p></div>`; }
    else if(repType === "acharya_wise") { currentReportTitleStr = "Acharya-wise Lesson Report"; currentReportColumns = ["Acharya", "Subject / Class", "Total Lessons"]; let agMap = {}; logs.forEach(l => { let ach = l['आचार्यः (Acharya)']; if(!agMap[ach]) agMap[ach] = {}; let subj = l['विषयः (Subject)']; agMap[ach][subj] = (agMap[ach][subj] || 0) + 1; stat1++; }); stat2 = Object.keys(agMap).length; thead = `<tr><th>Acharya</th><th>Subject / Class</th><th>Total Lessons</th></tr>`; for(let ach in agMap) { for(let subj in agMap[ach]) { currentReportDataset.push({"Acharya": ach, "Subject / Class": subj, "Total Lessons": agMap[ach][subj]}); tbody += `<tr><td style="font-weight:bold; color:#E65100;">${ach}</td><td>${subj}</td><td>${translateNumbersToDevanagari(agMap[ach][subj])}</td></tr>`; } } summaryBox.innerHTML = `<div class="summary-card"><h4>Total Lessons</h4><p class="val">${translateNumbersToDevanagari(stat1)}</p></div><div class="summary-card"><h4>Active Acharyas</h4><p class="val">${translateNumbersToDevanagari(stat2)}</p></div>`; }
    else if (repType === "gana_wise" || repType === "gana_class_wise") { currentReportTitleStr = repType === "gana_class_wise" ? "Gana & Class Breakdown Report" : "Gana-wise Breakdown Report"; currentReportColumns = ["Gana", "Acharya", "Subject / Class", "Total Lessons"]; let gMap = {}; logs.forEach(l => { let gStr = l['गणः (Class/Gana)']; if(gStr === "इतरकार्यम्") return; gStr.split(' + ').forEach(g => { if(filters.fGana && g !== filters.fGana) return; if(!gMap[g]) gMap[g] = {}; let achSub = l['आचार्यः (Acharya)'] + "|" + l['विषयः (Subject)']; gMap[g][achSub] = (gMap[g][achSub] || 0) + 1; stat1++; }); }); stat2 = Object.keys(gMap).length; thead = `<tr><th>Gana</th><th>Acharya</th><th>Subject / Class</th><th>Total Lessons</th></tr>`; for(let g in gMap) { for(let item in gMap[g]) { let parts = item.split('|'); currentReportDataset.push({"Gana": g, "Acharya": parts[0], "Subject / Class": parts[1], "Total Lessons": gMap[g][item]}); tbody += `<tr><td style="font-weight:bold; color:#2E7D32;">${g}</td><td>${parts[0]}</td><td>${parts[1]}</td><td>${translateNumbersToDevanagari(gMap[g][item])}</td></tr>`; } } summaryBox.innerHTML = `<div class="summary-card"><h4>Total Lessons</h4><p class="val">${translateNumbersToDevanagari(stat1)}</p></div><div class="summary-card"><h4>Ganas Covered</h4><p class="val">${translateNumbersToDevanagari(stat2)}</p></div>`; }
    else if (repType.startsWith("dept")) { currentReportTitleStr = filters.fDept ? `Academic Report: ${filters.fDept} Department` : "Department-wise Academic Report"; currentReportColumns = ["Department", "Acharya", "Subject", "Total Lessons"]; let dMap = {}; logs.forEach(l => { let vib = "सामान्य"; let ach = l['आचार्यः (Acharya)']; let sub = l['विषयः (Subject)']; (timetableData[ach] || []).forEach(c => { if(c.subject === sub) vib = c.vibhaga; }); if(filters.fDept && vib !== filters.fDept) return; if(!dMap[vib]) dMap[vib] = {}; let combo = ach + "|" + sub; dMap[vib][combo] = (dMap[vib][combo] || 0) + 1; stat1++; }); thead = `<tr><th>Department</th><th>Acharya</th><th>Subject</th><th>Total Lessons</th></tr>`; for(let v in dMap) { for(let item in dMap[v]) { let parts = item.split('|'); currentReportDataset.push({"Department": v, "Acharya": parts[0], "Subject": parts[1], "Total Lessons": dMap[v][item]}); tbody += `<tr><td style="font-weight:bold; color:#AD1457;">${v}</td><td>${parts[0]}</td><td>${parts[1]}</td><td>${translateNumbersToDevanagari(dMap[v][item])}</td></tr>`; } } summaryBox.innerHTML = `<div class="summary-card"><h4>Total Lessons</h4><p class="val">${translateNumbersToDevanagari(stat1)}</p></div>`; }
    else if (repType === "advanced_combined" || repType === "student_class_date") { currentReportTitleStr = "Advanced Combined Log Viewer"; currentReportColumns = ["Date", "Acharya", "Gana", "Subject", "Description", "Attendance Info"]; thead = `<tr><th>Date</th><th>Acharya</th><th>Gana</th><th>Subject</th><th>Description</th><th>Attendance Info</th><th>Action</th></tr>`; logs.forEach(l => { let dt = l.normalizedDate; let isPresText = "-"; if(filters.fStudent) { isPresText = (l['उपस्थिताः (Present)']||"").includes(filters.fStudent) ? "Present" : "Absent"; } else { isPresText = l['उपस्थिताः (Present)']; } currentReportDataset.push({"Date": dt, "Acharya": l['आचार्यः (Acharya)'], "Gana": l['गणः (Class/Gana)'], "Subject": l['विषयः (Subject)'], "Description": l['विवरणम् (Lesson Description)'], "Attendance Info": isPresText}); tbody += `<tr><td>${dt}</td><td style="color:#D35400; font-weight:bold;">${l['आचार्यः (Acharya)']}</td><td>${l['गणः (Class/Gana)']}</td><td style="color:#2E7D32;">${l['विषयः (Subject)']}</td><td>${l['विवरणम् (Lesson Description)']}</td><td style="font-size:0.8rem;">${isPresText}</td><td><button class="btn-primary btn-danger" style="padding: 4px 8px; font-size:0.75rem; margin:0;" onclick="deleteRecord('deleteLog', 'Logs', ${l.rowIdx})">Del</button></td></tr>`; stat1++; }); summaryBox.innerHTML = `<div class="summary-card"><h4>Matching Records</h4><p class="val">${translateNumbersToDevanagari(stat1)}</p></div>`; }
    else if (repType.startsWith('student')) {
        let studentName = filters.fStudent; let expectedClasses = []; let totalExpected = 0, totalAttended = 0;
        logs.forEach(l => { let isExpected = false; let expectedList = getExpectedStudents(l['गणः (Class/Gana)'], l['विषयः (Subject)'], "Unknown", l['आचार्यः (Acharya)']); expectedList.forEach(s => { if(s.name === studentName) isExpected = true; }); if(isExpected) { totalExpected++; let isPresent = (l['उपस्थिताः (Present)'] || "").includes(studentName); if(isPresent) totalAttended++; expectedClasses.push({ date: l.normalizedDate, subj: l['विषयः (Subject)'], ach: l['आचार्यः (Acharya)'], status: isPresent ? "Present" : "Absent" }); } });
        let percent = totalExpected > 0 ? ((totalAttended / totalExpected) * 100).toFixed(2) : 0;
        summaryBox.innerHTML = `<div class="summary-card"><h4>Expected Classes</h4><p class="val">${translateNumbersToDevanagari(totalExpected)}</p></div><div class="summary-card"><h4>Attended (Present)</h4><p class="val" style="color:#2E7D32;">${translateNumbersToDevanagari(totalAttended)}</p></div><div class="summary-card"><h4>Missed (Absent)</h4><p class="val" style="color:#D32F2F;">${translateNumbersToDevanagari(totalExpected - totalAttended)}</p></div><div class="summary-card"><h4>Attendance %</h4><p class="val" style="color:#1565C0;">${translateNumbersToDevanagari(percent)}%</p></div>`;
        if(repType === "student_overall") { currentReportTitleStr = `Overall Attendance Summary: ${studentName}`; currentReportColumns = ["Status", "Count"]; currentReportDataset.push({"Status": "Present", "Count": totalAttended}); currentReportDataset.push({"Status": "Absent", "Count": (totalExpected - totalAttended)}); thead = `<tr><th>Status</th><th>Count</th></tr>`; tbody = `<tr><td>Present ✅</td><td style="color:#2E7D32; font-weight:bold;">${totalAttended}</td></tr><tr><td>Absent ❌</td><td style="color:#D32F2F; font-weight:bold;">${totalExpected - totalAttended}</td></tr>`; } else if (repType === "student_class_wise") { currentReportTitleStr = `Class-wise Attendance: ${studentName}`; currentReportColumns = ["Class / Subject", "Present", "Absent", "Total", "Percentage"]; let subjMap = {}; expectedClasses.forEach(c => { let sKey = c.subj; if(!subjMap[sKey]) subjMap[sKey] = {tot:0, pres:0}; subjMap[sKey].tot++; if(c.status === "Present") subjMap[sKey].pres++; }); thead = `<tr><th>Class / Subject</th><th>Present</th><th>Absent</th><th>Total</th><th>%</th></tr>`; for(let s in subjMap) { let obj = subjMap[s]; let p = ((obj.pres / obj.tot)*100).toFixed(2); currentReportDataset.push({"Class / Subject": s, "Present": obj.pres, "Absent": (obj.tot - obj.pres), "Total": obj.tot, "Percentage": p + "%"}); tbody += `<tr><td style="font-weight:bold; color:#1B5E20;">${s}</td><td style="color:#2E7D32;">${obj.pres}</td><td style="color:#D32F2F;">${obj.tot - obj.pres}</td><td>${obj.tot}</td><td style="font-weight:bold;">${p}%</td></tr>`; } } else if (repType === "student_date_wise") { currentReportTitleStr = `Date-wise Attendance Log: ${studentName}`; currentReportColumns = ["Date", "Subject", "Acharya", "Status"]; expectedClasses.sort((a,b) => b.date.localeCompare(a.date)); thead = `<tr><th>Date</th><th>Subject</th><th>Acharya</th><th>Status</th></tr>`; expectedClasses.forEach(c => { currentReportDataset.push({"Date": c.date, "Subject": c.subj, "Acharya": c.ach, "Status": c.status}); tbody += `<tr><td>${c.date}</td><td>${c.subj}</td><td>${c.ach}</td><td style="font-weight:bold; color:${c.status==='Present'?'#2E7D32':'#D32F2F'}">${c.status}</td></tr>`; }); }
    }
    if(tbody === "") { tbody = `<tr><td colspan="9" style="text-align:center; padding:20px; color:#D32F2F; font-weight:bold;">No records found matching these criteria.</td></tr>`; currentReportDataset = []; document.getElementById('downloadControlsDiv').style.display = 'none'; }
    document.getElementById('reportHeaderTitle').innerText = currentReportTitleStr; document.getElementById('reportTableBody').innerHTML = `<thead>${thead}</thead><tbody>${tbody}</tbody>`; summaryBox.style.display = 'grid'; document.getElementById('reportSnapshotArea').style.display = 'block';
}

function executeDownload() { if(currentReportDataset.length === 0) return alert("No data available to download!"); const format = document.getElementById('exportFormatSelect').value; if(format === 'png') downloadAsPNG(); else if(format === 'excel') downloadAsExcel(); else if(format === 'pdf') downloadAsPDF(); }
function downloadAsPNG() { const btns = document.querySelectorAll('.btn-danger'); btns.forEach(b => b.style.display = 'none'); html2canvas(document.getElementById('reportSnapshotArea'), { backgroundColor: "#FFFFFF", scale: 2 }).then(canvas => { const link = document.createElement('a'); link.download = `VVG_Report_${new Date().toISOString().split('T')[0]}.png`; link.href = canvas.toDataURL('image/png'); link.click(); btns.forEach(b => b.style.display = 'inline-block'); }); }
function downloadAsExcel() { const ws = XLSX.utils.json_to_sheet(currentReportDataset); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "Gurukula_Report"); XLSX.writeFile(wb, `VVG_Report_${new Date().toISOString().split('T')[0]}.xlsx`); }
function downloadAsPDF() { const { jsPDF } = window.jspdf; const doc = new jsPDF(); doc.setFont("helvetica", "bold"); doc.setFontSize(16); doc.text(currentReportTitleStr, 14, 20); doc.setFontSize(10); doc.setFont("helvetica", "normal"); let yPos = 30; currentActiveFiltersArr.forEach(f => { doc.text(f, 14, yPos); yPos += 6; }); const rows = currentReportDataset.map(obj => Object.values(obj)); doc.autoTable({ startY: yPos + 5, head: [currentReportColumns], body: rows, theme: 'grid', headStyles: { fillColor: [46, 125, 50] }, styles: { font: 'helvetica', fontSize: 9 } }); doc.save(`VVG_Report_${new Date().toISOString().split('T')[0]}.pdf`); }

// ----------------------------------------------------
// 🤖 GEMINI AI INTEGRATION (CHAT BOT)
// ----------------------------------------------------
function askGeminiAI() {
    const inputEl = document.getElementById('aiPromptInput'); const prompt = inputEl.value.trim(); if(!prompt) return;
    const chatBox = document.getElementById('aiChatHistory'); const sendBtn = document.getElementById('aiSendBtn');
    chatBox.innerHTML += `<div class="user-msg">👤 ${escapeQuotes(prompt)}</div>`; inputEl.value = "";
    const loadingId = "load_" + Date.now(); chatBox.innerHTML += `<div class="ai-msg loading-msg" id="${loadingId}">🤖 चिन्तयन् अस्ति... (Thinking...)</div>`; chatBox.scrollTop = chatBox.scrollHeight;
    sendBtn.disabled = true; inputEl.disabled = true;
    const formData = new URLSearchParams(); formData.append('action', 'askGemini'); formData.append('prompt', prompt);
    fetch(GOOGLE_SCRIPT_URL, { method: "POST", body: formData })
    .then(res => res.json())
    .then(data => {
        document.getElementById(loadingId).remove();
        if(data.status === "success") { let ans = data.answer.replace(/\*\*(.*?)\*\*/g, '<b>$1</b>').replace(/\*(.*?)\*/g, '<i>$1</i>').replace(/\n/g, '<br>'); chatBox.innerHTML += `<div class="ai-msg">🤖 ${ans}</div>`; } else { chatBox.innerHTML += `<div class="ai-msg" style="background:#FFEBEE; color:#C62828;">❌ Error: ${data.message}</div>`; }
        chatBox.scrollTop = chatBox.scrollHeight; sendBtn.disabled = false; inputEl.disabled = false; inputEl.focus();
    }).catch(err => {
        document.getElementById(loadingId).remove(); chatBox.innerHTML += `<div class="ai-msg" style="background:#FFEBEE; color:#C62828;">❌ Network Error: Could not connect to AI.</div>`; chatBox.scrollTop = chatBox.scrollHeight; sendBtn.disabled = false; inputEl.disabled = false;
    });
}

function toggleFloatingAskAi() {
    const btn = document.getElementById('floatingAskAiBtn');
    const popup = document.getElementById('floatingAskAiPopup');
    const isHidden = popup.style.display === 'none';
    popup.style.display = isHidden ? 'flex' : 'none';
    if (isHidden) {
        const input = document.getElementById('floatingAskAiInput');
        if (input) input.focus();
    }
}

function floatingAskAiSend() {
    const inputEl = document.getElementById('floatingAskAiInput');
    const prompt = inputEl.value.trim(); if(!prompt) return;
    const chatBox = document.getElementById('floatingAskAiHistory');
    const sendBtn = document.querySelector('.floating-ask-ai-send');
    chatBox.innerHTML += `<div class="floating-user-msg">👤 ${escapeQuotes(prompt)}</div>`; inputEl.value = "";
    const loadingId = "load_" + Date.now(); chatBox.innerHTML += `<div class="floating-ai-msg loading-msg" id="${loadingId}">🤖 चिन्तयन् अस्ति... (Thinking...)</div>`; chatBox.scrollTop = chatBox.scrollHeight;
    sendBtn.disabled = true; inputEl.disabled = true;
    const formData = new URLSearchParams(); formData.append('action', 'askGemini'); formData.append('prompt', prompt);
    fetch(GOOGLE_SCRIPT_URL, { method: "POST", body: formData })
    .then(res => res.json())
    .then(data => {
        document.getElementById(loadingId).remove();
        if(data.status === "success") { let ans = data.answer.replace(/\*\*(.*?)\*\*/g, '<b>$1</b>').replace(/\*(.*?)\*/g, '<i>$1</i>').replace(/\n/g, '<br>'); chatBox.innerHTML += `<div class="floating-ai-msg">🤖 ${ans}</div>`; } else { chatBox.innerHTML += `<div class="floating-ai-msg" style="background:#FFEBEE; color:#C62828;">❌ Error: ${data.message}</div>`; }
        chatBox.scrollTop = chatBox.scrollHeight; sendBtn.disabled = false; inputEl.disabled = false; inputEl.focus();
    }).catch(err => {
        document.getElementById(loadingId).remove(); chatBox.innerHTML += `<div class="floating-ai-msg" style="background:#FFEBEE; color:#C62828;">❌ Network Error: Could not connect to AI.</div>`; chatBox.scrollTop = chatBox.scrollHeight; sendBtn.disabled = false; inputEl.disabled = false;
    });
}

function loadCMSDuties() { const ach = document.getElementById('cmsDutyAch').value; const txt = document.getElementById('cmsDutyText'); if(!ach) { txt.value = ""; return; } txt.value = settingsData['Duty_' + ach] || ""; }
function saveCMSDuties() { const ach = document.getElementById('cmsDutyAch').value; const duties = document.getElementById('cmsDutyText').value; if(!ach) return alert("Select Acharya!"); const btn = event.target; const orig = btn.innerText; btn.innerText = "Saving..."; btn.disabled = true; fetch(GOOGLE_SCRIPT_URL, { method: "POST", body: new URLSearchParams({action: 'updateSetting', key: 'Duty_' + ach, value: duties}) }).then(res => res.text()).then(() => { alert("Saved!"); fetchDataFromGoogleSheets(); btn.innerText = orig; btn.disabled = false; }).catch(e => { alert("Error!"); btn.innerText = orig; btn.disabled = false; }); }

// ----------------------------------------------------
// 📑 SATRA AVALOKANAM & PDF GENERATION LOGIC
// ----------------------------------------------------
const charitryaPoints = [
    "१. श्रद्धा – ज्येष्ठानां वचसि प्रामाण्यम्, अनुष्ठानादिषु प्रवृत्तिः ।",
    "२. नीतिमत्ता – सत्यवचनम्, लोभादिदुर्गुणराहित्यम् ।",
    "३. निर्वहणकौशलम् – कर्तृत्वम्, नेतृत्वम् (श्रमसेवादिषु) ।",
    "४. स्वास्थ्यम् - शारीरिकम् ।",
    "५. मानवीयसम्बन्धः – अन्यैः सह हितमितसम्बन्धः ।",
    "६. सेवामनोभावः/प्राणिदया – ज्येष्ठानाम्, अतिथीनाम्, रुग्णानाम्/ गवाम्, ओषधिवनस्पतीनां च ।",
    "७. सक्रियता – शारीरिकः मानसिकः जाड्याभावः ।",
    "८. इन्द्रियसंयमः – ज्ञानेन्द्रियाणां कर्मेन्द्रियाणां सद्विनियोगः ।",
    "९. स्वच्छता, सरलता, सुभगता – शरीरम्, वस्त्रम्, स्थानम्, परिसरः, पुस्तकादि ।",
    "१०. राष्ट्रियप्रज्ञा – स्वदेशीभावः, राष्ट्रप्रेम, सामाजिकस्पन्दः ।",
    "११. योगः/क्रीडा – आसनम्, प्राणायामः, क्रीडायां भागग्रहणम् ।",
    "१२. मनस्सन्तुलनम् - अन्तःकरणभावनाः (सङ्कल्पः, विकल्पः)",
    "१३. एकाग्रता – अध्ययने, जपे, पाठे ।",
    "१४. कलाकौशलम्, प्रतिभा – सङ्गीतम्, चित्रकला इत्यादि ।",
    "१५. जिज्ञासा – पठ्येतरविषयेषु प्रवृत्तिः, विद्वद्भिः सह संवादः ।",
    "१६. सद्विनियोगः – संस्थावस्तूनाम्, परवस्तूनां च ।"
];

function populateGanacharyaDropdown() {
    let html = '<option value="">-- स्वस्य गणं चिनोतु (Select your Gana) --</option>';
    ["तपः", "तेजः", "ओजः", "वर्चः", "प्रेयः", "श्रेयः", "भ्राजः", "यशः"].forEach(g => { html += `<option value="${g}">${g}</option>`; });
    document.getElementById('satraGanaSelect').innerHTML = html;
}

function renderGanacharyaStudents() {
    let gana = document.getElementById('satraGanaSelect').value;
    let container = document.getElementById('ganacharyaStudentsContainer');
    if(!gana) { container.innerHTML = ""; return; }
    
    let filteredStudents = studentsData.filter(s => s.gana === gana);
    let html = `<table class="report-table" style="width:100%;"><thead><tr><th>छात्रः (Student)</th><th>Action</th></tr></thead><tbody>`;
    
    filteredStudents.forEach(st => {
        let isDone = false;
        if (typeof charitryaData !== 'undefined' && charitryaData.length > 0) {
            isDone = charitryaData.some(c => window.matchStudentNames(c.Student || c.student, st.name));
        }
        let btnStr = isDone ? `<button class="btn-primary" style="background:#4CAF50; margin:0; padding:6px 12px; font-size:0.9rem;" onclick="openCharitryaForm('${st.name}', '${gana}')">✅ सम्पादियतु (Edit)</button>` : `<button class="btn-primary" style="background:#F57C00; margin:0; padding:6px 12px; font-size:0.9rem;" onclick="openCharitryaForm('${st.name}', '${gana}')">📝 चारित्र्य-अवलोकनम्</button>`;
        html += `<tr><td style="font-weight:bold; font-size:1.1rem; color:#1B5E20;">${st.name}</td><td>${btnStr}</td></tr>`;
    });
    html += `</tbody></table>`;
    container.innerHTML = html;
}

function renderAdminSatraStudents() {
    let gana = document.getElementById('satraAdminGanaSelect').value;
    let container = document.getElementById('adminSatraStudentsContainer');
    if(!gana) { container.innerHTML = ""; return; }

    let filteredStudents = studentsData.filter(s => s.gana === gana);
    let html = `<table class="report-table" style="width:100%;"><thead><tr><th>छात्रः (Student)</th><th>Action</th></tr></thead><tbody>`;

    filteredStudents.forEach(st => {
        html += `<tr>
            <td style="font-weight:bold; font-size:1.1rem; color:#0D47A1;">${st.name}</td>
            <td>
                <button class="btn-primary" style="background:#0288D1; margin:0; margin-right:10px; padding:8px 15px;" onclick="viewStudentReport('${st.name}', '${gana}')">👁️ View</button>
                <button class="btn-primary" style="background:#E53935; margin:0; padding:8px 15px;" onclick="downloadStudentPDF('${st.name}', '${gana}')">📥 Download PDF</button>
            </td>
        </tr>`;
    });
    html += `</tbody></table>`;
    container.innerHTML = html;
}

function generateReportHTML(studentName, gana) {
    let wrapperStyle = "width: 794px; padding: 45px; box-sizing: border-box; background: white; color: black; font-family: 'Laila', sans-serif; display: flex; flex-direction: column; min-height: 1122px;";

    let page1Html = `
        <div id="pdfPage1" style="${wrapperStyle}">
            <div style="display:flex; align-items:center; justify-content:center; margin-bottom:20px;">
                <img src="logo.png" style="height:90px; margin-right:20px;" alt="Logo" onerror="this.style.display='none'">
                <div style="text-align:center;">
                    <h1 style="color:#1B5E20; margin:0; font-size: 36px;">वेदविज्ञानगुरुकुलम्</h1>
                    <h3 style="color:#424242; margin:5px 0; font-size: 22px;">पराभव-नाम संवत्सरस्य आकलनपत्रम् - 2025-26</h3>
                </div>
            </div>
            <div style="display:flex; justify-content:space-between; margin-bottom:15px; font-weight:bold; font-size:18px;">
                <span>छात्रः : ${studentName}</span>
                <span>गणः : ${gana}</span>
            </div>
    `;
    let academicRows = "";
    avalokanamData.filter(a => window.matchStudentNames(a.Student, studentName)).forEach(av => {
        academicRows += `
        <div style="margin-bottom: 12px; padding-bottom: 10px; border-bottom: 1px solid #E0E0E0;">
            <div style="font-size: 16px; font-weight: bold; color: #2E7D32;">${av.Subject} <span style="font-size: 13px; color: #555; font-weight: normal;">(${av.Acharya})</span></div>
            <div style="display: flex; gap: 25px; font-size: 14px; margin-top: 6px;">
                <div><b>स्वाध्यायपूरणम् (Notes):</b> <span style="color:#D32F2F; font-weight:bold;">${av.Lekhanam || '-'}</span></div>
                <div><b>विषयावधारणम् (Trans.):</b> <span style="color:#D32F2F; font-weight:bold;">${av.Anuvadah || '-'}</span></div>
                <div><b>भागग्रहणम् (Part.):</b> <span style="color:#D32F2F; font-weight:bold;">${av.Sahabhagita || '-'}</span></div>
            </div>
            <div style="font-size: 14px; margin-top: 6px; color: #333;"><b>अभिप्रायः (Remarks):</b> ${av.Tippani || 'No Remark'}</div>
        </div>`;
    });
    if(!academicRows) academicRows = '<div style="padding:15px; text-align:center; color:#757575;">Data Not Found</div>';
    page1Html += academicRows + `
            <div style="display:flex; justify-content:space-between; margin-top: 40px; margin-bottom: 20px; font-weight:bold; font-size:18px;">
                <span>आचार्यः (Acharya)</span>
                <span>गणाचार्यः (Ganacharya)</span>
            </div>
        </div>
    `;

    // PAGE 2 - Charitrya
    let page2Html = `
        <div id="pdfPage2" style="${wrapperStyle} margin-top: 20px;">
            <div style="text-align:center; margin-bottom:20px;">
                <h2 style="color:#1565C0; font-size: 28px;">वैयक्तिक-चारित्र्य-अवलोकनम्</h2>
            </div>
    `;
    
    let evalData = null;
    if (typeof charitryaData !== 'undefined' && charitryaData.length > 0) {
        evalData = charitryaData.find(c => window.matchStudentNames(c.Student || c.student || c.StudentName, studentName));
    }

    charitryaPoints.forEach((point, index) => {
        let qKeyLower = 'q' + (index + 1);
        let qKeyUpper = 'Q' + (index + 1);
        let ans = evalData ? (evalData[qKeyLower] || evalData[qKeyUpper] || "") : "";
        if (!ans || String(ans).trim() === "") ans = "No Remark";
        page2Html += `<div style="margin-bottom: 8px; border-bottom: 1px dashed #E0E0E0; padding-bottom: 5px;">
            <div style="font-weight:bold; color:#1565C0; font-size:13px;">${point}</div>
            <div style="color:black; font-size:13px; margin-top:3px;">${ans}</div>
        </div>`;
    });
    
    page2Html += `
            <div style="display:flex; justify-content:space-between; margin-top: 40px; margin-bottom: 20px; font-weight:bold; font-size:18px;">
                <span>गणाचार्यः (Ganacharya)</span>
                <span>प्रधानाचार्यः (Principal)</span>
            </div>
        </div>
    `;

    return page1Html + page2Html;
}

function viewStudentReport(studentName, gana) {
    const printWindow = window.open('', '_blank');
    printWindow.document.write(`
        <html>
        <head>
            <title>Report Card - ${studentName}</title>
            <link href="https://fonts.googleapis.com/css2?family=Laila:wght@400;600;700&display=swap" rel="stylesheet">
            <style>
                body { background: #525659; display: flex; flex-direction: column; align-items: center; padding: 20px; margin: 0; }
                .page-container { box-shadow: 0 0 10px rgba(0,0,0,0.5); margin-bottom: 20px; }
            </style>
        </head>
        <body>
            <div class="page-container">${generateReportHTML(studentName, gana)}</div>
        </body>
        </html>
    `);
    printWindow.document.close();
}

function downloadStudentPDF(studentName, gana) {
    let btn = event.target;
    btn.innerText = "⏳ Generating...";
    btn.disabled = true;

    const reportDiv = document.createElement('div');
    reportDiv.style.position = 'absolute';
    reportDiv.style.top = '-9999px';
    reportDiv.style.left = '-9999px';
    reportDiv.style.width = '794px';
    reportDiv.innerHTML = generateReportHTML(studentName, gana);
    document.body.appendChild(reportDiv);

    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF('p', 'pt', 'a4');
    const pdfWidth = pdf.internal.pageSize.getWidth();
    const pdfHeight = pdf.internal.pageSize.getHeight();

    Promise.all([
        html2canvas(document.getElementById('pdfPage1'), { scale: 2, useCORS: true, width: 794, windowWidth: 794 }),
        html2canvas(document.getElementById('pdfPage2'), { scale: 2, useCORS: true, width: 794, windowWidth: 794 })
    ]).then(canvases => {
        const imgData1 = canvases[0].toDataURL('image/jpeg', 1.0);
        pdf.addImage(imgData1, 'JPEG', 0, 0, pdfWidth, pdfHeight);
        
        pdf.addPage();
        const imgData2 = canvases[1].toDataURL('image/jpeg', 1.0);
        pdf.addImage(imgData2, 'JPEG', 0, 0, pdfWidth, pdfHeight);
        
        pdf.save(`ReportCard_${studentName}.pdf`);
        document.body.removeChild(reportDiv);
        btn.innerText = "📥 Download PDF";
        btn.disabled = false;
    }).catch(err => {
        alert("Error generating PDF");
        document.body.removeChild(reportDiv);
        btn.innerText = "📥 Download PDF";
        btn.disabled = false;
    });
}
// ----------------------------------------------------
// 🧘‍♂️ CHARITRYA EVALUATION FORM & AUTO-SAVE LOGIC
// ----------------------------------------------------

function openCharitryaForm(studentName, ganaName) {
    document.getElementById('charitryaStudentName').innerText = "छात्रः: " + studentName + " (" + ganaName + ")";
    document.getElementById('charitryaGana').value = ganaName;
    document.getElementById('charitryaModal').setAttribute('data-current-student', studentName);
    
    let html = "";
    charitryaPoints.forEach((point, index) => {
        let qNum = index + 1;
        html += `<div style="background: #FAFAFA; border: 1px solid #E0E0E0; padding: 15px; border-radius: 8px; margin-bottom: 15px;">
            <p style="margin: 0 0 10px 0; font-weight: bold; color: #424242;">${point}</p>
            <textarea id="char_q${qNum}" class="form-control" rows="2" placeholder="आचार्यस्य अभिप्रायः (Remarks)..." oninput="saveCharitryaDraft('${studentName}')"></textarea>
        </div>`;
    });
    document.getElementById('charitryaQuestionsContainer').innerHTML = html;
    document.getElementById('charitryaModal').style.display = 'flex';
    
    if (typeof charitryaData !== 'undefined' && charitryaData.length > 0) {
        let existingRecord = charitryaData.find(c => window.matchStudentNames(c.Student || c.student || c.StudentName, studentName));
        if (existingRecord) {
            for (let i = 1; i <= 16; i++) {
                let inputField = document.getElementById('char_q' + i);
                let val = existingRecord['Q'+i] || existingRecord['q'+i];
                if (inputField && val && val !== '-') {
                    inputField.value = val;
                }
            }
        }
    }
    
    loadCharitryaDraft(studentName);
}

function closeCharitryaModal() { document.getElementById('charitryaModal').style.display = 'none'; }

let draftTimeout;
function saveCharitryaDraft(studentName) {
    clearTimeout(draftTimeout);
    draftTimeout = setTimeout(() => {
        let draftObj = {};
        for(let i=1; i<=16; i++) { draftObj['q'+i] = document.getElementById('char_q'+i).value; }
        localStorage.setItem('charitrya_draft_' + studentName, JSON.stringify(draftObj));
        let statusEl = document.getElementById('draftStatus');
        statusEl.innerText = "💾 Saving..."; statusEl.style.color = "#2E7D32";
        setTimeout(() => statusEl.innerText = "", 2000);
    }, 1000);
}

function loadCharitryaDraft(studentName) {
    let draftStr = localStorage.getItem('charitrya_draft_' + studentName);
    if(draftStr) {
        let draftObj = JSON.parse(draftStr);
        for(let i=1; i<=16; i++) { if(draftObj['q'+i]) document.getElementById('char_q'+i).value = draftObj['q'+i]; }
        document.getElementById('draftStatus').innerText = "📝 Draft Loaded"; document.getElementById('draftStatus').style.color = "#D35400";
    }
}

function submitCharitrya() {
    let studentName = document.getElementById('charitryaModal').getAttribute('data-current-student');
    if(!studentName) studentName = document.getElementById('charitryaStudentName').innerText.replace("छात्रः: ", "").split(" (")[0].trim();
    
    let ganaName = document.getElementById('charitryaGana').value;
    let satraName = document.getElementById('charitryaSatra').value;
    let formData = new URLSearchParams();
    formData.append('action', 'addCharitrya'); formData.append('satra', satraName); formData.append('gana', ganaName); formData.append('ganacharya', currentLoggedIn); formData.append('student', studentName);
    for(let i=1; i<=16; i++) { formData.append('q'+i, document.getElementById('char_q'+i).value); }
    
    let btn = document.getElementById('charitryaSubmitBtn');
    btn.innerText = "समर्प्यते... (Submitting)"; btn.disabled = true;
    
    fetch(GOOGLE_SCRIPT_URL, { method: "POST", body: formData }).then(res => res.text()).then(data => {
        alert("सफलम्! चारीत्र्य-अवलोकनम् रक्षितम्। (Submitted Successfully)");
        localStorage.removeItem('charitrya_draft_' + studentName);
        closeCharitryaModal(); btn.innerText = "समर्पयतु (Submit Evaluation)"; btn.disabled = false;
        fetchDataFromGoogleSheets(); // Refresh data immediately
        renderGanacharyaStudents(); 
    }).catch(err => {
        alert("दोषः जातः! (Error submitting)"); btn.innerText = "समर्पयतु (Submit Evaluation)"; btn.disabled = false;
    });
}

// ----------------------------------------------------
// 📜 VEDA PAREEKSHE (Veda Exam) LOGIC
// ----------------------------------------------------
const pareeksheSubjectsList = [
    { id: "p1", name: "वल्लीत्रयम्", max: 30 }, { id: "p2", name: "अरुण-प्रश्नः", max: 25 },
    { id: "p3", name: "सह वै प्रश्नः", max: 15 }, { id: "p4", name: "चित्तिः", max: 20 },
    { id: "p5", name: "महानारायणोपनिषद्", max: 25 }, { id: "p6", name: "सूक्तानि", max: 20 },
    { id: "p7", name: "उदकशान्तिः (ब्राह्मणभागः)", max: 20 }, { id: "p8", name: "उदकशान्तिः (संहिताभागः)", max: 20 },
    { id: "p9", name: "रुद्र-प्रश्नः", max: 10 }, { id: "p10", name: "नम-प्रश्नः", max: 10 },
    { id: "p11", name: "सन्ध्यावन्दनम् + इतराणि", max: 20 },
    { id: "p12", name: "ब्राह्मणभागः", max: 20 }
];

function setupPareeksheDropdown() {
    let html = '<option value="">-- वेदपाठं चिनोतु (Select Vedapatha) --</option>';
    if (typeof studentsData !== 'undefined' && studentsData.length > 0) {
        let uniqueVedapatha = [...new Set(studentsData.map(s => s.Vedapatha || s.vedapatha || Object.values(s)[3] || Object.values(s)[2]).filter(Boolean))];
        uniqueVedapatha.forEach(v => { 
            if(v && v !== 'Vedapatha' && v !== 'vedapatha') {
                html += `<option value="${v}">${v}</option>`; 
            }
        });
    }
    let acharyaSelect = document.getElementById('pareeksheGanaSelect');
    let adminSelect = document.getElementById('pareeksheAdminGanaSelect');
    if(acharyaSelect) acharyaSelect.innerHTML = html;
    if(adminSelect) adminSelect.innerHTML = html;
}

function renderPareeksheStudents() {
    let vedapatha = document.getElementById('pareeksheGanaSelect').value;
    let container = document.getElementById('pareeksheStudentsContainer');
    if(!vedapatha) { container.innerHTML = ""; return; }
    
    let filtered = studentsData.filter(s => s.vedapatha === vedapatha);
    let html = `<table class="report-table" style="width:100%;"><thead><tr><th>छात्रः (Student)</th><th>Action</th></tr></thead><tbody>`;
    filtered.forEach(st => {
        let btnText = "📝 परीक्षा-अङ्काः";
        let btnColor = "#F57C00";
        let existing = typeof pareeksheData !== 'undefined' ? pareeksheData.find(p => (p.Student || p.student) === st.name && (p.Examiner || p.examiner) === currentLoggedIn) : null;
        if(existing) { btnText = "✅ सम्पादियतु (Edit/Update)"; btnColor = "#4CAF50"; }
        
        html += `<tr><td style="font-weight:bold; font-size:1.1rem; color:#1B5E20;">${st.name}</td>
        <td><button class="btn-primary" style="background:${btnColor}; margin:0; padding:6px 12px; font-size:0.9rem;" onclick="openPareeksheModal('${st.name}', '${vedapatha}')">${btnText}</button></td></tr>`;
    });
    html += `</tbody></table>`;
    container.innerHTML = html;
}

function openPareeksheModal(studentName, vedapathaName) {
    document.getElementById('parStudentName').innerText = studentName;
    document.getElementById('parGana').value = vedapathaName;
    document.getElementById('parExaminerSlot').value = "Examiner 1";
    
    let html = "";
    pareeksheSubjectsList.forEach((sub, i) => {
        html += `<div style="display:flex; align-items:center; justify-content:space-between; background:#FAFAFA; padding:10px; border-radius:5px; border:1px solid #E0E0E0;">
            <label style="display:flex; align-items:center; gap:8px; font-weight:bold; color:#333; cursor:pointer; margin:0;">
                <input type="checkbox" id="chk_${sub.id}" style="width:18px; height:18px;" onchange="toggleParSubject('${sub.id}')"> ${sub.name} (Max ${sub.max})
            </label>
            <input type="number" id="mark_${sub.id}" class="form-control" style="width:80px; margin:0; display:none;" max="${sub.max}" min="0" value="0" oninput="calcPareeksheTotal()">
        </div>`;
    });
    document.getElementById('parSubjectsContainer').innerHTML = html;
    loadPareeksheDataForSlot();
    document.getElementById('pareeksheModal').style.display = 'flex';
}

function loadPareeksheDataForSlot() {
    let studentName = document.getElementById('parStudentName').innerText;
    let slot = document.getElementById('parExaminerSlot').value;
    
    document.getElementById('parAbhivyakti').value = 0;
    document.getElementById('parUchcharane').value = 0;
    document.getElementById('parRemarks').value = "";
    pareeksheSubjectsList.forEach(sub => {
        let chk = document.getElementById('chk_' + sub.id);
        let markInput = document.getElementById('mark_' + sub.id);
        if(chk) chk.checked = false;
        if(markInput) { markInput.value = 0; markInput.style.display = 'none'; }
    });

    if(typeof pareeksheData !== 'undefined') {
        let existing = pareeksheData.find(p => String(p.Student || p.student).trim() === String(studentName).trim() && String(p.Examiner || p.examiner).trim().toLowerCase() === String(slot).trim().toLowerCase());
        if(existing) {
            document.getElementById('parAbhivyakti').value = existing.Abhivyakti || existing.abhivyakti || 0;
            document.getElementById('parUchcharane').value = existing.Uchcharane || existing.uchcharane || 0;
            document.getElementById('parRemarks').value = existing.Remarks || existing.remarks || "";
            let subs = [];
            try { subs = JSON.parse(existing.Subjects_JSON || existing.subjects_json || '[]'); } catch(e) {}
            subs.forEach(s => {
                let subObj = pareeksheSubjectsList.find(ps => ps.name === s.name);
                if(subObj) {
                    document.getElementById('chk_' + subObj.id).checked = true;
                    let markInput = document.getElementById('mark_' + subObj.id);
                    markInput.value = s.obtained || 0;
                    markInput.style.display = 'block';
                }
            });
        }
    }
    calcPareeksheTotal();
}

function toggleParSubject(subId) {
    let chk = document.getElementById('chk_' + subId);
    let markInput = document.getElementById('mark_' + subId);
    markInput.style.display = chk.checked ? 'block' : 'none';
    if(!chk.checked) markInput.value = 0;
    calcPareeksheTotal();
}

function calcPareeksheTotal() {
    let totalObtained = 0;
    let totalMax = 30;
    
    pareeksheSubjectsList.forEach(sub => {
        let chk = document.getElementById('chk_' + sub.id);
        if(chk && chk.checked) {
            totalMax += sub.max;
            let val = parseFloat(document.getElementById('mark_' + sub.id).value) || 0;
            totalObtained += val;
        }
    });
    
    let ab = parseFloat(document.getElementById('parAbhivyakti').value) || 0;
    let uc = parseFloat(document.getElementById('parUchcharane').value) || 0;
    totalObtained += (ab + uc);
    
    let percentage = ((totalObtained / totalMax) * 100).toFixed(2);
    
    document.getElementById('parTotalMarks').innerText = totalObtained;
    document.getElementById('parMaxMarks').innerText = totalMax;
    document.getElementById('parPercentage').innerText = percentage;
}

function submitPareekshe() {
    let studentName = document.getElementById('parStudentName').innerText;
    let vedapatha = document.getElementById('parGana').value; 
    let abhivyakti = document.getElementById('parAbhivyakti').value || 0;
    let uchcharane = document.getElementById('parUchcharane').value || 0;
    let remarks = document.getElementById('parRemarks').value || "";
    let total = document.getElementById('parTotalMarks').innerText;
    let max = document.getElementById('parMaxMarks').innerText;
    let percentage = document.getElementById('parPercentage').innerText;

    let subjectsData = [];
    pareeksheSubjectsList.forEach(sub => {
        let chk = document.getElementById('chk_' + sub.id);
        if(chk && chk.checked) {
            subjectsData.push({
                name: sub.name, max: sub.max, obtained: document.getElementById('mark_' + sub.id).value || 0
            });
        }
    });

    let formData = new URLSearchParams();
    formData.append('action', 'addVedaPareekshe'); formData.append('student', studentName); formData.append('vedapatha', vedapatha);
    let slot = document.getElementById('parExaminerSlot').value;
    formData.append('examiner', slot); formData.append('abhivyakti', abhivyakti); formData.append('uchcharane', uchcharane);
    formData.append('remarks', remarks); formData.append('total', total); formData.append('max', max);
    formData.append('percentage', percentage); formData.append('subjectsData', JSON.stringify(subjectsData));

    let btn = document.getElementById('parSubmitBtn');
    btn.innerText = "समर्प्यते... (Submitting)"; btn.disabled = true;

    fetch(GOOGLE_SCRIPT_URL, { method: "POST", body: formData }).then(res => res.json()).then(data => {
        alert("सफलम्! परीक्षा-अङ्काः रक्षिताः। (Marks Submitted Successfully)");
        document.getElementById('pareeksheModal').style.display = 'none';
        btn.innerText = "समर्पयतु (Submit Marks)"; btn.disabled = false;
        fetchDataFromGoogleSheets(); 
    }).catch(err => {
        alert("दोषः जातः! (Error submitting data)");
        btn.innerText = "समर्पयतु (Submit Marks)"; btn.disabled = false;
    });
}

function renderAdminPareekshe() {
    let vedapatha = document.getElementById('pareeksheAdminGanaSelect').value;
    let container = document.getElementById('adminPareeksheContainer');
    if(!vedapatha) { container.innerHTML = ""; return; }

    let filtered = studentsData.filter(s => s.vedapatha === vedapatha);
    let html = `<div style="background:#E3F2FD; padding:20px; border-radius:8px; border:1px solid #90CAF9; text-align:center;">
        <h4 style="margin-top:0; color:#1565C0;">${vedapatha} - वेदपाठ-समूहः (Total Students: ${filtered.length})</h4>
        <p style="color:#555; font-size:0.9rem; margin-bottom:15px;">अस्मिन् समूहे सर्वेषां छात्राणां अङ्काः पश्यन्तु अथवा डाउनलोड् कुर्वन्तु।</p>
        <div style="display:flex; justify-content:center; gap:15px; flex-wrap:wrap; margin-bottom:15px;">
            <button class="btn-primary" style="background:#0288D1; margin:0;" onclick="viewPareeksheGroup('${vedapatha}', 1)">👁️ View (परीक्षकः १)</button>
            <button class="btn-primary" style="background:#E53935; margin:0;" onclick="downloadPareeksheGroupPDF('${vedapatha}', 1)">📥 Download PDF (परीक्षकः १)</button>
        </div>
        <div style="display:flex; justify-content:center; gap:15px; flex-wrap:wrap;">
            <button class="btn-primary" style="background:#00796B; margin:0;" onclick="viewPareeksheGroup('${vedapatha}', 2)">👁️ View (परीक्षकः २)</button>
            <button class="btn-primary" style="background:#D84315; margin:0;" onclick="downloadPareeksheGroupPDF('${vedapatha}', 2)">📥 Download PDF (परीक्षकः २)</button>
        </div>
    </div>`;
    container.innerHTML = html;
}

function generatePareeksheGroupHTML(vedapatha, examinerNum) {
    let filteredStudents = studentsData.filter(s => s.vedapatha === vedapatha);
    let html = `<div style="width: 794px; padding: 40px; background: white; color: black; font-family: 'Laila', sans-serif;">
        <div style="display:flex; align-items:center; justify-content:center; margin-bottom:20px; border-bottom: 2px solid #2E7D32; padding-bottom: 15px;">
            <img src="logo.png" style="height:90px; margin-right:20px;" alt="Logo" onerror="this.style.display='none'">
            <div style="text-align:center;">
                <h1 style="color:#1B5E20; font-size:32px; margin:0;">वेदविज्ञानगुरुकुलम्</h1>
                <h2 style="color:#1565C0; font-size:24px; margin:10px 0;">वेद-परीक्षा - ${vedapatha}</h2>
                <h3 style="color:#424242; font-size:20px; margin:0;">परीक्षकः : ______________________</h3>
            </div>
        </div>`;

    filteredStudents.forEach((st) => {
        let evalData = null;
        if(typeof pareeksheData !== 'undefined') {
            let expectedSlot = ("Examiner " + examinerNum).toLowerCase().trim();
            evalData = pareeksheData.find(p => {
                let dbStudent = String(p.Student || p.student || p.studentname || "").trim();
                let dbExaminer = String(p.Examiner || p.examiner || "").toLowerCase().trim();
                return dbStudent === String(st.name).trim() && dbExaminer === expectedSlot;
            });
        }
        
        html += `<div style="border: 2px solid #A5D6A7; border-radius: 8px; padding: 15px; margin-bottom: 25px; page-break-inside: avoid;">
            <div style="display:flex; justify-content:space-between; border-bottom: 1px dashed #CCC; padding-bottom:10px; margin-bottom:10px;">
                <span style="font-size:20px; font-weight:bold; color:#D32F2F;">छात्रः : ${st.name}</span>
            </div>`;

        if(evalData) {
            let subs = [];
            try { subs = JSON.parse(evalData.Subjects_JSON || evalData.subjects_json || '[]'); } catch(e) {}
            html += `<table style="width:100%; border-collapse:collapse; text-align:left; font-size:15px;" border="1">
                <tr style="background:#E8F5E9;"><th style="padding:8px;">विषयः (Subject)</th><th style="padding:8px; width:80px;">Max</th><th style="padding:8px; width:100px;">Obtained</th></tr>
                <tr><td style="padding:8px;">अभिव्यक्ति-सामर्थ्यम्</td><td style="padding:8px;">10</td><td style="padding:8px; font-weight:bold;">${evalData.Abhivyakti || evalData.abhivyakti}</td></tr>
                <tr><td style="padding:8px;">उच्चारणम्</td><td style="padding:8px;">20</td><td style="padding:8px; font-weight:bold;">${evalData.Uchcharane || evalData.uchcharane}</td></tr>`;
            
            subs.forEach(s => { html += `<tr><td style="padding:8px;">${s.name}</td><td style="padding:8px;">${s.max}</td><td style="padding:8px; font-weight:bold;">${s.obtained}</td></tr>`; });

            html += `<tr style="background:#FFF3E0; font-weight:bold; font-size:16px;">
                <td style="padding:8px; text-align:right;">Total & Percentage:</td>
                <td style="padding:8px;">${evalData.Max || evalData.max}</td>
                <td style="padding:8px; color:#E65100;">${evalData.Total || evalData.total} (${evalData.Percentage || evalData.percentage}%)</td>
            </tr></table>
            <p style="margin-top:12px; font-size:15px; color:#333;"><b>अभिप्रायः (Remarks):</b> ${evalData.Remarks || evalData.remarks || 'No remarks'}</p>`;
        } else {
            html += `<p style="color:#757575; font-style:italic; font-size:15px;">अस्य छात्रस्य अङ्काः न प्रविष्टाः (Marks not entered yet).</p>`;
        }
        html += `</div>`;
    });
    html += `</div>`;
    return html;
}

function viewPareeksheGroup(vedapatha, examinerNum) {
    const printWindow = window.open('', '_blank');
    printWindow.document.write(`
        <html><head>
        <title>Veda Pareekshe - ${vedapatha} (Examiner ${examinerNum})</title>
        <link href="https://fonts.googleapis.com/css2?family=Laila:wght@400;600;700&display=swap" rel="stylesheet">
        </head>
        <body style="background:#525659; display:flex; justify-content:center; padding:20px; margin:0;">
            <div style="box-shadow: 0 0 15px rgba(0,0,0,0.6);">${generatePareeksheGroupHTML(vedapatha, examinerNum)}</div>
        </body></html>
    `);
    printWindow.document.close();
}

function downloadPareeksheGroupPDF(vedapatha, examinerNum) {
    let btn = event.target; let originalText = btn.innerText; btn.innerText = "⏳ Generating PDF..."; btn.disabled = true;

    const reportDiv = document.createElement('div');
    reportDiv.style.position = 'absolute'; reportDiv.style.top = '0px'; reportDiv.style.left = '0px'; reportDiv.style.width = '794px'; 
    reportDiv.style.zIndex = '-1000'; reportDiv.style.opacity = '0';
    reportDiv.innerHTML = generatePareeksheGroupHTML(vedapatha, examinerNum);
    document.body.appendChild(reportDiv);

    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF('p', 'pt', 'a4');
    const pdfWidth = pdf.internal.pageSize.getWidth();
    const pdfHeight = pdf.internal.pageSize.getHeight();

    html2canvas(reportDiv.firstElementChild, { scale: 2, useCORS: true, width: 794, windowWidth: 794 }).then(canvas => {
        const imgData = canvas.toDataURL('image/jpeg', 1.0);
        let imgHeight = (canvas.height * pdfWidth) / canvas.width;
        let heightLeft = imgHeight; let position = 0;
        pdf.addImage(imgData, 'JPEG', 0, position, pdfWidth, imgHeight); heightLeft -= pdfHeight;
        while (heightLeft > 0) {
            position = heightLeft - imgHeight; pdf.addPage(); pdf.addImage(imgData, 'JPEG', 0, position, pdfWidth, imgHeight); heightLeft -= pdfHeight;
        }
        pdf.save(`VedaPareekshe_${vedapatha}_Examiner${examinerNum}.pdf`);
        document.body.removeChild(reportDiv); btn.innerText = originalText; btn.disabled = false;
    }).catch(err => {
        alert("Error generating PDF. Please try again."); document.body.removeChild(reportDiv); btn.innerText = originalText; btn.disabled = false;
    });
}

window.downloadPradarshiniPDF = function() {
    const dateInput = selectedPradarshiniDate || new Date().toISOString().split('T')[0];
    const btn = document.getElementById('btnDownloadBoardPDF');
    if (btn) {
        const originalText = btn.innerText;
        btn.innerText = "⏳ Generating...";
        btn.disabled = true;
    }
    if (!dateInput) {
        alert("कृपया दिनाङ्कं चिनोतु! (Please select a date)");
        if (btn) { btn.innerText = originalText; btn.disabled = false; }
        return;
    }

    const sanskritDate = getSanskritDayAndDate(dateInput);
    const reportDiv = document.createElement('div');
    reportDiv.id = 'pradarshiniPDFContent';
    reportDiv.style.position = 'absolute';
    reportDiv.style.top = '-9999px';
    reportDiv.style.left = '-9999px';
    reportDiv.style.width = '740px';
    reportDiv.style.background = 'white';
    reportDiv.style.color = 'black';
    reportDiv.style.fontFamily = "'Laila', sans-serif";
    reportDiv.style.fontSize = '10.5px';
    reportDiv.style.padding = '20px';
    reportDiv.style.boxSizing = 'border-box';
    reportDiv.style.overflow = 'hidden';

    let tableHtml = `
        <div style="text-align: center; margin-bottom: 15px; border-bottom: 2px solid #000; padding-bottom: 10px;">
            <h2 style="margin: 0; font-size: 17px; font-weight: bold;">वेदविज्ञानगुरुकुलम् — पाठोल्लेख-प्रदर्शिनी</h2>
            <p style="margin: 5px 0 0 0; font-size: 12px;">${sanskritDate}</p>
        </div>
        <table style="width: 100%; border-collapse: collapse; font-size: 10.5px; table-layout: fixed;">
            <thead>
                <tr style="background: #000; color: #fff;">
                    <th style="width: 17%; padding: 6px 4px; border: 1px solid #000; text-align: center;">आचार्यः</th>
                    <th style="width: 83%; padding: 6px 4px; border: 1px solid #000; text-align: center;">पाठाः तथा दायित्वानि</th>
                </tr>
            </thead>
            <tbody>`;

    for (let ach in acharyaPasswords) {
        let classes = (timetableData[ach] || []).filter(c => c.gana !== "इतरकार्यम्");
        classes.sort((a, b) => (a.time || "").localeCompare(b.time || ""));
        let dutyStr = settingsData['Duty_' + ach] || "";
        let duties = dutyStr.split(',').map(d => d.trim()).filter(Boolean);

        let hasItems = classes.length > 0 || duties.length > 0;

        tableHtml += `<tr>
            <td style="padding: 6px 4px; border: 1px solid #000; vertical-align: top; font-weight: bold; text-align: center; background: #fafafa;">${ach}</td>
            <td style="padding: 6px 4px; border: 1px solid #000; vertical-align: top;">`;

        if (!hasItems) {
            tableHtml += `<span style="color: #666; font-style: italic;">अस्मिन् दिने पाठाः न सन्ति (No classes assigned)</span>`;
        } else {
            let itemsHtml = `<div style="display: flex; flex-wrap: wrap; gap: 4px;">`;

            classes.forEach(cls => {
                let log = fetchedLogs.find(l => l.normalizedDate === dateInput && l['आचार्यः (Acharya)'] === ach && l['विषयः (Subject)'] === cls.subject);
                let timeStr = cls.time ? `${cls.time} ` : '';
                let subjectStr = `${cls.subject} (${cls.gana})`;

                let statusText, statusClass;
                if (log) {
                    let attendance = log['उपस्थिताः (Present)'] || "";
                    let desc = log['विवरणम् (Lesson Description)'] || "";
                    if (desc.includes("रद्दु") || desc.includes("तगोंदिल्ल") || desc.includes("Cancelled") || attendance === "0" || attendance.includes("रद्दम्")) {
                        statusText = "[✗ न जातः]";
                        statusClass = "style='background-color: #FFEBEE; color: #C62828; border: 1px solid #E53935;'";
                    } else {
                        statusText = "[✓ सम्पन्नम्]";
                        statusClass = "style='background-color: #E8F5E9; color: #1B5E20; border: 1px solid #4CAF50;'";
                    }
                } else {
                    statusText = "[— नास्ति]";
                    statusClass = "style='background-color: #FFFDE7; color: #B76E00; border: 1px solid #FBC02D;'";
                }

                itemsHtml += `<span ${statusClass} style="display: inline-block; padding: 3px 6px; font-size: 9.5px; max-width: 100%; box-sizing: border-box; white-space: normal; word-break: break-word;">${timeStr}${subjectStr} ${statusText}</span>`;
            });

            duties.forEach(duty => {
                let dutyLog = fetchedLogs.find(l => l.normalizedDate === dateInput && l['आचार्यः (Acharya)'] === ach && l['विषयः (Subject)'] === duty);
                let statusText = dutyLog ? "[✓ सम्पन्नम्]" : "[— नास्ति]";
                let statusClass = dutyLog
                    ? "style='background-color: #E8F5E9; color: #1B5E20; border: 1px solid #4CAF50;'"
                    : "style='background-color: #FFFDE7; color: #B76E00; border: 1px dashed #FBC02D;'";

                itemsHtml += `<span ${statusClass} style="display: inline-block; padding: 3px 6px; font-size: 9.5px; max-width: 100%; box-sizing: border-box; white-space: normal; word-break: break-word;">${duty} (दायित्वम्) ${statusText}</span>`;
            });

            itemsHtml += `</div>`;
            tableHtml += itemsHtml;
        }

        tableHtml += `</td></tr>`;
    }

    tableHtml += `
            </tbody>
        </table>
    `;

    reportDiv.innerHTML = tableHtml;
    document.body.appendChild(reportDiv);

    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF('p', 'pt', 'a4');
    const pdfWidth = pdf.internal.pageSize.getWidth();
    const pdfHeight = pdf.internal.pageSize.getHeight();
    const margin = 20;
    const usableWidth = pdfWidth - 2 * margin;
    const usableHeight = pdfHeight - 2 * margin;

    html2canvas(reportDiv, { scale: 2, useCORS: true, width: 740, windowWidth: 740, backgroundColor: '#ffffff' }).then(canvas => {
        const imgData = canvas.toDataURL('image/jpeg', 1.0);
        let imgHeight = (canvas.height * usableWidth) / canvas.width;
        let heightLeft = imgHeight;
        let position = margin;

        pdf.addImage(imgData, 'JPEG', margin, position, usableWidth, imgHeight);
        heightLeft -= usableHeight;

        while (heightLeft > 0) {
            position = margin - (imgHeight - heightLeft);
            pdf.addPage();
            pdf.addImage(imgData, 'JPEG', margin, position, usableWidth, imgHeight);
            heightLeft -= usableHeight;
        }

        pdf.save(`Pathollekh_Board_${dateInput}.pdf`);
        document.body.removeChild(reportDiv);
        btn.innerText = originalText;
        btn.disabled = false;
    }).catch(err => {
        alert("Error generating PDF. Please try again.");
        document.body.removeChild(reportDiv);
        btn.innerText = originalText;
        btn.disabled = false;
    });
};

// ============================================================
// EXAM DEPARTMENT (परीक्षा-विभागः) - Unified Exam Hub
// ============================================================

// Sabha configuration with years
const EXAM_SABHAS = [
    { id: 'vijaya', label: 'विजयसभा', year: '2026', icon: '🏆', hasData: true },
    { id: 'sankranti', label: 'सङ्क्रान्तिसभा', year: '2027', icon: '☀️', hasData: false },
    { id: 'yugadi', label: 'युगादिसभा', year: '2027', icon: '🌅', hasData: false }
];

function renderExamDeptLevel1() {
    const container = document.getElementById('examDeptContent');
    if (!container) return;
    
    container.innerHTML = `
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 20px; margin-top: 10px;">
            ${EXAM_SABHAS.map(sabha => `
                <div class="card" style="cursor: pointer; transition: transform 0.2s, box-shadow 0.2s; min-height: 200px; display: flex; flex-direction: column; justify-content: center; align-items: center; text-align: center; padding: 32px;"
                     onclick="renderExamDeptLevel2('${sabha.id}')"
                     onmouseover="this.style.transform='translateY(-4px)'; this.style.boxShadow='var(--shadow-medium)'"
                     onmouseout="this.style.transform='translateY(0)'; this.style.boxShadow='var(--shadow-soft)'">
                    <div style="font-size: 4rem; margin-bottom: 16px;">${sabha.icon}</div>
                    <h3 style="color: var(--primary-brand); font-family: 'Playfair Display', serif; margin: 0 0 8px 0; font-size: 1.8rem;">${sabha.label}</h3>
                    <span class="badge badge-gana" style="font-size: 0.9rem; padding: 8px 16px; background: ${sabha.hasData ? 'rgba(46,125,50,0.1)' : 'rgba(217,93,22,0.1)'}; color: ${sabha.hasData ? '#2E7D32' : 'var(--secondary-accent)'}; border-color: ${sabha.hasData ? '#2E7D32' : 'var(--secondary-accent)'};">
                        ${sabha.hasData ? 'परिणाम उपलब्ध' : 'शीघ्रमेव आगमिष्यति'}
                    </span>
                </div>
            `).join('')}
        </div>
    `;
}

function renderExamDeptLevel2(sabhaId) {
    const sabha = EXAM_SABHAS.find(s => s.id === sabhaId);
    if (!sabha) return;
    
    const container = document.getElementById('examDeptContent');
    if (!container) return;
    
    updateExamDeptBreadcrumb([
        { label: 'परीक्षा-विभागः', action: 'renderExamDeptLevel1()' },
        { label: sabha.label, action: `renderExamDeptLevel2('${sabhaId}')` }
    ]);
    
    const yearLabel = `${sabha.label} ${sabha.year}`;
    
    container.innerHTML = `
        <div style="display: flex; justify-content: center; margin-bottom: 24px;">
            <div class="card" style="cursor: ${sabha.hasData ? 'pointer' : 'default'}; transition: transform 0.2s, box-shadow 0.2s; min-width: 320px; text-align: center; padding: 40px 32px;"
                 ${sabha.hasData ? `onclick="renderExamDeptLevel3('${sabhaId}')"` : ''}
                 onmouseover="${sabha.hasData ? "this.style.transform='translateY(-4px)'; this.style.boxShadow='var(--shadow-medium)'" : ''}"
                 onmouseout="${sabha.hasData ? "this.style.transform='translateY(0)'; this.style.boxShadow='var(--shadow-soft)'" : ''}">
                <div style="font-size: 3rem; margin-bottom: 16px;">${sabha.icon}</div>
                <h3 style="color: var(--primary-brand); font-family: 'Playfair Display', serif; margin: 0 0 8px 0; font-size: 2rem;">${yearLabel}</h3>
                <span class="badge badge-gana" style="font-size: 0.9rem; padding: 8px 16px; background: ${sabha.hasData ? 'rgba(46,125,50,0.1)' : 'rgba(217,93,22,0.1)'}; color: ${sabha.hasData ? '#2E7D32' : 'var(--secondary-accent)'}; border-color: ${sabha.hasData ? '#2E7D32' : 'var(--secondary-accent)'};">
                    ${sabha.hasData ? 'क्लिक कुर्वन्तु परिणामाणि पश्यतुम्' : 'शीघ्रमेव आगमिष्यति'}
                </span>
                ${!sabha.hasData ? `
                    <p style="margin-top: 16px; color: var(--text-muted); font-size: 0.9rem;">शास्त्रपरीक्षा-विवरणम् शीघ्रमेव अत्र उपलप्स्यते।</p>
                ` : ''}
            </div>
        </div>
    `;
}

function renderExamDeptLevel3(sabhaId) {
    const sabha = EXAM_SABHAS.find(s => s.id === sabhaId);
    if (!sabha || !sabha.hasData) return;
    
    const container = document.getElementById('examDeptContent');
    if (!container) return;
    
    updateExamDeptBreadcrumb([
        { label: 'परीक्षा-विभागः', action: 'renderExamDeptLevel1()' },
        { label: sabha.label, action: `renderExamDeptLevel2('${sabhaId}')` },
        { label: `${sabha.label} ${sabha.year}`, action: null }
    ]);
    
    // Load and display Veda Pareekshe results
    renderExamResults(sabhaId);
}

function updateExamDeptBreadcrumb(items) {
    const breadcrumb = document.getElementById('examDeptBreadcrumb');
    if (!breadcrumb) return;
    
    breadcrumb.innerHTML = items.map((item, idx) => `
        ${idx > 0 ? '<span style="color: var(--text-light); margin: 0 8px;">▸</span>' : ''}
        ${item.action ? 
            `<button class="btn-outline" style="padding: 4px 12px; font-size: 0.8rem; min-height: auto; background: none; border-color: var(--border-light); color: var(--primary-brand);" onclick="${item.action}">${item.label}</button>` :
            `<span style="color: var(--text-dark); font-weight: 600;">${item.label}</span>`
        }
    `).join('');
}

function renderExamResults(sabhaId) {
    const container = document.getElementById('examDeptContent');
    if (!container) return;
    
    const results = pareeksheData || [];
    
    if (results.length === 0) {
        container.innerHTML = `
            <div class="card" style="text-align: center; padding: 60px 20px;">
                <div style="font-size: 4rem; margin-bottom: 20px;">📜</div>
                <h3 style="color: var(--primary-brand); margin: 0 0 12px 0;">कोऽपि परीक्षा-फलं न लब्धम्</h3>
                <p style="color: var(--text-muted); margin: 0;">परीक्षा-दत्तांशः अद्यापि अपलोड न कृतम्।</p>
            </div>
        `;
        return;
    }
    
    // Show Veda-Gana selection (Level 4)
    renderExamVedaGanas(sabhaId, results);
}

function renderExamVedaGanas(sabhaId, results) {
    const container = document.getElementById('examDeptContent');
    if (!container) return;
    
    const sabha = EXAM_SABHAS.find(s => s.id === sabhaId);
    
    // Extract unique Vedapatha from results
    const vedapathaMap = {};
    results.forEach(r => {
        const vedapatha = r.Vedapatha || r.vedapatha || r.VedaPatha || r.vedapatha_name || 'अन्यः';
        const studentName = r.Student || r.student || r.StudentName || 'Unknown';
        if (!vedapathaMap[vedapatha]) {
            vedapathaMap[vedapatha] = { students: new Set(), exams: [] };
        }
        vedapathaMap[vedapatha].students.add(studentName);
        vedapathaMap[vedapatha].exams.push(r);
    });
    
    updateExamDeptBreadcrumb([
        { label: 'परीक्षा-विभागः', action: 'renderExamDeptLevel1()' },
        { label: sabha.label, action: `renderExamDeptLevel2('${sabhaId}')` },
        { label: `${sabha.label} ${sabha.year}`, action: `renderExamDeptLevel3('${sabhaId}')` },
        { label: 'वेद-गणाः (Veda-Ganas)', action: null }
    ]);
    
    const vedapathaEntries = Object.entries(vedapathaMap).sort((a, b) => b[1].students.size - a[1].students.size);
    
    container.innerHTML = `
        <div class="card">
            <h4 style="color: var(--primary-brand); margin: 0 0 20px 0; font-family: 'Playfair Display', serif; border-bottom: 2px solid var(--success-green); padding-bottom: 8px;">
                ${sabha.label} ${sabha.year} — वेद-गणाः (${vedapathaEntries.length} वेदपाठाः)
            </h4>
            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 16px;">
                ${vedapathaEntries.map(([vedapatha, data]) => `
                    <div class="card" style="cursor: pointer; transition: transform 0.2s, box-shadow 0.2s; padding: 24px; text-align: center;"
                         onclick="renderExamVedaGanaStudents('${escapeQuotes(sabhaId)}', '${escapeQuotes(vedapatha)}')"
                         onmouseover="this.style.transform='translateY(-4px)'; this.style.boxShadow='var(--shadow-medium)'"
                         onmouseout="this.style.transform='translateY(0)'; this.style.boxShadow='var(--shadow-soft)'">
                        <div style="font-size: 3rem; margin-bottom: 12px;">📖</div>
                        <h4 style="color: var(--primary-brand); font-family: 'Playfair Display', serif; margin: 0 0 8px 0;">${vedapatha}</h4>
                        <span class="badge badge-gana" style="font-size: 0.85rem; padding: 6px 12px;">
                            ${data.students.size} छात्राः • ${data.exams.length} प्रविष्टयः
                        </span>
                    </div>
                `).join('')}
            </div>
        </div>
    `;
}

function renderExamVedaGanaStudents(sabhaId, vedapatha) {
    const container = document.getElementById('examDeptContent');
    if (!container) return;
    
    const sabha = EXAM_SABHAS.find(s => s.id === sabhaId);
    const results = (pareeksheData || []).filter(r => {
        const rVedapatha = r.Vedapatha || r.vedapatha || r.VedaPatha || r.vedapatha_name || 'अन्यः';
        return rVedapatha === vedapatha;
    });
    
    if (results.length === 0) {
        container.innerHTML = `
            <div class="card" style="text-align: center; padding: 60px 20px;">
                <div style="font-size: 4rem; margin-bottom: 20px;">📜</div>
                <h3 style="color: var(--primary-brand); margin: 0 0 12px 0;">कोऽपि परीक्षा-फलं न लब्धम्</h3>
                <p style="color: var(--text-muted); margin: 0;">${vedapatha} कृते दत्तांशः न लब्धाः।</p>
            </div>
        `;
        return;
    }
    
    updateExamDeptBreadcrumb([
        { label: 'परीक्षा-विभागः', action: 'renderExamDeptLevel1()' },
        { label: sabha.label, action: `renderExamDeptLevel2('${sabhaId}')` },
        { label: `${sabha.label} ${sabha.year}`, action: `renderExamDeptLevel3('${sabhaId}')` },
        { label: 'वेद-गणाः', action: `renderExamVedaGanas('${sabhaId}')` },
        { label: vedapatha, action: null }
    ]);
    
    // Group by student
    const studentResults = {};
    results.forEach(r => {
        const studentName = r.Student || r.student || r.StudentName || 'Unknown';
        if (!studentResults[studentName]) studentResults[studentName] = [];
        studentResults[studentName].push(r);
    });
    
    // Calculate average percentage for each student and sort
    const sortedStudents = Object.entries(studentResults).map(([studentName, exams]) => {
        let totalObtained = 0, totalMax = 0;
        exams.forEach(e => {
            // Case-insensitive fallback for marks
            const obtained = parseFloat(e.Total || e.total || e.Obtained || e.obtained || e.Total_Obtained || e.total_obtained || e.Marks || e.marks || e.Obtained_Marks || e.obtained_marks || 0);
            const max = parseFloat(e.Max || e.max || e.Max_Marks || e.max_marks || 100);
            if (!isNaN(obtained) && !isNaN(max) && max > 0) {
                totalObtained += obtained;
                totalMax += max;
            }
        });
        const avgPct = totalMax > 0 ? Math.round((totalObtained / totalMax) * 100) : 0;
        return { studentName, exams, avgPct, totalObtained, totalMax };
    }).sort((a, b) => b.avgPct - a.avgPct); // Sort by highest average % first
    
    container.innerHTML = `
        <div class="card">
            <h4 style="color: var(--primary-brand); margin: 0 0 20px 0; font-family: 'Playfair Display', serif; border-bottom: 2px solid var(--success-green); padding-bottom: 8px;">
                ${sabha.label} ${sabha.year} — ${vedapatha} (${sortedStudents.length} छात्राः)
            </h4>
            <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(350px, 1fr)); gap: 16px;">
                ${sortedStudents.map(({ studentName, exams, avgPct, totalObtained, totalMax }) => {
                    const pctClass = avgPct >= 75 ? 'attendance-good' : avgPct >= 50 ? 'attendance-warn' : 'attendance-poor';
                    const pctLabel = totalMax > 0 ? `${totalObtained}/${totalMax} (${avgPct}%)` : `${avgPct}%`;
                    
                    return `
                        <div class="card" style="padding: 20px; cursor: pointer; transition: transform 0.15s, box-shadow 0.15s;"
                             onclick="renderExamStudentDetail('${escapeQuotes(sabhaId)}', '${escapeQuotes(vedapatha)}', '${escapeQuotes(studentName)}')"
                             onmouseover="this.style.transform='translateY(-2px)'; this.style.boxShadow='var(--shadow-medium)'"
                             onmouseout="this.style.transform='translateY(0)'; this.style.boxShadow='var(--shadow-soft)'">
                            <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 16px;">
                                <div>
                                    <h4 style="color: var(--primary-brand); margin: 0 0 4px 0; font-family: 'Playfair Display', serif;">${studentName}</h4>
                                    <span style="font-size: 0.85rem; color: var(--text-muted);">${exams.length} परीक्षा-प्रविष्टयः</span>
                                </div>
                                <div class="student-attendance ${pctClass}" style="padding: 6px 12px; border-radius: var(--radius-pill); font-weight: 600;">
                                    ${pctLabel}
                                </div>
                            </div>
                            <div style="display: grid; gap: 8px; font-size: 0.85rem;">
                                ${exams.map(e => {
                                    const subject = e.Subject || e.subject || e.Exam_Subject || 'परीक्षा';
                                    // Case-insensitive fallback for marks display
                                    const obtained = e.Total || e.total || e.Obtained || e.obtained || e.Total_Obtained || e.total_obtained || e.Marks || e.marks || e.Obtained_Marks || e.obtained_marks || '-';
                                    const max = e.Max || e.max || e.Max_Marks || e.max_marks || '-';
                                    const pct = e.Percentage || e.percentage || e.Pct || e.pct || '-';
                                    const examiner = e.Examiner || e.examiner || '-';
                                    return `<div style="display: flex; justify-content: space-between; padding: 8px; background: var(--bg-secondary); border-radius: var(--radius-sm); border: 1px solid var(--border-light);">
                                        <span>${subject} <span style="color: var(--text-muted);">(${examiner})</span></span>
                                        <span style="font-weight: 600;">${obtained}/${max} (${pct}%)</span>
                                    </div>`;
                                }).join('')}
                            </div>
                            <div style="margin-top: 12px; display: flex; justify-content: flex-end; align-items: center; gap: 8px; font-size: 0.75rem; color: var(--text-muted);">
                                <span>विवरणं पश्यतु →</span>
                                <button class="btn-primary" onclick="event.stopPropagation(); viewExamStudentReport('${escapeQuotes(studentName)}')" style="background: var(--primary-brand); ${isAdmin ? '' : 'display: none;'} padding: 6px 12px; font-size: 0.75rem;">👁️ विस्तृतं</button>
                                <button class="btn-primary" onclick="event.stopPropagation(); downloadExamStudentPDF('${escapeQuotes(studentName)}')" style="background: #1565C0; ${isAdmin ? '' : 'display: none;'} padding: 6px 12px; font-size: 0.75rem;">📥 PDF</button>
                            </div>
                        </div>
                    `;
                }).join('')}
            </div>
        </div>
    `;
}
 
// ============================================================
// EXAM STUDENT DETAIL VIEW (In-Page)
// ============================================================
 
function renderExamStudentDetail(sabhaId, vedapatha, studentName) {
    const container = document.getElementById('examDeptContent');
    if (!container) return;
    
    const sabha = EXAM_SABHAS.find(s => s.id === sabhaId);
    const results = (pareeksheData || []).filter(r => {
        const rVedapatha = r.Vedapatha || r.vedapatha || r.VedaPatha || r.vedapatha_name || 'अन्यः';
        const rStudent = r.Student || r.student || r.StudentName || 'Unknown';
        return rVedapatha === vedapatha && window.matchStudentNames(rStudent, studentName);
    });
    
    if (results.length === 0) {
        container.innerHTML = `
            <div class="card" style="text-align: center; padding: 60px 20px;">
                <div style="font-size: 4rem; margin-bottom: 20px;">📜</div>
                <h3 style="color: var(--primary-brand); margin: 0 0 12px 0;">कोऽपि परीक्षा-फलं न लब्धम्</h3>
                <p style="color: var(--text-muted); margin: 0;">${studentName} कृते दत्तांशः न लब्धाः।</p>
            </div>
        `;
        return;
    }
    
    updateExamDeptBreadcrumb([
        { label: 'परीक्षा-विभागः', action: 'renderExamDeptLevel1()' },
        { label: sabha.label, action: `renderExamDeptLevel2('${sabhaId}')` },
        { label: `${sabha.label} ${sabha.year}`, action: `renderExamDeptLevel3('${sabhaId}')` },
        { label: 'वेद-गणाः', action: `renderExamVedaGanas('${sabhaId}')` },
        { label: vedapatha, action: `renderExamVedaGanaStudents('${escapeQuotes(sabhaId)}', '${escapeQuotes(vedapatha)}')` },
        { label: studentName, action: null }
    ]);
    
    // Calculate overall totals
    let totalObtained = 0, totalMax = 0;
    results.forEach(r => {
        const obtained = parseFloat(r.Total || r.total || r.Obtained || r.obtained || r.Total_Obtained || r.total_obtained || r.Marks || r.marks || r.Obtained_Marks || r.obtained_marks || 0);
        const max = parseFloat(r.Max || r.max || r.Max_Marks || r.max_marks || 100);
        if (!isNaN(obtained) && !isNaN(max) && max > 0) {
            totalObtained += obtained;
            totalMax += max;
        }
    });
    const overallPct = totalMax > 0 ? Math.round((totalObtained / totalMax) * 100) : 0;
    const pctClass = overallPct >= 75 ? 'attendance-good' : overallPct >= 50 ? 'attendance-warn' : 'attendance-poor';
    
    // Group by examiner
    const examinerMap = {};
    results.forEach(r => {
        const examiner = r.Examiner || r.examiner || 'Examiner 1';
        if (!examinerMap[examiner]) examinerMap[examiner] = [];
        examinerMap[examiner].push(r);
    });
    
    // Helper to parse Subjects_JSON safely
    function parseSubjectsJSON(r) {
        const jsonStr = r.Subjects_JSON || r.subjects_json || r.Subjects || r.subjects;
        if (!jsonStr) return [];
        try {
            const parsed = JSON.parse(jsonStr);
            if (Array.isArray(parsed)) return parsed;
            if (typeof parsed === 'object' && parsed !== null) return Object.entries(parsed).map(([k, v]) => ({ name: k, obtained: v.obtained || v.marks || v.score || 0, max: v.max || v.maxMarks || 100 }));
        } catch (e) {
            return [];
        }
        return [];
    }
    
    // Helper to get qualitative metrics
    function getQualitative(r, key) {
        return r[key] || r[key.toLowerCase()] || r[key.charAt(0).toUpperCase() + key.slice(1)] || '-';
    }
    
    container.innerHTML = `
        <div class="card" style="max-width: 900px; margin: 0 auto;">
            <!-- Back Button -->
            <div style="margin-bottom: 20px;">
                <button class="btn-outline" onclick="renderExamVedaGanaStudents('${escapeQuotes(sabhaId)}', '${escapeQuotes(vedapatha)}')" style="padding: 8px 16px; font-size: 0.85rem; min-height: auto;">
                    ← छात्र-सूची (Back to Students)
                </button>
            </div>
            
            <!-- Header Summary Card -->
            <div class="card" style="background: linear-gradient(135deg, var(--bg-card), var(--bg-secondary)); border: 1px solid var(--border-light); margin-bottom: 24px; padding: 24px;">
                <div style="display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 16px;">
                    <div>
                        <h3 style="color: var(--primary-brand); font-family: 'Playfair Display', serif; margin: 0 0 8px 0; font-size: 1.8rem;">${studentName}</h3>
                        <span class="badge badge-vedapatha" style="font-size: 0.85rem; padding: 6px 12px;">${vedapatha}</span>
                    </div>
                    <div style="text-align: right;">
                        <div style="font-size: 0.85rem; color: var(--text-muted); margin-bottom: 4px;">समग्र अंक (Overall Score)</div>
                        <div class="student-attendance ${pctClass}" style="display: inline-block; padding: 10px 20px; border-radius: var(--radius-pill); font-weight: 700; font-size: 1.2rem;">
                            ${totalObtained}/${totalMax} (${overallPct}%)
                        </div>
                    </div>
                </div>
            </div>
            
            <!-- Examiner-wise Breakdown -->
            ${Object.entries(examinerMap).map(([examiner, exams]) => {
                // Calculate examiner totals
                let exObtained = 0, exMax = 0;
                exams.forEach(e => {
                    const obtained = parseFloat(e.Total || e.total || e.Obtained || e.obtained || e.Total_Obtained || e.total_obtained || e.Marks || e.marks || e.Obtained_Marks || e.obtained_marks || 0);
                    const max = parseFloat(e.Max || e.max || e.Max_Marks || e.max_marks || 100);
                    if (!isNaN(obtained) && !isNaN(max) && max > 0) {
                        exObtained += obtained;
                        exMax += max;
                    }
                });
                const exPct = exMax > 0 ? Math.round((exObtained / exMax) * 100) : 0;
                
                // Get qualitative metrics from first exam record
                const firstExam = exams[0];
                const abhivyakti = getQualitative(firstExam, 'Abhivyakti') || getQualitative(firstExam, 'abhivyakti');
                const uchcharane = getQualitative(firstExam, 'Uchcharane') || getQualitative(firstExam, 'uchcharane');
                const remarks = firstExam.Remarks || firstExam.remarks || firstExam.Tippani || firstExam.tippani || '';
                
                return `
                    <div class="card" style="margin-bottom: 24px; padding: 24px;">
                        <!-- Examiner Header -->
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; padding-bottom: 12px; border-bottom: 1px solid var(--border-light);">
                            <div>
                                <h4 style="color: var(--primary-brand); font-family: 'Playfair Display', serif; margin: 0 0 4px 0;">${examiner}</h4>
                                <span style="font-size: 0.85rem; color: var(--text-muted);">${exams.length} विषयप्रविष्टयः</span>
                            </div>
                            <div style="text-align: right;">
                                <div class="student-attendance ${exPct >= 75 ? 'attendance-good' : exPct >= 50 ? 'attendance-warn' : 'attendance-poor'}" style="padding: 8px 16px; border-radius: var(--radius-pill); font-weight: 600;">
                                    ${exObtained}/${exMax} (${exPct}%)
                                </div>
                            </div>
                        </div>
                        
                        <!-- Subject-wise Marks Table -->
                        <div style="overflow-x: auto; margin-bottom: 16px;">
                            <table style="width: 100%; min-width: 600px; border-collapse: collapse; font-size: 0.85rem;">
                                <thead>
                                    <tr style="background: var(--bg-secondary); border-bottom: 2px solid var(--border-light);">
                                        <th style="padding: 12px; text-align: left; font-weight: 600; color: var(--primary-brand);">विषयः (Subject)</th>
                                        <th style="padding: 12px; text-align: center; font-weight: 600; color: var(--primary-brand);">प्राप्तम् (Obtained)</th>
                                        <th style="padding: 12px; text-align: center; font-weight: 600; color: var(--primary-brand);">अधिकतम (Max)</th>
                                        <th style="padding: 12px; text-align: center; font-weight: 600; color: var(--primary-brand);">प्रतिशतम् (%)</th>
                                        <th style="padding: 12px; text-align: center; font-weight: 600; color: var(--primary-brand);">प्रगति</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${exams.map(e => {
                                        const subjects = parseSubjectsJSON(e);
                                        if (subjects.length > 0) {
                                            return subjects.map(s => {
                                                const obtained = s.obtained || s.marks || s.score || 0;
                                                const max = s.max || s.maxMarks || 100;
                                                const pct = max > 0 ? Math.round((obtained / max) * 100) : 0;
                                                const pctClass = pct >= 75 ? 'attendance-good' : pct >= 50 ? 'attendance-warn' : 'attendance-poor';
                                                return `
                                                    <tr style="border-bottom: 1px solid var(--border-light);">
                                                        <td style="padding: 10px 12px; font-weight: 500; color: var(--text-dark);">${s.name}</td>
                                                        <td style="padding: 10px 12px; text-align: center; color: var(--text-dark);">${obtained}</td>
                                                        <td style="padding: 10px 12px; text-align: center; color: var(--text-muted);">${max}</td>
                                                        <td style="padding: 10px 12px; text-align: center;">
                                                            <span class="student-attendance ${pctClass}" style="padding: 4px 10px; border-radius: var(--radius-pill); font-weight: 600; font-size: 0.8rem;">${pct}%</span>
                                                        </td>
                                                        <td style="padding: 10px 12px; text-align: center;">
                                                            <div style="height: 6px; background: var(--border-light); border-radius: 3px; overflow: hidden; display: inline-block; width: 80px;">
                                                                <div style="height: 100%; width: ${pct}%; background: ${pct >= 75 ? 'linear-gradient(90deg, #2E7D32, #4CAF50)' : pct >= 50 ? 'linear-gradient(90deg, #D95D16, #F57C00)' : 'linear-gradient(90deg, #8B261D, #A63329)'}; border-radius: 3px; transition: width 0.3s ease;"></div>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                `;
                                            }).join('');
                                        } else {
                                            // Fallback: use top-level marks if no Subjects_JSON
                                            const subject = e.Subject || e.subject || e.Exam_Subject || 'परीक्षा';
                                            const obtained = e.Total || e.total || e.Obtained || e.obtained || e.Total_Obtained || e.total_obtained || e.Marks || e.marks || e.Obtained_Marks || e.obtained_marks || '-';
                                            const max = e.Max || e.max || e.Max_Marks || e.max_marks || '-';
                                            const pct = e.Percentage || e.percentage || e.Pct || e.pct || '-';
                                            let pctNum = 0;
                                            if (typeof obtained === 'number' && typeof max === 'number' && max > 0) {
                                                pctNum = Math.round((obtained / max) * 100);
                                            } else if (typeof pct === 'string' && pct.includes('%')) {
                                                pctNum = parseInt(pct);
                                            }
                                            const pctClass = pctNum >= 75 ? 'attendance-good' : pctNum >= 50 ? 'attendance-warn' : 'attendance-poor';
                                            return `
                                                <tr style="border-bottom: 1px solid var(--border-light);">
                                                    <td style="padding: 10px 12px; font-weight: 500; color: var(--text-dark);">${subject}</td>
                                                    <td style="padding: 10px 12px; text-align: center; color: var(--text-dark);">${obtained}</td>
                                                    <td style="padding: 10px 12px; text-align: center; color: var(--text-muted);">${max}</td>
                                                    <td style="padding: 10px 12px; text-align: center;">
                                                        <span class="student-attendance ${pctClass}" style="padding: 4px 10px; border-radius: var(--radius-pill); font-weight: 600; font-size: 0.8rem;">${pct}</span>
                                                    </td>
                                                    <td style="padding: 10px 12px; text-align: center;">
                                                        <div style="height: 6px; background: var(--border-light); border-radius: 3px; overflow: hidden; display: inline-block; width: 80px;">
                                                            <div style="height: 100%; width: ${pctNum}%; background: ${pctNum >= 75 ? 'linear-gradient(90deg, #2E7D32, #4CAF50)' : pctNum >= 50 ? 'linear-gradient(90deg, #D95D16, #F57C00)' : 'linear-gradient(90deg, #8B261D, #A63329)'}; border-radius: 3px;"></div>
                                                        </div>
                                                    </td>
                                                </tr>
                                            `;
                                        }
                                    }).join('')}
                                </tbody>
                            </table>
                        </div>
                        
                        <!-- Qualitative Metrics Row -->
                        <div style="display: flex; gap: 16px; flex-wrap: wrap; margin-bottom: 12px; padding: 12px; background: var(--bg-secondary); border-radius: var(--radius-md); border: 1px solid var(--border-light);">
                            <div style="flex: 1; min-width: 180px; padding: 12px; background: white; border-radius: var(--radius-sm); border: 1px solid var(--border-light); text-align: center;">
                                <div style="font-size: 0.7rem; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 4px;">अभिव्यक्तिः</div>
                                <div style="font-size: 1.2rem; font-weight: 700; color: var(--primary-brand); font-family: 'Playfair Display', serif;">${abhivyakti}/10</div>
                            </div>
                            <div style="flex: 1; min-width: 180px; padding: 12px; background: white; border-radius: var(--radius-sm); border: 1px solid var(--border-light); text-align: center;">
                                <div style="font-size: 0.7rem; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 4px;">उच्चारणम्</div>
                                <div style="font-size: 1.2rem; font-weight: 700; color: var(--secondary-accent); font-family: 'Playfair Display', serif;">${uchcharane}/20</div>
                            </div>
                        </div>
                        
                        <!-- Remarks -->
                        ${remarks ? `
                            <div style="background: #FDFBF7; border-left: 4px solid var(--primary-brand); padding: 16px; border-radius: var(--radius-sm); margin-top: 12px;">
                                <div style="font-size: 0.7rem; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 8px;">टिप्पणी (Remarks)</div>
                                <div style="color: var(--text-dark); line-height: 1.6; font-size: 0.9rem;">${remarks}</div>
                            </div>
                        ` : ''}
                    </div>
                `;
            }).join('')}
            
            <!-- Admin-only Print/Download -->
            ${isAdmin ? `
                <div style="margin-top: 24px; padding-top: 16px; border-top: 1px solid var(--border-light); display: flex; gap: 12px; justify-content: flex-end;">
                    <button class="btn-primary" onclick="viewExamStudentReport('${escapeQuotes(studentName)}')" style="background: var(--primary-brand);">
                        👁️ पूर्ण-विस्तृतं पश्यतु
                    </button>
                    <button class="btn-primary" onclick="downloadExamStudentPDF('${escapeQuotes(studentName)}')" style="background: #1565C0;">
                        📥 PDF अवतरयतु
                    </button>
                </div>
            ` : ''}
        </div>
    `;
}

function viewExamStudentReport(studentName) {
    // Find student's gana
    const student = studentsData.find(s => window.matchStudentNames(s.name, studentName));
    const gana = student ? student.gana : '';
    viewStudentReport(studentName, gana);
}

function downloadExamStudentPDF(studentName) {
    // Find student's gana
    const student = studentsData.find(s => window.matchStudentNames(s.name, studentName));
    const gana = student ? student.gana : '';
    downloadStudentPDF(studentName, gana);
}

// ============================================================
// SATRAVALOKANAM (सत्रावलोकनम्) - Unified Semester Evaluation
// ============================================================

function renderSatravalokanamStep1() {
    const container = document.getElementById('satravalokanamContent');
    if (!container) return;
    
    updateSatravalokanamBreadcrumb([
        { label: 'सत्रावलोकनम्', action: null }
    ]);
    
    // Get unique ganas from studentsData
    const ganas = [...new Set(studentsData.map(s => s.gana).filter(Boolean))].sort();
    
    container.innerHTML = `
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 16px;">
            ${ganas.map(gana => {
                const studentCount = studentsData.filter(s => s.gana === gana).length;
                return `
                    <div class="card" style="cursor: pointer; transition: transform 0.2s, box-shadow 0.2s; text-align: center; padding: 24px;"
                         onclick="renderSatravalokanamStep2('${gana}')"
                         onmouseover="this.style.transform='translateY(-4px)'; this.style.boxShadow='var(--shadow-medium)'"
                         onmouseout="this.style.transform='translateY(0)'; this.style.boxShadow='var(--shadow-soft)'">
                        <div style="font-size: 3rem; margin-bottom: 12px;">📚</div>
                        <h3 style="color: var(--primary-brand); font-family: 'Playfair Display', serif; margin: 0 0 8px 0;">${gana}</h3>
                        <span class="badge badge-gana" style="font-size: 0.85rem;">${studentCount} छात्राः</span>
                    </div>
                `;
            }).join('')}
        </div>
    `;
}

function renderSatravalokanamStep2(gana) {
    const container = document.getElementById('satravalokanamContent');
    if (!container) return;
    
    updateSatravalokanamBreadcrumb([
        { label: 'सत्रावलोकनम्', action: 'renderSatravalokanamStep1()' },
        { label: `गणः ${gana}`, action: null }
    ]);
    
    const students = studentsData.filter(s => s.gana === gana);
    
    container.innerHTML = `
        <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 16px;">
            ${students.map(st => `
                <div class="card" style="cursor: pointer; transition: transform 0.2s, box-shadow 0.2s; padding: 20px;"
                     onclick="renderSatravalokanamStep3('${escapeQuotes(st.name)}', '${escapeQuotes(gana)}')"
                     onmouseover="this.style.transform='translateY(-4px)'; this.style.boxShadow='var(--shadow-medium)'"
                     onmouseout="this.style.transform='translateY(0)'; this.style.boxShadow='var(--shadow-soft)'">
                    <div style="font-size: 2.5rem; margin-bottom: 12px;">🎓</div>
                    <h4 style="color: var(--primary-brand); font-family: 'Playfair Display', serif; margin: 0 0 8px 0;">${st.name}</h4>
                    <span class="badge badge-vibhaga" style="font-size: 0.75rem;">${st.vibhaga || '—'}</span>
                    ${st.vedapatha ? `<span class="badge badge-vedapatha" style="font-size: 0.7rem; margin-left: 8px;">${st.vedapatha}</span>` : ''}
                </div>
            `).join('')}
        </div>
    `;
}

function renderSatravalokanamStep3(studentName, gana) {
    const container = document.getElementById('satravalokanamContent');
    if (!container) return;
    
    const student = studentsData.find(s => window.matchStudentNames(s.name, studentName));
    
    updateSatravalokanamBreadcrumb([
        { label: 'सत्रावलोकनम्', action: 'renderSatravalokanamStep1()' },
        { label: `गणः ${gana}`, action: `renderSatravalokanamStep2('${gana}')` },
        { label: studentName, action: null }
    ]);
    
    // Get Avalokanam data for this student
    const avalRecords = avalokanamData.filter(a => 
        window.matchStudentNames(a.Student || a.student || a.StudentName, studentName)
    );
    
    // Get Charitrya data for this student
    const charRecords = charitryaData.filter(c => 
        window.matchStudentNames(c.Student || c.student || c.StudentName, studentName)
    );
    
    container.innerHTML = `
        <div class="card" style="padding: 24px;">
            <!-- Student Header -->
            <div style="display: flex; align-items: center; gap: 20px; margin-bottom: 24px; padding-bottom: 20px; border-bottom: 1px solid var(--border-light);">
                <div style="width: 80px; height: 80px; border-radius: 50%; background: linear-gradient(135deg, var(--primary-brand), var(--secondary-accent)); color: white; display: flex; align-items: center; justify-content: center; font-family: 'Playfair Display', serif; font-size: 2.5rem; font-weight: 600; flex-shrink: 0;">
                    ${studentName.charAt(0)}
                </div>
                <div style="flex: 1;">
                    <h3 style="color: var(--primary-brand); font-family: 'Playfair Display', serif; margin: 0 0 8px 0;">${studentName}</h3>
                    <div style="display: flex; gap: 12px; flex-wrap: wrap;">
                        <span class="badge badge-gana">गणः: ${gana}</span>
                        <span class="badge badge-vibhaga">विभागः: ${student?.vibhaga || '—'}</span>
                        ${student?.vedapatha ? `<span class="badge badge-vedapatha">वेदपाठः: ${student.vedapatha}</span>` : ''}
                    </div>
                </div>
            </div>
            
            <!-- विषयावलोकनम् (Subject Evaluations) -->
            <div style="margin-bottom: 24px;">
                <h4 style="color: var(--primary-brand); margin: 0 0 16px 0; font-family: 'Playfair Display', serif; border-bottom: 2px solid var(--success-green); padding-bottom: 8px;">📝 विषयावलोकनम् (Subject Evaluations)</h4>
                ${avalRecords.length > 0 ? `
                    <div style="display: grid; gap: 12px;">
                        ${avalRecords.map(a => `
                            <div style="background: var(--bg-secondary); padding: 16px; border-radius: var(--radius-md); border: 1px solid var(--border-light);">
                                <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 12px;">
                                    <div>
                                        <strong style="color: var(--text-dark); font-size: 1.05rem;">${a.Subject || a.subject || 'विषयः'}</strong>
                                        <span style="margin-left: 12px; color: var(--text-muted); font-size: 0.85rem;">आचार्यः: ${a.Acharya || a.acharya || '—'}</span>
                                    </div>
                                    <span style="color: var(--secondary-accent); font-weight: 600;">पक्षः: ${a.Paksha || a.paksha || '—'}</span>
                                </div>
                                <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 12px; font-size: 0.9rem;">
                                    ${a.Lekhanam || a.lekhanam ? `<div><span style="color: var(--text-muted);">लेखनम्:</span> <strong>${a.Lekhanam || a.lekhanam}</strong></div>` : ''}
                                    ${a.Anuvadah || a.anuvadah ? `<div><span style="color: var(--text-muted);">अनुवादः:</span> <strong>${a.Anuvadah || a.anuvadah}</strong></div>` : ''}
                                    ${a.Sahabhagita || a.sahabhagita ? `<div><span style="color: var(--text-muted);">सहभागिता:</span> <strong>${a.Sahabhagita || a.sahabhagita}</strong></div>` : ''}
                                </div>
                                ${a.Tippani || a.tippani ? `<div style="margin-top: 12px; padding-top: 12px; border-top: 1px dashed var(--border-light); color: var(--text-muted);"><strong>टिप्पणी:</strong> ${a.Tippani || a.tippani}</div>` : ''}
                            </div>
                        `).join('')}
                    </div>
                ` : `
                    <div style="text-align: center; padding: 40px; color: var(--text-muted); background: var(--bg-secondary); border-radius: var(--radius-md); border: 1px dashed var(--border-light);">
                        <p>कोऽपि विषयावलोकनं न लब्धम् (No subject evaluations found)</p>
                    </div>
                `}
            </div>
            
            <!-- चारित्र्यावलोकनम् (Character Evaluations) -->
            <div>
                <h4 style="color: var(--primary-brand); margin: 0 0 16px 0; font-family: 'Playfair Display', serif; border-bottom: 2px solid var(--success-green); padding-bottom: 8px;">🧘 चारित्र्यावलोकनम् (Character Evaluations)</h4>
                ${charRecords.length > 0 ? `
                    <div style="display: grid; gap: 16px;">
                        ${charRecords.map((c, idx) => `
                            <div style="background: var(--bg-secondary); padding: 20px; border-radius: var(--radius-md); border: 1px solid var(--border-light);">
                                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px;">
                                    <h5 style="color: var(--text-dark); margin: 0; font-family: 'Playfair Display', serif;">पक्षः: ${c.Paksha || c.paksha || `पक्षः ${idx + 1}`}</h5>
                                    <span style="color: var(--text-muted); font-size: 0.8rem;">गणाचार्यः: ${c.Ganacharya || c.ganacharya || c.Acharya || '—'}</span>
                                </div>
                                <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 12px;">
                                    ${Object.entries(c).filter(([k, v]) => 
                                        (k.startsWith('q') || k.startsWith('Q')) && v && String(v).trim() !== '' && String(v).trim() !== '-'
                                    ).map(([q, ans]) => `
                                        <div style="padding: 12px; background: white; border-radius: var(--radius-sm); border: 1px solid var(--border-light);">
                                            <div style="color: var(--primary-brand); font-weight: 600; font-size: 0.85rem; margin-bottom: 4px;">${q.toUpperCase()}</div>
                                            <div style="color: var(--text-dark); font-size: 0.9rem; line-height: 1.5;">${ans}</div>
                                        </div>
                                    `).join('')}
                                </div>
                            </div>
                        `).join('')}
                    </div>
                ` : `
                    <div style="text-align: center; padding: 40px; color: var(--text-muted); background: var(--bg-secondary); border-radius: var(--radius-md); border: 1px dashed var(--border-light);">
                        <p>कोऽपि चारित्र्यावलोकनं न लब्धम् (No character evaluations found)</p>
                    </div>
                `}
            </div>
            
            <!-- Admin-only Download/Print -->
            ${isAdmin ? `
                <div style="margin-top: 24px; padding-top: 16px; border-top: 1px solid var(--border-light); display: flex; gap: 12px; justify-content: flex-end;">
                    <button class="btn-primary" onclick="viewStudentReport('${escapeQuotes(studentName)}', '${escapeQuotes(gana)}')" style="background: var(--primary-brand);">
                        👁️ अवलोकन-पत्रं पश्यतु
                    </button>
                    <button class="btn-primary" onclick="downloadStudentPDF('${escapeQuotes(studentName)}', '${escapeQuotes(gana)}')" style="background: #1565C0;">
                        📥 PDF अवतरयतु
                    </button>
                </div>
            ` : ''}
        </div>
    `;
}

function updateSatravalokanamBreadcrumb(items) {
    const breadcrumb = document.getElementById('satravalokanamBreadcrumb');
    if (!breadcrumb) return;
    
    breadcrumb.innerHTML = items.map((item, idx) => `
        ${idx > 0 ? '<span style="color: var(--text-light); margin: 0 8px;">▸</span>' : ''}
        ${item.action ? 
            `<button class="btn-outline" style="padding: 4px 12px; font-size: 0.8rem; min-height: auto; background: none; border-color: var(--border-light); color: var(--primary-brand);" onclick="${item.action}">${item.label}</button>` :
            `<span style="color: var(--text-dark); font-weight: 600;">${item.label}</span>`
        }
    `).join('');
}

// ============================================================
// ACHARYA LIVING CV & QUALITY PERFORMANCE PORTFOLIO
// ============================================================

// State for directory/detail view
let currentProfileAcharya = null;
let isProfileDirectoryView = true;
let currentViewedAcharya = null;

function initAcharyaProfileView() {
    const isAdminUser = isAdmin === true;
    const adminWrap = document.getElementById('adminProfileSelectorWrap');
    const selectEl = document.getElementById('profileAcharyaSelect');
    const cvTab = document.getElementById('cvTabContent');
    const contribTab = document.getElementById('contribTabContent');
    const cvTabBtn = document.querySelector('.pill-tab[data-subtab="cv"]');
    const contribTabBtn = document.querySelector('.pill-tab[data-subtab="contributions"]');
    
    // Wire up sub-tab switching
    if (cvTabBtn) cvTabBtn.onclick = () => switchAcharyaProfileSubTab('cv');
    if (contribTabBtn) contribTabBtn.onclick = () => switchAcharyaProfileSubTab('contributions');
    
    // Check if we're coming from sidebar click (directory view) or direct load
    // If currentProfileAcharya is set, show detail view; otherwise show directory
    if (currentProfileAcharya) {
        showProfileDetailView(currentProfileAcharya);
    } else {
        showProfileDirectoryView();
    }
    
    if (isAdminUser) {
        if (adminWrap) adminWrap.style.display = 'block';
        if (selectEl) {
            selectEl.innerHTML = '<option value="">-- आचार्यं चिनोतु (Select Acharya) --</option>';
            acharyasData.forEach(a => {
                if (a.Name && a.Name.trim()) {
                    const opt = document.createElement('option');
                    opt.value = a.Name;
                    opt.textContent = a.Name;
                    selectEl.appendChild(opt);
                }
            });
            selectEl.onchange = () => {
                currentProfileAcharya = selectEl.value;
                isProfileDirectoryView = false;
                showProfileDetailView(currentProfileAcharya);
            };
        }
    } else {
        if (adminWrap) adminWrap.style.display = 'none';
    }
}

function showProfileDirectoryView() {
    isProfileDirectoryView = true;
    currentProfileAcharya = null;
    
    const cvTab = document.getElementById('cvTabContent');
    const contribTab = document.getElementById('contribTabContent');
    const cvTabBtn = document.querySelector('.pill-tab[data-subtab="cv"]');
    const contribTabBtn = document.querySelector('.pill-tab[data-subtab="contributions"]');
    
    // Hide sub-tabs in directory view
    if (cvTabBtn) cvTabBtn.style.display = 'none';
    if (contribTabBtn) contribTabBtn.style.display = 'none';
    if (cvTab) cvTab.style.display = 'block';
    if (contribTab) contribTab.style.display = 'none';
    
    // Hide admin selector wrap in directory view
    const adminWrap = document.getElementById('adminProfileSelectorWrap');
    if (adminWrap) adminWrap.style.display = 'none';
    
    // Render directory grid
    renderAcharyaDirectory();
}

function showProfileDetailView(acharyaName) {
    isProfileDirectoryView = false;
    currentProfileAcharya = acharyaName;
    
    const cvTab = document.getElementById('cvTabContent');
    const contribTab = document.getElementById('contribTabContent');
    const cvTabBtn = document.querySelector('.pill-tab[data-subtab="cv"]');
    const contribTabBtn = document.querySelector('.pill-tab[data-subtab="contributions"]');
    
    // Show sub-tabs in detail view
    if (cvTabBtn) cvTabBtn.style.display = 'inline-block';
    if (contribTabBtn) contribTabBtn.style.display = 'inline-block';
    
    // Show admin selector for admin
    const adminWrap = document.getElementById('adminProfileSelectorWrap');
    const isAdminUser = isAdmin === true;
    if (isAdminUser && adminWrap) adminWrap.style.display = 'block';
    
    // Reset to CV tab
    switchAcharyaProfileSubTab('cv');
    
    // Load profile data
    loadAcharyaProfile(acharyaName);
}

function renderAcharyaDirectory() {
    const container = document.getElementById('cvDisplayContainer');
    if (!container) return;
    
    // Get all acharyas with their CV data
    const acharyaList = (acharyasData || []).filter(a => a.Name && a.Name.trim());
    
    container.innerHTML = `
        <div style="margin-bottom: 24px;">
            <h2 style="color: #8B261D; margin: 0 0 8px 0; font-family: 'Playfair Display', serif; border-bottom: 2px solid #D95D16; padding-bottom: 8px;">
                👥 आचार्य-सूची (Acharya Directory)
            </h2>
            <p style="color: var(--text-muted); margin: 0; font-size: 0.95rem;">Click on an Acharya card to view their full CV & Contributions</p>
        </div>
        <div id="acharyaDirectoryGrid" style="display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 16px;">
            ${acharyaList.map(a => {
                const cvInfo = (acharyaCVData || []).find(c => (c.Acharya || c.acharya || '') === a.Name) || {};
                const timetable = timetableData[a.Name] || [];
                const ganas = [...new Set(timetable.map(t => t.gana).filter(Boolean))];
                const subjects = [...new Set(timetable.map(t => t.subject).filter(Boolean))];
                const designation = cvInfo.Designation || cvInfo.designation || 'आचार्यः';
                const specialization = cvInfo.Specialization || cvInfo.specialization || '';
                
                return `
                    <div class="acharya-directory-card" style="background: white; border: 1px solid var(--border-light); border-radius: 14px; padding: 20px; cursor: pointer; transition: all 0.2s ease;" 
                         onmouseover="this.style.borderColor='#D95D16'; this.style.boxShadow='0 4px 12px rgba(217,93,22,0.15)'" 
                         onmouseout="this.style.borderColor='var(--border-light)'; this.style.boxShadow='none'"
                         onclick="showProfileDetailView('${escapeQuotes(a.Name)}')">
                        <div style="display: flex; align-items: flex-start; gap: 16px; margin-bottom: 16px;">
                            <div style="width: 56px; height: 56px; border-radius: 50%; background: linear-gradient(135deg, #8B261D, #D95D16); color: white; display: flex; align-items: center; justify-content: center; font-family: 'Playfair Display', serif; font-size: 1.5rem; font-weight: 700; flex-shrink: 0;">
                                ${a.Name.charAt(0)}
                            </div>
                            <div style="flex: 1; min-width: 0;">
                                <h3 style="margin: 0 0 4px 0; color: #2C1414; font-family: 'Playfair Display', serif; font-size: 1.2rem;">${a.Name}</h3>
                                <p style="margin: 0; color: #D95D16; font-weight: 600; font-size: 0.9rem;">${designation}</p>
                                ${specialization ? `<p style="margin: 4px 0 0 0; color: var(--text-muted); font-size: 0.85rem;">${specialization}</p>` : ''}
                            </div>
                        </div>
                        <div style="display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px;">
                            ${ganas.slice(0, 3).map(g => `<span style="background: #FFF3E0; color: #E65100; padding: 2px 8px; border-radius: 8px; font-size: 0.7rem; font-weight: 600;">${g}</span>`).join('')}
                            ${ganas.length > 3 ? `<span style="background: var(--bg-secondary); color: var(--text-muted); padding: 2px 8px; border-radius: 8px; font-size: 0.7rem;">+${ganas.length - 3}</span>` : ''}
                        </div>
                        <div style="color: var(--text-muted); font-size: 0.8rem;">
                            ${subjects.length} विषयाः | ${ganas.length} गणाः
                        </div>
                    </div>
                `;
            }).join('')}
        </div>
    `;
}

function showProfileDetailView(acharyaName) {
    isProfileDirectoryView = false;
    currentProfileAcharya = acharyaName;
    
    const cvTab = document.getElementById('cvTabContent');
    const contribTab = document.getElementById('contribTabContent');
    const cvTabBtn = document.querySelector('.pill-tab[data-subtab="cv"]');
    const contribTabBtn = document.querySelector('.pill-tab[data-subtab="contributions"]');
    
    // Show sub-tabs in detail view
    if (cvTabBtn) cvTabBtn.style.display = 'inline-block';
    if (contribTabBtn) contribTabBtn.style.display = 'inline-block';
    
    // Show admin selector for admin
    const adminWrap = document.getElementById('adminProfileSelectorWrap');
    const isAdminUser = isAdmin === true;
    if (isAdminUser && adminWrap) adminWrap.style.display = 'block';
    
    // Update admin dropdown selection if admin
    if (isAdminUser) {
        const selectEl = document.getElementById('profileAcharyaSelect');
        if (selectEl) selectEl.value = acharyaName;
    }
    
    // Reset to CV tab
    switchAcharyaProfileSubTab('cv');
    
    // Load profile data
    loadAcharyaProfile(acharyaName);
    
    // Inject back button at top of cvDisplayContainer
    injectBackButton(acharyaName);
}

function injectBackButton(acharyaName) {
    const container = document.getElementById('cvDisplayContainer');
    if (!container) return;
    
    // Check if back button already exists
    if (document.getElementById('backToDirectoryBtn')) return;
    
    const backBtn = document.createElement('div');
    backBtn.id = 'backToDirectoryBtn';
    backBtn.style.cssText = 'margin-bottom: 20px; text-align: left;';
    backBtn.innerHTML = `
        <button class="btn-primary btn-secondary" onclick="showProfileDirectoryView()" style="padding: 10px 20px; font-size: 0.95rem;">
            ← आचार्य-सूची (Back to Directory)
        </button>
    `;
    container.insertBefore(backBtn, container.firstChild);
}

function removeBackButton() {
    const btn = document.getElementById('backToDirectoryBtn');
    if (btn) btn.remove();
}

function switchAcharyaProfileSubTab(subtab) {
    document.querySelectorAll('#acharyaProfileSubTabs .pill-tab').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.subtab === subtab);
    });
    document.querySelectorAll('.acharya-profile-tab-panel').forEach(panel => {
        panel.style.display = 'none';
    });
    
    const targetPanel = document.getElementById(subtab === 'cv' ? 'cvTabContent' : 'contribTabContent');
    if (targetPanel) targetPanel.style.display = 'block';
    
    if (subtab === 'cv' && currentViewedAcharya) {
        renderAcharyaCV(currentViewedAcharya);
    } else if (subtab === 'contributions' && currentViewedAcharya) {
        renderContributionsList(currentViewedAcharya);
    }
}

function renderProfileMetrics(acharyaName) {
    try {
        const lessonsEl = document.getElementById('cvMetricLessons');
        const syllabusEl = document.getElementById('cvMetricSyllabus');
        const contribEl = document.getElementById('cvMetricContributions');
        
        if (!lessonsEl || !syllabusEl || !contribEl) return;
        
        const target = String(acharyaName || '').trim();
        
        // 1. Total Lessons Logged
        const totalLessons = (fetchedLogs || []).filter(l => 
            String(l['आचार्यः (Acharya)'] || l.Acharya || '').trim() === target
        ).length;
        lessonsEl.textContent = totalLessons;
        
        // 2. Syllabus Completion %
        let syllabusPct = 0;
        const matchedKey = Object.keys(timetableData || {}).find(k => String(k).trim() === target);
        const achTimetable = matchedKey ? (timetableData[matchedKey] || []) : [];
        if (achTimetable.length > 0) {
            const subjectKeys = [...new Set(achTimetable.map(t => makeKey(target, t.gana, t.subject)))];
            let total = 0, completed = 0;
            const syllabus = getSyllabusData();
            subjectKeys.forEach(key => {
                const entries = syllabus[key] || [];
                total += entries.length;
                completed += entries.filter(e => e.completed === true).length;
            });
            syllabusPct = total > 0 ? Math.round((completed / total) * 100) : 0;
        }
        syllabusEl.textContent = syllabusPct + '%';
        
        // 3. Contributions: Verified / Total
        const contribs = (acharyaContributionsData || []).filter(c => 
            String(c.Acharya || c.acharya || '').trim() === target
        );
        const verified = contribs.filter(c => String(c.Status || c.status || '').toLowerCase() === 'verified').length;
        contribEl.textContent = `${verified} / ${contribs.length}`;
    } catch (err) {
        console.error('[renderProfileMetrics] Error:', err);
    }
}

function renderAcharyaCV(acharyaName) {
    try {
        const container = document.getElementById('cvDisplayContainer');
        if (!container) return;
        
        const target = String(acharyaName || '').trim();
        
        // Permission check: can edit if own profile or admin
        const canEdit = (target === String(currentLoggedIn || '').trim()) || (isAdmin === true);
        
        // Find acharya basic info
        const acharyaInfo = (acharyasData || []).find(a => String(a.Name || '').trim() === target) || {};
        const cvInfo = (acharyaCVData || []).find(c => String(c.Acharya || c.acharya || '').trim() === target) || {};
        
        // Teaching portfolio from timetable - filter by trimmed acharya name
        const matchedKey = Object.keys(timetableData || {}).find(k => String(k).trim() === target);
        const achTimetable = matchedKey ? (timetableData[matchedKey] || []) : [];
        const ganas = [...new Set(achTimetable.map(t => t.gana).filter(Boolean))];
        const subjects = [...new Set(achTimetable.map(t => t.subject).filter(Boolean))];
        
        // Verified contributions
        const verifiedContribs = (acharyaContributionsData || []).filter(c => 
            String(c.Acharya || c.acharya || '').trim() === target && 
            String(c.Status || c.status || '').toLowerCase() === 'verified'
        );
        
        // Build teaching schedule table
        const scheduleRows = achTimetable.map(t => `
            <tr style="border-bottom: 1px solid var(--border-light);">
                <td style="padding: 8px 12px; color: var(--text-dark); font-weight: 600;">${t.gana || '—'}</td>
                <td style="padding: 8px 12px; color: var(--text-dark);">${t.subject || '—'}</td>
                <td style="padding: 8px 12px; color: var(--text-muted); font-size: 0.9rem;">${t.time || '—'}</td>
            </tr>
        `).join('');
        
        const html = `
            <div style="font-family: 'Playfair Display', serif; color: #2C1414; line-height: 1.7;">
                <!-- Header: Basic Details -->
                <div style="text-align: center; margin-bottom: 24px; padding-bottom: 16px; border-bottom: 2px solid #8B261D;">
                    <h1 style="margin: 0 0 8px 0; font-size: 2.2rem; color: #8B261D;">${target}</h1>
                    <div style="color: #D95D16; font-weight: 600; font-size: 1.1rem;">${cvInfo.Designation || cvInfo.designation || 'आचार्यः'}</div>
                    <div style="color: var(--text-muted); font-size: 0.95rem; margin-top: 4px;">${acharyaInfo.Email || acharyaInfo.email || '—'} | ${acharyaInfo.Vedapatha_Mapping || acharyaInfo.vedapatha_mapping || '—'}</div>
                </div>
                
                <!-- Teaching Schedule / पाठन-समयसारिणी -->
                <div style="margin-bottom: 24px;">
                    <h3 style="color: #8B261D; margin: 0 0 12px 0; font-size: 1.3rem; border-bottom: 1px solid #D95D16; padding-bottom: 4px;">📅 पाठन-समयसारिणी (Teaching Schedule)</h3>
                    ${achTimetable.length > 0 ? `
                        <div style="overflow-x: auto;">
                            <table style="width: 100%; border-collapse: collapse; font-size: 0.95rem;">
                                <thead>
                                    <tr style="background: #FFF8F0; border-bottom: 2px solid #D95D16;">
                                        <th style="padding: 10px 12px; text-align: left; color: #8B261D; font-weight: 700;">गणः (Class/Gana)</th>
                                        <th style="padding: 10px 12px; text-align: left; color: #8B261D; font-weight: 700;">विषयः (Subject)</th>
                                        <th style="padding: 10px 12px; text-align: left; color: #8B261D; font-weight: 700;">समयः (Time)</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${scheduleRows}
                                </tbody>
                            </table>
                        </div>
                    ` : `
                        <p style="color: var(--text-muted); margin: 8px 0 0 0;">कोऽपि पाठः अनुसूचितः नास्ति (No classes scheduled)</p>
                    `}
                </div>
                
                <!-- Academic CV Details -->
                <div style="margin-bottom: 20px;">
                    <h3 style="color: #8B261D; margin: 0 0 12px 0; font-size: 1.3rem; border-bottom: 1px solid #D95D16; padding-bottom: 4px;">📜 शैक्षणिक-परिचयः (Academic CV)</h3>
                    <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 20px;">
                        <!-- Bio -->
                        <div style="background: #FFF8F0; border: 1px solid #FFD8A8; border-radius: 10px; padding: 16px;">
                            <h4 style="color: #8B261D; margin: 0 0 8px 0; font-size: 1rem; border-bottom: 1px solid #D95D16; padding-bottom: 4px;">परिचयः (Bio)</h4>
                            <p style="margin: 0; color: var(--text-dark); white-space: pre-line;">${cvInfo.Bio || cvInfo.bio || '<em style="color: var(--text-muted);">विवरणं न योजितम् (Edit CV to add)</em>'}</p>
                        </div>
                        <!-- Education -->
                        <div style="background: #E8F5E9; border: 1px solid #A5D6A7; border-radius: 10px; padding: 16px;">
                            <h4 style="color: #2E7D32; margin: 0 0 8px 0; font-size: 1rem; border-bottom: 1px solid #4CAF50; padding-bottom: 4px;">विद्याभ्यासः (Education)</h4>
                            <p style="margin: 0; color: var(--text-dark); white-space: pre-line;">${cvInfo.Education || cvInfo.education || '<em style="color: var(--text-muted);">विवरणं न योजितम् (Edit CV to add)</em>'}</p>
                        </div>
                        <!-- Experience -->
                        <div style="background: #F3E5F5; border: 1px solid #CE93D8; border-radius: 10px; padding: 16px;">
                            <h4 style="color: #4A148C; margin: 0 0 8px 0; font-size: 1rem; border-bottom: 1px solid #9C27B0; padding-bottom: 4px;">अनुभवः (Experience)</h4>
                            <p style="margin: 0; color: var(--text-dark); white-space: pre-line;">${cvInfo.Experience || cvInfo.experience || '<em style="color: var(--text-muted);">विवरणं न योजितम् (Edit CV to add)</em>'}</p>
                        </div>
                        <!-- Publications -->
                        <div style="background: #E3F2FD; border: 1px solid #90CAF9; border-radius: 10px; padding: 16px;">
                            <h4 style="color: #1565C0; margin: 0 0 8px 0; font-size: 1rem; border-bottom: 1px solid #2196F3; padding-bottom: 4px;">प्रकाशनानि (Publications)</h4>
                            <p style="margin: 0; color: var(--text-dark); white-space: pre-line;">${cvInfo.Publications || cvInfo.publications || '<em style="color: var(--text-muted);">विवरणं न योजितम् (Edit CV to add)</em>'}</p>
                        </div>
                        <!-- Awards -->
                        <div style="background: #FFF3E0; border: 1px solid #FFB74D; border-radius: 10px; padding: 16px;">
                            <h4 style="color: #E65100; margin: 0 0 8px 0; font-size: 1rem; border-bottom: 1px solid #FF9800; padding-bottom: 4px;">पुरस्काराः (Awards & Honors)</h4>
                            <p style="margin: 0; color: var(--text-dark); white-space: pre-line;">${cvInfo.Awards || cvInfo.awards || '<em style="color: var(--text-muted);">विवरणं न योजितम् (Edit CV to add)</em>'}</p>
                        </div>
                        <!-- Specialization -->
                        <div style="background: #FCE4EC; border: 1px solid #F48FB1; border-radius: 10px; padding: 16px;">
                            <h4 style="color: #C2185B; margin: 0 0 8px 0; font-size: 1rem; border-bottom: 1px solid #E91E63; padding-bottom: 4px;">विशेषीकरणम् (Specialization)</h4>
                            <p style="margin: 0; color: var(--text-dark);">${cvInfo.Specialization || cvInfo.specialization || '<em style="color: var(--text-muted);">विवरणं न योजितम् (Edit CV to add)</em>'}</p>
                        </div>
                    </div>
                </div>
                
                <!-- Verified Contributions -->
                <div style="margin-bottom: 20px;">
                    <h3 style="color: #8B261D; margin: 0 0 12px 0; font-size: 1.3rem; border-bottom: 1px solid #D95D16; padding-bottom: 4px;">🌟 सत्यापित-विशेष-योगदानानि (Verified Contributions)</h3>
                    ${verifiedContribs.length > 0 ? `
                        <div style="display: flex; flex-direction: column; gap: 12px; margin-top: 8px;">
                            ${verifiedContribs.map(c => `
                                <div style="background: #F3E5F5; border: 1px solid #CE93D8; border-radius: 8px; padding: 12px;">
                                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                                        <strong style="color: #4A148C;">${c.Title || c.title || 'Untitled'}</strong>
                                        <span style="background: #E8F5E9; color: #2E7D32; padding: 2px 8px; border-radius: 10px; font-size: 0.75rem; font-weight: 600;">${c.Category || c.category || ''}</span>
                                    </div>
                                    <div style="color: var(--text-dark); font-size: 0.9rem;">${c.Description || c.description || ''}</div>
                                    ${c.Link || c.link ? `<div style="margin-top: 8px;"><a href="${c.Link || c.link}" target="_blank" style="color: #1565C0; font-size: 0.85rem;">📎 सन्दर्भ (Reference)</a></div>` : ''}
                                </div>
                            `).join('')}
                        </div>
                    ` : `
                        <p style="color: var(--text-muted); margin: 8px 0 0 0;">कोऽपि सत्यापितं योगदानं नास्ति (No verified contributions yet)</p>
                    `}
                </div>
                
                <!-- Edit CV Button (only for owner or admin) -->
                ${canEdit ? `
                    <div style="text-align: right; margin-top: 24px; padding-top: 16px; border-top: 1px dashed var(--border-light);">
                        <button class="btn-primary" id="btnEditCV" onclick="toggleCVEditForm()" style="background: var(--secondary-accent);">✏️ सम्पादयतु (Edit CV)</button>
                    </div>
                ` : ''}
            </div>
        `;
        
        container.innerHTML = html;
    } catch (err) {
        console.error('[renderAcharyaCV] Error:', err);
    }
}

function toggleCVEditForm() {
    const formWrap = document.getElementById('cvEditFormWrap');
    const btn = document.getElementById('btnEditCV');
    if (!formWrap || !btn) return;
    
    const acharyaName = isAdmin ? document.getElementById('profileAcharyaSelect')?.value : currentLoggedIn;
    const canEdit = (acharyaName === currentLoggedIn) || (isAdmin === true);
    
    if (!canEdit) {
        showToast('आप इस प्रोफ़ाइल को संपादित नहीं कर सकते', 'error');
        return;
    }
    
    if (formWrap.style.display === 'none') {
        // Pre-fill form with current CV data
        if (acharyaName) {
            const cvInfo = (acharyaCVData || []).find(c => (c.Acharya || c.acharya || '') === acharyaName) || {};
            document.getElementById('cvDesignation').value = cvInfo.Designation || cvInfo.designation || '';
            document.getElementById('cvSpecialization').value = cvInfo.Specialization || cvInfo.specialization || '';
            document.getElementById('cvBio').value = cvInfo.Bio || cvInfo.bio || '';
            document.getElementById('cvEducation').value = cvInfo.Education || cvInfo.education || '';
            document.getElementById('cvExperience').value = cvInfo.Experience || cvInfo.experience || '';
            document.getElementById('cvPublications').value = cvInfo.Publications || cvInfo.publications || '';
            document.getElementById('cvAwards').value = cvInfo.Awards || cvInfo.awards || '';
        }
        formWrap.style.display = 'block';
        btn.textContent = '✕ निरस्यतु (Cancel)';
    } else {
        formWrap.style.display = 'none';
        btn.textContent = '✏️ सम्पादयतु (Edit CV)';
    }
}

async function saveAcharyaCV() {
    const acharyaName = isAdmin ? document.getElementById('profileAcharyaSelect')?.value : currentLoggedIn;
    const canEdit = (acharyaName === currentLoggedIn) || (isAdmin === true);
    
    if (!acharyaName || !canEdit) {
        alert('आप इस प्रोफ़ाइल को संपादित नहीं कर सकते (Cannot edit this profile)');
        return;
    }
    
    const data = {
        designation: document.getElementById('cvDesignation').value.trim(),
        specialization: document.getElementById('cvSpecialization').value.trim(),
        bio: document.getElementById('cvBio').value.trim(),
        education: document.getElementById('cvEducation').value.trim(),
        experience: document.getElementById('cvExperience').value.trim(),
        publications: document.getElementById('cvPublications').value.trim(),
        awards: document.getElementById('cvAwards').value.trim()
    };
    
    const btn = event.target;
    const origText = btn.textContent;
    btn.textContent = 'सुरक्षीयते... (Saving...)';
    btn.disabled = true;
    
    try {
        const formData = new URLSearchParams();
        formData.append('action', 'saveAcharyaCV');
        formData.append('acharyaName', acharyaName);
        Object.entries(data).forEach(([k, v]) => formData.append(k, v));
        
        const response = await fetch(GOOGLE_SCRIPT_URL, { method: 'POST', body: formData });
        const result = await response.json();
        
        if (result.status === 'success') {
            // Update local data
            const idx = acharyaCVData.findIndex(c => (c.Acharya || c.acharya || '') === acharyaName);
            if (idx >= 0) {
                acharyaCVData[idx] = { ...acharyaCVData[idx], ...data, Acharya: acharyaName };
            } else {
                acharyaCVData.push({ ...data, Acharya: acharyaName });
            }
            
            toggleCVEditForm();
            renderAcharyaCV(acharyaName);
            renderProfileMetrics(acharyaName);
            showToast('आचार्य-सीवी सुरक्षितम्! (CV Saved!)', 'success');
        } else {
            alert('दोषः: ' + (result.message || 'Unknown error'));
        }
    } catch (e) {
        console.error('Save CV error:', e);
        alert('दोषः जातः! सर्वरसंयोगं परीक्षतु।');
    } finally {
        btn.textContent = origText;
        btn.disabled = false;
    }
}

function renderContributionsList(acharyaName) {
    try {
        const container = document.getElementById('contribListContainer');
        if (!container) return;
        
        const isOwner = (acharyaName === currentLoggedIn);
        const isAdminUser = (isAdmin === true);
        const canManage = isOwner || isAdminUser;
        
        const contribs = (acharyaContributionsData || []).filter(c => 
            (c.Acharya || c.acharya || '') === acharyaName
        ).sort((a, b) => new Date(b.Date || b.date || 0) - new Date(a.Date || a.date || 0));
        
        if (contribs.length === 0) {
            container.innerHTML = canManage ? 
                '<p style="text-align: center; color: var(--text-muted); padding: 40px;">कोऽपि योगदानं नास्ति (No contributions yet). <button class="btn-primary" onclick="toggleContribForm()" style="margin-left: 12px;">+ नूतनं योगदानम् जोडयतु</button></p>' :
                '<p style="text-align: center; color: var(--text-muted); padding: 40px;">कोऽपि योगदानं नास्ति (No contributions yet)</p>';
            return;
        }
        
        container.innerHTML = contribs.map(c => {
            const status = (c.Status || c.status || 'Pending');
            const isVerified = status.toLowerCase() === 'verified';
            const isPending = status.toLowerCase() === 'pending';
            const isOwnContrib = (c.Acharya || c.acharya || '') === currentLoggedIn;
            
            const statusBadge = isVerified 
                ? '<span style="background: #E8F5E9; color: #2E7D32; padding: 2px 10px; border-radius: 10px; font-size: 0.75rem; font-weight: 600;">✓ Verified</span>'
                : '<span style="background: #FFF3E0; color: #E65100; padding: 2px 10px; border-radius: 10px; font-size: 0.75rem; font-weight: 600;">⏳ Pending</span>';
            
            const categoryMap = {
                'institutional': 'गुरुकुल-सहायः',
                'student_initiative': 'छात्रोपक्रमः',
                'classroom_innovation': 'शिक्षण-नूतनप्रविधिः'
            };
            const catLabel = categoryMap[c.Category || c.category] || (c.Category || c.category || '');
            
            // Permission logic:
            // - Admin: sees verify/remark controls on pending, can delete any
            // - Owner: sees delete on own pending, can add new contributions
            // - Others: read-only, sees verified contributions only (or all but no controls)
            
            const showVerifyControls = isAdminUser && isPending;
            const showDeleteButton = isAdminUser || (isOwnContrib && isPending);
            const showAddForm = canManage;
            
            let actionControls = '';
            if (showVerifyControls) {
                actionControls = `
                    <div style="margin-top: 12px; padding-top: 12px; border-top: 1px dashed var(--border-light); display: flex; flex-wrap: wrap; gap: 8px; align-items: center;">
                        <input type="text" id="adminRemark_${c.ID || c.id}" class="form-control" placeholder="प्रशासक-अभिप्रायः (Admin Remark)" style="width: auto; flex: 1; min-width: 200px;">
                        <button class="btn-primary" onclick="verifyContribution('${c.ID || c.id}', '${acharyaName}')" style="background: var(--success-green);">✓ अनुमोदयतु (Verify)</button>
                        <button class="btn-primary btn-danger" onclick="deleteContribution('${c.ID || c.id}', '${acharyaName}')" style="padding: 6px 12px; font-size: 0.85rem;">🗑️ निरस्यतु (Delete)</button>
                    </div>
                `;
            } else if (isVerified && isAdminUser) {
                actionControls = `
                    <div style="margin-top: 12px; padding-top: 12px; border-top: 1px dashed var(--border-light); display: flex; flex-wrap: wrap; gap: 8px; align-items: center;">
                        <div style="color: var(--text-muted); font-size: 0.85rem; background: #E8F5E9; padding: 6px 12px; border-radius: 6px; flex: 1;">
                            ✓ Verified by Admin | ${c.AdminRemark || c.adminRemark ? 'Remark: ' + (c.AdminRemark || c.adminRemark) : 'No remark'}
                        </div>
                        <button class="btn-primary btn-danger" onclick="deleteContribution('${c.ID || c.id}', '${acharyaName}')" style="padding: 6px 12px; font-size: 0.85rem;">🗑️ निरस्यतु (Delete)</button>
                    </div>
                `;
            } else if (showDeleteButton) {
                actionControls = `
                    <div style="margin-top: 12px; text-align: right;">
                        <button class="btn-primary btn-danger" onclick="deleteContribution('${c.ID || c.id}', '${acharyaName}')" style="padding: 6px 12px; font-size: 0.85rem;">🗑️ निरस्यतु (Delete)</button>
                    </div>
                `;
            }
            
            return `
                <div style="background: white; border: 1px solid var(--border-light); border-radius: 12px; padding: 20px;">
                    <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 12px;">
                        <div>
                            <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 4px;">
                                <strong style="color: var(--primary-brand); font-size: 1.05rem;">${c.Title || c.title || 'Untitled'}</strong>
                                <span style="background: #F3E5F5; color: #4A148C; padding: 2px 8px; border-radius: 10px; font-size: 0.75rem; font-weight: 600;">${catLabel}</span>
                                ${statusBadge}
                            </div>
                            <div style="color: var(--text-muted); font-size: 0.85rem;">📅 ${c.Date || c.date || ''}</div>
                        </div>
                    </div>
                    <div style="color: var(--text-dark); margin-bottom: 12px; line-height: 1.6;">${c.Description || c.description || ''}</div>
                    ${(c.Link || c.link) ? `<div style="margin-bottom: 12px;"><a href="${c.Link || c.link}" target="_blank" style="color: #1565C0; font-size: 0.9rem;">📎 सन्दर्भ-लिङ्कः (Reference Link)</a></div>` : ''}
                    ${c.AdminRemark || c.adminRemark ? `<div style="background: #FFF8E1; border-left: 3px solid #FBC02D; padding: 8px 12px; border-radius: 0 6px 6px 0; margin-bottom: 12px; font-size: 0.9rem;"><strong style="color: #B76E00;">प्रशासक-अभिप्रायः:</strong> ${c.AdminRemark || c.adminRemark}</div>` : ''}
                    ${actionControls}
                </div>
            `;
        }).join('');
        
        // Add contribution form at top if can manage
        if (canManage) {
            const addFormHtml = `
                <div style="background: var(--bg-secondary); border: 1px solid var(--border-light); border-radius: 14px; padding: 20px; margin-bottom: 20px;">
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px;">
                        <h4 style="color: var(--primary-brand); margin: 0; font-family: 'Playfair Display', serif;">+ नूतनं योगदानम् (Add Contribution)</h4>
                        <button class="btn-primary btn-secondary" onclick="toggleContribForm()" style="padding: 4px 12px; font-size: 0.85rem;">सङ्कोचयतु (Collapse)</button>
                    </div>
                    
                    <div id="contribFormWrap" style="display: block;">
                        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 16px; margin-bottom: 16px;">
                            <div class="form-group">
                                <label class="form-label">दिनाङ्कः (Date) *</label>
                                <input type="date" id="contribDate" class="form-control">
                            </div>
                            <div class="form-group">
                                <label class="form-label">श्रेणी (Category) *</label>
                                <select id="contribCategory" class="form-control" required>
                                    <option value="">-- चिनोतु --</option>
                                    <option value="institutional">गुरुकुल-सहायः (Institutional)</option>
                                    <option value="student_initiative">छात्रोपक्रमः (Student Initiative)</option>
                                    <option value="classroom_innovation">शिक्षण-नूतनप्रविधिः (Classroom Innovation)</option>
                                </select>
                            </div>
                            <div class="form-group" style="grid-column: 1 / -1;">
                                <label class="form-label">शीर्षकम् (Title) *</label>
                                <input type="text" id="contribTitle" class="form-control" placeholder="उदाः नव्य-शिक्षण-पद्धतिः, नूतन-उत्सव-आयोजनम्" required>
                            </div>
                            <div class="form-group" style="grid-column: 1 / -1;">
                                <label class="form-label">विवरणम् (Description) *</label>
                                <textarea id="contribDescription" class="form-control" rows="3" placeholder="योगदानस्य विस्तृत-विवरणम् लिखतु..." required></textarea>
                            </div>
                            <div class="form-group" style="grid-column: 1 / -1;">
                                <label class="form-label">सन्दर्भ-लिङ्कः (Reference Link - Optional)</label>
                                <input type="url" id="contribLink" class="form-control" placeholder="https://drive.google.com/... (Google Drive photo/doc link)">
                            </div>
                        </div>
                        <div style="text-align: right;">
                            <button class="btn-primary" onclick="submitContribution()" style="background: var(--secondary-accent);">योगदानं योजयतु (Submit)</button>
                        </div>
                    </div>
                </div>
            `;
            container.innerHTML = addFormHtml + container.innerHTML;
        }
    } catch (err) {
        console.error('[renderContributionsList] Error:', err);
    }
}

function toggleContribForm() {
    const formWrap = document.getElementById('contribFormWrap');
    if (!formWrap) return;
    formWrap.style.display = formWrap.style.display === 'none' ? 'block' : 'none';
}

async function submitContribution() {
    const acharyaName = isAdmin ? document.getElementById('profileAcharyaSelect')?.value : currentLoggedIn;
    if (!acharyaName) return alert('आचार्यं चिनोतु (Select an Acharya)');
    
    const data = {
        id: 'CON_' + Date.now(),
        date: document.getElementById('contribDate').value,
        acharya: acharyaName,
        category: document.getElementById('contribCategory').value,
        title: document.getElementById('contribTitle').value.trim(),
        description: document.getElementById('contribDescription').value.trim(),
        link: document.getElementById('contribLink').value.trim()
    };
    
    if (!data.date || !data.category || !data.title || !data.description) {
        return alert('कृपया सर्वाणि क्षेत्राणि पूरयतु (Fill all required fields)');
    }
    
    const btn = event.target;
    const origText = btn.textContent;
    btn.textContent = 'योज्यते... (Submitting...)';
    btn.disabled = true;
    
    try {
        const formData = new URLSearchParams();
        formData.append('action', 'addContribution');
        Object.entries(data).forEach(([k, v]) => formData.append(k, v));
        
        const response = await fetch(GOOGLE_SCRIPT_URL, { method: 'POST', body: formData });
        const result = await response.json();
        
        if (result.status === 'success') {
            // Add to local data
            acharyaContributionsData.push({ ...data, Status: 'Pending', Acharya: acharyaName });
            renderContributionsList(acharyaName);
            renderProfileMetrics(acharyaName);
            // Reset form
            document.getElementById('contribDate').value = '';
            document.getElementById('contribCategory').value = '';
            document.getElementById('contribTitle').value = '';
            document.getElementById('contribDescription').value = '';
            document.getElementById('contribLink').value = '';
            toggleContribForm();
            showToast('योगदानं योजितम्! (Contribution submitted for review)', 'success');
        } else {
            alert('दोषः: ' + (result.message || 'Unknown error'));
        }
    } catch (e) {
        console.error('Submit contribution error:', e);
        alert('दोषः जातः! सर्वरसंयोगं परीक्षतु।');
    } finally {
        btn.textContent = origText;
        btn.disabled = false;
    }
}

async function verifyContribution(contribId, acharyaName) {
    const remarkEl = document.getElementById(`adminRemark_${contribId}`);
    const adminRemark = remarkEl ? remarkEl.value.trim() : '';
    
    const btn = event.target;
    const origText = btn.textContent;
    btn.textContent = 'अनुमोदयते...';
    btn.disabled = true;
    
    try {
        const formData = new URLSearchParams();
        formData.append('action', 'verifyContribution');
        formData.append('id', contribId);
        formData.append('status', 'Verified');
        formData.append('adminRemark', adminRemark);
        
        const response = await fetch(GOOGLE_SCRIPT_URL, { method: 'POST', body: formData });
        const result = await response.json();
        
        if (result.status === 'success') {
            // Update local data
            const idx = acharyaContributionsData.findIndex(c => (c.ID || c.id) === contribId);
            if (idx >= 0) {
                acharyaContributionsData[idx].Status = 'Verified';
                acharyaContributionsData[idx].AdminRemark = adminRemark;
            }
            renderContributionsList(acharyaName);
            renderProfileMetrics(acharyaName);
            showToast('योगदानं अनुमोदितम्! (Contribution verified)', 'success');
        } else {
            alert('दोषः: ' + (result.message || 'Unknown error'));
        }
    } catch (e) {
        console.error('Verify contribution error:', e);
        alert('दोषः जातः!');
    } finally {
        btn.textContent = origText;
        btn.disabled = false;
    }
}

async function deleteContribution(contribId, acharyaName) {
    if (!confirm('किं निश्चितम् एतद् योगदानं निरसितुम्? (Delete this contribution?)')) return;
    
    try {
        const formData = new URLSearchParams();
        formData.append('action', 'deleteContribution');
        formData.append('id', contribId);
        
        const response = await fetch(GOOGLE_SCRIPT_URL, { method: 'POST', body: formData });
        const result = await response.json();
        
        if (result.status === 'success') {
            acharyaContributionsData = acharyaContributionsData.filter(c => (c.ID || c.id) !== contribId);
            renderContributionsList(acharyaName);
            renderProfileMetrics(acharyaName);
            showToast('योगदानं निरस्तम्! (Contribution deleted)', 'success');
        } else {
            alert('दोषः: ' + (result.message || 'Unknown error'));
        }
    } catch (e) {
        console.error('Delete contribution error:', e);
        alert('दोषः जातः!');
    }
}

/**
 * Called when sidebar "आचार्य-विवरणम्" is clicked
 * Defaults to Directory view
 */
function initAcharyaProfileView() {
    // Wire up sub-tab switching
    const cvTabBtn = document.querySelector('.pill-tab[data-subtab="cv"]');
    const contribTabBtn = document.querySelector('.pill-tab[data-subtab="contributions"]');
    if (cvTabBtn) cvTabBtn.onclick = () => switchAcharyaProfileSubTab('cv');
    if (contribTabBtn) contribTabBtn.onclick = () => switchAcharyaProfileSubTab('contributions');
    
    // Wire up delegated click on directory grid (event delegation)
    const grid = document.getElementById('acharyaDirectoryGrid');
    if (grid && !grid.dataset.listenerAttached) {
        grid.addEventListener('click', (e) => {
            const card = e.target.closest('.acharya-dir-card');
            if (card && card.dataset.acharya) {
                const selectedName = decodeURIComponent(card.dataset.acharya);
                openAcharyaProfile(selectedName);
            }
        });
        grid.dataset.listenerAttached = 'true';
    }
    
    // Default to directory view
    showAcharyaDirectory();
    
    // Admin selector setup (only visible in detail view)
    const isAdminUser = isAdmin === true;
    const adminWrap = document.getElementById('adminProfileSelectorWrap');
    const selectEl = document.getElementById('profileAcharyaSelect');
    if (isAdminUser) {
        if (adminWrap) adminWrap.style.display = 'none'; // hidden in directory
        if (selectEl) {
            selectEl.innerHTML = '<option value="">-- आचार्यं चिनोतु (Select Acharya) --</option>';
            (acharyasData || []).forEach(a => {
                if (a.Name && a.Name.trim()) {
                    const opt = document.createElement('option');
                    opt.value = a.Name;
                    opt.textContent = a.Name;
                    selectEl.appendChild(opt);
                }
            });
            selectEl.onchange = () => {
                if (selectEl.value) openAcharyaProfile(selectEl.value);
            };
        }
    } else {
        if (adminWrap) adminWrap.style.display = 'none';
    }
}

/**
 * Called when user clicks bottom-left user badge
 * Opens Individual Profile Mode for currentLoggedIn
 */
function openMyAcharyaProfile() {
    if (!currentLoggedIn) return;
    showSection('acharyaProfileView');
    // Small timeout to ensure view is shown before rendering
    setTimeout(() => openAcharyaProfile(currentLoggedIn), 50);
}

/**
 * Show Directory View (State A)
 */
function showAcharyaDirectory() {
    currentViewedAcharya = null;
    
    const dirWrap = document.getElementById('acharyaDirectoryWrap');
    const detailWrap = document.getElementById('acharyaDetailWrap');
    const adminWrap = document.getElementById('adminProfileSelectorWrap');
    const cvTabBtn = document.querySelector('.pill-tab[data-subtab="cv"]');
    const contribTabBtn = document.querySelector('.pill-tab[data-subtab="contributions"]');
    
    if (dirWrap) dirWrap.style.display = 'block';
    if (detailWrap) detailWrap.style.display = 'none';
    if (adminWrap) adminWrap.style.display = 'none';
    if (cvTabBtn) cvTabBtn.style.display = 'none';
    if (contribTabBtn) contribTabBtn.style.display = 'none';
    
    renderAcharyaDirectory();
}

/**
 * Open Individual Profile View (State B)
 */
function openAcharyaProfile(acharyaName) {
    if (!acharyaName) return;
    currentViewedAcharya = acharyaName;
    
    const dirWrap = document.getElementById('acharyaDirectoryWrap');
    const detailWrap = document.getElementById('acharyaDetailWrap');
    const adminWrap = document.getElementById('adminProfileSelectorWrap');
    const cvTabBtn = document.querySelector('.pill-tab[data-subtab="cv"]');
    const contribTabBtn = document.querySelector('.pill-tab[data-subtab="contributions"]');
    const selectEl = document.getElementById('profileAcharyaSelect');
    
    if (dirWrap) dirWrap.style.display = 'none';
    if (detailWrap) detailWrap.style.display = 'block';
    if (cvTabBtn) cvTabBtn.style.display = 'inline-block';
    if (contribTabBtn) contribTabBtn.style.display = 'inline-block';
    
    // Admin selector visible for admin in detail view
    const isAdminUser = isAdmin === true;
    if (isAdminUser && adminWrap) adminWrap.style.display = 'block';
    if (isAdminUser && selectEl) selectEl.value = acharyaName;
    
    // Update title
    const titleEl = document.getElementById('acharyaDetailTitle');
    if (titleEl) titleEl.textContent = acharyaName;
    
    // Reset to CV tab
    switchAcharyaProfileSubTab('cv');
    
    // Load all profile data
    loadAcharyaProfile(acharyaName);
}

/**
 * Render Directory Grid into #acharyaDirectoryGrid
 */
function renderAcharyaDirectory() {
    const grid = document.getElementById('acharyaDirectoryGrid');
    if (!grid) return;
    
    const acharyaList = (acharyasData || []).filter(a => a.Name && a.Name.trim());
    
    grid.innerHTML = acharyaList.map(a => {
        const cvInfo = (acharyaCVData || []).find(c => (c.Acharya || c.acharya || '') === a.Name) || {};
        const timetable = timetableData[a.Name] || [];
        const ganas = [...new Set(timetable.map(t => t.gana).filter(Boolean))];
        const subjects = [...new Set(timetable.map(t => t.subject).filter(Boolean))];
        const designation = cvInfo.Designation || cvInfo.designation || 'आचार्यः';
        const specialization = cvInfo.Specialization || cvInfo.specialization || '';
        
        return `
            <div class="acharya-dir-card" 
                 data-acharya="${encodeURIComponent(a.Name)}"
                 style="background: white; border: 1px solid var(--border-light); border-radius: 14px; padding: 20px; cursor: pointer; transition: all 0.2s ease;"
                 onmouseover="this.style.borderColor='#D95D16'; this.style.boxShadow='0 4px 12px rgba(217,93,22,0.15)'"
                 onmouseout="this.style.borderColor='var(--border-light)'; this.style.boxShadow='none'">
                <div style="display: flex; align-items: flex-start; gap: 16px; margin-bottom: 16px;">
                    <div style="width: 56px; height: 56px; border-radius: 50%; background: linear-gradient(135deg, #8B261D, #D95D16); color: white; display: flex; align-items: center; justify-content: center; font-family: 'Playfair Display', serif; font-size: 1.5rem; font-weight: 700; flex-shrink: 0;">
                        ${a.Name.charAt(0)}
                    </div>
                    <div style="flex: 1; min-width: 0;">
                        <h3 style="margin: 0 0 4px 0; color: #2C1414; font-family: 'Playfair Display', serif; font-size: 1.2rem;">${a.Name}</h3>
                        <p style="margin: 0; color: #D95D16; font-weight: 600; font-size: 0.9rem;">${designation}</p>
                        ${specialization ? `<p style="margin: 4px 0 0 0; color: var(--text-muted); font-size: 0.85rem;">${specialization}</p>` : ''}
                    </div>
                </div>
                <div style="display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px;">
                    ${ganas.slice(0, 3).map(g => `<span style="background: #FFF3E0; color: #E65100; padding: 2px 8px; border-radius: 8px; font-size: 0.7rem; font-weight: 600;">${g}</span>`).join('')}
                    ${ganas.length > 3 ? `<span style="background: var(--bg-secondary); color: var(--text-muted); padding: 2px 8px; border-radius: 8px; font-size: 0.7rem;">+${ganas.length - 3}</span>` : ''}
                </div>
                <div style="color: var(--text-muted); font-size: 0.8rem;">
                    ${subjects.length} विषयाः | ${ganas.length} गणाः
                </div>
            </div>
        `;
    }).join('');
}

/**
 * Load and render all profile data for an acharya
 */
function loadAcharyaProfile(acharyaName) {
    if (!acharyaName) return;
    renderProfileMetrics(acharyaName);
    renderAcharyaCV(acharyaName);
    renderContributionsList(acharyaName);
}

function printAcharyaCV() {
    const acharyaName = isAdmin ? document.getElementById('profileAcharyaSelect')?.value : currentLoggedIn;
    if (!acharyaName) return alert('आचार्यं चिनोतु (Select an Acharya)');
    
    // Find acharya basic info
    const acharyaInfo = (acharyasData || []).find(a => a.Name === acharyaName) || {};
    const cvInfo = (acharyaCVData || []).find(c => (c.Acharya || c.acharya || '') === acharyaName) || {};
    
    // Teaching portfolio
    const achTimetable = timetableData[acharyaName] || [];
    const ganas = [...new Set(achTimetable.map(t => t.gana).filter(Boolean))];
    const subjects = [...new Set(achTimetable.map(t => t.subject).filter(Boolean))];
    
    // Verified contributions
    const verifiedContribs = (acharyaContributionsData || []).filter(c => 
        (c.Acharya || c.acharya || '') === acharyaName && 
        (c.Status || c.status || '').toLowerCase() === 'verified'
    );
    
    // Metrics
    const totalLessons = (fetchedLogs || []).filter(l => (l['आचार्यः (Acharya)'] || l.Acharya || '') === acharyaName).length;
    let syllabusPct = 0;
    if (achTimetable.length > 0) {
        const subjectKeys = [...new Set(achTimetable.map(t => makeKey(acharyaName, t.gana, t.subject)))];
        let total = 0, completed = 0;
        const syllabus = getSyllabusData();
        subjectKeys.forEach(key => {
            const entries = syllabus[key] || [];
            total += entries.length;
            completed += entries.filter(e => e.completed === true).length;
        });
        syllabusPct = total > 0 ? Math.round((completed / total) * 100) : 0;
    }
    const contribCount = (acharyaContributionsData || []).filter(c => (c.Acharya || c.acharya || '') === acharyaName).length;
    const verifiedCount = verifiedContribs.length;
    
    const printHtml = `
        <!DOCTYPE html>
        <html lang="sa">
        <head>
            <meta charset="UTF-8">
            <title>आचार्य-सीवी: ${acharyaName}</title>
            <link href="https://fonts.googleapis.com/css2?family=Laila:wght@400;600;700&family=Playfair+Display:ital,wght@0,400;0,600;0,700;1,400;1,600&display=swap" rel="stylesheet">
            <style>
                @page { margin: 2cm; size: A4; }
                body { font-family: 'Playfair Display', serif; color: #2C1414; line-height: 1.6; font-size: 12pt; background: white; }
                .header { text-align: center; border-bottom: 2px solid #8B261D; padding-bottom: 16px; margin-bottom: 24px; }
                .header h1 { margin: 0 0 8px 0; font-size: 28pt; color: #8B261D; }
                .header .designation { color: #D95D16; font-weight: 600; font-size: 14pt; }
                .header .contact { color: #666; font-size: 10pt; margin-top: 4px; }
                h2 { color: #8B261D; font-size: 16pt; border-bottom: 1px solid #D95D16; padding-bottom: 4px; margin: 24px 0 12px 0; }
                .section { margin-bottom: 20px; }
                .section p { margin: 4px 0; white-space: pre-line; }
                .metrics { display: flex; justify-content: space-around; background: #FAFAFA; border: 1px solid #E0E0E0; border-radius: 8px; padding: 16px; margin-bottom: 24px; }
                .metric { text-align: center; }
                .metric .value { font-size: 24pt; font-weight: 700; color: #8B261D; }
                .metric .label { font-size: 8pt; color: #666; text-transform: uppercase; letter-spacing: 0.5px; }
                .gana-tags { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
                .gana-tag { background: #FFF3E0; color: #E65100; padding: 4px 10px; border-radius: 12px; font-size: 9pt; font-weight: 600; font-family: 'Laila', sans-serif; }
                .contrib-card { background: #F3E5F5; border: 1px solid #CE93D8; border-radius: 6px; padding: 12px; margin-bottom: 10px; }
                .contrib-card .title { font-weight: 700; color: #4A148C; }
                .contrib-card .meta { display: flex; gap: 12px; font-size: 8pt; color: #666; margin: 4px 0; }
                .contrib-card .cat { background: #E8F5E9; color: #2E7D32; padding: 1px 6px; border-radius: 8px; font-weight: 600; }
                @media print { .no-print { display: none !important; } }
            </style>
        </head>
        <body>
            <div class="header">
                <h1>${acharyaName}</h1>
                <div class="designation">${cvInfo.Designation || cvInfo.designation || 'आचार्यः (Acharya)'}</div>
                <div class="contact">${acharyaInfo.Email || acharyaInfo.email || ''} | ${acharyaInfo.Vedapatha_Mapping || acharyaInfo.vedapatha_mapping || '—'}</div>
            </div>
            
            <div class="metrics">
                <div class="metric"><div class="value">${totalLessons}</div><div class="label">कुल-पाठोल्लेखाः</div></div>
                <div class="metric"><div class="value">${syllabusPct}%</div><div class="label">पाठ्यक्रम-प्रगतिः</div></div>
                <div class="metric"><div class="value">${verifiedCount} / ${contribCount}</div><div class="label">सत्यापित-योगदानानि</div></div>
            </div>
            
            ${cvInfo.Specialization || cvInfo.specialization ? `
                <div class="section">
                    <h2>विशेषीकरणम् (Specialization)</h2>
                    <p>${cvInfo.Specialization || cvInfo.specialization}</p>
                </div>
            ` : ''}
            
            ${cvInfo.Bio || cvInfo.bio ? `
                <div class="section">
                    <h2>परिचयः (Bio)</h2>
                    <p>${cvInfo.Bio || cvInfo.bio}</p>
                </div>
            ` : ''}
            
            ${cvInfo.Education || cvInfo.education ? `
                <div class="section">
                    <h2>शैक्षिक-योग्यताः (Education)</h2>
                    <p>${cvInfo.Education || cvInfo.education}</p>
                </div>
            ` : ''}
            
            ${cvInfo.Experience || cvInfo.experience ? `
                <div class="section">
                    <h2>अनुभवः (Experience)</h2>
                    <p>${cvInfo.Experience || cvInfo.experience}</p>
                </div>
            ` : ''}
            
            ${cvInfo.Publications || cvInfo.publications ? `
                <div class="section">
                    <h2>प्रकाशनानि (Publications)</h2>
                    <p>${cvInfo.Publications || cvInfo.publications}</p>
                </div>
            ` : ''}
            
            ${cvInfo.Awards || cvInfo.awards ? `
                <div class="section">
                    <h2>पुरस्काराः (Awards & Honors)</h2>
                    <p>${cvInfo.Awards || cvInfo.awards}</p>
                </div>
            ` : ''}
            
            <div class="section">
                <h2>📚 शिक्षण-पोर्टफोलिओ (Teaching Portfolio)</h2>
                <div class="gana-tags">
                    ${ganas.map(g => `<span class="gana-tag">${g}</span>`).join('')}
                </div>
                <p style="margin-top: 8px;"><strong>विषयाः (Subjects):</strong> ${subjects.join(', ') || '—'}</p>
            </div>
            
            <div class="section">
                <h2>🌟 सत्यापित-विशेष-योगदानानि (Verified Contributions)</h2>
                ${verifiedContribs.length > 0 ? verifiedContribs.map(c => `
                    <div class="contrib-card">
                        <div class="title">${c.Title || c.title || 'Untitled'}</div>
                        <div class="meta">
                            <span class="cat">${c.Category === 'institutional' ? 'गुरुकुल-सहायः' : c.Category === 'student_initiative' ? 'छात्रोपक्रमः' : c.Category === 'classroom_innovation' ? 'शिक्षण-नूतनप्रविधिः' : (c.Category || '')}</span>
                            <span>📅 ${c.Date || c.date || ''}</span>
                        </div>
                        <p style="margin: 8px 0 0 0; font-size: 10pt;">${c.Description || c.description || ''}</p>
                    </div>
                `).join('') : '<p style="color: #999;">कोऽपि सत्यापितं योगदानं नास्ति</p>'}
            </div>
            
            <div class="no-print" style="text-align: center; margin-top: 32px; padding-top: 16px; border-top: 1px dashed #ccc; color: #999; font-size: 9pt;">
                Generated from वेदविज्ञानगुरुकुलम् पोर्टल | ${new Date().toLocaleDateString('en-IN')}
            </div>
        </body>
        </html>
    `;
    
    const printWindow = window.open('', '_blank');
    printWindow.document.write(printHtml);
    printWindow.document.close();
    printWindow.focus();
    // Trigger print after a short delay to allow fonts to load
    setTimeout(() => printWindow.print(), 500);
}

// ============================================================
// LIVE DISPLAY / SCREENSAVER MODE (Office Laptop)
// ============================================================

let liveDisplayActive = false;
let liveDisplaySlideIndex = 0;
let liveDisplayRotationTimer = null;
let liveDisplayDataRefreshTimer = null;
let liveDisplayIdleTimer = null;
let liveDisplayIdleHandler = null;
const LIVE_DISPLAY_IDLE_MS = 60000; // 60 seconds
const LIVE_DISPLAY_SLIDE_MS = 6000; // 6 seconds
const LIVE_DISPLAY_REFRESH_MS = 300000; // 5 minutes

const LIVE_DISPLAY_SLIDES = [
    { id: 'liveSlideLiveClasses', render: renderLiveClassesSlide },
    { id: 'liveSlideNotices', render: renderNoticesSlide },
    { id: 'liveSlideUpcoming', render: renderUpcomingClassesSlide }
];

function toggleLiveDisplay() {
    if (liveDisplayActive) {
        exitLiveDisplay();
    } else {
        enterLiveDisplay();
    }
}

function enterLiveDisplay() {
    const overlay = document.getElementById('liveDisplayOverlay');
    if (!overlay) return;
    
    liveDisplayActive = true;
    overlay.style.display = 'flex';
    overlay.style.pointerEvents = 'auto';
    
    // Start clock
    updateLiveDisplayClock();
    setInterval(updateLiveDisplayClock, 1000);
    
    // Start slide rotation
    startLiveDisplayRotation();
    
    // Start data refresh
    startLiveDisplayDataRefresh();
    
    // Render initial slide
    renderLiveSlide(0);
    
    // Setup exit on click/key anywhere in overlay
    overlay.addEventListener('click', (e) => {
        if (e.target.id === 'liveDisplayOverlay' || e.target.id === 'liveDisplayContent') {
            exitLiveDisplay();
        }
    });
    
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') exitLiveDisplay();
    });
}

function exitLiveDisplay() {
    liveDisplayActive = false;
    stopLiveDisplayRotation();
    stopLiveDisplayDataRefresh();
    stopLiveDisplayIdle();
    
    const overlay = document.getElementById('liveDisplayOverlay');
    if (overlay) {
        overlay.style.display = 'none';
        overlay.style.pointerEvents = 'none';
    }
    
    // Return to login/gana screen
    showLoginGateway();
}

function startLiveDisplayRotation() {
    stopLiveDisplayRotation();
    liveDisplaySlideIndex = 0;
    renderLiveSlide(liveDisplaySlideIndex);
    resetProgressBar();
    liveDisplayRotationTimer = setInterval(() => {
        liveDisplaySlideIndex = (liveDisplaySlideIndex + 1) % LIVE_DISPLAY_SLIDES.length;
        renderLiveSlide(liveDisplaySlideIndex);
        resetProgressBar();
    }, LIVE_DISPLAY_SLIDE_MS);
}

function stopLiveDisplayRotation() {
    if (liveDisplayRotationTimer) {
        clearInterval(liveDisplayRotationTimer);
        liveDisplayRotationTimer = null;
    }
}

function resetProgressBar() {
    const bar = document.getElementById('liveDisplayProgress');
    if (!bar) return;
    bar.style.width = '0%';
    // Force reflow
    bar.offsetHeight;
    bar.style.transition = 'width 6s linear';
    bar.style.width = '100%';
}

function startLiveDisplayDataRefresh() {
    stopLiveDisplayDataRefresh();
    liveDisplayDataRefreshTimer = setInterval(() => {
        fetchAndCacheData().then(() => {
            if (liveDisplayActive) {
                renderLiveSlide(liveDisplaySlideIndex);
            }
        }).catch(() => {});
    }, LIVE_DISPLAY_REFRESH_MS);
}

function stopLiveDisplayDataRefresh() {
    if (liveDisplayDataRefreshTimer) {
        clearInterval(liveDisplayDataRefreshTimer);
        liveDisplayDataRefreshTimer = null;
    }
}

function startLiveDisplayIdle() {
    stopLiveDisplayIdle();
    liveDisplayIdleHandler = () => {
        if (!liveDisplayActive && window.innerWidth >= 768) {
            stopLiveDisplayIdle();
            startLiveDisplayIdle();
        }
    };
    
    const events = ['mousemove', 'keydown', 'scroll', 'click', 'touchstart'];
    events.forEach(evt => document.addEventListener(evt, liveDisplayIdleHandler, true));
    
    liveDisplayIdleTimer = setTimeout(() => {
        if (!liveDisplayActive && window.innerWidth >= 768) {
            enterLiveDisplay();
        }
    }, LIVE_DISPLAY_IDLE_MS);
}

function stopLiveDisplayIdle() {
    if (liveDisplayIdleTimer) {
        clearTimeout(liveDisplayIdleTimer);
        liveDisplayIdleTimer = null;
    }
    if (liveDisplayIdleHandler) {
        const events = ['mousemove', 'keydown', 'scroll', 'click', 'touchstart'];
        events.forEach(evt => document.removeEventListener(evt, liveDisplayIdleHandler, true));
        liveDisplayIdleHandler = null;
    }
}

function renderLiveSlide(index) {
    const slide = LIVE_DISPLAY_SLIDES[index];
    if (!slide) return;
    
    // Hide all slides
    document.querySelectorAll('.liveDisplaySlide').forEach(s => s.style.display = 'none');
    
    // Show current slide
    const target = document.getElementById(slide.id);
    if (target) {
        target.style.display = 'block';
        slide.render();
    }
}

function updateLiveDisplayClock() {
    const now = new Date();
    const istOffset = 5 * 60 + 30;
    const istTime = new Date(now.getTime() + istOffset * 60000);
    
    // Sanskrit weekday names
    const sanskritWeekdays = ['रविवासरः', 'सोमवासरः', 'मंगलवासरः', 'बुधवासरः', 'गुरुवासरः', 'शुक्रवासरः', 'शनिवासरः'];
    const weekdayIndex = istTime.getUTCDay();
    const sanskritWeekday = sanskritWeekdays[weekdayIndex];
    
    // 12-hour format with AM/PM
    let h = istTime.getUTCHours();
    const ampm = h < 12 ? 'AM' : 'PM';
    const displayH = h === 0 ? 12 : h > 12 ? h - 12 : h;
    const m = String(istTime.getUTCMinutes()).padStart(2, '0');
    const s = String(istTime.getUTCSeconds()).padStart(2, '0');
    const dd = String(istTime.getUTCDate()).padStart(2, '0');
    const mm = String(istTime.getUTCMonth() + 1).padStart(2, '0');
    const yyyy = istTime.getUTCFullYear();
    
    const clockEl = document.getElementById('liveDisplayClock');
    if (clockEl) clockEl.textContent = `${String(displayH).padStart(2, '0')}:${m}:${s} ${ampm}`;
    
    const dateEl = document.getElementById('liveDisplayDate');
    if (dateEl) dateEl.textContent = `IST • दिनाङ्कः ${dd}/${mm}/${yyyy} (${sanskritWeekday})`;
}

function formatTimeForDisplay(timeStr) {
    if (!timeStr) return '--';
    const range = parseTimeRange(timeStr);
    if (!range) return timeStr;
    const toHHMM = (totalMin) => {
        const h = Math.floor(totalMin / 60) % 24;
        const m = totalMin % 60;
        const ampm = h < 12 ? 'AM' : 'PM';
        const displayH = h === 0 ? 12 : h > 12 ? h - 12 : h;
        return `${String(displayH).padStart(2, '0')}:${String(m).padStart(2, '0')} ${ampm}`;
    };
    return `${toHHMM(range.start)} – ${toHHMM(range.end)}`;
}

function renderLiveClassesSlide() {
    const listEl = document.getElementById('liveSlideLiveClassesList');
    if (!listEl) return;
    
    const nowMin = getCurrentISTMinutes();
    const live = [];
    const upcoming = [];
    
    for (const [acharya, classes] of Object.entries(timetableData || {})) {
        (classes || []).forEach(c => {
            if (c.gana === 'इतरकार्यम्') return;
            const range = parseTimeRange(c.time);
            if (!range) return;
            const inRange = (range.start <= range.end)
                ? (nowMin >= range.start && nowMin < range.end)
                : (nowMin >= range.start || nowMin < range.end);
            const entry = {
                gana: c.gana,
                subject: c.subject,
                acharya: acharya,
                time: c.time,
                timeFormatted: formatTimeForDisplay(c.time)
            };
            if (inRange) live.push(entry);
            else {
                const diff = (range.start - nowMin + 1440) % 1440;
                if (diff > 0 && diff < 120) upcoming.push({ ...entry, diff });
            }
        });
    }
    
    listEl.innerHTML = '';
    
    if (live.length > 0) {
        live.forEach(c => {
            const card = document.createElement('div');
            card.style.background = 'rgba(183, 28, 28, 0.2)';
            card.style.borderLeft = '4px solid #B71C1C';
            card.style.borderRadius = '10px';
            card.style.padding = '14px 16px';
            card.style.color = '#FFFFFF';
            card.style.fontSize = '1.1rem';
            card.style.lineHeight = '1.5';
            card.innerHTML = `
                <div style="font-size: 0.75rem; color: #FFD700; font-weight: 700; text-transform: uppercase; letter-spacing: 1px;">${c.gana}</div>
                <div style="font-size: 1.3rem; font-weight: 700; margin: 4px 0 3px 0; font-family: 'Playfair Display', serif;">${escapeHtml(c.subject)}</div>
                <div style="font-size: 0.95rem; color: #E0E0E0;">आचार्यः ${escapeHtml(c.acharya)}</div>
                <div style="font-size: 0.95rem; color: #FFD700; margin-top: 3px;">⏰ ${c.timeFormatted}</div>
                <div style="font-size: 0.8rem; color: #B71C1C; margin-top: 6px;">🔴 प्रचलितम् (Live Now)</div>
            `;
            listEl.appendChild(card);
        });
    } else {
        const empty = document.createElement('div');
        empty.style.textAlign = 'center';
        empty.style.color = '#FFFFFF';
        empty.style.padding = '30px';
        empty.innerHTML = `
            <div style="font-size: 2.5rem; margin-bottom: 12px;">😴</div>
            <div style="font-size: 1.4rem; font-weight: 700; color: #FFD700; margin-bottom: 6px;">अस्मिन् समये कोऽपि पाठः न प्रचलति</div>
            <div style="font-size: 0.9rem; opacity: 0.8;">No class in progress right now.</div>
        `;
        listEl.appendChild(empty);
        
        if (upcoming.length > 0) {
            upcoming.sort((a, b) => a.diff - b.diff);
            const next = upcoming[0];
            const h = Math.floor(next.diff / 60);
            const m = next.diff % 60;
            const nextDiv = document.createElement('div');
            nextDiv.style.marginTop = '20px';
            nextDiv.style.textAlign = 'center';
            nextDiv.style.color = '#FFD700';
            nextDiv.style.fontSize = '1.1rem';
            nextDiv.style.fontWeight = '700';
            nextDiv.innerHTML = `आगामी पाठः — ${escapeHtml(next.subject)} (${escapeHtml(next.gana)}) • ${escapeHtml(next.acharya)} (${next.diff} निमेषानन्तरम्)`;
            listEl.appendChild(nextDiv);
        }
    }
}

function renderNoticesSlide() {
    const listEl = document.getElementById('liveSlideNoticesList');
    if (!listEl) return;

    // Use same data source as Notice Board tab: getNoticesData() (localStorage cache)
    const notices = getNoticesData() || [];

    if (notices.length === 0) {
        listEl.innerHTML = '<div style="text-align:center; color:#FFFFFF; padding:30px; font-size:1.1rem;">कोऽपि सूचना नास्ति (No active notices)</div>';
        return;
    }

    // Sort by date descending (newest first), limit to 6
    const sorted = [...notices].sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0)).slice(0, 6);

    listEl.innerHTML = '';

    sorted.forEach(n => {
        const cat = getCategoryBadge(n.category || n.Category || 'general');
        const noticeDate = n.date || n.Date || '';
        const formattedDate = noticeDate ? getSanskritDayAndDate(noticeDate) : '—';

        const card = document.createElement('div');
        card.style.background = 'rgba(255, 215, 0, 0.1)';
        card.style.border = '1px solid #FFD700';
        card.style.borderRadius = '10px';
        card.style.padding = '14px 16px';
        card.style.color = '#FFFFFF';
        card.style.fontSize = '1.05rem';
        card.style.lineHeight = '1.5';
        card.innerHTML = `
            <div style="display:flex; align-items:center; gap:8px; margin-bottom:6px;">
                <span style="background: ${cat.bg}; color: ${cat.text}; padding: 3px 8px; border-radius: var(--radius-pill); font-size: 0.65rem; font-weight: 700; text-transform: uppercase; flex-shrink: 0;">
                    ${cat.icon} ${cat.label}
                </span>
                <span style="font-size: 0.75rem; color: #B0B0B0; margin-left: auto;">${formattedDate}</span>
            </div>
            <div style="font-size: 1.25rem; font-weight: 700; margin: 3px 0 4px 0; font-family: 'Playfair Display', serif;">${escapeHtml(n.title || n.Title || '')}</div>
            <div style="font-size: 0.9rem; opacity: 0.95;">${escapeHtml(n.message || n.Message || n.description || n.Description || '')}</div>
        `;
        listEl.appendChild(card);
    });
}

function renderUpcomingClassesSlide() {
    const listEl = document.getElementById('liveSlideUpcomingList');
    if (!listEl) return;
    
    const nowMin = getCurrentISTMinutes();
    const todayStr = new Date().toISOString().split('T')[0];
    
    const upcoming = [];
    for (const [acharya, classes] of Object.entries(timetableData || {})) {
        (classes || []).forEach(c => {
            if (c.gana === 'इतरकार्यम्') return;
            const range = parseTimeRange(c.time);
            if (!range) return;
            const diff = (range.start - nowMin + 1440) % 1440;
            if (diff > 0 && diff < 480) { // within 8 hours
                upcoming.push({
                    gana: c.gana,
                    subject: c.subject,
                    acharya: acharya,
                    time: c.time,
                    timeFormatted: formatTimeForDisplay(c.time),
                    diff
                });
            }
        });
    }
    
    upcoming.sort((a, b) => a.diff - b.diff);
    
    listEl.innerHTML = '';
    
    if (upcoming.length === 0) {
        listEl.innerHTML = '<div style="text-align:center; color:#FFFFFF; padding:30px; font-size:1.1rem;">आजे कोऽपि आगामिनः पाठाः नास्ति (No upcoming classes today)</div>';
        return;
    }
    
    upcoming.slice(0, 9).forEach(c => {
        const h = Math.floor(c.diff / 60);
        const m = c.diff % 60;
        const card = document.createElement('div');
        card.style.background = 'rgba(255, 215, 0, 0.08)';
        card.style.border = '1px solid rgba(255, 215, 0, 0.3)';
        card.style.borderRadius = '10px';
        card.style.padding = '14px 16px';
        card.style.color = '#FFFFFF';
        card.style.fontSize = '1.1rem';
        card.style.lineHeight = '1.5';
        card.innerHTML = `
            <div style="font-size: 0.75rem; color: #FFD700; font-weight: 700; text-transform: uppercase; letter-spacing: 1px;">${c.gana}</div>
            <div style="font-size: 1.3rem; font-weight: 700; margin: 4px 0 3px 0; font-family: 'Playfair Display', serif;">${escapeHtml(c.subject)}</div>
            <div style="font-size: 0.95rem; color: #E0E0E0;">आचार्यः ${escapeHtml(c.acharya)}</div>
            <div style="font-size: 0.95rem; color: #FFD700; margin-top: 3px;">⏰ ${c.timeFormatted}</div>
            <div style="font-size: 0.85rem; color: #B71C1C; margin-top: 6px;">${h} घण्टा ${m} निमेषानन्तरम्</div>
        `;
        listEl.appendChild(card);
    });
}

// Initialize live display if ?mode=display URL param
(function checkLiveDisplayMode() {
    const params = new URLSearchParams(window.location.search);
    if (params.get('mode') === 'display') {
        // Fetch fresh data immediately (with retry), then enter live display
        fetchAndCacheData().then(() => {
            enterLiveDisplay();
            // Re-render whenever data refreshes
            startLiveDisplayDataRefresh();
        }).catch(() => {
            // Even if fetch fails, still enter live display (may show cached/empty data)
            enterLiveDisplay();
            startLiveDisplayDataRefresh();
        });
    } else if (window.innerWidth >= 768) {
        startLiveDisplayIdle();
    }
})();