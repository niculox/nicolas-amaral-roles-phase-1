# Arquitetura Completa - Rolês API, Phase 1

Este documento descreve a arquitetura real implementada neste repositório. Ele cobre o código-fonte, os limites entre módulos, os fluxos de execução, o modelo de dados, as regras de negócio, o tratamento de erros, a integração externa, os testes e os comportamentos que ainda não existem ou não estão conectados.

## 1. Visão Geral

A Rolês API é um serviço HTTP REST criado para cadastrar e consultar locais de interesse, aplicar regras geoespaciais e fornecer dados meteorológicos atuais por meio da API Open-Meteo.

O projeto usa uma arquitetura em camadas:

```text
HTTP Request
    |
    v
Fastify Route
    |
    v
Zod / Fastify Schema
    |
    v
Service
    |
    +--> MongoDB Repository
    |
    +--> Open-Meteo Client
    |
    v
HTTP Response
```

As responsabilidades principais estão distribuídas assim:

1. **Routes** recebem requisições HTTP, fazem a validação estrutural disponível em Fastify/Zod e chamam serviços.
2. **Schemas** definem os formatos aceitos para criação e atualização de locais e as compatibilidades de domínio.
3. **Services** implementam as regras de negócio e coordenam repositórios e integrações.
4. **Repositories** traduzem operações de domínio em operações MongoDB.
5. **Clients** encapsulam chamadas HTTP a sistemas externos.
6. **Utils** fornecem operações auxiliares para GeoJSON e fusos horários.
7. **Error classes** representam falhas de domínio conhecidas.
8. **App** centraliza documentação OpenAPI, registro de rotas e handlers globais.

Não há framework de injeção de dependência, ORM, camada de controller separada ou sistema de eventos assíncronos. O acoplamento é direto, mas organizado por responsabilidade.

## 2. Stack Tecnológica

| Componente | Tecnologia | Uso no projeto |
| --- | --- | --- |
| Runtime | Node.js | Execução da API e dos testes |
| Linguagem | TypeScript 5.7 | Código compilado com strict mode |
| Módulos | ESM / NodeNext | Imports com extensão `.js` apontando para código-fonte `.ts` |
| HTTP | Fastify 5 | Servidor, routing, schemas e tratamento de erros |
| Validação | Zod 3 | Validação de body, query, parâmetros e domínio |
| Banco de dados | MongoDB 6 driver | Persistência, consultas geoespaciais e cache |
| Clima externo | Open-Meteo | Dados meteorológicos atuais |
| Documentação | `@fastify/swagger` e `@fastify/swagger-ui` | OpenAPI 3.0.3 em `/docs` |
| Desenvolvimento | `tsx` | Watch mode para TypeScript |
| Testes | Vitest 5 | Testes unitários e integração |
| Testes isolados | `mongodb-memory-server` | Instância MongoDB temporária |

O projeto não declara um banco MongoDB embutido no pacote, Docker Compose, ORM, Redis ou cache distribuído adicional.

## 3. Estrutura do Repositório

```text
.
├── docs/
│   ├── architecture.md
│   └── business-rules.md
├── src/
│   ├── app.ts
│   ├── server.ts
│   ├── clients/
│   ├── config/
│   ├── docs/
│   ├── errors/
│   ├── repositories/
│   ├── routes/
│   ├── schemas/
│   ├── services/
│   └── utils/
├── tests/
│   ├── integration/
│   └── unit/
├── .env
├── .env.example
├── package.json
├── package-lock.json
├── tsconfig.json
└── vitest.config.ts
```

### 3.1 Diretórios ativos

Os arquivos abaixo fazem parte do fluxo efetivamente utilizado pela aplicação:

- `src/server.ts`: ponto de entrada do processo.
- `src/app.ts`: construção da instância Fastify.
- `src/config/env.ts`: carregamento e validação das variáveis de ambiente.
- `src/docs/openapi.ts`: registro do Swagger.
- `src/routes/health.route.ts`: endpoint de saúde.
- `src/routes/places.route.ts`: endpoints de locais e clima.
- `src/schemas/place.schema.ts`: validação e compatibilidade de locais.
- `src/services/places.service.ts`: regras de cadastro, consulta e edição.
- `src/services/weather.service.ts`: cache e busca de clima.
- `src/repositories/mongo-client.ts`: conexão, banco ativo e índices.
- `src/repositories/places.repository.ts`: CRUD e geodados de locais.
- `src/repositories/weather-cache.repository.ts`: cache meteorológico.
- `src/clients/open-meteo.client.ts`: integração HTTP Open-Meteo.
- `src/utils/geo.ts`: conversão entre lat/lon e GeoJSON.
- `src/utils/timezone.ts`: resolução de fuso e dia civil.
- `src/errors/app-error.ts`: hierarquia de erros de aplicação.

## 4. Configuração de Runtime

### 4.1 Compilação TypeScript

O `tsconfig.json` define:

- target JavaScript: `ES2022`;
- módulos: `NodeNext`;
- resolução de módulos: `NodeNext`;
- diretório de entrada: `src`;
- diretório de saída: `dist`;
- verificação estrita habilitada;
- fontes-fonte excluídas da compilação: `tests`;
- diretório `dist` excluído do escopo do compilador.

A opção `module: NodeNext` exige imports relativos compatíveis com o formato ESM. Por isso, os imports usam caminhos como `./app.js`, mesmo quando o arquivo-fonte correspondente termina em `.ts`.

### 4.2 Scripts npm

| Script | Comando | Comportamento |
| --- | --- | --- |
| `dev` | `tsx watch src/server.ts` | Executa o servidor em watch mode |
| `build` | `tsc` | Gera JavaScript em `dist/` |
| `start` | `node dist/server.js` | Executa a build compilada |
| `typecheck` | `tsc --noEmit` | Verifica tipos sem gerar arquivos |
| `test` | `vitest run` | Executa os testes uma vez |
| `test:watch` | `vitest` | Executa Vitest em modo observação |

O servidor compilado não deve ser executado antes de `npm run build`, pois `dist/server.js` só existe após o TypeScript Compiler gerar a saída.

### 4.3 Variáveis de ambiente

`src/config/env.ts` carrega `.env` por meio de `dotenv/config` e valida o ambiente com Zod.

| Variável | Tipo | Obrigatória | Padrão | Uso |
| --- | --- | --- | --- | --- |
| `PORT` | inteiro positivo | Não | `3000` | Porta HTTP |
| `MONGODB_URI` | string não vazia | Sim | — | URI de conexão MongoDB |
| `MONGODB_DB` | string não vazia | Não | `roles` | Nome da base de dados |
| `OPEN_METEO_BASE_URL` | URL válida | Não | `https://api.open-meteo.com/v1` | Base da API de clima |
| `WEATHER_CACHE_TTL_SECONDS` | inteiro positivo | Não | `3600` | TTL do cache em segundos |
| `DUPLICATE_RADIUS_METERS` | número positivo | Não | `100` | Raio geoespacial de duplicidade |

Exemplo do repositório:

```env
PORT=3000
MONGODB_URI=mongodb://localhost:27017
MONGODB_DB=roles
OPEN_METEO_BASE_URL=https://api.open-meteo.com/v1
WEATHER_CACHE_TTL_SECONDS=3600
DUPLICATE_RADIUS_METERS=100
```

O Zod usa conversão numérica para `PORT`, `WEATHER_CACHE_TTL_SECONDS` e `DUPLICATE_RADIUS_METERS`. Valores decimais não são aceitos para as opções que têm `int()`.

Se `MONGODB_URI` estiver ausente ou alguma variável tiver um formato inválido, o módulo registra os campos com erro e chama `process.exit(1)`. A aplicação não inicia com configuração parcialmente inválida.

Há uma inconsistência que deve ser considerada: a suíte de integração tenta definir `MONGODB_DB_NAME`, mas o código lê `MONGODB_DB`. Isso pode depender do valor já definido no ambiente ou no arquivo `.env`; não representa uma variável oficialmente suportada pela aplicação.

