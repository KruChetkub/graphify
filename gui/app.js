// State Management
let isRunning = false;
let currentCommandArgs = [];

// DOM Elements
const tabButtons = document.querySelectorAll('.nav-item');
const tabPanes = document.querySelectorAll('.tab-pane');
const statusBadge = document.getElementById('status-badge');
const commandText = document.getElementById('command-text');
const consoleOutput = document.getElementById('console-output');
const terminalBody = document.querySelector('.terminal-body');

// Inputs & Controls
const projectPathInput = document.getElementById('project-path');
const backendSelect = document.getElementById('backend-select');

// Query Inputs
const queryRadioButtons = document.querySelectorAll('input[name="query-action"]');
const inputQueryText = document.getElementById('input-query-text');
const inputsPath = document.getElementById('inputs-path');
const inputExplainNode = document.getElementById('input-explain-node');
const queryTextInput = document.getElementById('query-text');
const pathStartInput = document.getElementById('path-start');
const pathEndInput = document.getElementById('path-end');
const explainNodeInput = document.getElementById('explain-node');

// Settings Elements
const envKeySelect = document.getElementById('env-key-select');
const envKeyValue = document.getElementById('env-key-value');
const apiKeysListContainer = document.getElementById('api-keys-list-container');

// Action Buttons
const btnExtract = document.getElementById('btn-extract');
const btnUpdate = document.getElementById('btn-update');
const btnCluster = document.getElementById('btn-cluster');
const btnLabel = document.getElementById('btn-label');
const btnRunQuery = document.getElementById('btn-run-query');
const btnSaveKey = document.getElementById('btn-save-key');
const btnOpenHtml = document.getElementById('btn-open-html');
const btnClearConsole = document.getElementById('btn-clear-console');
const btnCancel = document.getElementById('btn-cancel');
const btnCallflow = document.getElementById('btn-callflow');
const btnOpenCallflow = document.getElementById('btn-open-callflow');

// Progress Bar Elements
const progressWrap = document.getElementById('progress-wrap');
const progressBarFill = document.getElementById('progress-bar-fill');
const progressLabel = document.getElementById('progress-label');
const progressCount = document.getElementById('progress-count');


// Modal Elements
const modalOverlay = document.getElementById('result-modal-overlay');
const modalIcon = document.getElementById('modal-icon');
const modalTitle = document.getElementById('modal-title');
const modalMessage = document.getElementById('modal-message');
const modalDetails = document.getElementById('modal-details');
const btnModalClose = document.getElementById('btn-modal-close');

function showModal(success, title, message, details = '') {
    modalIcon.textContent = success ? '✅' : '❌';
    modalIcon.className = success ? 'modal-icon' : 'modal-icon error';
    modalTitle.textContent = title;
    modalMessage.textContent = message;
    modalDetails.textContent = details;
    modalOverlay.classList.remove('hidden');
    // Re-trigger animation
    const container = modalOverlay.querySelector('.modal-container');
    container.style.animation = 'none';
    container.offsetHeight; // force reflow
    container.style.animation = '';
}

function hideModal() {
    modalOverlay.classList.add('hidden');
}

btnModalClose.addEventListener('click', hideModal);
modalOverlay.addEventListener('click', (e) => {
    if (e.target === modalOverlay) hideModal();
});

// --- Tab Switching Logic ---
tabButtons.forEach(btn => {
    btn.addEventListener('click', () => {
        const targetTab = btn.getAttribute('data-tab');
        
        tabButtons.forEach(b => b.classList.remove('active'));
        tabPanes.forEach(p => p.classList.remove('active'));
        
        btn.classList.add('active');
        document.getElementById(`tab-${targetTab}`).classList.add('active');
        
        updateCommandPreview();
    });
});

