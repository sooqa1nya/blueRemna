import { Composer } from 'gramio';
import { helpKeyboard, helpListOsKeyboard, helpListVpnClientsKeyboard, vpnClientData } from '../keyboards/help.js';

export const HELP_TEXT = `☀️ <b>Помощь</b>

<b>Как подключиться</b>
1. Нажмите «Подключиться» в главном меню и выберите устройство.
2. Скачайте приложение.
3. Нажмите «Подключить в Happ», выберите локацию и подключитесь.

Другое приложение: в «Моя подписка» нажмите «Скопировать ключ» и вставьте ключ в приложение.

<b>«Белые списки»</b> — отдельные серверы с лимитом трафика, который сбрасывается 1-го числа.

Если что-то не получается, напишите в поддержку.`;

export const help = new Composer({ name: 'help' })
    .callbackQuery('help', async context => {
        await context.editText(HELP_TEXT, {
            reply_markup: helpKeyboard(),
            link_preview_options: { is_disabled: true },
            parse_mode: 'HTML'
        });
    })

    .callbackQuery('list_clients', async context => {
        await context.editText(`↘️ Выберите ваше устройство`, {
            parse_mode: 'HTML',
            reply_markup: await helpListOsKeyboard()
        });
    })

    .callbackQuery(vpnClientData, async context => {
        const text = `
↘️ Выберите клиент для загрузки

После нажатия на кнопку вы перейдете на страницу загрузки клиента

<b>❗️ Мы рекомендуем использовать Happ (зелёная кнопка), но вы так же можете выбрать любое другое приложение из списка</b>
        `;

        await context.editText(text, {
            parse_mode: 'HTML',
            reply_markup: await helpListVpnClientsKeyboard(context.queryData.id)
        });
    });