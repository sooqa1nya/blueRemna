import { Composer } from 'gramio';
import { getPlanByTag } from '../database/sub_plans.js';
import { getUserSub } from '../database/user_sub.js';
import { remnawave } from '../services/remnawave/index.js';
import { escapeHtml } from '../utils/escape-html.js';
import { daysText } from '../utils/format.js';
import { BASE_LIMIT, GB } from '../utils/traffic-fields.js';
import { getFreeTrial } from '../database/settings.js';
import { resetFreeTrial, useFreeTrial } from '../database/users.js';
import { connectKeyboard } from '../keyboards/other.js';
import { freeTrialInfoKeyboard } from '../keyboards/free-trial.js';
import { backToMainMenuKeyboard } from '../keyboards/main.js';
import { userSubUpdate } from '../utils/userSubUpdate.js';


const UNAVAILABLE = '🚫 Пробный период доступен один раз и только тем, у кого ещё нет подписки';

export const freeTrial = new Composer({ name: 'freeTrial' })
    .callbackQuery('free_trial_info', async context => {
        const [userSub] = await getUserSub(context.from.id);
        if (context.dbuser?.trial_key || userSub) {
            return await context.editText(UNAVAILABLE, { reply_markup: backToMainMenuKeyboard });
        }

        const days = await getFreeTrial() ?? 3;
        const [plan] = await getPlanByTag('bs');
        const hosts = [...new Set([
            ...(await remnawave.getHostsByTag('bs').catch(() => undefined) ?? []),
            ...(await remnawave.getHostsByTag('default').catch(() => undefined) ?? [])
        ])];

        const text = `🎁 <b>Бесплатный пробный период на ${daysText(days)}</b>

Что вы получите:
• тариф «${escapeHtml(plan.name)}»
• ${BASE_LIMIT / GB} ГБ трафика на серверах белых списков
• обычные серверы без лимита трафика
• до 5 устройств
${hosts.length ? `\nСерверы:\n<blockquote expandable>${hosts.map(escapeHtml).join('\n')}</blockquote>\n` : ''}
Оплата и карта не нужны, списаний после окончания не будет. Пробный период даётся один раз.`;

        await context.editText(text, {
            parse_mode: 'HTML',
            reply_markup: freeTrialInfoKeyboard
        });
    })

    .callbackQuery('free_trial', async context => {
        const [userSub] = await getUserSub(context.from.id);
        if (userSub) {
            return await context.editText(UNAVAILABLE, { reply_markup: backToMainMenuKeyboard });
        }

        const trialActivated = await useFreeTrial(context.from.id);
        if (!trialActivated) {
            return await context.editText('🚫 Вы уже активировали пробную подписку', {
                reply_markup: backToMainMenuKeyboard
            });
        }

        // Выдача сабки
        try {
            await userSubUpdate(context.from.id, { days: await getFreeTrial() });
        } catch (e) {
            console.error('Ошибка free-trial => userSubUpdate', e);
            await resetFreeTrial(context.from.id);
            return await context.answerCallbackQuery('❌ Ошибка выдачи подписки, попробуйте позже');
        }

        const text = '✅ Подписка активирована\n\nНажмите «Подключиться», и бот по шагам поможет настроить VPN.';

        await context.editText(text, {
            parse_mode: 'HTML',
            link_preview_options: { is_disabled: true },
            reply_markup: connectKeyboard
        });

        try {
            await context.send(`🆓 Пробный период\n\n- Пользователь: <code>${context.from.id}</code>`, {
                chat_id: process.env.LOG_CHAT_ID!,
                parse_mode: 'HTML'
            });
        } catch { }
    });