// --- Query Actions Switcher ---
queryRadioButtons.forEach(radio => {
    radio.addEventListener('change', () => {
        const val = radio.value;
        inputQueryText.classList.add('hidden');
        inputsPath.classList.add('hidden');
        inputExplainNode.classList.add('hidden');
        
        if (val === 'query') {
            inputQueryText.classList.remove('hidden');
        } else if (val === 'path') {
            inputsPath.classList.remove('hidden');
        } else if (val === 'explain') {
            inputExplainNode.classList.remove('hidden');
        }
        updateCommandPreview();
    });
});

// --- Command Preview Generator ---
function getActiveTab() {
    const activeTabButton = document.querySelector('.nav-item.active');
    return activeTabButton ? activeTabButton.getAttribute('data-tab') : 'build';
}

function updateCommandPreview() {
    const tab = getActiveTab();
    const pPath = projectPathInput.value.trim() || '.';
    const backend = backendSelect.value;
    
    let args = [];
    
    if (tab === 'build') {
        // We evaluate based on which button is clicked, but let's show default 'extract' for preview
        args = ['extract', pPath, '--backend', backend];
    } else if (tab === 'query') {
        const actionType = document.querySelector('input[name="query-action"]:checked').value;
        const outPath = `${pPath}/graphify-out/graph.json`;
        
        if (actionType === 'query') {
            const queryVal = queryTextInput.value.trim() || 'คำถามเกี่ยวกับโค้ด';
            args = ['query', queryVal, '--graph', outPath];
        } else if (actionType === 'path') {
            const startVal = pathStartInput.value.trim() || 'NodeStart';
            const endVal = pathEndInput.value.trim() || 'NodeEnd';
            args = ['path', startVal, endVal, '--graph', outPath];
        } else if (actionType === 'explain') {
            const nodeVal = explainNodeInput.value.trim() || 'NodeName';
            args = ['explain', nodeVal, '--graph', outPath];
        }
    } else {
        commandText.textContent = "# Settings Tab - Configure variables below";
        currentCommandArgs = [];
        return;
    }
    
    currentCommandArgs = args;
    commandText.textContent = `python -m graphify ${args.map(arg => {
        if (arg.includes(' ') || arg === 'คำถามเกี่ยวกับโค้ด') {
            return `"${arg}"`;
        }
        return arg;
    }).join(' ')}`;
}

// Add event listeners to all input controls to update preview dynamically
[projectPathInput, backendSelect, queryTextInput, pathStartInput, pathEndInput, explainNodeInput].forEach(el => {
    el.addEventListener('input', updateCommandPreview);
    el.addEventListener('change', updateCommandPreview);
});

// --- API Key / Environment Status ---
async function checkKeyStatus() {
    try {
        const resp = await fetch('/api/get_env');
        const data = await resp.json();
        
        if (apiKeysListContainer) {
            apiKeysListContainer.innerHTML = '';
            
            const entries = Object.entries(data);
            if (entries.length === 0) {
                apiKeysListContainer.innerHTML = '<div style="color: var(--text-muted); font-size: 13px;">ยังไม่มีการตั้งค่าคีย์ใดๆ</div>';
                return;
            }
            
            entries.forEach(([key, info]) => {
                const item = document.createElement('div');
                item.className = 'api-key-item';
                
                const name = document.createElement('span');
                name.className = 'api-key-name';
                name.textContent = key;
                
                const right = document.createElement('div');
                right.className = 'api-key-right';
                
                const val = document.createElement('span');
                val.className = 'api-key-val';
                val.textContent = info.masked;
                
                const status = document.createElement('span');
                status.className = `api-key-status ${info.has_key ? 'set' : 'unset'}`;
                status.textContent = info.has_key ? 'SET' : 'UNSET';
                
                right.appendChild(val);
                right.appendChild(status);
                item.appendChild(name);
                item.appendChild(right);
                apiKeysListContainer.appendChild(item);
            });
        }
    } catch (err) {
        console.error("Error fetching env:", err);
        if (apiKeysListContainer) {
            apiKeysListContainer.innerHTML = '<div style="color: var(--text-danger); font-size: 13px;">ไม่สามารถโหลดรายการคีย์ได้</div>';
        }
    }
}

