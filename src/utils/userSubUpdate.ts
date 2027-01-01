import { getPlanByTag, getSubPlans } from '../database/sub_plans.js';
import { trafficFields } from './traffic-fields.js';
import { withUserLock } from './user-lock.js';
import { getMonthPrice } from '../database/sub_prices.js';
import { createUserSub, endTrial, getUserSub, updateUserSubPlanID } from '../database/user_sub.js';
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
export const userSubUpdate = (userId: string | number, options: { days?: number; planId?: number; } = {}) =>
    withUserLock(userId, () => applySubUpdate(userId, options));

const applySubUpdate = async (userId: string | number, { days = 3, planId }: { days?: number; planId?: number; }) => {
    const [userSub] = await getUserSub(userId);
    const currentPlanId = userSub?.sub_plan_id ? Number(userSub.sub_plan_id) : undefined;

    // Первая оплата после пробного периода: тариф берётся из покупки, оставшиеся дни сохраняются
    const fromTrial = !!userSub?.is_trial && !!planId;

    // У действующей платной подписки тариф всегда остаётся текущим
    const subPlanId = (fromTrial ? planId : currentPlanId) ?? planId ?? (await getPlanByTag('bs'))[0].id;
    if (planId && planId !== subPlanId) {
        days = await convertDays(days, planId, subPlanId);
    }

    const plans = await getSubPlans();
    const plan = plans.find(x => Number(x.id) === subPlanId);
    if (!plan) throw new Error(`Не найден тариф ${subPlanId}`);
    const currentDate = new Date();

    if (!userSub) {
        const fields = trafficFields({ trafficLimitBytes: 0, activeInternalSquads: [], userTraffic: { usedTrafficBytes: 0 } }, plan, plans);
        const profileUsername = `id${String(userId).slice(0, 2)}${currentDate.getTime()}`; // Создаем уникальный username для профиля
        currentDate.setDate(currentDate.getDate() + days);

        const user = await remnawave.createUser({
            username: profileUsername,
            status: 'ACTIVE',
            ...fields,
            expireAt: currentDate.toISOString(),
            telegramId: Number(userId),
            hwidDeviceLimit: 5,
            externalSquadUuid: await remnawave.getExternalSquad()
        });
        if (!user) throw new Error('RemnaWave: не удалось создать пользователя');

        await createUserSub(Number(userId), user.response.id, profileUsername, String(subPlanId), !planId);
        return;
    }

    const user = await remnawave.getUserByUserId(userSub.rw_user_id);
    if (!user) throw new Error('RemnaWave: не удалось получить пользователя');

    const expireDate = new Date(user.response.expireAt);
    const date = expireDate > currentDate ? expireDate : currentDate; // Если подписка не истекла, добавляем к её дате, иначе к текущей
    date.setDate(date.getDate() + days);

    const updated = await remnawave.updateUser({
        id: userSub.rw_user_id,
        ...trafficFields(user.response, plan, plans),
        expireAt: date.toISOString()
    });
    if (!updated) throw new Error('RemnaWave: не удалось продлить подписку');

    if (fromTrial) {
        // Дни уже выданы: ошибка базы не должна приводить к повторной выдаче
        try {
            await endTrial(Number(userId), subPlanId);
        } catch (error) {
            console.error('Не удалось завершить пробный период', userId, error);
        }
    } else if (!currentPlanId) {
        await updateUserSubPlanID(Number(userId), subPlanId);
    }
};
