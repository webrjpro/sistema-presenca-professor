// =============================================
// Professor.js - Lógica do Painel do Professor
// =============================================

// Auth guard
const currentUser = requireAuth('professor');
if (currentUser) {
    document.getElementById('userName').textContent = currentUser.name;
    document.getElementById('userAvatar').textContent = currentUser.name.charAt(0).toUpperCase();
    initProfessor();
}

let courses = [];
let currentStudents = [];
let currentSessionId = null;
let editingSessionId = null;

// ===== Inicialização =====
async function initProfessor() {
    // Setar data e hora atual
    const now = new Date();
    const dateStr = now.toISOString().split('T')[0];
    const timeStr = now.toTimeString().substring(0, 5);
    
    const dateInput = document.getElementById('attDate');
    const timeInput = document.getElementById('attTime');
    if (dateInput) dateInput.value = dateStr;
    if (timeInput) timeInput.value = timeStr;

    await loadCourses();
}

// ===== Navegação =====
function switchSection(section) {
    document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
    document.querySelectorAll('.nav-item[data-section]').forEach(n => n.classList.remove('active'));

    document.getElementById(`section-${section}`).classList.add('active');
    document.querySelector(`.nav-item[data-section="${section}"]`).classList.add('active');

    switch (section) {
        case 'courses': loadCourses(); break;
        case 'attendance': loadCoursesForAttendance(); break;
        case 'history': loadCoursesForHistory(); loadHistory(); break;
        case 'statistics': loadCoursesForProfStats(); break;
    }
}

// ===== MEUS CURSOS =====
async function loadCourses() {
    try {
        courses = await apiRequest('/professor/courses');
        const grid = document.getElementById('coursesGrid');
        const empty = document.getElementById('coursesEmpty');

        if (courses.length === 0) {
            grid.innerHTML = '';
            empty.classList.remove('hidden');
            return;
        }

        empty.classList.add('hidden');
        grid.innerHTML = courses.map(c => `
            <div class="stat-card" style="cursor: pointer;" onclick="goToAttendance(${c.id})">
                <div class="stat-icon blue">📚</div>
                <div class="stat-info">
                    <div class="stat-value" style="font-size: 1.2rem;">${c.name}</div>
                    <div class="stat-label">${c.code} • ${c.student_count} alunos • ${c.session_count} aulas</div>
                </div>
            </div>
        `).join('');
    } catch (err) {
        console.error('Erro ao carregar cursos:', err);
        showToast('Erro ao carregar cursos', 'error');
    }
}

function goToAttendance(courseId) {
    switchSection('attendance');
    setTimeout(() => {
        document.getElementById('attCourse').value = courseId;
        loadStudentsForAttendance();
    }, 100);
}

// ===== NOVA CHAMADA =====
function loadCoursesForAttendance() {
    const select = document.getElementById('attCourse');
    select.innerHTML = '<option value="">-- Selecione um curso --</option>' +
        courses.map(c => `<option value="${c.id}">${c.name} (${c.code})</option>`).join('');
}

async function loadStudentsForAttendance() {
    const courseId = document.getElementById('attCourse').value;
    const area = document.getElementById('attendanceArea');
    const empty = document.getElementById('attendanceEmpty');

    if (!courseId) {
        area.classList.add('hidden');
        empty.classList.remove('hidden');
        return;
    }

    try {
        currentStudents = await apiRequest(`/professor/courses/${courseId}/students`);

        if (currentStudents.length === 0) {
            area.classList.add('hidden');
            empty.classList.remove('hidden');
            empty.querySelector('h3').textContent = 'Nenhum aluno neste curso';
            empty.querySelector('p').textContent = 'O administrador precisa importar alunos via Excel';
            return;
        }

        empty.classList.add('hidden');
        area.classList.remove('hidden');

        const list = document.getElementById('attendanceList');
        list.innerHTML = currentStudents.map((s, i) => `
            <div class="attendance-item" data-student-id="${s.id}">
                <div class="student-info">
                    <div class="student-number">${i + 1}</div>
                    <div>
                        <div class="student-name">${s.name}</div>
                        <div class="student-enrollment">${s.enrollment_number}</div>
                    </div>
                </div>
                <div class="attendance-options">
                    <label>
                        <input type="radio" name="att_${s.id}" value="P" onchange="updateSummary()">
                        <span class="attendance-btn present">P</span>
                    </label>
                    <label>
                        <input type="radio" name="att_${s.id}" value="F" onchange="updateSummary()">
                        <span class="attendance-btn absent">F</span>
                    </label>
                </div>
            </div>
        `).join('');

        updateSummary();
    } catch (err) {
        showToast(err.message, 'error');
    }
}

function markAll(status) {
    currentStudents.forEach(s => {
        const radio = document.querySelector(`input[name="att_${s.id}"][value="${status}"]`);
        if (radio) radio.checked = true;
    });
    updateSummary();
}