## 5. Inicialização da Aplicação

O processo inicia em `src/server.ts`.

```text
node dist/server.js
    |
    v
src/server.ts
    |
    +--> config/env.ts
    |
    +--> connectToDatabase()
    |
    v
ensureIndexes()
    |
    v
buildApp()
    |
    v
app.listen()
```

O fluxo detalhado é:

1. `src/config/env.ts` valida as variáveis.
2. `connectToDatabase()` cria um `MongoClient`.
3. `MongoClient.connect()` estabelece a conexão.
4. `client.db(env.MONGODB_DB)` seleciona o banco.
5. `ensureIndexes()` cria os índices necessários.
6. `buildApp()` cria o Fastify e registra Swagger e rotas.
7. `app.listen()` liga o servidor em `0.0.0.0` na porta definida.
8. Os handlers de `SIGINT` e `SIGTERM` fecham o Fastify e o MongoDB antes de encerrar o processo.

Se a conexão ou outro passo falhar, `server.ts` imprime `Failed to start server` e chama `process.exit(1)`. O servidor não inicia em modo degradado sem banco.

O código não implementa reinicialização automática da conexão MongoDB, retry, circuit breaker ou graceful startup em fases.

### 5.1 Singleton de banco

`mongo-client.ts` mantém módulos globais privados:

- `client`: instância atual de `MongoClient`;
- `database`: instância atual de `Db`.

`connectToDatabase()` retorna o banco existente quando já inicializado. Caso contrário, conecta e chama `ensureIndexes()`.

`closeDatabase()` fecha o cliente e limpa ambas as referências. Isso permite reabrir a conexão em um novo ciclo de testes ou shutdown.

`getDatabase()` lança um erro comum se chamado antes da conexão ser estabelecida.

## 6. Construção da Aplicação HTTP

`buildApp()` cria uma instância Fastify com logging habilitado:

```typescript
Fastify({ logger: true })
```

Em seguida, registra:

1. o handler global de erros;
2. o handler global de rota não encontrada;
3. Swagger e Swagger UI;
4. `healthRoutes`;
5. `placesRoutes`.

### 6.1 Formato global de resposta

Todas as falhas conhecidas e desconhecidas são convertidas pelo handler global para um envelope consistente:

```json
{
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable message",
    "details": {}
  }
}
```

`details` só é incluído quando existe. Nem todos os erros possuem esse campo.

### 6.2 Ordem do tratamento de erros

O handler verifica os erros nesta ordem:

1. `AppError`;
2. `ZodError`;
3. erro de validação Fastify;
4. JSON malformado ou erro HTTP com status `400`;
5. `MongoServerError`;
6. fallback interno.

### 6.3 Rotas inexistentes

`setNotFoundHandler()` gera `404 NOT_FOUND` com o método e a URL informados.

Exemplo:

```json
{
  "error": {
    "code": "NOT_FOUND",
    "message": "Route GET /unknown-endpoint not found"
  }
}
```

## 7. Documentação OpenAPI

`src/docs/openapi.ts` registra o plugin OpenAPI com a versão `3.0.3`:

- título: `Rolês API — Phase 1`;
- versão: `1.0.0`;
- tag `Health`;
- tag `Places`;
- tag `Weather`.

O Swagger UI é servido em `/docs`. A especificação é normalmente disponível no formato gerado pelo plugin em `/docs/json`.

As definições HTTP de cada rota estão no próprio `places.route.ts`, incluindo parâmetros, body, query string, headers, responses e enums.

Não há documentação de autorização ou autenticação porque o projeto não implementa autenticação, autorização ou controle por usuário.

## 8. Contrato HTTP

### 8.1 Health

`GET /health`

Resposta de sucesso:

```json
{
  "status": "ok",
  "timestamp": "2026-11-23T17:00:00.000Z"
}
```

O endpoint não consulta o MongoDB explicitamente. Ele apenas confirma que o processo Fastify conseguiu responder.

### 8.2 Criar local

`POST /places`

Campos obrigatórios:

```json
{
  "name": "Serra do Periperi Park",
  "shortDescription": "Urban park with scenic viewpoints and trails",
  "category": "park",
  "environment": "urban",
  "lat": -14.8661,
  "lon": -40.8394
}
```

Validações do Zod:

- `name`: string aparada, mínimo 2, máximo 120;
- `shortDescription`: string aparada, mínimo 5, máximo 280;
- `category`: um dos enums definidos;
- `environment`: `nature` ou `urban`;
- `lat`: número finito de `-90` a `90`;
- `lon`: número finito de `-180` a `180`.

Status esperados:

- `201`: criado;
- `400`: body inválido;
- `409`: existe local próximo;
- `422`: combinação categoria/ambiente incompatível;
- `500`: erro interno ou de banco.

### 8.3 Listar locais

`GET /places`

Query parameters:

| Parameter | Tipo | Restrições | Padrão |
| --- | --- | --- | --- |
| `category` | enum | categorias válidas | ausente |
| `environment` | enum | `nature` ou `urban` | ausente |
| `limit` | inteiro | 1 a 100 | `20` |
| `offset` | inteiro | mínimo `0` | `0` |

Exemplo:

```text
GET /places?environment=nature&category=waterfall&limit=10&offset=0
```

A resposta contém:

```json
{
  "items": [],
  "total": 0,
  "limit": 10,
  "offset": 0
}
```

A listagem não possui busca textual. Ela ordena por `createdAt` descendente, aplica `offset` e `limit`, e conta documentos separadamente com `countDocuments`.

### 8.4 Obter local

`GET /places/:id`

O parâmetro `id` é validado apenas como string não vazia depois de `trim`. A especificação OpenAPI declara formato UUID, mas o runtime não usa `z.string().uuid()`. Portanto, a rota aceita qualquer string não vazia e tenta encontrar um registro com esse valor.

### 8.5 Atualizar local

`PATCH /places/:id`

Campos opcionais:

- `name`;
- `shortDescription`;
- `category`;
- `environment`;
- `lat`;
- `lon`.

Ao menos um campo deve ser enviado. Um objeto vazio retorna `400`.

Cabeçalho opcional:

```text
x-timezone: America/Sao_Paulo
```

Se o cabeçalho não existir, o sistema usa `America/Sao_Paulo`. Strings vazias ou fusos IANA inválidos são tratados como erro `400`.

### 8.6 Consultar clima

`GET /places/:id/weather`

O endpoint:

1. busca o local;
2. retorna `404` caso não exista;
3. procura cache válido no MongoDB;
4. chama Open-Meteo em caso de cache miss;
5. aplica TTL configurado;
6. salva ou atualiza o cache;
7. retorna o snapshot.

Resposta resumida:

```json
{
  "placeId": "uuid",
  "placeName": "Serra do Periperi Park",
  "lat": -14.8661,
  "lon": -40.8394,
  "cached": false,
  "fetchedAt": "2026-11-23T20:00:00.000Z",
  "expiresAt": "2026-11-23T21:00:00.000Z",
  "weather": {
    "temperatureC": 24.5,
    "apparentTemperatureC": 26.1,
    "relativeHumidityPercent": 72,
    "precipitationMm": 0,
    "windSpeedKmh": 9.4,
    "weatherCode": 2,
    "weatherDescription": "Partly cloudy"
  }
}
```

## 9. Regras de Domínio

RN-01 significa “cadastro e compatibilidade de domínio”.

RN-02 significa “consulta e paginação”.

RN-03 significa “duplicidade geoespacial”.

RN-04 significa “atualização parcial controlada”.

RN-05 significa “limite diário de atualização”.

RN-06 significa “consulta meteorológica”.

RN-07 significa “cache meteorológico”.

### 9.1 RN-01 - Campos e compatibilidade

No cadastro, todas as entradas são validadas antes da persistência.

Matriz de compatibilidade:

