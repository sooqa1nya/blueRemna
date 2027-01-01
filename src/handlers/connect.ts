import { CallbackData, Composer, InlineKeyboard } from 'gramio';
import { getAllOs } from '../database/operating_systems.js';
import { getUserSub } from '../database/user_sub.js';
import { getVpnClientsByOs } from '../database/vpn_clients.js';
import { supportKeyboard } from '../keyboards/main.js';
import { backKeyboard, copyLinkKeyboard, importHappKeyboard } from '../keyboards/other.js';
import { remnawave } from '../services/remnawave/index.js';


const connectOsData = new CallbackData('connect_os')
    .number('id');

const getSubUrl = async (userId: number) => {
    const [userSub] = await getUserSub(userId);
    if (!userSub) return;
    const user = (await remnawave.getUserByUserId(userSub.rw_user_id))?.response;
    return user && new Date(user.expireAt) > new Date() ? user.subscriptionUrl : undefined;
};

const NO_SUB = '❌ Нет активной подписки';

export const connect = new Composer({ name: 'connect' })
    .callbackQuery('connect', async context => {
        if (!await getSubUrl(context.from.id)) {
            return await context.answerCallbackQuery(NO_SUB);
        }

        const keyboard = new InlineKeyboard().columns(1);
        for (const os of await getAllOs()) {
            keyboard.text(os.name, connectOsData.pack({ id: os.id }));
        }

        await context.editText('📲 Выберите ваше устройство', {
            reply_markup: keyboard.combine(backKeyboard('main_menu'))
        });
    })

    .callbackQuery(connectOsData, async context => {
        const url = await getSubUrl(context.from.id);
        if (!url) return await context.answerCallbackQuery(NO_SUB);

        const clients = (await getVpnClientsByOs(context.queryData.id)).filter(x => x.link);
        const client = clients.find(x => /happ/i.test(x.name)) ?? clients[0];

        const keyboard = new InlineKeyboard();
        if (client) keyboard.url(`1. Скачать ${client.name}`, client.link, { style: 'primary' }).row();
        keyboard.combine(importHappKeyboard(url)).row()
            .text('✅ Всё работает', 'main_menu')
            .text('Не получилось', 'connect_fail').row()
            .combine(backKeyboard('connect'));

        await context.editText('1️⃣ Скачайте и установите приложение.\n2️⃣ Вернитесь сюда и нажмите «Подключить в Happ».\n3️⃣ Выберите локацию и нажмите кнопку подключения.', {
            reply_markup: keyboard
        });
    })

    .callbackQuery('connect_fail', async context => {
        const url = await getSubUrl(context.from.id);
        if (!url) return await context.answerCallbackQuery(NO_SUB);

        await context.editText('🛠 Добавьте подписку вручную: скопируйте ключ и вставьте его в приложении. Если не поможет, напишите в поддержку.', {
            reply_markup: new InlineKeyboard()
                .combine(copyLinkKeyboard(url)).row()
                .text('Другие приложения', 'list_clients').row()
                .combine(supportKeyboard).row()
                .combine(backKeyboard('connect'))
        });
    });
