# Regras de Negócio

## 1. Finalidade deste documento

Este documento especifica as regras de negócio efetivamente implementadas na Rolês API — Phase 1. Ele descreve os contratos de entrada e saída, os limites de domínio, os fluxos de validação, os status HTTP, os efeitos colaterais e as exceções conhecidas.

As regras são numeradas como RN-01 a RN-07 e correspondem às nomenclaturas usadas no código e nos testes.

Este documento deve prevalecer sobre suposições externas. Quando uma expectativa não estiver implementada no código, ela não será descrita como uma funcionalidade existente.

---

## 2. Visão geral das regras

| Regra | Nome | Endpoint principal | Resultado |
| --- | --- | --- | --- |
| RN-01 | Cadastro e compatibilidade de domínio | `POST /places` | Cria local válido ou retorna `422` |
| RN-02 | Consulta e paginação | `GET /places`, `GET /places/:id` | Lista ou consulta locais |
| RN-03 | Duplicidade geoespacial | `POST /places`, `PATCH /places/:id` | Impede locais muito próximos |
| RN-04 | Atualização parcial controlada | `PATCH /places/:id` | Atualiza campos permitidos |
| RN-05 | Limite diário de edição | `PATCH /places/:id` | Permite uma atualização por dia civil |
| RN-06 | Consulta meteorológica | `GET /places/:id/weather` | Consulta clima atual no Open-Meteo |
| RN-07 | Cache meteorológico com TTL | `GET /places/:id/weather` | Retorna ou atualiza cache no MongoDB |

---

## 3. Entidade Place

### 3.1 Campos públicos

Um local possui os seguintes campos públicos:

| Campo | Tipo | Obrigatório no cadastro | Restrições |
| --- | --- | --- | --- |
| `id` | string UUID | Gerado pelo sistema | Gerado com `crypto.randomUUID()` |
| `name` | string | Sim | Após trim: 2 a 120 caracteres |
| `shortDescription` | string | Sim | Após trim: 5 a 280 caracteres |
| `category` | enum | Sim | Uma das categorias válidas |
| `environment` | enum | Sim | `nature` ou `urban` |
| `lat` | número | Sim | `-90` a `90` |
| `lon` | número | Sim | `-180` a `180` |
| `createdAt` | string ISO 8601 | Gerado pelo sistema | Timestamp da criação |
| `updatedAt` | string ISO 8601 | Gerado pelo sistema | Timestamp da última alteração |

Campos internos não expostos pela API:

| Campo interno | Tipo | Uso |
| --- | --- | --- |
| `location` | GeoJSON Point | Armazena coordenadas no MongoDB |
| `lastEditedAt` | Date ou `null` | Controla RN-05 |
| `lastEditedTimezone` | string ou `null` | Armazena o timezone usado na última edição |

### 3.2 Exemplo de local persistido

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

### 3.3 Exemplo de resposta pública

```json
{
  "id": "2ad3fe1c-4a55-4ba8-a7bf-92f3d8ea8c16",
  "name": "Serra do Periperi Park",
  "shortDescription": "Urban park with scenic viewpoints and trails",
  "category": "park",
  "environment": "urban",
  "lat": -14.8661,
  "lon": -40.8394,
  "createdAt": "2026-11-23T20:00:00.000Z",
  "updatedAt": "2026-11-23T20:00:00.000Z"
}
```

---

## 4. RN-01 — Cadastro e compatibilidade de domínio

### 4.1 Objetivo

RN-01 determina que um novo local só pode ser criado quando:

1. todos os campos obrigatórios forem fornecidos;
2. os tipos e intervalos forem válidos;
3. a categoria pertencer ao enum permitido;
4. o ambiente pertencer ao enum permitido;
5. a categoria for compatível com o ambiente.

Esta validação acontece em `src/schemas/place.schema.ts` e em `assertCategoryEnvironmentCompatible()`.

### 4.2 Enums válidos

Ambientes:

- `nature`
- `urban`

Categorias:

- `trail`
- `waterfall`
- `peak`
- `camp_site`
- `viewpoint`
- `beach`
- `nature_reserve`
- `lake`
- `park`
- `botanical_garden`

### 4.3 Validação de `name`

O campo `name`:

- deve ser string;
- recebe `trim`;
- deve possuir pelo menos 2 caracteres após o trim;
- deve possuir no máximo 120 caracteres;
- não pode ser apenas espaços vazios.

Exemplos:

```json
"name": "Serra do Periperi Park"
```

Inválidos:

```json
"name": "A"
```

```json
"name": "     "
```

### 4.4 Validação de `shortDescription`

O campo `shortDescription`:

- deve ser string;
- recebe `trim`;
- deve possuir pelo menos 5 caracteres após o trim;
- deve possuir no máximo 280 caracteres;
- não pode ser apenas espaços vazios.

Exemplo válido:

```json
"shortDescription": "Urban park with scenic viewpoints and trails"
```

Exemplo inválido:

```json
"shortDescription": "Hill"
```

### 4.5 Validação de latitude

O campo `lat`:

- deve ser número;
- deve ser finito;
- deve ser maior ou igual a `-90`;
- deve ser menor ou igual a `90`.

Exemplos:

- `-14.8661`: válido;
- `0`: válido;
- `90`: válido;
- `-95`: inválido.

Coordenadas como strings não são convertidas pelo schema de criação. Por exemplo, `"lat": "-14.8661"` não será aceita pelo Zod como número.

### 4.6 Validação de longitude

O campo `lon`:

- deve ser número;
- deve ser finito;
- deve ser maior ou igual a `-180`;
- deve ser menor ou igual a `180`.

Exemplos:

- `-40.8394`: válido;
- `180`: válido;
- `-180`: válido;
- `181`: inválido.

### 4.7 Matriz de compatibilidade

| Categoria | Ambientes compatíveis |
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

Combinações incompatíveis incluem:

- `waterfall` + `urban`;
- `trail` + `urban`;
- `peak` + `urban`;
- `camp_site` + `urban`;
- `park` + `nature`;
- `botanical_garden` + `nature`.

Ao encontrar uma incompatibilidade, a aplicação lança `422 UnprocessableEntityError` com detalhes:

```json
{
  "category": "waterfall",
  "environment": "urban",
  "allowedEnvironments": ["nature"]
}
```

### 4.8 Payload válido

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

Após o payload válido passar por RN-01, o sistema continua para RN-03.

### 4.9 Resposta de sucesso

Status:

- `201 Created`.

Exemplo:

