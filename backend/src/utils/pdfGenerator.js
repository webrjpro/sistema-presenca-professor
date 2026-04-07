const PDFDocument = require('pdfkit');

/**
 * Gera um PDF de relatório de presença
 * @param {Object} data - Dados do relatório
 * @param {WritableStream} stream - Stream para escrever o PDF
 */
function generateAttendanceReport(data, stream) {
    const doc = new PDFDocument({ 
        margin: 40, 
        size: 'A4',
        bufferPages: true 
    });

    doc.pipe(stream);

    const { professor, course, session, attendances, stats } = data;

    // ===== CABEÇALHO =====
    doc.rect(0, 0, doc.page.width, 120).fill('#1a1a2e');
    
    doc.fontSize(22).fillColor('#e94560').text('RELATÓRIO DE PRESENÇA', 40, 30, { align: 'center' });
    doc.fontSize(10).fillColor('#ffffff').text('Sistema de Controle de Presença', 40, 60, { align: 'center' });
    
    doc.moveDown(2);

    // ===== INFORMAÇÕES =====
    const infoY = 140;
    doc.fillColor('#333333');
    
    doc.fontSize(11).font('Helvetica-Bold').text('Professor:', 40, infoY);
    doc.font('Helvetica').text(professor.name, 140, infoY);

    doc.font('Helvetica-Bold').text('Curso:', 40, infoY + 22);
    doc.font('Helvetica').text(`${course.name} (${course.code})`, 140, infoY + 22);

    doc.font('Helvetica-Bold').text('Data:', 40, infoY + 44);
    doc.font('Helvetica').text(formatDate(session.session_date), 140, infoY + 44);

    doc.font('Helvetica-Bold').text('Horário:', 40, infoY + 66);
    doc.font('Helvetica').text(
        `${formatTime(session.start_time)}${session.end_time ? ' - ' + formatTime(session.end_time) : ''}`, 
        140, infoY + 66
    );

    if (session.topic) {
        doc.font('Helvetica-Bold').text('Assunto:', 40, infoY + 88);
        doc.font('Helvetica').text(session.topic, 140, infoY + 88, { width: 400 });
    }

    // ===== LINHA DIVISÓRIA =====
    const dividerY = session.topic ? infoY + 120 : infoY + 100;
    doc.moveTo(40, dividerY).lineTo(555, dividerY).strokeColor('#e94560').lineWidth(2).stroke();

    // ===== TABELA DE PRESENÇA =====
    let tableY = dividerY + 20;

    // Header da tabela
    doc.rect(40, tableY, 515, 25).fill('#1a1a2e');
    doc.fillColor('#ffffff').fontSize(10).font('Helvetica-Bold');
    doc.text('Nº', 50, tableY + 7, { width: 30 });
    doc.text('MATRÍCULA', 85, tableY + 7, { width: 100 });
    doc.text('NOME DO ALUNO', 195, tableY + 7, { width: 280 });
    doc.text('STATUS', 485, tableY + 7, { width: 60 });

    tableY += 25;

    // Linhas da tabela
    doc.font('Helvetica').fontSize(9).fillColor('#333333');
    
    attendances.forEach((att, index) => {
        // Nova página se necessário
        if (tableY > 740) {
            doc.addPage();
            tableY = 40;
            
            // Re-desenhar header na nova página
            doc.rect(40, tableY, 515, 25).fill('#1a1a2e');
            doc.fillColor('#ffffff').fontSize(10).font('Helvetica-Bold');
            doc.text('Nº', 50, tableY + 7, { width: 30 });
            doc.text('MATRÍCULA', 85, tableY + 7, { width: 100 });
            doc.text('NOME DO ALUNO', 195, tableY + 7, { width: 280 });
            doc.text('STATUS', 485, tableY + 7, { width: 60 });
            tableY += 25;
            doc.font('Helvetica').fontSize(9).fillColor('#333333');
        }

        const bgColor = index % 2 === 0 ? '#f8f9fa' : '#ffffff';
        doc.rect(40, tableY, 515, 22).fill(bgColor);

        doc.fillColor('#333333');
        doc.text(String(index + 1), 50, tableY + 6, { width: 30 });
        doc.text(att.enrollment_number, 85, tableY + 6, { width: 100 });
        doc.text(att.student_name, 195, tableY + 6, { width: 280 });

        // Status com cor
        const statusColor = att.status === 'P' ? '#27ae60' : '#e74c3c';
        const statusText = att.status === 'P' ? 'PRESENTE' : 'FALTA';
        doc.fillColor(statusColor).font('Helvetica-Bold');
        doc.text(statusText, 480, tableY + 6, { width: 75 });
        doc.font('Helvetica').fillColor('#333333');

        tableY += 22;
    });

    // ===== RESUMO =====
    tableY += 15;

    if (tableY > 700) {
        doc.addPage();
        tableY = 40;
    }

    doc.moveTo(40, tableY).lineTo(555, tableY).strokeColor('#e94560').lineWidth(1).stroke();
    tableY += 15;

    doc.fontSize(11).font('Helvetica-Bold').fillColor('#1a1a2e');
    doc.text('RESUMO', 40, tableY);
    tableY += 20;

    doc.fontSize(10).font('Helvetica');
    doc.fillColor('#27ae60').text(`✓ Presentes: ${stats.present}`, 60, tableY);
    doc.fillColor('#e74c3c').text(`✗ Faltas: ${stats.absent}`, 200, tableY);
    doc.fillColor('#333333').text(`Total: ${stats.total}`, 340, tableY);
    doc.fillColor('#2980b9').text(`% Presença: ${stats.percentage}%`, 440, tableY);

    // ===== RODAPÉ =====
    const pageCount = doc.bufferedPageRange().count;
    for (let i = 0; i < pageCount; i++) {
        doc.switchToPage(i);
        doc.fontSize(8).fillColor('#999999');
        doc.text(
            `Gerado em ${new Date().toLocaleString('pt-BR')} | Página ${i + 1} de ${pageCount}`,
            40, doc.page.height - 30,
            { align: 'center', width: 515 }
        );
    }

    doc.end();
}

function formatDate(dateStr) {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    return d.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
}

function formatTime(timeStr) {
    if (!timeStr) return '';
    return timeStr.substring(0, 5);
}

module.exports = { generateAttendanceReport };
