// =============================================
// Admin.js - Lógica do Painel Admin
// =============================================

// Auth guard
const currentUser = requireAuth('admin');
if (currentUser) {
    document.getElementById('userName').textContent = currentUser.name;
    document.getElementById('userAvatar').textContent = currentUser.name.charAt(0).toUpperCase();
    initAdmin();
}

// ===== Inicialização =====
async function initAdmin() {
    await loadDashboard();
}

// ===== Navegação =====
function switchSection(section) {
    // Esconder todas
    document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
    document.querySelectorAll('.nav-item[data-section]').forEach(n => n.classList.remove('active'));

    // Mostrar a selecionada
    document.getElementById(`section-${section}`).classList.add('active');
    document.querySelector(`.nav-item[data-section="${section}"]`).classList.add('active');

    // Carregar dados da seção
    switch (section) {
        case 'dashboard': loadDashboard(); break;
        case 'professors': loadProfessors(); break;
        case 'courses': loadCourses(); break;
        case 'students': loadCoursesForSelect(); break;
        case 'reports': loadSessions(); loadCoursesForStats(); break;
    }
}

// ===== DASHBOARD =====
async function loadDashboard() {
    try {
        const stats = await apiRequest('/admin/statistics');
        document.getElementById('statProfessors').textContent = stats.professors;
        document.getElementById('statCourses').textContent = stats.courses;
        document.getElementById('statStudents').textContent = stats.students;
        document.getElementById('statSessions').textContent = stats.sessions;

        // Carregar últimas sessões
        const sessions = await apiRequest('/admin/sessions');
        const tbody = document.getElementById('recentSessions');
        
        if (sessions.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" style="text-align: center; color: var(--text-muted);">Nenhuma chamada registrada</td></tr>';
            return;
        }

        tbody.innerHTML = sessions.slice(0, 5).map(s => `
            <tr>
                <td>${formatDate(s.session_date)}</td>
                <td>${s.course_name} (${s.course_code})</td>
                <td>${s.professor_name}</td>
                <td><span class="badge badge-success">✓ ${s.present_count}</span></td>
                <td><span class="badge badge-danger">✗ ${s.absent_count}</span></td>
                <td>
                    <button class="btn btn-sm btn-outline" onclick="downloadPDF(${s.id})">📄 PDF</button>
                </td>
            </tr>
        `).join('');
    } catch (err) {
        console.error('Erro ao carregar dashboard:', err);
    }
}

// ===== PROFESSORES =====
let professors = [];

async function loadProfessors() {
    try {
        professors = await apiRequest('/admin/professors');
        const tbody = document.getElementById('professorsTable');
        const empty = document.getElementById('professorsEmpty');

        if (professors.length === 0) {
            tbody.innerHTML = '';
            empty.classList.remove('hidden');
            return;
        }

        empty.classList.add('hidden');
        tbody.innerHTML = professors.map(p => `
            <tr>
                <td style="font-weight: 500; color: var(--text-primary);">${p.name}</td>
                <td>${p.email || '-'}</td>
                <td><span class="badge badge-info">${p.username}</span></td>
                <td>${formatDate(p.created_at?.split('T')[0])}</td>
                <td>
                    <div class="flex gap-8">
                        <button class="btn btn-sm btn-outline" onclick='editProfessor(${JSON.stringify(p)})'>✏️</button>
                        <button class="btn btn-sm btn-danger" onclick="deleteProfessor(${p.id}, '${p.name}')">🗑️</button>
                    </div>
                </td>
            </tr>
        `).join('');
    } catch (err) {
        console.error('Erro ao carregar professores:', err);
        showToast('Erro ao carregar professores', 'error');
    }
}

function openProfessorModal() {
    document.getElementById('professorModalTitle').textContent = 'Novo Professor';
    document.getElementById('professorForm').reset();
    document.getElementById('profId').value = '';
    document.getElementById('profPassword').required = true;
    document.getElementById('professorModal').classList.remove('hidden');
}

function closeProfessorModal() {
    document.getElementById('professorModal').classList.add('hidden');
}

