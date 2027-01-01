import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { bot } from '../../bot.js';
import { getPaymentId } from '../../database/payment.js';
import type { IPayment } from '../../database/types.js';
import { backToMainMenuKeyboard } from '../../keyboards/main.js';
import { connectKeyboard } from '../../keyboards/other.js';
import { fulfillPayment } from '../../utils/fulfill-payment.js';


// Подпись: HMAC-SHA256 от тела запроса, ключ: SHA-256 от токена приложения
const isSignatureValid = (body: Buffer, signature: unknown) => {
    const token = process.env.CRYPTO_BOT_TOKEN;
    if (!token || typeof signature !== 'string') return false;

    const expected = createHmac('sha256', createHash('sha256').update(token).digest()).update(body).digest();
    const received = Buffer.from(signature, 'hex');
    return received.length === expected.length && timingSafeEqual(received, expected);
};

const log = (text: string) => bot.api.sendMessage({ chat_id: process.env.LOG_CHAT_ID!, text, parse_mode: 'HTML' }).catch(() => { });

const notify = async (payment: IPayment) => {
    const isSub = !payment.traffic_gb && payment.months > 0;
    const type = payment.traffic_gb ? `Трафик ${payment.traffic_gb} ГБ` : isSub ? `Подписка ${payment.months} мес.` : 'Доп. устройства';
    const text = payment.traffic_gb
        ? `✅ Оплата получена. Добавлено ${payment.traffic_gb} ГБ трафика.`
        : isSub ? '✅ Оплата получена, подписка активирована. Нажмите «Подключиться».' : '✅ Оплата получена, дополнительные устройства добавлены.';

    await bot.api.sendMessage({ chat_id: payment.user_id, text, reply_markup: isSub ? connectKeyboard : backToMainMenuKeyboard }).catch(() => { });
    await log(`💳 Оплата\n\n- Пользователь: <code>${payment.user_id}</code>\n- Сервис: <code>CryptoBot</code>\n- Покупка: <code>${type}</code>\n- Цена: <code>${payment.amount}₽</code>`);
};

export const cbWh = async (server: FastifyInstance) => {
    // Для проверки подписи нужно тело в исходном виде. Действует только внутри этого плагина.
    server.removeContentTypeParser('application/json');
    server.addContentTypeParser('application/json', { parseAs: 'buffer' }, (_request, body, done) => done(null, body));

    server.post('/cryptobot', async (request, reply) => {
        const body = request.body as Buffer;
        if (!Buffer.isBuffer(body) || !isSignatureValid(body, request.headers['crypto-pay-api-signature'])) {
            return reply.code(401).send({ status: 'unauthorized' });
        }

        const update = JSON.parse(body.toString('utf8')) as { update_type?: string; payload?: { invoice_id?: number; status?: string; }; };
        if (update.update_type !== 'invoice_paid' || update.payload?.status !== 'paid') {
            return reply.code(200).send({ status: 'ok' });
        }

        const [payment] = await getPaymentId(String(update.payload.invoice_id));
        if (!payment || payment.service !== 'CryptoBot') {
            return reply.code(200).send({ status: 'ok' });
        }

        try {
            // 'credited' сопровождается отдельным сообщением, false: счёт уже обработан
            if (await fulfillPayment(payment) === 'done') await notify(payment);
        } catch (error) {
            // Счёт остаётся в pending. Автоматический повтор не просим, чтобы не выдать услугу дважды.
            console.error('[cbWh]', payment.id, error);
            await log(`❌ Оплата получена, услуга не выдана. Платёж <code>${payment.id}</code>, пользователь <code>${payment.user_id}</code>`);
        }

        return reply.code(200).send({ status: 'ok' });
    });
};
