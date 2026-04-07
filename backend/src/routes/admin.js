const express = require('express');
const bcrypt = require('bcryptjs');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const pool = require('../config/database');
const { authenticate, authorize } = require('../middleware/auth');
const { parseExcel } = require('../utils/excelParser');

const router = express.Router();

// Configuração do Multer para upload de Excel
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        const uploadDir = path.join(__dirname, '../../uploads');
        if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
        cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
        cb(null, `${Date.now()}-${file.originalname}`);
    }
});

const upload = multer({
    storage,
    fileFilter: (req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase();
        if (['.xlsx', '.xls', '.csv'].includes(ext)) {
            cb(null, true);
        } else {
            cb(new Error('Apenas arquivos Excel (.xlsx, .xls) ou CSV são permitidos'));
        }
    },
    limits: { fileSize: 10 * 1024 * 1024 } // 10MB
});

// Todas as rotas precisam de auth admin
router.use(authenticate, authorize('admin'));

// ==========================================
// PROFESSORES
// ==========================================

// GET /api/admin/professors - Listar professores
router.get('/professors', async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT id, name, email, username, created_at 
             FROM users WHERE role = 'professor' 
             ORDER BY name`
        );
        res.json(result.rows);
    } catch (err) {
        console.error('Erro ao listar professores:', err);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
});

// POST /api/admin/professors - Cadastrar professor
router.post('/professors', async (req, res) => {
    try {
        const { name, email, username, password } = req.body;

        if (!name || !username || !password) {
            return res.status(400).json({ error: 'Nome, usuário e senha são obrigatórios' });
        }

        // Verificar se username já existe
        const existing = await pool.query('SELECT id FROM users WHERE username = $1', [username]);
        if (existing.rows.length > 0) {
            return res.status(400).json({ error: 'Nome de usuário já cadastrado' });
        }

        const password_hash = await bcrypt.hash(password, 10);

        const result = await pool.query(
            `INSERT INTO users (name, email, username, password_hash, role) 
             VALUES ($1, $2, $3, $4, 'professor') 
             RETURNING id, name, email, username, role, created_at`,
            [name, email || null, username, password_hash]
        );

        res.status(201).json(result.rows[0]);
    } catch (err) {
        console.error('Erro ao cadastrar professor:', err);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
});

// PUT /api/admin/professors/:id - Editar professor
router.put('/professors/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const { name, email, username, password } = req.body;

        let query, params;
        if (password) {
            const password_hash = await bcrypt.hash(password, 10);
            query = `UPDATE users SET name=$1, email=$2, username=$3, password_hash=$4, updated_at=NOW() 
                     WHERE id=$5 AND role='professor' 
                     RETURNING id, name, email, username, role`;
            params = [name, email, username, password_hash, id];
        } else {
            query = `UPDATE users SET name=$1, email=$2, username=$3, updated_at=NOW() 
                     WHERE id=$4 AND role='professor' 
                     RETURNING id, name, email, username, role`;
            params = [name, email, username, id];
        }

        const result = await pool.query(query, params);
        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Professor não encontrado' });
        }

        res.json(result.rows[0]);
    } catch (err) {
        console.error('Erro ao editar professor:', err);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
});

// DELETE /api/admin/professors/:id - Remover professor
router.delete('/professors/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const result = await pool.query(
            "DELETE FROM users WHERE id = $1 AND role = 'professor' RETURNING id",
            [id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Professor não encontrado' });
        }

        res.json({ message: 'Professor removido com sucesso' });
    } catch (err) {
        console.error('Erro ao remover professor:', err);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
});

// ==========================================
// CURSOS
// ==========================================

// GET /api/admin/courses - Listar cursos
router.get('/courses', async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT c.*, u.name as professor_name,
             (SELECT COUNT(*) FROM students s WHERE s.course_id = c.id) as student_count
             FROM courses c
             LEFT JOIN users u ON c.professor_id = u.id
             ORDER BY c.name`
        );
        res.json(result.rows);
    } catch (err) {
        console.error('Erro ao listar cursos:', err);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
});

// POST /api/admin/courses - Criar curso
router.post('/courses', async (req, res) => {
    try {
        const { name, code, professor_id } = req.body;

        if (!name || !code) {
            return res.status(400).json({ error: 'Nome e código do curso são obrigatórios' });
        }

        const existing = await pool.query('SELECT id FROM courses WHERE code = $1', [code]);
        if (existing.rows.length > 0) {
            return res.status(400).json({ error: 'Código do curso já cadastrado' });
        }

        const result = await pool.query(
            `INSERT INTO courses (name, code, professor_id) 
             VALUES ($1, $2, $3) 
             RETURNING *`,
            [name, code, professor_id || null]
        );

        res.status(201).json(result.rows[0]);
    } catch (err) {
        console.error('Erro ao criar curso:', err);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
});

// PUT /api/admin/courses/:id - Editar curso
router.put('/courses/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const { name, code, professor_id } = req.body;

        const result = await pool.query(
            `UPDATE courses SET name=$1, code=$2, professor_id=$3, updated_at=NOW() 
             WHERE id=$4 RETURNING *`,
            [name, code, professor_id || null, id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Curso não encontrado' });
        }

        res.json(result.rows[0]);
    } catch (err) {
        console.error('Erro ao editar curso:', err);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
});

// DELETE /api/admin/courses/:id - Remover curso
router.delete('/courses/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const result = await pool.query('DELETE FROM courses WHERE id = $1 RETURNING id', [id]);
        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Curso não encontrado' });
        }
        res.json({ message: 'Curso removido com sucesso' });
    } catch (err) {
        console.error('Erro ao remover curso:', err);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
});