```json
{
  "id": "2ad3fe1c-4a55-4ba8-a7bf-92f3d8ea8c16",
  "name": "Serra do Periperi Park",
  "shortDescription": "Urban park with scenic viewpoints and trails",
  "category": "park",
  "environment": "urban",
  "lat": -14.8661,
  "lon": -40.8394,
  "createdAt": "2026-11-23T20:00:00.000Z",
  "updatedAt": "2026-11-23T20:00:00.000Z"
}
```

---

## 5. RN-02 — Consulta e paginação

### 5.1 Listagem

A operação `GET /places` permite:

- filtrar por `category`;
- filtrar por `environment`;
- combinar os dois filtros;
- paginar por `limit` e `offset`.

Não existe busca textual por `name`, `shortDescription` ou similares.

### 5.2 Parâmetros de query

| Parâmetro | Tipo | Obrigatório | Padrão | Limites |
| --- | --- | --- | --- | --- |
| `category` | enum | Não | Ausente | Categorias válidas |
| `environment` | enum | Não | Ausente | `nature` ou `urban` |
| `limit` | inteiro | Não | `20` | `1` a `100` |
| `offset` | inteiro | Não | `0` | `0` ou maior |

Exemplos:

```text
GET /places
GET /places?environment=urban
GET /places?category=park&environment=urban&limit=10&offset=0
```

Os valores de `limit` e `offset` são convertidos por Zod quando enviados como strings na URL.

Exemplos válidos:

```text
limit=10
offset=20
```

Exemplos inválidos:

```text
limit=0
limit=101
offset=-1
category=invented_category
```

### 5.3 Estrutura da resposta

```json
{
  "items": [],
  "total": 0,
  "limit": 20,
  "offset": 0
}
```

Significado:

- `items`: locais da página atual;
- `total`: quantidade total que atende aos filtros, independentemente da página;
- `limit`: limite aplicado;
- `offset`: deslocamento aplicado.

### 5.4 Ordenação

A consulta ordena os documentos por `createdAt` em ordem decrescente.

Isso significa que, por padrão, os locais mais recentes aparecem primeiro.

### 5.5 Consulta individual

`GET /places/:id` busca um local pelo campo público `id`.

Exemplo:

```text
GET /places/2ad3fe1c-4a55-4ba8-a7bf-92f3d8ea8c16
```

Se encontrado, retorna `200`.

Se não encontrado, retorna `404 NOT_FOUND`.

### 5.6 Validação do parâmetro `id`

O runtime exige apenas uma string não vazia após o `trim`.

Embora a documentação OpenAPI declare `format: uuid`, o Zod não aplica `z.string().uuid()` em runtime. Qualquer string não vazia pode ser enviada e será usada na consulta.

### 5.7 Status possíveis

| Operação | Status | Significado |
| --- | --- | --- |
| `GET /places` | `200` | Consulta concluída |
| `GET /places` | `400` | Query inválida |
| `GET /places/:id` | `200` | Local encontrado |
| `GET /places/:id` | `404` | Local não encontrado |
| Qualquer operação | `500` | Falha interna ou no MongoDB |

---

## 6. RN-03 — Duplicidade geoespacial

### 6.1 Objetivo

RN-03 impede que dois locais sejam registrados a uma distância inferior ao raio configurado.

O raio padrão é `100` metros.

O valor pode ser alterado pela variável de ambiente:

```env
DUPLICATE_RADIUS_METERS=100
```

### 6.2 Momento da validação

RN-03 é aplicada em duas situações:

1. durante `POST /places`;
2. durante `PATCH /places/:id` quando `lat` ou `lon` muda.

Se o PATCH alterar apenas nome, descrição, categoria ou ambiente, não executa nova consulta geoespacial.

### 6.3 Conversão geográfica

A API recebe:

```text
lat, lon
```

O MongoDB espera:

```text
[lon, lat]
```

A conversão é feita por `toGeoJsonPoint()`:

```text
{ lat: -14.8661, lon: -40.8394 }
        ->
{ type: "Point", coordinates: [-40.8394, -14.8661] }
```

Essa conversão evita armazenar ou consultar coordenadas invertidas.

### 6.4 Consulta geoespacial

A busca usa `$nearSphere`:

- índice: `{ location: "2dsphere" }`;
- geometria: `Point`;
- distância máxima: `DUPLICATE_RADIUS_METERS`.

Exemplo conceitual:

```json
{
  "location": {
    "$nearSphere": {
      "$geometry": {
        "type": "Point",
        "coordinates": [-40.8394, -14.8661]
      },
      "$maxDistance": 100
    }
  }
}
```

### 6.5 Exclusão do próprio local no PATCH

Quando as coordenadas são atualizadas, o repositório adiciona:

```json
{
  "id": {
    "$ne": "id-do-local-atual"
  }
}
```

Assim, o sistema não considera o próprio local como duplicata.

### 6.6 Confirmação de conflito

Se encontrar outro local dentro do raio, a API:

1. lança `ConflictError`;
2. retorna `409`;
3. identifica o raio usado;
4. inclui o local existente em `details.existingPlace`.

Exemplo de mensagem:

```text
A place already exists within 100m of the given coordinates
```

Exemplo de resposta:

```json
{
  "error": {
    "code": "CONFLICT",
    "message": "A place already exists within 100m of the given coordinates",
    "details": {
      "radiusMeters": 100
    }
  }
}
```

### 6.7 Efeito em coordenadas atualizadas

Em um PATCH com mudança de coordenadas:

1. o local é encontrado;
2. o limite diário é verificado;
3. a compatibilidade categoria/ambiente é revalidada;
4. as novas coordenadas são comparadas com os outros locais;
5. a atualização só ocorre se nenhuma duplicata próxima for encontrada;
6. o cache meteorológico é removido após a atualização.

### 6.8 Limitação conhecida

Não existe transação ou lock distribuído. A sequência é consulta seguida de inserção.

Requisições concorrentes podem passar pela consulta antes que outra persistência seja concluída. Nesse cenário, locais próximos podem ser inseridos simultaneamente.

---

## 7. RN-04 — Atualização parcial controlada

### 7.1 Objetivo

RN-04 permite alterações parciais em um local por meio de `PATCH /places/:id`.

Um PATCH não precisa incluir todos os campos do cadastro.

### 7.2 Campos permitidos

| Campo | Limites |
| --- | --- |
| `name` | string aparada, 2 a 120 caracteres |
| `shortDescription` | string aparada, 5 a 280 caracteres |
| `category` | enum válido |
| `environment` | `nature` ou `urban` |
| `lat` | número finito de `-90` a `90` |
| `lon` | número finito de `-180` a `180` |

Campos não permitidos não são definidos pelo schema como campos atualizáveis.

### 7.3 Pelo menos um campo

