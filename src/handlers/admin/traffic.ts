import { Composer, InlineKeyboard } from 'gramio';
import { getUserSub } from '../../database/user_sub.js';
import {
    aConfirmTrafficData,
    aConfirmTrafficKeyboard,
    aGrantTrafficData,
    aResetTrafficData,
    aTrafficPacksData,
    aTrafficPacksKeyboard,
    aUserSubData
} from '../../keyboards/admin.js';
import { remnawave } from '../../services/remnawave/index.js';
import { addTraffic } from '../../utils/add-traffic.js';
import { safeEdit } from '../../utils/safe-edit.js';
import { syncTraffic } from '../../utils/sync-traffic.js';
import { GB, TRAFFIC_PACKS } from '../../utils/traffic-fields.js';


// Защита от двойного нажатия, пока операция выполняется
const inProgress = new Set<string>();

const backToSub = (userId: string) => new InlineKeyboard().text('К подписке', aUserSubData.pack({ i: userId }), { icon_custom_emoji_id: '5303011736872332979' });

const apply = async (userId: string, gb: number): Promise<string> => {
    const [userSub] = await getUserSub(userId);
    if (!userSub) return '❌ У пользователя нет подписки';

    if (gb === 0) {
        if (!await remnawave.resetUserTraffic(userSub.rw_user_id)) return '❌ Не удалось сбросить трафик';
        try {
            await syncTraffic(userId, { reset: true });
        } catch (error) {
            // Трафик уже сброшен, лимит поправит ежечасная сверка
            console.error('[admin-traffic] sync', userId, error);
        }
    } else if (!await addTraffic(Number(userId), gb)) {
        return '❌ У тарифа пользователя нет лимита трафика';
    }

    const user = (await remnawave.getUserByUserId(userSub.rw_user_id).catch(() => undefined))?.response;
    const state = user
        ? `\n📶 Расход: ${(user.userTraffic.usedTrafficBytes / GB).toFixed(1)} из ${user.trafficLimitBytes ? (user.trafficLimitBytes / GB).toFixed(1) + ' ГБ' : '∞'}`
        : '';
    return (gb === 0 ? '✅ Трафик сброшен' : `✅ Выдано ${gb} ГБ`) + state;
};

export const trafficAdmin = new Composer({ name: 'admin-traffic' })
    .callbackQuery(aTrafficPacksData, async context => {
        await context.answerCallbackQuery();
        await context.editText('📶 Выберите пакет трафика. Он действует до сброса 1-го числа.', {
            reply_markup: aTrafficPacksKeyboard(context.queryData.userId)
        });
    })
    .callbackQuery(aGrantTrafficData, async context => {
        const { userId, gb } = context.queryData;
        await context.answerCallbackQuery();
        await context.editText(`Выдать пользователю ${userId} пакет ${gb} ГБ?`, {
            reply_markup: aConfirmTrafficKeyboard(userId, gb)
        });
    })
    .callbackQuery(aResetTrafficData, async context => {
        const { userId } = context.queryData;
        await context.answerCallbackQuery();
        await context.editText(`Сбросить израсходованный трафик пользователя ${userId}?`, {
            reply_markup: aConfirmTrafficKeyboard(userId, 0)
        });
    })
    .callbackQuery(aConfirmTrafficData, async context => {
        const { userId, gb } = context.queryData;
        if ((gb !== 0 && !TRAFFIC_PACKS[gb]) || inProgress.has(userId)) {
            return await context.answerCallbackQuery('⏳ Операция уже выполняется');
        }
        inProgress.add(userId);

        try {
            await context.answerCallbackQuery('⏳ Выполняю...').catch(() => { });
            await safeEdit(context, '⏳ Выполняю...');

            let text: string;
            try {
                text = await apply(userId, gb);
            } catch (error) {
                console.error('[admin-traffic]', userId, gb, error);
                text = '❌ Ошибка. Проверьте трафик пользователя в панели перед повтором.';
            }
            await safeEdit(context, text, { reply_markup: backToSub(userId) });

            if (!text.startsWith('✅')) return;
            const log = `🛠 ${gb === 0 ? 'Сброс трафика' : `Выдача ${gb} ГБ`}\n\n- Пользователь: ${userId}\n- Админ: ${context.from.id}`;
            await context.send(log, { chat_id: process.env.LOG_CHAT_ID! }).catch(() => { });
            // О сбросе пользователю сообщает вебхук панели
            if (gb !== 0) {
                await context.send(`🎁 Вам добавлено ${gb} ГБ трафика тарифа "Белые списки". Пакет действует до 1-го числа.`, { chat_id: Number(userId) }).catch(() => { });
            }
        } finally {
            inProgress.delete(userId);
        }
    });