| Categoria | Ambientes aceitos |
| --- | --- |
| `trail` | `nature` |
| `waterfall` | `nature` |
| `peak` | `nature` |
| `camp_site` | `nature` |
| `viewpoint` | `nature`, `urban` |
| `beach` | `nature`, `urban` |
| `nature_reserve` | `nature`, `urban` |
| `lake` | `nature`, `urban` |
| `park` | `urban` |
| `botanical_garden` | `urban` |

Qualquer combinação não presente na tabela lança `UnprocessableEntityError`, com status `422`.

### 9.2 RN-02 - Listagem e consulta

`GET /places` pode filtrar por categoria e ambiente. A query não tem texto livre. O resultado inclui o total da query filtrada, limit e offset usados.

`GET /places/:id` busca pelo identificador público `id`.

### 9.3 RN-03 - Raio de duplicidade

Ao criar um local, o serviço chama `$nearSphere` no MongoDB com:

- geometria GeoJSON `Point`;
- longitude/latitude fornecidas;
- raio máximo `DUPLICATE_RADIUS_METERS`.

O padrão é `100` metros.

Se o MongoDB retornar qualquer documento dentro desse raio, `POST /places` gera `409 Conflict`.

Na atualização, o mesmo teste acontece quando `lat` ou `lon` muda, mas exclui o próprio `id` da busca. Assim, mover um local não provoca conflito consigo mesmo.

O raio não é calculado em JavaScript: ele é delegado ao MongoDB por meio da consulta geoespacial.

### 9.4 RN-04 - Atualização parcial

O schema exige pelo menos um campo de atualização. Os campos não enviados são mantidos no documento atual.

Para edição, o serviço:

1. busca o documento completo;
2. verifica existência;
3. verifica o limite diário;
4. resolve os valores finais para category/environment/coordinates;
5. revalida compatibilidade category/environment;
6. verifica duplicidade geoespacial se houver mudança de coordenadas;
7. persiste os valores finais e metadados de edição;
8. invalida o cache meteorológico se as coordenadas mudaram.

Uma edição que muda apenas o nome não revalida proximidade.

Uma edição que muda apenas a categoria reavalia a categoria contra o ambiente já persistido.

Uma edição que muda apenas o ambiente reavalia o novo ambiente contra a categoria já persistida.

### 9.5 RN-05 - Limite por dia civil

O local possui metadados internos:

- `lastEditedAt`;
- `lastEditedTimezone`.

Embora `lastEditedTimezone` seja persistido, a segunda tentativa usa o timezone enviado na requisição atual, não o timezone usado na edição anterior. Isso significa que o resultado pode variar conforme o header atual.

O cálculo usa `Intl.DateTimeFormat('en-CA', ...)` com o timezone informado e transforma as datas em `YYYY-MM-DD`.

Exemplos:

- manhã e noite no mesmo dia civil no timezone padrão continuam no mesmo dia;
- uma edição antes da meia-noite e outra depois da meia-noite podem ser aceitas;
- timezone ausente usa `America/Sao_Paulo`;
- timezone inválido gera `400`.

O limite é aplicado antes da validação final da compatibilidade e da proximidade.

### 9.6 RN-06 - Consulta Open-Meteo

O cliente constrói `OPEN_METEO_BASE_URL/forecast`.

Os parâmetros enviados são:

- `latitude`;
- `longitude`;
- `current`, contendo:
  - `temperature_2m`;
  - `relative_humidity_2m`;
  - `apparent_temperature`;
  - `precipitation`;
  - `weather_code`;
  - `wind_speed_10m`.

O timeout é implementado com `AbortController` e é fixado em 5 segundos.

Se houver rede indisponível, timeout, status HTTP não 2xx ou payload incompleto, o erro é convertido em `502 BAD_GATEWAY`.

O código não implementa retries, backoff, cache local em memória ou fallback de dados anteriores.

### 9.7 RN-07 - Cache TTL

A primeira consulta meteorológica:

1. gera `fetchedAt = now`;
2. calcula `expiresAt = fetchedAt + WEATHER_CACHE_TTL_SECONDS`;
3. faz upsert no MongoDB por `placeId`;
4. retorna `cached: false`.

A segunda consulta dentro do período:

1. executa a busca por `placeId` e `expiresAt > now`;
2. retorna `cached: true`;
3. não chama Open-Meteo.

O cache possui duas formas de expiração:

- filtro explícito `expiresAt > now`;
- índice TTL MongoDB em `expiresAt`.

Quando as coordenadas de um local mudam, o cache associado ao local é removido. Mudanças de nome, descrição, categoria ou ambiente não invalidam o cache.

## 10. Modelo de Dados MongoDB

### 10.1 Banco e coleções

O banco padrão é `roles`. Ele pode ser alterado pela variável `MONGODB_DB`.

A aplicação usa duas coleções:

- `places`;
- `weather_cache`.

Não há migrations ou schemas MongoDB do lado do servidor.

### 10.2 Documento `places`

Estrutura persistida:

```json
{
  "id": "2ad3fe1c-4a55-4ba8-a7bf-92f3d8ea8c16",
  "name": "Serra do Periperi Park",
  "shortDescription": "Urban park with scenic viewpoints and trails",
  "category": "park",
  "environment": "urban",
  "location": {
    "type": "Point",
    "coordinates": [-40.8394, -14.8661]
  },
  "createdAt": "2026-11-23T20:00:00.000Z",
  "updatedAt": "2026-11-23T20:00:00.000Z",
  "lastEditedAt": null,
  "lastEditedTimezone": null
}
```

Campos públicos da API:

- `id`;
- `name`;
- `shortDescription`;
- `category`;
- `environment`;
- `lat`;
- `lon`;
- `createdAt`;
- `updatedAt`.

Os metadados `lastEditedAt` e `lastEditedTimezone` não são expostos no response HTTP.

O identificador público é um UUID gerado por `crypto.randomUUID()`. Ele não é um `ObjectId` MongoDB.

### 10.3 GeoJSON

A API aceita coordenadas no formato humano `{ lat, lon }`.

MongoDB espera GeoJSON como `[lon, lat]`.

O utilitário `toGeoJsonPoint()` converte:

```text
{ lat: -14.8661, lon: -40.8394 }
        ->
{ type: "Point", coordinates: [-40.8394, -14.8661] }
```

A conversão inversa acontece em `fromGeoJsonPoint()`.

Esta diferenciação é crítica para evitar coordenadas invertidas em `$nearSphere` e nos documentos persistidos.

### 10.4 Índices de `places`

Índice único:

```javascript
{ id: 1 }
```

Índice geoespacial:

```javascript
{ location: "2dsphere" }
```

O índice único protege contra UUID duplicado. O índice `2dsphere` habilita `$nearSphere`.

### 10.5 Documento `weather_cache`

Estrutura persistida:

```json
{
  "placeId": "2ad3fe1c-4a55-4ba8-a7bf-92f3d8ea8c16",
  "lat": -14.8661,
  "lon": -40.8394,
  "weather": {
    "temperatureC": 24.5,
    "apparentTemperatureC": 26.1,
    "relativeHumidityPercent": 72,
    "precipitationMm": 0,
    "windSpeedKmh": 9.4,
    "weatherCode": 2,
    "weatherDescription": "Partly cloudy"
  },
  "fetchedAt": "2026-11-23T20:00:00.000Z",
  "expiresAt": "2026-11-23T21:00:00.000Z"
}
```

Os campos `lat` e `lon` são persistidos no cache, mas o response do cache usa latitude e longitude atuais do documento `places`.

### 10.6 Índices de `weather_cache`

Índice único:

```javascript
{ placeId: 1 }
```

Índice TTL:

```javascript
{ expiresAt: 1 }
```

com:

```javascript
expireAfterSeconds: 0
```

Isso garante no máximo um documento por `placeId` por meio de upsert e permite a remoção automática dos documentos expirados.

