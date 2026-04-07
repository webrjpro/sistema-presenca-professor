# Sistema de Controle de Presença

Sistema completo para gerenciamento de chamada/presença de alunos com painel administrativo e painel do professor.

## 🚀 Como Rodar

### Pré-requisitos
- [Docker](https://www.docker.com/get-started) instalado
- [Docker Compose](https://docs.docker.com/compose/) instalado

### Iniciar o Sistema

```bash
# Construir e iniciar todos os containers
docker-compose up --build

# Ou em background
docker-compose up --build -d
```

### Acessar o Sistema

| Serviço | URL |
|---------|-----|
| **Frontend** | http://localhost |
| **Backend API** | http://localhost:3000/api |
| **PostgreSQL** | localhost:5432 |

### Login Padrão (Admin)

| Campo | Valor |
|-------|-------|
| **Usuário** | `admin` |
| **Senha** | `admin123` |

> ⚠️ **Altere a senha padrão em produção!**

---

## 📋 Funcionalidades

### Painel Admin
- ✅ Dashboard com estatísticas
- ✅ Cadastrar/editar/remover professores
- ✅ Criar/editar/remover cursos
- ✅ Upload de alunos via Excel (colunas: Nome, Matrícula)
- ✅ Visualizar todos os relatórios de chamada
- ✅ Estatísticas de presença por curso (% por aluno)
- ✅ Download de relatórios em PDF

### Painel Professor
- ✅ Visualizar cursos atribuídos
- ✅ Registrar chamada (P/F para cada aluno)
- ✅ Botão "Todos Presentes" / "Todos Falta"
- ✅ Pauta de aulas (histórico organizado por mês)
- ✅ Editar presença após envio
- ✅ Estatísticas de presença dos alunos
- ✅ Download de relatório em PDF

### Relatório PDF
- Nome do professor
- Curso e código
- Data e horário da aula
- Assunto da aula
- Lista completa de alunos com status (PRESENTE/FALTA)
- Resumo (presentes, faltas, total, % presença)

---

## 📁 Formato do Excel

O arquivo Excel deve conter as seguintes colunas:

| Nome | Matrícula |
|------|-----------|
| João da Silva | 2024001 |
| Maria Santos | 2024002 |

Colunas aceitas: `Nome`, `Aluno`, `Name` / `Matrícula`, `RA`, `Registro`

---

## 🐳 Estrutura Docker

```
docker-compose.yml
├── db        → PostgreSQL 16
├── backend   → Node.js 20 + Express
└── frontend  → Nginx (arquivos estáticos)
```

## 🛑 Parar o Sistema

```bash
docker-compose down

# Para remover também os dados do banco:
docker-compose down -v
```

## 🔧 Desenvolvimento

```bash
# Ver logs
docker-compose logs -f

# Rebuild apenas o backend
docker-compose up --build backend

# Acessar o container do banco
docker exec -it presenca_db psql -U presenca_user -d presenca_db
```
