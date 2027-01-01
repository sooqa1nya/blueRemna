import { Composer } from 'gramio';
import { addPayment, getPayment } from '../database/payment.js';
import { debitRefBalance, updateRefBalance } from '../database/users.js';
import * as keyboard from '../keyboards/index.js';
import { cryptoBot } from '../services/crypto-bot/index.js';
import { platega } from '../services/platega/index.js';
import { addTraffic, canBuyTraffic } from '../utils/add-traffic.js';
import { fulfillPayment } from '../utils/fulfill-payment.js';
import { isPaymentPaid } from '../utils/is-payment-paid.js';
import { nextResetDate, TRAFFIC_PACKS } from '../utils/traffic-fields.js';


const UNAVAILABLE = '🚫 Докупка трафика сейчас недоступна';
const resetDate = () => nextResetDate().toLocaleDateString('ru-RU', { timeZone: 'UTC' });
const successText = (gb: number) => `✅ Добавлено ${gb} ГБ трафика. Пакет действует до ${resetDate()}.`;

export const traffic = new Composer({ name: 'traffic' })
    .callbackQuery('buy_traffic', async context => {
        if (!await canBuyTraffic(context.from.id)) {
            return await context.answerCallbackQuery(UNAVAILABLE);
        }
        await context.answerCallbackQuery();

        await context.editText(`<b>📶 Докупить трафик</b>\n\nПакет действует разово до ${resetDate()}. После сброса лимит вернётся к 50 ГБ, неиспользованный остаток сгорит.`, {
            parse_mode: 'HTML',
            reply_markup: keyboard.trafficPacksKeyboard()
        });
    })

    .callbackQuery(keyboard.trafficPackData, async context => {
        const { gb } = context.queryData;
        if (!TRAFFIC_PACKS[gb] || !await canBuyTraffic(context.from.id)) {
            return await context.answerCallbackQuery(UNAVAILABLE);
        }
        await context.answerCallbackQuery();

        await context.editText(`📶 ${gb} ГБ — ${TRAFFIC_PACKS[gb]}₽\n📆 Действует до ${resetDate()}\n\nВыберите способ оплаты:`, {
            reply_markup: keyboard.trafficPaymentMethodKeyboard(gb, Number(context.dbuser!.ref_balance))
        });
    })

    .callbackQuery(keyboard.trafficPayData, async context => {
        const { gb, method } = context.queryData;
        const price = TRAFFIC_PACKS[gb];
        if (!price || !await canBuyTraffic(context.from.id)) {
            return await context.answerCallbackQuery(UNAVAILABLE);
        }
        const fail = () => context.answerCallbackQuery('❌ Ошибка при создании счета. Попробуйте позже.');

        if (method === 'ref') {
            if (!await debitRefBalance(context.from.id, price, context.dbuser!.ref_balance)) {
                return await context.answerCallbackQuery('❌ Недостаточно средств или баланс изменился');
            }
            try {
                if (!await addTraffic(context.from.id, gb)) throw new Error('Нет тарифа с лимитом');
            } catch (error) {
                console.error('[traffic] оплата балансом', context.from.id, error);
                await updateRefBalance(context.from.id, price);
                return await context.answerCallbackQuery('❌ Не получилось, деньги возвращены на баланс');
            }
            try {
                await context.send(`💳 Покупка трафика\n\n- Пользователь: <code>${context.from.id}</code>\n- Сервис: <code>Баланс бота</code>\n- Объём: <code>${gb} ГБ</code>\n- Цена: <code>${price}₽</code>`, {
                    chat_id: process.env.LOG_CHAT_ID!,
                    parse_mode: 'HTML'
                });
            } catch { }
            return await context.editText(successText(gb), { reply_markup: keyboard.backKeyboard('user_sub') });
        }

        if (method === 'stars') {
            await context.answerCallbackQuery();
            return await context.sendInvoice({
                title: `Трафик ${gb} ГБ`,
                description: `Пакет трафика до ${resetDate()}`,
                payload: JSON.stringify({ e: false, t: gb }),
                currency: 'XTR',
                prices: [{ label: `${gb} ГБ`, amount: Math.round(price / Number(process.env.STARS_COEFFICIENT)) }]
            });
        }

        let service: string;
        let paymentId: string;
        let url: string;

        if (method === 'sbp') {
            const transaction = await platega.createTransaction({
                paymentMethod: 2,
                paymentDetails: { amount: price, currency: 'RUB' },
                description: JSON.stringify({ userId: context.from.id, trafficGb: gb }),
                payload: context.from.id.toString()
            });
            if (!transaction) return await fail();
            [service, paymentId, url] = ['Platega', transaction.transactionId, transaction.redirect as string];
        } else if (method === 'cb') {
            const invoice = await cryptoBot.createInvoice({ currency_type: 'fiat', fiat: 'RUB', amount: String(price), expires_in: 1800 });
            if (!invoice?.ok) return await fail();
            [service, paymentId, url] = ['CryptoBot', String(invoice.result.invoice_id), invoice.result.pay_url];
        } else {
            return await fail();
        }

        const [payment] = await addPayment(context.from.id, service, paymentId, price, 0, null, context.dbuser?.payload || null, gb);
        if (!payment) return await fail();
        await context.answerCallbackQuery();

        await context.editText('⏳ Покупка трафика\n\nНажмите «Оплатить», а после оплаты «Проверить оплату».', {
            reply_markup: keyboard.trafficInvoiceKeyboard(payment.id, url)
        });
    })

    .callbackQuery(keyboard.trafficCheckData, async context => {
        const [payment] = await getPayment(context.queryData.paymentId);
        if (!payment || Number(payment.user_id) !== context.from.id || !payment.traffic_gb) {
            return await context.answerCallbackQuery('❌ Счет не найден');
        }
        if (payment.status === 'paid') {
            return await context.answerCallbackQuery('✅ Оплата уже получена');
        }
        if (payment.status !== 'pending') {
            return await context.answerCallbackQuery('❌ Счет уже обрабатывается');
        }

        let result: Awaited<ReturnType<typeof fulfillPayment>>;
        try {
            if (!await isPaymentPaid(payment)) {
                return await context.answerCallbackQuery('❌ Счет не оплачен');
            }
            result = await fulfillPayment(payment);
            if (!result) {
                return await context.answerCallbackQuery('❌ Счет уже обрабатывается');
            }
        } catch (error) {
            console.error('[traffic] проверка оплаты', payment.id, error);
            return await context.answerCallbackQuery('❌ Не получилось, попробуйте ещё раз или обратитесь в поддержку');
        }
        await context.answerCallbackQuery('✅ Оплата прошла!');

        try {
            await context.send(`💳 Покупка трафика\n\n- Пользователь: <code>${context.from.id}</code>\n- Сервис: <code>${payment.service}</code>\n- Объём: <code>${payment.traffic_gb} ГБ</code>\n- Цена: <code>${payment.amount}₽</code>`, {
                chat_id: process.env.LOG_CHAT_ID!,
                parse_mode: 'HTML'
            });
        } catch { }

        await context.editText(result === 'done' ? successText(payment.traffic_gb) : 'ℹ️ Сумма зачислена на баланс бота.', { reply_markup: keyboard.backKeyboard('user_sub') });
    });