O payload precisa conter pelo menos um campo com valor definido.

Payload válido:

```json
{
  "shortDescription": "Updated urban park description"
}
```

Payload inválido:

```json
{}
```

O objeto vazio gera `400 ValidationError`.

### 7.4 Mesclagem com o documento atual

Os campos enviados substituem seus respectivos valores atuais.

Campos não enviados permanecem iguais.

Exemplo:

```json
{
  "name": "Novo nome"
}
```

Nesse caso:

- `name` muda;
- `shortDescription` permanece;
- `category` permanece;
- `environment` permanece;
- `lat` permanece;
- `lon` permanece.

### 7.5 Validação após mesclagem

Para categoria e ambiente, o sistema forma os valores finais:

```text
nextCategory = input.category ?? existing.category
nextEnvironment = input.environment ?? existing.environment
```

Em seguida, executa `assertCategoryEnvironmentCompatible(nextCategory, nextEnvironment)`.

Isso permite atualizar apenas `environment`, pois o sistema combina o novo ambiente com a categoria existente.

Também permite atualizar apenas `category`, pois combina a nova categoria com o ambiente existente.

### 7.6 Validação de coordenadas

Para coordenadas:

```text
nextLat = input.lat ?? existing lat
nextLon = input.lon ?? existing lon
```

A alteração é detectada se `lat` ou `lon` estiverem definidos no payload.

Se apenas `lat` mudar, `lon` permanece.

Se apenas `lon` mudar, `lat` permanece.

Ambos são validados antes da consulta geoespacial.

### 7.7 Atualização bem-sucedida

Após todas as regras passarem, o sistema atualiza:

- `name`;
- `shortDescription`;
- `category`;
- `environment`;
- `location`;
- `updatedAt`;
- `lastEditedAt`;
- `lastEditedTimezone`.

A resposta não inclui `lastEditedAt` ou `lastEditedTimezone`.

### 7.8 Invalidação do cache meteorológico

Se o PATCH conter `lat` ou `lon`, mesmo que o valor final seja numericamente igual ao existente, o sistema remove o registro de `weather_cache` associado ao local.

Mudanças em nome, descrição, categoria ou ambiente não removem o cache.

### 7.9 Status possíveis

| Situação | Status |
| --- | --- |
| Atualização válida | `200` |
| Body vazio | `400` |
| Campo inválido | `400` |
| Local inexistente | `404` |
| Segundo PATCH no mesmo dia | `409` |
| Coordenada próxima de outro local | `409` |
| Categoria e ambiente incompatíveis | `422` |
| Falha interna ou de banco | `500` |

---

## 8. RN-05 — Limite diário de edição

### 8.1 Objetivo

RN-05 impede mais de uma atualização bem-sucedida por dia civil para o mesmo local.

O dia civil é calculado em um timezone IANA fornecido pelo cliente ou no timezone padrão.

### 8.2 Header

Header opcional:

```text
x-timezone: America/Sao_Paulo
```

Nome do header:

- no código: `x-timezone`;
- em convenção HTTP: case-insensitive.

### 8.3 Timezone padrão

Quando o header é omitido ou vazio, o valor padrão é:

```text
America/Sao_Paulo
```

### 8.4 Validação IANA

O valor é validado por `Intl.DateTimeFormat`.

Exemplos válidos:

- `America/Sao_Paulo`;
- `America/New_York`;
- `UTC`;
- `Europe/London`.

Exemplos inválidos:

- `Mars/Olympus_Mons`;
- `Invalid/Timezone`;
- `Not_A_Timezone`.

Se inválido, a aplicação retorna `400 VALIDATION_ERROR`.

### 8.5 Cálculo do dia civil

O sistema cria uma representação `YYYY-MM-DD` para:

- `lastEditedAt`;
- a data atual `now`.

Ambos são convertidos no timezone informado.

Exemplo:

```text
2026-11-23T11:00:00Z
```

no timezone `America/Sao_Paulo` corresponde a `2026-11-23`.

A comparação é feita pela string civil, não pela diferença absoluta de horas.

### 8.6 Segunda edição no mesmo dia

Antes de alterar o documento, o serviço verifica:

```text
existing.lastEditedAt != null
```

e:

```text
isSameCivilDay(existing.lastEditedAt, now, timezone)
```

Se ambas forem verdadeiras, retorna `409`:

```json
{
  "error": {
    "code": "CONFLICT",
    "message": "This place has already been edited today",
    "details": {
      "placeId": "2ad3fe1c-4a55-4ba8-a7bf-92f3d8ea8c16",
      "civilDate": "2026-11-23",
      "timezone": "America/Sao_Paulo"
    }
  }
}
```

### 8.7 Atualização bem-sucedida

Uma atualização bem-sucedida persistirá:

- `lastEditedAt: now`;
- `lastEditedTimezone: timezone`.

Uma requisição rejeitada por body vazio, timezone inválido ou incompatibilidade não atualiza esses campos.

Entretanto, o código não distingue explicitamente todas as falhas posteriores no momento do limite. O limite é aplicado antes da compatibilidade e da duplicidade geoespacial.

### 8.8 Mudança de timezone

O sistema usa o timezone da requisição atual para interpretar `lastEditedAt`.

Isso significa que o campo `lastEditedTimezone` não é usado como timezone automático em uma nova tentativa.

Exemplo:

1. primeira edição em `America/Sao_Paulo`;
2. segunda edição em `UTC`;
3. o sistema calcula o dia atual em `UTC`, não no timezone anterior.

O resultado depende do timezone informado na nova requisição.

### 8.9 Exemplo de virada da meia-noite

No timezone `America/Sao_Paulo`:

```text
23:50 do dia 23  -> civilDate = 2026-11-23
00:10 do dia 24  -> civilDate = 2026-11-24
```

Portanto, os dois timestamps pertencem a dias civis diferentes.

### 8.10 Limitação conhecida

Não há operação MongoDB condicional para o limite diário. Duas requisições concorrentes podem passar pela leitura de `lastEditedAt` antes que qualquer uma atualize o documento.

Nesse caso, mais de uma atualização pode ser registrada mesmo no mesmo dia.

---

## 9. RN-06 — Consulta meteorológica

### 9.1 Objetivo

RN-06 consulta as condições meteorológicas atuais de um local por meio da API Open-Meteo.

O endpoint é:

```text
GET /places/:id/weather
```

### 9.2 Pré-condição

O local deve existir.

Se não existir:

- status: `404`;
- código: `NOT_FOUND`.

### 9.3 Dados solicitados

O cliente solicita:

- temperatura atual;
- temperatura aparente;
- umidade relativa;
- precipitação;
- velocidade do vento;
- código meteorológico WMO.

