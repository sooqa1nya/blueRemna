import { getSubPlans } from '../database/sub_plans.js';
import { getUserSub, setTrafficPeriod } from '../database/user_sub.js';
import { remnawave } from '../services/remnawave/index.js';
import { currentPeriod, isPackExpired, trafficFields, withPack } from './traffic-fields.js';
import { withUserLock } from './user-lock.js';


// Можно ли сейчас продать пользователю пакет трафика
export const canBuyTraffic = async (userId: number): Promise<boolean> => {
    const [userSub] = await getUserSub(userId);
    if (!userSub?.sub_plan_id) return false;

    const plan = (await getSubPlans()).find(x => Number(x.id) === Number(userSub.sub_plan_id));
    if (!plan || plan.tag === 'default') return false;

    const user = (await remnawave.getUserByUserId(userSub.rw_user_id))?.response;
    return !!user && (user.status === 'ACTIVE' || user.status === 'LIMITED') && new Date(user.expireAt) > new Date();
};

// false: у пользователя больше нет тарифа с лимитом, пакет выдавать некуда
export const addTraffic = (userId: number, gb: number): Promise<boolean> =>
    withUserLock(userId, async () => {
        const [userSub] = await getUserSub(userId);
        if (!userSub?.sub_plan_id) return false;

        const plans = await getSubPlans();
        const plan = plans.find(x => Number(x.id) === Number(userSub.sub_plan_id));
        if (!plan || plan.tag === 'default') return false;

        const user = (await remnawave.getUserByUserId(userSub.rw_user_id))?.response;
        if (!user) throw new Error('RemnaWave: не удалось получить пользователя');

        const reset = isPackExpired(userSub.traffic_period, user.lastTrafficResetAt);
        const fields = withPack(trafficFields(user, plan, plans, { reset }), user, plan, gb);

        // Период пишется до выдачи: иначе сбой базы оставил бы пакет без срока сгорания
        await setTrafficPeriod(userId, currentPeriod());
        const updated = await remnawave.updateUser({ id: userSub.rw_user_id, ...fields });
        if (!updated) {
            await setTrafficPeriod(userId, userSub.traffic_period);
            throw new Error('RemnaWave: не удалось добавить трафик');
        }
        return true;
    });