// ==========================================
// ALUNOS (Upload Excel)
// ==========================================

// POST /api/admin/courses/:id/upload-students - Upload Excel
router.post('/courses/:id/upload-students', upload.single('file'), async (req, res) => {
    try {
        const { id } = req.params;

        // Verificar se curso existe
        const course = await pool.query('SELECT id FROM courses WHERE id = $1', [id]);
        if (course.rows.length === 0) {
            return res.status(404).json({ error: 'Curso não encontrado' });
        }

        if (!req.file) {
            return res.status(400).json({ error: 'Arquivo Excel é obrigatório' });
        }

        // Parse do Excel
        const students = parseExcel(req.file.path);

        // Inserir alunos
        let inserted = 0;
        let skipped = 0;

        for (const student of students) {
            try {
                await pool.query(
                    `INSERT INTO students (name, enrollment_number, course_id) 
                     VALUES ($1, $2, $3) 
                     ON CONFLICT (enrollment_number, course_id) 
                     DO UPDATE SET name = EXCLUDED.name`,
                    [student.name, student.enrollment_number, id]
                );
                inserted++;
            } catch (e) {
                skipped++;
            }
        }

        // Limpar arquivo temporário
        fs.unlinkSync(req.file.path);

        res.json({
            message: `Upload concluído: ${inserted} alunos importados, ${skipped} ignorados`,
            inserted,
            skipped,
            total: students.length
        });
    } catch (err) {
        // Limpar arquivo temporário em caso de erro
        if (req.file && fs.existsSync(req.file.path)) {
            fs.unlinkSync(req.file.path);
        }
        console.error('Erro no upload:', err);
        res.status(400).json({ error: err.message || 'Erro no upload do arquivo' });
    }
});

// GET /api/admin/courses/:id/students - Listar alunos de um curso
router.get('/courses/:id/students', async (req, res) => {
    try {
        const { id } = req.params;
        const result = await pool.query(
            'SELECT * FROM students WHERE course_id = $1 ORDER BY name',
            [id]
        );
        res.json(result.rows);
    } catch (err) {
        console.error('Erro ao listar alunos:', err);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
});

// DELETE /api/admin/students/:id - Remover aluno
router.delete('/students/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const result = await pool.query('DELETE FROM students WHERE id = $1 RETURNING id', [id]);
        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Aluno não encontrado' });
        }
        res.json({ message: 'Aluno removido com sucesso' });
    } catch (err) {
        console.error('Erro ao remover aluno:', err);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
});

// ==========================================
// RELATÓRIOS / SESSÕES
// ==========================================

// GET /api/admin/sessions - Listar todas as sessões
router.get('/sessions', async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT cs.*, c.name as course_name, c.code as course_code, u.name as professor_name,
             (SELECT COUNT(*) FROM attendances a WHERE a.session_id = cs.id AND a.status = 'P') as present_count,
             (SELECT COUNT(*) FROM attendances a WHERE a.session_id = cs.id AND a.status = 'F') as absent_count,
             (SELECT COUNT(*) FROM attendances a WHERE a.session_id = cs.id) as total_count
             FROM class_sessions cs
             JOIN courses c ON cs.course_id = c.id
             JOIN users u ON cs.professor_id = u.id
             ORDER BY cs.session_date DESC, cs.start_time DESC`
        );
        res.json(result.rows);
    } catch (err) {
        console.error('Erro ao listar sessões:', err);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
});

// GET /api/admin/statistics - Estatísticas gerais
router.get('/statistics', async (req, res) => {
    try {
        const professors = await pool.query("SELECT COUNT(*) FROM users WHERE role = 'professor'");
        const courses = await pool.query('SELECT COUNT(*) FROM courses');
        const students = await pool.query('SELECT COUNT(*) FROM students');
        const sessions = await pool.query('SELECT COUNT(*) FROM class_sessions');

        res.json({
            professors: parseInt(professors.rows[0].count),
            courses: parseInt(courses.rows[0].count),
            students: parseInt(students.rows[0].count),
            sessions: parseInt(sessions.rows[0].count)
        });
    } catch (err) {
        console.error('Erro ao buscar estatísticas:', err);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
});

// GET /api/admin/statistics/course/:id - Estatísticas por curso
router.get('/statistics/course/:id', async (req, res) => {
    try {
        const { id } = req.params;

        const result = await pool.query(
            `SELECT s.id, s.name, s.enrollment_number,
             COUNT(a.id) as total_sessions,
             SUM(CASE WHEN a.status = 'P' THEN 1 ELSE 0 END) as total_present,
             SUM(CASE WHEN a.status = 'F' THEN 1 ELSE 0 END) as total_absent,
             CASE WHEN COUNT(a.id) > 0 
                  THEN ROUND(SUM(CASE WHEN a.status = 'P' THEN 1 ELSE 0 END)::NUMERIC / COUNT(a.id) * 100, 1) 
                  ELSE 0 
             END as percentage
             FROM students s
             LEFT JOIN attendances a ON s.id = a.student_id
             WHERE s.course_id = $1
             GROUP BY s.id, s.name, s.enrollment_number
             ORDER BY s.name`,
            [id]
        );

        res.json(result.rows);
    } catch (err) {
        console.error('Erro ao buscar estatísticas do curso:', err);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
});

module.exports = router;
