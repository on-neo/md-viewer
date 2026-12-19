# Tables

## Alignment

Column alignment comes from the delimiter row and survives sanitization.

| Left | Centred | Right |
| :--- | :-----: | ----: |
| a | b | c |
| longer cell | middle | 42 |
| x | y | 3.14159 |

## A wide table

Wide tables get their own horizontal scrollbar and keep a sticky header, so the
page itself never has to scroll sideways.

| Service | Region | Runtime | Memory | Timeout | Concurrency | Env | Owner | Last deploy | Status |
| --- | --- | --- | ---: | ---: | ---: | --- | --- | --- | --- |
| `auth-api` | us-east-1 | node20 | 512 | 30 | 100 | prod | platform | 2026-12-01 | healthy |
| `billing-api` | us-east-1 | node20 | 1024 | 60 | 50 | prod | payments | 2026-11-28 | healthy |
| `search-api` | us-west-2 | python3.12 | 2048 | 120 | 25 | prod | discovery | 2026-12-10 | degraded |
| `notify-worker` | eu-west-1 | node20 | 256 | 15 | 200 | prod | platform | 2026-12-14 | healthy |
| `report-batch` | us-east-1 | python3.12 | 3008 | 900 | 5 | prod | analytics | 2026-10-02 | paused |

## Formatting inside cells

| Feature | Example | Supported |
| --- | --- | :-: |
| Inline code | `npm run prepare:assets` | yes |
| **Bold** and *italic* | **important** *aside* | yes |
| Links | [draw.io](https://www.drawio.com) | yes |
| Strikethrough | ~~deprecated~~ | yes |
| Pipes | `a \| b` | yes |

## A long tall table

| # | Value |
| ---: | --- |
| 1 | alpha |
| 2 | bravo |
| 3 | charlie |
| 4 | delta |
| 5 | echo |
| 6 | foxtrot |
| 7 | golf |
| 8 | hotel |
