import { code, customEmoji, format, InlineKeyboard } from 'gramio';
import { bot } from '../bot.js';
import { getSubPlans } from '../database/sub_plans.js';
import { claimTrafficWarning, getAllUserSubs, getUserSub, setTrafficPeriod } from '../database/user_sub.js';
import { remnawave } from '../services/remnawave/index.js';
import { BASE_LIMIT, currentPeriod, GB, isPackExpired, trafficFields, trafficState } from './traffic-fields.js';
import { withUserLock } from './user-lock.js';


type Change = 'disabled' | 'restored' | 'low' | null;

// Приводит лимит и сквады пользователя в RemnaWave к правильному состоянию
export const syncTraffic = (userId: string | number, { reset = false } = {}): Promise<Change> =>
    withUserLock(userId, async () => {
        const [userSub] = await getUserSub(userId);
        if (!userSub?.sub_plan_id) return null;

        const rw = await remnawave.getUserByUserId(userSub.rw_user_id);
        if (!rw) throw new Error('RemnaWave: не удалось получить пользователя');
        const user = rw.response;
        if (user.status !== 'ACTIVE' && user.status !== 'LIMITED') return null;

        const plans = await getSubPlans();
        const plan = plans.find(x => Number(x.id) === Number(userSub.sub_plan_id));
        if (!plan) return null;

        // С купленным пакетом лимит возвращается к базовому только после ежемесячного сброса
        const due = userSub.traffic_period ? isPackExpired(userSub.traffic_period, user.lastTrafficResetAt) : reset;
        const fields = trafficFields(user, plan, plans, { reset: due });
        const current = user.activeInternalSquads.map(x => x.uuid);
        const same = fields.trafficLimitBytes === user.trafficLimitBytes
            && fields.trafficLimitStrategy === user.trafficLimitStrategy
            && fields.activeInternalSquads.length === current.length
            && fields.activeInternalSquads.every(x => current.includes(x));
        // Предупреждение о 90%: по одному на каждый лимит в месяце
        const warnIfLow = async (state: typeof user): Promise<Change> => {
            if (trafficState(state, plan) !== 'low') return null;
            const key = `${currentPeriod()}:${Math.round(state.trafficLimitBytes / GB)}`;
            return await claimTrafficWarning(Number(userId), key) ? 'low' : null;
        };

        if (same) {
            if (due && userSub.traffic_period) await setTrafficPeriod(Number(userId), null);
            return warnIfLow(user);
        }

        const updated = await remnawave.updateUser({ id: userSub.rw_user_id, ...fields });
        if (!updated) throw new Error('RemnaWave: не удалось обновить трафик');
        if (due && userSub.traffic_period) await setTrafficPeriod(Number(userId), null);

        // Сброс был отключён, а лимит исчерпан: счётчик сам обнулится только 1-го числа
        if (plan.tag !== 'default' && user.trafficLimitStrategy === 'NO_RESET' && user.userTraffic.usedTrafficBytes >= BASE_LIMIT) {
            try {
                await bot.api.sendMessage({
                    chat_id: process.env.LOG_CHAT_ID!,
                    text: format`⚠️ У пользователя ${code`${String(userId)}`} был отключён сброс трафика. Проверьте, нужно ли сбросить трафик вручную.`
                });
            } catch { }
        }

        if (plan.tag === 'default') return null;
        const wasEnabled = current.includes(plan.internal_squad);
        const isEnabled = fields.activeInternalSquads.includes(plan.internal_squad);
        if (wasEnabled === isEnabled) {
            return warnIfLow({
                ...user,
                trafficLimitBytes: fields.trafficLimitBytes,
                activeInternalSquads: fields.activeInternalSquads.map(uuid => ({ uuid })) as typeof user.activeInternalSquads
            });
        }
        return isEnabled ? 'restored' : 'disabled';
    });

export const notifyTraffic = async (userId: string | number, change: Change) => {
    if (!change) return;

    const texts = {
        disabled: format`${customEmoji('⚠️', '5283024492380073731')} Достигнут лимит трафика у тарифа "Белые списки", сервера входящие в тариф отключены. Вы можете докупить трафик или дождаться сброса 1-го числа.`,
        low: format`${customEmoji('⚠️', '5283024492380073731')} Использовано более 90% трафика тарифа "Белые списки". Трафик скоро закончится.`,
        restored: format`${customEmoji('✅', '5282937545062136804')} Лимит трафика обновлён, сервера тарифа "Белые списки" снова доступны.`
    };

    await bot.api.sendMessage({
        chat_id: Number(userId),
        text: texts[change],
        ...(change !== 'restored' && { reply_markup: new InlineKeyboard().text('Докупить трафик', 'buy_traffic', { icon_custom_emoji_id: '5303011736872332979' }) })
    });
};

// Подстраховка на случай потерянных вебхуков
export const syncAllTraffic = async () => {
    for (const sub of await getAllUserSubs()) {
        try {
            await notifyTraffic(sub.id, await syncTraffic(sub.id));
        } catch (error) {
            console.error('[syncTraffic]', sub.id, error);
        }
    }
};

export const startTrafficSync = (intervalMs = 60 * 60 * 1000) => {
    let running = false;
    const run = async () => {
        if (running) return;
        running = true;
        try {
            await syncAllTraffic();
        } catch (error) {
            console.error('[syncTraffic]', error);
        } finally {
            running = false;
        }
    };
    void run();
    setInterval(run, intervalMs);
};
