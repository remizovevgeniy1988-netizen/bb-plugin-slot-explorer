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
