# winwise

![winwise: 78 ловушек Windows для ИИ, каждая доказана](docs/cover.svg)

**ИИ-агенты пишут команды для Linux, а запускают их на Windows. Многие из этих команд не падают, а молча делают что-то другое.**

[English version](README.md)

Это скилл для Claude Code и других агентов и небольшая утилита к нему. Внутри 78 ловушек PowerShell 5.1 и 7, Git Bash, cmd, Git, npm и Python на Windows. Для каждой указаны неправильная команда, что происходит на самом деле, правильная команда и проверка, которую можно запустить:

```console
$ npx github:cacawaca/winwise show brackets-delete
brackets-delete
The same wildcard with Remove-Item deletes a different folder without an error.

Wrong (ps51):
    Remove-Item 'app/[id]' -Recurse -Force
  -> app/i is gone, app/[id] is still there, exit code 0

Use (ps51):
    Remove-Item -LiteralPath 'app/[id]' -Recurse -Force
```

Просили удалить `app/[id]`, удалилась соседняя `app/i`, ошибки нет.

## Установка в Claude Code

```
/plugin marketplace add cacawaca/winwise
/plugin install winwise@winwise
```

Для других агентов скопируйте папку `skills/winwise` туда, где они хранят скиллы, или сошлитесь на `SKILL.md` из AGENTS.md. Сам скилл — обычный текст, утилите нужен Node.js 20 или новее. В `SKILL.md` около 110 строк, подробности лежат в четырёх файлах, которые читаются только по необходимости. Скилл написан на английском: его читает модель.

## Несколько примеров

| Команда | Что происходит |
| :- | :- |
| Git Bash: `cmd /c "npm test"` | ничего не запускается, код возврата 0 |
| Git Bash: `sed -i` для файла с CRLF | меняются все строки |
| Git Bash: `ln -s a b` | создаётся копия |
| Git Bash: `2> nul` | появляется файл, который ломает `git add -A` |
| PowerShell 5.1: `git diff > p.patch` | патч, который Git не читает |
| PowerShell 5.1: `a && b` | не выполняется ничего, даже строки выше |
| `git add .` с очень длинным путём | файл пропущен, код возврата 0 |
| Node: `spawn('npm.cmd')` | EINVAL |

## Команды

| Команда | Что делает |
| :- | :- |
| `list [слова]` | все ловушки или только те, где есть эти слова |
| `show <имя>` | одна ловушка с командами |
| `verify [имена]` | запускает проверки на вашем компьютере, `--jobs <n>` — сколько сразу |
| `doctor` | осматривает компьютер, ничего не меняя: оболочки, кодировки, заглушки Python из Microsoft Store, настройки Git, политику выполнения |
| `docs [--write]` | для разработчиков: сверяет или обновляет справочник |

`--json` работает с `list`, `verify` и `doctor`. Коды возврата: 0 — всё хорошо; 1 — проверка не прошла, названную проверку нельзя запустить или файлы устарели; 2 — неверный вызов.

Проверки работают во временных папках и убирают их за собой. Системные настройки не меняются, останавливаются только свои процессы. Полный прогон занял около двух минут на загруженном компьютере: PowerShell долго запускается.

## Что оказалось неправдой

Распространённые советы и наши собственные ожидания, которые не подтвердились (пункт про npm проверен вручную, в наборе его нет):

- «Пишите `\"`, чтобы сохранить кавычки в PowerShell 5.1». Не помогает, если все пробелы внутри кавычек: `'{\"a\":\"b c\"}'` превращается в два аргумента.
- «Git Bash не запустит скрипт с CRLF». Запустит. А Linux не запустит, поэтому проверка в Git Bash ничего не доказывает.
- «`grep $'\r'` найдёт файлы с CRLF». В Git Bash без `-U` не найдёт ничего.
- «PowerShell съедает `--` в `npm run x -- --flag`». С npm 10.9.3 — нет.
- «В режиме разработчика символические ссылки создаются без прав администратора». Через `mklink` — да, через `New-Item` в 5.1 — нет.

## Как выбран порядок