## 11. Repositórios

### 11.1 Places repository

`places.repository.ts` concentra conversão de documentos, busca geoespacial, inserção, filtros, paginação, busca por id e atualização.

Não há transações MongoDB. Cada operação é executada diretamente.

No cadastro existe esta sequência:

1. validação no schema;
2. compatibilidade no schema/service;
3. consulta geoespacial;
4. inserção.

Não há bloqueio concorrente entre a consulta de proximidade e a inserção. Duas requisições simultâneas podem passar pela consulta antes que o outro local seja persistido.

### 11.2 Weather cache repository

`weather-cache.repository.ts` concentra busca por place e expiração, upsert e deleção por place.

O upsert usa o filtro `{ placeId }` e `$set: entry`.

## 12. Camada de Integração

### 12.1 Open-Meteo

`src/clients/open-meteo.client.ts` é o único cliente ativo.

O cliente usa `URL` e `searchParams` para formar:

```text
https://api.open-meteo.com/v1/forecast
  ?latitude=-14.8661
  &longitude=-40.8394
  &current=temperature_2m,...,wind_speed_10m
```

O header enviado é `Accept: application/json`. Não há chave de API no código ou nas variáveis.

### 12.2 Tratamento WMO

O campo `weather_code` é convertido em descrição textual por um mapa interno.

Exemplos:

- `0`: `Clear sky`;
- `2`: `Partly cloudy`;
- `3`: `Overcast`;
- `61`: `Slight rain`;
- `95`: `Thunderstorm`.

Códigos não mapados retornam `Unknown weather condition`.

### 12.3 Payload externo

O cliente exige que os campos seguintes sejam numéricos:

- `temperature_2m`;
- `apparent_temperature`;
- `relative_humidity_2m`;
- `precipitation`;
- `wind_speed_10m`;
- `weather_code`.

Se o Open-Meteo retornar JSON válido sem um deles, o cliente lança `BadGatewayError`.

## 13. Hierarquia de Erros

`AppError` é a base:

- `statusCode`;
- `code`;
- `message`;
- `details`.

Classes derivadas:

| Classe | Status | Código |
| --- | --- | --- |
| `ValidationError` | 400 | `VALIDATION_ERROR` |
| `NotFoundError` | 404 | `NOT_FOUND` |
| `ConflictError` | 409 | `CONFLICT` |
| `UnprocessableEntityError` | 422 | `UNPROCESSABLE_ENTITY` |
| `BadGatewayError` | 502 | `BAD_GATEWAY` |

Erros do MongoDB são tratados separadamente:

- código `11000`: `409 CONFLICT`;
- demais `MongoServerError`: `500 INTERNAL_SERVER_ERROR`.

Erros Zod são convertidos em `400 VALIDATION_ERROR`. JSON inválido retorna `400 INVALID_JSON`. Qualquer erro não reconhecido retorna `500 INTERNAL_SERVER_ERROR`.

## 14. Testes

### 14.1 Configuração

`vitest.config.ts` define:

- ambiente Node;
- `globals: false`;
- `fileParallelism: false`;
- timeout de teste: 30 segundos;
- timeout de hooks: 30 segundos.

O projeto não usa ambiente JSDOM.

### 14.2 Testes unitários

`place-schema.test.ts` cobre:

- payload válido de local urbano;
- trim de strings;
- coordenadas fora dos limites;
- incompatibilidade category/environment;
- rejeição de PATCH vazio.

`timezone.test.ts` cobre:

- timezone padrão;
- timezone IANA inválido;
- mesmo dia civil;
- virada da meia-noite.

### 14.3 Testes de integração

`places.api.test.ts` executa o app sobre uma instância real MongoDB em memória.

Antes de tudo:

1. cria `MongoMemoryServer`;
2. define a URI temporária;
3. conecta o módulo Mongo;
4. conecta o app.

Antes de cada teste:

- limpa `places`;
- limpa `weather_cache`.

Depois:

- restaura mocks;
- fecha o app;
- fecha a conexão Mongo;
- para o servidor em memória.

### 14.4 Cenários cobertos

A suíte cobre:

- `GET /health`;
- criação válida;
- incompatibilidade category/environment;
- listagem filtrada;
- busca por id;
- retorno `404`;
- bloqueio por proximidade;
- criação além do raio;
- PATCH válido;
- PATCH vazio;
- segundo PATCH no mesmo dia;
- cache miss;
- cache hit;
- falha Open-Meteo;
- JSON malformado;
- rota desconhecida.

Os testes usam `app.inject()` em vez de abrir uma porta TCP real. As chamadas externas são simuladas por mock de `globalThis.fetch`.

### 14.5 Cobertura não presente

Os testes não cobrem:

- resposta HTTP não 2xx do Open-Meteo;
- payload externo incompleto;
- timeout real com `AbortController`;
- atualização de coordenadas;
- invalidação automática do weather cache após mudança de coordenadas;
- dois cadastros simultâneos;
- todas as combinações da matriz de categoria;
- todos os campos de update;
- limites exatos de `limit` e `offset`;
- falhas de conexão MongoDB no startup;
- concorrência real no MongoDB.

## 15. Fluxos Completos

### 15.1 Fluxo de cadastro

```text
Cliente
  |
  | POST /places
  v
Fastify
  |
  v
createPlaceSchema.parse()
  |
  +--> ZodError -> 400
  |
  v
assertCategoryEnvironmentCompatible()
  |
  +--> UnprocessableEntityError -> 422
  |
  v
findNearbyPlace()
  |
  +--> MongoDB $nearSphere
  |
  +--> resultado encontrado -> 409
  |
  v
insertPlace()
  |
  v
201 + PlaceResponse
```

### 15.2 Fluxo de edição

```text
PATCH /places/:id
  |
  v
validar id
validar body
validar x-timezone
  |
  v
buscar documento completo
  |
  +--> não existe -> 404
  |
  v
comparar lastEditedAt com hoje no timezone
  |
  +--> mesmo dia -> 409
  |
  v
mesclar body com documento atual
  |
  v
revalidar categoria + ambiente
  |
  +--> incompatível -> 422
  |
  v
se coordenada mudou:
  buscar $nearSphere excluindo o próprio id
  |
  +--> encontrado -> 409
  |
  v
persistir atualização
  |
  v
se coordenada mudou:
  remover weather_cache
  |
  v
200 + PlaceResponse
```

### 15.3 Fluxo de cache meteorológico

```text
GET /places/:id/weather
  |
  v
buscar local
  |
  +--> não existe -> 404
  |
  v
buscar weather_cache
placeId == id
expiresAt > agora
  |
  +--> encontrado -> cached true
  |
  +--> não encontrado
        |
        v
      chamar Open-Meteo
        |
        +--> falha -> 502
        |
        v
      criar fetchedAt/expiresAt
        |
        v
      upsert weather_cache
        |
        v
      cached false
```

## 16. Limites Arquiteturais e Dívidas Técnicas

Os seguintes comportamentos não devem ser presumidos a partir da estrutura do projeto:

- não há autenticação;
- não há autorização por usuário;
- não há controle de tenancy;
- não há auditoria completa;
- não há soft delete;
- não há versionamento de API;
- não há migrations;
- não há paginação por cursor;
- não há busca textual;
- não há rate limiting;
- não há CORS configurado;
- não há TLS configurado pela aplicação;
- não há métricas;
- não há tracing distribuído;
- não há health check profundo com ping MongoDB;
- não há readiness/liveness separado;
- não há retry ou backoff Open-Meteo;
- não há circuit breaker;
- não há lock distribuído;
- não há transação MongoDB;
- não há idempotency key;
- não há fila;
- não há configuração Docker;
- não há pipeline de CI visível no repositório;
- não há licença declarada no repositório.

Também não existe persistência de histórico de edição além de `lastEditedAt` e `lastEditedTimezone`.

## 17. Comportamentos Concorrentes e Consistência

