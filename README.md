# FiscControl

App de finanças pessoais em português para quem quer organizar o dinheiro e sair das dívidas: contas, transações, resumo do mês, cadastro de dívidas e um coach que ajuda a montar o plano de quitação.

> Em desenvolvimento. O plano completo, com arquitetura, rotas e cronograma, está em [docs/plano-120h.md](docs/plano-120h.md).

## Stack

| Parte | Tecnologias |
| --- | --- |
| Back | NestJS 11, TypeORM, PostgreSQL 15, Swagger |
| Front | React 19, Vite 7, Tailwind 4, React Router 7, react-hook-form, axios |
| Infra local | Docker Compose (PostgreSQL, Redis, Adminer) |

## Arquitetura

Monólito modular com arquitetura hexagonal (ports and adapters). Cada contexto (identity, ledger, debts, coach, assessment) tem domínio, aplicação e infraestrutura, e as dependências apontam para dentro. Detalhes em [docs/plano-120h.md](docs/plano-120h.md).

```
FiscControl/
├─ server/         API NestJS
├─ client/         SPA React
└─ docs/           plano, arquitetura e rotas
```

## Como rodar

Pré-requisitos: Node.js 20.19 ou mais novo e Docker.

**Back**

```bash
cd server
docker compose up -d
cp .env.example .env   # e preencha o JWT_ACCESS_SECRET
npm install
npm run migration:run
npm run start:dev
```

A API sobe em http://localhost:3000/api/v1 (porta definida em `PORT`), com o Swagger em http://localhost:3000/api/docs. O Adminer fica em http://localhost:8080.

**Front**

```bash
cd client
npm install
npm run dev
```

**Testes**

```bash
cd server
npm run test
npm run test:e2e
```

## Deploy

Vercel, com front e API no mesmo projeto e na mesma origem (`vercel.json`), e PostgreSQL no Neon. O deploy de produção roda as migrations no build.

```bash
vercel deploy --prod
```

Variáveis de produção: `DATABASE_URL`, `DATABASE_URL_UNPOOLED` (conexão direta, para as migrations) e `JWT_ACCESS_SECRET`.

## Licença

[AGPL-3.0](LICENSE). Quem distribuir o código, ou oferecer uma versão modificada como serviço, precisa publicar o código-fonte sob a mesma licença.
