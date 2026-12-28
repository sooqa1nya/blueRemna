import { Composer, InlineKeyboard } from 'gramio';
import { addPayment, getPaymentId } from '../database/payment.js';
import { backToMainMenuKeyboard } from '../keyboards/main.js';
import { checkPaymentData } from '../keyboards/sub-payment.js';
import { extendCheckPaymentData } from '../keyboards/active-keys.js';
import { getLimitExtend } from '../database/settings.js';
import { findUser } from '../database/users.js';
import { finalPrice } from '../utils/final-price.js';
import { getPriceById } from '../database/sub_prices.js';
import { getUserSub } from '../database/user_sub.js';
import { copyWebappMenuKeyboard } from '../keyboards/other.js';
import { fulfillPayment } from '../utils/fulfill-payment.js';
import { isPlanMismatch, PLAN_MISMATCH_TEXT } from '../utils/plan-mismatch.js';


type StarsPayload = { e: boolean; priceId?: number; };

export const starsPayment = new Composer({ name: 'starsPayment' })
    .on('pre_checkout_query', async context => {
        const payload: StarsPayload = JSON.parse(context.invoicePayload);
        let error: string | undefined;

        if (payload.e) {
            const [userSub] = await getUserSub(context.from.id);
            if (!userSub) error = 'Подписка не найдена';
            else if (userSub.is_limit_extended) error = 'Лимит устройств уже расширен';
            else {
                const limit = await getLimitExtend();
                const amount = Math.round(Number(limit.price) / Number(process.env.STARS_COEFFICIENT));
                if (context.totalAmount !== amount) error = 'Цена изменилась, создайте новый счёт';
            }
        } else {
            const [price] = payload.priceId ? await getPriceById(payload.priceId) : [];
            if (!price) error = 'Тариф больше недоступен';
            else if (await isPlanMismatch(context.from.id, price.plan_id)) error = PLAN_MISMATCH_TEXT;
            else {
                const user = await findUser(context.from.id);
                const amount = Number(await finalPrice(String(price.amount), user?.sale ?? 0, true));
                if (context.totalAmount !== amount) error = 'Цена изменилась, создайте новый счёт';
            }
        }

        await context.answerPreCheckoutQuery(error ? { ok: false, error_message: error } : { ok: true });
    })
    .on('successful_payment', async context => {
        if (!context.hasFrom() || !context.successfulPayment) {
            return;
        }

        const payload: StarsPayload = JSON.parse(context.successfulPayment.invoicePayload);
        const { telegramPaymentChargeId: chargeId, totalAmount } = context.successfulPayment;

        // Повторная доставка того же апдейта
        const [existing] = await getPaymentId(chargeId);
        if (existing) return;

        const [price] = !payload.e && payload.priceId ? await getPriceById(payload.priceId) : [];
        if (!payload.e && !price) {
            console.error('[stars-payment] не найдена цена подписки', context.from.id, chargeId, payload);
            await context.send('❌ Ошибка выдачи подписки, обратитесь в поддержку');
            return;
        }

        // months = 0 означает расширение лимита устройств
        const [payment] = await addPayment(
            context.from.id,
            'Stars',
            chargeId,
            totalAmount * Number(process.env.STARS_COEFFICIENT!),
            price?.months ?? 0,
            price?.plan_id ?? null,
            context.dbuser?.payload || null
        );

        try {
            await context.send(`💳 ${payload.e ? 'Покупка доп устройств' : 'Покупка подписки'}\n\n- Пользователь: <code>${context.from.id}</code>\n- Сервис: <code>Stars</code>${price ? `\n- Срок: <code>${price.months} мес.</code>` : ''}\n- Цена: <code>${totalAmount} Stars</code>`, {
                chat_id: process.env.LOG_CHAT_ID!,
                parse_mode: 'HTML'
            });
        } catch { }

        try {
            await fulfillPayment(payment);
        } catch (e) {
            console.error('Ошибка stars-payment => fulfillPayment', payment.id, e);
            const data = payload.e ? extendCheckPaymentData : checkPaymentData;
            await context.send('❌ Оплата получена, но выдать услугу не удалось. Повторно платить не нужно: нажмите кнопку позже или обратитесь в поддержку.', {
                reply_markup: new InlineKeyboard().text('Повторить выдачу', data.pack({ paymentId: payment.id }))
            });
            return;
        }

        if (payload.e) {
            await context.send(`✅ Дополнительные устройства добавлены, приятного пользования!`, { reply_markup: backToMainMenuKeyboard });
            return;
        }

        const text = `
✅ Подписка активирована

ℹ️ Подключение
 <i>- Если у вас установлен Happ, нажмите кнопку "Подключить в Happ"
 - У вас другой клиент? Нажмите кнопку "Скопировать" и добавьте ключ вручную</i>

<b>❗️ Если вы не разобрались как подключиться к VPN нажмите кнопку "Помощь с подключением" или обратитесь в поддержку</b>
        `;

        await context.send(text, {
            parse_mode: 'HTML',
            reply_markup: await copyWebappMenuKeyboard('👤 Профиль', String(context.from.id))
        });
    });