A API não utiliza transações para garantir consistência global.

### 17.1 Duplicidade geoespacial

O cadastro verifica proximidade e depois insere. Duas requisições concorrentes podem ambas encontrar nenhum próximo antes de uma delas persistir, resultando em locais próximos simultâneos.

### 17.2 Limite diário

A atualização verifica `lastEditedAt` e depois atualiza o documento. Duas requisições concorrentes podem passar pela verificação antes que uma delas persistisse `lastEditedAt`, permitindo mais de uma edição no mesmo dia civil.

Uma garantia absoluta exigiria uma operação condicional ou transação MongoDB que compare e atualize o campo em uma única operação.

### 17.3 Cache meteorológico

O cache usa upsert por `placeId`. Duas requisições concorrentes em cache miss podem consultar Open-Meteo e gravar o mesmo cache. Não há cache stampede protection.

## 18. Execução Local

Passos mínimos baseados nos scripts reais:

```bash
npm install
cp .env.example .env
```

No Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

Edite `.env` e configure:

```env
MONGODB_URI=mongodb://localhost:27017
MONGODB_DB=roles
```

Inicie em desenvolvimento:

```bash
npm run dev
```

Compile e execute:

```bash
npm run build
npm start
```

Verifique tipos:

```bash
npm run typecheck
```

Execute testes:

```bash
npm test
```

## 19. Resumo da Arquitetura

O projeto implementa uma API REST pequena a média com separação clara em seis responsabilidades principais:

1. HTTP em Fastify;
2. validação Zod;
3. regras de negócio em services;
4. persistência MongoDB em repositories;
5. integração Open-Meteo em client;
6. testes unitários e de integração com Vitest.

O estado de curto prazo fica em MongoDB; não há estado de sessão em memória. O cache meteorológico é persistente e usa TTL do MongoDB. Os registros de locais usam UUID público e GeoJSON Point. A edição é limitada por dia civil de acordo com o timezone fornecido pelo cliente.

A arquitetura é adequada para um serviço modular de Phase 1, mas ainda não inclui garantias avançadas de concorrência, observabilidade, segurança, deployment ou alta disponibilidade.






# Complete Architecture - Rolês API, Phase 1

This document describes the architecture actually implemented in this repository. It covers the source code, boundaries between modules, execution flows, data model, business rules, error handling, external integration, tests, and behaviors that do not yet exist or are not currently connected.

## 1. Overview

Rolês API is an HTTP REST service for registering and retrieving places of interest, applying geospatial rules, and providing current weather data through the Open-Meteo API.

The project uses a layered architecture:

```text
HTTP Request
    |
    v
Fastify Route
    |
    v
Zod / Fastify Schema
    |
    v
Service
    |
    +--> MongoDB Repository
    |
    +--> Open-Meteo Client
    |
    v
HTTP Response
```

The main responsibilities are divided as follows:

1. **Routes** receive HTTP requests, perform validation available through Fastify/Zod, and call services.
2. **Schemas** define accepted payload formats for creating and updating places and domain compatibility rules.
3. **Services** implement business rules and coordinate repositories and integrations.
4. **Repositories** translate domain operations into MongoDB operations.
5. **Clients** encapsulate HTTP calls to external systems.
6. **Utils** provide auxiliary operations for GeoJSON and time zones.
7. **Error classes** represent known application-domain failures.
8. **App** centralizes OpenAPI documentation, route registration, and global handlers.

There is no dependency-injection framework, ORM, separate controller layer, or asynchronous event system. The coupling is direct, but organized by responsibility.

## 2. Technology Stack

| Component | Technology | Use in the project |
| --- | --- | --- |
| Runtime | Node.js | Runs the API and tests |
| Language | TypeScript 5.7 | Compiles with strict type checking |
| Modules | ESM / NodeNext | Relative imports use `.js` suffixes that resolve to `.ts` source files |
| HTTP | Fastify 5 | Server, routing, schemas, and error handling |
| Validation | Zod 3 | Body, query, parameter, and domain validation |
| Database | Official MongoDB 6 driver | Persistence, geospatial queries, and cache |
| External weather provider | Open-Meteo | Current weather data |
| API documentation | `@fastify/swagger` and `@fastify/swagger-ui` | OpenAPI 3.0.3 at `/docs` |
| Development | `tsx` | TypeScript watch mode |
| Testing | Vitest 5 | Unit and integration tests |
| Isolated testing | `mongodb-memory-server` | Temporary MongoDB instance |

The project does not declare Docker Compose, an ORM, Redis, or another distributed cache.

## 3. Repository Structure

```text
.
├── docs/
│   ├── architecture.md
│   └── business-rules.md
├── src/
│   ├── app.ts
│   ├── server.ts
│   ├── clients/
│   ├── config/
│   ├── docs/
│   ├── errors/
│   ├── repositories/
│   ├── routes/
│   ├── schemas/
│   ├── services/
│   └── utils/
├── tests/
│   ├── integration/
│   └── unit/
├── .env
├── .env.example
├── package.json
├── package-lock.json
├── tsconfig.json
└── vitest.config.ts
```

### 3.1 Active directories

The following files participate in the application's actual execution flow:

- `src/server.ts`: process entry point.
- `src/app.ts`: Fastify instance construction.
- `src/config/env.ts`: environment loading and validation.
- `src/docs/openapi.ts`: Swagger registration.
- `src/routes/health.route.ts`: health endpoint.
- `src/routes/places.route.ts`: place and weather endpoints.
- `src/schemas/place.schema.ts`: place validation and compatibility rules.
- `src/services/places.service.ts`: creation, retrieval, listing, and update rules.
- `src/services/weather.service.ts`: weather cache and lookup orchestration.
- `src/repositories/mongo-client.ts`: connection, database selection, and indexes.
- `src/repositories/places.repository.ts`: place CRUD and geodata operations.
- `src/repositories/weather-cache.repository.ts`: weather cache operations.
- `src/clients/open-meteo.client.ts`: Open-Meteo HTTP integration.
- `src/utils/geo.ts`: conversion between latitude/longitude and GeoJSON.
- `src/utils/timezone.ts`: IANA time zone and civil-day resolution.
- `src/errors/app-error.ts`: application error hierarchy.



## 4. Runtime Configuration

### 4.1 TypeScript compilation

`tsconfig.json` defines:

- JavaScript target: `ES2022`;
- module format: `NodeNext`;
- module resolution: `NodeNext`;
- source directory: `src`;
- output directory: `dist`;
- strict type checking enabled;
- `tests` excluded from compilation;
- `dist` excluded from source discovery.

`module: NodeNext` requires ESM-compatible relative imports. Imports use paths such as `./app.js`, even though the corresponding source file ends in `.ts`.

### 4.2 npm scripts

| Script | Command | Behavior |
| --- | --- | --- |
| `dev` | `tsx watch src/server.ts` | Runs the server in watch mode |
| `build` | `tsc` | Generates JavaScript in `dist/` |
| `start` | `node dist/server.js` | Runs the compiled build |
| `typecheck` | `tsc --noEmit` | Checks types without generating files |
| `test` | `vitest run` | Runs the test suite once |
| `test:watch` | `vitest` | Runs Vitest in watch mode |

The compiled server must not be started before `npm run build`, because `dist/server.js` is generated only by the TypeScript compiler.

### 4.3 Environment variables

`src/config/env.ts` loads `.env` with `dotenv/config` and validates the environment with Zod.

| Variable | Type | Required | Default | Use |
| --- | --- | --- | --- | --- |
| `PORT` | Positive integer | No | `3000` | HTTP port |
| `MONGODB_URI` | Non-empty string | Yes | — | MongoDB connection URI |
| `MONGODB_DB` | Non-empty string | No | `roles` | MongoDB database name |
| `OPEN_METEO_BASE_URL` | Valid URL | No | `https://api.open-meteo.com/v1` | Weather API base URL |
| `WEATHER_CACHE_TTL_SECONDS` | Positive integer | No | `3600` | Weather cache lifetime in seconds |
| `DUPLICATE_RADIUS_METERS` | Positive number | No | `100` | Geospatial duplicate radius |