### 9.4 Parâmetros Open-Meteo

Os parâmetros enviados são:

```text
latitude
longitude
current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m
```

Exemplo conceitual:

```text
https://api.open-meteo.com/v1/forecast
  ?latitude=-14.8661
  &longitude=-40.8394
  &current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m
```

### 9.5 Timeout

O cliente usa `AbortController` com timeout de `5000` ms.

Se a requisição exceder o tempo:

- o controller cancela o fetch;
- a falha é traduzida em `BadGatewayError`;
- o status da API é `502`.

### 9.6 Validação da resposta

A resposta só é considerada válida quando:

- o HTTP response possui status 2xx;
- o JSON contém `current`;
- cada campo necessário é um número.

Campos esperados no JSON externo:

```json
{
  "current": {
    "temperature_2m": 24.5,
    "apparent_temperature": 26.1,
    "relative_humidity_2m": 72,
    "precipitation": 0,
    "wind_speed_10m": 9.4,
    "weather_code": 2
  }
}
```

### 9.7 Resposta normalizada

Os nomes da API externa são convertidos para o formato da resposta local:

| Campo externo | Campo interno |
| --- | --- |
| `temperature_2m` | `temperatureC` |
| `apparent_temperature` | `apparentTemperatureC` |
| `relative_humidity_2m` | `relativeHumidityPercent` |
| `precipitation` | `precipitationMm` |
| `wind_speed_10m` | `windSpeedKmh` |
| `weather_code` | `weatherCode` |

O código WMO é convertido em descrição pelo mapa interno.

Exemplo:

```json
{
  "temperatureC": 24.5,
  "apparentTemperatureC": 26.1,
  "relativeHumidityPercent": 72,
  "precipitationMm": 0,
  "windSpeedKmh": 9.4,
  "weatherCode": 2,
  "weatherDescription": "Partly cloudy"
}
```

### 9.8 Exemplos de código WMO

| Código | Descrição |
| --- | --- |
| `0` | `Clear sky` |
| `1` | `Mainly clear` |
| `2` | `Partly cloudy` |
| `3` | `Overcast` |
| `45` | `Fog` |
| `51` | `Light drizzle` |
| `61` | `Slight rain` |
| `63` | `Moderate rain` |
| `65` | `Heavy rain` |
| `95` | `Thunderstorm` |
| `99` | `Thunderstorm with heavy hail` |

Códigos não definidos retornam `Unknown weather condition`.

### 9.9 Tratamento de falhas

Falhas como:

- conexão recusada;
- timeout;
- DNS indisponível;
- HTTP não 2xx;
- payload inesperado;
- campos ausentes;
- JSON inválido;

são traduzidas para `502 BAD_GATEWAY`.

Exemplo:

```json
{
  "error": {
    "code": "BAD_GATEWAY",
    "message": "Failed to reach Open-Meteo weather service"
  }
}
```

O sistema não implementa retries ou dados de fallback.

---

## 10. RN-07 — Cache meteorológico com TTL

### 10.1 Objetivo

RN-07 evita chamadas repetidas ao Open-Meteo dentro da janela de validade configurada.

O cache é armazenado na coleção MongoDB `weather_cache`.

### 10.2 Tempo de vida

O TTL é configurado por:

```env
WEATHER_CACHE_TTL_SECONDS=3600
```

O padrão é `3600` segundos, equivalentes a uma hora.

### 10.3 Cache miss

Em um cache miss:

1. a API busca o local;
2. procura um cache válido;
3. não encontra registro válido;
4. chama o Open-Meteo;
5. cria `fetchedAt`;
6. cria `expiresAt`;
7. faz upsert em `weather_cache`;
8. retorna `cached: false`.

Exemplo:

```json
{
  "cached": false,
  "fetchedAt": "2026-11-23T20:00:00.000Z",
  "expiresAt": "2026-11-23T21:00:00.000Z"
}
```

### 10.4 Cache hit

Em um cache hit:

1. existe documento com o mesmo `placeId`;
2. `expiresAt` é maior que a hora atual;
3. o Open-Meteo não é chamado;
4. a resposta contém `cached: true`.

Exemplo:

```json
{
  "cached": true,
  "fetchedAt": "2026-11-23T20:00:00.000Z",
  "expiresAt": "2026-11-23T21:00:00.000Z"
}
```

### 10.5 Estrutura do documento de cache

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

### 10.6 Índices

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

O índice TTL permite que o MongoDB remova documentos após a data armazenada em `expiresAt`.

A consulta também verifica `expiresAt > now`, evitando que um documento expirado seja usado mesmo antes da remoção física pelo monitor TTL.

### 10.7 Upsert

O cache usa upsert filtrando por:

```text
placeId
```

Se o registro não existir, ele é inserido.

Se existir, o documento é atualizado com o snapshot mais recente.

### 10.8 Invalidação por atualização de coordenadas

Quando `lat` ou `lon` é alterado em um PATCH bem-sucedido:

```text
deleteWeatherCacheByPlaceId(placeId)
```

A próxima consulta de clima será obrigatoriamente um cache miss até que uma nova entrada seja gravada.

Mudanças em nome, descrição, categoria ou ambiente não invalidam o cache.

### 10.9 Resposta completa

```json
{
  "placeId": "2ad3fe1c-4a55-4ba8-a7bf-92f3d8ea8c16",
  "placeName": "Serra do Periperi Park",
  "lat": -14.8661,
  "lon": -40.8394,
  "cached": true,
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

---

## 11. Erros e status HTTP

### 11.1 Envelope padrão

```json
{
  "error": {
    "code": "CONFLICT",
    "message": "A human-readable message",
    "details": {}
  }
}
```

`details` é opcional.

### 11.2 Matriz de erros

| Status | Código | Quando ocorre |
| --- | --- | --- |
| `400` | `VALIDATION_ERROR` | Zod ou validação Fastify identifica entrada inválida |
| `400` | `INVALID_JSON` | JSON de requisição malformado |
| `404` | `NOT_FOUND` | Local ou rota não encontrada |
| `409` | `CONFLICT` | Local próximo ou segundo update no mesmo dia civil |
| `422` | `UNPROCESSABLE_ENTITY` | Categoria incompatível com ambiente |
| `502` | `BAD_GATEWAY` | Falha ou timeout no Open-Meteo |
| `500` | `INTERNAL_SERVER_ERROR` | Falha inesperada ou erro não tratado |
| `500` | `INTERNAL_SERVER_ERROR` | Erro MongoDB não relacionado a duplicidade |

### 11.3 Erro de entrada Zod

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid request payload or parameters",
    "details": {}
  }
}
```