btnSaveKey.addEventListener('click', async () => {
    const key = envKeySelect.value;
    const value = envKeyValue.value.trim();
    if (!value) {
        alert("กรุณากรอก API Key ก่อนบันทึก");
        return;
    }
    
    btnSaveKey.disabled = true;
    try {
        const resp = await fetch('/api/set_env', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                "key": key,
                "value": value
            })
        });
        const res = await resp.json();
        if (res.status === 'ok') {
            alert(res.message);
            envKeyValue.value = "";
            await checkKeyStatus();
        } else if (res.status === 'duplicate') {
            alert(`⚠️ แจ้งเตือน: ${res.message}`);
            envKeyValue.value = "";
        } else {
            alert(`เกิดข้อผิดพลาด: ${res.error || 'ไม่สามารถบันทึกได้'}`);
        }
    } catch (err) {
        alert("เกิดข้อผิดพลาดในการบันทึก: " + err);
    } finally {
        btnSaveKey.disabled = false;
    }
});

// --- Command Execution Logic ---
let elapsedInterval = null;
const originalBtnLabels = new Map();

function setStatus(running, activeBtn) {
    isRunning = running;
    
    // Get all standard buttons and reference run buttons
    const allActionBtns = [
        btnExtract, btnUpdate, btnCluster, btnLabel, btnRunQuery, btnCallflow,
        ...document.querySelectorAll('.btn-run-cmd')
    ];

    if (running) {
        statusBadge.textContent = "Running";
        statusBadge.className = "badge running";
        
        // Show Cancel button and reset progress bar state
        if (btnCancel) btnCancel.classList.remove('hidden');
        if (progressWrap) {
            progressWrap.classList.remove('hidden');
            progressBarFill.style.width = '0%';
            progressLabel.textContent = 'กำลังเริ่มต้นคำสั่ง...';
            progressCount.textContent = '';
        }
        
        // Disable action buttons & show spinner on clicked button
        allActionBtns.forEach(btn => {
            btn.disabled = true;
            if (btn === activeBtn) {
                originalBtnLabels.set(btn, btn.innerHTML);
                btn.innerHTML = '<span class="spinner"></span> กำลังทำงาน...';
                btn.classList.add('btn-loading');
            }
        });
        
        // Show loading indicator in console
        consoleOutput.textContent = '⏳ กำลังเริ่มต้นคำสั่ง...\n';
        
        // Start elapsed timer
        const startMs = Date.now();
        elapsedInterval = setInterval(() => {
            const elapsed = ((Date.now() - startMs) / 1000).toFixed(0);
            statusBadge.textContent = 'Running (' + elapsed + 's)';
        }, 1000);
    } else {
        statusBadge.textContent = "Idle";
        statusBadge.className = "badge idle";
        
        // Hide Cancel button and progress wrap
        if (btnCancel) btnCancel.classList.add('hidden');
        if (progressWrap) progressWrap.classList.add('hidden');
        
        // Restore button labels & enable all
        allActionBtns.forEach(btn => {
            btn.disabled = false;
            if (originalBtnLabels.has(btn)) {
                btn.innerHTML = originalBtnLabels.get(btn);
                btn.classList.remove('btn-loading');
            }
        });
        originalBtnLabels.clear();
        
        // Stop elapsed timer
        if (elapsedInterval) {
            clearInterval(elapsedInterval);
            elapsedInterval = null;
        }
    }
}

function appendToConsole(text, clearFirst) {
    if (clearFirst) {
        consoleOutput.textContent = '';
    }
    consoleOutput.textContent += text;
    terminalBody.scrollTop = terminalBody.scrollHeight;
}