Example:

```env
PORT=3000
MONGODB_URI=mongodb://localhost:27017
MONGODB_DB=roles
OPEN_METEO_BASE_URL=https://api.open-meteo.com/v1
WEATHER_CACHE_TTL_SECONDS=3600
DUPLICATE_RADIUS_METERS=100
```

Zod coerces `PORT`, `WEATHER_CACHE_TTL_SECONDS`, and `DUPLICATE_RADIUS_METERS` from strings to numbers. Values for integer fields must represent whole numbers.

If `MONGODB_URI` is missing or another value is invalid, the module reports the field errors and calls `process.exit(1)`. The application does not start with partially invalid configuration.

The integration test sets `MONGODB_DB_NAME`, but the application reads `MONGODB_DB`. `MONGODB_DB_NAME` is not a supported application variable.

## 5. Application Startup

The process begins in `src/server.ts`.

```text
node dist/server.js
    |
    v
src/server.ts
    |
    +--> config/env.ts
    |
    +--> connectToDatabase()
    |
    v
ensureIndexes()
    |
    v
buildApp()
    |
    v
app.listen()
```

The detailed flow is:

1. `src/config/env.ts` validates environment variables.
2. `connectToDatabase()` creates a `MongoClient`.
3. `MongoClient.connect()` establishes the connection.
4. `client.db(env.MONGODB_DB)` selects the database.
5. `ensureIndexes()` creates required indexes.
6. `buildApp()` creates Fastify and registers Swagger and routes.
7. `app.listen()` binds the server to `0.0.0.0` on the configured port.
8. `SIGINT` and `SIGTERM` handlers close Fastify and MongoDB before the process exits.

If connection or startup fails, `server.ts` prints `Failed to start server` and calls `process.exit(1)`. The server does not start in degraded mode without MongoDB.

The code does not implement automatic MongoDB reconnection, retries, a circuit breaker, or phased graceful startup.

### 5.1 Database singleton

`mongo-client.ts` maintains private module-level references:

- `client`: current `MongoClient`;
- `database`: current `Db`.

`connectToDatabase()` returns the existing database when already initialized. Otherwise, it connects and calls `ensureIndexes()`.

`closeDatabase()` closes the client and clears both references. This allows the connection to be reopened in a later test or process cycle.

`getDatabase()` throws if it is called before the connection is initialized.

## 6. HTTP Application Construction

`buildApp()` creates a Fastify instance with logging enabled:

```typescript
Fastify({ logger: true })
```

It then registers:

1. the global error handler;
2. the global route-not-found handler;
3. Swagger and Swagger UI;
4. `healthRoutes`;
5. `placesRoutes`.

### 6.1 Global response format

Known and unknown failures are converted by the global handler into a consistent envelope:

```json
{
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable message",
    "details": {}
  }
}
```

`details` is included only when it exists. Not every error contains this field.

### 6.2 Error handling order

The handler checks errors in this order:

1. `AppError`;
2. `ZodError`;
3. Fastify validation error;
4. malformed JSON or any error with HTTP status `400`;
5. `MongoServerError`;
6. generic internal fallback.

### 6.3 Unknown routes

`setNotFoundHandler()` generates `404 NOT_FOUND` and includes the request method and URL.

```json
{
  "error": {
    "code": "NOT_FOUND",
    "message": "Route GET /unknown-endpoint not found"
  }
}
```

## 7. OpenAPI Documentation

`src/docs/openapi.ts` registers the OpenAPI plugin with version `3.0.3`:

- title: `Rolês API — Phase 1`;
- version: `1.0.0`;
- `Health` tag;
- `Places` tag;
- `Weather` tag.

Swagger UI is served at `/docs`. The generated specification is available through `/docs/json`.

HTTP definitions for routes are embedded in `places.route.ts`, including parameters, bodies, query strings, headers, responses, and enums.

No authentication or authorization documentation exists because the application does not implement them.

## 8. HTTP Contract

### 8.1 Health

`GET /health`

Success response:

```json
{
  "status": "ok",
  "timestamp": "2026-11-23T17:00:00.000Z"
}
```

The endpoint does not explicitly query MongoDB. It only confirms that the Fastify process can answer. MongoDB is expected to have connected during startup, but `/health` does not issue a database ping.

### 8.2 Create a place

`POST /places`

Required fields:

```json
{
  "name": "Serra do Periperi Park",
  "shortDescription": "Urban park with scenic viewpoints and trails",
  "category": "park",
  "environment": "urban",
  "lat": -14.8661,
  "lon": -40.8394
}
```

Zod validation:

- `name`: trimmed string, 2 to 120 characters;
- `shortDescription`: trimmed string, 5 to 280 characters;
- `category`: one of the defined category enums;
- `environment`: `nature` or `urban`;
- `lat`: finite number from `-90` through `90`;
- `lon`: finite number from `-180` through `180`.

Expected statuses:

- `201`: created;
- `400`: invalid body;
- `409`: nearby place exists;
- `422`: incompatible category/environment pair;
- `500`: internal or database error.

### 8.3 List places

`GET /places`

Query parameters:

| Parameter | Type | Restrictions | Default |
| --- | --- | --- | --- |
| `category` | enum | Valid category | absent |
| `environment` | enum | `nature` or `urban` | absent |
| `limit` | integer | `1` through `100` | `20` |
| `offset` | integer | Minimum `0` | `0` |

Example:

```text
GET /places?environment=nature&category=waterfall&limit=10&offset=0
```

Response:

```json
{
  "items": [],
  "total": 0,
  "limit": 10,
  "offset": 0
}
```

The list endpoint does not implement text search. It orders by `createdAt` descending, applies `offset` and `limit`, and executes `countDocuments` for the filtered total.

### 8.4 Retrieve a place

`GET /places/:id`

The `id` parameter is only validated as a trimmed, non-empty string. The OpenAPI schema declares UUID format, but runtime validation does not use `z.string().uuid()`. Any non-empty string is therefore accepted and used to query MongoDB.

### 8.5 Update a place

`PATCH /places/:id`

Optional fields:

- `name`;
- `shortDescription`;
- `category`;
- `environment`;
- `lat`;
- `lon`.

At least one field must be sent. An empty object returns `400`.

Optional header:

```text
x-timezone: America/Sao_Paulo
```

If omitted, the server uses `America/Sao_Paulo`. Empty or invalid IANA time zones produce `400`.

### 8.6 Retrieve weather

`GET /places/:id/weather`

The endpoint:

1. searches for the place;
2. returns `404` if it does not exist;
3. searches for a valid MongoDB cache entry;
4. calls Open-Meteo on a cache miss;
5. applies the configured TTL;
6. saves or updates the cache;
7. returns the snapshot.

Example response:

```json
{
  "placeId": "uuid",
  "placeName": "Serra do Periperi Park",
  "lat": -14.8661,
  "lon": -40.8394,
  "cached": false,
  "fetchedAt": "2026-11-23T20:00:00.000Z",
  "expiresAt": "2026-11-23T21:00:00.000Z",
  "weather": {
    "temperatureC": 24.5,
    "apparentTemperatureC": 26.1,
    "relativeHumidityPercent": 72,
    "precipitationMm": 0,
    "windSpeedKmh": 9.4,
    "weatherCode": 2,
    "weatherDescription": "Partly cloudy"
  }
}
```

## 9. Business Rules

- RN-01: registration and domain compatibility;
- RN-02: retrieval and pagination;
- RN-03: geospatial duplicate prevention;
- RN-04: controlled partial updates;
- RN-05: daily update limit;
- RN-06: current weather lookup;
- RN-07: weather cache TTL.

### 9.1 RN-01: fields and compatibility

All inputs are validated before persistence.