function editProfessor(prof) {
    document.getElementById('professorModalTitle').textContent = 'Editar Professor';
    document.getElementById('profId').value = prof.id;
    document.getElementById('profName').value = prof.name;
    document.getElementById('profEmail').value = prof.email || '';
    document.getElementById('profUsername').value = prof.username;
    document.getElementById('profPassword').value = '';
    document.getElementById('profPassword').required = false;
    document.getElementById('professorModal').classList.remove('hidden');
}

async function saveProfessor(e) {
    e.preventDefault();

    const id = document.getElementById('profId').value;
    const data = {
        name: document.getElementById('profName').value.trim(),
        email: document.getElementById('profEmail').value.trim(),
        username: document.getElementById('profUsername').value.trim(),
        password: document.getElementById('profPassword').value
    };

    try {
        if (id) {
            await apiRequest(`/admin/professors/${id}`, { method: 'PUT', body: JSON.stringify(data) });
            showToast('Professor atualizado com sucesso!', 'success');
        } else {
            if (!data.password || data.password.length < 4) {
                showToast('Senha deve ter no mínimo 4 caracteres', 'warning');
                return;
            }
            await apiRequest('/admin/professors', { method: 'POST', body: JSON.stringify(data) });
            showToast('Professor cadastrado com sucesso!', 'success');
        }

        closeProfessorModal();
        loadProfessors();
    } catch (err) {
        showToast(err.message, 'error');
    }
}

async function deleteProfessor(id, name) {
    if (!confirm(`Tem certeza que deseja remover o professor "${name}"?`)) return;

    try {
        await apiRequest(`/admin/professors/${id}`, { method: 'DELETE' });
        showToast('Professor removido com sucesso!', 'success');
        loadProfessors();
    } catch (err) {
        showToast(err.message, 'error');
    }
}

// ===== CURSOS =====
async function loadCourses() {
    try {
        // Load professors for select
        if (professors.length === 0) {
            professors = await apiRequest('/admin/professors');
        }

        const courses = await apiRequest('/admin/courses');
        const tbody = document.getElementById('coursesTable');
        const empty = document.getElementById('coursesEmpty');

        if (courses.length === 0) {
            tbody.innerHTML = '';
            empty.classList.remove('hidden');
            return;
        }

        empty.classList.add('hidden');
        tbody.innerHTML = courses.map(c => `
            <tr>
                <td><span class="badge badge-info">${c.code}</span></td>
                <td style="font-weight: 500; color: var(--text-primary);">${c.name}</td>
                <td>${c.professor_name || '<span style="color: var(--text-muted)">Não atribuído</span>'}</td>
                <td>${c.student_count} alunos</td>
                <td>
                    <div class="flex gap-8">
                        <button class="btn btn-sm btn-outline" onclick='editCourse(${JSON.stringify(c)})'>✏️</button>
                        <button class="btn btn-sm btn-danger" onclick="deleteCourse(${c.id}, '${c.name}')">🗑️</button>
                    </div>
                </td>
            </tr>
        `).join('');
    } catch (err) {
        console.error('Erro ao carregar cursos:', err);
        showToast('Erro ao carregar cursos', 'error');
    }
}

function openCourseModal() {
    document.getElementById('courseModalTitle').textContent = 'Novo Curso';
    document.getElementById('courseForm').reset();
    document.getElementById('courseId').value = '';
    loadProfessorsForSelect();
    document.getElementById('courseModal').classList.remove('hidden');
}

function closeCourseModal() {
    document.getElementById('courseModal').classList.add('hidden');
}

function editCourse(course) {
    document.getElementById('courseModalTitle').textContent = 'Editar Curso';
    document.getElementById('courseId').value = course.id;
    document.getElementById('courseName').value = course.name;
    document.getElementById('courseCode').value = course.code;
    loadProfessorsForSelect(course.professor_id);
    document.getElementById('courseModal').classList.remove('hidden');
}