async function runGraphifyCommand(args, activeBtn, cwd = null) {
    if (isRunning) return;
    setStatus(true, activeBtn);
    
    const startTime = Date.now();
    let returnCode = -1;
    let hadError = false;
    
    try {
        const response = await fetch('/api/run', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ args: args, env: {}, cwd: cwd })
        });
        
        if (!response.body) {
            appendToConsole("Error: SSE response body is empty\n");
            hadError = true;
            setStatus(false);
            showModal(false, 'เกิดข้อผิดพลาด', 'ไม่สามารถเชื่อมต่อกับ Server ได้', 'SSE response body is empty');
            return;
        }
        
        const reader = response.body.getReader();
        const decoder = new TextDecoder("utf-8");
        let buffer = "";
        
        let shouldClose = false;
        while (true) {
            const { value, done } = await reader.read();
            if (done || shouldClose) break;
            
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n");
            buffer = lines.pop(); // Keep incomplete line
            
            for (const line of lines) {
                if (line.startsWith("data: ")) {
                    try {
                        const message = JSON.parse(line.slice(6));
                        appendToConsole(message);
                        // Parse return code from process finish message
                        if (typeof message === 'string') {
                            if (message.includes('[Process finished with code')) {
                                const match = message.match(/code (\d+)/);
                                if (match) returnCode = parseInt(match[1]);
                                shouldClose = true;
                            }
                            
                            // Parse progress
                            if (progressWrap && progressBarFill && progressLabel && progressCount) {
                                // 1. AST Extraction progress
                                if (message.includes("AST extraction:")) {
                                    const match = message.match(/AST extraction:\s*(\d+)\/(\d+)/);
                                    if (match) {
                                        const current = parseInt(match[1]);
                                        const total = parseInt(match[2]);
                                        const percent = Math.round((current / total) * 100);
                                        progressBarFill.style.width = `${percent}%`;
                                        progressLabel.textContent = "กำลังวิเคราะห์ไฟล์โค้ด (AST)...";
                                        progressCount.textContent = `${current} / ${total} ไฟล์ (${percent}%)`;
                                    }
                                }
                                // 2. Semantic Extraction progress
                                else if (message.includes("chunk ") && message.message?.includes?.("done") || (typeof message === 'string' && message.includes("chunk ") && message.includes("done"))) {
                                    const match = message.match(/chunk\s*(\d+)\/(\d+)\s*done/);
                                    if (match) {
                                        const current = parseInt(match[1]);
                                        const total = parseInt(match[2]);
                                        const percent = Math.round((current / total) * 100);
                                        progressBarFill.style.width = `${percent}%`;
                                        progressLabel.textContent = "กำลังวิเคราะห์เนื้อหาด้วย AI (Semantic)...";
                                        progressCount.textContent = `${current} / ${total} ส่วน (${percent}%)`;
                                    }
                                }
                                // 3. Status Phase messages
                                else if (message.toLowerCase().includes("scanning")) {
                                    progressBarFill.style.width = "5%";
                                    progressLabel.textContent = "กำลังสแกนหาไฟล์ในโปรเจกต์...";
                                }
                                else if (message.includes("AST extraction on")) {
                                    progressBarFill.style.width = "10%";
                                    progressLabel.textContent = "กำลังเริ่มต้นวิเคราะห์โครงสร้างโค้ด...";
                                }
                                else if (message.includes("semantic extraction on")) {
                                    progressBarFill.style.width = "30%";
                                    progressLabel.textContent = "กำลังเริ่มต้นวิเคราะห์เนื้อหาเชิงลึก...";
                                }
                                else if (message.includes("Re-clustering") || message.includes("clustering")) {
                                    progressBarFill.style.width = "85%";
                                    progressLabel.textContent = "กำลังวิเคราะห์โครงสร้างกลุ่มความสัมพันธ์ (Clustering)...";
                                }
                                else if (message.includes("Labeling communities") || message.includes("Labeling")) {
                                    progressBarFill.style.width = "95%";
                                    progressLabel.textContent = "กำลังตั้งชื่อกลุ่มตามบทบาทด้วย AI (Labeling)...";
                                }
                            }
                        }
                    } catch (e) {
                        // Ignore parsing errors of raw strings
                    }
                }
            }
            if (shouldClose) break;
        }
        
        // Flush remaining buffer
        if (buffer.startsWith("data: ")) {
            try {
                const message = JSON.parse(buffer.slice(6));
                appendToConsole(message);
                if (typeof message === 'string') {
                    if (message.includes('[Process finished with code')) {
                        const match = message.match(/code (\d+)/);
                        if (match) returnCode = parseInt(match[1]);
                    }
                }
            } catch (e) {}
        }
        
    } catch (err) {
        appendToConsole(`\nExecution Error: ${err}\n`);
        hadError = true;
    } finally {
        setStatus(false);
        
        const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
        const cmdLabel = args[0] || 'command';
        
        if (hadError) {
            showModal(false, 'เกิดข้อผิดพลาด', `คำสั่ง ${cmdLabel} ล้มเหลว`, `ใช้เวลา: ${elapsed} วินาที`);
        } else if (returnCode === 0) {
            showModal(true, 'สำเร็จ!', `คำสั่ง ${cmdLabel} ทำงานเสร็จสมบูรณ์`, `Return code: 0 | ใช้เวลา: ${elapsed} วินาที`);
        } else {
            showModal(false, 'ทำงานเสร็จ (มีข้อผิดพลาด)', `คำสั่ง ${cmdLabel} จบด้วย return code ${returnCode}`, `Return code: ${returnCode} | ใช้เวลา: ${elapsed} วินาที`);
        }
    }
}