function updateSummary() {
    let present = 0;
    let absent = 0;

    currentStudents.forEach(s => {
        const checked = document.querySelector(`input[name="att_${s.id}"]:checked`);
        if (checked) {
            if (checked.value === 'P') present++;
            else absent++;
        }
    });

    document.getElementById('summaryPresent').textContent = present;
    document.getElementById('summaryAbsent').textContent = absent;
    document.getElementById('summaryTotal').textContent = currentStudents.length;
}

async function submitAttendance() {
    const courseId = document.getElementById('attCourse').value;
    const topic = document.getElementById('attTopic').value.trim();
    const sessionDate = document.getElementById('attDate').value;
    const startTime = document.getElementById('attTime').value;

    if (!courseId) {
        showToast('Selecione um curso', 'warning');
        return;
    }

    // Coletar presenças
    const attendances = [];
    let allMarked = true;

    currentStudents.forEach(s => {
        const checked = document.querySelector(`input[name="att_${s.id}"]:checked`);
        if (!checked) {
            allMarked = false;
        } else {
            attendances.push({ student_id: s.id, status: checked.value });
        }
    });

    if (!allMarked) {
        showToast('Marque a presença de todos os alunos antes de enviar', 'warning');
        return;
    }

    const btn = document.getElementById('submitAttendance');
    btn.disabled = true;
    btn.textContent = '⏳ Enviando...';

    try {
        // 1. Criar sessão
        const session = await apiRequest('/professor/sessions', {
            method: 'POST',
            body: JSON.stringify({ 
                course_id: courseId, 
                topic, 
                session_date: sessionDate,
                start_time: startTime + ':00'
            })
        });

        // 2. Registrar presenças
        await apiRequest(`/professor/sessions/${session.id}/attendance`, {
            method: 'POST',
            body: JSON.stringify({ attendances })
        });

        currentSessionId = session.id;

        showToast('Chamada registrada com sucesso!', 'success');

        // 3. Oferecer download do PDF
        if (confirm('Chamada enviada! Deseja baixar o relatório em PDF?')) {
            await downloadPDF(session.id);
        }

        // Resetar formulário
        document.getElementById('attTopic').value = '';
        loadStudentsForAttendance();

    } catch (err) {
        showToast(err.message, 'error');
    } finally {
        btn.disabled = false;
        btn.textContent = '📤 Enviar Chamada';
    }
}

// ===== PAUTA DE AULAS (Histórico) =====
function loadCoursesForHistory() {
    const select = document.getElementById('historyCourse');
    select.innerHTML = '<option value="">-- Todos os cursos --</option>' +
        courses.map(c => `<option value="${c.id}">${c.name} (${c.code})</option>`).join('');
}