async function loadProfessorsForSelect(selectedId = null) {
    try {
        if (professors.length === 0) {
            professors = await apiRequest('/admin/professors');
        }
        
        const select = document.getElementById('courseProfessor');
        select.innerHTML = '<option value="">-- Sem professor --</option>' +
            professors.map(p => `<option value="${p.id}" ${p.id == selectedId ? 'selected' : ''}>${p.name}</option>`).join('');
    } catch (err) {
        console.error(err);
    }
}

async function saveCourse(e) {
    e.preventDefault();

    const id = document.getElementById('courseId').value;
    const data = {
        name: document.getElementById('courseName').value.trim(),
        code: document.getElementById('courseCode').value.trim(),
        professor_id: document.getElementById('courseProfessor').value || null
    };

    try {
        if (id) {
            await apiRequest(`/admin/courses/${id}`, { method: 'PUT', body: JSON.stringify(data) });
            showToast('Curso atualizado com sucesso!', 'success');
        } else {
            await apiRequest('/admin/courses', { method: 'POST', body: JSON.stringify(data) });
            showToast('Curso cadastrado com sucesso!', 'success');
        }

        closeCourseModal();
        loadCourses();
    } catch (err) {
        showToast(err.message, 'error');
    }
}

async function deleteCourse(id, name) {
    if (!confirm(`Tem certeza que deseja remover o curso "${name}"? Todos os alunos e chamadas serão removidos.`)) return;

    try {
        await apiRequest(`/admin/courses/${id}`, { method: 'DELETE' });
        showToast('Curso removido com sucesso!', 'success');
        loadCourses();
    } catch (err) {
        showToast(err.message, 'error');
    }
}

// ===== ALUNOS (Upload) =====
async function loadCoursesForSelect() {
    try {
        const courses = await apiRequest('/admin/courses');
        const options = '<option value="">-- Selecione um curso --</option>' +
            courses.map(c => `<option value="${c.id}">${c.name} (${c.code})</option>`).join('');
        
        document.getElementById('uploadCourse').innerHTML = options;
        document.getElementById('viewCourse').innerHTML = options;
    } catch (err) {
        console.error(err);
    }
}

// File upload
const excelFileInput = document.getElementById('excelFile');
const fileUploadArea = document.getElementById('fileUpload');

if (excelFileInput) {
    excelFileInput.addEventListener('change', () => {
        if (excelFileInput.files.length > 0) {
            document.getElementById('fileName').textContent = excelFileInput.files[0].name;
            document.getElementById('uploadBtn').disabled = false;
        }
    });
}

if (fileUploadArea) {
    fileUploadArea.addEventListener('dragover', (e) => {
        e.preventDefault();
        fileUploadArea.classList.add('dragover');
    });

    fileUploadArea.addEventListener('dragleave', () => {
        fileUploadArea.classList.remove('dragover');
    });

    fileUploadArea.addEventListener('drop', (e) => {
        e.preventDefault();
        fileUploadArea.classList.remove('dragover');
        if (e.dataTransfer.files.length > 0) {
            excelFileInput.files = e.dataTransfer.files;
            document.getElementById('fileName').textContent = e.dataTransfer.files[0].name;
            document.getElementById('uploadBtn').disabled = false;
        }
    });
}