Сначала идут команды, которые портят данные без ошибки. Дальше порядок примерно следует тому, сколько issues в anthropics/claude-code и openai/codex называют тему **в заголовке**: поиск GitHub 22.12.2026, открытые и закрытые, несколько ключевых слов на тему, без повторов. Таблица с числами есть в [английской версии](README.md#how-the-order-was-chosen). Это грубая оценка: многие issues описывают ошибки самих продуктов, особенно про блокировки файлов и процессы, поэтому эти темы стоят в скилле ниже.

## Ограничения

- Проверено на одном компьютере: Windows 11 сборки 26300, PowerShell 5.1, Git 2.56, Node.js 22, Python 3.14, русские кодировки. Прошли 73 проверки. Пять проверок для PowerShell 7 **не запускались**: он не был установлен. В справочнике они отмечены.
- Часть ловушек зависит от версии и настроек. Если проверка к вашему компьютеру не относится, она пишет «not run» и причину.
- Стал ли агент реже ошибаться с этим скиллом, не измерялось.
- WSL не рассматривается.

Похожий проект: [windows-powershell-agent-skill](https://github.com/LukeTsengTW/windows-powershell-agent-skill) учит писать хороший PowerShell и поддерживает разных агентов. Для длинных скриптов на PowerShell возьмите его.

На вашем компьютере утверждение неверно? Откройте issue и приложите вывод `winwise verify <имя>`.

## Лицензия

<!-- family -->
## Другие инструменты

Маленькие, без зависимостей, каждый делает одно дело.

| | |
| :- | :- |
| **Экономия токенов** | [bigreads](https://github.com/cacawaca/bigreads) · [cachebreak](https://github.com/cacawaca/cachebreak) · [codeskim](https://github.com/cacawaca/codeskim) · [ctxbill](https://github.com/cacawaca/ctxbill) · [jsonslim](https://github.com/cacawaca/jsonslim) · [schemabrief](https://github.com/cacawaca/schemabrief) · [abbench](https://github.com/cacawaca/abbench) |
| **Дизайн** | [a11ypeek](https://github.com/cacawaca/a11ypeek) · [contrastfix](https://github.com/cacawaca/contrastfix) · [darkgap](https://github.com/cacawaca/darkgap) · [design-direction](https://github.com/cacawaca/design-direction) · [huekit](https://github.com/cacawaca/huekit) · [offgrid](https://github.com/cacawaca/offgrid) · [sloplook](https://github.com/cacawaca/sloplook) · [spriteproof](https://github.com/cacawaca/spriteproof) |
| **Безопасность** | [hiddenink](https://github.com/cacawaca/hiddenink) · [redactpipe](https://github.com/cacawaca/redactpipe) · [skillguard](https://github.com/cacawaca/skillguard) · [staylane](https://github.com/cacawaca/staylane) |
| **Код и агенты** | [shiftbook](https://github.com/cacawaca/shiftbook) · [agentsync](https://github.com/cacawaca/agentsync) · [diffdesk](https://github.com/cacawaca/diffdesk) · [envgap](https://github.com/cacawaca/envgap) · [ghostimport](https://github.com/cacawaca/ghostimport) · [handoff](https://github.com/cacawaca/handoff) · [lazyscan](https://github.com/cacawaca/lazyscan) · [realapi](https://github.com/cacawaca/realapi) · [truexit](https://github.com/cacawaca/truexit) |
| **Разработка ИИ-приложений** | [anytoken](https://github.com/cacawaca/anytoken) · [fakellm](https://github.com/cacawaca/fakellm) · [jsonmend](https://github.com/cacawaca/jsonmend) · [mcpcheck](https://github.com/cacawaca/mcpcheck) · [mdchunk](https://github.com/cacawaca/mdchunk) · [minieval](https://github.com/cacawaca/minieval) · [sturdyfetch](https://github.com/cacawaca/sturdyfetch) |
| **Тексты и данные** | [csvpeek](https://github.com/cacawaca/csvpeek) · [deslop](https://github.com/cacawaca/deslop) · [i18ngap](https://github.com/cacawaca/i18ngap) · [keepaccents](https://github.com/cacawaca/keepaccents) · [readmeproof](https://github.com/cacawaca/readmeproof) · [texttraps](https://github.com/cacawaca/texttraps) · [srtcheck](https://github.com/cacawaca/srtcheck) |
<!-- /family -->

MIT
