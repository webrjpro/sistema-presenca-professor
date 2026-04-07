const XLSX = require('xlsx');

/**
 * Faz o parse de um arquivo Excel e retorna a lista de alunos.
 * Espera colunas: Nome e Matrícula (case-insensitive, aceita variações)
 */
function parseExcel(filePath) {
    const workbook = XLSX.readFile(filePath);
    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];
    const data = XLSX.utils.sheet_to_json(sheet, { defval: '' });

    if (data.length === 0) {
        throw new Error('O arquivo Excel está vazio');
    }

    // Encontrar as colunas corretas (case-insensitive)
    const headers = Object.keys(data[0]);
    
    const nameCol = headers.find(h => 
        /^(nome|name|aluno|estudante|nome\s+do\s+aluno|nome\s+completo)$/i.test(h.trim())
    );
    
    const enrollmentCol = headers.find(h => 
        /^(matr[ií]cula|matricula|enrollment|ra|registro|n[úu]mero|mat)$/i.test(h.trim())
    );

    if (!nameCol) {
        throw new Error(
            `Coluna "Nome" não encontrada. Colunas disponíveis: ${headers.join(', ')}. ` +
            'O Excel deve ter uma coluna chamada "Nome" ou "Aluno".'
        );
    }

    if (!enrollmentCol) {
        throw new Error(
            `Coluna "Matrícula" não encontrada. Colunas disponíveis: ${headers.join(', ')}. ` +
            'O Excel deve ter uma coluna chamada "Matrícula" ou "RA".'
        );
    }

    const students = data
        .map((row, index) => {
            const name = String(row[nameCol]).trim();
            const enrollment = String(row[enrollmentCol]).trim();

            if (!name || !enrollment) {
                return null;
            }

            return { name, enrollment_number: enrollment };
        })
        .filter(s => s !== null);

    if (students.length === 0) {
        throw new Error('Nenhum aluno válido encontrado no Excel');
    }

    return students;
}

module.exports = { parseExcel };