async function uploadStudents() {
    const courseId = document.getElementById('uploadCourse').value;
    const file = excelFileInput.files[0];

    if (!courseId) {
        showToast('Selecione um curso', 'warning');
        return;
    }

    if (!file) {
        showToast('Selecione um arquivo Excel', 'warning');
        return;
    }

    const btn = document.getElementById('uploadBtn');
    btn.disabled = true;
    btn.textContent = '⏳ Enviando...';

    try {
        const formData = new FormData();
        formData.append('file', file);

        const token = getToken();
        const response = await fetch(`/api/admin/courses/${courseId}/upload-students`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${token}` },
            body: formData
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || 'Erro no upload');
        }

        showToast(data.message, 'success');
        excelFileInput.value = '';
        document.getElementById('fileName').textContent = '';

        // Se o mesmo curso estiver selecionado na visualização, recarregar
        if (document.getElementById('viewCourse').value === courseId) {
            loadStudentsForCourse();
        }
    } catch (err) {
        showToast(err.message, 'error');
    } finally {
        btn.disabled = false;
        btn.textContent = '📤 Enviar Arquivo';
    }
}

async function loadStudentsForCourse() {
    const courseId = document.getElementById('viewCourse').value;
    const tbody = document.getElementById('studentsTable');
    const empty = document.getElementById('studentsEmpty');

    if (!courseId) {
        tbody.innerHTML = '';
        empty.style.display = 'block';
        return;
    }

    try {
        const students = await apiRequest(`/admin/courses/${courseId}/students`);
        
        if (students.length === 0) {
            tbody.innerHTML = '';
            empty.style.display = 'block';
            empty.querySelector('h3').textContent = 'Nenhum aluno neste curso';
            empty.querySelector('p').textContent = 'Faça upload de um arquivo Excel para importar alunos';
            return;
        }

        empty.style.display = 'none';
        tbody.innerHTML = students.map((s, i) => `
            <tr>
                <td>${i + 1}</td>
                <td style="font-weight: 500; color: var(--text-primary);">${s.name}</td>
                <td><span class="badge badge-info">${s.enrollment_number}</span></td>
                <td>
                    <button class="btn btn-sm btn-danger" onclick="deleteStudent(${s.id})">🗑️</button>
                </td>
            </tr>
        `).join('');
    } catch (err) {
        showToast(err.message, 'error');
    }
}

async function deleteStudent(id) {
    if (!confirm('Remover este aluno?')) return;

    try {
        await apiRequest(`/admin/students/${id}`, { method: 'DELETE' });
        showToast('Aluno removido', 'success');
        loadStudentsForCourse();
    } catch (err) {
        showToast(err.message, 'error');
    }
}

// ===== RELATÓRIOS =====
async function loadSessions() {
    try {
        const sessions = await apiRequest('/admin/sessions');
        const tbody = document.getElementById('allSessionsTable');

        if (sessions.length === 0) {
            tbody.innerHTML = '<tr><td colspan="8" style="text-align: center; color: var(--text-muted);">Nenhuma chamada registrada</td></tr>';
            return;
        }

        tbody.innerHTML = sessions.map(s => `
            <tr>
                <td>${formatDate(s.session_date)}</td>
                <td>${formatTime(s.start_time)}${s.end_time ? ' - ' + formatTime(s.end_time) : ''}</td>
                <td>${s.course_name}</td>
                <td>${s.professor_name}</td>
                <td>${s.topic || '-'}</td>
                <td><span class="badge badge-success">✓ ${s.present_count}</span></td>
                <td><span class="badge badge-danger">✗ ${s.absent_count}</span></td>
                <td>
                    <button class="btn btn-sm btn-primary" onclick="downloadPDF(${s.id})">📄 PDF</button>
                </td>
            </tr>
        `).join('');
    } catch (err) {
        console.error('Erro ao carregar sessões:', err);
    }
}

function switchReportTab(tab, btn) {
    document.querySelectorAll('.tabs .tab').forEach(t => t.classList.remove('active'));
    btn.classList.add('active');

    if (tab === 'sessions') {
        document.getElementById('reportSessions').classList.remove('hidden');
        document.getElementById('reportStatistics').classList.add('hidden');
    } else {
        document.getElementById('reportSessions').classList.add('hidden');
        document.getElementById('reportStatistics').classList.remove('hidden');
    }
}

async function loadCoursesForStats() {
    try {
        const courses = await apiRequest('/admin/courses');
        const select = document.getElementById('statsCourse');
        select.innerHTML = '<option value="">-- Selecione um curso --</option>' +
            courses.map(c => `<option value="${c.id}">${c.name} (${c.code})</option>`).join('');
    } catch (err) {
        console.error(err);
    }
}

async function loadCourseStatistics() {
    const courseId = document.getElementById('statsCourse').value;
    const tbody = document.getElementById('statisticsTable');

    if (!courseId) {
        tbody.innerHTML = '';
        return;
    }

    try {
        const stats = await apiRequest(`/admin/statistics/course/${courseId}`);
        
        if (stats.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" style="text-align: center; color: var(--text-muted);">Sem dados</td></tr>';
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
