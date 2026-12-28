import { getLimitExtend } from '../database/settings.js';
import { getUserSub, setLimitExtended } from '../database/user_sub.js';
import { remnawave } from '../services/remnawave/index.js';


export const extendDeviceLimit = async (userId: number) => {
    const [userSub] = await getUserSub(userId);
    if (!userSub) throw new Error(`Нет подписки у пользователя ${userId}`);

    const user = await remnawave.getUserByUserId(userSub.rw_user_id);
    if (!user) throw new Error('RemnaWave: не удалось получить пользователя');

    const limit = await getLimitExtend();
    const updated = await remnawave.updateUser({
        id: user.response.id,
        trafficLimitStrategy: 'NO_RESET',
        hwidDeviceLimit: Number(user.response.hwidDeviceLimit!) + Number(limit.devices)
    });
    if (!updated) throw new Error('RemnaWave: не удалось расширить лимит');

    try {
        await setLimitExtended(userId, true);
    } catch (error) {
        console.error('Лимит расширен, но отметка не сохранена:', userId, error);
    }
};