### 11.4 JSON malformado

```json
{
  "error": {
    "code": "INVALID_JSON",
    "message": "Malformed JSON request body"
  }
}
```

### 11.5 Rota inexistente

```json
{
  "error": {
    "code": "NOT_FOUND",
    "message": "Route GET /unknown-endpoint not found"
  }
}
```

---

## 12. Cobertura de testes das regras

### 12.1 Testes unitários de schemas

O arquivo `tests/unit/place-schema.test.ts` verifica:

- criação válida de parque urbano;
- trim de `name`;
- rejeição de latitude fora do intervalo;
- rejeição de waterfall em ambiente urbano;
- rejeição de botanical garden em ambiente nature;
- rejeição de PATCH vazio.

### 12.2 Testes unitários de timezone

O arquivo `tests/unit/timezone.test.ts` verifica:

- timezone padrão;
- timezone IANA inválido;
- timestamps no mesmo dia civil;
- timestamps separados pela meia-noite.

### 12.3 Testes de integração

O arquivo `tests/integration/places.api.test.ts` verifica:

- health check;
- cadastro válido;
- incompatibilidade RN-01;
- filtros e paginação;
- busca individual;
- bloqueio geoespacial;
- PATCH válido;
- PATCH vazio;
- limite diário;
- cache miss;
- cache hit;
- falha Open-Meteo;
- JSON malformado;
- rota inexistente.

### 12.4 Cenários não cobertos pelos testes

Os testes não cobrem integralmente:

- todas as combinações da matriz categoria/ambiente;
- timeout real do Open-Meteo;
- status HTTP não 2xx externo;
- payload externo incompleto;
- alteração de coordenadas;
- invalidação do cache após coordenadas;
- concorrência no cadastro;
- concorrência no PATCH;
- falha de conexão MongoDB no startup.

---

## 13. Regras que não existem no código

Não devem ser consideradas regras implementadas:

- autenticação;
- autorização por perfil ou papel;
- ownership de local;
- soft delete;
- histórico completo de alterações;
- busca textual;
- ordenação customizada pelo usuário;
- upload de imagens;
- favoritos;
- avaliações;
- comentários;
- notificações;
- fila de processamento;
- auditoria por usuário;
- políticas de retenção personalizadas;
- ilimites reais de concorrência;
- transações MongoDB.

---

# Business Rules

## 1. Purpose of this document

This document specifies the business rules actually implemented in the Rolês API — Phase 1. It describes input and output contracts, domain boundaries, validation flows, HTTP statuses, side effects, and known exceptions.

The rules are numbered RN-01 through RN-07 and match the names used in the code and tests.

This document takes precedence over external assumptions. Any behavior not implemented in the code is not presented as an existing feature.

---

## 2. Rules overview

| Rule | Name | Main endpoint | Result |
| --- | --- | --- | --- |
| RN-01 | Registration and domain compatibility | `POST /places` | Creates a valid place or returns `422` |
| RN-02 | Retrieval and pagination | `GET /places`, `GET /places/:id` | Lists or retrieves places |
| RN-03 | Geospatial duplication | `POST /places`, `PATCH /places/:id` | Prevents places from being too close |
| RN-04 | Controlled partial update | `PATCH /places/:id` | Updates allowed fields |
| RN-05 | Daily edit limit | `PATCH /places/:id` | Allows one update per civil day |
| RN-06 | Weather lookup | `GET /places/:id/weather` | Queries current weather from Open-Meteo |
| RN-07 | Weather cache with TTL | `GET /places/:id/weather` | Returns or updates the MongoDB cache |

---

## 3. Place entity

### 3.1 Public fields

A place has the following public fields:

| Field | Type | Required for creation | Restrictions |
| --- | --- | --- | --- |
| `id` | UUID string | Generated by system | Generated with `crypto.randomUUID()` |
| `name` | string | Yes | Trimmed: 2 to 120 characters |
| `shortDescription` | string | Yes | Trimmed: 5 to 280 characters |
| `category` | enum | Yes | One of the valid categories |
| `environment` | enum | Yes | `nature` or `urban` |
| `lat` | number | Yes | `-90` through `90` |
| `lon` | number | Yes | `-180` through `180` |
| `createdAt` | ISO 8601 string | Generated by system | Creation timestamp |
| `updatedAt` | ISO 8601 string | Generated by system | Last modification timestamp |

Internal fields not exposed by the API:

| Internal field | Type | Use |
| --- | --- | --- |
| `location` | GeoJSON Point | Stores coordinates in MongoDB |
| `lastEditedAt` | Date or `null` | Controls RN-05 |
| `lastEditedTimezone` | string or `null` | Stores the time zone used by the last update |

### 3.2 Persisted-place example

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

### 3.3 Public-response example

```json
{
  "id": "2ad3fe1c-4a55-4ba8-a7bf-92f3d8ea8c16",
  "name": "Serra do Periperi Park",
  "shortDescription": "Urban park with scenic viewpoints and trails",
  "category": "park",
  "environment": "urban",
  "lat": -14.8661,
  "lon": -40.8394,
  "createdAt": "2026-11-23T20:00:00.000Z",
  "updatedAt": "2026-11-23T20:00:00.000Z"
}
```

---

## 4. RN-01 — Registration and domain compatibility

### 4.1 Purpose

RN-01 requires a new place to have:

1. all required fields;
2. valid types and ranges;
3. a category from the allowed enum;
4. an environment from the allowed enum;
5. compatibility between category and environment.

This validation exists in `src/schemas/place.schema.ts` and `assertCategoryEnvironmentCompatible()`.

### 4.2 Valid enums

Environments:

- `nature`
- `urban`

Categories:

- `trail`
- `waterfall`
- `peak`
- `camp_site`
- `viewpoint`
- `beach`
- `nature_reserve`
- `lake`
- `park`
- `botanical_garden`

### 4.3 `name` validation

`name`:

- must be a string;
- is trimmed;
- must contain at least 2 characters after trimming;
- must contain at most 120 characters;
- cannot contain only whitespace.

Valid:

```json
"name": "Serra do Periperi Park"
```

Invalid:

```json
"name": "A"
```

```json
"name": "     "
```

### 4.4 `shortDescription` validation

`shortDescription`:

- must be a string;
- is trimmed;
- must contain at least 5 characters after trimming;
- must contain at most 280 characters;
- cannot contain only whitespace.

Valid:

```json
"shortDescription": "Urban park with scenic viewpoints and trails"
```

Invalid:

```json
"shortDescription": "Hill"
```

### 4.5 Latitude validation

`lat`:

