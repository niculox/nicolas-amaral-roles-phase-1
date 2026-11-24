# Rolês API — Phase 1 (Places & Weather Service)

[🇧🇷 Versão em Português](#-versão-em-português) | [🇺🇸 English Version](#-english-version)

# 🇧🇷 Versão em Português

API REST desenvolvida em **Node.js**, **TypeScript** e **Fastify** para o cadastro, consulta, edição controlada e monitoramento meteorológico em tempo real de pontos turísticos e espaços ao ar livre.

Este projeto corresponde à **Fase 1** do desafio técnico de desenvolvimento backend (*AI-Driven Fullstack Development Fellowship — AI/R & AWS*), com foco em arquitetura em camadas, modelagem geoespacial no **MongoDB**, validação estrita de contratos com **Zod**, integração com serviço externo (**Open-Meteo**) com cache TTL e cobertura de testes automatizados.

### Sumário (PT-BR)

 1. [Visão Geral e Dinâmica do Desafio](#1-visão-geral-e-dinâmica-do-desafio)

 2. [Stack Tecnológica](#2-stack-tecnológica)

 3. [Regras de Negócio (RN-01 a RN-07)](#3-regras-de-negócio-rn-01-a-rn-07)

 4. [Arquitetura e Organização de Pastas](#4-arquitetura-e-organização-de-pastas)

 5. [Modelagem do Banco de Dados (MongoDB)](#5-modelagem-do-banco-de-dados-mongodb)

 6. [Pré-requisitos](#6-pré-requisitos)

 7. [Instalação e Execução Passo a Passo](#7-instalação-e-execução-passo-a-passo)

 8. [Variáveis de Ambiente](#8-variáveis-de-ambiente)

 9. [Documentação Interativa (Swagger / OpenAPI)](#9-documentação-interativa-swagger--openapi)

10. [Referência dos Endpoints e Exemplos `curl`](#10-referência-dos-endpoints-e-exemplos-curl)

11. [Tratamento Padronizado de Erros](#11-tratamento-padronizado-de-erros)

12. [Testes Automatizados](#12-testes-automatizados)

## 1. Visão Geral e Dinâmica do Desafio

O objetivo do desafio é construir um serviço backend robusto capaz de gerenciar **locais de visitação** (*places*) em ambientes naturais ou urbanos — como trilhas, cachoeiras, mirantes, praias, parques e jardins botânicos — garantindo consistência de domínio e enriquecendo cada local com dados meteorológicos atualizados.

Para atingir esse objetivo, a aplicação implementa:

* **Validação rigorosa de entrada e domínio:** bloqueia coordenadas inválidas, payloads vazios e combinações incoerentes entre categoria e ambiente (por exemplo, uma cachoeira em ambiente estritamente urbano).

* **Prevenção de duplicidade geográfica:** utiliza consultas geoespaciais (`2dsphere` / `$nearSphere`) no MongoDB para impedir o cadastro de dois locais a menos de 100 metros de distância.

* **Governança de edições:** restringe alterações parciais (`PATCH`) a no máximo uma vez por dia civil por local, respeitando o fuso horário informado pelo cliente (`x-timezone`).

* **Integração meteorológica resiliente:** consulta a API pública **Open-Meteo** e armazena o resultado no MongoDB com expiração automática (**TTL Index**), reduzindo latência e chamadas externas desnecessárias.

## 2. Stack Tecnológica

| Camada / Finalidade | Tecnologia | Versão / Detalhes | 
| ----- | ----- | ----- | 
| **Runtime** | Node.js | `>= 20.x` (ESM nativo) | 
| **Linguagem** | TypeScript | Tipagem estrita (`strict: true`) | 
| **Framework HTTP** | Fastify | `v5` — alta performance, logging estruturado e plugins | 
| **Validação de Schemas** | Zod | Validação de `body`, `params`, `query` e `headers` | 
| **Banco de Dados** | MongoDB | Driver oficial (`mongodb`) sem ODM, com índices `2dsphere` e `TTL` | 
| **API Externa de Clima** | Open-Meteo | Previsão atual sem necessidade de chave de API | 
| **Documentação API** | `@fastify/swagger` + `@fastify/swagger-ui` | Especificação OpenAPI 3.0 interativa em `/docs` | 
| **Testes Automatizados** | Vitest + `mongodb-memory-server` | Testes unitários e de integração HTTP 100% isolados | 
| **Execução em Dev** | `tsx` | Watch mode com recarregamento rápido em TypeScript | 

## 3. Regras de Negócio (RN-01 a RN-07)

Todas as regras abaixo são aplicadas na camada de domínio/serviço e cobertas pela suíte de testes:

* **RN-01 — Cadastro e Compatibilidade de Domínio (`POST /places`):**

  * Todo local exige `name`, `shortDescription`, `category`, `environment`, `lat` (`-90` a `90`) e `lon` (`-180` a `180`).

  * A combinação entre `category` e `environment` (`nature` ou `urban`) deve ser semanticamente compatível. Categorias exclusivas de natureza (ex.: `waterfall`, `peak`) em ambiente `urban`, ou exclusivas urbanas (ex.: `botanical_garden`) em ambiente `nature`, são rejeitadas com **`422 Unprocessable Entity`**.

* **RN-02 — Listagem Paginada e Consulta Individual (`GET /places` e `GET /places/:id`):**

  * Permite filtrar por `category`, `environment` e busca textual (`search`), além de paginação via `limit` e `offset`, retornando `{ items, total, limit, offset }`.

  * Consultas por `id` inexistente retornam **`404 Not Found`**.

* **RN-03 — Raio Mínimo de Proximidade (`POST /places`):**

  * Não é permitido cadastrar um novo local a uma distância inferior a **100 metros** de qualquer local já existente.

  * Caso exista um ponto dentro desse raio, a API bloqueia a criação com **`409 Conflict`**.

* **RN-04 — Atualização Parcial Controlada (`PATCH /places/:id`):**

  * Permite atualizar parcialmente `name`, `shortDescription`, `category` e/ou `environment`.

  * Payloads vazios (`{}`) são rejeitados com **`400 Bad Request`**. Se apenas `category` ou `environment` for enviado, a compatibilidade é revalidada em conjunto com o valor já persistido no banco (**`422 Unprocessable Entity`** em caso de conflito).

* **RN-05 — Limite de 1 Edição por Dia Civil (`PATCH /places/:id`):**

  * Um local só pode ser editado **uma vez por dia civil**.

  * O dia civil é calculado com base no header opcional `x-timezone` (padrão: `America/Sao_Paulo`). Uma segunda tentativa de edição no mesmo dia civil retorna **`409 Conflict`**.

* **RN-06 — Consulta de Clima Atual (`GET /places/:id/weather`):**

  * Busca as condições climáticas atuais (temperatura, sensação térmica, umidade relativa, precipitação, velocidade do vento e código/descrição WMO) para as coordenadas do local cadastrado via **Open-Meteo**.

  * Falhas de rede, timeout ou respostas inválidas do provedor externo são traduzidas para **`502 Bad Gateway`**.

* **RN-07 — Cache Meteorológico com TTL (`GET /places/:id/weather`):**

  * Respostas climáticas válidas são armazenadas na coleção `weather_cache` por um período configurável (`WEATHER_CACHE_TTL_SECONDS`, padrão `3600` segundos = 1 hora).

  * Requisições subsequentes dentro da janela de validade retornam imediatamente do banco com `"cached": true`, sem acionar a API externa. Documentos expirados são removidos automaticamente pelo índice TTL do MongoDB.

## 4. Arquitetura e Organização de Pastas

O projeto segue uma **arquitetura em camadas** (*Layered Architecture*), separando transporte HTTP, validação, regras de negócio, acesso a dados e integrações externas:

```
Request HTTP ─► Routes (Fastify) ─► Schemas (Zod) ─► Services (Regras RN-01..07) ─► Repositories / External Clients
```

### Estrutura de Diretórios e Responsabilidade de Cada Arquivo

```
nicolas-amaral-roles-phase-1/
├── src/
│   ├── app.ts                              # Instancia o Fastify, registra OpenAPI, rotas, setNotFoundHandler e o setErrorHandler global
│   ├── server.ts                           # Ponto de entrada: valida env, conecta ao MongoDB e inicia o servidor HTTP
│   ├── config/
│   │   └── env.ts                          # Valida e tipa as variáveis de ambiente (.env) com Zod na inicialização
│   ├── docs/
│   │   └── openapi.ts                      # Configura o @fastify/swagger e @fastify/swagger-ui (/docs)
│   ├── errors/
│   │   └── app-error.ts                    # Hierarquia de erros de domínio (AppError, ValidationError, NotFoundError, ConflictError, UnprocessableEntityError, BadGatewayError)
│   ├── schemas/
│   │   └── place.schema.ts                 # Schemas Zod de criação, atualização, filtros e matriz de compatibilidade category × environment
│   ├── routes/
│   │   ├── health.route.ts                 # Endpoint GET /health para verificação de disponibilidade da API e conexão com o banco
│   │   └── places.route.ts                 # Endpoints REST de /places e /places/:id/weather, extraindo headers/params/body
│   ├── services/
│   │   ├── place.service.ts                # Orquestra regras de negócio de locais (RN-01 a RN-05)
│   │   └── weather.service.ts              # Orquestra leitura de cache TTL, consulta à Open-Meteo e gravação de clima (RN-06 e RN-07)
│   ├── repositories/
│   │   ├── mongo-client.ts                 # Gerencia conexão singleton com MongoDB, criação de índices (2dsphere, unique, TTL) e encerramento
│   │   ├── place.repository.ts             # Operações de persistência e consulta geoespacial ($nearSphere) na coleção places
│   │   └── weather-cache.repository.ts     # Operações de leitura e upsert na coleção weather_cache
│   ├── clients/
│   │   └── open-meteo.client.ts            # Cliente HTTP desacoplado para a API Open-Meteo, com timeout e tradução de códigos meteorológicos WMO
│   └── utils/
│       └── timezone.ts                     # Validação de fusos horários IANA e comparação de dia civil (RN-05)
├── tests/
│   ├── unit/
│   │   ├── place-schema.test.ts            # Testes unitários de schemas Zod e compatibilidade category × environment
│   │   └── timezone.test.ts                # Testes unitários de dia civil e fusos horários
│   └── integration/
│       └── places.api.test.ts              # Testes de integração HTTP completos (RN-01 a RN-07 + erros) com MongoMemoryServer
├── .env.example                            # Modelo de variáveis de ambiente necessárias para execução
├── package.json                            # Dependências e scripts NPM (dev, build, start, test)
├── tsconfig.json                           # Configuração do compilador TypeScript
└── vitest.config.ts                        # Configuração do runner Vitest para testes unitários e de integração
```

## 5. Modelagem do Banco de Dados (MongoDB)

A aplicação utiliza duas coleções principais no banco configurado em `MONGODB_DB_NAME` (padrão: `roles`):

### Coleção `places`

Armazena os locais cadastrados e suas coordenadas em formato GeoJSON (`Point`) para consultas espaciais nativas.

```json
{
  "id": "1f304706-e23a-402e-8f11-502b498f0d3f",
  "name": "Serra do Periperi Park",
  "shortDescription": "Urban park with scenic viewpoints and trails",
  "category": "park",
  "environment": "urban",
  "lat": -14.8661,
  "lon": -40.8394,
  "location": {
    "type": "Point",
    "coordinates": [-40.8394, -14.8661]
  },
  "createdAt": "2026-11-23T17:59:16.437Z",
  "updatedAt": "2026-11-23T17:59:16.437Z",
  "lastEditedAt": "2026-11-23T18:47:25.415Z"
}
```

* **Índices criados automaticamente na inicialização:**

  * `{ id: 1 }` (`unique: true`) — busca rápida por UUID público.

  * `{ location: "2dsphere" }` — habilita consultas de proximidade em metros (`$nearSphere`) para a **RN-03**.

### Coleção `weather_cache`

Armazena o snapshot meteorológico mais recente de cada local.

```json
{
  "placeId": "1f304706-e23a-402e-8f11-502b498f0d3f",
  "fetchedAt": "2026-11-23T20:45:45.093Z",
  "expiresAt": "2026-11-23T21:45:45.093Z",
  "weather": {
    "temperatureC": 23.8,
    "apparentTemperatureC": 26.8,
    "relativeHumidityPercent": 82,
    "precipitationMm": 0,
    "windSpeedKmh": 7.3,
    "weatherCode": 3,
    "weatherDescription": "Overcast"
  }
}
```

* **Índices criados automaticamente na inicialização:**

  * `{ placeId: 1 }` (`unique: true`) — garante no máximo um registro de cache ativo por local.

  * `{ expiresAt: 1 }` (`expireAfterSeconds: 0`) — índice TTL nativo do MongoDB que remove automaticamente o documento assim que o horário de `expiresAt` é atingido.

## 6. Pré-requisitos

Antes de iniciar, certifique-se de ter instalado em sua máquina:

1. **Node.js `v20.0.0` ou superior** e **npm `v10+`**

   * Verifique no terminal:

     ```bash
     node -v
     npm -v
     ```

2. **Git** para clonar o repositório.

3. **Instância do MongoDB** (apenas para rodar a API em modo desenvolvimento/produção — os testes automatizados **não** precisam de MongoDB externo):

   * **Opção A (Nuvem — Recomendada):** Cluster gratuito no [MongoDB Atlas](https://www.mongodb.com/cloud/atlas) com seu IP liberado em *Network Access*.

   * **Opção B (Local / Docker):** MongoDB rodando localmente em `mongodb://localhost:27017` (ex.: `docker run -d --name roles-mongo -p 27017:27017 mongo:7`).

## 7. Instalação e Execução Passo a Passo

Siga exatamente os passos abaixo no terminal:

### Passo 1 — Clonar o repositório e acessar a pasta

```bash
git clone https://github.com/niculos/nicolas-amaral-roles-phase-1.git
cd nicolas-amaral-roles-phase-1
```

### Passo 2 — Instalar as dependências

```bash
npm install
```

### Passo 3 — Configurar as variáveis de ambiente

Copie o arquivo de exemplo `.env.example` para `.env`:

* **Linux / macOS / Git Bash:**

  ```bash
  cp .env.example .env
  ```

* **Windows (PowerShell):**

  ```powershell
  Copy-Item .env.example .env
  ```

Abra o arquivo `.env` e preencha `MONGODB_URI` com a string de conexão do seu MongoDB Atlas ou local (veja os detalhes na [Seção 8](#8-variáveis-de-ambiente)).

### Passo 4 — Validar a tipagem TypeScript

```bash
npx tsc --noEmit
```

*(Se estiver tudo certo, o comando finaliza sem exibir erros.)*

### Passo 5 — Executar a suíte de testes automatizados

```bash
npm test
```

*(O Vitest iniciará o MongoDB em memória automaticamente e executará todos os 15 testes unitários e de integração.)*

### Passo 6 — Iniciar a API em modo desenvolvimento

```bash
npm run dev
```

Você verá nos logs do Fastify a confirmação de conexão com o MongoDB e a mensagem de que o servidor está escutando em **`http://localhost:3000`**.

Para verificar rapidamente se tudo está no ar:

```bash
curl http://localhost:3000/health
```

Resposta esperada:

```json
{
  "status": "ok",
  "database": "connected",
  "timestamp": "2026-11-23T21:00:00.000Z"
}
```

### Execução em Modo Produção (Build)

Caso queira compilar o TypeScript para JavaScript e rodar o bundle final:

```bash
npm run build
npm start
```

## 8. Variáveis de Ambiente

Todas as variáveis são validadas na inicialização por `src/config/env.ts`. Caso alguma variável obrigatória esteja ausente ou malformada, a aplicação encerra imediatamente informando o campo inválido.

| Variável | Obrigatória | Padrão | Descrição |
| :--- | :---: | :--- | :--- |
| `PORT` | Não | `3000` | Porta HTTP em que o servidor Fastify será iniciado. |
| `MONGODB_URI` | **Sim** | — | String de conexão do MongoDB (local `mongodb://localhost:27017` ou Atlas `mongodb+srv://...`). |
| `MONGODB_DB` | Não | `roles` | Nome do banco de dados utilizado no MongoDB. |
| `OPEN_METEO_BASE_URL` | Não | `https://api.open-meteo.com/v1` | URL base da API meteorológica Open-Meteo. |
| `WEATHER_CACHE_TTL_SECONDS` | Não | `3600` | Tempo de vida (em segundos) do cache de clima antes de expirar no MongoDB. |
| `DUPLICATE_RADIUS_METERS` | Não | `100` | Raio mínimo em metros para bloquear o cadastro de locais duplicados (**RN-03**). |

Exemplo de `.env`:

```env
PORT=3000
MONGODB_URI=mongodb://localhost:27017
MONGODB_DB=roles
OPEN_METEO_BASE_URL=[https://api.open-meteo.com/v1](https://api.open-meteo.com/v1)
WEATHER_CACHE_TTL_SECONDS=3600
DUPLICATE_RADIUS_METERS=100
```

## 9. Documentação Interativa (Swagger / OpenAPI)

Com o servidor rodando (`npm run dev`), acesse no navegador:

* **Swagger UI:** <http://localhost:3000/docs>

* **Especificação OpenAPI JSON:** <http://localhost:3000/docs/json>

Para testar os endpoints visualmente sem precisar usar o terminal, abra `http://localhost:3000/docs`, clique na rota desejada para expandi-la, selecione **Try it out**, preencha os parâmetros ou o corpo JSON e clique em **Execute** para visualizar o status HTTP e a resposta retornada.

## 10. Referência dos Endpoints e Exemplos `curl`

### Resumo das Rotas

| Método | Rota | Descrição | Status de Sucesso | 
| ----- | ----- | ----- | ----- | 
| `GET` | `/health` | Verifica saúde da API e conexão com o MongoDB | `200 OK` | 
| `POST` | `/places` | Cadastra um novo local (valida compatibilidade e raio > 100m) | `201 Created` | 
| `GET` | `/places` | Lista locais com filtros (`category`, `environment`, `search`) e paginação | `200 OK` | 
| `GET` | `/places/:id` | Retorna os detalhes de um local específico pelo UUID | `200 OK` | 
| `PATCH` | `/places/:id` | Atualiza parcialmente um local (máx. 1x por dia civil via `x-timezone`) | `200 OK` | 
| `GET` | `/places/:id/weather` | Retorna o clima atual do local (com cache TTL no MongoDB) | `200 OK` | 

### Categorias e Ambientes Válidos

* **`environment`:** `"nature"` | `"urban"`

* **`category`:** `"trail"` | `"waterfall"` | `"peak"` | `"camp_site"` | `"viewpoint"` | `"beach"` | `"nature_reserve"` | `"lake"` | `"park"` | `"botanical_garden"`

### Exemplos Práticos com `curl`

#### 1. Cadastrar um novo local (`POST /places`)

```bash
curl -i -X POST http://localhost:3000/places \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Serra do Periperi Park",
    "shortDescription": "Urban park with scenic viewpoints and trails",
    "category": "park",
    "environment": "urban",
    "lat": -14.8661,
    "lon": -40.8394
  }'
```

#### 2. Listar locais com filtros e paginação (`GET /places`)

```bash
curl -i "http://localhost:3000/places?environment=urban&limit=10&offset=0"
```

#### 3. Buscar um local por ID (`GET /places/:id`)

```bash
curl -i "http://localhost:3000/places/<PLACE_ID>"
```

#### 4. Editar parcialmente um local (`PATCH /places/:id`)

```bash
curl -i -X PATCH "http://localhost:3000/places/<PLACE_ID>" \
  -H "Content-Type: application/json" \
  -H "x-timezone: America/Sao_Paulo" \
  -d '{
    "shortDescription": "Updated urban park description with trails and lookout points"
  }'
```

*(Se você executar este mesmo `PATCH` novamente no mesmo dia civil, a API retornará `409 Conflict` conforme a **RN-05**.)*

#### 5. Consultar clima atual com cache (`GET /places/:id/weather`)

```bash
curl -i "http://localhost:3000/places/<PLACE_ID>/weather"
```

* Na **1ª chamada**, a resposta virá da Open-Meteo com `"cached": false`.

* Na **2ª chamada** (dentro de `WEATHER_CACHE_TTL_SECONDS`), a resposta virá direto do MongoDB com `"cached": true`.

## 11. Tratamento Padronizado de Erros

Todos os erros da API seguem um envelope JSON único e previsível:

```json
{
  "error": {
    "code": "CONFLICT",
    "message": "A place already exists within 100 meters of these coordinates",
    "details": {}
  }
}
```

| Status HTTP | Código (`error.code`) | Quando ocorre | 
| ----- | ----- | ----- | 
| `400 Bad Request` | `VALIDATION_ERROR` / `INVALID_JSON` | Campos inválidos no Zod, payload vazio no `PATCH`, header `x-timezone` inválido ou JSON malformado. | 
| `404 Not Found` | `NOT_FOUND` | Local (`:id`) não encontrado ou rota inexistente. | 
| `409 Conflict` | `CONFLICT` | Local cadastrado a menos de 100m de outro (**RN-03**) ou segunda edição no mesmo dia civil (**RN-05**). | 
| `422 Unprocessable Entity` | `UNPROCESSABLE_ENTITY` | Combinação incompatível entre `category` e `environment` (**RN-01** / **RN-04**). | 
| `502 Bad Gateway` | `BAD_GATEWAY` | Falha, indisponibilidade ou timeout na comunicação com a API externa Open-Meteo (**RN-06**). | 
| `500 Internal Server Error` | `INTERNAL_SERVER_ERROR` | Falha inesperada interna (detalhes registrados apenas nos logs estruturados do servidor). | 

## 12. Testes Automatizados

A suíte de testes foi construída com **Vitest** e **`mongodb-memory-server`**, garantindo execução **100% offline, isolada e determinística**, sem alterar dados do seu banco de desenvolvimento/produção e sem realizar chamadas reais à Open-Meteo.

### Como Executar

* **Rodar toda a suíte uma única vez:**

  ```bash
  npm test
  ```

* **Rodar em modo observação (*watch mode*) durante o desenvolvimento:**

  ```bash
  npm run test:watch
  ```

### O que é Testado

1. **Testes Unitários (`tests/unit/`):**

   * `place-schema.test.ts`: valida sanitização de strings, limites de coordenadas geográficas, rejeição de `PATCH` vazio (**RN-04**) e matriz de compatibilidade `category × environment` (**RN-01**).

   * `timezone.test.ts`: valida fuso padrão (`America/Sao_Paulo`), rejeição de fusos IANA inválidos e virada de meia-noite no cálculo de dia civil (**RN-05**).

2. **Testes de Integração HTTP (`tests/integration/places.api.test.ts`):**

   * Sobe uma instância real do MongoDB em memória (`MongoMemoryServer`) com índices `2dsphere` e `TTL` ativos e exercita todas as rotas via `app.inject()`:

     * `GET /health` (`200 OK`);

     * `POST /places` válido (`201`) e incompatível (`422`) — **RN-01**;

     * `GET /places` filtrado/paginado e `GET /places/:id` (`200` / `404`) — **RN-02**;

     * Bloqueio por proximidade `< 100m` (`409`) e liberação `> 100m` (`201`) — **RN-03**;

     * Edição parcial válida (`200`), body vazio (`400`) e segunda edição no mesmo dia civil (`409`) — **RN-04 / RN-05**;

     * Consulta meteorológica com *cache miss* (`cached: false`), *cache hit* (`cached: true`) e simulação de falha externa (`502 Bad Gateway`) via mock de `fetch` — **RN-06 / RN-07**;

     * Respostas padronizadas para JSON malformado (`400 INVALID_JSON`) e rotas inexistentes (`404 NOT_FOUND`).

---

# 🇺🇸 English Version

REST API built with **Node.js**, **TypeScript**, and **Fastify** for registering, querying, rate-controlled updating, and real-time weather monitoring of outdoor spots and points of interest.

This project implements **Phase 1** of the backend engineering challenge (*AI-Driven Fullstack Development Fellowship — AI/R & AWS*), emphasizing layered architecture, geospatial modeling in **MongoDB**, strict contract validation with **Zod**, resilient external integration (**Open-Meteo**) with TTL caching, and automated test coverage.

### Table of Contents (EN)

 1. [Overview & Challenge Scope](#1-overview--challenge-scope)

 2. [Tech Stack](#2-tech-stack)

 3. [Business Rules (RN-01 to RN-07)](#3-business-rules-rn-01-to-rn-07)

 4. [Architecture & Directory Structure](#4-architecture--directory-structure)

 5. [Database Modeling (MongoDB)](#5-database-modeling-mongodb)

 6. [Prerequisites](#6-prerequisites)

 7. [Step-by-Step Installation & Setup](#7-step-by-step-installation--setup)

 8. [Environment Variables](#8-environment-variables)

 9. [Interactive Documentation (Swagger / OpenAPI)](#9-interactive-documentation-swagger--openapi)

10. [Endpoints Reference & `curl` Examples](#10-endpoints-reference--curl-examples)

11. [Standardized Error Handling](#11-standardized-error-handling)

12. [Automated Testing](#12-automated-testing)

## 1. Overview & Challenge Scope

The goal of this challenge is to build a resilient backend service capable of managing **visitation places** across natural and urban environments — such as trails, waterfalls, viewpoints, beaches, parks, and botanical gardens — while enforcing strict domain consistency and enriching each place with up-to-date weather forecasts.

To achieve this, the application provides:

* **Strict Input & Domain Validation:** Rejects out-of-range coordinates, empty update payloads, and incompatible combinations between category and environment (e.g., a waterfall inside an urban environment).

* **Geospatial Deduplication:** Uses native MongoDB geospatial indexing (`2dsphere` / `$nearSphere`) to block registering two places within a 100-meter radius.

* **Edit Governance:** Restricts partial updates (`PATCH`) to at most once per civil day per place, honoring the client-supplied timezone (`x-timezone`).

* **Resilient Weather Integration:** Queries the public **Open-Meteo** API and caches responses in MongoDB using an automatic expiration index (**TTL Index**), minimizing latency and redundant external HTTP requests.

## 2. Tech Stack

| Layer / Purpose | Technology | Version / Details | 
| ----- | ----- | ----- | 
| **Runtime** | Node.js | `>= 20.x` (native ESM) | 
| **Language** | TypeScript | Strict typing (`strict: true`) | 
| **HTTP Framework** | Fastify | `v5` — high throughput, structured Pino logging, and plugin ecosystem | 
| **Schema Validation** | Zod | Runtime validation for `body`, `params`, `query`, and `headers` | 
| **Database** | MongoDB | Official native driver (`mongodb`) without ODM, featuring `2dsphere` and `TTL` indexes | 
| **External Weather API** | Open-Meteo | Real-time weather data with no API key required | 
| **API Documentation** | `@fastify/swagger` + `@fastify/swagger-ui` | Interactive OpenAPI 3.0 specification served at `/docs` | 
| **Automated Testing** | Vitest + `mongodb-memory-server` | 100% isolated unit and HTTP integration test suites | 
| **Dev Runner** | `tsx` | Fast TypeScript execution with watch mode | 

## 3. Business Rules (RN-01 to RN-07)

All business rules below are enforced in the domain/service layer and verified by automated tests:

* **RN-01 — Place Creation & Domain Compatibility (`POST /places`):**

  * Every place requires `name`, `shortDescription`, `category`, `environment`, `lat` (`-90` to `90`), and `lon` (`-180` to `180`).

  * The combination of `category` and `environment` (`nature` or `urban`) must be domain-compatible. Nature-exclusive categories (e.g., `waterfall`, `peak`) in an `urban` environment, or urban-exclusive categories (e.g., `botanical_garden`) in a `nature` environment, are rejected with **`422 Unprocessable Entity`**.

* **RN-02 — Paginated Listing & Single Lookup (`GET /places` & `GET /places/:id`):**

  * Supports filtering by `category`, `environment`, and text `search`, alongside `limit` and `offset` pagination, returning `{ items, total, limit, offset }`.

  * Lookups for non-existent IDs return **`404 Not Found`**.

* **RN-03 — Minimum Proximity Radius (`POST /places`):**

  * Creating a new place within **100 meters** of any existing place is forbidden.

  * If an existing place lies within this radius, the API rejects the request with **`409 Conflict`**.

* **RN-04 — Controlled Partial Update (`PATCH /places/:id`):**

  * Allows partially updating `name`, `shortDescription`, `category`, and/or `environment`.

  * Empty payloads (`{}`) are rejected with **`400 Bad Request`**. When only `category` or `environment` is provided, compatibility is re-validated against the stored counterpart (**`422 Unprocessable Entity`** if incompatible).

* **RN-05 — Single Edit per Civil Day Limit (`PATCH /places/:id`):**

  * A place can be edited **at most once per civil day**.

  * The civil day is evaluated using the optional `x-timezone` header (default: `America/Sao_Paulo`). A second edit attempt on the same civil day returns **`409 Conflict`**.

* **RN-06 — Current Weather Lookup (`GET /places/:id/weather`):**

  * Fetches current weather metrics (temperature, apparent temperature, relative humidity, precipitation, wind speed, and WMO weather code/description) for the place's coordinates via **Open-Meteo**.

  * Network failures, timeouts, or invalid upstream responses are mapped to **`502 Bad Gateway`**.

* **RN-07 — TTL Weather Caching (`GET /places/:id/weather`):**

  * Valid weather responses are persisted in the `weather_cache` collection for a configurable duration (`WEATHER_CACHE_TTL_SECONDS`, default `3600` seconds = 1 hour).

  * Subsequent requests within the TTL window are served directly from MongoDB with `"cached": true` without calling the external provider. Expired documents are automatically purged by MongoDB's TTL index.

## 4. Architecture & Directory Structure

The project follows a **Layered Architecture**, cleanly separating HTTP transport, schema validation, business rules, data persistence, and external API clients:

```
HTTP Request ─► Routes (Fastify) ─► Schemas (Zod) ─► Services (Rules RN-01..07) ─► Repositories / External Clients
```

### Directory Layout & File Responsibilities

```
nicolas-amaral-roles-phase-1/
├── src/
│   ├── app.ts                              # Instantiates Fastify, registers OpenAPI, routes, setNotFoundHandler, and global setErrorHandler
│   ├── server.ts                           # Application entry point: validates env, connects to MongoDB, and starts the HTTP server
│   ├── config/
│   │   └── env.ts                          # Validates and types environment variables (.env) with Zod at startup
│   ├── docs/
│   │   └── openapi.ts                      # Configures @fastify/swagger and @fastify/swagger-ui (/docs)
│   ├── errors/
│   │   └── app-error.ts                    # Domain error hierarchy (AppError, ValidationError, NotFoundError, ConflictError, UnprocessableEntityError, BadGatewayError)
│   ├── schemas/
│   │   └── place.schema.ts                 # Zod schemas for creation, partial updates, query filters, and category × environment compatibility matrix
│   ├── routes/
│   │   ├── health.route.ts                 # GET /health endpoint checking API readiness and MongoDB connectivity
│   │   └── places.route.ts                 # REST endpoints for /places and /places/:id/weather, parsing headers/params/body
│   ├── services/
│   │   ├── place.service.ts                # Orchestrates place domain rules (RN-01 to RN-05)
│   │   └── weather.service.ts              # Orchestrates TTL cache lookups, Open-Meteo fetching, and cache persistence (RN-06 & RN-07)
│   ├── repositories/
│   │   ├── mongo-client.ts                 # Manages singleton MongoDB connection, index initialization (2dsphere, unique, TTL), and graceful shutdown
│   │   ├── place.repository.ts             # Persistence and geospatial proximity queries ($nearSphere) on the places collection
│   │   └── weather-cache.repository.ts     # Read and upsert operations on the weather_cache collection
│   ├── clients/
│   │   └── open-meteo.client.ts            # Decoupled HTTP client for Open-Meteo with timeout handling and WMO weather code mapping
│   └── utils/
│       └── timezone.ts                     # IANA timezone validation and civil day comparison helpers (RN-05)
├── tests/
│   ├── unit/
│   │   ├── place-schema.test.ts            # Unit tests for Zod schemas and category × environment compatibility
│   │   └── timezone.test.ts                # Unit tests for civil day boundaries and timezones
│   └── integration/
│       └── places.api.test.ts              # End-to-end HTTP integration tests (RN-01 to RN-07 + error envelopes) using MongoMemoryServer
├── .env.example                            # Template of required environment variables
├── package.json                            # Dependencies and NPM scripts (dev, build, start, test)
├── tsconfig.json                           # TypeScript compiler configuration
└── vitest.config.ts                        # Vitest runner configuration for unit and integration tests
```

## 5. Database Modeling (MongoDB)

The application uses two collections inside the database specified by `MONGODB_DB_NAME` (default: `roles`):

### `places` Collection

Stores registered places along with a GeoJSON `Point` field to support native geospatial queries.

```json
{
  "id": "1f304706-e23a-402e-8f11-502b498f0d3f",
  "name": "Serra do Periperi Park",
  "shortDescription": "Urban park with scenic viewpoints and trails",
  "category": "park",
  "environment": "urban",
  "lat": -14.8661,
  "lon": -40.8394,
  "location": {
    "type": "Point",
    "coordinates": [-40.8394, -14.8661]
  },
  "createdAt": "2026-11-23T17:59:16.437Z",
  "updatedAt": "2026-11-23T17:59:16.437Z",
  "lastEditedAt": "2026-11-23T18:47:25.415Z"
}
```

* **Indexes automatically ensured on startup:**

  * `{ id: 1 }` (`unique: true`) — fast lookup by public UUID.

  * `{ location: "2dsphere" }` — enables meter-accurate `$nearSphere` proximity checks for **RN-03**.

### `weather_cache` Collection

Stores the latest weather snapshot for each place.

```json
{
  "placeId": "1f304706-e23a-402e-8f11-502b498f0d3f",
  "fetchedAt": "2026-11-23T20:45:45.093Z",
  "expiresAt": "2026-11-23T21:45:45.093Z",
  "weather": {
    "temperatureC": 23.8,
    "apparentTemperatureC": 26.8,
    "relativeHumidityPercent": 82,
    "precipitationMm": 0,
    "windSpeedKmh": 7.3,
    "weatherCode": 3,
    "weatherDescription": "Overcast"
  }
}
```

* **Indexes automatically ensured on startup:**

  * `{ placeId: 1 }` (`unique: true`) — guarantees at most one active cache entry per place.

  * `{ expiresAt: 1 }` (`expireAfterSeconds: 0`) — native MongoDB TTL index that automatically deletes documents once `expiresAt` is reached.

## 6. Prerequisites

Before getting started, make sure you have the following installed:

1. **Node.js `v20.0.0` or higher** and **npm `v10+`**

   * Verify in your terminal:

     ```bash
     node -v
     npm -v
     ```

2. **Git** to clone the repository.

3. **MongoDB Instance** (required only when running the live API server — the automated test suite runs completely offline in memory):

   * **Option A (Cloud — Recommended):** Free cluster on [MongoDB Atlas](https://www.mongodb.com/cloud/atlas) with your IP allowlisted under *Network Access*.

   * **Option B (Local / Docker):** Local MongoDB running on `mongodb://localhost:27017` (e.g., `docker run -d --name roles-mongo -p 27017:27017 mongo:7`).

## 7. Step-by-Step Installation & Setup

Follow these steps in order:

### Step 1 — Clone the repository and enter the project folder

```bash
git clone https://github.com/niculos/nicolas-amaral-roles-phase-1.git
cd nicolas-amaral-roles-phase-1
```

### Step 2 — Install dependencies

```bash
npm install
```

### Step 3 — Configure environment variables

Copy `.env.example` to `.env`:

* **Linux / macOS / Git Bash:**

  ```bash
  cp .env.example .env
  ```

* **Windows (PowerShell):**

  ```powershell
  Copy-Item .env.example .env
  ```

Open `.env` and set `MONGODB_URI` to your MongoDB Atlas or local connection string (see [Section 8](#8-environment-variables)).

### Step 4 — Run TypeScript type checking

```bash
npx tsc --noEmit
```

*(Exits cleanly with no output if all types are valid.)*

### Step 5 — Run the automated test suite

```bash
npm test
```

*(Vitest automatically boots an in-memory MongoDB instance and runs all 15 unit and integration tests.)*

### Step 6 — Start the API in development mode

```bash
npm run dev
```

Fastify will log the MongoDB connection confirmation and start listening on **`http://localhost:3000`**.

Verify that the service is healthy:

```bash
curl http://localhost:3000/health
```

Expected response:

```json
{
  "status": "ok",
  "database": "connected",
  "timestamp": "2026-11-23T21:00:00.000Z"
}
```

### Running in Production Mode (Build)

To compile TypeScript into JavaScript and execute the production bundle:

```bash
npm run build
npm start
```

## 8. Environment Variables

All environment variables are validated on startup by `src/config/env.ts`. If a required variable is missing or invalid, the process exits immediately with a clear error message.

| Variable | Required | Default | Description |
| :--- | :---: | :--- | :--- |
| `PORT` | No | `3000` | HTTP port on which the Fastify server listens. |
| `MONGODB_URI` | **Yes** | — | MongoDB connection string (local `mongodb://localhost:27017` or Atlas `mongodb+srv://...`). |
| `MONGODB_DB` | No | `roles` | Target database name in MongoDB. |
| `OPEN_METEO_BASE_URL` | No | `https://api.open-meteo.com/v1` | Base URL for the Open-Meteo weather API. |
| `WEATHER_CACHE_TTL_SECONDS` | No | `3600` | Cache time-to-live (in seconds) before weather snapshots expire. |
| `DUPLICATE_RADIUS_METERS` | No | `100` | Minimum radius in meters to prevent duplicate place registration (**RN-03**). |

Example `.env`:

```env
PORT=3000
MONGODB_URI=mongodb://localhost:27017
MONGODB_DB=roles
OPEN_METEO_BASE_URL=[https://api.open-meteo.com/v1](https://api.open-meteo.com/v1)
WEATHER_CACHE_TTL_SECONDS=3600
DUPLICATE_RADIUS_METERS=100
```

## 9. Interactive Documentation (Swagger / OpenAPI)

With the server running (`npm run dev`), open in your browser:

* **Swagger UI:** <http://localhost:3000/docs>

* **OpenAPI JSON Spec:** <http://localhost:3000/docs/json>

To test endpoints visually without using the terminal, open `http://localhost:3000/docs`, click any route to expand it, select **Try it out**, fill in the parameters or JSON request body, and click **Execute** to inspect the returned HTTP status and response payload.

## 10. Endpoints Reference & `curl` Examples

### Routes Summary

| Method | Endpoint | Description | Success Status | 
| ----- | ----- | ----- | ----- | 
| `GET` | `/health` | Checks API health and MongoDB connectivity | `200 OK` | 
| `POST` | `/places` | Registers a new place (validates domain rules & > 100m radius) | `201 Created` | 
| `GET` | `/places` | Lists places with filters (`category`, `environment`, `search`) and pagination | `200 OK` | 
| `GET` | `/places/:id` | Retrieves a single place by its UUID | `200 OK` | 
| `PATCH` | `/places/:id` | Partially updates a place (max. 1x per civil day via `x-timezone`) | `200 OK` | 
| `GET` | `/places/:id/weather` | Fetches current weather for a place (backed by MongoDB TTL cache) | `200 OK` | 

### Valid Categories & Environments

* **`environment`:** `"nature"` | `"urban"`

* **`category`:** `"trail"` | `"waterfall"` | `"peak"` | `"camp_site"` | `"viewpoint"` | `"beach"` | `"nature_reserve"` | `"lake"` | `"park"` | `"botanical_garden"`

### Practical `curl` Examples

#### 1. Register a new place (`POST /places`)

```bash
curl -i -X POST http://localhost:3000/places \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Serra do Periperi Park",
    "shortDescription": "Urban park with scenic viewpoints and trails",
    "category": "park",
    "environment": "urban",
    "lat": -14.8661,
    "lon": -40.8394
  }'
```

#### 2. List places with filters & pagination (`GET /places`)

```bash
curl -i "http://localhost:3000/places?environment=urban&limit=10&offset=0"
```

#### 3. Get a place by ID (`GET /places/:id`)

```bash
curl -i "http://localhost:3000/places/<PLACE_ID>"
```

#### 4. Partially update a place (`PATCH /places/:id`)

```bash
curl -i -X PATCH "http://localhost:3000/places/<PLACE_ID>" \
  -H "Content-Type: application/json" \
  -H "x-timezone: America/Sao_Paulo" \
  -d '{
    "shortDescription": "Updated urban park description with trails and lookout points"
  }'
```

*(Running this same `PATCH` request again on the same civil day returns `409 Conflict` per **RN-05**.)*

#### 5. Fetch current weather with TTL cache (`GET /places/:id/weather`)

```bash
curl -i "http://localhost:3000/places/<PLACE_ID>/weather"
```

* **1st call:** fetches live data from Open-Meteo and returns `"cached": false`.

* **2nd call** (within `WEATHER_CACHE_TTL_SECONDS`): serves cached data from MongoDB and returns `"cached": true`.

## 11. Standardized Error Handling

All API errors follow a consistent JSON error envelope:

```json
{
  "error": {
    "code": "CONFLICT",
    "message": "A place already exists within 100 meters of these coordinates",
    "details": {}
  }
}
```

| HTTP Status | Error Code (`error.code`) | Trigger Condition | 
| ----- | ----- | ----- | 
| `400 Bad Request` | `VALIDATION_ERROR` / `INVALID_JSON` | Invalid Zod fields, empty `PATCH` payload, invalid `x-timezone` header, or malformed JSON body. | 
| `404 Not Found` | `NOT_FOUND` | Place (`:id`) does not exist or unknown route requested. | 
| `409 Conflict` | `CONFLICT` | Place registered within 100m of an existing spot (**RN-03**) or second edit on the same civil day (**RN-05**). | 
| `422 Unprocessable Entity` | `UNPROCESSABLE_ENTITY` | Incompatible combination of `category` and `environment` (**RN-01** / **RN-04**). | 
| `502 Bad Gateway` | `BAD_GATEWAY` | Upstream Open-Meteo network failure, timeout, or invalid response (**RN-06**). | 
| `500 Internal Server Error` | `INTERNAL_SERVER_ERROR` | Unexpected internal failure (details logged server-side without leaking internals). | 

## 12. Automated Testing

The test suite is built with **Vitest** and **`mongodb-memory-server`**, ensuring **100% offline, isolated, and deterministic** execution without touching your development/production MongoDB database or making real HTTP calls to Open-Meteo.

### Running the Tests

* **Run the entire test suite once:**

  ```bash
  npm test
  ```

* **Run in watch mode during development:**

  ```bash
  npm run test:watch
  ```

### Test Coverage Breakdown

1. **Unit Tests (`tests/unit/`):**

   * `place-schema.test.ts`: verifies string trimming, coordinate boundary validation, empty `PATCH` rejection (**RN-04**), and `category × environment` compatibility (**RN-01**).

   * `timezone.test.ts`: verifies default timezone (`America/Sao_Paulo`), invalid IANA timezone rejection, and midnight boundary transitions for civil-day checks (**RN-05**).

2. **HTTP Integration Tests (`tests/integration/places.api.test.ts`):**

   * Spins up an in-memory MongoDB instance (`MongoMemoryServer`) with active `2dsphere` and `TTL` indexes and exercises every route via `app.inject()`:

     * `GET /health` (`200 OK`);

     * Valid (`201`) and incompatible (`422`) `POST /places` — **RN-01**;

     * Filtered/paginated `GET /places` and `GET /places/:id` (`200` / `404`) — **RN-02**;

     * Proximity rejection `< 100m` (`409`) and acceptance `> 100m` (`201`) — **RN-03**;

     * Valid partial edit (`200`), empty body (`400`), and duplicate same-day edit (`409`) — **RN-04 / RN-05**;

     * Weather lookup cache miss (`cached: false`), cache hit (`cached: true`), and upstream failure (`502 Bad Gateway`) via `fetch` mocking — **RN-06 / RN-07**;

     * Standardized error envelopes for malformed JSON (`400 INVALID_JSON`) and unknown routes (`404 NOT_FOUND`).

## Author / Autor

Developed by **Nícolas Amaral** (`@niculos`) — Phase 1 of the *AI-Driven Fullstack Development* fellowship (AI/R & AWS).
