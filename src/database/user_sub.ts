import sql from './index.js';
import { IUserSub } from './types.js';


export const createUserSub = async (id: number, rwId: number, username: string, subPlanId: string, isTrial = false): Promise<void> => {
    await sql`
        INSERT INTO user_sub (id, rw_user_id, username, sub_plan_id, is_trial)
        VALUES (${id}, ${rwId}, ${username}, ${subPlanId}, ${isTrial})
    `;
};

// Пробная подписка стала платной на выбранном тарифе
export const endTrial = async (userId: number, planId: number) => {
    await sql`
        UPDATE user_sub
        SET is_trial = FALSE, sub_plan_id = ${planId}
        WHERE id = ${userId}
    `;
};

export const getUserSub = async (userId: string | number) => {
    return await sql<IUserSub[]>`
        SELECT * FROM user_sub
        WHERE id = ${userId}
    `;
};

// Месяц (YYYY-MM), в котором куплен действующий пакет трафика
export const setTrafficPeriod = async (userId: number, period: string | null) => {
    await sql`
        UPDATE user_sub
        SET traffic_period = ${period}
        WHERE id = ${userId}
    `;
};

// true, если такое предупреждение ещё не отправлялось
export const claimTrafficWarning = async (userId: number, key: string): Promise<boolean> => {
    const result = await sql`
        UPDATE user_sub
        SET traffic_warned = ${key}
        WHERE id = ${userId} AND traffic_warned IS DISTINCT FROM ${key}
        RETURNING id
    `;
    return result.length > 0;
};

export const getAllUserSubs = async () => {
    return await sql<IUserSub[]>`
        SELECT * FROM user_sub
    `;
};

export const getUserSubRwId = async (userId: string | number) => {
    return await sql<IUserSub[]>`
        SELECT * FROM user_sub
        WHERE rw_user_id = ${userId}
    `;
};

export const setLimitExtended = async (userId: number, limitExtended: boolean) => {
    await sql`
        UPDATE user_sub
        SET is_limit_extended = ${limitExtended}
        WHERE id = ${userId}    
    `;
};

export const claimLimitExtended = async (userId: number): Promise<boolean> => {
    const result = await sql`
        UPDATE user_sub
        SET is_limit_extended = TRUE
        WHERE id = ${userId} AND is_limit_extended IS NOT TRUE
        RETURNING id
    `;
    return result.length > 0;
};

export const updateUserSubPlanID = async (userId: number, newPlanId: number) => {
    await sql`
        UPDATE user_sub
        SET sub_plan_id = ${newPlanId}
        WHERE id = ${userId}    
    `;
};