# Карта проекта

Снимок структуры main на 14.12.2026. Файлы ниже существуют; актуальность маршрутов и серверных контрактов проверять точечно перед изменением.

## Навигация по задачам

| Задача | Начать с | Дополнительные зависимости по необходимости |
|---|---|---|
| Общая стартовая страница, вход, выход | index.html, app.js | infrastructure.js, supabase-config.js, style.css, live.css |
| Кабинет ученика, выбор и подтверждение | v9-student.js, app.js | index.html, school-accounts, фактическая схема БД |
| Кабинет методолога | v9-workspace.js | app.js, общие стили, соответствующий RPC |
| Главная, учебные годы | v9-workspace.js: academicYearsPanel, academicYearAction, renderDashboard | фактическая схема года |
| Ученики | v9-workspace.js: renderStudents, accountAction | accounts.js, v9-registry-editor.js, school-accounts |
| Классы, перевод | v9-workspace.js: renderClasses, promotionDialog, promoteClasses | v9-classes.js, v9_class_documents.sql, RPC v9_promote_classes |
| Допы | v9-workspace.js: renderElectives, editElective | v9_schedule_documents.sql, 20261221090000_v9_schedule_conflicts.sql (после создания таблиц выборов и назначений) |
| Расписание | v9-workspace.js: renderSchedule, editScheduleGroup, scheduleCommand | v9-schedule.js, v9_schedule_documents.sql, 20261221100000_v9_group_members.sql (после создания назначений и выборов) |
| Олимпиады | v9-workspace.js: renderOlympiads, olyAction | фактические RPC/таблицы назначений |
| Отчёты | v9-workspace.js: reportData, renderReports, updateReportRows | xlsx-export.js при экспорте |
| Локальный реестр .vdop, импорт/выгрузка | v9-registry-editor.js, v9-registry.js | v9-registry.html/css, xlsx-import.js, xlsx-export.js, bulk-import-ui.js |
| Системный администратор | system-admin.html, v9-system-admin.js | v9-system-admin.css, school-accounts |
| Администратор организации | organization-admin.html, v9-org-admin.js | общие административные стили, school-accounts |
| Журналы | v9-journals.js | вызывающий кабинет и серверные контракты |
| Серверные операции с учётными записями и администрирование | supabase/functions/school-accounts/index.ts | действующие RLS/RPC/схема |
| Автоматизация приёмки | tests/acceptance/, playwright.config.cjs | .github/workflows/acceptance.yml, docs/acceptance.md |
| Общий дизайн | UI_STANDARD.md, style.css, live.css | CSS соответствующей страницы |

school-accounts выше означает supabase/functions/school-accounts/index.ts. Названия функций служат поисковыми якорями, не номерами строк.

## Данные и инфраструктура

- GitHub Pages: статический клиент HTML/CSS/JS; Supabase: Auth, PostgreSQL, RLS, RPC, Edge Functions. Не читать секреты.
- supabase/migrations/: v9_class_documents.sql (v9_class_documents, v9_class_enrollments); v9_admission_without_class.sql (зачисление); v9_schedule_documents.sql (v9_electives, v9_schedule_documents, v9_schedule_groups, v9_schedule_sessions).
- Старые миграции и часть новых изменений живой БД могут отсутствовать в Git. Проверять актуальную схему перед изменениями, не выводить данные учеников.
- data.js содержит window.DOP_DATA; статус использования не подтверждён.
- accounts.html/js/css, v9-classes.html/js/css, v9-registry.html/js/css, v9-schedule.html/js/css — отдельные страницы и модули, возможны переходные сценарии; не удалять без проверки.
- check-access.html, methodologist-test.html, preview-*.png — кандидаты на проверку назначения и актуальности; не загружать содержимое автоматически.

## Документация
AGENTS.md — регламент; PROJECT_STATUS.md — состояние; UI_STANDARD.md — дизайн; PROJECT_SPEC.md — утверждённые решения с датами; docs/v9-architecture.md — ранняя архитектура и этапы. При конфликте применять более позднее явно утверждённое решение.
