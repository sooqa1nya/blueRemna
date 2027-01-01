import { getUserSub } from '../database/user_sub.js';

export const PLAN_MISMATCH_TEXT = '❌ Сначала смените тариф в меню подписки';

// true, если у пользователя уже есть подписка с другим тарифом
export const isPlanMismatch = async (userId: number, planId: string | number) => {
    const [userSub] = await getUserSub(userId);
    // С пробной подписки можно перейти сразу на любой тариф
    return !!userSub?.sub_plan_id && !userSub.is_trial && Number(userSub.sub_plan_id) !== Number(planId);
};
