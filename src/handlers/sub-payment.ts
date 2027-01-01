import { Composer } from 'gramio';
import * as keyboard from '../keyboards/index.js';
import { calcSale, finalPrice } from '../utils/final-price.js';
import { fulfillPayment } from '../utils/fulfill-payment.js';
import { isPaymentPaid } from '../utils/is-payment-paid.js';
import { isPlanMismatch, PLAN_MISMATCH_TEXT } from '../utils/plan-mismatch.js';
import { debitRefBalance, updateRefBalance } from '../database/users.js';
import { formatDate, monthsText } from '../utils/format.js';
import { getPlanById } from '../database/sub_plans.js';
import { platega } from '../services/platega/index.js';
import { getPriceById } from '../database/sub_prices.js';
import { addPayment, getPayment } from '../database/payment.js';
import { cryptoBot } from '../services/crypto-bot/index.js';
import { userSubUpdate } from '../utils/userSubUpdate.js';
import { getUserSub } from '../database/user_sub.js';
import { remnawave } from '../services/remnawave/index.js';

export const subPayment = new Composer({ name: 'subPayment' })
    // Тарифный план [Покупка подписки]
    .callbackQuery('sub_buy', async context => {
        const [userSub] = await getUserSub(context.from.id);
        if (userSub && !userSub.is_trial) {
            await context.editText('❌ У вас уже есть действующая подписка, вернитесь в главное меню и попробуйте снова', {
                reply_markup: keyboard.backToMainMenuKeyboard
            });
            return;
        }

        await context.editText(userSub ? '📋 Выберите тарифный план. Оставшиеся дни пробного периода сохранятся.' : '📋 Выберите тарифный план', {
            reply_markup: await keyboard.allPlansKeyboard(),
            parse_mode: 'HTML'
        });

    })

    // Цены на подписку + информация о тарифном плане + ПРОДЛЕНИЕ подписки
    .callbackQuery(keyboard.allPlansData, async context => {
        const [userSub] = await getUserSub(context.from.id);
        const [plan] = await getPlanById(context.queryData.planId);
        const sale = await calcSale(context.dbuser?.sale ?? 0);
        const hosts = await remnawave.getHostsByTag(plan.tag);

        const text = `
<b>${plan.name} ${sale > 0 ? `• Скидка: <code>${sale}%</code>` : ''}</b>

<blockquote>${plan.info}</blockquote>

${hosts ? `Доступ к серверам:
<blockquote>${hosts.join('\n')}</blockquote>` : ''}
        `;

        await context.editText(text, {
            reply_markup: await keyboard.pricesKeyboard(context.queryData.planId, context.dbuser!.sale, !!userSub && !userSub.is_trial),
            parse_mode: 'HTML'
        });
    })

    // Способы оплаты
    .callbackQuery(keyboard.pricesData, async context => {
        const [price] = await getPriceById(context.queryData.priceId);
        const [plan] = await getPlanById(Number(price.plan_id));
        const amount = await finalPrice(price.amount, context.dbuser!.sale);
        const [userSub] = await getUserSub(context.from.id);
        const user = userSub ? (await remnawave.getUserByUserId(userSub.rw_user_id).catch(() => undefined))?.response : undefined;

        // Дни добавляются к действующей подписке или отсчитываются от сегодня
        let until = '';
        if (!userSub || user) {
            const date = new Date(Math.max(Date.now(), user ? new Date(user.expireAt).getTime() : 0));
            date.setDate(date.getDate() + price.months * 30);
            until = `\nПодписка будет действовать до ${formatDate(date)}`;
        }

        await context.editText(`💳 Оплата\n${plan.name}, ${monthsText(price.months)}\nК оплате: ${amount} ₽${until}\n\nВыберите способ оплаты:`, {
            reply_markup: await keyboard.paymentServiceKeyboard(context.queryData.priceId, context.dbuser!.ref_balance, context.dbuser!.sale)
        });
    })

    // Платега СБП
    .callbackQuery(keyboard.sbpPlategaData, async context => {
        try {
            const [price] = await getPriceById(context.queryData.priceId);
            if (await isPlanMismatch(context.from.id, price.plan_id)) {
                await context.answerCallbackQuery(PLAN_MISMATCH_TEXT);
                return;
            }
            const fPrice = Number(await finalPrice(price.amount, context.dbuser!.sale));

            const transaction = await platega.createTransaction({
                paymentMethod: 2,
                paymentDetails: {
                    amount: fPrice,
                    currency: 'RUB',
                },
                description: JSON.stringify({ userId: context.from.id, months: price.months, plan: price.plan_id }),
                payload: context.from.id.toString()
            });

            const [payment] = await addPayment(
                context.from.id,
                'Platega',
                transaction.transactionId,
                fPrice,
                price.months,
                price.plan_id,
                context.dbuser?.payload || null
            );

            const text = `
⏳ Покупка
    
ℹ️ Примечание:
 <i>- Для перехода на страницу оплаты нажмите кнопку "Оплатить"
 - После оплаты нажмите кнопку "Проверить оплату"
 - Если оплата не прошла, попробуйте снова или обратитесь в поддержку</i>
`;

            await context.editText(text, {
                parse_mode: 'HTML',
                reply_markup: await keyboard.paymentInvoiceKeyboard(
                    payment.id,
                    transaction.redirect as string
                )
            });
        } catch (error) {
            console.error('Platega create transaction', error);
            await context.answerCallbackQuery();
            await context.send('❌ Ошибка при создании счёта, попробуйте позже..');
        }
    })

    // Криптобот
    .callbackQuery(keyboard.cryptoBotData, async context => {
        try {
            const [price] = await getPriceById(context.queryData.priceId);
            if (await isPlanMismatch(context.from.id, price.plan_id)) {
                await context.answerCallbackQuery(PLAN_MISMATCH_TEXT);
                return;
            }
            const fPrice = Number(await finalPrice(price.amount, context.dbuser!.sale));

            const invoice = await cryptoBot.createInvoice({
                currency_type: 'fiat',
                fiat: 'RUB',
                amount: fPrice.toString(),
                expires_in: 1800
            });

            const [payment] = await addPayment(
                context.from.id,
                'CryptoBot',
                invoice.result.invoice_id.toString(),
                fPrice,
                price.months,
                price.plan_id,
                context.dbuser?.payload || null
            );

            const text = `
⏳ Покупка
    
ℹ️ Примечание:
 <i>- Для перехода на страницу оплаты нажмите кнопку "Оплатить"
 - После оплаты нажмите кнопку "Проверить оплату"
 - Если оплата не прошла, попробуйте снова или обратитесь в поддержку</i>
`;

            await context.editText(text, {
                parse_mode: 'HTML',
                reply_markup: await keyboard.paymentInvoiceKeyboard(
                    payment.id,
                    invoice.result.pay_url
                )
            });
        } catch (error) {
            console.error('CryptoBot create invoice', error);
            await context.answerCallbackQuery();
            await context.send('❌ Ошибка при создании счёта, попробуйте позже..');
        }
    })

    // Telegram Stars
    .callbackQuery(keyboard.starsData, async context => {
        const [price] = await getPriceById(context.queryData.priceId);
        if (await isPlanMismatch(context.from.id, price.plan_id)) {
            return context.answerCallbackQuery(PLAN_MISMATCH_TEXT);
        }

        await context.sendInvoice({
            title: `Покупка подписки на ${price.months} мес.`,
            description: `Для оплаты нажмите кнопку ниже`,
            payload: JSON.stringify({ e: false, priceId: context.queryData.priceId }),
            currency: 'XTR',
            prices: [
                {
                    label: 'Подписка', amount: Number(await finalPrice(String(price.amount), context.dbuser!.sale, true))
                }
            ]
        });

        await context.answerCallbackQuery();
    })

    // Реф. баланс бота
    .callbackQuery(keyboard.paymentRefBalanceData, async context => {
        const [price] = await getPriceById(context.queryData.priceId);
        if (await isPlanMismatch(context.from.id, price.plan_id)) {
            return context.answerCallbackQuery(PLAN_MISMATCH_TEXT);
        }
        const fPrice = Number(await finalPrice(String(price.amount), context.dbuser!.sale));

        if (!context.dbuser) {
            return context.answerCallbackQuery('❌ Недостаточно средств');
        }

        const debited = await debitRefBalance(context.from.id, fPrice, context.dbuser.ref_balance);
        if (!debited) {
            return context.answerCallbackQuery('❌ Баланс изменился. Попробуйте оплатить снова');
        }

        try {
            await context.send(`💳 Покупка подписки\n\n- Пользователь: <code>${context.from.id}</code>\n- Сервис: <code>Реф. Баланс</code>\n- Срок: <code>${price.months} мес.</code>\n- Цена: <code>${fPrice}₽</code>`, {
                chat_id: process.env.LOG_CHAT_ID!,
                parse_mode: 'HTML'
            });
        } catch { }

        try {
            await userSubUpdate(context.from.id, { days: Number(price.days), planId: Number(price.plan_id) });
        } catch (e) {
            console.error('Ошибка sub-payment => userSubUpdate', e);
            try {
                await updateRefBalance(context.from.id, fPrice);
            } catch (refundError) {
                console.error('Ошибка возврата реф. баланса после неудачной выдачи подписки', refundError);
                await context.answerCallbackQuery('❌ Ошибка выдачи подписки и возврата средств. Обратитесь в поддержку');
                return;
            }
            await context.answerCallbackQuery('❌ Ошибка выдачи подписки. Средства возвращены');
            return;
        }

        const text = '✅ Подписка активирована\n\nНажмите «Подключиться», и бот по шагам поможет настроить VPN.';

        await context.editText(text, {
            parse_mode: 'HTML',
            reply_markup: keyboard.connectKeyboard
        });
    })

    // Проверка оплаты
    .callbackQuery(keyboard.checkPaymentData, async context => {
        const [payment] = await getPayment(context.queryData.paymentId);
        if (!payment || Number(payment.user_id) !== context.from.id || payment.months === 0) {
            return context.answerCallbackQuery('❌ Счет не найден');
        }
        if (payment.status === 'paid') {
            return await context.answerCallbackQuery('✅ Оплата уже получена');
        }
        if (payment.status !== 'pending') {
            return context.answerCallbackQuery('❌ Счет уже обрабатывается');
        }

        try {
            if (!await isPaymentPaid(payment)) {
                return context.answerCallbackQuery('❌ Счет не оплачен');
            }
            if (!await fulfillPayment(payment)) {
                return context.answerCallbackQuery('❌ Счет уже обрабатывается');
            }
        } catch (error) {
            console.error('[Проверка оплаты]', payment.id, error);
            return context.answerCallbackQuery('❌ Не получилось, попробуйте ещё раз или обратитесь в поддержку');
        }

        await context.answerCallbackQuery('✅ Оплата прошла!');

        try {
            await context.send(`💳 Покупка подписки\n\n- Пользователь: <code>${context.from.id}</code>\n- Сервис: <code>${payment.service}</code>\n- Срок: <code>${payment.months} мес.</code>\n- Цена: <code>${payment.amount}₽</code>`, {
                chat_id: process.env.LOG_CHAT_ID!,
                parse_mode: 'HTML'
            });
        } catch { }

        const text = '✅ Подписка активирована\n\nНажмите «Подключиться», и бот по шагам поможет настроить VPN.';

        await context.editText(text, {
            parse_mode: 'HTML',
            reply_markup: keyboard.connectKeyboard
        });
    });
