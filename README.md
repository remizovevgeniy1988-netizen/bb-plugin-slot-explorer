# bb-plugin-slot-explorer

Плагин заполняет все 25 точек встраивания (слотов) главного окна bb из Plugin Guide —
в том же порядке, в каком они перечислены в `app-shell.surfaces` встроенного гида.
Каждый слот рисует компактный бейдж `[#N] slot-id · индикатор` и может быть
включён/выключен отдельно на странице настроек плагина.

## Файлы

- `slots.ts` — каталог 25 слотов, хранилище переключателей в `localStorage`
  (`bb.plugin.slot-explorer.enabled.v1`), уведомления об изменениях.
- `app.tsx` — все 25 регистраций, компоненты-бейджи, страница настроек.
- `server.ts` — минимальная серверная точка входа (состояние целиком на клиенте).
- `package.json`, `tsconfig.json` — манифест и конфигурация сборки.

## Сборка и установка

```bash
cd /home/ref/projects/MIPC/bb-plugin-slot-explorer
npx tsc --noEmit
bb plugin build .
bb plugin install . --yes      # или bb plugin reload slot-explorer после правок
```

## Где открыть настройки

- **Settings → Installed plugins → Slot Explorer** (`app.slots.settingsSection`) —
  список из 25 слотов с описанием места на экране и переключателями, кнопки
  **Enable all 25** / **Disable all**.
- Отдельная страница в сайдбаре: **Slot Explorer** (`app.slots.navPanel`,
  `/plugins/slot-explorer/slot-explorer`).
- Быстрый переход: иконка **Slot Explorer** в футере сайдбара.

Состояние сохраняется в `localStorage` и применяется мгновенно без перезагрузки.

## Эксклюзивные слоты

Слоты #1, #5, #7, #20 и #23 — эксклюзивные (замещают собственное рендер-дерево bb).
Там, где bb передаёт компонент `Original` (#1, #13, #15, #20, #23), плагин
передаёт рендер ему, добавляя только бейдж. #5 и #7 показывают минимальные,
но рабочие версии (список потоков остаётся кликабельным, заголовок потока
остаётся видимым). Вернуть собственный провайдер bb можно в Settings → Appearance
(`sidebar.threadListProvider`, `sidebar.navigationProvider`,
`threadHeader.titleProvider` и др.).

## Слот #21 (browser-toolbar)

Слот #21 нельзя проверить в headless-сессии: он живёт на панели инструментов
вкладки Browser, которую создаёт только интеграция bb с desktop-браузером.
Такой вкладки здесь нет, поэтому `scripts/verify-context.cjs` честно пишет
`no browser tab in this session`. Регистрация слота проверена юнит-тестом в
`tests/slots.test.tsx` — как и регистрации остальных 24 слотов — поэтому
§21 остаётся покрытым тестом, хотя живого прогона в этой среде нет.

## Подвижная граница навигации и диалогов

Content script #25 (`slot-25-nav-split`) добавляет линию под секцией
`sidebar-navigation` в сайдбаре. Перетащите её вверх или вниз, чтобы изменить
высоту навигации и списка диалогов; значение сохраняется в `localStorage`
(`bb.plugin.slot-explorer.nav-split-height.v1`). Если выключить слот #1,
линия исчезает.

## Лицензия

MIT — см. [LICENSE](LICENSE).
