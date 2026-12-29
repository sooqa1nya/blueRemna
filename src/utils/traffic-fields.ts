import type { ISubPlans } from '../database/types.js';

export const GB = 1073741824;
export const BASE_LIMIT = 50 * GB;
const RESERVE = 1 * GB;

type TrafficUser = {
    trafficLimitBytes: number;
    activeInternalSquads: Array<{ uuid: string; }>;
    userTraffic: { usedTrafficBytes: number; };
};

// Единственное место, где рассчитываются лимит трафика и сквады.
// reset: трафик только что сброшен, лимит возвращается к базовому.
export const trafficFields = (user: TrafficUser, plan: ISubPlans, plans: ISubPlans[], { reset = false } = {}) => {
    const defaultPlan = plans.find(x => x.tag === 'default');
    if (!defaultPlan) throw new Error('Не найден тариф default');

    const current = user.activeInternalSquads.map(x => x.uuid);
    // Сквады, выданные вручную, не относятся ни к одному тарифу и сохраняются
    const custom = current.filter(uuid => !plans.some(x => x.internal_squad === uuid));

    const squads = (...own: string[]) => [...new Set([...own, ...custom])];

    // MONTH для всех: у безлимитных счётчик тоже не должен копиться до перехода на тариф с лимитом
    const trafficLimitStrategy = 'MONTH' as const;

    if (plan.tag === 'default') {
        return { trafficLimitStrategy, trafficLimitBytes: 0, activeInternalSquads: squads(plan.internal_squad) };
    }

    const used = user.userTraffic.usedTrafficBytes;
    const enabled = current.includes(plan.internal_squad);
    // Увеличенный вручную лимит сохраняется до сброса трафика
    const paid = enabled && !reset ? Math.max(BASE_LIMIT, user.trafficLimitBytes) : BASE_LIMIT;

    if (used < paid) {
        return { trafficLimitStrategy, trafficLimitBytes: paid, activeInternalSquads: squads(defaultPlan.internal_squad, plan.internal_squad) };
    }

    // Лимит исчерпан: отключаем сквад тарифа и даём запас. Уже выданный запас не увеличиваем.
    const hasReserve = !enabled && user.trafficLimitBytes > used;
    return {
        trafficLimitStrategy,
        trafficLimitBytes: hasReserve ? user.trafficLimitBytes : used + RESERVE,
        activeInternalSquads: squads(defaultPlan.internal_squad)
    };
};
