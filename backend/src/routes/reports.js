const express = require('express');
const pool = require('../config/database');
const { authenticate } = require('../middleware/auth');
const { generateAttendanceReport } = require('../utils/pdfGenerator');

const router = express.Router();

router.use(authenticate);

// GET /api/reports/:sessionId/pdf - Gerar PDF de uma sessão
router.get('/:sessionId/pdf', async (req, res) => {
    try {
        const { sessionId } = req.params;

        // Buscar dados da sessão
        const sessionResult = await pool.query(
            `SELECT cs.*, c.name as course_name, c.code as course_code, 
             u.name as professor_name, u.email as professor_email
             FROM class_sessions cs
             JOIN courses c ON cs.course_id = c.id
             JOIN users u ON cs.professor_id = u.id
             WHERE cs.id = $1`,
            [sessionId]
        );

        if (sessionResult.rows.length === 0) {
            return res.status(404).json({ error: 'Sessão não encontrada' });
        }

        const sessionData = sessionResult.rows[0];

        // Verificar autorização (admin pode ver tudo, professor só o próprio)
        if (req.user.role === 'professor' && sessionData.professor_id !== req.user.id) {
            return res.status(403).json({ error: 'Não autorizado' });
        }

        // Buscar presenças
        const attendancesResult = await pool.query(
            `SELECT a.status, s.name as student_name, s.enrollment_number
             FROM attendances a
             JOIN students s ON a.student_id = s.id
             WHERE a.session_id = $1
             ORDER BY s.name`,
            [sessionId]
        );

        const attendances = attendancesResult.rows;
        const present = attendances.filter(a => a.status === 'P').length;
        const absent = attendances.filter(a => a.status === 'F').length;
        const total = attendances.length;
        const percentage = total > 0 ? ((present / total) * 100).toFixed(1) : '0';

        const data = {
            professor: { name: sessionData.professor_name, email: sessionData.professor_email },
            course: { name: sessionData.course_name, code: sessionData.course_code },
            session: {
                session_date: sessionData.session_date,
                start_time: sessionData.start_time,
                end_time: sessionData.end_time,
                topic: sessionData.topic
            },
            attendances,
            stats: { present, absent, total, percentage }
        };

        // Gerar PDF
        const dateStr = new Date(sessionData.session_date).toISOString().split('T')[0];
        const filename = `presenca_${sessionData.course_code}_${dateStr}.pdf`;

        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

        generateAttendanceReport(data, res);
    } catch (err) {
        console.error('Erro ao gerar PDF:', err);
        res.status(500).json({ error: 'Erro ao gerar relatório PDF' });
    }
});

module.exports = router;
