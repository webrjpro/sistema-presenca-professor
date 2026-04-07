const express = require('express');
const pool = require('../config/database');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

// Todas as rotas precisam de auth professor
router.use(authenticate, authorize('professor'));

// ==========================================
// CURSOS DO PROFESSOR
// ==========================================

// GET /api/professor/courses - Cursos do professor logado
router.get('/courses', async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT c.*, 
             (SELECT COUNT(*) FROM students s WHERE s.course_id = c.id) as student_count,
             (SELECT COUNT(*) FROM class_sessions cs WHERE cs.course_id = c.id AND cs.professor_id = $1) as session_count
             FROM courses c 
             WHERE c.professor_id = $1 
             ORDER BY c.name`,
            [req.user.id]
        );
        res.json(result.rows);
    } catch (err) {
        console.error('Erro ao listar cursos:', err);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
});

// GET /api/professor/courses/:id/students - Alunos de um curso
router.get('/courses/:id/students', async (req, res) => {
    try {
        const { id } = req.params;

        // Verifica se o professor é dono do curso
        const course = await pool.query(
            'SELECT id FROM courses WHERE id = $1 AND professor_id = $2',
            [id, req.user.id]
        );
        if (course.rows.length === 0) {
            return res.status(403).json({ error: 'Curso não encontrado ou não autorizado' });
        }

        const result = await pool.query(
            'SELECT id, name, enrollment_number FROM students WHERE course_id = $1 ORDER BY name',
            [id]
        );
        res.json(result.rows);
    } catch (err) {
        console.error('Erro ao listar alunos:', err);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
});

// ==========================================
// SESSÕES DE AULA
// ==========================================

// GET /api/professor/sessions - Sessões do professor
router.get('/sessions', async (req, res) => {
    try {
        const { course_id } = req.query;
        let query = `
            SELECT cs.*, c.name as course_name, c.code as course_code,
            (SELECT COUNT(*) FROM attendances a WHERE a.session_id = cs.id AND a.status = 'P') as present_count,
            (SELECT COUNT(*) FROM attendances a WHERE a.session_id = cs.id AND a.status = 'F') as absent_count,
            (SELECT COUNT(*) FROM attendances a WHERE a.session_id = cs.id) as total_count
            FROM class_sessions cs
            JOIN courses c ON cs.course_id = c.id
            WHERE cs.professor_id = $1
        `;
        const params = [req.user.id];

        if (course_id) {
            query += ' AND cs.course_id = $2';
            params.push(course_id);
        }

        query += ' ORDER BY cs.session_date DESC, cs.start_time DESC';

        const result = await pool.query(query, params);
        res.json(result.rows);
    } catch (err) {
        console.error('Erro ao listar sessões:', err);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
});

// POST /api/professor/sessions - Criar nova sessão de aula
router.post('/sessions', async (req, res) => {
    try {
        const { course_id, topic, session_date, start_time } = req.body;

        if (!course_id) {
            return res.status(400).json({ error: 'Curso é obrigatório' });
        }

        // Verifica se o professor é dono do curso
        const course = await pool.query(
            'SELECT id FROM courses WHERE id = $1 AND professor_id = $2',
            [course_id, req.user.id]
        );
        if (course.rows.length === 0) {
            return res.status(403).json({ error: 'Curso não encontrado ou não autorizado' });
        }

        const result = await pool.query(
            `INSERT INTO class_sessions (course_id, professor_id, topic, session_date, start_time) 
             VALUES ($1, $2, $3, $4, $5) 
             RETURNING *`,
            [
                course_id, 
                req.user.id, 
                topic || null,
                session_date || new Date().toISOString().split('T')[0],
                start_time || new Date().toTimeString().split(' ')[0]
            ]
        );

        res.status(201).json(result.rows[0]);
    } catch (err) {
        console.error('Erro ao criar sessão:', err);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
});

// ==========================================
// PRESENÇA
// ==========================================

// POST /api/professor/sessions/:id/attendance - Registrar presenças
router.post('/sessions/:id/attendance', async (req, res) => {
    try {
        const { id } = req.params;
        const { attendances } = req.body; // [{ student_id, status }]

        if (!attendances || !Array.isArray(attendances)) {
            return res.status(400).json({ error: 'Lista de presenças é obrigatória' });
        }

        // Verifica se a sessão pertence ao professor
        const session = await pool.query(
            'SELECT id FROM class_sessions WHERE id = $1 AND professor_id = $2',
            [id, req.user.id]
        );
        if (session.rows.length === 0) {
            return res.status(403).json({ error: 'Sessão não encontrada ou não autorizada' });
        }

        // Inserir/atualizar presenças
        for (const att of attendances) {
            await pool.query(
                `INSERT INTO attendances (session_id, student_id, status) 
                 VALUES ($1, $2, $3)
                 ON CONFLICT (session_id, student_id) 
                 DO UPDATE SET status = EXCLUDED.status, updated_at = NOW()`,
                [id, att.student_id, att.status]
            );
        }

        // Fechar a sessão
        await pool.query(
            `UPDATE class_sessions SET status = 'closed', end_time = CURRENT_TIME, updated_at = NOW() 
             WHERE id = $1`,
            [id]
        );

        res.json({ message: 'Presenças registradas com sucesso', count: attendances.length });
    } catch (err) {
        console.error('Erro ao registrar presenças:', err);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
});

// PUT /api/professor/sessions/:id/attendance - Editar presenças (correção)
router.put('/sessions/:id/attendance', async (req, res) => {
    try {
        const { id } = req.params;
        const { attendances } = req.body;

        if (!attendances || !Array.isArray(attendances)) {
            return res.status(400).json({ error: 'Lista de presenças é obrigatória' });
        }

        // Verifica se a sessão pertence ao professor
        const session = await pool.query(
            'SELECT id FROM class_sessions WHERE id = $1 AND professor_id = $2',
            [id, req.user.id]
        );
        if (session.rows.length === 0) {
            return res.status(403).json({ error: 'Sessão não encontrada ou não autorizada' });
        }

        // Atualizar presenças
        for (const att of attendances) {
            await pool.query(
                `UPDATE attendances SET status = $1, updated_at = NOW() 
                 WHERE session_id = $2 AND student_id = $3`,
                [att.status, id, att.student_id]
            );
        }

        res.json({ message: 'Presenças atualizadas com sucesso' });
    } catch (err) {
        console.error('Erro ao editar presenças:', err);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
});

// GET /api/professor/sessions/:id/attendance - Ver presenças de uma sessão
router.get('/sessions/:id/attendance', async (req, res) => {
    try {
        const { id } = req.params;

        const session = await pool.query(
            'SELECT id FROM class_sessions WHERE id = $1 AND professor_id = $2',
            [id, req.user.id]
        );
        if (session.rows.length === 0) {
            return res.status(403).json({ error: 'Sessão não encontrada ou não autorizada' });
        }

        const result = await pool.query(
            `SELECT a.*, s.name as student_name, s.enrollment_number 
             FROM attendances a
             JOIN students s ON a.student_id = s.id
             WHERE a.session_id = $1
             ORDER BY s.name`,
            [id]
        );
        res.json(result.rows);
    } catch (err) {
        console.error('Erro ao buscar presenças:', err);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
});

// GET /api/professor/statistics/course/:id - Estatísticas do curso (para o professor)
router.get('/statistics/course/:id', async (req, res) => {
    try {
        const { id } = req.params;

        // Verifica se é professor do curso
        const course = await pool.query(
            'SELECT id FROM courses WHERE id = $1 AND professor_id = $2',
            [id, req.user.id]
        );
        if (course.rows.length === 0) {
            return res.status(403).json({ error: 'Curso não encontrado ou não autorizado' });
        }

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
        console.error('Erro ao buscar estatísticas:', err);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
});

module.exports = router;