- must be a number;
- must be finite;
- must be at least `-90`;
- must be at most `90`.

Examples:

- `-14.8661`: valid;
- `0`: valid;
- `90`: valid;
- `-95`: invalid.

Strings are not converted by the creation schema. `"lat": "-14.8661"` is not accepted as a Zod number.

### 4.6 Longitude validation

`lon`:

- must be a number;
- must be finite;
- must be at least `-180`;
- must be at most `180`.

Examples:

- `-40.8394`: valid;
- `180`: valid;
- `-180`: valid;
- `181`: invalid.

### 4.7 Compatibility matrix

| Category | Compatible environments |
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

Incompatible pairs include:

- `waterfall` + `urban`;
- `trail` + `urban`;
- `peak` + `urban`;
- `camp_site` + `urban`;
- `park` + `nature`;
- `botanical_garden` + `nature`.

An incompatibility produces `422 UnprocessableEntityError` with details:

```json
{
  "category": "waterfall",
  "environment": "urban",
  "allowedEnvironments": ["nature"]
}
```

### 4.8 Valid payload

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

After RN-01 succeeds, processing continues to RN-03.

### 4.9 Success response

Status:

- `201 Created`.

Example:

```json
{
  "id": "2ad3fe1c-4a55-4ba8-a7bf-92f3d8ea8c16",
  "name": "Serra do Periperi Park",
  "shortDescription": "Urban park with scenic viewpoints and trails",
  "category": "park",
  "environment": "urban",
  "lat": -14.8661,
  "lon": -40.8394,
  "createdAt": "2026-11-23T20:00:00.000Z",
  "updatedAt": "2026-11-23T20:00:00.000Z"
}
```

---

## 5. RN-02 — Retrieval and pagination

### 5.1 Listing

`GET /places` supports:

- filtering by `category`;
- filtering by `environment`;
- combining both filters;
- pagination with `limit` and `offset`.

There is no text search on `name`, `shortDescription`, or any similar field.

### 5.2 Query parameters

| Parameter | Type | Required | Default | Limits |
| --- | --- | --- | --- | --- |
| `category` | enum | No | absent | Valid categories |
| `environment` | enum | No | absent | `nature` or `urban` |
| `limit` | integer | No | `20` | `1` through `100` |
| `offset` | integer | No | `0` | `0` or greater |

Examples:

```text
GET /places
GET /places?environment=urban
GET /places?category=park&environment=urban&limit=10&offset=0
```

`limit` and `offset` are coerced by Zod when supplied as URL strings.

Invalid examples:

```text
limit=0
limit=101
offset=-1
category=invented_category
```

### 5.3 Response structure

```json
{
  "items": [],
  "total": 0,
  "limit": 20,
  "offset": 0
}
```

Meaning:

- `items`: places on the current page;
- `total`: total matching places regardless of page;
- `limit`: applied limit;
- `offset`: applied offset.

### 5.4 Ordering

The query sorts documents by `createdAt` descending.

The newest places appear first.

### 5.5 Individual retrieval

`GET /places/:id` searches for a place using the public `id`.

If found, it returns `200`.

If absent, it returns `404 NOT_FOUND`.

Example:

```text
GET /places/2ad3fe1c-4a55-4ba8-a7bf-92f3d8ea8c16
```

### 5.6 `id` validation

The runtime requires only a non-empty string after `trim`.

Although OpenAPI declares `format: uuid`, runtime Zod validation does not use `z.string().uuid()`. Any non-empty string is accepted and used for the query.

### 5.7 Possible statuses

| Operation | Status | Meaning |
| --- | --- | --- |
| `GET /places` | `200` | Query completed |
| `GET /places` | `400` | Invalid query |
| `GET /places/:id` | `200` | Place found |
| `GET /places/:id` | `404` | Place not found |
| Any operation | `500` | Internal or MongoDB failure |

---

## 6. RN-03 — Geospatial duplication

### 6.1 Purpose

RN-03 prevents two places from being registered less than the configured distance apart.

The default radius is `100` meters.

It can be changed through:

```env
DUPLICATE_RADIUS_METERS=100
```

### 6.2 Validation moments

RN-03 is applied in:

1. `POST /places`;
2. `PATCH /places/:id` when `lat` or `lon` changes.

If a PATCH changes only name, description, category, or environment, no geospatial query runs.

### 6.3 Coordinate conversion

The API accepts:

```text
lat, lon
```

MongoDB expects:

```text
[lon, lat]
```

`toGeoJsonPoint()` performs the conversion:

```text
{ lat: -14.8661, lon: -40.8394 }
        ->
{ type: "Point", coordinates: [-40.8394, -14.8661] }
```

### 6.4 Geospatial query

The lookup uses `$nearSphere`:

- index: `{ location: "2dsphere" }`;
- geometry: `Point`;
- maximum distance: `DUPLICATE_RADIUS_METERS`.

Conceptual query:

```json
{
  "location": {
    "$nearSphere": {
      "$geometry": {
        "type": "Point",
        "coordinates": [-40.8394, -14.8661]
      },
      "$maxDistance": 100
    }
  }
}
```

### 6.5 Excluding the place itself

During a coordinate update, the repository adds:

```json
{
  "id": {
    "$ne": "current-place-id"
  }
}
```

This prevents the place from detecting itself as a duplicate.

### 6.6 Conflict behavior

If another place is inside the radius, the API:

1. throws `ConflictError`;
2. returns `409`;
3. identifies the radius;
4. includes the existing place in `details.existingPlace`.

Example message:

```text
A place already exists within 100m of the given coordinates
```

Example response:

```json
{
  "error": {
    "code": "CONFLICT",
    "message": "A place already exists within 100m of the given coordinates",
    "details": {
      "radiusMeters": 100
    }
  }
}
```

### 6.7 Updated-coordinate effect

A coordinate-changing PATCH:

1. finds the place;
2. checks the daily edit limit;
3. revalidates category/environment;
4. compares new coordinates with other places;
5. persists the update only when no nearby duplicate exists;
6. removes weather cache after the update.

### 6.8 Known limitation

There is no transaction or distributed lock. The process is query followed by insertion.

Concurrent requests can both pass the duplicate check before either insertion completes.

---

## 7. RN-04 — Controlled partial updates

### 7.1 Purpose

RN-04 allows partial updates through `PATCH /places/:id`.

A PATCH does not need to include every registration field.

### 7.2 Allowed fields

| Field | Restrictions |
| --- | --- |
| `name` | Trimmed string, 2 to 120 characters |
| `shortDescription` | Trimmed string, 5 to 280 characters |
| `category` | Valid enum |
| `environment` | `nature` or `urban` |
| `lat` | Finite number from `-90` through `90` |
| `lon` | Finite number from `-180` through `180` |