async function loadHistory() {
    try {
        const courseId = document.getElementById('historyCourse').value;
        let url = '/professor/sessions';
        if (courseId) url += `?course_id=${courseId}`;

        const sessions = await apiRequest(url);
        const container = document.getElementById('historyList');
        const empty = document.getElementById('historyEmpty');

        if (sessions.length === 0) {
            container.innerHTML = '';
            empty.classList.remove('hidden');
            return;
        }

        empty.classList.add('hidden');

        // Agrupar por mês
        const grouped = {};
        sessions.forEach(s => {
            const date = new Date(s.session_date + 'T00:00:00');
            const monthKey = date.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
            if (!grouped[monthKey]) grouped[monthKey] = [];
            grouped[monthKey].push(s);
        });

        container.innerHTML = Object.entries(grouped).map(([month, items]) => `
            <div class="card mb-24">
                <div class="card-header">
                    <h3>📅 ${month.charAt(0).toUpperCase() + month.slice(1)}</h3>
                </div>
                <div class="table-container">
                    <table>
                        <thead>
                            <tr>
                                <th>Data</th>
                                <th>Horário</th>
                                <th>Curso</th>
                                <th>Assunto</th>
                                <th>Presentes</th>
                                <th>Faltas</th>
                                <th>Status</th>
                                <th>Ações</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${items.map(s => `
                                <tr>
                                    <td style="font-weight: 500; color: var(--text-primary);">${formatDate(s.session_date)}</td>
                                    <td>${formatTime(s.start_time)}${s.end_time ? ' - ' + formatTime(s.end_time) : ''}</td>
                                    <td>${s.course_name}</td>
                                    <td>${s.topic || '<span style="color: var(--text-muted);">-</span>'}</td>
                                    <td><span class="badge badge-success">✓ ${s.present_count}</span></td>
                                    <td><span class="badge badge-danger">✗ ${s.absent_count}</span></td>
                                    <td><span class="badge ${s.status === 'closed' ? 'badge-success' : 'badge-warning'}">${s.status === 'closed' ? 'Fechada' : 'Aberta'}</span></td>
                                    <td>
                                        <div class="flex gap-8">
                                            <button class="btn btn-sm btn-outline" onclick="openEditAttendance(${s.id})">✏️</button>
                                            <button class="btn btn-sm btn-primary" onclick="downloadPDF(${s.id})">📄</button>
                                        </div>
                                    </td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            </div>
        `).join('');
    } catch (err) {
        console.error('Erro ao carregar histórico:', err);
        showToast('Erro ao carregar histórico', 'error');
    }
}

// ===== EDITAR PRESENÇA =====
async function openEditAttendance(sessionId) {
    editingSessionId = sessionId;

    try {
        const attendances = await apiRequest(`/professor/sessions/${sessionId}/attendance`);
        
        const list = document.getElementById('editAttendanceList');
        list.innerHTML = attendances.map((a, i) => `
            <div class="attendance-item" data-student-id="${a.student_id}">
                <div class="student-info">
                    <div class="student-number">${i + 1}</div>
                    <div>
                        <div class="student-name">${a.student_name}</div>
                        <div class="student-enrollment">${a.enrollment_number}</div>
                    </div>
                </div>
                <div class="attendance-options">
                    <label>
                        <input type="radio" name="edit_${a.student_id}" value="P" ${a.status === 'P' ? 'checked' : ''}>
                        <span class="attendance-btn present">P</span>
                    </label>
                    <label>
                        <input type="radio" name="edit_${a.student_id}" value="F" ${a.status === 'F' ? 'checked' : ''}>
                        <span class="attendance-btn absent">F</span>
                    </label>
                </div>
            </div>
        `).join('');

        document.getElementById('editAttendanceModal').classList.remove('hidden');
    } catch (err) {
        showToast(err.message, 'error');
    }
}

function closeEditModal() {
    document.getElementById('editAttendanceModal').classList.add('hidden');
    editingSessionId = null;
}

async function saveEditedAttendance() {
    if (!editingSessionId) return;

    const items = document.querySelectorAll('#editAttendanceList .attendance-item');
    const attendances = [];

    items.forEach(item => {
        const studentId = item.dataset.studentId;
        const checked = item.querySelector(`input[name="edit_${studentId}"]:checked`);
        if (checked) {
            attendances.push({ student_id: parseInt(studentId), status: checked.value });
        }
    });

    try {
        await apiRequest(`/professor/sessions/${editingSessionId}/attendance`, {
            method: 'PUT',
            body: JSON.stringify({ attendances })
        });

        showToast('Presença atualizada com sucesso!', 'success');
        closeEditModal();
        loadHistory();
    } catch (err) {
        showToast(err.message, 'error');
    }
}

// ===== ESTATÍSTICAS =====
function loadCoursesForProfStats() {
    const select = document.getElementById('statsCourseProf');
    select.innerHTML = '<option value="">-- Selecione um curso --</option>' +
        courses.map(c => `<option value="${c.id}">${c.name} (${c.code})</option>`).join('');
}

async function loadProfessorStatistics() {
    const courseId = document.getElementById('statsCourseProf').value;
    const tbody = document.getElementById('profStatsTable');

    if (!courseId) {
        tbody.innerHTML = '';
        return;
    }

    try {
        const stats = await apiRequest(`/professor/statistics/course/${courseId}`);

        if (stats.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" style="text-align: center; color: var(--text-muted);">Sem dados de presença</td></tr>';
            return;
        }

        tbody.innerHTML = stats.map(s => {
            const pct = parseFloat(s.percentage);
            const color = pct >= 75 ? 'var(--success)' : pct >= 50 ? 'var(--warning)' : 'var(--danger)';
            return `
                <tr>
                    <td style="font-weight: 500; color: var(--text-primary);">${s.name}</td>
                    <td>${s.enrollment_number}</td>
                    <td>${s.total_sessions}</td>
                    <td><span class="badge badge-success">${s.total_present}</span></td>
                    <td><span class="badge badge-danger">${s.total_absent}</span></td>
                    <td>
                        <div class="flex items-center gap-8">
                            <div class="progress-bar" style="width: 80px;">
                                <div class="fill" style="width: ${pct}%; background: ${color};"></div>
                            </div>
                            <span style="font-weight: 600; color: ${color};">${s.percentage}%</span>
                        </div>
                    </td>
                </tr>
            `;
        }).join('');
    } catch (err) {
        showToast(err.message, 'error');
    }
}

// ===== Download PDF =====
async function downloadPDF(sessionId) {
    try {
        const token = getToken();
        const response = await fetch(`/api/reports/${sessionId}/pdf`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (!response.ok) {
            const data = await response.json();
            throw new Error(data.error || 'Erro ao gerar PDF');
        }

        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = response.headers.get('content-disposition')?.split('filename=')[1]?.replace(/"/g, '') || 'relatorio.pdf';
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(url);
        
        showToast('PDF baixado com sucesso!', 'success');
    } catch (err) {
        showToast(err.message, 'error');
    }
}