// --- Action Listeners ---
btnExtract.addEventListener('click', () => {
    const pPath = projectPathInput.value.trim() || '.';
    const backend = backendSelect.value;
    
    let args = ['extract', pPath, '--backend', backend];
    
    runGraphifyCommand(args, btnExtract);
});

btnUpdate.addEventListener('click', () => {
    const pPath = projectPathInput.value.trim() || '.';
    runGraphifyCommand(['update', pPath], btnUpdate);
});

btnCluster.addEventListener('click', () => {
    const pPath = projectPathInput.value.trim() || '.';
    const backend = backendSelect.value;
    runGraphifyCommand(['cluster-only', pPath, `--backend=${backend}`], btnCluster);
});

btnLabel.addEventListener('click', () => {
    const pPath = projectPathInput.value.trim() || '.';
    const backend = backendSelect.value;
    runGraphifyCommand(['label', pPath, `--backend=${backend}`], btnLabel);
});

btnRunQuery.addEventListener('click', () => {
    const pPath = projectPathInput.value.trim() || '.';
    const actionType = document.querySelector('input[name="query-action"]:checked').value;
    const outPath = `${pPath}/graphify-out/graph.json`;
    
    let args = [];
    if (actionType === 'query') {
        const queryVal = queryTextInput.value.trim();
        if (!queryVal) { alert("กรุณากรอกคำถาม"); return; }
        args = ['query', queryVal, '--graph', outPath];
    } else if (actionType === 'path') {
        const startVal = pathStartInput.value.trim();
        const endVal = pathEndInput.value.trim();
        if (!startVal || !endVal) { alert("กรุณากรอกจุดเริ่มต้นและจุดสิ้นสุด"); return; }
        args = ['path', startVal, endVal, '--graph', outPath];
    } else if (actionType === 'explain') {
        const nodeVal = explainNodeInput.value.trim();
        if (!nodeVal) { alert("กรุณากรอกชื่อฟังก์ชัน"); return; }
        args = ['explain', nodeVal, '--graph', outPath];
    }
    
    runGraphifyCommand(args);
});

// Cancel action trigger
if (btnCancel) {
    btnCancel.addEventListener('click', async () => {
        if (btnCancel.disabled) return;
        btnCancel.disabled = true;
        btnCancel.innerHTML = '<span class="spinner"></span> กำลังยกเลิก...';
        try {
            const resp = await fetch('/api/kill', { method: 'POST' });
            const data = await resp.json();
            appendToConsole("\n⚠️ [การทำงานถูกยกเลิกโดยผู้ใช้]\n");
        } catch (err) {
            appendToConsole(`\n❌ Error cancelling: ${err}\n`);
        } finally {
            btnCancel.disabled = false;
            btnCancel.innerHTML = '⛔ Cancel';
            setStatus(false);
        }
    });
}