Compatibility matrix:

| Category | Accepted environments |
| --- | --- |
| `trail` | `nature` |
| `waterfall` | `nature` |
| `peak` | `nature` |
| `camp_site` | `nature` |
| `viewpoint` | `nature`, `urban` |
| `beach` | `nature`, `urban` |
| `nature_reserve` | `nature`, `urban` |
| `lake` | `nature`, `urban` |
| `park` | `urban` |
| `botanical_garden` | `urban` |

Every pair absent from this table produces `422 UNPROCESSABLE_ENTITY`.

### 9.2 RN-02: listing and retrieval

`GET /places` filters by category and environment. The API does not support free-text search. The response includes filtered `total`, requested `limit`, and requested `offset`.

`GET /places/:id` searches by the public `id` field.

### 9.3 RN-03: duplicate radius

During creation, the service uses MongoDB `$nearSphere` with:

- a GeoJSON `Point`;
- the submitted longitude and latitude;
- a maximum distance of `DUPLICATE_RADIUS_METERS`.

The default radius is `100` meters.

If MongoDB returns a document inside that radius, `POST /places` produces `409 Conflict`.

During update, the same check runs if `lat` or `lon` changes, but it excludes the current place's `id`. This prevents a place from conflicting with itself.

The radius is calculated by MongoDB rather than JavaScript.

### 9.4 RN-04: partial updates

The update schema requires at least one field. Fields omitted from the request retain their existing values.

For an update, the service:

1. retrieves the complete document;
2. verifies existence;
3. verifies the daily edit limit;
4. resolves final category, environment, and coordinates;
5. revalidates category/environment compatibility;
6. checks geospatial duplicates if coordinates changed;
7. persists final values and edit metadata;
8. removes the weather cache if coordinates changed.

A name-only update does not rerun the geospatial check.

A category-only update rechecks the category against the existing environment.

An environment-only update rechecks the environment against the existing category.

### 9.5 RN-05: civil-day edit limit

Each place stores internal metadata:

- `lastEditedAt`;
- `lastEditedTimezone`.

Although `lastEditedTimezone` is persisted, the next attempt uses the time zone supplied in the current request, not the time zone used previously. The result can therefore differ according to the header on the current request.

The code uses `Intl.DateTimeFormat('en-CA', ...)` with the selected IANA time zone and formats timestamps as `YYYY-MM-DD`.

Consequences:

- morning and evening in the same civil day remain the same day;
- edits before and after local midnight can be accepted on separate days;
- no header uses `America/Sao_Paulo`;
- an invalid time zone produces `400`.

The edit limit is applied before category/environment compatibility and duplicate-coordinate validation.

### 9.6 RN-06: Open-Meteo lookup

The client constructs `OPEN_METEO_BASE_URL/forecast`.

Query parameters are:

- `latitude`;
- `longitude`;
- `current`, containing:
  - `temperature_2m`;
  - `relative_humidity_2m`;
  - `apparent_temperature`;
  - `precipitation`;
  - `weather_code`;
  - `wind_speed_10m`.

The timeout is implemented with `AbortController` and fixed at 5 seconds.

Network errors, timeouts, non-2xx HTTP responses, or incomplete payloads become `502 BAD_GATEWAY`.

The implementation does not provide retries, exponential backoff, in-memory cache, or stale-data fallback.

### 9.7 RN-07: weather cache TTL

On the first weather lookup:

1. `fetchedAt` is set to the current time;
2. `expiresAt` is set to `fetchedAt + WEATHER_CACHE_TTL_SECONDS`;
3. MongoDB receives an upsert by `placeId`;
4. the response returns `cached: false`.

On a lookup inside the TTL window:

1. MongoDB searches by `placeId` and `expiresAt > now`;
2. the response returns `cached: true`;
3. Open-Meteo is not called.

The cache has two expiration mechanisms:

- explicit query filtering with `expiresAt > now`;
- MongoDB TTL index on `expiresAt`.

When a place's coordinates change, its weather cache is removed. Changes to name, description, category, or environment do not invalidate the cache.

## 10. MongoDB Data Model

### 10.1 Database and collections

The default database is `roles`. It can be changed through `MONGODB_DB`.

The application uses:

- `places`;
- `weather_cache`.

There are no MongoDB migrations or server-side JSON schemas.

### 10.2 `places` document

Persisted structure:

```json
{
  "id": "2ad3fe1c-4a55-4ba8-a7bf-92f3d8ea8c16",
  "name": "Serra do Periperi Park",
  "shortDescription": "Urban park with scenic viewpoints and trails",
  "category": "park",
  "environment": "urban",
  "location": {
    "type": "Point",
    "coordinates": [-40.8394, -14.8661]
  },
  "createdAt": "2026-11-23T20:00:00.000Z",
  "updatedAt": "2026-11-23T20:00:00.000Z",
  "lastEditedAt": null,
  "lastEditedTimezone": null
}
```

Public API fields:

- `id`;
- `name`;
- `shortDescription`;
- `category`;
- `environment`;
- `lat`;
- `lon`;
- `createdAt`;
- `updatedAt`.

`lastEditedAt` and `lastEditedTimezone` are internal and are not returned to API consumers.

The public identifier is a UUID generated with `crypto.randomUUID()`. It is not a MongoDB `ObjectId`.

### 10.3 GeoJSON representation

The API accepts coordinates as `{ lat, lon }`.

MongoDB stores GeoJSON points as `[lon, lat]`.

`toGeoJsonPoint()` converts:

```text
{ lat: -14.8661, lon: -40.8394 }
        ->
{ type: "Point", coordinates: [-40.8394, -14.8661] }
```

`fromGeoJsonPoint()` performs the inverse conversion.

This distinction is critical because reversed longitude and latitude values change geospatial behavior.

### 10.4 `places` indexes

Unique index:

```javascript
{ id: 1 }
```

Geospatial index:

```javascript
{ location: "2dsphere" }
```

The unique index protects against duplicate UUIDs. The `2dsphere` index enables `$nearSphere`.

### 10.5 `weather_cache` document

Persisted structure:

```json
{
  "placeId": "2ad3fe1c-4a55-4ba8-a7bf-92f3d8ea8c16",
  "lat": -14.8661,
  "lon": -40.8394,
  "weather": {
    "temperatureC": 24.5,
    "apparentTemperatureC": 26.1,
    "relativeHumidityPercent": 72,
    "precipitationMm": 0,
    "windSpeedKmh": 9.4,
    "weatherCode": 2,
    "weatherDescription": "Partly cloudy"
  },
  "fetchedAt": "2026-11-23T20:00:00.000Z",
  "expiresAt": "2026-11-23T21:00:00.000Z"
}
```

`lat` and `lon` are persisted in the cache, but cache responses use the current values from the `places` document.

### 10.6 `weather_cache` indexes

Unique index:

```javascript
{ placeId: 1 }
```

TTL index:

```javascript
{ expiresAt: 1 }
```

with:

```javascript
expireAfterSeconds: 0
```

The unique index/upsert guarantees at most one cache document per place, while the TTL index allows MongoDB to remove expired documents.

## 11. Repositories

### 11.1 Places repository

`places.repository.ts` contains:

- document-to-response conversion;
- geospatial lookup;
- insertion;
- filters;
- pagination;
- lookup by ID;
- updates.

There are no MongoDB transactions. Each operation executes independently.

The creation sequence is:

1. request schema validation;
2. category/environment compatibility check;
3. geospatial duplicate query;
4. document insertion.

There is no distributed lock between the duplicate query and insertion. Two concurrent requests can both find no nearby place before either one persists.

### 11.2 Weather cache repository

`weather-cache.repository.ts` contains:

- lookup by place and expiration;
- upsert;
- deletion by place.

The upsert filters on `{ placeId }` and applies `$set: entry`.

## 12. External Integration

### 12.1 Open-Meteo

`src/clients/open-meteo.client.ts` is the only active external weather client.

