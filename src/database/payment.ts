import type { IPayment } from './types.js';
import sql from './index.js';

export const addPayment = async (userId: number, service: string, paymentId: string, amount: number, months: number, subPlanId: string | null, payload: string | null, trafficGb: number | null = null) => {
    return await sql<IPayment[]>`
        INSERT INTO payments (user_id, service, payment_id, amount, months, sub_plan_id, payload, traffic_gb)
        VALUES (${userId}, ${service}, ${paymentId}, ${amount}, ${months}, ${subPlanId}, ${payload}, ${trafficGb})
        RETURNING *
    `;
};

export const getPayment = async (id: number) => {
    return await sql<IPayment[]>`
        SELECT * FROM payments
        WHERE id = ${id}
    `;
};

export const getPaymentId = async (paymentId: string) => {
    return await sql<IPayment[]>`
        SELECT * FROM payments
        WHERE payment_id = ${paymentId}
    `;
};

export const updatePaymentStatus = async (id: number, status: IPayment["status"]) => {
    await sql<IPayment[]>`
        UPDATE payments
        SET status = ${status}
        WHERE id = ${id}
    `;
};

export const lockPaymentForProcessing = async (id: number): Promise<boolean> => {
    const result = await sql<IPayment[]>`
        UPDATE payments
        SET status = 'process'
        WHERE id = ${id} AND status = 'pending'
    `;

    return result.count > 0;
};

export const completePaymentProcessing = async (id: number): Promise<void> => {
    await sql<IPayment[]>`
        UPDATE payments
        SET status = 'paid'
        WHERE id = ${id} AND status = 'process'
    `;
};

export const revertPaymentProcessing = async (id: number): Promise<void> => {
    await sql<IPayment[]>`
        UPDATE payments
        SET status = 'pending'
        WHERE id = ${id} AND status = 'process'
    `;
};

export const getPaymentPayload = async (payload: string) => {
    return await sql<IPayment[]>`
        SELECT * FROM payments
        WHERE 
            payload = ${payload} AND
            status = 'paid'
    `;
};

export const getUserPaidPayments = async (userId: number) => {
    return await sql<IPayment[]>`
        SELECT * FROM payments
        WHERE
            user_id = ${userId} AND
            status = 'paid'
    `;
};


export const getLastStarsPayments = async (userId: number) => {
    return await sql<IPayment[]>`
        SELECT * FROM payments
        WHERE user_id = ${userId} AND service = 'Stars' AND status = 'paid'
        ORDER BY payment_time DESC, id DESC
        LIMIT 10
    `;
};

// Занимает платёж под возврат: повторное нажатие его уже не получит
export const lockPaymentForRefund = async (id: number): Promise<boolean> => {
    const result = await sql<IPayment[]>`
        UPDATE payments
        SET status = 'refunding'
        WHERE id = ${id} AND service = 'Stars' AND status = 'paid'
    `;

    return result.count > 0;
};

export const getPaymentStats = async () => {
    return await sql < { count_today: number; sum_today: string; count_week: number; sum_week: string; count_month: number; sum_month: string; count_all: number; sum_all: string; }[]> `
        SELECT
            -- За текущий день
            COUNT(*) FILTER (WHERE payment_time >= CURRENT_DATE)                          AS count_today,
            COALESCE(SUM(amount) FILTER (WHERE payment_time >= CURRENT_DATE), 0)          AS sum_today,

            -- За текущую неделю
            COUNT(*) FILTER (WHERE payment_time >= DATE_TRUNC('week', NOW()))              AS count_week,
            COALESCE(SUM(amount) FILTER (WHERE payment_time >= DATE_TRUNC('week', NOW())), 0) AS sum_week,

            -- За текущий месяц
            COUNT(*) FILTER (WHERE payment_time >= DATE_TRUNC('month', NOW()))             AS count_month,
            COALESCE(SUM(amount) FILTER (WHERE payment_time >= DATE_TRUNC('month', NOW())), 0) AS sum_month,

            -- За всё время
            COUNT(*)                                                                       AS count_all,
            COALESCE(SUM(amount), 0)                                                       AS sum_all

        FROM payments
        WHERE status = 'paid';
    `;
};