// Open graph.html trigger
btnOpenHtml.addEventListener('click', async () => {
    const pPath = projectPathInput.value.trim() || '.';
    try {
        const resp = await fetch('/api/open_graph', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ "project_path": pPath })
        });
        const data = await resp.json();
        if (data.status !== 'ok') {
            alert("ไม่พบไฟล์ graph.html กรุณารัน Cluster & Create HTML ก่อน");
        }
    } catch (err) {
        alert("เกิดข้อผิดพลาดในการเปิดไฟล์: " + err);
    }
});

// Generate Callflow trigger
btnCallflow.addEventListener('click', () => {
    const pPath = projectPathInput.value.trim() || '.';
    runGraphifyCommand(['export', 'callflow-html'], btnCallflow, pPath);
});

// Open Callflow HTML trigger
btnOpenCallflow.addEventListener('click', async () => {
    const pPath = projectPathInput.value.trim() || '.';
    try {
        const resp = await fetch('/api/open_callflow', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ "project_path": pPath })
        });
        const data = await resp.json();
        if (data.status !== 'ok') {
            alert("ไม่พบไฟล์ Callflow HTML กรุณารัน Generate Callflow ก่อน");
        }
    } catch (err) {
        alert("เกิดข้อผิดพลาดในการเปิดไฟล์: " + err);
    }
});

// Clear console trigger
btnClearConsole.addEventListener('click', () => {
    consoleOutput.textContent = "Console cleared.\n";
});

// --- Event Listener for Reference Buttons ---
document.addEventListener('click', async (e) => {
    const btn = e.target.closest('.btn-run-cmd');
    if (!btn || isRunning) return;
    
    let args = JSON.parse(btn.getAttribute('data-args') || '[]');
    const promptsData = JSON.parse(btn.getAttribute('data-prompts') || '{}');
    
    const pPath = projectPathInput.value.trim() || '.';
    
    // 1. Process placeholders via prompting
    for (const placeholder in promptsData) {
        const promptText = promptsData[placeholder];
        let defaultVal = "";
        
        // Try to guess smart defaults
        if (placeholder === '{path}') {
            defaultVal = pPath === '.' ? './docs' : `${pPath}/docs`;
        } else if (placeholder === '{query}') {
            defaultVal = "what connects auth to the database?";
        } else if (placeholder === '{start}') {
            defaultVal = "UserService";
        } else if (placeholder === '{end}') {
            defaultVal = "DatabasePool";
        } else if (placeholder === '{node}') {
            defaultVal = "RateLimiter";
        } else if (placeholder === '{pr_number}') {
            defaultVal = "42";
        } else if (placeholder === '{g1}') {
            defaultVal = "a.json";
        } else if (placeholder === '{g2}') {
            defaultVal = "b.json";
        } else if (placeholder === '{url}') {
            defaultVal = "https://arxiv.org/abs/1706.03762";
        } else if (placeholder === '{youtube_url}') {
            defaultVal = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
        }
        
        const userInput = prompt(promptText, defaultVal);
        if (userInput === null) {
            // User cancelled the prompt
            return;
        }
        const val = userInput.trim();
        if (!val) {
            alert("กรุณากรอกข้อมูลที่จำเป็น");
            return;
        }
        
        // Replace in arguments array
        args = args.map(arg => arg.replace(placeholder, val));
    }
    
    // 2. Update the Command Preview box
    commandText.textContent = `python -m graphify ${args.map(arg => {
        if (arg.includes(' ') || arg.includes('"')) {
            return `"${arg.replace(/"/g, '\\"')}"`;
        }
        return arg;
    }).join(' ')}`;
    
    // 3. Run the command with project path as CWD
    await runGraphifyCommand(args, btn, pPath);
});

// --- Initialize ---
checkKeyStatus();
updateCommandPreview();