It uses `URL` and `searchParams` to form:

```text
https://api.open-meteo.com/v1/forecast
  ?latitude=-14.8661
  &longitude=-40.8394
  &current=temperature_2m,...,wind_speed_10m
```

The request header is `Accept: application/json`. No API key is required or configured.

### 12.2 WMO weather-code mapping

The `weather_code` field is converted to a textual description through an internal map:

- `0`: `Clear sky`;
- `2`: `Partly cloudy`;
- `3`: `Overcast`;
- `61`: `Slight rain`;
- `95`: `Thunderstorm`.

Unmapped codes return `Unknown weather condition`.

### 12.3 External payload

The client requires these fields to be numeric:

- `temperature_2m`;
- `apparent_temperature`;
- `relative_humidity_2m`;
- `precipitation`;
- `wind_speed_10m`;
- `weather_code`.

Missing or malformed values produce `BadGatewayError`.

## 13. Error Hierarchy

`AppError` is the base class and contains:

- `statusCode`;
- `code`;
- `message`;
- `details`.

Derived classes:

| Class | Status | Code |
| --- | --- | --- |
| `ValidationError` | 400 | `VALIDATION_ERROR` |
| `NotFoundError` | 404 | `NOT_FOUND` |
| `ConflictError` | 409 | `CONFLICT` |
| `UnprocessableEntityError` | 422 | `UNPROCESSABLE_ENTITY` |
| `BadGatewayError` | 502 | `BAD_GATEWAY` |

MongoDB errors are handled separately:

- code `11000`: `409 CONFLICT`;
- all other `MongoServerError`: `500 INTERNAL_SERVER_ERROR`.

Zod errors become `400 VALIDATION_ERROR`. Invalid JSON becomes `400 INVALID_JSON`. Unrecognized errors become `500 INTERNAL_SERVER_ERROR`.

## 14. Tests

### 14.1 Vitest configuration

`vitest.config.ts` defines:

- Node environment;
- `globals: false`;
- `fileParallelism: false`;
- test timeout: 30 seconds;
- hook timeout: 30 seconds.

There is no JSDOM environment because the project has no frontend.

### 14.2 Unit tests

`place-schema.test.ts` covers:

- valid urban park payload;
- string trimming;
- out-of-range coordinates;
- incompatible category/environment pairs;
- empty PATCH payload rejection.

`timezone.test.ts` covers:

- default time zone;
- invalid IANA time zone;
- same civil day;
- midnight transition.

### 14.3 Integration tests

`places.api.test.ts` runs the application against a real in-memory MongoDB instance.

Before the suite:

1. it creates `MongoMemoryServer`;
2. it defines the temporary URI;
3. it connects the Mongo module;
4. it builds and connects the app.

Before each test:

- clears `places`;
- clears `weather_cache`.

After the suite:

- restores mocks;
- closes the app;
- closes the Mongo connection;
- stops the in-memory server.

### 14.4 Covered scenarios

The suite covers:

- `GET /health`;
- valid creation;
- incompatible category/environment;
- filtered listing;
- lookup by ID;
- `404`;
- geospatial duplicate rejection;
- creation outside the radius;
- valid PATCH;
- empty PATCH;
- second PATCH in the same civil day;
- weather cache miss;
- weather cache hit;
- Open-Meteo failure;
- malformed JSON;
- unknown route.

Tests use `app.inject()` instead of opening a real TCP port. External calls are simulated by mocking `globalThis.fetch`.

### 14.5 Missing coverage

The tests do not cover:

- non-2xx Open-Meteo responses;
- incomplete external payloads;
- real `AbortController` timeout behavior;
- coordinate updates;
- cache invalidation after coordinate updates;
- concurrent registrations;
- every category matrix combination;
- every update field;
- exact `limit` and `offset` boundaries;
- MongoDB startup connection failure;
- real MongoDB concurrency.

## 15. Complete Workflows

### 15.1 Place creation

```text
Client
  |
  | POST /places
  v
Fastify
  |
  v
createPlaceSchema.parse()
  |
  +--> ZodError -> 400
  |
  v
assertCategoryEnvironmentCompatible()
  |
  +--> UnprocessableEntityError -> 422
  |
  v
findNearbyPlace()
  |
  +--> MongoDB $nearSphere
  |
  +--> result found -> 409
  |
  v
insertPlace()
  |
  v
201 + PlaceResponse
```

### 15.2 Place update

```text
PATCH /places/:id
  |
  v
Validate ID
Validate body
Validate x-timezone
  |
  v
Retrieve complete document
  |
  +--> not found -> 404
  |
  v
Compare lastEditedAt with today in the selected time zone
  |
  +--> same day -> 409
  |
  v
Merge request body with existing document
  |
  v
Revalidate category and environment
  |
  +--> incompatible -> 422
  |
  v
If coordinates changed:
  Run $nearSphere excluding the current ID
  |
  +--> place found -> 409
  |
  v
Persist update
  |
  v
If coordinates changed:
  Remove weather_cache
  |
  v
200 + PlaceResponse
```

### 15.3 Weather cache lookup

```text
GET /places/:id/weather
  |
  v
Find place
  |
  +--> not found -> 404
  |
  v
Find weather_cache
placeId == id
expiresAt > now
  |
  +--> found -> cached true
  |
  +--> not found
        |
        v
      Call Open-Meteo
        |
        +--> failure -> 502
        |
        v
      Create fetchedAt/expiresAt
        |
        v
      Upsert weather_cache
        |
        v
      cached false
```

## 16. Architectural Limits and Technical Debt

The repository does not implement or configure:

- authentication;
- user authorization;
- tenancy;
- complete audit history;
- soft delete;
- API versioning;
- migrations;
- cursor pagination;
- text search;
- rate limiting;
- CORS;
- TLS;
- metrics;
- distributed tracing;
- deep MongoDB health checks;
- separate readiness/liveness endpoints;
- Open-Meteo retries or backoff;
- circuit breakers;
- distributed locks;
- MongoDB transactions;
- idempotency keys;
- queues;
- Docker configuration;
- visible CI pipelines;
- a declared license.

The application also does not persist full edit history beyond `lastEditedAt` and `lastEditedTimezone`.

## 17. Concurrency and Consistency

The API does not use transactions to guarantee global consistency.

### 17.1 Geospatial duplicate detection

Creation checks proximity and then inserts. Two concurrent requests can both find no nearby place before either persists, resulting in two nearby places.

### 17.2 Daily edit limit

Update checks `lastEditedAt` and then updates the document. Two concurrent requests can pass the check before either persists `lastEditedAt`, allowing more than one edit on the same civil day.

Strict guarantees would require a conditional operation or MongoDB transaction that checks and updates the field atomically.

### 17.3 Weather cache

The cache uses an upsert by `placeId`. Two concurrent cache-miss requests can call Open-Meteo and write the same cache record. There is no cache stampede protection.

## 18. Local Execution

Install and configure:

```bash
npm install
cp .env.example .env
```

On Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

Configure:

```env
MONGODB_URI=mongodb://localhost:27017
MONGODB_DB=roles
```

Development mode:

```bash
npm run dev
```

Compile and run:

```bash
npm run build
npm start
```

Type check:

```bash
npm run typecheck
```

Run tests:

```bash
npm test
```

## 19. Architecture Summary

The project implements a small to medium REST API with six clear responsibilities:

1. HTTP handling with Fastify;
2. Zod validation;
3. business rules in services;
4. MongoDB persistence in repositories;
5. Open-Meteo integration in a client;
6. unit and integration testing with Vitest.

Long-term state is stored in MongoDB; there is no in-memory session state. The weather cache is persistent and uses MongoDB TTL. Place records use public UUID identifiers and GeoJSON points. Updates are limited by civil day according to the time zone provided by the client.

The architecture is suitable for a modular Phase 1 service, but it does not yet include advanced guarantees for concurrency, observability, security, deployment, or high availability.