### 7.3 At least one field

The payload must contain at least one field with a defined value.

Valid:

```json
{
  "shortDescription": "Updated urban park description"
}
```

Invalid:

```json
{}
```

An empty object produces `400 ValidationError`.

### 7.4 Merge with existing document

Submitted fields replace their existing values.

Fields omitted from the request remain unchanged.

Example:

```json
{
  "name": "New name"
}
```

In this case:

- `name` changes;
- `shortDescription` remains unchanged;
- `category` remains unchanged;
- `environment` remains unchanged;
- `lat` remains unchanged;
- `lon` remains unchanged.

### 7.5 Post-merge validation

The system calculates:

```text
nextCategory = input.category ?? existing.category
nextEnvironment = input.environment ?? existing.environment
```

It then runs `assertCategoryEnvironmentCompatible(nextCategory, nextEnvironment)`.

This allows an environment-only update by merging it with the existing category.

It also allows a category-only update by merging it with the existing environment.

### 7.6 Coordinate validation

The system calculates:

```text
nextLat = input.lat ?? existing lat
nextLon = input.lon ?? existing lon
```

The request changes coordinates if `lat` or `lon` is explicitly defined.

If only `lat` changes, `lon` remains unchanged.

If only `lon` changes, `lat` remains unchanged.

### 7.7 Successful update

After all rules pass, the system updates:

- `name`;
- `shortDescription`;
- `category`;
- `environment`;
- `location`;
- `updatedAt`;
- `lastEditedAt`;
- `lastEditedTimezone`.

The response does not expose `lastEditedAt` or `lastEditedTimezone`.

### 7.8 Weather-cache invalidation

If the PATCH includes `lat` or `lon`, even if its final numeric value equals the existing value, the associated `weather_cache` record is removed.

Name, description, category, or environment changes do not remove the cache.

### 7.9 Possible statuses

| Situation | Status |
| --- | --- |
| Valid update | `200` |
| Empty body | `400` |
| Invalid field | `400` |
| Place not found | `404` |
| Second PATCH on the same day | `409` |
| Coordinate near another place | `409` |
| Incompatible category/environment | `422` |
| Internal or database failure | `500` |

---

## 8. RN-05 — Daily edit limit

### 8.1 Purpose

RN-05 prevents more than one successful update per civil day for the same place.

The civil day is calculated using an IANA time zone supplied by the client or using the default time zone.

### 8.2 Header

Optional header:

```text
x-timezone: America/Sao_Paulo
```

HTTP header names are case-insensitive.

### 8.3 Default time zone

If the header is omitted or empty:

```text
America/Sao_Paulo
```

### 8.4 IANA validation

The value is validated using `Intl.DateTimeFormat`.

Valid examples:

- `America/Sao_Paulo`;
- `America/New_York`;
- `UTC`;
- `Europe/London`.

Invalid examples:

- `Mars/Olympus_Mons`;
- `Invalid/Timezone`;
- `Not_A_Timezone`.

Invalid values produce `400 VALIDATION_ERROR`.

### 8.5 Civil-day calculation

The system produces `YYYY-MM-DD` representations for:

- `lastEditedAt`;
- current `now`.

Both are converted to the supplied time zone.

The comparison uses the civil-day string, not an absolute hour difference.

### 8.6 A second edit on the same day

Before changing the document, the service verifies:

```text
existing.lastEditedAt != null
```

and:

```text
isSameCivilDay(existing.lastEditedAt, now, timezone)
```

If both are true, it returns `409`.

Example:

```json
{
  "error": {
    "code": "CONFLICT",
    "message": "This place has already been edited today",
    "details": {
      "placeId": "2ad3fe1c-4a55-4ba8-a7bf-92f3d8ea8c16",
      "civilDate": "2026-11-23",
      "timezone": "America/Sao_Paulo"
    }
  }
}
```

### 8.7 Successful update

A successful update persists:

- `lastEditedAt: now`;
- `lastEditedTimezone: timezone`.

Requests rejected for empty body, invalid time zone, or incompatibility do not update these fields.

The limit is checked before category/environment compatibility and geospatial duplicate validation.

### 8.8 Time-zone changes

The system uses the time zone supplied by the current request to interpret `lastEditedAt`.

It does not automatically use `lastEditedTimezone` in the next request.

Example:

1. first update uses `America/Sao_Paulo`;
2. second update uses `UTC`;
3. the civil day is calculated in `UTC`.

The result depends on the time zone supplied by the new request.

### 8.9 Midnight example

In `America/Sao_Paulo`:

```text
23:50 on Nov 23 -> civilDate = 2026-11-23
00:10 on Nov 24 -> civilDate = 2026-11-24
```

The timestamps belong to different civil days.

### 8.10 Known limitation

There is no conditional MongoDB operation for the daily limit. Two concurrent requests can read `lastEditedAt` before either update persists.

As a result, more than one update could be registered on the same civil day.

---

## 9. RN-06 — Weather lookup

### 9.1 Purpose

RN-06 retrieves current weather conditions for a place through the Open-Meteo API.

Endpoint:

```text
GET /places/:id/weather
```

### 9.2 Precondition

The place must exist.

Otherwise:

- status: `404`;
- code: `NOT_FOUND`.

### 9.3 Requested data

The client requests:

- current temperature;
- apparent temperature;
- relative humidity;
- precipitation;
- wind speed;
- WMO weather code.

### 9.4 Open-Meteo parameters

The client sends:

```text
latitude
longitude
current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m
```

Conceptual URL:

```text
https://api.open-meteo.com/v1/forecast
  ?latitude=-14.8661
  &longitude=-40.8394
  &current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m
```

### 9.5 Timeout

The client uses `AbortController` with a `5000` ms timeout.

When exceeded:

- the fetch is canceled;
- the failure becomes `BadGatewayError`;
- the API responds with `502`.

### 9.6 Response validation

The response is valid only when:

- HTTP status is 2xx;
- JSON contains `current`;
- every required field is numeric.

External payload example:

```json
{
  "current": {
    "temperature_2m": 24.5,
    "apparent_temperature": 26.1,
    "relative_humidity_2m": 72,
    "precipitation": 0,
    "wind_speed_10m": 9.4,
    "weather_code": 2
  }
}
```

### 9.7 Normalized response

External field names are converted to local names:

| External field | Local field |
| --- | --- |
| `temperature_2m` | `temperatureC` |
| `apparent_temperature` | `apparentTemperatureC` |
| `relative_humidity_2m` | `relativeHumidityPercent` |
| `precipitation` | `precipitationMm` |
| `wind_speed_10m` | `windSpeedKmh` |
| `weather_code` | `weatherCode` |

