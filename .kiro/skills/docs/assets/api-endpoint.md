# <Resource> API

<One sentence: what this resource is.> Source: `apps/api/src/<file>.ts`.

## Endpoints

| Method | Path                 | Description       |
| ------ | -------------------- | ----------------- |
| `GET`  | `/api/<resource>`    | <What it does>    |

---

## `<METHOD> /api/<path>`

<What the endpoint does, in one or two sentences.>

**Auth:** <None | required, and how>

### Path parameters

| Name   | Type     | Description   |
| ------ | -------- | ------------- |
| `id`   | `string` | <Description> |

### Query parameters

| Name    | Type     | Required | Default | Description   |
| ------- | -------- | -------- | ------- | ------------- |
| `limit` | `number` | No       | `20`    | <Description> |

### Request body

```json
{
  "<field>": "<example value>"
}
```

### Responses

| Status | Description              |
| ------ | ------------------------ |
| `200`  | <When this is returned>  |
| `400`  | <When this is returned>  |

```json
{
  "<field>": "<example value>"
}
```

### Example

```bash
curl -X <METHOD> http://localhost:3000/api/<path>
```
