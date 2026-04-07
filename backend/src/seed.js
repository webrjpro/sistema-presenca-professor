const bcrypt = require('bcryptjs');
const pool = require('./config/database');

async function seed() {
    try {
        console.log('🌱 Verificando usuário admin...');
        
        const existing = await pool.query("SELECT id FROM users WHERE username = 'admin'");
        
        if (existing.rows.length === 0) {
            const hash = await bcrypt.hash('admin123', 10);
            await pool.query(
                `INSERT INTO users (name, email, username, password_hash, role) 
                 VALUES ($1, $2, $3, $4, $5)`,
                ['Administrador', 'admin@sistema.com', 'admin', hash, 'admin']
            );
            console.log('✅ Usuário admin criado (usuario: admin, senha: admin123)');
        } else {
            console.log('ℹ️  Usuário admin já existe');
        }
    } catch (err) {
        console.error('Erro no seed:', err.message);
    }
}

module.exports = seed;