Example:

```json
{
  "temperatureC": 24.5,
  "apparentTemperatureC": 26.1,
  "relativeHumidityPercent": 72,
  "precipitationMm": 0,
  "windSpeedKmh": 9.4,
  "weatherCode": 2,
  "weatherDescription": "Partly cloudy"
}
```

### 9.8 WMO code examples

| Code | Description |
| --- | --- |
| `0` | `Clear sky` |
| `1` | `Mainly clear` |
| `2` | `Partly cloudy` |
| `3` | `Overcast` |
| `45` | `Fog` |
| `51` | `Light drizzle` |
| `61` | `Slight rain` |
| `63` | `Moderate rain` |
| `65` | `Heavy rain` |
| `95` | `Thunderstorm` |
| `99` | `Thunderstorm with heavy hail` |

Unmapped codes return `Unknown weather condition`.

### 9.9 Failure handling

Failures such as:

- refused connection;
- timeout;
- DNS failure;
- non-2xx HTTP status;
- unexpected payload;
- missing fields;
- invalid JSON;

become `502 BAD_GATEWAY`.

Example:

```json
{
  "error": {
    "code": "BAD_GATEWAY",
    "message": "Failed to reach Open-Meteo weather service"
  }
}
```

The implementation does not provide retries or fallback data.

---

## 10. RN-07 — Weather cache with TTL

### 10.1 Purpose

RN-07 avoids repeated Open-Meteo calls inside the configured validity window.

The cache is stored in the MongoDB `weather_cache` collection.

### 10.2 Lifetime

The TTL is configured through:

```env
WEATHER_CACHE_TTL_SECONDS=3600
```

The default is `3600` seconds, or one hour.

### 10.3 Cache miss

On a cache miss:

1. find the place;
2. search for a valid cache entry;
3. find no valid entry;
4. call Open-Meteo;
5. create `fetchedAt`;
6. create `expiresAt`;
7. upsert `weather_cache`;
8. return `cached: false`.

Example:

```json
{
  "cached": false,
  "fetchedAt": "2026-11-23T20:00:00.000Z",
  "expiresAt": "2026-11-23T21:00:00.000Z"
}
```

### 10.4 Cache hit

On a cache hit:

1. a document with the same `placeId` exists;
2. `expiresAt` is later than the current time;
3. Open-Meteo is not called;
4. the response contains `cached: true`.

Example:

```json
{
  "cached": true,
  "fetchedAt": "2026-11-23T20:00:00.000Z",
  "expiresAt": "2026-11-23T21:00:00.000Z"
}
```

### 10.5 Cache document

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

### 10.6 Indexes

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

The TTL index allows MongoDB to remove documents after `expiresAt`.

The lookup also checks `expiresAt > now`, preventing an expired document from being returned before physical TTL cleanup.

### 10.7 Upsert

The cache uses an upsert filtered by:

```text
placeId
```

If absent, it inserts a document.

If present, it updates the document with the newest snapshot.

### 10.8 Coordinate invalidation

After a successful PATCH changes `lat` or `lon`:

```text
deleteWeatherCacheByPlaceId(placeId)
```

The next weather lookup must be a cache miss until a new entry is written.

Name, description, category, or environment changes do not invalidate the cache.

### 10.9 Complete response

```json
{
  "placeId": "2ad3fe1c-4a55-4ba8-a7bf-92f3d8ea8c16",
  "placeName": "Serra do Periperi Park",
  "lat": -14.8661,
  "lon": -40.8394,
  "cached": true,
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

---

## 11. Errors and HTTP statuses

### 11.1 Standard envelope

```json
{
  "error": {
    "code": "CONFLICT",
    "message": "A human-readable message",
    "details": {}
  }
}
```

`details` is optional.

### 11.2 Error matrix

| Status | Code | When occurs |
| --- | --- | --- |
| `400` | `VALIDATION_ERROR` | Zod or Fastify validation rejects input |
| `400` | `INVALID_JSON` | Request JSON is malformed |
| `404` | `NOT_FOUND` | Place or route is missing |
| `409` | `CONFLICT` | Nearby place or second update in the same civil day |
| `422` | `UNPROCESSABLE_ENTITY` | Category incompatible with environment |
| `502` | `BAD_GATEWAY` | Open-Meteo failure or timeout |
| `500` | `INTERNAL_SERVER_ERROR` | Unexpected or unhandled failure |
| `500` | `INTERNAL_SERVER_ERROR` | MongoDB error unrelated to duplicate keys |

### 11.3 Zod validation error

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid request payload or parameters",
    "details": {}
  }
}
```

### 11.4 Malformed JSON

```json
{
  "error": {
    "code": "INVALID_JSON",
    "message": "Malformed JSON request body"
  }
}
```

### 11.5 Unknown route

```json
{
  "error": {
    "code": "NOT_FOUND",
    "message": "Route GET /unknown-endpoint not found"
  }
}
```

---

## 12. Test coverage

### 12.1 Schema unit tests

`tests/unit/place-schema.test.ts` verifies:

- valid urban park creation;
- trimming of `name`;
- latitude outside its range;
- waterfall in an urban environment;
- botanical garden in a nature environment;
- empty PATCH rejection.

### 12.2 Time-zone unit tests

`tests/unit/timezone.test.ts` verifies:

- default time zone;
- invalid IANA time zone;
- timestamps on the same civil day;
- timestamps across midnight.

### 12.3 Integration tests

`tests/integration/places.api.test.ts` verifies:

- health check;
- valid registration;
- RN-01 incompatibility;
- filters and pagination;
- individual retrieval;
- geospatial rejection;
- valid PATCH;
- empty PATCH;
- daily edit limit;
- cache miss;
- cache hit;
- Open-Meteo failure;
- malformed JSON;
- unknown route.

### 12.4 Missing test coverage

The tests do not fully cover:

- every category/environment matrix combination;
- real Open-Meteo timeout;
- external non-2xx status;
- incomplete external payload;
- coordinate updates;
- cache invalidation after coordinates change;
- concurrent registration;
- concurrent PATCH;
- MongoDB startup connection failure.

---

## 13. Rules not implemented in the code

The following behaviors must not be considered implemented:

- authentication;
- role-based authorization;
- place ownership;
- soft delete;
- complete change history;
- text search;
- user-defined sorting;
- image uploads;
- favorites;
- ratings;
- comments;
- notifications;
- processing queues;
- user-level auditing;
- custom retention policies;
- guaranteed concurrency limits;
- MongoDB transactions.
