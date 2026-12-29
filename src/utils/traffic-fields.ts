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

export const TRAFFIC_PACKS: Record<number, number> = { 10: 50, 25: 100, 50: 150 };

export const currentPeriod = (date = new Date()) => date.toISOString().slice(0, 7);

// Панель сбрасывает трафик 1-го числа
export const nextResetDate = (now = new Date()) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));

// Пакет сгорает после сброса в следующем месяце. Ручной сброс в том же месяце пакет не отменяет.
export const isPackExpired = (period: string | null, lastResetAt: string | Date | null | undefined) =>
    !!period && !!lastResetAt && currentPeriod(new Date(lastResetAt)) > period;

// Добавляет пакет к рассчитанным полям. Если лимит исчерпан, пакет считается от текущего расхода.
export const withPack = (fields: ReturnType<typeof trafficFields>, user: TrafficUser, plan: ISubPlans, gb: number) => {
    const enabled = fields.activeInternalSquads.includes(plan.internal_squad);
    return {
        ...fields,
        trafficLimitBytes: (enabled ? fields.trafficLimitBytes : user.userTraffic.usedTrafficBytes) + gb * GB,
        activeInternalSquads: [...new Set([...fields.activeInternalSquads, plan.internal_squad])]
    };
};

export const trafficState = (user: TrafficUser, plan: ISubPlans): 'ok' | 'low' | 'out' => {
    if (plan.tag === 'default') return 'ok';

    const used = user.userTraffic.usedTrafficBytes;
    const limit = user.trafficLimitBytes;
    const enabled = user.activeInternalSquads.some(x => x.uuid === plan.internal_squad);

    if ((limit > 0 && enabled && used >= limit) || (!enabled && used >= BASE_LIMIT)) return 'out';
    return limit > 0 && used >= limit * 0.9 ? 'low' : 'ok';
};
