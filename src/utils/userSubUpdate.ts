import { getPlanById, getPlanByTag } from '../database/sub_plans.js';
import { getMonthPrice } from '../database/sub_prices.js';
import { createUserSub, getUserSub, updateUserSubPlanID } from '../database/user_sub.js';
import { remnawave } from '../services/remnawave/index.js';


// Если тариф сменился после выставления счёта, переводим оплаченные дни по цене текущего тарифа
const convertDays = async (days: number, fromPlanId: number, toPlanId: number) => {
    const [from] = await getMonthPrice(fromPlanId);
    const [to] = await getMonthPrice(toPlanId);
    if (!from || !to) throw new Error(`Нет месячной цены для пересчёта: ${fromPlanId} -> ${toPlanId}`);

    const ratio = (Number(from.amount) / from.days) / (Number(to.amount) / to.days);
    return Math.max(1, Math.floor(days * ratio));
};

// planId не передаётся только для пробного периода
export const userSubUpdate = async (userId: string | number, { days = 3, planId }: { days?: number; planId?: number; } = {}) => {
    const [userSub] = await getUserSub(userId);
    const currentPlanId = userSub?.sub_plan_id ? Number(userSub.sub_plan_id) : undefined;

    // У действующей подписки тариф всегда остаётся текущим
    const subPlanId = currentPlanId ?? planId ?? (await getPlanByTag('bs'))[0].id;
    if (planId && planId !== subPlanId) {
        days = await convertDays(days, planId, subPlanId);
    }

    const [plan] = await getPlanById(subPlanId);
    const internalSquads: Array<string> = [plan.internal_squad];
    if (plan.tag !== 'default') {
        const [defaultSquad] = await getPlanByTag('default');
        internalSquads.push(defaultSquad.internal_squad);
    }

    const limitStrategy = internalSquads.length > 1 ? 'MONTH' : 'NO_RESET';
    const limitBytes = internalSquads.length > 1 ? 50 * 1073741824 : 0;
    const currentDate = new Date();

    if (!userSub) {
        const profileUsername = `id${String(userId).slice(0, 2)}${currentDate.getTime()}`; // Создаем уникальный username для профиля
        currentDate.setDate(currentDate.getDate() + days);

        const user = await remnawave.createUser({
            username: profileUsername,
            status: 'ACTIVE',
            trafficLimitStrategy: limitStrategy,
            trafficLimitBytes: limitBytes,
            expireAt: currentDate.toISOString(),
            telegramId: Number(userId),
            hwidDeviceLimit: 5,
            activeInternalSquads: internalSquads,
            externalSquadUuid: await remnawave.getExternalSquad()
        });
        if (!user) throw new Error('RemnaWave: не удалось создать пользователя');

        await createUserSub(Number(userId), user.response.id, profileUsername, String(subPlanId));
        return;
    }

    const user = await remnawave.getUserByUserId(userSub.rw_user_id);
    if (!user) throw new Error('RemnaWave: не удалось получить пользователя');

    const expireDate = new Date(user.response.expireAt);
    const date = expireDate > currentDate ? expireDate : currentDate; // Если подписка не истекла, добавляем к её дате, иначе к текущей
    date.setDate(date.getDate() + days);

    const updated = await remnawave.updateUser({
        id: userSub.rw_user_id,
        trafficLimitStrategy: limitStrategy,
        trafficLimitBytes: limitBytes,
        expireAt: date.toISOString(),
        // Тариф подписки был удалён: выдаём сквады купленного
        ...(!currentPlanId && { activeInternalSquads: internalSquads })
    });
    if (!updated) throw new Error('RemnaWave: не удалось продлить подписку');

    if (!currentPlanId) await updateUserSubPlanID(Number(userId), subPlanId);
};
