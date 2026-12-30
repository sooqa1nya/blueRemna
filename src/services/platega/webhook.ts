import { FastifyInstance, FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify';
import { CallbackPayload, PaymentStatus } from './types.js';
import { getPaymentId, updatePaymentStatus } from '../../database/payment.js';
import { bot } from '../../bot.js';
import { copyWebappMenuKeyboard } from '../../keyboards/other.js';
import { backToMainMenuKeyboard } from '../../keyboards/main.js';
import { fulfillPayment } from '../../utils/fulfill-payment.js';


export const plWh: FastifyPluginAsync = async (server: FastifyInstance) => {
    server.post('/platega', async (request: FastifyRequest<{ Body: CallbackPayload; }>, reply: FastifyReply) => {
        const body = request.body;
        const [payment] = await getPaymentId(body.id);
        if (!payment) {
            await reply.code(200).send({ status: 'ok' });
            return;
        }

        if (body.status == PaymentStatus.DISPUTED) {
            await updatePaymentStatus(payment.id, 'disputed');
            await reply.code(200).send({ status: 'ok' });
            return;
        } else if (body.status == PaymentStatus.CHARGEBACKED) {
            await updatePaymentStatus(payment.id, 'chargebacked');
            await reply.code(200).send({ status: 'ok' });
            return;
        } else if (body.status == PaymentStatus.PARTIALLY_REFUNDED) {
            await updatePaymentStatus(payment.id, 'partially_refunded');
            await reply.code(200).send({ status: 'ok' });
            return;
        } else if (body.status !== PaymentStatus.CONFIRMED) {
            await reply.code(200).send({ status: 'ok' });
            return;
        }


        if (payment.status !== 'pending') {
            await reply.code(200).send({ status: 'ok' });
            return;
        }

        try {
            if (!await fulfillPayment(payment)) {
                await reply.code(200).send({ status: 'ok' });
                return;
            }
        } catch (e) {
            console.error('[plWh] Ошибка выдачи услуги', payment.id, e);
            try {
                await bot.api.sendMessage({
                    chat_id: process.env.LOG_CHAT_ID!,
                    text: `❌ Оплата получена, услуга не выдана. Платёж <code>${payment.id}</code>, пользователь <code>${payment.user_id}</code>`,
                    parse_mode: 'HTML'
                });
            } catch { }
            // Не 200, чтобы колбэк не считался обработанным
            await reply.code(500).send({ status: 'error' });
            return;
        }

        // Услуга выдана: сбой уведомлений не должен влиять на ответ
        try {
            if (payment.traffic_gb) {
                try {
                    await bot.api.sendMessage({
                        chat_id: process.env.LOG_CHAT_ID!,
                        text: `💳 Покупка трафика\n\n- Пользователь: <code>${payment.user_id}</code>\n- Сервис: <code>${payment.service}</code>\n- Объём: <code>${payment.traffic_gb} ГБ</code>\n- Цена: <code>${payment.amount}₽</code>`,
                        parse_mode: 'HTML'
                    });
                } catch { }

                await bot.api.sendMessage({
                    chat_id: payment.user_id,
                    text: `✅ Оплата за ${payment.traffic_gb} ГБ трафика получена.`,
                    reply_markup: backToMainMenuKeyboard
                });
            } else if (payment.months == 0) {
                try {
                    await bot.api.sendMessage({
                        text: `💳 Покупка доп устройств\n\n- Пользователь: <code>${payment.user_id}</code>\n- Сервис: <code>${payment.service}</code>\n- Цена: <code>${payment.amount}₽</code>`,
                        chat_id: process.env.LOG_CHAT_ID!,
                        parse_mode: 'HTML'
                    });
                } catch { }

                await bot.api.sendMessage({
                    chat_id: payment.user_id,
                    text: `✅ Дополнительные устройства добавлены, приятного пользования!`,
                    parse_mode: 'HTML',
                    reply_markup: backToMainMenuKeyboard
                });
            } else {
                try {
                    await bot.api.sendMessage({
                        chat_id: process.env.LOG_CHAT_ID!,
                        text: `💳 Покупка подписки\n\n- Пользователь: <code>${payment.user_id}</code>\n- Сервис: <code>${payment.service}</code>\n- Срок: <code>${payment.months} мес.</code>\n- Цена: <code>${payment.amount}₽</code>`,
                        parse_mode: 'HTML'
                    });
                } catch { }

                const text = `
✅ Подписка активирована

ℹ️ Подключение
 <i>- Если у вас установлен Happ, нажмите кнопку "Подключить в Happ"
 - У вас другой клиент? Нажмите кнопку "Скопировать" и добавьте ключ вручную</i>

<b>❗️ Если вы не разобрались как подключиться к VPN нажмите кнопку "Помощь с подключением" или обратитесь в поддержку</b>
`;
                await bot.api.sendMessage({
                    chat_id: payment.user_id,
                    text: text,
                    parse_mode: 'HTML',
                    reply_markup: await copyWebappMenuKeyboard('👤 Профиль', payment.user_id)
                });
            }
        } catch (e) {
            console.error('[plWh] Ошибка уведомления', payment.id, e);
        }

        await reply.code(200).send({ status: 'ok' });
    });
};